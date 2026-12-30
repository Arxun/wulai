import { ACCESSORIES } from '../stores/itemDefs';
import { combat, equipAccessory, grantAccessory } from '../stores/combatStore';

/**
 * 支线纪念品 → 可装备配饰的补发规则（区别于 relics.js 里的剧情信物）。
 * 同步幂等：已拥有时 grantAccessory 返回 false，不会重复发、不覆盖玩家当前已装备的非系统配饰。
 */
export const PROGRESS_ACCESSORY_RULES = [
  { id: 'zhouKnot', label: '老周盐/灯油支线（zhouDone）', when: (s) => s?.zhouDone === true },
  { id: 'asangKit', label: '阿桑补鞋支线（sideShoes=done）', when: (s) => s?.sideShoes === 'done' },
  { id: 'xiaomanSpool', label: '小满纸鸢支线（sideKite=done）', when: (s) => s?.sideKite === 'done' },
  { id: 'oldDreamLamp', label: '清和侧门点灯支线（ch6SideLampDone）', when: (s) => s?.ch6SideLampDone === true },
  { id: 'xuanyiLeaf', label: '玄一井边拾叶（ch6WellLeavesDone）', when: (s) => s?.ch6WellLeavesDone === true },
];

/**
 * 主线章节里程碑保底配饰：只做主线速通（完全跳过可选支线）也能拿到基础实战配饰（松纹护身坠、听风铁令）。
 * 注意：nightTwinBell / guardCopperPendant / wardenIronSeal / bloodSoulPendant 这 4 件刻意【不放】里程碑自动发——
 * 它们的保底出处是第 5/6/7/8 章地图隐蔽角落里的 4 个专属宝箱（ACCESSORY_CHESTS），另有 2%~3% 野怪掉落（门令因七章无野怪只靠宝箱）。
 * 若里程碑进图白送，宝箱就只能折算还魂丹，隐蔽宝箱玩法会被架空。
 */
export const MILESTONE_ACCESSORY_RULES = [
  { id: 'pineAmulet', label: '第三章进不见村主线（metQing）或走出松间（songNorth）', when: (s) => s?.metQing === true || s?.songNorth === true },
  { id: 'windIronToken', label: '第四章请山主线（askHeard/askCost/askDown 任一）', when: (s) => s?.askHeard === true || s?.askCost === true || s?.askDown === true },
];

const ALL_RULES = [...PROGRESS_ACCESSORY_RULES, ...MILESTONE_ACCESSORY_RULES];

/** 配饰综合强度分（用于系统在“玩家未手动换过”的前提下挑最好的一件穿戴） */
function scoreOf(m) {
  if (!m) return 0;
  return (m.atk || 0)
    + (m.def || 0) * 1.5
    + (m.maxHp || 0) * 0.2
    + (m.maxMp || 0) * 0.15
    + (m.healBoost || 0) * 30
    + (m.lifesteal || 0) * 160
    + (m.critChance || 0) * 90
    + (m.slowResist || 0) * 10
    + (m.fogBoost || 0) * 3;
}

function bestOwnedAccessoryId() {
  let bestId = null;
  let bestScore = -Infinity;
  for (const id of Object.keys(ACCESSORIES)) {
    if (!combat.ownedAccessory?.[id]) continue;
    const sc = scoreOf(ACCESSORIES[id]);
    if (sc > bestScore) { bestScore = sc; bestId = id; }
  }
  return bestId;
}

let _lastAutoWornId = '';

// ---- 对话期间配饰发奖 toast 暂存与结束后补播（避免被 html.talk-open 隐藏并在倒计时里烧光） ----
let _pendingToast = null;
let _pendingDelay = 0;

export function holdAccessoryToastForDialogue(text) {
  if (!text) return;
  _pendingToast = text;
  _pendingDelay = 0.35; // 对话结束后先让半拍别的收尾提示，再亮配饰 toast
}

export function clearPendingAccessoryToast() {
  _pendingToast = null;
  _pendingDelay = 0;
}

/** 由常驻 Hotspots 的 useFrame 每帧调用：canShow 为“非对话且未暂停” */
export function tickAccessoryToast(dt, canShow) {
  if (!_pendingToast) return;
  if (!canShow) return;
  _pendingDelay -= Math.min(dt || 0.016, 0.1);
  if (_pendingDelay <= 0) {
    combat.toast = _pendingToast;
    combat.toastAge = 4.8;
    _pendingToast = null;
  }
}

/**
 * 检查支线与主线里程碑进度并发放尚未拥有的配饰。返回本次新发放的配饰 id 列表。
 * 自动穿戴规则：
 * - 当前配饰槽为空 → 自动戴上当前已拥有里最强的一件（系统标记）；
 * - 当前戴的还是系统刚给的那件（玩家没手动换过）→ 若已有更强的配饰则自动升级换上；
 * - 玩家一旦手动换过 → 之后绝不顶掉玩家自己的选择。
 */
export function syncProgressAccessories(state) {
  const granted = [];
  for (const rule of ALL_RULES) {
    if (!ACCESSORIES[rule.id]) continue;
    if (combat.ownedAccessory?.[rule.id]) continue;
    if (!rule.when(state)) continue;
    if (grantAccessory(rule.id)) granted.push(rule.id);
  }
  if (!granted.length) return granted;

  const bestId = bestOwnedAccessoryId();
  let wornText = '';
  const canAutoWear = !combat.accessory || combat.accessory === _lastAutoWornId;
  if (bestId && canAutoWear && bestId !== combat.accessory) {
    if (equipAccessory(bestId)) {
      _lastAutoWornId = bestId;
      wornText = combat.accessory === bestId && granted.includes(bestId)
        ? `已为你戴上「${ACCESSORIES[bestId].name}」`
        : `已为你换上更强的「${ACCESSORIES[bestId].name}」`;
    }
  }

  const names = granted.map((id) => ACCESSORIES[id].name).join('、');
  combat.toast = wornText
    ? `获得配饰 ${names} · ${wornText}，背包配饰栏可穿戴更换`
    : `获得配饰 ${names} · 背包配饰栏可穿戴`;
  combat.toastAge = 4.4;
  return granted;
}
