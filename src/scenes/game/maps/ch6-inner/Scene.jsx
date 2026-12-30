import { Suspense, useMemo } from 'react';
import Ch6Vistas from '../kit/Ch6Vistas';
import Ch6Waterfalls from '../kit/Ch6Waterfalls';
import GridGround from '../kit/GridGround';
import BlenderBamboo from '../kit/BlenderBamboo';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import { MistDrift, FallingLeaves } from '../kit/SceneryFx';
import { Steam } from '../kit/MarketKit';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { enterMap } from '../registry';
import { publicUrl } from '../../../../lib/publicUrl';
import { FxLight } from '../../fx/FxLight';
import { GlowGeo, InstancedPack, StaticGeo, StoryStand, WarmLamps } from '../kit/Ch7Scenery';
import { buildDeadTree, buildGreatStoneLamp, buildPaving, mergeParts } from '../kit/ch7Geometry';
import { CH6_MODELS } from '../kit/ch6Assets';
import { pointInOBBLocal } from '../kit/ch6Layout';
import {
  buildCorridor, buildMoonWall, buildRitualPlatform, buildSealedOldHall, buildStele, buildTeaCourtSet,
} from '../kit/ch6Detail';
import { InscriptionBatch } from '../kit/Ch6Scenery';
import { Ch6NpcStands } from '../kit/Ch6NpcStands';
import * as INNER_LAYOUT from './layout';
import { groundPaint } from './dress';
import WorldExtraNpcStands from '../kit/WorldExtraNpcStands';
import { BASE, CLOUD_Y, GRID_X, GRID_Z, ROUTE_LIST, terrainHeight } from './heightfield';
import {
  ALL_INSTANCES, BAMBOO_ITEMS, CORRIDOR_LINES, CORRIDOR_SEGMENTS, COURT_STELES, LORE_SPOTS, MOON_EAST, MOON_NORTH, MOON_SOUTH, PADS,
  RITUAL_DISC, SEALED_HALL, SLOT_INDEX, STONE_LAMPS, TEA_HOUSE_BOX, TEA_SET_SPEC, paveSdf,
} from './layout';

const BACK_OUTER = gateOf('ch6-inner', 'ch6-outer');
const TO_WELL = gateOf('ch6-inner', 'ch6-well');

const WANNING_URL = publicUrl('/portraits/wanning/wanning-stand.png');
const QINGWU_URL = publicUrl('/portraits/qingwu/qingwu-stand.png');
const LUCHEN_URL = publicUrl('/portraits/luchan/luchan-stand.png');

const SLATE_PALETTE = ['#646e73', '#5d676c', '#6d767b', '#596368', '#747d82'];
const PAVE_EXCLUDE_BOXES = [
  TEA_HOUSE_BOX,
  { x: SEALED_HALL.x, z: SEALED_HALL.z, yaw: 0, hw: 5.4, hd: 3.3 },
];

export default function InnerScene() {
  const built = useMemo(() => {
    const detail = [];
    const metal = [];
    const glow = [];
    const texts = [];

    const paving = buildPaving({
      routes: ROUTE_LIST,
      pads: PADS,
      edgeOver: paveSdf,
      yAt: terrainHeight,
      seed: 77,
      step: 0.96,
      palette: SLATE_PALETTE,
      exclude: (x, z) => {
        if (Math.hypot(x - RITUAL_DISC.x, z - RITUAL_DISC.z) < RITUAL_DISC.platformR + 0.2) return true;
        return PAVE_EXCLUDE_BOXES.some((b) => pointInOBBLocal(x, z, b, 0.25));
      },
    });

    buildMoonWall(detail, texts, { ...MOON_SOUTH, y: BASE });
    buildMoonWall(detail, texts, { ...MOON_NORTH, y: BASE });
    buildMoonWall(detail, texts, { ...MOON_EAST, y: BASE });
    buildCorridor(detail, texts, glow, CORRIDOR_SEGMENTS, terrainHeight, { slotIndex: SLOT_INDEX, lines: CORRIDOR_LINES });
    buildRitualPlatform(detail, RITUAL_DISC.x, RITUAL_DISC.z, BASE, RITUAL_DISC.platformR);
    for (const s of COURT_STELES) {
      buildStele(detail, texts, {
        ...s,
        y: terrainHeight(s.x, s.z),
        width: 1.0,
        height: 2.25,
        depth: 0.3,
        stone: s.dark ? '#706f67' : '#8b8a82',
        bg: s.dark ? '#706f67' : '#8b8a82',
        ink: s.dark ? '#24221c' : '#2f2e28',
      });
    }
    const teaInfo = buildTeaCourtSet(detail, glow, texts, TEA_SET_SPEC);
    buildSealedOldHall(detail, texts, metal, { ...SEALED_HALL, y: BASE });
    for (const l of STONE_LAMPS) buildGreatStoneLamp(detail, l.lit ? glow : [], l.x, terrainHeight(l.x, l.z), l.z, l.scale, l.lit);

    buildDeadTree(detail, -33, terrainHeight(-33, 12), 12, 31, 1.05, 0.3);
    buildDeadTree(detail, 35, terrainHeight(35, -34), -34, 37, 0.95, 1.4);

    return {
      paving,
      detailGeo: mergeParts(detail),
      metalGeo: metal.length ? mergeParts(metal) : null,
      glowGeo: glow.length ? mergeParts(glow) : null,
      texts,
      teaInfo,
    };
  }, []);

  const warmLamps = useMemo(() => {
    const list = [];
    for (const l of STONE_LAMPS) {
      if (!l.lit) continue;
      list.push({ x: l.x, y: terrainHeight(l.x, l.z) + 2.95 * l.scale, z: l.z, intensity: 2.4, distance: 8.5, color: '#ffc383', core: false, haloSize: 0.42 });
    }
    return list;
  }, []);

  const { steamPos, firePos } = built.teaInfo;

  const bambooProps = useMemo(() => BAMBOO_ITEMS.map((b) => ({ x: b.x, z: b.z, s: b.s, rot: b.rot, y: terrainHeight(b.x, b.z) })), []);

  return (
    <group>
      <Ch6Vistas variant="inner" />
      <Ch6Waterfalls variant="inner" />
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <CloudSea y={CLOUD_Y} size={600} seed={71} amp={0.11} opacity={0.44} />
      <FarPeaks half={85} border={24} y={CLOUD_Y + 0.8} seed={71} />
      <MistDrift center={[0, 8]} rx={56} rz={66} yMin={BASE + 1.2} yMax={BASE + 3.0} count={10} seed={71} color="#bcc8ce" opacity={0.075} />
      <FallingLeaves center={[-13.4, -9.8]} count={10} radius={7.5} height={3.0} seed={73} color="#cdc5ad" />
      <FallingLeaves center={[0, 26]} count={10} radius={10} height={3.4} seed={75} color="#c9c2ac" />

      <StaticGeo geometry={built.paving} roughness={0.88} castShadow={false} />
      <StaticGeo geometry={built.detailGeo} roughness={0.9} />
      {built.metalGeo ? <StaticGeo geometry={built.metalGeo} roughness={0.5} metalness={0.55} /> : null}
      {built.glowGeo ? <GlowGeo geometry={built.glowGeo} /> : null}
      <InscriptionBatch texts={built.texts} />

      <Suspense fallback={null}>
        <InstancedPack items={ALL_INSTANCES} yAt={terrainHeight} models={CH6_MODELS} />
        <BlenderBamboo items={bambooProps} />
        <StoryStand url={WANNING_URL} x={LORE_SPOTS.wanning.x} y={terrainHeight(LORE_SPOTS.wanning.x, LORE_SPOTS.wanning.z)} z={LORE_SPOTS.wanning.z} height={1.68} yaw={2.95} />
        <StoryStand url={QINGWU_URL} x={LORE_SPOTS.qingwu.x} y={terrainHeight(LORE_SPOTS.qingwu.x, LORE_SPOTS.qingwu.z)} z={LORE_SPOTS.qingwu.z} height={1.64} yaw={-2.9} />
        <StoryStand url={LUCHEN_URL} x={LORE_SPOTS.luchen.x} y={terrainHeight(LORE_SPOTS.luchen.x, LORE_SPOTS.luchen.z)} z={LORE_SPOTS.luchen.z} height={1.74} yaw={0.5} />
        <Ch6NpcStands mapId="ch6-inner" L={INNER_LAYOUT} yAt={terrainHeight} />
      </Suspense>

      <WarmLamps lamps={warmLamps} />
      <FxLight position={[firePos.x, firePos.y, firePos.z]} color="#ff8a3d" intensity={4.2} distance={11} decay={2} />
      <Steam x={steamPos.x} y={steamPos.y} z={steamPos.z} count={7} rise={1.6} spread={0.32} size={0.18} />

      <WorldExtraNpcStands mapId="ch6-inner" yAt={terrainHeight} />
      {BACK_OUTER ? (
        <MapGate {...BACK_OUTER} marker={false} onEnter={() => enterMap('ch6-outer', { place: 'north' })} />
      ) : null}
      {TO_WELL ? (
        <MapGate {...TO_WELL} marker={false} onEnter={() => enterMap('ch6-well', { place: 'east' })} />
      ) : null}
    </group>
  );
}
