import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '../../../../lib/math/random';
import { publicUrl } from '../../../../lib/publicUrl';
import Stand from '../../story/Stand';
import { Vendor } from '../kit/MarketKit';
import { MistDrift, MistCurtain, FallingLeaves } from '../kit/SceneryFx';
import { canEnterEdge, canLeaveVillage, chapter, chapterView, enterEdge, leaveVillage, noteEnvoyReturnWatch, returnSong } from '../../story/chapter1';
import { DynamicCastStand } from '../../story/CastStands';
import { bang, combat, world } from '../../stores/combatStore';
import { peekPlayerState } from '../../stores/gameSession';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import StoneBridge from '../kit/StoneBridge';
import Stream from '../kit/Stream';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { getMeadow, groundPaint } from './dress';
import { BRIDGE, CREEK, GRID_X, GRID_Z, bridgeEnds, groundHeight, terrainHeight } from './heightfield';
import {
  ASANG_STAND, BEAN_WOMAN, CENSER, EXTRA_BUILDINGS, EXTRA_PROPS, HOUSES, PINE_TRAYS, SEWING_STALL, SHRINE, STONE_STEPS, VILLAGE,
} from './layout';
import EnvoySeals from './EnvoySeals';
import CliffRim from './CliffRim';
import { BACKSTOP_BOX, EDGE_DOOR_BOX, PERMA_FENCE_BOXES, TRAIL_DOOR_BOX } from './gatePlan';
import { textTexture } from '../kit/inscriptionTexture';
import { chapterViewForFrame } from '../../story/castViewFrame';

/** 回松间石阶的石门、北口两个独立出口（左去村界外仙符、右直通黄山步道）的石碑。坐标与 links 同源。 */
const GATE_SONG = gateOf('bujian', 'songjie');
const GATE_TRAIL = gateOf('bujian', 'huangshan');
const GATE_EDGE = gateOf('bujian', 'bujian-edge');

const EARTH = '#8d6b45';
const THATCH = '#c2ae86';
const STONE = '#8e8a82';
const WOOD = '#4a3428';

const ELDER = publicUrl('/portraits/villager/elder-stand.png');
const ASANG = publicUrl('/portraits/asang/asang-stand.png');
const XIAOMAN = publicUrl('/portraits/xiaoman/xiaoman-stand.png');
const ENVOY = publicUrl('/portraits/envoy/envoy-stand.png');

function feet(x, z) {
  return [x, terrainHeight(x, z), z];
}

/** 法印撞上之后，从仙使身前飞到界碑旁。印先飞 0.42 秒，人再跟着出去。 */
function XieKnock({ pose }) {
  const group = useRef();
  const phase = useRef('place');
  const seen = useRef(pose.key);
  const from = useRef([pose.x, pose.z]);
  const wait = useRef(0);
  const fly = useRef(0);

  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    g.position.set(...feet(pose.x, pose.z));
  }, []);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (seen.current !== pose.key) {
      if (seen.current === 'ready' && pose.key === 'block') {
        from.current = [g.position.x, g.position.z];
        phase.current = 'dash';
        fly.current = 0;
      } else if (seen.current === 'block' && pose.key === 'hurt') {
        from.current = [g.position.x, g.position.z];
        phase.current = 'wait';
        wait.current = 0;
        fly.current = 0;
      }
      seen.current = pose.key;
    }
    if (phase.current === 'wait') {
      wait.current += dt;
      if (wait.current >= 0.42) phase.current = 'fly';
      return;
    }
    if (phase.current === 'dash') {
      fly.current = Math.min(1, fly.current + dt / 0.34);
      const k = fly.current;
      const ease = k * (2 - k);
      const x = from.current[0] + (pose.x - from.current[0]) * ease;
      const z = from.current[1] + (pose.z - from.current[1]) * ease;
      g.position.set(x, terrainHeight(x, z), z);
      if (k >= 1) phase.current = 'place';
      return;
    }
    if (phase.current === 'fly') {
      fly.current = Math.min(1, fly.current + dt / 0.62);
      const k = fly.current;
      const ease = k * k * (3 - 2 * k);
      const x = from.current[0] + (pose.x - from.current[0]) * ease;
      const z = from.current[1] + (pose.z - from.current[1]) * ease;
      g.position.set(x, terrainHeight(x, z) + Math.sin(k * Math.PI) * 1.05, z);
      g.rotation.z = Math.sin(k * Math.PI) * 0.42;
      if (k >= 1) {
        phase.current = 'place';
        g.rotation.z = 0;
      }
      return;
    }
    g.position.set(...feet(pose.x, pose.z));
    g.rotation.z = 0;
  });

  return (
    <group ref={group}>
      <Stand url={pose.url} position={[0, 0, 0]} />
    </group>
  );
}

/** 墙、山墙、屋顶共用一套角点，檐口压住墙头，山墙收到屋脊，侧面不留洞。 */
function houseParts(w, d) {
  const hw = w / 2;
  const hd = d / 2;
  const y0 = 0.3;
  const y1 = 1.78;
  const ox = 0.5;
  const oz = 0.45;
  const yR = y1 + (hd + oz) * 0.62;
  const yE = y1 - 0.1;
  const p = (x, y, z) => [x, y, z];
  const walls = [];
  const roof = [];
  const tri = (dst, a, b, c) => dst.push(...a, ...b, ...c);
  const quad = (dst, a, b, c, d0) => {
    tri(dst, a, b, c);
    tri(dst, a, c, d0);
  };
  const f0 = p(-hw, y0, hd);
  const f1 = p(hw, y0, hd);
  const b0 = p(-hw, y0, -hd);
  const b1 = p(hw, y0, -hd);
  const fl = p(-hw, y1, hd);
  const fr = p(hw, y1, hd);
  const bl = p(-hw, y1, -hd);
  const br = p(hw, y1, -hd);
  const rl = p(-hw, yR, 0);
  const rr = p(hw, yR, 0);
  quad(walls, f0, f1, fr, fl);
  quad(walls, b1, b0, bl, br);
  quad(walls, b0, f0, fl, bl);
  quad(walls, f1, b1, br, fr);
  tri(walls, fl, bl, rl);
  tri(walls, fr, rr, br);
  const fel = p(-(hw + ox), yE, hd + oz);
  const fer = p(hw + ox, yE, hd + oz);
  const bel = p(-(hw + ox), yE, -(hd + oz));
  const ber = p(hw + ox, yE, -(hd + oz));
  const rL = p(-(hw + ox), yR, 0);
  const rR = p(hw + ox, yR, 0);
  const up = (v) => [v[0], v[1] + 0.12, v[2]];
  const slab = (e0, e1, ridgeL, ridgeR) => {
    const t0 = up(e0);
    const t1 = up(e1);
    const tL = up(ridgeL);
    const tR = up(ridgeR);
    quad(roof, t0, t1, tR, tL);
    quad(roof, e0, ridgeL, ridgeR, e1);
    quad(roof, e0, e1, t1, t0);
    quad(roof, ridgeL, tL, tR, ridgeR);
    quad(roof, e0, t0, tL, ridgeL);
    quad(roof, e1, ridgeR, tR, t1);
  };
  slab(fel, fer, rL, rR);
  slab(ber, bel, rR, rL);
  const geo = (arr) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    g.computeVertexNormals();
    return g;
  };
  return { walls: geo(walls), roof: geo(roof), hd };
}

const STRAW = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

/** 顺坡挂的干草。根在上面，梢往檐口垂，盖住光板屋顶。 */
function thatchGeo(w, d) {
  const hw = w / 2;
  const hd = d / 2;
  const y1 = 1.78;
  const ox = 0.5;
  const oz = 0.45;
  const yR = y1 + (hd + oz) * 0.62 + 0.14;
  const yE = y1 - 0.1 + 0.14;
  const rnd = mulberry32(Math.round(w * 17 + d * 31));
  const pos = [];
  const col = [];
  const root = new THREE.Color('#a68448');
  const tip = new THREE.Color('#e4d2a4');
  const c = new THREE.Color();
  const slopes = [
    [0, hd + oz],
    [0, -(hd + oz)],
  ];
  for (const [z0, z1] of slopes) {
    const across = (hw + ox) * 2;
    const cols = Math.ceil(across / 0.1);
    const rows = 6;
    for (let row = 0; row < rows; row += 1) {
      for (let i = 0; i < cols; i += 1) {
        const u = (i + rnd() * 0.7) / cols;
        const v = (row + rnd() * 0.55) / rows;
        const x = -(hw + ox) + u * across;
        const z = z0 + (z1 - z0) * v;
        const y = yR + (yE - yR) * v;
        const len = 0.42 + rnd() * 0.28;
        const wide = 0.012 + rnd() * 0.012;
        const droop = 0.05 + rnd() * 0.06;
        const side = (rnd() - 0.5) * 0.05;
        const dir = Math.sign(z1) || 1;
        const x1 = x + side;
        const zTip = z + dir * len;
        const yTip = y + (yE - yR) * (len / Math.abs(z1 - z0)) - droop;
        const shade = 0.72 + rnd() * 0.4;
        c.copy(root).lerp(tip, rnd() * 0.35).multiplyScalar(shade);
        const r0 = c.r;
        const g0 = c.g;
        const b0 = c.b;
        c.copy(tip).multiplyScalar(shade);
        const push = (px, py, pz, r, g, b) => {
          pos.push(px, py, pz);
          col.push(r, g, b);
        };
        push(x - wide, y, z, r0, g0, b0);
        push(x + wide, y, z, r0, g0, b0);
        push(x1, yTip, zTip, c.r, c.g, c.b);
        push(x + wide, y, z, r0, g0, b0);
        push(x - wide, y + 0.01, z, r0, g0, b0);
        push(x1 + side * 0.2, yTip - 0.01, zTip, c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function Well() {
  const { x, z } = VILLAGE.well;
  const y = terrainHeight(x, z);
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.7, 0.78, 0.76, 8]} />
        <meshStandardMaterial color="#7a756c" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.7, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.12, 8]} />
        <meshStandardMaterial color="#1c2428" roughness={0.4} />
      </mesh>
    </group>
  );
}

/** 晒不干的青褐松针。匾是湿的，地上也散着几根。 */
function Rack() {
  const { x, z } = VILLAGE.rack;
  const y = terrainHeight(x, z);
  return (
    <group position={[x, y, z]}>
      <mesh position={[-0.7, 0.7, 0]}>
        <boxGeometry args={[0.08, 1.4, 0.08]} />
        <meshStandardMaterial color="#5c4634" roughness={0.9} />
      </mesh>
      <mesh position={[0.7, 0.7, 0]}>
        <boxGeometry args={[0.08, 1.4, 0.08]} />
        <meshStandardMaterial color="#5c4634" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[1.6, 0.06, 0.06]} />
        <meshStandardMaterial color="#5c4634" roughness={0.9} />
      </mesh>
      <mesh position={[0.15, 0.42, 0.55]}>
        <cylinderGeometry args={[0.46, 0.4, 0.08, 8]} />
        <meshStandardMaterial color="#6b5338" roughness={0.85} />
      </mesh>
      <mesh position={[0.15, 0.48, 0.55]}>
        <cylinderGeometry args={[0.38, 0.38, 0.06, 8]} />
        <meshStandardMaterial color="#3c4a2e" roughness={0.95} />
      </mesh>
      <mesh position={[-0.35, 0.03, 0.85]} rotation={[0, 0.4, 0]}>
        <boxGeometry args={[0.03, 0.012, 0.22]} />
        <meshStandardMaterial color="#3c4a2e" roughness={0.95} />
      </mesh>
      <mesh position={[0.55, 0.03, 0.95]} rotation={[0, -0.6, 0]}>
        <boxGeometry args={[0.03, 0.012, 0.18]} />
        <meshStandardMaterial color="#4a5534" roughness={0.95} />
      </mesh>
      <mesh position={[0.2, 0.03, 1.15]} rotation={[0, 1.1, 0]}>
        <boxGeometry args={[0.03, 0.012, 0.2]} />
        <meshStandardMaterial color="#3c4a2e" roughness={0.95} />
      </mesh>
    </group>
  );
}

function BlankStele() {
  const { x, z } = VILLAGE.stele;
  const y = terrainHeight(x, z);
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.12, 0]} receiveShadow>
        <boxGeometry args={[0.9, 0.24, 0.5]} />
        <meshStandardMaterial color="#6f6b64" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow>
        <boxGeometry args={[0.62, 1.25, 0.2]} />
        <meshStandardMaterial color="#b7b2a8" roughness={0.62} />
      </mesh>
    </group>
  );
}

/** 一段固定竹栏：尺寸与 gatePlan 的碰撞盒完全一致（柱子在盒内、横杆宽等于盒宽）。 */
function FenceSpan({ box }) {
  const posts = [];
  const span = box.hw * 2;
  const n = Math.max(1, Math.round(span / 0.85));
  for (let i = 0; i <= n; i++) posts.push(box.x - box.hw + (span * i) / n);
  const yc = terrainHeight(box.x, box.z);
  return (
    <group>
      {posts.map((x) => (
        <mesh key={x} position={[x, terrainHeight(x, box.z) + 0.6, box.z]} castShadow receiveShadow>
          <boxGeometry args={[0.11, 1.2, 0.11]} />
          <meshStandardMaterial color="#5c4630" roughness={0.9} />
        </mesh>
      ))}
      {[0.42, 0.85].map((h) => (
        <mesh key={h} position={[box.x, yc + h, box.z]} castShadow>
          <boxGeometry args={[span, 0.09, 0.09]} />
          <meshStandardMaterial color="#6a5338" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/** 门楣木匾：固定在门框上方正对村子（+Z 朝南），吊闸升降不影响它，老远看清左右口各叫什么。 */
function GateNameBoard({ text }) {
  const w = 1.62;
  const h = 0.38;
  const mat = useMemo(() => {
    const map = textTexture({ lines: [text], vertical: false, stone: false, bg: '#261a12', fg: '#f0cf85', hi: '#fff2c9', border: 5, aspect: w / h });
    map.needsUpdate = true;
    return new THREE.MeshBasicMaterial({ map, toneMapped: false });
  }, [text]);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh position={[0, 2.18, 0.11]} material={mat}>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
}

/** 车道吊闸：锁着时落在碰撞盒内封路（可见实体），放行后整扇升到 y>2.3 高空不挡人。 */
function LiftGrate({ box, openFn, lampColor, title }) {
  const barRef = useRef();
  const lampRef = useRef();
  const lift = useRef(openFn() ? 2.4 : 0);
  useFrame((_, dt) => {
    const target = openFn() ? 2.4 : 0;
    lift.current += (target - lift.current) * Math.min(1, dt * 6);
    if (barRef.current) barRef.current.position.y = lift.current;
    if (lampRef.current) lampRef.current.material.color.set(openFn() ? '#ffd27a' : lampColor);
  });
  const w = box.hw * 2;
  const y0 = terrainHeight(box.x, box.z);
  const bars = [];
  const count = Math.floor(w / 0.2);
  for (let i = 1; i < count; i++) bars.push(-box.hw + (w * i) / count);
  const postOffset = box.hw + 0.07; // 两根立柱都落在两侧常驻栏盒厚度内，支撑门楣且不侵占车道
  return (
    <group position={[box.x, y0, box.z]}>
      {[-postOffset, postOffset].map((px) => (
        <mesh key={px} position={[px, 1.24, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.12, 2.48, 0.12]} />
          <meshStandardMaterial color="#4b3726" roughness={0.88} />
        </mesh>
      ))}
      <mesh position={[0, 2.44, 0]} castShadow>
        <boxGeometry args={[w + 0.12, 0.12, 0.14]} />
        <meshStandardMaterial color="#4b3726" roughness={0.88} />
      </mesh>
      {title ? <GateNameBoard text={title} /> : null}
      <group ref={barRef}>
        {[0.32, 0.68, 1.02].map((h) => (
          <mesh key={h} position={[0, h, 0]} castShadow>
            <boxGeometry args={[w, 0.075, 0.075]} />
            <meshStandardMaterial color="#7a5f40" roughness={0.88} />
          </mesh>
        ))}
        {bars.map((x) => (
          <mesh key={x} position={[x, 0.67, 0]} castShadow>
            <boxGeometry args={[0.055, 1.12, 0.055]} />
            <meshStandardMaterial color="#5e4932" roughness={0.9} />
          </mesh>
        ))}
      </group>
      <mesh ref={lampRef} position={[0, 2.28, 0]}>
        <boxGeometry args={[0.16, 0.2, 0.16]} />
        <meshBasicMaterial color={lampColor} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** 不见村北口双出口：左去村界外（仙符）、右直通黄山步道，中间分流栏常驻，门后乱石封住深处裂隙。 */
function NorthTwinGates() {
  return (
    <group>
      {PERMA_FENCE_BOXES.map((b, i) => (
        <FenceSpan key={i} box={b} />
      ))}
      <LiftGrate box={EDGE_DOOR_BOX} openFn={canEnterEdge} lampColor="#b85038" title="村外仙符" />
      <LiftGrate box={TRAIL_DOOR_BOX} openFn={canLeaveVillage} lampColor="#b85038" title="黄山步道" />
      {/* 门后乱石与倒木封路（视觉与 BACKSTOP_BOX 对齐），未切图也走不进深山 */}
      <group position={[BACKSTOP_BOX.x, 0, BACKSTOP_BOX.z]}>
        {[-4.6, -3.2, -1.8, -0.4, 1.0, 2.4, 3.8].map((x, i) => (
          <mesh key={i} position={[x, terrainHeight(x, BACKSTOP_BOX.z) + 0.42, (i % 2) * 0.12]} rotation={[0.1 * i, i * 0.7, 0]} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.62 + (i % 3) * 0.14, 0]} />
            <meshStandardMaterial color={i % 2 ? '#5d5a52' : '#6b675e'} roughness={0.95} flatShading />
          </mesh>
        ))}
        <mesh position={[0, terrainHeight(0, BACKSTOP_BOX.z) + 0.55, 0.12]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.14, 0.17, 9.6, 7]} />
          <meshStandardMaterial color="#4b3828" roughness={0.92} />
        </mesh>
      </group>
    </group>
  );
}

const STONE_FOLK = [
  [-24.4, -1.6, 'alley'],
  [1.6, -16, 'slope'],
];

/** 惊惶的石脚村民。砍他们会被弹开，人不会死。 */
function StoneFeet() {
  const swung = useRef(false);
  useFrame(() => {
    const hitting = world.swing > 0 || world.heavy > 0;
    if (!hitting) {
      swung.current = false;
      return;
    }
    if (swung.current) return;
    for (const [x, z, which] of STONE_FOLK) {
      if (which === 'alley' && chapter.calmedAlley) continue;
      if (which === 'slope' && chapter.calmedSlope) continue;
      const dx = world.x - x;
      const dz = world.z - z;
      if (dx * dx + dz * dz > 2.6) continue;
      swung.current = true;
      const len = Math.hypot(dx, dz) || 1;
      bang({ knockX: (dx / len) * 7, knockZ: (dz / len) * 7 });
      combat.hp = Math.max(1, combat.hp - 5);
      break;
    }
  });
  return (
    <group>
      {STONE_FOLK.map(([x, z, which]) => (
        <Stand
          key={which}
          url={publicUrl(which === 'alley' ? '/portraits/stonealley/stonealley-stand.png' : '/portraits/stoneslope/stoneslope-stand.png')}
          position={[x, terrainHeight(x, z), z]}
          height={which === 'slope' ? 1.6 : 1.75}
        />
      ))}
    </group>
  );
}

function People() {
  const [view, setView] = useState(() => chapterView());
  useFrame(({ clock }) => {
    const next = chapterViewForFrame(clock.elapsedTime);
    setView((prev) => {
      if (prev.xiePose?.key === next.xiePose?.key && prev.envoy === next.envoy) return prev;
      return next;
    });
  });
  return (
    <group>
      <DynamicCastStand url={ELDER} poseField="elderPose" />
      <Stand url={ASANG} position={feet(ASANG_STAND.x, ASANG_STAND.z)} />
      <Stand url={XIAOMAN} position={feet(VILLAGE.child.x, VILLAGE.child.z)} height={1.12} />
      <DynamicCastStand url={publicUrl('/portraits/wanning/wanning-stand.png')} poseField="wanPose" />
      <DynamicCastStand url={publicUrl('/portraits/qingwu/qingwu-stand.png')} poseField="qingPose" />
      {view.xiePose ? <XieKnock pose={view.xiePose} /> : null}
      {view.envoy ? <Stand url={ENVOY} position={feet(VILLAGE.envoy.x, VILLAGE.envoy.z)} /> : null}
      {view.envoy ? <EnvoySeals position={feet(VILLAGE.envoy.x, VILLAGE.envoy.z)} /> : null}
    </group>
  );
}

function LaneFolk() {
  const spots = [
    ['/portraits/yardwoman/yardwoman-stand.png', -9.0, -1.3, 1.65],
    ['/portraits/yardchild/yardchild-stand.png', -7.6, -1.1, 1.12],
    ['/portraits/beanwife/beanwife-stand.png', BEAN_WOMAN.x, BEAN_WOMAN.z, 1.5],
    ['/portraits/chairman/chairman-stand.png', 9.2, 4.9, 1.75],
    ['/portraits/sitter/sitter-stand.png', 2.2, 15.2, 1.35],
  ];
  return (
    <group>
      {spots.map(([url, x, z, height]) => (
        <Stand key={`${x},${z}`} url={publicUrl(url)} position={[x, terrainHeight(x, z), z]} height={height} />
      ))}
    </group>
  );
}

const SHRINE_URL = publicUrl('/models/bujian/shrine.glb');
const HOUSE_URL = publicUrl('/models/bujian/house.glb');
const ELDER_HOUSE_URL = publicUrl('/models/bujian/house-elder.glb');
useGLTF.preload(SHRINE_URL, false);
useGLTF.preload(HOUSE_URL, false);
useGLTF.preload(ELDER_HOUSE_URL, false);

function usePaintedModel(url) {
  const gltf = useGLTF(url, false);
  return useMemo(() => {
    const root = gltf.scene.clone(true);
    root.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (!mat) continue;
        mat.metalness = 0;
        mat.roughness = 1;
        mat.vertexColors = true;
      }
    });
    return root;
  }, [gltf]);
}

function HouseMesh({ house }) {
  const url = house.kind === 'elder' ? ELDER_HOUSE_URL : HOUSE_URL;
  const model = usePaintedModel(url);
  const y = terrainHeight(house.x, house.z);
  return <primitive object={model} position={[house.x, y, house.z]} />;
}

function House({ house }) {
  return (
    <Suspense fallback={null}>
      <HouseMesh house={house} />
    </Suspense>
  );
}

/** 祠堂模型。原点在底面中心，转过之后门朝东，对着石桥。 */
function ShrineMesh() {
  const { x, z, rot } = SHRINE;
  const y = terrainHeight(x, z);
  const model = usePaintedModel(SHRINE_URL);
  return <primitive object={model} position={[x, y, z]} rotation={[0, rot || 0, 0]} />;
}

function Shrine() {
  return (
    <Suspense fallback={null}>
      <ShrineMesh />
    </Suspense>
  );
}

const STONE_MAT = new THREE.MeshStandardMaterial({ color: '#8b8780', roughness: 0.96 });
const WOOD_MAT = new THREE.MeshStandardMaterial({ color: '#5c4332', roughness: 0.92 });
const TRAP_MAT = new THREE.MeshStandardMaterial({ color: '#b49462', roughness: 0.95 });
const PINE_MAT = new THREE.MeshStandardMaterial({ color: '#4e5a36', roughness: 0.98 });
const CLOTH_MAT = new THREE.MeshStandardMaterial({ color: '#3f5870', roughness: 0.95 });
const LEAF_MAT = new THREE.MeshStandardMaterial({ color: '#b7b3a6', roughness: 0.98 });

function PineTrays() {
  return (
    <group>
      {PINE_TRAYS.map((t, i) => {
        const y = terrainHeight(t.x, t.z);
        return (
          <group key={i} position={[t.x, y, t.z]} rotation={[0, t.yaw, 0]}>
            {[-0.45, 0.45].map((x) => (
              <mesh key={x} position={[x, 0.4, 0]} material={WOOD_MAT} castShadow>
                <boxGeometry args={[0.07, 0.8, 0.07]} />
              </mesh>
            ))}
            <mesh position={[0, 0.8, 0]} material={WOOD_MAT} castShadow>
              <boxGeometry args={[1.3, 0.06, 0.95]} />
            </mesh>
            <mesh position={[0, 0.85, 0]} material={TRAP_MAT} castShadow>
              <cylinderGeometry args={[0.62, 0.62, 0.05, 12]} />
            </mesh>
            {[-0.22, 0.05, 0.28].map((z, j) => (
              <mesh key={j} position={[0.04 * (j - 1), 0.885, z]} rotation={[0, 0.18 * j, 0]} material={PINE_MAT}>
                <boxGeometry args={[0.78 - j * 0.08, 0.025, 0.16]} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function SewingStall() {
  const { x, z, yaw } = SEWING_STALL;
  const y = terrainHeight(x, z);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      {[-0.65, 0.65].map((lx) => (
        <mesh key={lx} position={[lx, 0.36, 0]} material={WOOD_MAT} castShadow>
          <boxGeometry args={[0.07, 0.72, 0.55]} />
        </mesh>
      ))}
      <mesh position={[0, 0.75, 0]} material={WOOD_MAT} castShadow receiveShadow>
        <boxGeometry args={[1.55, 0.07, 0.68]} />
      </mesh>
      {/* 蓝染旧布、线轴、小鞋筐 */}
      <mesh position={[-0.35, 0.795, 0.05]} rotation={[0, 0.2, 0]} material={CLOTH_MAT}>
        <boxGeometry args={[0.62, 0.025, 0.42]} />
      </mesh>
      {[0.22, 0.38, 0.52].map((lx, i) => (
        <mesh key={i} position={[lx, 0.84, -0.1 + (i % 2) * 0.2]} material={i % 2 ? PINE_MAT : TRAP_MAT} castShadow>
          <cylinderGeometry args={[0.045, 0.05, 0.13, 7]} />
        </mesh>
      ))}
      <mesh position={[0.78, 0.16, 0.12]} material={TRAP_MAT} castShadow>
        <cylinderGeometry args={[0.24, 0.2, 0.24, 10]} />
      </mesh>
      {[-0.08, 0.06].map((lx, i) => (
        <mesh key={i} position={[0.78 + lx, 0.3, 0.14]} rotation={[0, 0.3 * i, 0]} material={LEAF_MAT}>
          <boxGeometry args={[0.16, 0.07, 0.09]} />
        </mesh>
      ))}
      <mesh position={[-0.86, 0.2, 0.3]} material={WOOD_MAT} castShadow>
        <boxGeometry args={[0.34, 0.4, 0.3]} />
      </mesh>
    </group>
  );
}

function ShrineCenser() {
  const y = terrainHeight(CENSER.x, CENSER.z);
  return (
    <group position={[CENSER.x, y, CENSER.z]}>
      {[0, 2.094, 4.189].map((a) => (
        <mesh key={a} position={[Math.cos(a) * 0.2, 0.16, Math.sin(a) * 0.2]} material={STONE_MAT} castShadow>
          <cylinderGeometry args={[0.05, 0.06, 0.32, 6]} />
        </mesh>
      ))}
      <mesh position={[0, 0.4, 0]} material={STONE_MAT} castShadow>
        <cylinderGeometry args={[0.34, 0.25, 0.3, 10]} />
      </mesh>
      <mesh position={[0, 0.56, 0]} material={LEAF_MAT}>
        <cylinderGeometry args={[0.24, 0.24, 0.03, 10]} />
      </mesh>
    </group>
  );
}

function StoneSteps() {
  return (
    <group>
      {STONE_STEPS.map(([x, z, w, h, yaw = 0], i) => (
        <mesh
          key={i}
          position={[x, terrainHeight(x, z) + h / 2 - 0.02, z]}
          rotation={[0, yaw, Math.sin(i * 1.9) * 0.022]}
          material={STONE_MAT}
          receiveShadow
        >
          <boxGeometry args={[w, h, 0.95]} />
        </mesh>
      ))}
    </group>
  );
}

const DUSK_GREEN = ['#5a6844', '#6d7a50', '#7c8660'];

/** 玩家从村外走回不见村后，走近仙使/谢孤鸿一定距离自动触发冲突（远看就能看清两人动画）。 */
function EnvoyReturnWatcher() {
  useFrame(() => {
    const s = peekPlayerState();
    if (s?.pos) noteEnvoyReturnWatch(s.pos.x, s.pos.z);
    else noteEnvoyReturnWatch(world.x, world.z);
  });
  return null;
}

export default function BujianScene() {
  const [west, east] = bridgeEnds();
  return (
    <group>
      <GridGround heightAt={groundHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <CliffRim />
      <Meadow points={getMeadow()} palette={DUSK_GREEN} />
      <Stream points={CREEK} heightAt={groundHeight} step={1.3} color="#6d8580" shallow="#b7c4b4" />
      <StoneBridge deck={BRIDGE} y0={west} y1={east} />
      <NorthTwinGates />
      <EnvoyReturnWatcher />
      {HOUSES.map((house) => (
        <House key={house.id} house={house} />
      ))}
      <Shrine />
      <Well />
      <Rack />
      <BlankStele />
      <MistDrift center={[0, 2]} rx={33} rz={37} yMin={1.1} yMax={2.7} count={11} seed={401} color="#d8d3c6" opacity={0.14} />
      <MistCurtain x={0} z={30.9} y={terrainHeight(0, 30.9) + 0.15} width={11} height={5.4} color="#e6e1d5" opacity={0.42} open={1.5} seed={3} />
      <MistCurtain x={0} z={-33.2} y={terrainHeight(0, -33.2) + 0.15} width={12} height={4.8} color="#ddd9cd" opacity={0.3} open={1.3} seed={7} />
      <PineTrays />
      <SewingStall />
      <ShrineCenser />
      <StoneSteps />
      <FallingLeaves center={[SHRINE.x + 2.2, SHRINE.z]} count={13} radius={5.5} height={2.2} seed={47} />
      <Suspense fallback={null}>
        {EXTRA_BUILDINGS.map((b, i) => (
          <Vendor key={`xb-${i}`} id={b.id} x={b.x} z={b.z} y={terrainHeight(b.x, b.z)} yaw={b.yaw} scale={b.scale} />
        ))}
        {EXTRA_PROPS.map((p, i) => (
          <Vendor key={`xp-${i}`} id={p.id} x={p.x} z={p.z} y={terrainHeight(p.x, p.z)} yaw={p.yaw} scale={p.scale} />
        ))}
      </Suspense>
      <People />
      <LaneFolk />
      <StoneFeet />
      <MapGate {...GATE_SONG} onEnter={returnSong} />
      <MapGate {...GATE_EDGE} onEnter={enterEdge} />
      <MapGate {...GATE_TRAIL} onEnter={leaveVillage} />
    </group>
  );
}
