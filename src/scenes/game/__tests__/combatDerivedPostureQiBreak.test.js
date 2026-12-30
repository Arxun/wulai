import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MOVES, tryLightAttack, trySkill, tryWhirl, tickMoves, tickMoveDash,
  planPhysicalCast, resetMoves, moveProgress,
} from '../../../lib/animation/combatMoves';
import {
  POSTURE_SPEC, applyPostureOnHit, postureDamageMult, tickPostureOnMonster, supportsPosture,
} from '../monsters/postureRules';
import {
  QI_BREAK_SPEC, checkQiBreak, computeQiBreakShock, commitQiBreakSuccess, resetQiBreak, qiBreakState,
} from '../stores/qiBreakStore';

afterEach(async () => {
  const { takeRelic } = await import('../story/relics');
  takeRelic('skillWhirl'); takeRelic('skillBeng');
  const { setAttackRestraint, setMeleeTargetFinder } = await import('../skills');
  setAttackRestraint(null);
  setMeleeTargetFinder(null);
  const { resetBackstep } = await import('../stores/dodgeStore');
  resetBackstep();
  resetQiBreak();
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
});

describe('派生连招（K/E 收招窗口派生 + 连段第2/3段派生横断斩/升风旋并回接下一段，次数封顶防无限连）', () => {
  it('崩击收招后 0.45s 窗口内按 J 接裂地追击（突进 1.5m、耗蓝 4 计划），收招后不再续派生窗口防循环', () => {
    const w = { move: '', swing: 0, heavy: 0, combo: 0, comboGate: 0, yaw: 0 };
    expect(trySkill(w)).toBe(true);
    tickMoves(w, 1.0); // 崩击 0.92s 结束
    expect(w.deriveWindow).toBeCloseTo(0.45, 3);
    expect(w.deriveFrom).toBe('skill');
    tickMoves(w, 0.2); // 过 0.2s 仍在窗口内
    expect(w.deriveWindow).toBeCloseTo(0.25, 3);

    const plan = planPhysicalCast(w, 'light');
    expect(plan.moveId).toBe('liedi');
    expect(plan.mpCost).toBe(4);
    expect(MOVES.liedi.range).toBeGreaterThan(MOVES.stab.range); // 范围比平A宽
    expect(MOVES.liedi.knock).toBeGreaterThan(MOVES.stab.knock); // 击退更强

    expect(tryLightAttack(w)).toBe(true);
    expect(w.move).toBe('liedi');
    // 平滑突进总位移精确为 1.5m（半步突进）
    let sum = 0;
    for (let i = 0; i < 40; i++) {
      const d = tickMoveDash(w, 0.02);
      sum += Math.hypot(d.dx, d.dz);
      tickMoves(w, 0.02);
    }
    expect(sum).toBeCloseTo(1.5, 3);
    expect(w.move).toBe(''); // 已收招
    expect(w.deriveWindow || 0).toBe(0); // 派生招不再开新窗口

    // 超过 0.45s 窗口按 J 回到普通四连第一段 stab
    const w2 = { move: '', swing: 0, heavy: 0, combo: 0, comboGate: 0, yaw: 0 };
    trySkill(w2); tickMoves(w2, 1.0); tickMoves(w2, 0.6);
    expect(w2.deriveWindow).toBe(0);
    expect(tryLightAttack(w2)).toBe(true);
    expect(w2.move).toBe('stab');
  });

  it('回旋斩收招后按 J 接追魂突刺（基础突进 3.5m，支持短吸附停在目标前）', () => {
    const w = { move: '', swing: 0, heavy: 0, combo: 0, comboGate: 0, yaw: 0 };
    expect(tryWhirl(w)).toBe(true);
    tickMoves(w, 3.05);
    expect(w.deriveFrom).toBe('whirl');
    expect(planPhysicalCast(w, 'light').moveId).toBe('zhuichong');
    expect(planPhysicalCast(w, 'light').mpCost).toBe(0);
    expect(tryLightAttack(w)).toBe(true);
    expect(w.move).toBe('zhuichong');
  });

  it('普攻第 2/3 段按 K 派生横断斩、按 E 派生升风旋：保留连段进度收招自动接回下一段，且每次连段限回接一次防无限连', () => {
    const w = { move: '', swing: 0, heavy: 0, combo: 0, comboGate: 0, yaw: 0 };
    // 起手第 1 段 stab 播完接第 2 段 cleave
    tryLightAttack(w); tickMoves(w, 0.31);
    tryLightAttack(w);
    expect(w.move).toBe('cleave');
    tickMoves(w, 0.16); // 进度 ~0.44 >= 0.3

    const plan = planPhysicalCast(w, 'skill');
    expect(plan.moveId).toBe('hengslash');
    expect(plan.mpCost).toBe(6);
    expect(trySkill(w)).toBe(true);
    expect(w.move).toBe('hengslash');
    tickMoves(w, 0.36); // 横断斩 0.34s 播完
    expect(w.move).toBe('slash'); // 自动接回第 3 段普攻！

    // 关键防无限连：此时已消耗掉本段连段的 1 次回接名额，再按 K 不能再派生横断斩（只能按原 K 规则返回 false）
    expect(w.deriveReturns).toBe(1);
    expect(planPhysicalCast(w, 'skill').isDerive).toBe(false);
    expect(trySkill(w)).toBe(false); // 不再无脑派生横断斩刷伤害

    // 第 3 段换 K 派生 E（新开一条连段测试 E 分支升风旋）
    const w2 = { move: '', swing: 0, heavy: 0, combo: 0, comboGate: 0, yaw: 0 };
    tryLightAttack(w2); tickMoves(w2, 0.31);
    tryLightAttack(w2); tickMoves(w2, 0.38); // cleave 播完
    tryLightAttack(w2); // slash 第3段
    tickMoves(w2, 0.2); // slash 进度 > 0.3
    const pE = planPhysicalCast(w2, 'whirl');
    expect(pE.moveId).toBe('updraft');
    expect(pE.mpCost).toBe(8);
    expect(pE.whirlCdCost).toBe(0); // 不占回旋斩 10s CD
    expect(tryWhirl(w2)).toBe(true);
    expect(w2.move).toBe('updraft');
    expect(w2.spin).toBeGreaterThanOrEqual(0); // spin 视觉旋转字段由 tickMoves 推进
    tickMoves(w2, 0.05);
    expect(w2.spin).toBeGreaterThan(0);
  });

  it('执行层 perform* 正确扣蓝、不占回旋斩 CD；蓝不够放裂地追击保底退回普通普攻；追魂突刺软锁定目标停在身前', async () => {
    const { performLightAttack, performWhirl, performSkill, setMeleeTargetFinder } = await import('../skills');
    const { combat, world, resetCombat } = await import('../stores/combatStore');
    const { giveRelic } = await import('../story/relics');
    resetCombat();
    giveRelic('skillWhirl'); giveRelic('skillBeng');
    await setAttackRestraintNull();

    // 1) 派生窗口裂地追击扣 4 蓝
    Object.assign(world, { swing: 0, heavy: 0, lock: false, move: '', moveProgressDummy: 0, deriveWindow: 0.4, deriveFrom: 'skill', queued: false });
    combat.mp = 100;
    expect(performLightAttack(world, {})).toBe(true);
    expect(world.move).toBe('liedi');
    expect(combat.mp).toBe(96);

    // 2) 蓝不够（剩 2 蓝 < 4 蓝）保底退普通普攻且不动派生扣蓝
    resetMoves(world);
    Object.assign(world, { swing: 0, heavy: 0, lock: false, move: '', combo: 0, comboGate: 0, deriveWindow: 0.4, deriveFrom: 'skill' });
    combat.mp = 2;
    expect(performLightAttack(world, {})).toBe(true);
    expect(world.move).toBe('stab');
    expect(combat.mp).toBe(2);

    // 3) 连段第2段派生升风旋：扣 8 蓝且不写 whirlCd
    resetMoves(world);
    Object.assign(world, { swing: 0.2, heavy: 0, lock: false, move: 'cleave', combo: 2, deriveReturns: 0 });
    tickMoves(world, 0.01);
    combat.mp = 50; combat.whirlCd = 0;
    expect(performWhirl(world)).toBe(true);
    expect(world.move).toBe('updraft');
    expect(combat.mp).toBe(42);
    expect(combat.whirlCd).toBe(0);

    // 3b) 连段第2段派生横断斩：扣 6 蓝并回接下一段
    resetMoves(world);
    Object.assign(world, { swing: 0.2, heavy: 0, lock: false, move: 'cleave', combo: 2, deriveReturns: 0 });
    combat.mp = 50;
    expect(performSkill(world)).toBe(true);
    expect(world.move).toBe('hengslash');
    expect(combat.mp).toBe(44);

    // 4) 追魂突刺软锁定：前方偏 30° 4.5m 处假目标 → 吸附朝向它并停在它前面约 1.5m
    resetMoves(world);
    world.x = 0; world.z = 0; world.yaw = 0;
    setMeleeTargetFinder(() => ({ x: 2.0, z: 4.2 })); // dist = 4.65m，夹角 ~25°
    Object.assign(world, { swing: 0, heavy: 0, lock: false, move: '', deriveWindow: 0.4, deriveFrom: 'whirl' });
    combat.mp = 50;
    expect(performLightAttack(world, {})).toBe(true);
    expect(world.move).toBe('zhuichong');
    expect(Math.abs(world.yaw - Math.atan2(2.0, 4.2))).toBeLessThan(1e-6); // 朝向已吸附对准目标
    let moved = 0;
    for (let i = 0; i < 30; i++) {
      const d = tickMoveDash(world, 0.02);
      moved += Math.hypot(d.dx, d.dz);
    }
    // 目标距离 4.56m，停在距目标约 1.5m 处 → 突进距离约 3.06m（夹在 0.6~3.5 之间）
    expect(moved).toBeGreaterThan(2.5);
    expect(moved).toBeLessThan(3.51);
  });
});

function setAttackRestraintNull() {
  return import('../skills').then(({ setAttackRestraint }) => setAttackRestraint(null));
}

describe('Boss/精英架势条：难叠不易破、2.2s 脱手回升、2.5s 破防 +30% 承伤，韩戍破防打断红圈且破防期可正常击杀', () => {
  it('纯规则：普通小怪不开架势；精英/Boss 按招式削架势，打满触发 2.5s 破防与 1.3 倍承伤，破防后不叠加、到时清零', () => {
    const trash = { hp: 100, hpMax: 100 };
    expect(supportsPosture(trash, {})).toBe(false);
    applyPostureOnHit(trash, {}, 'skill');
    expect(trash.posture || 0).toBe(0);

    const boss = { bossAi: 'ch7Boss', hpMax: 22000, hp: 22000 };
    // 新难度契约：Boss 架势上限 260，两套四段普攻（5+6+7+11=29 ×2 = 58）远不足以破防
    expect(POSTURE_SPEC.bossMax).toBe(260);
    const oneCombo = () => { for (const mv of ['stab', 'cleave', 'slash', 'spin']) applyPostureOnHit(boss, {}, mv); };
    oneCombo();
    expect(boss.posture).toBe(29);
    oneCombo();
    expect(boss.posture).toBe(58);
    expect(boss.postureBrokenT || 0).toBe(0); // 两套普攻绝不一碰就破
    // 崩击（20）×12 = 240，再来两段普攻（5 + 6）到 251 不破，再一段 cleave(6) 到 257 不破，再 slash(7) 破防
    applyPostureOnHit(boss, {}, 'skill');
    for (let i = 0; i < 9; i++) expect(applyPostureOnHit(boss, {}, 'skill').brokenJustNow).toBe(false); // 共 10 次崩击 = 200 + 58 = 258 未破
    const r = applyPostureOnHit(boss, {}, 'stab'); // 258 + 5 = 263 >= 260 破防
    expect(r.brokenJustNow).toBe(true);
    expect(boss.postureBrokenT).toBeCloseTo(POSTURE_SPEC.duration, 5);
    expect(postureDamageMult(boss)).toBe(1.3);

    // 破防期间继续打：不重复触发也不累加架势
    const again = applyPostureOnHit(boss, {}, 'skill');
    expect(again.brokenJustNow).toBe(false);
    expect(boss.posture || 0).toBe(0);

    // 破防计时递减（sim 时钟）→ 2.6s 后结束、架势清零、倍率回 1
    tickPostureOnMonster(boss, 1.0);
    expect(boss.postureBrokenT).toBeCloseTo(1.5, 4);
    tickPostureOnMonster(boss, 1.6);
    expect(boss.postureBrokenT).toBe(0);
    expect(postureDamageMult(boss)).toBe(1);
    expect(boss.posture).toBe(0);

    // 自然回升：破防结束清架势后，削到 22 后停手超过 2.2s 宽限开始回退
    applyPostureOnHit(boss, {}, 'skill'); // 20
    expect(boss.posture).toBe(20);
    tickPostureOnMonster(boss, 2.0); // idle 2s < decayDelay(2.2s) 尚未回升
    expect(boss.posture).toBe(20);
    tickPostureOnMonster(boss, 0.4); // idle 达 2.4s > 2.2s，架势开始回退
    expect(boss.posture).toBeLessThan(20);
  });

  it('韩戍实战集成：破防打断正在读条的招式与红圈预警、头顶金色「破防！」飘字，破防期间伤害仍能击杀 Boss', async () => {
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const boss = await import('../story/ch7BossRuntime');
    const { bindMonsterPack, getMonsterPack } = await import('../monsters/pack');
    const ss = await import('../story/storyStore');
    const { combat, grantWeapon, equipWeapon, world } = await import('../stores/combatStore');

    ss.closeTalkForce(); ss.resetStory();
    boss.abortHanshuBossRuntime();
    grantWeapon('storm'); equipWeapon('storm');
    combat.level = 60; combat.hp = 20000; combat.dead = false;

    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7MetWanshu = true; ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.CH07_soul_restored = true;
    ch1.chapter.picked.ch7HanshuDefeated = false;
    await reg.enterMap('ch7-gate', { place: 'south' });
    ch1.chapter.where = 'ch7-gate';

    const raw = boss.makeHanshuEntity();
    const pack = [raw];
    bindMonsterPack(pack);
    world.x = raw.x; world.z = raw.z + 2.5;

    expect(boss.startHanshuBossBattle({ placePlayer: false })).toBe(true);
    // 推完 intro 2s 进 fight
    for (let i = 0; i < 60 && boss.hanshu.stage === 'intro'; i++) boss.tickHanshuBoss(0.05);
    expect(boss.hanshu.stage).toBe('fight');

    // 给韩戍设一个正在读条的攻击动作与红圈预警
    boss.hanshu.moveId = 'slam'; boss.hanshu.moveDur = 2.85; boss.hanshu.moveT = 1.0;
    boss.hanshu.warnKind = 'circle'; boss.hanshu.warnProgress = 0.4;
    const ent = getMonsterPack().find((m) => m && m.bossAi === 'ch7Boss');
    expect(ent).toBeTruthy();

    // 连续蓄满架势到破防（直接对实体调用破防累加并触发一次 sim 命中架势函数）
    ent.posture = POSTURE_SPEC.bossMax - 15; // 接近满架势（260 新上限下）
    const pr = applyPostureOnHit(ent, { hp: boss.hanshu.maxHp, boss: true }, 'skill'); // +20 打满触发破防
    expect(pr.brokenJustNow).toBe(true);

    boss.tickHanshuBoss(0.016);
    // 破防生效：韩戍当前出招和红圈全部被打断清空，仍在 fight 状态
    expect(boss.hanshu.postureBrokenT).toBeGreaterThan(2.0);
    expect(boss.hanshu.moveId).toBe('');
    expect(boss.hanshu.warnKind).toBe('');
    expect(boss.hanshu.stage).toBe('fight');
    const hud = boss.readHanshuHud();
    expect(hud.postureBroken).toBe(true);
    expect(hud.postureMax).toBeGreaterThanOrEqual(100);

    // 关键：破防期间把韩戍血量砍空 → 下一帧 tick 必须正常判胜利，绝不能被破防守卫卡住无敌
    ent.hp = 10;
    boss.tickHanshuBoss(0.016);
    expect(boss.hanshu.hp).toBeLessThanOrEqual(10);
    ent.hp = 0;
    boss.tickHanshuBoss(0.016);
    expect(boss.hanshu.stage).toBe('victory');
    ss.closeTalkForce();
    boss.abortHanshuBossRuntime();
  });

  it('场景与 HUD 源码契约：韩戍血条下带架势条、破防大字与金色法阵；新派生与强闪特效已挂载', () => {
    const hs = fs.readFileSync('src/scenes/game/story/Ch7HanshuBoss.jsx', 'utf8');
    expect(hs).toContain('架势崩解 · 承伤 +30%');
    expect(hs).toContain('breakLabelRef');
    expect(hs).toContain('kneelGroupRef');
    const pl = fs.readFileSync('src/scenes/game/hero/Player.jsx', 'utf8');
    expect(pl).toContain('<DerivedMoveFx />');
    expect(pl).toContain('<QiBreakFx />');
    expect(pl).toContain('runQiBreakDodge(dir.x, dir.z)');
  });
});

describe('破气强闪（④）：冰封按闪触发，30 蓝 10s 独立 CD，不碰普通闪 CD，震开 3.5m 小怪不推 Boss', () => {
  it('纯判定边界：非冰封不触发强闪；蓝 <30 拒绝且不消耗任何状态；CD 中拒绝', () => {
    expect(checkQiBreak({ frozen: 0, mp: 100, cd: 0 }).reason).toBe('not_frozen');
    expect(checkQiBreak({ frozen: 1.2, mp: 29, cd: 0 }).reason).toBe('mp');
    expect(checkQiBreak({ frozen: 1.2, mp: 100, cd: 6.5 }).reason).toBe('cd');
    expect(checkQiBreak({ frozen: 0.5, mp: 30, cd: 0 }).ok).toBe(true);
  });

  it('startQiBreakDash 不覆盖也不检查普通闪 CD，且给 0.5s 无敌与更长距离位移', async () => {
    const { tryStartBackstep, startQiBreakDash, backstepState, tickBackstep, resetBackstep } = await import('../stores/dodgeStore');
    resetBackstep();
    expect(tryStartBackstep(1, 0)).toBe(true);
    expect(backstepState.cd).toBeCloseTo(1.1, 4); // 普通闪已进 CD
    backstepState.active = false; // 模拟普通闪位移已结束但 CD 还剩 0.4s
    backstepState.cd = 0.4;

    expect(startQiBreakDash(0, 1, { duration: 0.2, invuln: 0.5, distance: 5.4 })).toBe(true);
    expect(backstepState.cd).toBeCloseTo(0.4, 4); // 普通闪 CD 原封不动保留！
    expect(backstepState.invuln).toBeGreaterThanOrEqual(0.5);
    const step = tickBackstep(0.05);
    expect(step).toBeGreaterThan(0);
  });

  it('震气圈计算：3.5m 内小怪被向外推开、圈外小怪不受影响、Boss 原地不动', () => {
    resetQiBreak();
    const list = [
      { id: 1, x: 1.2, z: 0, hp: 100 },        // 圈内贴身小怪
      { id: 2, x: 3.2, z: 0, hp: 100 },        // 圈内边缘小怪
      { id: 3, x: 5.0, z: 0, hp: 100 },        // 圈外不受影响
      { id: 4, x: 1.0, z: 1.0, hp: 22000, bossAi: 'ch7Boss' }, // 圈内 Boss 不推
    ];
    const res = computeQiBreakShock(list, 0, 0);
    const r1 = res.find((r) => r.m.id === 1);
    const r2 = res.find((r) => r.m.id === 2);
    const r3 = res.find((r) => r.m.id === 3);
    const r4 = res.find((r) => r.m.id === 4);
    expect(r1.pushed).toBe(true);
    expect(Math.hypot(r1.nx, r1.nz)).toBeGreaterThan(2.5); // 被推离原位
    expect(r2.pushed).toBe(true);
    expect(r3).toBeUndefined(); // 圈外不在结果里
    expect(r4.pushed).toBe(false);
    expect(r4.nx).toBe(1.0); // Boss 不动

    const s0 = qiBreakState.serial;
    commitQiBreakSuccess(0, 0, 0, 1);
    expect(qiBreakState.serial).toBe(s0 + 1);
    expect(qiBreakState.cd).toBe(QI_BREAK_SPEC.cooldown);
  });

  it('跨循环联跑：sim.js 推进破防秒数 + 韩戍 tickHanshuBoss 停招与恢复，2.5s 后 Boss 自动解除定身恢复出招', async () => {
    const { tickMonster } = await import('../monsters/sim');
    const { MONSTER_KINDS } = await import('../monsters/kinds');
    const boss = await import('../story/ch7BossRuntime');
    const { getMonsterPack } = await import('../monsters/pack');
    const { world } = await import('../stores/combatStore');

    const ent = getMonsterPack().find((m) => m && m.bossAi === 'ch7Boss');
    // 上一场测试已进 victory/abort，这里重新开一场干净 boss 战确保处于 fight
    boss.abortHanshuBossRuntime();
    // 若怪表里没有实体则手动造一只
    let e = ent;
    if (!e) {
      e = boss.makeHanshuEntity();
      const { bindMonsterPack } = await import('../monsters/pack');
      bindMonsterPack([e]);
    }
    boss.startHanshuBossBattle({ placePlayer: false });
    for (let i = 0; i < 60 && boss.hanshu.stage === 'intro'; i++) boss.tickHanshuBoss(0.05);
    expect(boss.hanshu.stage).toBe('fight');
    const live = getMonsterPack().find((m) => m && m.bossAi === 'ch7Boss') || e;
    world.x = live.x; world.z = live.z + 2.2; world.striking = false; world.swing = 0; world.heavy = 0;

    live.posture = 99;
    applyPostureOnHit(live, { boss: true, hp: 22000 }, 'skill');
    boss.hanshu.moveId = 'slam'; boss.hanshu.moveDur = 2.85; boss.hanshu.moveT = 1.0;

    // 先跑 0.4s：应该进入破防且打断 slam
    for (let f = 0; f < 8; f++) {
      tickMonster(live, {}, { dt: 0.05, dtRaw: 0.05, camera: null, frame: f, frozen: false });
      boss.tickHanshuBoss(0.05);
    }
    expect(live.postureBrokenT).toBeGreaterThan(1.5);
    expect(boss.hanshu.moveId).toBe('');
    expect(boss.hanshu.stage).toBe('fight');

    // 跑满 2.8s（共 3.2s 模拟时间）→ 破防到期解除，Boss 恢复正常出招循环
    for (let f = 0; f < 56; f++) {
      tickMonster(live, {}, { dt: 0.05, dtRaw: 0.05, camera: null, frame: 100 + f, frozen: false });
      boss.tickHanshuBoss(0.05);
    }
    expect(live.postureBrokenT || 0).toBe(0);
    expect(boss.hanshu.postureBrokenT || 0).toBe(0);
    expect(boss.hanshu.stage).toBe('fight');
    // 破防结束后应已正常恢复 Boss AI（冷却在递减或已选出新招式）
    expect(boss.hanshu.moveId !== '' || boss.hanshu.cool < 10).toBe(true);
    boss.abortHanshuBossRuntime();
  });

  it('GitHub 移植冰川冰材质模块：冰晶几何无 NaN、法线齐全，冰膜/冰面材质含 uFreezeLine 与爬霜 uniform', async () => {
    const g = await import('../fx/glacialIceMaterials');
    const shared = g.createIceSharedUniforms();
    expect(shared.uTime.value).toBe(0);
    expect(shared.uEnvMap.value).toBeTruthy(); // 内置程序化环境贴图已生成
    const geo = g.createUprightCrystalGeometry({ sides: 6, seed: 3 });
    const pos = geo.attributes.position.array;
    const norm = geo.attributes.normal.array;
    expect(pos.length).toBeGreaterThan(30);
    expect(pos.length).toBe(norm.length);
    for (let i = 0; i < pos.length; i++) expect(Number.isFinite(pos[i])).toBe(true);

    const mFilm = g.createFrostCrystalMaterial(shared, { opacity: 0.4, freezeLine: 0.2 });
    expect(mFilm.uniforms.uFreezeLine.value).toBe(0.2);
    mFilm.uniforms.uFreezeLine.value = 1.8;
    expect(mFilm.uniforms.uFreezeLine.value).toBe(1.8);
    const mFloor = g.createFrostFloorMaterial(shared, { radius: 1.0, outer: 1.5 });
    expect(mFloor.uniforms.uRadius.value).toBe(1.0);
    expect(mFloor.uniforms.uFront.value).toBe(1.5);
    geo.dispose(); mFilm.dispose(); mFloor.dispose();
  });
});
