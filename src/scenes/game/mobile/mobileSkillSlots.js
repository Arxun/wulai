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

/** 普攻独立固定在右下大圆钮；手机一共 8 个可配置技能槽（分两页：1–4 与 5–8），默认第 1 页外功+剑气、第 2 页四内功。 */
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

/** 菜单里指定「放到技能 1～4 哪一格」。 */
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
 * 手机战斗区布局几何（纯函数，可单测）：
 * - 右下角：独立大普攻圆钮（92px，与原版一致）；
 * - 技能格 1～4：以大普攻为圆心，从「左侧偏下（1）」沿弧线绕到「上侧（4）」依次分布；
 * - 跳跃圆钮：在技能格 1 的左侧，独立保留；
 * - 两个嗑药圆钮：并排放在技能格 3、4 弧段的「再上方」。
 */
export function computeMobileDockLayout(compact = false) {
  const W = compact ? 312 : 346;
  const H = compact ? 446 : 468;
  const atkSize = compact ? 112 : 130; // 更大号独立大普攻圆钮，固定右下
  const atkCx = W - atkSize / 2;
  const atkCy = H - atkSize / 2;
  const btnSize = compact ? 44 : 48;
  const R = compact ? 113 : 123; // 收紧环绕半径，5 个钮更贴近大普攻
  const degs = [192, 165, 138, 110, 82]; // 均匀 27° 弧线：1 左下起 → 4 上方 → 第 5 切换键在弧顶最高处

  const orbit = degs.map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const cx = atkCx + R * Math.cos(rad);
    const cy = atkCy - R * Math.sin(rad);
    return { left: +(cx - btnSize / 2).toFixed(2), top: +(cy - btnSize / 2).toFixed(2), size: btnSize, cx: +cx.toFixed(2), cy: +cy.toFixed(2) };
  });

  const jumpSize = compact ? 38 : 40;
  const jumpCx = orbit[0].cx - (compact ? 50 : 54);

  const potSize = compact ? 38 : 40;
  const pGap = potSize + 12;
  const swTop = orbit[4].top;
  const potCy = swTop - 12 - 14 - potSize / 2;
  const potGroupCx = orbit[4].cx - 4;

  return {
    container: { width: W, height: H },
    attack: { left: +(W - atkSize).toFixed(2), top: +(H - atkSize).toFixed(2), size: atkSize },
    jump: { left: +(jumpCx - jumpSize / 2).toFixed(2), top: +(orbit[0].cy - jumpSize / 2).toFixed(2), size: jumpSize },
    orbit,
    switchPos: orbit[4],
    pots: [
      { left: +(potGroupCx - pGap / 2 - potSize / 2).toFixed(2), top: +(potCy - potSize / 2).toFixed(2), size: potSize },
      { left: +(potGroupCx + pGap / 2 - potSize / 2).toFixed(2), top: +(potCy - potSize / 2).toFixed(2), size: potSize },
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
