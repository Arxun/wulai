/**
 * 第十程懒加载桥（与 ch9Bridge.js 同构）：chapter1.js / Hotspots 属于首屏入口包，
 * 这里只放纯转发壳，真正四结局剧情与状态逻辑在动态 chunk chapter10.js。
 */

let impl = null;
let loadingPromise = null;

function isFullCh10Module(m) {
  return Boolean(m && typeof m.enterCh10Scene === 'function' && typeof m.tickCh10 === 'function' && typeof m.ch10Spots === 'function');
}

export function registerCh10Module(mod) {
  // 只接受完整模块对象（带 enterCh10Scene / tickCh10），残缺自注册绝不覆盖完整命名空间，也不卡住 loadCh10Module
  if (mod && isFullCh10Module(mod)) impl = mod;
  else if (!impl && mod && impl !== mod) {
    // 未加载前允许挂 ch10Spots 等临时转发，但 loadCh10Module 会识别不完整并拉全量
    impl = { ...(impl || {}), ...mod, __partial: true };
  }
  return impl;
}

export function loadCh10Module() {
  if (isFullCh10Module(impl)) return Promise.resolve(impl);
  if (!loadingPromise) {
    loadingPromise = import('./chapter10').then((mod) => {
      impl = mod;
      return mod;
    }).catch((err) => { loadingPromise = null; throw err; });
  }
  return loadingPromise;
}

export function ch10SpotsSync() {
  return impl ? impl.ch10Spots() : [];
}

export function ch10InteractSync(id) {
  if (impl) return impl.interactCh10(id);
  loadCh10Module().then((mod) => mod.interactCh10(id)).catch((err) => console.error('[ch10] 加载失败', err));
  return true;
}

export function ch10ResetBridge() {
  if (impl && impl.resetCh10Session) impl.resetCh10Session();
}
