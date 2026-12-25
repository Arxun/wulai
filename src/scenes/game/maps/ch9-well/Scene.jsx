import { Suspense, useMemo } from 'react';
import { InstancedPack, StaticGeo, GlowGeo } from '../kit/Ch7Scenery';
import { FxLight } from '../../fx/FxLight';
import { ch9Rt } from '../../story/chapter9RuntimeData';
import { GRID_X, GRID_Z, terrainHeight } from './heightfield';
import { nightWellPaint } from './dress';
import {
  walkSdf, WALL_BOXES, WELL, WELL_MARK, WELL_LAMP, BENCH, POOLS, MOON_ENTRY, STAIR_GATE, BLOOD_STEP_CLEFT,
} from './layout';
import {
  buildAncientWell, buildMoonWall, buildStele, buildWellStairPortal, buildWellDoorLeaf, buildRockCluster,
} from '../kit/ch6Detail';
import { buildGreatStoneLamp, boxPart, mergeParts } from '../kit/ch7Geometry';
import { InscriptionBatch, WellWaterSurface } from '../kit/Ch6Scenery';
import { CH6_MODELS } from '../kit/ch6Assets';
import { buildPerimeterWallGeo, buildBloodStepCleftGeo, buildDistantRidgeGeo } from '../ch9SceneGeos';
import {
  Ch9Director, Ch9Gates, Ch9Gourds, Ch9MojieShadow, Ch9DawnEnv, Ch9Stand, Ch9Ground,
} from '../ch9SceneShared';
import FarPeaks from '../kit/FarPeaks';
import CloudSea from '../kit/CloudSea';

/** 第九程① 观后古井·夜井台：用 ch6-well 同款公共构件 1:1 重现祖井庭院夜景（同一口井、同一月洞门格局、同一井壁石门套刻字） */
export default function Scene() {
  const built = useMemo(() => {
    const detail = [], metal = [], glow = [], texts = [];
    const yBase = terrainHeight(WELL.x, WELL.z);
    buildMoonWall(detail, texts, { ...MOON_ENTRY, y: terrainHeight(MOON_ENTRY.x, MOON_ENTRY.z) });
    const wellInfo = buildAncientWell(detail, { x: WELL.x, y: yBase, z: WELL.z });
    buildStele(detail, texts, {
      x: WELL_MARK.x, y: terrainHeight(WELL_MARK.x, WELL_MARK.z), z: WELL_MARK.z,
      yaw: WELL_MARK.yaw, scale: 0.86, width: 0.95, height: 1.35, broken: true, motif: 'mountain', lines: [], stone: '#76756d', seed: 43,
    });
    buildGreatStoneLamp(detail, glow, WELL_LAMP.x, terrainHeight(WELL_LAMP.x, WELL_LAMP.z), WELL_LAMP.z, WELL_LAMP.scale, true);
    for (const l of [{ x: -8.5, z: 8.0, scale: 0.38 }, { x: 9.5, z: 9.5, scale: 0.38 }]) {
      buildGreatStoneLamp(detail, glow, l.x, terrainHeight(l.x, l.z), l.z, l.scale, true);
    }
    const portal = buildWellStairPortal(detail, metal, texts, { ...STAIR_GATE, y: terrainHeight(STAIR_GATE.x + 1.2, STAIR_GATE.z) });
    buildRockCluster(detail, -22.4, yBase - 0.2, -2.4, 1.9, 301, { count: 4, spread: 0.8, tint: '#515c5e' });
    buildRockCluster(detail, -22.5, yBase - 0.2, -19.2, 2.0, 307, { count: 4, spread: 0.8, tint: '#4d575a' });
    buildRockCluster(detail, -25.5, yBase - 1.2, -10.5, 3.2, 311, { count: 5, spread: 0.9, tint: '#4a5456' });
    const doorGeo = buildWellDoorLeaf();
    // 主石门封门木板与铁链封条（夜间去来城正门紧闭，解释：下去走主石阶，血海上来走并回的暗阶）
    const seal = [];
    boxPart(seal, 2.7, 0.16, 0.09, '#4a3828', 0, 1.45, 0, [0, 0, 0.36]);
    boxPart(seal, 2.7, 0.16, 0.09, '#423123', 0, 1.45, 0.04, [0, 0, -0.36]);
    boxPart(seal, 2.8, 0.18, 0.1, '#2e251d', 0, 1.1, -0.02);
    boxPart(seal, 0.16, 1.3, 0.02, '#cfc5ad', -0.45, 1.45, 0.09, [0, 0, 0.65]);
    boxPart(seal, 0.16, 1.3, 0.02, '#cfc5ad', 0.45, 1.45, 0.09, [0, 0, -0.65]);
    return {
      detailGeo: mergeParts(detail), metalGeo: metal.length ? mergeParts(metal) : null,
      glowGeo: glow.length ? mergeParts(glow) : null, texts, wellInfo, portal, doorGeo, sealGeo: mergeParts(seal),
    };
  }, []);

  const wallGeo = useMemo(() => buildPerimeterWallGeo(WALL_BOXES, terrainHeight, 'plaster'), []);
  const cleft = useMemo(() => buildBloodStepCleftGeo(terrainHeight, BLOOD_STEP_CLEFT), []);
  const ridgeGeo = useMemo(() => buildDistantRidgeGeo(32, '#172930', '#1e333a'), []);

  const packItems = useMemo(() => {
    const items = [
      { model: 'bench', x: BENCH.x, z: BENCH.z, yaw: BENCH.yaw, scale: 1.0 },
      { model: 'bamboo', x: 23.5, z: -20.5, yaw: 0.4, scale: 0.95 },
      { model: 'bamboo', x: 19.0, z: -22.5, yaw: 1.7, scale: 0.85 },
      { model: 'bamboo', x: -21.5, z: 17.5, yaw: 2.4, scale: 0.85 },
      { model: 'bamboo', x: -23.5, z: 9.0, yaw: 0.8, scale: 0.8 },
      { model: 'pineBlack', x: -15, y: terrainHeight(-15, 22), z: 22, yaw: 1.1, scale: [1.2, 1.2, 1.2] },
      { model: 'pineBlack', x: 23, y: -1.5, z: 19, yaw: 2.2, scale: [1.15, 1.15, 1.15] },
    ];
    // 沿外圈（walkSdf > 2.6 不可走外沿）补竹影与山石，绝不侵入可走区
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      for (let r = 23; r < 42; r += 1) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (walkSdf(x, z) > 3.2) {
          items.push({ model: i % 2 ? 'rockOutcrop' : 'bamboo', x, y: terrainHeight(x, z) - 0.4, z, yaw: a * 3, scale: i % 2 ? 1.6 : 0.85 });
          break;
        }
      }
    }
    return items;
  }, []);

  const yWellBase = terrainHeight(WELL.x, WELL.z);
  const doorY = terrainHeight(STAIR_GATE.x + 1.2, STAIR_GATE.z);

  return (
    <group>
      <Ch9Ground terrainHeight={terrainHeight} gridX={GRID_X} gridZ={GRID_Z} paint={nightWellPaint} />
      <CloudSea y={-2.6} size={380} seed={79} amp={0.08} opacity={0.32} />
      <FarPeaks half={32} border={14} y={-1.5} seed={79} />
      <StaticGeo geometry={built.detailGeo} roughness={0.82} />
      {built.metalGeo ? <StaticGeo geometry={built.metalGeo} roughness={0.5} metalness={0.55} /> : null}
      {built.glowGeo ? <GlowGeo geometry={built.glowGeo} opacity={0.85} /> : null}
      <StaticGeo geometry={wallGeo} roughness={0.85} castShadow={false} />
      <StaticGeo geometry={ridgeGeo} roughness={0.95} castShadow={false} receiveShadow={false} />
      <InscriptionBatch texts={built.texts} />

      {/* 古井水面与打水月洞/石门封条 */}
      <WellWaterSurface x={WELL.x} y={built.wellInfo.waterY} z={WELL.z} radius={built.wellInfo.waterR} />
      <group position={[STAIR_GATE.x, doorY, STAIR_GATE.z]} rotation={[0, STAIR_GATE.yaw, 0]}>
        <group position={[0, built.portal.doorClosedLocal.ly, built.portal.doorClosedLocal.lz]}>
          <StaticGeo geometry={built.doorGeo} roughness={0.86} />
        </group>
        <group position={[0, 0, 0.46]}>
          <StaticGeo geometry={built.sealGeo} roughness={0.9} />
        </group>
      </group>

      {/* 血海暗阶出口湿痕（碰撞圆 r=1.15 已在 OBSTACLES） */}
      <StaticGeo geometry={cleft.stoneGeo} roughness={0.62} castShadow={false} />
      <StaticGeo geometry={cleft.traceGeo} roughness={0.25} castShadow={false} />
      {POOLS.map((p, i) => (
        <mesh key={i} position={[p.x, terrainHeight(p.x, p.z) + 0.012, p.z]} rotation={[-Math.PI / 2, 0, 0]} scale={[p.rx, p.rz, 1]}>
          <circleGeometry args={[1, 28]} />
          <meshStandardMaterial color="#182c33" roughness={0.08} metalness={0.45} transparent opacity={0.82} />
        </mesh>
      ))}

      <Suspense fallback={null}>
        <InstancedPack items={packItems} yAt={terrainHeight} models={CH6_MODELS} />
      </Suspense>

      {/* 井底冷红光、石灯暖光、月洞门后冷茶方向暖光 */}
      <FxLight color="#8a1c28" intensity={1.0} distance={5.5} decay={2} position={[WELL.x, yWellBase + 0.45, WELL.z]} />
      <FxLight color="#e2a862" intensity={2.4} distance={13} decay={2} position={[WELL_LAMP.x, terrainHeight(WELL_LAMP.x, WELL_LAMP.z) + 1.5, WELL_LAMP.z]} />
      <FxLight color="#dfa15c" intensity={2.0} distance={13} decay={2} position={[-8.5, terrainHeight(-8.5, 8) + 1.8, 8]} />
      <FxLight color="#f0b46a" intensity={2.4} distance={14} decay={2} position={[MOON_ENTRY.x - 2.0, terrainHeight(MOON_ENTRY.x, MOON_ENTRY.z) + 2.2, MOON_ENTRY.z]} />
      <FxLight color="#6688aa" intensity={1.1} distance={9} decay={2} position={[BLOOD_STEP_CLEFT.x, terrainHeight(BLOOD_STEP_CLEFT.x, BLOOD_STEP_CLEFT.z) + 1.2, BLOOD_STEP_CLEFT.z]} />

      <Ch9MojieShadow mapId="ch9-well" terrainHeight={terrainHeight} />
      <Suspense fallback={null}>
        <Ch9Stand url="/portraits/qingwu/qingwu-stand.png" who="qingwu" mapId="ch9-well" terrainHeight={terrainHeight} getX={() => ch9Rt.qingwuX} getZ={() => ch9Rt.qingwuZ} getHeight={() => 1.62} />
      </Suspense>
      <Ch9Gourds mapId="ch9-well" terrainHeight={terrainHeight} />
      <Ch9Gates mapId="ch9-well" noModelIds={['ch9ToNightFromWell']} />
      <Ch9DawnEnv />
      <Ch9Director />
    </group>
  );
}
