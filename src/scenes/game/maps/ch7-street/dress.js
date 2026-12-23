import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { BASE, LAMPS, walkSdf } from './layout';
import { edgeOver } from './heightfield';

const WET = lin('#2d353c');
const STONE = lin('#3d454b');
const SLATE = lin('#495056');
const MOSS = lin('#27352e');
const ROCK = lin('#283039');
const WARM = lin('#5a4734');

export function groundPaint(x, z, y, slope, out, offset) {
  const o = edgeOver(x, z);
  const inStreet = walkSdf(x, z) < 0;
  let base = inStreet ? STONE : WET;
  if (inStreet && Math.sin(x * 0.23 + z * 0.11) > 0.65) base = SLATE;
  out[offset] = base[0];
  out[offset + 1] = base[1];
  out[offset + 2] = base[2];
  // 水沟与墙根湿苔
  const nearGutter = inStreet ? Math.max(0, 1 - Math.abs(x - 1.5) / 2.6) : 0;
  mixInto(out, offset, MOSS, nearGutter * 0.42 + (slope > 0.35 ? 0.22 : 0));
  if (o > 0) mixInto(out, offset, ROCK, Math.min(1, o / 2.5));
  // 灯火下的暖石色只作极轻底色
  for (const l of LAMPS) {
    const d = Math.hypot(x - l.x, z - l.z);
    if (d < 5.2) mixInto(out, offset, WARM, (1 - d / 5.2) * 0.22);
  }
  const grain = 0.88 + hash3(Math.floor(x * 2.1), Math.floor(z * 2.1), 41, 17) * 0.2;
  out[offset] *= grain;
  out[offset + 1] *= grain;
  out[offset + 2] *= grain;
  if (y < BASE - 1) mixInto(out, offset, ROCK, 0.4);
}
