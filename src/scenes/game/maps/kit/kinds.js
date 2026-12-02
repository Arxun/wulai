import { makeBlobGeometry, makeGrassGeometry, makeNeedlePadGeometry, makeRockGeometry } from '../../../../lib/geometry/organic';
import { makeBroadleafGeometry, makeConiferGeometry, makeHuangshanPine } from '../../../../lib/geometry/trees';
import { PROP_SPEC, propMesh } from './props';

/**
 * 地图素材。网格按种类缓存，换图只重新摆点，不重新建模。
 * 树和石头用实例合批；草、花是把一丛丛合并成一个网格。
 * block 是走路时树干 / 兽身的半径，0 表示只装饰、不挡人。
 */
const BLOCK = {
  pine: 0.72,
  conifer: 0.85,
  broadleaf: 0.8,
  rock: 0.38,
  boulder: 1.05,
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
    makeHuangshanPine({ height: 4.2, seed: 5, spread: 2.6 }),
    makeHuangshanPine({ height: 3.4, seed: 6, spread: 2.2 }),
  ],
  conifer: () => [
    makeConiferGeometry({ height: 7.2, radius: 1.7, tiers: 4, seed: 1 }),
    makeConiferGeometry({ height: 5.6, radius: 1.45, tiers: 4, seed: 2, palette: { base: '#243e28', tip: '#4f7340' } }),
  ],
  broadleaf: () => [
    makeBroadleafGeometry({ height: 5.4, seed: 11 }),
    makeBroadleafGeometry({ height: 4.4, seed: 12, palette: ['#5e7a38', '#6b8440', '#50682f'] }),
  ],
  rock: () => [
    makeRockGeometry(31, 0.72, { color: '#7c7872', detail: 1 }),
    makeRockGeometry(32, 0.58, { color: '#8a837a', detail: 1 }),
  ],
  boulder: () => [
    makeRockGeometry(41, 0.8, { color: '#6e6a62', detail: 1 }),
    makeRockGeometry(42, 0.66, { color: '#827b71', detail: 1 }),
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

const TUFTS = new Set(['grass', 'flower', 'dryGrass', 'bloodTuft', 'reed', 'leafPile']);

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
  if (kind === 'flower') {
    return makeGrassGeometry(at, {
      blades: 4,
      height: 0.42,
      seed: 17,
      palette: ['#d2b0b4', '#e6d2a4', '#c9c4dc', '#8aaa6a'],
    });
  }
  if (kind === 'dryGrass') {
    return makeGrassGeometry(at, { blades: 5, height: 0.38, seed: 19, palette: ['#a89058', '#8c7844', '#c4a86c'] });
  }
  if (kind === 'bloodTuft') {
    return makeGrassGeometry(at, { blades: 5, height: 0.46, seed: 23, palette: ['#6a2430', '#8a3040', '#4a1824'] });
  }
  if (kind === 'reed') {
    return makeGrassGeometry(at, { blades: 6, height: 1.05, seed: 29, palette: ['#6a7a48', '#8a9a58', '#4e5c34'] });
  }
  if (kind === 'leafPile') {
    return makeGrassGeometry(at, { blades: 6, height: 0.16, seed: 31, palette: ['#8a6844', '#6a4c30', '#a07850'] });
  }
  return makeGrassGeometry(at, { blades: 5, height: 0.46, seed: 13, palette: ['#6d8348', '#7e8c52', '#5c7340', '#8a9160'] });
}
