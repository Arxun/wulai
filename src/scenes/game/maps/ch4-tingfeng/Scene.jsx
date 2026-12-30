import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { chapter, leaveTingfeng, noteTingfengStoryWatch, returnLuanshi } from '../../story/chapter1';
import TeleportMagicCircle from '../../fx/TeleportMagicCircle';
import { peekPlayerState } from '../../stores/gameSession';
import { world } from '../../stores/combatStore';
import GridGround from '../kit/GridGround';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import Ch4Cast from '../kit/Ch4Cast';
import CloudSea from '../kit/CloudSea';
import Stream from '../kit/Stream';
import { StaticGeo } from '../kit/Ch7Scenery';
import { TextAtlasBatch } from '../kit/TextAtlasBatch';
import { runCh4GeometrySpecs } from '../kit/ch4GeometryRunner';
import {
  FlutedPeakSkyline, DistantPineBelt, WindGrassField, WindPennants, GravityWaterfalls, StoneInscriptions,
} from '../kit/Ch4RidgeFx';
import { groundPaint } from './dress';
import { getTingfengPlacements } from './placements';
import {
  CLOUD_Y, GRID_X, GRID_Z, RAVINE_Z, SPANS, SURFACES, groundHeight, pathX, terrainHeight, walkLandSdf,
} from './heightfield';
import { ASK_DOWN_GUIDE_LIGHTS as ASK_LIGHTS } from './layout';
import { getTingfengPineBelt } from './pineBelt';

const BACK = gateOf('ch4-tingfeng', 'ch4-luanshi');
const NEXT = gateOf('ch4-tingfeng', 'ch4-qingshan');

const WIND_DIR = [0.18, -1];

/** 玩家上山/下山走近听风台 DECK 时自动触发对应剧情（幂等，由 noteTingfengStoryWatch 内部判守卫）。 */
function TingfengStoryWatcher() {
  useFrame(() => {
    const s = peekPlayerState();
    if (s?.pos) noteTingfengStoryWatch(s.pos.x, s.pos.z);
    else noteTingfengStoryWatch(world.x, world.z);
  });
  return null;
}

// 复用的矩阵与向量（useFrame 内零临时分配）
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _sc = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _axis = new THREE.Vector3(0, 1, 0);

/** 祈请后回听风台路上的金色引路光点：从北口一路铺到 DECK，纯视觉贴地无碰撞。 */
function AskDownGuideLights() {
  const ref = useRef();
  const count = ASK_LIGHTS.length;
  useFrame((state) => {
    const mesh = ref.current;
    if (!mesh) return;
    const show = chapter.askHeard && !chapter.askDown;
    mesh.visible = show;
    if (!show) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const [x, z] = ASK_LIGHTS[i];
      const pulse = 0.8 + Math.sin(t * 3.5 - i * 0.6) * 0.22;
      _pos.set(x, terrainHeight(x, z) + 0.09 + Math.sin(t * 2.5 - i) * 0.03, z);
      _q.setFromAxisAngle(_axis, t * 1.2 + i);
      _sc.set(pulse, pulse, pulse);
      _m.compose(_pos, _q, _sc);
      mesh.setMatrixAt(i, _m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <octahedronGeometry args={[0.17, 0]} />
      <meshBasicMaterial color="#ffd36b" transparent opacity={0.88} toneMapped={false} />
    </instancedMesh>
  );
}



function makePeaks() {
  const out = [];
  let seed = 7100;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + 0.05;
    const dist = 310 + (i % 5) * 34;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    const isGateAxis = Math.abs(Math.sin(a)) > 0.93;
    const rightBoost = x > 30 ? 1.25 : 1.0;
    const h = (isGateAxis ? 86 : 124) * rightBoost + (i % 4) * 17;
    const rx = 38 + (i % 4) * 9, rz = 33 + ((i + 1) % 4) * 8;
    out.push([x, z, h, rx, rz, seed++, 0.48, x > 0 ? -4 : 4]);
    out.push([x - rx * 0.52, z + rz * 0.36, h * 0.72, rx * 0.6, rz * 0.62, seed++, 0.5, 2]);
    out.push([x + rx * 0.56, z - rz * 0.3, h * 0.56, rx * 0.46, rz * 0.48, seed++, 0.52, -2]);
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.21;
    if (Math.sin(a) < -0.78 || Math.cos(a) < -0.85) continue; // 北口去请山台与西云海走廊留出天际线
    const dist = 195 + (i % 3) * 24;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    out.push([x, z, (x > 0 ? 76 : 60) + (i % 4) * 12, 25 + (i % 3) * 6, 23 + ((i + 2) % 3) * 5, seed++, 0.26, x > 0 ? -3 : 3]);
  }
  return out;
}

const PEAKS = makePeaks();

export default function TingfengScene() {
  const placements = useMemo(() => getTingfengPlacements(), []);

  const built = useMemo(() => {
    const ctx = {
      yAt: groundHeight,
      groundY: groundHeight,
      terrainY: terrainHeight,
      walkSdf: walkLandSdf,
      spans: SPANS,
      surfaces: SURFACES,
      excludes: placements.excludes,
    };
    const res = runCh4GeometrySpecs(placements.specs, ctx);
    return {
      detailGeos: res.detailGeos,
      textItems: [...res.textItems, ...placements.textItems],
      steleTexts: res.steleTexts,
    };
  }, [placements]);

  // 远景松树林带只放远坡山壁，走纯数据净空筛选（旧版 35 棵剪纸直接长在可走路面内）
  const pineBeltItems = useMemo(() => getTingfengPineBelt(), []);

  // 深涧暗谷细溪（只沿涧底走，heightAt 用不含桥面的 groundHeight，桥下过水）
  const ravineCreek = useMemo(() => [
    [26, RAVINE_Z + 0.5, 0.9], [18, RAVINE_Z + 0.2, 1.0], [10, RAVINE_Z - 0.3, 1.1],
    [2, RAVINE_Z + 0.2, 1.2], [-6, RAVINE_Z + 0.4, 1.1], [-14, RAVINE_Z - 0.2, 1.0], [-24, RAVINE_Z + 0.3, 0.9],
  ], []);

  // 沟壕底部暗水线（gm 深槽内，不显眼但增加下切深度感）
  const falls = useMemo(() => {
    const rightRimY = groundHeight(24.5, RAVINE_Z - 2.2);
    const leftRimY = groundHeight(-15.5, RAVINE_Z + 2.4);
    return [
      { x: 24.5, yTop: rightRimY - 0.6, z: RAVINE_Z - 2.2, drop: Math.max(8, rightRimY - 3.8), width: 1.7, dirX: -1, dirZ: 0.1, throwDist: 1.5 },
      { x: -15.5, yTop: leftRimY - 0.4, z: RAVINE_Z + 2.4, drop: Math.max(8, leftRimY - 3.8), width: 1.4, dirX: 1, dirZ: -0.1, throwDist: 1.3 },
      { x: pathX(40) + 17.5, yTop: groundHeight(pathX(40) + 17.5, 40) - 0.3, z: 40, drop: 17, width: 1.8, dirX: -1, dirZ: 0.1, throwDist: 2.0 },
    ];
  }, []);

  return (
    <group>
      <GridGround heightAt={groundHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      {/* 云海只铺左外深谷，不盖住深涧底部的暗溪白线 */}
      <group position={[-245, 0, 0]}>
        <CloudSea y={CLOUD_Y - 1.4} size={440} seed={17} />
      </group>
      <Stream
        points={ravineCreek}
        width={1.1}
        heightAt={groundHeight}
        lift={0.22}
        margin={0.8}
        step={1.4}
        color="#4f6973"
        shallow="#8fa9ae"
        foam="#e8f3f5"
        opacity={0.88}
        speed={1.35}
      />
      {built.detailGeos.map((g, i) => <StaticGeo key={i} geometry={g} roughness={0.94} />)}
      {built.steleTexts.length > 0 && <StoneInscriptions texts={built.steleTexts} />}
      <TextAtlasBatch items={built.textItems} />

      <WindGrassField points={placements.grass} windDir={WIND_DIR} strength={1.15} />
      <WindPennants banners={placements.pennants} windDir={WIND_DIR} />
      <FlutedPeakSkyline
        peaks={PEAKS}
        baseY={CLOUD_Y - 10}
        cBase="#3b4a58"
        cMid="#576b7c"
        cTop="#889ba9"
        flatShading
      />
      <DistantPineBelt items={pineBeltItems} />
      <GravityWaterfalls falls={falls} fogColor="#d6e0e8" opacity={0.9} />

      <MapGate {...BACK} onEnter={returnLuanshi} />
      <MapGate {...NEXT} onEnter={leaveTingfeng} />
      {/* 原西侧云海栈道木路路牌门牌已撤：askDown 剧情触发完毕后在此开启往返云海夜市的传送法阵 */}
      <TeleportMagicCircle x={-18.0} z={-40.5} radius={1.8} tint="#7ef5e2" accent="#ffe3a3" visibleWhen={() => chapter.askDown} />
      <TingfengStoryWatcher />
      <AskDownGuideLights />
      <Ch4Cast />
    </group>
  );
}
