import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LINKS } from '../maps/links';
import { MAPS } from '../maps/registry';
import { CH4_MODELS, CH4_MODEL_SIZE } from '../maps/kit/ch4Models';
import { runCh4GeometrySpecs } from '../maps/kit/ch4GeometryRunner';
import * as luanshi from '../maps/ch4-luanshi/heightfield';
import * as tingfeng from '../maps/ch4-tingfeng/heightfield';
import { resolvePlayerObstacles as lHit } from '../maps/ch4-luanshi/obstacles';
import { resolvePlayerObstacles as tHit } from '../maps/ch4-tingfeng/obstacles';
import { getLuanshiPlacements } from '../maps/ch4-luanshi/placements';
import { getTingfengPlacements } from '../maps/ch4-tingfeng/placements';
import { luanshiMonsters } from '../maps/ch4-luanshi/spawns';
import { tingfengMonsters } from '../maps/ch4-tingfeng/spawns';
import { CARVE, LOOK, SIGN, WIND1 } from '../maps/ch4-luanshi/layout';
import { BROKEN, DECK, STONE, WIND2, WIND3, ASK_DOWN_GUIDE_LIGHTS } from '../maps/ch4-tingfeng/layout';
import { MONSTER_KINDS } from '../monsters/kinds';
import { allStoryPointCoords } from '../story/storyPointCast';

const ROOT = process.cwd();

/** 网格 BFS（从南门落点出发），验证所有 POI、land、leave 均在同一连通域内（多路互通、不断路、不孤岛）。 */
function bfsReachable(mapMod, hitFn, startXZ, maxHalf) {
  const step = 0.5;
  const n = Math.floor((maxHalf * 2) / step);
  const key = (ix, iz) => ix * 4096 + iz;
  const idxOf = (v) => Math.round((v + maxHalf) / step);
  const toWorld = (i) => i * step - maxHalf;
  const free = (x, z) => {
    if (Math.abs(x) > maxHalf - 5 || Math.abs(z) > maxHalf - 5) return false;
    const r = hitFn(x, z);
    return Math.hypot(r.x - x, r.z - z) < 0.08;
  };
  const sx = idxOf(startXZ[0]), sz = idxOf(startXZ[1]);
  const seen = new Set([key(sx, sz)]);
  const queue = [[sx, sz]];
  for (let head = 0; head < queue.length; head++) {
    const [ix, iz] = queue[head];
    const nb = [[ix + 1, iz], [ix - 1, iz], [ix, iz + 1], [ix, iz - 1]];
    for (const [nx, nz] of nb) {
      if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue;
      const k = key(nx, nz);
      if (seen.has(k)) continue;
      if (!free(toWorld(nx), toWorld(nz))) continue;
      seen.add(k);
      queue.push([nx, nz]);
    }
  }
  return {
    size: seen.size,
    near(tx, tz, radius = 1.5) {
      const rr = Math.ceil(radius / step);
      const cx = idxOf(tx), cz = idxOf(tz);
      for (let dx = -rr; dx <= rr; dx++) {
        for (let dz = -rr; dz <= rr; dz++) {
          if (seen.has(key(cx + dx, cz + dz))) return true;
        }
      }
      return false;
    },
  };
}

describe('第四章乱石坡 / 断碑岭·听风台重制契约', () => {
  it('不增删改地图列表与坐标：POI、links 落点/出口、引路光点、地图 label 与 HALF 保持原值', () => {
    expect(Object.keys(MAPS).filter((id) => id.startsWith('ch4-')).sort()).toEqual(['ch4-luanshi', 'ch4-qingshan', 'ch4-tingfeng']);
    expect(luanshi.HALF).toBe(120);
    expect(tingfeng.HALF).toBe(100);
    expect(LOOK).toEqual({ x: -5.4, z: 86 });
    expect(WIND1).toEqual({ x: -4.4, z: 58 });
    expect(CARVE).toEqual({ x: 5.2, z: 12, yaw: -1.1 });
    expect(SIGN).toEqual({ x: -4.6, z: -36, yaw: 0.6 });
    expect(WIND2).toEqual({ x: 4.8, z: 36 });
    expect(BROKEN).toEqual({ x: 5.1, z: 28, yaw: 0.35 });
    expect(STONE).toEqual({ x: -14.8, z: -35.6 });
    expect(DECK).toEqual({ x: -11.6, z: -38 });
    expect(WIND3).toEqual({ x: -10.4, z: -38 });
    expect(ASK_DOWN_GUIDE_LIGHTS).toHaveLength(12);
    expect(ASK_DOWN_GUIDE_LIGHTS[0]).toEqual([0, -84]);
    expect(ASK_DOWN_GUIDE_LIGHTS[11]).toEqual([-9, -34.5]);

    expect(LINKS['ch4-luanshi'].leave.map((g) => [g.x, g.z, g.to])).toEqual([[0, 114, 'huangshan'], [0.2, -114, 'ch4-tingfeng']]);
    expect(LINKS['ch4-tingfeng'].leave.map((g) => [g.x, g.z, g.to])).toEqual([
      [0, 94, 'ch4-luanshi'], [0, -94, 'ch4-qingshan'], [-18.2, -40.5, 'ch5-nightroad'],
    ]);
  });

  it('地图描述符严格 19 键且 groundMeshHeight 为 null，env label 与注册表一致', async () => {
    const { default: lm } = await import('../maps/ch4-luanshi/map');
    const { default: tm } = await import('../maps/ch4-tingfeng/map');
    expect(Object.keys(lm)).toHaveLength(19);
    expect(Object.keys(tm)).toHaveLength(19);
    expect(lm.groundMeshHeight).toBeNull();
    expect(tm.groundMeshHeight).toBeNull();
    expect(lm.MAP_ENV.label).toBe(MAPS['ch4-luanshi'].label);
    expect(tm.MAP_ENV.label).toBe(MAPS['ch4-tingfeng'].label);
    // 第四程没有大雾：雾 near >= 150 保证中远景可见
    expect(lm.MAP_ENV.fog[1]).toBeGreaterThanOrEqual(150);
    expect(tm.MAP_ENV.fog[1]).toBeGreaterThanOrEqual(150);
  });

  it('多路摊开：两张图所有 POI、落点、出口都同属一个大连通域，且存在支路回环广场可走面积', () => {
    const lr = bfsReachable(luanshi, lHit, [LINKS['ch4-luanshi'].land.south.x, LINKS['ch4-luanshi'].land.south.z], luanshi.HALF);
    for (const [k, l] of Object.entries(LINKS['ch4-luanshi'].land)) expect(lr.near(l.x, l.z), `luanshi land.${k}`).toBe(true);
    for (const g of LINKS['ch4-luanshi'].leave) expect(lr.near(g.x, g.z), `luanshi gate ${g.to}`).toBe(true);
    for (const p of [LOOK, WIND1, CARVE, SIGN]) expect(lr.near(p.x, p.z), `luanshi POI ${p.x},${p.z}`).toBe(true);
    // 东环大环线中点不依赖主路可达（从南落点 BFS 能到东侧环外点，证明多路而非单线）
    expect(lr.near(luanshi.pathX(66) + 8.6, 66, 2.0), '东环大环线可到达').toBe(true);
    expect(lr.near(luanshi.pathX(-38) + 8.2, -38, 2.0), '北段内环可到达').toBe(true);
    expect(lr.size * 0.25).toBeGreaterThan(1800); // 0.5m 网格每格 0.25m²：净可走面积 >1800m²（单条 6m 窄路仅约 1300m²）

    const tr = bfsReachable(tingfeng, tHit, [LINKS['ch4-tingfeng'].land.south.x, LINKS['ch4-tingfeng'].land.south.z], tingfeng.HALF);
    for (const [k, l] of Object.entries(LINKS['ch4-tingfeng'].land)) expect(tr.near(l.x, l.z), `tingfeng land.${k}`).toBe(true);
    for (const g of LINKS['ch4-tingfeng'].leave) expect(tr.near(g.x, g.z), `tingfeng gate ${g.to}`).toBe(true);
    for (const p of [WIND2, BROKEN, STONE, DECK, WIND3]) expect(tr.near(p.x, p.z), `tingfeng POI ${p.x},${p.z}`).toBe(true);
    // 东侧绕岭环（不经过跨沟桥的陆路）可达
    expect(tr.near(5.8, -26.0, 2.0), '东绕岭走廊可达').toBe(true);
    expect(tr.size * 0.25).toBeGreaterThan(1600);
    // 旧档迁移坐标本身即可站、不位移、不在种子圈内
    const m1 = tHit(3.6, -26);
    expect(Math.hypot(m1.x - 3.6, m1.z + 26)).toBeLessThan(0.1);
    expect(tingfeng.edgeOver(3.6, -26)).toBeLessThan(0);
    expect(Math.hypot(3.6 - DECK.x, -26 - DECK.z)).toBeGreaterThan(16);
    const m2 = lHit(-3.5, 70);
    expect(Math.hypot(m2.x + 3.5, m2.z - 70)).toBeLessThan(0.1);
  });

  it('所有碰撞盒/圆不覆盖人物立绘点、道人立牌点、POI 与引路光点', () => {
    const lCast = allStoryPointCoords('ch4-luanshi');
    for (const c of lCast) {
      const r = lHit(c.x, c.z);
      expect(Math.hypot(r.x - c.x, r.z - c.z), `luanshi cast ${c.x},${c.z}`).toBeLessThan(0.2);
    }
    const tCast = allStoryPointCoords('ch4-tingfeng');
    for (const c of tCast) {
      const r = tHit(c.x, c.z);
      expect(Math.hypot(r.x - c.x, r.z - c.z), `tingfeng cast ${c.x},${c.z}`).toBeLessThan(0.2);
    }
    for (const [x, z] of [[-13.4, -37.5], [-14.5, -35.3], [-11.4, -38.2]]) {
      const r = tHit(x, z);
      expect(Math.hypot(r.x - x, r.z - z)).toBeLessThan(0.2);
    }
    for (const [x, z] of ASK_DOWN_GUIDE_LIGHTS) {
      const r = tHit(x, z);
      expect(Math.hypot(r.x - x, r.z - z)).toBeLessThan(0.05);
    }
  });

  it('Scene 立绘唯一出口 Ch4Cast、保留必要 watcher/引路与门回调，全程零音效', () => {
    for (const dir of ['ch4-luanshi', 'ch4-tingfeng']) {
      const src = fs.readFileSync(path.join(ROOT, 'src/scenes/game/maps', dir, 'Scene.jsx'), 'utf8');
      expect(src).toContain('<Ch4Cast');
      expect(src).not.toContain('wanning-stand');
      expect(src).not.toContain('qingwu-stand');
      expect(src).not.toContain('HuangshanStory');
      expect(src).not.toContain('<audio');
      expect(src).not.toContain('new Audio(');
      expect(src).not.toContain('AudioContext');
    }
    const tfScene = fs.readFileSync(path.join(ROOT, 'src/scenes/game/maps/ch4-tingfeng/Scene.jsx'), 'utf8');
    expect(tfScene).toContain('TingfengStoryWatcher');
    expect(tfScene).toContain('AskDownGuideLights');
    expect(tfScene).toContain('onEnter={returnLuanshi}');
    expect(tfScene).toContain('onEnter={leaveTingfeng}');
    // 原木路路牌 MapGate 已撤，改为 askDown 后才亮起的传送法阵
    expect(tfScene).not.toContain('<MapGate {...TO_NIGHTROAD}');
    expect(tfScene).toContain('<TeleportMagicCircle');
    // 新共享渲染组件同样零音效且自定义 shader 均有固定 customProgramCacheKey
    const fxSrc = fs.readFileSync(path.join(ROOT, 'src/scenes/game/maps/kit/Ch4RidgeFx.jsx'), 'utf8');
    expect(fxSrc).not.toContain('<audio');
    expect(fxSrc).not.toContain('new Audio(');
    expect(fxSrc).toContain('customProgramCacheKey');
  });

  it('血棘魔剑稀缺性与刷怪集合不变：ch4 怪 drop.blood 为 0，spawns 仅 ridgebeast/windling', () => {
    expect(MONSTER_KINDS.ridgebeast.drop.blood || 0).toBe(0);
    expect(MONSTER_KINDS.windling.drop.blood || 0).toBe(0);
    expect(new Set(luanshiMonsters().map((m) => m.kind))).toEqual(new Set(['ridgebeast', 'windling']));
    expect(new Set(tingfengMonsters().map((m) => m.kind))).toEqual(new Set(['ridgebeast', 'windling']));
    expect(luanshiMonsters()).toHaveLength(12);
    expect(tingfengMonsters()).toHaveLength(12);
    for (const m of [...luanshiMonsters(), ...tingfengMonsters()]) {
      expect(Math.hypot(m.x - m.homeX, m.z - m.homeZ)).toBe(0);
    }
  });

  it('GitHub 新模型文件与 CREDITS 记录齐全（CC BY 4.0、来源库、实测尺寸、淘汰清单）', () => {
    const credits = fs.readFileSync(path.join(ROOT, 'public/models/ch4/CREDITS.md'), 'utf8');
    expect(credits).toContain('CC BY 4.0');
    expect(credits).toContain('lucas-martinic/polyfork-catalog');
    expect(credits).toContain('polyfork.dev/licensing');
    expect(credits).toContain('淘汰理由');
    for (const key of ['c4SuspensionBridge', 'c4ShrineNiche', 'c4DeadSnag', 'c4ExposedRoots', 'c4PaleBoulder', 'c4AndesiteBoulder']) {
      const rel = CH4_MODELS[key];
      expect(rel, key).toBeTruthy();
      expect(key.startsWith('c4')).toBe(true);
      expect(fs.existsSync(path.join(ROOT, 'public', rel))).toBe(true);
      const sz = CH4_MODEL_SIZE[key];
      expect(sz[0]).toBeGreaterThan(0);
      expect(sz[1]).toBeGreaterThan(0);
      expect(sz[2]).toBeGreaterThan(0);
      if (rel.startsWith('/models/ch4/')) expect(credits).toContain(path.basename(rel));
    }
  });

  it('空间哈希碰撞查询快速稳定，模型摆放与几何合批输出有效', () => {
    // 真实玩家逐帧小步移动查询（沿主脊走廊 ±6m 游走，含路缘碰撞推挤，2 万次应毫秒级完成）
    let px = 0, pz = 100;
    const t0 = performance.now();
    for (let i = 0; i < 20000; i++) {
      px += Math.sin(i * 0.73) * 0.35;
      pz += Math.cos(i * 0.31) * 0.35;
      if (Math.abs(pz) > 105) pz *= -0.8;
      const r = i % 2 ? lHit(px, pz) : tHit(px, pz);
      if (!Number.isFinite(r.x) || !Number.isFinite(r.z)) throw new Error('non-finite collision');
      if (r.hit) { px = r.x; pz = r.z; } // 撞墙停住不往深谷里连钻
    }
    expect(performance.now() - t0).toBeLessThan(900);

    const lp = getLuanshiPlacements();
    expect(getLuanshiPlacements()).toBe(lp); // 缓存同一引用
    expect(lp.instances.length).toBeGreaterThan(150);
    const res = runCh4GeometrySpecs(lp.specs.slice(0, 12), {
      yAt: luanshi.groundHeight, groundY: luanshi.groundHeight, terrainY: luanshi.terrainHeight,
      walkSdf: luanshi.walkLandSdf,
      spans: { lBridge: { ends: luanshi.L_BRIDGE.ends, length: luanshi.L_BRIDGE.length, width: luanshi.L_BRIDGE.width } },
      surfaces: { lBridge: luanshi.lBridgeDeckY },
      excludes: {},
    });
    expect(res.detailGeos.length).toBeGreaterThan(0);
    for (const g of res.detailGeos) {
      expect(g.attributes.position.count).toBeGreaterThan(0);
      expect(g.attributes.color).toBeTruthy();
      g.dispose();
    }
  });
});
