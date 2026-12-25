import { makeRoamingMonster } from '../ch8Common';
import { ROUTE } from './layout';

/**
 * 逃亡路上的「血魔」游怪（可打经验 980，可不打野甩开；noRespawn=true 不重复刷经验）。
 * 全部放在路段侧边偏移 3.2m 处，不占路正中央；玩家开车冲刺即可直接甩开。
 */
export function stepsMonsters() {
  const out = [];
  const indices = [2, 4, 6, 8, 10, 12, 14, 15];
  for (let i = 0; i < indices.length; i++) {
    const p = ROUTE[indices[i]];
    const next = ROUTE[Math.min(ROUTE.length - 1, indices[i] + 1)];
    // 垂直于路段方向向一侧偏 3.0m
    const dx = next[0] - p[0];
    const dz = next[1] - p[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const side = i % 2 === 0 ? 1 : -1;
    const x = p[0] + nx * 3.0 * side;
    const z = p[1] + nz * 3.0 * side;
    out.push(makeRoamingMonster('bloodFiend', x, z, {
      x0: p[0] - 7, x1: p[0] + 7, z0: p[1] - 7, z1: p[1] + 7,
    }, { noRespawn: true, id: 8500 + i }));
  }
  return out;
}
