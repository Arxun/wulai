import { mulberry32 } from '../../../../lib/math/random';
import { isGamePerfMobile } from '../../config/perf';

function slopeOf(heightAt, x, z) {
  const e = 0.7;
  const h = heightAt(x, z);
  const rise = Math.abs(heightAt(x + e, z) - h) + Math.abs(heightAt(x, z + e) - h);
  return Math.min(1, rise / (e * 1.8));
}

/**
 * 在一张图的范围内撒一层点。
 * `clearAt` 返回离「人要走的地方」的距离，小于 `minClear` 的不放，路和门口留空。
 * `avoid` 是额外的圆（出生点、房子、路口牌子）。
 */
export function placeLayer({
  half,
  heightAt,
  count,
  seed,
  edge = 2.5,
  maxSlope = 0.62,
  minClear = 1.4,
  height = [-40, 80],
  clearAt = () => 99,
  avoid = [],
}) {
  const rnd = mulberry32(seed);
  const out = [];
  const limit = half - edge;
  const triesMax = count * 48;
  for (let t = 0; t < triesMax && out.length < count; t++) {
    const x = (rnd() * 2 - 1) * limit;
    const z = (rnd() * 2 - 1) * limit;
    if (clearAt(x, z) < minClear) continue;
    let skip = false;
    for (let i = 0; i < avoid.length; i++) {
      const a = avoid[i];
      if (Math.hypot(x - a.x, z - a.z) < a.r) {
        skip = true;
        break;
      }
    }
    if (skip) continue;
    const y = heightAt(x, z);
    if (y < height[0] || y > height[1]) continue;
    if (slopeOf(heightAt, x, z) > maxSlope) continue;
    out.push({
      x,
      y,
      z,
      rot: rnd() * Math.PI * 2,
      s: 0.82 + rnd() * 0.4,
      v: Math.floor(rnd() * 3),
    });
  }
  return out;
}

/** 沿 Z 轴的一条路。路心距离是 0，越往两侧越大。 */
export function ribbonClear(x, halfX) {
  return Math.max(0, Math.abs(x) - halfX);
}

/** 一丛草占几个数，见 meadowPoints。 */
export const MEADOW_STRIDE = 5;

/**
 * 撒成片的草丛，给 kit/Meadow.jsx 画。`pick(rnd)` 给一个候选点 [x, z]，`allow(x, z)` 返回 0..1 的留下概率
 * （路面、水里、热点上返回 0）。坡太陡的不长。手机上数量自动减半多一点。
 * 返回 Float32Array，每丛 5 个数：x, y, z, 大小, 0..1 的随机数（朝向和颜色用）。
 */
export function meadowPoints({ count, seed, pick, allow, heightAt, maxRise = 0.42 }) {
  const want = Math.round(count * (isGamePerfMobile() ? 0.45 : 1));
  const rnd = mulberry32(seed);
  const out = new Float32Array(want * MEADOW_STRIDE);
  let n = 0;
  for (let t = 0; t < want * 10 && n < want; t++) {
    const p = pick(rnd);
    const keep = rnd();
    const size = rnd();
    const tone = rnd();
    if (allow(p[0], p[1]) <= keep) continue;
    const y = heightAt(p[0], p[1]);
    if (Math.abs(heightAt(p[0] + 0.6, p[1]) - y) + Math.abs(heightAt(p[0], p[1] + 0.6) - y) > maxRise) continue;
    const o = n * MEADOW_STRIDE;
    out[o] = p[0];
    out[o + 1] = y;
    out[o + 2] = p[1];
    out[o + 3] = 0.75 + size * 0.7;
    out[o + 4] = tone;
    n++;
  }
  return out.subarray(0, n * MEADOW_STRIDE);
}
