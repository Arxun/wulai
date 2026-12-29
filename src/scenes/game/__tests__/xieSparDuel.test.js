import { afterEach, beforeEach, describe, expect, it } from 'vitest';

async function cleanAll() {
  const { resetGameSession } = await import('../stores/gameSession');
  resetGameSession();
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  const ch1 = await import('../story/chapter1');
  ch1.resetChapterForTests();
  const { resetCombat } = await import('../stores/combatStore');
  resetCombat();
  const { resetBackstep } = await import('../stores/dodgeStore');
  resetBackstep();
  const { resetXieDuel } = await import('../story/xieSparDuel');
  resetXieDuel();
}

beforeEach(cleanAll);
afterEach(cleanAll);

function setPlayerAt(x, z) {
  return import('../stores/combatStore').then(({ world }) => {
    world.x = x;
    world.z = z;
  });
}

describe('谢孤鸿三招重做：醉里推山 / 回风拂柳 / 松间归元浪（J 迎招拆解 + 侧闪避让）', () => {
  it('三招形态各自不同：直线宽掌风、交错双月牙风刃、宽幅扇形酒浪', async () => {
    const d = await import('../story/xieSparDuel');

    // 第 1 招 wave：1 道直线宽掌风
    d.resetXieDuel();
    let spawned1 = 0;
    for (let i = 0; i < 80 && spawned1 === 0; i++) {
      d.stepXieDuel(0.05, 1, { playerX: d.XIE_HOME_X, playerZ: d.XIE_HOME_Z + 6, striking: false, dodging: false });
      const st = d.getXieDuelState();
      spawned1 = st.projectiles.length;
    }
    expect(spawned1).toBe(1);
    expect(d.getXieDuelState().projectiles[0].kind).toBe('wave');
    expect(d.getXieDuelState().projectiles[0].halfW).toBeGreaterThan(1.2);

    // 第 2 招 crescent：一轮内出 2 道方向不同的交叉月牙风刃
    d.resetXieDuel();
    const seenTags = new Set();
    for (let i = 0; i < 160; i++) {
      d.stepXieDuel(0.04, 2, { playerX: d.XIE_HOME_X, playerZ: d.XIE_HOME_Z + 7, striking: false, dodging: false });
      for (const p of d.getXieDuelState().projectiles) {
        expect(p.kind).toBe('crescent');
        seenTags.add(p.tag);
      }
      if (seenTags.size >= 2) break;
    }
    expect(seenTags.size).toBe(2);

    // 第 3 招 fan：蓄力更久、宽度更大
    expect(d.XIE_MOVE_DEFS[3].kind).toBe('fan');
    expect(d.XIE_MOVE_DEFS[3].windup).toBeGreaterThan(d.XIE_MOVE_DEFS[1].windup);
    expect(d.XIE_MOVE_DEFS[3].parryFar).toBeGreaterThan(d.XIE_MOVE_DEFS[1].parryFar);
  });

  it('路径 A · 掌风金色破招窗按 J：一招直接破式（不需要打满普通拆劲），HUD 同步亮窗', async () => {
    const d = await import('../story/xieSparDuel');
    d.resetXieDuel();
    const px = d.XIE_HOME_X, pz = d.XIE_HOME_Z + 7;

    let enteredWindow = false;
    let cleared = false;
    for (let i = 0; i < 120; i++) {
      cleared = d.stepXieDuel(0.03, 1, { playerX: px, playerZ: pz, striking: enteredWindow, dodging: false });
      if (cleared) break;
      const hv = d.computeXieHudView(px, pz);
      if (hv?.windowActive) {
        expect(hv.mode).toBe('window');
        expect(hv.statusText).toContain('按 J');
        enteredWindow = true;
      }
    }
    expect(enteredWindow).toBe(true);
    expect(cleared).toBe(true);

    const events = d.drainXieDuelEvents();
    const brk = events.find((e) => e.type === 'perfectBreak');
    expect(brk).toBeTruthy();
    expect(brk.variant).toBe('parry');
    expect(brk.big).toBe(true);
    expect(brk.moveName).toBe('醉里推山');
    expect(d.getXieDuelState().projectiles.length).toBe(0);
  });

  it('路径 B · 蓄力锁定后金光一闪近身迎拆，立即完美破式', async () => {
    const d = await import('../story/xieSparDuel');
    d.resetXieDuel();
    const px = d.XIE_HOME_X + 1.8, pz = d.XIE_HOME_Z + 1.2;

    let flashed = false;
    let cleared = false;
    for (let i = 0; i < 120; i++) {
      const st = d.getXieDuelState();
      const inFlash = st.phase === 'windup' && st.aimLocked && (st.phaseDur - st.phaseT) <= d.XIE_MOVE_DEFS[1].windupParryLead;
      if (inFlash) flashed = true;
      cleared = d.stepXieDuel(0.03, 1, { playerX: px, playerZ: pz, striking: inFlash, dodging: false });
      if (cleared) break;
    }
    expect(flashed).toBe(true);
    expect(cleared).toBe(true);
    const brk = d.drainXieDuelEvents().find((e) => e.type === 'perfectBreak');
    expect(brk?.variant).toBe('flash');
  });

  it('路径 C · 闪步无敌穿过掌风不掉血并点亮反击窗，随后按 J 借势反击破招', async () => {
    const d = await import('../story/xieSparDuel');
    d.resetXieDuel();
    // 玩家站在离锚点 5m 处（对齐第 1 招固定方向的瞄准：玩家不动则 aimYaw 直指玩家）
    const px = d.XIE_HOME_X, pz = d.XIE_HOME_Z + 5;

    // 预判本帧推进后会进入 hitR 时开启闪避（等价于人在掌风扑脸前按 L 闪）
    let dodged = false;
    for (let i = 0; i < 200; i++) {
      const st = d.getXieDuelState();
      const willHit = st.projectiles.some((pr) => {
        const afterX = pr.x + pr.vx * 0.03, afterZ = pr.z + pr.vz * 0.03;
        return Math.hypot(afterX - px, afterZ - pz) <= pr.hitR + 0.05;
      });
      d.stepXieDuel(0.03, 1, { playerX: px, playerZ: pz, striking: false, dodging: willHit });
      if (d.getXieDuelState().counterWindow > 0) { dodged = true; break; }
    }
    expect(dodged).toBe(true);
    // 闪避本身不掉血：无伤害队列记录
    expect(d.drainXieDuelDamage().length).toBe(0);
    const hv = d.computeXieHudView(px, pz);
    expect(hv.counterActive).toBe(true);

    // 反击窗内按 J（即使掌风已过身，也进入完美反击）
    const cleared = d.stepXieDuel(0.03, 1, { playerX: px, playerZ: pz, striking: true, dodging: false });
    expect(cleared).toBe(true);
    const brk = d.drainXieDuelEvents().find((e) => e.type === 'perfectBreak');
    expect(brk?.variant).toBe('counter');
  });

  it('普通近身拆劲保底 2/3/2 次仍破；远处空挥不白嫖进度', async () => {
    const d = await import('../story/xieSparDuel');
    d.resetXieDuel();

    // 第 1 招远处空挥 5 次不涨 hits
    for (let i = 0; i < 5; i++) {
      const c = d.stepXieDuel(0.4, 1, { playerX: d.XIE_HOME_X + 8, playerZ: d.XIE_HOME_Z, striking: true, dodging: false });
      expect(c).toBe(false);
      d.stepXieDuel(0.4, 1, { playerX: d.XIE_HOME_X + 8, playerZ: d.XIE_HOME_Z, striking: false, dodging: false });
    }
    expect(d.getXieDuelState().hits).toBe(0);

    // 回到近身贴脸普通拆满 2 次破第 1 招
    let c1 = false;
    for (let i = 0; i < 2 && !c1; i++) {
      c1 = d.stepXieDuel(0.4, 1, { playerX: d.XIE_HOME_X, playerZ: d.XIE_HOME_Z, striking: true, dodging: false });
      if (!c1) d.stepXieDuel(0.4, 1, { playerX: d.XIE_HOME_X, playerZ: d.XIE_HOME_Z, striking: false, dodging: false });
    }
    expect(c1).toBe(true);
  });

  it('掌风正面命中扣血但锁 1 点血不死（切磋非拼命）、给击退队列，同浪不重复扣', async () => {
    const ch1 = await import('../story/chapter1');
    const { combat, world } = await import('../stores/combatStore');
    const reg = await import('../maps/registry');
    const ss = await import('../story/storyStore');

    reg.setMapId('songjie');
    ch1.chapter.where = 'songjie';
    ch1.chapter.xieSpar = 1;
    await reg.loadMap('songjie');

    combat.hp = 4; // 低于单掌风 6 点伤害，检验锁 1 点下限
    ss.closeTalkForce();
    world.x = 3.4;
    world.z = -40 + 6.5; // 站在正前方挨掌风

    for (let i = 0; i < 120; i++) {
      ch1.noteSong([], 0.05);
      expect(combat.hp).toBeGreaterThanOrEqual(1);
    }
    expect(combat.hp).toBe(1); // 挨过掌风但未被打死，切磋不失败
    expect(ch1.chapter.xieSpar).toBe(1); // 挨打不清空轮次，仍可继续接招
    ch1.chapter.xieSpar = 0;
  });

  it('切磋定身邻怪并在赛后归还 hold 状态（原本 hold=true 的不误改）+ 完整三招剧情链拿齐 creed / wulaiManual / hunger', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const { chapter, interact } = ch1;
    const choose = ss.choose;
    const { noteSong } = ch1;
    const { hasRelic } = await import('../story/relics');
    const reg = await import('../maps/registry');

    ss.resetStory(); // 先 resetStory（内部会重置 chapter.where），再设松间场景状态
    reg.setMapId('songjie');
    await reg.loadMap('songjie');
    chapter.where = 'songjie';
    chapter.beat = 'song';
    chapter.woke = true;
    chapter.songGuestMet = false;

    const { currentLine } = ss;

    interact('xie');
    expect(ss.story.talkId).toBeTruthy();
    let g = 0;
    while (currentLine() && !currentLine().choices && g++ < 30) ss.advanceTalk();
    expect(currentLine().choices.map((c) => c.id)).toContain('start');
    choose('start');
    while (ss.story.talkId) ss.advanceTalk();
    expect(chapter.xieSpar).toBe(1);

    const mHeldBefore = { kind: 'pineWraith', x: 4.0, z: -39, dead: false, hold: false, cd: 0 };
    const mPreHold = { kind: 'mistVine', x: 5.0, z: -41, dead: false, hold: true, cd: 0 };
    const pack = [mHeldBefore, mPreHold];

    const d = await import('../story/xieSparDuel');

    // 三招全部用「完美窗按 J」打法通关（不用贴脸刷普通 J）
    for (let targetRound = 1; targetRound <= 3; targetRound++) {
      expect(chapter.xieSpar).toBe(targetRound);
      // 把玩家放到距谢孤鸿 6.5m 正对方向接掌风
      const { world } = await import('../stores/combatStore');
      world.x = d.XIE_HOME_X;
      world.z = d.XIE_HOME_Z + 6.5;
      let roundsGuard = 0;
      while (!ss.story.talkId && chapter.xieSpar > 0 && roundsGuard++ < 600) {
        noteSong(pack, 0.025);
        if (ss.story.talkId === '' && d.getXieDuelState().projectiles.some((pr) => pr.inWindow)) {
          ch1.notifyXieSparStrike();
          noteSong(pack, 0.016);
        }
      }
      expect(ss.story.talkId).toBeTruthy(); // 每招破完必进对话
      if (targetRound === 1) {
        expect(currentLine().choices.map((c) => c.id)).toEqual(['r1a', 'r1b']);
        choose('r1a');
        while (ss.story.talkId) ss.advanceTalk();
        expect(chapter.xieSpar).toBe(2);
      } else if (targetRound === 2) {
        while (ss.story.talkId) ss.advanceTalk();
        expect(chapter.xieSpar).toBe(3);
      } else {
        expect(currentLine().choices.map((c) => c.id)).toContain('r3a');
        choose('r3a');
        while (ss.story.talkId) ss.advanceTalk();
      }
    }

    expect(hasRelic('creed')).toBe(true);
    expect(hasRelic('wulaiManual')).toBe(true);
    expect(hasRelic('hunger')).toBe(true);
    expect(chapter.xieSpar).toBe(0);

    // 模拟玩家打完走出松间离开地图：定身归还（原先 hold=false 的恢复 false，原先 hold=true 的保持 true）
    const n = noteSong;
    chapter.where = 'bujian';
    n(pack, 0.016);
    expect(mHeldBefore.hold).toBe(false);
    expect(mPreHold.hold).toBe(true);
  });

  it('立牌单实例契约：songjie Scene 挂 XieSparStage 且切磋/震退保持期间静态立牌隐藏不叠影', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync('src/scenes/game/maps/songjie/Scene.jsx', 'utf8');
    expect(src).toContain('<XieSparStage />');
    expect(src).toContain('!(chapter.xieSpar > 0) && !isXieVisualHold()');
    const stageSrc = fs.readFileSync('src/scenes/game/maps/songjie/XieSparStage.jsx', 'utf8');
    expect(stageSrc).not.toContain('HuangshanStory');
    expect(stageSrc).not.toContain('createPortal'); // 防 R3F 内渲染 DOM portal 报错回归
  });
});
