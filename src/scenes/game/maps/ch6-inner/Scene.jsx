import { Suspense } from 'react';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import { MistDrift, CloudGlow, BirdFlock, FallingLeaves } from '../kit/SceneryFx';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { enterMap } from '../registry';
import { Vendor, WarmLights } from '../kit/MarketKit';
import {
  InscribedCorridor, MoonGate, PathSlabs, RitualDisc, SealedHall, StoneStele, TeaTable, WindChimes,
} from '../kit/ch6Temple';
import { groundPaint, getMeadow } from './dress';
import { BASE, CLOUD_Y, GRID_X, GRID_Z, terrainHeight } from './heightfield';
import {
  CORRIDOR_SEGMENTS, COURT_RAILS, COURT_STELES, MOON_NORTH, MOON_SOUTH, PROPS, RITUAL_DISC, SCENERY, SEALED_HALL,
  SLAB_ROUTES, TEA_TABLE, WARM_LIGHTS, WALLS,
} from './layout';

const BACK_OUTER = gateOf('ch6-inner', 'ch6-outer');
const TO_WELL = gateOf('ch6-inner', 'ch6-well');
const MEADOW_GREEN = ['#4d5c47', '#5e6c50', '#707a58'];

export default function InnerScene() {
  const wallY = (x, z) => Math.max(terrainHeight(x, z), BASE - 0.04);
  const lights = WARM_LIGHTS.map((p) => ({
    ...p,
    y: wallY(p.x, p.z) + p.dy,
  }));
  const southY = wallY(0, MOON_SOUTH.z);
  const northY = wallY(0, MOON_NORTH.z);
  const hallY = terrainHeight(SEALED_HALL.x, SEALED_HALL.z);
  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <Meadow points={getMeadow()} palette={MEADOW_GREEN} />
      <CloudSea y={CLOUD_Y} size={540} seed={71} amp={0.1} opacity={0.36} />
      <FarPeaks half={85} border={24} y={CLOUD_Y + 0.6} seed={71} />
      <MistDrift center={[0, 8]} rx={64} rz={72} yMin={BASE + 1.2} yMax={BASE + 3.8} count={12} seed={71} color="#dfe4e2" opacity={0.12} />
      <CloudGlow y={CLOUD_Y + 0.7} patches={[
        { x: -38, z: -28, rx: 17, rz: 20, color: '#d8e0e0', opacity: 0.12, phase: 0.5, speed: 0.22 },
        { x: -14, z: -8, rx: 8, rz: 7, color: '#ffb673', opacity: 0.12, phase: 1.8 },
      ]} />
      <BirdFlock count={3} center={[0, 10]} rx={44} rz={52} y={44} seed={71} color="#2a333a" size={0.85} />
      <FallingLeaves center={[-14, -8]} count={10} radius={7} height={3.2} seed={73} color="#cdc5ad" />
      <FallingLeaves center={[0, 26]} count={9} radius={10} height={3.4} seed={75} color="#c9c2ac" />

      <PathSlabs routes={SLAB_ROUTES} heightAt={terrainHeight} seed={77} />

      <MoonGate x={MOON_SOUTH.x} z={MOON_SOUTH.z} y={southY} yaw={MOON_SOUTH.yaw} width={MOON_SOUTH.width} height={MOON_SOUTH.height} radius={MOON_SOUTH.radius} />
      <WindChimes x={-2.4} y={southY + 3.52} z={MOON_SOUTH.z - 0.34} width={1.0} count={4} seed={91} />
      <WindChimes x={2.4} y={southY + 3.52} z={MOON_SOUTH.z - 0.34} width={1.0} count={4} seed={92} />

      <MoonGate x={MOON_NORTH.x} z={MOON_NORTH.z} y={northY} yaw={MOON_NORTH.yaw} width={MOON_NORTH.width} height={MOON_NORTH.height} radius={MOON_NORTH.radius} />
      <WindChimes x={-2.4} y={northY + 3.52} z={MOON_NORTH.z + 0.36} width={1.0} count={4} seed={93} />
      <WindChimes x={2.4} y={northY + 3.52} z={MOON_NORTH.z + 0.36} width={1.0} count={4} seed={94} />

      <InscribedCorridor segments={CORRIDOR_SEGMENTS} heightAt={terrainHeight} />

      <RitualDisc x={RITUAL_DISC.x} z={RITUAL_DISC.z} y={terrainHeight(RITUAL_DISC.x, RITUAL_DISC.z)} radius={RITUAL_DISC.r} />
      {COURT_RAILS.map((r, i) => (
        <Vendor key={`rail-${i}`} id={r.id} x={r.x} z={r.z} y={terrainHeight(r.x, r.z)} yaw={r.yaw} scale={r.scale} />
      ))}
      {COURT_STELES.map((s, i) => (
        <StoneStele
          key={i}
          x={s.x}
          z={s.z}
          y={terrainHeight(s.x, s.z)}
          yaw={s.yaw}
          lines={s.lines}
          vertical
          width={0.95}
          height={2.25}
          seed={s.seed}
          stone={s.dark ? '#716f68' : '#8a877e'}
          bg={s.dark ? '#716f68' : '#8a877e'}
          ink={s.dark ? '#28261f' : '#33312c'}
          hi={s.dark ? '#a29c8e' : '#b9b3a4'}
        />
      ))}

      <SealedHall
        x={SEALED_HALL.x}
        z={SEALED_HALL.z}
        y={hallY}
        yaw={SEALED_HALL.yaw}
        width={SEALED_HALL.width}
        depth={SEALED_HALL.depth}
      />
      <WindChimes x={SEALED_HALL.x - 3.1} y={hallY + 4.02} z={SEALED_HALL.z + 4.1} width={1.2} count={5} seed={95} />
      <WindChimes x={SEALED_HALL.x + 3.1} y={hallY + 4.02} z={SEALED_HALL.z + 4.1} width={1.2} count={5} seed={96} />

      <TeaTable x={TEA_TABLE.x} z={TEA_TABLE.z} y={terrainHeight(TEA_TABLE.x, TEA_TABLE.z)} yaw={TEA_TABLE.yaw} />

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

      {BACK_OUTER ? (
        <MapGate {...BACK_OUTER} marker={false} onEnter={() => enterMap('ch6-outer', { place: 'north' })} />
      ) : null}
      {TO_WELL ? (
        <MapGate {...TO_WELL} marker={false} onEnter={() => enterMap('ch6-well', { place: 'south' })} />
      ) : null}
    </group>
  );
}
