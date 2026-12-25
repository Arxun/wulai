/**
 * 第九程《抉择》懒加载桥（与 ch8Bridge 同构）：
 * chapter1.js / Hotspots 属于首屏入口包，这里只放纯转发壳，真正 chapter9 剧情与状态逻辑在动态 chunk 里，
 * 进入 ch9-night 或首次触发 ch9 交互时才下载执行。
 */

let impl = null;
let loadingPromise = null;

export function registerCh9Module(mod) {
  if (mod && impl !== mod) impl = mod;
  return impl;
}

export function loadCh9Module() {
  if (impl) return Promise.resolve(impl);
  if (!loadingPromise) {
    loadingPromise = import('./chapter9').then((mod) => {
      registerCh9Module(mod);
      return mod;
    });
  }
  return loadingPromise;
}

export function ch9SpotsSync() {
  return impl ? impl.ch9Spots() : [];
}

export function ch9InteractSync(id) {
  if (impl) return impl.interactCh9(id);
  loadCh9Module().then((mod) => mod.interactCh9(id)).catch((err) => console.error('[ch9] 加载失败', err));
  return true;
}

export function ch9ResetBridge() {
  if (impl) impl.resetCh9Session?.();
}
