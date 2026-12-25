import { mulberry32 } from '../../../../lib/math/random';
import { segmentProject } from '../ch8Common';

/**
 * 浅滩骨道·残碑滩：确定性编织迷宫（braided maze）生成器（纯 JS，无 three）。
 *
 * - 21×21 格，先跑递归回溯得到全连通骨架，再预留入口/中心 Boss/东西侧碑亭广场；
 * - 打通约 34% 的内墙形成多环路（保留少量死胡同，死胡同全藏宝箱或补给）；
 * - 输出走廊净宽矩形 openRects（供 walkSdf 与模型地面使用）与连续碑墙 OBB wallBoxes
 *   （模型碑墙与碰撞 OBB 同一数组，严格 1:1 碰撞跟画面走）。
 */

export const N = 21;
export const CELL = 5.6;
export const WALL_HALF = 0.5; // 碑墙厚 1.0m（半厚 0.5m）
export const CENTER_X = 0;
export const CENTER_Z = -4;

export const gx = (ix) => CENTER_X + (ix - 10) * CELL;
export const gz = (iz) => CENTER_Z + (iz - 10) * CELL;
export const gxToWorldIndex = (x) => Math.round((x - CENTER_X) / CELL + 10);
export const gzToWorldIndex = (z) => Math.round((z - CENTER_Z) / CELL + 10);

function buildMazeData(seed = 8824) {
  const rnd = mulberry32(seed);
  // vW[ix][iz] = true 表示格 (ix-1,iz) 与 (ix,iz) 之间的竖向墙（ix 1..N-1）
  const vW = Array.from({ length: N + 1 }, () => new Array(N).fill(true));
  const hW = Array.from({ length: N }, () => new Array(N + 1).fill(true));
  // 外边界封死（vW[0] 全 true，vW[N] 全 true，hW[x][0] 全 true，hW[x][N] 全 true）

  const inRect = (ix, iz, x0, x1, z0, z1) => ix >= x0 && ix <= x1 && iz >= z0 && iz <= z1;
  const rooms = [
    { name: 'entry', x0: 9, x1: 11, z0: 18, z1: 20 },
    { name: 'center', x0: 9, x1: 11, z0: 9, z1: 11 },
    { name: 'eastCourt', x0: 15, x1: 16, z0: 5, z1: 6 },
    { name: 'westCourt', x0: 4, x1: 5, z0: 14, z1: 15 },
  ];
  const inAnyRoom = (ix, iz) => rooms.some((r) => inRect(ix, iz, r.x0, r.x1, r.z0, r.z1));

  // 递归回溯迭代版（所有格子都是可入内的，广场内墙稍后拆）
  const visited = Array.from({ length: N }, () => new Array(N).fill(false));
  const stack = [[10, 18]];
  visited[10][18] = true;
  while (stack.length) {
    const [cx, cz] = stack[stack.length - 1];
    const dirs = [];
    if (cx > 0 && !visited[cx - 1][cz]) dirs.push([-1, 0]);
    if (cx < N - 1 && !visited[cx + 1][cz]) dirs.push([1, 0]);
    if (cz > 0 && !visited[cx][cz - 1]) dirs.push([0, -1]);
    if (cz < N - 1 && !visited[cx][cz + 1]) dirs.push([0, 1]);
    if (!dirs.length) {
      stack.pop();
      continue;
    }
    const [dx, dz] = dirs[Math.floor(rnd() * dirs.length)];
    if (dx === -1) vW[cx][cz] = false;
    if (dx === 1) vW[cx + 1][cz] = false;
    if (dz === -1) hW[cx][cz] = false;
    if (dz === 1) hW[cx][cz + 1] = false;
    visited[cx + dx][cz + dz] = true;
    stack.push([cx + dx, cz + dz]);
  }

  // 拆预留广场内部隔墙
  for (const r of rooms) {
    for (let ix = r.x0; ix <= r.x1; ix++) {
      for (let iz = r.z0; iz <= r.z1; iz++) {
        if (ix < r.x1) vW[ix + 1][iz] = false;
        if (iz < r.z1) hW[ix][iz + 1] = false;
      }
    }
  }

  // 打通部分内墙成环路（不拆外边界、不拆广场外墙）
  for (let ix = 1; ix < N; ix++) {
    for (let iz = 0; iz < N; iz++) {
      if (!vW[ix][iz]) continue;
      if (inAnyRoom(ix - 1, iz) || inAnyRoom(ix, iz)) continue;
      if (rnd() < 0.34) vW[ix][iz] = false;
    }
  }
  for (let ix = 0; ix < N; ix++) {
    for (let iz = 1; iz < N; iz++) {
      if (!hW[ix][iz]) continue;
      if (inAnyRoom(ix, iz - 1) || inAnyRoom(ix, iz)) continue;
      if (rnd() < 0.34) hW[ix][iz] = false;
    }
  }

  // 正南大门洞（外边界墙 hW[10][21] 在 z=54.8 处打开 5.6m 宽门洞，衔接入口石道）与迎宾主大道
  // （从南门一路直通中心 Boss 广场，保证进图正前方一眼有路；左右两侧仍为复杂迷宫岔路）
  hW[10][21] = false;
  for (let iz = 11; iz <= 20; iz++) hW[10][iz] = false;
  // 东西两侧也各开一个中环门洞，方便从主街横向拐入迷宫
  vW[9][18] = false;
  vW[12][18] = false;

  // 计算格连通度数与 BFS 距离
  const openNeighbor = (ix, iz, dx, dz) => {
    const nx = ix + dx;
    const nz = iz + dz;
    if (nx < 0 || nx >= N || nz < 0 || nz >= N) return false;
    if (dx === -1) return !vW[ix][iz];
    if (dx === 1) return !vW[ix + 1][iz];
    if (dz === -1) return !hW[ix][iz];
    return !hW[ix][iz + 1];
  };

  const bfs = (sx, sz) => {
    const dist = Array.from({ length: N }, () => new Array(N).fill(-1));
    const q = [[sx, sz]];
    dist[sx][sz] = 0;
    for (let h = 0; h < q.length; h++) {
      const [x, z] = q[h];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nx >= N || nz < 0 || nz >= N) continue;
        if (dist[nx][nz] !== -1) continue;
        if (!openNeighbor(x, z, dx, dz)) continue;
        dist[nx][nz] = dist[x][z] + 1;
        q.push([nx, nz]);
      }
    }
    return dist;
  };

  const distFromEntry = bfs(10, 18);

  // 合并连续走廊净宽矩形（在格边界让出 WALL_HALF 的墙厚，保证 SDF 边界与碑墙面一致）
  const openRects = [];
  const maxHalf = CELL / 2 - WALL_HALF; // 2.3m，走廊净宽 4.6m
  for (let iz = 0; iz < N; iz++) {
    let run = -1;
    for (let ix = 0; ix <= N; ix++) {
      const cont = ix < N && (run >= 0 ? openNeighbor(run, iz, 1, 0) : true);
      if (ix < N && run < 0) {
        run = ix;
      } else if (run >= 0 && (!cont || ix === N)) {
        const x0 = gx(run) - CELL / 2 + WALL_HALF;
        const x1 = gx(ix - 1) + CELL / 2 - WALL_HALF;
        openRects.push({ kind: 'box', cx: (x0 + x1) * 0.5, cz: gz(iz), hx: (x1 - x0) * 0.5, hz: maxHalf, r: 0.18, y: 0.36 });
        run = ix < N ? ix : -1;
      }
    }
  }
  for (let ix = 0; ix < N; ix++) {
    let run = -1;
    for (let iz = 0; iz <= N; iz++) {
      const cont = iz < N && (run >= 0 ? openNeighbor(ix, run, 0, 1) : true);
      if (iz < N && run < 0) {
        run = iz;
      } else if (run >= 0 && (!cont || iz === N)) {
        const z0 = gz(run) - CELL / 2 + WALL_HALF;
        const z1 = gz(iz - 1) + CELL / 2 - WALL_HALF;
        openRects.push({ kind: 'box', cx: gx(ix), cz: (z0 + z1) * 0.5, hx: maxHalf, hz: (z1 - z0) * 0.5, r: 0.18, y: 0.36 });
        run = iz < N ? iz : -1;
      }
    }
  }

  // 连续碑墙 OBB 合并（模型也按这些矩形盒渲染）
  const wallBoxes = [];
  // 竖向墙（沿 Z 延伸）：固定 ix 边界，把连续 true 的相邻格合并
  for (let ix = 0; ix <= N; ix++) {
    let z0 = -1;
    for (let iz = 0; iz <= N; iz++) {
      const has = iz < N ? vW[ix][iz] : false;
      if (has && z0 < 0) z0 = iz;
      if (!has && z0 >= 0) {
        const wa = gz(z0) - CELL / 2;
        const wb = gz(iz - 1) + CELL / 2;
        wallBoxes.push({ x: gx(ix), z: (wa + wb) * 0.5, hw: WALL_HALF, hd: (wb - wa) * 0.5, yaw: 0 });
        z0 = -1;
      }
    }
  }
  // 横向墙（沿 X 延伸）：固定 iz 边界
  for (let iz = 0; iz <= N; iz++) {
    let x0 = -1;
    for (let ix = 0; ix <= N; ix++) {
      const has = ix < N ? hW[ix][iz] : false;
      if (has && x0 < 0) x0 = ix;
      if (!has && x0 >= 0) {
        const wa = gx(x0) - CELL / 2;
        const wb = gx(ix - 1) + CELL / 2;
        wallBoxes.push({ x: (wa + wb) * 0.5, z: gz(iz), hw: (wb - wa) * 0.5, hd: WALL_HALF, yaw: 0 });
        x0 = -1;
      }
    }
  }

  // 死胡同格（非广场），按离入口 BFS 距离从远到近排序，挑 3 个放秘藏宝箱
  const deadEnds = [];
  for (let ix = 0; ix < N; ix++) {
    for (let iz = 0; iz < N; iz++) {
      if (inAnyRoom(ix, iz) || distFromEntry[ix][iz] < 0) continue;
      let deg = 0;
      if (openNeighbor(ix, iz, 1, 0)) deg++;
      if (openNeighbor(ix, iz, -1, 0)) deg++;
      if (openNeighbor(ix, iz, 0, 1)) deg++;
      if (openNeighbor(ix, iz, 0, -1)) deg++;
      if (deg === 1) deadEnds.push({ ix, iz, d: distFromEntry[ix][iz] });
    }
  }
  deadEnds.sort((a, b) => b.d - a.d);
  const chests = deadEnds.slice(0, 3).map((c, i) => ({
    id: ['mazeChestA', 'mazeChestB', 'mazeChestC'][i],
    x: gx(c.ix) + 1.1,
    z: gz(c.iz) + 1.1,
    ix: c.ix,
    iz: c.iz,
  }));
  // 中心镇魂大宝箱在 Boss 后方（z 较小一侧）
  chests.push({ id: 'mazeChestBoss', x: 0, z: gz(9) - 1.5, ix: 10, iz: 9, bossGuarded: true });

  // 3 块拓印古碑：东亭、西亭、北侧远端非广场格（靠走廊边角不挡路）
  let northBest = null;
  for (let ix = 0; ix < N; ix++) {
    for (let iz = 0; iz < N; iz++) {
      if (inAnyRoom(ix, iz) || distFromEntry[ix][iz] < 0) continue;
      if (ix < 5 || ix > 15) continue; // 避开东/西亭正上方格
      if (!northBest || iz < northBest.iz || (iz === northBest.iz && Math.abs(ix - 10) < Math.abs(northBest.ix - 10))) {
        northBest = { ix, iz };
      }
    }
  }
  const rubbings = [
    { id: 'rubEast', label: '东侧碑亭古碑', x: gx(15) - 1.2, z: gz(5) + 1.0, ix: 15, iz: 5 },
    { id: 'rubWest', label: '西侧碑亭古碑', x: gx(4) + 1.2, z: gz(14) - 1.0, ix: 4, iz: 14 },
    { id: 'rubNorth', label: '北巷残碑古刻', x: gx(northBest.ix) + 1.2, z: gz(northBest.iz) - 1.2, ix: northBest.ix, iz: northBest.iz },
  ];

  // 普通鬼怪 16 只：挑离入口 ≥3 步的走廊格，zone 限制在本格所在直走廊段（怪只在巷内巡守）+ Director 墙碰撞推挤
  const usedCells = new Set([...chests, ...rubbings].map((p) => `${p.ix},${p.iz}`));
  const candidates = [];
  for (let ix = 1; ix < N - 1; ix++) {
    for (let iz = 1; iz < N - 1; iz++) {
      if (inAnyRoom(ix, iz) || usedCells.has(`${ix},${iz}`) || distFromEntry[ix][iz] < 3) continue;
      candidates.push({ ix, iz });
    }
  }
  const spawnPts = [];
  for (let i = 0; i < 64 && spawnPts.length < 16; i++) {
    const idx = Math.floor(rnd() * candidates.length);
    const c = candidates[idx];
    if (c.used) continue;
    // 与已选怪至少隔 1 格，避免叠在一起
    if (spawnPts.some((p) => Math.hypot(p.ix - c.ix, p.iz - c.iz) < 1.9)) continue;
    c.used = true;
    const kinds = ['soulDrowned', 'soulLantern', 'crimsonGhoul', 'soulDrowned', 'bloodFiend'];
    const kind = kinds[spawnPts.length % kinds.length];
    // 本格与相邻同走廊格合并成巡守 zone（±5m 左右但不超过单格中心 ±7m）
    const cx = gx(c.ix);
    const cz = gz(c.iz);
    spawnPts.push({
      kind, ix: c.ix, iz: c.iz, x: cx + 0.4, z: cz - 0.4,
      zone: { x0: cx - 6.2, x1: cx + 6.2, z0: cz - 6.2, z1: cz + 6.2 },
    });
  }

  // 巨型古兽肋骨拱廊段：找 3 条连续 ≥5 格的无墙直走廊段（非广场段）
  const ribRuns = [];
  for (let iz = 2; iz < N - 2 && ribRuns.length < 2; iz++) {
    let run = -1;
    for (let ix = 1; ix <= N - 1; ix++) {
      const ok = ix < N - 1 && !inAnyRoom(ix, iz) && (run < 0 || openNeighbor(ix - 1, iz, 1, 0));
      if (ok && run < 0) run = ix;
      if ((!ok || ix === N - 1) && run >= 0) {
        const end = ix - 1;
        if (end - run + 1 >= 5) {
          ribRuns.push({ x0: gx(run), z0: gz(iz), x1: gx(end), z1: gz(iz), halfW: maxHalf });
        }
        run = -1;
      }
    }
  }
  for (let ix = 3; ix < N - 3 && ribRuns.length < 3; ix++) {
    let run = -1;
    for (let iz = 1; iz <= N - 1; iz++) {
      const ok = iz < N - 1 && !inAnyRoom(ix, iz) && (run < 0 || openNeighbor(ix, iz - 1, 0, 1));
      if (ok && run < 0) run = iz;
      if ((!ok || iz === N - 1) && run >= 0) {
        const end = iz - 1;
        if (end - run + 1 >= 5) {
          ribRuns.push({ x0: gx(ix), z0: gz(run), x1: gx(ix), z1: gz(end), halfW: maxHalf });
        }
        run = -1;
      }
    }
  }

  return {
    seed, N, CELL, vW, hW, rooms, openRects, wallBoxes, distFromEntry,
    chests, rubbings, spawnPts, ribRuns,
    centerHall: { x: gx(10), z: gz(10), half: CELL * 1.5 - WALL_HALF },
    bossSpawn: { x: 0, z: gz(10) + 2.0 },
    monolithPos: { x: 0, z: gz(10) - 3.6 }, // 镇魂无字巨碑（在中心广场北端，拓印集齐处）
    entry: { x: 0, z: gz(19) },
    southGateZ: gz(20) + CELL / 2,
    bfs,
  };
}

let cached = null;
export function getMazeData() {
  if (!cached) cached = buildMazeData();
  return cached;
}
