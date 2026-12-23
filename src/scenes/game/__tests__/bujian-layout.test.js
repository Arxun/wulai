import { describe, expect, it } from 'vitest';
import { VENDOR } from '../maps/kit/MarketKit';
import { GLADE, NORTH_CLEFT, SOUTH_CLEFT, edgeOver, terrainHeight } from '../maps/bujian/heightfield';
import { resolvePlayerObstacles } from '../maps/bujian/obstacles';
import {
  BEAN_WOMAN, CENSER, CUSTOM_SOLIDS, EXTRA_BUILDINGS, EXTRA_PROPS, HOUSES, PINE_TRAYS, SEWING_STALL, SHRINE, VILLAGE,
} from '../maps/bujian/layout';

/** 不见村原剧情里所有要站人、要交互的点，优化村里环境时这些点不能被堵。 */
const STORY_POINTS = {
  ...VILLAGE,
  ...HOUSES.reduce((acc, h) => ({ ...acc, [`door_${h.id}`]: { x: h.x, z: h.z + h.d / 2 + 1.15 } }), {}),
  shaichang: { x: -1.0, z: 1.0 },
  citang: { x: -23.7, z: -4.2 },
  alley: { x: -1.8, z: 4.4 },
  bench: { x: -0.8, z: 12.8 },
  needle: { x: -2.0, z: 9.0 },
  yardWoman: { x: -9.0, z: -1.3 },
  yardChild: { x: -7.6, z: -1.1 },
  beanWoman: BEAN_WOMAN,
  chairMan: { x: 9.2, z: 4.9 },
  gateSitter: { x: 2.2, z: 15.2 },
  stoneAlley: { x: -24.4, z: -1.6 },
  stoneSlope: { x: 1.6, z: -16 },
  landNorth: { x: 0, z: -27 },
  gateSong: { x: 0, z: 32 },
};

describe('不见村 · 优化后的环境不碰剧情', () => {
  it('新加的屋舍、水车、树石都在村内能站的地上，素材都在册', () => {
    for (const b of EXTRA_BUILDINGS) {
      expect(VENDOR[b.id], `缺素材 ${b.id}`).toBeTruthy();
      expect(edgeOver(b.x, b.z), `建筑 ${b.id} 落在村外`).toBeLessThan(-1);
      expect(Number.isFinite(terrainHeight(b.x, b.z))).toBe(true);
    }
    for (const p of EXTRA_PROPS) {
      expect(VENDOR[p.id], `缺素材 ${p.id}`).toBeTruthy();
      expect(edgeOver(p.x, p.z), `道具 ${p.id} 落在村外`).toBeLessThan(-0.8);
      expect(Number.isFinite(terrainHeight(p.x, p.z))).toBe(true);
    }
  });

  it('新增屋舍的门都朝着村子中间', () => {
    for (const b of EXTRA_BUILDINGS) {
      const dx = 0 - b.x;
      const dz = 4 - b.z;
      const len = Math.hypot(dx, dz);
      const fx = Math.sin(b.yaw);
      const fz = Math.cos(b.yaw);
      expect((fx * dx + fz * dz) / len, `${b.id} 门没朝村里`).toBeGreaterThan(0.95);
    }
  });

  it('剥豆的老妇和周伯分开站，别再叠在一起', () => {
    expect(Math.hypot(BEAN_WOMAN.x - VILLAGE.elder.x, BEAN_WOMAN.z - VILLAGE.elder.z)).toBeGreaterThan(2.8);
    expect(resolvePlayerObstacles(BEAN_WOMAN.x, BEAN_WOMAN.z).hit).toBe(false);
    expect(resolvePlayerObstacles(VILLAGE.elder.x, VILLAGE.elder.z).hit).toBe(false);
    // 竹匾架、缝补桌、香炉的碰撞盒都在，且不挡人站的位置
    expect(CUSTOM_SOLIDS.length).toBe(PINE_TRAYS.length + 2);
    expect(CUSTOM_SOLIDS.some((s) => Math.hypot(s.x - SEWING_STALL.x, s.z - SEWING_STALL.z) < 0.01)).toBe(true);
    expect(CUSTOM_SOLIDS.some((s) => Math.hypot(s.x - PINE_TRAYS[0].x, s.z - PINE_TRAYS[0].z) < 0.01)).toBe(true);
    expect(resolvePlayerObstacles(CENSER.x, CENSER.z).hit).toBe(true);
  });

  it('南北两口都是拐着的窄裂隙，不是直着切开的山谷', () => {
    // 南口先往东绕，再折回西边石门
    expect(SOUTH_CLEFT(4.6, 20.5)).toBeLessThan(-1);
    expect(SOUTH_CLEFT(-2.4, 26.4)).toBeLessThan(-1);
    expect(SOUTH_CLEFT(4.6, 26.4)).toBeGreaterThan(0.5);
    // 北口绕过一块岩肩，到竹栏前才回到中轴（同一点在 -21 贴在岩肩上、到 -27 已偏开）
    expect(NORTH_CLEFT(-2.6, -27.2) - NORTH_CLEFT(-2.6, -21.2)).toBeGreaterThan(2);
    expect(NORTH_CLEFT(-2.6, -21.2)).toBeLessThan(NORTH_CLEFT(2.6, -21.2) - 2.5);
    expect(NORTH_CLEFT(0.4, -29.2)).toBeLessThan(-4);
  });

  it('裂隙两壁陡起，像石缝不是缓坡，外圈仍高过村基', () => {
    for (let a = -3.0; a < 3.0; a += 0.35) {
      if (Math.abs(Math.abs(a) - Math.PI / 2) < 0.65) continue;
      const [x, z] = GLADE.edge(a);
      const [ox, oz] = GLADE.edge(a, 7);
      const [ix, iz] = GLADE.edge(a, -1);
      expect(terrainHeight(ox, oz) - terrainHeight(ix, iz), `th=${a.toFixed(2)}`).toBeGreaterThan(3.2);
      expect(terrainHeight(ix, iz)).toBeLessThan(1);
    }
  });

  it('原剧情所有人物站位、交互点、门口、路口都还空着、走得到', () => {
    for (const [name, p] of Object.entries(STORY_POINTS)) {
      expect(edgeOver(p.x, p.z), `${name} 不在可走区`).toBeLessThan(-0.15);
      const hit = resolvePlayerObstacles(p.x, p.z);
      expect(hit.hit, `${name} 被新加的屋舍/水车/树石挡住了`).toBe(false);
    }
    // 两个旧屋和祠堂的位置没动
    expect(HOUSES.map((h) => `${h.id}:${h.x},${h.z}`)).toEqual([
      'elder:-9.2,6.6', 'west:-9,-5.4', 'east:9.2,0.8', 'far:9,-9.4',
    ]);
    expect(SHRINE.x).toBe(-31.4);
    expect(SHRINE.z).toBe(-4.2);
  });
});
