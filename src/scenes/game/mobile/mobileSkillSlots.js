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

/** 普攻独立固定在右下大圆钮；手机可配置 8 个技能槽，右下环绕 4 个键位通过弧顶切换键在「1–4」与「5–8」两页间切换。默认 1–3 外功、4 术法、5–8 内功。 */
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

/** 普攻固定是右下角大圆钮，绝不放进技能 1～8 环绕槽 */
export function isSkillSlotPoolId(id) {
  return isValidPoolId(id) && id !== 'attack';
}

/** 清洗 8 个技能槽：剔掉非法值、普攻 'attack' 与重复项，依次用不冲突的默认槽补齐为 8 格 */
export function sanitizeSkillSlots(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const out = new Array(8).fill(null);
  const used = new Set();
  for (let i = 0; i < 8; i++) {
    const v = list[i];
    if (isSkillSlotPoolId(v) && !used.has(v)) { out[i] = v; used.add(v); }
  }
  const candidates = [...DEFAULT_MOBILE_SLOTS, ...MOBILE_SKILL_POOL.map((m) => m.id).filter(isSkillSlotPoolId)];
  let ci = 0;
  for (let i = 0; i < 8; i++) {
    if (out[i]) continue;
    while (ci < candidates.length && used.has(candidates[ci])) ci += 1;
    const pick = candidates[ci] || DEFAULT_MOBILE_SLOTS[i];
    out[i] = pick;
    used.add(pick);
    ci += 1;
  }
  return out;
}

export function getMobileSkillSlots() {
  const st = safeStorage();
  if (memorySlots && slotsSource === st) return [...memorySlots];
  let loaded = null;
  if (st) {
    try {
      const raw = JSON.parse(st.getItem(SLOT_STORAGE) || 'null');
      if (Array.isArray(raw) && (raw.length === 4 || raw.length === 8)) {
        // 兼容旧 4 格配置并自动清洗历史误存的 'attack'（普攻固定右下大按钮）
        loaded = sanitizeSkillSlots(raw);
        try { st.setItem(SLOT_STORAGE, JSON.stringify(loaded)); } catch { /* 内存生效 */ }
      }
    } catch { /* 存储异常回默认 */ }
  }
  memorySlots = loaded ? sanitizeSkillSlots(loaded) : [...DEFAULT_MOBILE_SLOTS];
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
  if (index < 0 || index >= 8 || !isSkillSlotPoolId(poolId)) return { ok: false, reason: poolId === 'attack' ? '普攻固定为右下角大按钮' : '无效槽位或技能' };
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
  if (!isSkillSlotPoolId(poolId)) return sanitizeSkillSlots(current);
  const cur = sanitizeSkillSlots(current);
  const existing = cur.indexOf(poolId);
  if (existing === targetIndex) return cur;
  if (existing !== -1) cur[existing] = cur[targetIndex];
  cur[targetIndex] = poolId;
  return cur;
}

/** 菜单里指定「放到技能 1～8 哪一格」。 */
export function assignSkillToSlot(index, poolId) {
  if (index < 0 || index >= 8 || !isSkillSlotPoolId(poolId)) return { ok: false, reason: poolId === 'attack' ? '普攻固定为右下角大按钮' : '无效槽位或技能' };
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
 * 手机战斗区布局几何（纯函数，可单测）—— 老版「1–4 / 5–8」切页轮盘：
 * - 环绕大普攻的 4 个技能键（orbit[0..3]）显示当前页 4 个技能，第 5 个位置 switchPos（弧顶最高处）放切换键；
 * - 左侧竖排跳跃与「闪」，切换键正上方横排 2 个药瓶（药名文字与切换键留足净空）；
 * - 总高 ≤300px 适配手机横屏矮视口，所有圆钮互不重叠、全部落在容器内。
 */
export function computeMobileDockLayout(compact = false) {
  // 专为手机横屏（物理高度常仅 360~414 CSS px）收敛尺寸：总高 ≤300px，不挡上半屏画面
  const W = compact ? 292 : 312;
  const H = compact ? 282 : 300;
  const atkSize = compact ? 100 : 108;
  const atkCx = W - atkSize / 2 - 8;
  const atkCy = H - atkSize / 2 - 8;
  const btnSize = compact ? 40 : 42;
  const swSize = compact ? 43 : 45;
  const R = compact ? 94 : 102;
  const degs = [194, 165, 136, 107, 78]; // 前 4 个是技能键，第 5 个在弧顶最高处放「1-4 / 5-8」切换键

  const make = (cx, cy, size) => ({
    left: +(cx - size / 2).toFixed(2),
    top: +(cy - size / 2).toFixed(2),
    size,
    cx: +cx.toFixed(2),
    cy: +cy.toFixed(2),
  });
  const posAt = (deg, size) => {
    const rad = (deg * Math.PI) / 180;
    return make(atkCx + R * Math.cos(rad), atkCy - R * Math.sin(rad), size);
  };
  const orbit = degs.slice(0, 4).map((d) => posAt(d, btnSize));
  const switchPos = posAt(degs[4], swSize);

  // 两个药瓶在切换键正上方横排，药名标签完整落在切换键上方 8px 净空之上，绝不叠字
  const potSize = compact ? 33 : 35;
  const potTop = +(switchPos.top - 24 - potSize).toFixed(2);
  const potGroupCx = switchPos.cx - 12;
  const halfGap = potSize / 2 + 6;

  // 跳跃与「闪」在环绕起点左侧竖排，外接方框也不与技能/切换键相交
  const jumpSize = compact ? 36 : 38;
  const bsSize = compact ? 38 : 40;
  const jumpLeft = +(orbit[0].left - 10 - jumpSize).toFixed(2);
  const jumpTop = +(orbit[0].cy - jumpSize / 2).toFixed(2);
  const bsTop = +(jumpTop - 8 - bsSize).toFixed(2);

  return {
    container: { width: W, height: H },
    attack: make(atkCx, atkCy, atkSize),
    jump: make(jumpLeft + jumpSize / 2, jumpTop + jumpSize / 2, jumpSize),
    backstep: make(jumpLeft + bsSize / 2, bsTop + bsSize / 2, bsSize),
    orbit,
    switchPos,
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
