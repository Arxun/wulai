import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { endStoryFx } from '../storyFxStore';
import { FxLight } from '../FxLight';
import { spawnImpact } from '../../skills/fx/impacts';
import { driveSlash, makeArcGeometry, makeSlashMaterial } from '../../skills/fx/fxKit';

/**
 * 素材库刀光技能演出：三道剑气连斩从 from 斩向 at，每道命中带真实 chop 落地裂纹与火星。
 * 注意所有子网格 position 都用相对外层 group（inst.x/y/z）的局部坐标。
 */
const { clamp } = THREE.MathUtils;

export default function SwordQiSlash({ inst }) {
  const t = useRef(0);
  const fired = useRef([false, false, false]);
  const arcs = [useRef(), useRef(), useRef()];
  const light = useRef();

  // 相对组原点的起点偏移；终点就是局部 (0, y, 0)
  const rel = useMemo(() => {
    const lx = (inst.fromX ?? inst.x) - inst.x;
    const lz = (inst.fromZ ?? inst.z) - inst.z;
    const yaw = Math.atan2(-lx, -lz); // 从起点指向局部 (0,0) 的方向
    return { lx, lz, yaw };
  }, [inst.x, inst.z, inst.fromX, inst.fromZ]);

  const geo = useMemo(
    () => [0, 1, 2].map(() => makeArcGeometry({ inner: 0.8, outer: 1.45, from: -1.05, to: 1.05, segs: 40, plane: 'face' })),
    [],
  );
  const mat = useMemo(
    () => [0, 1, 2].map(() => makeSlashMaterial({ color: '#bfe8ff', hot: '#fff8dc', flow: 7 })),
    [],
  );

  useEffect(
    () => () => {
      geo.forEach((g) => g.dispose());
      mat.forEach((m) => m.dispose());
    },
    [geo, mat],
  );

  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.06);
    const time = t.current;
    let glow = 0;
    for (let i = 0; i < 3; i++) {
      const start = 0.05 + i * 0.2;
      const fly = clamp((time - start) / 0.28, 0, 1);
      const fade = 1 - clamp((time - start - 0.34) / 0.5, 0, 1);
      const m = arcs[i].current;
      if (m) {
        const ease = 1 - (1 - fly) * (1 - fly);
        const remain = 1 - ease; // 起点 remain=1 → 终点 remain=0
        const lateral = (i - 1) * 0.85;
        m.position.set(
          rel.lx * remain + Math.cos(rel.yaw) * lateral,
          1.05 + (i === 1 ? 0.4 : 0) + Math.sin(fly * Math.PI) * 0.25,
          rel.lz * remain - Math.sin(rel.yaw) * lateral,
        );
        m.rotation.set(0, rel.yaw + Math.PI / 2, (i - 1) * 0.5 + fly * 0.8);
        m.scale.setScalar(0.9 + fly * 0.65);
        m.visible = time >= start && fade > 0.01;
        driveSlash(mat[i], Math.min(1, fly * 1.7), 0.95, (1 - fade) * 0.8, fade * 0.95, time);
        glow += m.visible ? fade : 0;
      }
      if (!fired.current[i] && time >= start + 0.26) {
        fired.current[i] = true;
        const ox = Math.cos(rel.yaw) * (i - 1) * 0.85;
        const oz = -Math.sin(rel.yaw) * (i - 1) * 0.85;
        spawnImpact({ x: inst.x + ox, z: inst.z + oz, yaw: rel.yaw, kind: 'chop', weapon: 'iron', power: 1.15 });
      }
    }
    if (light.current) light.current.intensity = glow * 6;
    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <group position={[inst.x, inst.y, inst.z]}>
      {geo.map((g, i) => (
        <mesh key={i} ref={arcs[i]} geometry={g} material={mat[i]} visible={false} />
      ))}
      <FxLight ref={light} color="#bfe8ff" intensity={0} distance={9} decay={2} position={[0, 1.2, 0]} />
    </group>
  );
}
