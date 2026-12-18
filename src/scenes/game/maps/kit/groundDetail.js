import * as THREE from 'three';

/**
 * 地面的近看细节：一张能平铺的「土 + 碎石」贴图，外加同一份起伏算出来的法线。
 * 顶点色管大色块（草、路、溪床），这张图只管一米以内的颗粒，两者相乘。
 * 所有图共用一份，建一次留到关游戏。
 * 手机上边长减半，并且不出法线图（少一次采样和一组导数）。
 */
/** 一张贴图铺多少米见方。 */
export const DETAIL_TILE = 5;

/** 石子按这么多格摆，一格大约三十厘米，一格最多一颗。 */
const CELLS = 16;
let cached = null;

function lattice(n, seed) {
  const a = new Float32Array(n * n);
  let k = seed >>> 0;
  for (let i = 0; i < a.length; i++) {
    k = (k * 1664525 + 1013904223) >>> 0;
    a[i] = k / 4294967296;
  }
  return a;
}

/** 周期为 n 的值噪声，u、v 以格为单位。左右上下接得上。 */
function tile(lat, n, u, v) {
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const fx = u - x0;
  const fy = v - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const i0 = ((x0 % n) + n) % n;
  const j0 = ((y0 % n) + n) % n;
  const i1 = (i0 + 1) % n;
  const j1 = (j0 + 1) % n;
  const a = lat[j0 * n + i0];
  const b = lat[j0 * n + i1];
  const c = lat[j1 * n + i0];
  const d = lat[j1 * n + i1];
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/**
 * 返回 { height, tone, lift }：起伏（0..1 左右）、明暗（0..1，乘到顶点色上）、
 * 以及把平均亮度提回 1 要乘的数。石子一颗颗画进去，只扫它自己占的那几十个像素。
 */
export function buildDetail(size) {
  const l8 = lattice(8, 11);
  const l16 = lattice(16, 23);
  const l32 = lattice(32, 37);
  const l64 = lattice(64, 51);
  const pick = lattice(CELLS, 73);
  const jx = lattice(CELLS, 91);
  const jz = lattice(CELLS, 97);
  const height = new Float32Array(size * size);
  const tone = new Float32Array(size * size);
  const dome = new Float32Array(size * size);
  const tint = new Float32Array(size * size);
  const rim = new Float32Array(size * size);
  const px = size / CELLS;
  for (let cj = 0; cj < CELLS; cj++) {
    for (let ci = 0; ci < CELLS; ci++) {
      const c = cj * CELLS + ci;
      // 石子成片地有、成片地没有，不是匀匀地铺满
      if (pick[c] > 0.3 || tile(l8, 8, ((ci + 0.5) / CELLS) * 8, ((cj + 0.5) / CELLS) * 8) < 0.46) continue;
      const r = (0.1 + pick[c] * 0.95) * px;
      // 边上带三四个棱，是碎石不是鹅卵石
      const lobes = 3 + Math.floor(jz[c] * 3);
      const turn = jx[c] * 6.283;
      // 石子压扁一点，朝向跟着格子变，不是一颗颗正圆
      const squash = 0.7 + jx[c] * 0.5;
      const cx = (ci + 0.3 + jx[c] * 0.4) * px;
      const cy = (cj + 0.3 + jz[c] * 0.4) * px;
      const reach = Math.ceil((r * 1.4) / Math.min(squash, 1 / squash));
      for (let y = Math.floor(cy - reach); y <= cy + reach; y++) {
        const row = (((y % size) + size) % size) * size;
        for (let x = Math.floor(cx - reach); x <= cx + reach; x++) {
          const ox = (x - cx) * squash;
          const oy = (y - cy) / squash;
          const d = (Math.hypot(ox, oy) / r) * (1 + 0.16 * Math.sin(lobes * Math.atan2(oy, ox) + turn));
          if (d >= 1.4) continue;
          const k = row + (((x % size) + size) % size);
          if (d < 1) {
            // 顶上是平的，只有边沿往下收
            const up = Math.min(1, Math.sqrt(1 - d * d) * 1.5);
            if (up > dome[k]) {
              dome[k] = up;
              tint[k] = jz[c];
            }
          } else {
            rim[k] = Math.max(rim[k], 1 - (d - 1) / 0.4);
          }
        }
      }
    }
  }
  let sum = 0;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const soil = tile(l8, 8, u * 8, v * 8) * 0.5 + tile(l16, 16, u * 16, v * 16) * 0.3 + tile(l32, 32, u * 32, v * 32) * 0.2;
      const grain = tile(l64, 64, u * 64, v * 64);
      const k = y * size + x;
      const up = dome[k];
      height[k] = soil * 0.5 + grain * 0.16 + up * 0.5;
      // 土：大块的深浅 + 细颗粒，偶尔一点浅色的碎屑；石子比湿土浅一点，各有各的灰
      const fleck = grain > 0.8 ? (grain - 0.8) * 0.9 : 0;
      const t = up > 0 ? 0.66 + up * 0.08 + tint[k] * 0.2 + grain * 0.06 : 0.5 + soil * 0.42 + grain * 0.12 + fleck - rim[k] * 0.16;
      tone[k] = t < 1 ? t : 1;
      sum += tone[k];
    }
  }
  return { height, tone, lift: (size * size) / sum };
}

function texture(data, size) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function fill(detail, size, rgb, nrm) {
  const { height, tone, lift } = buildDetail(size);
  for (let k = 0; k < size * size; k++) {
    const t = tone[k] * 255;
    rgb[k * 4] = t;
    rgb[k * 4 + 1] = t;
    rgb[k * 4 + 2] = t;
  }
  detail.map.needsUpdate = true;
  if (nrm) {
    const pull = 2.4;
    for (let y = 0; y < size; y++) {
      const yu = ((y + size - 1) % size) * size;
      const yd = ((y + 1) % size) * size;
      for (let x = 0; x < size; x++) {
        const xl = (x + size - 1) % size;
        const xr = (x + 1) % size;
        const nx = (height[y * size + xl] - height[y * size + xr]) * pull;
        const ny = (height[yu + x] - height[yd + x]) * pull;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        const k = (y * size + x) * 4;
        nrm[k] = (nx * inv * 0.5 + 0.5) * 255;
        nrm[k + 1] = (ny * inv * 0.5 + 0.5) * 255;
        nrm[k + 2] = (inv * 0.5 + 0.5) * 255;
      }
    }
    detail.normalMap.needsUpdate = true;
  }
  detail.lift = lift;
  detail.ready = true;
  detail.waiting.forEach((fn) => fn(detail));
  detail.waiting.clear();
}

/**
 * `map` 存的是线性的明暗倍数（不是颜色），`lift` 乘到材质底色上，整片地的平均亮度不变。
 * 贴图先给一张全平的（倍数 1、法线朝上），进图不等它；画面空下来再把颗粒算出来填进同一张贴图，
 * 着色器不用重编。`whenReady(fn)` 在填好之后叫一声（已经填好就立刻叫），返回取消用的函数。
 * @returns {{ map: THREE.Texture, normalMap: THREE.Texture | null, lift: number, ready: boolean, whenReady: (fn: Function) => Function }}
 */
export function groundDetail(mobile) {
  if (cached) return cached;
  const size = mobile ? 128 : 256;
  const rgb = new Uint8Array(size * size * 4).fill(255);
  let nrm = null;
  if (!mobile) {
    nrm = new Uint8Array(size * size * 4).fill(255);
    for (let k = 0; k < nrm.length; k += 4) {
      nrm[k] = 128;
      nrm[k + 1] = 128;
    }
  }
  const detail = {
    map: texture(rgb, size),
    normalMap: nrm ? texture(nrm, size) : null,
    lift: 1,
    ready: false,
    waiting: new Set(),
    whenReady(fn) {
      if (detail.ready) {
        fn(detail);
        return () => {};
      }
      detail.waiting.add(fn);
      return () => detail.waiting.delete(fn);
    },
  };
  cached = detail;
  const run = () => fill(detail, size, rgb, nrm);
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 300);
  return detail;
}
