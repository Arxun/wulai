import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeBlobGeometry, makeFlowerGeometry, makeGrassGeometry, makeNeedlePadGeometry, makeRockGeometry } from '../../../../lib/geometry/organic';
import { makeBroadleafGeometry, makeConiferGeometry, makeHuangshanPine } from '../../../../lib/geometry/trees';
import { PROP_SPEC, propMesh } from './props';

/**
 * 地图素材。网格按种类缓存，换图只重新摆点，不重新建模。
 * 树和石头用实例合批；草、花是把一丛丛合并成一个网格。
 * block 是走路时树干 / 兽身的半径，0 表示只装饰、不挡人。
 */
const BLOCK = {
  pine: 0.72,
  ancientPine: 1.12,
  fir: 0.82,
  maple: 0.72,
  conifer: 0.85,
  broadleaf: 0.8,
  rock: 0.55,
  boulder: 1.15,
  snowRock: 0.42,
  lavaRock: 0.46,
  iceRock: 0.42,
  insect: 0,
  beast: 0.34,
  grass: 0,
  flower: 0,
  moss: 0.22,
};

const MESH = {
  pine: () => [
    makeHuangshanPine({ height: 4.4, seed: 5, spread: 2.7 }),
    makeHuangshanPine({ height: 3.5, seed: 6, spread: 2.3 }),
    makeHuangshanPine({ height: 5.0, seed: 7, spread: 3.0 }),
  ],
  ancientPine: () => [
    makeHuangshanPine({ height: 8.4, seed: 21, spread: 5.5 }),
    makeHuangshanPine({ height: 7.0, seed: 22, spread: 4.6 }),
    makeHuangshanPine({ height: 9.2, seed: 23, spread: 6.1 }),
  ],
  fir: () => [
    makeConiferGeometry({ height: 8.6, radius: 1.45, tiers: 6, seed: 31, palette: { base: '#233e2a', tip: '#4d6f45' } }),
    makeConiferGeometry({ height: 7.0, radius: 1.25, tiers: 5, seed: 32, palette: { base: '#27432c', tip: '#52764a' } }),
    makeConiferGeometry({ height: 9.6, radius: 1.58, tiers: 6, seed: 33, palette: { base: '#20392a', tip: '#456944' } }),
  ],
  maple: () => [
    makeBroadleafGeometry({ height: 5.2, seed: 41, palette: ['#7a4a32', '#8a5638', '#6a3d2a'] }),
    makeBroadleafGeometry({ height: 4.4, seed: 42, palette: ['#845038', '#935d3c', '#6f412c'] }),
  ],
  conifer: () => [
    makeConiferGeometry({ height: 7.4, radius: 1.8, tiers: 5, seed: 1 }),
    makeConiferGeometry({ height: 5.8, radius: 1.5, tiers: 5, seed: 2, palette: { base: '#243e28', tip: '#4f7340' } }),
    makeConiferGeometry({ height: 6.6, radius: 1.65, tiers: 6, seed: 3, palette: { base: '#2b4428', tip: '#5e8446' } }),
  ],
  broadleaf: () => [
    makeBroadleafGeometry({ height: 5.6, seed: 11 }),
    makeBroadleafGeometry({ height: 4.5, seed: 12, palette: ['#5e7a38', '#6b8440', '#50682f'] }),
    makeBroadleafGeometry({ height: 6.2, seed: 13, palette: ['#4f6d34', '#627f3e', '#46602e'] }),
  ],
  rock: () => {
    const plain = (g) => {
      const out = g.index ? g.toNonIndexed() : g;
      out.deleteAttribute('uv');
      return out;
    };
    const cluster = [
      makeRockGeometry(33, 0.66, { color: '#77736c', detail: 2 }),
      makeRockGeometry(34, 0.46, { color: '#857f76', detail: 1 }).translate(0.42, 0.02, 0.12),
      makeRockGeometry(35, 0.38, { color: '#6f6b64', detail: 1 }).translate(-0.34, 0.0, -0.2),
    ].map(plain);
    return [
      makeRockGeometry(31, 0.72, { color: '#7c7872', detail: 2 }),
      makeRockGeometry(32, 0.58, { color: '#8a837a', detail: 1 }),
      mergeGeometries(cluster, false),
    ];
  },
  boulder: () => [
    makeRockGeometry(41, 0.8, { color: '#6e6a62', detail: 2 }),
    makeRockGeometry(42, 0.66, { color: '#827b71', detail: 1 }),
    makeRockGeometry(43, 0.74, { color: '#767068', detail: 2 }),
  ],
  snowRock: () => [
    makeRockGeometry(51, 0.7, { color: '#d5dee6', detail: 1 }),
    makeRockGeometry(52, 0.55, { color: '#c5d0d8', detail: 1 }),
  ],
  lavaRock: () => [
    makeRockGeometry(61, 0.7, { color: '#4a342c', detail: 1 }),
    makeRockGeometry(62, 0.55, { color: '#6a3024', detail: 1 }),
  ],
  iceRock: () => [
    makeRockGeometry(71, 0.68, { color: '#c5ddd8', detail: 1 }),
    makeRockGeometry(72, 0.52, { color: '#9ec4c8', detail: 1 }),
  ],
  insect: () => [
    makeBlobGeometry({ radius: 0.08, detail: 0, scale: [1.4, 0.7, 1.1], jitter: 0.12, color: '#d8d4c8', seed: 81 }),
    makeBlobGeometry({ radius: 0.07, detail: 0, scale: [1.1, 0.8, 1.3], jitter: 0.1, color: '#c4b48a', seed: 82 }),
  ],
  beast: () => [
    makeBlobGeometry({ radius: 0.42, detail: 0, scale: [0.7, 0.55, 1.35], jitter: 0.08, color: '#6a5344', seed: 91 }),
    makeBlobGeometry({ radius: 0.36, detail: 0, scale: [0.85, 0.6, 1.15], jitter: 0.1, color: '#8a7048', seed: 92 }),
  ],
  moss: () => [makeNeedlePadGeometry(21, 36, 0.22, { base: '#2f4a28', tip: '#7ea05a' })],
};

const DRAW = {
  pine: { roughness: 0.86, sink: 0.15, scale: 1 },
  conifer: { roughness: 0.86, sink: 0.2, scale: 1 },
  fir: { roughness: 0.86, sink: 0.2, scale: 1 },
  maple: { roughness: 0.88, sink: 0.18, scale: 1 },
  ancientPine: { roughness: 0.86, sink: 0.28, scale: 1 },
  broadleaf: { roughness: 0.88, sink: 0.18, scale: 1 },
  rock: { roughness: 1, sink: 0.25, scale: 0.42 },
  boulder: { roughness: 1, sink: 0.35, scale: 1.35 },
  snowRock: { roughness: 0.96, sink: 0.28, scale: 0.5 },
  lavaRock: { roughness: 0.9, sink: 0.28, scale: 0.5 },
  iceRock: { roughness: 0.55, sink: 0.28, scale: 0.5 },
  insect: { roughness: 0.7, sink: 0.02, scale: 1 },
  beast: { roughness: 0.86, sink: 0.05, scale: 0.85 },
  moss: { roughness: 0.95, sink: 0.02, scale: 1.4 },
};

for (const kind of Object.keys(PROP_SPEC)) {
  const spec = PROP_SPEC[kind];
  BLOCK[kind] = spec.block;
  DRAW[kind] = { roughness: spec.roughness, sink: spec.sink, scale: spec.scale };
  MESH[kind] = () => [propMesh(kind, 1)];
}

const geoCache = new Map();

export function blockRadius(kind) {
  return BLOCK[kind] || 0;
}

export function drawSpec(kind) {
  return DRAW[kind];
}

const SWAY = new Set(['pine', 'ancientPine', 'fir', 'maple', 'conifer', 'broadleaf', 'bamboo', 'bush', 'fern', 'birch']);

/** 树冠、竹子和灌木吃风。石头和倒木不动。 */
export function sways(kind) {
  return SWAY.has(kind);
}

const TUFTS = new Set(['grass', 'flower', 'dryGrass', 'bloodTuft', 'reed', 'leafPile', 'clover']);

export function isTuft(kind) {
  return TUFTS.has(kind);
}

export function hasKind(kind) {
  return TUFTS.has(kind) || Object.prototype.hasOwnProperty.call(MESH, kind);
}

export function meshVariants(kind) {
  let list = geoCache.get(kind);
  if (!list) {
    const build = MESH[kind];
    if (!build) throw new Error(`没有这种网格素材: ${kind}`);
    list = build();
    geoCache.set(kind, list);
  }
  return list;
}

export function tuftGeometry(kind, points) {
  const at = points.map((p) => [p.x, p.y, p.z]);
  if (!at.length) return null;
  if (kind === 'clover') {
    return makeGrassGeometry(at, {
      blades: 7,
      height: 0.16,
      seed: 37,
      palette: ['#5f8a4a', '#6f9a56', '#4d7440', '#7fa862'],
    });
  }
  if (kind === 'flower') {
    return makeFlowerGeometry(at, {
      blades: 7,
      height: 0.46,
      seed: 17,
      palette: ['#5f7a42', '#6f8a4b', '#4c6838', '#7f9655'],
      petals: ['#f0e4c8', '#e4b9c2', '#d5c9ea', '#f2d08a', '#e8c0a0'],
    });
  }
  if (kind === 'dryGrass') {
    return makeGrassGeometry(at, { blades: 7, height: 0.42, seed: 19, palette: ['#a89058', '#8c7844', '#c4a86c'] });
  }
  if (kind === 'bloodTuft') {
    return makeGrassGeometry(at, { blades: 5, height: 0.46, seed: 23, palette: ['#6a2430', '#8a3040', '#4a1824'] });
  }
  if (kind === 'reed') {
    return makeGrassGeometry(at, { blades: 6, height: 1.05, seed: 29, palette: ['#6a7a48', '#8a9a58', '#4e5c34'] });
  }
  if (kind === 'leafPile') {
    return makeGrassGeometry(at, { blades: 9, height: 0.18, seed: 31, palette: ['#8a6844', '#6a4c30', '#a07850'] });
  }
  return makeGrassGeometry(at, { blades: 9, height: 0.52, seed: 13, palette: ['#668044', '#78904e', '#57703c', '#8a9c5e', '#4e6538'] });
}
