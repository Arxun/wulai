import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { combat, world } from '../../stores/combatStore';
import { terrainHeight } from '../../maps/ground';

/**
 * Eteru-ThreeJS-VFX 技能动画测试入口（按 1~6 在任意地图里触发）。
 *
 * 特效模块是 Eteru 按预设导出的单个包（Apache-2.0，来源与许可见同目录
 * LICENSE / NOTICE / THIRD_PARTY.md），全部按需动态加载，避免把 1.8MB 的
 * VFX 运行时塞进游戏的初始加载。
 *
 * 数字键映射：
 *   1 Wind Slash          风刃斩
 *   2 Frost Nova          冰霜新星
 *   3 Summit Thunderstorm 雷暴落顶
 *   4 Judgment from Heaven 天罚光裁
 *   5 Heart of the Asteroid 陨石天降
 *   6 Firmament Cleaver   裂天斩
 */
export const ETERU_SKILLS = [
  { code: 'Digit1', key: '1', id: 277, name: '风刃斩', scale: 1.15, offset: 1.2 },
  { code: 'Digit2', key: '2', id: 454, name: '冰霜新星', scale: 1.0, offset: 0 },
  { code: 'Digit3', key: '3', id: 4785, name: '雷暴落顶', scale: 0.75, offset: 1.5 },
  { code: 'Digit4', key: '4', id: 4561, name: '天罚光裁', scale: 0.45, offset: 2.0 },
  { code: 'Digit5', key: '5', id: 4601, name: '陨石天降', scale: 0.36, offset: 2.4 },
  { code: 'Digit6', key: '6', id: 4721, name: '裂天斩', scale: 0.7, offset: 2.0 },
];

const CODE_TO_SKILL = new Map(ETERU_SKILLS.map((s) => [s.code, s]));

function disposeFx(state) {
  if (!state || state.disposed) return;
  state.disposed = true;
  state.fx.dispose?.();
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
      try {
        const { createEffectById } = await import('./eteruSkills.js');
        if (!alive || mySeq !== seq.current) return;
        const fx = createEffectById(skill.id, {
          lod: 1,
          settings: { style: 'cinematic', lod: 1 },
        });
        const fxState = { fx, skill, t: 0, seq: mySeq };
        const fxGroup = fx.group;
        const yaw = world.yaw || 0;
        const ox = Math.sin(yaw) * skill.offset;
        const oz = Math.cos(yaw) * skill.offset;
        const px = world.x + ox;
        const pz = world.z + oz;
        const py = terrainHeight(px, pz);
        fx.setTransform?.(skill.scale, 0, 1, 1, 1);
        fxGroup.position.set(px, py, pz);
        fxGroup.rotation.y = yaw;
        fx.update(0);
        combat.toast = `Eteru ${skill.key} · ${skill.name}`;
        combat.toastAge = 2.2;
        activeRef.current = fxState;
        if (alive) setActive(fxState);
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
        disposeFx(activeRef.current);
        activeRef.current = null;
      }
    };
  }, []);

  useFrame((_, dt) => {
    const cur = activeRef.current;
    if (!cur) return;
    cur.t += Math.min(dt, 0.05);
    cur.fx.update(cur.t);
    const dur = cur.fx.duration || 2;
    if (cur.t > dur + 0.15) {
      disposeFx(cur);
      activeRef.current = null;
      setActive((prev) => (prev === cur ? null : prev));
    }
  });

  useEffect(() => {
    if (!active) return undefined;
    return () => {
      if (activeRef.current !== active) disposeFx(active);
    };
  }, [active]);

  if (!active) return null;
  return <primitive object={active.fx.group} />;
}
