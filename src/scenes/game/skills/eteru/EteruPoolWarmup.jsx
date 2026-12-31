import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import { ETERU_SKILL_DEFS } from './eteruSkillDefs';
import { topUpStagePoolForWarmup } from './eteruSkillRuntime';
import {
  ensureInnerBuffVisualModule,
  ensureIdleMainVisualForWarmup,
} from '../buff/buffSkillRuntime';
import { INNER_BUFF_SKILLS } from '../buff/buffSkillDefs';
import { innerUnlockStatus } from '../skillUnlocks';
import { getGameLoadingState } from '../../stores/gameLoadingStore';

/**
 * 首次释放不卡顿 · 全分片闲时预热（术法特效池 + 内功光环池 + 着色器与贴图显存预上传）：
 * - 严格时间预算分片：每片最多 1~2 个实例，批与批之间强制让出 2 帧，不在玩家游玩中造成单帧尖刺；
 * - 每 2 个新建实例为一小批挂到临时宿主上：对该小批单独 compileAsync（targetScene 传主 scene 共享灯光，只编译小批材质），
 *   并 gl.initTexture 把材质/uniforms 内贴图提前传上 GPU，预热完立即摘下宿主恢复待机 visible=false；
 * - 内功光环走与正式释放完全相同的 createLoopVisual（含透明度 shader 改写），预编译材质即上场复用材质；
 * - 每 30s 做一次轻量补池检查（只补被读档清场/满桶释放掉的实例，池满则零开销跳过）。
 */

const TEXTURE_MAT_KEYS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap',
  'aoMap', 'alphaMap', 'bumpMap', 'matcap', 'lightMap', 'displacementMap',
];

function collectTexturesOfObject(root, outSet) {
  root.traverse((o) => {
    const m = o?.material;
    if (!m) return;
    const mats = Array.isArray(m) ? m : [m];
    for (const mat of mats) {
      for (const k of TEXTURE_MAT_KEYS) {
        const t = mat[k];
        if (t && t.isTexture && !t.isRenderTargetTexture && !t.isDepthTexture) outSet.add(t);
      }
      if (mat.uniforms) {
        for (const u of Object.values(mat.uniforms)) {
          const v = u?.value;
          if (v && v.isTexture && !v.isRenderTargetTexture && !v.isDepthTexture) outSet.add(v);
          if (Array.isArray(v)) for (const item of v) { if (item && item.isTexture && !item.isRenderTargetTexture) outSet.add(item); }
        }
      }
    }
  });
}

async function compileHostSafe(gl, host, scene, camera, timeoutMs = 1800) {
  if (typeof gl.compileAsync !== 'function') {
    gl.compile(host, camera);
    return;
  }
  const hooked = [];
  const deferred = [];
  host.traverse((o) => {
    if (!o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || typeof m.dispose !== 'function' || hooked.some((h) => h.m === m)) continue;
      const orig = m.dispose;
      hooked.push({ m, orig });
      m.dispose = () => { deferred.push(() => orig.call(m)); };
    }
  });
  let timer = null;
  try {
    const timeout = new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs); });
    await Promise.race([gl.compileAsync(host, camera, scene), timeout]);
  } catch (_) {
    // 预热失败不阻断游戏
  } finally {
    if (timer) clearTimeout(timer);
    for (const { m, orig } of hooked) m.dispose = orig;
    for (const fn of deferred) { try { fn(); } catch (_) { /* 忽略 */ } }
  }
}

function nextFrameGap() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 32);
    }
  });
}

function idleTicket() {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback((d) => resolve(d), { timeout: 180 });
    } else {
      setTimeout(() => resolve({ timeRemaining: () => 6 }), 40);
    }
  });
}

export default function EteruPoolWarmup() {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    let cycleRunning = false;
    const host = new THREE.Group();

    const prewarmCycle = async (withModuleImport = true) => {
      if (cycleRunning || cancelled) return;
      cycleRunning = true;
      try {
        let createEffectById = null;
        try {
          // 模块已 import 过浏览器/ESM 会命中缓存瞬间返回，不会重复下载解析
          const mod = await import('./eteruSkills.js');
          createEffectById = mod.createEffectById;
        } catch (_) { createEffectById = null; }
        if (cancelled) return;
        if (withModuleImport) {
          await ensureInnerBuffVisualModule().catch(() => null);
          if (cancelled) return;
        }

        // 术法任务：每个 stage.id 预补到「单技能同帧最大并发份数」（封顶池上限 2）
        const stageTargets = new Map();
        for (const def of ETERU_SKILL_DEFS) {
          const cnt = {};
          for (const st of def.stages || []) cnt[st.id] = (cnt[st.id] || 0) + 1;
          for (const [sidStr, n] of Object.entries(cnt)) {
            const sid = Number(sidStr);
            stageTargets.set(sid, Math.min(2, Math.max(stageTargets.get(sid) || 1, n)));
          }
        }

        const tasks = [];
        if (createEffectById) {
          for (const [sid, target] of stageTargets.entries()) {
            for (let k = 0; k < target; k++) {
              tasks.push(() => topUpStagePoolForWarmup(sid, createEffectById, target));
            }
          }
        }
        // 内功光环空闲池：已习得优先，每个预 1 个空闲实例（池容量上限 8，4 个仅占一半）
        const innerSorted = [...INNER_BUFF_SKILLS].sort((a, b) => {
          const ao = innerUnlockStatus(a.id).ok ? 0 : 1;
          const bo = innerUnlockStatus(b.id).ok ? 0 : 1;
          return ao - bo;
        });
        for (const d of innerSorted) {
          tasks.push(() => ensureIdleMainVisualForWarmup(d.id));
        }

        if (cancelled) return;
        scene.add(host);
        let batch = [];
        const flushBatch = async () => {
          if (!batch.length || cancelled) { batch = []; return; }
          const attached = [];
          for (const fx of batch) {
            if (fx?.group && !fx.__disposed) {
              try { host.add(fx.group); attached.push(fx); } catch (_) { /* 忽略 */ }
            }
          }
          if (attached.length && !cancelled) {
            await compileHostSafe(gl, host, scene, camera, 1800);
            const texs = new Set();
            for (const fx of attached) { if (fx.group) collectTexturesOfObject(fx.group, texs); }
            for (const t of texs) {
              if (cancelled) break;
              try { gl.initTexture?.(t); } catch (_) { /* 忽略 */ }
            }
          }
          for (const fx of attached) {
            try {
              if (fx.group && fx.group.parent === host) {
                host.remove(fx.group);
                fx.group.visible = false;
              }
            } catch (_) { /* 忽略 */ }
          }
          batch = [];
          await nextFrameGap();
          await nextFrameGap();
        };

        for (const makeOne of tasks) {
          if (cancelled) break;
          await idleTicket();
          if (cancelled) break;
          const t0 = performance.now();
          const fx = makeOne();
          if (fx) batch.push(fx);
          if (batch.length >= 2 || performance.now() - t0 > 5) {
            await flushBatch();
          }
        }
        await flushBatch();
      } finally {
        try { scene.remove(host); } catch (_) { /* 忽略 */ }
        cycleRunning = false;
      }
    };

    // 初始：等进图遮罩收起并给首屏稳定 600ms 后开始分片预热
    const startInitial = async () => {
      for (let i = 0; i < 60 && !cancelled; i++) {
        const st = getGameLoadingState();
        if (st.phase !== 'loading' || !st.show) break;
        await new Promise((r) => { timer = setTimeout(r, 250); });
      }
      if (cancelled) return;
      await new Promise((r) => { timer = setTimeout(r, 600); });
      if (!cancelled) await prewarmCycle(true);
    };

    timer = setTimeout(() => { void startInitial(); }, 250);
    const interval = setInterval(() => {
      if (!cancelled && (typeof document === 'undefined' || !document.hidden)) void prewarmCycle(false);
    }, 30000);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      clearInterval(interval);
      try { scene.remove(host); } catch (_) { /* 忽略 */ }
    };
  }, [gl, scene, camera]);

  return null;
}
