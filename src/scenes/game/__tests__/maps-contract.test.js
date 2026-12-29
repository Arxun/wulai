import { describe, expect, it } from 'vitest';
import { enterMap, loadedMap, MAPS, takePlaceRequest } from '../maps/registry';

/**
 * 地图契约。改地图的形状、兜底、落点机制之前先看这里：
 * 这些断言锁的是「所有图都得守的规矩」，不是某张图的长相。
 */
describe('地图契约 maps/contract', () => {
  it('目录里每张图只有 id、label、load，模块要进图才挂上', () => {
    expect(Object.keys(MAPS).sort()).toEqual(['banshan', 'bujian', 'bujian-edge', 'ch10-gate', 'ch10-well', 'ch4-luanshi', 'ch4-qingshan', 'ch4-tingfeng', 'ch5-market-a', 'ch5-market-b', 'ch5-nightroad', 'ch6-cloudroad', 'ch6-inner', 'ch6-outer', 'ch6-well', 'ch7-gate', 'ch7-stair', 'ch7-street', 'ch8-bloodsea', 'ch8-fall', 'ch8-stele-maze', 'ch8-steps', 'ch9-night', 'ch9-pine', 'ch9-well', 'huangshan', 'songjie', 'yudao', 'yudao-east', 'yudao-west']);
    for (const [id, entry] of Object.entries(MAPS)) {
      expect(Object.keys(entry).sort(), id).toEqual(['id', 'label', 'load']);
      expect(entry.id, id).toBe(id);
      expect(typeof entry.label, id).toBe('string');
      expect(entry.label.length, id).toBeGreaterThan(0);
      expect(typeof entry.load, id).toBe('function');
    }
  });

  it('图还没进来时，高度当平地、边界用默认值、开车不拦人', async () => {
    const ground = await import('../maps/ground');
    expect(loadedMap()).toBeNull();
    expect(ground.terrainHeight(3, -7)).toBe(0);
    expect(ground.mapHalf()).toBe(130);
    expect(ground.mapBorder()).toBe(64);
    expect(ground.resolveDriveBlockers(3, -7, 0.5)).toEqual({ x: 3, z: -7, nx: 0, nz: 0, hit: false });
    expect(ground.groundMeshHeight(3, -7)).toBeNull();
  });

  it('图还没进来时，要地形法线、出生点、碰撞就直接报错', async () => {
    const ground = await import('../maps/ground');
    expect(() => ground.terrainNormal(0, 0, 0.6)).toThrow();
    expect(() => ground.mapSpawn()).toThrow();
    expect(() => ground.resolvePlayerObstacles(0, 0)).toThrow();
  });

  it('进图时背对镜头，前进方向和脸是同一边', async () => {
    const { yawFacingAway } = await import('../maps/place');
    const cam = 0;
    const yaw = yawFacingAway(cam);
    const faceX = Math.sin(yaw);
    const faceZ = Math.cos(yaw);
    const walkX = -Math.sin(cam);
    const walkZ = -Math.cos(cam);
    expect(faceX).toBeCloseTo(walkX);
    expect(faceZ).toBeCloseTo(walkZ);
    expect(faceZ).toBeCloseTo(-1);
  });

  it('落点只取一次，取过就没有了', async () => {
    await enterMap('songjie', { place: 'north' });
    expect(takePlaceRequest()).toBe('north');
    expect(takePlaceRequest()).toBe(false);
    await enterMap('banshan');
    expect(takePlaceRequest()).toBe(false);
  });

  it('路成对的两头，去的都是已注册的图，走路衔接只用木牌石碑石门', async () => {
    const { LINKS } = await import('../maps/links');
    expect(Object.keys(LINKS).sort()).toEqual(Object.keys(MAPS).sort());
    for (const [id, links] of Object.entries(LINKS)) {
      for (const g of links.leave) {
        expect(MAPS[g.to], `${id} → ${g.to}`).toBeTruthy();
        expect(g.kind, `${id} → ${g.to}`).toMatch(/^(sign|stele|gate)$/);
        expect(g.label, `${id} → ${g.to}`).toBeTruthy();
        // 对头那侧也得有一条路回来，不然走进去就回不来
        const back = LINKS[g.to]?.leave.find((l) => l.to === id);
        expect(back, `${g.to} → ${id} 没有回头路`).toBeTruthy();
      }
      for (const [place, land] of Object.entries(links.land)) {
        expect(land, `${id}.${place}`).toMatchObject({
          x: expect.any(Number),
          z: expect.any(Number),
          yaw: expect.any(Number),
        });
      }
    }
  });

  it('剧情里用到的落点名字，目标图都有地方落', async () => {
    const { LINKS } = await import('../maps/links');
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../story/chapter1.js', import.meta.url), 'utf8');
    const calls = [...src.matchAll(/enterMap\('([a-z-]+)',\s*\{\s*place:\s*'([a-z]+)'\s*\}\)/g)];
    expect(calls.length).toBeGreaterThan(0);
    for (const [, mapId, place] of calls) {
      expect(MAPS[mapId], `${mapId} 没注册`).toBeTruthy();
      expect(LINKS[mapId]?.land?.[place], `${mapId} 没有落点「${place}」`).toBeTruthy();
    }
  });

  it('沿着路走一圈，牌子与落点都在图里，地形是有限数', async () => {
    const { LINKS } = await import('../maps/links');
    const route = ['banshan', 'yudao', 'songjie', 'bujian', 'ch4-luanshi', 'ch4-tingfeng', 'ch4-qingshan', 'ch5-nightroad', 'ch5-market-a', 'ch5-market-b', 'ch6-cloudroad', 'ch6-outer', 'ch6-inner', 'ch6-well', 'ch7-stair', 'ch7-street', 'ch7-gate'];
    for (const id of route) {
      const map = await enterMap(id);
      for (const [place, land] of Object.entries(LINKS[id].land)) {
        expect(Math.abs(land.x), `${id}.${place} 落在图外`).toBeLessThan(map.HALF);
        expect(Math.abs(land.z), `${id}.${place} 落在图外`).toBeLessThan(map.HALF);
        expect(Number.isFinite(map.terrainHeight(land.x, land.z)), `${id}.${place}`).toBe(true);
      }
      for (const g of LINKS[id].leave) {
        expect(Math.abs(g.x), `${id} → ${g.to} 的牌子在图外`).toBeLessThan(map.HALF);
        expect(Number.isFinite(map.terrainHeight(g.x, g.z)), `${id} → ${g.to}`).toBe(true);
      }
    }
  });

  it('每块牌子在剧情里都有对应的热点', async () => {
    const { LINKS } = await import('../maps/links');
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../story/chapter1.js', import.meta.url), 'utf8');
    for (const links of Object.values(LINKS)) {
      for (const g of links.leave) {
        expect(g.hotspot?.id, `${g.to} 的牌子没有热点`).toBeTruthy();
        expect(src, `热点「${g.hotspot.id}」在剧情里没有`).toContain(`'${g.hotspot.id}'`);
      }
    }
  });

  it('每张图进了都说得出自己是哪张、叫什么、地面多宽', async () => {
    for (const id of Object.keys(MAPS)) {
      const map = await enterMap(id);
      expect(map.MAP_ENV.id, id).toBe(id);
      expect(map.MAP_ENV.label, id).toBe(MAPS[id].label);
      expect(map.HALF, id).toBeGreaterThan(0);
      expect(map.BORDER_OUT, id).toBeGreaterThan(0);
      expect(map.SPAWN, id).toHaveLength(2);
      expect(typeof map.terrainHeight, id).toBe('function');
      expect(typeof map.terrainNormal, id).toBe('function');
      expect(typeof map.resolvePlayerObstacles, id).toBe('function');
      expect(typeof map.resolveDriveBlockers, id).toBe('function');
      expect(typeof map.buildMonsters, id).toBe('function');
      expect(map.GameTerrain, id).toBeTruthy();
    }
  });

  it('五张图的描述符字段一样齐，缺一个就在这儿红', async () => {
    for (const id of Object.keys(MAPS)) {
      const map = await enterMap(id);
      expect(Object.keys(map).sort(), id).toEqual([
        'BORDER_OUT',
        'GameTerrain',
        'HALF',
        'MAP_ENV',
        'SPAWN',
        'SPAWN_DIST',
        'SPAWN_PITCH',
        'SPAWN_YAW',
        'Scatter',
        'buildMonsters',
        'cameraObstacles',
        'groundMeshHeight',
        'id',
        'pickMonsterSpot',
        'resolveDriveBlockers',
        'resolvePlayerObstacles',
        'terrainHeight',
        'terrainNormal',
        'vehicleSpawn',
      ]);
      expect(map.id, id).toBe(id);
    }
  });

  it('同一类素材写两层，后者顶掉前者（一个 spec 里别写两个同 kind）', async () => {
    const { dressMap } = await import('../maps/kit/dress');
    const dress = dressMap('contract-same-kind', {
      half: 30,
      heightAt: () => 0,
      layers: [
        { kind: 'pine', count: 4, seed: 11 },
        { kind: 'pine', count: 6, seed: 22 },
      ],
    });
    expect(dress.layers.pine).toHaveLength(6);
  });

  it('同一个 id 撒一次就缓存住，不会重算', async () => {
    const { dressMap } = await import('../maps/kit/dress');
    const spec = {
      half: 30,
      heightAt: () => 0,
      layers: [{ kind: 'pine', count: 3, seed: 33 }],
    };
    const first = dressMap('contract-cache', spec);
    const second = dressMap('contract-cache', {
      half: 30,
      heightAt: () => 0,
      layers: [{ kind: 'pine', count: 99, seed: 44 }],
    });
    expect(second).toBe(first);
    expect(second.layers.pine).toHaveLength(3);
  });

  it('图与图之间不串味：贴地高度只认当前这张图', async () => {
    const ground = await import('../maps/ground');
    const { surfaceHeight } = await import('../vehicles/carGround');
    for (const id of Object.keys(MAPS)) {
      await enterMap(id);
      for (const [x, z] of [[0, 0], [3, -7]]) {
        const field = ground.terrainHeight(x, z);
        const surface = surfaceHeight(x, z);
        if (id === 'huangshan') {
          // 黄山有可见三角面，贴地取更高的那个，不能低于高度场
          expect(surface, `${id} @${x},${z}`).toBeGreaterThanOrEqual(field - 1e-6);
          expect(surface, `${id} @${x},${z}`).toBeLessThan(field + 1);
        } else {
          // 别的图没有可见网格，贴地就等于高度场本身
          expect(ground.groundMeshHeight(x, z), id).toBeNull();
          expect(surface, `${id} @${x},${z}`).toBe(field);
        }
      }
    }
  });
});
