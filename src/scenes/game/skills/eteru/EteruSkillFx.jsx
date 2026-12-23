import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { combat, world } from '../../stores/combatStore';
import { terrainHeight } from '../../maps/ground';

/**
 * Eteru-ThreeJS-VFX 技能动画测试入口（按 1~8 在任意地图里触发）。
 *
 * 特效模块是 Eteru 按预设导出的单个包（Apache-2.0，来源与许可见同目录
 * LICENSE / NOTICE / THIRD_PARTY.md），全部按需动态加载，避免把 1.8MB 的
 * VFX 运行时塞进游戏的初始加载。
 *
 * 数字键映射：
 *   1 Wind Slash            风刃斩
 *   2 Frost Nova            冰霜新星
 *   3 Summit Thunderstorm   雷暴落顶
 *   4 Judgment from Heaven  天罚光裁
 *   5 Heart of the Asteroid 陨石天降
 *   6 Firmament Cleaver     裂天斩
 *   7 霜岚·双刃（自编）：两道交错风刃 + 冰霜新星
 *   8 天裂·雷殛（自编）：三叠裂隙 + 垂直雷柱 + 落雷
 *
 * 7/8 是拼装招式：同一时刻只保留一套技能；每个 stage 有独立的出现时间、
 * 位置、缩放和朝向，由 useFrame 分阶段 update，整体结束后统一 dispose。
 * speed 是整套技能（含 stage 延迟）的播放倍率，>1 即施法更快。
 */
const ETERU_SKILLS = [
  { code: 'Digit1', key: '1', name: '风刃斩', speed: 1.8, cast: 'SealCast', stages: [{ id: 277, at: 0, scale: 1.15, forward: 1.2 }] },
  { code: 'Digit2', key: '2', name: '冰霜新星', speed: 1.8, cast: 'SealCast', stages: [{ id: 454, at: 0, scale: 1.0, forward: 0 }] },
  { code: 'Digit3', key: '3', name: '雷暴落顶', speed: 2.0, cast: 'MountainCast', stages: [{ id: 4785, at: 0, scale: 0.75, forward: 1.5 }] },
  { code: 'Digit4', key: '4', name: '天罚光裁', speed: 2.5, cast: 'SealCast', stages: [{ id: 4561, at: 0, scale: 0.45, forward: 2.0 }] },
  { code: 'Digit5', key: '5', name: '陨石天降', speed: 2.6, cast: 'MountainCast', zoom: { out: 0.45, restore: 0.6 }, stages: [{ id: 4601, at: 0, scale: 2.16, forward: 3.0 }] },
  { code: 'Digit6', key: '6', name: '裂天斩', speed: 2.4, cast: 'MountainCast', stages: [{ id: 4721, at: 0, scale: 1.0, forward: 2.8 }] },
  {
    code: 'Digit7',
    key: '7',
    name: '霜岚·双刃',
    speed: 1.8,
    cast: 'SealCast',
    stages: [
      { id: 277, at: 0, scale: 0.9, forward: 1.6, lateral: -0.6, turn: 0.4 },
      { id: 277, at: 0.14, scale: 0.9, forward: 1.75, lateral: 0.6, turn: -0.4 },
      { id: 454, at: 0.3, scale: 1.2, forward: 1.9 },
    ],
  },
  {
    code: 'Digit8',
    key: '8',
    name: '天裂·雷殛',
    speed: 2.2,
    cast: 'MountainCast',
    stages: [
      { id: 4722, at: 0, scale: 0.85, forward: 3.0 },
      { id: 4786, at: 0.12, scale: 1.0, forward: 2.4 },
      { id: 4787, at: 0.52, scale: 1.0, forward: 2.8 },
    ],
  },
];

const CODE_TO_SKILL = new Map(ETERU_SKILLS.map((s) => [s.code, s]));

// 施法动作很快收势：按技能可见时长取 40%，夹在 0.4~1.0 秒。
// 收势后人物立刻能动，特效继续播完，不会站着挨打。
const CAST_MIN = 0.4;
const CAST_MAX = 1;
function castTime(visualEnd) {
  return Math.min(CAST_MAX, Math.max(CAST_MIN, visualEnd * 0.4));
}

function smoothstep01(k) {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
}

function clearCast(run) {
  if (run?.cast && world.cast === run.cast) world.cast = null;
}

function disposeRun(run) {
  if (!run || run.disposed) return;
  run.disposed = true;
  if (run.zoom) world.eteruCamPull = 0;
  clearCast(run);
  for (const item of run.items) {
    try {
      item.fx.dispose?.();
    } catch (err) {
      console.warn('[eteru] dispose failed', err);
    }
  }
}

function createRun(skill, createEffectById) {
  const baseYaw = world.yaw || 0;
  const speed = skill.speed ?? 1;
  const items = [];
  try {
    for (const stage of skill.stages) {
      const fx = createEffectById(stage.id, {
        lod: 1,
        settings: { style: 'cinematic', lod: 1 },
      });
      const forward = stage.forward ?? 0;
      const lateral = stage.lateral ?? 0;
      const px = world.x + Math.sin(baseYaw) * forward + Math.cos(baseYaw) * lateral;
      const pz = world.z + Math.cos(baseYaw) * forward - Math.sin(baseYaw) * lateral;
      const py = terrainHeight(px, pz);
      fx.setTransform?.(stage.scale ?? 1, 0, 1, 1, 1);
      fx.group.position.set(px, py, pz);
      fx.group.rotation.y = baseYaw + (stage.turn ?? 0);
      fx.group.visible = false;
      items.push({ stage, fx, started: false });
    }
  } catch (err) {
    for (const item of items) item.fx.dispose?.();
    throw err;
  }
  const visualEnd = Math.max(...items.map((item) => (item.stage.at || 0) + (item.fx.duration || 2))) / speed;
  const zoom = skill.zoom
    ? { out: skill.zoom.out ?? 0.45, restore: skill.zoom.restore ?? 0.6 }
    : null;
  // 有镜头拉远的技能：效果结束后才开始还原镜头，所以运行时间要把还原段算进去
  const duration = visualEnd + (zoom ? 0.12 + zoom.restore : 0.15);
  // 施法动作时长 = 0.4~1s 的快速收势，不跟着整段特效拖住人物
  const cast = skill.cast ? { clip: skill.cast, t: 0, duration: castTime(visualEnd) } : null;
  return { skill, speed, t: 0, visualEnd, zoom, duration, cast, items, disposed: false };
}

export default function EteruSkillFx() {
  const [active, setActive] = useState(null);
  const activeRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let alive = true;
    const onKeyDown = async (event) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      const skill = CODE_TO_SKILL.get(event.code);
      if (!skill || !alive) return;
      if (world.paused) return;
      event.preventDefault();
      const mySeq = ++seq.current;
      const prev = activeRef.current;
      if (prev) {
        disposeRun(prev);
        activeRef.current = null;
      }
      setActive(null);
      try {
        const { createEffectById } = await import('./eteruSkills.js');
        if (!alive || mySeq !== seq.current) return;
        const run = createRun(skill, createEffectById);
        world.cast = run.cast;
        combat.toast = `Eteru ${skill.key} · ${skill.name}`;
        combat.toastAge = 2.2;
        activeRef.current = run;
        if (alive) setActive(run);
      } catch (err) {
        console.error('[eteru] failed to start effect', err);
        combat.toast = `Eteru 特效加载失败：${skill.name}`;
        combat.toastAge = 2.5;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      alive = false;
      window.removeEventListener('keydown', onKeyDown);
      if (activeRef.current) {
        disposeRun(activeRef.current);
        activeRef.current = null;
      }
    };
  }, []);

  useFrame((_, dt) => {
    const cur = activeRef.current;
    if (!cur) return;
    cur.t += Math.min(dt, 0.05);
    if (cur.cast && world.cast === cur.cast) {
      if (cur.t >= cur.cast.duration) clearCast(cur);
      else cur.cast.t = cur.t;
    }
    if (cur.zoom) {
      const restoreStart = cur.visualEnd + 0.12;
      let pull;
      if (cur.t <= cur.zoom.out) pull = smoothstep01(cur.t / cur.zoom.out);
      else if (cur.t <= restoreStart) pull = 1;
      else pull = 1 - smoothstep01((cur.t - restoreStart) / cur.zoom.restore);
      world.eteruCamPull = Math.max(0, Math.min(1, pull));
    }
    const timeline = cur.t * cur.speed;
    for (const item of cur.items) {
      const at = item.stage.at || 0;
      if (timeline < at) continue;
      if (!item.started) {
        item.started = true;
        item.fx.group.visible = true;
      }
      item.fx.update(timeline - at);
    }
    if (cur.t > cur.duration) {
      disposeRun(cur);
      activeRef.current = null;
      setActive((prev) => (prev === cur ? null : prev));
    }
  });

  useEffect(() => {
    if (!active) return undefined;
    return () => {
      if (activeRef.current !== active) disposeRun(active);
    };
  }, [active]);

  if (!active) return null;
  return (
    <>
      {active.items.map((item, i) => (
        <primitive key={i} object={item.fx.group} />
      ))}
    </>
  );
}
