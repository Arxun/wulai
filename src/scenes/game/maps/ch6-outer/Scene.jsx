import { Suspense } from 'react';
import GridGround from '../kit/GridGround';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import { MistDrift, CloudGlow, BirdFlock, FallingLeaves } from '../kit/SceneryFx';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { enterMap } from '../registry';
import { Vendor, WarmLights } from '../kit/MarketKit';
import {
  Armillary, Armory, MoonGate, PathSlabs, SideDoor, StarDisc, StoneStele, TeaTable, WhiteStoneGate, WindChimes,
} from '../kit/ch6Temple';
import { groundPaint, getMeadow } from './dress';
import {
  BASE, CLOUD_Y, GRID_X, GRID_Z, terrainHeight,
} from './heightfield';
import {
  ARMORY, ARMILLARY, ENTRY_GATE, NORTH_MOON, PROPS, SCENERY, SIDE_DOOR, SLAB_ROUTES, STAR_DISC, STAR_STELES,
  TEA_TABLE, TERRACE_RAIL, TERRACE_STAIRS, TERRACE_Y, WALLS, WARM_LIGHTS,
} from './layout';
import Meadow from '../kit/Meadow';

const BACK_ROAD = gateOf('ch6-outer', 'ch6-cloudroad');
const TO_INNER = gateOf('ch6-outer', 'ch6-inner');
const MEADOW_GREEN = ['#52604a', '#627052', '#74805c'];

export default function OuterScene() {
  const wallY = (x, z) => Math.max(terrainHeight(x, z), BASE - 0.04);
  const lights = WARM_LIGHTS.map((p) => ({
    ...p,
    y: wallY(p.x, p.z) + p.dy,
  }));
  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <Meadow points={getMeadow()} palette={MEADOW_GREEN} />
      <CloudSea y={CLOUD_Y} size={540} seed={67} amp={0.1} opacity={0.38} />
      <FarPeaks half={85} border={24} y={CLOUD_Y + 0.6} seed={67} />
      <MistDrift center={[0, 12]} rx={68} rz={74} yMin={BASE + 1.2} yMax={BASE + 3.8} count={12} seed={67} color="#e0e5e2" opacity={0.13} />
      <CloudGlow y={CLOUD_Y + 0.7} patches={[
        { x: -44, z: -28, rx: 18, rz: 22, color: '#dce5e6', opacity: 0.14, phase: 0.6, speed: 0.24 },
        { x: 38, z: 32, rx: 16, rz: 18, color: '#ffc07c', opacity: 0.1, phase: 1.7 },
      ]} />
      <BirdFlock count={5} center={[0, 6]} rx={48} rz={56} y={46} seed={67} color="#28323a" size={0.9} />
      <FallingLeaves center={[-9, 52]} count={10} radius={8} height={3.2} seed={69} color="#cfc8b3" />
      <FallingLeaves center={[8, -62]} count={8} radius={7} height={3.0} seed={71} color="#cbc4ae" />

      <PathSlabs routes={SLAB_ROUTES} heightAt={terrainHeight} seed={73} />

      <WhiteStoneGate x={ENTRY_GATE.x} z={ENTRY_GATE.z} y={wallY(ENTRY_GATE.x, ENTRY_GATE.z)} yaw={ENTRY_GATE.yaw} />
      <WindChimes x={-3.5} y={wallY(0, ENTRY_GATE.z) + 4.62} z={ENTRY_GATE.z - 2.34} width={1.3} count={6} seed={81} />
      <WindChimes x={3.5} y={wallY(0, ENTRY_GATE.z) + 4.62} z={ENTRY_GATE.z - 2.34} width={1.3} count={5} seed={82} />

      <MoonGate
        x={NORTH_MOON.x}
        z={NORTH_MOON.z}
        y={wallY(NORTH_MOON.x, NORTH_MOON.z)}
        yaw={NORTH_MOON.yaw}
        width={NORTH_MOON.width}
        height={NORTH_MOON.height}
        radius={NORTH_MOON.radius}
      />
      <WindChimes x={-2.4} y={wallY(0, NORTH_MOON.z) + 3.52} z={NORTH_MOON.z + 0.36} width={1.0} count={4} seed={83} />
      <WindChimes x={2.4} y={wallY(0, NORTH_MOON.z) + 3.52} z={NORTH_MOON.z + 0.36} width={1.0} count={4} seed={84} />

      <SideDoor x={SIDE_DOOR.x} z={SIDE_DOOR.z} y={wallY(SIDE_DOOR.x, SIDE_DOOR.z)} yaw={SIDE_DOOR.yaw} width={SIDE_DOOR.width} />
      <Armory x={ARMORY.x} z={ARMORY.z} y={terrainHeight(ARMORY.x, ARMORY.z)} yaw={ARMORY.yaw} />
      <WindChimes x={ARMORY.x + 3.6} y={terrainHeight(ARMORY.x, ARMORY.z) + 3.58} z={ARMORY.z + 2.2} width={1.4} count={5} seed={85} />

      <StarDisc x={STAR_DISC.x} z={STAR_DISC.z} y={terrainHeight(STAR_DISC.x, STAR_DISC.z)} radius={STAR_DISC.r} />
      <Armillary x={ARMILLARY.x} z={ARMILLARY.z} y={terrainHeight(ARMILLARY.x, ARMILLARY.z)} scale={ARMILLARY.scale} />
      {STAR_STELES.map((s, i) => (
        <StoneStele
          key={i}
          x={s.x}
          z={s.z}
          y={terrainHeight(s.x, s.z)}
          yaw={s.yaw}
          lines={s.lines}
          vertical
          width={1.0}
          height={s.lines.length > 1 ? 2.3 : 2.15}
          seed={s.seed}
        />
      ))}

      <TeaTable x={TEA_TABLE.x} z={TEA_TABLE.z} y={terrainHeight(TEA_TABLE.x, TEA_TABLE.z)} yaw={TEA_TABLE.yaw} />

      {TERRACE_RAIL.map((p, i) => (
        <Vendor
          key={`rail-${i}`}
          id={p.id}
          x={p.x}
          z={p.z}
          y={terrainHeight(p.x, p.z)}
          yaw={p.yaw}
          scale={p.scale}
        />
      ))}
      <Vendor
        id="terraceStoneStair"
        x={TERRACE_STAIRS.x}
        z={TERRACE_STAIRS.z}
        y={BASE + 0.02}
        yaw={TERRACE_STAIRS.yaw}
        scale={TERRACE_STAIRS.scale}
      />

      {WALLS.map((w, i) => (
        <Vendor
          key={`w-${i}`}
          id={w.id}
          x={w.x}
          z={w.z}
          y={wallY(w.x, w.z)}
          yaw={w.yaw}
          scale={w.scale}
          noShadow
        />
      ))}

      <WarmLights points={lights} />

      <Suspense fallback={null}>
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
            y={terrainHeight(s.x, s.z) + (s.dy ?? 0)}
            yaw={s.yaw}
            scale={s.scale}
            noShadow={s.noShadow ?? true}
          />
        ))}
      </Suspense>

      {BACK_ROAD ? (
        <MapGate {...BACK_ROAD} marker={false} onEnter={() => enterMap('ch6-cloudroad', { place: 'north' })} />
      ) : null}
      {TO_INNER ? (
        <MapGate {...TO_INNER} marker={false} onEnter={() => enterMap('ch6-inner', { place: 'south' })} />
      ) : null}
    </group>
  );
}
