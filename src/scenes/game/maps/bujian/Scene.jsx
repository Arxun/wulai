import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '../../../../lib/math/random';
import { publicUrl } from '../../../../lib/publicUrl';
import Stand from '../../story/Stand';
import { chapter, chapterView, enterEdge, leaveVillage, returnSong } from '../../story/chapter1';
import { bang, combat, world } from '../../stores/combatStore';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import StoneBridge from '../kit/StoneBridge';
import Stream from '../kit/Stream';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { getMeadow, groundPaint } from './dress';
import { BRIDGE, CREEK, GRID_X, GRID_Z, bridgeEnds, groundHeight, terrainHeight } from './heightfield';
import { HOUSES, SHRINE, VILLAGE } from './layout';
import EnvoySeals from './EnvoySeals';

/** 回松间石阶的石门、上黄山步道的石碑。位置跟剧情热点共用一份坐标。 */
const GATE_SONG = gateOf('bujian', 'songjie');
const GATE_TRAIL = gateOf('bujian', 'huangshan');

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
      if (seen.current === 'block' && pose.key === 'hurt') {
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

function House({ id, x, z, w, d }) {
  const y = terrainHeight(x, z);
  const { walls, roof, hd } = useMemo(() => houseParts(w, d), [w, d]);
  const thatch = useMemo(() => thatchGeo(w, d), [w, d]);
  const doorZ = hd + 0.03;
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.15, 0]} receiveShadow>
        <boxGeometry args={[w + 0.28, 0.3, d + 0.28]} />
        <meshStandardMaterial color={STONE} roughness={0.94} />
      </mesh>
      <mesh geometry={walls} castShadow receiveShadow>
        <meshStandardMaterial color={EARTH} roughness={0.94} side={2} />
      </mesh>
      <mesh geometry={roof} castShadow receiveShadow>
        <meshStandardMaterial color={THATCH} roughness={0.92} side={2} />
      </mesh>
      <mesh geometry={thatch} material={STRAW} frustumCulled={false} />
      <mesh position={[-w * 0.28, 1.15, doorZ]}>
        <boxGeometry args={[0.5, 0.38, 0.05]} />
        <meshStandardMaterial color="#e6d7b0" roughness={0.7} emissive="#8a6a3a" emissiveIntensity={0.18} />
      </mesh>
      <mesh position={[0, 0.92, doorZ]} castShadow>
        <boxGeometry args={[0.72, 1.16, 0.06]} />
        <meshStandardMaterial color="#3a2a22" roughness={0.84} />
      </mesh>
      <mesh position={[0, 0.08, doorZ + 0.28]} receiveShadow>
        <boxGeometry args={[1.1, 0.08, 0.42]} />
        <meshStandardMaterial color="#6e6a62" roughness={0.9} />
      </mesh>
      {id === 'elder' ? (
        <group position={[w * 0.22, 1.35, doorZ + 0.08]}>
          <mesh position={[-0.08, 0, 0]}><boxGeometry args={[0.04, 0.08, 0.03]} /><meshStandardMaterial color="#2a241e" /></mesh>
          <mesh position={[0.08, 0, 0]}><boxGeometry args={[0.04, 0.08, 0.03]} /><meshStandardMaterial color="#2a241e" /></mesh>
        </group>
      ) : null}
      {id === 'west' ? (
        <group position={[w * 0.15, 0, doorZ + 1.15]}>
          <mesh position={[0, 0.42, 0]} castShadow>
            <boxGeometry args={[0.9, 0.06, 0.5]} />
            <meshStandardMaterial color="#6b4e34" roughness={0.86} />
          </mesh>
          {[[-0.36, -0.18], [0.36, -0.18], [-0.36, 0.18], [0.36, 0.18]].map(([lx, lz]) => (
            <mesh key={`${lx},${lz}`} position={[lx, 0.2, lz]}>
              <boxGeometry args={[0.05, 0.4, 0.05]} />
              <meshStandardMaterial color={WOOD} roughness={0.88} />
            </mesh>
          ))}
          <mesh position={[0.55, 0.16, 0.15]}>
            <cylinderGeometry args={[0.22, 0.2, 0.18, 8]} />
            <meshStandardMaterial color="#8a7354" roughness={0.9} />
          </mesh>
          <mesh position={[-0.7, 0.7, 0]} rotation={[0.1, 0, 0]}>
            <boxGeometry args={[0.35, 0.5, 0.02]} />
            <meshStandardMaterial color="#3d5c78" roughness={0.8} />
          </mesh>
        </group>
      ) : null}
    </group>
  );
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

/** 北口出山口的竹栏，横满整条豁口，两头插进两边的土坎。仙使那场过了才撤。 */
function NorthFence() {
  const [open, setOpen] = useState(() => chapter.beat === 'envoy');
  useFrame(() => {
    const next = chapter.beat === 'envoy';
    setOpen((prev) => (prev === next ? prev : next));
  });
  if (open) return null;
  const z = -29.2;
  const y = terrainHeight(0, z);
  const posts = [];
  for (let x = -5.2; x <= 5.2; x += 1.3) posts.push(x);
  return (
    <group position={[0, y, z]}>
      {posts.map((x) => (
        <mesh key={x} position={[x, terrainHeight(x, z) - y + 0.55, 0]} castShadow>
          <boxGeometry args={[0.1, 1.15, 0.1]} />
          <meshStandardMaterial color="#5c4630" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[10.6, 0.1, 0.1]} />
        <meshStandardMaterial color="#6a5338" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.82, 0]} castShadow>
        <boxGeometry args={[10.6, 0.08, 0.08]} />
        <meshStandardMaterial color="#6a5338" roughness={0.9} />
      </mesh>
    </group>
  );
}

const STONE_FOLK = [
  [-9.0, -5.2, 'alley'],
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

function UpTrail() {
  const [open, setOpen] = useState(() => chapter.beat === 'envoy');
  useFrame(() => {
    const next = chapter.beat === 'envoy';
    setOpen((prev) => (prev === next ? prev : next));
  });
  if (!open) return null;
  return (
    <MapGate
      {...GATE_TRAIL}
      label={chapter.seals >= 3 ? '黄山步道' : '村界外'}
      onEnter={() => (chapter.seals >= 3 ? leaveVillage() : enterEdge())}
    />
  );
}

function People() {
  const [view, setView] = useState(() => chapterView());
  useFrame(() => {
    const next = chapterView();
    setView((prev) => {
      if (
        prev.wanPose?.key === next.wanPose?.key
        && prev.qingPose?.key === next.qingPose?.key
        && prev.xiePose?.key === next.xiePose?.key
        && prev.envoy === next.envoy
      ) return prev;
      return next;
    });
  });
  return (
    <group>
      <Stand url={ELDER} position={feet(VILLAGE.elder.x, VILLAGE.elder.z)} />
      <Stand url={ASANG} position={feet(VILLAGE.yard.x, VILLAGE.yard.z)} />
      <Stand url={XIAOMAN} position={feet(VILLAGE.child.x, VILLAGE.child.z)} height={1.12} />
      {view.wanPose ? <Stand url={view.wanPose.url} position={feet(view.wanPose.x, view.wanPose.z)} /> : null}
      {view.qingPose ? <Stand url={view.qingPose.url} position={feet(view.qingPose.x, view.qingPose.z)} /> : null}
      {view.xiePose ? <XieKnock pose={view.xiePose} /> : null}
      {view.envoy ? <Stand url={ENVOY} position={feet(VILLAGE.envoy.x, VILLAGE.envoy.z)} /> : null}
      {view.envoy ? <EnvoySeals position={feet(VILLAGE.envoy.x, VILLAGE.envoy.z)} /> : null}
    </group>
  );
}

function LaneFolk() {
  const spots = [
    ['/portraits/yardwoman/yardwoman-stand.png', -7.6, -4.6, 1.65],
    ['/portraits/yardchild/yardchild-stand.png', -4.0, -3.6, 1.12],
    ['/portraits/beanwife/beanwife-stand.png', -3.4, 6.2, 1.5],
    ['/portraits/chairman/chairman-stand.png', 7.4, 1.6, 1.75],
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
useGLTF.preload(SHRINE_URL, false);

/** 概念图经 TripoSR 生成、Blender 减面后的祠堂。原点在底面中心，门朝 +Z。 */
function ShrineMesh() {
  const { x, z } = SHRINE;
  const y = terrainHeight(x, z);
  const gltf = useGLTF(SHRINE_URL, false);
  const model = useMemo(() => {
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
      }
    });
    return root;
  }, [gltf]);
  return <primitive object={model} position={[x, y, z]} />;
}

function Shrine() {
  return (
    <Suspense fallback={null}>
      <ShrineMesh />
    </Suspense>
  );
}

const DUSK_GREEN = ['#5a6844', '#6d7a50', '#7c8660'];

export default function BujianScene() {
  const [west, east] = bridgeEnds();
  return (
    <group>
      <GridGround heightAt={groundHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <Meadow points={getMeadow()} palette={DUSK_GREEN} />
      <Stream points={CREEK} heightAt={groundHeight} step={1.3} color="#6d8580" shallow="#b7c4b4" />
      <StoneBridge deck={BRIDGE} y0={west} y1={east} />
      <NorthFence />
      {HOUSES.map((house) => (
        <House key={house.id} {...house} />
      ))}
      <Shrine />
      <Well />
      <Rack />
      <BlankStele />
      <People />
      <LaneFolk />
      <StoneFeet />
      <MapGate {...GATE_SONG} onEnter={returnSong} />
      <UpTrail />
    </group>
  );
}
