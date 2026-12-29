import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { tickMoves } from '../../../lib/animation/combatMoves';
import {
  HITSTOP,
  MAX_PLAYER_HITSTOP,
  bang,
  combat,
  consumeFreeze,
  consumeMonsterHitstop,
  consumePlayerHitstop,
  floats,
  fx,
  loot,
  monsterHitstopForHit,
  playerHitstopForMove,
  world,
} from '../stores/combatStore';
import { RIG_ATTACK, tickMonster } from '../monsters/sim';
import { MONSTER_KINDS } from '../monsters/kinds';
import { vehicle } from '../vehicles/runtime';
import {
  analogMove,
  beginMobileHold,
  clearMobileKeys,
  endMobileHold,
  installMobileInputSafety,
  isPrimaryPointer,
  mobileKeys,
  releaseMobileHolds,
  setAnalogMove,
  subscribeMobilePress,
  subscribeMobileRelease,
} from '../mobile/mobileInputStore';

let savedWorld;
let savedFx;
let savedCombat;
let savedLootLen;
let savedFloats;
let savedInCar;
const unsubs = [];

beforeEach(() => {
  savedWorld = { ...world, crater: { ...world.crater } };
  savedFx = { ...fx, sparks: fx.sparks.slice() };
  savedCombat = {
    hp: combat.hp, dead: combat.dead, hurt: combat.hurt, hitAngle: combat.hitAngle,
    hitGuard: combat.hitGuard, slow: combat.slow, xp: combat.xp, level: combat.level,
    toast: combat.toast, toastAge: combat.toastAge,
  };
  savedLootLen = loot.length;
  savedFloats = floats.slice();
  savedInCar = vehicle.inCar;

  releaseMobileHolds();
  floats.length = 0;
  Object.assign(world, {
    x: 0, z: 0, y: 0, yaw: Math.PI / 2, camYaw: Math.PI, air: false,
    move: '', swing: 0, heavy: 0, striking: false, queued: false, combo: 0, comboGate: 0,
    spin: 0, lock: false, paused: false, waveR: 0, cast: null,
  });
  world.crater = { on: false, x: 0, y: 0, z: 0, r: 6.5, age: 0 };
  fx.stop = 0;
  fx.shake = 0;
  fx.knockX = 0;
  fx.knockZ = 0;
  combat.hp = 5000;
  combat.dead = false;
  vehicle.inCar = false;
});

afterEach(() => {
  vi.restoreAllMocks();
  while (unsubs.length) unsubs.pop()();
  releaseMobileHolds();
  Object.assign(world, savedWorld);
  world.crater = savedWorld.crater;
  Object.assign(fx, savedFx);
  fx.sparks.length = 0;
  fx.sparks.push(...savedFx.sparks);
  Object.assign(combat, savedCombat);
  loot.length = savedLootLen;
  floats.length = 0;
  floats.push(...savedFloats);
  vehicle.inCar = savedInCar;
});

function makeMonster(id, overrides = {}) {
  return {
    id,
    kind: 'pebble',
    x: 1.5,
    y: 0,
    z: 0,
    homeX: 1.5,
    homeZ: 0,
    hp: 500,
    dead: false,
    cd: 0.8,
    swing: 0,
    swingHit: false,
    stun: 0,
    hitLock: 0,
    burnLock: 0,
    hurt: 0,
    yaw: 0,
    moving: false,
    zone: null,
    hold: false,
    ...overrides,
  };
}

function stepMonster(m, dt = 0.016, frame = 1) {
  const hs = consumeMonsterHitstop(m, dt);
  tickMonster(m, {}, { dt: hs.dt, dtRaw: dt, camera: null, frame, frozen: hs.frozen });
  return hs;
}

function faceMonsterWithStab() {
  world.move = 'stab';
  world.swing = 0.2;
  world.heavy = 0;
  world.striking = true;
  world.yaw = Math.PI / 2; // 正前方 +X
}

describe('局部顿帧核心契约：只冻交手双方，其余怪物与世界时钟照常', () => {
  it('四档顿帧参数为 22 / 32 / 44 / 50ms，映射覆盖格挡、旋斩、大招扫场、暴击/重击与击杀', () => {
    expect(HITSTOP).toEqual({ guard: 0.022, hit: 0.032, finisher: 0.044, knockdown: 0.05 });
    expect(MAX_PLAYER_HITSTOP).toBe(0.05);

    expect(playerHitstopForMove({ moveId: 'stab', mult: 1, crit: false })).toBe(0.032);
    expect(playerHitstopForMove({ moveId: 'stab', mult: 1, crit: true })).toBe(0.044);
    expect(playerHitstopForMove({ moveId: 'skill', mult: 2.4, crit: false })).toBe(0.044);
    expect(playerHitstopForMove({ moveId: 'stab', mult: 1, kill: true })).toBe(0.05);
    expect(playerHitstopForMove({ moveId: 'stab', mult: 1, guarded: true })).toBe(0.022);
    expect(playerHitstopForMove({ moveId: 'whirl', mult: 0.8 })).toBe(0.022);
    expect(playerHitstopForMove({ moveId: 'wulai', mult: 10 })).toBe(0);

    expect(monsterHitstopForHit({ mult: 1, crit: false })).toBe(0.032);
    expect(monsterHitstopForHit({ mult: 1, crit: true })).toBe(0.044);
    expect(monsterHitstopForHit({ mult: 1, guarded: true })).toBe(0.022);
  });

  it('consumeFreeze 精确扣减并把剩余时间还给本帧：既不少扣也不吞掉下一帧时间', () => {
    const a = consumeFreeze(0.032, 0.016);
    expect(a.left).toBeCloseTo(0.016, 9);
    expect(a.dt).toBe(0);
    expect(a.frozen).toBe(true);

    const b = consumeFreeze(0.016, 0.05);
    expect(b.left).toBe(0);
    expect(b.dt).toBeCloseTo(0.034, 9); // 0.05 里扣掉剩余 0.016，剩下 0.034 立刻恢复动作
    expect(b.frozen).toBe(false);

    expect(consumeFreeze(0, 0.016)).toEqual({ left: 0, dt: 0.016, frozen: false });
    expect(consumeFreeze(NaN, NaN)).toEqual({ left: 0, dt: 0, frozen: false });
  });

  it('bang 只写主角局部 fx.stop：纯击退不传 stop 不触发顿帧，显式长 stop 被夹在 50ms 内', () => {
    bang({ knockX: 3, knockZ: 0 });
    expect(fx.knockX).toBe(3);
    expect(fx.stop).toBe(0); // 不见村等纯击退 bang 不再误慢主角

    bang({ stop: 0.12 });
    expect(fx.stop).toBe(0.05); // 夹紧到 MAX_PLAYER_HITSTOP

    // 主角消耗顿帧不触碰怪物；怪物消耗自己的顿帧不触碰主角 fx.stop
    const mA = makeMonster(1, { hitstop: 0.032 });
    const mB = makeMonster(2, { hitstop: 0 });
    const r1 = consumeMonsterHitstop(mA, 0.016);
    expect(r1.frozen).toBe(true);
    expect(r1.dt).toBe(0);
    expect(mA.hitstop).toBeCloseTo(0.016, 9);
    expect(mB.hitstop).toBe(0);
    expect(fx.stop).toBe(0.05); // 主角顿帧独立不受影响

    const p1 = consumePlayerHitstop(0.02); // 50ms 顿帧先吃掉这 20ms 帧 -> 剩 30ms 顿帧，本帧可动时间 0
    expect(p1.frozen).toBe(true);
    expect(p1.dt).toBe(0);
    expect(fx.stop).toBeCloseTo(0.03, 9);
    expect(mA.hitstop).toBeCloseTo(0.016, 9);

    const p2 = consumePlayerHitstop(0.05); // 下一帧 50ms 扣掉剩余 30ms 顿帧后，剩余 20ms 立刻交还主角
    expect(p2.frozen).toBe(false);
    expect(p2.dt).toBeCloseTo(0.02, 9);
    expect(fx.stop).toBe(0);
  });

  it('霸体 bypass 时清空主角顿帧不打断大招，死亡怪物立刻清顿帧不冻尸体消散', () => {
    fx.stop = 0.04;
    const bypass = consumePlayerHitstop(0.016, { bypass: true });
    expect(bypass.frozen).toBe(false);
    expect(bypass.dt).toBeCloseTo(0.016, 9);
    expect(fx.stop).toBe(0);

    const dead = makeMonster(3, { dead: true, hitstop: 0.05 });
    const r = consumeMonsterHitstop(dead, 0.016);
    expect(r.dt).toBeCloseTo(0.016, 9);
    expect(r.frozen).toBe(false);
    expect(dead.hitstop).toBe(0);
  });

  it('玩家砍中怪物：双方同时进入 32ms 顿帧；怪物在顿帧中前摇/冷却/硬直/位移全冻结而邻近怪照常行动', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // 不暴击
    faceMonsterWithStab();
    const mA = makeMonster(101, { x: 1.5, z: 0, cd: 0.8, swing: 0.4 });
    const mB = makeMonster(102, { x: 6, z: 0, cd: 1.0, swing: 0 }); // 在扇形内但 6m 超出刺击 2.55m 范围

    // 第 1 帧：命中结算发生（与 Monsters.jsx 每帧先消费顿帧再 tickMonster 一致）
    stepMonster(mA, 0.016, 1);
    stepMonster(mB, 0.016, 1);

    expect(mA.hp).toBeLessThan(500);
    expect(mB.hp).toBe(500); // 邻近怪没被这刀扫到
    expect(mA.hitstop).toBeCloseTo(HITSTOP.hit, 9);
    expect(fx.stop).toBeCloseTo(HITSTOP.hit, 9);
    expect(mB.hitstop).toBe(0);

    // 冻结窗口内（再推进 2 帧 × 16ms = 32ms，mA 与主角都处于顿帧中）
    const frozenAX = mA.x;
    const frozenASwing = mA.swing;
    const frozenAMStun = mA.stun;
    const frozenACd = mA.cd;
    const frozenSwing = world.swing;
    const mBxBefore = mB.x;
    const mBCdBefore = mB.cd;

    let mAStillFrozenBothFrames = true;
    for (let f = 2; f <= 3; f++) {
      const p = consumePlayerHitstop(0.016);
      if (p.frozen) mAStillFrozenBothFrames = mAStillFrozenBothFrames && p.frozen;
      if (!combat.dead) tickMoves(world, p.dt);
      stepMonster(mA, 0.016, f);
      stepMonster(mB, 0.016, f);
      // 已命中过的怪在顿帧里 hitLock 不走，也不会被同一刀重复扣血
      expect(mA.hitLock).toBeGreaterThan(0);
    }

    expect(mAStillFrozenBothFrames).toBe(true);
    expect(mA.swing).toBe(frozenASwing); // 攻击前摇一秒没走
    expect(mA.stun).toBe(frozenAMStun); // 硬直没有被顿帧白吃掉
    expect(mA.cd).toBe(frozenACd); // 冷却没走
    expect(mA.x).toBe(frozenAX); // 位置纹丝不动
    expect(world.swing).toBe(frozenSwing); // 主角自己的出招计时也冻住，连招窗口不被跳帧

    // 关键对比：没挨打的 mB 在这 32ms 里照常推进冷却与移动（不是全局时停）
    expect(mB.cd).toBeLessThan(mBCdBefore);
    expect(mB.x).toBeLessThan(mBxBefore);
  });

  it('旋斩与武来大招只顿怪物不卡主角扫场节奏；暴击/重击走 44ms、格挡走 22ms、击杀主角 50ms 且尸体不挂顿帧', () => {
    // 1) 武来：主角不顿，怪物吃 44ms（mult=10>=1.5）
    fx.stop = 0;
    Object.assign(world, { move: 'wulai', swing: 2.0, heavy: 0, striking: true, waveR: 5, lock: true, yaw: 0 });
    const mWulai = makeMonster(201, { x: 3, z: 0 });
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    stepMonster(mWulai, 0.016, 1);
    expect(fx.stop).toBe(0);
    expect(mWulai.hitstop).toBeCloseTo(HITSTOP.finisher, 9);

    // 武来霸体时即使残留了 fx.stop 也 bypass 清空
    fx.stop = 0.03;
    expect(consumePlayerHitstop(0.016, { bypass: world.lock }).dt).toBeCloseTo(0.016, 9);
    expect(fx.stop).toBe(0);
    world.lock = false;

    // 2) 回旋斩：主角只吃 22ms 轻顿，怪物吃 32ms
    Object.assign(world, { move: 'whirl', swing: 1.5, heavy: 0, striking: true, waveR: 0, lock: false, yaw: 0 });
    const mWhirl = makeMonster(202, { x: 2, z: 0 });
    stepMonster(mWhirl, 0.016, 2);
    expect(fx.stop).toBeCloseTo(HITSTOP.guard, 9);
    expect(mWhirl.hitstop).toBeCloseTo(HITSTOP.hit, 9);

    // 3) 暴击：主角与怪都吃 44ms
    fx.stop = 0;
    vi.spyOn(Math, 'random').mockReturnValue(0); // 必暴击
    faceMonsterWithStab();
    const mCrit = makeMonster(203, { x: 1.5, z: 0, hp: 500 });
    stepMonster(mCrit, 0.016, 3);
    expect(fx.stop).toBeCloseTo(HITSTOP.finisher, 9);
    expect(mCrit.hitstop).toBeCloseTo(HITSTOP.finisher, 9);

    // 4) 格挡目标（guest guarded）：双方 22ms
    fx.stop = 0;
    const mGuard = makeMonster(204, { kind: 'guest', x: 1.5, z: 0, hp: 500, guarded: true });
    stepMonster(mGuard, 0.016, 4);
    expect(fx.stop).toBeCloseTo(HITSTOP.guard, 9);
    expect(mGuard.hitstop).toBeCloseTo(HITSTOP.guard, 9);

    // 5) 击杀：主角吃 50ms 击杀确认顿帧，死亡怪 m.hitstop=0 且立即进入死亡分支
    fx.stop = 0;
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    faceMonsterWithStab();
    const mKill = makeMonster(205, { x: 1.5, z: 0, hp: 1, hitstop: 0.04 });
    stepMonster(mKill, 0.016, 5);
    expect(mKill.dead).toBe(true);
    expect(mKill.hitstop).toBe(0);
    expect(fx.stop).toBeCloseTo(HITSTOP.knockdown, 9);
  });

  it('怪物打玩家：普通命中主角吃 32ms 顿帧且攻击者也反顿；玩家大招霸体时主角不顿、攻击者吃 22ms 反震', () => {
    // rig 怪前摇推进到出伤帧：m.swing 初始为 dur - hit + 0.001，再减 16ms 后 <= dur - hit
    const startSwing = RIG_ATTACK.dur - RIG_ATTACK.hit + 0.001;
    const mAtk = makeMonster(301, { x: 1.0, z: 0, cd: 0, swing: startSwing, swingHit: false, hp: 500 });
    // 玩家没在打它（striking=false），让怪出招打玩家
    world.striking = false;
    world.move = '';
    world.lock = false;

    const hpBefore = combat.hp;
    tickMonster(mAtk, {}, { dt: 0.016, dtRaw: 0.016, camera: null, frame: 1, frozen: false });
    expect(combat.hp).toBeLessThan(hpBefore);
    expect(fx.stop).toBeCloseTo(HITSTOP.hit, 9);
    expect(mAtk.hitstop).toBeCloseTo(HITSTOP.hit, 9);

    // 霸体时：主角 stop 保持 0，非 Boss 攻击者吃 22ms 反震顿帧
    fx.stop = 0;
    const mArmor = makeMonster(302, { kind: 'pebble', x: 1.0, z: 0, cd: 0, swing: startSwing, swingHit: false, hp: 500 });
    world.lock = true;
    world.move = 'wulai';
    tickMonster(mArmor, {}, { dt: 0.016, dtRaw: 0.016, camera: null, frame: 2, frozen: false });
    expect(world.lock).toBe(true); // 怪这一击不会把大招状态打掉
    expect(fx.stop).toBe(0);
    expect(mArmor.hitstop).toBeCloseTo(HITSTOP.guard, 9);
  });
});

describe('移动端触控兜底：按住集合去重释放、防多指串键、主键过滤与失焦清理', () => {
  it('isPrimaryPointer 只放行鼠标左键（button=0）与触屏/触控笔，拦截鼠标右键中键', () => {
    expect(isPrimaryPointer({ pointerType: 'mouse', button: 0 })).toBe(true);
    expect(isPrimaryPointer({ pointerType: 'mouse', button: 2 })).toBe(false);
    expect(isPrimaryPointer({ pointerType: 'mouse', button: 1 })).toBe(false);
    expect(isPrimaryPointer({ pointerType: 'touch', button: 0 })).toBe(true);
    expect(isPrimaryPointer(null)).toBe(false);
  });

  it('同一按住键多指按下只发一次 press，全部抬起只发一次 release；lostpointercapture 重复调用不二次释放', () => {
    const presses = [];
    const releases = [];
    unsubs.push(subscribeMobilePress((c) => presses.push(c)));
    unsubs.push(subscribeMobileRelease((c) => releases.push(c)));

    expect(beginMobileHold('Space', 11, { emit: true })).toBe(true);
    expect(beginMobileHold('Space', 22, { emit: true })).toBe(true);
    expect(beginMobileHold('Space', 11, { emit: true })).toBe(false); // 重复 down 幂等
    expect(presses).toEqual(['Space']); // 只发了一次 press
    expect(mobileKeys.has('Space')).toBe(true);

    expect(endMobileHold('Space', 11)).toBe(true);
    expect(mobileKeys.has('Space')).toBe(true); // 手指 22 还按着，键不能松
    expect(releases).toEqual([]);

    expect(endMobileHold('Space', 22)).toBe(true);
    expect(mobileKeys.has('Space')).toBe(false);
    expect(releases).toEqual(['Space']); // 只发了一次 release

    // 模拟浏览器 pointerup 隐式释放捕获后紧接着派发的 lostpointercapture
    expect(endMobileHold('Space', 22)).toBe(false);
    expect(endMobileHold('Space', 11)).toBe(false);
    expect(releases).toEqual(['Space']);
    expect(presses).toEqual(['Space']);
  });

  it('漂移键 { emit:false } 只维护 mobileKeys 不发 press/release；releaseMobileHolds 与 clearMobileKeys 语义分明', () => {
    const presses = [];
    const releases = [];
    unsubs.push(subscribeMobilePress((c) => presses.push(c)));
    unsubs.push(subscribeMobileRelease((c) => releases.push(c)));

    beginMobileHold('ShiftRight', 7, { emit: false });
    beginMobileHold('Space', 8, { emit: true });
    setAnalogMove(0.8, 0.4);
    expect(mobileKeys.has('ShiftRight')).toBe(true);
    expect(analogMove.active).toBe(true);
    expect(presses).toEqual(['Space']); // ShiftRight 没有多发 press

    releaseMobileHolds();
    expect(mobileKeys.size).toBe(0);
    expect(analogMove.active).toBe(false);
    expect(analogMove.x).toBe(0);
    expect(releases).toEqual(['Space']); // 只给真正按住且需要 release 的 Space 补 release

    // 紧急清空后 activeHolds 注册表无残留旧 token，下一次按下仍正常触发 press
    clearMobileKeys();
    beginMobileHold('Space', 8, { emit: true }); // 旧 token id 复用也不受脏数据影响
    expect(presses).toEqual(['Space', 'Space']);
    endMobileHold('Space', 8);
    expect(releases).toEqual(['Space', 'Space']);
  });

  it('installMobileInputSafety：blur 与切后台 visibilitychange 自动释放按住；回到前台不触发；卸载监听后不再触发', () => {
    const win = new EventTarget();
    const doc = new EventTarget();
    doc.hidden = false;

    const dispose = installMobileInputSafety(win, doc);
    beginMobileHold('Space', 1);
    beginMobileHold('ShiftRight', 2, { emit: false });
    setAnalogMove(1, 0);

    win.dispatchEvent(new Event('blur'));
    expect(mobileKeys.size).toBe(0);
    expect(analogMove.active).toBe(false);

    // 切后台（hidden=true）释放
    beginMobileHold('Space', 3);
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(mobileKeys.has('Space')).toBe(false);

    // 回前台（hidden=false）不干扰正常按住
    doc.hidden = false;
    beginMobileHold('Space', 4);
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(mobileKeys.has('Space')).toBe(true);

    // 卸载后 blur 不再清键（由调用方自行管理生命周期）
    dispose();
    win.dispatchEvent(new Event('blur'));
    expect(mobileKeys.has('Space')).toBe(true);
  });

  it('静态接线契约：Player / RiggedXiaowu / Monsters / 触控组件均已接上局部顿帧与按住集合释放', () => {
    const playerSrc = fs.readFileSync('src/scenes/game/hero/Player.jsx', 'utf8');
    expect(playerSrc).toContain('consumePlayerHitstop');
    expect(playerSrc).not.toContain('* 0.14 : 1'); // 旧的 0.14 倍慢动作顿帧已移除

    const rigSrc = fs.readFileSync('src/scenes/game/hero/RiggedXiaowu.jsx', 'utf8');
    expect(rigSrc).toContain('fx.stop > 0 ? 0');

    const monstersSrc = fs.readFileSync('src/scenes/game/monsters/Monsters.jsx', 'utf8');
    expect(monstersSrc).toContain('consumeMonsterHitstop(m, dt)');
    expect(monstersSrc).toContain('tickRigActor(actors.current.get(m.id), m, hs.dt)');

    const hudSrc = fs.readFileSync('src/scenes/game/GameHud.jsx', 'utf8');
    expect(hudSrc).toContain('installMobileInputSafety');
    expect(hudSrc).toContain('releaseMobileHolds()');

    const dockSrc = fs.readFileSync('src/scenes/game/mobile/MobileSkillDock.jsx', 'utf8');
    expect(dockSrc).toContain("beginMobileHold('Space'");
    expect(dockSrc).toContain("endMobileHold('Space'");
    expect(dockSrc).toContain('isPrimaryPointer');

    const rightSrc = fs.readFileSync('src/scenes/game/mobile/MobileRightPanel.jsx', 'utf8');
    expect(rightSrc).toContain('beginMobileHold(DRIFT_CODE');
    expect(rightSrc).toContain('{ emit: false }');
  });
});
