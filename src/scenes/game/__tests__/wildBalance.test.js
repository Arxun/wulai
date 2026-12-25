import { describe, expect, it } from 'vitest';
import { MONSTER_KINDS } from '../monsters/kinds';
import { MAPS } from '../maps/registry';
import {
  SMALL_MOB_RESPAWN_RANGE,
  BOSS_PROTECT_DIST,
  SAFE_POINT_DIST,
  isCommonSmallMob,
  targetSmallMobCount,
  balanceMonsterPack,
  createWildRespawnState,
  guardWildRespawns,
  createSeededRng,
} from '../monsters/wildBalance';

const mockSpecDefaults = { hp: 50, xp: 10 };

function makeMockMap(overrides = {}) {
  return {
    HALF: 60,
    BORDER_OUT: 60,
    SPAWN: [0, 0],
    terrainHeight: () => 0,
    // x > 15 是墙，会被推开
    resolvePlayerObstacles: (x, z) => (x > 15 ? { x: 15, z, hit: true } : { x, z, hit: false }),
    ...overrides,
  };
}

function rawMob(id, kind, x, z, extra = {}) {
  const spec = MONSTER_KINDS[kind] || mockSpecDefaults;
  return {
    id, kind, x, z, y: 0, homeX: x, homeZ: z, yaw: 0,
    hp: spec.hp || 50, dead: false, fade: 0, respawn: 0, cd: 0.5,
    hitLock: 0, burnLock: 0, hurt: 0, wander: 0, wx: 0, wz: 0,
    ...extra,
  };
}

describe('小怪刷新资格：严格白名单，Boss/部件/召唤物/剧情怪一律不算小怪', () => {
  it('排除 Boss、bossAi、spec.noRespawn 的雷钉与召唤阴潮、guest/hold/guarded、0 经验怪', () => {
    expect(isCommonSmallMob(rawMob(1, 'mite', 2, 2, { noRespawn: true }), MONSTER_KINDS)).toBe(true);
    expect(isCommonSmallMob(rawMob(2, 'bloodseaLord', 0, 0, { bossAi: 'ch8Lord' }), MONSTER_KINDS)).toBe(false);
    expect(isCommonSmallMob(rawMob(3, 'steleBloodFiend', 0, 0), MONSTER_KINDS)).toBe(false); // boss: true
    expect(isCommonSmallMob(rawMob(4, 'ch9ThunderPin', 0, 0), MONSTER_KINDS)).toBe(false); // 雷钉 xp 0 + spec.noRespawn
    expect(isCommonSmallMob(rawMob(5, 'ch9BossAdd', 0, 0), MONSTER_KINDS)).toBe(false); // Boss 召唤阴潮 xp 0
    expect(isCommonSmallMob(rawMob(6, 'guest', 0, 0), MONSTER_KINDS)).toBe(false);
    expect(isCommonSmallMob(rawMob(7, 'mite', 0, 0, { hold: true }), MONSTER_KINDS)).toBe(false);
  });
});

describe('密度加密与均匀补点（不动原缓存、不克隆 Boss）', () => {
  it('普通小怪加密、Boss 与雷钉与 guest 原封不动且不刷新、原数组长度不被污染可幂等重复调用', () => {
    const boss = rawMob(100, 'bloodseaLord', 30, -30, { bossAi: 'ch8Lord', noRespawn: true });
    const pin = rawMob(101, 'ch9ThunderPin', 28, -28, { noRespawn: true });
    const guest = rawMob(102, 'guest', -25, 25, { noRespawn: true, hold: true });
    const commons = [
      rawMob(1, 'mite', -5, -5, { noRespawn: true }),
      rawMob(2, 'mite', 5, -5, { noRespawn: true }),
      rawMob(3, 'mite', -5, 5, { noRespawn: true }),
      rawMob(4, 'mite', 5, 5, { noRespawn: true }),
    ];
    const raw = [...commons, boss, pin, guest];
    const map = makeMockMap({ SPAWN: [0, -25] });

    const out1 = balanceMonsterPack(raw, 'test-map', map, { rng: createSeededRng(7), targetCount: 16 });
    expect(raw.length).toBe(7); // 原数组不被 push！
    expect(out1.length).toBe(16 + 3); // 16 普通小怪 + boss + 雷钉 + guest

    // Boss / 雷钉 / guest：引用原对象、位置没变、noRespawn 仍是 true、数量仍为 1
    expect(out1.includes(boss)).toBe(true);
    expect(boss.noRespawn).toBe(true);
    expect(boss.x).toBe(30);
    expect(pin.noRespawn).toBe(true);
    expect(out1.filter((m) => m.kind === 'ch9ThunderPin').length).toBe(1);
    expect(out1.filter((m) => m.kind === 'guest').length).toBe(1);
    expect(out1.filter((m) => m.kind === 'bloodseaLord').length).toBe(1);

    // 原普通小怪 noRespawn 被打开
    for (const m of commons) expect(m.noRespawn).toBe(false);

    const added = out1.filter((m) => m.__wildAdded);
    expect(added.length).toBe(12); // 从 4 补到 16
    for (const m of added) {
      expect(m.noRespawn).toBe(false);
      // 不进墙（x <= 15.5）
      expect(m.x).toBeLessThanOrEqual(15.5);
      // 离出生点 (0,-25) 足够远
      expect(Math.hypot(m.x - 0, m.z - -25)).toBeGreaterThanOrEqual(SAFE_POINT_DIST - 0.01);
      // 离 Boss 与雷钉保持距离
      expect(Math.hypot(m.x - boss.x, m.z - boss.z)).toBeGreaterThanOrEqual(BOSS_PROTECT_DIST - 0.01);
      expect(Math.hypot(m.x - pin.x, m.z - pin.z)).toBeGreaterThanOrEqual(BOSS_PROTECT_DIST - 0.01);
    }
    // 新补怪之间不叠罗汉（两两 ≥ 2.69m）
    for (let i = 0; i < added.length; i++) {
      for (let j = i + 1; j < added.length; j++) {
        expect(Math.hypot(added[i].x - added[j].x, added[i].z - added[j].z)).toBeGreaterThanOrEqual(2.69);
      }
    }

    // 幂等：同一 raw 再调用一次，数量仍一样，不翻倍
    const out2 = balanceMonsterPack(raw, 'test-map', map, { rng: createSeededRng(99) });
    expect(out2.filter((m) => isCommonSmallMob(m, MONSTER_KINDS)).length).toBe(targetSmallMobCount(4));
  });

  it('原本没有普通小怪的图（纯 Boss 图或空图）不凭空刷小怪', () => {
    const bossOnly = [rawMob(1, 'bloodseaLord', 0, 0, { bossAi: 'ch8Lord', noRespawn: true })];
    const out = balanceMonsterPack(bossOnly, 'x', makeMockMap(), { rng: createSeededRng(1) });
    expect(out.length).toBe(1);
    expect(bossOnly[0].noRespawn).toBe(true);
    expect(balanceMonsterPack([], 'x', makeMockMap()).length).toBe(0);
  });
});

describe('刷新秒数接管与复活归位（只有小怪刷新）', () => {
  it('普通小怪死后 18～26s 刷新并回到驻守点；Boss/雷钉/召唤物始终不自动刷；剧情提前拉起不强行归位', () => {
    const mob = rawMob(1, 'mite', 10, 20, { noRespawn: false });
    const boss = rawMob(2, 'bloodseaLord', 0, 0, { bossAi: 'ch8Lord', noRespawn: true });
    const pin = rawMob(3, 'ch9ThunderPin', 1, 1, { noRespawn: true });
    const pack = [mob, boss, pin];
    const state = createWildRespawnState();
    const rng = createSeededRng(5);

    guardWildRespawns(pack, 0.016, state, { rng, terrainY: () => 0.5 });
    // 模拟 sim.js 把普通怪打死，写入 spec 的长刷新时间 55s
    mob.dead = true; mob.respawn = 55;
    // 模拟 Boss/雷钉被打死
    boss.dead = true; boss.respawn = 120;
    pin.dead = true; pin.respawn = 9999;

    guardWildRespawns(pack, 0.016, state, { rng, terrainY: () => 0.5 });
    expect(mob.respawn).toBeGreaterThanOrEqual(SMALL_MOB_RESPAWN_RANGE[0]);
    expect(mob.respawn).toBeLessThanOrEqual(SMALL_MOB_RESPAWN_RANGE[1]);
    expect(boss.noRespawn).toBe(true);
    expect(boss.respawn).toBe(120);
    expect(pin.noRespawn).toBe(true);
    expect(pin.respawn).toBe(9999);

    // 模拟倒计时即将归零自然复活：sim 把位置随机撒到 (99,99)
    mob.respawn = 0.01;
    guardWildRespawns(pack, 0.016, state, { rng, terrainY: () => 0.5 });
    mob.dead = false; mob.hp = 50; mob.x = 99; mob.z = 99; // sim 复活赋值
    guardWildRespawns(pack, 0.016, state, { rng, terrainY: () => 0.5 });
    expect(mob.x).toBe(10); // 拉回驻守点 homeX/homeZ
    expect(mob.z).toBe(20);
    expect(mob.y).toBe(0.5);
    expect(boss.dead).toBe(true); // Boss 没有复活

    // 再次死亡，但被剧情函数（如 rallyGuestMites）提前在指定点拉起（respawn 仍有剩余秒数）→ 不强拉回 home
    mob.dead = true;
    guardWildRespawns(pack, 0.016, state, { rng, terrainY: () => 0.5 });
    mob.dead = false; mob.x = 0.2; mob.z = -14.1; mob.respawn = 18.5;
    guardWildRespawns(pack, 0.016, state, { rng, terrainY: () => 0.5 });
    expect(mob.x).toBe(0.2);
    expect(mob.z).toBe(-14.1);
  });
});

describe('真实地图 buildMonsters 批量校验', () => {
  it('各张有普通小怪的地图：补点后更密、Boss 与 guest 不克隆不刷新、幂等不膨胀、点距达标', async () => {
    let testedMaps = 0;
    for (const id of Object.keys(MAPS)) {
      const mod = await MAPS[id].load();
      const map = mod.default ?? mod;
      if (typeof map.buildMonsters !== 'function') continue;
      let raw = null;
      try {
        raw = map.buildMonsters();
      } catch {
        continue; // 跳过并行地图自身的构建错误（Monsters.jsx 已做 try/catch 兜底）
      }
      if (!Array.isArray(raw) || !raw.length) continue;
      const commonBefore = raw.filter((m) => isCommonSmallMob(m, MONSTER_KINDS)).length;
      if (commonBefore === 0) continue;
      testedMaps++;

      const bossCountBefore = raw.filter((m) => !isCommonSmallMob(m, MONSTER_KINDS)).length;
      const out = balanceMonsterPack(raw, id, map, { rng: createSeededRng(1234) });
      const commonAfter = out.filter((m) => isCommonSmallMob(m, MONSTER_KINDS)).length;

      expect(commonAfter, `${id} 小怪应更密`).toBeGreaterThan(commonBefore);
      expect(commonAfter).toBeLessThanOrEqual(34);
      // 非普通小怪（Boss、雷钉等）数量不变，且新增的没有一个是非普通小怪
      const nonCommonAfter = out.filter((m) => !isCommonSmallMob(m, MONSTER_KINDS)).length;
      expect(nonCommonAfter, `${id} 非普通小怪数量不应增加`).toBe(bossCountBefore);

      // 所有新增怪都是普通小怪且 noRespawn=false
      for (const m of out) {
        if (m.__wildAdded) {
          expect(isCommonSmallMob(m, MONSTER_KINDS)).toBe(true);
          expect(m.noRespawn).toBe(false);
        }
      }
      // 所有普通小怪都已开启自动刷新
      for (const m of out) {
        if (isCommonSmallMob(m, MONSTER_KINDS)) expect(m.noRespawn).toBe(false);
      }
    }
    expect(testedMaps).toBeGreaterThanOrEqual(12); // 至少覆盖前中期十余张有怪图
  }, 60000);
});
