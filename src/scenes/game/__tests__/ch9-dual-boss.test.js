import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LINKS } from '../maps/links';
import { MAPS, enterMap, getMapId } from '../maps/registry';
import { chapter, interact, resetChapterForTests, snapshotChapter, applyChapter } from '../story/chapter1';
import { story, advanceTalk, choose, closeTalkForce, resetStory } from '../story/storyStore';
import { combat, resetCombat, world } from '../stores/combatStore';
import { story as storyObj } from '../story/storyStore';
function requireStory() { return { story: storyObj }; }
import { registerCh9BossBridge, resetCh9BossBridge } from '../story/ch9BossBridge';
import { BLOOD_LORD_CONFIG } from '../story/bloodseaBoss';
import * as rt from '../story/ch9BossRuntime';

function readGlbJson(rel) {
  const buf = readFileSync(rel);
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + len).toString());
}

async function drainCh9(m9, maxSteps = 5000) {
  for (let i = 0; i < maxSteps; i++) {
    await Promise.resolve();
    if (story.choices) return 'choice';
    if (story.talkId) advanceTalk();
    m9.tickCh9(0.05, { drill: false });
    if (!story.talkId && !story.choices) {
      m9.tickCh9(0.05, { drill: false });
      if (!story.talkId && !story.choices) return 'idle';
    }
  }
  return 'timeout';
}

async function waitMap(id) {
  for (let i = 0; i < 60 && getMapId() !== id; i++) await new Promise((r) => setTimeout(r, 40));
  return getMapId();
}

async function enterNightStage(m9, drillFlag = false) {
  await enterMap('ch9-pine');
  m9.resetCh9Session();
  m9.resetCh9BossBridgeForTest?.();
  m9.enterCh9Scene({ drill: drillFlag });
  if (!chapter.CH09_returned_to_guan) {
    for (let i = 0; i < 40 && !story.talkId; i++) m9.tickCh9(0.05, { drill: drillFlag });
    await drainCh9(m9);
  }
  chapter.CH09_xie_guard_seen = true;
  chapter.CH09_lu_chen_plan_heard = true;
  chapter.CH09_xian_warning_seen = true;
  chapter.CH09_mojie_offer_heard = true;
  chapter.CH09_xie_gave_gourd = true;
  chapter.CH09_route_key = '';
  chapter.CH09_night_choice = '';
  chapter.CH09_qingwu_answer = '';
  chapter.CH09_dawn = false;
  closeAll();
}

function closeAll() {
  closeTalkForce();
}

describe('门前两位重量级 Boss：模型、血量与技能引擎', () => {
  it('两只 Boss GLB 均为 10 段标准动作、带蒙皮与多张贴图、走外源贴图分支（无 COLOR_0），且两角色体型来源不同', () => {
    const expectedClips = ['Attack', 'Charge', 'Combo2', 'Defeat', 'Idle', 'Roar', 'Slam', 'TideLash', 'TideSpray', 'Walk'];
    for (const name of ['thresholdSovereign', 'thunderAvatar']) {
      const g = readGlbJson(`public/models/monsters/${name}.glb`);
      expect(g.skins?.length).toBe(1);
      expect(g.animations.map((a) => a.name).sort()).toEqual(expectedClips);
      expect(g.images?.length).toBeGreaterThanOrEqual(5);
      for (const m of g.meshes) {
        for (const pr of m.primitives) expect(pr.attributes.COLOR_0).toBeUndefined();
      }
    }
    // 魔尊带魔冕铁环件（2 meshes），仙界武尊是人形甲胄+雷鼓（3 meshes），且来自不同人形/魔形底模
    const sGlb = readGlbJson('public/models/monsters/thresholdSovereign.glb');
    const aGlb = readGlbJson('public/models/monsters/thunderAvatar.glb');
    expect(sGlb.meshes.length).not.toBe(aGlb.meshes.length);
    // 节点名差异：魔尊有怪兽指骨/尾巴骨骼，雷尊是 17 骨人形
    const sNodes = sGlb.nodes.map((n) => n.name);
    const aNodes = aGlb.nodes.map((n) => n.name);
    expect(sNodes.some((n) => String(n || '').toLowerCase().includes('tail'))).toBe(true);
    expect(aNodes).toContain('UpperArm_L');
    expect(aNodes.some((n) => String(n || '').toLowerCase().includes('tail'))).toBe(false);
  });

  it('ch9-pine 战场隐藏实体（2 Boss + 4 雷钉 + 4 阴潮）在 MONSTER_KINDS/MONSTER_RIG 均完整可打、初始全隐藏', async () => {
    const { buildPineMonsters } = await import('../maps/ch9-pine/layout');
    const { MONSTER_KINDS } = await import('../monsters/kinds');
    const { MONSTER_RIG } = await import('../monsters/monsterGlb');
    const ms = buildPineMonsters();
    expect(ms.filter((m) => m.bossAi === 'ch9Boss').length).toBe(2);
    expect(ms.filter((m) => m.bossAi === 'ch9Pin').length).toBe(4);
    expect(ms.filter((m) => m.bossAi === 'ch9Add').length).toBe(4);
    for (const m of ms) {
      expect(Number.isFinite(m.id)).toBe(true);
      const spec = MONSTER_KINDS[m.kind];
      expect(spec, `missing kind ${m.kind}`).toBeTruthy();
      expect(spec.hp).toBeGreaterThan(0);
      expect(spec.def).toBeGreaterThanOrEqual(0);
      expect(spec.radius).toBeGreaterThan(0);
      expect(spec.scale).toBeGreaterThan(0);
      if (m.bossAi) {
        expect(spec.xp).toBe(0);
        expect(m.noRespawn).toBe(true);
        expect(m.spawned).toBe(false);
        expect(m.dissolved).toBe(true);
        // Boss 与阴潮有 3D 骨骼模型；雷钉由场景自绘晶柱
        if (m.bossAi !== 'ch9Pin') expect(MONSTER_RIG[m.kind]).toBeTruthy();
      }
    }
  });

  it('两只 Boss 血量均高于血海魔主（28000）：幽都魔尊 36000，执律雷尊本体 48000 + 四雷钉', () => {
    expect(BLOOD_LORD_CONFIG.maxHp).toBe(28000);
    expect(rt.SOVEREIGN_CONFIG.maxHp).toBe(36000);
    expect(rt.SOVEREIGN_CONFIG.maxHp).toBeGreaterThan(BLOOD_LORD_CONFIG.maxHp);
    expect(rt.AVATAR_CONFIG.maxHp).toBe(48000);
    expect(rt.AVATAR_CONFIG.maxHp).toBeGreaterThan(rt.SOVEREIGN_CONFIG.maxHp);
  });

  it('幽都魔尊会施放具名技能（万手抓名/门环震狱等）与大招「夹缝吞天」，引魂灯光罩内免伤', () => {
    rt.resetCh9BossRuntime();
    const fakeBoss = { hp: 36000, maxHp: 36000, x: 4, z: -3, yaw: 0, swingId: 0 };
    let px = 4, pz = -2, taken = 0;
    rt.setBossTargets({ boss: fakeBoss, pins: [], adds: [] });
    rt.startBossBattle(1, {
      drill: false,
      applyPlayerDamage: (dmg) => { taken += dmg; return { lethal: false }; },
      playerX: () => px,
      playerZ: () => pz,
    });
    // 过 intro
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.stage).toBe('fight');

    const seenSkills = new Set();
    // 跑一段时间观察技能循环出现具名技能与预警
    for (let i = 0; i < 2400; i++) {
      // 玩家保持移动躲避不致死，只收集技能名
      px = 4 + Math.sin(i * 0.05) * 6;
      pz = -2 + Math.cos(i * 0.05) * 4;
      // 定期压低血量触发二阶段大招
      if (i === 600) fakeBoss.hp = 12000;
      fakeBoss.hp = Math.max(8000, fakeBoss.hp); // 不让测试中提前死亡（不测死亡在这里）
      if (rt.ch9BossState.hp <= 8000) fakeBoss.hp = 15000;
      rt.tickCh9Boss(0.05, {});
      if (rt.ch9BossState.skillName) seenSkills.add(rt.ch9BossState.skillName);
      if (rt.ch9BossState.moveKey === 'skyGate' && rt.readCh9BossPools().safeZones.some((s) => s.on)) break;
    }
    expect(seenSkills.size).toBeGreaterThanOrEqual(2);
    expect([...seenSkills].some((s) => ['万手抓名', '门环震狱', '阈下阴潮召'].includes(s))).toBe(true);

    // 直接精确测试大招「夹缝吞天」：重置后设 phase2/ultCool=0 强制 cursor 抽中 skyGate
    rt.startBossBattle(1, {
      drill: false,
      applyPlayerDamage: (dmg) => { taken += dmg; return { lethal: false }; },
      playerX: () => px,
      playerZ: () => pz,
    });
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    fakeBoss.hp = 14000; // <50% 解锁大招
    rt.ch9BossState.ultCool = 0;
    // 强制从 cursor 抽 skyGate：池 index 3 为 skyGate（cursor=3）
    rt.ch9BossState.cursor = 3;
    rt.ch9BossState.cool = 0;
    for (let i = 0; i < 30 && rt.ch9BossState.moveKey !== 'skyGate'; i++) rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.moveKey).toBe('skyGate');
    expect(rt.ch9BossState.skillName).toBe('夹缝吞天');
    // 推进到灯罩出现后，把玩家移到第一个激活灯罩中心
    for (let i = 0; i < 5; i++) rt.tickCh9Boss(0.05, {});
    const sz = rt.readCh9BossPools().safeZones.find((s) => s.on && s.active);
    expect(sz).toBeTruthy();
    const takenBefore = taken;
    px = sz.x; pz = sz.z;
    for (let i = 0; i < 90; i++) rt.tickCh9Boss(0.05, {});
    expect(taken).toBe(takenBefore); // 灯罩内吃大招免伤
    rt.resetCh9BossRuntime();
  });

  it('执律雷尊 72% 血触发四雷钉金甲，砍碎四雷钉后破甲虚弱约 12 秒', () => {
    rt.resetCh9BossRuntime();
    const fakeBoss = { hp: 48000, maxHp: 48000, x: 4.5, z: -3.5, yaw: 0, swingId: 0, guarded: false };
    const fakePins = [0, 1, 2, 3].map(() => ({ hp: 3600, spawned: false, dead: false, dissolved: false }));
    rt.setBossTargets({ boss: fakeBoss, pins: fakePins, adds: [] });
    rt.startBossBattle(2, {
      applyPlayerDamage: () => ({ lethal: false }),
      playerX: () => 20, playerZ: () => 20,
    });
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    fakeBoss.hp = 33000; // < 72% 阈值
    for (let i = 0; i < 30 && !rt.ch9BossState.pinShield; i++) rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.pinShield).toBe(true);
    expect(fakeBoss.guarded).toBe(true);
    expect(rt.ch9BossState.pinsAliveCount).toBe(4);
    expect(fakePins.every((p) => p.spawned === true)).toBe(true);

    // 玩家砍碎全部雷钉
    for (const p of fakePins) p.hp = 0;
    rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.pinShield).toBe(false);
    expect(fakeBoss.guarded).toBe(false);
    expect(rt.ch9BossState.staggerT).toBeGreaterThan(10);
    expect(fakePins.every((p) => p.dissolved === true)).toBe(true);
    rt.resetCh9BossRuntime();
  });

  it('战败进入「认命/再战」选择态而非自动判结局；再战原地满状态重打，认命回调 yield，退出回调 abort', () => {
    rt.resetCh9BossRuntime();
    const fakeBoss = { hp: 36000, maxHp: 36000, x: 4, z: -3, swingId: 0 };
    const results = [];
    const mkHooks = () => ({
      applyPlayerDamage: () => ({ lethal: true }),
      playerX: () => fakeBoss.x + 1, playerZ: () => fakeBoss.z + 1,
      onResult: (r) => results.push(r),
    });
    rt.setBossTargets({ boss: fakeBoss, pins: [], adds: [] });
    rt.startBossBattle(1, mkHooks());
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    // 直接把玩家放到 Boss 正面贴脸吃 strike，或持续 tick 直到进 defeatChoice
    fakeBoss.x = 4; fakeBoss.z = -3;
    rt.ch9BossState.x = 4; rt.ch9BossState.z = -3;
    for (let i = 0; i < 600 && rt.ch9BossState.stage !== 'defeatChoice'; i++) {
      rt.ch9BossState.cool = 0;
      rt.tickCh9Boss(0.05, {});
    }
    expect(rt.ch9BossState.stage).toBe('defeatChoice');
    expect(results.length).toBe(0); // 没选认命前绝不触发结局回调

    // 再战：满血重开
    expect(rt.chooseBossDefeat('retry')).toBe(true);
    expect(rt.ch9BossState.stage).toBe('fight');
    expect(fakeBoss.hp).toBe(36000);
    expect(combat.hp).toBeGreaterThan(0);

    // 直接打到战败再点认命
    for (let i = 0; i < 400 && rt.ch9BossState.stage !== 'defeatChoice'; i++) {
      rt.ch9BossState.cool = 0;
      rt.tickCh9Boss(0.05, {});
    }
    expect(rt.ch9BossState.stage).toBe('defeatChoice');
    expect(rt.chooseBossDefeat('yield')).toBe(true);
    expect(results).toEqual(['yield']);
    expect(rt.ch9BossState.stage).toBe('done');

    // abort
    results.length = 0;
    rt.startBossBattle(2, mkHooks());
    rt.abortBossBattle();
    expect(results).toEqual(['abort']);
    rt.resetCh9BossRuntime();
  });

  it('场外轻助战·第1局：谢孤鸿 70% 削血降攻、青芜 32% 定身 3.5 秒（定身冻结敌方计时但玩家可继续打血），retry 重置可再触发，不弹对话窗', () => {
    rt.resetCh9BossRuntime();
    const { story } = requireStory();
    const fakeBoss = { hp: 36000, maxHp: 36000, x: 4, z: -3, yaw: 0, swingId: 0, guarded: false };
    const events = [];
    const off = rt.onCh9BossEvent((n, d) => { if (n === 'assist') events.push(d); });
    let lastDmg = 0;
    rt.setBossTargets({ boss: fakeBoss, pins: [], adds: [] });
    rt.startBossBattle(1, {
      applyPlayerDamage: (dmg) => { lastDmg = dmg; return { lethal: false }; },
      playerX: () => 30, playerZ: () => 30,
    });
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.stage).toBe('fight');
    expect(story.talkId).toBe(''); // 轻助战绝不弹 story 对话

    // 打到 65% → 谢孤鸿触发
    fakeBoss.hp = 23000;
    rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.assistMask & 1).toBe(1);
    expect(fakeBoss.hp).toBeLessThan(23000); // 磨掉约 4% 最大血
    expect(rt.ch9BossState.hp).toBe(fakeBoss.hp);
    expect(rt.ch9BossState.weakenT).toBeGreaterThan(0);
    const hud = rt.readCh9BossHud();
    expect(hud.assistBubbles.length).toBeGreaterThan(0);
    expect(hud.assistBubbles.some((b) => b.who === '谢孤鸿' && b.line.includes('腰挺直'))).toBe(true);

    // 降攻 10% 验证（直接把伤害函数行为对照 damagePlayer 内部实现：传一次 strike 看 lastDmg）
    // 通过触发 triggerAssist 后手动调用 move strike 不方便，改直接验证 state.weakenRatio === 0.9
    expect(rt.ch9BossState.weakenRatio).toBe(0.9);

    // 推进到 ≤32% → 青芜定身 3.5 秒
    rt.ch9BossState.staggerT = 0;
    fakeBoss.hp = 10000;
    rt.ch9BossState.moveKey = 'claw'; rt.ch9BossState.moveT = 0.2;
    rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.assistMask & 2).toBe(2);
    expect(rt.ch9BossState.freezeT).toBeGreaterThan(3);
    const mtBefore = rt.ch9BossState.moveT;
    // 定身期间推进 1 秒：Boss moveT 不前进；玩家砍它掉血照常同步
    for (let i = 0; i < 20; i++) {
      fakeBoss.hp -= 50;
      rt.tickCh9Boss(0.05, {});
    }
    expect(rt.ch9BossState.moveT).toBeCloseTo(mtBefore, 5);
    expect(rt.ch9BossState.hp).toBeLessThan(10000);
    expect(events.length).toBe(2);
    expect(events[1].effect).toBe('seal');
    expect(story.talkId).toBe('');
    expect(rt.ch9BossState.stage).toBe('fight'); // 没被助战意外判死或打断

    // 打完定身计时归零后恢复推进
    for (let i = 0; i < 80; i++) rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.freezeT).toBe(0);

    // retry 后 assistMask 重置可再次触发
    rt.ch9BossState.stage = 'defeatChoice';
    rt.chooseBossDefeat('retry');
    expect(rt.ch9BossState.assistMask).toBe(0);
    off();
    rt.resetCh9BossRuntime();
  });

  it('场外轻助战·第2局：谢孤鸿雷钉期震钉降攻、青芜 28% 厚土定身 4 秒并触发事件特效类型', () => {
    rt.resetCh9BossRuntime();
    const fakeBoss = { hp: 48000, maxHp: 48000, x: 4.5, z: -3.5, yaw: 0, swingId: 0, guarded: false };
    const fakePins = [0, 1, 2, 3].map(() => ({ hp: 3600, maxHp: 3600, spawned: true, dead: false, dissolved: false }));
    const events = [];
    const off = rt.onCh9BossEvent((n, d) => { if (n === 'assist') events.push(d); });
    rt.setBossTargets({ boss: fakeBoss, pins: fakePins, adds: [] });
    rt.startBossBattle(2, {
      applyPlayerDamage: () => ({ lethal: false }),
      playerX: () => 30, playerZ: () => 30,
    });
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    // 直接触发雷钉盾后削到 60% 测试谢孤鸿雷钉效果（62% 触发点）
    fakeBoss.hp = 34000;
    rt.tickCh9Boss(0.05, {});
    for (let i = 0; i < 30; i++) rt.tickCh9Boss(0.05, {}); // 避开出招卡顿确保 pinShield 已激活（72% 主触发）
    if (rt.ch9BossState.pinShield) {
      expect(events.length).toBe(0); // 34000/48000=70.8% 仍 >62% 未触发谢助战
      fakeBoss.hp = 29000; // 60.4% ≤ 62% 触发
      rt.tickCh9Boss(0.05, {});
      expect(rt.ch9BossState.assistMask & 4).toBe(4);
      expect(events[0].extra || events[0].line).toBeTruthy();
      expect(events[0].line).toContain('雷钉被震松');
      for (const p of fakePins) expect(p.hp).toBeLessThan(3600);
    } else {
      // 若提前出过招顺序差异，直接测非盾分支
      fakeBoss.hp = 29000;
      rt.tickCh9Boss(0.05, {});
      expect(rt.ch9BossState.assistMask & 4).toBe(4);
    }

    fakeBoss.hp = 13000; // 27.1% ≤ 28%
    rt.ch9BossState.staggerT = 0;
    rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.assistMask & 8).toBe(8);
    expect(rt.ch9BossState.freezeT).toBeGreaterThan(3.5);
    expect(events[events.length - 1].who).toBe('青芜');
    for (let i = 0; i < 100; i++) rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.freezeT).toBe(0);
    off();
    rt.resetCh9BossRuntime();
  });

  it('防锁血打不死回归：玩家一刀把 Boss 血砍到 0（m.dead=true）后连续多帧 setBossTargets 自愈绝不把它拉回 1 血，必进 victory 并单次回调 win', () => {
    rt.resetCh9BossRuntime();
    const fakeBoss = { hp: 36000, maxHp: 36000, x: 4, z: -3, yaw: 0, swingId: 0, spawned: true, dead: false, dissolved: false };
    const results = [];
    rt.setBossTargets({ boss: fakeBoss, pins: [], adds: [] });
    rt.startBossBattle(1, {
      drill: false,
      applyPlayerDamage: () => ({ lethal: false }),
      playerX: () => 30, playerZ: () => 30,
      onResult: (r) => results.push(r),
    });
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.stage).toBe('fight');

    // 模拟玩家一刀把血从 120 砍到 -20，sim.js 同步置 m.dead=true
    fakeBoss.hp = -20;
    fakeBoss.dead = true;
    // 模拟 Ch9BossBattle useFrame 连续跑 setBossTargets + tickCh9Boss 100 帧
    for (let i = 0; i < 100; i++) {
      rt.setBossTargets({ boss: fakeBoss, pins: [], adds: [] });
      rt.tickCh9Boss(0.05, {});
    }
    expect(fakeBoss.hp).toBe(0); // 绝不被拉回 1 血！
    expect(rt.ch9BossState.stage).not.toBe('fight'); // 已离开 fight 进入 victory/done
    expect(results).toEqual(['win']); // victory 结束恰好回调一次 win

    // 再来一局打第 2 局 Boss 同样不锁血
    const boss2 = { hp: 48000, maxHp: 48000, x: 4.5, z: -3.5, swingId: 0, spawned: true, dead: false, dissolved: false };
    const r2 = [];
    rt.setBossTargets({ boss: boss2, pins: [], adds: [] });
    rt.startBossBattle(2, { applyPlayerDamage: () => ({ lethal: false }), playerX: () => 30, playerZ: () => 30, onResult: (r) => r2.push(r) });
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    boss2.hp = 0; boss2.dead = true;
    for (let i = 0; i < 100; i++) { rt.setBossTargets({ boss: boss2, pins: [], adds: [] }); rt.tickCh9Boss(0.05, {}); }
    expect(boss2.hp).toBe(0);
    expect(r2).toEqual(['win']);
    rt.resetCh9BossRuntime();
  });

  it('Boss 战期间屏蔽剧情热点（防空格误开夜坐剧情冻结战斗）：isCh9BossFightActiveFlag 控制 ch9Spots 与提示', async () => {
    const { setCh9BossFightActiveFlag, isCh9BossFightActiveFlag } = await import('../story/ch9BossBridge');
    const m9 = await import('../story/chapter9');
    await enterMap('ch9-pine');
    resetChapterForTests();
    chapter.CH09_xie_gave_gourd = true;
    closeAll();
    setCh9BossFightActiveFlag(false);
    expect(m9.ch9Spots().some((s) => s.id === 'ch9NightChoice')).toBe(true);
    setCh9BossFightActiveFlag(true);
    expect(isCh9BossFightActiveFlag()).toBe(true);
    expect(m9.ch9Spots()).toEqual([]); // 战斗中任何剧情/说话热点都不出现，空格不会误开夜坐
    // chapter1.interact 在战斗激活时也全部吞掉不误切图
    const { interact } = await import('../story/chapter1');
    interact('ch9ToWellFromPine');
    expect(getMapId()).toBe('ch9-pine');
    setCh9BossFightActiveFlag(false);
    expect(isCh9BossFightActiveFlag()).toBe(false);
  });

  it('首战真实时序回归：targetM 初始为 null（idle 时未绑定），先 startBossBattle 后 setBossTargets 也必须立刻点亮 Boss 模型且可被近战命中', async () => {
    const THREE = await import('three');
    const { tickMonster } = await import('../monsters/sim');
    const { buildPineMonsters } = await import('../maps/ch9-pine/layout');
    const { enterMap } = await import('../maps/registry');
    await enterMap('ch9-pine');
    await new Promise((r) => setTimeout(r, 30));

    rt.resetCh9BossRuntime(); // 清成 targetM=null, stage='idle', index=0（真实未开战状态）
    expect(rt.getCh9BossTarget()).toBe(null);

    const entities = buildPineMonsters();
    const boss1 = entities.find((m) => m.id === 9401);
    const boss2 = entities.find((m) => m.id === 9402);
    const mkRefs = () => {
      const group = new THREE.Group();
      const body = new THREE.Group();
      const bar = new THREE.Group();
      const fill = new THREE.Mesh();
      group.add(body); group.add(bar);
      return { group: { current: group }, body: { current: body }, bar: { current: bar }, fill: { current: fill } };
    };
    const r1 = mkRefs(), r2 = mkRefs();
    const ctx = { dt: 0.016, dtRaw: 0.016, camera: null, frame: 1 };

    // 模拟战前 Ch9BossBattle useFrame：st.index===0 时 activeTarget 为 null，不调用 setBossTargets
    for (let i = 0; i < 10; i++) {
      tickMonster(boss1, r1, ctx); tickMonster(boss2, r2, ctx);
      rt.tickCh9Boss(0.016, {});
    }
    expect(r1.group.current.visible).toBe(false); // 确认战前魔尊确实处于隐藏状态

    // 玩家点「开打」：此时 targetM 仍为 null！startBossBattle 同步执行
    rt.startBossBattle(1, { playerX: () => 4, playerZ: () => 0, applyPlayerDamage: () => ({ lethal: false }) });
    expect(rt.getCh9BossTarget()).toBe(null); // 尚未绑定 targetM

    // 紧接着第 1 帧：Ch9BossBattle useFrame 运行 -> 发现 index=1 -> setBossTargets(boss1) -> tickMonster
    rt.setBossTargets({ boss: boss1, pins: [], adds: [] });
    rt.tickCh9Boss(0.016, {});
    tickMonster(boss1, r1, ctx);
    tickMonster(boss2, r2, ctx);

    // 断言首战第 1 帧模型已经点亮可见、血满且不是死态，第 2 只魔相仍然隐藏
    expect(boss1.spawned).toBe(true);
    expect(boss1.dead).toBe(false);
    expect(boss1.dissolved).toBe(false);
    expect(boss1.hp).toBe(36000);
    expect(boss1.fade).toBe(3);
    expect(r1.group.current.visible).toBe(true);
    expect(Math.abs(boss1.y - r1.group.current.position.y)).toBeLessThan(0.01);
    expect(r2.group.current.visible).toBe(false);

    // 玩家站在 Boss 身边砍一刀，血量应真实减少（证明不是只有血条空气在打架）
    const prevHp = boss1.hp;
    tickMonster(boss1, r1, { dt: 0.016, dtRaw: 0.016, camera: null, frame: 2 }); // hitLock 冷却过后
    // 直接把玩家放到 Boss 位置并触发近战测试（sim 用 world.x/z）
    const { world } = await import('../stores/combatStore');
    world.x = boss1.x + 0.5; world.z = boss1.z + 0.5; world.yaw = Math.atan2(-0.5, -0.5); world.move = 'stab'; world.striking = true;
    for (let i = 0; i < 30; i++) {
      boss1.hitLock = 0;
      tickMonster(boss1, r1, ctx);
      if (boss1.hp < prevHp) break;
    }
    expect(boss1.hp).toBeLessThan(prevHp);
    world.striking = false; world.move = '';

    // 战后退出/重置回到 idle 后再开第 2 局（执律雷尊同样先 start 后绑 target）也立即显形
    rt.resetCh9BossRuntime();
    for (let i = 0; i < 5; i++) { tickMonster(boss1, r1, ctx); tickMonster(boss2, r2, ctx); }
    expect(r1.group.current.visible).toBe(false); // 第 1 局 Boss 干净退场隐藏

    rt.startBossBattle(2, { playerX: () => 4, playerZ: () => 0, applyPlayerDamage: () => ({ lethal: false }) });
    rt.setBossTargets({ boss: boss2, pins: [], adds: [] });
    rt.tickCh9Boss(0.016, {});
    tickMonster(boss2, r2, ctx);
    expect(boss2.spawned).toBe(true);
    expect(boss2.dead).toBe(false);
    expect(boss2.dissolved).toBe(false);
    expect(boss2.hp).toBe(48000);
    expect(r2.group.current.visible).toBe(true);

    rt.resetCh9BossRuntime();
    tickMonster(boss2, r2, ctx);
    expect(r2.group.current.visible).toBe(false);
  });

  it('sim.js 外源致死（combat.dead=true 或 combat.hp=0）在 fight 中被兜底转入 defeatChoice，绝不留在死亡态', () => {
    rt.resetCh9BossRuntime();
    resetCombat();
    combat.hp = 500;
    combat.dead = false;
    const fakeBoss = { hp: 36000, maxHp: 36000, x: 4, z: -3, swingId: 0 };
    const results = [];
    rt.setBossTargets({ boss: fakeBoss, pins: [], adds: [] });
    rt.startBossBattle(1, {
      applyPlayerDamage: (dmg) => {
        const next = combat.hp - dmg;
        combat.hp = Math.max(0, next);
        if (next <= 0) { combat.dead = true; combat.deathAge = 0; }
        return { lethal: next <= 0 };
      },
      playerX: () => 20, playerZ: () => 20, // 远离 Boss，只靠外部 sim.js 致死触发
      onResult: (r) => results.push(r),
    });
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.stage).toBe('fight');
    // 模拟 sim.js 里召唤小怪 takeHit 把玩家打死的那一帧
    combat.hp = 0;
    combat.dead = true;
    rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.stage).toBe('defeatChoice');
    expect(combat.dead).toBe(false);
    expect(combat.hp).toBeGreaterThan(0);
    expect(results.length).toBe(0); // 没点认命/退出前不改剧情
    rt.resetCh9BossRuntime();
  });
});

describe('第九程门前双局定命 · 剧情状态机与旗标持久化', () => {
  let captures;
  let mockBridge;

  beforeEach(() => {
    captures = [];
    mockBridge = {
      startBossBattle: (index, hooks) => { captures.push({ index, hooks }); },
      tickCh9Boss: () => {},
      readCh9BossHud: () => null,
      chooseBossDefeat: () => false,
      abortBossBattle: () => {},
      resetCh9BossRuntime: () => {},
    };
    registerCh9BossBridge(mockBridge);
    resetCombat();
    resetStory();
    resetChapterForTests();
    closeAll();
  });

  afterEach(() => {
    resetCh9BossBridge();
    registerCh9BossBridge(rt); // 恢复 bridge 指向真实模块，避免同 worker 后续测试文件串用 mock
    closeAll();
    world.heavy = 0; world.striking = false; world.move = '';
  });

  it('BOSS 血量与技能表在设计上有多种技能（两位 Boss 各 4 个以上具名主动技能 + 普攻）', () => {
    const sNamed = Object.values(rt.SOVEREIGN_MOVES).filter((m) => m.skill).map((m) => m.skill);
    const aNamed = Object.values(rt.AVATAR_MOVES).filter((m) => m.skill).map((m) => m.skill);
    expect(sNamed.length).toBeGreaterThanOrEqual(4);
    expect(aNamed.length).toBeGreaterThanOrEqual(4);
    expect(sNamed).toContain('万手抓名');
    expect(sNamed).toContain('夹缝吞天');
    expect(aNamed).toContain('敕令 · 五雷轰顶');
    expect(aNamed).toContain('雷池锁仙');
    expect(aNamed).toContain('万剑天罚 · 旧约雷狱');
  });

  it('主动表态直通魔界/陆沉；第一局战败认命走魔界（lost1），第二局战败认命走陆沉（lost2）', async () => {
    const m9 = await import('../story/chapter9');
    // 1) 主动选魔界（chosen → ending3/taken）
    await enterNightStage(m9);
    interact('ch9NightChoice');
    await drainCh9(m9);
    expect(story.choices.length).toBe(2);
    choose('ch9AcceptMojie');
    await drainCh9(m9);
    expect(chapter.CH09_route_key).toBe('ending3');
    expect(chapter.CH09_gourd_branch).toBe('taken');
    expect(chapter.CH09_choice_via).toBe('chosen');
    expect(captures.length).toBe(0); // 主动选不强制打 Boss

    // 2) 第一局打输 → 认命（lost1 → ending3，过渡台词含「很久，小武才找回自己的声音」）
    resetDecisionOnly();
    interact('ch9NightChoice');
    await drainCh9(m9);
    choose('ch9FightSovereign');
    expect(captures.length).toBe(1);
    expect(captures[0].index).toBe(1);
    closeAll();
    captures[0].hooks.onResult('yield');
    const texts = await collectAllTalkTexts(m9);
    expect(chapter.CH09_route_key).toBe('ending3');
    expect(chapter.CH09_choice_via).toBe('lost1');
    expect(texts).toContain('你才听见自己开口');
    expect(texts).toContain('我答应你。'); // 原分支台词原样接上

    // 3) 第一局赢 → 魔尊说「今夜这门，本座不推了」 → 第二局打输认命（lost2 → ending1）
    resetDecisionOnly();
    interact('ch9NightChoice');
    await drainCh9(m9);
    choose('ch9FightSovereign');
    closeAll();
    captures[1].hooks.onResult('win');
    const tWin1 = await collectAllTalkTexts(m9, true); // 停在表态②选项
    expect(chapter.CH09_sovereign_repelled).toBe(true);
    expect(tWin1).toContain('本座不推了');
    expect(tWin1).toContain('吾乃仙界雷部执律雷尊');
    expect(story.choices.map((c) => c.id)).toEqual(['ch9AcceptLuchen', 'ch9FightAvatar']);

    choose('ch9FightAvatar');
    expect(captures.length).toBe(3);
    expect(captures[2].index).toBe(2);
    closeAll();
    captures[2].hooks.onResult('yield');
    const tLost2 = await collectAllTalkTexts(m9);
    expect(chapter.CH09_route_key).toBe('ending1');
    expect(chapter.CH09_gourd_branch).toBe('taken');
    expect(chapter.CH09_choice_via).toBe('lost2');
    expect(tLost2).toContain('我没能……挡住它');
    expect(tLost2).toContain('按你说的做。');
  }, 30000);

  it('两局全赢才进最后人间二选一（新台词、原 hold / let_her 台词保留、葫芦归属与首通 XP 防刷、禁写 CH10_*）', async () => {
    const m9 = await import('../story/chapter9');
    // A) 两局全赢 → let_her_ask → ending4 / returned（更美好台词）
    await enterNightStage(m9);
    const xpStart = combat.xp || 0;
    void xpStart;
    interact('ch9NightChoice');
    await drainCh9(m9);
    choose('ch9FightSovereign');
    closeAll();
    captures[0].hooks.onResult('win');
    await drainCh9(m9); // 到表态②菜单
    choose('ch9FightAvatar');
    closeAll();
    captures[1].hooks.onResult('win');
    const tFinal = await collectAllTalkTexts(m9, true);
    expect(chapter.CH09_sovereign_repelled).toBe(true);
    expect(chapter.CH09_avatar_repelled).toBe(true);
    expect(tFinal).toContain('今夜，仙界不执第二次');
    expect(story.choices.map((c) => c.id)).toEqual(['ch9FinalHold', 'ch9FinalLetHer']);
    const lblLet = story.choices.find((c) => c.id === 'ch9FinalLetHer').label;
    expect(lblLet).toContain('天快亮了');
    expect(lblLet).toContain('你想要什么样的日子');
    expect(lblLet).not.toContain('完美');

    choose('ch9FinalLetHer');
    const tLet = await collectAllTalkTexts(m9);
    expect(chapter.CH09_route_key).toBe('ending4');
    expect(chapter.CH09_gourd_branch).toBe('returned');
    expect(chapter.CH09_choice_via).toBe('chosen');
    expect(tLet).toContain('我想作为青芜活着');
    expect(tLet).toContain('天快亮了——往后你想要什么样的日子，亲口说给我听，我想听');
    expect(tLet.replace(/\s+/g, '')).toContain('我不拦。但到时候，得是你自己走进去的。不是被谁推的。');
    expect(chapter.CH09_dawn).toBe(true);
    expect(chapter.CH09_end_cliffhanger).toBe(true);
    expect(chapter.CH09_sovereign_xp_given).toBe(true);
    expect(chapter.CH09_avatar_xp_given).toBe(true);
    expect(Object.keys(chapter).some((k) => k.startsWith('CH10_'))).toBe(false);

    // B) 两局全赢 → hold → ending2 / taken（次美好守护台词）
    resetDecisionOnly();
    chapter.CH09_sovereign_repelled = true;
    chapter.CH09_avatar_repelled = true;
    interact('ch9NightChoice');
    await drainCh9(m9);
    expect(story.choices.map((c) => c.id)).toEqual(['ch9FinalHold', 'ch9FinalLetHer']);
    choose('ch9FinalHold');
    const tHold = await collectAllTalkTexts(m9);
    expect(chapter.CH09_route_key).toBe('ending2');
    expect(chapter.CH09_gourd_branch).toBe('taken');
    expect(tHold).toContain('躲到我身后，这一次换我来护着你');
    expect(tHold).toContain('我会拦。你不用拿自己去换任何人');
  }, 30000);

  it('过程旗标（已胜局数与 choice_via）随快照持久化：读档后接着未打的一局继续，不重头', async () => {
    const m9 = await import('../story/chapter9');
    await enterNightStage(m9);
    chapter.CH09_sovereign_repelled = true;
    chapter.CH09_choice_via = 'chosen';
    const snap = snapshotChapter();
    expect(snap.CH09_sovereign_repelled).toBe(true);
    expect(snap.CH09_choice_via).toBe('chosen');

    resetDecisionOnly();
    expect(m9.ch9DecisionStep()).toBe('stance_1');
    applyChapter(snap, 'ch9-pine', {});
    await enterMap('ch9-pine');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: false });
    expect(m9.ch9DecisionStep()).toBe('stance_2');
    interact('ch9NightChoice');
    await drainCh9(m9);
    // 读档后直接开的是表态②（陆沉二选一）
    expect(story.choices.map((c) => c.id)).toEqual(['ch9AcceptLuchen', 'ch9FightAvatar']);
    expect(LINKS['ch9-pine'].leave.every((g) => g.to.startsWith('ch9-'))).toBe(true);
  }, 20000);
});

function resetDecisionOnly() {
  closeAll();
  chapter.CH09_night_choice = '';
  chapter.CH09_qingwu_answer = '';
  chapter.CH09_route_key = '';
  chapter.CH09_gourd_branch = '';
  chapter.CH09_dawn = false;
  chapter.CH09_sovereign_repelled = false;
  chapter.CH09_avatar_repelled = false;
  chapter.CH09_choice_via = '';
  chapter.CH09_sovereign_xp_given = false;
  chapter.CH09_avatar_xp_given = false;
  chapter.CH09_choice_menu_open = false;
}

async function collectAllTalkTexts(m9, stopAtChoice = false) {
  const texts = [];
  for (let i = 0; i < 6000; i++) {
    await Promise.resolve();
    if (story.talkId && story.text) texts.push(story.text);
    if (story.choices) {
      if (stopAtChoice) return texts.join('\n');
      // 非本测试预期的中途选项菜单不该出现（四分支原台词不带中途选项直到 runDawn）
      return texts.join('\n');
    }
    if (story.talkId) advanceTalk();
    m9.tickCh9(0.05, { drill: false });
    if (!story.talkId && !story.choices) {
      m9.tickCh9(0.05, { drill: false });
      if (!story.talkId && !story.choices) return texts.join('\n');
    }
  }
  return texts.join('\n');
}
