import { mulberry32 } from '../../../../lib/math/random';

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
