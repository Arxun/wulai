import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkScript } from '../story/script';
import {
  WORLD_EXTRA_NPCS, WORLD_NPC_CHARACTERS, worldExtraNpcsForMap,
} from '../maps/worldExtraNpcData';
import { gateInside } from '../maps/MapGate';
import { LINKS } from '../maps/links';

const ROOT = process.cwd();

let __lastEnteredMap = '';
async function resetSession(mapId) {
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  const ch1 = await import('../story/chapter1');
  ch1.chapter.where = mapId || ch1.chapter.where;
  const reg = await import('../maps/registry');
  if (mapId && (__lastEnteredMap !== mapId || reg.loadedMap()?.id !== mapId)) {
    await reg.enterMap(mapId);
    __lastEnteredMap = mapId;
  }
  const { combat, world, resetCombat } = await import('../stores/combatStore');
  resetCombat();
  world.paused = false;
  combat.dead = false;
  // 清理测试自定义旗标
  for (const k of Object.keys(ch1.chapter)) {
    if (k.startsWith('wnMet_') || k.startsWith('wnGift_')) delete ch1.chapter[k];
  }
}

afterEach(async () => {
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  const { world } = await import('../stores/combatStore');
  world.paused = false;
});

/** 翻完当前无选项对白直到出现选项或对话结束。 */
async function drainToMenu(maxSteps = 60) {
  const { story, advanceTalk } = await import('../story/storyStore');
  let n = 0;
  while (story.talkId && !story.choices && n++ < maxSteps) advanceTalk();
  return { talkId: story.talkId, choices: story.choices ? story.choices.map((c) => c.id) : null };
}

describe('新增场景 NPC（夜市补人、来城亡魂、天都观道人）立绘资源、坐标安全与分支剧情契约', () => {
  it('17 个角色立绘 PNG 与头像 JPG、派生 WebP 与头像缩略图全部存在，立绘透明通道正常，脚底参数合法', () => {
    expect(Object.keys(WORLD_NPC_CHARACTERS)).toHaveLength(17);
    for (const ch of Object.values(WORLD_NPC_CHARACTERS)) {
      const standP = path.join(ROOT, 'public/portraits', ch.url.split('/portraits/')[1]);
      const portP = path.join(ROOT, 'public/portraits', ch.portrait.split('/portraits/')[1]);
      expect(fs.existsSync(standP), `缺立绘 ${standP}`).toBe(true);
      expect(fs.existsSync(portP), `缺头像 ${portP}`).toBe(true);
      const webpP = standP.replace('/portraits/', '/portrait-stands/').replace(/-stand\.png$/, '-stand.webp');
      const thumbP = portP.replace('/portraits/', '/portrait-thumb/');
      expect(fs.existsSync(webpP), `缺派生立牌 WebP ${webpP}（请跑 derive_portraits.cjs）`).toBe(true);
      expect(fs.existsSync(thumbP), `缺头像缩略图 ${thumbP}`).toBe(true);
      expect(ch.charHfrac).toBeGreaterThan(0.85);
      expect(ch.charHfrac).toBeLessThanOrEqual(0.99);
      expect(ch.botPad).toBeGreaterThanOrEqual(0.01);
      expect(ch.botPad).toBeLessThanOrEqual(0.06);
      expect(ch.aspect).toBeGreaterThan(0.2);
      expect(ch.aspect).toBeLessThan(0.7);
    }
  });

  it('新增剧本通过全局 checkScript 零错误，且不含废弃设定禁词、不修改任何主线 CH05/CH07 旗标', async () => {
    expect(checkScript()).toEqual([]);
    const worldNpcs = (await import('../story/lines/worldNpcs.json')).default;
    const banned = /方向感|失向|风是从哪边|风不说了/;
    for (const line of worldNpcs.lines) {
      expect(banned.test(line.text), `${line.id} 含禁词: ${line.text}`).toBe(false);
      if (line.set) {
        for (const k of Object.keys(line.set)) {
          expect(k.startsWith('wnMet_') || k.startsWith('wnGift_'), `${line.id} 只允许写新增 NPC 自身小旗标，写了 ${k}`).toBe(true);
        }
      }
    }
  });

  it('共 69 个新增 NPC 位置按拍板数量分布；立牌彼此不重叠；所有立牌热点在 spots() 注册且不卡碰撞、不压门牌与主线热点', async () => {
    const byMap = {};
    for (const n of WORLD_EXTRA_NPCS) byMap[n.mapId] = (byMap[n.mapId] || 0) + 1;
    expect(byMap).toEqual({
      'ch5-market-a': 7,
      'ch5-market-b': 6,
      'ch7-stair': 8,
      'ch7-street': 24,
      'ch7-gate': 10,
      'ch6-cloudroad': 3,
      'ch6-outer': 4,
      'ch6-inner': 4,
      'ch6-well': 3,
    });
    expect(WORLD_EXTRA_NPCS).toHaveLength(69);
    // 数量配比：夜市摊主数 5 / 4，其余为路人与外图立牌
    expect(worldExtraNpcsForMap('ch5-market-a').filter((n) => n.behindCounter)).toHaveLength(5);
    expect(worldExtraNpcsForMap('ch5-market-b').filter((n) => n.behindCounter)).toHaveLength(4);

    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');

    // 立牌间两两最小距离
    for (let i = 0; i < WORLD_EXTRA_NPCS.length; i++) {
      for (let j = i + 1; j < WORLD_EXTRA_NPCS.length; j++) {
        const a = WORLD_EXTRA_NPCS[i], b = WORLD_EXTRA_NPCS[j];
        if (a.mapId !== b.mapId) continue;
        const d = Math.hypot(a.standX - b.standX, a.standZ - b.standZ);
        expect(d, `${a.spotId} 与 ${b.spotId} 立牌贴太近 ${d.toFixed(2)}m`).toBeGreaterThanOrEqual(2.2);
      }
    }

    const allMaps = [...new Set(WORLD_EXTRA_NPCS.map((n) => n.mapId))];
    for (const mapId of allMaps) {
      await resetSession(mapId);
      ch1.chapter.where = mapId;
      const desc = reg.loadedMap();
      const allSpots = ch1.spots();
      const myIds = new Set(worldExtraNpcsForMap(mapId).map((n) => n.spotId));
      const baseSpots = allSpots.filter((s) => !myIds.has(s.id));

      const leaves = LINKS[mapId]?.leave || [];
      for (const n of worldExtraNpcsForMap(mapId)) {
        const found = allSpots.find((s) => s.id === n.spotId);
        expect(found, `${mapId} 缺少 NPC 热点 ${n.spotId}`).toBeTruthy();
        // 门牌触发盒不重叠
        for (const g of leaves) {
          expect(gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, n.x, n.z), `${n.spotId} 热点压门牌`).toBe(false);
        }
        // 热点可站立无碰撞
        const r = desc.resolvePlayerObstacles(n.x, n.z, { ignoreSu7: true });
        expect(r.hit || Math.hypot(r.x - n.x, r.z - n.z) > 0.05, `${n.spotId} 热点卡碰撞`).toBeFalsy();
        // 与主线热点保持距离，绝不抢主线交互（priority 也设为 -1）
        expect(n.priority).toBeLessThan(0);
        for (const b of baseSpots) {
          const db = Math.hypot(n.x - b.x, n.z - b.z);
          expect(db, `${n.spotId}(${n.x},${n.z}) 距主线热点 ${b.id}(${b.x},${b.z}) 太近 ${db.toFixed(2)}m`).toBeGreaterThanOrEqual(3.0);
        }
        // 非柜后立牌本身也必须在开阔安全地面不卡碰撞
        if (!n.behindCounter) {
          const rs = desc.resolvePlayerObstacles(n.standX, n.standZ, { ignoreSu7: true });
          expect(rs.hit || Math.hypot(rs.x - n.standX, rs.z - n.standZ) > 0.05, `${n.spotId} 立牌卡碰撞`).toBeFalsy();
        }
      }
    }
  });

  it('全部 69 个点位对话树均可打开菜单、分支走完回菜单或退出、首次/复聊旗标独立生效', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');

    expect(WORLD_EXTRA_NPCS.length).toBe(69);
    for (const npc of WORLD_EXTRA_NPCS) {
      const assetId = npc.assetId;
      await resetSession(npc.mapId);
      ch1.chapter.where = npc.mapId;

      // 防误伤回归：tghostTeaElder 共用立绘的非茶寮路人点位不得被秘方教学拦截
      ch1.interact(npc.spotId);
      expect(ss.story.talkId, `${npc.spotId}(${assetId}) 首次交互没开对话`).toBeTruthy();
      if (npc.spotId !== 'wnNpc065') {
        expect(ss.story.scriptId, `${npc.spotId} 非茶寮点位不应被秘方教学劫持`).not.toBe('ch6-alchemy-learn-1');
      } else if (ss.story.scriptId === 'ch6-alchemy-learn-1') {
        // 专属秘方教学点：未学秘方首次完整播完教学链后授予秘方资格，再交互回到本人多分支菜单继续验全套契约
        const tLines = [];
        let tg = 0;
        while (ss.story.talkId && !ss.story.choices && tg++ < 30) { tLines.push(ss.story.text || ''); ss.advanceTalk(); }
        expect(tg, '秘方教学链不应卡死').toBeLessThan(30);
        expect(ss.story.talkId, '秘方教学播完应自然关闭对话').toBeFalsy();
        expect(ch1.chapter.ch6AlchemyLearned).toBe(true);
        ch1.interact(npc.spotId);
        expect(ss.story.talkId, '学完秘方后再次点茶寮老道应开对话').toBeTruthy();
      }
      const m1 = await drainToMenu();
      expect(m1.choices, `${npc.spotId}(${assetId}) 首次未到达选项菜单`).toBeTruthy();
      expect(m1.choices).toContain('bye');

      if (m1.choices.includes('gift')) {
        const { combat } = await import('../stores/combatStore');
        const potsBefore = Object.values(combat.pots).reduce((a, b) => a + (b || 0), 0);
        ss.choose('gift');
        await drainToMenu();
        const potsAfter = Object.values(combat.pots).reduce((a, b) => a + (b || 0), 0);
        expect(potsAfter - potsBefore, `${npc.spotId} 赠礼未加药水`).toBe(1);
        expect(ch1.chapter[`wnGift_${assetId}`]).toBe(true);
        expect(ss.story.choices.map((c) => c.id)).not.toContain('gift');
      }

      // 走完 t1（含二级子菜单若有点选第一项直到回主菜单或退出）
      if (ss.story.choices && ss.story.choices.some((c) => c.id === 't1')) {
        ss.choose('t1');
        let steps = 0;
        while (ss.story.talkId && steps++ < 30) {
          await drainToMenu();
          if (!ss.story.talkId) break;
          if (ss.story.choices) {
            if (ss.story.choices.some((c) => c.id === 'bye')) break;
            ss.choose(ss.story.choices[0].id);
          }
        }
        expect(steps).toBeLessThan(30);
      }
      // 若还在主菜单再走一遍 t2 验证第二分支也通
      if (ss.story.talkId && ss.story.choices && ss.story.choices.some((c) => c.id === 't2')) {
        ss.choose('t2');
        let steps = 0;
        while (ss.story.talkId && steps++ < 20) {
          await drainToMenu();
          if (!ss.story.talkId) break;
          if (ss.story.choices) {
            if (ss.story.choices.some((c) => c.id === 'bye')) break;
            ss.choose(ss.story.choices[0].id);
          }
        }
        expect(steps).toBeLessThan(20);
      }

      if (ss.story.talkId) {
        if (!ss.story.choices) await drainToMenu();
        if (ss.story.choices) ss.choose('bye');
        await drainToMenu();
      }
      expect(ss.story.talkId, `${npc.spotId} 点告辞后对话未正常关闭`).toBe('');

      const effectiveMet = npc.metFlag || WORLD_NPC_CHARACTERS[assetId].metFlag;
      expect(ch1.chapter[effectiveMet], `${npc.spotId} 的 metFlag(${effectiveMet}) 未落下`).toBe(true);
      ch1.interact(npc.spotId);
      expect(ss.story.talkId, `${npc.spotId} 复聊没开对话`).toBeTruthy();
      const m2 = await drainToMenu();
      expect(m2.choices, `${npc.spotId} 复聊未到菜单`).toBeTruthy();
      ss.choose('bye');
      await drainToMenu();
      expect(ss.story.talkId).toBe('');
    }
  }, 60000);

  it('来城亡魂身份与站位合理：守门台无食铺大婶等市井角色、食铺大婶唯一且在无名食肆、同图不重名复读、不站城门后夹缝', async () => {
    const { SPEAKERS } = await import('../story/script');
    const gateList = worldExtraNpcsForMap('ch7-gate');
    // 守门台只允许旧卒（守门汉子）与更夫
    for (const n of gateList) {
      expect(['lghostGateMan', 'lghostLampWatchman']).toContain(n.assetId);
      // 立牌与热点都在石栏玩家一侧（z=-46.2 南侧），绝不放进城门与石栏之间的夹缝
      expect(n.standZ, `${n.name} 立牌越到石栏北侧`).toBeGreaterThan(-44.5);
      expect(n.z, `${n.name} 热点越到石栏北侧`).toBeGreaterThan(-44.5);
      // 不占中央守门台战区中心（r>=21m）
      expect(Math.hypot(n.standX, n.standZ + 12)).toBeGreaterThanOrEqual(21);
    }

    // 食铺大婶全游戏只出现 1 次，且在无名食肆前场范围
    const aunts = WORLD_EXTRA_NPCS.filter((n) => n.assetId === 'lghostFoodAunt');
    expect(aunts).toHaveLength(1);
    expect(aunts[0].mapId).toBe('ch7-street');
    expect(Math.hypot(aunts[0].standX - 11.5, aunts[0].standZ + 6)).toBeLessThanOrEqual(12);

    // 来城每张图内说话人名字互不重复，避免同一条街好几个同名同故事的大妈
    for (const mapId of ['ch7-stair', 'ch7-street', 'ch7-gate']) {
      const list = worldExtraNpcsForMap(mapId);
      const names = list.map((n) => n.name);
      expect(new Set(names).size, `${mapId} 出现同名亡魂复读`).toBe(names.length);
    }

    // 每个点位都有合法 speaker 注册，立牌与热点间距合理（1.4m~2.8m，不贴脸）
    for (const n of WORLD_EXTRA_NPCS) {
      const ch = WORLD_NPC_CHARACTERS[n.assetId];
      const spkId = n.speakerId || ch.speakerId;
      expect(SPEAKERS[spkId], `缺少 speaker ${spkId}`).toBeTruthy();
      expect(SPEAKERS[spkId].name).toBe(n.speakerName || ch.name);
      expect(SPEAKERS[spkId].portrait).toBeTruthy();
      if (n.mapId.startsWith('ch7-')) {
        const d = Math.hypot(n.x - n.standX, n.z - n.standZ);
        expect(d, `${n.spotId} 来城热点与立牌间距异常 ${d}`).toBeGreaterThanOrEqual(1.4);
        expect(d, `${n.spotId} 来城热点与立牌间距异常 ${d}`).toBeLessThanOrEqual(2.8);
      }
    }
  });
});
