import { describe, expect, it } from 'vitest';
import { LINKS } from '../maps/links';
import { CARVE, LOOK, SIGN, WIND1 } from '../maps/ch4-luanshi/layout';
import { BROKEN, DECK, STONE, WIND2, WIND3 } from '../maps/ch4-tingfeng/layout';
import { ASK, EDGE, FRONT } from '../maps/ch4-qingshan/layout';
import * as luanshi from '../maps/ch4-luanshi/heightfield';
import * as tingfeng from '../maps/ch4-tingfeng/heightfield';
import * as qingshan from '../maps/ch4-qingshan/heightfield';
import { resolvePlayerObstacles as luanshiHit } from '../maps/ch4-luanshi/obstacles';
import { resolvePlayerObstacles as tingfengHit } from '../maps/ch4-tingfeng/obstacles';
import { resolvePlayerObstacles as qingshanHit } from '../maps/ch4-qingshan/obstacles';

function onPath(map, z) {
  return map.terrainHeight(map.pathX(z), z);
}

describe('第四程山脊图', () => {
  it('三张图按乱石坡、听风台、请山台接上，尺寸是山脊长路不是小盆地', () => {
    expect(luanshi.HALF).toBeGreaterThanOrEqual(110);
    expect(tingfeng.HALF).toBeGreaterThanOrEqual(90);
    expect(qingshan.HALF).toBeGreaterThanOrEqual(60);
    // 不见村两个上行出口：村外（三仙符）与黄山步道；第四章由黄山步道接乱石坡，不再从村里直跳
    expect(LINKS.bujian.leave.map((g) => g.to).sort()).toEqual(['bujian-edge', 'huangshan', 'songjie']);
    expect(LINKS.huangshan.leave.map((g) => g.to).sort()).toEqual(['bujian', 'ch4-luanshi']);
    expect(LINKS['ch4-luanshi'].leave.map((g) => g.to).sort()).toEqual(['ch4-tingfeng', 'huangshan']);
    expect(LINKS['ch4-tingfeng'].leave.map((g) => g.to).sort()).toEqual(['ch4-luanshi', 'ch4-qingshan', 'ch5-nightroad']);
    expect(LINKS['ch4-qingshan'].leave.map((g) => g.to)).toEqual(['ch4-tingfeng']);
  });

  it('乱石坡路在脊上：左侧落到云海，右侧抬成峭壁，不是两边夹起来的谷', () => {
    let gorge = 0;
    for (let z = -90; z <= 90; z += 6) {
      const px = luanshi.pathX(z);
      const hp = onPath(luanshi, z);
      const left = luanshi.terrainHeight(px - 16, z);
      const right = luanshi.terrainHeight(px + 18, z);
      expect(left, `z=${z} 左侧应落下`).toBeLessThan(hp - 6);
      expect(right, `z=${z} 右侧应抬起`).toBeGreaterThan(hp + 4);
      if (left > hp + 0.4 && right > hp + 0.4) gorge += 1;
      expect(luanshi.edgeOver(px, z)).toBeLessThan(0);
    }
    expect(gorge).toBe(0);
    expect(luanshi.terrainHeight(-50, 0)).toBeLessThan(luanshi.CLOUD_Y + 1);
  });

  it('听风台仍是山脊，深涧只从索道过，听风台三面落下', () => {
    const z = 40;
    const px = tingfeng.pathX(z);
    const hp = onPath(tingfeng, z);
    expect(tingfeng.terrainHeight(px - 16, z)).toBeLessThan(hp - 6);
    expect(tingfeng.terrainHeight(px + 18, z)).toBeGreaterThan(hp + 4);
    const bx = tingfeng.pathX(tingfeng.RAVINE_Z);
    expect(tingfeng.edgeOver(bx, tingfeng.RAVINE_Z)).toBeLessThan(0);
    expect(tingfeng.edgeOver(bx + 6, tingfeng.RAVINE_Z)).toBeGreaterThan(0);
    expect(tingfeng.terrainHeight(bx, tingfeng.RAVINE_Z)).toBeGreaterThan(tingfeng.CLOUD_Y + 4);
    expect(tingfeng.groundHeight(bx + 6, tingfeng.RAVINE_Z)).toBeLessThan(tingfeng.CLOUD_Y);
    let sideX = bx + 2.4;
    let sideZ = 20;
    for (let i = 0; i < 160; i++) {
      sideZ -= 0.1;
      const col = tingfengHit(sideX, sideZ);
      if (col.hit) {
        sideX = col.x;
        sideZ = col.z;
      }
    }
    expect(sideZ).toBeGreaterThan(tingfeng.RAVINE_Z);
    expect(tingfeng.terrainHeight(sideX, sideZ)).toBeGreaterThan(tingfeng.CLOUD_Y + 4);
    const fallen = tingfengHit(bx + 2.4, tingfeng.RAVINE_Z);
    expect(fallen.hit).toBe(true);
    expect(tingfeng.terrainHeight(fallen.x, fallen.z)).toBeGreaterThan(tingfeng.CLOUD_Y + 4);
    let pathZ = 20;
    let pathWalkX = tingfeng.pathX(pathZ);
    for (let i = 0; i < 160; i++) {
      pathZ -= 0.1;
      pathWalkX = tingfeng.pathX(pathZ);
      const col = tingfengHit(pathWalkX, pathZ);
      if (col.hit) {
        pathWalkX = col.x;
        pathZ = col.z;
      }
    }
    expect(pathZ).toBeLessThan(tingfeng.RAVINE_Z - 4);
    expect(tingfeng.edgeOver(0, -24)).toBeGreaterThan(0);
    expect(tingfeng.groundHeight(0, -24)).toBeLessThan(tingfeng.GULLY_BANK);
    expect(tingfeng.edgeOver(tingfeng.GULLY_BRIDGE.x, tingfeng.GULLY_BRIDGE.z)).toBeLessThan(0);
    expect(tingfeng.terrainHeight(tingfeng.GULLY_BRIDGE.x, tingfeng.GULLY_BRIDGE.z)).toBeGreaterThan(tingfeng.GULLY_BANK);
    let gullyX = -2;
    let gullyZ = -18;
    let gullyMin = 99;
    for (let i = 0; i < 180; i++) {
      gullyZ -= 0.1;
      const col = tingfengHit(gullyX, gullyZ);
      if (col.hit) {
        gullyX = col.x;
        gullyZ = col.z;
      }
      gullyMin = Math.min(gullyMin, tingfeng.terrainHeight(gullyX, gullyZ));
    }
    expect(gullyMin).toBeGreaterThan(tingfeng.GULLY_BANK);
    expect(gullyZ).toBeLessThan(-30);
    expect(tingfengHit(-2, -26).hit).toBe(true);
    const ends = tingfeng.GULLY_BRIDGE.ends;
    let walkX = ends[0][0];
    let walkZ = ends[0][1];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      walkX = ends[0][0] + (ends[1][0] - ends[0][0]) * t;
      walkZ = ends[0][1] + (ends[1][1] - ends[0][1]) * t;
      const col = tingfengHit(walkX, walkZ);
      expect(col.hit, `bridge ${walkX.toFixed(1)},${walkZ.toFixed(1)}`).toBe(false);
    }
    expect(walkZ).toBeLessThan(-30);
    expect(tingfeng.terrainHeight(walkX, walkZ)).toBeGreaterThan(tingfeng.GULLY_BANK);
    const deckH = tingfeng.terrainHeight(DECK.x, DECK.z);
    expect(tingfeng.terrainHeight(DECK.x - 14, DECK.z)).toBeLessThan(deckH - 6);
    expect(tingfeng.edgeOver(DECK.x, DECK.z)).toBeLessThan(-1);
    const breakX = tingfeng.pathX(22.6);
    expect(tingfeng.edgeOver(breakX, 22.6)).toBeGreaterThan(0);
    expect(tingfeng.edgeOver(breakX + 5.1, 22.6)).toBeLessThan(-0.3);
    expect(tingfengHit(breakX, 22.6).hit).toBe(true);
    const lookX = tingfeng.pathX(-2) - 7.2;
    expect(tingfeng.edgeOver(lookX, -2)).toBeLessThan(-0.2);
    expect(tingfeng.edgeOver(tingfeng.pathX(-2) - 12, -2)).toBeGreaterThan(0);
  });

  it('请山台是伸向云海的石台，台外落下，南头石阶接得上', () => {
    const askH = qingshan.terrainHeight(ASK.x, ASK.z);
    expect(qingshan.terrainHeight(ASK.x - 24, ASK.z)).toBeLessThan(askH - 8);
    expect(qingshan.terrainHeight(ASK.x + 24, ASK.z)).toBeLessThan(askH - 8);
    expect(qingshan.terrainHeight(ASK.x, ASK.z - 26)).toBeLessThan(askH - 8);
    expect(qingshan.terrainHeight(0, 58)).toBeGreaterThan(qingshan.CLOUD_Y + 8);
    expect(qingshan.edgeOver(ASK.x, ASK.z)).toBeLessThan(-2);
    expect(qingshan.edgeOver(0, 58)).toBeLessThan(0);
    expect(qingshan.groundHeight(ASK.x, ASK.z)).toBeLessThan(askH - 0.5);
    expect(qingshan.groundHeight(0, 58)).toBe(qingshan.terrainHeight(0, 58));
  });

  it('热点、落点和牌子都在能走的地上，沿路不被挡住', () => {
    const spots = [
      [luanshi, luanshiHit, LOOK],
      [luanshi, luanshiHit, WIND1],
      [luanshi, luanshiHit, CARVE],
      [luanshi, luanshiHit, SIGN],
      [tingfeng, tingfengHit, WIND2],
      [tingfeng, tingfengHit, BROKEN],
      [tingfeng, tingfengHit, STONE],
      [tingfeng, tingfengHit, DECK],
      [tingfeng, tingfengHit, WIND3],
      [qingshan, qingshanHit, ASK],
      [qingshan, qingshanHit, FRONT],
      [qingshan, qingshanHit, EDGE],
    ];
    for (const [map, hit, p] of spots) {
      expect(map.edgeOver(p.x, p.z), `${p.x},${p.z}`).toBeLessThan(-0.4);
      expect(hit(p.x, p.z).hit, `${p.x},${p.z}`).toBe(false);
    }
    for (const id of ['ch4-luanshi', 'ch4-tingfeng', 'ch4-qingshan']) {
      const map = id === 'ch4-luanshi' ? luanshi : id === 'ch4-tingfeng' ? tingfeng : qingshan;
      for (const land of Object.values(LINKS[id].land)) {
        expect(map.edgeOver(land.x, land.z), `${id} land`).toBeLessThan(-0.3);
      }
      for (const g of LINKS[id].leave) {
        expect(map.edgeOver(g.x, g.z), `${id} → ${g.to}`).toBeLessThan(-0.2);
        const land = Object.values(LINKS[id].land)[0];
        expect(Math.hypot(g.x - land.x, g.z - land.z)).toBeGreaterThan(4);
      }
    }
    for (let z = 100; z >= -100; z -= 8) {
      const x = luanshi.pathX(z);
      expect(luanshiHit(x, z).hit, `luanshi z=${z}`).toBe(false);
    }
  });
});
