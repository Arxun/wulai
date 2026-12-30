import { Suspense, useMemo } from 'react';
import GridGround from '../kit/GridGround';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { MistDrift } from '../kit/SceneryFx';
import { publicUrl } from '../../../../lib/publicUrl';
import { Ch7Plaque, GhostCrowd, InstancedPack, StaticGeo, WarmLamps } from '../kit/Ch7Scenery';
import {
  buildCaveCeiling, buildHeroLaundry, buildLaundryPoles, buildPaving, buildStoneArch,
  buildWellSteps, ceilingHeightAt, mergeParts, buildDeadTree,
} from '../kit/ch7Geometry';
import { routeFrameAtZ } from '../kit/ch5Network';
import { groundPaint } from './dress';
import WorldExtraNpcStands from '../kit/WorldExtraNpcStands';
import { leaveStairToStreet } from '../../story/chapter1';
import { BASE, GRID_X, GRID_Z, ROUTES, STAIR_BOTTOM_Z, WELL_TOP_Z, terrainHeight } from './heightfield';
import {
  ARCHES, BARRIERS, BUILDINGS, CLOTHES, DEAD_TREES, GHOST_SPOTS, LAMPS, LAUNDRY, PROPS, SIGN_SPOTS, WALL_ITEMS, walkSdf,
} from './layout';
import { boxPart } from '../kit/ch7Geometry';

const GATE_STREET = gateOf('ch7-stair', 'ch7-street');
const CEIL_OPTS = { radius: 62, baseY: BASE + 5, height: 27, cx: 0, cz: 0, seed: 17 };

function signProps(s) {
  const gy = s.arch ? terrainHeight(0, 25.6) : terrainHeight(s.x, s.z);
  return { lines: s.lines, x: s.x, z: s.z, groundY: gy, yaw: s.yaw, w: s.w, h: s.h, posts: s.posts, lift: s.yLift };
}

export default function StairScene() {
  const instancedItems = useMemo(() => [...BUILDINGS, ...WALL_ITEMS, ...BARRIERS, ...PROPS], []);

  const archAndSteps = useMemo(() => {
    const list = [];
    for (const a of ARCHES) buildStoneArch(list, a);
    buildWellSteps(list, {
      zTop: WELL_TOP_Z + 1.4,
      zBottom: STAIR_BOTTOM_Z,
      width: 7.2,
      xAt: (z) => routeFrameAtZ(ROUTES.main, z).x,
      yAt: terrainHeight,
    });
    // 井口单向铁栅两侧包石门柱，把铁栅和山腹石壁接死
    for (const s of [-1, 1]) {
      const px = s * 3.62;
      const pz = 43.5;
      const gy = terrainHeight(px, pz) - 0.2;
      boxPart(list, 0.95, 4.4, 1.35, '#4e555c', px, gy + 2.2, pz);
      boxPart(list, 1.15, 0.32, 1.55, '#5c636a', px, gy + 4.5, pz);
    }
    const paving = buildPaving({
      routes: [ROUTES.main],
      pads: [],
      edgeOver: (x, z) => walkSdf(x, z),
      yAt: terrainHeight,
      seed: 91,
      exclude: (x, z) => z > 24.6,
    });
    // 侧院地面也铺一点碎石/板岩
    return { archGeo: mergeParts(list), paving };
  }, []);

  const heroClothGeo = useMemo(() => {
    const list = [];
    buildHeroLaundry(list, LAUNDRY.x, terrainHeight(LAUNDRY.x, LAUNDRY.z), LAUNDRY.z, LAUNDRY.yaw);
    buildLaundryPoles(list, CLOTHES.slice(1).map((c) => ({ ...c, lift: 1.0 })), terrainHeight);
    for (const t of DEAD_TREES) buildDeadTree(list, t.x, terrainHeight(t.x, t.z), t.z, t.seed, t.s, t.yaw);
    return mergeParts(list);
  }, []);

  const ceiling = useMemo(() => buildCaveCeiling(CEIL_OPTS), []);
  const stalactites = useMemo(() => {
    const out = [];
    for (let i = 0; i < 52; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 7 + (i % 7) * 5.0;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r - 2;
      if (Math.abs(x) < 4.6 && z > -34 && z < 44) continue; // 主通道上方留高一些
      const s = 1.25 + (i % 4) * 0.34;
      const cy = ceilingHeightAt(x, z, CEIL_OPTS);
      out.push({ model: 'stalactite', x, z, y: cy - 1.8 * s, yaw: a, scale: s, tint: 0.72 });
    }
    return out;
  }, []);

  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <StaticGeo geometry={archAndSteps.paving} roughness={0.88} castShadow={false} />
      <StaticGeo geometry={archAndSteps.archGeo} />
      <StaticGeo geometry={heroClothGeo} />
      <StaticGeo geometry={ceiling} castShadow={false} />

      <Suspense fallback={null}>
        <InstancedPack items={instancedItems} yAt={terrainHeight} />
        <InstancedPack items={stalactites} />
      </Suspense>

      {SIGN_SPOTS.map((s, i) => (
        <Ch7Plaque key={i} {...signProps(s)} />
      ))}

      <GhostCrowd ghosts={GHOST_SPOTS} yAt={terrainHeight} />
      <WorldExtraNpcStands mapId="ch7-stair" yAt={terrainHeight} />
      <WarmLamps lamps={LAMPS.map((l) => ({ ...l, y: l.y != null ? l.y : terrainHeight(l.x, l.z) }))} />
      {/* 井口上方残存的一点天光/井灯暖光，往下迅速暗掉 */}
      <WarmLamps lamps={[{ x: 0, z: 45.5, y: BASE + 9.6, intensity: 5.5, distance: 16, color: '#c8a878', core: false }]} />

      <MistDrift center={[0, 28]} rx={8} rz={18} yMin={BASE + 0.8} yMax={BASE + 4.8} count={8} seed={61} color="#9eb1c0" opacity={0.12} />
      <MistDrift center={[0, -26]} rx={12} rz={20} yMin={BASE + 0.5} yMax={BASE + 3.0} count={8} seed={63} color="#9eb1c0" opacity={0.12} />

      {GATE_STREET ? (
        <MapGate {...GATE_STREET} marker={false} onEnter={leaveStairToStreet} />
      ) : null}
    </group>
  );
}
