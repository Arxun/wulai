import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ETERU_SKILL_DEFS,
  ETERU_SKILL_BY_KEY,
  selectGroundTarget,
  waveHitsMonster,
  describeDamageNumbers,
  isMonsterTargetable,
} from '../skills/eteru/eteruSkillDefs';
import {
  requestEteruSkill,
  applyDamageWave,
  evaluateEteruCast,
  tickEteruRuntime,
  clearAllEteruRuntime,
  getActiveEteruRuns,
  getActiveEteruPits,
  getEteruCd,
  eteruCastTime,
} from '../skills/eteru/eteruSkillRuntime';
import { combat, world, resetCombat, liveStats } from '../stores/combatStore';
import { resetStory, story } from '../story/storyStore';
import { setEteruKeyCode, resetEteruKeyCodes, getEteruKeyCodes } from '../skills/keybinds';
import { giveRelic, giveMat, resetRelics, applyMats } from '../story/relics';

function makeMockDeps(initialMonsters = []) {
  const state = {
    monsters: initialMonsters.map((m, i) => ({
      id: m.id ?? i + 1,
      kind: m.kind ?? 'pebble',
      x: m.x, z: m.z, y: m.y ?? 0,
      hp: m.hp ?? 200, dead: m.dead ?? false,
      stun: m.stun ?? 0, guarded: m.guarded ?? false,
      ...(m.bossAi ? { bossAi: m.bossAi } : {}),
      ...(m.spawned != null ? { spawned: m.spawned } : {}),
    })),
    calls: { xp: [], drops: [], mats: [], floats: [], hits: [] },
  };
  const specMap = {
    pebble: { def: 10, xp: 20, drop: { hp: 0.5 }, storyDrop: { wood: 1 }, scale: 1, radius: 0.5, respawnSec: [10, 20] },
    boss: { def: 20, xp: 100, drop: { blood: 0.2 }, storyDrop: null, scale: 2, radius: 1.0, respawnSec: [30, 40] },
  };
  const deps = {
    monsters: () => state.monsters,
    specOf: (m) => specMap[m.kind] || specMap.pebble,
    atk: () => 100,
    maxMp: () => 500,
    rollHit: (raw, def) => ({ dmg: Math.max(1, Math.round(raw - def * 0.55)), crit: false }),
    rollDot: (raw, def) => Math.max(1, Math.round(raw - def * 0.55)),
    noteHit: () => state.calls.hits.push(1),
    spawnFloat: (...args) => state.calls.floats.push(args),
    gainXp: (x) => state.calls.xp.push(x),
    rollDrops: (t, x, z) => state.calls.drops.push([t, x, z]),
    rollStoryMats: (s) => state.calls.mats.push(s),
    terrainY: () => 0,
    restrained: () => false,
  };
  return { state, deps };
}

beforeEach(() => {
  resetCombat();
  resetStory();
  resetRelics();
  applyMats({});
  clearAllEteruRuntime();
  // 正式解锁规则下的释放测试：给到足够等级、对应术法秘籍与陨星令媒介
  combat.level = 20;
  giveRelic('skillYinxing');
  giveRelic('skillLie');
  giveRelic('skillShuang');
  giveMat('meteorToken', 10);
  world.paused = false;
  world.x = 0; world.z = 0; world.yaw = 0;
  world.cast = null;
  resetEteruKeyCodes();
});

afterEach(() => {
  clearAllEteruRuntime();
  resetCombat();
  resetStory();
  resetRelics();
  applyMats({});
  world.paused = false;
  resetEteruKeyCodes();
});

describe('8 个 Eteru 术法参数表（标准平衡档）', () => {
  it('8 个术法键/码/蓝耗/冷却齐全，参数文案与描述完整，各伤害波时点落在视觉时长内', () => {
    expect(ETERU_SKILL_DEFS.length).toBe(6);
    expect(ETERU_SKILL_DEFS.map((d) => d.key)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(ETERU_SKILL_DEFS.map((d) => d.mp)).toEqual([10, 15, 22, 28, 26, 12]);
    expect(ETERU_SKILL_DEFS.map((d) => d.cd)).toEqual([3, 7, 8, 10, 9, 60]);
    for (const d of ETERU_SKILL_DEFS) {
      expect(d.damageText).toBeTruthy();
      expect(d.rangeText).toBeTruthy();
      expect(d.modeText).toBeTruthy();
      expect(d.desc.length).toBeGreaterThan(15);
      expect(eteruCastTime(d.visualEnd)).toBeGreaterThanOrEqual(0.4);
      expect(eteruCastTime(d.visualEnd)).toBeLessThanOrEqual(1.0);
      let prevAt = -1;
      for (const w of d.waves) {
        expect(w.at).toBeGreaterThan(prevAt - 1e-6);
        expect(w.at).toBeLessThan(d.visualEnd);
        prevAt = w.at;
      }
      const nums = describeDamageNumbers(d, 100);
      expect(nums.refTotalRaw).toBeGreaterThan(0);
    }
    // 三类混合释放映射检查：
    expect(ETERU_SKILL_BY_KEY['1'].mode).toBe('line');
    expect(ETERU_SKILL_BY_KEY['2'].mode).toBe('selfNova');
    expect(ETERU_SKILL_BY_KEY['4'].mode).toBe('cone'); // 4 号裂天斩（扇形）
    expect(ETERU_SKILL_BY_KEY['3'].mode).toBe('groundAoe');
    expect(ETERU_SKILL_BY_KEY['5'].mode).toBe('hybrid'); // 5 号霜岚·双刃
    expect(ETERU_SKILL_BY_KEY['6'].mode).toBe('groundAoe'); // 6 号陨石天降
    expect(ETERU_SKILL_BY_KEY['6'].name).toBe('陨石天降');
  });

  it('射程甜点位契约：明显远于普攻(2.7m)/崩击(3.5m)，但锁怪不超 10m、无怪兜底不超身前 5m', () => {
    const BASIC_RANGE = 2.7;
    const HEAVY_RANGE = 3.5;
    // 1 直线 8m：比崩击远 2 倍以上，且 ≤8.5m 不隔屏穿
    const w1 = ETERU_SKILL_BY_KEY['1'].waves[0];
    expect(w1.length).toBeGreaterThanOrEqual(HEAVY_RANGE * 2);
    expect(w1.length).toBeLessThanOrEqual(8.5);
    // 2 冰环自身圆 4.2m：大于崩击，用于近身解困，不超 4.5m
    expect(ETERU_SKILL_BY_KEY['2'].waves[0].radius).toBeGreaterThan(HEAVY_RANGE);
    expect(ETERU_SKILL_BY_KEY['2'].waves[0].radius).toBeLessThanOrEqual(4.5);
    // 6 扇形半径 6.2m：大于崩击，≤6.5m
    expect(ETERU_SKILL_BY_KEY['4'].waves[0].radius).toBeGreaterThan(HEAVY_RANGE + 1.5);
    expect(ETERU_SKILL_BY_KEY['4'].waves[0].radius).toBeLessThanOrEqual(6.5);

    for (const d of ETERU_SKILL_DEFS) {
      if (d.targetRange != null) {
        expect(d.targetRange).toBeGreaterThanOrEqual(9); // 锁怪至少 9m，保持手长优势
        expect(d.targetRange).toBeLessThanOrEqual(10); // 锁怪至多 10m，不再 14m 隔屏锁
        expect(d.fallbackDist).toBeGreaterThanOrEqual(4);
        expect(d.fallbackDist).toBeLessThanOrEqual(5); // 无怪兜底不超身前 5m
      }
      for (const w of d.waves) {
        if (w.radius != null && w.shape !== 'cone') {
          expect(w.radius).toBeGreaterThan(BASIC_RANGE); // 圆半径都比普攻大
          expect(w.radius).toBeLessThanOrEqual(5); // 圆半径封顶 5m
        }
        expect(w.length || 0).toBeLessThanOrEqual(8.5);
      }
    }
  });

  it('距离外的散怪不被隔空砸中：超 10m 的怪不触发锁定，落点落在身前 5m 兜底点', () => {
    // 一只怪在正前方 13m（超出 4 号 10m 锁怪范围），1 号剑气 8m 也够不到它
    const farMon = { id: 99, x: 0, z: -15, hp: 500, dead: false };
    const picked = selectGroundTarget(ETERU_SKILL_BY_KEY['3'].targetRange, ETERU_SKILL_BY_KEY['3'].fallbackDist, 0, 0, Math.PI, [farMon]);
    expect(picked.lockedOnMonster).toBe(false);
    expect(picked.z).toBeCloseTo(-5, 5);
    expect(waveHitsMonster(ETERU_SKILL_BY_KEY['3'].waves[0], { ox: 0, oz: 0, yaw: Math.PI, tx: picked.x, tz: picked.z }, farMon, 0.5)).toBe(false);
    expect(waveHitsMonster(ETERU_SKILL_BY_KEY['1'].waves[0], { ox: 0, oz: 0, yaw: Math.PI, tx: 0, tz: 0 }, farMon, 0.5)).toBe(false);

    // 近处在 9m 内（锁它！），13m 那只离它 4m 远，在 3.0m 圈外不受波及
    const nearMon = { id: 98, x: 0, z: -9, hp: 500, dead: false };
    const picked2 = selectGroundTarget(ETERU_SKILL_BY_KEY['3'].targetRange, ETERU_SKILL_BY_KEY['3'].fallbackDist, 0, 0, Math.PI, [farMon, nearMon]);
    expect(picked2.monsterId).toBe(98);
    expect(waveHitsMonster(ETERU_SKILL_BY_KEY['3'].waves[0], { ox: 0, oz: 0, yaw: Math.PI, tx: picked2.x, tz: picked2.z }, nearMon, 0.5)).toBe(true);
    expect(waveHitsMonster(ETERU_SKILL_BY_KEY['3'].waves[0], { ox: 0, oz: 0, yaw: Math.PI, tx: picked2.x, tz: picked2.z }, farMon, 0.5)).toBe(false);
  });

  it('回旋斩保留用户拍板的盖伦联动文案（防并行改动整段覆盖）', async () => {
    const { SKILL_BINDS } = await import('../skills/binds');
    const whirl = SKILL_BINDS.find((s) => s.id === 'whirl');
    expect(whirl.desc).toContain('盖伦');
    expect(whirl.desc).toContain('德玛西亚');
  });
});

describe('落点选择与三类范围几何判定', () => {
  it('智能选点只锁范围内最近活怪，跳过死怪与未登场 Boss，无怪时落到前方兜底点', () => {
    const monsters = [
      { id: 1, x: 0, z: 3, hp: 50, dead: false },
      { id: 2, x: 0, z: -2, hp: 50, dead: true }, // 已死不能锁（虽然在身后距离更近）
      { id: 3, x: 0, z: 1.5, hp: 0, dead: false }, // hp 0 跳过
      { id: 4, x: 0, z: 0.5, hp: 50, dead: false, bossAi: 'ch8Lord', spawned: false }, // 未登场跳过
      { id: 5, x: 0, z: 30, hp: 50, dead: false }, // 超 range 跳过
    ];
    const t = selectGroundTarget(12, 6, 0, 0, 0, monsters); // yaw=0 朝 +Z
    expect(t.lockedOnMonster).toBe(true);
    expect(t.monsterId).toBe(1);
    expect(t.x).toBe(0);
    expect(t.z).toBe(3);

    const farOnly = selectGroundTarget(12, 6, 0, 0, Math.PI / 2, [monsters[4]]); // 唯一怪在 z=30 超出 range=12，yaw=pi/2 朝 +X 兜底
    expect(farOnly.lockedOnMonster).toBe(false);
    expect(farOnly.x).toBeCloseTo(6, 5);
    expect(farOnly.z).toBeCloseTo(0, 5);
  });

  it('直线剑气只打前方不扭头，扇形只覆盖前方张角，自身圆心 360° 覆盖，落点圆不随人走位漂移', () => {
    const lineW = ETERU_SKILL_BY_KEY['1'].waves[0]; // length 10 width 2.6
    const ctx = { ox: 0, oz: 0, yaw: 0, tx: 8, tz: 8 };
    expect(waveHitsMonster(lineW, ctx, { x: 0, z: 5 }, 0.5)).toBe(true);
    expect(waveHitsMonster(lineW, ctx, { x: 0, z: -3 }, 0.5)).toBe(false); // 背后怪不打
    expect(waveHitsMonster(lineW, ctx, { x: 9, z: 5 }, 0.5)).toBe(false); // 侧边怪不打
    expect(waveHitsMonster(lineW, ctx, { x: 0, z: 14 }, 0.5)).toBe(false); // 超程怪不打

    const coneW = ETERU_SKILL_BY_KEY['4'].waves[0]; // 裂天斩扇形
    expect(waveHitsMonster(coneW, ctx, { x: 2, z: 4 }, 0.5)).toBe(true);
    expect(waveHitsMonster(coneW, ctx, { x: 0, z: -2 }, 0.5)).toBe(false); // 背后不打

    const selfW = ETERU_SKILL_BY_KEY['2'].waves[0];
    expect(waveHitsMonster(selfW, ctx, { x: -3, z: -2.5 }, 0.5, { x: 0, z: 0 })).toBe(true); // 自身背后也在圈内
    expect(waveHitsMonster(selfW, ctx, { x: 0, z: 6 }, 0.5, { x: 0, z: 0 })).toBe(false);

    const tW = ETERU_SKILL_BY_KEY['3'].waves[0]; // 雷暴 targetCircle at tx=8,tz=8
    expect(waveHitsMonster(tW, ctx, { x: 8.5, z: 8 }, 0.5, { x: 0, z: 0 })).toBe(true);
    expect(waveHitsMonster(tW, ctx, { x: 0, z: 0 }, 0.5, { x: 8, z: 8 })).toBe(false); // selfPos 不影响落点圆
  });
});

describe('伤害结算：扣血/冰缓/灼烧坑/击杀经验掉落/剧情保护怪', () => {
  it('直线穿透一次打多个目标，击杀才发经验掉落，范围外不掉血，冰环附加僵直，保护怪只掉 22% 血', () => {
    const { state, deps } = makeMockDeps([
      { id: 1, x: 0, z: 4, hp: 20 }, // 会被打死
      { id: 2, x: 0.6, z: 6, hp: 500 }, // 受伤存活
      { id: 3, x: 0, z: -4, hp: 500 }, // 背后，不受伤害
      { id: 4, x: 0, z: 5, hp: 200, kind: 'pebble', guarded: true }, // 受保护
    ]);
    state.monsters[3].kind = 'guest';
    const specForGuest = deps.specOf;
    deps.specOf = (m) => (m.kind === 'guest' ? { ...specForGuest(m), def: 0, xp: 30 } : specForGuest(m));
    // 把 guest 的 rollHit 原始差放大验证 22%：
    const baseRoll = deps.rollHit;
    deps.rollHit = (raw, def) => (def === 0 ? { dmg: 100, crit: true } : baseRoll(raw, def));

    const def = ETERU_SKILL_BY_KEY['1'];
    const r = applyDamageWave(def, def.waves[0], { ox: 0, oz: 0, yaw: 0, tx: 0, tz: 0 }, deps);
    expect(r.hits).toBe(3); // m1, m2, m4（m3 在身后不被打）
    expect(r.kills).toBe(1);
    expect(state.monsters[0].dead).toBe(true);
    expect(state.calls.xp).toEqual([20]);
    expect(state.calls.drops.length).toBe(1);
    expect(state.calls.mats.length).toBe(1);
    expect(state.monsters[1].hp).toBeLessThan(500);
    expect(state.monsters[1].hp).toBeGreaterThan(100);
    expect(state.monsters[2].hp).toBe(500); // 背后怪满血
    expect(state.monsters[3].hp).toBe(178); // 100 原始伤害被减为 22（且强制不暴击）
    expect(state.monsters[3].hp > 100).toBe(true);

    // 冰霜新星冰缓：
    const { state: s2, deps: d2 } = makeMockDeps([{ id: 10, x: -2, z: -1, hp: 300 }]);
    const frost = ETERU_SKILL_BY_KEY['2'];
    applyDamageWave(frost, frost.waves[0], { ox: 0, oz: 0, yaw: 0 }, d2);
    expect(s2.monsters[0].stun).toBeGreaterThanOrEqual(0.9);
  });

  it('陨石火坑每 0.5 秒一跳持续灼烧不吃暴击，寿命结束自动移除坑', () => {
    // 放在 (6,6)，距玩家 (0,0) 约 8.5m 在 14m 施法距离内 -> 锁定怪脚下 (6,6)：
    const { state, deps } = makeMockDeps([{ id: 1, x: 6, z: 6, hp: 5000 }]);
    let dotCalls = 0;
    deps.rollDot = (raw, def) => { dotCalls++; return Math.round(raw - def * 0.55); };
    world.paused = false;
    resetCombat();
    world.x = 0; world.z = 0; world.yaw = 0;
    combat.mp = 100;
    const res = requestEteruSkill('6', {
      skipVisuals: true, checkRestraint: false, deps,
      env: { paused: false, talkActive: false, dead: false, inCar: false, mp: 100, cd: 0, lock: false, castBusy: false, pending: false },
    });
    expect(res.ok).toBe(true);
    expect(res.target.x).toBe(6);
    expect(res.target.z).toBe(6);

    for (let i = 0; i < 18; i++) tickEteruRuntime(0.05, { deps }); // 推进 0.9s 跨过 0.85 主砸 -> 生成火坑
    expect(getActiveEteruPits().length).toBe(1);
    expect(getActiveEteruPits()[0].x).toBe(6);
    expect(dotCalls).toBe(0); // 主砸用 rollHit，不走 rollDot
    const hpAfterMain = state.monsters[0].hp;
    expect(hpAfterMain).toBeLessThan(5000);

    for (let i = 0; i < 90; i++) tickEteruRuntime(0.05, { deps }); // 再推进 4.5s
    expect(dotCalls).toBeGreaterThan(5); // 4 秒约 8 次跳伤
    expect(state.monsters[0].hp).toBeLessThan(hpAfterMain);
    expect(getActiveEteruPits().length).toBe(0); // 寿命结束自动清除
  });
});

describe('释放门槛：蓝耗、CD、对话/暂停/死亡/在车上/硬直保护', () => {
  const okEnv = () => ({ paused: false, talkActive: false, dead: false, inCar: false, mp: 100, cd: 0, lock: false, castBusy: false, pending: false });

  it('成功释放扣蓝进 CD 并按时结算伤害波；CD 与蓝不足拦截，关键状态全部拦截不误放', () => {
    const { state, deps } = makeMockDeps([{ id: 1, x: 0, z: 5, hp: 200 }]);
    combat.mp = 100;
    world.x = 0; world.z = 0; world.yaw = 0;
    const res = requestEteruSkill('1', { skipVisuals: true, checkRestraint: false, deps, env: { ...okEnv(), mp: 100 } });
    expect(res.ok).toBe(true);
    expect(combat.mp).toBe(90); // 耗蓝 10
    expect(getEteruCd('1')).toBeCloseTo(3, 5);
    expect(world.cast).toBe(res.run.cast);

    // 收势后伤害波按时命中（0.15s 时点）：
    for (let i = 0; i < 5; i++) tickEteruRuntime(0.05, { deps });
    expect(state.monsters[0].hp).toBeLessThan(200);

    // 同技能 CD 中再按 -> 拦截不扣蓝：
    combat.mp = 100;
    const again = requestEteruSkill('1', { skipVisuals: true, checkRestraint: false, deps, env: { ...okEnv(), mp: 100, cd: 2.5 } });
    expect(again.ok).toBe(false);
    expect(combat.mp).toBe(100);

    // 蓝不够 -> toast 提示且不扣 CD：
    combat.mp = 4;
    combat.eteruCds = {};
    const noMp = requestEteruSkill('1', { skipVisuals: true, checkRestraint: false, deps, env: { ...okEnv(), mp: 4, cd: 0 } });
    expect(noMp.ok).toBe(false);
    expect(combat.toast).toContain('蓝不够');
    expect(getEteruCd('1')).toBe(0);
    expect(combat.mp).toBe(4);

    // 关键状态（对话开启按 1–4 选选项、菜单暂停、死亡、在车上、普攻硬直中）一律不放术法、不动蓝与 CD：
    for (const patch of [{ talkActive: true }, { paused: true }, { dead: true }, { inCar: true }, { lock: true }]) {
      const e = { ...okEnv(), mp: 100, cd: 0, ...patch };
      const ev = evaluateEteruCast('1', e, false);
      expect(ev.ok, JSON.stringify(patch)).toBe(false);
    }
  });

  it('不同术法特效运行实例可并存，不互相抹掉；落点类三波只打圈内怪', () => {
    const { state, deps } = makeMockDeps([
      { id: 1, x: 5, z: 5, hp: 999 }, // 近处怪 -> 锁定它所在点
      { id: 2, x: 6, z: 5.5, hp: 999 }, // 紧邻另一只，也在 4.0m 圈内被波及！
      { id: 3, x: 20, z: 20, hp: 999 }, // 圈外怪不受影响
    ]);
    const env = { ...okEnv(), mp: 200, cd: 0 };
    const r3 = requestEteruSkill('3', { skipVisuals: true, checkRestraint: false, deps, env });
    expect(r3.ok).toBe(true);
    expect(r3.target.monsterId).toBe(1); // 锁最近怪 id=1 脚下
    expect(r3.target.x).toBe(5);
    const r5 = requestEteruSkill('6', { skipVisuals: true, checkRestraint: false, deps, env: { ...env, mp: 100 } });
    expect(r5.ok).toBe(true);
    expect(getActiveEteruRuns().length).toBe(2); // 两个 run 并存

    const hp1Before = state.monsters[0].hp, hp2Before = state.monsters[1].hp, hp3Before = state.monsters[2].hp;
    tickEteruRuntime(1.4, { deps }); // 推进到第 3 段 1.35s（单步 0.05s 上限 -> 这里分步推进）
    for (let i = 0; i < 30; i++) tickEteruRuntime(0.05, { deps });
    expect(state.monsters[0].hp).toBeLessThan(hp1Before);
    expect(state.monsters[1].hp).toBeLessThan(hp2Before); // 波及旁边那只怪 -> 证明是 AoE 不是单体！
    expect(state.monsters[2].hp).toBe(hp3Before); // 远处怪没掉血
  });

  it('术法 1–6 改键：默认 Digit1..6，可改其它键、冲突交换、保留键拒绝', () => {
    expect(getEteruKeyCodes()).toEqual(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6']);
    expect(setEteruKeyCode(0, 'KeyU').ok).toBe(true);
    expect(getEteruKeyCodes()[0]).toBe('KeyU');
    // 与第 2 术法默认键 Digit2 冲突时交换：
    expect(setEteruKeyCode(0, 'Digit2').ok).toBe(true);
    expect(getEteruKeyCodes()[0]).toBe('Digit2');
    expect(getEteruKeyCodes()[1]).toBe('KeyU');
    expect(setEteruKeyCode(0, 'KeyW').ok).toBe(false);
    expect(setEteruKeyCode(0, 'KeyJ').ok).toBe(false);
    expect(setEteruKeyCode(0, 'Space').ok).toBe(false);
  });
});
