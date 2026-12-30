import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { ACCESSORIES, ACCESSORY_ORDER } from '../stores/itemDefs';
import {
  accessoryLifestealHeal,
  combat, equipAccessory, liveStats, loot, playerCritRateBonus, previewGearStats,
  resetCombat, rollDrops, tryPickup,
} from '../stores/combatStore';
import { MONSTER_KINDS } from '../monsters/kinds';
import { pickupSpec } from '../equipment/pickupModels';
import { ACCESSORY_CHESTS, ACCESSORY_CHEST_BY_ID } from '../maps/kit/accessoryChestsData';
import { HIDDEN_CHESTS } from '../maps/kit/hiddenChestsData';
import { LINKS } from '../maps/links';
import { MAPS } from '../maps/registry';
import { MILESTONE_ACCESSORY_RULES, syncProgressAccessories } from '../story/accessoryRewards';
import { pickHotspot } from '../story/hotspotPick';

const NEW_IDS = ['pineAmulet', 'windIronToken', 'nightTwinBell', 'guardCopperPendant', 'wardenIronSeal', 'bloodSoulPendant'];
const CHEST_IDS = ['nightTwinBell', 'guardCopperPendant', 'wardenIronSeal', 'bloodSoulPendant'];

const MAIN_SEG_KEYS = {
  'ch5-market-a': { group: 'ROUTES', keys: ['main'] },
  'ch6-outer': { group: 'ROUTES', keys: ['main'] },
  'ch7-street': { group: 'ROUTES', keys: ['main'] },
  'ch8-bloodsea': { group: 'WALK_ROUTES', keys: ['mainStair', 'frontShore', 'eastSwordSpur', 'westVestSpur'] },
};

function routeSegs(r) {
  const pts = Array.isArray(r) ? r : (r?.points || []);
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const ax = Array.isArray(a) ? a[0] : a.x, az = Array.isArray(a) ? a[1] : a.z;
    const bx = Array.isArray(b) ? b[0] : b.x, bz = Array.isArray(b) ? b[1] : b.z;
    if ([ax, az, bx, bz].every(Number.isFinite)) out.push([ax, az, bx, bz]);
  }
  return out;
}
function mainSegsFor(mapId, lay) {
  const def = MAIN_SEG_KEYS[mapId];
  const out = [];
  for (const k of def?.keys || []) out.push(...routeSegs(lay[def.group]?.[k]));
  return out;
}
function distToOBB(x, z, b) {
  const dx = x - b.x, dz = z - b.z;
  const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
  const lx = c * dx - s * dz, lz = s * dx + c * dz;
  const qx = Math.abs(lx) - b.hw, qz = Math.abs(lz) - b.hd;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}
function distSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
function segHitsOBB(ax, az, bx, bz, b, pad = 0.04) {
  for (let i = 2; i < 38; i++) {
    const t = i / 40;
    if (distToOBB(ax + (bx - ax) * t, az + (bz - az) * t, b) < pad) return true;
  }
  return false;
}

/** 与各地图 obstacles.js 一致的静态碰撞 OBB / 圆数组（用于算箱体自身净距，不带玩家 0.34m 半径） */
async function staticCollidersFor(mapId, map) {
  const L = await import(`../maps/${mapId}/layout.js`);
  if (mapId === 'ch5-market-a') {
    const O = await import('../maps/ch5-market-a/obstacles.js');
    return {
      boxes: [...O.stallBoxes(), ...O.fixedBoxes()],
      circles: [
        ...L.PROPS.filter((p) => p.block).map((p) => ({ x: p.x, z: p.z, r: p.block })),
        ...L.EXTRA_CIRCLES.map((c) => ({ x: c.x, z: c.z, r: c.r })),
      ],
      decoBoxes: [], decoCircles: [],
    };
  }
  if (mapId === 'ch6-outer') {
    return { boxes: L.OBSTACLE_BOXES, circles: L.OBSTACLE_CIRCLES, decoBoxes: [], decoCircles: [] };
  }
  if (mapId === 'ch7-street') {
    // 柴棚两摞柴为代码绘制模型、无碰撞盒，单独按视觉半径防箱体插进柴堆
    return {
      boxes: L.OBSTACLES.boxes.filter((b) => b.hw != null),
      circles: L.OBSTACLES.boxes.filter((b) => b.r != null && b.r > 0),
      decoBoxes: [],
      decoCircles: [{ x: 33, z: -8.8, r: 1.05 }, { x: 33.55, z: -10.05, r: 0.9 }],
    };
  }
  // ch8-bloodsea：断柱/石柱等来自 ch8Placements，无碰撞盒，用 CH8_MODEL_SIZE 视觉 OBB 防插柱/骑柱
  const { CH8_MODEL_SIZE } = await import('../maps/ch8-bloodsea/ch8Models.js');
  const bp = await import('../maps/ch8-bloodsea/ch8Placements.js');
  const pack = bp.buildCh8Pack(map.terrainHeight);
  const decoBoxes = [];
  for (const it of pack.items) {
    if (!['c8BrokenColumn', 'c8BasaltColumn', 'c8CaveWall', 'c8ObsidianFang', 'c8Stalagmite', 'c8RockSpire'].includes(it.model)) continue;
    const [, h] = CH8_MODEL_SIZE[it.model];
    const sy = Array.isArray(it.scale) ? it.scale[1] : it.scale;
    const baseY = it.y != null ? it.y : map.terrainHeight(it.x, it.z);
    if (baseY + h * sy <= map.terrainHeight(it.x, it.z) + 0.5) continue; // 水面下没冒头的不管
    const [w, , d] = CH8_MODEL_SIZE[it.model];
    const sx = Array.isArray(it.scale) ? it.scale[0] : it.scale;
    const sz = Array.isArray(it.scale) ? it.scale[2] : it.scale;
    decoBoxes.push({ x: it.x, z: it.z, yaw: it.yaw || 0, hw: w * sx * 0.5 * 0.85, hd: d * sz * 0.5 * 0.85 });
  }
  return {
    boxes: L.OBSTACLES.boxes.filter((b) => b.hw != null),
    circles: L.OBSTACLES.boxes.filter((b) => b.r != null && b.r > 0),
    decoBoxes, decoCircles: [],
  };
}

async function clean() {
  resetCombat();
  loot.length = 0;
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  const ch1 = await import('../story/chapter1');
  ch1.resetChapterForTests();
  const reg = await import('../maps/registry');
  reg.setMapId('banshan');
  const { world } = await import('../stores/combatStore');
  world.striking = false; world.swing = 0; world.move = ''; world.lock = false; world.paused = false;
}

afterEach(async () => {
  vi.restoreAllMocks();
  await clean();
});

describe('配饰获取补强：专属模型/图标、低概率 2~3% 掉落、4 章隐蔽宝箱、吸血暴击与主线保底', () => {
  it('新增 6 件配饰各有专属 GLB 模型、专属插画图标，属性与背包预览一致；门令无减速词条、血坠带 2% 吸血 5% 暴击', () => {
    for (const id of NEW_IDS) {
      expect(ACCESSORY_ORDER).toContain(id);
      const spec = pickupSpec(id);
      expect(spec, id).toBeTruthy();
      expect(spec.file).toBe(`acc-${id}`);
      expect(existsSync(`public/models/items/${spec.file}.glb`)).toBe(true);
      expect(ACCESSORIES[id].plate).toBe(`/props/ui/acc-${id}.png`);
      expect(existsSync(`public${ACCESSORIES[id].plate}`)).toBe(true);

      resetCombat();
      combat.ownedAccessory[id] = true;
      const pv = previewGearStats('accessory', id);
      expect(equipAccessory(id)).toBe(true);
      expect(liveStats().atk).toBe(pv.after.atk);
      expect(liveStats().def).toBe(pv.after.def);
      expect(liveStats().maxHp).toBe(pv.after.maxHp);
    }
    expect(ACCESSORIES.wardenIronSeal.slowResist || 0).toBe(0);
    expect(ACCESSORIES.wardenIronSeal.healBoost).toBeGreaterThan(0);
    expect(ACCESSORIES.bloodSoulPendant.lifesteal).toBe(0.02);
    expect(ACCESSORIES.bloodSoulPendant.critChance).toBe(0.05);
  });

  it('所有怪掉落表中新 6 件配饰的掉率全部严格压在 2%~3% 之间', () => {
    let found = 0;
    for (const [, def] of Object.entries(MONSTER_KINDS)) {
      for (const id of NEW_IDS) {
        if (def.drop && def.drop[id] != null) {
          found++;
          expect(def.drop[id]).toBeGreaterThanOrEqual(0.02);
          expect(def.drop[id]).toBeLessThanOrEqual(0.03);
        }
      }
    }
    expect(found).toBeGreaterThanOrEqual(5);
  });

  it('血纹镇魂坠：暴击率 +5% 直接进 playerCritRateBonus，2% 吸血在近战结算中真实回血且不破上限', async () => {
    resetCombat();
    const { world } = await import('../stores/combatStore');
    const { tickMonster } = await import('../monsters/sim');
    const baseCrit = playerCritRateBonus();
    combat.ownedAccessory.bloodSoulPendant = true;
    expect(equipAccessory('bloodSoulPendant')).toBe(true);
    expect(playerCritRateBonus()).toBeCloseTo(baseCrit + 0.05, 8);
    expect(liveStats().critChance).toBe(0.05);
    expect(liveStats().lifesteal).toBe(0.02);

    expect(accessoryLifestealHeal(200, 50, 100, 0.02)).toBe(4);
    expect(accessoryLifestealHeal(200, 98, 100, 0.02)).toBe(2);
    expect(accessoryLifestealHeal(200, 100, 100, 0.02)).toBe(0);

    combat.hp = liveStats().maxHp - 60;
    const m = {
      id: 8881, kind: 'crow', x: 0, y: 0, z: 0, homeX: 0, homeZ: 0, yaw: 0,
      hp: 2000, maxHp: 2000, hpMax: 2000, dead: false, fade: 0, respawn: 0, cd: 99,
      hitLock: 0, burnLock: 0, hurt: 0, wander: 0, wx: 0, wz: 0, noRespawn: true, hold: false,
      zone: { x0: -5, x1: 5, z0: -5, z1: 5 },
    };
    const mkObj = () => ({ visible: true, position: { set() {}, copy() {} }, scale: { setScalar() {}, set() {} }, quaternion: { slerp() {}, copy() {} } });
    const refs = {
      group: { current: mkObj() }, body: { current: null },
      bar: { current: { ...mkObj(), scale: { set() {} } } }, fill: { current: null },
    };
    world.x = m.x + 0.5; world.z = m.z + 0.5; world.yaw = Math.PI;
    world.move = 'stab'; world.swing = 0.2; world.striking = true;
    world.lock = false; world.cast = false;
    const hpBefore = combat.hp;
    for (let i = 0; i < 4; i++) {
      m.hitLock = 0;
      tickMonster(m, refs, { dt: 0.016, dtRaw: 0.016, camera: null, frame: i + 1 });
    }
    expect(combat.hp).toBeGreaterThan(hpBefore);
    expect(combat.hp).toBeLessThanOrEqual(liveStats().maxHp);
    expect(combat.hp - hpBefore).toBeLessThanOrEqual(Math.ceil(liveStats().maxHp * 0.2));
  });

  it('4 件指定配饰各有专属隐蔽宝箱：箱体不插墙不插柴堆/断柱、在宽阔石台内部、贴夹角、真实热点赢提示、BFS 步行可达', async () => {
    expect(ACCESSORY_CHESTS).toHaveLength(4);
    expect(HIDDEN_CHESTS).toHaveLength(14); // 老 14 隐箱完全未动
    const expectedMapPrefix = { nightTwinBell: 'ch5-', guardCopperPendant: 'ch6-', wardenIronSeal: 'ch7-', bloodSoulPendant: 'ch8-' };

    for (const c of ACCESSORY_CHESTS) {
      expect(c.accessory).toBe(ACCESSORY_CHEST_BY_ID[c.id].accessory);
      expect(c.mapId.startsWith(expectedMapPrefix[c.accessory]), `${c.id} 须在对应章节地图`).toBe(true);

      const reg = await import('../maps/registry');
      const ch1 = await import('../story/chapter1');
      reg.setMapId(c.mapId);
      ch1.chapter.where = c.mapId;

      const mod = await MAPS[c.mapId].load();
      const map = mod.default || mod;
      const lay = await import(`../maps/${c.mapId}/layout.js`);
      const H = await import(`../maps/${c.mapId}/heightfield.js`);
      const { boxes, circles, decoBoxes, decoCircles } = await staticCollidersFor(c.mapId, map);
      const HALF = map.HALF;

      expect(Math.abs(c.x)).toBeLessThan(HALF - 4);
      expect(Math.abs(c.z)).toBeLessThan(HALF - 4);
      // 箱子中心玩家可站（不落在碰撞里）
      expect(map.resolvePlayerObstacles(c.x, c.z).hit).toBe(false);
      // 箱身半宽 0.36m：离碰撞 OBB/圆及装饰柴堆/断柱视觉模型表面均 ≥0.46m，绝不插模/骑柱
      let surf = 1e9;
      for (const b of [...boxes, ...decoBoxes]) surf = Math.min(surf, distToOBB(c.x, c.z, b));
      for (const k of [...circles, ...decoCircles]) surf = Math.min(surf, Math.hypot(c.x - k.x, c.z - k.z) - k.r);
      expect(surf, `${c.id} 箱体须离墙/道具/岩石 ≥0.46m`).toBeGreaterThanOrEqual(0.46);

      // 必须在可行走平台内部，不是栈道/桥沿悬崖边：ch8 要求离血水边 ≥1.2m，其余 ≥0.6m
      const minEdgeIn = c.mapId === 'ch8-bloodsea' ? 1.2 : 0.6;
      expect(-H.edgeOver(c.x, c.z), `${c.id} 须在平台内部而非外沿`).toBeGreaterThanOrEqual(minEdgeIn);
      // 地面平坦不悬空不插斜坡
      const h0 = map.terrainHeight(c.x, c.z);
      expect(Number.isFinite(h0)).toBe(true);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        expect(Math.abs(map.terrainHeight(c.x + Math.cos(a) * 0.4, c.z + Math.sin(a) * 0.4) - h0)).toBeLessThanOrEqual(0.09);
      }

      // 隐蔽夹角特征：附近有墙/石/断柱形成夹角遮挡（2.2m 内有贴脸遮挡，或 3.4m 内至少 2 个方向有岩壁/断柱环绕，不摆光场正中）
      const coverAt = (rad) => {
        let n = 0;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const px = c.x + Math.cos(a) * rad, pz = c.z + Math.sin(a) * rad;
          let inB = false;
          for (const b of [...boxes, ...decoBoxes]) if (distToOBB(px, pz, b) < 0) { inB = true; break; }
          if (!inB) for (const k of circles) if (Math.hypot(px - k.x, pz - k.z) < k.r) { inB = true; break; }
          if (inB) n++;
        }
        return n;
      };
      const cover22 = coverAt(2.2), cover34 = coverAt(3.4);
      expect(cover22 >= 1 || cover34 >= 2, `${c.id} 须在墙/石/断柱环绕的隐蔽凹角（cover22=${cover22}, cover34=${cover34}）`).toBe(true);

      // 真实热点竞争测试：至少 6 个方向站在 1.35~2.0m 处（玩家无碰撞、视线无墙遮挡）pickHotspot 返回本宝箱
      const sp = ch1.spots();
      expect(sp.some((s) => s.id === c.id)).toBe(true);
      let promptWins = 0;
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        for (const sr of [1.35, 1.7, 2.0]) {
          const sx = c.x + Math.cos(a) * sr, sz = c.z + Math.sin(a) * sr;
          if (map.resolvePlayerObstacles(sx, sz).hit) continue;
          let blocked = false;
          for (const b of boxes) if (segHitsOBB(sx, sz, c.x, c.z, b)) { blocked = true; break; }
          if (!blocked) for (const k of circles) if (distSeg(k.x, k.z, sx, sz, c.x, c.z) < k.r + 0.05) { blocked = true; break; }
          if (blocked) continue;
          if (pickHotspot(sp, sx, sz)?.id === c.id) { promptWins++; break; }
        }
      }
      expect(promptWins, `${c.id} 须至少 6 个站位方向弹本箱提示`).toBeGreaterThanOrEqual(6);

      // 门牌/落点/老隐箱距离
      const links = LINKS[c.mapId] || { leave: [], land: {} };
      for (const g of links.leave || []) expect(Math.hypot(g.x - c.x, g.z - c.z)).toBeGreaterThan(6);
      for (const l of Object.values(links.land || {})) expect(Math.hypot(l.x - c.x, l.z - c.z)).toBeGreaterThan(4.5);
      for (const oc of HIDDEN_CHESTS.filter((x) => x.mapId === c.mapId)) {
        expect(Math.hypot(oc.x - c.x, oc.z - c.z)).toBeGreaterThan(7);
      }
      // 偏离主路
      const segs = mainSegsFor(c.mapId, lay);
      let dm = 1e9;
      for (const [ax, az, bx, bz] of segs) dm = Math.min(dm, distSeg(c.x, c.z, ax, az, bx, bz));
      expect(dm, `${c.id} 须偏离主路`).toBeGreaterThanOrEqual(c.minRoad);

      // BFS（1.0m 格，从所有 land 落点 + 地图 SPAWN 播种，允许至少一侧正交格可走的斜步模拟窄桥通过）
      const step = 1.0, span = HALF - 4, N = Math.floor(2 * span / step) + 1;
      const wg = new Int8Array(N * N);
      for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
        wg[iz * N + ix] = map.resolvePlayerObstacles(ix * step - span, iz * step - span).hit ? 0 : 1;
      }
      const seen = new Uint8Array(N * N), q = [];
      for (const l of [...Object.values(links.land || {}), { x: lay.SPAWN[0], z: lay.SPAWN[1] }]) {
        const lx = Math.round((l.x + span) / step), lz = Math.round((l.z + span) / step);
        let seeded = false;
        for (let rad = 0; rad < 20 && !seeded; rad++) {
          for (let dz = -rad; dz <= rad && !seeded; dz++) for (let dx = -rad; dx <= rad && !seeded; dx++) {
            const nx = lx + dx, nz = lz + dz;
            if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
            const k = nz * N + nx;
            if (wg[k] && !seen[k]) { seen[k] = 1; q.push(k); seeded = true; }
          }
        }
      }
      for (let h = 0; h < q.length; h++) {
        const k = q[h], ix = k % N, iz = Math.floor(k / N);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const nx = ix + dx, nz = iz + dz;
          if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
          const nk = nz * N + nx;
          if (!wg[nk] || seen[nk]) continue;
          if (dx && dz) {
            const s1 = (iz * N) + (ix + dx), s2 = ((iz + dz) * N) + ix;
            if (!wg[s1] && !wg[s2]) continue; // 两邻格皆墙才是真穿墙角，不许过
          }
          seen[nk] = 1; q.push(nk);
        }
      }
      let reachNear = 0;
      for (let iz = Math.max(0, Math.floor((c.z - 2.2 + span) / step)); iz <= Math.min(N - 1, Math.ceil((c.z + 2.2 + span) / step)); iz++) {
        for (let ix = Math.max(0, Math.floor((c.x - 2.2 + span) / step)); ix <= Math.min(N - 1, Math.ceil((c.x + 2.2 + span) / step)); ix++) {
          if (!seen[iz * N + ix]) continue;
          const d = Math.hypot(ix * step - span - c.x, iz * step - span - c.z);
          if (d >= 1.0 && d <= 2.15) reachNear++;
        }
      }
      expect(reachNear, `${c.id} 须从落点/出生点步行可达箱边`).toBeGreaterThanOrEqual(3);
    }
  }, 60000);

  it('真实 spots()/interact() 链路：进图里程碑不抢发，4 个专属宝箱各自开出指定配饰并写 picked、不重复发、空槽自动穿戴', async () => {
    const reg = await import('../maps/registry');
    const ch1 = await import('../story/chapter1');

    // 哪怕把所有主线里程碑 flag 全部拉满并调到对应地图，里程碑也只发松纹与听风，绝不抢发 4 件宝箱专属配饰
    resetCombat();
    const fullStoryFlags = {
      metQing: true, songNorth: true, askHeard: true, askCost: true, askDown: true,
      CH05_market_closed: true, ch6PassedGate: true, ch7Entered: true, ch8: { CH08_bloodsea_boss_defeated: true },
    };
    syncProgressAccessories({ ...fullStoryFlags, where: 'ch8-bloodsea' });
    for (const id of CHEST_IDS) {
      expect(combat.ownedAccessory[id], `${id} 不应被主线里程碑白送`).not.toBe(true);
    }

    // 4 个宝箱各自走真实 spots()/interact() 链路
    for (const c of ACCESSORY_CHESTS) {
      resetCombat();
      ch1.chapter.picked = {};
      reg.setMapId(c.mapId);
      ch1.chapter.where = c.mapId;
      // 切到对应地图后再跑一次同步，也不应直接发放该宝箱配饰
      syncProgressAccessories({ ...fullStoryFlags, where: c.mapId });
      expect(combat.ownedAccessory[c.accessory]).not.toBe(true);

      const spot = ch1.spots().find((s) => s.id === c.id);
      expect(spot, `${c.id} 未在 spots()`).toBeTruthy();
      expect(spot.label).toBe(c.label);

      expect(combat.accessory).toBeTruthy(); // 里程碑给的两件基础配饰已自动佩戴（槽非空）
      ch1.interact(c.id);
      expect(ch1.chapter.picked[c.flag]).toBe(true);
      expect(combat.ownedAccessory[c.accessory]).toBe(true);
      expect(combat.accessory).not.toBe(c.accessory); // 槽里已有配饰时开箱只入包，不顶掉当前佩戴
      // 卸下当前佩戴（空槽）后再开另一只箱：空槽自动戴上新开的配饰
      ch1.chapter.picked[c.flag] = false;
      delete combat.ownedAccessory[c.accessory];
      ch1.spots(); // 触发刷新
      combat.accessory = '';
      ch1.interact(c.id);
      expect(combat.accessory).toBe(c.accessory); // 空槽自动戴上
      expect(ch1.spots().some((s) => s.id === c.id)).toBe(false);

      // 再交互一次：已开过箱不再重复发配饰（只提示已空）
      const toastBefore = combat.toast;
      ch1.interact(c.id);
      expect(combat.toast).toContain('已经空了');
      expect(combat.toast).not.toBe(toastBefore);
    }
  });

  it('主线里程碑保底松纹/听风自动升级，玩家手动换过则绝不顶掉；4 件宝箱配饰由开箱补齐共 6 件', async () => {
    resetCombat();
    const base = liveStats();
    expect(syncProgressAccessories({ metQing: true })).toEqual(['pineAmulet']);
    expect(combat.accessory).toBe('pineAmulet');

    expect(syncProgressAccessories({ metQing: true, askHeard: true })).toEqual(['windIronToken']);
    expect(combat.accessory).toBe('windIronToken'); // 系统自动升级成更强的一件
    expect(liveStats().atk).toBe(base.atk + ACCESSORIES.windIronToken.atk);

    // 玩家手动换回松纹（自主搭配），后续里程碑只入包不顶掉
    expect(equipAccessory('pineAmulet')).toBe(true);
    expect(MILESTONE_ACCESSORY_RULES.map((r) => r.id).sort()).toEqual(['pineAmulet', 'windIronToken']);
    expect(syncProgressAccessories({ metQing: true, askHeard: true, CH05_market_closed: true })).toEqual([]);
    expect(combat.accessory).toBe('pineAmulet');
  });

  it('怪物掉落与拾取（2% 掉表掷中后 3.2m 吸附拾取、空槽自动穿戴、已拥有不再掉重复）', async () => {
    await clean();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    rollDrops({ pineAmulet: 0.03 }, 0, 0);
    expect(loot.some((it) => it.id === 'pineAmulet')).toBe(true);
    tryPickup(-3.1, 0);
    expect(combat.ownedAccessory.pineAmulet).toBe(true);
    expect(combat.accessory).toBe('pineAmulet');
    expect(loot.some((it) => it.id === 'pineAmulet')).toBe(false);

    loot.length = 0;
    rollDrops({ pineAmulet: 1 }, 0, 0);
    expect(loot.some((it) => it.id === 'pineAmulet')).toBe(false);
  });
});
