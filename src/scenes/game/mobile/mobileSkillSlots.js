import {
  HEAVY_MP,
  POTIONS,
  POTION_ORDER,
  WHIRL_CD,
  WHIRL_MP,
  WULAI_CD,
  WULAI_MP,
  combat,
} from '../stores/combatStore';
import { SKILL_ICON_NAMES, itemIconName } from '../ui/gameIcons';
import { INNER_BUFF_SKILLS, INNER_BUFF_BY_ID } from '../skills/buff/buffSkillDefs';
import { ETERU_SKILL_DEFS } from '../skills/eteru/eteruSkillDefs';
import { getEteruCd } from '../skills/eteru/eteruSkillRuntime';
import { getInnerBuffCd, getInnerBuffActive } from '../skills/buff/buffSkillRuntime';
import { physicalUnlockStatus, innerUnlockStatus, eteruUnlockStatus } from '../skills/skillUnlocks';

/**
 * 手机右下自定义操控坞配置：上方 2 个药品快捷键 + 下方 4 个可指定/拖拽技能格（1–4）。
 * 纯逻辑模块（SSR 安全），供 MobileSkillDock 渲染与单元测试共用。
 */

export const MOBILE_SKILL_POOL = [
  { id: 'attack', group: 'move', groupLabel: '外功招式', name: '普攻', icon: SKILL_ICON_NAMES.attack || 'skAttack', color: '#f3e6c8', mp: 0, maxCd: 0 },
  { id: 'heavy', group: 'move', groupLabel: '外功招式', name: '崩击', icon: SKILL_ICON_NAMES.skill || 'skHeavy', color: '#ffd58a', mp: HEAVY_MP, maxCd: 0 },
  { id: 'whirl', group: 'move', groupLabel: '外功招式', name: '回旋斩', icon: SKILL_ICON_NAMES.whirl || 'skWhirl', color: '#bfe9ff', mp: WHIRL_MP, maxCd: WHIRL_CD },
  { id: 'wulai', group: 'move', groupLabel: '外功招式', name: '武来', icon: SKILL_ICON_NAMES.wulai || 'skWulai', color: '#ffcf70', mp: WULAI_MP, maxCd: WULAI_CD },
  ...INNER_BUFF_SKILLS.map((d) => ({
    id: d.id, group: 'inner', groupLabel: '内功增益', name: d.name, icon: d.icon, color: d.color, mp: d.mp, maxCd: d.cd, def: d,
  })),
  ...ETERU_SKILL_DEFS.map((d) => ({
    id: `eteru:${d.key}`, group: 'eteru', groupLabel: '术法', name: d.name, icon: d.icon, color: d.color, mp: d.mp, maxCd: d.cd, eteruKey: d.key,
  })),
];

export const MOBILE_SKILL_BY_POOL_ID = Object.fromEntries(MOBILE_SKILL_POOL.map((m) => [m.id, m]));

/** 普攻独立固定在右下大圆钮；手机 8 个可配置技能槽全部同屏保留（1–4 内圈贴普攻、5–8 外圈紧随），默认 1–3 外功、4 术法、5–8 内功。 */
export const DEFAULT_MOBILE_SLOTS = Object.freeze([
  'heavy', 'whirl', 'wulai', 'eteru:1',
  'ironBody', 'springRenew', 'qiFlow', 'sharpEdge',
]);
export const DEFAULT_MOBILE_POTS = Object.freeze(['hp', 'mp']);

const SLOT_STORAGE = 'wulai.mobile-skill-slots.v1';
const POT_STORAGE = 'wulai.mobile-potion-slots.v1';

let memorySlots = null;
let memoryPots = null;
let slotsSource;
let potsSource;

function safeStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function isValidPoolId(id) {
  return typeof id === 'string' && !!MOBILE_SKILL_BY_POOL_ID[id];
}

export function getMobileSkillSlots() {
  const st = safeStorage();
  if (memorySlots && slotsSource === st) return [...memorySlots];
  let loaded = null;
  if (st) {
    try {
      const raw = JSON.parse(st.getItem(SLOT_STORAGE) || 'null');
      if (Array.isArray(raw) && (raw.length === 4 || raw.length === 8)) {
        // 兼容旧 4 格配置：前 4 格保留合法值，后 4 格补默认
        loaded = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i < raw.length && isValidPoolId(raw[i]) ? raw[i] : DEFAULT_MOBILE_SLOTS[i]));
      }
    } catch { /* 存储异常回默认 */ }
  }
  memorySlots = loaded || [...DEFAULT_MOBILE_SLOTS];
  slotsSource = st;
  return [...memorySlots];
}

function saveMobileSkillSlots(next) {
  memorySlots = [...next];
  const st = safeStorage();
  slotsSource = st;
  if (st) {
    try { st.setItem(SLOT_STORAGE, JSON.stringify(next)); } catch { /* 内存生效 */ }
  }
}

export function setMobileSkillSlot(index, poolId) {
  if (index < 0 || index >= 8 || !isValidPoolId(poolId)) return { ok: false };
  const cur = getMobileSkillSlots();
  cur[index] = poolId;
  saveMobileSkillSlots(cur);
  return { ok: true, slots: cur };
}

export function swapMobileSkillSlots(a, b) {
  if (a < 0 || a >= 8 || b < 0 || b >= 8 || a === b) return { ok: false, slots: getMobileSkillSlots() };
  const cur = getMobileSkillSlots();
  const tmp = cur[a];
  cur[a] = cur[b];
  cur[b] = tmp;
  saveMobileSkillSlots(cur);
  return { ok: true, slots: cur };
}

export function resetMobileSkillSlots() {
  memorySlots = [...DEFAULT_MOBILE_SLOTS];
  const st = safeStorage();
  slotsSource = st;
  if (st) {
    try { st.removeItem(SLOT_STORAGE); } catch { /* 忽略 */ }
  }
  return getMobileSkillSlots();
}

/** 纯函数：把 poolId 放到目标格 index；若它已在另一格，则与那一格互换（不丢已有配置）。 */
export function computeAssignedSlots(current, targetIndex, poolId) {
  const cur = [...current];
  const existing = cur.indexOf(poolId);
  if (existing === targetIndex) return cur;
  if (existing !== -1) cur[existing] = cur[targetIndex];
  cur[targetIndex] = poolId;
  return cur;
}

/** 菜单里指定「放到技能 1～8 哪一格」。 */
export function assignSkillToSlot(index, poolId) {
  if (index < 0 || index >= 8 || !isValidPoolId(poolId)) return { ok: false };
  const next = computeAssignedSlots(getMobileSkillSlots(), index, poolId);
  saveMobileSkillSlots(next);
  return { ok: true, slots: next };
}

/** 菜单里指定「放到药瓶 1（左）/ 药瓶 2（右）」，若已在另一药瓶槽则两槽互换。 */
export function assignPotionToSlot(index, potId) {
  if (index < 0 || index > 1 || !POTIONS[potId]) return { ok: false };
  const cur = getMobilePotionSlots();
  const existing = cur.indexOf(potId);
  if (existing !== index) {
    if (existing !== -1) cur[existing] = cur[index];
    cur[index] = potId;
  }
  memoryPots = cur;
  const st = safeStorage();
  potsSource = st;
  if (st) {
    try { st.setItem(POT_STORAGE, JSON.stringify(cur)); } catch { /* 忽略 */ }
  }
  return { ok: true, pots: [...cur] };
}

/* ---------------- 两个药品槽 ---------------- */

export function getMobilePotionSlots() {
  const st = safeStorage();
  if (memoryPots && potsSource === st) return [...memoryPots];
  let loaded = null;
  if (st) {
    try {
      const raw = JSON.parse(st.getItem(POT_STORAGE) || 'null');
      if (Array.isArray(raw) && raw.length === 2) {
        loaded = raw.map((id, i) => (POTIONS[id] ? id : DEFAULT_MOBILE_POTS[i]));
      }
    } catch { /* 存储异常回默认 */ }
  }
  memoryPots = loaded || [...DEFAULT_MOBILE_POTS];
  potsSource = st;
  return [...memoryPots];
}

export function setMobilePotionSlot(index, potId) {
  if (index < 0 || index > 1 || !POTIONS[potId]) return { ok: false };
  const cur = getMobilePotionSlots();
  cur[index] = potId;
  memoryPots = cur;
  const st = safeStorage();
  potsSource = st;
  if (st) {
    try { st.setItem(POT_STORAGE, JSON.stringify(cur)); } catch { /* 忽略 */ }
  }
  return { ok: true, pots: cur };
}

export function resetMobilePotionSlots() {
  memoryPots = [...DEFAULT_MOBILE_POTS];
  const st = safeStorage();
  potsSource = st;
  if (st) {
    try { st.removeItem(POT_STORAGE); } catch { /* 忽略 */ }
  }
  return getMobilePotionSlots();
}

/* ---------------- 运行时状态快照（首次渲染同步读取，SSR 可测冷却扇形） ---------------- */

export function getSkillEntryRuntime(poolId, mpNow = combat.mp, extra = {}) {
  const meta = MOBILE_SKILL_BY_POOL_ID[poolId] || MOBILE_SKILL_BY_POOL_ID.attack;
  let cd = 0, maxCd = meta.maxCd || 0, active = 0, locked = false;
  if (meta.group === 'move') {
    if (meta.id === 'whirl') { cd = combat.whirlCd || 0; locked = !physicalUnlockStatus('whirl').ok; }
    if (meta.id === 'heavy') { locked = !physicalUnlockStatus('heavy').ok; }
    if (meta.id === 'wulai') { cd = combat.wulaiCd || 0; locked = !!extra.wulaiLocked; }
  } else if (meta.group === 'inner') {
    cd = getInnerBuffCd(meta.id);
    maxCd = meta.maxCd || 1;
    active = getInnerBuffActive(meta.id);
    locked = !innerUnlockStatus(meta.id).ok;
  } else if (meta.group === 'eteru') {
    cd = getEteruCd(meta.eteruKey);
    locked = !eteruUnlockStatus(meta.eteruKey).ok;
  }
  const lowMp = meta.mp > 0 && mpNow < meta.mp;
  const cdFrac = cd > 0 && maxCd > 0 ? Math.min(1, cd / maxCd) : 0;
  return { meta, cd: Math.max(0, cd), maxCd, active: Math.max(0, active), cdFrac, lowMp, locked };
}

export function readMobileDockSnapshot(slots, potSlots, extra = {}) {
  const s = slots || getMobileSkillSlots();
  const p = potSlots || getMobilePotionSlots();
  return {
    mp: combat.mp,
    dead: combat.dead,
    slots: s.map((id) => getSkillEntryRuntime(id, combat.mp, extra)),
    pots: p.map((id) => ({
      potId: id,
      name: POTIONS[id]?.name || '恢复药',
      kind: POTIONS[id]?.kind || 'hp',
      icon: itemIconName('potion', id),
      count: combat.pots[id] || 0,
    })),
  };
}

/** 拖拽松手落点判定（纯函数）：按坐标找落在哪个格子矩形内。 */
export function findSlotIndexAtPoint(x, y, rects) {
  for (let i = 0; i < (rects || []).length; i++) {
    const r = rects[i];
    if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return i;
  }
  return -1;
}

/**
 * 手机战斗区布局几何（纯函数，可单测）—— 8 个技能键同屏保留、双平行弧贴普攻：
 * - 右下：独立大普攻圆钮；
 * - 技能 1～4 内圈（半径 R1）从左下绕到普攻正上方，紧挨大普攻（与普攻圆边间隙约 8–10px，拇指最顺手的主槽位）；
 * - 技能 5～8 外圈（半径 R2，径向差 ≥ btn+10）平行排在内圈正外方，编号 1–4 与 5–8 方向一一对应，8 键无需翻页同屏常驻；
 *   由反向三角不等式，内外圈任意圆心距 ≥ |R2−R1| ≥ btn+10，跨圈圆钮绝不重叠；
 * - 跳跃与「闪」在左侧外圈旁上下竖排；两个药瓶在上方并排，名称标签不压任何按钮；
 * - 按钮圆角配合 CSS clip-path: circle(50%)，触摸命中区严格为圆，外接方框角落不会产生误触。
 */
export function computeMobileDockLayout(compact = false) {
  const W = compact ? 330 : 348;
  const H = compact ? 320 : 340;
  const atkSize = compact ? 108 : 114;
  const rInset = 8;
  const bInset = 8;
  const atkCx = W - atkSize / 2 - rInset;
  const atkCy = H - atkSize / 2 - bInset;
  const btnSize = compact ? 40 : 42;
  const R1 = compact ? 82 : 88;
  const R2 = compact ? 132 : 140;
  const degs1 = [192, 158, 124, 90];
  const degs2 = [176, 153, 130, 107];

  const make = (cx, cy, size) => ({
    left: +(cx - size / 2).toFixed(2),
    top: +(cy - size / 2).toFixed(2),
    size,
    cx: +cx.toFixed(2),
    cy: +cy.toFixed(2),
  });
  const posAt = (R, deg) => {
    const rad = (deg * Math.PI) / 180;
    return make(atkCx + R * Math.cos(rad), atkCy - R * Math.sin(rad), btnSize);
  };
  const orbit = [...degs1.map((d) => posAt(R1, d)), ...degs2.map((d) => posAt(R2, d))];

  const potSize = compact ? 34 : 36;
  const topOuterMin = Math.min(...orbit.slice(4).map((p) => p.top));
  const potTop = +(topOuterMin - 18 - potSize).toFixed(2);
  const potGroupCx = (orbit[5].cx + orbit[6].cx) / 2 - 10;
  const halfGap = potSize / 2 + 6;

  const jumpSize = compact ? 36 : 38;
  const bsSize = compact ? 38 : 40;
  const jGap = compact ? 8 : 10;
  const jumpLeft = +(orbit[4].left - jGap - jumpSize).toFixed(2);
  const jumpTop = +(orbit[4].cy - jumpSize / 2).toFixed(2);
  const bsTop = +(jumpTop - 8 - bsSize).toFixed(2);

  return {
    container: { width: W, height: H },
    attack: make(atkCx, atkCy, atkSize),
    jump: make(jumpLeft + jumpSize / 2, jumpTop + jumpSize / 2, jumpSize),
    backstep: make(jumpLeft + jumpSize / 2, bsTop + bsSize / 2, bsSize),
    orbit,
    pots: [
      make(potGroupCx - halfGap, potTop + potSize / 2, potSize),
      make(potGroupCx + halfGap, potTop + potSize / 2, potSize),
    ],
  };
}

export { POTION_ORDER };

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === SLOT_STORAGE) slotsSource = undefined;
    if (!e.key || e.key === POT_STORAGE) potsSource = undefined;
  });
}
