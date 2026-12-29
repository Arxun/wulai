import { buildDistantPineBelt } from '../kit/ch4FoliageRules';
import { CLOUD_Y, ROUTES, groundHeight, walkLandSdf } from './heightfield';

let _cache = null;

/** 乱石坡远坡松树林带：严格避开所有可走路面（离路缘 >=15m、离广场/台坪/桥净空 >=9m），只立在两侧高山壁上。 */
export function getLuanshiPineBelt() {
  if (_cache) return _cache;
  _cache = buildDistantPineBelt({
    targetCount: 230,
    candidateCount: 260,
    angleDivisor: 260 * 2.4,
    angleOffset: 0.05,
    radiusAt: (i) => 76 + (i % 8) * 9.5 + Math.sin(i * 2.3) * 4,
    yawStep: 1.3,
    shadeBase: 0.8,
    shadeStep: 0.12,
    groundHeight,
    cloudY: CLOUD_Y,
    walkLandSdf,
    routes: ROUTES,
    minRouteClear: 15,
    minPadClear: 9,
  });
  return _cache;
}
