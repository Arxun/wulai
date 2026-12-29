import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { terrainHeight } from './heightfield';
import { BLOOD_GATES, isBloodGateOpen, BLOOD_GATE_SINK_DURATION } from './bloodGates';

function BloodSealGateOne({ g }) {
  const y = terrainHeight(g.x, g.z);
  const slabW = (g.ux !== 0 ? g.hd : g.hw) * 2 - 0.04; // 碑体视觉总宽与碰撞 OBB 宽度 1:1
  const crestScale = slabW / 4.58;
  const slabRef = useRef(null);
  const ringRef = useRef(null);
  const sharedRuneMat = useSharedRuneMaterial();
  const initOpen = isBloodGateOpen(g.id);
  const anim = useRef({ opened: initOpen, p: initOpen ? 1 : 0, t0: -1 });

  useFrame(({ clock }) => {
    const openNow = isBloodGateOpen(g.id);
    const st = anim.current;
    if (openNow && !st.opened) {
      st.opened = true;
      st.t0 = clock.elapsedTime;
    }
    if (st.opened) {
      const k = st.t0 < 0 ? 1 : Math.min(1, (clock.elapsedTime - st.t0) / BLOOD_GATE_SINK_DURATION);
      st.p = k;
      // 沉重碑体加速下沉曲线：前段蓄力慢沉、后段快速坠入地底
      const e = Math.pow(k, 1.35);
      if (slabRef.current) {
        slabRef.current.visible = k < 1;
        slabRef.current.position.y = -3.45 * e;
      }
      if (sharedRuneMat.mat) sharedRuneMat.mat.opacity = Math.max(0, 0.92 * (1 - k));
    } else {
      // 未开：符纹缓慢呼吸闪烁，像血槽在等潮核
      const t = clock.elapsedTime;
      if (sharedRuneMat.mat) sharedRuneMat.mat.opacity = 0.62 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2.6 + g.index));
    }
    if (ringRef.current) {
      // 开门后暗室地面亮起一圈暗红引路环
      ringRef.current.visible = openNow && st.p >= 0.98;
      if (ringRef.current.visible) {
        ringRef.current.material.opacity = 0.26 + 0.1 * Math.sin(clock.elapsedTime * 3.0);
      }
    }
  });

  return (
    <group>
      <group position={[g.x, y, g.z]} rotation={[0, g.slabYaw, 0]}>
        {/* 主碑体与双面符纹（开启后整块沉入地下隐藏） */}
        <group ref={slabRef} position={[0, 0, 0]} visible={!initOpen}>
          <mesh position={[0, 1.25, 0]} castShadow receiveShadow>
            <boxGeometry args={[slabW, 3.2, 0.36]} />
            <meshStandardMaterial color="#43414c" roughness={0.88} flatShading />
          </mesh>
          {/* 顶部崩缺不齐的三块碑顶石，融进迷宫残碑风格 */}
          <mesh position={[-slabW * 0.32, 2.92, 0]} rotation={[0, 0, 0.08]} castShadow>
            <boxGeometry args={[slabW * 0.31, 0.55, 0.38]} />
            <meshStandardMaterial color="#3b3944" roughness={0.9} flatShading />
          </mesh>
          <mesh position={[0.01, 3.02, 0]} rotation={[0, 0, -0.04]} castShadow>
            <boxGeometry args={[slabW * 0.29, 0.72, 0.36]} />
            <meshStandardMaterial color="#4c4a55" roughness={0.9} flatShading />
          </mesh>
          <mesh position={[slabW * 0.33, 2.86, 0]} rotation={[0, 0, 0.11]} castShadow>
            <boxGeometry args={[slabW * 0.31, 0.45, 0.38]} />
            <meshStandardMaterial color="#3b3944" roughness={0.9} flatShading />
          </mesh>
          {/* 正反两面血色符纹（用共享材质实例保证同步渐隐） */}
          <group scale={[crestScale, 1, 1]}><SharedRuneFaces mat={sharedRuneMat.mat} /></group>
        </group>
        {/* 碑门脚下两侧贴地碎基座（不随碑下沉，不挡中间通道） */}
        {[-slabW * 0.46, slabW * 0.46].map((lx, i) => (
          <mesh key={i} position={[lx, 0.03, 0]} rotation={[0, i ? -0.1 : 0.12, 0]}>
            <boxGeometry args={[0.48, 0.26, 0.62]} />
            <meshStandardMaterial color="#35333d" roughness={0.94} flatShading />
          </mesh>
        ))}
        {/* 碑沉入地下后地面留下的暗色槽沟印（贴地薄片无碰撞） */}
        <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[slabW * 0.97, 0.48]} />
          <meshBasicMaterial color="#17161d" transparent opacity={0.88} depthWrite={false} />
        </mesh>
      </group>
      {/* 暗室内部开启后亮起的地面符环（未旋转外层，直接摆世界坐标） */}
      <mesh ref={ringRef} position={[g.pocketX, terrainHeight(g.pocketX, g.pocketZ) + 0.05, g.pocketZ]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.95, 1.12, 32]} />
        <meshBasicMaterial color="#e02444" transparent opacity={0.28} depthWrite={false} />
      </mesh>
    </group>
  );
}

function useSharedRuneMaterial() {
  const ref = useRef(null);
  if (!ref.current) ref.current = { mat: new THREE.MeshBasicMaterial({ color: '#e02240', transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false }) };
  return ref.current;
}

function SharedRuneFaces({ mat }) {
  if (!mat) return null;
  return (
    <>
      {[1, -1].map((sgn) => (
        <group key={sgn} position={[0, 0, sgn * 0.192]} rotation={[0, sgn < 0 ? Math.PI : 0, 0]}>
          <mesh position={[0, 1.55, 0.005]}>
            <planeGeometry args={[3.5, 2.0]} />
            <meshBasicMaterial color="#1c0e14" transparent opacity={0.45} depthWrite={false} />
          </mesh>
          {[
            [-1.15, 1.45, 0.07, 1.2], [-1.15, 1.95, 0.6, 0.07], [-1.15, 1.12, 0.48, 0.07], [-0.93, 1.5, 0.07, 0.6],
            [0, 2.2, 0.85, 0.08], [0, 1.55, 0.08, 1.15], [-0.3, 1.55, 0.07, 0.8], [0.3, 1.55, 0.07, 0.8],
            [1.15, 1.45, 0.07, 1.2], [1.15, 1.95, 0.6, 0.07], [1.15, 1.1, 0.52, 0.07], [1.37, 1.5, 0.07, 0.6],
          ].map(([x, by, w, h], i) => (
            <mesh key={i} position={[x, by, 0.01]} material={mat}>
              <planeGeometry args={[w, h]} />
            </mesh>
          ))}
          <mesh position={[0, 1.58, 0.012]} material={mat}>
            <ringGeometry args={[0.25, 0.35, 24]} />
          </mesh>
          <mesh position={[0, 1.58, 0.008]}>
            <circleGeometry args={[0.25, 24]} />
            <meshBasicMaterial color="#17060b" transparent opacity={0.96} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

export default function BloodSealGates() {
  return (
    <group>
      {BLOOD_GATES.map((g) => <BloodSealGateOne key={g.id} g={g} />)}
    </group>
  );
}
