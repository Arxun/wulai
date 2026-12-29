import { valueNoise2 } from '../../../../lib/math/noise';
import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { smoothstep } from '../kit/terrain';
import { edgeOver, walkLandSdf, groundHeight, CLOUD_Y, DECK, DECK_H, RAVINE_Z, GULLY_BOX } from './heightfield';

/**
 * 断碑岭·听风台地面色（纯函数 Node 安全）：
 * - 断碑岭段（z > 12）带雷火焦土黑灰与裸石冷灰调；听风台段转为苍青苔草与风磨青石灰；
 * - 沟壕与深涧切槽内壁深岩色；坡度混岩层；云海线以下揉入雾色不露硬边。
 */
const GRASS = lin('#5b694e');
const DRY_GRASS = lin('#747e5e');
const CHAR_SOIL = lin('#3f4245');
const SOOT = lin('#2f3235');
const PATH = lin('#6f6d67');
const ROCKY = lin('#767b7f');
const CRAG = lin('#575e64');
const MOSS = lin('#495842');

export function groundPaint(x, z, y, slope, out, offset) {
  const n1 = valueNoise2(x * 0.16 + 7.3, z * 0.16, 17);
  const n2 = valueNoise2(x * 0.79 + 2.1, z * 0.79, 31);
  const wsd = walkLandSdf(x, z);
  const over = edgeOver(x, z);
  const rDeck = Math.hypot(x - DECK.x, z - DECK.z);

  out[offset] = GRASS[0];
  out[offset + 1] = GRASS[1];
  out[offset + 2] = GRASS[2];
  mixInto(out, offset, DRY_GRASS, smoothstep(0.4, 0.8, n1) * 0.55);

  // 断碑岭雷火焦土带（z > 15 且靠脊侧）
  if (z > 14) {
    const charW = smoothstep(14, 21, z) * smoothstep(0.35, 0.65, n1 * 0.7 + 0.3);
    mixInto(out, offset, CHAR_SOIL, charW * 0.68);
    if (Math.hypot(x - 5.1, z - 28) < 7.5) {
      mixInto(out, offset, SOOT, (1 - smoothstep(2.5, 7.5, Math.hypot(x - 5.1, z - 28))) * 0.75);
    }
  }

  mixInto(out, offset, ROCKY, Math.min(1, slope * 1.5));
  if (slope > 0.38) mixInto(out, offset, CRAG, Math.min(1, (slope - 0.38) * 1.45));

  if (wsd < 2.2 && rDeck > 8.0) {
    mixInto(out, offset, PATH, (1 - smoothstep(-1.0, 1.4, wsd)) * 0.6);
  }
  if (over > -0.6) {
    mixInto(out, offset, CRAG, smoothstep(-0.6, 1.8, over) * 0.82);
    mixInto(out, offset, MOSS, smoothstep(0.55, 0.9, n2) * 0.32 * smoothstep(0, 2.5, over));
  }

  // 沟壕与深涧槽底冷暗岩色
  const gdx = Math.abs(x - GULLY_BOX.x) - GULLY_BOX.hw, gdz = Math.abs(z - GULLY_BOX.z) - GULLY_BOX.hd;
  const gDist = Math.hypot(Math.max(gdx, 0), Math.max(gdz, 0)) + Math.min(Math.max(gdx, gdz), 0);
  if (gDist < 0.8) mixInto(out, offset, CRAG, (1 - smoothstep(-2.5, 0.8, gDist)) * 0.88);
  if (Math.abs(z - RAVINE_Z) < 6.2) {
    mixInto(out, offset, lin('#3d454c'), (1 - smoothstep(3.2, 6.2, Math.abs(z - RAVINE_Z))) * 0.86);
  }

  // 听风台台面外圈一抹青石灰（台面本身有石板铺装）
  if (rDeck < 8.4) {
    mixInto(out, offset, lin('#7f888f'), (1 - smoothstep(7.5, 8.4, rDeck)) * 0.85);
  }
  if (y < CLOUD_Y + 3.2) {
    mixInto(out, offset, lin('#9aa6ae'), smoothstep(CLOUD_Y + 3.2, CLOUD_Y - 2.5, y) * 0.62);
  }
  const shade = 0.92 + n2 * 0.12 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.06;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
  void groundHeight; void DECK_H;
}

export function getDress() {
  return { grid: { cell: 8, map: new Map(), items: [] }, items: [] };
}
