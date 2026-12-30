import { Suspense, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import Ch6Vistas from '../kit/Ch6Vistas';
import Ch6Waterfalls from '../kit/Ch6Waterfalls';
import GridGround from '../kit/GridGround';
import BlenderBamboo from '../kit/BlenderBamboo';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import { NightSky } from '../kit/NightSky';
import { MistDrift, CloudGlow, MistCurtain, SpringPool, FallingLeaves } from '../kit/SceneryFx';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { publicUrl } from '../../../../lib/publicUrl';
import {
  Ch7Plaque, GlowGeo, InstancedPack, StaticGeo, StoryStand, WarmLamps,
} from '../kit/Ch7Scenery';
import { buildGreatStoneLamp, buildPaving, mergeParts } from '../kit/ch7Geometry';
import { CH6_MODELS } from '../kit/ch6Assets';
import {
  buildEngravedStep, buildMountainPaving, buildRockCluster, buildSeatedDrinker, buildStele, buildWhiteStoneGate,
} from '../kit/ch6Detail';
import { InscriptionBatch, useChapterFlags } from '../kit/Ch6Scenery';
import { enterCloudroadGate, pollCh6GateEnter, returnMarketBFromCloudroad } from '../../story/chapter1';
import Stand from '../../story/Stand';
import { groundPaint } from './dress';
import WorldExtraNpcStands from '../kit/WorldExtraNpcStands';
import { CLOUD_Y, GRID_X, GRID_Z, terrainHeight } from './heightfield';
import {
  ALL_INSTANCES, BAMBOO_ITEMS, BROKEN_STELE, BOARDS, ENGRAVED_STEP, GATE_LAMPS, GATE_SPIRIT, LAMP_FLAME_SPOTS, LORE_SPOTS, MIST_WALLS,
  PADS, POOLS, ROUTE_LIST, TEMPLE_GATE, XIE_ROOT, ZHENSHAN_STELE, walkSdf,
} from './layout';

const BACK_MARKET = gateOf('ch6-cloudroad', 'ch5-market-b');
const TO_OUTER = gateOf('ch6-cloudroad', 'ch6-outer');

const WANNING_URL = publicUrl('/portraits/wanning/wanning-stand.png');
const QINGWU_URL = publicUrl('/portraits/qingwu/qingwu-stand.png');
const DAOTONG_STAND = publicUrl('/portraits/daotong/daotong-stand.png');

/** 道童影在三问前站在山门前阶旁；三问后像薄灰一样散去。轮询放行标记自动进山。 */
function GateSpirit() {
  const [passed] = useChapterFlags(['ch6PassedGate']);
  useFrame(() => pollCh6GateEnter());
  if (passed) return null;
  return (
    <Stand
      url={DAOTONG_STAND}
      position={[GATE_SPIRIT.x, terrainHeight(GATE_SPIRIT.x, GATE_SPIRIT.z), GATE_SPIRIT.z]}
      height={1.52}
      groundShadow={false}
      opacity={0.86}
      charHfrac={0.9568}
      botPad={0.0216}
    />
  );
}

export default function CloudroadScene() {
  const parts = useMemo(() => {
    const detail = [];
    const glow = [];
    const texts = [];
    buildMountainPaving(detail, {
      routes: ROUTE_LIST,
      pads: PADS,
      walkSdf,
      yAt: terrainHeight,
      seed: 65,
      exclude: (x, z) => {
        // 山门广场内部不插路缘石条，保持整块干净大石坪
        const inGatePlaza = Math.hypot(x / 11.8, (z + 90) / 8.8) < 1.0;
        // 塌方体之后不再铺平整石板，留乱石坡断口
        const pastCollapse = x > 10.2 && z < 61.5 && x < 17.5 && z > 51;
        if (pastCollapse) return true;
        if (inGatePlaza) return true;
        return Math.abs(x) < 2.4 && Math.abs(z - TEMPLE_GATE.z) < 1.4;
      },
    });
    buildWhiteStoneGate(detail, texts, {
      x: TEMPLE_GATE.x,
      y: terrainHeight(TEMPLE_GATE.x, TEMPLE_GATE.z),
      z: TEMPLE_GATE.z,
      yaw: TEMPLE_GATE.yaw,
      yAt: terrainHeight,
    });
    buildEngravedStep(detail, texts, {
      x: ENGRAVED_STEP.x,
      y: terrainHeight(ENGRAVED_STEP.x, ENGRAVED_STEP.z),
      z: ENGRAVED_STEP.z,
      yaw: 0,
      text: '入观者，卸尘',
    });
    buildStele(detail, texts, {
      x: BROKEN_STELE.x,
      y: terrainHeight(BROKEN_STELE.x, BROKEN_STELE.z),
      z: BROKEN_STELE.z,
      yaw: BROKEN_STELE.yaw,
      scale: BROKEN_STELE.scale,
      width: BROKEN_STELE.width,
      height: BROKEN_STELE.height,
      lines: ['天都峰'],
      broken: true,
      motif: 'mountain',
      stone: '#8e8d85',
      seed: 11,
      lean: 0.07,
    });
    buildStele(detail, texts, {
      x: ZHENSHAN_STELE.x,
      y: terrainHeight(ZHENSHAN_STELE.x, ZHENSHAN_STELE.z),
      z: ZHENSHAN_STELE.z,
      yaw: ZHENSHAN_STELE.yaw,
      scale: ZHENSHAN_STELE.scale,
      width: ZHENSHAN_STELE.width,
      height: ZHENSHAN_STELE.height,
      depth: ZHENSHAN_STELE.depth,
      lines: ['镇山'],
      motif: 'mountain',
      stone: '#86857d',
      seed: 19,
      fontScale: 1.08,
    });
    for (const l of GATE_LAMPS) {
      buildGreatStoneLamp(detail, l.lit ? glow : [], l.x, terrainHeight(l.x, l.z), l.z, l.scale, l.lit);
    }
    buildSeatedDrinker(detail, {
      x: XIE_ROOT.x,
      y: terrainHeight(XIE_ROOT.x, XIE_ROOT.z),
      z: XIE_ROOT.z,
      yaw: XIE_ROOT.yaw,
    });
    // 山门广场、山坳空地与南入口平地上再铺一层细青石板（平贴地面）
    const flatPlazaPaving = buildPaving({
      routes: [],
      pads: PADS.filter((p) => p.id === 'gatePlaza' || p.id === 'southGate' || p.id === 'hollow'),
      edgeOver: (x, z) => (Math.hypot(x / 12.2, (z + 89) / 11.2) < 1 ? -1 : 1),
      yAt: terrainHeight,
      seed: 109,
      step: 0.95,
      palette: ['#687176', '#727a7f', '#60696f', '#798085'],
      exclude: (x, z) => Math.hypot(x - 0, z - TEMPLE_GATE.z) < 2.1,
    });
    detail.push(flatPlazaPaving);
    // 泉眼周围自然的青灰苔石岸（替换原来一圈尖石头）
    const pool = POOLS[0];
    buildRockCluster(detail, pool.x - pool.rx - 0.4, terrainHeight(pool.x - pool.rx, pool.z), pool.z - 0.6, 0.85, 41, { count: 4, spread: 0.7 });
    buildRockCluster(detail, pool.x + pool.rx * 0.7, terrainHeight(pool.x + pool.rx, pool.z + 0.8), pool.z + 0.7, 0.75, 53, { count: 3, spread: 0.7 });
    buildRockCluster(detail, pool.x - 0.4, terrainHeight(pool.x, pool.z - pool.rz), pool.z - pool.rz - 0.45, 0.7, 67, { count: 3, spread: 0.65 });
    // 山门两侧墙根苔石
    buildRockCluster(detail, -10.8, terrainHeight(-10.8, -85), -85, 1.2, 71, { count: 4, spread: 0.9 });
    buildRockCluster(detail, 11.2, terrainHeight(11.2, -88), -88, 1.1, 79, { count: 3, spread: 0.9 });
    return {
      detailGeo: mergeParts(detail),
      glowGeo: glow.length ? mergeParts(glow) : null,
      texts,
    };
  }, []);

  const litLamps = useMemo(() => {
    const lamps = [];
    for (const l of GATE_LAMPS) {
      if (!l.lit) continue;
      lamps.push({ x: l.x, y: terrainHeight(l.x, l.z) + 2.95 * l.scale, z: l.z, intensity: 2.4, distance: 8, color: '#ffc27c', core: false, haloSize: 0.4 });
    }
    return lamps;
  }, []);

  const spiritLights = useMemo(() => {
    const list = LAMP_FLAME_SPOTS.filter((l) => l.lit).map((l) => ({
      x: l.x, z: l.z, y: terrainHeight(l.x, l.z) + l.lift, intensity: l.intensity, distance: l.distance, color: '#ffbf7c', core: false, haloSize: 0.4,
    }));
    list.push({ x: 37.9, y: terrainHeight(37.5, 34.5) + 2.1, z: 34.3, intensity: 2.6, distance: 12, color: '#ffc98a', coreSize: 0.07, haloSize: 0.65 });
    return list.concat(litLamps);
  }, [litLamps]);

  const bambooProps = useMemo(() => BAMBOO_ITEMS.map((b) => ({ x: b.x, z: b.z, s: b.s, rot: b.rot, y: terrainHeight(b.x, b.z) })), []);

  return (
    <group>
      <Ch6Vistas variant="cloudroad" />
      <Ch6Waterfalls variant="cloudroad" />
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <CloudSea y={CLOUD_Y} size={620} seed={61} amp={0.13} opacity={0.52} />
      <FarPeaks half={120} border={28} y={CLOUD_Y + 0.8} seed={61} />
      <NightSky seed={61} />
      <MistDrift center={[0, 6]} rx={78} rz={96} yMin={CLOUD_Y + 1.4} yMax={CLOUD_Y + 5.2} count={14} seed={61} color="#b4c3cf" opacity={0.14} />
      <CloudGlow y={CLOUD_Y + 0.65} patches={[
        { x: -34, z: -56, rx: 22, rz: 30, color: '#c3d0da', opacity: 0.14, phase: 0.5, speed: 0.24 },
        { x: 34, z: 42, rx: 18, rz: 24, color: '#c3d0da', opacity: 0.12, phase: 1.8, speed: 0.28 },
        { x: 2, z: 104, rx: 12, rz: 8, color: '#ffbf7c', opacity: 0.12, phase: 2.5 },
      ]} />
      <FallingLeaves center={[21.5, 39]} count={10} radius={6.5} height={2.8} seed={63} color="#b8ad95" />

      <StaticGeo geometry={parts.detailGeo} roughness={0.88} />
      {parts.glowGeo ? <GlowGeo geometry={parts.glowGeo} /> : null}
      <InscriptionBatch texts={parts.texts} />

      {POOLS.map((p, i) => (
        <SpringPool key={i} x={p.x} z={p.z} rx={p.rx} rz={p.rz} y={terrainHeight(p.x, p.z) + 0.05} deep="#19363b" shallow="#648c88" />
      ))}

      {BOARDS.map((b, i) => (
        <Ch7Plaque
          key={i}
          lines={b.lines}
          x={b.x}
          z={b.z}
          groundY={terrainHeight(b.x, b.z)}
          yaw={b.yaw}
          w={b.w}
          h={b.h}
          lift={1.65}
          posts
          bg={b.bg || '#3b2e23'}
          fg="#e6d6b2"
        />
      ))}
      <Ch7Plaque
        lines={['回云海夜市']}
        x={-4.6}
        z={104.2}
        groundY={terrainHeight(-4.6, 104.2)}
        yaw={Math.PI + 0.25}
        w={1.7}
        h={0.6}
        lift={1.45}
        posts
        bg="#3b2e23"
        fg="#e8d7b2"
      />

      <MistCurtain x={MIST_WALLS[0].x} z={MIST_WALLS[0].z} y={terrainHeight(MIST_WALLS[0].x, MIST_WALLS[0].z) - 1.0} width={MIST_WALLS[0].width} height={MIST_WALLS[0].height} color="#bac8d2" opacity={MIST_WALLS[0].opacity} open={MIST_WALLS[0].open} seed={MIST_WALLS[0].seed} />

      <Suspense fallback={null}>
        <InstancedPack items={ALL_INSTANCES} yAt={terrainHeight} models={CH6_MODELS} />
        <BlenderBamboo items={bambooProps} />
        <StoryStand url={WANNING_URL} x={LORE_SPOTS.wanning.x} y={terrainHeight(LORE_SPOTS.wanning.x, LORE_SPOTS.wanning.z)} z={LORE_SPOTS.wanning.z} height={1.68} yaw={2.85} />
        <StoryStand url={QINGWU_URL} x={LORE_SPOTS.qingwu.x} y={terrainHeight(LORE_SPOTS.qingwu.x, LORE_SPOTS.qingwu.z)} z={LORE_SPOTS.qingwu.z} height={1.64} yaw={-2.7} />
        <GateSpirit />
      </Suspense>
      <WarmLamps lamps={spiritLights} />

      <WorldExtraNpcStands mapId="ch6-cloudroad" yAt={terrainHeight} />
      {BACK_MARKET ? (
        <MapGate {...BACK_MARKET} marker={false} onEnter={returnMarketBFromCloudroad} />
      ) : null}
      {TO_OUTER ? (
        <MapGate {...TO_OUTER} marker={false} onEnter={enterCloudroadGate} />
      ) : null}
    </group>
  );
}
