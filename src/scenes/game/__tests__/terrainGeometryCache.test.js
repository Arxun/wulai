import { describe, expect, it } from 'vitest';
import { buildGridGround, buildGridGroundUncached } from '../maps/kit/GridGround';

describe('全图共享 GridGround 模块级几何缓存契约（覆盖 20+ 地图）', () => {
  it('同参数重复构建返回同一实例（重试/回访零重算），缓存键包含网格数值内容，dispose 后 CPU 顶点仍完整可复用', () => {
    const heightAt = (x, z) => Math.sin(x * 0.1) + Math.cos(z * 0.07) * 2;
    const paint = (x, z, y, slope, out, offset) => {
      out[offset] = 0.5; out[offset + 1] = 0.6; out[offset + 2] = 0.7;
    };
    const xs = [-2, -1, 0, 1, 2], zs = [-3, -1, 0, 2];

    const g1 = buildGridGround(heightAt, xs, zs, paint);
    const ref = buildGridGroundUncached(heightAt, xs, zs, paint);

    // 与未缓存原实现顶点/法线/颜色逐值一致
    expect(Array.from(g1.attributes.position.array)).toEqual(Array.from(ref.attributes.position.array));
    expect(Array.from(g1.attributes.color.array)).toEqual(Array.from(ref.attributes.color.array));
    expect(Array.from(g1.index.array)).toEqual(Array.from(ref.index.array));

    // 缓存命中返回严格同一实例（即使传入内容相同但新建的 xs/zs 数组）
    const g2 = buildGridGround(heightAt, [...xs], [...zs], paint);
    expect(g2).toBe(g1);

    // 不同网格数值内容 -> 不同几何（不串缓存）
    const gOther = buildGridGround(heightAt, [-2, -1, 0, 1, 99], zs, paint);
    expect(gOther).not.toBe(g1);

    // 模拟卸图 dispose：Three 的 dispose 只发事件释放 GPU 监听，CPU 数组不变；再次取缓存仍返回同一实例且数据完好
    const posBefore = Array.from(g1.attributes.position.array);
    g1.dispose();
    expect(g1.attributes.position.count).toBe(posBefore.length / 3);
    expect(Array.from(g1.attributes.position.array)).toEqual(posBefore);
    expect(buildGridGround(heightAt, xs, zs, paint)).toBe(g1);
  });
});
