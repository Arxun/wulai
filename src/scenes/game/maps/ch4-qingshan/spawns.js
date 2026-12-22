import { rite } from '../../story/askRite';
import { ASK } from './layout';
import { terrainHeight } from './heightfield';

function stoneAt(id, x, z) {
  return {
    id,
    kind: 'stone',
    x,
    y: terrainHeight(x, z),
    z,
    homeX: x,
    homeZ: z,
    zone: { x0: ASK.x - 9, x1: ASK.x + 9, z0: ASK.z - 9, z1: ASK.z + 9 },
    yaw: 0,
    hp: 360,
    dead: false,
    fade: 0,
    respawn: 0,
    noRespawn: true,
    cd: 0.5,
    hitLock: 0,
    burnLock: 0,
    hurt: 0,
    wander: 0,
    wx: 0,
    wz: 0,
  };
}

export function qingshanMonsters() {
  if (!rite.on) return [];
  const n = rite.phase === 1 ? 3 : 4;
  const spots = [
    [ASK.x + 6.2, ASK.z + 1.4],
    [ASK.x - 5.8, ASK.z + 2.2],
    [ASK.x + 1.2, ASK.z + 6.4],
    [ASK.x - 2.4, ASK.z - 6.1],
  ];
  return spots.slice(0, n).map((p, i) => stoneAt(`stone-${rite.phase}-${i}`, p[0], p[1]));
}
