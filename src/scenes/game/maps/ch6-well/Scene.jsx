import { Suspense } from 'react';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import Waterfall from '../kit/Waterfall';
import { MistDrift, CloudGlow, SpringPool, BirdFlock, FallingLeaves } from '../kit/SceneryFx';
import { WarmHalo } from '../kit/NightSky';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { enterMap } from '../registry';
import { Vendor, WarmLights } from '../kit/MarketKit';
import {
  MoonGate, PathSlabs, StoneStele, WellClutter, WellStairGate, WellWater, WindChimes,
} from '../kit/ch6Temple';
import { groundPaint, getMeadow } from './dress';
import {
  BASE, CLOUD_Y, GRID_X, GRID_Z, terrainHeight,
} from './heightfield';
import {
  BUCKET, CLUTTER, MOON_ENTRY, POOLS, PROPS, SCENERY, SLAB_ROUTES, STAIR_GATE, WARM_LIGHTS, WALLS, WELL, WELL_MARK,
} from './layout';

const BACK_INNER = gateOf('ch6-well', 'ch6-inner');
const MEADOW_GREEN = ['#475743', '#58684c', '#6a7853'];

export default function WellScene() {
  const wallY = (x, z) => Math.max(terrainHeight(x, z), BASE - 0.04);
  const lights = WARM_LIGHTS.map((p) => ({
    ...p,
    y: wallY(p.x, p.z) + p.dy,
  }));
  const gateY = wallY(0, MOON_ENTRY.z);
  const wellY = terrainHeight(WELL.x, WELL.z);
  const lampY = terrainHeight(2.8, -4.4);
  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <Meadow points={getMeadow()} palette={MEADOW_GREEN} />
      <CloudSea y={CLOUD_Y} size={460} seed={79} amp={0.12} opacity={0.42} />
      <FarPeaks half={52} border={24} y={CLOUD_Y + 0.6} seed={79} />
      <Waterfall x={-11} y={9.0} z={-25.5} yaw={0} height={18} lean={0.04} />
      <MistDrift center={[0, 2]} rx={30} rz={34} yMin={BASE + 0.9} yMax={BASE + 3.2} count={10} seed={79} color="#dfe6e3" opacity={0.14} />
      <MistDrift center={[-11, -24]} rx={9} rz={7} yMin={BASE + 4} yMax={BASE + 9} count={7} seed={81} color="#e8eeea" opacity={0.2} />
      <CloudGlow y={CLOUD_Y + 0.7} patches={[
        { x: -14, z: -18, rx: 10, rz: 12, color: '#dbe4e2', opacity: 0.13, phase: 0.4, speed: 0.22 },
        { x: 2.8, z: -4.4, rx: 7, rz: 6, color: '#ffb673', opacity: 0.14, phase: 1.5 },
      ]} />
      <BirdFlock count={2} center={[4, 8]} rx={38} rz={44} y={40} seed={79} color="#283138" size={0.85} />
      <FallingLeaves center={[0, -3]} count={15} radius={10} height={3.4} seed={83} color="#cdc4ab" />
      <FallingLeaves center={[-17, -11]} count={8} radius={5.5} height={3.0} seed={85} color="#c8bfa8" />

      <PathSlabs routes={SLAB_ROUTES} heightAt={terrainHeight} seed={87} />

      <MoonGate
        x={MOON_ENTRY.x}
        z={MOON_ENTRY.z}
        y={gateY}
        yaw={MOON_ENTRY.yaw}
        width={MOON_ENTRY.width}
        height={MOON_ENTRY.height}
        radius={MOON_ENTRY.radius}
      />
      <WindChimes x={-2.4} y={gateY + 3.52} z={MOON_ENTRY.z - 0.34} width={1.0} count={4} seed={101} />
      <WindChimes x={2.4} y={gateY + 3.52} z={MOON_ENTRY.z - 0.34} width={1.0} count={4} seed={102} />

      <Vendor id="cryptWellHead" x={WELL.x} z={WELL.z} y={wellY} yaw={0.35} scale={WELL.scale} />
      <WellWater x={WELL.x} z={WELL.z} y={wellY + 0.72} radius={0.58} />
      <WarmHalo x={2.8} y={lampY + 1.55} z={-4.4} size={0.32} color="#ffbf76" />

      <StoneStele
        x={WELL_MARK.x}
        z={WELL_MARK.z}
        y={terrainHeight(WELL_MARK.x, WELL_MARK.z)}
        yaw={WELL_MARK.yaw}
        scale={0.86}
        lines={[]}
        broken
        motif="mountain"
        width={0.95}
        height={1.35}
        seed={43}
        stone="#77766f"
      />

      {POOLS.map((p, i) => (
        <SpringPool key={i} x={p.x} z={p.z} rx={p.rx} rz={p.rz} y={terrainHeight(p.x, p.z)} deep="#142c30" shallow="#50706e" />
      ))}

      <WellClutter x={CLUTTER.x} z={CLUTTER.z} y={terrainHeight(CLUTTER.x, CLUTTER.z)} yaw={CLUTTER.yaw} />
      <Vendor
        id="woodenTeokeBucket"
        x={BUCKET.x}
        z={BUCKET.z}
        y={terrainHeight(BUCKET.x, BUCKET.z)}
        yaw={BUCKET.yaw}
        scale={BUCKET.scale}
      />
      <WellStairGate
        x={STAIR_GATE.x}
        z={STAIR_GATE.z}
        y={terrainHeight(STAIR_GATE.x, STAIR_GATE.z)}
        yaw={STAIR_GATE.yaw}
        scale={STAIR_GATE.scale}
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

      {BACK_INNER ? (
        <MapGate {...BACK_INNER} marker={false} onEnter={() => enterMap('ch6-inner', { place: 'north' })} />
      ) : null}
    </group>
  );
}
