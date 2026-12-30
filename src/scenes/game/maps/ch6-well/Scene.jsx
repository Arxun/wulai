import { Suspense, useMemo } from 'react';
import Ch6Vistas from '../kit/Ch6Vistas';
import GridGround from '../kit/GridGround';
import BlenderBamboo from '../kit/BlenderBamboo';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import Ch6Waterfalls from '../kit/Ch6Waterfalls';
import { MistDrift, SpringPool } from '../kit/SceneryFx';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { enterMap } from '../registry';
import { publicUrl } from '../../../../lib/publicUrl';
import { FxLight } from '../../fx/FxLight';
import { GlowGeo, InstancedPack, StaticGeo, StoryStand } from '../kit/Ch7Scenery';
import { boxPart, buildGreatStoneLamp, buildPaving, mergeParts } from '../kit/ch7Geometry';
import { CH6_MODELS } from '../kit/ch6Assets';
import {
  buildAncientWell, buildMoonWall, buildRockCluster, buildStele, buildWellDoorLeaf, buildWellStairPortal, buildXuanyi, worldPt,
} from '../kit/ch6Detail';
import {
  InscriptionBatch, SmallFlame, WallSeepStream, WellBlackMist, WellSlidingDoor, WellStairLamps, WellWaterSurface, useChapterFlags,
} from '../kit/Ch6Scenery';
import { groundPaint } from './dress';
import WorldExtraNpcStands from '../kit/WorldExtraNpcStands';
import { BASE, CLOUD_Y, GRID_X, GRID_Z, ROUTE_LIST, terrainHeight } from './heightfield';
import {
  ALL_INSTANCES, BAMBOO_ITEMS, COMPANIONS, LORE_SPOTS, MOON_ENTRY, OTHER_LAMPS, PADS, POOLS, SEEP_STREAM, STAIR_GATE, WELL, WELL_LAMP, WELL_MARK, XUANYI_POS, paveSdf,
} from './layout';

const BACK_INNER = gateOf('ch6-well', 'ch6-inner');
const WANNING_URL = publicUrl('/portraits/wanning/wanning-stand.png');
const QINGWU_URL = publicUrl('/portraits/qingwu/qingwu-stand.png');

const WELL_PALETTE = ['#5c686b', '#556164', '#667275', '#525d60', '#707b7d'];

export default function WellScene() {
  const [lampLit, sideWell, wellOpened] = useChapterFlags(['ch6WellLampLit', 'ch6SideWell', 'ch6WellOpened']);
  const stairLampLit = lampLit || sideWell === 'done';

  const built = useMemo(() => {
    const detail = [];
    const metal = [];
    const glow = [];
    const texts = [];

    const wellX = WELL.x;
    const wellZ = WELL.z;
    const paving = buildPaving({
      routes: ROUTE_LIST,
      pads: PADS,
      edgeOver: paveSdf,
      yAt: terrainHeight,
      seed: 87,
      step: 0.9,
      palette: WELL_PALETTE,
      exclude: (x, z) => {
        if (Math.hypot(x - wellX, z - wellZ) < 3.15) return true;
        for (const p of POOLS) if (Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) < 1.25) return true;
        if (x < -20.95 && x > -27.5 && Math.abs(z - STAIR_GATE.z) < 2.0) return true; // 石阶井槽内不铺地面砖
        return false;
      },
    });

    buildMoonWall(detail, texts, { ...MOON_ENTRY, y: BASE });
    const wellInfo = buildAncientWell(detail, { x: WELL.x, y: BASE, z: WELL.z });
    buildStele(detail, texts, {
      x: WELL_MARK.x,
      y: terrainHeight(WELL_MARK.x, WELL_MARK.z),
      z: WELL_MARK.z,
      yaw: WELL_MARK.yaw,
      scale: 0.86,
      width: 0.95,
      height: 1.35,
      broken: true,
      motif: 'mountain',
      lines: [],
      stone: '#76756d',
      seed: 43,
    });
    // 井前左外侧立一块小木牌「祖井」（不贴井圈、不挡看井视线）
    const tagX = WELL.x - 2.45;
    const tagZ = WELL.z + 2.45;
    const tagYaw = 0.62;
    boxPart(detail, 0.66, 0.4, 0.06, '#4a392b', tagX, BASE + 0.56, tagZ, [0, tagYaw, 0]);
    boxPart(detail, 0.07, 0.68, 0.07, '#3b2d21', tagX - Math.sin(tagYaw) * 0.03, BASE + 0.34, tagZ - Math.cos(tagYaw) * 0.03, [0, tagYaw, 0]);
    texts.push({
      lines: ['祖井'],
      x: tagX + Math.sin(tagYaw) * 0.035,
      y: BASE + 0.56,
      z: tagZ + Math.cos(tagYaw) * 0.035,
      yaw: tagYaw,
      w: 0.58,
      h: 0.34,
      options: { vertical: false, bg: '#4a392b', fg: '#e8dab8', hi: '#8c7858', stone: false, width: 260, height: 150, seed: 88 },
    });
    // 井边旧石灯（静态不亮芯，点亮后由 SmallFlame 补火光）
    buildGreatStoneLamp(detail, glow, WELL_LAMP.x, BASE, WELL_LAMP.z, WELL_LAMP.scale, false);
    for (const l of OTHER_LAMPS) buildGreatStoneLamp(detail, [], l.x, BASE, l.z, l.scale, false);

    const portal = buildWellStairPortal(detail, metal, texts, { ...STAIR_GATE, y: BASE });
    // 井壁门两侧与后沿的山岩苔石（严格不侵入井道：只在门洞两翼外侧 x≈-23、z≈-2.9/-19.2 与门后 x<-26.4）
    buildRockCluster(detail, -23.0, BASE, -2.9, 1.9, 301, { count: 4, spread: 0.8, tint: '#626c70' });
    buildRockCluster(detail, -23.1, BASE, -19.2, 2.0, 307, { count: 4, spread: 0.8, tint: '#626c70' });
    buildRockCluster(detail, -27.8, BASE, -6.4, 2.2, 311, { count: 4, spread: 0.85, tint: '#5d676b' });
    buildRockCluster(detail, -27.8, BASE, -15.6, 2.2, 317, { count: 4, spread: 0.85, tint: '#5d676b' });
    buildRockCluster(detail, -25.2, BASE, -16.4, 1.8, 323, { count: 3, spread: 0.7, tint: '#606a6e' });
    buildXuanyi(detail, {
      x: XUANYI_POS.x,
      y: terrainHeight(XUANYI_POS.x, XUANYI_POS.z),
      z: XUANYI_POS.z,
      yaw: XUANYI_POS.yaw,
    });

    return {
      paving,
      detailGeo: mergeParts(detail),
      metalGeo: mergeParts(metal),
      glowGeo: glow.length ? mergeParts(glow) : null,
      texts,
      waterY: wellInfo.waterY,
      waterR: wellInfo.waterR,
      portal,
      doorGeo: buildWellDoorLeaf(),
    };
  }, []);

  const wellLampFlameY = BASE + 2.95 * WELL_LAMP.scale;
  const mistOrigin = worldPt({ x: STAIR_GATE.x, y: BASE, z: STAIR_GATE.z }, STAIR_GATE.yaw, 0, 0.22, 0.2);

  const bambooProps = useMemo(() => BAMBOO_ITEMS.map((b) => ({ x: b.x, z: b.z, s: b.s, rot: b.rot, y: terrainHeight(b.x, b.z) })), []);

  return (
    <group>
      <Ch6Vistas variant="well" />
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <CloudSea y={CLOUD_Y} size={520} seed={79} amp={0.12} opacity={0.48} />
      <FarPeaks half={52} border={24} y={CLOUD_Y + 0.8} seed={79} />
      <Ch6Waterfalls variant="well" />
      <MistDrift center={[0, 2]} rx={28} rz={30} yMin={BASE + 0.8} yMax={BASE + 2.6} count={10} seed={79} color="#c9d6d6" opacity={0.11} />
      <MistDrift center={[-11, -25]} rx={9} rz={6} yMin={BASE + 2.5} yMax={BASE + 7} count={6} seed={81} color="#dce6e5" opacity={0.18} />

      <StaticGeo geometry={built.paving} roughness={0.85} castShadow={false} />
      <StaticGeo geometry={built.detailGeo} roughness={0.9} />
      <StaticGeo geometry={built.metalGeo} roughness={0.5} metalness={0.58} />
      {built.glowGeo ? <GlowGeo geometry={built.glowGeo} /> : null}
      <InscriptionBatch texts={built.texts} />

      <WellWaterSurface x={WELL.x} y={built.waterY} z={WELL.z} radius={built.waterR} />
      {POOLS.map((p, i) => (
        <SpringPool key={i} x={p.x} z={p.z} rx={p.rx} rz={p.rz} y={terrainHeight(p.x, p.z) + 0.04} deep="#142c30" shallow="#567a78" />
      ))}
      <WallSeepStream wallX={SEEP_STREAM.wallX} wallZ={-24.62} wallTopY={SEEP_STREAM.wallTopY} baseY={BASE} path={SEEP_STREAM.path} />

      <WellSlidingDoor
        x={STAIR_GATE.x}
        y={BASE}
        z={STAIR_GATE.z}
        yaw={STAIR_GATE.yaw}
        closedLocal={built.portal.doorClosedLocal}
        openOffset={built.portal.doorOpenOffset}
        geometry={built.doorGeo}
      />
      <WellStairLamps flames={built.portal.lampFlames} lit={stairLampLit} />
      {/* 开门后自门楣下泻的极淡冷白反光：照亮头三级踏立面刻字，深处依旧全黑（关门时不漏光） */}
      {wellOpened ? <FxLight position={[STAIR_GATE.x + 0.38, BASE + 2.15, STAIR_GATE.z]} color="#d2e2ec" intensity={10} distance={8} decay={2} /> : null}
      <WellBlackMist x={mistOrigin[0]} y={mistOrigin[1]} z={mistOrigin[2]} yaw={STAIR_GATE.yaw} />

      {lampLit ? <SmallFlame x={WELL_LAMP.x} y={wellLampFlameY} z={WELL_LAMP.z} intensity={3.6} distance={10} /> : null}

      <Suspense fallback={null}>
        <InstancedPack items={ALL_INSTANCES} yAt={terrainHeight} models={CH6_MODELS} />
        <BlenderBamboo items={bambooProps} />
        <StoryStand url={WANNING_URL} x={LORE_SPOTS.wanning.x} y={terrainHeight(LORE_SPOTS.wanning.x, LORE_SPOTS.wanning.z)} z={LORE_SPOTS.wanning.z} height={1.68} yaw={COMPANIONS.wanning.yaw} />
        <StoryStand url={QINGWU_URL} x={LORE_SPOTS.qingwu.x} y={terrainHeight(LORE_SPOTS.qingwu.x, LORE_SPOTS.qingwu.z)} z={LORE_SPOTS.qingwu.z} height={1.64} yaw={COMPANIONS.qingwu.yaw} />
      </Suspense>


      <WorldExtraNpcStands mapId="ch6-well" yAt={terrainHeight} />
      {BACK_INNER ? (
        <MapGate {...BACK_INNER} marker={false} onEnter={() => enterMap('ch6-inner', { place: 'east' })} />
      ) : null}
    </group>
  );
}
