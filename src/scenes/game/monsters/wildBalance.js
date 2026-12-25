import { MONSTER_KINDS } from './kinds';
import { terrainHeight as defaultTerrainHeight } from '../maps/ground';
import { LINKS } from '../maps/links';

/**
 * 野外小怪密度、均匀分布与自动刷新均衡器（集中式，不改 kinds.js / sim.js / 各地图 spawns.js）。
 *
 * 用户拍板规则：
 * - Boss 不刷新（就那一只），只有普通小怪才自动刷新；小怪死后固定间隔区间内自动刷新。
 * - 各张有怪物的地图，小怪在原有活动区域内分布更均匀、数量更密（补点填补空隙，不挪剧情怪与 Boss）。
 *
 * 严格保护（绝不当作小怪刷新/克隆，也不移动其位置）：
 * - spec.boss 或 spec.noRespawn（包含血海魔主、残碑血魔、阈主、镇隙雷相、雷钉部件、Boss 召唤阴潮等）；
 * - m.bossAi / m.boss（带专属 Boss AI 的怪）；
 * - kind === 'guest' 或 m.hold 或 m.guarded（剧情保护角色与守卫）；
 * - spec.xp <= 0（无经验的战斗部件/召唤物）。
 */

export const SMALL_MOB_RESPAWN_RANGE = [18, 26]; // 普通小怪死后 18～26 秒自动刷新（秒）
export const MIN_MOB_SPACING = 3.8; // 补位小怪与原有点位的理想最小间距（米）
export const SAFE_POINT_DIST = 9.5; // 距出生点/传送落点的最小安全距离（米）
export const BOSS_PROTECT_DIST = 11; // 距 Boss/剧情保护怪的最小距离（米）
const MAX_SMALL_MOBS_PER_MAP = 34; // 单图普通小怪上限，兼顾密度与帧率

/** 严格判断是否为「可自动刷新、可加密的普通小怪」。 */
export function isCommonSmallMob(m, kinds = MONSTER_KINDS) {
  if (!m || !m.kind) return false;
  const spec = kinds[m.kind];
  if (!spec) return false;
  if (spec.boss || spec.noRespawn) return false;
  if (m.bossAi || m.boss === true) return false;
  if (m.kind === 'guest' || m.hold || m.guarded) return false;
  if (!(spec.xp > 0)) return false;
  return true;
}

/** 需要避开的 Boss / 剧情保护 / 特殊点位怪（不拿它们当模板，也不贴在它们附近刷小怪）。 */
function isProtectedOrBoss(m, kinds = MONSTER_KINDS) {
  if (!m) return true;
  if (isCommonSmallMob(m, kinds)) return false;
  return true;
}

/** 计算某张图普通小怪的目标总数（用于补点加密）。 */
export function targetSmallMobCount(normalCount) {
  if (normalCount <= 0) return 0;
  const raw = normalCount < 6 ? Math.max(8, normalCount * 2) : Math.round(normalCount * 1.8);
  return Math.min(MAX_SMALL_MOBS_PER_MAP, raw);
}

/** 小范围伪随机工具（支持测试注入固定种子）。 */
export function createSeededRng(seed = 20261224) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function safeTerrainY(map, x, z) {
  try {
    return map?.terrainHeight ? map.terrainHeight(x, z) : defaultTerrainHeight(x, z);
  } catch {
    try { return defaultTerrainHeight(x, z); } catch { return 0; }
  }
}

/** 采集该图的安全禁区坐标（出生点 + 地图出入口 leave/land 落点）。 */
function collectSafePoints(mapId, map) {
  const pts = [];
  if (Array.isArray(map?.SPAWN)) pts.push([map.SPAWN[0], map.SPAWN[1]]);
  else if (Array.isArray(map?.spawn)) pts.push([map.spawn[0], map.spawn[1]]);
  const link = LINKS[mapId];
  if (link) {
    for (const l of link.leave || []) if (typeof l.x === 'number') pts.push([l.x, l.z]);
    for (const key of Object.keys(link.land || {})) {
      const p = link.land[key];
      if (p && typeof p.x === 'number') pts.push([p.x, p.z]);
    }
  }
  return pts;
}

/** 碰撞推挤检查：返回 true 表示该点不在墙/石/树里。 */
function isClearOfObstacles(map, x, z) {
  if (typeof map?.resolvePlayerObstacles !== 'function') return true;
  try {
    const r = map.resolvePlayerObstacles(x, z, { ignoreSu7: true });
    if (!r || typeof r.x !== 'number' || typeof r.z !== 'number') return true;
    if (r.hit) return false;
    return Math.hypot(r.x - x, r.z - z) <= 0.08;
  } catch {
    return true;
  }
}

/** 地形坡度检查：四邻 1m 高差不能过大（防止刷在陡崖壁/半空）。 */
function isWalkableSlope(map, x, z) {
  const h0 = safeTerrainY(map, x, z);
  const d1 = Math.abs(safeTerrainY(map, x + 1, z) - h0);
  const d2 = Math.abs(safeTerrainY(map, x - 1, z) - h0);
  const d3 = Math.abs(safeTerrainY(map, x, z + 1) - h0);
  const d4 = Math.abs(safeTerrainY(map, x, z - 1) - h0);
  return Math.max(d1, d2, d3, d4) < 1.3;
}

/**
 * 对 map.buildMonsters() 返回的原始怪表做均衡：
 * - 原对象引用全部保留（不破坏各 spawns.js 的缓存与剧情引用），不往原数组 push；
 * - 普通小怪开启 noRespawn=false；Boss / 剧情保护怪原样不动；
 * - 在原普通小怪的分布范围内用「最大空隙优先」蓝噪声补点，把大空隙填上小怪。
 */
export function balanceMonsterPack(raw, mapId, map, opts = {}) {
  const list = Array.isArray(raw) ? raw : [];
  const out = [...list];
  if (!list.length) return out;

  const kinds = opts.kinds || MONSTER_KINDS;
  const rng = opts.rng || Math.random;

  const commons = [];
  const protectedOnes = [];
  let maxId = 10000;
  for (const m of list) {
    if (typeof m.id === 'number' && m.id > maxId) maxId = m.id;
    if (isCommonSmallMob(m, kinds)) {
      m.noRespawn = false; // 幂等：普通小怪开启自动刷新
      commons.push(m);
    } else {
      if (m.kind !== 'guest') {
        // 非普通小怪：确保标记为不自动刷（Boss 自身本就 noRespawn=true，这里不强改剧情手控值）
        if (m.boss || m.bossAi || kinds[m.kind]?.boss) m.noRespawn = true;
      }
      protectedOnes.push(m);
    }
  }

  // Boss / 特殊怪仍然留在保护列表用于避让距离计算
  for (const m of list) {
    if (isProtectedOrBoss(m, kinds) && !protectedOnes.includes(m)) protectedOnes.push(m);
  }

  if (!commons.length) return out;

  const target = opts.targetCount != null ? opts.targetCount : targetSmallMobCount(commons.length);
  const need = Math.max(0, Math.min(MAX_SMALL_MOBS_PER_MAP, target) - commons.length);
  if (need === 0) return out;

  // 活动范围：原普通小怪的包围盒 + 少量边距（不跑出原怪群栖息地）
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const m of commons) {
    if (m.x < minX) minX = m.x;
    if (m.x > maxX) maxX = m.x;
    if (m.z < minZ) minZ = m.z;
    if (m.z > maxZ) maxZ = m.z;
  }
  const margin = opts.margin ?? 5;
  // HALF 才是地图坐标半宽；BORDER_OUT 是边界外圈参数（如不见村 HALF=48 而 BORDER_OUT=16），不能拿它限制坐标
  const halfLimit = Math.max(8, (map?.HALF ?? 60) - 3);
  const x0 = Math.max(-halfLimit, minX - margin), x1 = Math.min(halfLimit, maxX + margin);
  const z0 = Math.max(-halfLimit, minZ - margin), z1 = Math.min(halfLimit, maxZ + margin);

  const safePoints = collectSafePoints(mapId, map);
  const occupied = list.map((m) => ({ x: m.x, z: m.z }));
  const added = [];
  const minSpacing = opts.minSpacing ?? MIN_MOB_SPACING;

  for (let i = 0; i < need; i++) {
    // 选一个原普通小怪的 kind（保持原地图怪种配比）
    const kind = commons[Math.floor(rng() * commons.length)]?.kind || commons[0].kind;
    let best = null;
    let bestScore = -1;
    let fallbackBest = null;
    let fallbackScore = -1;

    for (let round = 0; round < 6; round++) {
      const samples = 24;
      for (let s = 0; s < samples; s++) {
        // 70% 围绕随机已有普通小怪附近撒（保证连成片），30% 在整体 bbox 内均匀撒
        let cx, cz;
        if (rng() < 0.7 && occupied.length) {
          const anchor = occupied[Math.floor(rng() * occupied.length)];
          const ang = rng() * Math.PI * 2;
          const r = 3.5 + rng() * 9;
          cx = anchor.x + Math.cos(ang) * r;
          cz = anchor.z + Math.sin(ang) * r;
        } else {
          cx = x0 + rng() * Math.max(1, x1 - x0);
          cz = z0 + rng() * Math.max(1, z1 - z0);
        }
        if (cx < x0 || cx > x1 || cz < z0 || cz > z1) continue;
        if (Math.abs(cx) > halfLimit || Math.abs(cz) > halfLimit) continue;

        // 与最近普通小怪的间距（用于均匀性打分）
        let nearD = Infinity;
        for (const p of occupied) {
          const d = Math.hypot(p.x - cx, p.z - cz);
          if (d < nearD) nearD = d;
        }
        if (nearD < 2.7) continue; // 硬底线：至少不叠罗汉

        // 避让 Boss / 剧情保护怪
        let nearBoss = true;
        for (const p of protectedOnes) {
          if (Math.hypot(p.x - cx, p.z - cz) < BOSS_PROTECT_DIST) { nearBoss = false; break; }
        }
        if (!nearBoss) continue;

        // 避让出生点/传送落点
        let nearSpawn = false;
        for (const [sx, sz] of safePoints) {
          if (Math.hypot(sx - cx, sz - cz) < SAFE_POINT_DIST) { nearSpawn = true; break; }
        }
        if (nearSpawn) continue;

        if (!isClearOfObstacles(map, cx, cz)) continue;
        if (!isWalkableSlope(map, cx, cz)) continue;

        // 高度不能与原怪群差太多（防止刷到头顶房顶或悬崖下）。注意原怪初始 m.y 可能是 0 占位，用实时 terrainHeight 为准
        let nearestD = Infinity;
        let nearestRef = null;
        for (const m of commons) {
          const d = Math.hypot(m.x - cx, m.z - cz);
          if (d < nearestD) { nearestD = d; nearestRef = m; }
        }
        const y = safeTerrainY(map, cx, cz);
        if (nearestRef && Math.abs(y - safeTerrainY(map, nearestRef.x, nearestRef.z)) > 3.2) continue;

        // 评分：间距越接近理想区间且不过近越高，鼓励填补大空隙
        const score = Math.min(nearD, 8) - (nearD > 9 ? (nearD - 9) * 0.6 : 0) + rng() * 0.05;
        if (score > fallbackScore) {
          fallbackScore = score;
          fallbackBest = { x: cx, z: cz, y };
        }
        if (nearD >= minSpacing && score > bestScore) {
          bestScore = score;
          best = { x: cx, z: cz, y };
        }
      }
      if (best) break;
    }
    if (!best) best = fallbackBest; // 窄巷/密林区兜底：用满足 2.7m 底线且最远离邻怪的合法点

    if (!best) continue; // 实在找不到安全点就不硬塞，保证绝不刷进墙/怪堆

    occupied.push({ x: best.x, z: best.z });
    maxId += 1;
    while (out.some((m) => m.id === maxId)) maxId += 1;
    const spec = kinds[kind] || {};
    added.push({
      id: maxId,
      kind,
      x: best.x,
      y: best.y,
      z: best.z,
      homeX: best.x,
      homeZ: best.z,
      yaw: rng() * Math.PI * 2,
      hp: spec.hp,
      dead: false,
      fade: 0,
      respawn: 0,
      cd: spec.cd ?? 0.6,
      hitLock: 0,
      burnLock: 0,
      hurt: 0,
      wander: 0,
      wx: 0,
      wz: 0,
      noRespawn: false,
      hold: false,
      zone: { x0: best.x - 9, x1: best.x + 9, z0: best.z - 9, z1: best.z + 9 },
      __wildAdded: true,
    });
  }

  return [...out, ...added];
}

/** 创建每只怪的刷新追踪状态容器（在 Monsters useMemo 或 useRef 中保存）。 */
export function createWildRespawnState() {
  return new Map();
}

/**
 * 在 sim.js 的 tickMonster 执行【之后】每帧调用（仅非暂停非剧情对白时）：
 * - 普通小怪刚死：把 m.respawn 统一覆盖为 SMALL_MOB_RESPAWN_RANGE（18~26s）区间秒数（不依赖 sim 的 16~30s 或后期的 35~70s）；
 * - 自然倒计时归零被 sim 复活时：把位置拉回它自己的驻守点 homeX/homeZ（防止 sim 用全局 zone 随机撒到远处）；
 * - Boss / Boss 部件 / Boss 召唤物 / 剧情怪：完全不碰它们的 noRespawn，永不自动刷新。
 */
export function guardWildRespawns(pack, dtRaw, stateMap, opts = {}) {
  const kinds = opts.kinds || MONSTER_KINDS;
  if (!pack || !stateMap) return;
  const step = Math.min(dtRaw || 0.016, 0.25);
  for (const m of pack) {
    if (!isCommonSmallMob(m, kinds)) continue;
    m.noRespawn = false;
    let st = stateMap.get(m.id);
    if (!st) {
      st = { wasDead: !!m.dead, lastRespawn: m.respawn || 0 };
      stateMap.set(m.id, st);
      // 若进图/挂载时本来就是死怪（读档等），给它一个小间隔重新计时
      if (m.dead) {
        m.respawn = pickRespawnDelay(opts.rng);
        st.lastRespawn = m.respawn;
      }
      continue;
    }
    if (m.dead && !st.wasDead) {
      // 本帧刚死亡（sim 刚写过 m.respawn = bossRespawnDelay(spec)，在这里覆盖为小怪专属刷新间隔）
      st.wasDead = true;
      m.respawn = pickRespawnDelay(opts.rng);
      st.lastRespawn = m.respawn;
    } else if (!m.dead && st.wasDead) {
      // 本帧刚复活
      st.wasDead = false;
      if (st.lastRespawn <= step + 0.5) {
        // 自然倒计时归零复活（而非 rallyGuestMites 等剧情提前拉起）→ 回到自己的驻守点
        m.x = m.homeX;
        m.z = m.homeZ;
        m.y = opts.terrainY ? opts.terrainY(m.x, m.z) : safeTerrainY(opts.map, m.x, m.z);
      }
      st.lastRespawn = m.respawn || 0;
    } else if (m.dead) {
      st.lastRespawn = m.respawn;
    }
  }
}

function pickRespawnDelay(rng = Math.random) {
  const [lo, hi] = SMALL_MOB_RESPAWN_RANGE;
  return lo + rng() * (hi - lo);
}
