const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('wulaiDesktop', {
  isDesktop: true,
  platform: process.platform,
  getInfo: () => ipcRenderer.invoke('wulai:get-info'),
  toggleFullscreen: () => ipcRenderer.invoke('wulai:toggle-fullscreen'),
  setFullscreen: (flag) => ipcRenderer.invoke('wulai:set-fullscreen', Boolean(flag)),
  isFullscreen: () => ipcRenderer.invoke('wulai:is-fullscreen'),
  quitGame: () => ipcRenderer.invoke('wulai:quit-app'),
  smokeSetBounds: (b) => ipcRenderer.invoke('wulai:smoke-set-bounds', b),
  smokeGetBounds: () => ipcRenderer.invoke('wulai:smoke-get-bounds'),
  onFullscreenChange: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, flag) => cb(Boolean(flag));
    ipcRenderer.on('wulai:fullscreen-changed', listener);
    return () => ipcRenderer.removeListener('wulai:fullscreen-changed', listener);
  },
});

// 捕获阶段监听 F11（Windows/Linux 通用）与 Mac 标准全屏快捷键 Ctrl+Cmd+F：
// CDP 合成按键和真实键盘按键都会经过 DOM 事件，配合主进程防抖不会重复翻转。
window.addEventListener('keydown', (e) => {
  const isF11 = e.key === 'F11' || e.code === 'F11';
  const isMacFs = e.metaKey && e.ctrlKey && String(e.key || '').toLowerCase() === 'f';
  if (!isF11 && !isMacFs) return;
  e.preventDefault();
  e.stopPropagation();
  if (!e.repeat) ipcRenderer.invoke('wulai:toggle-fullscreen');
}, true);
