import { valueNoise2 } from '../../../../lib/math/noise';
import { hash3 } from '../../../../lib/math/random';
import { dressMap } from './dress';
import { meadowPoints } from './place';
import { lin, mixInto } from './paint';
import { smoothstep } from './terrain';

const GRASS = lin('#5a6848');
const ROCKY = lin('#6e6962');
const PATH = lin('#6a6256');
const SOIL = lin('#5c5648');
const CRAG = lin('#5a5854');
const MOSSY = lin('#44523a');
const CLOUDY = lin('#8a9094');

/** 山脊图的撒点和地面色。avoid 由各图自己给。 */
export function ridgeDress(id, { half, heightAt, edgeOver, pathDist, avoid, seed, blockMeadow, pins }) {
  function inWalk(x, z) {
    if (edgeOver(x, z) > -0.8) return 0;
    return Math.max(0, pathDist(x, z) - 2.1);
  }
  function onCliff(x, z) {
    const o = edgeOver(x, z);
    return o > 1.2 && o < 10 && pathDist(x, z) > 7 ? o : 0;
  }
  const dress = dressMap(id, {
    half,
    heightAt,
    clearAt: inWalk,
    avoid,
    pins,
    layers: [
      { kind: 'pine', count: 7, seed: seed + 1, minClear: 2.4, maxSlope: 0.7 },
      { kind: 'fir', count: 10, seed: seed + 2, minClear: 2.2, maxSlope: 0.72 },
      { kind: 'bush', count: 12, seed: seed + 3, minClear: 1.2, maxSlope: 0.8 },
      { kind: 'fern', count: 14, seed: seed + 4, minClear: 0.6, maxSlope: 0.9 },
      { kind: 'rock', count: 22, seed: seed + 5, minClear: 1.1, maxSlope: 0.95 },
      { kind: 'boulder', count: 10, seed: seed + 6, minClear: 1.6, maxSlope: 0.8 },
      { kind: 'moss', count: 10, seed: seed + 7, minClear: 0.5, maxSlope: 0.9 },
      { kind: 'conifer', count: 36, seed: seed + 8, clearAt: onCliff, half: half + 8, edge: 0, maxSlope: 2, minClear: 1 },
    ],
  });

  const meadow = meadowPoints({
    count: 1400,
    seed: seed + 20,
    heightAt,
    pick: (rnd) => [(rnd() * 2 - 1) * (half - 10), (rnd() * 2 - 1) * (half - 10)],
    allow: (x, z) => {
      if (blockMeadow?.(x, z)) return 0;
      const o = edgeOver(x, z);
      if (o > 1.2) return 0;
      return smoothstep(1.5, 3.2, pathDist(x, z));
    },
  });

  function groundPaint(x, z, y, slope, out, offset) {
    const off = pathDist(x, z);
    const over = edgeOver(x, z);
    const n = valueNoise2(x * 0.28 + seed, z * 0.28, seed);
    out[offset] = GRASS[0];
    out[offset + 1] = GRASS[1];
    out[offset + 2] = GRASS[2];
    mixInto(out, offset, ROCKY, Math.min(1, slope * 1.55));
    if (slope > 0.42) mixInto(out, offset, CRAG, (slope - 0.42) * 1.4);
    mixInto(out, offset, SOIL, (1 - smoothstep(2.2, 4.4, off)) * 0.55);
    mixInto(out, offset, PATH, 1 - smoothstep(1.5, 2.8, off + (n - 0.5) * 0.6));
    if (over > -0.4) {
      mixInto(out, offset, CRAG, smoothstep(-0.4, 1.0, over) * 0.85);
      mixInto(out, offset, MOSSY, smoothstep(0.4, 0.85, n) * 0.4 * smoothstep(0, 2, over));
    }
    if (y < 11) mixInto(out, offset, CLOUDY, smoothstep(11, 7, y) * 0.55);
    const shade = 0.9 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.14;
    out[offset] *= shade;
    out[offset + 1] *= shade;
    out[offset + 2] *= shade;
  }

  return { dress, meadow, groundPaint };
}
