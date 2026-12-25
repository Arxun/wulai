/**
 * 第八程章节的「首屏空壳桥」（同步接口 + 动态 import 懒加载实现）。
 *
 * 为什么需要它：`chapter1.js` 与 `GameHud.jsx` 属于首屏入口包。
 * 如果它们直接静态 import `./chapter8` 或 `./bloodseaRite`，第八章机制战与剧情代码就会被 Rollup 内联进首屏包。
 * 有了这个桥，首屏只打包这几十行转发壳；真正的 chapter8 / bloodseaRite 通过 `import('./chapter8')`
 * 打成独立异步 chunk，在玩家进入 `ch8-bloodsea`（或首次触发第八章交互）时才下载执行。
 */

let impl = null;
let loadingPromise = null;
let pendingRaw; // 模块加载完成前收到的读档 ch8 快照（暂存，不丢档）
let providers = null;

function applyProvidersTo(target) {
  if (providers && target?.bindCh8Providers) {
    target.bindCh8Providers(providers);
  }
}

/** 注入读档/玩家位置读取函数（在运行时函数体内调用，无顶层循环副作用）。 */
export function bindCh8SyncProviders(p) {
  providers = p || null;
  applyProvidersTo(impl);
}

/** 第八章模块注册入口（由动态 import 回调或地图模块调用）。 */
export function registerCh8Module(mod) {
  if (!mod || impl === mod) return mod;
  impl = mod;
  applyProvidersTo(impl);
  if (pendingRaw !== undefined) {
    const raw = pendingRaw;
    pendingRaw = undefined;
    impl.restoreCh8?.(raw);
  }
  return impl;
}

/** 动态加载第八章逻辑模块（多次调用共享同一 Promise，不重复下载）。 */
export function loadCh8Module() {
  if (impl) return Promise.resolve(impl);
  if (!loadingPromise) {
    loadingPromise = import('./chapter8').then((mod) => {
      registerCh8Module(mod);
      return mod;
    });
  }
  return loadingPromise;
}

export function ch8Snapshot() {
  if (impl) return impl.snapshotCh8();
  return pendingRaw !== undefined ? pendingRaw : null;
}

export function ch8Restore(raw) {
  pendingRaw = raw;
  if (impl) impl.restoreCh8(raw);
}

export function ch8Reset() {
  pendingRaw = undefined;
  if (impl) impl.resetCh8();
}

export function ch8SpotsSync() {
  return impl ? impl.ch8Spots() : [];
}

export function ch8InteractSync(id) {
  if (impl) return impl.interactCh8(id);
  loadCh8Module().then((mod) => mod.interactCh8(id)).catch(() => {});
  return true;
}

/** 给 BloodseaHud 读取的轻量快照（模块未加载时返回 null，HUD 不显示）。 */
export function ch8HudView() {
  return impl ? impl.readCh8HudView() : null;
}
