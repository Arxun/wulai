import { useEffect, useRef } from 'react';

/**
 * 键盘状态：返回一个装着"当前按下的键"的 ref（Set，存 KeyboardEvent.code）。
 * 用 ref 而不是 state，按键不会引起重渲染，适合在 useFrame 里轮询。
 *
 * 同时把方向键 / 空格的默认滚页行为挡掉。
 *
 * @param {(code: string) => void} [onPress] 按下的那一下回调（自动重复不算）。
 * @param {(code: string) => void} [onRelease] 松开的那一下。
 *   轮询只能看到"按着"的键：短按一下如果整个夹在两帧之间就会被漏掉，
 *   所以放氮气、点按跳跃这种一次性操作要走回调，不要在 useFrame 里自己判边沿。
 */

import {
  analogMove,
  mobileKeys,
  subscribeMobilePress,
  subscribeMobileRelease,
} from '../../scenes/game/mobile/mobileInputStore';
import { isExtraActionKey, normalizeKeyCode } from '../../scenes/game/skills/keybinds';

const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

/** 武来模式用到的键：capture 阶段抢先处理，避免焦点在面板滑条/按钮上时被浏览器吃掉 */
const GAME_KEYS = new Set([
  ...BLOCK,
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'KeyF',
  'KeyV',
  'KeyQ',
  'KeyE',
  'KeyJ',
  'KeyK',
  'KeyR',
  'KeyL',
  'Enter',
]);

const MODIFIERS = new Set(['AltLeft', 'AltRight', 'MetaLeft', 'MetaRight']);

function blurFocusedControl() {
  const el = document.activeElement;
  if (!el || el === document.body) return;
  if (el instanceof HTMLInputElement || el instanceof HTMLButtonElement || el instanceof HTMLTextAreaElement) {
    el.blur();
  }
}

export function useKeyboard(onPress, onRelease) {
  const keys = useRef(new Set());
  const cb = useRef(onPress);
  const cbUp = useRef(onRelease);
  cb.current = onPress;
  cbUp.current = onRelease;
  useEffect(() => {
    const down = (e) => {
      if (GAME_KEYS.has(e.code) || isExtraActionKey(e.code)) {
        e.preventDefault();
        blurFocusedControl();
      }
      if (!e.repeat) cb.current?.(normalizeKeyCode(e.code));
      keys.current.add(e.code);
    };
    const up = (e) => {
      keys.current.delete(e.code);
      cbUp.current?.(e.code);
      if (MODIFIERS.has(e.code)) keys.current.clear();
    };
    const clearKeys = () => keys.current.clear();
    const onVis = () => {
      if (document.hidden) clearKeys();
    };
    const opts = { capture: true, passive: false };
    document.addEventListener('keydown', down, opts);
    document.addEventListener('keyup', up, opts);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', onVis);
    const unsubMobile = subscribeMobilePress((code) => {
      cb.current?.(code);
    });
    const unsubMobileUp = subscribeMobileRelease((code) => {
      cbUp.current?.(code);
    });
    return () => {
      document.removeEventListener('keydown', down, opts);
      document.removeEventListener('keyup', up, opts);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', onVis);
      unsubMobile();
      unsubMobileUp();
    };
  }, []);
  // 暴露一个按回调派发动作的方法，供鼠标点按等非键盘来源走同一条出招分支。
  keys.press = (code) => cb.current?.(code);
  return keys;
}

/**
 * 把按键集合翻译成移动输入。
 *   x / y   -1~1，x 右正、y 前正（长按本身就是加速，不需要额外的加速键）
 *   drift   Shift：和左右方向一起按才会漂移
 * 氮气（Ctrl）是一次性操作，走 useKeyboard 的 onPress，不在这里。
 */
function moveKeyDown(keys, a, b) {
  return keys.has(a) || keys.has(b) || mobileKeys.has(a) || mobileKeys.has(b);
}

export function moveAxis(keys) {
  let y = (moveKeyDown(keys, 'KeyW', 'ArrowUp') ? 1 : 0) - (moveKeyDown(keys, 'KeyS', 'ArrowDown') ? 1 : 0);
  let x = (moveKeyDown(keys, 'KeyD', 'ArrowRight') ? 1 : 0) - (moveKeyDown(keys, 'KeyA', 'ArrowLeft') ? 1 : 0);
  if (x === 0 && y === 0 && analogMove.active) {
    const mag = Math.hypot(analogMove.x, analogMove.y) || 1;
    x = analogMove.x / mag;
    y = analogMove.y / mag;
  }
  return { x, y, drift: moveKeyDown(keys, 'ShiftLeft', 'ShiftRight') };
}
