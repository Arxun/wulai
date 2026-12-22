import { describe, expect, it } from 'vitest';
import { GAME_PERF } from '../config/perf';
import { HALF, MAP_SIZE, SPAWN, groundMeshHeight, terrainHeight } from '../maps/huangshan/heightfield';
import { LINKS } from '../maps/links';
import { activeMap, DEFAULT_MAP_ID, getMapId, loadMap, loadedMap, MAPS, setMapId } from '../maps/registry';
import { HOUSES } from '../maps/bujian/layout';
import { stepCenters } from '../maps/songjie/heightfield';

describe('地图模块 maps/', () => {
  it('目录里有五张图，进游戏默认半山居，模块先不挂上', () => {
    expect(DEFAULT_MAP_ID).toBe('banshan');
    expect(MAPS.banshan.label).toBe('半山居');
    expect(MAPS.yudao.label).toBe('门前山道');
    expect(MAPS.songjie.label).toBe('松间石阶');
    expect(MAPS.bujian.label).toBe('不见村');
    expect(MAPS.huangshan.label).toBe('黄山步道');
    expect(MAPS.huangshan.module).toBeUndefined();
    expect(typeof MAPS.huangshan.load).toBe('function');
  });

  it('进入之后才有高度场', async () => {
    expect(loadedMap()).toBeNull();
    const map = await loadMap('huangshan');
    expect(typeof map.terrainHeight).toBe('function');
    expect(typeof map.resolvePlayerObstacles).toBe('function');
    expect(activeMap().MAP_ENV.id).toBe('huangshan');
    expect(activeMap().MAP_ENV.fog[1]).toBeGreaterThan(100);
    expect(getMapId()).toBe('huangshan');
    await loadMap('banshan');
    expect(activeMap().MAP_ENV.id).toBe('banshan');
    expect(activeMap().terrainHeight(0, 0)).toBe(0);
  });

  it('setMapId 仅允许已注册地图', () => {
    expect(() => setMapId('nope')).toThrow(/未知地图/);
    setMapId('banshan');
    expect(getMapId()).toBe('banshan');
  });

  it('松间石阶比门前山道长，北头接着不见村', async () => {
    const road = await loadMap('yudao');
    const song = await loadMap('songjie');
    expect(song.HALF).toBeGreaterThan(road.HALF + 10);
    expect(song.HALF).toBeGreaterThan(70);
    expect(LINKS.songjie.land.north.z).toBeLessThan(0);
    expect(stepCenters().length).toBeGreaterThan(40);
    expect(song.terrainHeight(song.HALF - 2, 0) - song.terrainHeight(0, 0)).toBeLessThan(4);
    expect(road.terrainHeight(road.HALF - 2, 0) - road.terrainHeight(0, 0)).toBeLessThan(3);
    const village = await loadMap('bujian');
    expect(village.MAP_ENV.label).toBe('不见村');
    expect(HOUSES.length).toBeGreaterThan(2);
    await loadMap('banshan');
  });

  it('出生点高度为有限数值', () => {
    const y = terrainHeight(SPAWN[0], SPAWN[1]);
    expect(Number.isFinite(y)).toBe(true);
  });

  it('地面网格顶点高度和高度场一致', () => {
    const seg = GAME_PERF.terrainSegments;
    const cell = MAP_SIZE / seg;
    const x = -HALF + 40 * cell;
    const z = HALF - 20 * cell;
    expect(groundMeshHeight(x, z)).toBeCloseTo(terrainHeight(x, z), 5);
  });
});
