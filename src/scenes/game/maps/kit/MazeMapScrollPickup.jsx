import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { chapter } from '../../story/chapter1';
import { story } from '../../story/storyStore';
import { combat, world } from '../../stores/combatStore';
import { getMapId } from '../registry';
import { terrainHeight } from '../ground';
import { MAZE_MAP_MAP_ID, MAZE_MAP_PICKUP, hasMazeMap, pickupMazeMapScroll } from './mazeMapData';

/**
 * 《碑阵迷图》3D 拾取卷轴：悬浮古风卷轴 + 地面金环光晕。
 * - 走近 2.2m 自动拾取；也支持鼠标/触屏点它（走 chapter1 spots/interact 自动走近后触发 pickupMazeMapScroll）；
 * - 拾取后写 chapter.qflags.mazeMapScroll 持久入档，模型立即消失不再刷。
 */
export default function MazeMapScrollPickup() {
  const groupRef = useRef(null);
  const paperRef = useRef(null);
  const [ver, setVer] = useState(0);
  const curMapRef = useRef(getMapId());

  useFrame(({ clock }) => {
    const id = getMapId();
    if (id !== curMapRef.current) { curMapRef.current = id; setVer((v) => v + 1); return; }
    if (id !== MAZE_MAP_MAP_ID) return;

    const taken = hasMazeMap(chapter);
    if (taken) return;

    if (!story.talkId && !world.paused && !combat.dead) {
      const s = world.player;
      const px = s?.pos ? s.pos.x : world.x;
      const pz = s?.pos ? s.pos.z : world.z;
      if (Math.hypot(px - MAZE_MAP_PICKUP.x, pz - MAZE_MAP_PICKUP.z) <= MAZE_MAP_PICKUP.autoPickRadius) {
        if (pickupMazeMapScroll(chapter, combat)) setVer((v) => v + 1);
        return;
      }
    }

    if (groupRef.current) {
      groupRef.current.rotation.y = clock.elapsedTime * 0.55;
      groupRef.current.position.y = 0.72 + Math.sin(clock.elapsedTime * 2.1) * 0.07;
    }
    void paperRef;
  });

  void ver;
  if (getMapId() !== MAZE_MAP_MAP_ID || hasMazeMap(chapter)) return null;

  const y0 = terrainHeight(MAZE_MAP_PICKUP.x, MAZE_MAP_PICKUP.z);
  return (
    <group position={[MAZE_MAP_PICKUP.x, y0, MAZE_MAP_PICKUP.z]}>
      {/* 地面醒目金色光环 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} raycast={() => null}>
        <ringGeometry args={[0.42, 0.64, 36]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.78} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]} raycast={() => null}>
        <circleGeometry args={[0.4, 32]} />
        <meshBasicMaterial color="#ffcf6e" transparent opacity={0.16} depthWrite={false} />
      </mesh>

      {/* 悬浮展开的羊皮古卷（卷轴两端木轴 + 微展纸面 + 金箍） */}
      <group ref={groupRef} position={[0, 0.72, 0]} rotation={[0.12, 0, 0]}>
        <mesh position={[0, 0, 0]} castShadow raycast={() => null}>
          <boxGeometry args={[0.86, 0.62, 0.035]} />
          <meshStandardMaterial color="#efe0b8" roughness={0.85} metalness={0.02} emissive="#5a4315" emissiveIntensity={0.22} />
        </mesh>
        {/* 纸面朱砂格线点缀 */}
        <mesh position={[0, 0.06, 0.021]} raycast={() => null}>
          <planeGeometry args={[0.6, 0.02]} />
          <meshBasicMaterial color="#a33b2b" transparent opacity={0.75} />
        </mesh>
        <mesh position={[0, -0.1, 0.021]} raycast={() => null}>
          <planeGeometry args={[0.52, 0.018]} />
          <meshBasicMaterial color="#5a4022" transparent opacity={0.6} />
        </mesh>
        {[-0.46, 0.46].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh castShadow raycast={() => null}>
              <cylinderGeometry args={[0.055, 0.055, 0.74, 14]} />
              <meshStandardMaterial color="#4a2a14" roughness={0.6} />
            </mesh>
            {[-0.39, 0.39].map((yy) => (
              <mesh key={yy} position={[0, yy, 0]} raycast={() => null}>
                <sphereGeometry args={[0.062, 12, 10]} />
                <meshStandardMaterial color="#e3b34c" metalness={0.65} roughness={0.3} />
              </mesh>
            ))}
          </group>
        ))}
        {/* 顶部漂浮小光珠 */}
        <mesh position={[0, 0.62, 0]} raycast={() => null}>
          <octahedronGeometry args={[0.075, 0]} />
          <meshBasicMaterial color="#ffe08a" />
        </mesh>
      </group>
    </group>
  );
}
