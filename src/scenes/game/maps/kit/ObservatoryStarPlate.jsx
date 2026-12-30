import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { chapter } from '../../story/chapter1';
import { getMapId } from '../registry';
import { terrainHeight } from '../ground';
import Stand from '../../story/Stand';
import {
  STAR_PLATE_POS,
  STAR_PLATE_COMPANIONS,
  WANNING_STAND_PNG,
  QINGWU_STAND_PNG,
} from '../../story/starPlateScene';
import { hasRelic } from '../../story/relics';

/**
 * 第 6 章观星台「古星图石盘」3D 景观 + 参悟剧场临时同伴立牌：
 * - 石台基座 + 深蓝星图圆盘 + 金色同心星轨环 + 星点 + 中央悬浮暗金陨星核与光晕环；
 * - 未参悟时星核悬浮发光、底部青金光环呼吸指引玩家交互；参悟完成后星核落入盘心、光环收敛；
 * - 参悟小剧场进行时（chapter.qflags.starPlateSceneOn）在石盘两侧显示晚宁与青芜立牌（正脸朝镜头），结束自动隐去。
 */
export default function ObservatoryStarPlate() {
  const coreRef = useRef(null);
  const ringRef = useRef(null);
  const [, setVer] = useState(0);
  const accRef = useRef(0);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const learned = Boolean(chapter.picked?.starPlateGranted) || hasRelic('skillYinxing');
    if (coreRef.current) {
      const hoverY = learned ? 0.42 : 0.95 + Math.sin(t * 1.8) * 0.1;
      coreRef.current.position.y = hoverY;
      coreRef.current.rotation.y = t * (learned ? 0.35 : 0.9);
      coreRef.current.rotation.x = Math.sin(t * 0.7) * 0.25;
    }
    if (ringRef.current) ringRef.current.rotation.z = t * 0.4;
    accRef.current += dt || 0.016;
    if (accRef.current >= 0.25) { accRef.current = 0; setVer((v) => v + 1); }
  });

  if (getMapId() !== 'ch6-outer') return null;

  const learned = Boolean(chapter.picked?.starPlateGranted) || hasRelic('skillYinxing');
  const showStands = Boolean(chapter.qflags?.starPlateSceneOn);
  const px = STAR_PLATE_POS.x, pz = STAR_PLATE_POS.z;
  const py = terrainHeight(px, pz);

  return (
    <group position={[px, py, pz]}>
      {/* 地面指引光环（未参悟亮、已参悟暗） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} raycast={() => null}>
        <ringGeometry args={[1.55, 1.78, 48]} />
        <meshBasicMaterial color={learned ? '#6e7f88' : '#7be8d8'} transparent opacity={learned ? 0.22 : 0.62} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* 青石基座 */}
      <mesh position={[0, 0.18, 0]} castShadow receiveShadow raycast={() => null}>
        <cylinderGeometry args={[1.25, 1.48, 0.36, 32]} />
        <meshStandardMaterial color="#4a5058" roughness={0.88} metalness={0.05} />
      </mesh>
      {/* 深青星图盘面 */}
      <mesh position={[0, 0.42, 0]} receiveShadow raycast={() => null}>
        <cylinderGeometry args={[1.16, 1.2, 0.12, 40]} />
        <meshStandardMaterial color="#172436" roughness={0.55} metalness={0.3} emissive={learned ? '#0d1a26' : '#153447'} emissiveIntensity={learned ? 0.3 : 0.65} />
      </mesh>

      {/* 金色同心星轨环 */}
      {[0.32, 0.58, 0.86, 1.08].map((r, i) => (
        <mesh key={r} ref={i === 2 ? ringRef : undefined} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.485 + i * 0.002, 0]} raycast={() => null}>
          <ringGeometry args={[r - 0.012, r + 0.012, 48]} />
          <meshBasicMaterial color={learned ? '#b69a5b' : '#ffd87a'} transparent opacity={learned ? 0.55 : 0.92} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}

      {/* 盘面星点 */}
      {Array.from({ length: 14 }, (_, i) => {
        const ang = i * 2.39996;
        const rr = 0.25 + (i % 4) * 0.21;
        return (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[Math.cos(ang) * rr, 0.495, Math.sin(ang) * rr]} raycast={() => null}>
            <circleGeometry args={[0.028, 8]} />
            <meshBasicMaterial color={learned ? '#d8c492' : '#fff1bd'} />
          </mesh>
        );
      })}

      {/* 三道暗金铜环支架（盘沿立起的小铜箍柱，呼应台词三道铜环） */}
      {[0, 1, 2].map((i) => {
        const a = i * (Math.PI * 2 / 3) + 0.4;
        return (
          <mesh key={i} position={[Math.cos(a) * 1.24, 0.44, Math.sin(a) * 1.24]} raycast={() => null}>
            <boxGeometry args={[0.14, 0.32, 0.14]} />
            <meshStandardMaterial color="#9b7434" metalness={0.65} roughness={0.35} />
          </mesh>
        );
      })}

      {/* 中央悬浮的暗金陨星核 */}
      <group ref={coreRef} position={[0, 0.95, 0]}>
        <mesh castShadow raycast={() => null}>
          <icosahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color="#3d2b1e"
            emissive={learned ? '#7a4512' : '#ff9b2e'}
            emissiveIntensity={learned ? 0.5 : 1.3}
            metalness={0.45}
            roughness={0.35}
          />
        </mesh>
      </group>

      {/* 参悟剧场期间：晚宁与青芜站在石盘南北两侧的立牌（正脸朝镜头） */}
      {showStands && (
        <>
          <group position={[STAR_PLATE_COMPANIONS.wanning.x - px, terrainHeight(STAR_PLATE_COMPANIONS.wanning.x, STAR_PLATE_COMPANIONS.wanning.z) - py, STAR_PLATE_COMPANIONS.wanning.z - pz]}>
            <Stand url={WANNING_STAND_PNG} position={[0, 0, 0]} height={1.7} />
          </group>
          <group position={[STAR_PLATE_COMPANIONS.qingwu.x - px, terrainHeight(STAR_PLATE_COMPANIONS.qingwu.x, STAR_PLATE_COMPANIONS.qingwu.z) - py, STAR_PLATE_COMPANIONS.qingwu.z - pz]}>
            <Stand url={QINGWU_STAND_PNG} position={[0, 0, 0]} height={1.66} />
          </group>
        </>
      )}
    </group>
  );
}
