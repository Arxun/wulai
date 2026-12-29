import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  WIND_GRASS_STRIDE, WIND_GRASS_VERTEX_COLORS,
  createWindGrassMaterial, isDistantPineSpotClear, parseWindGrassPoints,
} from '../maps/kit/ch4FoliageRules';
import { routeSdf } from '../maps/kit/ch5Network';
import { getLuanshiPlacements } from '../maps/ch4-luanshi/placements';
import { getTingfengPlacements } from '../maps/ch4-tingfeng/placements';
import { getLuanshiPineBelt } from '../maps/ch4-luanshi/pineBelt';
import { getTingfengPineBelt } from '../maps/ch4-tingfeng/pineBelt';
import * as lhf from '../maps/ch4-luanshi/heightfield';
import * as thf from '../maps/ch4-tingfeng/heightfield';

describe('乱石坡/听风台植被与镜头遮挡契约（防百米黑草楔子、纯黑草、路上巨型松树剪纸回归）', () => {
  it('WindGrassField 材质走实例色 instanceColor，严禁开启 vertexColors 乘空 color 属性变黑草', () => {
    expect(WIND_GRASS_VERTEX_COLORS).toBe(false);
    const mat = createWindGrassMaterial();
    expect(mat.vertexColors).toBe(false);
    expect(mat.side).toBe(2); // THREE.DoubleSide
    mat.dispose();

    // 组件源码接线检查：WindGrassField 确实使用共享材质工厂与 4 步幅解析函数
    const src = readFileSync(new URL('../maps/kit/Ch4RidgeFx.jsx', import.meta.url), 'utf8');
    const fnBlock = src.slice(src.indexOf('export function WindGrassField'), src.indexOf('/* ---------------- 2.'));
    expect(fnBlock).toContain('createWindGrassMaterial()');
    expect(fnBlock).toContain('parseWindGrassPoints(points)');
    expect(fnBlock).not.toContain('vertexColors: true');
    expect(fnBlock).not.toContain('i * 5');
  });

  it('两张图草数组严格按每组 4 浮点 [x, y, z, scale]，解析后每株草贴地且缩放正常（绝无几十米巨草）', () => {
    const cases = [
      ['ch4-luanshi', getLuanshiPlacements().grass, lhf],
      ['ch4-tingfeng', getTingfengPlacements().grass, thf],
    ];
    for (const [id, grass, hf] of cases) {
      expect(grass.length % WIND_GRASS_STRIDE, `${id} grass 长度必须是 4 的倍数`).toBe(0);
      const entries = parseWindGrassPoints(grass);
      expect(entries.length).toBe(grass.length / 4);
      expect(entries.length).toBeGreaterThan(500);
      for (const e of entries) {
        expect(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.z)).toBe(true);
        expect(e.scale).toBeGreaterThan(0.3);
        expect(e.scale).toBeLessThanOrEqual(2.0);
        // 真实草株 y 必须贴近地形/地面高度（若错位把坐标 z 或缩放当 y 会偏差数十米）
        const dy = Math.min(Math.abs(e.y - hf.groundHeight(e.x, e.z)), Math.abs(e.y - hf.terrainHeight(e.x, e.z)));
        expect(dy, `${id} 草株 (${e.x},${e.y},${e.z}) 高度异常`).toBeLessThan(3.5);
      }

      // 对照证明：旧的 stride=5 误读在同一数组上确实会产生 >40 倍的离谱缩放
      let oldMaxSc = 0;
      for (let i = 0; i < Math.floor(grass.length / 5); i++) oldMaxSc = Math.max(oldMaxSc, Math.abs(grass[i * 5 + 3] || 1));
      expect(oldMaxSc).toBeGreaterThan(40);
    }
  });

  it('乱石坡远景松树带全部离可走路缘 >=15m、广场/桥净空 >=9m，不遮挡主路镜头', () => {
    const belt = getLuanshiPineBelt();
    expect(belt.length).toBeGreaterThanOrEqual(200);
    for (const it of belt) {
      expect(isDistantPineSpotClear(it.x, it.z, { groundHeight: lhf.groundHeight, cloudY: lhf.CLOUD_Y, walkLandSdf: lhf.walkLandSdf, routes: lhf.ROUTES, minRouteClear: 15, minPadClear: 9 })).toBe(true);
      expect(lhf.walkLandSdf(it.x, it.z)).toBeGreaterThanOrEqual(9);
      for (const r of lhf.ROUTES) expect(routeSdf(r, it.x, it.z)).toBeGreaterThanOrEqual(15);
    }
    // 主路中心线逐点检查 20m 内无任何大剪影松树
    for (let z = 108; z >= -108; z -= 2) {
      const x = lhf.pathX(z);
      for (const it of belt) {
        expect(Math.hypot(it.x - x, it.z - z)).toBeGreaterThan(16);
      }
    }
  });

  it('听风台远景松树带全部离可走路缘 >=15m、广场/桥净空 >=9m（旧版 35 棵直接插在路中央）', () => {
    const belt = getTingfengPineBelt();
    expect(belt.length).toBeGreaterThanOrEqual(180);
    for (const it of belt) {
      expect(isDistantPineSpotClear(it.x, it.z, { groundHeight: thf.groundHeight, cloudY: thf.CLOUD_Y, walkLandSdf: thf.walkLandSdf, routes: thf.ROUTES, minRouteClear: 15, minPadClear: 9 })).toBe(true);
      expect(thf.walkLandSdf(it.x, it.z)).toBeGreaterThanOrEqual(9);
      for (const r of thf.ROUTES) expect(routeSdf(r, it.x, it.z)).toBeGreaterThanOrEqual(15);
    }
  });
});
