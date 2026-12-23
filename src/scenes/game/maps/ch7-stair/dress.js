import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { BASE, LAMPS, walkSdf } from './layout';
import { edgeOver } from './heightfield';

const WET = lin('#2b343c');
const STONE = lin('#3c444b');
const ROCK = lin('#242d36');
const ROCK_HI = lin('#333d46');
const MOSS = lin('#27362d');
const WARM = lin('#574533');

export function groundPaint(x, z, y, slope, out, offset) {
  const o = edgeOver(x, z);
  const inStreet = walkSdf(x, z) < 0;
  const base = inStreet ? STONE : WET;
  out[offset] = base[0];
  out[offset + 1] = base[1];
  out[offset + 2] = base[2];
  if (o > 0) {
    mixInto(out, offset, ROCK, Math.min(1, o / 2.2));
    if (Math.sin(y * 0.8 + x * 0.2) > 0.55) mixInto(out, offset, ROCK_HI, 0.35);
  }
  if (slope > 0.4) mixInto(out, offset, MOSS, 0.22);
  for (const l of LAMPS) {
    const d = Math.hypot(x - l.x, z - l.z);
    if (d < 5) mixInto(out, offset, WARM, (1 - d / 5) * 0.24);
  }
  const grain = 0.87 + hash3(Math.floor(x * 2.2), Math.floor(z * 2.2), 29, 13) * 0.22;
  out[offset] *= grain;
  out[offset + 1] *= grain;
  out[offset + 2] *= grain;
  if (y < BASE - 1) mixInto(out, offset, ROCK, 0.4);
}
