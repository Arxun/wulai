import { MONSTER_KINDS } from '../monsters/kinds';

import { isWorldExtraNpcSpotId } from '../maps/worldExtraNpcData';
import { CH5_PORTRAIT_ASSETS } from '../maps/ch5NpcData';

/**
 * 鼠标点击寻路 / 自动追击决策（纯函数，零 React / 零 Three 依赖，方便单测）。
 * 约定：
 * - 只产出相机系移动输入 (ix, iy) 与出刀/交互意图，由 Player 原有移动管线执行——继承地形贴地、碰撞推出与跑步动画，绝不瞬移穿墙。
 * - 玩家按 WASD / 方向键 / 跳跃 / 闪避（ctx.keyboardActive）立即取消自动目标，把走位还给键盘。
 * - 点空白地面绝不产生移动（不移动、不乱挥刀）。
 */

export const LIGHT_CLICK_SLOP = 8; // 像素位移阈值：小于它算轻点，超过算拖拽转镜头

export function createMouseAutoState() {
  return {
    target: null, // null | { type:'monster', m } | { type:'spot', id } | { type:'loot', item } | { type:'supply', item }
    mapId: '',
    attackCd: 0,
    holdCheckT: 0,
    lastX: NaN,
    lastZ: NaN,
    stuckTime: 0,
    totalTime: 0,
  };
}

export function cancelMouseAuto(auto) {
  if (!auto) return;
  auto.target = null;
  auto.stuckTime = 0;
  auto.totalTime = 0;
  auto.holdCheckT = 0;
  auto.lastX = NaN;
}

export function startMonsterChase(auto, m, mapId) {
  if (!auto || !m) return;
  auto.target = { type: 'monster', m };
  auto.mapId = mapId || '';
  auto.attackCd = 0; // 已在攻击范围内时点下去第一帧就能出手
  auto.stuckTime = 0;
  auto.totalTime = 0;
  auto.holdCheckT = 0;
  auto.lastX = NaN;
}

export function startSpotApproach(auto, spotId, mapId) {
  if (!auto || !spotId) return;
  auto.target = { type: 'spot', id: spotId };
  auto.mapId = mapId || '';
  auto.stuckTime = 0;
  auto.totalTime = 0;
  auto.holdCheckT = 0;
  auto.lastX = NaN;
}

export function startLootApproach(auto, item, mapId) {
  if (!auto || !item) return;
  auto.target = { type: 'loot', item };
  auto.mapId = mapId || '';
  auto.stuckTime = 0;
  auto.totalTime = 0;
  auto.holdCheckT = 0;
  auto.lastX = NaN;
}

export function startSupplyApproach(auto, item, mapId) {
  if (!auto || !item) return;
  auto.target = { type: 'supply', item };
  auto.mapId = mapId || '';
  auto.stuckTime = 0;
  auto.totalTime = 0;
  auto.holdCheckT = 0;
  auto.lastX = NaN;
}

/** 世界方向 (dx,dz) 换算成 Player 帧循环使用的相机系输入 (ix,iy)，跟键盘 WASD/方向键同构。 */
export function worldDirToCameraInput(dx, dz, camYaw) {
  const len = Math.hypot(dx, dz);
  if (len < 1e-5) return { x: 0, y: 0 };
  const wx = dx / len;
  const wz = dz / len;
  const s = Math.sin(camYaw);
  const c = Math.cos(camYaw);
  // tmp.fwd = (-s, -c)，tmp.right = (c, -s)；tmp.want = fwd*iy + right*ix
  return { x: wx * c - wz * s, y: -wx * s - wz * c };
}

/** 鼠标点怪后持续追击时的出刀距离：稳妥落在普攻 range(2.55~2.6m) 内，又不过度贴进怪模型。 */
export function monsterAttackRange(m) {
  const spec = MONSTER_KINDS[m?.kind] || {};
  const scale = spec.scale || 1;
  const r = (spec.radius || 0.6) * scale;
  return Math.min(3.6, 2.2 + r * 0.5);
}

export function isMonsterAliveTarget(m, pack) {
  if (!m) return false;
  if (Array.isArray(pack) && !pack.includes(m)) return false;
  return !m.dead && !m.dissolved && m.spawned !== false && (m.hp || 0) > 0;
}

/** 射线拾取地面小物品（打怪掉落 loot、地图散落补给药），返回离射线最近命中的候选。 */
export function pickGroundPickupOnRay(ox, oy, oz, dx, dy, dz, lootList = [], supplyList = [], groundYAt = null) {
  let best = null;
  let bestLine = Infinity;
  const check = (x, y, z, radius, payload) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const vx = x - ox, vy = y - oy, vz = z - oz;
    if (dx * vx + dy * vy + dz * vz <= 0) return; // 镜头背后不拾取
    // 到射线最近点的距离
    const t = Math.max(0, vx * dx + vy * dy + vz * dz);
    const cx = ox + dx * t, cy = oy + dy * t, cz = oz + dz * t;
    const lineDist = Math.hypot(x - cx, y - cy, z - cz);
    if (lineDist <= radius && lineDist < bestLine) {
      bestLine = lineDist;
      best = { ...payload, lineDist };
    }
  };
  for (const it of lootList || []) {
    if (!it) continue;
    const gy = groundYAt ? groundYAt(it.x, it.z) : (it.y ?? 0);
    check(it.x, gy + 0.35, it.z, 0.78, { kind: 'loot', item: it });
  }
  for (const s of supplyList || []) {
    if (!s) continue;
    const gy = groundYAt ? groundYAt(s.x, s.z) : (s.y ?? 0);
    check(s.x, gy + 0.4, s.z, 0.72, { kind: 'supply', item: s });
  }
  return best;
}

/**
 * 每帧推进鼠标自动目标。
 * @returns {{
 *   cancel?: boolean, ix?: number, iy?: number, faceYaw?: number|null,
 *   attack?: boolean, interactSpotId?: string|null, toast?: string|null
 * }}
 */
export function stepMouseAuto(auto, ctx) {
  const out = { cancel: false, ix: 0, iy: 0, faceYaw: null, attack: false, interactSpotId: null, toast: null };
  if (!auto || !auto.target) return out;

  const t = auto.target;
  // 菜单打开 / 对话进行 / 死亡 / 上车 / 切图：直接取消目标，防止关菜单或过完剧情后人突然自己跑走
  if (ctx.menuOrTalkBlocked || (auto.mapId && ctx.mapId && auto.mapId !== ctx.mapId)) {
    cancelMouseAuto(auto);
    return { ...out, cancel: true };
  }
  // 键盘/摇杆主动走位、跳跃、闪避：立刻打断自动跑（灵魂手感）
  if (ctx.keyboardActive) {
    cancelMouseAuto(auto);
    return { ...out, cancel: true };
  }

  auto.attackCd = Math.max(0, (auto.attackCd || 0) - (ctx.dt || 0));

  // 攻击硬直 / 冰封 / 技能锁定：原地停住但不丢目标，硬直结束继续追
  if (ctx.hardBlocked) {
    auto.holdCheckT = 0;
    return out;
  }

  let tx = 0, tz = 0, stopDist = 1, arrive = false;

  if (t.type === 'monster') {
    if (!isMonsterAliveTarget(t.m, ctx.monsterPack)) {
      cancelMouseAuto(auto);
      return { ...out, cancel: true };
    }
    const dx = t.m.x - ctx.px, dz = t.m.z - ctx.pz;
    const dist = Math.hypot(dx, dz);
    const range = monsterAttackRange(t.m);
    const faceYaw = Math.atan2(dx, dz);
    if (dist <= range) {
      // 已在攻击圈内：站稳、面朝怪物、连续普攻
      auto.stuckTime = 0;
      auto.holdCheckT = 0;
      out.faceYaw = faceYaw;
      if (auto.attackCd <= 0 && !ctx.swingBusy) {
        out.attack = true;
        auto.attackCd = 0.26; // 连段节奏由 performLightAttack 自身派生/排队接管
      }
      return out;
    }
    tx = t.m.x; tz = t.m.z;
    stopDist = range * 0.85; // 目标停点贴近圈边，不被轻微超调反复拉扯
  } else if (t.type === 'spot') {
    const spot = ctx.findSpot ? ctx.findSpot(t.id) : null;
    if (!spot) {
      cancelMouseAuto(auto);
      return { ...out, cancel: true };
    }
    const dist = Math.hypot(spot.x - ctx.px, spot.z - ctx.pz);
    // 尊重热点自身 reach：自动走近到宝箱/NPC 跟前（通常 2.4~2.8m）面对面交互，上限 4.5m 兼容远触发点
    const reach = Math.min(Math.max(spot.reach ?? 2.4, 1.8), 4.5);
    if (dist <= reach) {
      const id = spot.id;
      cancelMouseAuto(auto);
      return { ...out, cancel: true, interactSpotId: id };
    }
    tx = spot.x; tz = spot.z;
    stopDist = reach * 0.8;
  } else if (t.type === 'loot') {
    const stillThere = (ctx.lootList || []).some((it) => it === t.item || (it?.uid != null && it.uid === t.item?.uid));
    if (!stillThere) {
      // 已走进游戏原有自动拾取半径被吸进包，任务完成
      cancelMouseAuto(auto);
      return { ...out, cancel: true };
    }
    tx = t.item.x; tz = t.item.z;
    stopDist = 1.15; // 掉落物在 1.6m（配饰 3.2m）自动吸进包
  } else if (t.type === 'supply') {
    const picked = ctx.isSupplyPicked ? ctx.isSupplyPicked(t.item) : false;
    if (picked) {
      cancelMouseAuto(auto);
      return { ...out, cancel: true };
    }
    tx = t.item.x; tz = t.item.z;
    stopDist = 1.3; // 补给药在 1.85m 自动拾取
  } else {
    cancelMouseAuto(auto);
    return { ...out, cancel: true };
  }

  const dx = tx - ctx.px, dz = tz - ctx.pz;
  const dist = Math.hypot(dx, dz);
  if (dist <= stopDist) {
    if (t.type !== 'monster') {
      // 非怪目标已在停点容差内但还没触发原拾取（极少见，如略微擦边），站定交给原拾取系统，下一帧若仍在范围外再继续靠近
      auto.holdCheckT = 0;
      return out;
    }
    return out;
  }

  const dir = worldDirToCameraInput(dx, dz, ctx.camYaw || 0);
  out.ix = dir.x;
  out.iy = dir.y;

  // 超时与卡墙保护：自动寻路不做复杂绕障，顶墙不动 1.5s 自动放弃并提示，不一直原地顶墙
  auto.totalTime += ctx.dt || 0;
  auto.holdCheckT += ctx.dt || 0;
  if (auto.totalTime > 25) {
    cancelMouseAuto(auto);
    return { ...out, cancel: true, toast: '目标太远，已停止自动前往' };
  }
  if (auto.holdCheckT >= 0.5) {
    const seg = auto.holdCheckT;
    if (Number.isFinite(auto.lastX)) {
      const moved = Math.hypot(ctx.px - auto.lastX, ctx.pz - auto.lastZ);
      if (moved < 0.22) auto.stuckTime += seg;
      else auto.stuckTime = 0;
    }
    auto.lastX = ctx.px;
    auto.lastZ = ctx.pz;
    auto.holdCheckT = 0;
    if (auto.stuckTime >= 1.5) {
      cancelMouseAuto(auto);
      return { ...out, cancel: true, toast: '前方有阻挡，自动前往已停下' };
    }
  }
  return out;
}

// ---- 光标类型判定：'talk'（对话气泡） | 'hand'（小手） ----
const CH5_NPC_SPOT_SET = new Set(Object.keys(CH5_PORTRAIT_ASSETS));

// 已逐条核对 label 为人物的主线/章节热点 ID（只放确定是人的，宝箱/草药/门牌绝不放进这里）
const TALK_SPOT_IDS = new Set([
  'wanning', 'zhou', 'xie', 'qin', 'guest',
  'yardWoman', 'yardChild', 'beanWoman', 'chairMan', 'gateSitter',
  'stoneAlley', 'stoneSlope', 'qingwu', 'threshold', 'asang', 'xiaoman',
  'envoy', 'orphanSui', 'streetCryA', 'stoneFoot',
  'ch6Luchen', 'ch6Qinghe', 'ch6Xuanyi',
  'ch6CloudQingwu', 'ch6CloudWanning', 'ch6InnerQingwu', 'ch6InnerWanning',
  'ch6OuterQingwu', 'ch6OuterWanning', 'ch6WellQingwu', 'ch6WellWanning',
  'ch6PatrolSenior', 'ch6ArchiveAttendant', 'ch6RegistryDeacon',
  'ch7Ghost', 'ch7Qingwu', 'ch7Shiliu', 'ch7Wanshu',
]);

const TALK_LABEL_RE = /(老道|道人|道长|道士|师兄|师弟|师姐|师妹|长老|执事|管事|掌柜|货郎|村民|老妇|村妇|孩童|婆婆|大娘|大妈|大婶|大叔|老汉|老翁|老丈|姑娘|少年|少女|更夫|亡魂|弟子|护卫|老板|陆沉|青芜|晚宁|晚姝|清和|玄一|谢孤鸿)/;

/** 返回热点的鼠标光标类别：'talk'（对话气泡）或 'hand'（小手）。 */
export function classifySpotCursor(spot) {
  if (!spot) return 'hand';
  if (spot.cursorKind === 'talk' || spot.cursorKind === 'hand') return spot.cursorKind;
  if (isWorldExtraNpcSpotId(spot.id) || CH5_NPC_SPOT_SET.has(spot.id) || TALK_SPOT_IDS.has(spot.id)) return 'talk';
  const label = typeof spot.label === 'string' ? spot.label : '';
  if (label && TALK_LABEL_RE.test(label)) return 'talk';
  return 'hand';
}
