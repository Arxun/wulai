import { Suspense } from 'react';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import { NightSky } from '../kit/NightSky';
import { MistDrift, CloudGlow, SpringPool, BirdFlock, FallingLeaves } from '../kit/SceneryFx';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { enterMap } from '../registry';
import { SignBoard, Vendor, WarmLights } from '../kit/MarketKit';
import { PathSlabs, StoneStele, WhiteStoneGate, WindChimes } from '../kit/ch6Temple';
import { groundPaint, getMeadow } from './dress';
import {
  BASE, CLOUD_Y, GRID_X, GRID_Z, ROUTES, terrainHeight,
} from './heightfield';
import {
  BARRIERS, BOARDS, BROKEN_STELE, POOLS, PROPS, SCENERY, TEMPLE_GATE, WARM_LIGHTS, ZHENSHAN_STELE,
} from './layout';

const BACK_MARKET = gateOf('ch6-cloudroad', 'ch5-market-b');
const TO_OUTER = gateOf('ch6-cloudroad', 'ch6-outer');
const MEADOW_GREEN = ['#455642', '#57684b', '#6a7a56'];

const SLAB_ROUTES = [
  { points: ROUTES.main.points, width: 0.82, step: 2.3 },
  { points: ROUTES.hollow.points, width: 0.74, step: 2.6 },
  { points: ROUTES.eastview.points, width: 0.68, step: 2.5 },
];

export default function CloudroadScene() {
  const gateY = terrainHeight(TEMPLE_GATE.x, TEMPLE_GATE.z);
  const lights = WARM_LIGHTS.map((p) => ({
    ...p,
    y: terrainHeight(p.x, p.z) + p.dy,
  }));
  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <Meadow points={getMeadow()} palette={MEADOW_GREEN} />
      <CloudSea y={CLOUD_Y} size={560} seed={61} amp={0.12} opacity={0.44} />
      <FarPeaks half={120} border={28} y={CLOUD_Y + 0.5} seed={61} />
      <NightSky seed={61} />
      <MistDrift center={[0, 6]} rx={78} rz={96} yMin={CLOUD_Y + 1.2} yMax={CLOUD_Y + 5.2} count={14} seed={61} color="#aebdc8" opacity={0.16} />
      <CloudGlow y={CLOUD_Y + 0.55} patches={[
        { x: -34, z: -56, rx: 22, rz: 30, color: '#b7c5cf', opacity: 0.15, phase: 0.5, speed: 0.26 },
        { x: 34, z: 42, rx: 18, rz: 24, color: '#b7c5cf', opacity: 0.13, phase: 1.8, speed: 0.3 },
        { x: 2, z: 104, rx: 12, rz: 8, color: '#ffb46a', opacity: 0.15, phase: 2.5 },
      ]} />
      <BirdFlock count={4} center={[0, 16]} rx={58} rz={76} y={34} seed={61} color="#1a2229" size={0.85} />
      <FallingLeaves center={[17.5, 35]} count={8} radius={5.5} height={2.2} seed={63} color="#b9ae97" />

      <PathSlabs routes={SLAB_ROUTES} heightAt={terrainHeight} seed={65} />

      <WhiteStoneGate x={TEMPLE_GATE.x} z={TEMPLE_GATE.z} y={gateY} yaw={0} />
      <WindChimes x={-3.5} y={gateY + 4.62} z={TEMPLE_GATE.z + 2.34} width={1.3} count={6} seed={71} />
      <WindChimes x={3.5} y={gateY + 4.62} z={TEMPLE_GATE.z + 2.34} width={1.3} count={5} seed={72} />
      <WindChimes x={-3.5} y={gateY + 4.62} z={TEMPLE_GATE.z - 2.34} width={1.3} count={5} seed={73} />
      <WindChimes x={3.5} y={gateY + 4.62} z={TEMPLE_GATE.z - 2.34} width={1.3} count={6} seed={74} />

      <StoneStele
        x={BROKEN_STELE.x}
        z={BROKEN_STELE.z}
        y={terrainHeight(BROKEN_STELE.x, BROKEN_STELE.z)}
        yaw={BROKEN_STELE.yaw}
        scale={BROKEN_STELE.scale}
        lines={['天都峰']}
        broken
        vertical
        motif="mountain"
        width={1.15}
        height={2.2}
        seed={11}
      />
      <StoneStele
        x={ZHENSHAN_STELE.x}
        z={ZHENSHAN_STELE.z}
        y={terrainHeight(ZHENSHAN_STELE.x, ZHENSHAN_STELE.z)}
        yaw={ZHENSHAN_STELE.yaw}
        scale={ZHENSHAN_STELE.scale}
        lines={['镇山']}
        vertical
        motif="mountain"
        width={1.1}
        height={2.4}
        depth={0.34}
        seed={19}
        textScale={1.18}
      />

      {POOLS.map((p, i) => (
        <SpringPool
          key={i}
          x={p.x}
          z={p.z}
          rx={p.rx}
          rz={p.rz}
          y={terrainHeight(p.x, p.z)}
          deep="#1e3b40"
          shallow="#6b8f8b"
        />
      ))}

      {BOARDS.map((b, i) => (
        <SignBoard
          key={i}
          lines={b.lines}
          x={b.x}
          z={b.z}
          groundY={terrainHeight(b.x, b.z)}
          yaw={b.yaw}
          w={b.w}
          posts
          bg={b.bg}
          fg={b.fg}
          sub={b.sub}
          seed={b.seed}
        />
      ))}

      <WarmLights points={lights} />

      <Suspense fallback={null}>
        {BARRIERS.map((b, i) => (
          <Vendor key={`br-${i}`} id={b.id} x={b.x} z={b.z} y={terrainHeight(b.x, b.z)} yaw={b.yaw} scale={b.scale} />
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
            y={terrainHeight(s.x, s.z) + (s.dy ?? 0)}
            yaw={s.yaw}
            scale={s.scale}
            noShadow
          />
        ))}
      </Suspense>

      {BACK_MARKET ? (
        <MapGate {...BACK_MARKET} onEnter={() => enterMap('ch5-market-b', { place: 'north' })} />
      ) : null}
      {TO_OUTER ? (
        <MapGate {...TO_OUTER} marker={false} onEnter={() => enterMap('ch6-outer', { place: 'south' })} />
      ) : null}
    </group>
  );
}
