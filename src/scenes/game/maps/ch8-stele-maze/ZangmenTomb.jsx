import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { publicUrl } from '../../../../lib/publicUrl';
import { terrainHeight } from './heightfield';
import { BLOOD_GATES } from './bloodGates';
import { AdditiveBlending } from 'three';
import { makeWeaponMesh } from '../../equipment/weaponModels';
import { chapter } from '../../story/chapter1';
import { getZangmenTombCast } from '../../story/chapter1';
import { DynamicCastStand } from '../../story/CastStands';

const WAN_STAND = publicUrl('/portraits/wanning/wanning-stand.png');
const QING_STAND = publicUrl('/portraits/qingwu/qingwu-stand.png');

function ZangmenSwordTombOne({ x, z, slabYaw }) {
  const y = terrainHeight(x, z);
  const swordGroupRef = useRef(null);
  const chainRef = useRef(null);
  const ringRef = useRef(null);
  const motesRef = useRef(null);
  const swordModel = useMemo(() => makeWeaponMesh('zangmen'), []);
  const chainItems = useMemo(() => [0, 1, 2, 3].map((i) => i), []);
  const moteItems = useMemo(() => Array.from({ length: 10 }, (_, i) => i), []);

  useFrame(({ clock }) => {
    const taken = Boolean(chapter.picked.mazeZangmenTaken);
    const t = clock.elapsedTime;
    if (swordGroupRef.current) swordGroupRef.current.visible = !taken;
    if (chainRef.current) {
      chainRef.current.visible = !taken;
      chainRef.current.rotation.y = t * 0.55;
    }
    if (ringRef.current) {
      ringRef.current.visible = !taken;
      ringRef.current.material.opacity = 0.32 + 0.18 * Math.sin(t * 3.2);
    }
    if (motesRef.current) {
      motesRef.current.visible = !taken;
      // 8~10 粒暗红火点绕剑冢缓慢升腾（用组内子 mesh 索引写位置，零几何重算）
      let idx = 0;
      motesRef.current.children.forEach((ch) => {
        const k = moteItems[idx++] || 0;
        const a = t * 0.65 + k * 0.63;
        const r = 0.72 + (k % 3) * 0.22;
        ch.position.set(Math.cos(a) * r, 0.5 + ((t * 0.35 + k * 0.17) % 1) * 1.5, Math.sin(a) * r);
      });
    }
  });

  return (
    <group position={[x, y, z]} rotation={[0, slabYaw, 0]}>
      {/* 黑曜六角剑冢台座（底部埋进土里 0.2m 不悬空） */}
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.66, 0.84, 0.62, 6]} />
        <meshStandardMaterial color="#23212c" roughness={0.78} metalness={0.22} flatShading />
      </mesh>
      {/* 台座顶面暗红刻槽环 */}
      <mesh position={[0, 0.515, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.52, 6]} />
        <meshBasicMaterial color="#b81d35" toneMapped={false} />
      </mesh>
      {/* 底座正面残刻「葬门非葬」符纹短划 */}
      {[-0.24, -0.08, 0.08, 0.24].map((lx, i) => (
        <mesh key={i} position={[lx, 0.24, 0.745]} rotation={[0.1, 0, 0]}>
          <planeGeometry args={[0.06, 0.16 - (i === 1 ? 0.05 : 0)]} />
          <meshBasicMaterial color="#8d2232" />
        </mesh>
      ))}

      {/* 斜插的魔剑 + 缠绕骨锁 + 火星光环：被拔走后隐藏，只留空剑冢 */}
      <group ref={swordGroupRef} visible={!chapter.picked.mazeZangmenTaken}>
        <group rotation={[0.07, 0.6, -0.09]}>
          {/* makeWeaponMesh 原点在握柄、刃尖朝 +Y；绕 Z 转 π 使刃尖朝下插入石座顶面（刃尖落高约 y=0.30，深插 0.2m 稳实） */}
          <group position={[0, 1.74, 0]}>
            <group rotation={[0, 0, Math.PI]} scale={[1.32, 1.32, 1.32]}>
              <primitive object={swordModel} />
            </group>
          </group>
        </group>
        {/* 缓慢自旋的悬浮暗金骨锁环 */}
        <group ref={chainRef}>
          {chainItems.map((k) => (
            <mesh key={k} position={[(k % 2 ? -0.04 : 0.05), 0.85 + k * 0.27, (k % 2 ? 0.03 : -0.03)]} rotation={[Math.PI * 0.42, k * 0.6, 0.2]}>
              <torusGeometry args={[0.15 - k * 0.012, 0.024, 6, 10]} />
              <meshStandardMaterial color="#c99a48" emissive="#4a2808" emissiveIntensity={0.45} metalness={0.55} roughness={0.38} flatShading />
            </mesh>
          ))}
        </group>
        <mesh ref={ringRef} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.95, 1.12, 32]} />
          <meshBasicMaterial color="#ff2748" transparent opacity={0.36} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
        </mesh>
        <group ref={motesRef}>
          {moteItems.map((k) => (
            <mesh key={k}>
              <sphereGeometry args={[0.04, 6, 6]} />
              <meshBasicMaterial color={k % 2 ? '#ff3652' : '#e8b45a'} toneMapped={false} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

/**
 * 葬门禁龛内的剑冢 3D + 专属拔剑剧情立绘层：
 * - 剑冢台座一直立在碑后暗室里（未开碑门时被血纹碑门封在里面看不见也走不到）；
 * - 剧情触发后晚宁、青芜立绘各出 1 个站在剑冢两翼与玩家同框；剧情一结束（无论完成或强关）立绘立即隐藏，
 *   平时迷宫里没有任何多余立绘，同图绝不重复。
 */
export default function ZangmenTomb() {
  const zg = BLOOD_GATES.find((g) => g.kind === 'zangmen');
  if (!zg) return null;
  return (
    <group>
      <ZangmenSwordTombOne x={zg.contentX} z={zg.contentZ} slabYaw={zg.slabYaw} />
      <DynamicCastStand url={WAN_STAND} getPose={() => getZangmenTombCast()?.wan || null} height={1.72} />
      <DynamicCastStand url={QING_STAND} getPose={() => getZangmenTombCast()?.qing || null} height={1.68} />
    </group>
  );
}
