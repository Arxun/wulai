import { Suspense, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import GridGround from '../kit/GridGround';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { MistDrift } from '../kit/SceneryFx';
import { WarmHalo } from '../kit/NightSky';
import { publicUrl } from '../../../../lib/publicUrl';
import { Ch7Plaque, GlowGeo, GhostCrowd, InstancedPack, StaticGeo, StoryStand, WarmLamps } from '../kit/Ch7Scenery';
import {
  beamBetween, boxPart, buildAbacusLedger, buildBowl, buildFirewood,
  buildFoldedArmor, buildFoodShop, buildGutter, buildHalfOpenDoor, buildHeroLaundry,
  buildLaundryPoles, buildPaving, buildStoneArch, buildWatchPost, mergeParts,
  buildDeadTree,
} from '../kit/ch7Geometry';
import { chapter, leaveStreetToStair, leaveStreetToGate } from '../../story/chapter1';
import { groundPaint } from './dress';
import WorldExtraNpcStands from '../kit/WorldExtraNpcStands';
import { BASE, GRID_X, GRID_Z, ROUTES, terrainHeight } from './heightfield';
import {
  ABACUS_COUNTER, ARCHES, BARRIERS, BUILDINGS, BOWL_STOOL, CLOTHES, DEAD_TREES, FOOD, GHOST_SPOTS,
  HALF_DOOR_POS, LAMPS, LAUNDRY, LAOZAO_NPC, MAIL_CHEST_POS, PADS, PROPS, ROUTE_LIST,
  SHILIU_POS, SIGN_SPOTS, WALL_ITEMS, WATCH_POINT_PROPS, WOOD_PILE_SPOT,
  shiliuPatrolAt, walkSdf,
} from './layout';

const GATE_STAIR = gateOf('ch7-street', 'ch7-stair');
const GATE_GATE = gateOf('ch7-street', 'ch7-gate');

const LAOZAO_URL = publicUrl('/portraits/villager/elder-stand.png');
const SHILIU_URL = publicUrl('/portraits/stonealley/stonealley-stand.png');

function signProps(s) {
  return { lines: s.lines, x: s.x, z: s.z, groundY: terrainHeight(s.x, s.z), yaw: s.yaw, w: s.w, h: s.h, posts: s.posts, lift: s.yLift };
}

function PeopleAndFire() {
  const [st, setSt] = useState(() => ({ fire: !!chapter.ch7StoveFire, shiliuGone: !!chapter.ch7ShiliuLast }));
  useFrame(({ clock }) => {
    const p = shiliuPatrolAt(clock.elapsedTime);
    SHILIU_POS.x = p.x;
    SHILIU_POS.z = p.z;
    SHILIU_POS.yaw = p.yaw;
    setSt((prev) => (prev.fire !== !!chapter.ch7StoveFire || prev.shiliuGone !== !!chapter.ch7ShiliuLast
      ? { fire: !!chapter.ch7StoveFire, shiliuGone: !!chapter.ch7ShiliuLast }
      : prev));
  });
  const stX = LAOZAO_NPC.x;
  const stZ = LAOZAO_NPC.z;
  return (
    <group>
      {/* 老灶在灶边拨灰，面朝灶膛 */}
      <StoryStand url={LAOZAO_URL} x={stX} y={terrainHeight(stX, stZ)} z={stZ} height={1.58} yaw={0.15} />
      {!st.shiliuGone ? <ShiliuFigure /> : null}
      {/* 老灶火：点燃前后明暗不同 */}
      <WarmLamps lamps={[{ x: FOOD.stoveWorld.x - 1.25, z: FOOD.stoveWorld.z, y: terrainHeight(FOOD.stoveWorld.x, FOOD.stoveWorld.z) + 1.05, intensity: st.fire ? 0 : 1.6, distance: 5.5, color: '#d9571e', core: false }]} />
      {st.fire ? (
        <group>
          <mesh position={[FOOD.stoveWorld.x - FOOD.stove.wd * 0.5 - 0.12, terrainHeight(FOOD.stoveWorld.x, FOOD.stoveWorld.z) + 0.42, FOOD.stoveWorld.z]}>
            <boxGeometry args={[0.14, 0.36, 0.86]} />
            <meshBasicMaterial color="#ff9438" toneMapped={false} fog={false} />
          </mesh>
          <WarmLamps lamps={[{ x: FOOD.stoveWorld.x - 1.3, z: FOOD.stoveWorld.z, y: terrainHeight(FOOD.stoveWorld.x, FOOD.stoveWorld.z) + 1.2, intensity: 9, distance: 14, color: '#ff8f3d', core: false }]} />
        </group>
      ) : null}
    </group>
  );
}

function ShiliuFigure() {
  const [pos, setPos] = useState(() => ({ x: SHILIU_POS.x, y: terrainHeight(SHILIU_POS.x, SHILIU_POS.z), z: SHILIU_POS.z, yaw: SHILIU_POS.yaw }));
  useFrame(({ clock }) => {
    const p = shiliuPatrolAt(clock.elapsedTime);
    setPos({ x: p.x, y: terrainHeight(p.x, p.z), z: p.z, yaw: p.yaw });
  });
  return (
    <group>
      <StoryStand url={SHILIU_URL} x={pos.x} y={pos.y} z={pos.z} height={1.7} yaw={pos.yaw} />
      {/* 提着的更灯（点亮更灯后更暖） */}
      <WarmLamps lamps={[{ x: pos.x + 0.28, z: pos.z, lift: 1.05, intensity: chapter.ch7ShiliuLamp ? 2.2 : 0.45, distance: 4.5, coreSize: 0.035 }]} />
    </group>
  );
}

export default function StreetScene() {
  const instancedItems = useMemo(() => [...BUILDINGS, ...WALL_ITEMS, ...BARRIERS, ...PROPS], []);

  const staticParts = useMemo(() => {
    const list = [];
    for (const a of ARCHES) buildStoneArch(list, a);
    const paving = buildPaving({
      routes: ROUTE_LIST,
      pads: PADS,
      edgeOver: (x, z) => walkSdf(x, z),
      yAt: terrainHeight,
      seed: 73,
      exclude: (x, z) => (x > FOOD.frontX + 0.2 && x < FOOD.frontX + 13.4 && z > FOOD.centerZ - 6.2 && z < FOOD.centerZ + 6.2),
    });
    return { archesGeo: mergeParts(list), paving };
  }, []);

  const details = useMemo(() => {
    const list = [];
    const metal = [];
    const glow = [];
    buildAbacusLedger(list, {
      x: ABACUS_COUNTER.x,
      y: terrainHeight(ABACUS_COUNTER.x, ABACUS_COUNTER.z) + 0.76 * 1.05,
      z: ABACUS_COUNTER.z,
      yaw: Math.PI / 2,
    });
    buildBowl(list, BOWL_STOOL.x, terrainHeight(BOWL_STOOL.x, BOWL_STOOL.z) + 0.5 * 1.05, BOWL_STOOL.z, 1.15, '#c7baa0');
    boxPart(list, 0.42, 0.02, 0.22, '#5a4c3c', BOWL_STOOL.x + 0.32, terrainHeight(BOWL_STOOL.x, BOWL_STOOL.z) + 0.528, BOWL_STOOL.z + 0.15, [0, 0.5, 0]);

    buildHeroLaundry(list, LAUNDRY.x, terrainHeight(LAUNDRY.x, LAUNDRY.z), LAUNDRY.z, LAUNDRY.yaw);
    buildLaundryPoles(list, CLOTHES.slice(1).map((c) => ({ ...c, lift: 0.95 })), terrainHeight);

    buildHalfOpenDoor(list, { x: HALF_DOOR_POS.x, y: terrainHeight(HALF_DOOR_POS.x, HALF_DOOR_POS.z), z: HALF_DOOR_POS.z, yaw: HALF_DOOR_POS.yaw, scale: 1.05 });
    const my = terrainHeight(MAIL_CHEST_POS.x, MAIL_CHEST_POS.z) + MAIL_CHEST_POS.topY;
    buildFoldedArmor(list, metal, MAIL_CHEST_POS.x, my, MAIL_CHEST_POS.z, 0.12, 1.15);

    const wy = terrainHeight(WOOD_PILE_SPOT.x, WOOD_PILE_SPOT.z);
    const woodYaw = Math.atan2(-3.0, 4.0);
    buildFirewood(list, WOOD_PILE_SPOT.x, wy, WOOD_PILE_SPOT.z, woodYaw, 1.12);
    buildFirewood(list, WOOD_PILE_SPOT.x + 0.55, wy, WOOD_PILE_SPOT.z - 1.25, woodYaw, 0.86);
    const c = Math.cos(woodYaw);
    const s = Math.sin(woodYaw);
    for (const lx of [-1.35, 1.35]) {
      const px = WOOD_PILE_SPOT.x + c * lx - s * 0.65;
      const pz = WOOD_PILE_SPOT.z - s * lx + c * 0.65;
      boxPart(list, 0.14, 2.45, 0.14, '#3a2b1f', px, wy + 1.22, pz, [0, woodYaw, 0]);
    }
    boxPart(list, 3.05, 0.1, 1.65, '#2c343c', WOOD_PILE_SPOT.x - s * 0.1, wy + 2.5, WOOD_PILE_SPOT.z + c * 0.1, [0.16, woodYaw, 0]);

    for (const wp of WATCH_POINT_PROPS) {
      buildWatchPost(list, glow, wp.x, terrainHeight(wp.x, wp.z), wp.z, wp.yaw, false);
    }
    buildWatchPost(list, glow, -7.8, terrainHeight(-7.8, 10.4), 10.4, Math.PI / 2, false);
    buildGutter(list, ROUTES.main, terrainHeight);
    for (const t of DEAD_TREES) buildDeadTree(list, t.x, terrainHeight(t.x, t.z), t.z, t.seed, t.s, t.yaw);

    return { detailGeo: mergeParts(list), metalGeo: mergeParts(metal), glowGeo: mergeParts(glow) };
  }, []);

  const food = useMemo(() => buildFoodShop({ spec: FOOD, yAt: terrainHeight }), []);

  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <StaticGeo geometry={staticParts.paving} roughness={0.88} castShadow={false} />
      <StaticGeo geometry={staticParts.archesGeo} />
      <StaticGeo geometry={food.solid} />
      <GlowGeo geometry={food.ember} opacity={0.62} />
      <StaticGeo geometry={details.detailGeo} />
      <StaticGeo geometry={details.metalGeo} roughness={0.58} metalness={0.45} />
      <GlowGeo geometry={details.glowGeo} />

      <Suspense fallback={null}>
        <InstancedPack items={instancedItems} yAt={terrainHeight} />
      </Suspense>

      {SIGN_SPOTS.map((s, i) => (
        <Ch7Plaque key={i} {...signProps(s)} />
      ))}

      <GhostCrowd ghosts={GHOST_SPOTS} yAt={terrainHeight} />
      <WorldExtraNpcStands mapId="ch7-street" yAt={terrainHeight} />
      <PeopleAndFire />
      <WarmLamps lamps={LAMPS.map((l) => ({ ...l, y: l.y != null ? l.y : terrainHeight(l.x, l.z) }))} />
      <WarmHalo x={0} y={BASE + 13.5} z={-101} size={3.2} color="#f4ae66" />
      <WarmLamps lamps={[{ x: 0, z: -99, y: BASE + 13, intensity: 9, distance: 26, color: '#f0a45c', core: false }]} />

      <MistDrift center={[0, 4]} rx={64} rz={76} yMin={BASE + 0.5} yMax={BASE + 2.3} count={12} seed={71} color="#9fb0bd" opacity={0.1} />
      <MistDrift center={[-44, 6]} rx={24} rz={14} yMin={BASE + 0.4} yMax={BASE + 1.8} count={6} seed={73} color="#9fb0bd" opacity={0.12} />

      {GATE_STAIR ? (
        <MapGate {...GATE_STAIR} onEnter={leaveStreetToStair} />
      ) : null}
      {GATE_GATE ? (
        <MapGate {...GATE_GATE} marker={false} onEnter={leaveStreetToGate} />
      ) : null}
    </group>
  );
}
