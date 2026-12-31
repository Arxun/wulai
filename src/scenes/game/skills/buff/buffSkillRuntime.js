import { combat, world, liveStats, spawnFloat } from '../../stores/combatStore';
import { story } from '../../story/storyStore';
import { vehicle } from '../../vehicles/runtime';
import { INNER_BUFF_SKILLS, INNER_BUFF_BY_ID } from './buffSkillDefs';
import { innerUnlockStatus } from '../skillUnlocks';

/**
 * 内功增益武功运行时（纯 JS，不依赖 React）。
 * - 数据与视觉解耦：扣蓝/进 CD/属性加成/回血回蓝立即生效；Eteru 视觉包异步加载好后自动补上随身光环。
 * - 四个内功各算各的 CD（40~48s），互不共享 CD；同名 buff 持续中由 CD 自然限流。
 * - 瞬态数据存 combat.innerBuffs / combat.innerBuffCds，不进存档；暂停时冻结计时。
 */

function ensureMaps() {
  if (!combat.innerBuffs || typeof combat.innerBuffs !== 'object') combat.innerBuffs = {};
  if (!combat.innerBuffCds || typeof combat.innerBuffCds !== 'object') combat.innerBuffCds = {};
}

export function getInnerBuffCd(id) {
  ensureMaps();
  return Math.max(0, combat.innerBuffCds[id] || 0);
}

export function getInnerBuffActive(id) {
  ensureMaps();
  return Math.max(0, combat.innerBuffs[id] || 0);
}

export function readInnerBuffEnv() {
  ensureMaps();
  return {
    paused: !!world.paused,
    talkActive: !!(story.talkId || story.choices),
    dead: !!combat.dead,
    inCar: !!vehicle.inCar,
    lock: !!world.lock,
    mp: combat.mp,
    cdLeft: 0,
  };
}

/** 评估能否释放内功（纯判定，便于单测与 UI 共用）。 */
export function evaluateInnerBuff(idOrDef, env) {
  const def = typeof idOrDef === 'object' && idOrDef ? idOrDef : INNER_BUFF_BY_ID[idOrDef];
  if (!def) return { ok: false, reason: 'unknown' };
  const e = env || { ...readInnerBuffEnv(), cdLeft: getInnerBuffCd(def.id) };
  if (e.paused || e.talkActive || e.dead || e.inCar) return { ok: false, reason: 'blocked', def };
  const unlock = innerUnlockStatus(def, e.unlockCtx);
  if (!unlock.ok) return { ok: false, reason: 'locked', locked: true, unlockHint: unlock.hint, def };
  if (e.lock) return { ok: false, reason: 'locked', def };
  if (e.cdLeft > 0.01) return { ok: false, reason: 'cooldown', def };
  if (e.mp < def.mp) return { ok: false, reason: 'mp', def };
  return { ok: true, def };
}

const DEFAULT_INNER_DEPS = Object.freeze({
  stats: () => liveStats(),
  spawnFloat,
  now: () => performance.now() / 1000,
});

function defaultDeps() {
  return DEFAULT_INNER_DEPS;
}

/* ---------------- 视觉实例与订阅（React 只在增删特效时收到通知） ---------------- */

let visualModule = null;
let visualModulePromise = null;
const mainVisuals = new Map(); // buffId -> { fx, time }
let oneShotVisuals = []; // 受击涟漪等单发：[{ key, fx, t, duration }]
// 空闲池（不进入活跃 visualList，不影响 getInnerBuffVisuals 计数；清场时统一 dispose）：
const idleMainVisuals = []; // [{ id, fx }]
const idleRipples = []; // [fx]
const POOL_IDLE_LIMIT = 2;
let ripplePresetInitialized = false;
let rippleSeq = 1;

function disposeFxList(list, getFx) {
  for (const item of list) {
    const fx = getFx(item);
    try { fx?.dispose?.(); } catch { /* 忽略 */ }
  }
}
let visualListCache = [];
const visualSubs = new Set();

function rebuildVisualList() {
  const list = [];
  for (const [id, v] of mainVisuals) list.push({ key: `main:${id}`, fx: v.fx });
  for (const v of oneShotVisuals) list.push({ key: v.key, fx: v.fx });
  visualListCache = list;
  for (const fn of visualSubs) {
    try { fn(visualListCache); } catch { /* 订阅方已卸载 */ }
  }
}

export function subscribeInnerBuffVisuals(fn) {
  visualSubs.add(fn);
  fn(visualListCache);
  return () => visualSubs.delete(fn);
}

export function getInnerBuffVisuals() {
  return visualListCache.slice();
}

export function ensureInnerBuffVisualModule() {
  if (visualModule) return Promise.resolve(visualModule);
  if (!visualModulePromise) {
    visualModulePromise = import('./eteruBuffs.js')
      .then((m) => {
        visualModule = m;
        // 已生效但还没挂特效的内功，加载完成后立刻补齐
        ensureActiveMainVisuals();
        return m;
      })
      .catch((err) => {
        console.warn('[inner-buff] 视觉包加载失败，数值 buff 不受影响', err);
        visualModulePromise = null;
        return null;
      });
  }
  return visualModulePromise;
}

function createLoopVisual(presetId, scale, alphaFactor = 0.45) {
  if (!visualModule) return null;
  const fx = visualModule.createEffectById(presetId, { lod: 1, settings: { style: 'cinematic', lod: 1 } });
  fx.group.visible = true;
  fx.group.scale.setScalar(scale);
  applyBuffTransparency(fx.group, alphaFactor);
  return fx;
}

/**
 * 把特效组内所有材质调得更轻薄通透（alphaFactor 为剩余不透明度系数，如 0.4 表示四成浓）：
 * - ShaderMaterial：用 onBeforeCompile 包裹 main 出口；加法混合乘 rgb 亮度，普通混合乘 alpha，避免 additive 改 alpha 无效。
 * - 普通内置材质（花瓣实体等）：直接降 opacity 并开启 transparent。
 */
export function applyBuffTransparency(root, alphaFactor = 0.45) {
  const k = Math.max(0.05, Math.min(1, alphaFactor));
  const seen = new Set();
  root.traverse((obj) => {
    if (!obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      if (mat.userData && mat.userData.__buffAlphaApplied === k) continue;
      const prev = mat.userData?.__buffAlphaApplied || 1;
      if (mat.isShaderMaterial) {
        const additive = mat.blending === 2 || mat.blending === 5; // AdditiveBlending 乘 rgb 亮度，普通混合乘 alpha
        const tag = `__ib_alpha_${k}_${additive ? 'add' : 'nrm'}`;
        mat.transparent = true;
        mat.depthWrite = false;
        const prevHook = typeof mat.onBeforeCompile === 'function' ? mat.onBeforeCompile : null;
        mat.onBeforeCompile = (shader, renderer) => {
          // 先调用原 hook（Eteru 自定义 uniform 注入），再包装 main 出口
          if (prevHook && !prevHook.__isBuffAlphaWrapper) prevHook(shader, renderer);
          const src = shader.fragmentShader;
          if (src.includes('eteruBuffInnerMain')) {
            shader.fragmentShader = src; // 防重复包装
          } else {
            shader.fragmentShader = src.replace(/void\s+main\s*\(\s*\)\s*\{/, 'void eteruBuffInnerMain() {')
              + `\nvoid main() {\n  eteruBuffInnerMain();\n  ${additive ? 'gl_FragColor.rgb' : 'gl_FragColor.a'} *= ${k.toFixed(3)};\n}\n`;
          }
        };
        mat.onBeforeCompile.__isBuffAlphaWrapper = true;
        mat.customProgramCacheKey = () => `${tag}:${mat.fragmentShader.length}:${mat.vertexShader.length}`;
        mat.needsUpdate = true;
      } else {
        if (mat.userData.__buffBaseOpacity == null) mat.userData.__buffBaseOpacity = mat.opacity != null ? mat.opacity : 1;
        mat.transparent = true;
        mat.depthWrite = false;
        mat.opacity = mat.userData.__buffBaseOpacity * k;
        mat.needsUpdate = true;
      }
      if (mat.userData) mat.userData.__buffAlphaApplied = k;
    }
  });
}

function attachMainVisual(def) {
  if (!visualModule || mainVisuals.has(def.id)) return;
  try {
    let fx = null;
    // 优先复用同 buffId 空闲主光环实例（不再重复创建材质与重复 applyBuffTransparency 触发重编）
    for (let i = idleMainVisuals.length - 1; i >= 0; i--) {
      if (idleMainVisuals[i].id === def.id) {
        fx = idleMainVisuals[i].fx;
        idleMainVisuals.splice(i, 1);
        break;
      }
    }
    if (!fx) fx = createLoopVisual(def.visual.presetId, def.visual.scale, def.visual.alpha ?? 0.4);
    if (!fx) return;
    fx.group.scale.setScalar(def.visual.scale);
    fx.group.visible = true;
    fx.group.position.set(world.x, world.y + (def.visual.offsetY || 0), world.z);
    mainVisuals.set(def.id, { fx, time: 0 });
    rebuildVisualList();
  } catch (err) {
    console.warn('[inner-buff] 创建主光环失败', def.id, err);
  }
}

function removeMainVisual(id) {
  const v = mainVisuals.get(id);
  if (!v) return;
  mainVisuals.delete(id);
  // 归还空闲池而非立即 dispose；超出空闲上限才真正释放显存
  try { v.fx.group.visible = false; } catch { /* 忽略 */ }
  if (idleMainVisuals.length < POOL_IDLE_LIMIT * INNER_BUFF_SKILLS.length) idleMainVisuals.push({ id, fx: v.fx });
  else { try { v.fx.dispose?.(); } catch { /* 忽略 */ } }
  rebuildVisualList();
}

/** 闲时预热专用：给某内功主光环空闲池补足 1 个待机实例（不进活跃 visualList、不改视觉列表），返回池中 fx 供预编译。 */
export function ensureIdleMainVisualForWarmup(buffId) {
  if (!visualModule) return null;
  const def = INNER_BUFF_BY_ID[buffId];
  if (!def?.visual) return null;
  const found = idleMainVisuals.find((it) => it.id === buffId && it.fx && !it.fx.__disposed);
  if (found) return found.fx;
  try {
    const fx = createLoopVisual(def.visual.presetId, def.visual.scale, def.visual.alpha ?? 0.4);
    if (!fx) return null;
    fx.group.visible = false;
    idleMainVisuals.push({ id: buffId, fx });
    return fx;
  } catch (_) {
    return null;
  }
}

function ensureActiveMainVisuals() {
  if (!visualModule) return;
  ensureMaps();
  for (const def of INNER_BUFF_SKILLS) {
    if ((combat.innerBuffs[def.id] || 0) > 0) attachMainVisual(def);
  }
}

/** 清理所有视觉实例（活跃 + 空闲池一并 dispose，场景卸载/测试重置时零显存驻留；combat 内的 buff 秒数保留，重挂载后自动补挂）。 */
export function clearInnerBuffVisuals() {
  for (const [, v] of mainVisuals) {
    try { v.fx.dispose?.(); } catch { /* 忽略 */ }
  }
  mainVisuals.clear();
  for (const o of oneShotVisuals) {
    try { o.fx.dispose?.(); } catch { /* 忽略 */ }
  }
  oneShotVisuals = [];
  disposeFxList(idleMainVisuals, (it) => it.fx);
  idleMainVisuals.length = 0;
  disposeFxList(idleRipples, (it) => it);
  idleRipples.length = 0;
  rebuildVisualList();
}

/* ---------------- 释放与每帧推进 ---------------- */

const dotAccum = {}; // buffId -> 累计秒数（满 1s 跳一次回血/回蓝）
let rippleCooldown = 0;
let lastPlayerHp = null;

export function requestInnerBuff(id, opts = {}) {
  const def = typeof id === 'object' && id ? id : INNER_BUFF_BY_ID[id];
  if (!def) return { ok: false, reason: 'unknown' };
  ensureMaps();
  const env = opts.env || { ...readInnerBuffEnv(), cdLeft: getInnerBuffCd(def.id) };
  const ev = evaluateInnerBuff(def, env);
  if (!ev.ok) {
    if (ev.reason === 'mp') {
      combat.toast = `蓝不够 · ${def.name}需要 ${def.mp} 蓝`;
      combat.toastAge = 1.8;
    } else if (ev.reason === 'cooldown' && opts.verbose) {
      combat.toast = `${def.name}还在调息（冷却 ${Math.ceil(env.cdLeft)}s）`;
      combat.toastAge = 1.5;
    } else if (ev.locked && ev.unlockHint) {
      combat.toast = ev.unlockHint;
      combat.toastAge = 3.0;
    }
    return { ...ev };
  }

  combat.mp = Math.max(0, combat.mp - def.mp);
  combat.innerBuffCds[def.id] = def.cd;
  combat.innerBuffs[def.id] = def.duration;
  dotAccum[def.id] = 0;
  if (opts.skipVisuals !== true) {
    attachMainVisual(def);
    ensureInnerBuffVisualModule();
  }
  combat.toast = `${def.name} · 内功运转（持续 ${def.duration}s）`;
  combat.toastAge = 1.6;
  return { ok: true, def };
}

/** 每秒跳回血/回蓝（单独导出方便单测精确核对）。 */
export function tickInnerBuffDot(def, deps = defaultDeps()) {
  ensureMaps();
  const s = deps.stats();
  if (def.effect.hpPctPerSec) {
    const cap = s.maxHp || 100;
    if (combat.hp >= cap - 0.01) return 0;
    const want = Math.max(1, Math.round(cap * def.effect.hpPctPerSec));
    const add = Math.min(want, Math.max(0, cap - combat.hp));
    combat.hp = Math.min(cap, combat.hp + add);
    deps.spawnFloat(world.x, world.y + 1.7, world.z, `+${Math.round(add)}`, '#7dff9a', 1.05);
    return add;
  }
  if (def.effect.mpPctPerSec) {
    const cap = s.maxMp || 40;
    if (combat.mp >= cap - 0.01) return 0;
    const want = Math.max(1, Math.round(cap * def.effect.mpPctPerSec));
    const add = Math.min(want, Math.max(0, cap - combat.mp));
    combat.mp = Math.min(cap, combat.mp + add);
    deps.spawnFloat(world.x, world.y + 1.7, world.z, `+${Math.round(add)}`, '#6ab8ff', 1.05);
    return add;
  }
  return 0;
}

function spawnRipple(scale) {
  if (!visualModule) return;
  try {
    const def = INNER_BUFF_BY_ID.ironBody;
    const presetId = def.visual.ripplePresetId;
    // 金琥珀配色只在首次设置一次到 PRESETS，绝不每次 spawn 都新建 PRESETS 对象（避免每次生成触发预设重读与重复编译）
    if (!ripplePresetInitialized && visualModule.PRESETS && visualModule.PRESETS[presetId]) {
      visualModule.PRESETS[presetId] = {
        ...visualModule.PRESETS[presetId],
        colors: ['#dc7317', '#ffc845', '#fff5d6'],
      };
      ripplePresetInitialized = true;
    }
    const s = scale || def.visual.rippleScale || 0.55;
    let fx = idleRipples.pop() || null;
    if (fx) {
      fx.group.scale.setScalar(s);
      fx.group.visible = true;
    } else {
      fx = createLoopVisual(presetId, s, 0.55);
    }
    if (!fx) return;
    fx.group.position.set(world.x, world.y + 0.6, world.z);
    oneShotVisuals = [...oneShotVisuals, {
      key: `rip:${rippleSeq++}`,
      fx,
      t: 0,
      duration: Math.min(2.0, (fx.duration || 2.17) * 0.85),
    }];
    rebuildVisualList();
  } catch (err) {
    console.warn('[inner-buff] 受击涟漪创建失败', err);
  }
}

/** 每帧驱动（由场景内 <InnerBuffBridge /> 的 useFrame 调用；菜单暂停时冻结）。 */
export function tickInnerBuffs(dt, opts = {}) {
  if (world.paused) return;
  ensureMaps();
  const dtC = Math.min(dt, 0.1);

  // 冷却递减（即使 buff 结束了 CD 也继续转）
  for (const k in combat.innerBuffCds) {
    const v = combat.innerBuffCds[k] || 0;
    if (v > 0) combat.innerBuffCds[k] = Math.max(0, v - dtC);
  }

  // 激活 buff 计时与每秒跳字
  for (const def of INNER_BUFF_SKILLS) {
    const left = combat.innerBuffs[def.id] || 0;
    if (left <= 0) {
      if (mainVisuals.has(def.id)) removeMainVisual(def.id);
      continue;
    }
    const nextLeft = left - dtC;
    if (nextLeft <= 0) {
      combat.innerBuffs[def.id] = 0;
      removeMainVisual(def.id);
      dotAccum[def.id] = 0;
      continue;
    }
    combat.innerBuffs[def.id] = nextLeft;
    if (def.effect.hpPctPerSec || def.effect.mpPctPerSec) {
      dotAccum[def.id] = (dotAccum[def.id] || 0) + dtC;
      while (dotAccum[def.id] >= 1) {
        dotAccum[def.id] -= 1;
        tickInnerBuffDot(def, opts.deps); // undefined 触发默认参数惰性求值，未跳 DOT 时不构造 deps
      }
    }
    // 主光环跟随小武脚下位置并推进动画（loop 用 duration 取模无缝循环）
    const v = mainVisuals.get(def.id);
    if (!v && visualModule) {
      attachMainVisual(def);
    } else if (v) {
      v.time += dtC;
      v.fx.group.position.set(world.x, world.y + (def.visual.offsetY || 0), world.z);
      const dur = v.fx.duration || 2;
      v.fx.update(v.fx.repeat ? (v.time % dur) : v.time);
    }
  }

  // 金刚护体受击涟漪：监测 hp 下降沿（节流 0.55s）
  if (lastPlayerHp == null) lastPlayerHp = combat.hp;
  const tookDamage = combat.hp < lastPlayerHp - 0.5;
  lastPlayerHp = combat.hp;
  rippleCooldown = Math.max(0, rippleCooldown - dtC);
  if (tookDamage && (combat.innerBuffs.ironBody || 0) > 0 && rippleCooldown <= 0 && opts.skipVisuals !== true) {
    rippleCooldown = 0.55;
    spawnRipple(INNER_BUFF_BY_ID.ironBody.visual.rippleScale);
  }

  // 推进单发涟漪特效寿命
  if (oneShotVisuals.length) {
    const keep = [];
    let changed = false;
    for (const o of oneShotVisuals) {
      o.t += dtC;
      if (o.t >= o.duration) {
        // 到期隐藏归还池而非 dispose；池满才真正释放显存
        try { o.fx.group.visible = false; } catch { /* 忽略 */ }
        if (idleRipples.length < POOL_IDLE_LIMIT) idleRipples.push(o.fx);
        else { try { o.fx.dispose?.(); } catch { /* 忽略 */ } }
        changed = true;
      } else {
        try { o.fx.group.position.set(world.x, world.y + 0.6, world.z); } catch { /* 忽略 */ }
        o.fx.update(o.t);
        keep.push(o);
      }
    }
    if (changed) {
      oneShotVisuals = keep;
      rebuildVisualList();
    }
  }
}

/** 测试用：重置全部内功 CD/激活态/计时器与视觉（不改 eteruSkills）。 */
export function resetInnerBuffRuntimeForTest() {
  combat.innerBuffs = {};
  combat.innerBuffCds = {};
  for (const k of Object.keys(dotAccum)) delete dotAccum[k];
  rippleCooldown = 0;
  lastPlayerHp = null;
  clearInnerBuffVisuals();
}
