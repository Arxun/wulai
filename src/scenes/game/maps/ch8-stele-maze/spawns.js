import { makeRoamingMonster } from '../ch8Common';
import { getMazeData } from './mazeGen';

/**
 * 残碑骨道迷宫：16 只巷内巡守鬼怪（死后可重生刷经验升级）+ 1 只中心镇魂守关 Boss「残碑血魔」。
 * 鬼怪另有 MazeDirector 每帧碑墙 OBB 推挤，绝不穿碑墙。
 */
export function mazeMonsters() {
  const m = getMazeData();
  const list = m.spawnPts.map((p, i) => makeRoamingMonster(p.kind, p.x, p.z, p.zone, { noRespawn: false, id: 8300 + i }));
  // 守关 Boss（首通后不重生，带独立 Boss 血条；kind 配了 boss: true）
  list.push(makeRoamingMonster('steleBloodFiend', m.bossSpawn.x, m.bossSpawn.z, {
    x0: m.centerHall.x - m.centerHall.half + 1,
    x1: m.centerHall.x + m.centerHall.half - 1,
    z0: m.centerHall.z - m.centerHall.half + 1,
    z1: m.centerHall.z + m.centerHall.half - 1,
  }, { noRespawn: true, id: 8399 }));
  return list;
}
