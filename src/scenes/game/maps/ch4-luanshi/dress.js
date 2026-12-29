import { valueNoise2 } from '../../../../lib/math/noise';
import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { smoothstep } from '../kit/terrain';
import { edgeOver, pathDist, walkLandSdf, CLOUD_Y, L_RAVINE_Z } from './heightfield';

/**
 * 乱石坡地面色（纯函数，Node 安全）：
 * - 双尺度噪声打破平铺感（guizang 地面防重复思路），坡度越大混越多岩层色，陡坡露青灰山骨；
 * - 主路核心深灰土色（上铺错缝石板）、路缘苔草、左侧深谷冷苔色、右侧峭壁岩灰色层次分明。
 */
const GRASS = lin('#616e4d');
const DRY_GRASS = lin('#77805c');
const SOIL = lin('#5f584b');
const PATH = lin('#6d6a62');
const ROCKY = lin('#777b7d');
const CRAG = lin('#585e63');
const MOSS = lin('#4b5941');
const RAVINE_ROCK = lin('#434a50');

export function groundPaint(x, z, y, slope, out, offset) {
  const n1 = valueNoise2(x * 0.17 + 3.1, z * 0.17, 11);
  const n2 = valueNoise2(x * 0.83 + 9.7, z * 0.83, 23);
  const wsd = walkLandSdf(x, z);
  const over = edgeOver(x, z);

  // 草底与干草斑块交错
  out[offset] = GRASS[0];
  out[offset + 1] = GRASS[1];
  out[offset + 2] = GRASS[2];
  mixInto(out, offset, DRY_GRASS, smoothstep(0.42, 0.78, n1) * 0.55);

  // 坡度混岩色（近细远粗的明度层级）
  mixInto(out, offset, ROCKY, Math.min(1, slope * 1.5));
  if (slope > 0.38) mixInto(out, offset, CRAG, Math.min(1, (slope - 0.38) * 1.45));

  // 路面土色与踩实灰土（路线半宽内）
  if (wsd < 2.4) {
    mixInto(out, offset, SOIL, (1 - smoothstep(-0.2, 2.4, wsd)) * 0.62);
    mixInto(out, offset, PATH, (1 - smoothstep(-1.2, 0.4, wsd)) * 0.72);
  }

  // 崖边裸岩与苔斑
  if (over > -0.6) {
    mixInto(out, offset, CRAG, smoothstep(-0.6, 1.6, over) * 0.82);
    mixInto(out, offset, MOSS, smoothstep(0.55, 0.9, n2) * 0.35 * smoothstep(-0.2, 2.5, over));
  }
  // 深涧槽底岩壁深冷色
  if (Math.abs(z - L_RAVINE_Z) < 4.5) {
    mixInto(out, offset, RAVINE_ROCK, (1 - smoothstep(2.2, 4.5, Math.abs(z - L_RAVINE_Z))) * 0.85);
  }
  // 云海线以下浸染青雾色（与 haze 接近，交界绝不生硬露白）
  if (y < CLOUD_Y + 3.5) {
    mixInto(out, offset, lin('#9aa6ae'), smoothstep(CLOUD_Y + 3.5, CLOUD_Y - 2.5, y) * 0.65);
  }
  const shade = 0.92 + n2 * 0.12 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.06;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
  void pathDist;
}

export function getDress() {
  return { grid: { cell: 8, map: new Map(), items: [] }, items: [] };
}
