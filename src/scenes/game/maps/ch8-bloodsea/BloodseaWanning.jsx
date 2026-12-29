import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { standTextureUrl } from '../../story/thumbAssetUrls';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { publicUrl } from '../../../../lib/publicUrl';
import { QINGWU_POS, WANNING_START, BLOOD_SWORD_SPOT, BLOOD_VEST_SPOT, WATER_BASE_Y } from './layout';
import { terrainHeight } from './heightfield';
import { makeWanningSwordGeometry, makeBloodSwordRelicGeometry, makeBloodVestRelicGeometry } from './ch8Geometry';
import { rite } from '../../story/bloodseaRite';
import { subscribeCh8, ch8View } from '../../story/chapter8';

const WANNING_PORTRAIT = publicUrl('/portraits/wanning/wanning-stand.png');
const QINGWU_PORTRAIT = publicUrl('/portraits/qingwu/qingwu-stand.png');

/**
 * 晚宁立绘湿冷版：原立绘（深蓝裙黑发，空手）+ 冷灰苍白 tint + 右手三维旧剑。
 * 立绘面每帧朝镜头；旧剑挂在晚宁本体朝向（rite.yaw）上，出剑方向不随镜头假转。
 */
function WanningFigure() {
  const root = useRef(null);
  const body = useRef(null);
  const shadowBox = useRef(null);
  const card = useRef(null);
  const swordYawGroup = useRef(null);
  const swordPitchGroup = useRef(null);
  const swordLunge = useRef(null);
  const ripples = useRef([]);
  const ripAge = useRef([99, 99, 99, 99]);
  const ripIdx = useRef(0);
  const lastRippleEpoch = useRef(0);
  const idleDrip = useRef(0);

  const map = useTexture(standTextureUrl(WANNING_PORTRAIT));
  useLayoutEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
  }, [map]);

  const swordGeo = useMemo(() => makeWanningSwordGeometry(), []);
  useEffect(() => () => swordGeo.dispose(), [swordGeo]);

  const aspect = map.image?.width && map.image?.height ? map.image.width / map.image.height : 0.3;
  const H = 1.72;

  useFrame(({ camera, clock }, delta) => {
    const t = clock.elapsedTime;
    if (!root.current) return;
    root.current.visible = rite.present;
    if (!rite.present) return;

    const gy = terrainHeight(rite.x, rite.z);
    // 极轻呼吸起伏（湿冷克制，不蹦跳）
    const breathe = Math.sin(t * 2.1) * 0.006;
    root.current.position.set(rite.x, gy + breathe, rite.z);

    // 立绘正面朝镜头
    if (card.current) {
      card.current.rotation.y = Math.atan2(camera.position.x - rite.x, camera.position.z - rite.z);
      // 前摇时立绘微向后缩/紧张侧倾，停手时回正
      const lean = rite.moveState === 'telegraph' ? -0.045 * rite.telegraphProgress : 0;
      card.current.rotation.z += (lean - card.current.rotation.z) * Math.min(1, delta * 10);
    }

    // 身体与剑跟随晚宁世界朝向（不跟镜头）；右手挂点在外框内局部 -X
    if (body.current) body.current.rotation.y = rite.yaw;
    if (shadowBox.current) shadowBox.current.position.y = WATER_BASE_Y - gy + 0.008;
    if (swordYawGroup.current) swordYawGroup.current.rotation.y = rite.swordYaw;
    if (swordPitchGroup.current) swordPitchGroup.current.rotation.x = -rite.swordPitch;
    if (swordLunge.current) swordLunge.current.position.z = rite.swordReach;

    // 涟漪环复用池（不分配新对象）
    for (let i = 0; i < ripples.current.length; i++) {
      const m = ripples.current[i];
      if (!m) continue;
      if (ripAge.current[i] > 1.4) {
        m.visible = false;
        continue;
      }
      ripAge.current[i] += delta;
      const u = Math.min(1, ripAge.current[i] / 1.4);
      m.visible = true;
      const s = 0.35 + u * 2.8;
      m.scale.set(s, s, 1);
      m.material.opacity = (1 - u) * (1 - u) * 0.55;
    }

    // 外部触发的涟漪（失忆步水纹一散 / 停手剑尖点水）
    if (rite.rippleEpoch !== lastRippleEpoch.current) {
      lastRippleEpoch.current = rite.rippleEpoch;
      const idx = ripIdx.current % ripples.current.length;
      ripIdx.current += 1;
      ripAge.current[idx] = 0;
      const m = ripples.current[idx];
      if (m) m.position.set(rite.x, WATER_BASE_Y + 0.02, rite.z);
    }
    // 平时剑尖点水每隔约 2.8s 出一圈极淡细涟漪（仅垂剑状态时）
    idleDrip.current -= delta;
    if (idleDrip.current <= 0) {
      idleDrip.current = 2.8;
      if (rite.swordPitch < 0.25) {
        const idx = ripIdx.current % ripples.current.length;
        ripIdx.current += 1;
        ripAge.current[idx] = 0.2;
        // 剑尖位置近似在握点前 0.15m、朝晚宁面向伸出约 0.15m
        const m = ripples.current[idx];
        if (m) {
          m.position.set(rite.x - Math.sin(rite.yaw) * 0.2, WATER_BASE_Y + 0.02, rite.z - Math.cos(rite.yaw) * 0.2);
        }
      }
    }
  });

  return (
    <group>
      <group ref={root} position={[WANNING_START.x, terrainHeight(WANNING_START.x, WANNING_START.z), WANNING_START.z]}>
        {/* 立绘面（每帧朝镜头），材质乘冷灰白使脸色苍白湿冷 */}
        <mesh ref={card} position={[0, H / 2, 0]}>
          <planeGeometry args={[H * aspect, H]} />
          <meshBasicMaterial map={map} color="#c8d1de" transparent alphaTest={0.2} side={THREE.DoubleSide} />
        </mesh>

        {/* 身体朝向坐标系（不随镜头转）：右手在局部 -X */}
        <group ref={body}>
          <group position={[-0.32, 0.98, 0]}>
            <group ref={swordYawGroup}>
              <group ref={swordLunge}>
                <group ref={swordPitchGroup}>
                  <mesh geometry={swordGeo} position={[0, 0, 0]} rotation={[0, 0, 0.08]} castShadow />
                </group>
              </group>
            </group>
          </group>
        </group>

        {/* 水面被拉长/碎掉的暗影（不映脸）：高度每帧对齐水面 */}
        <group ref={shadowBox} position={[0, 0, 0]}>
          {[[0, 0.06, 0.36, 0.22, 0.34], [0.05, -0.28, 0.3, 0.42, 0.26], [-0.06, -0.66, 0.22, 0.38, 0.18], [0.03, -1.02, 0.16, 0.3, 0.12]].map(([ox, oz, sx, sz, op], i) => (
            <mesh key={i} position={[ox, i * 0.002, oz]} rotation={[-Math.PI / 2, 0, 0]} scale={[sx, sz, 1]}>
              <circleGeometry args={[1, 16]} />
              <meshBasicMaterial color="#0a0205" transparent opacity={op} depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>

      {/* 涟漪环池：放在世界坐标层，不跟 root 位移叠加 */}
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          ref={(el) => { ripples.current[i] = el; }}
          position={[0, -99, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <ringGeometry args={[0.82, 1.0, 32]} />
          <meshBasicMaterial color="#a84858" transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** 青芜：原有立绘，站在后方入口高台西北角，身旁按石立石由环境静态几何摆好。 */
function QingwuFigure() {
  const card = useRef(null);
  const map = useTexture(standTextureUrl(QINGWU_PORTRAIT));
  useLayoutEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
  }, [map]);
  useFrame(({ camera }) => {
    if (!card.current) return;
    card.current.rotation.y = Math.atan2(camera.position.x - QINGWU_POS.x, camera.position.z - QINGWU_POS.z);
  });
  const aspect = map.image?.width && map.image?.height ? map.image.width / map.image.height : 0.56;
  const H = 1.68;
  const gy = terrainHeight(QINGWU_POS.x, QINGWU_POS.z);
  return (
    <group position={[QINGWU_POS.x, gy, QINGWU_POS.z]}>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.32, 14]} />
        <meshBasicMaterial color="#12080a" transparent opacity={0.38} depthWrite={false} />
      </mesh>
      <mesh ref={card} position={[0, H / 2, 0]}>
        <planeGeometry args={[H * aspect, H]} />
        <meshBasicMaterial map={map} color="#d8dce0" transparent alphaTest={0.2} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/**
 * 可选旧物：东台斜插石缝的暗红旧剑（血棘魔剑）、西台半埋湿石的旧护心（血海玄纹护心）。
 * 不发光、无神光；拾取后隐藏本体，只留石缝/碎石空位；已持有未在本图拿过时同样显示空位。
 */
function RelicProps() {
  const [, setRev] = useState(0);
  useEffect(() => subscribeCh8(() => setRev((n) => n + 1)), []);
  const view = ch8View();

  const swordGeo = useMemo(() => makeBloodSwordRelicGeometry(), []);
  const vestGeo = useMemo(() => makeBloodVestRelicGeometry(), []);
  useEffect(() => () => { swordGeo.dispose(); vestGeo.dispose(); }, [swordGeo, vestGeo]);

  const swordY = terrainHeight(BLOOD_SWORD_SPOT.x, BLOOD_SWORD_SPOT.z) - 0.1;
  const vestY = terrainHeight(BLOOD_VEST_SPOT.x, BLOOD_VEST_SPOT.z) + 0.018;

  return (
    <group>
      <group position={[BLOOD_SWORD_SPOT.x, swordY, BLOOD_SWORD_SPOT.z]}>
        {/* 石缝两边夹住剑的裂石（拿走剑后仍留下空石缝） */}
        <mesh position={[-0.13, 0.16, 0.04]} rotation={[0.2, 0.3, -0.25]}>
          <dodecahedronGeometry args={[0.17, 0]} />
          <meshStandardMaterial color="#2d2d35" roughness={0.75} flatShading />
        </mesh>
        <mesh position={[0.14, 0.12, -0.05]} rotation={[-0.15, 0.2, 0.28]}>
          <dodecahedronGeometry args={[0.15, 0]} />
          <meshStandardMaterial color="#33323b" roughness={0.75} flatShading />
        </mesh>
        {!view.swordTaken && (
          <mesh geometry={swordGeo} rotation={[0.26, 0.5, 0.38]} castShadow>
            <meshStandardMaterial vertexColors roughness={0.56} metalness={0.25} flatShading />
          </mesh>
        )}
      </group>

      <group position={[BLOOD_VEST_SPOT.x, vestY, BLOOD_VEST_SPOT.z]}>
        {!view.vestTaken && (
          <mesh geometry={vestGeo} rotation={[0.08, 0.62, -0.06]}>
            <meshStandardMaterial vertexColors roughness={0.6} metalness={0.28} flatShading />
          </mesh>
        )}
        {/* 盖在护心边角的湿石（翻开后也留在空位旁） */}
        <mesh position={[-0.14, 0.03, 0.09]} rotation={[0.1, 0.4, 0]}>
          <dodecahedronGeometry args={[0.095, 0]} />
          <meshStandardMaterial color="#2b2c33" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0.15, 0.035, -0.08]} rotation={[-0.2, 0.9, 0.1]}>
          <dodecahedronGeometry args={[0.085, 0]} />
          <meshStandardMaterial color="#30313a" roughness={0.85} flatShading />
        </mesh>
      </group>
    </group>
  );
}

export default function BloodseaWanning() {
  return (
    <group>
      <WanningFigure />
      <QingwuFigure />
      <RelicProps />
    </group>
  );
}
