import { Suspense, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import GridGround from '../kit/GridGround';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { MistDrift } from '../kit/SceneryFx';
import { FxLight } from '../../fx/FxLight';
import Stand from '../../story/Stand';
import { publicUrl } from '../../../../lib/publicUrl';
import { Ch7Plaque, GlowGeo, GhostCrowd, InstancedPack, StaticGeo, WarmLamps } from '../kit/Ch7Scenery';
import {
  boxPart, buildCaveCeiling, buildDaisMesh, buildFirewood, buildGreatStoneLamp,
  buildOldCityGate, buildPaving, buildSouthGatehouse, buildWanshuBackGeo, buildWatchPost,
  ceilingHeightAt, mergeParts,
  buildDeadTree,
} from '../kit/ch7Geometry';
import { chapter, ch7GateCastPositions, leaveGateToStreet } from '../../story/chapter1';
import { Ch7CinemaWorld } from '../../story/Ch7Cinema';
import { Ch7HanshuBossStage } from '../../story/Ch7HanshuBoss';
import SoulReturnRitual from './SoulReturnRitual';
import { ch7Cinema } from '../../story/ch7CinemaStore';
import { groundPaint } from './dress';
import WorldExtraNpcStands from '../kit/WorldExtraNpcStands';
import { BASE, GRID_X, GRID_Z, terrainHeight } from './heightfield';
import {
  ALL_STONE_LAMPS, BARRIERS, BUILDINGS, DAIS, GHOST_SPOTS, LAMPS,
  DEAD_TREES, OLD_GATE, PROPS, QINGWU_POS, ROUTE_LIST, SCORE_ALTAR, SHILIU_LAST_POS, SHILIU_WATCH_POINT3,
  SOUTH_GATEHOUSE, WALL_ITEMS, WANNING_POS, WANSHU_LAMP, WANSHU_POS, gatePlaque, walkSdf,
} from './layout';

const GATE_STREET = gateOf('ch7-gate', 'ch7-street');

const WANSHU_URL = publicUrl('/portraits/wanshu/wanshu-stand.png');
const WANNING_URL = publicUrl('/portraits/wanning/wanning-stand.png');
const QINGWU_URL = publicUrl('/portraits/qingwu/qingwu-stand.png');
const SHILIU_URL = publicUrl('/portraits/stonealley/stonealley-stand.png');

const CEIL_OPTS = { radius: 92, baseY: BASE + 12, height: 36, cx: 0, cz: 0, seed: 29 };

/** 门缝冷光会缓慢地“喘”：很轻的冷青白亮度起伏，不变红、不爆闪。 */
function ColdSeamBreath() {
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const breath = 0.5 + 0.5 * Math.sin(t * 0.85) * Math.sin(t * 0.23 + 1.2);
    if (ref.current) ref.current.intensity = 1.5 + breath * 1.9;
  });
  return <FxLight ref={ref} position={[0, BASE + 3.2, -51.2]} color="#a9c9df" intensity={2.4} distance={16} decay={2} />;
}

function StoryActors() {
  const backRef = useRef();
  const trioRef = useRef();
  const wsStandRef = useRef();
  const wanStandRef = useRef();
  const qingStandRef = useRef();
  const [st, setSt] = useState(() => ({
    met: !!chapter.ch7MetWanshu,
    shiliuHere: !!(chapter.ch7ShiliuOpen && chapter.ch7ShiliuP2 && !chapter.ch7ShiliuLast),
    hasScore: !!chapter.ch7GotScore,
    lampLit: !!chapter.ch7ShiliuLamp,
  }));
  useFrame(({ clock }) => {
    if (backRef.current) {
      backRef.current.scale.y = 1 + Math.sin(clock.elapsedTime * 1.35) * 0.004;
    }
    if (trioRef.current) trioRef.current.visible = !ch7Cinema.active;
    // 姐妹和解后三立绘移步到旧城门门庭（靠大门，不在南边广场）；站位与热点共用 ch7GateCastPositions()
    const castP = ch7GateCastPositions();
    const applyP = (ref, p) => {
      if (ref.current && p) ref.current.position.set(p.x, terrainHeight(p.x, p.z), p.z);
    };
    applyP(wsStandRef, castP.wanshu);
    applyP(wanStandRef, castP.wanning);
    applyP(qingStandRef, castP.qingwu);
    const nextMet = !!chapter.ch7MetWanshu;
    const nextShiliu = !!(chapter.ch7ShiliuOpen && chapter.ch7ShiliuP2 && !chapter.ch7ShiliuLast);
    const nextScore = !!chapter.ch7GotScore;
    const nextLamp = !!chapter.ch7ShiliuLamp;
    setSt((prev) => (prev.met !== nextMet || prev.shiliuHere !== nextShiliu || prev.hasScore !== nextScore || prev.lampLit !== nextLamp
      ? { met: nextMet, shiliuHere: nextShiliu, hasScore: nextScore, lampLit: nextLamp }
      : prev));
  });

  const backGeo = useMemo(() => buildWanshuBackGeo(), []);
  const paperGeo = useMemo(() => {
    const l = [];
    const y = terrainHeight(SCORE_ALTAR.x, SCORE_ALTAR.z) + 0.98 * 0.95;
    boxPart(l, 0.32, 0.012, 0.24, '#cbb996', SCORE_ALTAR.x, y, SCORE_ALTAR.z, [0, 0.25, 0]);
    for (let i = 0; i < 4; i++) {
      boxPart(l, 0.24, 0.004, 0.012, '#3a332a', SCORE_ALTAR.x, y + 0.008, SCORE_ALTAR.z - 0.07 + i * 0.045, [0, 0.25, 0]);
    }
    return mergeParts(l);
  }, []);

  const wy = terrainHeight(WANSHU_POS.x, WANSHU_POS.z);
  return (
    <group>
      <group ref={trioRef}>
        {!st.met ? (
          <group ref={backRef} position={[WANSHU_POS.x, wy, WANSHU_POS.z]} rotation={[0, Math.PI, 0]}>
            <mesh geometry={backGeo} castShadow receiveShadow>
              <meshStandardMaterial vertexColors roughness={0.96} metalness={0} />
            </mesh>
          </group>
        ) : (
          <group ref={wsStandRef} position={[WANSHU_POS.x, wy, WANSHU_POS.z]}>
            <Stand url={WANSHU_URL} position={[0, 0, 0]} height={1.7} />
          </group>
        )}
        <group ref={wanStandRef} position={[WANNING_POS.x, terrainHeight(WANNING_POS.x, WANNING_POS.z), WANNING_POS.z]}>
          <Stand url={WANNING_URL} position={[0, 0, 0]} height={1.68} />
        </group>
        <group ref={qingStandRef} position={[QINGWU_POS.x, terrainHeight(QINGWU_POS.x, QINGWU_POS.z), QINGWU_POS.z]}>
          <Stand url={QINGWU_URL} position={[0, 0, 0]} height={1.64} />
        </group>
      </group>
      {st.shiliuHere ? (
        <group>
          <Stand url={SHILIU_URL} position={[SHILIU_LAST_POS.x, terrainHeight(SHILIU_LAST_POS.x, SHILIU_LAST_POS.z), SHILIU_LAST_POS.z]} height={1.7} />
          <WarmLamps lamps={[{ x: SHILIU_LAST_POS.x + 0.3, z: SHILIU_LAST_POS.z, lift: 1.05, intensity: 2.4, distance: 5, coreSize: 0.035 }]} />
        </group>
      ) : null}
      {!st.hasScore ? (
        <mesh geometry={paperGeo}>
          <meshStandardMaterial vertexColors roughness={0.9} />
        </mesh>
      ) : null}
      {st.lampLit ? (
        <WarmLamps lamps={[{ x: SHILIU_WATCH_POINT3.x + 0.5, z: SHILIU_WATCH_POINT3.z, lift: 2.05, intensity: 2.4, distance: 6, coreSize: 0.045 }]} />
      ) : null}
    </group>
  );
}

export default function GateScene() {
  const instancedItems = useMemo(() => [...BUILDINGS, ...WALL_ITEMS, ...BARRIERS, ...PROPS], []);

  const staticParts = useMemo(() => {
    const archList = [];
    buildSouthGatehouse(archList, { ...SOUTH_GATEHOUSE, x: 0, z: SOUTH_GATEHOUSE.z, y: BASE });
    const detail = [];
    const lampGlow = [];
    for (const l of ALL_STONE_LAMPS) {
      buildGreatStoneLamp(detail, lampGlow, l.x, terrainHeight(l.x, l.z), l.z, l.scale, l.lit);
    }
    buildWatchPost(detail, lampGlow, SHILIU_WATCH_POINT3.x, terrainHeight(SHILIU_WATCH_POINT3.x, SHILIU_WATCH_POINT3.z), SHILIU_WATCH_POINT3.z, SHILIU_WATCH_POINT3.yaw, false);
    // 西院柴堆杂物与边角小景
    buildFirewood(detail, -36.5, terrainHeight(-36.5, 21.5), 21.5, 0.4, 1.0);
    for (const t of DEAD_TREES) buildDeadTree(detail, t.x, terrainHeight(t.x, t.z), t.z, t.seed, t.s, t.yaw);

    const daisGeo = buildDaisMesh({ cx: DAIS.x, cz: DAIS.z, rInner: DAIS.rInner, rOuter: DAIS.rOuter, yAt: terrainHeight });
    const paving = buildPaving({
      routes: ROUTE_LIST,
      pads: [],
      edgeOver: (x, z) => walkSdf(x, z),
      yAt: terrainHeight,
      seed: 103,
      exclude: (x, z) => Math.hypot(x - DAIS.x, z - DAIS.z) < DAIS.rOuter + 1.4,
    });
    return {
      gatehouseGeo: mergeParts(archList),
      detailGeo: mergeParts(detail),
      lampGlowGeo: mergeParts(lampGlow),
      daisGeo,
      paving,
    };
  }, []);

  const oldGate = useMemo(() => buildOldCityGate(OLD_GATE), []);
  const ceiling = useMemo(() => buildCaveCeiling(CEIL_OPTS), []);
  const stalactites = useMemo(() => {
    const out = [];
    for (let i = 0; i < 70; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 14 + (i % 8) * 6.0;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r - 4;
      if (Math.abs(x) < 7 && z > -40 && z < 62) continue;
      const s = 1.4 + (i % 5) * 0.32;
      const cy = ceilingHeightAt(x, z, CEIL_OPTS);
      out.push({ model: 'stalactite', x, z, y: cy - 1.8 * s, yaw: a, scale: s, tint: 0.68 });
    }
    return out;
  }, []);

  const plaque = gatePlaque();

  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <StaticGeo geometry={staticParts.paving} roughness={0.88} castShadow={false} />
      <StaticGeo geometry={staticParts.daisGeo} roughness={0.9} castShadow={false} />
      <StaticGeo geometry={staticParts.gatehouseGeo} />
      <StaticGeo geometry={staticParts.detailGeo} />
      <GlowGeo geometry={staticParts.lampGlowGeo} />

      {/* 旧城门：木石主体、金属门钉铜环、冷色门缝 */}
      <StaticGeo geometry={oldGate.body} roughness={0.92} />
      <StaticGeo geometry={oldGate.metal} roughness={0.46} metalness={0.62} />
      <GlowGeo geometry={oldGate.glow} />

      <StaticGeo geometry={ceiling} castShadow={false} />

      <Suspense fallback={null}>
        <InstancedPack items={instancedItems} yAt={terrainHeight} />
        <InstancedPack items={stalactites} />
      </Suspense>

      <Ch7Plaque
        lines={plaque.lines}
        x={plaque.x}
        z={plaque.z}
        groundY={BASE}
        lift={plaque.groundY + plaque.h * 0.5 + 0.02 - BASE}
        yaw={plaque.yaw}
        w={plaque.w}
        h={plaque.h}
        posts={false}
      />

      <GhostCrowd ghosts={GHOST_SPOTS} yAt={terrainHeight} />
      <WorldExtraNpcStands mapId="ch7-gate" yAt={terrainHeight} />
      <StoryActors />
      <Suspense fallback={null}><Ch7CinemaWorld /></Suspense>
      <Ch7HanshuBossStage />
      <WarmLamps lamps={LAMPS.map((l) => ({ ...l, y: l.y != null ? l.y : terrainHeight(l.x, l.z) }))} />
      <ColdSeamBreath />

      {/* 门缝与山腹里的薄冷雾 */}
      <MistDrift center={[0, 16]} rx={34} rz={30} yMin={BASE + 0.3} yMax={BASE + 1.2} count={10} seed={53} color="#9fb3c4" opacity={0.05} />

      {GATE_STREET ? (
        <MapGate {...GATE_STREET} onEnter={leaveGateToStreet} />
      ) : null}
          <SoulReturnRitual />
    </group>
  );
}
