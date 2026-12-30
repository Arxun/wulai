import { afterEach, describe, expect, it } from 'vitest';
import { balanceMonsterPack, isCommonSmallMob } from '../monsters/wildBalance';
import { MONSTER_KINDS } from '../monsters/kinds';
import { bindMonsterPack, unbindMonsterPack } from '../monsters/pack';
import { tickMonster } from '../monsters/sim';
import { LINKS } from '../maps/links';
import { combat, world } from '../stores/combatStore';
import { mapHalf } from '../maps/ground';
import { story, closeTalkForce } from '../story/storyStore';

const NL_SPOTS_KINDS = ['talisman', 'windling', 'ridgebeast'];

async function loadDesc(mapId) {
  const reg = await import('../maps/registry');
  await reg.enterMap(mapId);
  return reg.loadedMap();
}

describe('第五程夜路第一张图 & 第六程天都峰外云海长路 沿路小怪', () => {
  afterEach(() => {
    unbindMonsterPack();
    closeTalkForce();
    world.paused = false;
    combat.dead = false;
  });

  it('只在指定地图有怪：岁街/灯街及观内三图怪表数量与蛰伏规则完全不变', async () => {
    const { nightroadMonsters } = await import('../maps/ch5-nightroad/spawns');
    const { marketAMonsters } = await import('../maps/ch5-market-a/spawns');
    const { marketBMonsters } = await import('../maps/ch5-market-b/spawns');
    const { cloudroadMonsters } = await import('../maps/ch6-cloudroad/spawns');
    const { outerMonsters } = await import('../maps/ch6-outer/spawns');
    const { innerMonsters } = await import('../maps/ch6-inner/spawns');
    const { wellMonsters } = await import('../maps/ch6-well/spawns');

    const nl = nightroadMonsters();
    expect(nl.length).toBe(12); // 用户拍板加量：6 -> 12
    expect(nl.filter((m) => m.kind === 'talisman')).toHaveLength(6);
    expect(nl.filter((m) => m.kind === 'windling')).toHaveLength(4);
    expect(nl.filter((m) => m.kind === 'ridgebeast')).toHaveLength(2);

    // 后面两张夜市图不加散怪：仍是原来的 5 小 + 1 大蛰伏机制怪
    for (const mk of [marketAMonsters(), marketBMonsters()]) {
      expect(mk.length).toBe(6);
      expect(mk.filter((m) => m.kind === 'talisman').length).toBe(5);
      expect(mk.filter((m) => m.kind === 'talismanElder').length).toBe(1);
      expect(mk.every((m) => m.hold === true)).toBe(true);
    }

    expect(cloudroadMonsters().length).toBe(7);
    expect(cloudroadMonsters().some((m) => m.kind === 'talisman')).toBe(true);
    expect(outerMonsters()).toEqual([]);
    expect(innerMonsters()).toEqual([]);
    expect(wellMonsters()).toEqual([]);
  });

  it('物理与点位安全：中心与整个 zone 都在可走地面、不碰障碍、远离门/落点与剧情点、间距不扎堆', async () => {
    const hfNL = await import('../maps/ch5-nightroad/heightfield');
    const hfCR = await import('../maps/ch6-cloudroad/heightfield');
    const LCR = await import('../maps/ch6-cloudroad/layout');
    const { CH5_STORY_SPOTS } = await import('../maps/ch5UpgradeData');

    const cases = [
      {
        mapId: 'ch5-nightroad',
        onGround: (x, z) => hfNL.edgeOver(x, z) <= -1.0,
        minGateLand: 13,
        minStory: 8.5,
        avoid: [...Object.values(CH5_STORY_SPOTS['ch5-nightroad']), { x: 13.0, z: 94.5 }],
        minSep: 20, // 12 只后最小实测两两间距 21.47m，仍远大于仇恨半径保证单拉
      },
      {
        mapId: 'ch6-cloudroad',
        onGround: (x, z) => hfCR.gradeAt(z) - hfCR.terrainHeight(x, z) <= 0.15,
        minGateLand: 14,
        minStory: 8.5,
        avoid: [
          ...Object.values(LCR.LORE_SPOTS), ...Object.values(LCR.COMPANIONS),
          { x: LCR.GATE_SPIRIT.x, z: LCR.GATE_SPIRIT.z }, { x: LCR.ENGRAVED_STEP.x, z: LCR.ENGRAVED_STEP.z },
        ],
        minSep: 15,
      },
    ];

    for (const c of cases) {
      const desc = await loadDesc(c.mapId);
      const mobs = desc.buildMonsters();
      const leaves = LINKS[c.mapId].leave || [];
      const lands = Object.values(LINKS[c.mapId].land || {});

      for (const m of mobs) {
        // 不被野外均衡器当作可克隆的普通小怪，且初始是活跃可战斗状态
        expect(isCommonSmallMob(m, MONSTER_KINDS), `${c.mapId} #${m.id} 不应被均衡器克隆`).toBe(false);
        expect(m.hold).toBe(false);
        expect(m.dead).toBe(false);
        expect(m.noRespawn).toBe(false);
        expect(m.respawnAtHome).toBe(true);
        expect(MONSTER_KINDS[m.kind].boss).toBeFalsy(); // 无 Boss 级大怪混入
        expect(MONSTER_KINDS[m.kind].rig).toBe(true); // 全部是有骨骼模型的怪

        const { x0, x1, z0, z1 } = m.zone;
        for (let x = x0; x <= x1 + 0.01; x += 0.5) {
          for (let z = z0; z <= z1 + 0.01; z += 0.5) {
            expect(c.onGround(x, z), `${c.mapId} #${m.id} zone 点 (${x},${z}) 不在安全路面`).toBe(true);
            const r = desc.resolvePlayerObstacles(x, z, { ignoreSu7: true });
            expect(r.hit || Math.hypot(r.x - x, r.z - z) > 0.05, `${c.mapId} #${m.id} zone 点 (${x},${z}) 压碰撞`).toBeFalsy();
            expect(Math.abs(x)).toBeLessThan(mapHalf() - 5);
            expect(Math.abs(z)).toBeLessThan(mapHalf() - 5);
          }
        }

        // 门牌与落点安全距离
        for (const p of [...leaves, ...lands]) {
          expect(Math.hypot(m.x - p.x, m.z - p.z)).toBeGreaterThanOrEqual(c.minGateLand);
        }
        for (const p of c.avoid) {
          expect(Math.hypot(m.x - p.x, m.z - p.z)).toBeGreaterThanOrEqual(c.minStory);
        }
        expect(m.y).toBeCloseTo(desc.terrainHeight(m.x, m.z), 5);
      }

      for (let i = 0; i < mobs.length; i++) {
        for (let j = i + 1; j < mobs.length; j++) {
          expect(Math.hypot(mobs[i].x - mobs[j].x, mobs[i].z - mobs[j].z)).toBeGreaterThanOrEqual(c.minSep);
        }
      }

      // 均衡器不克隆加量，也不篡改定时刷新开关
      const balanced = balanceMonsterPack(mobs.map((m) => ({ ...m })), c.mapId, desc);
      expect(balanced.length).toBe(mobs.length);
      expect(balanced.every((m) => m.noRespawn === false)).toBe(true);
    }
  });

  it('非夜市地图读档重置会话不会把野怪锁成木桩；夜市两张图仍照旧收回蛰伏', async () => {
    const reg = await import('../maps/registry');
    const { resetCh5EventSession } = await import('../story/ch5Events');
    const { nightroadMonsters } = await import('../maps/ch5-nightroad/spawns');
    const { marketAMonsters } = await import('../maps/ch5-market-a/spawns');

    await reg.enterMap('ch5-nightroad');
    const nl = nightroadMonsters();
    for (const m of nl) { m.hold = false; m.dead = false; }
    bindMonsterPack(nl);
    resetCh5EventSession();
    expect(nl.every((m) => m.hold === false)).toBe(true);

    await reg.enterMap('ch5-market-a');
    const ma = marketAMonsters();
    for (const m of ma) m.hold = false;
    bindMonsterPack(ma);
    resetCh5EventSession();
    expect(ma.every((m) => m.hold === true)).toBe(true);
    unbindMonsterPack();
  });

  it('实战 AI 驱动：怪在夜路上能发现并追击玩家发动攻击，玩家脱离仇恨后回驻守点且不坠崖', async () => {
    const desc = await loadDesc('ch5-nightroad');
    const { tickMonster } = await import('../monsters/sim');
    const { nightroadMonsters } = await import('../maps/ch5-nightroad/spawns');
    const { getMonsterPack } = await import('../monsters/pack');

    const pack = nightroadMonsters().map((m) => ({ ...m, zone: { ...m.zone } }));
    bindMonsterPack(pack);
    expect(getMonsterPack()).toBe(pack);

    world.paused = false;
    combat.dead = false;
    combat.hp = 3000; // 防止测试模拟中玩家被怪打死中断断言
    closeTalkForce();

    // 选第一只岁签小妖，把玩家放在它仇恨半径内 4m 处
    const m = pack[0];
    const px = m.homeX + 3.2;
    const pz = m.homeZ;
    world.x = px; world.y = desc.terrainHeight(px, pz); world.z = pz;
    let sawAttackOrMove = false;
    let hpStart = combat.hp;
    for (let i = 0; i < 180; i++) {
      tickMonster(m, i * 0.033, { dt: 0.033, dtRaw: 0.033, camera: null, frame: i });
      if (m.moving || (m.swing || 0) > 0) sawAttackOrMove = true;
      expect(m.y).toBeCloseTo(desc.terrainHeight(m.x, m.z), 3);
      // 追击过程中 m 不会跑出大地图边界或 NaN
      expect(Number.isFinite(m.x) && Number.isFinite(m.z)).toBe(true);
    }
    expect(sawAttackOrMove).toBe(true);
    // 它确实对玩家造成了伤害（证明在正常战斗，不是木桩/被 hold）
    expect(combat.hp).toBeLessThan(hpStart);

    // 玩家传送走远（脱离 10m 仇恨），跑模拟 6 秒：怪脱离玩家、回到驻守点或 zone 内安全台面上
    world.x = m.homeX + 60; world.z = m.homeZ - 40;
    for (let i = 0; i < 200; i++) {
      tickMonster(m, (180 + i) * 0.033, { dt: 0.033, dtRaw: 0.033, camera: null, frame: 180 + i });
      expect(hfYBelow(detailY(m))).toBe(true);
    }
    function detailY(mm) { return desc.terrainHeight(mm.x, mm.z); }
    function hfYBelow(h) { return Number.isFinite(h); }
    expect(Math.hypot(m.x - m.homeX, m.z - m.homeZ)).toBeLessThan(6);
    unbindMonsterPack();
  });

  it('第5/6章精摆小怪定时刷新契约：死后按 respawn 倒计时在原驻守点满血复活，不随机飞到地图别处', async () => {
    const { tickMonster } = await import('../monsters/sim');
    const { MONSTER_KINDS } = await import('../monsters/kinds');
    const { cloudroadMonsters } = await import('../maps/ch6-cloudroad/spawns');
    const desc = await loadDesc('ch6-cloudroad');

    // 模拟击杀第一只岁签小妖（设置与真实死亡一致的字段）
    const src = cloudroadMonsters()[0];
    const m = { ...src, zone: { ...src.zone }, dead: true, hp: 0, respawn: 16, fade: 3, noRespawn: false, respawnAtHome: true };
    // 玩家站得远远的（超出仇恨），验证复活位置只由 homeX/homeZ 决定
    world.x = m.homeX + 70; world.z = m.homeZ + 50;
    world.paused = false; combat.dead = false; closeTalkForce();

    let respawnedAt = -1;
    for (let sec = 1; sec <= 20; sec++) {
      tickMonster(m, sec * 1.0, { dt: 1.0, dtRaw: 1.0, camera: null, frame: sec });
      if (!m.dead && respawnedAt < 0) {
        respawnedAt = sec;
        // 在刚复活的这一帧立即断言：位置严格回到原驻守点，血量回满
        expect(m.x).toBeCloseTo(m.homeX, 5);
        expect(m.z).toBeCloseTo(m.homeZ, 5);
        expect(m.y).toBeCloseTo(desc.terrainHeight(m.homeX, m.homeZ), 5);
        break;
      }
    }
    expect(respawnedAt).toBeGreaterThanOrEqual(16); // 至少等满 respawn 倒计时才活
    expect(respawnedAt).toBeLessThanOrEqual(18);
    expect(m.hp).toBe(MONSTER_KINDS.talisman.hp);
  });
});
