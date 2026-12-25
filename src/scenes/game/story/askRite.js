import { combat, takeHit, world } from '../stores/combatStore';
import { ASK, ASK_RADIUS } from '../maps/ch4-qingshan/layout';

/**
 * 请山台祈请共鸣。站在台心上涨，离开或挨打下降。
 * 不是击杀战：共鸣到 100 才算把话说完。
 */

// 快节奏祈请：纯站台约 12.5 秒充满，正常躲机关 15~19 秒内完成（20 秒内搞定）。
// 涨得快、掉得慢、单次挨打惩罚温和，机关间隔紧凑但预警清晰、符圈不常驻铺满。
const PHASE = [
  null,
  { rise: 8.5, drain: 1.5, hit: 4, sealEvery: 5.5, sealCount: 2, quakeEvery: 5.0, quakeWarn: 1.05, floor: 0, cap: 35 },
  { rise: 8.0, drain: 1.6, hit: 5, sealEvery: 4.8, sealCount: 3, quakeEvery: 4.4, quakeWarn: 0.95, floor: 35, cap: 70 },
  { rise: 7.5, drain: 1.8, hit: 6, sealEvery: 4.0, sealCount: 3, quakeEvery: 3.8, quakeWarn: 0.85, floor: 70, cap: 100 },
];

export const rite = {
  on: false,
  value: 0,
  phase: 1,
  seals: [],
  quake: null,
  said78: false,
  callout: null,
  epoch: 0,
};

const listeners = new Set();
let sealWait = 4;
let quakeWait = 6;
let lastHurt = 0;
let finish = null;
let phaseHook = null;

export function subscribeRite(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function bump() {
  rite.epoch += 1;
  for (const fn of listeners) fn(rite.epoch);
}

export function ritePackKey() {
  return rite.on ? `rite-${rite.phase}` : 'idle';
}

export function startRite(onFinish, onPhase) {
  rite.on = true;
  rite.value = 0;
  rite.phase = 1;
  rite.seals = [];
  rite.quake = null;
  rite.said78 = false;
  rite.callout = null;
  sealWait = 2.2;
  quakeWait = 3.0;
  lastHurt = combat.hurt;
  finish = onFinish;
  phaseHook = onPhase;
  bump();
}

export function stopRite() {
  if (!rite.on && rite.seals.length === 0 && !rite.quake) return;
  rite.on = false;
  rite.seals = [];
  rite.quake = null;
  rite.callout = null;
  finish = null;
  phaseHook = null;
  bump();
}

export function resetRiteToPhase() {
  const spec = PHASE[rite.phase] || PHASE[1];
  rite.value = spec.floor;
  rite.seals = [];
  rite.quake = null;
  sealWait = 1.6;
  quakeWait = 2.2;
}

function inSeal(x, z) {
  return rite.seals.some((s) => Math.hypot(x - s.x, z - s.z) < s.r);
}

function spawnSeals(count) {
  const seals = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rite.value * 0.07;
    seals.push({
      x: ASK.x + Math.cos(a) * 5.1,
      z: ASK.z + Math.sin(a) * 5.1,
      r: 2.8,
      life: 5.5,
    });
  }
  rite.seals = seals;
}

export function tickRite(dt) {
  if (!rite.on || world.paused || combat.dead) return;
  if (rite.callout) {
    rite.callout.age += dt;
    if (rite.callout.age >= 3.2) rite.callout = null;
  }
  const spec = PHASE[rite.phase];
  const dist = Math.hypot(world.x - ASK.x, world.z - ASK.z);
  const inside = dist <= ASK_RADIUS;
  const muffled = inSeal(world.x, world.z);
  if (inside) rite.value += spec.rise * dt * (muffled ? 0.5 : 1);
  else rite.value -= spec.drain * dt;
  rite.value = Math.max(spec.floor, Math.min(100, rite.value));

  if (combat.hurt > lastHurt + 0.01) {
    rite.value = Math.max(spec.floor, rite.value - spec.hit);
  }
  lastHurt = combat.hurt;

  for (const seal of rite.seals) seal.life -= dt;
  rite.seals = rite.seals.filter((s) => s.life > 0);

  sealWait -= dt;
  if (sealWait <= 0) {
    spawnSeals(spec.sealCount);
    sealWait = spec.sealEvery;
  }

  quakeWait -= dt;
  if (!rite.quake && quakeWait <= 0) {
    const a = rite.value * 0.11 + rite.phase;
    rite.quake = {
      x: ASK.x + Math.cos(a) * 5.6,
      z: ASK.z + Math.sin(a) * 5.6,
      r: 4.2,
      warn: spec.quakeWarn,
      life: spec.quakeWarn + 0.35,
    };
    quakeWait = spec.quakeEvery;
  }
  if (rite.quake) {
    rite.quake.life -= dt;
    rite.quake.warn -= dt;
    if (rite.quake.warn <= 0 && !rite.quake.hit) {
      rite.quake.hit = true;
      const d = Math.hypot(world.x - rite.quake.x, world.z - rite.quake.z);
      if (d < rite.quake.r) {
        takeHit(rite.phase === 1 ? 18 : rite.phase === 2 ? 24 : 30);
        rite.value = Math.max(spec.floor, rite.value - spec.hit);
      }
    }
    if (rite.quake.life <= 0) rite.quake = null;
  }

  if (rite.phase === 1 && rite.value >= 35) {
    rite.phase = 2;
    rite.value = Math.max(rite.value, 35);
    phaseHook?.(2);
    bump();
  } else if (rite.phase === 2 && rite.value >= 70) {
    rite.phase = 3;
    rite.value = Math.max(rite.value, 70);
    phaseHook?.(3);
    bump();
  }

  if (rite.phase === 3 && rite.value >= 78 && !rite.said78) {
    rite.said78 = true;
    phaseHook?.(78);
  }

  if (rite.value >= 100) {
    const done = finish;
    stopRite();
    done?.();
  }
}
