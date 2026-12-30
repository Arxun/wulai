import { Suspense, useMemo } from 'react';
import Ch6Vistas from '../kit/Ch6Vistas';
import Ch6Waterfalls from '../kit/Ch6Waterfalls';
import GridGround from '../kit/GridGround';
import BlenderBamboo from '../kit/BlenderBamboo';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import { MistDrift, CloudGlow, FallingLeaves } from '../kit/SceneryFx';
import { Steam } from '../kit/MarketKit';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { enterMap } from '../registry';
import { publicUrl } from '../../../../lib/publicUrl';
import { FxLight } from '../../fx/FxLight';
import {
  GlowGeo, InstancedPack, StaticGeo, StoryStand, WarmLamps,
} from '../kit/Ch7Scenery';
import { buildDeadTree, buildFirewood, buildGreatStoneLamp, buildPaving, mergeParts } from '../kit/ch7Geometry';
import { CH6_MODELS } from '../kit/ch6Assets';
import { pointInOBBLocal } from '../kit/ch6Layout';
import {
  buildArmillary, buildArmoryDisplay, buildMoonWall, buildQinghe, buildSideDoorWall, buildStele,
  buildRockCluster, buildStoneGroove, buildTerraceRetainingWall, buildWhiteStoneGate,
} from '../kit/ch6Detail';
import { InscriptionBatch, SmallFlame, StarDiscDecal, useChapterFlags } from '../kit/Ch6Scenery';
import { Ch6NpcStands } from '../kit/Ch6NpcStands';
import * as OUTER_LAYOUT from './layout';
import { groundPaint } from './dress';
import WorldExtraNpcStands from '../kit/WorldExtraNpcStands';
import { BASE, CLOUD_Y, GRID_X, GRID_Z, ROUTE_LIST, terrainHeight } from './heightfield';
import {
  ALL_INSTANCES, BAMBOO_ITEMS, ARMILLARY, ARMORY_BOX, ARMORY_SPEC, BELL_PAVILION, HEX_BOX, MINKA_HOUSES, NORTH_MOON, PADS,
  QINGHE_POS, SHRINE_BOX, SIDE_DOOR, SIDE_DOOR_NICHE, STAR_DISC, STAR_STELES, STONE_LAMPS, TEA_TABLE, TERRACE,
  TERRACE_Y, paveSdf,
} from './layout';
import { routeSdf } from '../kit/ch5Network';
import { ROUTES } from './layout';

const BACK_ROAD = gateOf('ch6-outer', 'ch6-cloudroad');
const TO_INNER = gateOf('ch6-outer', 'ch6-inner');

const WANNING_URL = publicUrl('/portraits/wanning/wanning-stand.png');
const QINGWU_URL = publicUrl('/portraits/qingwu/qingwu-stand.png');

const SLATE_PALETTE = ['#6c757b', '#656e74', '#737b81', '#616a70', '#798187'];
const PAVE_EXCLUDE_BOXES = [
  ARMORY_BOX, SHRINE_BOX, HEX_BOX, ...MINKA_HOUSES.map((m) => m.box),
  { x: BELL_PAVILION.x, z: BELL_PAVILION.z, yaw: 0, hw: 3.4, hd: 3.4 },
];

export default function OuterScene() {
  const [sideLamp] = useChapterFlags(['ch6SideLamp']);
  const sideLit = sideLamp === 'lit' || sideLamp === 'done';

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
      seed: 73,
      step: 0.98,
      palette: SLATE_PALETTE,
      exclude: (x, z) => {
        if (Math.hypot(x - STAR_DISC.x, z - STAR_DISC.z) < STAR_DISC.r + 0.15) return true;
        return PAVE_EXCLUDE_BOXES.some((b) => pointInOBBLocal(x, z, b, 0.25));
      },
    });

    buildWhiteStoneGate(detail, texts, { x: 0, y: BASE, z: 76, yaw: 0, yAt: terrainHeight });
    buildMoonWall(detail, texts, { ...NORTH_MOON, y: BASE });
    buildSideDoorWall(detail, { ...SIDE_DOOR, y: BASE });
    const armoryInfo = buildArmoryDisplay(detail, texts, ARMORY_SPEC);

    buildArmillary(detail, metal, { x: ARMILLARY.x, y: TERRACE_Y, z: ARMILLARY.z, scale: ARMILLARY.scale, yaw: 0.4 });
    for (const s of STAR_STELES) {
      buildStele(detail, texts, {
        ...s,
        y: terrainHeight(s.x, s.z),
        width: 1.02,
        height: s.lines.length > 1 ? 2.2 : 2.1,
        depth: 0.3,
        stone: '#8d8c83',
        seed: s.seed,
      });
    }
    buildTerraceRetainingWall(detail, TERRACE.x, TERRACE.z, TERRACE.rx, TERRACE.rz, 0.745, BASE - 0.3, TERRACE_Y, (x, z) => routeSdf(ROUTES.terrace, x, z) < 3.4);
    // 碑座下延向观后的旧石槽（引魂旧径伏笔）
    buildStoneGroove(detail, [[-36, -20.8], [-34, -28.5], [-26, -34.5], [-16, -42.5], [-8, -54], [-4, -68]], terrainHeight);

    // 院角苔石堆细节（程序化青灰苔石，补足园林手感）
    const rockSpots = [[-21, 62], [21, 62], [-46, 24], [47, 18], [-22, -48], [22, -58], [-52, 48], [56, -52]];
    rockSpots.forEach(([rx, rz], i) => buildRockCluster(detail, rx, terrainHeight(rx, rz), rz, 1.5, 100 + i * 7, { count: 4, spread: 1.1 }));
    for (const l of STONE_LAMPS) buildGreatStoneLamp(detail, l.lit ? glow : [], l.x, terrainHeight(l.x, l.z), l.z, l.scale, l.lit);

    // 檐下柴堆与枯枝老树点缀外圈
    buildFirewood(detail, -47.5, terrainHeight(-47.5, 20.5), 20.5, 0.3, 1.1);
    buildFirewood(detail, 60.5, terrainHeight(60.5, 13.5), 13.5, 1.4, 0.95);
    buildDeadTree(detail, -50.5, terrainHeight(-50.5, -44), -44, 17, 1.1, 0.4);
    buildDeadTree(detail, 48.5, terrainHeight(48.5, -64), -64, 23, 0.95, 1.2);
    buildQinghe(detail, {
      x: QINGHE_POS.x,
      y: terrainHeight(QINGHE_POS.x, QINGHE_POS.z),
      z: QINGHE_POS.z,
      yaw: QINGHE_POS.yaw,
    });

    return {
      paving,
      detailGeo: mergeParts(detail),
      metalGeo: metal.length ? mergeParts(metal) : null,
      glowGeo: glow.length ? mergeParts(glow) : null,
      texts,
      armoryLight: armoryInfo.porchLight,
    };
  }, []);

  const warmLamps = useMemo(() => {
    const list = [];
    for (const l of STONE_LAMPS) {
      if (!l.lit) continue;
      list.push({ x: l.x, y: terrainHeight(l.x, l.z) + 2.95 * l.scale, z: l.z, intensity: 2.8, distance: 9.5, color: '#ffc383', core: false, haloSize: 0.48 });
    }
    return list;
  }, []);

  const bambooProps = useMemo(() => BAMBOO_ITEMS.map((b) => ({ x: b.x, z: b.z, s: b.s, rot: b.rot, y: terrainHeight(b.x, b.z) })), []);

  return (
    <group>
      <Ch6Vistas variant="outer" />
      <Ch6Waterfalls variant="outer" />
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <CloudSea y={CLOUD_Y} size={600} seed={67} amp={0.11} opacity={0.46} />
      <FarPeaks half={85} border={24} y={CLOUD_Y + 0.8} seed={67} />
      <MistDrift center={[0, 12]} rx={68} rz={74} yMin={BASE + 1.4} yMax={BASE + 3.4} count={10} seed={67} color="#c2cdd2" opacity={0.075} />
      <CloudGlow y={CLOUD_Y + 0.8} patches={[
        { x: -44, z: -28, rx: 18, rz: 22, color: '#d6e1e4', opacity: 0.12, phase: 0.6, speed: 0.22 },
        { x: -6.6, z: 48.2, rx: 6, rz: 6, color: '#ffc07c', opacity: 0.08, phase: 1.7 },
      ]} />
      <FallingLeaves center={[0, 38]} count={12} radius={14} height={3.6} seed={69} color="#cfc7ae" />

      <StaticGeo geometry={built.paving} roughness={0.88} castShadow={false} />
      <StaticGeo geometry={built.detailGeo} roughness={0.9} />
      {built.metalGeo ? <StaticGeo geometry={built.metalGeo} roughness={0.48} metalness={0.56} /> : null}
      {built.glowGeo ? <GlowGeo geometry={built.glowGeo} /> : null}
      <InscriptionBatch texts={built.texts} />
      <StarDiscDecal x={STAR_DISC.x} y={TERRACE_Y + 0.03} z={STAR_DISC.z} radius={STAR_DISC.r} />

      {sideLit ? (
        <SmallFlame x={SIDE_DOOR_NICHE.x} y={SIDE_DOOR_NICHE.y - 0.1} z={SIDE_DOOR_NICHE.z + 0.08} intensity={3.2} distance={10} />
      ) : null}

      <Suspense fallback={null}>
        <InstancedPack items={ALL_INSTANCES} yAt={terrainHeight} models={CH6_MODELS} />
        <BlenderBamboo items={bambooProps} />
        <StoryStand url={WANNING_URL} x={-3.6} y={terrainHeight(-3.6, 65.5)} z={65.5} height={1.68} yaw={2.95} />
        <StoryStand url={QINGWU_URL} x={3.8} y={terrainHeight(3.8, 64.2)} z={64.2} height={1.64} yaw={-2.95} />
        <Ch6NpcStands mapId="ch6-outer" L={OUTER_LAYOUT} yAt={terrainHeight} />
      </Suspense>

      <WarmLamps lamps={warmLamps} />
      <FxLight position={[TEA_TABLE.x, terrainHeight(TEA_TABLE.x, TEA_TABLE.z) + 1.2, TEA_TABLE.z]} color="#ffbf78" intensity={1.8} distance={7} decay={2} />
      <FxLight position={[built.armoryLight.x, built.armoryLight.y, built.armoryLight.z]} color="#ffe0b0" intensity={2.4} distance={8.5} decay={2} />
      <Steam x={TEA_TABLE.x - 0.12} y={terrainHeight(TEA_TABLE.x, TEA_TABLE.z) + 0.95} z={TEA_TABLE.z} count={5} rise={1.2} spread={0.24} size={0.14} />

      <WorldExtraNpcStands mapId="ch6-outer" yAt={terrainHeight} />
      {BACK_ROAD ? (
        <MapGate {...BACK_ROAD} marker={false} onEnter={() => enterMap('ch6-cloudroad', { place: 'north' })} />
      ) : null}
      {TO_INNER ? (
        <MapGate {...TO_INNER} marker={false} onEnter={() => enterMap('ch6-inner', { place: 'south' })} />
      ) : null}
    </group>
  );
}
