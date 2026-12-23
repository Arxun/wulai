import { Suspense, useMemo } from 'react';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { propMesh } from '../kit/props';
import GridGround from '../kit/GridGround';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import { NightSky, SkyLanterns } from '../kit/NightSky';
import { MistDrift, CloudGlow, WarmPools, FloatingIsles, BirdFlock } from '../kit/SceneryFx';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { enterMap } from '../registry';
import {
  Deck,
  LanternStrings,
  LineSupports,
  PaifangGate,
  STALL_CLOTHS,
  SignBoard,
  Stall,
  Vendor,
  WarmLights,
} from '../kit/MarketKit';
import { groundPaint } from './dress';
import { BASE, GRID_X, GRID_Z, ROUTES, edgeOver, terrainHeight } from './heightfield';
import {
  ARCHES,
  BOARD_PLANS,
  BUILDINGS,
  LANTERN_LINES,
  PROPS,
  SCATTER_PROPS,
  SCENERY,
  STALL_PLANS,
  WARM_LIGHTS,
  boardPlace,
  stallPlace,
} from './layout';

const GATE_BACK = gateOf('ch5-market-a', 'ch5-nightroad');

const RAIL_OPEN = (x, z) => edgeOver(x, z) < -0.06;
const GATE_NEXT = gateOf('ch5-market-a', 'ch5-market-b');

function ScatterProp({ kind, x, z, yaw = 0, scale = 1 }) {
  const geometry = useMemo(() => propMesh(kind, 1), [kind]);
  return (
    <FacetMesh
      geometry={geometry}
      position={[x, terrainHeight(x, z), z]}
      rotation={[0, yaw, 0]}
      scale={scale}
      roughness={0.92}
    />
  );
}

const MAIN_RAIL_GAPS = [
  { side: 1, from: 54, to: 69 },
  { side: 1, from: 6, to: 18 },
  { side: -1, from: 58, to: 70 },
  { side: -1, from: 10, to: 22 },
  { side: 1, from: -49, to: -38 },
  { side: 1, from: -7, to: 4 },
];

export default function MarketAScene() {
  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <CloudSea y={0.2} size={640} seed={37} amp={0.12} opacity={0.42} />
      <FarPeaks half={130} border={28} y={0.6} seed={37} />
      <NightSky seed={37} />
      <SkyLanterns count={28} seed={41} center={[0, 22]} rx={88} rz={92} y0={7.5} y1={17} />
      <MistDrift center={[0, 24]} rx={76} rz={86} yMin={2.4} yMax={4.0} count={15} seed={37} />
      <CloudGlow y={3.12} patches={[
        { x: -34, z: -72, rx: 26, rz: 36, color: '#b9c8d8', opacity: 0.17, phase: 0.3, speed: 0.28 },
        { x: 4, z: 120, rx: 20, rz: 9, color: '#ffab5e', opacity: 0.24, phase: 1.1 },
        { x: -60, z: 34, rx: 16, rz: 10, color: '#ffab5e', opacity: 0.17, phase: 2.2 },
        { x: 62, z: -50, rx: 18, rz: 10, color: '#ffab5e', opacity: 0.16, phase: 3.0 },
      ]} />
      <WarmPools lines={LANTERN_LINES} y={BASE + 0.086} opacity={0.15} />
      <FloatingIsles isles={[
        { x: -76, y: 20, z: -36, size: 1.25, top: 'chinesePagoda', topScale: 0.48, yaw: 0.4, topYaw: 0.4, phase: 0.2 },
        { x: 88, y: 26, z: -30, size: 1.05, top: 'chinesePavilion', topScale: 0.62, yaw: 1.1, topYaw: 1.1, phase: 1.7 },
        { x: -58, y: 16, z: 110, size: 0.92, top: 'sugiCedar', topScale: 0.42, yaw: 2.0, topYaw: 2.0, phase: 3.1 },
        { x: 78, y: 30, z: 88, size: 0.8, top: null, yaw: 0.2, phase: 4.0 },
      ]} />
      <BirdFlock count={8} center={[0, 34]} rx={56} rz={70} y={30} seed={11} color="#121a22" />

      <Deck
        points={ROUTES.main.points}
        yAt={terrainHeight}
        stiltDepth={4.8}
        rails={[-1, 1]}
        railOpen={RAIL_OPEN}
        railEvery={4}
        railH={0.84}
        railGaps={MAIN_RAIL_GAPS}
        seed={31}
        posts={{ every: 3, size: 0.17 }}
      />
      <Deck
        points={ROUTES.east.points}
        yAt={terrainHeight}
        surface={0.075}
        stiltDepth={4.8}
        rails={[-1, 1]}
        railOpen={RAIL_OPEN}
        railEvery={4}
        railH={0.82}
        railTrim={[0.03, 0.97]}
        seed={33}
        posts={{ every: 3, size: 0.16 }}
      />
      <Deck
        points={ROUTES.west.points}
        yAt={terrainHeight}
        surface={0.075}
        stiltDepth={4.8}
        rails={[-1, 1]}
        railOpen={RAIL_OPEN}
        railEvery={4}
        railH={0.82}
        railTrim={[0.03, 0.97]}
        seed={35}
        posts={{ every: 3, size: 0.16 }}
      />
      <Deck
        points={ROUTES.dark.points}
        yAt={terrainHeight}
        surface={0.08}
        stiltDepth={4.8}
        rails={[-1, 1]}
        railOpen={RAIL_OPEN}
        railEvery={4}
        railH={0.68}
        railTrim={[0.045, 0.955]}
        seed={37}
        posts={{ every: 3, size: 0.15 }}
      />

      {ARCHES.map((a, i) => (
        <PaifangGate key={i} {...a} y={BASE} seed={11 + i * 2} />
      ))}

      {STALL_PLANS.map((p) => {
        const pos = stallPlace(p);
        return (
          <Stall
            key={p.seed}
            kind={p.kind}
            x={pos.x}
            z={pos.z}
            y={BASE}
            yaw={pos.yaw}
            cloth={STALL_CLOTHS[p.cloth % STALL_CLOTHS.length]}
            seed={p.seed}
            label={p.label ?? (p.kind === 'basic' ? '杂' : undefined)}
          />
        );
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

      {SCATTER_PROPS.map((p, i) => (
        <ScatterProp key={i} kind={p.kind} x={p.x} z={p.z} yaw={p.yaw} scale={p.scale} />
      ))}

      <LineSupports lines={LANTERN_LINES} yAt={terrainHeight} seed={48} />
      <LanternStrings lines={LANTERN_LINES} yAt={terrainHeight} seed={47} />
      <WarmLights points={WARM_LIGHTS} />

      <Suspense fallback={null}>
        {BUILDINGS.map((b, i) => (
          <Vendor key={`b-${i}`} id={b.id} x={b.x} z={b.z} y={BASE} yaw={b.yaw} scale={b.scale} />
        ))}
        {PROPS.map((p, i) => (
          <Vendor
            key={`p-${i}`}
            id={p.id}
            x={p.x}
            z={p.z}
            y={terrainHeight(p.x, p.z)}
            yaw={p.yaw}
            scale={p.scale}
          />
        ))}
        {SCENERY.map((s, i) => (
          <Vendor
            key={`s-${i}`}
            id={s.id}
            x={s.x}
            z={s.z}
            y={s.y}
            yaw={s.yaw}
            scale={s.scale}
            noShadow={s.noShadow}
          />
        ))}
      </Suspense>

      {GATE_BACK ? <MapGate {...GATE_BACK} onEnter={() => enterMap('ch5-nightroad', { place: 'north' })} /> : null}
      {GATE_NEXT ? (
        <MapGate
          {...GATE_NEXT}
          marker={false}
          onEnter={() => enterMap('ch5-market-b', { place: 'south' })}
        />
      ) : null}
    </group>
  );
}
