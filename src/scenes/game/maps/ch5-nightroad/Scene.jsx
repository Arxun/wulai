import GridGround from '../kit/GridGround';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import { NightSky, SkyLanterns } from '../kit/NightSky';
import { MistDrift, CloudGlow, WarmPools, FloatingIsles, BirdFlock, SpringPool } from '../kit/SceneryFx';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { leaveNightroad } from '../../story/chapter1';
import TeleportMagicCircle from '../../fx/TeleportMagicCircle';
import {
  VendorBatch,
  Deck,
  LanternStrings,
  LineSupports,
  PaifangGate,
  Platform,
  RimRail,
  SignBoard,
  WarmLights,
} from '../kit/MarketKit';
import { NightroadDressing } from '../kit/Ch5Dressing';
import * as L from './layout';
import * as H from './heightfield';
import { groundPaint } from './dress';
import {
  BASE, GRID_X, GRID_Z, ROUTES, edgeOver, terrainHeight,
} from './heightfield';
import {
  ARCHES,
  BUILDINGS,
  POND,
  DECK_ROUTES,
  ENTRANCE,
  ENTRANCE_BOARD,
  LANTERN_LINES,
  PROPS,
  RAIL_TRIMS,
  SCENERY,
  VIEW,
  VIEW_ENTRY_ANGLE,
  WARM_LIGHTS,
} from './layout';

const GATE = gateOf('ch5-nightroad', 'ch5-market-a');

const VENDOR_ITEMS = [
  ...BUILDINGS.map((b) => ({ id: b.id, x: b.x, z: b.z, y: BASE, yaw: b.yaw, scale: b.scale })),
  ...PROPS.map((p) => ({ id: p.id, x: p.x, z: p.z, y: terrainHeight(p.x, p.z), yaw: p.yaw, scale: p.scale })),
  ...SCENERY.map((s) => ({ id: s.id, x: s.x, z: s.z, y: s.y, yaw: s.yaw, scale: s.scale, noShadow: Boolean(s.noShadow) })),
];

const RAIL_OPEN = (x, z) => edgeOver(x, z) < -0.06;

export default function NightroadScene() {
  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <CloudSea y={-0.2} size={560} seed={29} amp={0.11} opacity={0.42} />
      <FarPeaks half={115} border={28} y={0.8} seed={29} />
      <NightSky seed={29} />
      <SkyLanterns count={22} seed={31} center={[0, 10]} rx={74} rz={82} y0={6.5} y1={15} />
      <MistDrift center={[0, 12]} rx={64} rz={74} yMin={1.9} yMax={3.4} count={13} seed={29} color="#aebdc8" opacity={0.2} />
      <MistDrift center={[0, 8]} rx={104} rz={108} yMin={1.2} yMax={7.5} count={18} seed={91} color="#aebdc8" opacity={0.26} />
      <CloudGlow y={2.68} patches={[
        { x: -30, z: -48, rx: 22, rz: 30, color: '#aebdce', opacity: 0.16, phase: 0.4, speed: 0.3 },
        { x: -2, z: 108, rx: 14, rz: 7, color: '#ffab5e', opacity: 0.18, phase: 1.2 },
        { x: -64, z: 24, rx: 14, rz: 9, color: '#ffab5e', opacity: 0.16, phase: 2.3 },
        { x: 46, z: -64, rx: 14, rz: 9, color: '#ffab5e', opacity: 0.14, phase: 3.1 },
      ]} />
      <WarmPools lines={LANTERN_LINES} y={BASE + 0.086} opacity={0.14} />
      <FloatingIsles isles={[
        { x: -78, y: 16, z: -30, size: 1.1, top: 'chinesePagoda', topScale: 0.46, yaw: 0.4, topYaw: 0.4, phase: 0.3 },
        { x: 84, y: 22, z: 6, size: 1.0, top: 'chinesePavilion', topScale: 0.62, yaw: 1.2, topYaw: 1.2, phase: 1.8 },
        { x: -54, y: 12, z: 92, size: 0.85, top: 'japaneseBlackPine', topScale: 0.58, yaw: 2.0, topYaw: 2.0, phase: 3.3 },
      ]} />
      <BirdFlock count={7} center={[0, 22]} rx={50} rz={64} y={25} seed={17} color="#0f151c" />

      {DECK_ROUTES.map((key, i) => (
        <Deck
          key={key}
          points={ROUTES[key].points}
          yAt={terrainHeight}
          surface={i === 0 ? 0.07 : 0.075}
          stiltDepth={4.2}
          rails={[-1, 1]}
          railEvery={4}
          railH={0.8}
          railTrim={RAIL_TRIMS[key]}
          railOpen={RAIL_OPEN}
          seed={31 + i * 2}
          posts={{ every: 3, size: 0.16 }}
        />
      ))}

      <Platform x={ENTRANCE.x} z={ENTRANCE.z} rx={ENTRANCE.rx} rz={ENTRANCE.rz} y={BASE} seed={41} />
      <RimRail x={ENTRANCE.x} z={ENTRANCE.z} rx={ENTRANCE.rx} rz={ENTRANCE.rz} y={BASE} from={Math.PI / 2} gap={2.2} posts={28} />
      <Platform x={VIEW.x} z={VIEW.z} rx={VIEW.rx} rz={VIEW.rz} y={BASE} seed={43} />
      <RimRail x={VIEW.x} z={VIEW.z} rx={VIEW.rx} rz={VIEW.rz} y={BASE} from={VIEW_ENTRY_ANGLE} gap={1.0} posts={20} />

      <SpringPool x={POND.x} z={POND.z} rx={POND.rx} rz={POND.rz} y={BASE} />
      <SignBoard
        lines={ENTRANCE_BOARD.lines}
        x={ENTRANCE_BOARD.x}
        z={ENTRANCE_BOARD.z}
        groundY={terrainHeight(ENTRANCE_BOARD.x, ENTRANCE_BOARD.z)}
        yaw={ENTRANCE_BOARD.yaw}
        w={ENTRANCE_BOARD.w}
        bg={ENTRANCE_BOARD.bg}
        fg={ENTRANCE_BOARD.fg}
        sub={ENTRANCE_BOARD.sub}
        seed={ENTRANCE_BOARD.seed}
      />

      {ARCHES.map((a, i) => (
        <PaifangGate key={i} {...a} y={BASE} seed={21 + i * 2} />
      ))}
      <LineSupports lines={LANTERN_LINES} yAt={terrainHeight} seed={43} />
      <LanternStrings lines={LANTERN_LINES} yAt={terrainHeight} seed={41} />
      <WarmLights points={WARM_LIGHTS} />

      <VendorBatch items={VENDOR_ITEMS} yAt={terrainHeight} />

      <NightroadDressing L={L} H={H} />

      {/* 原回听风台石碑门牌已撤：回程直接走传送法阵回听风台 */}
      <TeleportMagicCircle x={15.2} z={102.6} radius={1.8} tint="#7ef5e2" accent="#ffe3a3" />
      {GATE ? <MapGate {...GATE} marker={false} onEnter={leaveNightroad} /> : null}
    </group>
  );
}
