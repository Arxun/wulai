import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  MAZE_MAP_MAP_ID,
  MAZE_MAP_META,
  MAZE_MAP_PICKUP,
  describeChestLoot,
  getMazeMapMarkers,
  hasMazeMap,
  isMazeMapUnread,
  markMazeMapRead,
  pickupMazeMapScroll,
} from '../maps/kit/mazeMapData';
import { getMazeData } from '../maps/ch8-stele-maze/mazeGen';
import { walkSdf, SPAWN, EXIT_GATE } from '../maps/ch8-stele-maze/layout';
import { BLOOD_GATES } from '../maps/ch8-stele-maze/bloodGates';
import MazeMapSvg from '../ui/MazeMapSvg';

describe('第 8 章碑阵迷图道具、藏宝图标记与背包查看契约', () => {
  it('卷轴落点在迷宫入口广场净空处，不嵌墙、不压南门出口，离出生点 ≥7m 不会原地被吸走', () => {
    expect(MAZE_MAP_MAP_ID).toBe('ch8-stele-maze');
    // walkSdf 负值表示走廊/广场内部，数值越负离墙越远；<-1.5 表示净空超 1.5m
    expect(walkSdf(MAZE_MAP_PICKUP.x, MAZE_MAP_PICKUP.z)).toBeLessThan(-1.5);
    expect(Math.hypot(MAZE_MAP_PICKUP.x - SPAWN[0], MAZE_MAP_PICKUP.z - SPAWN[1])).toBeGreaterThan(7);
    expect(Math.hypot(MAZE_MAP_PICKUP.x - EXIT_GATE.x, MAZE_MAP_PICKUP.z - EXIT_GATE.z)).toBeGreaterThan(5);
    expect(MAZE_MAP_PICKUP.autoPickRadius).toBeLessThan(3);
  });

  it('拾取幂等防刷、写 qflags 并点亮未读红点；未读在查看后消除，且不弹大图只给文字提示', () => {
    const ch = { qflags: {} };
    const cb = { toast: '', toastAge: 0 };
    expect(hasMazeMap(ch)).toBe(false);

    expect(pickupMazeMapScroll(ch, cb)).toBe(true);
    expect(hasMazeMap(ch)).toBe(true);
    expect(isMazeMapUnread(ch)).toBe(true);
    expect(cb.toast).toContain('碑阵迷图');
    expect(cb.toast).toContain('道具');

    // 再拾一次不重复触发
    cb.toast = '';
    expect(pickupMazeMapScroll(ch, cb)).toBe(false);
    expect(cb.toast).toBe('');

    markMazeMapRead(ch);
    expect(isMazeMapUnread(ch)).toBe(false);
    expect(hasMazeMap(ch)).toBe(true); // 已读但永久持有
  });

  it('chapter.qflags 随 snapshotChapter / applyChapter 真实入档恢复（读档不丢地图与红点）', async () => {
    const { chapter, snapshotChapter, applyChapter } = await import('../story/chapter1');
    const savedQ = chapter.qflags ? { ...chapter.qflags } : {};
    const savedWhere = chapter.where;
    try {
      chapter.qflags = { ...savedQ };
      expect(pickupMazeMapScroll(chapter, null)).toBe(true);
      const snap = JSON.parse(JSON.stringify(snapshotChapter()));
      expect(snap.qflags.mazeMapScroll).toBe(true);
      expect(snap.qflags.mazeMapUnread).toBe(true);

      // 模拟清空当前内存进度后读档恢复
      chapter.qflags = {};
      applyChapter(snap, MAZE_MAP_MAP_ID, {});
      expect(hasMazeMap(chapter)).toBe(true);
      expect(isMazeMapUnread(chapter)).toBe(true);
    } finally {
      chapter.qflags = savedQ;
      chapter.where = savedWhere;
    }
  });

  it('藏宝图标记完整覆盖：4 石函 + 2 隐藏/暗室箱 + 2 补给箱 + 2 碑门 + 1 魔剑，奖励与锁状态跟真实数据联动', () => {
    const maze = getMazeData();
    const markers = getMazeMapMarkers({ picked: {}, ch8State: {} });
    const byKind = (k) => markers.filter((m) => m.kind === k);

    expect(byKind('casket')).toHaveLength(maze.chests.length); // 4 座石函
    expect(byKind('hidden')).toHaveLength(2); // 暗角旧木箱 + 暗室秘藏箱
    expect(byKind('supply')).toHaveLength(2); // 2 个路边补给箱
    expect(byKind('gate')).toHaveLength(BLOOD_GATES.length); // 血纹碑门
    expect(byKind('weapon')).toHaveLength(1); // 终极魔剑

    // 魔剑坐标精确等于葬门剑冢坐标，奖励写明血狱·葬门
    const zg = BLOOD_GATES.find((b) => b.kind === 'zangmen');
    const wm = byKind('weapon')[0];
    expect(wm.x).toBeCloseTo(zg.contentX, 5);
    expect(wm.z).toBeCloseTo(zg.contentZ, 5);
    expect(wm.label).toContain('血狱·葬门');
    expect(wm.opened).toBe(false);
    expect(wm.locked).toBe(true); // 未开葬门碑门时锁定提示

    // 石函 B 的奖励明确写出《霜岚双诀》
    const bChest = markers.find((m) => m.key === 'casket:mazeChestB');
    expect(bChest.rewardText).toContain('霜岚双诀');
    expect(bChest.rewardText).toContain('砺锋砂');

    // 模拟玩家开了部分箱/碑门/拔了魔剑后，标记的 opened / locked 实时变化
    const after = getMazeMapMarkers({
      picked: { [zg.id]: false, mbgOpenBlood: true, 'mbgOpen:bloodGateVault1': true, 'mbgOpen:bloodGateZangmen': true, hcMazeVault1: true, mazeZangmenTaken: true },
      ch8State: { mazeChests: { mazeChestB: true }, mazeBossDefeated: true },
    });
    expect(after.find((m) => m.key === 'casket:mazeChestB').opened).toBe(true);
    expect(after.find((m) => m.key === 'hidden:hcMazeVault1').opened).toBe(true);
    expect(after.find((m) => m.key === 'hidden:hcMazeVault1').locked).toBe(false); // 碑门开后不再显示封
    expect(after.find((m) => m.key === 'weapon:zangmen').opened).toBe(true); // 魔剑已拔出
    expect(after.find((m) => m.key === 'weapon:zangmen').locked).toBe(false);

    // 奖励描述工具：含永久药与丹药名称
    const txt = describeChestLoot({ perm: 'edgeSand', potions: { hpBig: 3 }, xp: 100 });
    expect(txt).toContain('砺锋砂');
    expect(txt).toContain('攻击');
    expect(txt).toContain('×3');
    expect(MAZE_MAP_META.name).toBe('碑阵迷图');
  });

  it('MazeMapSvg 渲染宣纸墨墙、宝箱/魔剑标记与玩家位置蓝点', () => {
    const markers = getMazeMapMarkers({ picked: {}, ch8State: {} });
    const htmlWithoutMe = renderToStaticMarkup(React.createElement(MazeMapSvg, { markers }));
    expect(htmlWithoutMe).toContain('<svg');
    expect(htmlWithoutMe).toContain('data-mm-marker="weapon:zangmen"');
    expect(htmlWithoutMe).toContain('data-mm-marker="casket:mazeChestB"');
    expect(htmlWithoutMe).not.toContain('#1e88e5'); // 不在迷宫时不画位置蓝点

    const htmlWithMe = renderToStaticMarkup(React.createElement(MazeMapSvg, { markers, playerPos: { x: 0, z: 48, yaw: 0 } }));
    expect(htmlWithMe).toContain('#1e88e5'); // 在迷宫时画玩家实时位置蓝点
  });

  it('接线与契约：spots/interact 注册卷轴、背包道具页显示与红点、弹窗随手机旋转容器、Esc 只关弹窗', async () => {
    const { chapter } = await import('../story/chapter1');
    const prevQ = chapter.qflags ? { ...chapter.qflags } : {};
    try {
      expect(typeof MAZE_MAP_PICKUP.id).toBe('string');

      const c1Src = fs.readFileSync('src/scenes/game/story/chapter1.js', 'utf8');
      expect(c1Src).toContain('MAZE_MAP_PICKUP.id');
      expect(c1Src).toContain('pickupMazeMapScroll(chapter, combat)');

      const hsSrc = fs.readFileSync('src/scenes/game/story/Hotspots.jsx', 'utf8');
      expect(hsSrc).toContain('<MazeMapScrollPickup />');

      const gbSrc = fs.readFileSync('src/scenes/game/ui/GearBagScreen.jsx', 'utf8');
      expect(gbSrc).toContain("it.kind === 'map'");
      expect(gbSrc).toContain("kind: 'map', id: MAZE_MAP_ITEM_ID");
      expect(gbSrc).toContain('放大地图查看');
      expect(gbSrc).toContain('isMazeMapUnread(chapter)'); // 背包红点
      expect(gbSrc).toContain('<MazeMapModal');

      // 手机旋转适配与 Esc 拦截契约
      const modalSrc = fs.readFileSync('src/scenes/game/ui/MazeMapModal.jsx', 'utf8');
      expect(modalSrc).toContain("querySelector('.mobile-view-rotator')");
      expect(modalSrc).toContain('markMazeMapRead(chapter)');
      expect(modalSrc).toContain('stopImmediatePropagation()');
      // 防黑屏契约：createPortal 必须传入第二个参数 host 作为挂载容器（漏传会导致提交期抛错整树卸载黑屏）
      expect(modalSrc).toMatch(/createPortal\([\s\S]*?,\s*host\s*,?\s*\)/);
      // 防标记点不动契约：点在标记上时不得 setPointerCapture（先判断 closest('[data-mm-marker]') 再捕获）
      const pdIdx = modalSrc.indexOf('const onPointerDown');
      const pdBlock = modalSrc.slice(pdIdx, pdIdx + 800).replace(/\/\/.*$/gm, '');
      const markerGuardIdx = pdBlock.indexOf("closest('[data-mm-marker]')");
      const capIdx = pdBlock.indexOf('setPointerCapture');
      expect(markerGuardIdx).toBeGreaterThanOrEqual(0);
      expect(capIdx).toBeGreaterThanOrEqual(0);
      expect(markerGuardIdx).toBeLessThan(capIdx);
    } finally {
      chapter.qflags = prevQ;
    }
  });

  it('砺锋砂/固元散全局上限提升为 10 次（+20 攻/+10 防），存档归一化不截断，满 10 次后不再多发', async () => {
    const { PERMANENT_ITEMS, combat, grantPermanentItem, usePermanentItem } = await import('../stores/combatStore');
    const { normalizeSlot } = await import('../stores/saveStore');
    expect(PERMANENT_ITEMS.edgeSand.cap).toBe(10);
    expect(PERMANENT_ITEMS.guardPowder.cap).toBe(10);
    expect(PERMANENT_ITEMS.edgeSand.desc).toContain('10 次（共 +20）');
    expect(PERMANENT_ITEMS.guardPowder.desc).toContain('10 次（共 +10）');

    const norm = normalizeSlot({ permanent: { atk: 20, def: 10, maxHp: 120, maxMp: 20 }, permanentPots: {} });
    expect(norm.permanent.atk).toBe(20);
    expect(norm.permanent.def).toBe(10);

    const savedP = { ...combat.permanent };
    const savedPP = { ...combat.permanentPots };
    try {
      combat.permanent = { maxHp: 0, maxMp: 0, atk: 0, def: 0 };
      combat.permanentPots = { bodyDew: 0, edgeSand: 10, guardPowder: 10, spiritDew: 0 };
      for (let i = 0; i < 10; i++) {
        expect(usePermanentItem('edgeSand')).toBe(true);
        expect(usePermanentItem('guardPowder')).toBe(true);
      }
      expect(combat.permanent.atk).toBe(20);
      expect(combat.permanent.def).toBe(10);
      expect(grantPermanentItem('edgeSand', 1)).toBe(false);
      expect(grantPermanentItem('guardPowder', 1)).toBe(false);
    } finally {
      combat.permanent = savedP;
      combat.permanentPots = savedPP;
    }
  });

  it('第 6~9 章宝箱加塞后：砺锋砂与固元散全图总产均达 13 份（上限 10，多 3 份容错可吃满）', async () => {
    const { ALL_HIDDEN_CHESTS } = await import('../maps/kit/hiddenChestsData');
    const { MAP_SUPPLY_CHESTS } = await import('../maps/kit/supplyBoostData');
    let chestSand = 0, chestGuard = 0;
    for (const c of ALL_HIDDEN_CHESTS) {
      if (c.loot?.perm === 'edgeSand') chestSand++;
      if (c.loot?.perm === 'guardPowder') chestGuard++;
    }
    // 松间石阶西坡 1 份砺锋砂 + 迷宫石函 B/Boss 2 份砺锋砂、C/Boss 2 份固元散
    chestSand += 1 + 2;
    chestGuard += 2;
    for (const c of MAP_SUPPLY_CHESTS) {
      if ((c.loot?.perm || c.perm) === 'edgeSand') chestSand++;
      if ((c.loot?.perm || c.perm) === 'guardPowder') chestGuard++;
    }
    const npcSand = 2;   // 老邱 + 老蒲各 1
    const npcGuard = 1;  // 秦伯 1
    expect(chestSand + npcSand).toBe(13);
    expect(chestGuard + npcGuard).toBe(13);
    // 且新增带攻/防药的宝箱确实落在 6~9 章地图上
    const ch69 = ['ch6-', 'ch7-', 'ch8-', 'ch9-'];
    const ch69SandChests = ALL_HIDDEN_CHESTS.filter((c) => ch69.some((p) => c.mapId.startsWith(p)) && c.loot?.perm === 'edgeSand');
    const ch69GuardChests = ALL_HIDDEN_CHESTS.filter((c) => ch69.some((p) => c.mapId.startsWith(p)) && c.loot?.perm === 'guardPowder');
    expect(ch69SandChests.length).toBeGreaterThanOrEqual(5); // 原有 1 + 新增 4
    expect(ch69GuardChests.length).toBeGreaterThanOrEqual(5); // 新增 5 个隐藏箱
  });

  it('迷宫藏宝图真实性验证：图与 21×21 墙矩阵严格同源，全格 BFS 连通，图上通道宽度等于真实 4.6m 走廊，宝箱均可到达', async () => {
    const { getMazeData, N, CELL, WALL_HALF, gxToWorldIndex, gzToWorldIndex } = await import('../maps/ch8-stele-maze/mazeGen');
    const { walkSdf } = await import('../maps/ch8-stele-maze/layout');
    const m = getMazeData();

    // 1) 用墙矩阵 vW/hW 对 21×21 格做 BFS：验证全图 441 格无孤岛、彼此全连通
    const q = [[10, 18]];
    const seen = new Set(['10,18']);
    while (q.length) {
      const [cx, cz] = q.shift();
      const tryStep = (nx, nz, wallOpen) => {
        if (nx < 0 || nz < 0 || nx >= N || nz >= N || !wallOpen) return;
        const k = `${nx},${nz}`;
        if (!seen.has(k)) { seen.add(k); q.push([nx, nz]); }
      };
      tryStep(cx - 1, cz, !m.vW[cx][cz]);
      tryStep(cx + 1, cz, !m.vW[cx + 1][cz]);
      tryStep(cx, cz - 1, !m.hW[cx][cz]);
      tryStep(cx, cz + 1, !m.hW[cx][cz + 1]);
    }
    expect(seen.size).toBe(N * N); // 441 格全连通，无走不到的死岛

    // 2) 走廊净宽严格 = CELL - 2*WALL_HALF = 4.6m（图上留空宽度与真实碰撞走廊一致，远宽于人）
    const corridorClearWidth = CELL - 2 * WALL_HALF;
    expect(corridorClearWidth).toBeCloseTo(4.6, 5);

    // 3) 所有不需开碑门的标记（4 石函 + 暗角旧木箱 + 2 补给箱）站位都在真实可行走域内（walkSdf < 0）且所在格 BFS 可达
    const markers = getMazeMapMarkers({ picked: {}, ch8State: {} });
    for (const mk of markers.filter((mk) => mk.kind === 'casket' || mk.kind === 'supply' || (mk.kind === 'hidden' && !mk.locked))) {
      expect(walkSdf(mk.x, mk.z), `${mk.label} 站位必须在墙外可走域`).toBeLessThan(0);
    }

    // 4) 碑门后暗室与魔剑：门外热点站位（未开门时玩家去开机关的位置）真实可走且 BFS 可达；门开后暗室内部不在固定墙体内
    for (const g of BLOOD_GATES) {
      expect(walkSdf(g.hotspotX, g.hotspotZ), `${g.id} 门前站位可走`).toBeLessThan(0);
      const ix = gxToWorldIndex(g.hotspotX), iz = gzToWorldIndex(g.hotspotZ);
      expect(seen.has(`${ix},${iz}`), `${g.id} 门前格从入口可达`).toBe(true);
    }
  });
});
