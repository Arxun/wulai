import { buildDistantPineBelt } from '../kit/ch4FoliageRules';
import { CLOUD_Y, ROUTES, groundHeight, walkLandSdf } from './heightfield';

let _cache = null;

/** 听风台远坡松树林带：严格避开所有可走路面（离路缘 >=15m、离广场/台坪/桥净空 >=9m），只立在两侧高山壁上。 */
export function getTingfengPineBelt() {
  if (_cache) return _cache;
  _cache = buildDistantPineBelt({
    targetCount: 200,
    candidateCount: 280,
    angleDivisor: 280 * 2.4,
    angleOffset: 0.12,
    radiusAt: (i) => 46 + (i % 10) * 9.5 + Math.sin(i * 2.9) * 4,
    yawStep: 1.1,
    shadeBase: 0.82,
    shadeStep: 0.1,
    groundHeight,
    cloudY: CLOUD_Y,
    walkLandSdf,
    routes: ROUTES,
    minRouteClear: 15,
    minPadClear: 9,
  });
  return _cache;
}
