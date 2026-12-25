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

export function clearMobileKeys() {
  mobileKeys.clear();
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
