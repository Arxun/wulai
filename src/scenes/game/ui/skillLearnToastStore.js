/**
 * 技能习得炫彩横幅专用状态（纯 JS，不 import 任何业务模块，零循环依赖）。
 * 与普通 combat.toast 完全分开：普通拾取/任务提示继续走原样式，习得武功时才弹这张高规格鎏金横幅。
 */

export const skillLearnState = {
  current: null, // { uid, title, skillName, tag, detail, icon, color, keyLabel, poolId, age, dur }
  queue: [],
  uidSeq: 0,
};

const listeners = new Set();
let suppressUntilMs = 0;

function emit() {
  for (const fn of listeners) fn();
}

/** 弹出一张技能习得横幅；若当前已有横幅在展示，进入队列依次播放（不互相吞掉）。 */
export function showSkillLearnToast(entry) {
  if (Date.now() < suppressUntilMs) return;
  if (!entry || !entry.skillName) return;
  const item = {
    skillName: entry.skillName,
    title: entry.title || '武 学 习 得',
    tag: entry.tag || '新武学',
    detail: entry.detail || '',
    icon: entry.icon || 'uiSkill',
    color: entry.color || '#ffd76a',
    keyLabel: entry.keyLabel || '',
    poolId: entry.poolId || '',
  };
  if (!skillLearnState.current) {
    skillLearnState.uidSeq += 1;
    skillLearnState.current = { ...item, uid: skillLearnState.uidSeq, age: 0, dur: entry.dur || 4.6 };
  } else {
    skillLearnState.queue.push(item);
  }
  emit();
}

export function dismissCurrentSkillLearn() {
  if (!skillLearnState.current && !skillLearnState.queue.length) return;
  skillLearnState.current = null;
  if (skillLearnState.queue.length) {
    const next = skillLearnState.queue.shift();
    skillLearnState.uidSeq += 1;
    skillLearnState.current = { ...next, uid: skillLearnState.uidSeq, age: 0, dur: 4.2 };
  }
  emit();
}

export function tickSkillLearnToast(dt = 0.05) {
  if (!skillLearnState.current) return;
  skillLearnState.current.age += dt;
  if (skillLearnState.current.age >= skillLearnState.current.dur) {
    dismissCurrentSkillLearn();
  } else {
    emit();
  }
}

/**
 * 读档/恢复期间静默技能习得横幅：立即清空当前正在播与队列，并在 durationMs 内丢弃所有新请求。
 * 防止恢复等级或剧情旗标时把「早已学过的技能」当成新领悟一口气连弹一排横幅。
 */
export function suppressSkillLearnToasts(durationMs = 6000) {
  const until = Date.now() + Math.max(0, durationMs);
  if (until > suppressUntilMs) suppressUntilMs = until;
  if (skillLearnState.current || skillLearnState.queue.length) {
    skillLearnState.current = null;
    skillLearnState.queue.length = 0;
    emit();
  }
}

export function resetSkillLearnToast() {
  suppressUntilMs = 0;
  skillLearnState.current = null;
  skillLearnState.queue = [];
  emit();
}

export function subscribeSkillLearnToast(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
