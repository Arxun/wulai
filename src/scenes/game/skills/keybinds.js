import { ULT_SKILL_NAME } from '../../../config/lore';

/**
 * 技能/战斗键位绑定（额外键 + 常驻默认键）。
 *
 * 设计约定：
 * - J/K/E/R/Q 是常驻默认键，永远触发 普攻/崩击/回旋斩/武来/喝药，不能被解绑或改走——老玩家肌肉记忆不会坏，
 *   手机端 emitMobilePress('KeyJ'...) 也直接发常驻码、不经键盘重映射。
 * - 每个技能可再加若干「额外键」（鼠标左/右键、其它字母或符号键），存在 localStorage。
 * - 键盘事件经 normalizeKeyCode 把额外键转成常驻码；鼠标点击也走同一张表。
 */

const STORAGE_KEY = 'wulai.skill-extra-keys.v1';

export const REMAPPABLE_SKILLS = [
  { id: 'attack', label: '普攻', canonical: 'KeyJ' },
  { id: 'heavy', label: '崩击', canonical: 'KeyK' },
  { id: 'whirl', label: '回旋斩', canonical: 'KeyE' },
  { id: 'wulai', label: ULT_SKILL_NAME, canonical: 'KeyR' },
  { id: 'potion', label: '喝药', canonical: 'KeyQ' },
];

export const DEFAULT_EXTRA_KEYS = Object.freeze({
  attack: Object.freeze(['MouseLeft']),
  heavy: Object.freeze(['MouseRight']),
  whirl: Object.freeze([]),
  wulai: Object.freeze([]),
  potion: Object.freeze([]),
});

const FIXED_CODES = new Set(REMAPPABLE_SKILLS.map((s) => s.canonical));
const RESERVED_NAMES = {
  KeyW: '前进（W）', KeyA: '左移（A）', KeyS: '后退（S）', KeyD: '右移（D）',
  ArrowUp: '方向键上', ArrowDown: '方向键下', ArrowLeft: '方向键左', ArrowRight: '方向键右',
  Space: '跳跃（空格）', Enter: '交互/推进对话（回车）', Escape: '关闭菜单（Esc）',
  ShiftLeft: '奔跑/漂移（Shift）', ShiftRight: '奔跑/漂移（Shift）',
  ControlLeft: '氮气（Ctrl）', ControlRight: '氮气（Ctrl）',
  KeyF: '交互/推进对话（F）', KeyX: '快捷蓝药（X）', KeyL: '闪（瞬移闪避）', KeyV: '召唤载具（V）', Tab: '切换焦点（Tab）',
};

let memoryExtras = null;
let extrasSource;
let eteruSource;
let innerSource;

function copyExtras(m) {
  return {
    attack: [...m.attack],
    heavy: [...m.heavy],
    whirl: [...m.whirl],
    wulai: [...m.wulai],
    potion: [...m.potion],
  };
}

function defaultsCopy() {
  return {
    attack: [...DEFAULT_EXTRA_KEYS.attack],
    heavy: [...DEFAULT_EXTRA_KEYS.heavy],
    whirl: [...DEFAULT_EXTRA_KEYS.whirl],
    wulai: [...DEFAULT_EXTRA_KEYS.wulai],
    potion: [...DEFAULT_EXTRA_KEYS.potion],
  };
}

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function sanitize(raw) {
  const out = defaultsCopy();
  if (!raw || typeof raw !== 'object') return out;
  for (const s of REMAPPABLE_SKILLS) {
    if (!Array.isArray(raw[s.id])) continue;
    const clean = [];
    for (const code of raw[s.id]) {
      if (typeof code !== 'string' || FIXED_CODES.has(code) || RESERVED_NAMES[code]) continue;
      if (code.length > 24) continue;
      if (!clean.includes(code)) clean.push(code);
    }
    // 鼠标键允许自定义增减（例如玩家只想用键盘打普攻，可以去掉 MouseLeft）。
    out[s.id] = clean.slice(0, 5);
  }
  // 跨技能去重（持久化数据被手改过时不让一个键触发两个招）。
  const seen = new Set();
  for (const s of REMAPPABLE_SKILLS) {
    out[s.id] = out[s.id].filter((c) => {
      if (seen.has(c)) return false;
      seen.add(c);
      return true;
    });
  }
  return out;
}

export function getExtraKeys() {
  const st = storage();
  // 内存缓存优先（存储对象引用未变才命中：兼容测试替换 globalThis.localStorage 隔离）；
  // 返回浅拷贝副本，防 bindExtraKey 等调用方原地 push 改坏缓存。命中时零 localStorage IO 与 JSON.parse
  if (memoryExtras && extrasSource === st) return copyExtras(memoryExtras);
  let next;
  if (st) {
    try {
      const raw = st.getItem(STORAGE_KEY);
      next = raw ? sanitize(JSON.parse(raw)) : defaultsCopy();
    } catch {
      next = defaultsCopy();
    }
  } else {
    next = sanitize(memoryExtras || DEFAULT_EXTRA_KEYS);
  }
  memoryExtras = next;
  extrasSource = st;
  return copyExtras(next);
}

function saveExtras(next) {
  memoryExtras = next;
  const st = storage();
  extrasSource = st;
  if (st) {
    try {
      st.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 本地存储满/禁用时留在内存里，当前会话仍生效。
    }
  }
}

/** 当前所有额外绑定键的集合（键盘监听用来决定是否拦截 preventDefault）。 */
export function isExtraActionKey(code) {
  const extras = getExtraKeys();
  for (const s of REMAPPABLE_SKILLS) if (extras[s.id].includes(code)) return true;
  return false;
}

/**
 * 键盘/鼠标原始 code → 游戏内部动作码（常驻码原样返回，手机虚拟键不受影响）。
 */
export function normalizeKeyCode(code) {
  if (FIXED_CODES.has(code)) return code;
  const extras = getExtraKeys();
  for (const s of REMAPPABLE_SKILLS) {
    if (extras[s.id].includes(code)) return s.canonical;
  }
  return code;
}

/**
 * 给某技能绑定一个额外键。若被其他技能占用则从对方移走（返回 movedFrom 标签）。
 */
export function bindExtraKey(skillId, code) {
  const target = REMAPPABLE_SKILLS.find((s) => s.id === skillId);
  if (!target) return { ok: false, reason: '未知技能' };
  if (typeof code !== 'string' || !code) return { ok: false, reason: '无效按键' };
  if (FIXED_CODES.has(code)) {
    const owner = REMAPPABLE_SKILLS.find((s) => s.canonical === code);
    return { ok: false, reason: `${formatKeyLabel(code)} 已是「${owner?.label}」常驻默认键，直接可用` };
  }
  if (RESERVED_NAMES[code]) {
    return { ok: false, reason: `${RESERVED_NAMES[code]}为保留操作键，不能绑到技能` };
  }
  if (/^(Alt|Meta|Control|Shift|OS)/.test(code) || code === 'CapsLock' || code === 'ContextMenu') {
    return { ok: false, reason: '修饰键不能单独绑定技能' };
  }
  const extras = getExtraKeys();
  let movedFrom = '';
  for (const s of REMAPPABLE_SKILLS) {
    if (extras[s.id].includes(code)) {
      extras[s.id] = extras[s.id].filter((c) => c !== code);
      if (s.id !== skillId) movedFrom = s.label;
    }
  }
  if (extras[skillId].length >= 5) {
    return { ok: false, reason: '单个技能最多绑 5 个额外键' };
  }
  extras[skillId].push(code);
  saveExtras(extras);
  return { ok: true, movedFrom };
}

export function unbindExtraKey(skillId, code) {
  if (FIXED_CODES.has(code)) return false;
  const extras = getExtraKeys();
  const before = extras[skillId]?.length || 0;
  extras[skillId] = (extras[skillId] || []).filter((c) => c !== code);
  if (extras[skillId].length === before) return false;
  saveExtras(extras);
  return true;
}

export function resetExtraKeys() {
  saveExtras(defaultsCopy());
}

export function formatKeyLabel(code) {
  if (code === 'MouseLeft') return '鼠标左键';
  if (code === 'MouseRight') return '鼠标右键';
  if (code === 'MouseMiddle') return '鼠标中键';
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (code === 'Space') return '空格';
  if (code === 'Minus') return '-';
  if (code === 'Equal') return '=';
  if (code === 'Comma') return ',';
  if (code === 'Period') return '.';
  if (code === 'Slash') return '/';
  return code;
}

/** 给技能页展示某技能当前全部生效键：常驻键在前，额外键在后。 */
export function bindingsForSkill(skillId) {
  const skill = REMAPPABLE_SKILLS.find((s) => s.id === skillId);
  if (!skill) return { fixed: '', extras: [] };
  return { fixed: skill.canonical, extras: getExtraKeys()[skillId] || [] };
}

/* ---------------- Eteru 术法 1–6 释放键（默认 1–6 数字键，可改键） ---------------- */

const ETERU_KEY_STORAGE = 'wulai.eteru-skill-keys.v1';
const ETERU_DEFAULT_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];
const ETERU_RESERVED = new Set([
  ...Object.keys(RESERVED_NAMES),
  ...FIXED_CODES,
  'KeyF', 'KeyV', 'KeyQ',
]);

let memoryEteruKeys = null;

function getEteruStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function getEteruKeyCodes() {
  const st = getEteruStorage();
  if (memoryEteruKeys && eteruSource === st) return [...memoryEteruKeys];
  let loaded = null;
  if (st) {
    try {
      const raw = JSON.parse(st.getItem(ETERU_KEY_STORAGE) || 'null');
      if (Array.isArray(raw) && (raw.length === 6 || raw.length === 5 || raw.length === 8)) {
        // 兼容旧术法键存档：映射到前 6 个槽位，缺省补默认
        loaded = [0, 1, 2, 3, 4, 5].map((i) => (typeof raw[i] === 'string' && raw[i] ? raw[i] : ETERU_DEFAULT_CODES[i]));
      }
    } catch { /* 存储读取异常回默认 */ }
  }
  memoryEteruKeys = loaded || [...ETERU_DEFAULT_CODES];
  eteruSource = st;
  return [...memoryEteruKeys];
}

/** 设置第 index（0..5）个术法的释放键；若与其他术法键冲突则交换位置，保证 6 个键互不相同。 */
export function setEteruKeyCode(index, code) {
  if (index < 0 || index >= 6) return { ok: false, reason: '未知术法槽' };
  if (typeof code !== 'string' || !code) return { ok: false, reason: '无效按键' };
  if (ETERU_RESERVED.has(code)) {
    return { ok: false, reason: `${formatKeyLabel(code)}是移动/常驻技能保留键，不能绑给术法` };
  }
  if (/^(Alt|Meta|Control|Shift|OS)/.test(code) || code === 'Tab' || code === 'CapsLock') {
    return { ok: false, reason: '修饰键与 Tab 不能单独绑定术法' };
  }
  const innerCodes = getInnerBuffKeyCodes();
  const innerIdx = innerCodes.indexOf(code);
  if (innerIdx !== -1) {
    return { ok: false, reason: `该键已绑定内功「${INNER_BUFF_NAMES[innerIdx] || '内功'}」，请先在武功页改开` };
  }
  const cur = getEteruKeyCodes();
  const prevCode = cur[index];
  const clash = cur.indexOf(code);
  if (clash !== -1 && clash !== index) cur[clash] = prevCode; // 交换两个术法键，不丢键位
  cur[index] = code;
  memoryEteruKeys = cur;
  const st = getEteruStorage();
  eteruSource = st;
  if (st) {
    try {
      st.setItem(ETERU_KEY_STORAGE, JSON.stringify(cur));
    } catch {
      // 存不进本地也先在内存生效
    }
  }
  return { ok: true };
}

export function resetEteruKeyCodes() {
  memoryEteruKeys = [...ETERU_DEFAULT_CODES];
  const st = getEteruStorage();
  eteruSource = st;
  if (st) {
    try {
      st.removeItem(ETERU_KEY_STORAGE);
    } catch {
      // 忽略
    }
  }
}

/* ---------------- 武功·内功增益 4 技能释放键（默认 T / G / B / C，可改键） ---------------- */

const INNER_KEY_STORAGE = 'wulai.inner-buff-keys.v1';
const INNER_DEFAULT_CODES = ['KeyT', 'KeyG', 'KeyB', 'KeyC'];
const INNER_BUFF_NAMES = ['金刚护体', '回春诀', '聚气诀', '锐金诀'];

let memoryInnerKeys = null;

function readInnerFromStorage() {
  const st = getEteruStorage();
  if (!st) return null;
  try {
    const raw = JSON.parse(st.getItem(INNER_KEY_STORAGE) || 'null');
    if (Array.isArray(raw) && raw.length === 4) {
      return raw.map((c, i) => (typeof c === 'string' && c ? c : INNER_DEFAULT_CODES[i]));
    }
  } catch {
    // 走内存缓存
  }
  return null;
}

export function getInnerBuffKeyCodes() {
  const st = getEteruStorage();
  if (memoryInnerKeys && innerSource === st) return [...memoryInnerKeys];
  const fromStore = readInnerFromStorage();
  memoryInnerKeys = fromStore || [...INNER_DEFAULT_CODES];
  innerSource = st;
  return [...memoryInnerKeys];
}

/** 给第 index（0..3）个内功改释放键：与内功之间冲突自动交换；禁止占用常驻/移动/术法已绑定键。 */
export function setInnerBuffKeyCode(index, code) {
  if (index < 0 || index >= 4) return { ok: false, reason: '未知内功槽位' };
  if (typeof code !== 'string' || !code) return { ok: false, reason: '无效按键' };
  if (ETERU_RESERVED.has(code)) {
    return { ok: false, reason: `${formatKeyLabel(code)}是移动/常驻招式保留键，不能绑给内功` };
  }
  if (/^(Alt|Meta|Control|Shift|OS)/.test(code) || code === 'Tab' || code === 'CapsLock') {
    return { ok: false, reason: '修饰键与 Tab 不能单独绑定内功' };
  }
  const eteruIdx = getEteruKeyCodes().indexOf(code);
  if (eteruIdx !== -1) {
    return { ok: false, reason: `该键已绑定术法「${formatKeyLabel(code)} 号术法槽」，请先在术法页改开` };
  }
  const cur = getInnerBuffKeyCodes();
  const prevCode = cur[index];
  const clash = cur.indexOf(code);
  if (clash !== -1 && clash !== index) cur[clash] = prevCode; // 内功键互换
  cur[index] = code;
  memoryInnerKeys = cur;
  const st = getEteruStorage();
  innerSource = st;
  if (st) {
    try {
      st.setItem(INNER_KEY_STORAGE, JSON.stringify(cur));
    } catch {
      // 内存已生效
    }
  }
  return { ok: true };
}

export function resetInnerBuffKeyCodes() {
  memoryInnerKeys = [...INNER_DEFAULT_CODES];
  const st = getEteruStorage();
  innerSource = st;
  if (st) {
    try {
      st.removeItem(INNER_KEY_STORAGE);
    } catch {
      // 忽略
    }
  }
}

/** 键盘 code → 当前绑定的武功内功或术法（同一键只返回一个，内功优先防止双触发）。 */
export function resolveBoundSkillCode(code) {
  const innerIdx = getInnerBuffKeyCodes().indexOf(code);
  if (innerIdx !== -1) return { kind: 'inner', index: innerIdx };
  const eteruIdx = getEteruKeyCodes().indexOf(code);
  if (eteruIdx !== -1) return { kind: 'eteru', index: eteruIdx };
  return null;
}

// 其它标签页改键或清空 localStorage 时使缓存失效（下次读取自动回源一次）；node 单测环境不注册
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === STORAGE_KEY) extrasSource = undefined;
    if (!e.key || e.key === ETERU_KEY_STORAGE) eteruSource = undefined;
    if (!e.key || e.key === INNER_KEY_STORAGE) innerSource = undefined;
  });
}

/** PC 快捷栏外功格展示的键位标签：玩家若给该外功录入过自定义键，优先显示最近录入的那个键（如把武来改成 M 就显示 M）；未自定义则显示常驻默认键。 */
export function outerHotbarKeyLabel(skillId) {
  const b = bindingsForSkill(skillId);
  const list = b.extras || [];
  // 跳过出厂默认鼠标副键（如崩击默认 MouseRight）——左上角只展示玩家自定义录入的键盘键；无键盘自定义键则显示默认主键
  const customKeyboard = [...list].reverse().find((c) => /^(Key|Digit|Numpad)/.test(c));
  return formatKeyLabel(customKeyboard || b.fixed);
}
