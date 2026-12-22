import { describe, expect, it } from 'vitest';

describe('素材库 maps/kit', () => {
  it('素材库把路让开，地貌种类事先备好', async () => {
    const { ribbonClear, placeLayer } = await import('../maps/kit/place');
    const { BIOME_LAYERS, GROUND } = await import('../maps/kit/biomes');
    expect(Object.keys(GROUND).sort()).toEqual(['blood', 'coast', 'desert', 'glacier', 'lava', 'rain', 'ruin', 'snow', 'steps', 'swamp', 'village']);
    expect(BIOME_LAYERS.steps).toContain('conifer');
    expect(BIOME_LAYERS.snow).toContain('snowRock');
    expect(BIOME_LAYERS.glacier).toContain('iceRock');
    expect(BIOME_LAYERS.lava).toContain('lavaRock');
    expect(BIOME_LAYERS.blood).toContain('bloodTuft');
    expect(BIOME_LAYERS.village).toContain('beast');
    const buf = new Float32Array(3);
    GROUND.lava(1, 2, 0, 0.2, buf, 0);
    expect(buf[0]).toBeGreaterThan(0);
    const pts = placeLayer({
      half: 20,
      heightAt: () => 0,
      count: 24,
      seed: 3,
      minClear: 2,
      clearAt: (x) => ribbonClear(x, 2),
    });
    expect(pts.length).toBeGreaterThan(8);
    for (const p of pts) expect(Math.abs(p.x)).toBeGreaterThanOrEqual(4);
    const { getDress } = await import('../maps/yudao/dress');
    const dress = getDress();
    expect(dress.layers.pine.length).toBeGreaterThan(8);
    for (const p of dress.layers.pine) expect(Math.abs(p.x)).toBeGreaterThan(2.6);
  });

  it('家具是一套能再摆的模型，堂屋用的是同一份占地', async () => {
    const { FURNITURE_KINDS, FOOT, furnitureGeometry } = await import('../maps/kit/furniture');
    for (const kind of ['squareTable', 'stool', 'bench', 'counter', 'cabinet', 'door', 'window', 'candle', 'rug', 'painting', 'plank', 'firewood', 'stove', 'bowl', 'oilLamp', 'woodPlane', 'soupPot', 'ladle']) {
      expect(FURNITURE_KINDS).toContain(kind);
      const geo = furnitureGeometry(kind);
      expect(geo.attributes.color.count).toBe(geo.attributes.position.count);
    }
    const { ROOM, roomBlockers } = await import('../maps/banshan/furnish');
    const table = ROOM.find((it) => it.kind === 'squareTable');
    const counter = ROOM.find((it) => it.kind === 'counter');
    const stove = ROOM.find((it) => it.kind === 'stove');
    expect(table.x).toBeCloseTo(3.35);
    expect(counter.z).toBeCloseTo(1.35);
    expect(stove.x).toBeCloseTo(4.15);
    const blocks = roomBlockers();
    expect(blocks.some((b) => Math.hypot(b.x - table.x, b.z - table.z) < 0.2)).toBe(true);
    expect(blocks.find((b) => b.x === counter.x).hw).toBe(FOOT.counter.hw);
  });

  it('摆进地图的信物是实体网格，不是一张立绘', async () => {
    const { RELIC_MESH_KINDS, relicGeometry } = await import('../maps/kit/relicMesh');
    expect(RELIC_MESH_KINDS).toEqual([
      'earring', 'letter', 'rice', 'needle', 'jade', 'gourd', 'plantain', 'raincap', 'wetmoss', 'resin', 'seal', 'token', 'board', 'plaque', 'sheet', 'jadeBook', 'mistPack', 'steleHalf',
    ]);
    for (const kind of RELIC_MESH_KINDS) {
      const geo = relicGeometry(kind);
      expect(geo.attributes.position.count, kind).toBeGreaterThan(8);
      expect(geo.attributes.color.count, kind).toBe(geo.attributes.position.count);
    }
  });

  it('素材名录超过一百条，这一程不把沙漠和岩浆铺上路', async () => {
    const { LIBRARY, libraryKinds } = await import('../maps/kit/catalog');
    const { hasKind } = await import('../maps/kit/kinds');
    const { FURNITURE_KINDS } = await import('../maps/kit/furniture');
    expect(LIBRARY.length).toBeGreaterThan(100);
    const furn = new Set(FURNITURE_KINDS);
    for (const kind of libraryKinds()) expect(hasKind(kind) || furn.has(kind), kind).toBe(true);
    const { PROP_SPEC, propMesh } = await import('../maps/kit/props');
    for (const kind of Object.keys(PROP_SPEC)) expect(propMesh(kind).attributes.color.count).toBeGreaterThan(8);
    const { getDress: road } = await import('../maps/yudao/dress');
    const roadNames = Object.keys(road().layers);
    expect(roadNames).toContain('fern');
    expect(roadNames).toContain('fallenLog');
    expect(roadNames).not.toContain('cactus');
    expect(roadNames).not.toContain('lavaRock');
    const { getDress: song } = await import('../maps/songjie/dress');
    expect(Object.keys(song().layers)).toContain('stump');
    const { getDress: village } = await import('../maps/bujian/dress');
    const placed = village();
    expect(placed.layers.fence.length).toBeGreaterThan(4);
    expect(placed.layers.chicken?.length || 0).toBe(0);
    for (const p of placed.layers.fence) expect(Math.abs(p.x)).toBeGreaterThan(2.2);
  });
});
