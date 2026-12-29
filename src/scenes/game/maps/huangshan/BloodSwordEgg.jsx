import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { makeWeaponMesh } from '../../equipment/weaponModels';
import { FxLight } from '../../fx/FxLight';
import { chapter } from '../../story/chapter1';
import { groundMeshHeight, terrainHeight } from './heightfield';
import { BLOOD_EGG } from './layout';

/**
 * 黄山步道西北角背阴山坳里的「血棘魔剑」彩蛋剑龛：
 * - 塌半边的旧石龛与两块挡风立石（从外侧山道不容易一眼瞧见，走近才看见暗红微光）；
 * - 血棘魔剑斜插石台，周围缠半截褪色红绳，地面有缓慢呼吸的血色符环与升腾血粒；
 * - 玩家触发专属剧情拔走剑后：剑身、血环与红光消失，空石龛留在原地作纪念（旗标 chapter.picked.ch4BloodSwordEggTaken 持久化）。
 */
export default function BloodSwordEgg() {
  const takenGroupRef = useRef();
  const swordRef = useRef();
  const ringRef = useRef();
  const lightRef = useRef();
  const motesRef = useRef();

  const { swordWrap, rope, ringGeo } = useMemo(() => {
    const root = new THREE.Group();
    const inner = makeWeaponMesh('blood');
    inner.scale.setScalar(1.45); // 上古重剑比例放大，插石更有气势
    inner.rotation.set(0, 0, Math.PI); // 剑尖朝 -Y 朝下插进石台
    root.add(inner);
    root.updateMatrixWorld(true);
    const rb = new THREE.Box3().setFromObject(root);
    const targetTipY = 0.3; // 石台顶面约离地 0.44m，剑尖插入其中
    const wrap = new THREE.Group();
    root.position.y = targetTipY - rb.min.y;
    wrap.add(root);

    const r = new THREE.Mesh(
      new THREE.TorusGeometry(0.07, 0.022, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#7a1d1d', roughness: 0.9 }),
    );
    r.rotation.x = Math.PI / 2;
    r.position.set(0.02, 0.95, 0.03);

    return { swordWrap: wrap, rope: r, ringGeo: new THREE.RingGeometry(1.05, 1.22, 36).rotateX(-Math.PI / 2) };
  }, []);

  useFrame(({ clock }) => {
    const taken = Boolean(chapter.picked?.ch4BloodSwordEggTaken);
    if (takenGroupRef.current) takenGroupRef.current.visible = !taken;
    if (taken) return;
    const t = clock.elapsedTime;
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.35;
      const s = 1 + Math.sin(t * 2.2) * 0.07;
      ringRef.current.scale.set(s, s, 1);
    }
    if (lightRef.current) {
      lightRef.current.intensity = 2.2 + Math.sin(t * 2.4) * 0.7;
    }
    if (motesRef.current) {
      motesRef.current.children.forEach((m, i) => {
        const life = (t * 0.35 + i * 0.13) % 1;
        const a = i * 0.785 + t * 0.4;
        m.position.set(Math.cos(a) * (0.6 + life * 0.5), 0.3 + life * 2.0, Math.sin(a) * (0.6 + life * 0.5));
        m.scale.setScalar(Math.sin(life * Math.PI) * 0.045);
      });
    }
  });

  const gh = groundMeshHeight(BLOOD_EGG.x, BLOOD_EGG.z);
  const baseY = gh != null && Number.isFinite(gh) ? gh : terrainHeight(BLOOD_EGG.x, BLOOD_EGG.z);
  const sideStones = [
    { x: -0.95, z: -0.55, h: 1.55, w: 0.75, rot: 0.32 },
    { x: 0.95, z: -0.6, h: 1.32, w: 0.7, rot: -0.28 },
    { x: 0, z: -1.0, h: 1.7, w: 1.3, rot: 0.05 }, // 后靠背石，从北/西侧看把剑半遮住，留南正面可见红芒
  ];

  return (
    <group position={[BLOOD_EGG.x, baseY, BLOOD_EGG.z]} rotation={[0, 0.35, 0]}>
      {/* 石龛底座与三面立石（一直保留） */}
      <mesh position={[0, -0.35, 0]} rotation={[0.04, 0.2, -0.03]} scale={[1.35, 0.72, 1.15]}>
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#69737e" roughness={0.95} flatShading />
      </mesh>
      {sideStones.map((s, i) => (
        <mesh key={i} position={[s.x, s.h * 0.45 - 0.15, s.z]} rotation={[0.12, s.rot, i === 1 ? -0.1 : 0.08]} scale={[s.w * 0.85, (s.h + 0.7) * 0.65, 0.55]}>
          <dodecahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color={i % 2 ? '#5b6570' : '#6d7782'} roughness={0.96} flatShading />
        </mesh>
      ))}

      <group ref={takenGroupRef}>
        <group position={[0, 0, 0]} ref={swordRef}>
          <primitive object={swordWrap} />
          <primitive object={rope} />
        </group>
        <mesh ref={ringRef} geometry={ringGeo} position={[0, 0.5, 0]} renderOrder={3}>
          <meshBasicMaterial color="#ff2438" transparent opacity={0.55} depthWrite={false} toneMapped={false} />
        </mesh>
        <group ref={motesRef}>
          {Array.from({ length: 8 }, (_, i) => (
            <mesh key={i} renderOrder={3}>
              <sphereGeometry args={[1, 6, 5]} />
              <meshBasicMaterial color="#ff4a58" toneMapped={false} />
            </mesh>
          ))}
        </group>
        <FxLight ref={lightRef} position={[0, 1.4, 0.5]} color="#e61c2c" intensity={2.5} distance={9} decay={2} />
      </group>
    </group>
  );
}
