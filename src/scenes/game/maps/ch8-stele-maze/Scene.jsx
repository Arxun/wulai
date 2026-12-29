import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import ChestBurstFx from '../kit/ChestBurstFx';
import { MAZE_CHEST_OPEN_X, MAZE_CHEST_DURATION, chestProgressAfter, chestOpenEased, chestBodyPulseScale } from '../kit/chestAnim';
import * as THREE from 'three';
import { StaticGeo } from '../kit/Ch7Scenery';
import { mergeParts, coloredGeo, boxPart, beamBetween, cylPart } from '../kit/ch7Geometry';
import { makeBlobGeometry } from '../../../../lib/geometry/organic';
import MapGate from '../MapGate';
import { LINKS } from '../links';
import { interact } from '../../story/chapter1';
import { subscribeCh8, getCh8 } from '../../story/chapter8';
import { Ch8Ground, Ch8OuterScenery, ColdBeam } from '../ch8SceneKit';
import BloodseaSea from '../ch8-bloodsea/BloodseaSea';
import { getMazeData } from './mazeGen';
import { GRID_X, GRID_Z, terrainHeight, edgeOver } from './heightfield';
import { mazePaint } from './dress';
import { CHESTS, RUBBINGS, MONOLITH, EXIT_GATE, SOUTH_GATE } from './layout';
import { buildBonesPack } from '../ch8BonesPack';
import { InstancedPack } from '../kit/Ch7Scenery';
import { CH8_MODELS } from '../ch8-bloodsea/ch8Models';
import BloodSealGates from './BloodSealGates';
import ZangmenTomb from './ZangmenTomb';

/**
 * 精细残碑墙：沿每段碰撞墙 OBB 用宽窄一致交叠的残碑拼成连续墙（无镂空），
 * 底座贴地连续，碑顶高低崩缺，两面都刻有风化碑文阴槽与暗红水脉纹。
 * 墙体位置和尺寸严格来自 wallBoxes（即碰撞 OBB），碰撞跟画面 1:1。
 */
function buildSteleWallsGeometry(wallBoxes) {
  const parts = [];
  const colors = ['#3a3943', '#45434d', '#32323b', '#4c4850'];
  let seed = 17;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const yBase = 0.36;

  for (const b of wallBoxes) {
    const lenX = b.hw > b.hd;
    const len = (lenX ? b.hw : b.hd) * 2;
    // 连续底座（贴地 0.36，厚与碰撞墙一致略宽 2cm 保证视觉包边）
    boxPart(parts, lenX ? len + 0.06 : 1.12, 0.42, lenX ? 1.12 : len + 0.06, '#26252d', b.x, yBase + 0.14, b.z);

    const step = 1.24;
    const n = Math.max(1, Math.ceil(len / step));
    const realStep = len / n;
    for (let i = 0; i < n; i++) {
      const off = -len * 0.5 + (i + 0.5) * realStep;
      const cx = lenX ? b.x + off : b.x;
      const cz = lenX ? b.z : b.z + off;
      const w = realStep + 0.06; // 略微交叠 6cm 保证碑墙严丝合缝
      const h = 2.05 + rnd() * 1.25;
      const thick = 0.96 + rnd() * 0.04;
      const col = colors[Math.floor(rnd() * colors.length)];
      // 碑身主体（略微倾斜的残碑，rz/rx 控制 2° 内，不让顶斜出碰撞面）
      const tilt = (rnd() - 0.5) * 0.035;
      const ry = lenX ? (rnd() - 0.5) * 0.03 : Math.PI / 2;
      boxPart(parts, w, h, thick, col, cx, yBase + 0.32 + h * 0.5, cz, [tilt, lenX ? 0 : Math.PI / 2, lenX ? tilt : tilt]);
      void ry;
      // 顶部崩角小块（斜压石角）
      boxPart(parts, w * 0.55, 0.24, thick * 0.85, col, cx + (lenX ? w * 0.16 : 0), yBase + 0.32 + h + 0.04, cz + (lenX ? 0 : w * 0.16), [0.1, lenX ? 0.05 : Math.PI / 2, 0.38]);

      // 两侧碑文阴刻横槽（向两侧走廊面各贴 3 道深色扁刻纹）
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const lineY = yBase + 0.32 + h * 0.72 - k * 0.36;
          const sx = lenX ? cx : cx + side * (thick * 0.5);
          const sz = lenX ? cz + side * (thick * 0.5) : cz;
          boxPart(parts, lenX ? w * 0.56 : 0.035, 0.032, lenX ? 0.035 : w * 0.56, '#1c171d', sx, lineY, sz);
        }
        // 偶发暗红裂纹竖脉（不发光，只是暗红石色）
        if (rnd() < 0.28) {
          const sx = lenX ? cx + w * 0.2 : cx + side * (thick * 0.5 + 0.004);
          const sz = lenX ? cz + side * (thick * 0.5 + 0.004) : cz + w * 0.2;
          boxPart(parts, lenX ? 0.04 : 0.04, h * 0.5, lenX ? 0.04 : 0.04, '#4f1520', sx, yBase + 0.32 + h * 0.45, sz, [0, 0, 0.08]);
        }
      }
    }
  }
  return mergeParts(parts);
}

/**
 * 浅滩骨道招牌奇观：巨型石化古兽肋骨拱廊。
 * 沿选定主干直走廊架设一排排弯月肋骨拱与脊骨节，全部在头顶高空，不挡玩家与车辆。
 */
function buildRibArchesGeometry(ribRuns) {
  const parts = [];
  for (const run of ribRuns) {
    const dx = run.x1 - run.x0;
    const dz = run.z1 - run.z0;
    const len = Math.hypot(dx, dz);
    const ux = dx / (len || 1);
    const uz = dz / (len || 1);
    // 垂直于走廊方向的横向单位向量
    const nx = -uz;
    const nz = ux;
    const count = Math.max(4, Math.floor(len / 2.2));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const cx = run.x0 + dx * t;
      const cz = run.z0 + dz * t;
      const span = run.halfW + 0.35; // 从两侧碑墙根升起
      const hTop = 6.4 + (i % 2) * 0.35;
      // 每侧 7 段多面体弯肋
      for (const side of [-1, 1]) {
        const pts = [];
        for (let k = 0; k <= 7; k++) {
          const u = k / 7; // 0 在墙根，1 在拱顶
          const ang = u * Math.PI * 0.5;
          const off = Math.cos(ang) * span * side;
          const y = 0.45 + Math.sin(ang) * hTop;
          pts.push([cx + nx * off, y, cz + nz * off]);
        }
        for (let k = 0; k < 7; k++) {
          const w = 0.30 - k * 0.022;
          beamBetween(parts, pts[k], pts[k + 1], w, w * 1.2, k % 2 === 0 ? '#7d7872' : '#6b6763');
        }
        // 骨拱根部大骨臼墩（贴地有体积）
        const bx = cx + nx * span * side;
        const bz = cz + nz * span * side;
        parts.push(prepBlob(0.38, [1.1, 0.9, 1.1], bx, 0.52, bz, '#6f6a64', 100 + i * 3 + side));
      }
      // 拱顶脊骨节
      boxPart(parts, Math.abs(nx) * 0.55 + 0.42, 0.46, Math.abs(nz) * 0.55 + 0.42, '#8d8880', cx, hTop + 0.62, cz, [0, Math.atan2(ux, uz), 0]);
    }
  }
  return mergeParts(parts);
}

function prepBlob(r, scale, x, y, z, color, seed) {
  const g = makeBlobGeometry({ radius: r, scale, jitter: 0.14, seed, color, detail: 1 });
  g.translate(x, y, z);
  return coloredGeo(g, null);
}

/** 单个古兽巨肋骨拱（用于中心广场周围环拱装饰）。 */
function buildMonolithGeometry() {
  const parts = [];
  const { x, z } = MONOLITH;
  const y = terrainHeight(x, z);
  // 须弥座三层
  boxPart(parts, 3.2, 0.32, 1.9, '#2c2b33', x, y + 0.12, z);
  boxPart(parts, 2.8, 0.26, 1.6, '#36353e', x, y + 0.38, z);
  // 6.4m 高镇魂巨碑身（分成三块错缝叠石，有巨大压迫感）
  boxPart(parts, 2.1, 2.2, 0.95, '#33323c', x, y + 1.55, z, [0, 0, 0.01]);
  boxPart(parts, 2.02, 2.1, 0.92, '#3b3944', x + 0.02, y + 3.7, z, [0, -0.01, -0.012]);
  boxPart(parts, 1.88, 1.8, 0.86, '#2f2e37', x - 0.03, y + 5.65, z, [0, 0.01, 0.03]);
  // 碑身暗红古纹（竖向水脉纹，暗红非自发光）
  for (let k = -2; k <= 2; k++) {
    boxPart(parts, 0.05, 4.8, 0.04, '#5c1622', x + k * 0.34, y + 3.4, z + 0.47, [0, 0, k * 0.01]);
  }
  return mergeParts(parts);
}

/** 出口石门框（x=±3.3 两侧柱留 5.5m 宽门洞）。 */
function buildExitGateGeo() {
  const list = [];
  const y = terrainHeight(0, EXIT_GATE.z);
  boxPart(list, 1.1, 4.6, 1.1, '#2f3038', -3.3, y + 2.1, EXIT_GATE.z);
  boxPart(list, 1.1, 4.6, 1.1, '#2f3038', 3.3, y + 2.1, EXIT_GATE.z);
  boxPart(list, 8.2, 0.85, 1.3, '#383842', 0, y + 4.55, EXIT_GATE.z);
  // 南正门门楼（门柱位置与 layout OBSTACLES 中 x=±3.6, z=SOUTH_GATE.z 严格一致，门洞宽 6.2m）
  const sy = terrainHeight(0, SOUTH_GATE.z);
  boxPart(list, 1.0, 5.2, 1.0, '#33333d', -3.6, sy + 2.4, SOUTH_GATE.z);
  boxPart(list, 1.0, 5.2, 1.0, '#33333d', 3.6, sy + 2.4, SOUTH_GATE.z);
  boxPart(list, 9.0, 0.9, 1.4, '#41404c', 0, sy + 5.1, SOUTH_GATE.z);
  return mergeParts(list);
}

/** 秘藏石函（盒体 + 可开合盖，已开启后盖子转开露出内衬）。 */
function ChestModel({ x, z, chestId, opened }) {
  const y = terrainHeight(x, z);
  const isOpenNow = () => Boolean(chestId ? getCh8().mazeChests?.[chestId] : opened);
  const groupRef = useRef();
  const hingeRef = useRef();
  const linerMatRef = useRef();
  // 仅 mount 时给初始角度（useMemo 固定引用，React 之后绝不覆写 rotation，杜绝「瞬跳开→跳回关→再慢开」闪跳）
  const initialHingeRot = useMemo(() => [MAZE_CHEST_OPEN_X * chestOpenEased(isOpenNow() ? 1 : 0), 0, 0], []); // eslint-disable-line react-hooks/exhaustive-deps
  const anim = useRef({ value: isOpenNow() ? 1 : 0, want: isOpenNow() ? 1 : 0, from: isOpenNow() ? 1 : 0, t0: -1, openedAt: isOpenNow() ? -999 : -1 });
  const fxRef = useRef({ value: isOpenNow() ? 1 : 0, age: 999 });

  useFrame(({ clock }) => {
    const h = hingeRef.current;
    if (!h) return;
    const now = clock.elapsedTime;
    const want = isOpenNow() ? 1 : 0;
    const st = anim.current;
    if (want !== st.want) {
      st.from = st.value;
      st.t0 = now;
      st.want = want;
      if (want === 1) st.openedAt = now;
    }
    if (st.t0 >= 0) {
      const k = chestProgressAfter(now - st.t0, MAZE_CHEST_DURATION);
      st.value = st.from + (st.want - st.from) * k;
      if (k >= 1) st.t0 = -1;
    } else {
      st.value = st.want;
    }
    h.rotation.x = MAZE_CHEST_OPEN_X * chestOpenEased(st.value);
    if (groupRef.current) {
      const sc = st.t0 >= 0 ? chestBodyPulseScale(st.value) : 1;
      groupRef.current.scale.set(sc, sc, sc);
    }
    if (linerMatRef.current) linerMatRef.current.emissiveIntensity = 0.08 + 1.5 * st.value;
    fxRef.current.value = st.value;
    fxRef.current.age = st.openedAt > -100 ? now - st.openedAt : 999;
  });

  return (
    <group ref={groupRef} position={[x, y, z]} rotation={[0, (x + z) * 0.1, 0]}>
      {/* 底座石座 */}
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[0.86, 0.12, 0.62]} />
        <meshStandardMaterial color="#2a2931" roughness={0.85} flatShading />
      </mesh>
      {/* 石函身 */}
      <mesh position={[0, 0.32, 0]} castShadow>
        <boxGeometry args={[0.76, 0.42, 0.54]} />
        <meshStandardMaterial color="#4a3540" roughness={0.72} flatShading />
      </mesh>
      {/* 暗红箍条 */}
      <mesh position={[0, 0.33, 0]}>
        <boxGeometry args={[0.79, 0.08, 0.57]} />
        <meshStandardMaterial color="#6a1d2a" roughness={0.7} />
      </mesh>
      {/* 内衬丝绸与内藏金册（常显：合盖时被盖子完全遮住，掀开后露出并亮起） */}
      <mesh position={[0, 0.525, 0]}>
        <boxGeometry args={[0.66, 0.02, 0.44]} />
        <meshStandardMaterial color="#8a2836" emissive="#4a0d18" emissiveIntensity={0.25} roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.545, 0]}>
        <boxGeometry args={[0.36, 0.03, 0.22]} />
        <meshStandardMaterial ref={linerMatRef} color="#d9a848" emissive="#b47416" emissiveIntensity={0.08} roughness={0.42} metalness={0.35} />
      </mesh>
      {/* 盖子（后侧铰链 z=-0.27，盖面向前 +0.27 延伸，负角向上向外翻开；transform 由 useFrame 独占驱动） */}
      <group ref={hingeRef} position={[0, 0.54, -0.27]} rotation={initialHingeRot}>
        <mesh position={[0, 0.09, 0.27]} castShadow>
          <boxGeometry args={[0.8, 0.18, 0.58]} />
          <meshStandardMaterial color="#5a3a46" roughness={0.68} flatShading />
        </mesh>
      </group>
      <ChestBurstFx animRef={fxRef} mouthY={0.58} color="#ffcf6e" scale={1.05} />
    </group>
  );
}

function MazeInteractiveProps() {
  const [, setRev] = useState(0);
  useEffect(() => subscribeCh8(() => setRev((n) => n + 1)), []);
  const openedMap = getCh8().mazeChests || {};
  const rubs = getCh8().rubbings || {};

  const monoGeo = useMemo(() => buildMonolithGeometry(), []);
  const exitGeo = useMemo(() => buildExitGateGeo(), []);
  const exitGateLink = useMemo(() => (LINKS['ch8-stele-maze']?.leave || [])[0], []);

  return (
    <group>
      <StaticGeo geometry={monoGeo} roughness={0.74} />
      <StaticGeo geometry={exitGeo} roughness={0.72} />
      {CHESTS.map((c) => (
        <ChestModel key={c.id} x={c.x} z={c.z} chestId={c.id} opened={Boolean(openedMap[c.id])} />
      ))}
      {RUBBINGS.map((r) => {
        const y = terrainHeight(r.x, r.z);
        return (
          <group key={r.id} position={[r.x, y, r.z]} rotation={[0, r.id.length * 0.4, 0]}>
            <mesh position={[0, 0.75, 0]} castShadow>
              <boxGeometry args={[0.72, 1.5, 0.28]} />
              <meshStandardMaterial color={rubs[r.id] ? '#4b4852' : '#5d5966'} roughness={0.75} flatShading />
            </mesh>
            {[0.32, 0.16, 0, -0.16, -0.32].map((dy, k) => (
              <mesh key={k} position={[0, 0.95 + dy, 0.15]}>
                <boxGeometry args={[0.44 - (k % 2) * 0.1, 0.04, 0.03]} />
                <meshStandardMaterial color={rubs[r.id] ? '#7c2b38' : '#26222a'} roughness={0.8} />
              </mesh>
            ))}
          </group>
        );
      })}
      {exitGateLink ? (
        <MapGate
          kind={exitGateLink.kind}
          x={exitGateLink.x}
          z={exitGateLink.z}
          yaw={exitGateLink.yaw}
          label={exitGateLink.label}
          onEnter={() => interact(exitGateLink.hotspot.id)}
        />
      ) : null}
    </group>
  );
}

export default function Scene() {
  const maze = getMazeData();
  const packParams = useMemo(() => ({
    walkSdf: (x, z) => edgeOver(x, z),
    terrainHeight,
    cx: 0, cz: -4, innerRx: 73, innerRz: 73, seed: 9401, waterY: 0.03, ceilingY: 34,
    anchors: [],
    slabZones: [],
  }), []);
  const boneItems = useMemo(() => buildBonesPack({
    walkSdf: (x, z) => edgeOver(x, z),
    terrainHeight,
    waterY: 0.03,
    seed: 9633,
    bounds: { x0: -60, x1: 60, z0: -64, z1: 66 },
    wallBoxes: maze.wallBoxes,
    avoidCircles: [...CHESTS.map((c) => [c.x, c.z, 1.5]), ...RUBBINGS.map((r) => [r.x, r.z, 1.4]), [0, 59, 4.5], [0, 64, 4.5], [MONOLITH.x, MONOLITH.z + 1.8, 3.5], [0, maze.bossSpawn.z, 4.5]],
    scale: 1.15,
    waterSkulls: 56,
  }), [maze]);
  const geos = useMemo(() => ({
    walls: buildSteleWallsGeometry(maze.wallBoxes),
    ribs: buildRibArchesGeometry(maze.ribRuns),
  }), [maze]);

  return (
    <group>
      <Ch8Ground heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={mazePaint} />
      <BloodseaSea waterY={0.03} />
      <Ch8OuterScenery packParams={packParams} ceilingScale={1.12} />
      <StaticGeo geometry={geos.walls} roughness={0.78} />
      <StaticGeo geometry={geos.ribs} roughness={0.86} castShadow={false} />
      <InstancedPack items={boneItems} models={CH8_MODELS} />
      <ColdBeam from={[0, 34, -4]} to={[0, 0.4, -6]} topR={3.2} botR={9.5} opacity={0.055} />
      <MazeInteractiveProps />
      <BloodSealGates />
      <ZangmenTomb />
      <MazeDirectorSlot />
    </group>
  );
}

import MazeDirector from './MazeDirector';
function MazeDirectorSlot() {
  return <MazeDirector />;
}
