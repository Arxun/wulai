import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import { markSkillFxWarmupRoot, warmupSkillFxShaders } from '../../debug/warmupShaders';
import { ETERU_SKILL_DEFS } from './eteruSkillDefs';
import { ensureStagePooledInstance, getStagePoolIdleCount } from './eteruSkillRuntime';
import { getGameLoadingState } from '../../stores/gameLoadingStore';

/**
 * Eteru 术法池与着色器预热：
 * - 在章节图加载遮罩收起后，于浏览器空闲期分帧预建各 stage.id 实例入池（避免放术法首帧同步构建大量材质/mesh）；
 * - 预建后把池内待机实例挂到临时宿主 Group，复用 warmupSkillFxShaders 管线一次 compileAsync 预编译材质，
 *   编译结束立即从宿主摘下并恢复待机隐藏，池实例保持干净待命。
 */
export default function EteruPoolWarmup() {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    let cancelled = false;
    let timer = null;

    const idleStep = (fn, timeout = 1200) =>
      new Promise((resolve) => {
        if (cancelled) { resolve(); return; }
        if (typeof requestIdleCallback === 'function') {
          requestIdleCallback(() => { fn(); resolve(); }, { timeout });
        } else {
          setTimeout(() => { fn(); resolve(); }, 140);
        }
      });

    const run = async () => {
      // 等遮罩收起再开始后台预热
      for (let i = 0; i < 40 && !cancelled; i++) {
        const st = getGameLoadingState();
        if (st.phase !== 'loading' || !st.show) break;
        await new Promise((r) => { timer = setTimeout(r, 250); });
      }
      if (cancelled) return;

      let createEffectById = null;
      try {
        const mod = await import('./eteruSkills.js');
        createEffectById = mod.createEffectById;
      } catch (err) {
        return; // 模块拉取失败时静默放弃预热，运行时仍按原路径懒加载
      }
      if (cancelled || !createEffectById) return;

      const stageIds = [...new Set(ETERU_SKILL_DEFS.flatMap((d) => (d.stages || []).map((s) => s.id)))];
      for (const sid of stageIds) {
        if (cancelled) return;
        await idleStep(() => {
          if (cancelled) return;
          try { ensureStagePooledInstance(sid, createEffectById); } catch (e) { void e; }
        });
      }
      if (cancelled) return;

      // 收集仍在池内的待机实例挂临时宿主预编译材质
      const host = new THREE.Group();
      const attached = [];
      for (const sid of stageIds) {
        try {
          if (getStagePoolIdleCount(sid) > 0) {
            const fx = ensureStagePooledInstance(sid, createEffectById);
            if (fx?.group && !fx.__disposed) {
              markSkillFxWarmupRoot(fx.group);
              host.add(fx.group);
              attached.push(fx);
            }
          }
        } catch (e) { void e; }
      }
      if (!attached.length || cancelled) return;

      scene.add(host);
      try {
        await warmupSkillFxShaders(gl, scene, camera, { fullScene: true });
      } catch (err) {
        console.warn('[eteru] warmup compile skipped', err);
      } finally {
        try { scene.remove(host); } catch (e) { void e; }
        // 只对仍然空闲在池里的实例确保 visible=false（中途被玩家术法取走挂载的不碰）
        for (const fx of attached) {
          try { if (fx.group && fx.group.parent === host) { host.remove(fx.group); fx.group.visible = false; } } catch (e) { void e; }
        }
      }
    };

    timer = setTimeout(() => { void run(); }, 400);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [gl, scene, camera]);

  return null;
}
