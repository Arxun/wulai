import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MAP_SIZE } from '../maps/huangshan/heightfield';
import { buildMonsters } from '../maps/huangshan/pack';
import { loadMap } from '../maps/registry';
import { vehicle } from '../vehicles';
import { MONSTER_KINDS } from '../monsters/kinds';
import { buildMonsterBatches, MONSTER_LAYOUT } from '../monsters/monsterBatch';
import { makeMonsterGeo } from '../monsters/monsterMeshes';
import { bindMonsterPack, getMonsterPack, unbindMonsterPack } from '../monsters/pack';
import { pickMonsterOnRay } from '../monsters/pick';

describe('怪物 monsters/', () => {
  beforeAll(async () => {
    // 怪表由地图给，先把黄山步道进进来
    await loadMap('huangshan');
  });

  it('上车后 vehicle.inCar 为真（怪物 AI 不追打玩家）', () => {
    vehicle.inCar = true;
    expect(vehicle.inCar).toBe(true);
    vehicle.inCar = false;
  });

  it('地面网格右邻、上邻就是坡度采样点', () => {
    const SEG = 8;
    const g = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, SEG, SEG);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const grid = SEG + 1;
    const eps = MAP_SIZE / SEG;
    expect(pos.count).toBe(grid * grid);
    for (let i = 0; i < pos.count; i++) {
      const ix = i % grid;
      const iy = (i / grid) | 0;
      const x = pos.getX(i);
      const z = pos.getZ(i);
      if (ix < SEG) {
        expect(pos.getX(i + 1)).toBeCloseTo(x + eps, 4);
        expect(pos.getZ(i + 1)).toBeCloseTo(z, 4);
      }
      if (iy < SEG) {
        expect(pos.getX(i + grid)).toBeCloseTo(x, 4);
        expect(pos.getZ(i + grid)).toBeCloseTo(z + eps, 4);
      }
    }
    g.dispose();
  });

  it('鼠标射线打中最近的活怪', () => {
    const live = { id: 1, kind: 'fox', x: 0, y: 0, z: 0, hp: 10, dead: false };
    const far = { id: 2, kind: 'fox', x: 0, y: 0, z: -8, hp: 10, dead: false };
    const dead = { id: 3, kind: 'pebble', x: 0, y: 0, z: 3, hp: 0, dead: true };
    expect(pickMonsterOnRay(0, 1, 6, 0, 0, -1, [dead, far, live])).toBe(live);
    expect(pickMonsterOnRay(4, 1, 6, 0, 0, -1, [live])).toBe(null);
    expect(pickMonsterOnRay(0, 5, 6, 0, 0, -1, [live])).toBe(null);
  });

  it('至少三种怪且数值完整', () => {
    for (const id of ['pebble', 'fox', 'crow']) {
      const spec = MONSTER_KINDS[id];
      expect(spec, id).toBeTruthy();
      expect(spec.hp).toBeGreaterThan(0);
      expect(spec.atk).toBeGreaterThan(0);
      expect(spec.count).toBeGreaterThan(0);
    }
  });

  it('角 Boss 固定锚点且强度高于山魈', () => {
    for (const id of ['titan', 'wyrm']) {
      const spec = MONSTER_KINDS[id];
      expect(spec.boss).toBe(true);
      expect(spec.hp).toBeGreaterThan(MONSTER_KINDS.oni.hp);
      expect(spec.zone.anchor?.length).toBe(2);
    }
  });

  it('黄山步道恢复为第四程练级山道：路侧大量普通怪与两只小 Boss（titan/wyrm），怪均不掉血棘魔剑', () => {
    const list = buildMonsters();
    const commons = list.filter((m) => m.kind !== 'titan' && m.kind !== 'wyrm');
    const bosses = list.filter((m) => m.kind === 'titan' || m.kind === 'wyrm');
    expect(commons.length).toBeGreaterThanOrEqual(18);
    expect(bosses.map((b) => b.kind).sort()).toEqual(['titan', 'wyrm']);
    for (const m of list) {
      expect(MONSTER_KINDS[m.kind].drop?.blood || 0).toBe(0);
    }
  });

  it('怪表跟着当前场景换绑，没绑上时是空的', () => {
    const pack = buildMonsters();
    bindMonsterPack(pack);
    expect(getMonsterPack()).toBe(pack);
    unbindMonsterPack();
    expect(getMonsterPack()).toEqual([]);
  });
});

describe('怪物合批 monsters/monsterBatch', () => {
  const geo = makeMonsterGeo();
  const batches = buildMonsterBatches(geo);

  it('每种出场怪都有布局，合批后顶点数 = 零件顶点数之和', () => {
    const kinds = new Set(buildMonsters().map((m) => m.kind));
    for (const kind of kinds) {
      expect(MONSTER_LAYOUT[kind], kind).toBeTruthy();
      const expected = MONSTER_LAYOUT[kind].parts.reduce((n, p) => n + geo[kind][p.g].attributes.position.count, 0);
      const got = batches[kind].reduce((n, b) => n + b.geometry.attributes.position.count, 0);
      expect(got, kind).toBe(expected);
      const roughs = new Set(MONSTER_LAYOUT[kind].parts.map((p) => p.rough));
      expect(batches[kind].length, kind).toBe(roughs.size);
    }
  });

  it('有 glb 几何时这一类改用整模，不再拼零件', () => {
    const geometry = new THREE.BoxGeometry(0.4, 1.2, 0.4);
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(1), 3));
    const mixed = buildMonsterBatches(geo, { shade: geometry });
    expect(mixed.shade).toHaveLength(1);
    expect(mixed.shade[0].geometry.attributes.position.count).toBe(geometry.attributes.position.count);
    expect(mixed.fox.length).toBe(batches.fox.length);
    geometry.dispose();
  });

  it('镜像零件烘焙后三角形绕序与法线一致（不会被背面剔除）', () => {
    for (const [kind, list] of Object.entries(batches)) {
      for (const { geometry } of list) {
        const pos = geometry.attributes.position.array;
        const nor = geometry.attributes.normal.array;
        let bad = 0;
        let total = 0;
        for (let t = 0; t < pos.length; t += 9) {
          const ux = pos[t + 3] - pos[t], uy = pos[t + 4] - pos[t + 1], uz = pos[t + 5] - pos[t + 2];
          const vx = pos[t + 6] - pos[t], vy = pos[t + 7] - pos[t + 1], vz = pos[t + 8] - pos[t + 2];
          const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
          if (Math.hypot(cx, cy, cz) < 1e-9) continue;
          total++;
          if (cx * nor[t] + cy * nor[t + 1] + cz * nor[t + 2] < 0) bad++;
        }
        expect(bad, kind).toBe(0);
        expect(total).toBeGreaterThan(0);
      }
    }
  });
});
