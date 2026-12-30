import { useEffect, useState } from 'react';

/** 粗指针或窄屏视为移动端（游戏横屏布局） */
function detectMobile() {
  if (typeof window === 'undefined') return false;
  // URL 参数 mobile=1：强制进入手机横屏布局（方便在电脑微信内置浏览器/桌面窗口直接预览手机横屏与旋转按钮）
  if (/[?&]mobile=1(?:&|$)/.test(window.location.search)) return true;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const narrow = window.innerWidth <= 960;
  const ua = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return coarse || (narrow && ua) || (narrow && coarse);
}

/**
 * @returns {{ active: boolean }}
 */
export function useGameMobile() {
  const [active, setActive] = useState(() => detectMobile());

  useEffect(() => {
    const update = () => setActive(detectMobile());
    update();
    window.addEventListener('resize', update);
    const mq = window.matchMedia('(pointer: coarse)');
    mq.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      mq.removeEventListener?.('change', update);
    };
  }, []);

  return { active };
}
