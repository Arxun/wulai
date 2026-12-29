import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MAPS, enterMap } from '../maps/registry';
import { terrainNormal as groundNormal } from '../maps/ground';

const UP = new THREE.Vector3(0, 1, 0);

describe('全地图 terrainNormal 返回类型契约（必须为 THREE.Vector3，Player 每帧调 .lerp/.copy/.normalize）', () => {
  it('所有地图导出的 terrainNormal 在平地、坡地与桥面上均返回带 .lerp/.normalize 的 THREE.Vector3', async () => {
    for (const id of Object.keys(MAPS)) {
      const mod = await MAPS[id].load();
      const map = mod.default ?? mod;
      if (typeof map.terrainNormal !== 'function') continue;
      const samples = [[0, 0], [3, 4], [-6, -5]];
      if (typeof map.terrainHeight === 'function') {
        // 额外找几个桥/坡点一起测
        for (const [sx, sz] of [[0, 6], [2, -6], [5, 0], [-8, -30]]) {
          const h = map.terrainHeight(sx, sz);
          if (Number.isFinite(h)) samples.push([sx, sz]);
        }
      }
      for (const [x, z] of samples) {
        const n = map.terrainNormal(x, z, 0.5);
        expect(n && typeof n.lerp === 'function', `${id} terrainNormal(${x},${z}) 返回值缺少 .lerp`).toBe(true);
        expect(n && typeof n.normalize === 'function', `${id} terrainNormal(${x},${z}) 返回值缺少 .normalize`).toBe(true);
        expect(n && n.isVector3, `${id} terrainNormal(${x},${z}) 不是 THREE.Vector3`).toBe(true);
        // 复现 Player.jsx 每帧调用链：.lerp(UP, 0.5).normalize() 与 tmp.copy(...)
        const blended = n.clone().lerp(UP, 0.5).normalize();
        expect(Number.isFinite(blended.x) && Number.isFinite(blended.y) && Number.isFinite(blended.z)).toBe(true);
        expect(() => new THREE.Vector3().copy(n)).not.toThrow();
      }
    }
  });

  it('通过 maps/ground 的当前图代理在乱石坡与听风台（含桥面点）直接跑 Player 的贴坡调用不抛错', async () => {
    for (const mapId of ['ch4-luanshi', 'ch4-tingfeng', 'huangshan', 'bujian']) {
      await enterMap(mapId);
      for (const [x, z] of [[0, 0], [0, 6], [pathSampleX(6), 6], [-3, -20]]) {
        expect(() => {
          const n = groundNormal(x, z, 0.9).lerp(UP, 0.5).normalize();
          new THREE.Vector3().copy(n);
        }).not.toThrow();
      }
    }
  });
});

function pathSampleX(z) {
  return Number.isFinite(z) ? z * 0.1 : 0;
}
