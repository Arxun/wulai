import {
  combat,
  world,
  liveStats,
  rollPlayerHit,
  rollDamage,
  gainXp,
  rollDrops,
  spawnFloat,
  noteHit,
  bang,
  HITSTOP,
  monsterHitstopForHit,
} from '../../stores/combatStore';
import { story } from '../../story/storyStore';
import { vehicle } from '../../vehicles/runtime';
import { getMonsterPack } from '../../monsters/pack';
import { MONSTER_KINDS } from '../../monsters/kinds';
import { giveMat, matCount, rollStoryMats, takeMat, getMeteorLifeLeft, consumeMeteorLifeUse, refundMeteorLifeUse, METEOR_LIFE_LIMIT } from '../../story/relics';
import { terrainHeight } from '../../maps/ground';
import { getMapId } from '../../maps/registry';
import { attackRestraintCustom } from '../index';
import { eteruUnlockStatus } from '../skillUnlocks';
import { rollMeteorIronDrop } from '../../monsters/meteorDrop';
import {
  ETERU_SKILL_DEFS,
  ETERU_SKILL_BY_KEY,
  ETERU_SKILL_BY_CODE,
  selectGroundTarget,
  waveHitsMonster,
  isMonsterTargetable,
} from './eteruSkillDefs';

const DEATH_FADE_SEC = 3; // 与 sim.js 的 DEATH_FADE 一致

const CAST_MIN = 0.4;
const CAST_MAX = 1;

export function eteruCastTime(visualEnd) {
  return Math.min(CAST_MAX, Math.max(CAST_MIN, visualEnd * 0.4));
}

const DEFAULT_ETERU_DEPS = Object.freeze({
    monsters: () => getMonsterPack(),
    specOf: (m) => MONSTER_KINDS[m.kind],
    atk: () => liveStats().atk,
    maxMp: () => liveStats().maxMp,
    rollHit: rollPlayerHit,
    rollDot: rollDamage,
    noteHit,
    spawnFloat,
    gainXp,
    rollDrops,
    rollStoryMats,
    terrainY: terrainHeight,
    restrained: (def) => {
      const kind = def.key === '5' || def.key === '8' ? 'wulai' : def.key === '1' || def.key === '6' ? 'light' : 'skill';
      return attackRestraintCustom(kind, world);
    },
});

function defaultDeps() {
  return DEFAULT_ETERU_DEPS;
}

/** 环境快照（允许单测覆盖 env 而不必污染模块单例）。 */
export function readCastEnv(def) {
  ensureCdMap();
  return {
    paused: !!world.paused,
    talkActive: !!(story.talkId || story.choices),
    dead: !!combat.dead,
    inCar: !!vehicle.inCar,
    mp: combat.mp,
    cd: getEteruCd(def.key),
    lock: !!world.lock,
    castBusy: !!world.cast,
    pending: pendingKeys.has(def.key),
  };
}

function ensureCdMap() {
  if (!combat.eteruCds || typeof combat.eteruCds !== 'object') combat.eteruCds = {};
  return combat.eteruCds;
}

export function getEteruCd(key) {
  return Math.max(0, ensureCdMap()[key] || 0);
}

export function tickEteruCooldowns(dt) {
  const map = ensureCdMap();
  for (const k in map) {
    const v = map[k] || 0;
    if (v > 0) map[k] = Math.max(0, v - dt);
  }
}

/** 评估能否释放某术法（纯判定逻辑 + 可注入 env）。 */
export function evaluateEteruCast(key, env = null, restrained = false) {
  const def = typeof key === 'object' && key ? key : (ETERU_SKILL_BY_KEY[String(key)] || ETERU_SKILL_BY_CODE[String(key)]);
  if (!def) return { ok: false, silent: true, def: null };
  const e = env || readCastEnv(def);
  if (e.paused || e.talkActive || e.dead || e.inCar) return { ok: false, silent: true, def };
  if (restrained) return { ok: false, restraint: true, def };
  if (e.lock || e.castBusy || e.pending) return { ok: false, silent: true, def };
  const unlock = eteruUnlockStatus(def, e.unlockCtx);
  if (!unlock.ok) return { ok: false, silent: true, locked: true, def }; // 未习得术法按键静默忽略，不弹解锁指引 toast
  if (e.cd > 0.01) return { ok: false, silent: true, def };
  if (def.id === 'meteorFall') {
    const left = typeof e.meteorLifeLeft === 'number' ? e.meteorLifeLeft : getMeteorLifeLeft();
    if (left < 1) return { ok: false, lifeExhausted: true, reason: '一生十次已尽，无法再施展', def };
  }
  if (def.costMat && matCount(def.costMat) < 1) {
    return {
      ok: false,
      noToken: true,
      reason: `没有陨星令 · ${def.name}每次释放消耗 1 枚陨星令（背包材料页用陨星残铁 ×2 合成）`,
      def,
    };
  }
  if (e.mp < def.mp) return { ok: false, reason: `蓝不够 · ${def.name}需要 ${def.mp} 蓝`, def };
  return { ok: true, def };
}

function payCost(def) {
  ensureCdMap()[def.key] = def.cd;
  combat.mp = Math.max(0, combat.mp - def.mp);
  if (def.costMat) takeMat(def.costMat, 1);
  if (def.id === 'meteorFall') consumeMeteorLifeUse();
}

function refundCost(def) {
  const map = ensureCdMap();
  map[def.key] = 0;
  combat.mp = Math.min(defaultDeps().maxMp(), combat.mp + def.mp);
  if (def.costMat) giveMat(def.costMat, 1);
  if (def.id === 'meteorFall') refundMeteorLifeUse();
}

function respawnDelay(spec) {
  const rs = spec.respawnSec;
  if (rs && rs.length >= 2) return rs[0] + Math.random() * (rs[1] - rs[0]);
  return 16 + Math.random() * 14;
}

/** 单只怪物的伤害/扣血/僵直/死亡掉落（与 sim.js 普攻和灼烧块逐项一致，由外层每波调用一次）。 */
function damageOneMonster(m, spec, mult, opts, deps) {
  if (!isMonsterTargetable(m) || m.hp == null) return null;
  const atk = deps.atk();
  const canCrit = opts.canCrit !== false;
  const hit = canCrit ? deps.rollHit(atk * mult, spec.def || 0) : { dmg: deps.rollDot(atk * mult, spec.def || 0), crit: false };
  let dmg = hit.dmg;
  let crit = !!hit.crit && canCrit;
  if (m.kind === 'guest' && m.guarded) {
    dmg = Math.max(1, Math.round(dmg * 0.22));
    crit = false;
  }
  m.hp -= dmg;
  m.hurt = crit ? 0.58 : opts.isDot ? 0.28 : 0.5;
  // 直伤术法给活着的目标怪挂局部顿帧（DoT 持续灼烧不顿怪，避免持续伤害把怪锁死）
  if (!opts.isDot && m.hp > 0) {
    m.hitstop = Math.max(m.hitstop || 0, monsterHitstopForHit({ mult, crit, guarded: m.kind === 'guest' && m.guarded }));
  }
  if (opts.stun) m.stun = Math.max(m.stun || 0, opts.stun);
  else if (!opts.isDot) m.stun = Math.max(m.stun || 0, mult >= 1.5 ? 0.12 : 0.07);

  const face = opts.faceYaw ?? 0;
  if (opts.isDot) {
    deps.spawnFloat(m.x, m.y + 1.45 * (spec.scale || 1), m.z, `${dmg}`, '#ff8a3a', 1, { style: 'dot' });
  } else {
    deps.noteHit(m.x, m.y + 1.05, m.z, Math.sin(face), Math.cos(face), crit);
    deps.spawnFloat(m.x, m.y + 1.55 * (spec.scale || 1), m.z, `${dmg}`, opts.color || '#ffe08a', 1, {
      style: crit ? 'crit' : 'skill',
      label: opts.floatLabel ? (crit ? `${opts.floatLabel}暴击` : opts.floatLabel) : (crit ? '暴击' : ''),
      life: opts.floatLife,
      crit,
    });
  }

  if (m.hp <= 0) {
    m.dead = true;
    m.hitstop = 0;
    m.fade = DEATH_FADE_SEC;
    m.respawn = respawnDelay(spec);
    deps.gainXp(spec.xp || 0);
    deps.rollDrops(spec.drop, m.x, m.z);
    deps.rollStoryMats(spec.storyDrop);
    rollMeteorIronDrop(m, spec);
    return { dmg, crit, killed: true };
  }
  return { dmg, crit, killed: false };
}

/** 对一波术法伤害做几何判定并结算。返回命中数/击杀数。 */
export function applyDamageWave(def, wave, ctx, deps = defaultDeps(), opts = {}) {
  const monsters = deps.monsters();
  let hits = 0, kills = 0;
  for (const m of monsters) {
    if (!isMonsterTargetable(m)) continue;
    const spec = deps.specOf(m);
    if (!spec) continue;
    const bodyR = (spec.radius || 0.5) * (spec.scale || 1);
    // selfCircle 也使用按下技能时锁定的 ctx.ox/oz，与脚下冰环视觉严格同心（不受硬直期击退微扰影响）
    if (!waveHitsMonster(wave, ctx, m, bodyR, null)) continue;
    const r = damageOneMonster(m, spec, wave.mult, {
      canCrit: wave.canCrit,
      stun: wave.stun,
      color: def.color,
      faceYaw: ctx.yaw,
      isDot: false,
      floatLabel: wave.floatLabel,
      floatLife: wave.floatLife,
    }, deps);
    if (r) {
      hits++;
      if (r.killed) kills++;
    }
  }
  if (hits > 0 && !opts.skipBang) {
    bang({
      shake: Math.min(0.65, 0.2 + wave.mult * 0.06),
      stop: HITSTOP.hit,
    });
  }
  return { hits, kills };
}

/* ---------------- 并行术法运行实例 + 灼烧坑 + 特效生命周期 ---------------- */

let visualCfg = {
  castByCode: {},
  attachCast: null,
};

export function configureEteruVisuals(cfg) {
  visualCfg = { ...visualCfg, ...cfg };
}

let activeRuns = [];
let activePits = [];
// Eteru 术法 stage 对象池：避免每次释放全量 createEffectById 建材质与 dispose；按 stage.id 分桶，每桶空闲上限 2 件。
const stagePool = new Map();
const STAGE_POOL_MAX_PER_ID = 2;
let _tickNextRuns = [];
let runSeq = 1;
const pendingKeys = new Set();
let vfxModulePromise = null;
let zoomRun = null;
const runSubs = new Set();

function notifyRuns() {
  const snap = activeRuns.slice();
  for (const fn of runSubs) {
    try {
      fn(snap);
    } catch {
      // 订阅方卸载后不抛错
    }
  }
}

export function getEteruRenderSnapshot() {
  return { runs: activeRuns.slice(), pits: activePits.slice() };
}

export function subscribeEteruRuns(fn) {
  runSubs.add(fn);
  return () => runSubs.delete(fn);
}

export function getActiveEteruRuns() {
  return activeRuns.slice();
}

export function getActiveEteruPits() {
  return activePits.slice();
}

export function subscribeEteruState(fn) {
  runSubs.add(fn);
  return () => runSubs.delete(fn);
}

function loadVfxModule() {
  if (!vfxModulePromise) vfxModulePromise = import('./eteruSkills.js');
  return vfxModulePromise;
}

function clearRunCast(run) {
  if (run?.cast && world.cast === run.cast) world.cast = null;
}

function disposeRun(run) {
  if (!run || run.disposed) return;
  run.disposed = true;
  if (zoomRun === run) {
    zoomRun = null;
    world.eteruCamPull = 0;
  }
  clearRunCast(run);
  for (const item of run.items) {
    releaseStageEffectToPool(item.stage.id, item.fx);
  }
  run.items = [];
}

function createFreshStageEffect(stageId, createEffectById) {
  return createEffectById(stageId, {
    lod: 1,
    settings: { style: 'cinematic', lod: 1 },
  });
}

/** 从池取某 stage.id 特效实例（无空闲则新建；参数与原版完全一致的 cinematic lod:1 配置）。 */
export function acquireStageEffect(stageId, createEffectById) {
  const bucket = stagePool.get(stageId);
  let fx = null;
  while (bucket && bucket.length) {
    const candidate = bucket.pop();
    if (candidate && !candidate.__disposed && candidate.group) { fx = candidate; break; }
  }
  if (!fx) fx = createFreshStageEffect(stageId, createEffectById);
  if (fx.group) fx.group.visible = false;
  return fx;
}

/** 把不用的 stage 特效实例归还空闲池（先隐藏待机）；桶满则立即 dispose 释放显存。 */
export function releaseStageEffectToPool(stageId, fx) {
  if (!fx) return;
  if (fx.group) fx.group.visible = false;
  let bucket = stagePool.get(stageId);
  if (!bucket) { bucket = []; stagePool.set(stageId, bucket); }
  if (bucket.length < STAGE_POOL_MAX_PER_ID && !fx.__disposed) {
    bucket.push(fx);
    return;
  }
  try { fx.dispose?.(); fx.__disposed = true; } catch (err) { void err; }
}

/** 清空全部空闲池实例并 dispose（切图/清场调用，防显存与 JS 引用跨场景驻留）。 */
function disposeStagePool() {
  for (const bucket of stagePool.values()) {
    for (const fx of bucket) {
      try { fx.dispose?.(); fx.__disposed = true; } catch (err) { void err; }
    }
  }
  stagePool.clear();
}

/** 供 idle 预热使用：确保某 stage.id 池内至少有 1 个空闲实例，返回该实例 fx（已入池、visible=false）。 */
export function ensureStagePooledInstance(stageId, createEffectById) {
  const bucket = stagePool.get(stageId);
  if (bucket && bucket.length > 0) return bucket[0];
  const fx = createFreshStageEffect(stageId, createEffectById);
  releaseStageEffectToPool(stageId, fx);
  return fx;
}

/** 闲时预热补池：把某 stage.id 池内空闲数补到 targetCount（封顶 STAGE_POOL_MAX_PER_ID=2），只返回本次新建的实例（已满则返回 null）。 */
export function topUpStagePoolForWarmup(stageId, createEffectById, targetCount = 1) {
  const target = Math.max(1, Math.min(STAGE_POOL_MAX_PER_ID, Math.round(targetCount) || 1));
  let bucket = stagePool.get(stageId);
  if (bucket && bucket.length >= target) return null;
  if (!bucket) { bucket = []; stagePool.set(stageId, bucket); }
  const fx = createFreshStageEffect(stageId, createEffectById);
  if (fx?.group) fx.group.visible = false;
  bucket.push(fx);
  return fx;
}

/** 测试与预热检查用：当前各 stage.id 空闲实例总数。 */
export function getStagePoolIdleCount(stageId) {
  const b = stagePool.get(stageId);
  return b ? b.length : 0;
}

function buildVisualItems(run, createEffectById) {
  const items = [];
  const { ctx, def } = run;
  for (const stage of def.stages || []) {
    const fx = acquireStageEffect(stage.id, createEffectById);
    let px, pz, ry;
    if (stage.followTarget) {
      // 目标锚定：精确放在锁定落点 + 小幅阵形偏移（与伤害圆完全重合）
      const dx = stage.dx || 0, dz = stage.dz ?? 0;
      px = ctx.tx + Math.sin(ctx.yaw) * dz + Math.cos(ctx.yaw) * dx;
      pz = ctx.tz + Math.cos(ctx.yaw) * dz - Math.sin(ctx.yaw) * dx;
      ry = ctx.yaw + (stage.turn || 0);
    } else {
      // 人物朝向锚定：用施法瞬间锁定的原点与朝向（收势后玩家走开也不带偏剑气）
      const forward = stage.forward ?? 0;
      const lateral = stage.lateral ?? 0;
      px = ctx.ox + Math.sin(ctx.yaw) * forward + Math.cos(ctx.yaw) * lateral;
      pz = ctx.oz + Math.cos(ctx.yaw) * forward - Math.sin(ctx.yaw) * lateral;
      ry = ctx.yaw + (stage.turn || 0);
    }
    const py = depsSafeTerrainY(px, pz);
    fx.setTransform?.(stage.scale ?? 1, 0, 1, 1, 1);
    fx.group.position.set(px, py, pz);
    fx.group.rotation.y = ry;
    fx.group.visible = false;
    items.push({ stage, fx, started: false });
  }
  return items;
}

function depsSafeTerrainY(x, z) {
  try {
    return terrainHeight(x, z);
  } catch {
    return 0;
  }
}

/**
 * 释放一个术法（PC 按键与手机术法盘共用入口）。
 * 立即扣蓝/进 CD/播施法动作/开始伤害波计时；视觉特效异步装载到同一 run 上并行播放。
 */
export function requestEteruSkill(key, opts = {}) {
  const def = typeof key === 'object' && key ? key : (ETERU_SKILL_BY_KEY[String(key)] || ETERU_SKILL_BY_CODE[String(key)]);
  if (!def) return { ok: false, silent: true };
  const deps = opts.deps || defaultDeps();
  const env = opts.env || readCastEnv(def);
  const evalRes = evaluateEteruCast(def, env, env.restrained ?? false);
  if (!evalRes.ok) {
    if (evalRes.reason) {
      combat.toast = evalRes.reason;
      combat.toastAge = 1.8;
    }
    return evalRes;
  }
  if (opts.skipRestraint !== true) {
    // 真实环境下检查剧情收势钩子（测试可注入 env.restrained 或 opts.checkRestraint=false 纯测逻辑）
    if (opts.checkRestraint !== false && deps.restrained && deps.restrained(def)) {
      return { ok: false, restraint: true, def };
    }
  }

  const yaw = world.yaw || 0;
  const px = world.x, pz = world.z;
  let tx = px + Math.sin(yaw) * 1.9, tz = pz + Math.cos(yaw) * 1.9;
  let targetMonsterId = null;
  const isGroundSkill = def.mode === 'groundAoe' || def.mode === 'hybrid';
  if (isGroundSkill) {
    const tgt = selectGroundTarget(def.targetRange ?? 12, def.fallbackDist ?? 6, px, pz, yaw, deps.monsters());
    tx = tgt.x;
    tz = tgt.z;
    targetMonsterId = tgt.monsterId;
  }

  payCost(def);
  if (def.id === 'meteorFall') {
    combat.toast = `陨石天降 · 还能施展 ${getMeteorLifeLeft()} 次（一生共 ${METEOR_LIFE_LIMIT} 次）`;
    combat.toastAge = 3.2;
  }
  pendingKeys.add(def.key);

  const usedVisualEnd = def.visualEnd ?? 1;
  const run = {
    id: runSeq++,
    key: def.key,
    def,
    mapId: safeMapId(),
    t: 0,
    visualEnd: usedVisualEnd,
    duration: usedVisualEnd + (def.zoom ? 0.12 + (def.zoom.restore ?? 0.6) : 0.15),
    zoom: def.zoom ? { out: def.zoom.out ?? 0.45, restore: def.zoom.restore ?? 0.6 } : null,
    cast: { clip: def.cast || (visualCfg.castById && visualCfg.castById[def.id]) || visualCfg.castByCode[def.code] || 'SealCast', t: 0, duration: eteruCastTime(usedVisualEnd) },
    ctx: { ox: px, oz: pz, yaw, tx, tz, targetMonsterId },
    items: [],
    fired: new Set(),
    disposed: false,
  };

  activeRuns = [...activeRuns, run];
  if (run.zoom) {
    zoomRun = run;
    world.eteruCamPull = 0;
  }
  if (typeof visualCfg.attachCast === 'function') visualCfg.attachCast(run);
  else world.cast = run.cast;
  notifyRuns();

  if (opts.skipVisuals) {
    pendingKeys.delete(def.key);
    return { ok: true, def, run, target: { x: tx, z: tz, monsterId: targetMonsterId } };
  }

  loadVfxModule()
    .then(({ createEffectById }) => {
      pendingKeys.delete(def.key);
      if (run.disposed || opts.skipVisuals) return;
      try {
        const items = buildVisualItems(run, createEffectById);
        if (run.disposed) {
          for (const it of items) it.fx.dispose?.();
          return;
        }
        run.items = items;
        // 同步精确时长（不改变已经进行的 cast duration，以免硬直忽长忽短）
        notifyRuns();
      } catch (err) {
        console.error('[eteru] visual build failed', err);
      }
    })
    .catch((err) => {
      pendingKeys.delete(def.key);
      if (run.disposed) return;
      console.error('[eteru] failed to load skills module', err);
      disposeRun(run);
      activeRuns = activeRuns.filter((r) => r !== run);
      refundCost(def);
      combat.toast = `术法特效加载失败：${def.name}（已退还蓝耗）`;
      combat.toastAge = 2.6;
      notifyRuns();
    });

  return { ok: true, def, run, target: { x: tx, z: tz, monsterId: targetMonsterId } };
}

function safeMapId() {
  try {
    return getMapId();
  } catch {
    return null;
  }
}

function stepPits(dt, deps) {
  if (!activePits.length) return;
  const keep = [];
  for (const pit of activePits) {
    if (pit.mapId != null && safeMapId() !== pit.mapId) continue;
    pit.age += dt;
    if (pit.age >= pit.life) continue;
    pit.timer += dt;
    while (pit.timer >= pit.tick) {
      pit.timer -= pit.tick;
      for (const m of deps.monsters()) {
        if (!isMonsterTargetable(m)) continue;
        const spec = deps.specOf(m);
        if (!spec) continue;
        const bodyR = (spec.radius || 0.5) * (spec.scale || 1);
        if (Math.hypot(m.x - pit.x, m.z - pit.z) <= pit.r + bodyR) {
          damageOneMonster(m, spec, pit.perTickMult, { canCrit: false, isDot: true, color: pit.color }, deps);
        }
      }
    }
    keep.push(pit);
  }
  if (keep.length !== activePits.length) {
    activePits = keep;
    notifyRuns();
  }
}

/** 每帧驱动（由 EteruSkillFx 的 useFrame 调用）。菜单暂停时术法计时与特效一起冻结。 */
export function tickEteruRuntime(dt, opts = {}) {
  if (world.paused) return;
  const dtC = Math.min(dt, 0.05);
  tickEteruCooldowns(dtC);
  // 冷却必须先走；无运行实例且无残留火坑时直接返回，不建 deps 闭包也不建 nextRuns 数组
  if (!activeRuns.length && !activePits.length) return;
  const deps = opts.deps || defaultDeps();

  let changed = false;
  const nextRuns = _tickNextRuns;
  nextRuns.length = 0;
  for (const run of activeRuns) {
    if (run.disposed) continue;
    if (run.mapId != null && safeMapId() !== run.mapId) {
      disposeRun(run);
      changed = true;
      continue;
    }
    run.t += dtC;
    if (run.cast && world.cast === run.cast) {
      if (run.t >= run.cast.duration) {
        clearRunCast(run);
      } else {
        run.cast.t = run.t;
      }
    }
    if (run.zoom && (zoomRun === run || !zoomRun || zoomRun.disposed)) {
      zoomRun = run;
      const z = run.zoom;
      const restoreStart = run.visualEnd + 0.12;
      let pull;
      if (run.t <= z.out) pull = smooth01(run.t / z.out);
      else if (run.t <= restoreStart) pull = 1;
      else pull = 1 - smooth01((run.t - restoreStart) / z.restore);
      world.eteruCamPull = Math.max(0, Math.min(1, pull));
    }

    // 各波伤害结算：
    const waves = run.def.waves || [];
    for (let i = 0; i < waves.length; i++) {
      const wave = waves[i];
      if (run.fired.has(i) || run.t < wave.at) continue;
      run.fired.add(i);
      applyDamageWave(run.def, wave, run.ctx, deps);
      if (wave.dot) {
        activePits = [...activePits, {
          x: run.ctx.tx,
          z: run.ctx.tz,
          r: wave.dot.radius,
          age: 0,
          life: wave.dot.duration,
          timer: 0,
          tick: wave.dot.tick || 0.5,
          perTickMult: wave.dot.dpsMult * (wave.dot.tick || 0.5),
          color: run.def.color,
          mapId: run.mapId,
        }];
        changed = true;
      }
    }

    // 视觉 stage 播放：
    const timeline = run.t * run.def.speed;
    for (const item of run.items) {
      const at = item.stage.at || 0;
      if (timeline < at) continue;
      if (!item.started) {
        item.started = true;
        item.fx.group.visible = true;
      }
      item.fx.update(timeline - at);
    }

    if (run.t > run.duration) {
      disposeRun(run);
      changed = true;
    } else {
      nextRuns.push(run);
    }
  }
  if (changed) {
    // slice 出新数组赋给 activeRuns，复用 scratch 数组本身下轮继续复用，消除无变化时每帧 new 空数组
    activeRuns = nextRuns.slice();
    notifyRuns();
  }
  stepPits(dtC, deps);
}

function smooth01(x) {
  const v = Math.max(0, Math.min(1, x));
  return v * v * (3 - 2 * v);
}

/** 场景卸载/测试清理：释放全部运行中的术法与灼烧坑。 */
export function clearAllEteruRuntime() {
  for (const run of activeRuns) disposeRun(run);
  disposeStagePool();
  activeRuns = [];
  activePits = [];
  pendingKeys.clear();
  zoomRun = null;
  world.eteruCamPull = 0;
  notifyRuns();
}

