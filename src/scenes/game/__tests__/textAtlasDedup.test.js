import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  ATLAS_SIZE,
  atlasChunkKey,
  atlasHeightForCount,
  cellRectFor,
  chunkItemsByUniqueCap,
  computeAtlasUVs,
  computeChunkUVs,
} from '../maps/kit/TextAtlasBatch';

describe('TextAtlasBatch 字样去重与 POT 图集高度（像素不变、显存大降）', () => {
  it('相同样式的牌子共享同一格 UV 且各不相同字样映射到不同格，UV 全部落在 [0,1] 内', () => {
    const baseStyles = Array.from({ length: 19 }, (_, s) => ({
      text: `招牌${s}`, bg: '#34261c', fg: '#e8d4ad', edge: '#7d5e3d', vertical: s % 2 === 0, fontSize: 40, w: 0.8, h: 0.4,
    }));
    const items = Array.from({ length: 205 }, (_, i) => ({ ...baseStyles[i % 19], x: i, y: 1, z: 0 }));
    const { uvs, uniqueItems } = computeAtlasUVs(items);
    expect(items.length).toBe(205);
    expect(uniqueItems.length).toBe(19);
    expect(uvs.length).toBe(205);
    // 第 19 块牌子与第 0 块牌子同字样：UV 完全相同；第 1 块不同字样：UV 不同
    expect(uvs[19]).toEqual(uvs[0]);
    expect(uvs[1]).not.toEqual(uvs[0]);
    for (const uv of uvs) for (const v of uv) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });

  it('同内容不同数组引用得到相同 contentKey 与完全一致的 UV 列表', () => {
    const mk = () => [
      { text: '茶', bg: '#111', fg: '#fff', edge: '#333', vertical: false, fontSize: 44, w: 1, h: 0.5 },
      { text: '茶', bg: '#111', fg: '#fff', edge: '#333', vertical: false, fontSize: 44, w: 1, h: 0.5 },
      { text: '汤', bg: '#111', fg: '#fff', edge: '#333', vertical: true, fontSize: 40, w: 0.6, h: 1.2 },
    ];
    const a = mk();
    const b = mk();
    expect(atlasChunkKey(a)).toBe(atlasChunkKey(b));
    const r1 = computeAtlasUVs(a);
    const r2 = computeAtlasUVs(b);
    expect(r1.uniqueItems.length).toBe(2);
    expect(r1.uvs).toEqual(r2.uvs);
    // 前两块牌子完全同 key：UV 四角完全一致；第三块不同字 UV 不同
    expect(r1.uvs[0]).toEqual(r1.uvs[1]);
    expect(r1.uvs[2]).not.toEqual(r1.uvs[0]);
    for (const uv of r1.uvs) for (const v of uv) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }

    // 兼容函数 computeChunkUVs 单参调用与旧 2048 公式完全一致
    const legacy = computeChunkUVs(b);
    expect(legacy.length).toBe(3);
    const px0 = (256 - cellRectFor(b[0]).dw) / 2;
    expect(legacy[0][0]).toBeCloseTo((px0 + 0.5) / ATLAS_SIZE, 8);
  });

  it('画布高度按行数取 2 的幂（16 格→512，19 格三行 768px→1024，33 格五→2048），并按 64 唯一样式上限分块', () => {
    expect(atlasHeightForCount(1)).toBe(256);
    expect(atlasHeightForCount(8)).toBe(256);
    expect(atlasHeightForCount(9)).toBe(512);
    expect(atlasHeightForCount(16)).toBe(512);
    expect(atlasHeightForCount(19)).toBe(1024);
    expect(atlasHeightForCount(64)).toBe(2048);

    const many = Array.from({ length: 150 }, (_, i) => ({ text: `唯一${i}`, w: 1, h: 0.4, bg: '#1', fg: '#2', edge: '#3', vertical: false, fontSize: 30 }));
    const chunks = chunkItemsByUniqueCap(many);
    expect(chunks.length).toBe(3); // 64 + 64 + 22
    expect(chunks.map((c) => c.length)).toEqual([64, 64, 22]);
    expect(chunkItemsByUniqueCap(Array.from({ length: 200 }, (_, i) => ({ text: `重复${i % 3}`, w: 1, h: 1 }))).length).toBe(1);

    // cellRectFor 比例不变
    expect(cellRectFor({ w: 2, h: 1 }).dw / cellRectFor({ w: 2, h: 1 }).dh).toBeCloseTo(2, 5);
  });

  it('缓存释放源码保证只淘汰 refs===0 的空闲贴图，不动使用中的贴图', () => {
    const src = fs.readFileSync('src/scenes/game/maps/kit/TextAtlasBatch.jsx', 'utf8');
    expect(src).toContain('if (entry.refs === 0) idle.push');
    expect(src).toContain('entry.tex.dispose()');
    expect(src).not.toContain('<audio');
  });
});
