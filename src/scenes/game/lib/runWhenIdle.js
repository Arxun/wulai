/** 浏览器空闲时执行（无 rIC 时用短 timeout 兜底） */
export function runWhenIdle(fn, { timeout = 2500 } = {}) {
  return new Promise((resolve) => {
    const run = () => {
      try {
        resolve(fn());
      } catch (err) {
        resolve(Promise.reject(err));
      }
    };
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(run, { timeout });
    } else if (typeof requestAnimationFrame === 'function') {
      // iOS Safari / iOS 微信无 rIC：先等当前帧画完再排宏任务，防多个闲时任务挤在同一帧前阻塞首绘
      requestAnimationFrame(() => setTimeout(run, 0));
    } else {
      setTimeout(run, 16);
    }
  });
}
