import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { DAIS, LAMPS, walkSdf } from './layout';
import { edgeOver } from './heightfield';

const COLD = lin('#353e47');
const SLAB = lin('#414950');
const SLAB_HI = lin('#4b5259');
const ROCK = lin('#252e37');
const MOSS = lin('#26352d');
const WARM = lin('#5b4836');
const COLDGLOW = lin('#334652');

export function groundPaint(x, z, y, slope, out, offset) {
  const o = edgeOver(x, z);
  const inWalk = walkSdf(x, z) < 0;
  out[offset] = (inWalk ? SLAB : COLD)[0];
  out[offset + 1] = (inWalk ? SLAB : COLD)[1];
  out[offset + 2] = (inWalk ? SLAB : COLD)[2];
  const rDais = Math.hypot(x - DAIS.x, z - DAIS.z);
  if (rDais < DAIS.rOuter && inWalk) {
    mixInto(out, offset, SLAB_HI, 0.35);
    if (Math.sin(x * 0.5) * Math.cos(z * 0.5) > 0.4) mixInto(out, offset, SLAB, 0.4);
  }
  if (o > 0) mixInto(out, offset, ROCK, Math.min(1, o / 2.4));
  if (slope > 0.35) mixInto(out, offset, MOSS, 0.2);
  for (const l of LAMPS) {
    const d = Math.hypot(x - l.x, z - l.z);
    const warm = l.color === '#9ec1d8' || l.color === '#a8c8de' ? false : true;
    if (d < 8) mixInto(out, offset, warm ? WARM : COLDGLOW, (1 - d / 8) * (warm ? 0.26 : 0.3));
  }
  const grain = 0.88 + hash3(Math.floor(x * 2.1), Math.floor(z * 2.1), 67, 23) * 0.2;
  out[offset] *= grain;
  out[offset + 1] *= grain;
  out[offset + 2] *= grain;
}
