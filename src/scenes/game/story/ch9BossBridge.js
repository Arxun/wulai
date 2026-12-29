/**
 * 第九程门前双局 Boss 懒加载桥（零 three / React，可放首屏转发；真正技能/战斗逻辑在 ch9BossRuntime 动态 chunk）。
 */
let impl = null;
let bossFightActiveFlag = false;

export function setCh9BossFightActiveFlag(v) { bossFightActiveFlag = Boolean(v); }
export function isCh9BossFightActiveFlag() { return bossFightActiveFlag; }
let loadingPromise = null;

export function registerCh9BossBridge(mod) {
  if (mod && impl !== mod) impl = mod;
  return impl;
}

export function loadCh9BossModule() {
  if (impl) return Promise.resolve(impl);
  if (!loadingPromise) {
    loadingPromise = import('./ch9BossRuntime').then((m) => {
      impl = m;
      return m;
    });
  }
  return loadingPromise;
}

export function startCh9BossBattle(index, hooks = {}) {
  if (impl) {
    impl.startBossBattle(index, hooks);
    return true;
  }
  loadCh9BossModule().then((m) => m.startBossBattle(index, hooks)).catch((e) => console.error('[ch9-boss] 启动失败', e));
  return true;
}

export function tickCh9BossSync(dt) {
  if (impl) impl.tickCh9Boss(dt);
}

export function ch9BossHudView() {
  return impl ? impl.readCh9BossHud() : null;
}

export function chooseCh9BossDefeat(action) {
  return impl ? impl.chooseBossDefeat(action) : false;
}

export function abortCh9BossBattle() {
  if (impl) impl.abortBossBattle();
}

export function resetCh9BossBridge() {
  if (impl) impl.resetCh9BossRuntime();
}
