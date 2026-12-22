import { describe, expect, it } from 'vitest';
import { LINKS } from '../maps/links';
import { GLADE, HALF, NORTH_GATE, SEALS, SPAWN, edgeOver, pathDist, terrainHeight } from '../maps/bujian-edge/heightfield';
import { getDress } from '../maps/bujian-edge/dress';
import { resolvePlayerObstacles } from '../maps/bujian-edge/obstacles';
import { BAMBOO, GATE_ROCKS, HERO_PINES, HERO_ROCKS } from '../maps/bujian-edge/layout';

describe('村界外铺开', () => {
  const south = LINKS['bujian-edge'].land.south;

  it('三处符印还在原来的平地上，出生点贴着南口落点', () => {
    expect(SEALS.map((s) => [s.x, s.z])).toEqual([
      [-6.5, 8],
      [7.2, 1],
      [0.4, -10],
    ]);
    expect(SPAWN).toEqual([south.x, south.z]);
    for (const s of SEALS) {
      expect(edgeOver(s.x, s.z)).toBeLessThan(-4);
      expect(pathDist(s.x, s.z)).toBeLessThan(1.2);
      const y = terrainHeight(s.x, s.z);
      expect(Math.abs(terrainHeight(s.x + 0.8, s.z) - y)).toBeLessThan(0.35);
    }
  });

  it('南北门口在豁口里，沿路走不被树挡住', () => {
    expect(edgeOver(0, 40)).toBeLessThan(-0.3);
    expect(edgeOver(3.2, 40)).toBeGreaterThan(0.4);
    expect(edgeOver(0, 42.2)).toBeGreaterThan(0.4);
    expect(edgeOver(NORTH_GATE.x, NORTH_GATE.z)).toBeLessThan(-1);
    expect(Math.abs(south.z - 40)).toBeGreaterThan(4);
    const blocks = getDress().grid.list;
    for (const s of SEALS) {
      for (const b of blocks) expect(Math.hypot(s.x - b.x, s.z - b.z), b.kind).toBeGreaterThan(b.r + 0.3);
    }
    let minR = 99;
    let maxR = 0;
    for (let a = 0; a < 6.28; a += 0.2) {
      const [x, z] = GLADE.edge(a);
      minR = Math.min(minR, Math.hypot(x, z));
      maxR = Math.max(maxR, Math.hypot(x, z));
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(HALF - 5);
    }
    expect(maxR - minR).toBeGreaterThan(3);
    expect(terrainHeight(0, 0)).toBeLessThan(4);
    expect(terrainHeight(60, 0)).toBeGreaterThan(terrainHeight(0, 0) + 6);
    for (const z of [32, 24, 16, 8, 0, -8, -16, -24, -32]) {
      const hit = resolvePlayerObstacles(0, z);
      expect(hit.hit, `z=${z}`).toBe(false);
    }
  });

  it('松、石、竹和符印按模型占地挡住人，不能穿过去', () => {
    const stand = (x, z) => {
      let at = { x, z, hit: false };
      for (let i = 0; i < 6; i++) at = resolvePlayerObstacles(at.x, at.z);
      return at;
    };
    for (const p of HERO_PINES) {
      const at = stand(p.x, p.z);
      expect(Math.hypot(at.x - p.x, at.z - p.z)).toBeGreaterThan(0.9 * (p.s || 1));
    }
    for (const p of [...HERO_ROCKS, ...GATE_ROCKS]) {
      const at = stand(p.x, p.z);
      expect(Math.hypot(at.x - p.x, at.z - p.z)).toBeGreaterThan(1.35 * (p.s || 1));
    }
    for (const p of BAMBOO) {
      const at = stand(p.x, p.z);
      expect(Math.hypot(at.x - p.x, at.z - p.z)).toBeGreaterThan(1.1 * (p.s || 1));
    }
    for (const s of SEALS) {
      const at = stand(s.x, s.z);
      expect(Math.hypot(at.x - s.x, at.z - s.z)).toBeGreaterThan(0.7);
    }
  });
});
