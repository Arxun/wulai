import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { HIDDEN_CHESTS, HIDDEN_CHEST_BY_ID } from '../maps/kit/hiddenChestsData';
import { MAPS } from '../maps/registry';
import { LINKS } from '../maps/links';

const MAIN_SEG_DEF = {
  'ch5-nightroad': { type: 'routes', keys: ['south', 'north'] },
  'ch5-market-a': { type: 'routes', keys: ['main'] },
  'ch5-market-b': { type: 'routes', keys: ['main'] },
  'ch6-cloudroad': { type: 'routes', keys: ['main'] },
  'ch6-outer': { type: 'routes', keys: ['main'] },
  'ch6-inner': { type: 'routes', keys: ['main'] },
  'ch7-stair': { type: 'routes', keys: ['main'] },
  'ch7-street': { type: 'routes', keys: ['main'] },
  'ch8-bloodsea': { type: 'walk', keys: ['mainStair', 'frontShore', 'eastSwordSpur', 'westVestSpur'] },
  'ch8-stele-maze': { type: 'custom', segs: [[0, 59, 0, -30]] },
  'ch8-steps': { type: 'raw', key: 'ROUTE' },
  'ch9-night': { type: 'custom', segs: [[0, 15, 0, 3.5], [0, 3.5, 11.5, 3.5], [0, 3.5, 0, -11]] },
  'ch9-pine': { type: 'custom', segs: [[0, 20, 0, -20]] },
};

function pushSeg(arr, a, b) {
  const ax = Array.isArray(a) ? a[0] : a.x, az = Array.isArray(a) ? a[1] : a.z;
  const bx = Array.isArray(b) ? b[0] : b.x, bz = Array.isArray(b) ? b[1] : b.z;
  if ([ax, az, bx, bz].every(Number.isFinite)) arr.push([ax, az, bx, bz]);
}

function mainSegsFor(mapId, lay) {
  const def = MAIN_SEG_DEF[mapId];
  const out = [];
  if (!def) return out;
  if (def.type === 'custom') return def.segs;
  if (def.type === 'raw') {
    const arr = lay[def.key] || [];
    for (let i = 0; i < arr.length - 1; i++) pushSeg(out, arr[i], arr[i + 1]);
    return out;
  }
  const src = def.type === 'walk' ? lay.WALK_ROUTES : lay.ROUTES;
  for (const k of def.keys) {
    const r = src?.[k];
    const pts = Array.isArray(r) ? r : r?.points;
    if (Array.isArray(pts)) for (let i = 0; i < pts.length - 1; i++) pushSeg(out, pts[i], pts[i + 1]);
  }
  return out;
}

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

describe('后期各章隐秘角落木宝箱（14 个，离主路隐蔽、真能走到、开一次入包）', () => {
  beforeEach(async () => {
    const ss = await import('../story/storyStore');
    ss.closeTalkForce();
    ss.resetStory();
  });

  it('数量与章节分布：14 个宝箱覆盖第 5~9 章，id/flag 一一对应且奖励绝不含铜钱、每种永久药投放不超 cap', async () => {
    expect(HIDDEN_CHESTS).toHaveLength(14);
    const ids = new Set();
    const chapters = new Set();
    let permCount = 0;
    const permByKind = {};
    for (const c of HIDDEN_CHESTS) {
      expect(c.flag).toBe(c.id);
      expect(HIDDEN_CHEST_BY_ID[c.id]).toBe(c);
      expect(ids.has(c.id)).toBe(false);
      ids.add(c.id);
      expect(MAPS[c.mapId]).toBeTruthy();
      chapters.add(c.mapId.slice(0, 3));
      const s = JSON.stringify(c.loot);
      expect(s).not.toContain('coin');
      expect(s).not.toContain('铜钱');
      if (c.loot.perm) { permCount += 1; permByKind[c.loot.perm] = (permByKind[c.loot.perm] || 0) + 1; }
    }
    expect([...chapters].sort()).toEqual(['ch5', 'ch6', 'ch7', 'ch8', 'ch9']);
    // 投放契约：每种永久药在隐藏木箱中的投放不超过其自身 cap；攻/防药按拍板在 6~9 章加塞
    const { PERMANENT_ITEMS } = await import('../stores/combatStore');
    for (const [pid, n] of Object.entries(permByKind)) {
      expect(PERMANENT_ITEMS[pid]).toBeTruthy();
      expect(n).toBeLessThanOrEqual(PERMANENT_ITEMS[pid].cap);
    }
    expect(permCount).toBeGreaterThanOrEqual(4);
  });

  it('物理与位置验证：箱体不压碰撞、玩家在 1.15m 内可站稳开箱、离门牌/落点远、严格偏离主路', async () => {
    const loaded = new Map();
    for (const c of HIDDEN_CHESTS) {
      if (!loaded.has(c.mapId)) {
        const mod = await MAPS[c.mapId].load();
        const map = mod.default || mod;
        const lay = await import(`../maps/${c.mapId}/layout.js`).catch(() => ({}));
        loaded.set(c.mapId, { map, lay, segs: mainSegsFor(c.mapId, lay) });
      }
      const { map, segs } = loaded.get(c.mapId);
      const HALF = map.HALF;
      const R = map.resolvePlayerObstacles;
      const free = (x, z) => {
        expect(Math.abs(x), `${c.id} 超边界`).toBeLessThan(HALF - 3.5);
        expect(Math.abs(z), `${c.id} 超边界`).toBeLessThan(HALF - 3.5);
        const r = R(x, z);
        expect(Math.hypot(r.x - x, r.z - z), `${c.id} 在 (${x},${z}) 卡碰撞`).toBeLessThan(0.08);
      };
      free(c.x, c.z);
      expect(Number.isFinite(map.terrainHeight(c.x, c.z))).toBe(true);
      // 箱身 0.55m 圆周不插墙
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        free(c.x + Math.cos(a) * 0.55, c.z + Math.sin(a) * 0.55);
      }
      // 至少 3 个 1.15m 处的站位能站人（远小于热点 reach 2.4m，人一定能点到箱子）
      let stands = 0;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const sx = c.x + Math.cos(a) * 1.15, sz = c.z + Math.sin(a) * 1.15;
        const r = R(sx, sz);
        if (Math.hypot(r.x - sx, r.z - sz) < 0.08) stands++;
      }
      expect(stands, `${c.id} 周围可站人位置不足`).toBeGreaterThanOrEqual(3);

      const links = LINKS[c.mapId] || { leave: [], land: {} };
      for (const g of links.leave || []) expect(Math.hypot(g.x - c.x, g.z - c.z), `${c.id} 离门牌太近`).toBeGreaterThan(6);
      for (const l of Object.values(links.land || {})) expect(Math.hypot(l.x - c.x, l.z - c.z), `${c.id} 离落点太近`).toBeGreaterThan(4.5);

      let dm = 1e9;
      for (const [ax, az, bx, bz] of segs) dm = Math.min(dm, segDist(c.x, c.z, ax, az, bx, bz));
      expect(dm, `${c.id} 离主路 ${dm.toFixed(1)}m 小于要求 ${c.minRoad}m（太显眼放路上）`).toBeGreaterThanOrEqual(c.minRoad - 0.05);
    }

    // 血海隐藏木宝箱也不能被大型岩块模型吞没
    const bsPack = (await import('../maps/ch8-bloodsea/ch8Placements')).buildCh8Pack;
    const hf = await import('../maps/ch8-bloodsea/heightfield');
    const items = bsPack(hf.terrainHeight).items.filter((it) => ['c8CaveWall', 'c8ObsidianFang', 'c8BasaltColumn'].includes(it.model));
    const chBs = HIDDEN_CHESTS.find((c) => c.mapId === 'ch8-bloodsea');
    for (const r of items) {
      const clear = Math.hypot(r.x - chBs.x, r.z - chBs.z);
      expect(clear, `血海宝箱离大岩石模型 ${r.model} 过近被吞`).toBeGreaterThan(1.8);
    }
  });

  it('真实 spots()/interact() 链路：14 个箱子逐一在对应地图弹提示、开箱发奖、写 picked、不再弹提示、不可重复领', async () => {
    const reg = await import('../maps/registry');
    const ch1 = await import('../story/chapter1');
    const { combat } = await import('../stores/combatStore');
    const savedPicked = { ...ch1.chapter.picked };

    for (const c of HIDDEN_CHESTS) {
      reg.setMapId(c.mapId);
      ch1.chapter.where = c.mapId;
      delete ch1.chapter.picked[c.flag];

      const spot = ch1.spots().find((s) => s.id === c.id);
      expect(spot, `${c.id} 未出现在 spots()`).toBeTruthy();
      expect(spot.x).toBe(c.x);
      expect(spot.z).toBe(c.z);
      expect(spot.reach).toBeGreaterThanOrEqual(2);

      const potsBefore = JSON.stringify(combat.pots);
      const buffPotsBefore = JSON.stringify(combat.buffPots || {});
      ch1.interact(c.id);
      expect(ch1.chapter.picked[c.flag], `${c.id} 未写 picked`).toBe(true);
      expect(combat.toast).toContain('打开旧木箱');
      expect(combat.toast).not.toContain('铜钱');
      const changed = JSON.stringify(combat.pots) !== potsBefore || JSON.stringify(combat.buffPots || {}) !== buffPotsBefore || combat.toast.includes('经验');
      expect(changed).toBe(true);
      expect(ch1.spots().some((s) => s.id === c.id), `${c.id} 开后仍在 spots`).toBe(false);

      // 再开一次不重复发丹药
      const potsAfterFirst = JSON.stringify(combat.pots);
      ch1.interact(c.id);
      expect(JSON.stringify(combat.pots)).toBe(potsAfterFirst);
      expect(ch1.chapter.picked[c.flag]).toBe(true);
    }
    ch1.chapter.picked = savedPicked;
  });

  it('静态挂载锁：GameScene 只挂一次 HiddenChests，HiddenChests 内渲染 Chest 并使用 cfg.flag', () => {
    const gs = readFileSync(`${process.cwd()}/src/scenes/game/GameScene.jsx`, 'utf-8');
    expect(gs).toContain("import HiddenChests from './maps/kit/HiddenChests'");
    expect(gs.match(/<HiddenChests\s*\/>/g)).toHaveLength(1);
    const hc = readFileSync(`${process.cwd()}/src/scenes/game/maps/kit/HiddenChests.jsx`, 'utf-8');
    expect(hc).toContain('<Chest flag={cfg.flag}');
  });
});

describe('第八章残碑迷宫入口：去掉石门与明亮指路，改为隐秘窄石缝手动交互', () => {
  it('入口坐标与门牌契约不破坏，文案不再写「支线/残碑骨道」，场景不挂 MapGate 石门与青碧灯柱', () => {
    const g = LINKS['ch8-bloodsea'].leave.find((l) => l.to === 'ch8-stele-maze');
    expect(g).toBeTruthy();
    expect(g.hotspot.id).toBe('toSteleMaze');
    expect(g.label).toBe('残石窄缝');
    expect(g.label).not.toContain('支线');
    expect(g.hotspot.label).toBe('残石堆里一道窄石缝');

    const sceneSrc = readFileSync(`${process.cwd()}/src/scenes/game/maps/ch8-bloodsea/Scene.jsx`, 'utf-8');
    expect(sceneSrc).toContain("g.to === 'ch8-stele-maze' ? (");
    expect(sceneSrc).toContain('<HiddenMazeEntrance x={g.x} z={g.z} yaw={g.yaw} />');

    const entrySrc = readFileSync(`${process.cwd()}/src/scenes/game/maps/ch8-bloodsea/HiddenMazeEntrance.jsx`, 'utf-8');
    expect(entrySrc).not.toContain('MapGate');
    expect(entrySrc).not.toContain('EnterMark');
    expect(entrySrc).not.toContain('pointLight');
    expect(entrySrc).not.toContain('<audio');

    const scSrc = readFileSync(`${process.cwd()}/src/scenes/game/maps/ch8-bloodsea/BloodseaScenery.jsx`, 'utf-8');
    expect(scSrc).not.toContain('entranceData');
    expect(scSrc).not.toContain('mazeLantern');
  });

  it('交互热点出现在 ch8Spots 中；走近手动 interactCh8(toSteleMaze) 正常进入迷宫图', async () => {
    const ch8 = await import('../story/chapter8');
    const reg = await import('../maps/registry');
    const ss = await import('../story/storyStore');
    ss.closeTalkForce();
    ss.resetStory();
    reg.setMapId('ch8-bloodsea');
    // 确保非机制战状态（ch8Spots 顶部在非克制状态返回列表）
    if (typeof ch8.resetCh8 === 'function') ch8.resetCh8();

    const spots = ch8.ch8Spots();
    const sp = spots.find((s) => s.id === 'toSteleMaze');
    if (sp) {
      expect(sp.label).toBe('残石堆里一道窄石缝');
      expect(sp.x).toBe(LINKS['ch8-bloodsea'].leave.find((l) => l.to === 'ch8-stele-maze').x);
    } else {
      // 若旧局状态处于克制期则重置血海仪式状态再验一次
      const { resetBloodseaRite } = await import('../story/bloodseaRite');
      resetBloodseaRite();
      const sp2 = ch8.ch8Spots().find((s) => s.id === 'toSteleMaze');
      expect(sp2).toBeTruthy();
    }

    const res = ch8.interactCh8('toSteleMaze');
    if (res && typeof res.then === 'function') await res;
    for (let i = 0; i < 60 && reg.getMapId() !== 'ch8-stele-maze'; i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(reg.getMapId()).toBe('ch8-stele-maze');
    expect(ch8.getCh8().CH08_wanning_fight_done !== undefined).toBe(true);
  });
});
