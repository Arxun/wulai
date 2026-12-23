import { combat, takeHit, world } from '../stores/combatStore';
import { ASK, ASK_RADIUS } from '../maps/ch4-qingshan/layout';

/**
 * 请山台祈请共鸣。站在台心上涨，离开或挨打下降。
 * 不是击杀战：共鸣到 100 才算把话说完。
 */

const PHASE = [
  null,
  // 涨得快、掉得慢：台心 3.0%/秒，离台只回 1.5%/秒
  { rise: 3.0, drain: 1.5, hit: 8, sealEvery: 12, sealCount: 2, quakeEvery: 9, quakeWarn: 1.2, floor: 0, cap: 35 },
  { rise: 2.7, drain: 1.8, hit: 9, sealEvery: 10, sealCount: 3, quakeEvery: 8, quakeWarn: 1.0, floor: 35, cap: 70 },
  { rise: 2.4, drain: 2.4, hit: 12, sealEvery: 8, sealCount: 3, quakeEvery: 7, quakeWarn: 0.8, floor: 70, cap: 100 },
];

export const rite = {
  on: false,
  value: 0,
  phase: 1,
  seals: [],
  quake: null,
  said78: false,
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
  sealWait = 3.5;
  quakeWait = 5.5;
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
  finish = null;
  phaseHook = null;
  bump();
}

export function resetRiteToPhase() {
  const spec = PHASE[rite.phase] || PHASE[1];
  rite.value = spec.floor;
  rite.seals = [];
  rite.quake = null;
  sealWait = 2.4;
  quakeWait = 4;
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
      r: 3,
      life: 12,
    });
  }
  rite.seals = seals;
}

export function tickRite(dt) {
  if (!rite.on || world.paused || combat.dead) return;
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
