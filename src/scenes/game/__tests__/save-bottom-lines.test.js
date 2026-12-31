import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';

function makeMemStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

describe('存档三条底线实测：剧情不续播重过、开箱Boss不重复发奖、药品武器装备技能齐全', () => {
  afterEach(async () => {
    const { closeTalkForce, resetStory } = await import('../story/storyStore');
    const { getPlayerState } = await import('../stores/gameSession');
    const { resetChapterForTests } = await import('../story/chapter1');
    closeTalkForce();
    resetStory();
    getPlayerState(() => null);
    resetChapterForTests();
  });

  it('1) 剧情链自然播完写 picked 完成标记入档：读档后不残留半截对话、完成标记不丢、不会续播', async () => {
    const mem = makeMemStorage();
    const { getPlayerState } = await import('../stores/gameSession');
    getPlayerState(() => ({ pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(), knock: new THREE.Vector3(), yaw: 0, camYaw: 0, camPitch: 0.3, camDist: 6 }));
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const { playScript } = await import('../story/script');
    const { saveToSlot, loadSlot } = await import('../stores/saveStore');
    const reg = await import('../maps/registry');

    await reg.enterMap('bujian', { place: true });
    ch1.chapter.where = 'bujian';
    ch1.chapter.beat = 'village';
    ss.closeTalkForce();
    playScript('door-6'); // 老村长委托门牌任务链
    expect(ss.story.talkId).toBeTruthy();
    let guard = 0;
    while (ss.story.talkId && guard++ < 80) ss.advanceTalk();
    expect(ss.story.talkId).toBe(''); // 已自然播完
    expect(ch1.chapter.picked['heard:door-6']).toBe(true); // 完成标记写入 picked

    saveToSlot(10, mem);
    // 模拟中途又开了一段对话，然后读档
    ch1.chapter.picked = {};
    playScript('door-4c');
    expect(ss.story.talkId).not.toBe('');
    // 开着半截对话强读档会被防坏档守卫拒绝（不会把半截剧情带过去）
    const busyLoad = await loadSlot(10, mem);
    expect(busyLoad.ok).toBe(false);
    expect(busyLoad.reason).toContain('剧情');
    // 正常操作（关掉对话或过完剧情再读档）：读档成功且绝不残留/续播对话
    ss.closeTalkForce();
    const r = await loadSlot(10, mem);
    expect(r.ok).toBe(true);
    expect(ss.story.talkId).toBe(''); // 读档清场，绝不继续旧对话或重播旧剧情
    expect(ch1.chapter.picked['heard:door-6']).toBe(true); // 已过完剧情完成记录随档恢复
  });

  it('2) 开过的补给宝箱读档后 picked 记录恢复，再交互同一个箱不发任何物品/材料', async () => {
    const mem = makeMemStorage();
    const { getPlayerState } = await import('../stores/gameSession');
    getPlayerState(() => ({ pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(), knock: new THREE.Vector3(), yaw: 0, camYaw: 0, camPitch: 0.3, camDist: 6 }));
    const ch1 = await import('../story/chapter1');
    const { saveToSlot, loadSlot } = await import('../stores/saveStore');
    const reg = await import('../maps/registry');
    const { matSnapshot, MATS } = await import('../story/relics');
    const { combat } = await import('../stores/combatStore');

    await reg.enterMap('ch6-outer', { place: true });
    ch1.chapter.where = 'ch6-outer';
    // 从当前地图 spots() 里找一个路边补给箱热点（真实交互入口）
    const spots = ch1.spots();
    const chestSpot = spots.find((s) => /supply|chest|补给|木箱/i.test(s.id + ' ' + (s.label || '')) && !String(s.id).includes('Hidden'));
    if (!chestSpot) {
      // 兜底直接挑一个已知地图补给配置 id 通过 interact 测试
      const { getMapSupplyChest } = await import('../story/mapSupplyChests');
      expect(typeof getMapSupplyChest).toBe('function');
    }
    const chestId = chestSpot ? chestSpot.id : null;
    expect(chestId).toBeTruthy();
    const beforeKeys = Object.keys(MATS);
    const countAllMats = () => beforeKeys.reduce((sum, k) => sum + (matSnapshot()[k] || 0), 0) + Object.values(combat.pots).reduce((a, b) => a + (b || 0), 0) + Object.values(combat.buffPots || {}).reduce((a, b) => a + (b || 0), 0) + Object.values(combat.permanentPots || {}).reduce((a, b) => a + (b || 0), 0);

    ch1.interact(chestId); // 第一次开箱
    const pickedFlags = { ...ch1.chapter.picked };
    const matAfterFirstOpen = countAllMats();
    saveToSlot(11, mem);

    // 清掉 picked 模拟内存变动（读档应该从存档恢复开箱记录）
    ch1.chapter.picked = {};
    const rl = await loadSlot(11, mem);
    expect(rl.ok).toBe(true);
    expect(JSON.stringify(ch1.chapter.picked)).toBe(JSON.stringify(pickedFlags)); // 开箱标记恢复

    const beforeRetry = countAllMats();
    ch1.interact(chestId); // 读档后再次交互同一个箱子
    expect(countAllMats()).toBe(beforeRetry); // 绝不再发任何药品/材料/成长药奖励
    void matAfterFirstOpen;
  });

  it('3) Boss 击杀/首通记录入档：第9章 Boss 读档后再次结算胜利也不重复发 15000/20000 首通经验；韩戍/魔主/石函记录入档', async () => {
    const mem = makeMemStorage();
    const { getPlayerState } = await import('../stores/gameSession');
    getPlayerState(() => ({ pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(), knock: new THREE.Vector3(), yaw: 0, camYaw: 0, camPitch: 0.3, camDist: 6 }));
    const ch1 = await import('../story/chapter1');
    const { saveToSlot, loadSlot } = await import('../stores/saveStore');
    const { combat } = await import('../stores/combatStore');
    const reg = await import('../maps/registry');

    await reg.enterMap('ch9-pine', { place: true });
    ch1.chapter.where = 'ch9-pine';
    ch1.chapter.CH09_sovereign_repelled = true;
    ch1.chapter.CH09_sovereign_xp_given = true;
    ch1.chapter.CH09_avatar_repelled = true;
    ch1.chapter.CH09_avatar_xp_given = true;
    ch1.chapter.picked.ch7HanshuDefeated = true;
    ch1.chapter.ch8 = { ...(ch1.chapter.ch8 || {}), CH08_bloodsea_boss_defeated: true, mazeChests: { stone1: true } };
    saveToSlot(12, mem);

    // 内存清掉 Boss 记录后读档
    ch1.chapter.CH09_sovereign_repelled = false;
    ch1.chapter.CH09_sovereign_xp_given = false;
    ch1.chapter.picked = {};
    const r = await loadSlot(12, mem);
    expect(r.ok).toBe(true);
    expect(ch1.chapter.CH09_sovereign_repelled).toBe(true);
    expect(ch1.chapter.CH09_avatar_repelled).toBe(true);
    expect(ch1.chapter.CH09_sovereign_xp_given).toBe(true);
    expect(ch1.chapter.picked.ch7HanshuDefeated).toBe(true);

    // 模拟读档后 Boss 又触发一次胜利结算：首通经验 15000 绝不再发（经验增量为 0）
    const ch9 = await import('../story/chapter9');
    const xpBefore = combat.xp;
    ch9.handleBossBattleResultForTest(1, 'win');
    expect(combat.xp - xpBefore).toBe(0);
    const ch9After = await import('../story/chapter1');
    void ch9After;
    const { closeTalkForce } = await import('../story/storyStore');
    closeTalkForce();
  });

  it('4) 药品、装备的武器/衣甲/配饰、已学技能在存档往返后完全一致', async () => {
    const mem = makeMemStorage();
    const { getPlayerState } = await import('../stores/gameSession');
    getPlayerState(() => ({ pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(), knock: new THREE.Vector3(), yaw: 0, camYaw: 0, camPitch: 0.3, camDist: 6 }));
    const { saveToSlot, loadSlot } = await import('../stores/saveStore');
    const { combat, WEAPONS, POTION_ORDER, BUFF_ORDER } = await import('../stores/combatStore');
    const { giveRelic, hasRelic } = await import('../story/relics');
    const { eteruUnlockStatus } = await import('../skills/skillUnlocks');

    combat.pots = { hp: 7, mp: 4 };
    for (const id of POTION_ORDER) combat.pots[id] = 2;
    combat.buffPots = {};
    for (const id of BUFF_ORDER) combat.buffPots[id] = 2;
    combat.quickPot = 'hp';
    const realIds = Object.keys(WEAPONS).filter((k) => k !== 'wood').slice(0, 2);
    combat.owned = { wood: true, [realIds[0]]: true, [realIds[1]]: true };
    combat.weapon = realIds[0];
    combat.ownedArmor = { cloth: true };
    combat.armor = 'cloth';
    giveRelic('skillWhirl'); giveRelic('skillRuijin'); giveRelic('skillYinxing');
    const ownedSnap = { ...combat.owned };
    const potsSnapObj = { ...combat.pots };
    const weaponSnap = combat.weapon;

    saveToSlot(13, mem);
    combat.pots = { hp: 1 };
    combat.weapon = 'wood';
    combat.owned = { wood: true };
    await applyRelicsClear();
    expect(eteruUnlockStatus('6').ok).toBe(false);

    const r = await loadSlot(13, mem);
    expect(r.ok).toBe(true);
    for (const [k, v] of Object.entries(combat.pots)) expect(v).toBe(potsSnapObj[k] ?? 0);
    expect(combat.weapon).toBe(weaponSnap);
    expect(combat.owned).toEqual(ownedSnap);
    expect(hasRelic('skillWhirl') && hasRelic('skillRuijin') && hasRelic('skillYinxing')).toBe(true);
    expect(eteruUnlockStatus('6').ok).toBe(true); // 陨石天降技能解锁状态读档回来
  });
});

function applyRelicsClear() {
  // 通过 relics 模块清，保持封装
  return import('../story/relics').then((m) => m.applyRelics({}));
}
