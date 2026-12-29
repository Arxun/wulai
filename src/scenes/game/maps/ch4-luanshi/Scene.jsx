import { useEffect, useMemo } from 'react';
import { leaveLuanshi, returnFromLuanshi } from '../../story/chapter1';
import GridGround from '../kit/GridGround';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import Ch4Cast from '../kit/Ch4Cast';
import CloudSea from '../kit/CloudSea';
import { StaticGeo } from '../kit/Ch7Scenery';
import { TextAtlasBatch } from '../kit/TextAtlasBatch';
import { runCh4GeometrySpecs } from '../kit/ch4GeometryRunner';
import { boxPart, mergeParts } from '../kit/ch7Geometry';
import {
  FlutedPeakSkyline, DistantPineBelt, WindGrassField, WindPennants, GravityWaterfalls,
} from '../kit/Ch4RidgeFx';
import { groundPaint } from './dress';
import { getLuanshiPlacements } from './placements';
import { CLOUD_Y, GRID_X, GRID_Z, L_BRIDGE, groundHeight, lBridgeDeckY, pathX } from './heightfield';
import FarCleft from './FarCleft';
import { getLuanshiPineBelt } from './pineBelt';

const BACK = gateOf('ch4-luanshi', 'huangshan');
const NEXT = gateOf('ch4-luanshi', 'ch4-tingfeng');

/** 全图统一风向：山谷南风往北偏东吹（草伏、松倾、幡飘一致） */
const WIND_DIR = [0.18, -1];

/** 三圈竖向岩槽棱线群峰天际线（主峰+错落副峰，合并 1 网格）：右侧山壁高峻，左侧留云海深谷开阔视野，正南正北留门向走廊 */
function makePeaks() {
  const out = [];
  let seed = 6100;
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + 0.07;
    const dist = 320 + (i % 5) * 32;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    const isGateAxis = Math.abs(Math.sin(a)) > 0.93;
    const rightBoost = x > 40 ? 1.22 : 1.0;
    const h = (isGateAxis ? 84 : 120) * rightBoost + (i % 4) * 16;
    const rx = 38 + (i % 4) * 9, rz = 32 + ((i + 2) % 4) * 8;
    out.push([x, z, h, rx, rz, seed++, 0.48, x > 0 ? -4 : 4]);
    out.push([x - rx * 0.55, z + rz * 0.35, h * 0.72, rx * 0.62, rz * 0.65, seed++, 0.5, 2]);
    out.push([x + rx * 0.58, z - rz * 0.28, h * 0.58, rx * 0.48, rz * 0.5, seed++, 0.52, -2]);
  }
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.16;
    if (Math.sin(a) < -0.75 || (Math.cos(a) < -0.82 && Math.abs(Math.sin(a)) < 0.6)) continue;
    const dist = 205 + (i % 3) * 24;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    const h = (x > 0 ? 78 : 62) + (i % 5) * 11;
    out.push([x, z, h, 26 + (i % 3) * 6, 24 + ((i + 1) % 3) * 5, seed++, 0.26, x > 0 ? -3 : 3]);
  }
  // 对岸可望不可即孤峰（东偏北云海对岸）
  out.push([128, -62, 88, 21, 19, 8881, 0.22, -2]);
  return out;
}

const PEAKS = makePeaks();

export default function LuanshiScene() {
  const placements = useMemo(() => getLuanshiPlacements(), []);

  const built = useMemo(() => {
    const ctx = {
      yAt: groundHeight,
      groundY: groundHeight,
      walkSdf: (x, z) => 0,
      spans: {
        lBridge: {
          ends: L_BRIDGE.ends, length: L_BRIDGE.length, width: L_BRIDGE.width,
        },
      },
      surfaces: { lBridge: lBridgeDeckY },
    };
    const res = runCh4GeometrySpecs(placements.specs, ctx);

    // 对岸孤峰半腰山居（悬挑石台 + 双坡屋舍 + 暖窗自发光，不加任何点光源）
    // 追加到独立合并（与 detailGeo 分开合一次也就 1 个 mesh，避免拆 StaticGeo 已合并的几何）
    const houseParts = [];
    const hx = 115.5, hz = -57.5, hy = CLOUD_Y + 34.5;
    boxPart(houseParts, 7.5, 0.9, 5.2, '#5b6064', hx, hy - 0.45, hz);
    boxPart(houseParts, 5.6, 3.2, 3.8, '#6b675e', hx, hy + 1.6, hz);
    boxPart(houseParts, 6.8, 0.5, 4.9, '#333b40', hx, hy + 3.4, hz);
    boxPart(houseParts, 5.4, 1.1, 3.4, '#2f373c', hx, hy + 3.95, hz);

    const extraGlow = [];
    for (let i = 0; i < 5; i++) {
      boxPart(extraGlow, 0.55, 0.72, 0.12, '#ffc66e', hx - 2.1 + i * 1.05, hy + 1.75, hz + 1.96);
    }
    boxPart(extraGlow, 4.8, 0.12, 0.1, '#ffb957', hx, hy + 1.1, hz + 1.98);

    const textItems = [...res.textItems, ...placements.textItems];
    return {
      detailGeos: res.detailGeos,
      houseParts,
      extraGlow,
      textItems,
    };
  }, [placements]);

  // 远景松树林带只放远坡山壁，走纯数据净空筛选（旧版按半径 48 起撒没查路距，43 棵 10~15m 剪纸直接插进路上糊住镜头）
  const pineBeltItems = useMemo(() => getLuanshiPineBelt(), []);

  const falls = useMemo(() => [
    {
      x: pathX(34) + 16.5, yTop: groundHeight(pathX(34) + 16.5, 34) - 0.4, z: 34,
      drop: groundHeight(pathX(34) + 16.5, 34) - (CLOUD_Y - 2),
      width: 2.2, dirX: -1, dirZ: 0.15, throwDist: 2.2,
    },
    {
      x: 21.5, yTop: groundHeight(21.5, 3.8), z: 3.6,
      drop: Math.max(4, groundHeight(21.5, 3.8) - (CLOUD_Y - 4)),
      width: 1.3, dirX: -0.3, dirZ: 1, throwDist: 1.0,
    },
    {
      x: -16.5, yTop: groundHeight(-16.5, -3.6) + 0.5, z: -3.4,
      drop: Math.max(4, groundHeight(-16.5, -3.6) - (CLOUD_Y - 4)),
      width: 1.1, dirX: 0.2, dirZ: -1, throwDist: 0.9,
    },
  ], []);

  return (
    <group>
      <GridGround heightAt={groundHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <group position={[-255, 0, 0]}>
        <CloudSea y={CLOUD_Y - 0.9} size={470} seed={11} />
      </group>
      {built.detailGeos.map((g, i) => <StaticGeo key={i} geometry={g} roughness={0.94} />)}
      <RawPartsMesh parts={built.houseParts} />
      <RawGlowMesh parts={built.extraGlow} />
      <TextAtlasBatch items={built.textItems} />

      <WindGrassField points={placements.grass} windDir={WIND_DIR} />
      <WindPennants banners={placements.pennants} windDir={WIND_DIR} />
      <FlutedPeakSkyline
        peaks={PEAKS}
        baseY={CLOUD_Y - 10}
        cBase="#3e4d5b"
        cMid="#596d7d"
        cTop="#889ba9"
        flatShading
      />
      <DistantPineBelt items={pineBeltItems} />
      <GravityWaterfalls falls={falls} fogColor="#d8e2ea" opacity={0.88} />
      <FarCleft />

      <MapGate {...BACK} onEnter={returnFromLuanshi} />
      <MapGate {...NEXT} onEnter={leaveLuanshi} />
      <Ch4Cast />
    </group>
  );
}


function RawPartsMesh({ parts }) {
  const geo = useMemo(() => mergeParts(parts), [parts]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} castShadow={false} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.95} flatShading />
    </mesh>
  );
}

function RawGlowMesh({ parts }) {
  const geo = useMemo(() => mergeParts(parts), [parts]);
  useEffect(() => () => geo.dispose(), [geo]);
  if (!geo.attributes.position || geo.attributes.position.count === 0) return null;
  return (
    <mesh geometry={geo} renderOrder={4}>
      <meshBasicMaterial vertexColors toneMapped={false} fog={false} side={2} />
    </mesh>
  );
}
