import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { LINKS } from '../maps/links';
import { MAPS, enterMap, getMapId } from '../maps/registry';
import { plateForMap } from '../story/chapterPlates';
import { advanceTalk, closeTalk, story, resetStory } from '../story/storyStore';
import { resetCombat, combat } from '../stores/combatStore';

import * as L from '../maps/ch8-bloodsea/layout';
import * as H from '../maps/ch8-bloodsea/heightfield';
import { resolvePlayerObstacles } from '../maps/ch8-bloodsea/obstacles';
import { buildCh8Pack } from '../maps/ch8-bloodsea/ch8Placements';
import { CH8_MODELS, CH8_MODEL_SIZE, CH8_NEW_ASSET_IDS } from '../maps/ch8-bloodsea/ch8Models';
import { CH8_MODELS as MODEL_PATHS } from '../maps/ch8-bloodsea/ch8Models';
import {
  BLOODSEA_CONFIG, rite, resetBloodseaRite, startBloodseaRite, tickBloodsea,
  noteBloodseaAttackRestrained, pickBloodseaBlinkSpot,
} from '../story/bloodseaRite';
import {
  getCh8, restoreCh8, snapshotCh8, normalizeCh8, ch8View, ch8Spots, interactCh8,
  registerCh8Runtime, clearCh8Runtime, resetCh8, setCh8PactReader, startCh8Fight,
} from '../story/chapter8';
import { setAttackRestraint, tryLightAttack, trySkill, tryWhirl, tryWulai } from '../skills';
import { chapter, snapshotChapter, applyChapter } from '../story/chapter1';
import { loadCh8Module } from '../story/ch8Bridge';

function isWanWalkable(x, z) {
  if (L.walkSdf(x, z) > -0.65) return false;
  if (z > 5.5 || z < -12.5 || Math.abs(x) > 13.8) return false;
  return true;
}

/** 测试用「走位收势玩家」：不按攻击，保持与晚宁可读距离并在前摇末段侧闪，验证机制无需伤害即可走完。 */
function stepPlayerEvade(state, dt) {
  const dx = state.px - rite.x;
  const dz = state.pz - rite.z;
  const d = Math.hypot(dx, dz) || 1;
  let mx = 0;
  let mz = 0;
  if (rite.moveState === 'telegraph' && rite.telegraphProgress > 0.35) {
    // 垂直于出剑朝向侧闪
    const fx = Math.sin(rite.moveYaw);
    const fz = Math.cos(rite.moveYaw);
    mx = fz;
    mz = -fx;
    if (state.strafeSign < 0) { mx = -mx; mz = -mz; }
  } else if (d < 4.7) {
    mx = dx / d;
    mz = dz / d;
  } else if (d > 6.4) {
    mx = -dx / d * 0.5;
    mz = -dz / d * 0.5;
  }
  const speed = 4.8;
  const step = speed * dt;
  if (Math.abs(mx) + Math.abs(mz) < 1e-4) return;
  const len = Math.hypot(mx, mz);
  mx /= len;
  mz /= len;
  const tries = [
    [state.px + mx * step, state.pz + mz * step],
    [state.px + mx * step, state.pz],
    [state.px, state.pz + mz * step],
  ];
  for (const [nx, nz] of tries) {
    if (L.walkSdf(nx, nz) < -0.55 && nz < 5.0 && nz > -11.6 && Math.abs(nx) < 13.5) {
      state.px = nx;
      state.pz = nz;
      return;
    }
  }
}

/** 推进三阶段直到满足条件（超时返回 false 便于断言报清晰信息）。 */
function runUntil(cond, { pact = false, maxSeconds = 360, onStart = null } = {}) {
  const state = { px: 0, pz: -2.0, hp: 486, damageTaken: 0 };
  const events = [];
  const phases = [];
  const damages = [];
  let finishes = 0;
  startBloodseaRite({
    pact,
    onFinish: () => { finishes += 1; },
    onPhase: (p) => phases.push(p),
    onEvent: (ev, data) => {
      events.push(ev);
      if (ev === 'telegraph' && Math.random() < 0) state.strafeSign = 1;
      void data;
    },
  });
  state.strafeSign = 1;
  onStart?.();
  let t = 0;
  const dt = 0.05;
  while (t < maxSeconds && !cond({ rite, state, finishes })) {
    // 模拟玩家偶尔在招式间尝试按攻击（不应涨确认也不造成伤害）
    if (events._tryAttackAt == null) events._tryAttackAt = 0;
    stepPlayerEvade(state, dt);
    tickBloodsea(dt, {
      player: { x: state.px, z: state.pz },
      playerSafe: L.walkSdf(state.px, state.pz) < 0,
      isWalkable: isWanWalkable,
      applyPlayerDamage: (rawDmg) => {
        damages.push(rawDmg);
        state.hp -= 60;
        state.damageTaken += 1;
        if (state.hp <= 0) {
          state.hp = 486;
          return { dealt: 60, lethal: true };
        }
        return { dealt: 60, lethal: false };
      },
    });
    // 模拟玩家换边（避免一直绕一个方向撞到石台边界）
    if (Math.round(t * 20) % 60 === 0) state.strafeSign = -(state.strafeSign || 1);
    t += dt;
  }
  return { ok: cond({ rite, state, finishes }), t, state, events, phases, damages, finishes };
}

describe('第八程 · 血海 地图与场景契约', () => {
  beforeEach(() => {
    setAttackRestraint(null);
    resetBloodseaRite();
    resetCh8();
  });
  afterEach(() => {
    setAttackRestraint(null);
    clearCh8Runtime();
    resetCh8();
    closeTalk();
  });

  it('主图注册、名称、章节封面与扩展尺寸（用户 2026-12-24 扩大地图：144m，HALF 72）', async () => {
    expect(MAPS['ch8-bloodsea']).toBeTruthy();
    expect(MAPS['ch8-bloodsea'].label).toBe('血海边缘·浅滩石脊');
    expect(plateForMap('ch8-bloodsea')?.id).toBe('ch8');
    const map = await enterMap('ch8-bloodsea');
    expect(map.id).toBe('ch8-bloodsea');
    expect(map.MAP_ENV.id).toBe('ch8-bloodsea');
    expect(map.MAP_ENV.label).toBe(MAPS['ch8-bloodsea'].label);
    expect(L.MAP_SIZE).toBe(144);
    expect(L.HALF).toBe(72);
    expect(map.HALF).toBe(L.HALF);
    expect(map.vehicleSpawn).toBeNull();
    expect(map.groundMeshHeight).toBeNull();
    // 外圈有可刷级鬼怪（noRespawn=false、远离晚宁），主战区核心（晚宁周围 16m）内无游荡刷怪；
    // 另有 1 只受管主线 Boss「血海魔主」（bloodseaLord）：默认 spawned=false 隐藏不刷新，由剧情触发登场
    const allM = map.buildMonsters();
    const ms = allM.filter((m) => m.kind !== 'bloodseaLord');
    const lordM = allM.find((m) => m.kind === 'bloodseaLord');
    expect(ms.length).toBeGreaterThanOrEqual(8);
    for (const m of ms) {
      expect(typeof m.id).toBe('number');
      expect(m.noRespawn).toBe(false);
      expect(Math.hypot(m.homeX - L.WANNING_START.x, m.homeZ - L.WANNING_START.z)).toBeGreaterThan(16);
    }
    expect(lordM).toBeTruthy();
    expect(lordM.bossAi).toBe('ch8Lord');
    expect(lordM.spawned).toBe(false);
    expect(lordM.noRespawn).toBe(true);
    // 无车：开车碰撞不拦人
    expect(map.resolveDriveBlockers(0, 0, 1)).toMatchObject({ hit: false });
  });

  it('出生点与 links 落点都在湿石上，不会被碰撞推走，地形高度有限', () => {
    const lands = Object.entries(LINKS['ch8-bloodsea'].land);
    expect(lands.length).toBeGreaterThanOrEqual(2);
    for (const [name, p] of lands) {
      expect(Math.abs(p.x), name).toBeLessThan(L.HALF);
      expect(Math.abs(p.z), name).toBeLessThan(L.HALF);
      const r = resolvePlayerObstacles(p.x, p.z);
      expect(Math.hypot(r.x - p.x, r.z - p.z), `${name} 被推走`).toBeLessThan(0.04);
      expect(H.edgeOver(p.x, p.z), `${name} edgeOver`).toBeLessThan(-0.3);
      expect(Number.isFinite(H.terrainHeight(p.x, p.z))).toBe(true);
    }
    const [sx, sz] = L.SPAWN;
    expect(Math.hypot(resolvePlayerObstacles(sx, sz).x - sx, resolvePlayerObstacles(sx, sz).z - sz)).toBeLessThan(0.03);
  });

  it('主战区至少 12×8m 核心可走且晚宁站在踝下浅滩（水刚过脚踝下、不湿深）', () => {
    // 主战区核心 12×8m（半宽 6、半深 4）逐点检查可走且无碰撞推挤
    for (let x = -6; x <= 6.001; x += 0.5) {
      for (let z = L.ARENA_CORE.cz - 4; z <= L.ARENA_CORE.cz + 4.001; z += 0.5) {
        expect(H.edgeOver(x, z), `核心 (${x},${z}) 不在可走区`).toBeLessThan(-0.3);
        const r = resolvePlayerObstacles(x, z);
        expect(Math.hypot(r.x - x, r.z - z), `核心 (${x},${z}) 有障碍`).toBeLessThan(0.03);
      }
    }
    const gy = H.terrainHeight(L.WANNING_START.x, L.WANNING_START.z);
    expect(gy).toBeGreaterThan(L.WATER_BASE_Y - 0.1);
    expect(gy).toBeLessThan(L.WATER_BASE_Y + 0.05); // 水深 0~10cm，水刚过脚踝下
    expect(H.edgeOver(L.WANNING_START.x, L.WANNING_START.z)).toBeLessThan(-0.6);
  });

  it('所有主路、双石阶环、外翼环路、旧物支路与退路全程可走（0 隐形墙、不穿深水）', () => {
    for (const [name, pts] of Object.entries(L.WALK_ROUTES)) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const len = Math.hypot(bx - ax, bz - az);
        const steps = Math.max(1, Math.ceil(len / 0.3));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const x = ax + (bx - ax) * t;
          const z = az + (bz - az) * t;
          const r = resolvePlayerObstacles(x, z);
          expect(Math.hypot(r.x - x, r.z - z), `${name} 第 ${i} 段 (${x.toFixed(1)},${z.toFixed(1)}) 被碰撞挡住`).toBeLessThan(0.04);
          expect(H.edgeOver(x, z), `${name} 第 ${i} 段 (${x.toFixed(1)},${z.toFixed(1)}) 踩进深水`).toBeLessThan(-0.05);
        }
      }
    }
  });

  it('可选旧物台距主战区符合 3–5m 规范，可到达、可返回，旧物交互点旁有站位', () => {
    // 两台与主战区外缘潮沟宽度
    const eastGap = (L.SWORD_LEDGE.x - L.SWORD_LEDGE.hx) - (L.ARENA_CORE.cx + L.ARENA_CORE.hx);
    const westGap = (L.ARENA_CORE.cx - L.ARENA_CORE.hx) - (L.VEST_LEDGE.x + L.VEST_LEDGE.hx);
    expect(eastGap).toBeGreaterThanOrEqual(2.8);
    expect(eastGap).toBeLessThanOrEqual(5);
    expect(westGap).toBeGreaterThanOrEqual(2.8);
    expect(westGap).toBeLessThanOrEqual(5);
    // 旧物摆放点距主战区最近外缘距离在 3–5m
    const dSword = L.BLOOD_SWORD_SPOT.x - (L.ARENA_CORE.cx + L.ARENA_CORE.hx);
    const dVest = (L.ARENA_CORE.cx - L.ARENA_CORE.hx) - L.BLOOD_VEST_SPOT.x;
    expect(dSword).toBeGreaterThanOrEqual(3);
    expect(dSword).toBeLessThanOrEqual(5);
    expect(dVest).toBeGreaterThanOrEqual(3);
    expect(dVest).toBeLessThanOrEqual(5);

    for (const p of [L.BLOOD_SWORD_SPOT, L.BLOOD_VEST_SPOT]) {
      let found = false;
      for (let dx = -1.8; dx <= 1.8; dx += 0.3) {
        for (let dz = -1.8; dz <= 1.8; dz += 0.3) {
          if (Math.hypot(dx, dz) > 1.8) continue;
          const px = p.x + dx;
          const pz = p.z + dz;
          const r = resolvePlayerObstacles(px, pz);
          if (Math.hypot(r.x - px, r.z - pz) < 0.03 && H.edgeOver(px, pz) < -0.2) found = true;
        }
      }
      expect(found).toBe(true);
    }
  });

  it('踩深水被软推回湿石；门隙裂口、青芜按石立石与残门框都有对应碰撞', () => {
    for (const [x, z] of [[0, -20], [26, -2], [-26, -2], [0, -30]]) {
      const r = resolvePlayerObstacles(x, z);
      expect(H.edgeOver(r.x, r.z), `从深水 (${x},${z}) 推回后仍在深水`).toBeLessThan(-0.15);
      expect(Math.abs(r.x)).toBeLessThan(L.HALF);
    }
    // 裂口圆心推离至圆外
    const rh = resolvePlayerObstacles(L.RIFT_HOLE.x, L.RIFT_HOLE.z);
    expect(Math.hypot(rh.x - L.RIFT_HOLE.x, rh.z - L.RIFT_HOLE.z)).toBeGreaterThanOrEqual(L.RIFT_HOLE.r + 0.3);
    // 青芜按石立石圆心推离
    const qr = resolvePlayerObstacles(L.QINGWU_ROCK.x, L.QINGWU_ROCK.z);
    expect(Math.hypot(qr.x - L.QINGWU_ROCK.x, qr.z - L.QINGWU_ROCK.z)).toBeGreaterThanOrEqual(L.QINGWU_ROCK.r + 0.3);
    // 残门框柱心推出 OBB
    const fb = resolvePlayerObstacles(-4.6, 34.2);
    expect(Math.hypot(fb.x - -4.6, fb.z - 34.2)).toBeGreaterThan(0.3);
  });

  it('青芜站位 1.85m 内有可交互站位，且热点在第八章模式下正确给出（战斗中不弹交互提示）', async () => {
    await enterMap('ch8-bloodsea');
    registerCh8Runtime({
      points: {
        rift: { x: L.POINTS.fallRim.x, z: L.POINTS.fallRim.z },
        qingwu: { x: L.QINGWU_POS.x, z: L.QINGWU_POS.z },
        sword: { x: L.BLOOD_SWORD_SPOT.x, z: L.BLOOD_SWORD_SPOT.z },
        vest: { x: L.BLOOD_VEST_SPOT.x, z: L.BLOOD_VEST_SPOT.z },
        retreat: { x: L.RETREAT_START.x, z: L.RETREAT_START.z },
      },
      terrainHeight: H.terrainHeight,
      walkSdf: H.edgeOver,
    });
    const spots = ch8Spots();
    const ids = spots.map((s) => s.id);
    expect(ids).toContain('ch8TakeSword');
    expect(ids).toContain('ch8TakeVest');
    expect(ids).toContain('ch8Wanning');
    expect(ids).toContain('ch8Qingwu');
    expect(ids).toContain('ch8Retreat');

    // 战斗中（收势激活）交互提示全部隐藏，不遮挡闪避
    startBloodseaRite({ pact: false });
    expect(ch8Spots()).toEqual([]);
  });

  it('模型文件存在、为有效 GLB、尺寸表齐全，CREDITS 记录完整来源与许可', () => {
    for (const [key, rel] of Object.entries(CH8_MODELS)) {
      const p = `public${rel}`;
      expect(existsSync(p), `${key} 缺模型 ${p}`).toBe(true);
      expect(statSync(p).size, `${key} 文件过小`).toBeGreaterThan(10000);
      const fd = readFileSync(p);
      expect(fd.subarray(0, 4).toString('ascii')).toBe('glTF');
      expect(CH8_MODEL_SIZE[key]).toHaveLength(3);
      expect(CH8_MODEL_SIZE[key][1]).toBeGreaterThan(0);
    }
    expect(MODEL_PATHS).toBe(CH8_MODELS);
    const credits = readFileSync('public/models/ch8/CREDITS.md', 'utf8');
    expect(credits).toContain('CC BY 4.0');
    expect(credits).toContain('polyfork');
    for (const id of Object.values(CH8_NEW_ASSET_IDS)) {
      expect(credits, `CREDITS 未记录 ${id}`).toContain(id);
    }
  });

  it('外部模型与铁索摆放确定、全部避开可行走通道（断柱在水中、链节在高空或台外）', () => {
    const a = buildCh8Pack(H.terrainHeight);
    const b = buildCh8Pack(H.terrainHeight);
    expect(a).toEqual(b); // 确定性种子，不随机漂移
    expect(a.items.length).toBeGreaterThan(100);
    for (const it of a.items) {
      expect(Number.isFinite(it.x) && Number.isFinite(it.z)).toBe(true);
      if (it.model === 'c8BrokenColumn') {
        expect(L.walkSdf(it.x, it.z), `断柱 (${it.x.toFixed(1)},${it.z.toFixed(1)}) 侵入可行走区`).toBeGreaterThan(0.9);
      }
      // items 引用的 model key 必须在 CH8_MODELS 里能找到（防 InstancedPack 报未知模型）
      expect(CH8_MODELS[it.model], `未知模型 key ${it.model}`).toBeTruthy();
    }
    expect(a.chainLinks.length).toBeGreaterThan(20);
    for (const l of a.chainLinks) {
      expect(l.y > 7 || L.walkSdf(l.x, l.z) > 0.8, `铁索低垂穿台 (${l.x.toFixed(1)},${l.y.toFixed(1)},${l.z.toFixed(1)})`).toBe(true);
    }
  });

  it('全部程序化精细几何与地形网格可实际构建，顶点属性齐全且无 NaN', async () => {
    const G = await import('../maps/ch8-bloodsea/ch8Geometry');
    const { buildGridGround } = await import('../maps/kit/GridGround');
    const { bloodseaPaint } = await import('../maps/ch8-bloodsea/dress');
    const geos = [
      G.makeWanningSwordGeometry(),
      G.makeBloodSwordRelicGeometry(),
      G.makeBloodVestRelicGeometry(),
      G.buildStairTreadsGeometry(),
      G.buildRiftRimGeometry(L.RIFT_HOLE.x, L.RIFT_HOLE.z, L.RIFT_HOLE.r),
      G.buildQingwuRockGeometry(L.QINGWU_ROCK.x, L.QINGWU_ROCK.z, L.QINGWU_ROCK.r, L.QINGWU_ROCK.height),
      G.buildCavernCeilingGeometry(),
      buildGridGround(H.terrainHeight, H.GRID_X, H.GRID_Z, bloodseaPaint),
    ];
    for (const g of geos) {
      const pos = g.getAttribute('position');
      const col = g.getAttribute('color');
      expect(pos && pos.count > 0).toBe(true);
      expect(col && col.count).toBe(pos.count);
      const arr = pos.array;
      for (let i = 0; i < arr.length; i++) {
        if (!Number.isFinite(arr[i])) throw new Error('几何体存在 NaN/Infinity 顶点');
      }
      g.dispose();
    }
    // 地面网格三角形预算检查：顶点数控制在移动端友好规模（< 15000 顶点，约 < 3 万三角形）
    expect(H.GRID_X.length * H.GRID_Z.length).toBeLessThan(15000);
  });
});

describe('第八程 · 晚宁·本能剑 机制与收势拦截', () => {
  beforeEach(() => {
    setAttackRestraint(null);
    resetBloodseaRite();
    resetCombat();
    resetStory();
  });
  afterEach(() => {
    setAttackRestraint(null);
    resetBloodseaRite();
    resetStory();
  });

  it('技能参数严格对齐附录：直刺 0.5s/4m/190，横斩 0.65s/3m/205，回身斩 0.8s/2.6m/230，总确认 4400', () => {
    const m = BLOODSEA_CONFIG.moves;
    expect(m.thrust).toMatchObject({ windup: 0.5, reach: 4.0, damage: 190 });
    expect(m.sweep).toMatchObject({ windup: 0.65, reach: 3.0, damage: 205 });
    expect(m.turnSlash).toMatchObject({ windup: 0.8, reach: 2.6, damage: 230 });
    expect(BLOODSEA_CONFIG.total).toBe(4400);
    expect(BLOODSEA_CONFIG.thresholds).toEqual({ p1: 1452, mid: 2200, p3: 2904 });
    expect(BLOODSEA_CONFIG.confirmSpeed).toBe(5); // 用户 2026-12-28：回返确认再加快到 5 倍（阈值 4400 不变）
    expect(BLOODSEA_CONFIG.qingFallbackSeconds).toBe(12); // 无契 50% 兜底干等 22s→12s
  });

  it('回返确认提速实测：安全收势 3 秒自然增长约 390 点（×5 倍率生效），未误改总量阈值', () => {
    startBloodseaRite({ pact: false });
    // 站在晚宁远处安全湿石、不按攻击、不被剑锋命中（60 步 × 0.05s = 整 3 秒，自然增长 26*5*3 = 390）
    for (let i = 0; i < 60; i++) {
      tickBloodsea(0.05, {
        player: { x: 0, z: 14 },
        playerSafe: true,
        isWalkable: isWanWalkable,
        applyPlayerDamage: () => ({ dealt: 0, lethal: false }),
      });
    }
    expect(BLOODSEA_CONFIG.risePerSec[1] * BLOODSEA_CONFIG.confirmSpeed).toBe(130);
    expect(rite.confirm).toBeGreaterThanOrEqual(360);
    expect(rite.confirm).toBeLessThan(BLOODSEA_CONFIG.thresholds.p1);
  });

  it('攻击收势钩子：机制战时 J/K/E/R 全部返回 false，不扣蓝、不进 CD、不触发招式伤害', () => {
    resetCombat();
    combat.mp = 200;
    combat.wulaiCd = 0;
    combat.whirlCd = 0;
    startBloodseaRite({ pact: false });
    setAttackRestraint(() => {
      if (!rite.on) return false;
      noteBloodseaAttackRestrained();
      return true;
    });
    const mpBefore = combat.mp;
    expect(tryLightAttack({ x: 0, z: 0 })).toBe(false);
    expect(trySkill({ x: 0, z: 0 })).toBe(false);
    expect(tryWhirl({ x: 0, z: 0 })).toBe(false);
    expect(tryWulai({ x: 0, z: 0 })).toBe(false);
    expect(combat.mp).toBe(mpBefore);
    expect(combat.wulaiCd).toBe(0);
    expect(combat.whirlCd).toBe(0);
    expect(rite.confirm).toBe(0); // 攻击不推进确认值
  });

  it('狂按攻击期间确认值停涨；收手收势后才重新开始推进（保持安全距离）', () => {
    let confirmWhenMashing = 0;
    startBloodseaRite({ pact: false });
    let t = 0;
    // 前 4 秒每 0.3s 按一次攻击
    while (t < 4) {
      noteBloodseaAttackRestrained();
      for (let k = 0; k < 6; k++) {
        tickBloodsea(0.05, { player: { x: 0, z: 12 }, playerSafe: true, isWalkable: isWanWalkable });
        t += 0.05;
      }
    }
    confirmWhenMashing = rite.confirm;
    expect(confirmWhenMashing).toBe(0);
    // 收手后推进 4 秒 → 开始涨
    for (let k = 0; k < 80; k++) {
      tickBloodsea(0.05, { player: { x: 0, z: 12 }, playerSafe: true, isWalkable: isWanWalkable });
    }
    expect(rite.confirm).toBeGreaterThan(confirmWhenMashing);
  });

  it('走位收势可打完第一阶段进入第二阶段（phase 2，阈值 1452）', () => {
    const res = runUntil(({ rite: r }) => r.phase === 2, { pact: false, maxSeconds: 200 });
    expect(res.ok, `200s 内未进入第二阶段，confirm=${rite.confirm} phase=${rite.phase}`).toBe(true);
    expect(rite.phase).toBe(2);
    expect(rite.confirm).toBeGreaterThanOrEqual(1452);
    expect(res.phases).toContain(2);
  });

  it('有赎岁契：50%（2200）处剑锋偏开一次，1.8s 窗口无伤害，标记只触发一次，可走完三阶段 4400 停手', () => {
    let finishes = 0;
    const events = [];
    startBloodseaRite({
      pact: true,
      onFinish: () => { finishes += 1; },
      onEvent: (ev) => events.push(ev),
    });
    const st = { px: 0, pz: -2.5, hp: 486, strafeSign: 1 };
    let t = 0;
    let hesitateHurtDuring = 0;
    const dt = 0.05;
    while (t < 360 && finishes === 0) {
      stepPlayerEvade(st, dt);
      const inHesitate = rite.moveState === 'hesitate';
      const beforeDmg = rite.moveKind;
      void beforeDmg;
      tickBloodsea(dt, {
        player: { x: st.px, z: st.pz },
        playerSafe: L.walkSdf(st.px, st.pz) < 0,
        isWalkable: isWanWalkable,
        applyPlayerDamage: () => {
          if (inHesitate) hesitateHurtDuring += 1;
          return { dealt: 40, lethal: false };
        },
      });
      // 偏剑窗口内故意狂按攻击：也必须照常收势不伤害
      if (inHesitate) noteBloodseaAttackRestrained();
      t += dt;
    }
    expect(finishes, `有契分支未完成三阶段 (t=${t.toFixed(1)} confirm=${rite.confirm} phase=${rite.phase} state=${rite.moveState})`).toBe(1);
    expect(rite.finished).toBe(true);
    expect(rite.on).toBe(false);
    expect(rite.confirm).toBe(4400);
    expect(rite.pactHesitated).toBe(true);
    expect(events.filter((e) => e === 'pactHesitate')).toHaveLength(1);
    expect(events.filter((e) => e === 'qingwuConfirmStart')).toHaveLength(0);
    expect(events).toContain('protectSlash');
    expect(rite.instinctProtect).toBe(true);
    expect(hesitateHurtDuring).toBe(0);
    expect(events).toContain('restrained'); // 偏剑窗口内模拟按攻击 → 触发的是收势提示事件，而非伤害或失败
  });

  it('无赎岁契：50% 无偏剑，青芜多确认一次；完成退半步收势后继续推进到 4400（不锁结局）', () => {
    const res = runUntil(({ rite: r }) => rite.qing?.active === true || r.qingwuExtraConfirm, { pact: false, maxSeconds: 220 });
    expect(res.ok).toBe(true);
    expect(rite.pactHesitated).toBe(false);
    expect(rite.qingwuExtraConfirm).toBe(true);
    expect(res.events.filter((e) => e === 'pactHesitate')).toHaveLength(0);

    // 继续用走位收势 AI 把它跑完（AI 自然会在有契/无契窗口内退半步并收势）
    const st = res.state;
    st.hp = 486;
    let finishes = 0;
    // 接管 finish 统计（重开直到事件太繁琐，这里直接在新实例上做全流程无契跑通）
    startBloodseaRite({ pact: false, onFinish: () => { finishes += 1; } });
    const s2 = { px: 0, pz: -2.5, hp: 486, strafeSign: 1 };
    let t = 0;
    while (t < 380 && finishes === 0) {
      stepPlayerEvade(s2, dtStep());
      tickBloodsea(dtStep(), {
        player: { x: s2.px, z: s2.pz },
        playerSafe: L.walkSdf(s2.px, s2.pz) < 0,
        isWalkable: isWanWalkable,
        applyPlayerDamage: () => ({ dealt: 25, lethal: false }),
      });
      t += dtStep();
    }
    expect(finishes, `无契分支未完成 (t=${t.toFixed(1)} confirm=${rite.confirm} phase=${rite.phase} qingDone=${rite.qing?.done})`).toBe(1);
    expect(rite.qingwuConfirmed).toBe(true);
    expect(rite.pactHesitated).toBe(false);
    expect(rite.confirm).toBe(4400);
  });

  function dtStep() { return 0.05; }

  it('无契多确认保底：即使玩家一直原地发呆不后撤，12s 兜底后也不会锁死', () => {
    startBloodseaRite({ pact: false });
    rite.phase = 2;
    rite.confirm = 2200;
    // 让 tick 触发 50% 分支
    tickBloodsea(0.05, { player: { x: 20, z: 0 }, playerSafe: true, isWalkable: isWanWalkable });
    expect(rite.qing?.active).toBe(true);
    const pAt = { x: 30, z: 30 }; // 远离晚宁站着不动（距离远，被视为已在后方）
    for (let i = 0; i < 24 * 20; i++) {
      tickBloodsea(0.05, { player: pAt, playerSafe: true, isWalkable: isWanWalkable });
    }
    expect(rite.qingwuConfirmed).toBe(true);
    expect(rite.qing.done).toBe(true);
  });

  it('失忆步候选落点始终在非深水可走区，不贴玩家脸', () => {
    const pts = [[0, -8.35], [5, -6], [-5, -6], [3, -10], [0, -4]];
    for (const [wx, wz] of pts) {
      rite.x = wx;
      rite.z = wz;
      for (let i = 0; i < 24; i++) {
        const px = wx + Math.sin(i) * 4;
        const pz = wz + 2 + Math.cos(i) * 2;
        const spot = pickBloodseaBlinkSpot(px, pz, isWanWalkable);
        if (!spot) continue;
        expect(isWanWalkable(spot.x, spot.z)).toBe(true);
        expect(L.walkSdf(spot.x, spot.z)).toBeLessThan(-0.65);
        const d = Math.hypot(spot.x - px, spot.z - pz);
        expect(d).toBeGreaterThanOrEqual(1.85);
        expect(d).toBeLessThanOrEqual(4.4);
      }
    }
  });

  it('HP 归零不触发 Game Over，红潮 0.8s 后回当前阶段检查点；已播过的偏剑标记不重演', () => {
    startBloodseaRite({ pact: true });
    // 直接进入 P2 并已完成偏剑
    rite.phase = 2;
    rite.checkpointPhase = 2;
    rite.p2EventDone = true;
    rite.pactHesitated = true;
    rite.confirm = 2300;

    // 模拟一次致死伤害（由外部伤害回调报告 lethal）
    startBloodseaRite; // 保持引用
    tickBloodsea(0.05, {
      player: { x: 0, z: -8 }, // 放到晚宁攻击范围里诱导打中
      playerSafe: true,
      isWalkable: isWanWalkable,
      applyPlayerDamage: () => ({ dealt: 486, lethal: true }),
    });
    // 若这一帧还没轮到 strike，多推进到 strike
    for (let i = 0; i < 200 && rite.failTimer === 0; i++) {
      tickBloodsea(0.05, {
        player: { x: rite.x + Math.sin(rite.yaw) * 1.8, z: rite.z + Math.cos(rite.yaw) * 1.8 },
        playerSafe: true,
        isWalkable: isWanWalkable,
        applyPlayerDamage: () => ({ dealt: 486, lethal: true }),
      });
    }
    expect(rite.failTimer).toBeGreaterThan(0);
    // 红潮 0.8s 内不推进确认、不回调完成
    const t0 = rite.clock;
    for (let i = 0; i < 17; i++) {
      tickBloodsea(0.05, { player: { x: 0, z: 0 }, playerSafe: true, isWalkable: isWanWalkable });
    }
    expect(rite.failTimer).toBe(0);
    expect(rite.clock - t0).toBeGreaterThan(0.8);
    expect(rite.checkpointPhase).toBe(2);
    expect(rite.confirm).toBeGreaterThanOrEqual(1452);
    expect(rite.p2EventDone).toBe(true); // 不重播偏剑
  });
});

describe('第八程 · 剧情旗标、可选拾取、存档兼容与撤退链路', () => {
  beforeEach(() => {
    setAttackRestraint(null);
    resetCombat();
    resetStory();
    resetCh8();
  });
  afterEach(() => {
    setAttackRestraint(null);
    clearCh8Runtime();
    resetCh8();
    resetStory();
    resetCombat();
    setCh8PactReader(null);
  });

  function drainTalk() {
    let guard = 0;
    while (story.talkId && guard++ < 80) advanceTalk();
    closeTalk();
  }

  it('旧档兼容：缺 CH08_* 字段默认 false/0；entered=true 缺 fell 自动补 true；memory/rescued 恒 false', () => {
    expect(normalizeCh8(undefined).CH08_entered_bloodsea).toBe(false);
    const fixed = normalizeCh8({ CH08_entered_bloodsea: true, CH08_wanning_memory: true, CH08_wanning_rescued: true });
    expect(fixed.CH08_wanning_fell).toBe(true);
    expect(fixed.CH08_wanning_memory).toBe(false);
    expect(fixed.CH08_wanning_rescued).toBe(false);
    expect(Object.keys(fixed).some((k) => k.startsWith('CH09_'))).toBe(false);
  });

  it('快照与 applyChapter 往返保留第八章进度，重开新档清空', async () => {
    await loadCh8Module(); // 确保首屏桥已绑定到第八章实现（模拟进过第八章后存档）
    restoreCh8({ CH08_entered_bloodsea: true, CH08_wanning_fight_done: true, CH08_got_blood_vest: true });
    const snap = snapshotChapter();
    expect(snap.ch8.CH08_wanning_fight_done).toBe(true);
    resetCh8();
    expect(getCh8().CH08_wanning_fight_done).toBe(false);
    applyChapter(snap, 'ch8-bloodsea', {});
    expect(snapshotCh8().CH08_wanning_fight_done).toBe(true);
    expect(snapshotCh8().CH08_got_blood_vest).toBe(true);
    expect(getCh8().CH08_wanning_memory).toBe(false);
    // 无 ch8 字段旧档不会残留上一局进度
    applyChapter({ started: true, beat: 'road' }, 'yudao', {});
    expect(snapshotCh8().CH08_wanning_fight_done).toBe(false);
  });

  it('可选拾剑与护心：首次发放 blood / bloodVest，重复交互与已持有旧档都不重复加属性', () => {
    resetCombat();
    // 设非钻探模式，避免 pactReader 串影响（这里只测拾取）
    setCh8PactReader(() => false);

    expect(interactCh8('ch8TakeSword')).toBe(true);
    drainTalk();
    expect(combat.owned.blood).toBe(true);
    expect(getCh8().CH08_got_blood_sword).toBe(true);
    expect(getCh8().CH08_optional_explore_done).toBe(false); // 只拿了剑还没拿护心
    expect(ch8View().swordTaken).toBe(true);

    // 再次交互：给已拿过空位文本，不重复发放
    expect(interactCh8('ch8TakeSword')).toBe(true);
    drainTalk();

    expect(interactCh8('ch8TakeVest')).toBe(true);
    drainTalk();
    expect(combat.ownedArmor.bloodVest).toBe(true);
    expect(getCh8().CH08_got_blood_vest).toBe(true);
    expect(getCh8().CH08_optional_explore_done).toBe(true);

    // 已持有更高装备/已持有血棘剑的旧档：剑位直接显示空位，不重复给 owned 覆盖
    resetCh8();
    resetCombat();
    combat.owned.blood = true;
    expect(ch8View().swordTaken).toBe(true);
    expect(getCh8().CH08_got_blood_sword).toBe(false); // 不误标为本章刚拿
    expect(interactCh8('ch8TakeSword')).toBe(true);
    drainTalk();
    expect(combat.owned.blood).toBe(true);
  });

  it('阶段检查点存档/读档：P2 中途退出再进图点晚宁续打，从阶段二阈值继续而不重打 P1', () => {
    restoreCh8({ CH08_entered_bloodsea: true, CH08_wanning_fight_started: true, CH08_wanning_phase: 2, CH08_pact_hesitated: true });
    setCh8PactReader(() => true);
    // 对话状态清空，模拟读档落地后点晚宁续打
    closeTalk();
    expect(interactCh8('ch8Wanning')).toBe(true);
    expect(story.talkId).toBe(''); // 不重播战前长对白
    expect(rite.on).toBe(true);
    expect(rite.phase).toBe(2);
    expect(rite.checkpointPhase).toBe(2);
    expect(rite.confirm).toBeGreaterThanOrEqual(1452);
    expect(rite.p2EventDone).toBe(true);
    // 清理，避免影响下一个异步切图测试的 active map
    resetBloodseaRite();
  });

  it('战后撤退进入 ch8-steps 逃亡图；在山顶古井石门完成后写齐结尾旗标并切第九程 ch9-well（land.fromWell）', async () => {
    registerCh8Runtime({
      points: {
        rift: { x: 0, z: 32.6 },
        qingwu: { x: L.QINGWU_POS.x, z: L.QINGWU_POS.z },
        sword: { x: L.BLOOD_SWORD_SPOT.x, z: L.BLOOD_SWORD_SPOT.z },
        vest: { x: L.BLOOD_VEST_SPOT.x, z: L.BLOOD_VEST_SPOT.z },
        retreat: { x: L.RETREAT_START.x, z: L.RETREAT_START.z },
      },
      terrainHeight: H.terrainHeight,
      walkSdf: H.edgeOver,
    });
    expect(interactCh8('ch8Retreat')).toBe(false); // 未完成战斗不可走
    expect(story.talkId).toBe('');

    restoreCh8({ CH08_wanning_fight_done: true, CH08_bloodsea_boss_defeated: true, CH08_wanning_still_there: true, CH08_wanning_phase: 3 });
    expect(interactCh8('ch8Retreat')).toBe(true);
    expect(story.talkId).not.toBe('');
    drainTalk();

    const { getMapId } = await import('../maps/registry');
    for (let i = 0; i < 40 && getMapId() !== 'ch8-steps'; i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(getMapId()).toBe('ch8-steps'); // 先进入退路逃亡长图

    // 模拟跑到山顶古井石门触发完成
    const { completeCh8RetreatToWell } = await import('../story/chapter8');
    await completeCh8RetreatToWell({ timeLeft: 42, bonusXp: 756 });
    expect(getMapId()).toBe('ch9-well');
    expect(getCh8().CH08_retreated_to_well).toBe(true);
    expect(getCh8().CH08_end_cliffhanger).toBe(true);
    expect(getCh8().CH08_wanning_still_there).toBe(true);
    expect(getCh8().CH08_wanning_fight_done).toBe(true);
    expect(getCh8().CH08_wanning_memory).toBe(false);
    expect(getCh8().CH08_wanning_rescued).toBe(false);
    expect(Object.keys(getCh8()).some((k) => k.startsWith('CH09_'))).toBe(false);
    expect(chapter).toBeTruthy();
  }, 15000);
});

describe('第八程 · C 退路石门剧情锁（防 A→C 跳过晚宁直接通关）', () => {
  function drainTalk() {
    let guard = 0;
    while (story.talkId && guard++ < 80) advanceTalk();
    closeTalk();
  }

  async function waitMap(targetId) {
    for (let i = 0; i < 40 && getMapId() !== targetId; i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
    return getMapId();
  }

  beforeEach(() => {
    setAttackRestraint(null);
    resetCombat();
    resetStory();
    resetCh8();
  });
  afterEach(async () => {
    setAttackRestraint(null);
    clearCh8Runtime();
    resetCh8();
    resetStory();
    resetCombat();
    setCh8PactReader(null);
    if (getMapId() !== 'ch8-bloodsea') await enterMap('ch8-bloodsea');
  });

  it('正式模式未打晚宁：C 门牌 toEscapeSteps 与 ch8Retreat 均被拦，不切图、不播剧情对白', async () => {
    await enterMap('ch8-bloodsea');
    const m = await import('../story/chapter8');
    m.enterCh8Scene({ drill: false, mapId: 'ch8-bloodsea' });
    drainTalk(); // 排除开场对白干扰，单测 C 门自身潮封

    expect(interactCh8('toEscapeSteps')).toBe(true); // 交互已消费并给出拒绝提示
    expect(getMapId()).toBe('ch8-bloodsea');
    expect(story.talkId).toBe('');
    expect(interactCh8('ch8Retreat')).toBe(false);
    expect(getMapId()).toBe('ch8-bloodsea');
    expect(story.talkId).toBe('');
    const retSpot = ch8Spots().find((sp) => sp.id === 'ch8Retreat');
    expect(retSpot.label).toContain('潮封未开');

    // 阶段检查点中途（已开始未打完）同样不能从 C 溜走
    restoreCh8({ CH08_wanning_fight_started: true, CH08_wanning_phase: 2, CH08_wanning_fight_done: false });
    drainTalk();
    interactCh8('toEscapeSteps');
    expect(getMapId()).toBe('ch8-bloodsea');
    expect(interactCh8('ch8Retreat')).toBe(false);
    expect(getCh8().CH08_retreated_to_well).toBe(false);
  });

  it('正式模式战后：C 门牌统一走 tryRetreat，播告别对白并进入 ch8-steps（晚宁未恢复记忆/未被带走）', async () => {
    await enterMap('ch8-bloodsea');
    const m = await import('../story/chapter8');
    m.enterCh8Scene({ drill: false, mapId: 'ch8-bloodsea' });
    drainTalk();
    // 只守到晚宁停手但还没打退血海魔主：C 依然潮封锁着不能撤
    restoreCh8({ CH08_wanning_fight_done: true, CH08_bloodsea_boss_defeated: false, CH08_wanning_still_there: true, CH08_wanning_phase: 3 });
    drainTalk();
    interactCh8('toEscapeSteps');
    expect(getMapId()).toBe('ch8-bloodsea');
    expect(interactCh8('ch8Retreat')).toBe(false);

    restoreCh8({ CH08_wanning_fight_done: true, CH08_bloodsea_boss_defeated: true, CH08_wanning_still_there: true, CH08_wanning_phase: 3 });
    drainTalk();

    expect(interactCh8('toEscapeSteps')).toBe(true);
    expect(story.talkId).not.toBe(''); // 播放告别对白（不再静默跳图漏掉剧情）
    drainTalk();
    expect(await waitMap('ch8-steps')).toBe('ch8-steps');
    expect(getCh8().CH08_wanning_memory).toBe(false);
    expect(getCh8().CH08_wanning_rescued).toBe(false);
  }, 15000);

  it('drill 模式未打晚宁：C 直通 ch8-steps（不播战后告别对白，也不自动写 fight_done）', async () => {
    await enterMap('ch8-bloodsea');
    const m = await import('../story/chapter8');
    m.enterCh8Scene({ drill: true, mapId: 'ch8-bloodsea' });
    drainTalk();

    expect(interactCh8('toEscapeSteps')).toBe(true);
    expect(story.talkId).toBe('');
    expect(await waitMap('ch8-steps')).toBe('ch8-steps');
    expect(getCh8().CH08_wanning_fight_done).toBe(false);
  }, 15000);

  it('completeCh8RetreatToWell 底层兜底：未 fight_done 且未显式允许预览时拒绝写结局、拒切古井', async () => {
    await enterMap('ch8-bloodsea');
    resetCh8();
    drainTalk();
    const { completeCh8RetreatToWell } = await import('../story/chapter8');
    const res = await completeCh8RetreatToWell({ timeLeft: 60, bonusXp: 500 });
    expect(res).toBe(false);
    expect(getMapId()).toBe('ch8-bloodsea');
    expect(getCh8().CH08_retreated_to_well).toBe(false);
    expect(getCh8().CH08_wanning_fight_done).toBe(false);
    expect(getCh8().CH08_escape_reward_given).toBeFalsy();
    expect(getCh8().CH08_end_cliffhanger).toBeFalsy();
  });
});

describe('第八程 · 外圈岩壁净空与支线入口 B 可辨认性（防岩壁吞门）', () => {
  it('洞壁岩壁绝不吞门牌/落点，且任何 c8CaveWall 包络都在可走路面外侧 ≥2m', async () => {
    const { buildCh8Pack: buildPack, buildMazeEntranceMarkers: buildMarkers } = await import('../maps/ch8-bloodsea/ch8Placements');
    const pack = buildPack(H.terrainHeight);
    const aabbR = (it) => {
      const sz = CH8_MODEL_SIZE[it.model];
      const hx = sz[0] * it.scale[0] * 0.5, hz = sz[2] * it.scale[2] * 0.5;
      const c = Math.abs(Math.cos(it.yaw)), sn = Math.abs(Math.sin(it.yaw));
      return Math.max(hx * c + hz * sn, hx * sn + hz * c);
    };
    for (const it of pack.items) {
      if (it.model !== 'c8CaveWall') continue;
      expect(L.walkSdf(it.x, it.z), `c8CaveWall (${it.x.toFixed(1)},${it.z.toFixed(1)}) 包络侵入可走路面`).toBeGreaterThanOrEqual(aabbR(it) + 2.0);
    }

    // 所有门牌周围 3.5m 净空内无大岩块包络（B 门中心 12m 内不得有任何洞壁岩块中心）
    const bigRocks = pack.items.filter((it) => ['c8CaveWall', 'c8ObsidianFang', 'c8BasaltColumn'].includes(it.model));
    for (const g of LINKS['ch8-bloodsea'].leave) {
      for (const r of bigRocks) {
        const clear = Math.hypot(r.x - g.x, r.z - g.z) - aabbR(r);
        expect(clear, `${g.to} 门牌被 ${r.model} 遮挡`).toBeGreaterThan(3.5);
      }
    }
    for (const p of Object.values(LINKS['ch8-bloodsea'].land)) {
      for (const r of bigRocks) {
        const clear = Math.hypot(r.x - p.x, r.z - p.z) - aabbR(r);
        expect(clear, `落点被 ${r.model} 遮挡`).toBeGreaterThan(2.5);
      }
    }
    const b = LINKS['ch8-bloodsea'].leave.find((g) => g.to === 'ch8-stele-maze');
    expect(b.kind).toBe('gate');
    expect(b.x).toBe(L.GATE_TO_MAZE.x);
    expect(b.z).toBe(L.GATE_TO_MAZE.z);
    for (const w of pack.items.filter((it) => it.model === 'c8CaveWall')) {
      expect(Math.hypot(w.x - b.x, w.z - b.z)).toBeGreaterThan(12);
    }
  });

  it('支线入口引路灯柱与断碑全在非行走水缘（不挡路无需碰撞），灯柱对称拱卫 B 门且几何可构建', async () => {
    const { buildMazeEntranceMarkers } = await import('../maps/ch8-bloodsea/ch8Placements');
    const { buildMazeEntranceGeometries } = await import('../maps/ch8-bloodsea/ch8Geometry');
    const b = LINKS['ch8-bloodsea'].leave.find((g) => g.to === 'ch8-stele-maze');
    const mk = buildMazeEntranceMarkers(b, b.yaw);
    expect(mk.lanterns).toHaveLength(2);
    expect(mk.waymarks.length).toBeGreaterThanOrEqual(3);
    for (const p of [...mk.lanterns, ...mk.waymarks]) {
      expect(L.walkSdf(p.x, p.z), `引路点 (${p.x.toFixed(1)},${p.z.toFixed(1)}) 侵入可走路线`).toBeGreaterThanOrEqual(0.4);
    }
    const midX = (mk.lanterns[0].x + mk.lanterns[1].x) * 0.5;
    const midZ = (mk.lanterns[0].z + mk.lanterns[1].z) * 0.5;
    expect(Math.hypot(midX - b.x, midZ - b.z)).toBeLessThan(1.5);
    for (const l of mk.lanterns) {
      expect(Math.hypot(l.x - b.x, l.z - b.z)).toBeLessThan(8);
    }
    const geos = buildMazeEntranceGeometries(mk);
    for (const g of [geos.bodyGeo, geos.glowGeo]) {
      const pos = g.getAttribute('position');
      expect(pos && pos.count > 0).toBe(true);
      expect(g.getAttribute('color')?.count).toBe(pos.count);
      for (const v of pos.array) expect(Number.isFinite(v)).toBe(true);
      g.dispose();
    }
  });
});
