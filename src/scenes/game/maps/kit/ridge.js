import { valueNoise2 } from '../../../../lib/math/noise';
import { smoothstep } from './terrain';

/**
 * 山脊地形的公用算法。路走在脊上，不是谷底。
 * 一侧落到云海，另一侧抬成峭壁。不认识任何一张图。
 */

export function fadeEnds(z, half, inner = 10) {
  const t = Math.min(1, Math.abs(z) / Math.max(1, half - inner));
  return Math.cos(t * Math.PI * 0.5);
}

/** 南北向的山脊中心线。两头收到 0，牌子可以立在路口正中。 */
export function makePathX({ half, amp = 5.4, freq = 0.036, phase = 0.35, drift = 2.8 }) {
  return (z) => {
    const env = fadeEnds(z, half);
    return (Math.sin(z * freq + phase) * amp + Math.sin(z * freq * 2.1 + 1.15) * amp * 0.26 + drift * (-z / half)) * env;
  };
}

export function spineHeight(z, { south, rise }) {
  return south + (-z) * rise;
}

/** 脊顶：路略凹一点，两侧仍是脊，不是沟。 */
export function ridgeTop(pathX, x, z, spine, seed) {
  const d = Math.abs(x - pathX(z));
  const n = valueNoise2(x * 0.07 + seed, z * 0.07, seed) - 0.5;
  let h = spine + n * 0.26 * smoothstep(1.5, 5.2, d);
  const road = 1 - smoothstep(1.25, 3.6, d);
  if (road > 0) h -= 0.09 * road;
  return h;
}

/** 左侧过了崖沿就落到云海里。signed = x - pathX，负值在左。 */
export function dropToCloud(signed, lip = 6.4, depth = 15) {
  if (signed >= -lip) return 0;
  const t = -signed - lip;
  return -depth * smoothstep(0, 3.4, t) - Math.max(0, t - 3.4) * 0.08;
}

/** 右侧过了肩就抬成峭壁。高度封顶，免得又围成一圈山。 */
export function riseCliff(signed, x, z, lip = 8.4, seed = 5) {
  if (signed <= 3.4) return 0;
  if (signed <= lip) return (signed - 3.4) * 0.08;
  const over = Math.min(signed - lip, 8);
  const rough = 0.82 + valueNoise2(x * 0.11, z * 0.09, seed) * 0.28;
  return (1.4 + over * 2.4) * rough;
}

/** 台沿以外落到云海。r 是离台心的距离。 */
export function dropOffPad(r, inner, outer, depth = 16) {
  if (r <= inner) return 0;
  const t = r - inner;
  const span = Math.max(0.8, outer - inner);
  return -depth * smoothstep(0, span, t) - Math.max(0, t - span) * 0.05;
}

export function cliffCap(over, x, z, seed = 5) {
  if (over <= 0) return 0;
  const t = Math.min(over, 20);
  const rough = 0.78 + valueNoise2(x * 0.08, z * 0.08, seed) * 0.4;
  return (t * 0.9 + t * t * 0.012) * rough;
}
