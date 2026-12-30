import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';
import GridGround from '../kit/GridGround';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import { NightSky, SkyLanterns } from '../kit/NightSky';
import { MistDrift, CloudGlow, WarmPools, FloatingIsles, BirdFlock } from '../kit/SceneryFx';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { leaveMarketBToA, leaveMarketBToCloudroad } from '../../story/chapter1';
import {
  StallBatch,
  VendorBatch,
  Deck,
  LanternStrings,
  LineSupports,
  PaperLines,
  PaifangGate,
  Platform,
  RimRail,
  STALL_CLOTHS,
  SignBoard,
  Steam,
  WarmLights,
} from '../kit/MarketKit';
import { placeOnRoute } from '../kit/ch5Network';
import { MarketBDressing } from '../kit/Ch5Dressing';
import * as L from './layout';
import * as H from './heightfield';
import { groundPaint } from './dress';
import WorldExtraNpcStands from '../kit/WorldExtraNpcStands';
import {
  BASE, GRID_X, GRID_Z, ROUTES, edgeOver, terrainHeight,
} from './heightfield';
import {
  ALL_LANTERN_LINES,
  ALL_PAPER_LINES,
  ALL_SUPPORT_LINES,
  ARCHES,
  BOARD_PLANS,
  BUILDINGS,
  EXIT_STELE,
  EXIT_STAIR_RAILS,
  PROPS,
  SCENERY,
  STALL_PLANS,
  VIEW,
  VIEW_ENTRY_ANGLE,
  VIEW_STALL,
  WARM_LIGHTS,
  boardPlace,
  stallPlace,
} from './layout';

const GATE_BACK = gateOf('ch5-market-b', 'ch5-market-a');
const GATE_TO_CLOUDROAD = gateOf('ch5-market-b', 'ch6-cloudroad');

const STALLS_BATCH = [
  ...STALL_PLANS.map((p) => {
    const pos = stallPlace(p);
    return {
      kind: p.kind, x: pos.x, y: BASE, z: pos.z, yaw: pos.yaw,
      cloth: STALL_CLOTHS[p.cloth % STALL_CLOTHS.length],
      seed: p.seed,
      label: p.label ?? (p.kind === 'basic' ? '杂' : undefined),
      scale: 1,
    };
  }),
  {
    kind: VIEW_STALL.kind, x: VIEW_STALL.x, z: VIEW_STALL.z, y: BASE, yaw: VIEW_STALL.yaw,
    cloth: STALL_CLOTHS[VIEW_STALL.cloth], seed: VIEW_STALL.seed, label: VIEW_STALL.label, scale: VIEW_STALL.scale,
  },
];

const VENDOR_ITEMS = [
  ...BUILDINGS.map((b) => ({ id: b.id, x: b.x, z: b.z, y: BASE, yaw: b.yaw, scale: b.scale })),
  ...PROPS.map((p) => ({ id: p.id, x: p.x, z: p.z, y: terrainHeight(p.x, p.z), yaw: p.yaw, scale: p.scale })),
  ...SCENERY.map((s) => ({ id: s.id, x: s.x, z: s.z, y: s.y, yaw: s.yaw, scale: s.scale, noShadow: Boolean(s.noShadow) })),
];

const RAIL_OPEN = (x, z) => edgeOver(x, z) < -0.06;

const MAIN_RAIL_GAPS = [
  { side: 1, from: -7, to: 4 },
  { side: 1, from: -55, to: -45 },
  { side: -1, from: 41, to: 51 },
  { side: -1, from: -53, to: -43 },
];

function localPoint(x, z, yaw, lx, lz) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [x + c * lx + s * lz, z - s * lx + c * lz];
}

function ExitStairs() {
  const geometry = useMemo(() => {
    const parts = [];
    const step = (w, h, d, color, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
      g.translate(x, y, z);
      return paintSolid(g, color);
    };
    for (let i = 0; i < 8; i++) {
      const z = -109.6 - i * 0.8;
      const y = terrainHeight(0, z) - 0.09;
      parts.push(step(4.3, 0.2, 0.9, i % 2 ? '#666760' : '#5d605c', 0, y, z));
    }
    // 两侧收口石栏（底座 + 栏板 + 压顶石，与 EXIT_STAIR_RAIL_BOXES 尺寸严格一致）
    for (const r of EXIT_STAIR_RAILS) {
      const gy = terrainHeight(r.x, r.z);
      parts.push(step(r.w, 0.24, r.d + 0.08, '#5d635e', r.x, gy + 0.12, r.z));
      parts.push(step(r.w - 0.1, 0.62, r.d - 0.08, '#686e69', r.x, gy + 0.24 + 0.31, r.z));
      parts.push(step(r.w + 0.06, 0.18, r.d + 0.08, '#7a807a', r.x, gy + 0.86 + 0.09, r.z));
      // 栏板分缝立柱（贴在 r.d 厚度内）
      for (const ox of [-r.w / 2 + 0.12, 0, r.w / 2 - 0.12]) {
        parts.push(step(0.24, r.h - 0.12, r.d, '#737973', r.x + ox, gy + (r.h - 0.12) / 2 + 0.08, r.z));
      }
    }
    for (const x of [-2.55, 2.55]) {
      for (let i = 0; i < 4; i++) {
        const z = -110.0 - i * 1.5;
        parts.push(step(0.6, 1.3, 1.5, i % 2 ? '#555a58' : '#4c504e', x, terrainHeight(x, z) + 0.4, z));
      }
    }
    const g = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    applyFaceTint(g, 0.06, 71);
    return g;
  }, []);
  return <FacetMesh geometry={geometry} roughness={0.96} castShadow={false} />;
}

const PAPER_BITS = [
  [46, -1, 2.2, 0.6], [42, 1, 1.6, 1.3], [36, 1, 2.6, 0.2], [32, -1, 1.4, 2.0],
  [26, -1, 2.8, 0.8], [22, 1, 1.2, 1.1], [16, 1, 2.4, 2.5], [12, -1, 1.8, 0.4],
  [8, -1, 2.3, 1.7], [4, 1, 1.7, 0.9],
].map(([z, side, inset, r]) => {
  const p = placeOnRoute(ROUTES.main, { z, side, inset });
  return [p.x, p.z, r];
});

function PaperBits() {
  return (
    <group>
      {PAPER_BITS.map(([x, z, r], i) => (
        <mesh key={i} position={[x, BASE + 0.085, z]} rotation={[-Math.PI / 2, 0, r]}>
          <planeGeometry args={[0.28, 0.18]} />
          <meshStandardMaterial color={i % 2 ? '#d8caa8' : '#c1b18e'} roughness={0.95} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

export default function MarketBScene() {
  const steleY = terrainHeight(EXIT_STELE.x, EXIT_STELE.z) - (EXIT_STELE.sink ?? 0);
  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <CloudSea y={0.2} size={680} seed={43} amp={0.12} opacity={0.42} />
      <FarPeaks half={130} border={28} y={0.6} seed={43} />
      <NightSky seed={43} />
      <SkyLanterns count={30} seed={47} center={[0, 0]} rx={92} rz={90} y0={7.5} y1={17} />
      <MistDrift center={[0, 12]} rx={78} rz={84} yMin={2.4} yMax={4.0} count={16} seed={43} />
      <MistDrift center={[0, 8]} rx={118} rz={122} yMin={0.8} yMax={8.5} count={20} seed={83} opacity={0.24} />
      <CloudGlow y={3.12} patches={[
        { x: -20, z: -64, rx: 24, rz: 34, color: '#b9c8d8', opacity: 0.17, phase: 0.5, speed: 0.26 },
        { x: 0, z: 120, rx: 20, rz: 9, color: '#ffab5e', opacity: 0.23, phase: 1.4 },
        { x: -70, z: 24, rx: 16, rz: 10, color: '#ffab5e', opacity: 0.17, phase: 2.4 },
        { x: 58, z: -60, rx: 18, rz: 10, color: '#ffab5e', opacity: 0.16, phase: 3.3 },
      ]} />
      <WarmPools lines={ALL_LANTERN_LINES} y={BASE + 0.086} opacity={0.14} />
      <FloatingIsles isles={[
        { x: -88, y: 22, z: 20, size: 1.2, top: 'chinesePagoda', topScale: 0.46, yaw: 0.5, topYaw: 0.5, phase: 0.4 },
        { x: 92, y: 26, z: -10, size: 1.0, top: 'chinesePavilion', topScale: 0.65, yaw: 1.3, topYaw: 1.3, phase: 1.6 },
        { x: -58, y: 15, z: 112, size: 0.9, top: 'japaneseBlackPine', topScale: 0.6, yaw: 2.1, topYaw: 2.1, phase: 3.0 },
        { x: 66, y: 30, z: 96, size: 0.8, top: 'sugiCedar', topScale: 0.42, yaw: 0.3, topYaw: 0.3, phase: 4.3 },
      ]} />
      <BirdFlock count={9} center={[0, 34]} rx={60} rz={72} y={31} seed={13} color="#121a22" />

      <Deck
        points={ROUTES.main.points}
        yAt={terrainHeight}
        stiltDepth={5.0}
        rails={[-1, 1]}
        railOpen={RAIL_OPEN}
        railEvery={4}
        railH={0.84}
        railGaps={MAIN_RAIL_GAPS}
        seed={51}
        posts={{ every: 3, size: 0.17 }}
      />
      <Deck
        points={ROUTES.food.points}
        yAt={terrainHeight}
        surface={0.075}
        stiltDepth={5.0}
        rails={[-1, 1]}
        railOpen={RAIL_OPEN}
        railEvery={4}
        railH={0.82}
        railTrim={[0.03, 0.97]}
        seed={53}
        posts={{ every: 3, size: 0.16 }}
      />
      <Deck
        points={ROUTES.west.points}
        yAt={terrainHeight}
        surface={0.075}
        stiltDepth={5.0}
        rails={[-1, 1]}
        railOpen={RAIL_OPEN}
        railEvery={4}
        railH={0.82}
        railTrim={[0.03, 0.97]}
        seed={55}
        posts={{ every: 3, size: 0.16 }}
      />

      <Platform x={VIEW.x} z={VIEW.z} rx={VIEW.rx} rz={VIEW.rz} y={BASE} seed={57} />
      <RimRail x={VIEW.x} z={VIEW.z} rx={VIEW.rx} rz={VIEW.rz} y={BASE} from={VIEW_ENTRY_ANGLE} gap={0.95} posts={22} />

      {ARCHES.map((a, i) => (
        <PaifangGate key={i} {...a} y={BASE} seed={17 + i * 2} />
      ))}
      <ExitStairs />
      <PaperBits />
      <SignBoard
        lines={EXIT_STELE.lines}
        x={EXIT_STELE.x}
        z={EXIT_STELE.z}
        groundY={steleY}
        yaw={EXIT_STELE.yaw}
        w={EXIT_STELE.w}
        h={EXIT_STELE.h}
        vertical
        posts={false}
        bg={EXIT_STELE.bg}
        fg={EXIT_STELE.fg}
        seed={EXIT_STELE.seed}
      />

      <StallBatch stalls={STALLS_BATCH} />

      {STALL_PLANS.filter((p) => p.kind === 'soup').map((p) => {
        const pos = stallPlace(p);
        const [sx, sz] = localPoint(pos.x, pos.z, pos.yaw, -0.55, 0.58);
        return <Steam key={`steam-${p.seed}`} x={sx} y={BASE + 1.08} z={sz} count={4} rise={1.25} size={0.14} spread={0.26} />;
      })}

      {BOARD_PLANS.map((b) => {
        const pos = boardPlace(b);
        return (
          <SignBoard
            key={b.seed}
            lines={b.lines}
            x={pos.x}
            z={pos.z}
            groundY={BASE}
            yaw={pos.yaw}
            w={b.w}
            posts
            bg={b.bg}
            fg={b.fg}
            seed={b.seed}
          />
        );
      })}

      <LineSupports lines={ALL_SUPPORT_LINES} yAt={terrainHeight} seed={61} />
      <LanternStrings lines={ALL_LANTERN_LINES} yAt={terrainHeight} seed={63} />
      <PaperLines lines={ALL_PAPER_LINES} yAt={terrainHeight} seed={65} />
      <WarmLights points={WARM_LIGHTS} />

      <VendorBatch items={VENDOR_ITEMS} yAt={terrainHeight} />

      <MarketBDressing L={L} H={H} />
      <WorldExtraNpcStands mapId="ch5-market-b" yAt={terrainHeight} />

      {GATE_BACK ? <MapGate {...GATE_BACK} onEnter={leaveMarketBToA} /> : null}
      {/* 天都峰北出口：石阶与旧「天都峰」碑已摆在场上，只挂不可见切换触发盒，人走进石阶口即切到云海长路 */}
      {GATE_TO_CLOUDROAD ? <MapGate {...GATE_TO_CLOUDROAD} marker={false} onEnter={leaveMarketBToCloudroad} /> : null}
    </group>
  );
}
