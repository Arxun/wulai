import * as THREE from 'three';
import { fbm2, ridged2 } from '../../../../lib/math/noise';
import { applyFaceTint, toColor } from '../../../../lib/geometry/vertexColor';

/**
 * 一座实心远峰。有山脊、陡壁和深浅石色，不是一张薄片，也不会露出黑洞。
 */
export function makePeak({
  radius = 18,
  height = 42,
  seed = 1,
  color = '#5a6a74',
  shade = '#2f3c46',
  snow = '#d7e0e6',
} = {}) {
  const g = new THREE.IcosahedronGeometry(1, 4);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n = fbm2(x * 1.7 + seed, z * 1.7, { seed, octaves: 4 });
    const ridge = ridged2(x * 1.3, z * 1.3 + seed * 0.2, { seed: seed + 5, octaves: 4 });
    const up = Math.max(0, y);
    const taper = 0.28 + (1 - up) * 0.72;
    x *= radius * taper * (0.82 + n * 0.28);
    z *= radius * taper * (0.78 + ridge * 0.34);
    y = y * height * 0.52 + height * 0.42;
    y += (ridge - 0.45) * height * 0.08 * up;
    if (y < height * 0.08) y = height * 0.02;
    // 一侧削成陡壁，轮廓不要对称
    if (x > radius * 0.15 && y > height * 0.28) x += radius * 0.08;
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  const p = flat.attributes.position;
  const nrm = flat.attributes.normal;
  const col = new Float32Array(p.count * 3);
  const rock = toColor(color);
  const dark = toColor(shade);
  const top = toColor(snow);
  const tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const slope = 1 - Math.abs(nrm.getY(i));
    const t = Math.min(1, Math.max(0, y / height));
    tmp.copy(dark).lerp(rock, 0.35 + t * 0.45);
    tmp.lerp(dark, slope * 0.35);
    if (t > 0.72) tmp.lerp(top, (t - 0.72) / 0.28 * 0.55);
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
  applyFaceTint(flat, 0.08, seed);
  g.dispose();
  return flat;
}

/**
 * 崖壁的一块石头。正面有起伏和层理，顶缘被风化成不齐的石肩，
 * 上窄下宽，立在崖沿上才不会看出方块的直角。
 */
export function makeCliffFace({ width = 8.5, height = 12, depth = 2.6, seed = 2 } = {}) {
  const g = new THREE.BoxGeometry(width, height, depth, 10, 12, 2);
  const pos = g.attributes.position;
  const halfW = width / 2;
  const halfH = height / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = fbm2(x * 0.45 + seed, y * 0.38, { seed, octaves: 4 });
    const strata = Math.sin(y * 1.7 + n * 2.2);
    const up = Math.min(1, Math.max(0, (y + halfH) / height));
    // 上窄下宽：山肩往上收，左右边线也不直
    const taper = 0.5 + (1 - up) * 0.5 + (n - 0.5) * 0.12;
    // 顶缘按横向位置和噪声咬掉一截，中间高、两边低，带几处缺口
    const bite = up > 0.5
      ? ((Math.abs(x) / halfW) ** 1.5 * halfH * 0.52 + (n - 0.5) * halfH * 0.24) * ((up - 0.5) / 0.5)
      : 0;
    if (z > 0) pos.setZ(i, z + n * 0.55 + strata * 0.12);
    pos.setX(i, x * taper + (n - 0.5) * 0.18);
    pos.setY(i, y - bite);
  }
  g.computeVertexNormals();
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  const p = flat.attributes.position;
  const col = new Float32Array(p.count * 3);
  const rock = toColor('#7a7268');
  const dark = toColor('#4a453e');
  const moss = toColor('#4a5838');
  const tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const n = fbm2(p.getX(i) * 0.5 + seed, y * 0.4, { seed: seed + 2, octaves: 3 });
    tmp.copy(rock).lerp(dark, 0.25 + n * 0.5);
    if (y < -height * 0.28) tmp.lerp(moss, 0.28);
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
  applyFaceTint(flat, 0.07, seed);
  g.dispose();
  return flat;
}

/** 一团云。几块扁球叠在一起，边缘不要齐。 */
export function makeCloudPuff(seed = 1) {
  const rnd = (k) => {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const chunks = [];
  let count = 0;
  for (let i = 0; i < 5; i++) {
    const s = 0.55 + rnd(i) * 0.7;
    const raw = new THREE.IcosahedronGeometry(s, 1);
    const blob = raw.index ? raw.toNonIndexed() : raw;
    if (blob !== raw) raw.dispose();
    blob.translate((rnd(i + 3) - 0.5) * 1.3, (rnd(i + 7) - 0.4) * 0.35, (rnd(i + 11) - 0.5) * 1.1);
    chunks.push(blob);
    count += blob.attributes.position.count;
  }
  const pos = new Float32Array(count * 3);
  let o = 0;
  for (const blob of chunks) {
    pos.set(blob.attributes.position.array, o);
    o += blob.attributes.position.array.length;
    blob.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const col = new Float32Array(count * 3);
  const low = toColor('#c5d0d6');
  const high = toColor('#f4f7f8');
  const tmp = new THREE.Color();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) + 0.4) / 1.3));
    tmp.copy(low).lerp(high, 0.35 + t * 0.65);
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  applyFaceTint(g, 0.05, seed);
  return g;
}
