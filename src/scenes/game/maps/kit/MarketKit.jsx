import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { publicUrl } from '../../../../lib/publicUrl';
import { FxLight } from '../../fx/FxLight';
import { InstancedPack } from './Ch7Scenery';
import { TextAtlasBatch } from './TextAtlasBatch';
import {
  MARKET_COLORS,
  STALL_CLOTHS,
  buildArchGeometry,
  buildBoardwalk,
  buildLanternRope,
  buildLineSupports,
  buildPaperLine,
  buildPlatform,
  buildRectDeck,
  buildRimRail,
  buildStall,
  lanternGeometries,
} from './ch5Market';

/** Polyfork CC0/BY 素材（见 public/models/ch5/CREDITS.md） */
export const VENDOR = {
  scholar: publicUrl('/models/ch5/chinese-scholar-tree.glb'),
  twistedPine: publicUrl('/models/ch5/twisted-pine-on-rock.glb'),
  bambooClump: publicUrl('/models/ch5/bamboo-grove-clump.glb'),
  wineJar: publicUrl('/models/ch5/clay-wine-jar.glb'),
  marketStall: publicUrl('/models/ch5/market-stall.glb'),
  lanternPost: publicUrl('/models/ch5/lantern-post.glb'),
  guardianBeast: publicUrl('/models/ch5/stone-guardian-beast.glb'),
  barrel: publicUrl('/models/ch5/wooden-barrel.glb'),
  bench: publicUrl('/models/ch5/wooden-bench.glb'),
  handCart: publicUrl('/models/ch5/wooden-hand-cart.glb'),
  karstPeak: publicUrl('/models/ch5/karst-limestone-peak.glb'),
  courtyardResidence: publicUrl('/models/ch5/courtyard-residence.glb'),
  wineInn: publicUrl('/models/ch5/wine-inn.glb'),
  drumTower: publicUrl('/models/ch5/market-drum-tower.glb'),
  timberTowerHouse: publicUrl('/models/ch5/timber-tower-house.glb'),
  rammedEarthFarmhouse: publicUrl('/models/ch5/rammed-earth-farmhouse.glb'),
  windlassWell: publicUrl('/models/ch5/windlass-well.glb'),
  ancestralShrine: publicUrl('/models/ch5/ancestral-shrine.glb'),
  weepingWillow: publicUrl('/models/ch5/weeping-willow.glb'),
  jujubeTree: publicUrl('/models/ch5/jujube-tree.glb'),
  mulberryTree: publicUrl('/models/ch5/mulberry-tree.glb'),
  bronzeLampStand: publicUrl('/models/ch5/bronze-lamp-stand.glb'),
  factionBannerPole: publicUrl('/models/ch5/faction-banner-pole.glb'),
  bambooNoticeBoard: publicUrl('/models/ch5/bamboo-notice-board.glb'),
  oxCart: publicUrl('/models/ch5/ox-cart.glb'),
  raisedGranary: publicUrl('/models/ch5/raised-granary.glb'),
  machiyaTownhouse: publicUrl('/models/ch5/machiya-townhouse.glb'),
  openFrontTeahouse: publicUrl('/models/ch5/open-front-teahouse.glb'),
  kuraStorehouse: publicUrl('/models/ch5/kura-storehouse.glb'),
  roofedWell: publicUrl('/models/ch5/roofed-well.glb'),
  andonLantern: publicUrl('/models/ch5/andon-floor-lantern.glb'),
  fireBasket: publicUrl('/models/ch5/kagaribi-fire-basket.glb'),
  kagaribiFireBasket: publicUrl('/models/ch5/kagaribi-fire-basket.glb'),
  buddhistTempleHall: publicUrl('/models/qingshan/buddhist-temple-hall.glb'),
  templeBellTower: publicUrl('/models/qingshan/temple-bell-tower.glb'),
  chinesePavilion: publicUrl('/models/qingshan/chinese-hexagonal-pavilion.glb'),
  stoneLantern: publicUrl('/models/qingshan/stone-lantern.glb'),
  japaneseBlackPine: publicUrl('/models/qingshan/japanese-black-pine.glb'),
  sugiCedar: publicUrl('/models/qingshan/sugi-cedar-tree.glb'),
  chinesePaifang: publicUrl('/models/scenery/chinese-paifang-archway.glb'),
  chinesePagoda: publicUrl('/models/scenery/chinese-octagonal-pagoda.glb'),
  taihuRock: publicUrl('/models/scenery/taihu-scholar-rock.glb'),
  smallShrineHall: publicUrl('/models/scenery/small-shrine-hall.glb'),
  streamWaterWheel: publicUrl('/models/scenery/stream-water-wheel.glb'),
  noboriBanner: publicUrl('/models/ch5/nobori-banner.glb'),
  japaneseMaple: publicUrl('/models/ch5/japanese-maple.glb'),
  cherryTree: publicUrl('/models/ch5/cherry-tree.glb'),
  teahouseBench: publicUrl('/models/ch5/teahouse-bench.glb'),
  tsukubaiBasin: publicUrl('/models/ch5/tsukubai-stone-basin.glb'),

  /* 第六章 · 天都峰（public/models/ch6/CREDITS.md） */
  earthenTempleWall: publicUrl('/models/ch6/earthen-temple-wall.glb'),
  dobeiPlasterWall: publicUrl('/models/ch6/dobei-plaster-wall.glb'),
  chineseGardenWall: publicUrl('/models/ch6/chinese-garden-wall.glb'),
  ishigakiStoneWall: publicUrl('/models/ch6/ishigaki-stone-wall.glb'),
  terraceStoneStair: publicUrl('/models/ch6/terrace-stone-stair.glb'),
  mossyStoneSteps: publicUrl('/models/ch6/mossy-stone-steps.glb'),
  guardianLion: publicUrl('/models/ch6/guardian-lion-statue.glb'),
  cryptWellHead: publicUrl('/models/ch6/crypt-well-head.glb'),
  stoneWell: publicUrl('/models/ch6/stone-well.glb'),
  fieldBarricade: publicUrl('/models/ch6/field-barricade.glb'),
  takegakiBambooFence: publicUrl('/models/ch6/takegaki-bamboo-fence.glb'),
  woodenFenceSection: publicUrl('/models/ch6/wooden-fence-section.glb'),
  stoneFencePanel: publicUrl('/models/ch6/stone-fence-panel.glb'),
  ironTrailLanternPost: publicUrl('/models/ch6/iron-trail-lantern-post.glb'),
  templeMainHall: publicUrl('/models/ch6/temple-main-hall.glb'),
  templeBellPavilion: publicUrl('/models/ch6/temple-bell-pavilion.glb'),
  rockOutcrop: publicUrl('/models/ch6/rock-outcrop.glb'),
  rockSpire: publicUrl('/models/ch6/rock-spire.glb'),
  largeBoulder: publicUrl('/models/ch6/large-boulder.glb'),
  boulderFieldCluster: publicUrl('/models/ch6/boulder-field-cluster.glb'),
  rockCascadeWaterfall: publicUrl('/models/ch6/rock-cascade-waterfall.glb'),
  toweringCloud: publicUrl('/models/ch6/towering-cloud.glb'),
  plumTree: publicUrl('/models/ch6/plum-tree.glb'),
  sculptedPine: publicUrl('/models/ch6/sculpted-pine.glb'),
  windblownLarch: publicUrl('/models/ch6/windblown-larch.glb'),
  woodenTeokeBucket: publicUrl('/models/ch6/wooden-teoke-bucket.glb'),

  /* 第五章建模升级新增（public/models/ch5/CREDITS.md，同批 Polyfork CC BY 4.0） */
  paperUmbrella: publicUrl('/models/ch5/paper-umbrella.glb'),
  soupCauldron: publicUrl('/models/ch5/soup-cauldron.glb'),
  hempSack: publicUrl('/models/ch5/hemp-sack.glb'),
  marketCrate: publicUrl('/models/ch5/market-crate.glb'),
  standingBrazier: publicUrl('/models/ch5/standing-brazier.glb'),
  stoneMoonGate: publicUrl('/models/ch5/stone-moon-gate.glb'),
  paperScroll: publicUrl('/models/ch5/paper-scroll.glb'),
  scrollRack: publicUrl('/models/ch5/scroll-rack.glb'),
};

function disposeGeo(geo) {
  geo?.dispose?.();
}

export function Deck({ points, yAt, stiltDepth = 0, rails = [], railEvery = 4, railH = 0.78, railGaps = [], railTrim = [0, 1], railOpen = null, surface = 0.07, seed = 1, posts = { every: 4, size: 0.16 }, plank = 0.72 }) {
  const gapKey = railGaps.map((g) => `${g.side}:${g.from}:${g.to}`).join(',');
  const trimKey = railTrim.join(',');
  const geometry = useMemo(
    () => buildBoardwalk(points, { yAt, surface, stiltDepth, rails, railEvery, railH, railGaps, railTrim, railOpen, seed, posts, plank }),
    [points, yAt, surface, stiltDepth, rails.join(','), railEvery, railH, gapKey, trimKey, railOpen, seed, posts?.every, posts?.size, plank], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => () => disposeGeo(geometry), [geometry]);
  return <FacetMesh geometry={geometry} roughness={0.94} castShadow={false} />;
}

export function Platform({ x, z, rx, rz, y, seed = 1 }) {
  const geometry = useMemo(() => buildPlatform({ x, z, rx, rz, y, seed }), [x, z, rx, rz, y, seed]);
  useEffect(() => () => disposeGeo(geometry), [geometry]);
  return <FacetMesh geometry={geometry} roughness={0.94} castShadow={false} />;
}

export function RectDeck({ x, z, w, d, y, yaw = 0, seed = 1 }) {
  const geometry = useMemo(() => buildRectDeck({ x, z, w, d, y, yaw, seed }), [x, z, w, d, y, yaw, seed]);
  useEffect(() => () => disposeGeo(geometry), [geometry]);
  return <FacetMesh geometry={geometry} roughness={0.94} castShadow={false} />;
}

export function RimRail({ x, z, rx, rz, y, from = 0, gap = 0.9, posts = 18 }) {
  const geometry = useMemo(() => buildRimRail({ x, z, rx, rz, y, from, gap, posts }), [x, z, rx, rz, y, from, gap, posts]);
  useEffect(() => () => disposeGeo(geometry), [geometry]);
  return <FacetMesh geometry={geometry} roughness={0.94} castShadow={false} />;
}

export function PaperLines({ lines, yAt, seed = 1 }) {
  const geos = useMemo(
    () => lines.map((line, i) => buildPaperLine([line.x1, line.z1], [line.x2, line.z2], yAt, {
      count: line.count ?? 8,
      height: line.height ?? 2.7,
      sag: line.sag ?? 0.5,
      seed: seed + i * 13,
    })),
    [lines, yAt, seed],
  );
  useEffect(() => () => geos.forEach(disposeGeo), [geos]);
  return <>{geos.map((g, i) => <FacetMesh key={i} geometry={g} roughness={0.92} castShadow={false} />)}</>;
}

/* ---------------- 招牌字 ---------------- */
const signCache = new Map();

function boardTexture(lines, {
  bg = '#3b2b20', fg = '#efdfbd', edge = '#8b6b46', vertical = false, sub = '#c2a780', seed = 1,
} = {}) {
  const key = `${lines.join('|')}:${bg}:${fg}:${vertical}:${seed}`;
  const hit = signCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  const pad = 44;
  const lineH = 72;
  const cols = vertical ? lines : 1;
  const rows = vertical ? lines : lines;
  if (vertical) {
    canvas.width = 128 + Math.max(0, lines.length - 1) * 86;
    canvas.height = 640;
  } else {
    canvas.width = 560;
    canvas.height = Math.max(220, lines.length * lineH + pad * 2);
  }
  const g = canvas.getContext('2d');
  // 旧木板底
  g.fillStyle = bg;
  g.fillRect(0, 0, canvas.width, canvas.height);
  // 木纹
  for (let i = 0; i < 16; i++) {
    g.strokeStyle = i % 3 === 0 ? 'rgba(255,235,200,0.055)' : 'rgba(0,0,0,0.12)';
    g.lineWidth = 1 + (i % 3);
    const y = (i + 0.5) * (canvas.height / 16);
    g.beginPath();
    g.moveTo(0, y + Math.sin(i * 1.7) * 4);
    g.bezierCurveTo(canvas.width * 0.3, y + 8, canvas.width * 0.7, y - 8, canvas.width, y + 3);
    g.stroke();
  }
  g.strokeStyle = edge;
  g.lineWidth = 10;
  g.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(30,20,14,0.65)';
  g.strokeRect(22, 22, canvas.width - 44, canvas.height - 44);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (vertical) {
    const fs = 58;
    g.font = `600 ${fs}px "Songti SC", "STSong", "Kaiti SC", "KaiTi", serif`;
    lines.forEach((line, ci) => {
      const cx = canvas.width - 84 - ci * 86;
      const chars = [...line];
      const startY = (canvas.height - chars.length * (fs + 6)) / 2 + fs / 2;
      chars.forEach((ch, i) => {
        g.fillStyle = ch === '…' || ch === '.' ? sub : fg;
        g.fillText(ch, cx, startY + i * (fs + 6));
      });
    });
  } else {
    const fs = lines.length > 5 ? 42 : lines.length > 2 ? 48 : 58;
    g.font = `600 ${fs}px "Songti SC", "STSong", "Kaiti SC", "KaiTi", serif`;
    const step = lines.length > 5 ? 56 : lines.length > 2 ? 68 : 78;
    const startY = canvas.height / 2 - ((lines.length - 1) * step) / 2;
    lines.forEach((line, i) => {
      g.fillStyle = line.startsWith('…') ? sub : fg;
      g.fillText(line, canvas.width / 2, startY + i * step);
    });
  }
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(0, canvas.height - 14, canvas.width, 14);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  signCache.set(key, tex);
  return tex;
}

function SignPlane({ lines, w, h, bg, fg, vertical, sub, seed, ...props }) {
  const tex = useMemo(() => boardTexture(lines, { bg, fg, vertical, sub, seed }), [lines, bg, fg, vertical, sub, seed]);
  return (
    <mesh {...props}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

/**
 * 立在地上的旧木牌（可带两根柱）。不写死高度：传 groundY 或让它取 yAt。
 */
export function SignBoard({
  lines, x, z, groundY, yaw = 0, w = 1.25, h,
  posts = true, vertical = false, bg, fg, sub, seed = 1, lift = 0.72,
}) {
  const hh = h ?? (vertical ? Math.max(1.3, 0.35 + Math.max(...lines.map((l) => [...l].length)) * 0.34) : 0.4 + lines.length * (lines.length > 5 ? 0.2 : 0.25));
  const postH = posts ? hh + lift + 0.16 : 0;
  const boardY = posts ? lift + hh / 2 : hh / 2 + 0.02;
  // 同材质的 2 柱 + 1 底板合并成 1 份木件几何（主 pass 与阴影 pass 各省 draw，保留原投影）
  const woodGeo = useMemo(() => {
    const parts = [];
    if (posts) {
      for (const px of [-w * 0.34, w * 0.34]) {
        const b = new THREE.BoxGeometry(0.12, postH, 0.12).toNonIndexed();
        b.translate(px, postH / 2, -0.06);
        parts.push(b);
      }
    }
    const board = new THREE.BoxGeometry(w + 0.1, hh + 0.1, 0.075).toNonIndexed();
    board.translate(0, boardY, 0);
    parts.push(board);
    const merged = mergeGeometries(parts, false);
    parts.forEach((g) => g.dispose());
    merged.computeBoundingSphere();
    return merged;
  }, [posts, postH, w, hh, boardY]);
  useEffect(() => () => woodGeo.dispose(), [woodGeo]);
  return (
    <group position={[x, groundY, z]} rotation={[0, yaw, 0]}>
      <mesh geometry={woodGeo} castShadow receiveShadow>
        <meshStandardMaterial color={MARKET_COLORS.woodDark} roughness={0.95} />
      </mesh>
      <SignPlane lines={lines} w={w} h={hh} vertical={vertical} bg={bg} fg={fg} sub={sub} seed={seed} position={[0, boardY, 0.044]} />
      <SignPlane lines={lines} w={w} h={hh} vertical={vertical} bg={bg} fg={fg} sub={sub} seed={seed} position={[0, boardY, -0.044]} rotation={[0, Math.PI, 0]} />
    </group>
  );
}

export function ArchGate({ x, z, y, yaw = 0, w = 6.6, h = 3.8, label = '', cloth = '#3e4c59', seed = 1 }) {
  const geometry = useMemo(() => buildArchGeometry({ w, h, cloth, seed }), [w, h, cloth, seed]);
  useEffect(() => () => disposeGeo(geometry), [geometry]);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <FacetMesh geometry={geometry} roughness={0.94} castShadow={false} />
      {label ? (
        <>
          <SignPlane lines={[label]} w={2.2} h={0.52} bg="#2f2319" fg="#ead9b4" seed={seed} position={[0, h - 0.78, 0.145]} />
          <SignPlane lines={[label]} w={2.2} h={0.52} bg="#2f2319" fg="#ead9b4" seed={seed} position={[0, h - 0.78, -0.145]} rotation={[0, Math.PI, 0]} />
        </>
      ) : null}
    </group>
  );
}

/** 红柱灰瓦的牌坊（Polyfork Chinese Paifang Archway），正面 +Z，中间挂一块字牌。 */
export function PaifangGate({ x, z, y, yaw = 0, scale = 0.95, label = '', seed = 1, tint = '#4a2118', ink = '#f6e2a6' }) {
  const off = 0.2 * scale;
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const boardY = y + 4.06 * scale;
  return (
    <group>
      <Vendor id="chinesePaifang" x={x} z={z} y={y} yaw={yaw} scale={scale} />
      {label ? (
        <>
          <SignPlane
            lines={[label]}
            w={1.7 * scale}
            h={0.55 * scale}
            bg={tint}
            fg={ink}
            seed={seed}
            position={[x + sy * off, boardY, z + cy * off]}
            rotation={[0, yaw, 0]}
          />
          <SignPlane
            lines={[label]}
            w={1.7 * scale}
            h={0.55 * scale}
            bg={tint}
            fg={ink}
            seed={seed}
            position={[x - sy * off, boardY, z - cy * off]}
            rotation={[0, yaw + Math.PI, 0]}
          />
        </>
      ) : null}
    </group>
  );
}

/* ---------------- 摊位 ---------------- */
const stallCache = new Map();
function stallGeo(kind, cloth, seed) {
  const key = `${kind}:${cloth}:${seed}`;
  const hit = stallCache.get(key);
  if (hit) return hit;
  const geo = buildStall(kind, cloth, seed);
  stallCache.set(key, geo);
  return geo;
}

const STALL_LABEL = {
  sui: '岁',
  lantern: '灯',
  paper: '信',
  soup: '汤',
  cloth: '布',
};

export function Stall({ kind = 'basic', x, z, y, yaw = 0, cloth, seed = 1, scale = 1, label }) {
  const c = cloth ?? STALL_CLOTHS[(seed + kind.length) % STALL_CLOTHS.length];
  const geometry = useMemo(() => stallGeo(kind, c, seed % 5), [kind, c, seed]);
  const text = label ?? STALL_LABEL[kind];
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]} scale={scale}>
      <FacetMesh geometry={geometry} roughness={0.94} castShadow={false} />
      {text ? (
        <SignPlane
          lines={[text]}
          w={0.5}
          h={0.22}
          bg="#3a2a1e"
          fg="#ecd8ae"
          vertical={false}
          seed={seed}
          position={[0, 1.8, 0.945]}
        />
      ) : null}
    </group>
  );
}

/* ---------------- 灯笼 ---------------- */
export function LanternInstances({ points, color = '#f7b26c', glow = '#c56b2e' }) {
  const refBody = useRef();
  const refCaps = useRef();
  const geo = useMemo(() => lanternGeometries(), []);
  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({
    color, emissive: glow, emissiveIntensity: 0.9, roughness: 0.8, metalness: 0, flatShading: true,
  }), [color, glow]);
  const capMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff', vertexColors: true, roughness: 0.96, metalness: 0, flatShading: true,
  }), []);
  useEffect(() => () => { bodyMat.dispose(); capMat.dispose(); }, [bodyMat, capMat]);
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot ?? (i * 1.7) % Math.PI, 0);
      dummy.scale.setScalar(p.s ?? 1);
      dummy.updateMatrix();
      refBody.current?.setMatrixAt(i, dummy.matrix);
      refCaps.current?.setMatrixAt(i, dummy.matrix);
    }
    if (refBody.current) refBody.current.instanceMatrix.needsUpdate = true;
    if (refCaps.current) refCaps.current.instanceMatrix.needsUpdate = true;
  }, [points]);
  if (!points.length) return null;
  return (
    <>
      <instancedMesh ref={refBody} args={[geo.body, bodyMat, points.length]} castShadow={false} receiveShadow={false} frustumCulled={false} />
      <instancedMesh ref={refCaps} args={[geo.caps, capMat, points.length]} castShadow={false} receiveShadow={false} frustumCulled={false} />
    </>
  );
}

export function lanternPointsForLines(lines, yAt) {
  const out = [];
  for (const line of lines) {
    const dx = line.x2 - line.x1;
    const dz = line.z2 - line.z1;
    const ya = yAt(line.x1, line.z1) + (line.height ?? 3.05);
    const yb = yAt(line.x2, line.z2) + (line.height ?? 3.05);
    const sag = line.sag ?? 0.55;
    const n = line.count ?? 7;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      out.push({
        x: line.x1 + dx * t,
        y: ya + (yb - ya) * t - Math.sin(Math.PI * t) * sag - 0.3,
        z: line.z1 + dz * t,
        s: (line.scale ?? 1) * (0.86 + ((i * 37) % 7) * 0.035),
        rot: (i % 4) * 0.7,
      });
    }
  }
  return out;
}

export function LineSupports({ lines, yAt, size = 0.1, seed = 1 }) {
  const geometry = useMemo(() => buildLineSupports(lines, { yAt, size, seed }), [lines, yAt, size, seed]);
  useEffect(() => () => disposeGeo(geometry), [geometry]);
  return <FacetMesh geometry={geometry} roughness={0.94} castShadow={false} />;
}

export function LanternStrings({ lines, yAt, seed = 1, color, glow }) {
  const ropes = useMemo(
    () => lines.map((line, i) => buildLanternRope([line.x1, line.z1], [line.x2, line.z2], yAt, {
      height: line.height ?? 3.05,
      sag: line.sag ?? 0.55,
      seed: seed + i * 9,
    })),
    [lines, yAt, seed],
  );
  // 40 条同材质绳合并成 1 份几何（40 draw -> 1 draw）；临时分段几何合并后即不在 GPU 使用
  const mergedRopes = useMemo(() => {
    if (!ropes.length) return new THREE.BufferGeometry();
    const m = mergeGeometries(ropes, false);
    m.computeBoundingSphere();
    return m;
  }, [ropes]);
  useEffect(() => () => ropes.forEach(disposeGeo), [ropes]);
  useEffect(() => () => mergedRopes.dispose(), [mergedRopes]);
  const points = useMemo(() => lanternPointsForLines(lines, yAt), [lines, yAt]);
  return (
    <>
      <FacetMesh geometry={mergedRopes} roughness={0.95} castShadow={false} />
      <LanternInstances points={points} color={color} glow={glow} />
    </>
  );
}

/* ---------------- 蒸汽 ---------------- */
export function Steam({ x, y, z, count = 6, rise = 1.5, spread = 0.35, size = 0.17 }) {
  const refs = useRef([]);
  const puffs = useMemo(() => Array.from({ length: count }, (_, i) => ({
    phase: i / count,
    ox: ((i * 73) % 11) / 11 - 0.5,
    oz: ((i * 41) % 7) / 7 - 0.5,
    sp: 0.75 + (i % 3) * 0.16,
  })), [count]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < puffs.length; i++) {
      const mesh = refs.current[i];
      if (!mesh) continue;
      const p = puffs[i];
      const u = (t * 0.42 * p.sp + p.phase) % 1;
      mesh.position.set(x + p.ox * spread * (0.4 + u * 1.6), y + u * rise, z + p.oz * spread * (0.4 + u * 1.4));
      const sc = 0.55 + u * 1.35;
      mesh.scale.setScalar(sc);
      mesh.material.opacity = Math.max(0, 0.15 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u * 0.35));
    }
  });
  return (
    <group>
      {puffs.map((p, i) => (
        <mesh key={i} ref={(n) => { refs.current[i] = n; }}>
          <sphereGeometry args={[size, 6, 4]} />
          <meshBasicMaterial color="#e4ebee" transparent opacity={0.1} depthWrite={false} fog />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- Polyfork 模型 ---------------- */
function VendorRoot({ id, url, noShadow = false }) {
  const gltf = useGLTF(url, false);
  const item = useMemo(() => {
    const root = gltf.scene.clone(true);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const c = box.getCenter(new THREE.Vector3());
    root.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = !noShadow;
      node.receiveShadow = !noShadow;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (node.geometry.getAttribute('color')) mat.vertexColors = true;
        mat.flatShading = true;
        mat.roughness = 0.94;
        mat.metalness = 0;
        mat.needsUpdate = true;
      }
    });
    return { root, off: [-c.x, -box.min.y, -c.z], size: box.getSize(new THREE.Vector3()) };
  }, [gltf, noShadow]);
  return <primitive object={item.root} position={item.off} />;
}

function VendorInner({ id, x, z, y, yaw = 0, scale = 1, noShadow = false }) {
  const url = VENDOR[id];
  if (!url) return null;
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]} scale={scale}>
      <VendorRoot id={id} url={url} noShadow={noShadow} />
    </group>
  );
}

/** 单件摆件内置局部 Suspense：单个 GLB 未载完不挂起外层场景根边界（杜绝整屏黑闪，也不阻塞兄弟合批 GLB 加载）。 */
export function Vendor(props) {
  return (
    <Suspense fallback={null}>
      <VendorInner {...props} />
    </Suspense>
  );
}

/**
 * Polyfork 摆件合批（第七程标准）：按 id|tint 分组成 InstancedMesh，
 * 上百件建筑/杂货/远山摆件只占几十个 draw call，且不修改共享 GLB 材质。
 * items: [{ id, x, z, y?, yaw?, scale?, tint?, rx?, rz?, yOffset? }]
 */
/** 把已被 publicUrl 处理过的绝对路径还原成相对 public 根的路径（供 getTemplate 内部再次 publicUrl）。 */
export function stripPublicBase(url, base = import.meta.env.BASE_URL || '/') {
  const clean = String(url).startsWith(base)
    ? String(url).slice(base.length)
    : String(url).replace(/^\//, '');
  return '/' + clean;
}

const VENDOR_REL = Object.fromEntries(Object.entries(VENDOR).map(([k, url]) => [k, stripPublicBase(url)]));

export function vendorRelativeModels() {
  return VENDOR_REL;
}

export function VendorBatch({ items = [], yAt }) {
  const packed = useMemo(() => {
    return items
      .filter((it) => VENDOR[it.id] && (it.scale ?? 1) !== 0)
      .map((it) => ({
        model: it.id,
        tint: it.tint ?? 1,
        x: it.x,
        y: it.y,
        yOffset: it.yOffset || 0,
        z: it.z,
        yaw: it.yaw || 0,
        rx: it.rx || 0,
        rz: it.rz || 0,
        scale: it.scale ?? 1,
        noShadow: Boolean(it.noShadow),
      }));
  }, [items]);
  if (!packed.length) return null;
  return (
    <Suspense fallback={null}>
      <InstancedPack items={packed} yAt={yAt} models={VENDOR_REL} />
    </Suspense>
  );
}

/**
 * 全街摊位合批：所有摊位棚架/柜台/货品合成 1 个网格，所有摊名小木牌共用 1 张字图集（1 个 mesh）。
 * 原本每摊 2 次 draw call（50 摊上百次）降到固定 2 次。
 * stalls: [{ kind, x, y, z, yaw?, cloth?, seed?, scale?, label? }]
 */
export function StallBatch({ stalls = [] }) {
  const merged = useMemo(() => {
    const parts = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    for (const p of stalls) {
      const kind = p.kind || 'basic';
      const c = p.cloth ?? STALL_CLOTHS[((p.seed || 1) + kind.length) % STALL_CLOTHS.length];
      const base = stallGeo(kind, c, (p.seed || 1) % 5);
      const g = base.index ? base.toNonIndexed() : base.clone();
      for (const key of Object.keys(g.attributes)) {
        if (!['position', 'normal', 'color', 'uv'].includes(key)) g.deleteAttribute(key);
      }
      const sc = p.scale ?? 1;
      q.setFromEuler(e.set(0, p.yaw || 0, 0));
      s.set(sc, sc, sc);
      v.set(p.x, p.y, p.z);
      m.compose(v, q, s);
      g.applyMatrix4(m);
      parts.push(g);
    }
    const out = parts.length ? mergeGeometries(parts, false) : new THREE.BufferGeometry();
    parts.forEach((g) => g.dispose());
    out.computeBoundingSphere();
    return out;
  }, [stalls]);

  useEffect(() => () => merged.dispose(), [merged]);

  const labels = useMemo(() => {
    return stalls
      .map((p) => {
        const kind = p.kind || 'basic';
        const text = p.label ?? (kind === 'basic' ? '杂' : (STALL_LABEL[kind] || ''));
        if (!text) return null;
        const sc = p.scale ?? 1;
        const yaw = p.yaw || 0;
        const lz = 0.945 * sc;
        return {
          text,
          x: p.x + Math.sin(yaw) * lz,
          y: (p.y ?? 0) + 1.8 * sc,
          z: p.z + Math.cos(yaw) * lz,
          yaw,
          w: 0.5 * sc,
          h: 0.22 * sc,
          bg: '#3a2a1e',
          fg: '#ecd8ae',
          edge: '#7d5e3d',
        };
      })
      .filter(Boolean);
  }, [stalls]);

  if (!stalls.length) return null;
  return (
    <group>
      <FacetMesh geometry={merged} roughness={0.94} castShadow={false} />
      <TextAtlasBatch items={labels} />
    </group>
  );
}

export function WarmLights({ points }) {
  return (
    <>
      {points.map((p, i) => (
        <FxLight key={i} position={[p.x, p.y, p.z]} color={p.color ?? '#ff9a52'} intensity={p.intensity ?? 5} distance={p.distance ?? 12} decay={p.decay ?? 2} />
      ))}
    </>
  );
}

export { MARKET_COLORS, STALL_CLOTHS };
