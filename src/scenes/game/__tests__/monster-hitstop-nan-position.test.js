import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tickMonster } from '../monsters/sim';
import { consumeMonsterHitstop, combat, resetCombat, world } from '../stores/combatStore';
import { MONSTER_KINDS } from '../monsters/kinds';

describe('怪物移动中挨打进入顿帧不得产生 NaN 坐标而凭空消失（修复：活着却没死、模型不见了）', () => {
  beforeEach(() => {
    resetCombat();
    world.x = 0;
    world.z = 8;
    world.lock = false;
    world.move = '';
    world.striking = false;
    world.paused = false;
    combat.dead = false;
  });
  afterEach(() => {
    resetCombat();
  });

  function makeMovingTalisman() {
    const spec = MONSTER_KINDS.talisman;
    return {
      id: 4, kind: 'talisman',
      x: 0, y: 0, z: 0, homeX: 0, homeZ: 0,
      zone: { x0: -20, x1: 20, z0: -20, z1: 20 },
      hp: 1200, dead: false, noRespawn: true, respawn: 0, fade: 0,
      cd: 0.6, hitLock: 0, burnLock: 0, hurt: 0, stun: 0, hitstop: 0,
      wander: 2, wx: 0, wz: 0, swing: 0,
    };
  }

  it('正在追击玩家(m.moving=true)的怪进入 hitstop 顿帧，坐标必须保持不变且为有限数（旧代码此处变 NaN 蒸发）', () => {
    const m = makeMovingTalisman();
    // 第一帧：玩家在前方 8m（仇恨内、射程外），怪正常追击，m.moving 变为 true
    tickMonster(m, {}, { dt: 0.016, dtRaw: 0.016, camera: null, frame: 1, frozen: false });
    expect(m.moving).toBe(true);
    expect(Number.isFinite(m.x) && Number.isFinite(m.z)).toBe(true);

    // 模拟术法命中挂上的顿帧（与 Monsters.jsx 真实调用链完全一致）
    m.hitstop = 0.08;
    const hs = consumeMonsterHitstop(m, 0.016);
    expect(hs.frozen).toBe(true);

    const xBefore = m.x, zBefore = m.z, hpBefore = m.hp;
    tickMonster(m, {}, { dt: hs.dt, dtRaw: 0.016, camera: null, frame: 2, frozen: hs.frozen });

    expect(Number.isFinite(m.x), `顿帧后 m.x 变成 ${m.x}（NaN 导致活怪凭空消失）`).toBe(true);
    expect(Number.isFinite(m.z), `顿帧后 m.z 变成 ${m.z}`).toBe(true);
    // 顿帧注释承诺「保持当前位置」：顿帧帧不该有位移
    expect(m.x).toBeCloseTo(xBefore, 6);
    expect(m.z).toBeCloseTo(zBefore, 6);
    expect(m.hp).toBe(hpBefore);
    expect(m.dead).toBe(false);
  });

  it('连续吃技能 2/3 的多次顿帧后，怪仍然站在场上、坐标有限、血量正常往下扣而不是蒸发', () => {
    const m = makeMovingTalisman();
    for (let frame = 0; frame < 40; frame++) {
      if (frame === 2 || frame === 12 || frame === 24) m.hitstop = 0.06; // 多波技能各挂一次顿帧
      const hs = consumeMonsterHitstop(m, 0.016);
      tickMonster(m, {}, { dt: hs.dt, dtRaw: 0.016, camera: null, frame, frozen: hs.frozen });
      expect(Number.isFinite(m.x) && Number.isFinite(m.z)).toBe(true);
      // 血量没有被任何非伤害代码清掉
      expect(m.hp).toBeGreaterThan(0);
      expect(m.dead).toBe(false);
    }
  });

  it('防御兜底：万一旧会话里怪坐标已经是 NaN，下一帧自动拉回驻守点 homeX/homeZ 恢复可见，不再永远隐形', () => {
    const m = makeMovingTalisman();
    m.x = NaN;
    m.z = NaN;
    m.moving = true;
    tickMonster(m, {}, { dt: 0.016, dtRaw: 0.016, camera: null, frame: 1, frozen: false });
    expect(Number.isFinite(m.x)).toBe(true);
    expect(Number.isFinite(m.z)).toBe(true);
    expect(Number.isFinite(m.y)).toBe(true);
  });
});
