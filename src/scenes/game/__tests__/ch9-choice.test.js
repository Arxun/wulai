import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { LINKS } from '../maps/links';
import { MAPS, enterMap, getMapId } from '../maps/registry';
import { CHAPTER_PLATES, plateForMap } from '../story/chapterPlates';
import { chapter, interact, spots, snapshotChapter, applyChapter } from '../story/chapter1';
import { story, advanceTalk, choose, closeTalk, setCustomChoose, resetStory, currentLine, playLines } from '../story/storyStore';
import { combat, resetCombat } from '../stores/combatStore';
import { resetCh8, getCh8, completeCh8RetreatToWell } from '../story/chapter8';
import { ch9Rt, getCh9NpcColliders, XIE_POS, MOJIE_POS, LU_PLAN_POS } from '../story/chapter9RuntimeData';
import { summonVehicleForPlayer, vehicle, parkVehicleOnMap } from '../vehicles/runtime';
import { MONSTER_KINDS } from '../monsters/kinds';
import { MONSTER_RIG } from '../monsters/monsterGlb';

import * as WL from '../maps/ch9-well/layout';
import * as WH from '../maps/ch9-well/heightfield';
import { resolvePlayerObstacles as wellResolve } from '../maps/ch9-well/obstacles';

import * as NL from '../maps/ch9-night/layout';
import * as NH from '../maps/ch9-night/heightfield';
import { resolvePlayerObstacles as nightResolve } from '../maps/ch9-night/obstacles';

import * as PL from '../maps/ch9-pine/layout';
import * as PH from '../maps/ch9-pine/heightfield';
import { resolvePlayerObstacles as pineResolve } from '../maps/ch9-pine/obstacles';

import * as SG from '../maps/ch9SceneGeos';

const CH9_IDS = ['ch9-well', 'ch9-night', 'ch9-pine'];
const LAYOUT_BY_ID = { 'ch9-well': WL, 'ch9-night': NL, 'ch9-pine': PL };
const HF_BY_ID = { 'ch9-well': WH, 'ch9-night': NH, 'ch9-pine': PH };
const RES_BY_ID = { 'ch9-well': wellResolve, 'ch9-night': nightResolve, 'ch9-pine': pineResolve };

async function waitMap(targetId) {
  for (let i = 0; i < 60 && getMapId() !== targetId; i++) {
    await new Promise((r) => setTimeout(r, 50));
  }
  return getMapId();
}

async function drainToChoiceOrIdle(m9, maxSteps = 3000, drillFlag = false) {
  for (let i = 0; i < maxSteps; i++) {
    if (story.choices) return 'choice';
    if (story.talkId) advanceTalk();
    m9.tickCh9(0.05, { drill: drillFlag });
    if (!story.talkId && !story.choices) {
      m9.tickCh9(0.05, { drill: drillFlag });
      if (!story.talkId && !story.choices) return 'idle';
    }
  }
  return story.choices ? 'choice' : 'timeout';
}

/** 按三院动线走完固定主线到「夜坐（老松石阶）」：全程走真实双向门牌切图 + 真实热点交互。 */
async function reachNightStageAcrossMaps(m9, collectedTexts = null) {
  const seenSet = new Set();
  const drainCollect = async () => {
    for (let i = 0; i < 3000; i++) {
      if (story.choices) break;
      if (story.talkId && story.text) seenSet.add(story.text);
      if (story.talkId) advanceTalk();
      m9.tickCh9(0.05, { drill: false });
      if (!story.talkId && !story.choices) { m9.tickCh9(0.05, { drill: false }); if (!story.talkId) break; }
    }
  };
  const goGate = async (hotspotId, targetId) => {
    interact(hotspotId);
    expect(await waitMap(targetId)).toBe(targetId);
  };

  await enterMap('ch9-well');
  m9.resetCh9Session();
  m9.enterCh9Scene({ drill: false });
  for (let i = 0; i < 40 && !story.talkId; i++) m9.tickCh9(0.05, { drill: false });
  expect(chapter.CH09_returned_to_guan).toBe(true);
  await drainCollect(); // 古井夜台开场旁白

  // 1) 经西北石门去老松石阶：谢孤鸿守夜
  await goGate('ch9ToPineFromWell', 'ch9-pine');
  m9.tickCh9(0.05, { drill: false });
  interact('ch9MainXie');
  await drainCollect();
  expect(chapter.CH09_xie_guard_seen).toBe(true);

  // 2) 走老松东南石门去冷茶庭院：陆沉方案 + 仙界冷钟
  await goGate('ch9ToNightFromPine', 'ch9-night');
  m9.tickCh9(0.05, { drill: false });
  interact('ch9MainLuchen');
  await drainCollect();
  expect(chapter.CH09_lu_chen_plan_heard).toBe(true);
  expect(chapter.CH09_xian_warning_seen).toBe(true);
  for (let i = 0; i < 10; i++) m9.tickCh9(0.05, { drill: false });
  expect(ch9Rt.luchenMap).toBe('ch9-pine'); // 冷钟后陆沉退到山门石阶阴影等答复

  // 3) 回古井夜台（西南门）：井边魔界黑雾方案
  await goGate('ch9ToWellFromNight', 'ch9-well');
  for (let i = 0; i < 30; i++) m9.tickCh9(0.05, { drill: false }); // 黑雾凝聚
  expect(ch9Rt.mojieAlpha).toBeGreaterThan(0.3);
  const mojieTexts = [];
  interact('ch9MainMojie');
  for (let i = 0; i < 2000 && story.talkId; i++) {
    if (story.text) mojieTexts.push(story.text);
    advanceTalk();
    m9.tickCh9(0.05, { drill: false });
  }
  expect(chapter.CH09_mojie_offer_heard).toBe(true);
  for (let i = 0; i < 80; i++) m9.tickCh9(0.05, { drill: false }); // 黑雾退回井里
  expect(ch9Rt.mojieAlpha).toBeLessThan(0.1);

  // 4) 从古井西北门去老松石阶：谢孤鸿交葫芦 → 进入夜坐
  await goGate('ch9ToPineFromWell', 'ch9-pine');
  m9.tickCh9(0.05, { drill: false });
  interact('ch9MainGourd');
  await drainCollect();
  expect(chapter.CH09_xie_gave_gourd).toBe(true);
  expect(m9.ch9StageNow()).toBe('night');
  expect(story.choices).toBe(null); // 不自动弹抉择菜单
  for (let i = 0; i < 5; i++) m9.tickCh9(0.05, { drill: false });
  expect(ch9Rt.gourdMode).toBe('floor');

  if (collectedTexts) {
    for (const t of seenSet) collectedTexts.push(t);
    collectedTexts.push('__MOJIE_SPLIT__');
    for (const t of mojieTexts) collectedTexts.push(t);
  }
}

describe('第九程《抉择》三图命名、双向连通、可走性与边缘刷怪', () => {
  it('第九程名称统一《抉择》，3 张专属夜图均挂第九程封面，leave 双向成环配对', () => {
    const ch9 = CHAPTER_PLATES.find((p) => p.id === 'ch9');
    expect(ch9.title).toBe('抉择');
    expect(ch9.maps.sort()).toEqual([...CH9_IDS].sort());
    for (const id of CH9_IDS) {
      expect(plateForMap(id)?.title).toBe('抉择');
      expect(MAPS[id]).toBeTruthy();
      expect(LINKS[id]).toBeTruthy();
      expect(LINKS[id].leave.length).toBe(2);
      for (const g of LINKS[id].leave) {
        expect(CH9_IDS).toContain(g.to);
        expect(LINKS[g.to].leave.some((b) => b.to === id)).toBe(true); // 双向成对
      }
    }
    expect(existsSync('public/props/zhangjie/9yijue.jpg')).toBe(true);
  });

  it('三图几何合批构建全部成功（防 mergeGeometries 崩溃回归）：围墙/石栏/冷茶桌/暗阶/松根/石阶/山门/葫芦/黑影', () => {
    for (const id of CH9_IDS) {
      const L = LAYOUT_BY_ID[id], H = HF_BY_ID[id];
      const style = id === 'ch9-well' ? 'plaster' : 'balustrade';
      const wGeo = SG.buildPerimeterWallGeo(L.WALL_BOXES, H.terrainHeight, style);
      expect(wGeo.getAttribute('position').count).toBeGreaterThan(100);
      expect(wGeo.getAttribute('color').count).toBe(wGeo.getAttribute('position').count);
      expect(wGeo.index).toBeNull();
      wGeo.dispose();
    }
    const cleft = SG.buildBloodStepCleftGeo(WH.terrainHeight, WL.BLOOD_STEP_CLEFT);
    const list = [
      SG.buildRoundTeaTableGeo(NH.terrainHeight, NL.TEA_TABLE, NL.STONE_STOOLS),
      SG.buildPineRootsAndBowlGeo(PH.terrainHeight, PL.OLD_PINE, PL.XIE_SPOT),
      SG.buildPineStepTreadsGeo(PH.terrainHeight),
      SG.buildClosedShanmenDoorGeo(PH.terrainHeight, PL.WHITE_GATE),
      SG.buildDistantRidgeGeo(32),
      cleft.stoneGeo, cleft.traceGeo,
      SG.buildCh9GourdGeo(),
      SG.buildCh9MojieGeo(),
    ];
    for (const g of list) {
      expect(g.getAttribute('position').count).toBeGreaterThan(10);
      expect(g.getAttribute('color').count).toBe(g.getAttribute('position').count);
      expect(g.index).toBeNull();
      for (const v of g.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
      g.dispose();
    }
  });

  it('三图各自 WALK_ROUTES 无碰撞，真实碰撞泛洪能走到本图两个互通石门与主线交互点；怪物在边缘台重生可刷且远离剧情位', async () => {
    for (const id of CH9_IDS) {
      const L = LAYOUT_BY_ID[id], H = HF_BY_ID[id], R = RES_BY_ID[id];
      const mapMod = await MAPS[id].load();
      const map = mapMod.default || mapMod;
      expect(map.HALF).toBe(32);
      expect(map.vehicleSpawn).toBeNull();

      // 禁车
      await enterMap(id);
      expect(summonVehicleForPlayer(0, 4, 0)).toBe(false);
      expect(vehicle.inCar).toBe(false);
      parkVehicleOnMap();

      for (const [rname, pts] of Object.entries(L.WALK_ROUTES)) {
        for (let s = 0; s < pts.length - 1; s++) {
          const [ax, az] = pts[s], [bx, bz] = pts[s + 1];
          const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3));
          for (let k = 0; k <= n; k++) {
            const x = ax + (bx - ax) * (k / n), z = az + (bz - az) * (k / n);
            const r = R(x, z);
            expect(Math.hypot(r.x - x, r.z - z), `${id}.${rname} seg${s} 碰撞推挤`).toBeLessThan(0.04);
            expect(H.edgeOver(x, z), `${id}.${rname} seg${s} 出庭院`).toBeLessThan(-0.05);
          }
        }
      }

      // 泛洪从本图第一个 land 出发
      const startLand = Object.values(LINKS[id].land)[0];
      const step = 0.5, x0 = -38, z0 = -38, nx = Math.round(76 / step);
      const visited = new Uint8Array(nx * nx);
      const idx = (i, j) => j * nx + i;
      const qi = Math.round((startLand.x - x0) / step), qj = Math.round((startLand.z - z0) / step);
      const q = [[qi, qj]];
      visited[idx(qi, qj)] = 1;
      for (let h = 0; h < q.length; h++) {
        const [i, j] = q[h];
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + di, nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= nx || nj >= nx || visited[idx(ni, nj)]) continue;
          const px = x0 + ni * step, pz = z0 + nj * step;
          const r = R(px, pz);
          if (Math.hypot(r.x - px, r.z - pz) > 0.04 || H.edgeOver(px, pz) > -0.2) continue;
          visited[idx(ni, nj)] = 1;
          q.push([ni, nj]);
        }
      }
      const near = (tx, tz, rad) => {
        for (let dx = -rad; dx <= rad; dx += step) {
          for (let dz = -rad; dz <= rad; dz += step) {
            const i = Math.round((tx + dx - x0) / step), j = Math.round((tz + dz - z0) / step);
            if (i >= 0 && j >= 0 && i < nx && j < nx && visited[idx(i, j)]) return true;
          }
        }
        return false;
      };
      for (const g of LINKS[id].leave) {
        expect(near(g.x, g.z, 3.0), `${id} 走不到去 ${g.to} 的门牌`).toBe(true);
      }

      // 怪物可刷属性与外圈安全间距
      const allMs = map.buildMonsters();
      const ms = allMs.filter((m) => !m.bossAi);
      expect(ms.length).toBe(4);
      for (const b of allMs.filter((m) => m.bossAi)) {
        expect(b.spawned).toBe(false);
        expect(b.dissolved).toBe(true);
        expect(b.noRespawn).toBe(true);
      }
      for (const m of ms) {
        expect(m.noRespawn).toBe(false);
        expect(MONSTER_KINDS[m.kind]).toBeTruthy();
        expect(MONSTER_RIG[m.kind]).toBeTruthy(); // 带骨骼可打
        expect(H.edgeOver(m.x, m.z), `怪 ${m.kind} (${m.x},${m.z}) 不在湿石台上`).toBeLessThan(-0.8);
        for (const g of LINKS[id].leave) {
          expect(Math.hypot(m.homeX - g.x, m.homeZ - g.z), '怪离互通石门太近').toBeGreaterThan(8);
        }
      }
    }
  });

  it('三图门牌真实互切成环一圈：古井 → 冷茶庭院 → 老松 → 古井，落点对应正确不弹回', async () => {
    await enterMap('ch9-well');
    const m9 = await import('../story/chapter9');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: true });

    // 从 ch9-well 走「往观外冷茶庭院」门牌
    const toNight = LINKS['ch9-well'].leave.find((l) => l.to === 'ch9-night');
    interact(toNight.hotspot.id);
    expect(await waitMap('ch9-night')).toBe('ch9-night');
    // 再回 ch9-well（用回井门牌）
    const backWell = LINKS['ch9-night'].leave.find((l) => l.to === 'ch9-well');
    interact(backWell.hotspot.id);
    expect(await waitMap('ch9-well')).toBe('ch9-well');
    // 去老松 → 回老松 → 回古井
    const toPine = LINKS['ch9-well'].leave.find((l) => l.to === 'ch9-pine');
    interact(toPine.hotspot.id);
    expect(await waitMap('ch9-pine')).toBe('ch9-pine');
    const pineToNight = LINKS['ch9-pine'].leave.find((l) => l.to === 'ch9-night');
    interact(pineToNight.hotspot.id);
    expect(await waitMap('ch9-night')).toBe('ch9-night');
    const nightToPine = LINKS['ch9-night'].leave.find((l) => l.to === 'ch9-pine');
    interact(nightToPine.hotspot.id);
    expect(await waitMap('ch9-pine')).toBe('ch9-pine');
    const pineToWell = LINKS['ch9-pine'].leave.find((l) => l.to === 'ch9-well');
    interact(pineToWell.hotspot.id);
    expect(await waitMap('ch9-well')).toBe('ch9-well');
  }, 20000);
});

describe('第九程 · 路线映射纯函数与规范化', () => {
  it('computeCh9Route 与 normalizeCh9Flags 映射精确并纠偏冲突字段', async () => {
    const m9 = await import('../story/chapter9');
    expect(m9.computeCh9Route('luchen', '')).toEqual({ route_key: 'ending1', gourd_branch: 'taken', qingwu_answer: '' });
    expect(m9.computeCh9Route('mojie', '')).toEqual({ route_key: 'ending3', gourd_branch: 'taken', qingwu_answer: '' });
    expect(m9.computeCh9Route('ask_qingwu', 'hold')).toEqual({ route_key: 'ending2', gourd_branch: 'taken', qingwu_answer: 'hold' });
    expect(m9.computeCh9Route('ask_qingwu', 'let_her_ask')).toEqual({ route_key: 'ending4', gourd_branch: 'returned', qingwu_answer: 'let_her_ask' });
    expect(m9.computeCh9Route('ask_qingwu', '')).toEqual({ route_key: '', gourd_branch: '', qingwu_answer: '' });

    const a = m9.normalizeCh9Flags({ CH09_night_choice: 'mojie', CH09_route_key: 'ending4', CH09_gourd_branch: 'returned', CH09_qingwu_answer: 'hold' });
    expect(a.CH09_route_key).toBe('ending3');
    expect(a.CH09_gourd_branch).toBe('taken');
    expect(a.CH09_qingwu_answer).toBe('');
  });
});

describe('第九程三图 · 主线跨院推进、软门禁、四分支与葫芦归属', () => {
  beforeEach(async () => {
    setCustomChoose(null);
    resetCombat();
    resetCh8();
    resetStory();
    closeTalk();
    await enterMap('ch9-well');
  });

  afterEach(() => {
    setCustomChoose(null);
    resetStory();
    closeTalk();
    resetCombat();
    vehicle.inCar = false;
    parkVehicleOnMap();
  });

  it('软门禁：未听守夜不听方案、未听陆沉无黑雾、未听魔界不交葫芦、未交葫芦不弹抉择', async () => {
    const m9 = await import('../story/chapter9');
    m9.enterCh9Scene({ drill: false });
    for (let i = 0; i < 40; i++) m9.tickCh9(0.05, { drill: false });
    await drainToChoiceOrIdle(m9);
    expect(ch9Rt.mojieAlpha).toBeLessThan(0.05);

    // 井台图直接调老松交葫芦：因不在老松图且未听魔界，不交
    interact('ch9MainGourd');
    await drainToChoiceOrIdle(m9);
    expect(chapter.CH09_xie_gave_gourd).toBe(false);

    // 提前去冷茶庭院点陆沉：软门禁拦下
    interact('ch9ToNightFromWell');
    await waitMap('ch9-night');
    m9.tickCh9(0.05, { drill: false });
    interact('ch9MainLuchen');
    await drainToChoiceOrIdle(m9);
    expect(chapter.CH09_lu_chen_plan_heard).toBe(false);
    expect(story.choices).toBe(null);
    expect(chapter.CH09_night_choice).toBe('');
  });

  it('四分支跨三院完整跑通：魔界不泄隐瞒词、选项不被 advanceTalk 跳过、四路映射/葫芦归属/禁写 CH10_*', async () => {
    const routes = [
      { choice: 'luchen', expectRoute: 'ending1', expectGourd: 'taken', expectQa: '' },
      { choice: 'mojie', expectRoute: 'ending3', expectGourd: 'taken', expectQa: '' },
      { choice: 'ask_qingwu', sub: 'hold', expectRoute: 'ending2', expectGourd: 'taken', expectQa: 'hold' },
      { choice: 'ask_qingwu', sub: 'let_her_ask', expectRoute: 'ending4', expectGourd: 'returned', expectQa: 'let_her_ask' },
    ];
    const m9 = await import('../story/chapter9');

    for (const r of routes) {
      setCustomChoose(null);
      resetCombat();
      resetCh8();
      resetStory();
      closeTalk();
      const texts = [];
      await reachNightStageAcrossMaps(m9, texts);

      const splitIdx = texts.indexOf('__MOJIE_SPLIT__');
      const mojieOnly = texts.slice(splitIdx + 1).join('\n');
      expect(mojieOnly).toContain('山底下那道通黄泉的门隙');
      expect(mojieOnly).toContain('你没说的是什么');
      expect(mojieOnly).not.toContain('阴潮先');
      expect(mojieOnly).not.toContain('亡魂失序');
      expect(mojieOnly).not.toContain('不见村先');
      const mainBeforeMojie = texts.slice(0, splitIdx).join('\n');
      expect(mainBeforeMojie).toContain('五十年的陈酿');
      expect(mainBeforeMojie).toContain('这次我不劝你');

      // 夜坐地点在老松石阶（ch9-pine）
      expect(getMapId()).toBe('ch9-pine');

      if (r.choice === 'luchen') {
        // 主动接受陆沉方案：第一局已胜后到表态②选「罢手按陆沉说的办」（另测夜话菜单）
        chapter.CH09_sovereign_repelled = true;
        interact('ch9TalkQingwu');
        expect(story.choices).not.toBe(null);
        choose('q_t1');
        await drainToChoiceOrIdle(m9);
        choose('talk_close');
        expect(chapter.CH09_optional_talk_qingwu).toBe(true);
      } else if (r.choice === 'mojie') {
        // 表态①直接主动选魔界
      } else {
        // 两局已胜后进最后二选一
        chapter.CH09_sovereign_repelled = true;
        chapter.CH09_avatar_repelled = true;
      }

      interact('ch9NightChoice');
      await drainToChoiceOrIdle(m9);
      expect(story.choices).not.toBe(null);
      expect(story.choices.length).toBe(2);
      const l2 = story.choices.map((c) => c.label).join('|');
      for (const bad of ['完美', '隐藏', '最佳', '好结局', '坏结局', '推荐']) expect(l2).not.toContain(bad);
      expect(advanceTalk()).toBe(false); // 不自动跳过

      if (r.choice === 'mojie') {
        expect(l2).toContain('……不打了。开门吧。');
        choose('ch9AcceptMojie');
      } else if (r.choice === 'luchen') {
        expect(l2).toContain('按陆沉说的办');
        choose('ch9AcceptLuchen');
      } else if (r.sub === 'hold') {
        // 次美好守护台词
        const holdLbl = story.choices.find((c) => c.id === 'ch9FinalHold').label;
        expect(holdLbl).toContain('我替你选一次'); expect(holdLbl).toContain('躲到我身后');
        expect(holdLbl).not.toContain('天快亮了');
        choose('ch9FinalHold');
      } else {
        // 更美好人间灯火台词
        expect(l2).toContain('跟我往山跟前去');
        expect(l2).toContain('亲口说给我听');
        choose('ch9FinalLetHer');
      }

      await drainToChoiceOrIdle(m9, 4000);
      for (let i = 0; i < 80; i++) m9.tickCh9(0.05, { drill: false });

      expect(chapter.CH09_route_key).toBe(r.expectRoute);
      expect(chapter.CH09_gourd_branch).toBe(r.expectGourd);
      expect(chapter.CH09_qingwu_answer).toBe(r.expectQa);
      expect(chapter.CH09_dawn).toBe(true);
      expect(chapter.CH09_end_cliffhanger).toBe(true);
      expect(ch9Rt.gourdMode).toBe(r.expectRoute === 'ending4' ? 'waist' : 'taken');
      expect(Object.keys(combat.pots)).not.toContain('gourd');
      expect(Object.keys(combat.owned).some((k) => k.includes('gourd'))).toBe(false);
      expect(Object.keys(chapter).some((k) => k.startsWith('CH10_'))).toBe(false);
      expect(Object.keys(getCh8()).some((k) => k.startsWith('CH10_'))).toBe(false);
      expect(getCh8().CH08_wanning_memory).toBe(false);
      expect(getCh8().CH08_wanning_rescued).toBe(false);
    }
  }, 30000);
});

describe('第九程三图 · 存档读档与重置', () => {
  beforeEach(async () => {
    setCustomChoose(null);
    resetCombat();
    resetCh8();
    resetStory();
    closeTalk();
  });

  afterEach(() => {
    setCustomChoose(null);
    resetStory();
    closeTalk();
  });

  it('抉择前快照读档回老松石阶可重选另一分支', async () => {
    const m9 = await import('../story/chapter9');
    await reachNightStageAcrossMaps(m9);
    const snap = snapshotChapter();
    expect(snap.CH09_xie_gave_gourd).toBe(true);
    expect(snap.CH09_night_choice).toBe('');

    chapter.CH09_sovereign_repelled = true;
    interact('ch9NightChoice');
    await drainToChoiceOrIdle(m9);
    choose('ch9AcceptLuchen');
    await drainToChoiceOrIdle(m9);
    expect(chapter.CH09_route_key).toBe('ending1');

    setCustomChoose(null);
    applyChapter(snap, 'ch9-pine', {});
    await enterMap('ch9-pine');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: false });
    expect(chapter.CH09_route_key).toBe('');
    expect(chapter.CH09_xie_gave_gourd).toBe(true);
    chapter.CH09_sovereign_repelled = true;
    chapter.CH09_avatar_repelled = true;
    interact('ch9NightChoice');
    await drainToChoiceOrIdle(m9);
    choose('ch9FinalLetHer');
    await drainToChoiceOrIdle(m9);
    expect(chapter.CH09_route_key).toBe('ending4');
    expect(chapter.CH09_gourd_branch).toBe('returned');
  }, 25000);

  it('resetStory 重置全部 CH09_* 为默认 false / 空', async () => {
    chapter.CH09_route_key = 'ending4';
    chapter.CH09_dawn = true;
    chapter.CH09_gourd_branch = 'returned';
    resetStory();
    expect(chapter.CH09_route_key).toBe('');
    expect(chapter.CH09_dawn).toBe(false);
    expect(chapter.CH09_gourd_branch).toBe('');
  });
});

describe('第九程三图 · 第八章接入与 drill 快捷测分支', () => {
  beforeEach(() => {
    setCustomChoose(null);
    resetCombat();
    resetCh8();
    resetStory();
    closeTalk();
  });

  afterEach(() => {
    setCustomChoose(null);
    resetStory();
    closeTalk();
    resetCh8();
  });

  it('第八章古井石门撤退后黑屏切到第九程 ch9-well（古井夜台）land.fromWell', async () => {
    await enterMap('ch8-bloodsea');
    const { restoreCh8 } = await import('../story/chapter8');
    restoreCh8({ CH08_wanning_fight_done: true, CH08_bloodsea_boss_defeated: true, CH08_wanning_still_there: true });
    await completeCh8RetreatToWell({ timeLeft: 30, bonusXp: 0 });
    expect(getMapId()).toBe('ch9-well');
    expect(getCh8().CH08_retreated_to_well).toBe(true);
  }, 15000);

  it('drill 三张图都带快进/重选快捷项，可秒测分支并无限重置', async () => {
    const m9 = await import('../story/chapter9');
    await enterMap('ch9-night'); // 在冷茶庭院也能用试玩快捷
    m9.enterCh9Scene({ drill: true });
    m9.tickCh9(0.05, { drill: true });
    expect(m9.ch9Spots().some((s) => s.id === 'ch9DrillSkipNight')).toBe(true);
    m9.interactCh9('ch9DrillSkipNight');
    expect(m9.ch9StageNow()).toBe('night');
    // 夜坐热点只在老松图触发抉择
    interact('ch9NightChoice');
    expect(chapter.CH09_night_choice).toBe(''); // 在 ch9-night 图点不到夜坐菜单（软门禁）
    interact('ch9ToPineFromNight');
    await waitMap('ch9-pine');
    m9.interactCh9('ch9NightChoice');
    await drainToChoiceOrIdle(m9, 3000, true);
    expect(story.choices.length).toBe(2); // 表态①：主动魔界 or 开打魔尊
    choose('ch9AcceptMojie');
    for (let i = 0; i < 3000 && story.talkId; i++) { if (!story.choices) advanceTalk(); m9.tickCh9(0.05, { drill: true }); }
    expect(chapter.CH09_route_key).toBe('ending3');
    closeTalk();
    m9.interactCh9('ch9DrillResetChoice');
    expect(chapter.CH09_route_key).toBe('');
    expect(chapter.CH09_dawn).toBe(false);
    expect(m9.ch9StageNow()).toBe('night');
  }, 15000);
});

describe('第九程《抉择》立绘与头像链路（项目内资源、零生图依赖）', () => {
  const urlToPublicFile = (u) => {
    const i = u.indexOf('/portraits/');
    return i >= 0 ? 'public' + u.slice(i) : '';
  };

  afterEach(() => {
    ch9Rt.activeMap = 'ch9-well';
    ch9Rt.mojieAlpha = 0;
    closeTalk();
  });

  it('CH9_FACES 配置的非空头像全部指向项目内真实存在的文件，小武用现成肩部特写且能写入 currentLine', async () => {
    const m9 = await import('../story/chapter9');
    const F = m9.CH9_FACES;
    expect(F.qingwu.portrait).toBeTruthy();
    expect(F.luchen.portrait).toBeTruthy();
    expect(F.xie.portrait).toBeTruthy();
    expect(F.xiaowu.portrait).toContain('/portraits/xiaowu/expr-calm.jpg');
    for (const k of ['qingwu', 'luchen', 'xie', 'xiaowu']) {
      expect(existsSync(urlToPublicFile(F[k].portrait)), `${k} 头像文件不存在`).toBe(true);
    }
    // 魔界使者：用户供图接入前允许为空（不挂 404），一旦接入必须文件真实存在
    if (F.mojie.portrait) expect(existsSync(urlToPublicFile(F.mojie.portrait))).toBe(true);
    else expect(F.mojie.portrait).toBe('');

    playLines([
      { id: 'xiaowu', name: F.xiaowu.name, portrait: F.xiaowu.portrait, text: '测试小武立绘' },
      { id: 'luchen', name: F.luchen.name, portrait: F.luchen.portrait, text: '测试陆沉立绘' },
    ]);
    expect(currentLine().name).toBe('小武');
    expect(currentLine().portrait).toBe(F.xiaowu.portrait);
    advanceTalk();
    expect(currentLine().name).toBe('陆沉');
    expect(currentLine().portrait).toBe(F.luchen.portrait);
  });

  it('三张立绘卡 PNG 都在项目内，场景立绘卡统一用平面 planeGeometry + Suspense、无 sitLift 悬空', () => {
    for (const u of ['/portraits/xie/xie-stand.png', '/portraits/luchan/luchan-stand.png', '/portraits/qingwu/qingwu-stand.png']) {
      expect(existsSync('public' + u)).toBe(true);
    }
    const shared = readFileSync('src/scenes/game/maps/ch9SceneShared.jsx', 'utf8');
    expect(shared).toContain('<planeGeometry args={[1, 1]} />');
    expect(shared).toContain('SRGBColorSpace');
    for (const mid of CH9_IDS) {
      const src = readFileSync(`src/scenes/game/maps/${mid}/Scene.jsx`, 'utf8');
      expect(src).toContain('<Suspense');
      expect(src).not.toContain('sitLift=');
    }
  });

  it('谢孤鸿站石凳前空地不压碰撞盒，NPC 碰撞圆只在本图生效（不隔空撞邻图角色）', () => {
    expect(PH.edgeOver(XIE_POS.x, XIE_POS.z)).toBeLessThan(-1.0);
    const r = pineResolve(XIE_POS.x, XIE_POS.z);
    expect(Math.hypot(r.x - XIE_POS.x, r.z - XIE_POS.z)).toBeLessThan(0.01);

    ch9Rt.mojieAlpha = 1;
    ch9Rt.qingwuMap = 'ch9-pine';
    ch9Rt.luchenMap = 'ch9-pine';
    ch9Rt.activeMap = 'ch9-pine';
    const pineC = getCh9NpcColliders();
    expect(pineC.some((c) => Math.hypot(c.x - XIE_POS.x, c.z - XIE_POS.z) < 0.01)).toBe(true);
    expect(pineC.some((c) => Math.hypot(c.x - MOJIE_POS.x, c.z - MOJIE_POS.z) < 0.01)).toBe(false);

    ch9Rt.activeMap = 'ch9-well';
    ch9Rt.qingwuMap = 'ch9-well';
    const wellC = getCh9NpcColliders();
    expect(wellC.some((c) => Math.hypot(c.x - XIE_POS.x, c.z - XIE_POS.z) < 0.01)).toBe(false);
    expect(wellC.some((c) => Math.hypot(c.x - MOJIE_POS.x, c.z - MOJIE_POS.z) < 0.01)).toBe(true);
  });
});

describe('第九程三图 · 独立闭环不串第六章、血海回井交代与坐姿立绘', () => {
  beforeEach(async () => {
    setCustomChoose(null);
    resetCombat();
    resetCh8();
    resetStory();
    const { resetChapterForTests } = await import('../story/chapter1');
    resetChapterForTests();
    closeTalk();
  });
  afterEach(() => {
    setCustomChoose(null);
    resetStory();
    closeTalk();
  });

  it('第九程三图绝不通向第六章地图：门牌与热点全在 ch9 闭环内，已删回内院/长路入口不再生效', async () => {
    const m9 = await import('../story/chapter9');
    await enterMap('ch9-well');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: true });

    for (const id of CH9_IDS) {
      await enterMap(id);
      m9.tickCh9(0.05, { drill: true });
      for (const g of LINKS[id].leave) expect(CH9_IDS).toContain(g.to);
      const spotIds = spots().map((s) => s.id);
      // 不应有任何 ch6 交互热点或回 ch6 的自定义入口
      for (const sid of spotIds) {
        expect(sid.startsWith('ch6')).toBe(false);
        expect(['ch9NightBackInner', 'ch9PineBackCloud', 'ch6TeaSideGate', 'ch6PineSideGate']).not.toContain(sid);
      }
      for (const deadId of ['ch9NightBackInner', 'ch9PineBackCloud', 'ch6TeaSideGate', 'ch6PineSideGate']) {
        expect(m9.interactCh9(deadId)).toBe(false);
      }
      expect(getMapId()).toBe(id);
    }
    // 第六章正常游玩时（未进第九章）spots() 里没有任何 ch9 侧门热点，GameScene 不再挂封门覆盖层
    await enterMap('ch6-inner');
    chapter.where = 'ch6-inner';
    expect(spots().some((s) => s.id === 'ch6TeaSideGate' || s.id === 'ch6PineSideGate')).toBe(false);
    expect(existsSync('src/scenes/game/maps/Ch9DoorOverlay.jsx')).toBe(false);
    const gsSrc = readFileSync('src/scenes/game/GameScene.jsx', 'utf8');
    expect(gsSrc).not.toContain('Ch9DoorOverlay');
  }, 20000);

  it('旧存档兜底：已进入第九程但旧档落在 ch6 图里时，第六章旧热点与切图全部静默，只放行一键回第九程', async () => {
    await enterMap('ch6-inner');
    chapter.where = 'ch6-inner';
    chapter.CH09_returned_to_guan = true; // 模拟旧档已有第九程进度

    const sp = spots();
    expect(sp.length).toBe(1);
    expect(sp[0].id).toBe('ch9ReturnFromLegacyCh6');

    // 尝试点第六章陆沉、戒律、下井去来城门（ch6-well）、回外院门，全部被拦截
    for (const tryId of ['ch6Luchen', 'ch6Ritual', 'toWell', 'backOuter']) {
      interact(tryId);
      expect(getMapId()).toBe('ch6-inner');
    }
    expect(story.talkId).toBe(''); // 没有触发任何第六章旧台词

    // 一键回第九程
    interact('ch9ReturnFromLegacyCh6');
    for (let i = 0; i < 40 && !CH9_IDS.includes(getMapId()); i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(CH9_IDS).toContain(getMapId());
    expect(chapter.where).toBe(getMapId());
  }, 15000);

  it('血海撤退上来开场交代「没走来城主石阶而是并回井壁暗阶、同一口祖井」，玩家给的魔界与谢孤鸿坐姿立绘已接线', async () => {
    const m9 = await import('../story/chapter9');
    await enterMap('ch9-well');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: false });
    expect(snapshotChapter()).not.toHaveProperty('CH09_gates_open'); // 旧互通开关已从存档键移除，永不带回 ch6
    const texts = [];
    for (let i = 0; i < 40 && !story.talkId; i++) m9.tickCh9(0.05, { drill: false }); // 先走完 0.8s 开场延迟
    for (let i = 0; i < 3000 && (story.talkId || story.choices); i++) {
      if (story.talkId && story.text) texts.push(story.text);
      if (story.talkId && !story.choices) advanceTalk();
      m9.tickCh9(0.05, { drill: false });
    }
    const all = texts.join('\n');
    expect(all).toContain('井壁暗阶');
    expect(all).toContain('来城的主石阶');
    expect(all).toContain('白天这口祖井');
    expect(m9.CH9_FACES.mojie.portrait).toContain('/portraits/mojie/mojie.jpg');
    expect(existsSync('public/portraits/mojie/mojie.jpg')).toBe(true);
    expect(existsSync('public/portraits/xie/xie-sit-nogourd.png')).toBe(true);
    const pineSrc = readFileSync('src/scenes/game/maps/ch9-pine/Scene.jsx', 'utf8');
    expect(pineSrc).toContain('/portraits/xie/xie-sit-nogourd.png');
    // 三张新图高度场互不雷同（井台平地、石阶高差 > 4m）
    expect(Math.max(...[14, 10, 5, 0, -8, -16].map((z) => PH.terrainHeight(0, z))) - PH.terrainHeight(0, 20)).toBeGreaterThan(4);
  }, 15000);
});
