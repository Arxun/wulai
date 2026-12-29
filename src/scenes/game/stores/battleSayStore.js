/**
 * 非阻塞「战斗喊话」窄字幕状态机（纯 JS 可单测，无音频、不拦截点击、不占正式对话框）。
 *
 * 与剧情 playLines 的区别：
 * - playLines 弹底部 Dock 正式对话（带立绘/选项，玩家点按推进）；本模块只在屏幕底部安全走廊叠一行角色喊话，
 *   不打断移动、出招和镜头，到时自动消隐。
 * - 对话（story.talkId / CG）与系统菜单暂停期间：已显示的喊话冻结剩余秒数不往下扣，对话时隐藏让出底部 Dock；
 *   恢复后从剩余秒数继续播，不会像定时器轮询方案那样一恢复就跳句。
 * - 暂停/对话期间新推进来的喊话直接丢弃（战斗提醒只在该当下有效，绝不攒到聊完天再补一句过时的「快躲开」）。
 */

export const BATTLE_SAY_LIMITS = Object.freeze({
  maxQueue: 3,
  minDuration: 1.2,
  maxDuration: 8,
  dedupeWindowMs: 4500,
});

let seq = 0;
const recentShown = new Map(); // idKey -> 上次成为 current 的时间戳(ms)

export const battleSayState = {
  rev: 0,
  current: null, // { id, idKey, speaker, text, priority, duration, remaining }
  queue: [],
  hidden: false,
  blocked: false,
};

function nowMsDefault() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

export function defaultSayDuration(text) {
  const len = String(text || '').trim().length;
  return Math.max(1.8, Math.min(5.2, 1.4 + len * 0.13));
}

function bumpRev() {
  battleSayState.rev += 1;
}

/**
 * 推入一条战斗喊话。
 * priority：1 普通（默认），2 紧急机制提示（可抢占当前普通句），3 特级。
 * 同 idKey（默认 speaker+text，或显式 opts.key）在 4.5 秒内去重，不刷屏。
 */
export function pushBattleSay(opts = {}) {
  const text = String(opts.text ?? '').trim();
  if (!text) return false;
  const speaker = String(opts.speaker ?? '').trim();
  const priority = Math.max(1, Math.min(3, Math.round(Number(opts.priority) || 1)));
  const rawDur = Number(opts.duration);
  const duration = rawDur > 0
    ? Math.max(BATTLE_SAY_LIMITS.minDuration, Math.min(BATTLE_SAY_LIMITS.maxDuration, rawDur))
    : defaultSayDuration(text);
  const idKey = opts.key ? String(opts.key) : `${speaker}|${text}`;
  const now = Number.isFinite(opts.nowMs) ? opts.nowMs : nowMsDefault();
  const s = battleSayState;

  // 清理过期去重记录，防 Map 长期膨胀
  for (const [k, ts] of recentShown) {
    if (now - ts > BATTLE_SAY_LIMITS.dedupeWindowMs * 4) recentShown.delete(k);
  }

  // 对话 / 菜单 / CG 暂停中：默认丢弃喊话，绝不攒到事后播过时提醒。
  // 调用方若已用实时状态确认当前非对话（opts.blocked === false），可覆盖 50ms 轮询缓存，防对话刚关瞬间吞掉开场第一句。
  const isBlocked = typeof opts.blocked === 'boolean' ? opts.blocked : s.blocked;
  if (isBlocked) return false;

  if (s.current && s.current.idKey === idKey) {
    // 正在播同一句：只续满时长，不重开 DOM 节点
    s.current.remaining = Math.max(s.current.remaining, duration);
    return true;
  }
  if (s.queue.some((q) => q.idKey === idKey)) return false;
  const lastTs = recentShown.get(idKey);
  if (lastTs != null && now - lastTs < BATTLE_SAY_LIMITS.dedupeWindowMs) return false;

  const item = { id: ++seq, idKey, speaker, text, priority, duration, remaining: duration };

  if (!s.current) {
    s.current = item;
  } else if (item.priority > s.current.priority) {
    // 高优抢占低优：当前低优句直接作废（过时不候），队列里更低优的旧句也一并清掉，避免急报播完翻旧账
    s.queue = s.queue.filter((q) => q.priority >= item.priority);
    s.current = item;
  } else {
    if (s.queue.length >= BATTLE_SAY_LIMITS.maxQueue) return false;
    s.queue.push(item);
  }
  recentShown.set(idKey, now);
  bumpRev();
  return true;
}

/** 便捷函数式入口（与 battleSay(speaker, text, opts) 调用直觉一致） */
export function battleSay(speaker, text, opts = {}) {
  return pushBattleSay({ ...opts, speaker, text });
}

/**
 * 推进喊话计时。paused 时整表冻结（含队列）；dialogueOpen / cutsceneActive 时额外隐藏 DOM。
 */
export function tickBattleSay(dt, { dialogueOpen = false, paused = false, cutsceneActive = false } = {}) {
  const s = battleSayState;
  const nextBlocked = Boolean(dialogueOpen || paused || cutsceneActive);
  const nextHidden = Boolean(dialogueOpen || cutsceneActive);
  const visChanged = s.blocked !== nextBlocked || s.hidden !== nextHidden;
  s.blocked = nextBlocked;
  s.hidden = nextHidden;
  if (visChanged) bumpRev();
  if (nextBlocked) return s.current; // 剩余秒数原样保留，恢复后不跳句

  const step = Math.max(0, Number(dt) || 0);
  if (!s.current) {
    if (s.queue.length) {
      s.current = s.queue.shift();
      bumpRev();
    }
    return s.current;
  }
  s.current.remaining -= step;
  if (s.current.remaining <= 1e-6) {
    s.current = s.queue.length ? s.queue.shift() : null;
    bumpRev();
  }
  return s.current;
}

export function clearBattleSay() {
  const s = battleSayState;
  const had = Boolean(s.current || s.queue.length || s.hidden || s.blocked);
  s.current = null;
  s.queue = [];
  s.hidden = false;
  s.blocked = false;
  recentShown.clear();
  if (had) bumpRev();
  else bumpRev(); // 确保测试与订阅者总能观察到一次版本递增复位
}

export function battleSayView() {
  const s = battleSayState;
  return {
    rev: s.rev,
    hidden: s.hidden,
    current: s.current
      ? { id: s.current.id, speaker: s.current.speaker, text: s.current.text, priority: s.current.priority, remaining: s.current.remaining, duration: s.current.duration }
      : null,
    queueLength: s.queue.length,
  };
}
