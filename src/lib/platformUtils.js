/**
 * 武来 · 平台运行时与浏览器默认行为统一工具层（纯 JS 零第三方依赖）。
 *
 * 设计目标：
 * 1. 统一管理网页默认事件治理（框选、复制/剪切、右键菜单、拖拽图片、双指/手势缩放、Ctrl+滚轮缩放、下拉回弹、误触刷新快捷键），
 *    覆盖普通桌面浏览器、手机浏览器、微信内置浏览器（iOS WKWebView / Android X5）；
 * 2. 精细保护「可输入白名单」（input / textarea / select / contenteditable）正常输入、选中、复制粘贴；
 * 3. 精细保护「菜单列表滚动」与「画布/摇杆操控」互不打架：只在画布与摇杆按住区禁 touch-action，菜单列表保持可滚动；
 * 4. 为后续打包 APK（Android WebView / Capacitor / Cordova）与 EXE（Electron / WebView2）预留统一平台桥：
 *    - window.WulaiPlatform 全局桥对象（壳可通过 evaluateJavaScript / executeJavaScript 直接调用）；
 *    - registerPlatformAdapter 适配器接口（原生存档文件、退出确认、全屏、震动、原生返回键）；
 *    - handleBackAction() 游戏内智能返回（优先关弹窗/开关系统菜单，绝不直接退出丢进度）。
 *
 * 【未来打包 APK / EXE 壳工程配置契约（借鉴 Capacitor 官方 Storage 指南与 WebView 踩坑合集）】
 * - Android 原生 WebView / Capacitor：必须开启 javaScriptEnabled 与 domStorageEnabled=true（否则 localStorage 抛 SecurityError）；
 *   重要存档建议通过 bridge.registerAdapter({ getStorageItem/setStorageItem }) 接 @capacitor/preferences 或原生文件目录
 *   （WebView 的 localStorage/IndexedDB 在系统低存储空间或 iOS 回收策略下可能被清，且 file:// 与虚拟域名 origin 切换会读不到旧档）；
 * - 离线壳资源路径：默认构建 base 为 '/wulai/'（线上子路径部署不变）；打 APK/EXE 离线包时执行 `VITE_BASE=./ npm run build` 生成相对路径包；
 * - Electron 主进程安全基线：contextIsolation=true、nodeIntegration=false；webContents.setWindowOpenHandler 拦截外部链接并用 shell.openExternal 打开；
 *   will-navigate 拦截离开游戏自身的跳转，防止外链把游戏页面顶掉。硬件返回/原生退出桥直接调 window.WulaiPlatform。
 */

/* -------------------------------------------------------------------------- */
/* 一、平台与环境识别                                                          */
/* -------------------------------------------------------------------------- */

function safeWindow(win) {
  return win || (typeof window !== 'undefined' ? window : null);
}

function safeNavigator(nav, win) {
  if (nav) return nav;
  const w = safeWindow(win);
  if (w && w.navigator) return w.navigator;
  return typeof navigator !== 'undefined' ? navigator : { userAgent: '' };
}

/**
 * 检测当前运行平台（纯数据对象，不做副作用，便于单测注入模拟 UA/壳环境）。
 * @param {{ win?: object, nav?: object }} [opts]
 */
export function detectPlatformRuntime(opts = {}) {
  const w = safeWindow(opts.win);
  const nav = safeNavigator(opts.nav, w);
  const ua = String(nav.userAgent || '');
  const uaLower = ua.toLowerCase();

  const isWeChat = /micromessenger/i.test(ua);
  let os = 'unknown';
  if (/iphone|ipad|ipod/i.test(ua) || (nav.platform === 'MacIntel' && Number(nav.maxTouchPoints || 0) > 1)) os = 'ios';
  else if (/android/i.test(ua)) os = 'android';
  else if (/windows/i.test(ua)) os = 'windows';
  else if (/mac os x|macintosh/i.test(ua)) os = 'mac';
  else if (/linux/i.test(ua)) os = 'linux';

  const isWindowsWechat = isWeChat && os === 'windows';
  // 注意 iPhone UA 含 "CPU iPhone OS ... like Mac OS X"，必须以 os==='mac' 判断 Mac 微信，不能用子串 'mac os'
  const isMacWechat = isWeChat && os === 'mac' && !/iphone|ipad|ipod/i.test(ua);

  // 原生壳识别（不 import 任何壳 SDK，仅做安全运行时探测）
  let shellType = 'web';
  try {
    if (w && w.Capacitor && (typeof w.Capacitor.isNativePlatform !== 'function' || w.Capacitor.isNativePlatform())) {
      shellType = 'capacitor';
    } else if (w && w.cordova) {
      shellType = 'cordova';
    } else if (/electron/i.test(ua) || (w && w.process && w.process.type === 'renderer')) {
      shellType = 'electron';
    } else if (w && w.chrome && w.chrome.webview) {
      shellType = 'webview2';
    } else if (/wv\)/i.test(ua) || (os === 'android' && /version\/[\d.]+.*chrome/i.test(ua) && /; wv\)/i.test(ua))) {
      // Android System WebView（微信 X5 已单独由 isWeChat 标识，这里只标普通系统 WebView）
      shellType = 'android-webview';
    }
  } catch (_) { shellType = 'web'; }

  const isNativeShell = ['capacitor', 'cordova', 'electron', 'webview2'].includes(shellType);
  const isTouch = Boolean(
    (nav.maxTouchPoints && nav.maxTouchPoints > 0) ||
    (w && typeof w.matchMedia === 'function' && w.matchMedia('(pointer: coarse)').matches),
  );

  return {
    os,
    userAgent: ua,
    isWeChat,
    isWeChatPC: Boolean(isWeChat && (isWindowsWechat || isMacWechat)),
    isMobileOS: os === 'ios' || os === 'android',
    isTouch,
    isNativeShell,
    shellType, // 'web' | 'android-webview' | 'capacitor' | 'cordova' | 'electron' | 'webview2'
    isDev: Boolean(w && w.location && /localhost|127\.0\.0\.1/.test(String(w.location.hostname || ''))),
  };
}

/** 是否可编辑输入目标（输入框/多行文本/下拉框/contenteditable）：这些地方允许正常选中、复制、粘贴、右键编辑。 */
export function isEditableTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = typeof target.tagName === 'string' ? target.tagName.toLowerCase() : '';
  if (tag === 'textarea' || tag === 'input') return true;
  if (tag === 'select') return true;
  if (typeof target.getAttribute === 'function') {
    const ce = target.getAttribute('contenteditable');
    if (ce === 'true' || ce === '') return true;
  }
  if (typeof target.closest === 'function') {
    try {
      const p = target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]');
      if (p) return true;
    } catch (_) { /* 非 DOM 节点忽略 */ }
  }
  return false;
}

/* -------------------------------------------------------------------------- */
/* 二、全局平台标记与 CSS 样式集中治理                                          */
/* -------------------------------------------------------------------------- */

const STYLE_ID = 'wulai-platform-defaults-style';

function ensureGuardStyle(doc) {
  if (!doc || !doc.createElement) return null;
  let style = doc.getElementById(STYLE_ID);
  if (!style) {
    style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      /* 禁止页面级下拉刷新/橡皮筋回弹与横向 overscroll（微信下拉刷新、Safari 橡皮筋） */
      'html.platform-guard-on, html.platform-guard-on body { overscroll-behavior: none; }',
      /* 非输入区域默认禁止文字框选与 iOS 长按 callout 菜单 */
      'html.platform-guard-on #root { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }',
      /* 输入白名单恢复文字选中与系统编辑菜单 */
      'html.platform-guard-on input, html.platform-guard-on textarea, html.platform-guard-on select,',
      'html.platform-guard-on [contenteditable="true"] { -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; }',
      /* 全站默认禁双指/双击缩放但保留滚动；只在画布与按住操控区彻底禁 touch-action */
      'html.platform-guard-on canvas, html.platform-guard-on .mobile-dpad, html.platform-guard-on .mobile-combat-cluster,',
      'html.platform-guard-on [data-hold-zone="true"] { touch-action: none; }',
      'html.platform-guard-on .mobile-dpad, html.platform-guard-on .mobile-combat-cluster { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }',
      /* 禁止图片/链接被拖出浏览器拖影 */
      'html.platform-guard-on img { -webkit-user-drag: none; }',
      /* 动态视口高度变量：--wulai-vh 由 JS 按 visualViewport 实时更新（微信/iOS 工具栏伸缩不遮底） */
      ':root { --wulai-vh: 1vh; }',
    ].join('\n');
    (doc.head || doc.documentElement).appendChild(style);
  }
  return style;
}

function updateViewportHeightVar(win) {
  const doc = win?.document;
  if (!doc || !doc.documentElement || !doc.documentElement.style) return;
  const vv = win.visualViewport;
  const h = (vv && vv.height) || win.innerHeight || doc.documentElement.clientHeight || 0;
  if (h > 0) doc.documentElement.style.setProperty('--wulai-vh', `${(h * 0.01).toFixed(3)}px`);
}

function applyPlatformClasses(doc, info) {
  const html = doc?.documentElement;
  if (!html || !html.classList) return;
  html.classList.add('platform-guard-on');
  html.classList.toggle('platform-wechat', Boolean(info.isWeChat));
  html.classList.toggle('platform-ios', info.os === 'ios');
  html.classList.toggle('platform-android', info.os === 'android');
  html.classList.toggle('platform-native-shell', Boolean(info.isNativeShell));
}

/* -------------------------------------------------------------------------- */
/* 三、浏览器默认事件治理安装器（返回卸载函数）                                 */
/* -------------------------------------------------------------------------- */

const DEFAULT_GUARD_OPTIONS = {
  blockContextMenu: true,   // 禁右键/长按系统菜单（输入框内放行）
  blockSelection: true,     // 禁文字框选与复制/剪切（输入框内放行）
  blockDrag: true,          // 禁拖出图片/链接/文本拖影
  blockPinchZoom: true,     // 禁双指/手势/Ctrl+滚轮页面缩放（多指 preventDefault 不影响自定义捏合 JS 读 touches）
  blockMultiTouch: true,    // 多指 touchstart/touchmove 非 passive 拦截（借鉴小米 MIUI/HyperOS 手势判定延迟坑；单指不碰以保列表滚动）
  blockReloadKeys: 'auto',  // 'auto'：原生壳或生产非 dev 环境下拦截 F5/Ctrl+R 防误刷新丢进度；也可传 true/false
};

/**
 * 安装浏览器默认事件治理。
 * @param {object} [options]
 * @param {Window} [win]
 * @returns {() => void} 卸载清理函数
 */
export function installBrowserDefaultGuards(options = {}, win) {
  const w = safeWindow(win);
  const doc = w?.document;
  if (!doc || typeof doc.addEventListener !== 'function') return () => {};

  const opts = { ...DEFAULT_GUARD_OPTIONS, ...options };
  const info = detectPlatformRuntime({ win: w });
  const blockReload = opts.blockReloadKeys === 'auto' ? (info.isNativeShell || !info.isDev) : Boolean(opts.blockReloadKeys);

  ensureGuardStyle(doc);
  applyPlatformClasses(doc, info);

  const onContextMenu = (e) => {
    if (!opts.blockContextMenu) return;
    if (isEditableTarget(e.target)) return; // 输入框内允许右键粘贴/全选
    e.preventDefault();
  };
  const onSelectStart = (e) => {
    if (!opts.blockSelection) return;
    if (isEditableTarget(e.target)) return;
    e.preventDefault();
  };
  const onCopyCut = (e) => {
    if (!opts.blockSelection) return;
    if (isEditableTarget(e.target)) return;
    // 若当前选区落在输入白名单内也放行
    const sel = doc.getSelection ? doc.getSelection() : null;
    const anchor = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentNode : sel.anchorNode) : null;
    if (anchor && isEditableTarget(anchor)) return;
    e.preventDefault();
  };
  const onDragStart = (e) => {
    if (!opts.blockDrag) return;
    e.preventDefault();
  };
  const onGesture = (e) => {
    if (!opts.blockPinchZoom) return;
    e.preventDefault();
  };
  const onWheel = (e) => {
    // 仅拦截 Ctrl+滚轮（浏览器页面缩放），普通滚轮（背包/存档列表滚动）绝不拦截
    if (!opts.blockPinchZoom) return;
    if (e.ctrlKey || e.metaKey) e.preventDefault();
  };
  const onMultiTouch = (e) => {
    // 只拦多指（>=2）：阻止原生双指捏合缩放与 MIUI 多指手势判定延迟；单指列表滚动完全不拦
    if (!opts.blockMultiTouch) return;
    if (e.touches && e.touches.length > 1) e.preventDefault();
  };
  const onKeyDown = (e) => {
    if (!blockReload) return;
    const code = e.code || '';
    const key = String(e.key || '');
    const isCtrlR = (e.ctrlKey || e.metaKey) && (key.toLowerCase() === 'r');
    if (code === 'F5' || isCtrlR) {
      e.preventDefault();
    }
    // 原生壳内防 Ctrl+S 保存网页弹窗、Ctrl+P 打印弹窗打断游戏
    if (info.isNativeShell && (e.ctrlKey || e.metaKey) && /^(s|p)$/i.test(key)) {
      e.preventDefault();
    }
  };

  // 注意：addEventListener 与 removeEventListener 必须传同一个 options 对象引用，确保各浏览器与 Node EventTarget 都 100% 解绑
  const capTrue = { capture: true };
  const capFalse = { capture: false };
  const touchOpts = { capture: true, passive: false };

  doc.addEventListener('contextmenu', onContextMenu, capTrue);
  doc.addEventListener('selectstart', onSelectStart, capTrue);
  doc.addEventListener('copy', onCopyCut, capTrue);
  doc.addEventListener('cut', onCopyCut, capTrue);
  doc.addEventListener('dragstart', onDragStart, capTrue);
  doc.addEventListener('gesturestart', onGesture, capTrue);
  doc.addEventListener('gesturechange', onGesture, capTrue);
  doc.addEventListener('gestureend', onGesture, capTrue);
  doc.addEventListener('wheel', onWheel, touchOpts);
  doc.addEventListener('touchstart', onMultiTouch, touchOpts);
  doc.addEventListener('touchmove', onMultiTouch, touchOpts);
  doc.addEventListener('keydown', onKeyDown, capTrue);

  const onResize = () => updateViewportHeightVar(w);
  w.addEventListener?.('resize', onResize, capFalse);
  w.addEventListener?.('orientationchange', onResize, capFalse);
  w.visualViewport?.addEventListener?.('resize', onResize, capFalse);
  updateViewportHeightVar(w);

  return () => {
    doc.removeEventListener('contextmenu', onContextMenu, capTrue);
    doc.removeEventListener('selectstart', onSelectStart, capTrue);
    doc.removeEventListener('copy', onCopyCut, capTrue);
    doc.removeEventListener('cut', onCopyCut, capTrue);
    doc.removeEventListener('dragstart', onDragStart, capTrue);
    doc.removeEventListener('gesturestart', onGesture, capTrue);
    doc.removeEventListener('gesturechange', onGesture, capTrue);
    doc.removeEventListener('gestureend', onGesture, capTrue);
    doc.removeEventListener('wheel', onWheel, touchOpts);
    doc.removeEventListener('touchstart', onMultiTouch, touchOpts);
    doc.removeEventListener('touchmove', onMultiTouch, touchOpts);
    doc.removeEventListener('keydown', onKeyDown, capTrue);
    w.removeEventListener?.('resize', onResize, capFalse);
    w.removeEventListener?.('orientationchange', onResize, capFalse);
    w.visualViewport?.removeEventListener?.('resize', onResize, capFalse);

    const html = doc.documentElement;
    if (html?.classList) {
      for (const cls of ['platform-guard-on', 'platform-wechat', 'platform-ios', 'platform-android', 'platform-native-shell']) {
        html.classList.remove(cls);
      }
    }
    const style = doc.getElementById(STYLE_ID);
    style?.parentNode?.removeChild?.(style);
  };
}

/* -------------------------------------------------------------------------- */
/* 四、WebAudio 首次用户手势解锁桥（微信/iOS 自动播放策略兼容预留）              */
/* -------------------------------------------------------------------------- */

const registeredAudioContexts = new Set();
const registeredHtmlAudios = new Set();

/** 注册需要首次用户手势解锁的 WebAudio AudioContext（当前无 WebAudio 时注册为空集，零副作用）。 */
export function registerWebAudioContext(ctx) {
  if (ctx && typeof ctx.resume === 'function') registeredAudioContexts.add(ctx);
  return () => registeredAudioContexts.delete(ctx);
}

/** 预留：注册需要在首次真实用户手势中「静音播一下再停」解锁自动播放权限的 HTMLAudio 元素。 */
export function registerHtmlAudioElement(el) {
  if (el && typeof el.play === 'function') registeredHtmlAudios.add(el);
  return () => registeredHtmlAudios.delete(el);
}

function resumeWebAudioOnly(contexts) {
  for (const ctx of contexts) {
    try {
      if (ctx.state === 'suspended') void ctx.resume();
    } catch (_) { /* 单个上下文失败忽略 */ }
  }
}

/**
 * 双通道音频解锁（借鉴微信 H5 音频解锁实践：WeixinJSBridgeReady + 首次真实触摸）：
 * - 微信桥通道：若 window.WeixinJSBridge 已注入（脚本加载晚于桥就绪）立即静默 resume WebAudio；否则监听一次 WeixinJSBridgeReady。
 *   桥通道只做 WebAudio 静默 resume，绝不自动 play 出声惊扰玩家；
 * - 手势通道：首次真实 pointerdown/touchstart/click/keydown 时 resume 所有 WebAudio 并播极短静音 buffer，同时对注册的 HTMLAudio 做静音解锁；
 *   手势解锁完成后自动解绑（不再占事件队列）。
 */
export function installAudioUnlockBridge(win) {
  const w = safeWindow(win);
  const doc = w?.document;
  if (!doc || typeof doc.addEventListener !== 'function') return () => {};

  let gestureDone = false;
  let bridgeDone = false;

  const onBridgeReady = () => {
    if (bridgeDone) return;
    bridgeDone = true;
    resumeWebAudioOnly(registeredAudioContexts);
  };

  const unlockByGesture = () => {
    if (gestureDone) return;
    for (const ctx of registeredAudioContexts) {
      try {
        if (ctx.state === 'suspended') void ctx.resume();
        if (typeof ctx.createBuffer === 'function' && typeof ctx.createBufferSource === 'function') {
          const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          if (typeof src.start === 'function') src.start(0);
          else if (typeof src.noteOn === 'function') src.noteOn(0);
        }
      } catch (_) { /* 忽略单个失败 */ }
    }
    // HTMLAudio 解锁：临时静音 play 成功后立即 pause 并恢复音量（失败不阻塞，不抛未处理拒绝）
    for (const el of registeredHtmlAudios) {
      try {
        const prevMuted = Boolean(el.muted);
        el.muted = true;
        const p = el.play();
        const restore = () => { try { el.pause(); el.muted = prevMuted; } catch (_) { /* 忽略 */ } };
        if (p && typeof p.then === 'function') p.then(restore, () => { try { el.muted = prevMuted; } catch (_) { /* 忽略 */ } });
      } catch (_) { /* 忽略 */ }
    }
    gestureDone = true;
    cleanup();
  };

  const opts = { capture: true, passive: true };
  const cleanup = () => {
    doc.removeEventListener('pointerdown', unlockByGesture, opts);
    doc.removeEventListener('touchstart', unlockByGesture, opts);
    doc.removeEventListener('click', unlockByGesture, opts);
    doc.removeEventListener('keydown', unlockByGesture, opts);
    doc.removeEventListener('WeixinJSBridgeReady', onBridgeReady, opts);
  };
  doc.addEventListener('pointerdown', unlockByGesture, opts);
  doc.addEventListener('touchstart', unlockByGesture, opts);
  doc.addEventListener('click', unlockByGesture, opts);
  doc.addEventListener('keydown', unlockByGesture, opts);
  // 先检查桥是否已注入（防脚本加载晚漏掉已触发过的 WeixinJSBridgeReady）
  if (w.WeixinJSBridge) onBridgeReady();
  else doc.addEventListener('WeixinJSBridgeReady', onBridgeReady, opts);
  return cleanup;
}

/* -------------------------------------------------------------------------- */
/* 四之二、安全本地存储与原生持久化适配器（防 SecurityError / 系统回收丢档）      */
/* -------------------------------------------------------------------------- */

const memoryStore = new Map();

export function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); },
  };
}

/** 检测 localStorage 是否真实可写（原生 WebView 未开 domStorageEnabled 或隐私模式会抛 SecurityError，必须 try/catch 实测）。 */
export function isLocalStorageAvailable(win) {
  try {
    const ls = (win || safeWindow())?.localStorage;
    if (!ls) return false;
    const probe = `__wulai_ls_probe_${Date.now()}_${Math.floor(Math.random() * 1e6)}__`;
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return true;
  } catch (_) {
    return false;
  }
}

/** 永不抛错的 Storage 兼容对象：优先用 localStorage，读写异常时自动落内存 Map（当前会话数据不丢）。 */
export function getSafeWebStorage(win) {
  const fallback = createMemoryStorage();
  const resolveLs = () => {
    try { return isLocalStorageAvailable(win) ? (win || safeWindow()).localStorage : null; } catch (_) { return null; }
  };
  return {
    getItem(k) {
      const ls = resolveLs();
      if (ls) { try { const v = ls.getItem(k); if (v !== null) return v; } catch (_) { /* 落内存 */ } }
      return fallback.getItem(k);
    },
    setItem(k, v) {
      const ls = resolveLs();
      if (ls) { try { ls.setItem(k, v); fallback.setItem(k, v); return; } catch (_) { /* 落内存 */ } }
      fallback.setItem(k, v);
    },
    removeItem(k) {
      fallback.removeItem(k);
      const ls = resolveLs();
      if (ls) { try { ls.removeItem(k); } catch (_) { /* 忽略 */ } }
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 五、APK / EXE 平台桥（window.WulaiPlatform）与硬件返回键处理                  */
/* -------------------------------------------------------------------------- */

const platformBridgeState = {
  adapter: null,
  backHandlers: [],
  lifecycleHandlers: [],
  installed: false,
};

function isVisibleElement(el) {
  if (!el || typeof el.getClientRects !== 'function') return false;
  try { return el.getClientRects().length > 0; } catch (_) { return false; }
}

/** 硬件返回键/系统返回统一处理：优先返回处理器栈 → 游戏内弹窗事件 → 关系统菜单/开关系统菜单。返回 true 表示已消费（壳不应退出 App）。 */
export function handleBackAction(win) {
  const w = safeWindow(win);
  const doc = w?.document;

  // 1) 自定义后进先出返回栈
  const stack = platformBridgeState.backHandlers;
  for (let i = stack.length - 1; i >= 0; i--) {
    try { if (stack[i]() === true) return true; } catch (_) { /* 继续尝试下一层 */ }
  }

  if (!doc) return false;

  // 2) 全局可取消事件：弹窗/过场层监听后 e.preventDefault() 即可接管返回
  if (typeof w.dispatchEvent === 'function' && typeof w.CustomEvent === 'function') {
    const ev = new w.CustomEvent('wulai:hardware-back', { cancelable: true });
    w.dispatchEvent(ev);
    if (ev.defaultPrevented) return true;
  }

  // 3) 系统菜单开着 → 点正规关闭按钮关闭菜单
  const closeBtn = doc.querySelector('.sysmenu__close');
  if (closeBtn && (isVisibleElement(closeBtn) || doc.documentElement.classList.contains('sysmenu-open'))) {
    try { closeBtn.click(); return true; } catch (_) { /* 忽略 */ }
  }

  // 4) 游戏内 HUD 头像按钮可见 → 点击打开系统菜单（同时支持桌面与手机模式，手机模式 Esc 不开菜单故必须走按钮）
  const avatarBtn = doc.querySelector('button.av, button[aria-label*="打开系统菜单"]');
  if (avatarBtn && isVisibleElement(avatarBtn)) {
    try { avatarBtn.click(); return true; } catch (_) { /* 忽略 */ }
  }

  return false;
}

function buildPlatformBridge(win, info) {
  return {
    version: '1.0.0',
    info,
    /** 原生壳或上层模块注册平台能力适配器（如保存文件/退出确认/原生返回键/震动/全屏） */
    registerAdapter(adapter) {
      platformBridgeState.adapter = adapter && typeof adapter === 'object' ? adapter : null;
      return platformBridgeState.adapter;
    },
    getAdapter() {
      return platformBridgeState.adapter;
    },
    /** 调用原生能力；无适配器或方法缺失时安全回退到浏览器标准 API（不抛错） */
    async callAdapter(method, ...args) {
      const ad = platformBridgeState.adapter;
      if (ad && typeof ad[method] === 'function') {
        try { return await ad[method](...args); } catch (err) { return { ok: false, error: String(err?.message || err) }; }
      }
      // Web 回退实现
      if (method === 'vibrate') return bridgeVibrate(win, args[0]);
      if (method === 'setFullscreen') return bridgeFullscreen(win, args[0]);
      return false;
    },
    vibrate(pattern) { return bridgeVibrate(win, pattern); },
    setFullscreen(flag) { return bridgeFullscreen(win, flag); },
    /** 统一异步存储接口：优先走原生适配器（Capacitor Preferences / Filesystem，防系统回收），否则回退安全 localStorage/内存 */
    storage: {
      async getItem(key) {
        const ad = platformBridgeState.adapter;
        if (ad && typeof ad.getStorageItem === 'function') {
          try { const v = await ad.getStorageItem(key); return v === undefined ? null : v; } catch (_) { /* 回退 */ }
        }
        return getSafeWebStorage(win).getItem(key);
      },
      async setItem(key, value) {
        const ad = platformBridgeState.adapter;
        if (ad && typeof ad.setStorageItem === 'function') {
          try { await ad.setStorageItem(key, value); return true; } catch (_) { /* 回退 */ }
        }
        getSafeWebStorage(win).setItem(key, value);
        return true;
      },
      async removeItem(key) {
        const ad = platformBridgeState.adapter;
        if (ad && typeof ad.removeStorageItem === 'function') {
          try { await ad.removeStorageItem(key); return true; } catch (_) { /* 回退 */ }
        }
        getSafeWebStorage(win).removeItem(key);
        return true;
      },
    },
    registerLifecycleHandler(fn) {
      if (typeof fn !== 'function') return () => {};
      platformBridgeState.lifecycleHandlers.push(fn);
      return () => {
        const arr = platformBridgeState.lifecycleHandlers;
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      };
    },
    /** 供原生壳在 onPause/onResume、appStateChange 或窗口最小化/恢复时调用，暂停游戏逻辑与音频 */
    handleAppStateChange(active) {
      const isActive = Boolean(active);
      for (const fn of platformBridgeState.lifecycleHandlers.slice()) {
        try { fn(isActive); } catch (_) { /* 忽略 */ }
      }
      const w = safeWindow(win);
      if (w && typeof w.dispatchEvent === 'function' && typeof w.CustomEvent === 'function') {
        w.dispatchEvent(new w.CustomEvent(isActive ? 'wulai:app-resume' : 'wulai:app-pause'));
      }
      return true;
    },
    quitApp() {
      const ad = platformBridgeState.adapter;
      if (ad && typeof ad.quitApp === 'function') { try { ad.quitApp(); return true; } catch (_) { return false; } }
      return false; // 网页环境不强行 window.close（避免浏览器拦截误导）
    },
    registerBackHandler(fn) {
      if (typeof fn !== 'function') return () => {};
      const arr = platformBridgeState.backHandlers;
      arr.push(fn);
      return () => {
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      };
    },
    handleBackAction() {
      return handleBackAction(win);
    },
  };
}

function bridgeVibrate(win, pattern) {
  const ad = platformBridgeState.adapter;
  if (ad && typeof ad.vibrate === 'function') {
    try { ad.vibrate(pattern); return true; } catch (_) { /* 继续回退 */ }
  }
  try {
    const nav = win?.navigator;
    if (nav && typeof nav.vibrate === 'function') return Boolean(nav.vibrate(pattern));
  } catch (_) { /* iOS 微信不支持 vibrate，安全返回 false */ }
  return false;
}

async function bridgeFullscreen(win, flag) {
  const ad = platformBridgeState.adapter;
  if (ad && typeof ad.setFullscreen === 'function') {
    try { return (await ad.setFullscreen(flag)) !== false; } catch (_) { /* 回退 */ }
  }
  const doc = win?.document;
  const el = doc?.documentElement;
  if (!el) return false;
  try {
    if (flag === false) {
      const exitFn = doc.exitFullscreen || doc.webkitExitFullscreen || doc.mozCancelFullScreen;
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (exitFn) { await exitFn.call(doc); return true; }
      }
      return false;
    }
    const reqFn = el.requestFullscreen || el.webkitRequestFullscreen || el.webkitRequestFullScreen || el.mozRequestFullScreen;
    if (reqFn) { await reqFn.call(el); return true; }
  } catch (_) { return false; }
  return false;
}

/* -------------------------------------------------------------------------- */
/* 六、一键安装入口（供 main.jsx 启动时调用一次；幂等可卸载）                    */
/* -------------------------------------------------------------------------- */

let activeRuntimeCleanup = null;

/**
 * 安装统一平台运行时：默认事件治理 + WebAudio 手势解锁桥 + window.WulaiPlatform 原生桥。
 * 重复调用幂等（不重复挂监听器）。返回完整卸载函数。
 */
export function installPlatformRuntime(options = {}, win) {
  if (activeRuntimeCleanup) return activeRuntimeCleanup;
  const w = safeWindow(win);
  const cleanupGuards = installBrowserDefaultGuards(options.guards || {}, w);
  const cleanupAudio = installAudioUnlockBridge(w);
  const info = detectPlatformRuntime({ win: w });
  const bridge = buildPlatformBridge(w, info);

  if (w) {
    // 保留壳预先注入的 adapter（若 APK/EXE 在页面脚本前已挂 window.WulaiPlatform 并带 adapter）
    const pre = w.WulaiPlatform;
    if (pre && pre.adapter) bridge.registerAdapter(pre.adapter);
    w.WulaiPlatform = bridge;
    // 若壳层通过 window.Capacitor.Plugins.App 存在则自动挂硬件返回键（纯运行时探测，不 import Capacitor）
    try {
      const capApp = w.Capacitor?.Plugins?.App;
      if (capApp && typeof capApp.addListener === 'function' && bridge.__capBackBound !== true) {
        bridge.__capBackBound = true;
        capApp.addListener('backButton', () => { bridge.handleBackAction(); });
      }
    } catch (_) { /* 非 Capacitor 环境忽略 */ }
  }

  activeRuntimeCleanup = () => {
    cleanupGuards();
    cleanupAudio();
    if (w && w.WulaiPlatform === bridge) {
      try { delete w.WulaiPlatform; } catch (_) { w.WulaiPlatform = undefined; }
    }
    platformBridgeState.backHandlers = [];
    platformBridgeState.lifecycleHandlers = [];
    platformBridgeState.adapter = null;
    activeRuntimeCleanup = null;
  };
  return activeRuntimeCleanup;
}

/** 仅供测试重置单例状态 */
export function _resetPlatformRuntimeForTest() {
  if (activeRuntimeCleanup) activeRuntimeCleanup();
}
