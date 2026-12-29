import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { terrainHeight, groundMeshHeight, registerGroundHeights, HALF, MAP_SIZE } from '../maps/huangshan/heightfield';
import { terrainSegmentCount } from '../config/perf';

describe('性能批次 C：黄山网格高度查表缓存与存档 readBook 缓存正确性', () => {
  afterEach(async () => {
    registerGroundHeights(-1, null);
    const { resetGameSession } = await import('../stores/gameSession');
    const { resetStory } = await import('../story/storyStore');
    resetGameSession();
    resetStory();
  });

  it('groundMeshHeight 命中注册顶点数组与未注册原始重算公式结果完全一致', () => {
    const seg = terrainSegmentCount();
    const cell = MAP_SIZE / seg;
    const heights = new Float64Array((seg + 1) * (seg + 1));
    for (let iz = 0; iz <= seg; iz++) {
      for (let ix = 0; ix <= seg; ix++) {
        heights[ix + iz * (seg + 1)] = terrainHeight(-HALF + ix * cell, -HALF + iz * cell);
      }
    }
    registerGroundHeights(seg, heights);
    for (const [x, z] of [[0, 0], [-12.3, -40.7], [30.25, 18.9], [128, -128], [0.13, -0.07]]) {
      const got = groundMeshHeight(x, z);
      // 手工用原始公式计算期望插值（不读缓存）
      const fx = (x + HALF) / cell, fz = (z + HALF) / cell;
      const ix = Math.min(seg - 1, Math.floor(Math.max(0, fx)));
      const iz = Math.min(seg - 1, Math.floor(Math.max(0, fz)));
      const tx = fx - ix, tz = fz - iz;
      const at = (i, j) => terrainHeight(-HALF + i * cell, -HALF + j * cell);
      const ha = at(ix, iz), hb = at(ix, iz + 1), hc = at(ix + 1, iz + 1), hd = at(ix + 1, iz);
      const expected = tx + tz <= 1 ? ha * (1 - tx - tz) + hd * tx + hb * tz : hd * (1 - tz) + hb * (1 - tx) + hc * (tx + tz - 1);
      expect(Math.abs(got - expected)).toBeLessThan(1e-9);
    }
  });

  it('readBook raw 缓存：未变时命中缓存且返回独立外层数组；外部直写 localStorage 或写盘失败都即时回源', async () => {
    const { saveToSlot, readBook } = await import('../stores/saveStore');
    const { getPlayerState } = await import('../stores/gameSession');
    getPlayerState(() => ({
      pos: new THREE.Vector3(12, 3, -8), vel: new THREE.Vector3(), knock: new THREE.Vector3(),
      yaw: 0.4, camYaw: 1.2, camPitch: 0.3, camDist: 6,
    }));

    let rawStore = null;
    let failWrite = false;
    let getItemCalls = 0;
    const storage = {
      getItem: () => { getItemCalls++; return rawStore; },
      setItem: (_k, v) => { if (failWrite) throw new Error('quota'); rawStore = String(v); },
    };

    const r1 = saveToSlot(2, storage);
    expect(r1.ok).toBe(true);
    const a = readBook(storage);
    const b = readBook(storage);
    expect(a.slots).not.toBe(b.slots); // 外层数组每次都是新副本
    expect(a.slots[2].level).toBe(b.slots[2].level);

    // 外部绕过 saveToSlot 直接改 localStorage 字符串：raw 变了必须立即读到新值，绝不吐旧缓存
    const mutated = JSON.parse(rawStore);
    mutated.slots[2].level = 77;
    rawStore = JSON.stringify(mutated);
    expect(readBook(storage).slots[2].level).toBe(77);

    // 模拟 quota 写盘失败：saveToSlot 返回失败，readBook 不能看到未写入成功的假档
    failWrite = true;
    const failRes = saveToSlot(2, storage);
    expect(failRes.ok).toBe(false);
    failWrite = false;
    expect(readBook(storage).slots[2].level).toBe(77);
    expect(getItemCalls).toBeGreaterThan(3);
  });
});
