/** 虚拟方向键按下的 KeyboardEvent.code，与 useKeyboard / moveAxis 共用 */
export const mobileKeys = new Set();

/** 360° 模拟摇杆向量：x 右正、y 前正（归一化方向；magnitude 0..1，magnitude<dead 时清零）。 */
export const analogMove = { x: 0, y: 0, active: false };

export function setAnalogMove(x, y) {
  const mag = Math.hypot(x, y);
  if (!(mag > 0.12)) {
    analogMove.x = 0;
    analogMove.y = 0;
    analogMove.active = false;
    return;
  }
  // 方向单位向量 + 幅度记在 active 里；moveAxis 用单位方向保证 360° 平滑且与键盘速度体系一致。
  const nx = x / mag, ny = y / mag;
  const s = Math.min(1, mag);
  analogMove.x = nx * Math.min(1, s * 1.15);
  analogMove.y = ny * Math.min(1, s * 1.15);
  analogMove.active = true;
}

export function clearAnalogMove() {
  analogMove.x = 0;
  analogMove.y = 0;
  analogMove.active = false;
}

const pressSubs = new Set();

export function setMobileKey(code, down) {
  if (down) mobileKeys.add(code);
  else mobileKeys.delete(code);
}

/** 鼠标右键/中键不算触屏主键按下，避免双指/触控板上误触技能或摇杆 */
export function isPrimaryPointer(e) {
  if (!e) return false;
  return !(e.pointerType === 'mouse' && typeof e.button === 'number' && e.button !== 0);
}

/** 按住型虚拟键（跳跃蓄力 Space、漂移 ShiftRight）的按住指针集合：code -> Set<pointerId|token> */
const activeHolds = new Map();
/** 每个按住 code 是否需要在 0→1 / 1→0 时派发 emitMobilePress / emitMobileRelease（漂移只改 mobileKeys） */
const holdEmit = new Map();

/**
 * 按住开始：同一 code 可登记多个触点，只有第一个触点按下才写 mobileKeys 并（可选）派发 press。
 * 重复登记同一 token 幂等返回 false，不会重复发 press。
 */
export function beginMobileHold(code, token, { emit = true } = {}) {
  if (!code || token == null) return false;
  let set = activeHolds.get(code);
  if (!set) {
    set = new Set();
    activeHolds.set(code, set);
  }
  if (set.has(token)) return false;
  const wasEmpty = set.size === 0;
  set.add(token);
  setMobileKey(code, true);
  if (wasEmpty) {
    holdEmit.set(code, !!emit);
    if (emit) emitMobilePress(code);
  }
  return true;
}

/**
 * 按住结束：只有对应 token 真的按住过才移除；最后一个触点松开才清 mobileKeys 并补一次 release。
 * pointerup 后紧跟的 lostpointercapture 重复调用会直接返回 false，绝不二次派发 release。
 */
export function endMobileHold(code, token) {
  const set = activeHolds.get(code);
  if (!set || !set.has(token)) return false;
  set.delete(token);
  if (set.size > 0) return true;
  const shouldEmit = !!holdEmit.get(code);
  activeHolds.delete(code);
  holdEmit.delete(code);
  setMobileKey(code, false);
  if (shouldEmit) emitMobileRelease(code);
  return true;
}

export function clearMobileKeys() {
  mobileKeys.clear();
  activeHolds.clear();
  holdEmit.clear();
}

/**
 * 失焦 / 切后台 / 对话弹出等强制打断：把当前真按住的键逐个成对释放（未按过的绝不空发 release），
 * 并清空其余虚拟键与摇杆模拟量，杜绝“聊完天自己往前走/一直蹲着蓄力”。
 */
export function releaseMobileHolds() {
  const entries = Array.from(activeHolds.entries()).map(([code, tokens]) => ({
    code,
    count: tokens.size,
    emit: !!holdEmit.get(code),
  }));
  activeHolds.clear();
  holdEmit.clear();
  for (const { code, count, emit } of entries) {
    mobileKeys.delete(code);
    if (count > 0 && emit) emitMobileRelease(code);
  }
  clearMobileKeys();
  clearAnalogMove();
}

/**
 * 安装全局触控兜底：window blur 与页面切后台 visibilitychange(hidden) 自动释放全部触控按住状态。
 * 返回卸载函数；在非浏览器环境（无 addEventListener）下安全返回空操作卸载函数。
 */
export function installMobileInputSafety(win = globalThis.window, doc = globalThis.document) {
  if (!win?.addEventListener || !doc?.addEventListener) return () => {};
  const onBlur = () => releaseMobileHolds();
  const onVis = () => {
    if (doc.hidden) releaseMobileHolds();
  };
  win.addEventListener('blur', onBlur);
  doc.addEventListener('visibilitychange', onVis);
  return () => {
    win.removeEventListener('blur', onBlur);
    doc.removeEventListener('visibilitychange', onVis);
  };
}

/** 虚拟技能键等「点按」，与 keydown 的 onPress 同路径 */
export function emitMobilePress(code) {
  for (const fn of pressSubs) fn(code);
}

export function subscribeMobilePress(fn) {
  pressSubs.add(fn);
  return () => pressSubs.delete(fn);
}

const releaseSubs = new Set();

/** 虚拟键松开（跳跃蓄力等），与 keyup 的 onRelease 同路径 */
export function emitMobileRelease(code) {
  for (const fn of releaseSubs) fn(code);
}

export function subscribeMobileRelease(fn) {
  releaseSubs.add(fn);
  return () => releaseSubs.delete(fn);
}
