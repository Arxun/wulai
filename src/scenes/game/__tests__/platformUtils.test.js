import { describe, expect, it, afterEach, vi } from 'vitest';
import {
  detectPlatformRuntime,
  isEditableTarget,
  installBrowserDefaultGuards,
  installAudioUnlockBridge,
  registerWebAudioContext,
  installPlatformRuntime,
  handleBackAction,
  isLocalStorageAvailable,
  getSafeWebStorage,
  _resetPlatformRuntimeForTest,
} from '../../../lib/platformUtils';

/** 纯 Node 内建 EventTarget 实现的轻量 FakeDOM（无需 jsdom，不动依赖与 package-lock） */
function makeFakeEnv({ hostname = 'example.com', ua = 'Mozilla/5.0 Chrome/120' } = {}) {
  const elementsById = new Map();

  function makeClassList() {
    const set = new Set();
    return {
      add(...cs) { for (const c of cs) set.add(c); },
      remove(...cs) { for (const c of cs) set.delete(c); },
      toggle(c, force) {
        const want = force === undefined ? !set.has(c) : Boolean(force);
        if (want) set.add(c); else set.delete(c);
        return want;
      },
      contains(c) { return set.has(c); },
    };
  }

  function makeNode(tagName = 'DIV') {
    const n = new EventTarget();
    n.tagName = tagName.toUpperCase();
    n.parentNode = null;
    n.children = [];
    n._attrs = {};
    n.classList = makeClassList();
    n.style = { _map: new Map(), setProperty(k, v) { this._map.set(k, v); } };
    n.getAttribute = (k) => (k in n._attrs ? n._attrs[k] : null);
    n.setAttribute = (k, v) => { n._attrs[k] = String(v); };
    n.appendChild = (c) => {
      n.children.push(c);
      c.parentNode = n;
      if (c.id) elementsById.set(c.id, c);
      return c;
    };
    n.removeChild = (c) => {
      n.children = n.children.filter((x) => x !== c);
      if (c.id) elementsById.delete(c.id);
      c.parentNode = null;
      return c;
    };
    n.closest = (sel) => {
      if (sel.includes('input') && (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT')) return n;
      if (sel.includes('contenteditable') && n.getAttribute('contenteditable') === 'true') return n;
      return null;
    };
    n.getClientRects = () => [{}];
    n.click = () => { n._clicked = (n._clicked || 0) + 1; };
    return n;
  }

  const documentElement = makeNode('HTML');
  const head = makeNode('HEAD');
  const doc = new EventTarget();
  doc.documentElement = documentElement;
  doc.head = head;
  doc.createElement = (tag) => {
    const el = makeNode(tag);
    let _id = '';
    Object.defineProperty(el, 'id', {
      get() { return _id; },
      set(v) { _id = v; elementsById.set(v, el); },
    });
    return el;
  };
  doc.getElementById = (id) => elementsById.get(id) || null;
  doc.querySelector = () => null;
  doc.getSelection = () => ({ anchorNode: null });

  const win = new EventTarget();
  win.document = doc;
  win.navigator = { userAgent: ua, maxTouchPoints: 0 };
  win.location = { hostname };
  win.innerHeight = 800;
  win.CustomEvent = CustomEvent;

  const fireOnDoc = (type, targetNode, extra = {}) => {
    const ev = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'target', { value: targetNode, configurable: true });
    for (const [k, v] of Object.entries(extra)) Object.defineProperty(ev, k, { value: v, configurable: true });
    doc.dispatchEvent(ev);
    return ev;
  };

  return { win, doc, documentElement, makeNode, fireOnDoc };
}

afterEach(() => {
  _resetPlatformRuntimeForTest();
});

describe('统一平台 utils：识别、默认事件治理与 APK/EXE 预留能力', () => {
  it('平台识别：iOS 微信、PC 微信、Android 微信、Electron、Capacitor 与普通 Chrome 准确区分', () => {
    const iosWx = makeFakeEnv({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 MicroMessenger/8.0.49' });
    const p1 = detectPlatformRuntime({ win: iosWx.win });
    expect(p1.os).toBe('ios');
    expect(p1.isWeChat).toBe(true);
    expect(p1.isWeChatPC).toBe(false);

    const pcWx = makeFakeEnv({ ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) MicroMessenger/3.9.5 WindowsWechat' });
    const p2 = detectPlatformRuntime({ win: pcWx.win });
    expect(p2.isWeChat).toBe(true);
    expect(p2.isWeChatPC).toBe(true);

    const electron = makeFakeEnv({ ua: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0.0.0 Electron/28.0.0' });
    const p3 = detectPlatformRuntime({ win: electron.win });
    expect(p3.shellType).toBe('electron');
    expect(p3.isNativeShell).toBe(true);

    const capEnv = makeFakeEnv({ ua: 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile' });
    capEnv.win.Capacitor = { isNativePlatform: () => true };
    const p4 = detectPlatformRuntime({ win: capEnv.win });
    expect(p4.shellType).toBe('capacitor');
    expect(p4.isNativeShell).toBe(true);

    const plain = makeFakeEnv({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0.0.0 Safari/537.36' });
    const p5 = detectPlatformRuntime({ win: plain.win });
    expect(p5.isWeChat).toBe(false);
    expect(p5.shellType).toBe('web');
    expect(p5.isNativeShell).toBe(false);
  });

  it('事件治理全模式生效且输入白名单放行；普通滚轮不拦、Ctrl+滚轮拦截；卸载后完全恢复', () => {
    const { win, documentElement, makeNode, fireOnDoc } = makeFakeEnv({ hostname: 'localhost' });
    const textDiv = makeNode('DIV');
    const input = makeNode('INPUT');
    expect(isEditableTarget(textDiv)).toBe(false);
    expect(isEditableTarget(input)).toBe(true);

    const uninstall = installBrowserDefaultGuards({}, win);
    expect(documentElement.classList.contains('platform-guard-on')).toBe(true);

    // 非输入区域：右键、框选、复制、拖拽全禁
    expect(fireOnDoc('contextmenu', textDiv).defaultPrevented).toBe(true);
    expect(fireOnDoc('selectstart', textDiv).defaultPrevented).toBe(true);
    expect(fireOnDoc('copy', textDiv).defaultPrevented).toBe(true);
    expect(fireOnDoc('dragstart', textDiv).defaultPrevented).toBe(true);

    // 输入白名单：右键、选中、复制全部放行（不被 preventDefault）
    expect(fireOnDoc('contextmenu', input).defaultPrevented).toBe(false);
    expect(fireOnDoc('selectstart', input).defaultPrevented).toBe(false);
    expect(fireOnDoc('copy', input).defaultPrevented).toBe(false);

    // 滚轮：普通滚轮（菜单滚动）不拦，Ctrl+滚轮（页面缩放）拦截
    expect(fireOnDoc('wheel', textDiv, { ctrlKey: false }).defaultPrevented).toBe(false);
    expect(fireOnDoc('wheel', textDiv, { ctrlKey: true }).defaultPrevented).toBe(true);

    // 多指 touchmove 拦截（防缩放），单指 touchmove 放行（保菜单列表滚动与自定义摇杆）
    expect(fireOnDoc('touchmove', textDiv, { touches: [{}, {}] }).defaultPrevented).toBe(true);
    expect(fireOnDoc('touchmove', textDiv, { touches: [{}] }).defaultPrevented).toBe(false);

    // 开发环境（localhost）auto 模式默认放行 F5 刷新便于调试
    expect(fireOnDoc('keydown', textDiv, { code: 'F5', key: 'F5', ctrlKey: false }).defaultPrevented).toBe(false);

    uninstall();
    expect(documentElement.classList.contains('platform-guard-on')).toBe(false);
    // 卸载后右键不再被拦
    expect(fireOnDoc('contextmenu', textDiv).defaultPrevented).toBe(false);
  });

  it('原生壳与生产非 dev 默认拦截 F5 / Ctrl+R 防误刷新丢进度', () => {
    const prod = makeFakeEnv({ hostname: 'game.example.com' });
    const uninstall = installBrowserDefaultGuards({ blockReloadKeys: 'auto' }, prod.win);
    expect(prod.fireOnDoc('keydown', prod.makeNode('DIV'), { code: 'F5', key: 'F5', ctrlKey: false }).defaultPrevented).toBe(true);
    expect(prod.fireOnDoc('keydown', prod.makeNode('DIV'), { code: 'KeyR', key: 'r', ctrlKey: true }).defaultPrevented).toBe(true);
    uninstall();

    const cap = makeFakeEnv({ hostname: 'localhost' });
    cap.win.Capacitor = { isNativePlatform: () => true };
    const u2 = installBrowserDefaultGuards({ blockReloadKeys: 'auto' }, cap.win);
    expect(cap.fireOnDoc('keydown', cap.makeNode('DIV'), { code: 'F5', key: 'F5', ctrlKey: false }).defaultPrevented).toBe(true);
    u2();
  });

  it('WebAudio 首次手势解锁桥：首次 pointerdown 触发 resume 并自动解绑', () => {
    const { win, fireOnDoc, makeNode } = makeFakeEnv();
    const fakeCtx = { state: 'suspended', resume: vi.fn(() => Promise.resolve()) };
    const unreg = registerWebAudioContext(fakeCtx);
    const cleanup = installAudioUnlockBridge(win);
    fireOnDoc('pointerdown', makeNode('DIV'));
    expect(fakeCtx.resume).toHaveBeenCalledTimes(1);
    // 第二次手势不再重复触发（已解锁并解绑）
    fireOnDoc('pointerdown', makeNode('DIV'));
    expect(fakeCtx.resume).toHaveBeenCalledTimes(1);
    cleanup();
    unreg();
  });

  it('APK/EXE 桥 window.WulaiPlatform：硬件返回键先关菜单/开关菜单、支持返回栈优先拦截与 adapter 调用回退', () => {
    const env = makeFakeEnv({ ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile' });
    const closeBtn = env.makeNode('BUTTON');
    const avatarBtn = env.makeNode('BUTTON');
    env.doc.querySelector = (sel) => {
      if (sel.includes('.sysmenu__close')) return closeBtn;
      if (sel.includes('button.av')) return avatarBtn;
      return null;
    };

    const cleanup = installPlatformRuntime({ guards: { blockReloadKeys: false } }, env.win);
    try {
      const bridge = env.win.WulaiPlatform;
      expect(bridge).toBeTruthy();
      expect(bridge.info.os).toBe('android');

      // 自定义返回栈优先级最高：返回 true 时不碰 DOM 菜单按钮
      const unregBack = bridge.registerBackHandler(() => true);
      expect(bridge.handleBackAction()).toBe(true);
      expect(closeBtn._clicked || 0).toBe(0);
      unregBack();

      // 菜单未开时：点击头像按钮打开菜单（关闭按钮存在不可见但 closeBtn 默认 getClientRects 返回 [{}]，因此把 closeBtn 设为不可见）
      closeBtn.getClientRects = () => [];
      closeBtn.classList.remove('sysmenu-open');
      const rOpen = bridge.handleBackAction();
      expect(rOpen).toBe(true);
      expect(avatarBtn._clicked).toBe(1);

      // 菜单开着（sysmenu-open 类存在）时：点击正规关闭按钮
      env.documentElement.classList.add('sysmenu-open');
      const rClose = bridge.handleBackAction();
      expect(rClose).toBe(true);
      expect(closeBtn._clicked).toBe(1);
      env.documentElement.classList.remove('sysmenu-open');

      // 无可识别按钮时返回 false 交给壳处理；原生 adapter 注册后能调通原生方法
      env.doc.querySelector = () => null;
      expect(bridge.handleBackAction()).toBe(false);
      const quitSpy = vi.fn();
      bridge.registerAdapter({ quitApp: quitSpy });
      expect(bridge.quitApp()).toBe(true);
      expect(quitSpy).toHaveBeenCalledTimes(1);

      // Web 回退 vibrate 无 navigator.vibrate 时安全返回 false 不抛错
      expect(bridge.vibrate(20)).toBe(false);
    } finally {
      cleanup();
    }
  });
});

describe('借鉴 GitHub / 官方实践补充的平台安全能力', () => {
  it('localStorage 抛 SecurityError 时自检返回 false，getSafeWebStorage 自动落内存读写不抛错', () => {
    const env = makeFakeEnv();
    const throwingLs = {
      getItem() { throw new Error('SecurityError: Access is denied'); },
      setItem() { throw new Error('SecurityError: Access is denied'); },
      removeItem() { throw new Error('SecurityError: Access is denied'); },
    };
    Object.defineProperty(env.win, 'localStorage', { value: throwingLs, configurable: true });
    expect(isLocalStorageAvailable(env.win)).toBe(false);
    const safe = getSafeWebStorage(env.win);
    expect(() => safe.setItem('save1', '{"hp":100}')).not.toThrow();
    expect(safe.getItem('save1')).toBe('{"hp":100}');
    safe.removeItem('save1');
    expect(safe.getItem('save1')).toBeNull();
  });

  it('WeixinJSBridge 已注入（脚本晚加载）与未注入（监听 WeixinJSBridgeReady）双路径均静默解锁 WebAudio，不自动发声', () => {
    // 路径 A：window.WeixinJSBridge 已存在 -> 立即 resume WebAudio（不自动播 HTMLAudio）
    const a = makeFakeEnv({ ua: 'Mozilla/5.0 (iPhone) MicroMessenger/8.0' });
    a.win.WeixinJSBridge = {};
    const ctxA = { state: 'suspended', resume: vi.fn(() => Promise.resolve()) };
    const unregA = registerWebAudioContext(ctxA);
    const cleanupA = installAudioUnlockBridge(a.win);
    expect(ctxA.resume).toHaveBeenCalledTimes(1);
    cleanupA();
    unregA();

    // 路径 B：桥尚未注入 -> 触发 WeixinJSBridgeReady 事件后才 resume
    const b = makeFakeEnv({ ua: 'Mozilla/5.0 (iPhone) MicroMessenger/8.0' });
    const ctxB = { state: 'suspended', resume: vi.fn(() => Promise.resolve()) };
    const unregB = registerWebAudioContext(ctxB);
    const cleanupB = installAudioUnlockBridge(b.win);
    expect(ctxB.resume).not.toHaveBeenCalled();
    b.fireOnDoc('WeixinJSBridgeReady', b.doc.documentElement);
    expect(ctxB.resume).toHaveBeenCalledTimes(1);
    cleanupB();
    unregB();
  });

  it('原生 storage 适配器优先、生命周期 handleAppStateChange 派发对应事件并回调 handler', async () => {
    const env = makeFakeEnv();
    const cleanup = installPlatformRuntime({ guards: { blockReloadKeys: false } }, env.win);
    try {
      const bridge = env.win.WulaiPlatform;
      const nativeMap = new Map();
      bridge.registerAdapter({
        getStorageItem: async (k) => (nativeMap.has(k) ? nativeMap.get(k) : null),
        setStorageItem: async (k, v) => { nativeMap.set(k, v); },
      });
      await bridge.storage.setItem('slot1', 'native-save');
      expect(nativeMap.get('slot1')).toBe('native-save');
      expect(await bridge.storage.getItem('slot1')).toBe('native-save');

      const states = [];
      const unregLc = bridge.registerLifecycleHandler((active) => states.push(active));
      let pauseEvt = 0, resumeEvt = 0;
      env.win.addEventListener('wulai:app-pause', () => { pauseEvt += 1; });
      env.win.addEventListener('wulai:app-resume', () => { resumeEvt += 1; });
      bridge.handleAppStateChange(false);
      bridge.handleAppStateChange(true);
      expect(states).toEqual([false, true]);
      expect(pauseEvt).toBe(1);
      expect(resumeEvt).toBe(1);
      unregLc();
    } finally {
      cleanup();
    }
  });
});
