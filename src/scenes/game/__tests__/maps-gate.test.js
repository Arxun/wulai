import { describe, expect, it } from 'vitest';
import { LINKS } from '../maps/links';
import { resolvePlayerObstacles as edgeHit } from '../maps/bujian-edge/obstacles';
import { resolvePlayerObstacles as songHit } from '../maps/songjie/obstacles';
import { resolvePlayerObstacles as villageHit } from '../maps/bujian/obstacles';

const GATES = [
  {
    name: '松间石阶北口',
    gate: LINKS.songjie.leave.find((g) => g.kind === 'gate'),
    outward: -1,
    hit: songHit,
    land: LINKS.songjie.land.north,
  },
  {
    name: '不见村南口',
    gate: LINKS.bujian.leave.find((g) => g.kind === 'gate'),
    outward: 1,
    hit: villageHit,
    land: { x: 0, z: 28 },
  },
  {
    name: '村界外南口',
    gate: LINKS['bujian-edge'].leave.find((g) => g.kind === 'gate'),
    outward: 1,
    hit: edgeHit,
    land: LINKS['bujian-edge'].land.south,
  },
];

function settle(hit, x, z) {
  let at = { x, z, hit: false };
  for (let i = 0; i < 6; i++) at = hit(at.x, at.z);
  return at;
}

describe('石门出入口', () => {
  it('门洞能走进去，落点不被门挡住', () => {
    for (const item of GATES) {
      const mouth = settle(item.hit, item.gate.x, item.gate.z);
      expect(mouth.hit, item.name).toBe(false);
      expect(Math.hypot(mouth.x - item.gate.x, mouth.z - item.gate.z), item.name).toBeLessThan(0.05);
      const land = settle(item.hit, item.land.x, item.land.z);
      expect(land.hit, `${item.name} 落点`).toBe(false);
    }
  });

  it('绕到门侧或门后会被推回，不能站在门外', () => {
    for (const item of GATES) {
      const side = settle(item.hit, item.gate.x + 3.2, item.gate.z);
      expect(Math.abs(side.x - item.gate.x), `${item.name} 侧面`).toBeLessThan(2.1);
      const behind = settle(item.hit, item.gate.x, item.gate.z + item.outward * 2.2);
      const along = (behind.z - item.gate.z) * item.outward;
      expect(along, `${item.name} 门后`).toBeLessThan(1);
      const corner = settle(item.hit, item.gate.x + 3.2, item.gate.z + item.outward * 1.8);
      const cornerAlong = (corner.z - item.gate.z) * item.outward;
      expect(cornerAlong, `${item.name} 门后侧面`).toBeLessThan(1);
      expect(Math.abs(corner.x - item.gate.x), `${item.name} 门后侧面`).toBeLessThan(2.1);
    }
  });
});
