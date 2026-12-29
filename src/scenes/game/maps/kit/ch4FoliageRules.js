import * as THREE from 'three';
import { routeSdf } from './ch5Network';

/**
 * 第四章山脊植被纯规则（Node 安全，不依赖 DOM/WebGL）：
 * 1) 风阵草数组契约：每组固定 4 个浮点 [x, y, z, scale]，由 placements.js 写入、WindGrassField 消费。
 *    （曾因 placements 写 4 个而 WindGrassField 按 5 个读，导致把地形高度/坐标 z 误当缩放，放大出几十米长黑色草叶。）
 * 2) WindGrassField 材质颜色契约：颜色来自 setColorAt 的 instanceColor，几何体本身无 color 顶点色属性，
 *    因此材质必须 vertexColors=false（否则 Three.js 把缺失的 color 当 (0,0,0) 乘进去，整片草渲染成纯黑）。
 * 3) 远景松树剪纸带（DistantPineBelt）：单张 7.5~10.5m 宽、10~15.6m 高，只能立在远坡山壁上，
 *    必须同时满足「离所有路线精确路缘 >= minRouteClear」且「在 walkLandSdf 广场/桥/台坪净空之外 >= minPadClear」。
 */

export const WIND_GRASS_STRIDE = 4;
export const WIND_GRASS_VERTEX_COLORS = false;

export function createWindGrassMaterial(options = {}) {
  return new THREE.MeshLambertMaterial({
    vertexColors: WIND_GRASS_VERTEX_COLORS,
    side: THREE.DoubleSide,
    ...options,
  });
}

/** 按每组 4 浮点解析 [x, y, z, scale]；scale 只在合理正范围内采纳（防御任何错位/异常数据把草放大百倍）。 */
export function parseWindGrassPoints(points) {
  const n = Array.isArray(points) ? points.length : 0;
  const count = Math.floor(n / WIND_GRASS_STRIDE);
  const out = [];
  for (let i = 0; i < count; i++) {
    const o = i * WIND_GRASS_STRIDE;
    const x = points[o], y = points[o + 1], z = points[o + 2];
    const s = points[o + 3];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    const scale = Number.isFinite(s) && s > 0 && s <= 3 ? s : 1;
    out.push({ x, y, z, scale });
  }
  return out;
}

/** 精确净空判断（不用 walkLandSdf 的包围盒截断近似，逐个 routeSdf 算到精确路缘距离）。 */
export function isDistantPineSpotClear(x, z, opts) {
  const {
    groundHeight, cloudY, walkLandSdf, routes,
    minRouteClear = 15, minPadClear = 9, minAboveCloud = 1.2,
  } = opts;
  const gy = groundHeight(x, z);
  if (!(gy >= cloudY + minAboveCloud)) return false;
  if (walkLandSdf && walkLandSdf(x, z) < minPadClear) return false;
  for (const r of routes || []) {
    if (routeSdf(r, x, z) < minRouteClear) return false;
  }
  return true;
}

/** 生成一圈严格远离步道的远坡松树林带数据（供 DistantPineBelt 渲染）。 */
export function buildDistantPineBelt(opts) {
  const {
    targetCount, candidateCount, angleDivisor, angleOffset, radiusAt,
    shadeBase = 0.8, shadeStep = 0.12, yawStep = 1.3,
  } = opts;
  const items = [];
  for (let i = 0; i < candidateCount * 5 && items.length < targetCount; i++) {
    const a = (i / angleDivisor) * Math.PI * 2 + angleOffset;
    const rad = radiusAt(i);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (!isDistantPineSpotClear(x, z, opts)) continue;
    const k = items.length;
    const gy = opts.groundHeight(x, z);
    items.push({
      x, y: gy - 0.6, z,
      w: 7.5 + (k % 4),
      h: 10 + (k % 5) * 1.4,
      yaw: i * yawStep,
      shade: shadeBase + (k % 3) * shadeStep,
    });
  }
  return items;
}
