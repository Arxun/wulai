import { combat, world, usePotion } from '../stores/combatStore';
import { story } from '../story/storyStore';
import { cutscene } from '../story/cutsceneStore';
import { vehicle } from '../vehicles/runtime';
import {
  getInnerBuffKeyCodes,
  getEteruKeyCodes,
  getExtraKeys,
  formatKeyLabel,
  bindExtraKey,
  setInnerBuffKeyCode,
  setEteruKeyCode,
} from '../skills/keybinds';
import { INNER_BUFF_SKILLS } from '../skills/buff/buffSkillDefs';
import { ETERU_SKILL_DEFS } from '../skills/eteru/eteruSkillDefs';
import { innerUnlockStatus, eteruUnlockStatus, isPoolSkillLearned } from '../skills/skillUnlocks';
import { requestEteruSkill } from '../skills/eteru/eteruSkillRuntime';
import { requestInnerBuff } from '../skills/buff/buffSkillRuntime';
import { performSkill, performWhirl, performLightAttack } from '../skills';
import { tryWulai } from '../../../lib/animation/combatMoves';
import { SKILL_ICON_NAMES } from './gameIcons';

/**
 * 底部快捷栏 11 个可自定义快捷键位（9 个技能位 + 2 个道具位）统一配置与解析：
 * - 默认键位：K / E / R / T / G / 1 / 2 / 3 / 4 / Q / X（前 9 个为技能位，后 2 个为道具位）；
 * - 对应规则（按玩家拍板）：技能槽位只显示「当前绑定在该槽位键上的已习得技能」——
 *   改槽位键或改技能键使两者一致，技能即出现在该槽；未对应上或未习得只留空槽与按键角标；
 * - 道具槽始终固定对应「快捷药 / 回蓝药」功能本身，自定义改的是触发快捷键；
 * - 渲染与按键释放共用同一个 resolveBottomSlot 解析结果，保证「看见什么图标就放出什么招」，绝不两张皮。
 */

export const BOTTOM_SLOT_STORAGE_KEY = 'wulai.bottomSlotKeys.v1';

export const BOTTOM_SLOT_DEFAULT_CODES = Object.freeze([
  'KeyK', 'KeyE', 'KeyR', 'KeyT', 'KeyG', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyQ', 'KeyX',
]);

export const BOTTOM_SLOT_DEFS = Object.freeze([
  { idx: 0, group: 'skill', label: '武功槽 1', defaultCode: 'KeyK', defaultHint: '默认崩击 K' },
  { idx: 1, group: 'skill', label: '武功槽 2', defaultCode: 'KeyE', defaultHint: '默认回旋斩 E' },
  { idx: 2, group: 'skill', label: '武功槽 3', defaultCode: 'KeyR', defaultHint: '默认武来 R' },
  { idx: 3, group: 'skill', label: '内功槽 1', defaultCode: 'KeyT', defaultHint: '默认金刚护体 T' },
  { idx: 4, group: 'skill', label: '内功槽 2', defaultCode: 'KeyG', defaultHint: '默认回春诀 G' },
  { idx: 5, group: 'skill', label: '术法槽 1', defaultCode: 'Digit1', defaultHint: '默认数字键 1' },
  { idx: 6, group: 'skill', label: '术法槽 2', defaultCode: 'Digit2', defaultHint: '默认数字键 2' },
  { idx: 7, group: 'skill', label: '术法槽 3', defaultCode: 'Digit3', defaultHint: '默认数字键 3' },
  { idx: 8, group: 'skill', label: '术法槽 4', defaultCode: 'Digit4', defaultHint: '默认数字键 4' },
  { idx: 9, group: 'potion', label: '道具槽 1（快捷药）', defaultCode: 'KeyQ', defaultHint: '默认 Q 喝快捷药' },
  { idx: 10, group: 'potion', label: '道具槽 2（回蓝药）', defaultCode: 'KeyX', defaultHint: '默认 X 喝蓝药' },
]);

// 槽位键禁止绑的键：移动/跳跃/交互/系统修饰键等，防止抢走基本操作
const SLOT_FORBIDDEN_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'Enter', 'Escape', 'Tab', 'CapsLock', 'ShiftLeft', 'ShiftRight',
  'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'KeyF',
]);

const OUTER_POOL_META = Object.freeze({
  wulai: { poolId: 'wulai', bindId: 'wulai', name: '武来', icon: SKILL_ICON_NAMES.wulai, color: '#ffcf70', fixedCode: 'KeyR' },
  whirl: { poolId: 'whirl', bindId: 'whirl', name: '回旋斩', icon: SKILL_ICON_NAMES.whirl, color: '#bfe9ff', fixedCode: 'KeyE' },
  heavy: { poolId: 'heavy', bindId: 'heavy', name: '崩击', icon: SKILL_ICON_NAMES.skill, color: '#ffd58a', fixedCode: 'KeyK' },
  attack: { poolId: 'attack', bindId: 'attack', name: '普攻', icon: SKILL_ICON_NAMES.attack, color: '#ffd58a', fixedCode: 'KeyJ' },
});

let _memSlotCodes = null;

function readStorage() {
  try {
    return typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null;
  } catch { return null; }
}

export function getBottomSlotCodes() {
  if (_memSlotCodes) return [..._memSlotCodes];
  let loaded = null;
  const st = readStorage();
  if (st) {
    try {
      const raw = JSON.parse(st.getItem(BOTTOM_SLOT_STORAGE_KEY) || 'null');
      if (Array.isArray(raw) && raw.length === 11 && raw.every((c) => typeof c === 'string' && c)) {
        loaded = raw.slice();
      }
    } catch { /* 忽略损坏本地配置 */ }
  }
  _memSlotCodes = loaded || [...BOTTOM_SLOT_DEFAULT_CODES];
  return [..._memSlotCodes];
}

export function isBottomSlotCodeValid(code) {
  if (typeof code !== 'string' || !code) return { ok: false, reason: '无效按键' };
  if (SLOT_FORBIDDEN_CODES.has(code)) return { ok: false, reason: `${formatKeyLabel(code)} 为移动/跳跃/交互常驻键，不能改给底部槽位` };
  if (/^(Alt|Meta|Control|Shift|OS)/.test(code)) return { ok: false, reason: '修饰键不能单独绑定' };
  if (code.startsWith('Mouse')) return { ok: false, reason: '请按键盘按键设置快捷栏键位' };
  return { ok: true };
}

/** 设置第 slotIdx（0..10）个槽位的快捷键；若与另一槽位键重复则交换两槽位键，保证 11 个键互不相同。 */
export function setBottomSlotCode(slotIdx, code) {
  if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= 11) return { ok: false, reason: '未知快捷槽' };
  const chk = isBottomSlotCodeValid(code);
  if (!chk.ok) return chk;
  const cur = getBottomSlotCodes();
  const prev = cur[slotIdx];
  const clash = cur.indexOf(code);
  if (clash !== -1 && clash !== slotIdx) cur[clash] = prev; // 两槽互换不丢键
  cur[slotIdx] = code;
  _memSlotCodes = cur;
  const st = readStorage();
  if (st) { try { st.setItem(BOTTOM_SLOT_STORAGE_KEY, JSON.stringify(cur)); } catch { /* 内存生效兜底 */ } }
  return { ok: true };
}

export function resetBottomSlotCodes() {
  _memSlotCodes = [...BOTTOM_SLOT_DEFAULT_CODES];
  const st = readStorage();
  if (st) { try { st.removeItem(BOTTOM_SLOT_STORAGE_KEY); } catch { /* 忽略 */ } }
}

/**
 * 按键码解析「当前应出现在槽里的已习得技能」（外功自定义 extras 优先 → 内功键 → 术法键 → 外功常驻默认键）。
 * 未习得或未绑定任何技能的键返回 null（对应槽位只显示空槽和角标）。
 */
export function resolveSkillForCode(code) {
  if (!code) return null;
  // 1) 外功自定义录入键（玩家在技能页给某武功加的键）
  const extras = getExtraKeys();
  for (const poolId of ['wulai', 'whirl', 'heavy', 'attack']) {
    if ((extras[poolId] || []).includes(code) && isPoolSkillLearned(poolId)) {
      const m = OUTER_POOL_META[poolId];
      return { type: 'outer', id: poolId, name: m.name, icon: m.icon, color: m.color, meta: m };
    }
  }
  // 2) 内功绑定键
  const innerCodes = getInnerBuffKeyCodes();
  const ii = innerCodes.indexOf(code);
  if (ii !== -1) {
    const d = INNER_BUFF_SKILLS[ii];
    if (d && innerUnlockStatus(d).ok) return { type: 'inner', d, idx: ii, name: d.name, icon: d.icon, color: d.color };
    // 该键绑在未习得内功上：不再往下误配其它类型，保持空槽
    return null;
  }
  // 3) 术法绑定键
  const eteruCodes = getEteruKeyCodes();
  const ei = eteruCodes.indexOf(code);
  if (ei !== -1) {
    const d = ETERU_SKILL_DEFS[ei];
    if (d && eteruUnlockStatus(d).ok) return { type: 'eteru', d, idx: ei, name: d.name, icon: d.icon, color: d.color };
    return null;
  }
  // 4) 外功常驻主键 K/E/R/J
  for (const poolId of ['wulai', 'whirl', 'heavy', 'attack']) {
    const m = OUTER_POOL_META[poolId];
    if (m.fixedCode === code && isPoolSkillLearned(poolId)) {
      return { type: 'outer', id: poolId, name: m.name, icon: m.icon, color: m.color, meta: m };
    }
  }
  return null;
}

/** 返回某底部槽位的完整显示描述（键角标 + 对应技能或道具信息） */
export function resolveBottomSlot(slotIdx) {
  const codes = getBottomSlotCodes();
  const code = codes[slotIdx] || BOTTOM_SLOT_DEFAULT_CODES[slotIdx];
  const keyLabel = formatKeyLabel(code);
  if (slotIdx >= 9) {
    return { idx: slotIdx, code, keyLabel, isPotion: true, potType: slotIdx === 9 ? 'quick' : 'mp', skill: null };
  }
  const skill = resolveSkillForCode(code);
  return { idx: slotIdx, code, keyLabel, isPotion: false, skill, potType: null };
}

/** 执行底部某槽位动作（与格子显示共用同一解析，显示什么就放什么） */
export function executeBottomSlot(slotIdx) {
  const r = resolveBottomSlot(slotIdx);
  if (r.isPotion) {
    if (r.potType === 'quick') { usePotion(combat.quickPot); return true; }
    const id = (combat.pots.mp || 0) > 0 ? 'mp' : 'mpBig';
    usePotion(id);
    return true;
  }
  const sk = r.skill;
  if (!sk) return false; // 空槽（无技能对应此键）：静默不动作
  if (sk.type === 'inner') { requestInnerBuff(sk.d.id); return true; }
  if (sk.type === 'eteru') { requestEteruSkill(sk.d.key); return true; }
  // 外功
  if (sk.id === 'heavy') performSkill(world);
  else if (sk.id === 'whirl') performWhirl(world);
  else if (sk.id === 'wulai') tryWulai(world);
  else if (sk.id === 'attack') performLightAttack(world);
  return true;
}

/** 面板快捷功能：把某个已习得技能的当前键改到该槽位键上（使二者对应，立即进入底部该槽） */
export function bindSkillToBottomSlot(slotIdx, skillRef) {
  const slotCode = getBottomSlotCodes()[slotIdx];
  if (slotIdx >= 9) return { ok: false, reason: '道具槽请直接用道具功能键' };
  if (!slotCode) return { ok: false, reason: '槽位键无效' };
  if (skillRef.type === 'outer') {
    const res = bindExtraKey(skillRef.id, slotCode);
    return res.ok ? { ok: true } : res;
  }
  if (skillRef.type === 'inner') {
    const d = skillRef.d;
    const idx = INNER_BUFF_SKILLS.findIndex((x) => x.id === d.id);
    if (idx < 0) return { ok: false, reason: '未知内功' };
    // 内功键若与术法键冲突被 setInnerBuffKeyCode 拒绝时，若是目标术法键可直接互换内功键与术法键
    const res = setInnerBuffKeyCode(idx, slotCode);
    return res.ok ? { ok: true } : res;
  }
  if (skillRef.type === 'eteru') {
    const idx = ETERU_SKILL_DEFS.findIndex((x) => x.key === skillRef.d.key);
    if (idx < 0) return { ok: false, reason: '未知术法' };
    const res = setEteruKeyCode(idx, slotCode);
    return res.ok ? { ok: true } : res;
  }
  return { ok: false, reason: '未知技能类型' };
}

let _handlerRefs = 0;
function onBottomBarKeyDown(e) {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (world.paused || story.talkId || story.choices || cutscene.active || vehicle.inCar || combat.dead) return;

  const codes = getBottomSlotCodes();
  const idx = codes.indexOf(e.code);
  if (idx < 0) return; // 不是自定义/槽位键：交给游戏其它键盘监听

  // 命中槽位：拦截后续监听（防 document 的 useKeyboard 与 window 的术法监听重复触发），统一由本槽解析执行
  e.preventDefault();
  if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
  executeBottomSlot(idx);
}

/** 挂载全局唯一的底部槽位快捷键监听（window capture 阶段，优先于 document 与 bubble 监听，引用计数安全卸载） */
export function installBottomBarKeyHandler() {
  if (typeof window === 'undefined') return () => {};
  if (_handlerRefs === 0) window.addEventListener('keydown', onBottomBarKeyDown, true);
  _handlerRefs += 1;
  let alive = true;
  return () => {
    if (!alive) return;
    alive = false;
    _handlerRefs = Math.max(0, _handlerRefs - 1);
    if (_handlerRefs === 0) window.removeEventListener('keydown', onBottomBarKeyDown, true);
  };
}
