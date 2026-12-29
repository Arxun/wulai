import { useMemo } from 'react';
import { terrainHeight } from './heightfield';
import { FxLight } from '../../fx/FxLight';

/**
 * 残碑骨道隐秘入口 3D（替代原来的沉碑石门 + 青碧鬼火灯柱指路 + 悬浮进入标记）：
 * - 看着就是血海西北孤台边缘几块塌下来、斜倚在一起的破残碑，没有门楼、没有门匾、没有悬浮图标；
 * - 两块半埋斜碑之间留着约 0.75m 宽的黑暗窄石缝，缝里有一小滩暗红潮渍、极暗的血色微光与几道旧血爪痕；
 * - 纯视觉不加碰撞 OBB（斜石摆在交互点两侧与后方，玩家站在缝前地面干净不卡位，也绝不误踩自动切图——切图只由热点交互触发）。
 */
export default function HiddenMazeEntrance({ x, z, yaw = Math.PI * 0.25 }) {
  const y = terrainHeight(x, z);
  const pebbles = useMemo(() => [
    { x: -1.65, z: -0.5, r: 0.24, ry: 0.3 },
    { x: 1.72, z: -0.4, r: 0.28, ry: 1.2 },
    { x: -1.4, z: 0.55, r: 0.17, ry: 2.1 },
    { x: 1.35, z: -1.0, r: 0.2, ry: 0.7 },
    { x: -0.5, z: -1.15, r: 0.22, ry: 1.8 },
    { x: 0.6, z: -1.2, r: 0.19, ry: 2.6 },
  ], []);

  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      {/* 左侧斜倚半埋断碑（底边深埋土下 0.45m，不悬空） */}
      <mesh position={[-0.98, 0.8, 0]} rotation={[0.05, 0.06, -0.17]} castShadow receiveShadow>
        <boxGeometry args={[0.96, 2.5, 0.62]} />
        <meshStandardMaterial color="#4c4a54" roughness={0.88} flatShading />
      </mesh>
      {/* 右侧斜倚半埋断碑（向内微倾，与左碑夹出窄缝） */}
      <mesh position={[1.02, 0.7, 0.08]} rotation={[-0.05, -0.04, 0.18]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 2.2, 0.58]} />
        <meshStandardMaterial color="#5a5863" roughness={0.88} flatShading />
      </mesh>
      {/* 石缝深处挡空的暗色残壁（让缝隙呈现深不可测的黑暗纵深，不透天光） */}
      <mesh position={[0, 0.45, -0.68]} rotation={[0.03, 0, 0.02]}>
        <boxGeometry args={[2.1, 1.9, 0.4]} />
        <meshStandardMaterial color="#0c0b10" roughness={0.98} />
      </mesh>
      {/* 缝底一滩暗红潮渍 */}
      <mesh position={[0, 0.035, -0.12]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.58, 16]} />
        <meshBasicMaterial color="#4a0b14" transparent opacity={0.88} depthWrite={false} />
      </mesh>
      {/* 左碑内侧面两道像旧爪痕的暗红细刻（近看才发现的线索） */}
      <mesh position={[-0.47, 0.92, 0.14]} rotation={[0, Math.PI / 2, 0.22]}>
        <planeGeometry args={[0.045, 0.78]} />
        <meshBasicMaterial color="#8f1b28" toneMapped={false} />
      </mesh>
      <mesh position={[-0.44, 0.78, -0.04]} rotation={[0, Math.PI / 2, 0.19]}>
        <planeGeometry args={[0.04, 0.66]} />
        <meshBasicMaterial color="#7a1622" toneMapped={false} />
      </mesh>
      {/* 缝隙深处一点很弱的暗红潮光（照程仅 4m，远处看不见，走近才发觉缝里泛红） */}
      <FxLight position={[0, 0.42, -0.05]} color="#c82038" intensity={0.85} distance={4.2} decay={2} />
      {/* 根部散落碎石（半埋、摆在两侧与后方，不占玩家站位） */}
      {pebbles.map((p, i) => (
        <mesh key={i} position={[p.x, p.r * 0.25, p.z]} rotation={[0.2, p.ry, 0.1]} scale={[1.2, 0.65, 1]} castShadow>
          <dodecahedronGeometry args={[p.r, 0]} />
          <meshStandardMaterial color="#47454e" roughness={0.94} flatShading />
        </mesh>
      ))}
    </group>
  );
}
