// 《武来》PC 离线桌面壳（Electron 主进程）
// - 自定义安全源 app://wulai：把包内 dist-apk 作为本地 HTTP 同源服务提供（支持 fetch/XHR/GLTFLoader/视频 Range），
//   与手机 APK 的 https://localhost 根路径结构完全一致，复用同一份 dist-apk 产物，全十章资源离线内嵌零联网；
// - 窗口 / 全屏：原生窗口框支持标题栏拖拽、边框任意拉伸、最大化/最小化；F11 与「视图」菜单或系统菜单按钮切全屏；
// - 安全默认：contextIsolation=true、nodeIntegration=false、sandbox=true，preload 仅暴露最小桌面桥接口。
import { app, BrowserWindow, Menu, ipcMain, net, protocol } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 开发（npx electron desktop）与打包（app.asar/desktop/main.mjs）下，dist-apk 都位于 __dirname 的上一级
const DIST_DIR = path.resolve(__dirname, '../dist-apk');
const PROTOCOL_SCHEME = 'app';
const APP_ORIGIN = `${PROTOCOL_SCHEME}://wulai`;

protocol.registerSchemesAsPrivileged([
  {
    scheme: PROTOCOL_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      codeCache: true,
      corsEnabled: true,
    },
  },
]);

function resolveOfflineFile(urlString) {
  let pathname;
  try {
    const u = new URL(urlString);
    if (u.protocol !== `${PROTOCOL_SCHEME}:`) return null;
    pathname = decodeURIComponent(u.pathname || '/');
  } catch {
    return null;
  }
  if (!pathname || pathname === '/') pathname = '/index.html';
  const cleanRel = pathname.replace(/^\/+/, '');
  const fullPath = path.resolve(DIST_DIR, cleanRel);
  // 防目录穿越
  if (fullPath !== DIST_DIR && !fullPath.startsWith(DIST_DIR + path.sep)) return null;
  return fullPath;
}

async function handleOfflineProtocol(request) {
  const filePath = resolveOfflineFile(request.url);
  if (!filePath) {
    return new Response('Forbidden', { status: 403 });
  }
  const headers = new Headers();
  // 视频 MP4 拖动进度条依赖 Range 请求；透传给 Electron net.fetch 以返回 206 流式响应
  const range = request.headers.get('range');
  if (range) headers.set('Range', range);
  return net.fetch(pathToFileURL(filePath).toString(), { headers });
}

let mainWindow = null;

function createMainWindow() {
  const iconPath = path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 800,
    minHeight: 450,
    title: `武来 v${app.getVersion()}`,
    backgroundColor: '#141c26',
    show: false,
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  const win = mainWindow;
  // 保持窗口标题固定为「武来 v<版本>」（不随页面 document.title 变化）
  win.webContents.on('page-title-updated', (e) => e.preventDefault());

  const notifyFs = () => {
    if (!win.isDestroyed()) win.webContents.send('wulai:fullscreen-changed', win.isFullScreen());
  };
  win.on('enter-full-screen', notifyFs);
  win.on('leave-full-screen', notifyFs);

  let shown = false;
  const showOnce = () => {
    if (shown || win.isDestroyed()) return;
    shown = true;
    win.show();
    if (process.env.WULAI_SMOKE === '1') win.focus();
  };
  win.once('ready-to-show', showOnce);
  setTimeout(showOnce, 8000);

  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  // F11 与 Mac 标准全屏快捷键 Ctrl+Cmd+F 切换全屏（统一防抖防双重翻转；Mac 原生全屏下 Esc 由系统保留给前台应用）
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    const isF11Key = input.key === 'F11';
    const isMacFsKey = Boolean(input.control && input.meta && String(input.key || '').toLowerCase() === 'f');
    if (isF11Key || isMacFsKey) {
      event.preventDefault();
      toggleFullscreen();
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${APP_ORIGIN}/`)) event.preventDefault();
  });

  win.loadURL(`${APP_ORIGIN}/index.html`);
  return win;
}

let lastFsToggleAt = 0;
function toggleFullscreen() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const now = Date.now();
  // 防重：before-input-event 与 preload keydown 会对同一次按键各触发一次，350ms 内只翻转一次
  if (now - lastFsToggleAt < 350) return mainWindow.isFullScreen();
  lastFsToggleAt = now;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
  return mainWindow.isFullScreen();
}

function buildMenu() {
  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    {
      label: '视图',
      submenu: [
        { label: process.platform === 'darwin' ? '切换全屏（Ctrl+Cmd+F）' : '切换全屏（F11）', click: () => toggleFullscreen() },
        {
          label: '退出全屏',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
          },
        },
        {
          label: '恢复默认窗口大小 (1366×820)',
          click: () => {
            if (!mainWindow || mainWindow.isDestroyed()) return;
            if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
            mainWindow.setSize(1366, 820);
            mainWindow.center();
          },
        },
        { type: 'separator' },
        { label: process.platform === 'darwin' ? '退出游戏（⌘Q）' : '退出游戏（Ctrl+Q）', click: () => app.quit() },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  protocol.handle(PROTOCOL_SCHEME, handleOfflineProtocol);

  ipcMain.handle('wulai:get-info', () => ({
    isDesktop: true,
    platform: process.platform,
    version: app.getVersion(),
  }));
  ipcMain.handle('wulai:toggle-fullscreen', () => {
    toggleFullscreen();
    return mainWindow && !mainWindow.isDestroyed() ? mainWindow.isFullScreen() : false;
  });
  ipcMain.handle('wulai:set-fullscreen', (_e, flag) => {
    lastFsToggleAt = Date.now();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setFullScreen(Boolean(flag));
    return mainWindow && !mainWindow.isDestroyed() ? mainWindow.isFullScreen() : false;
  });
  // 仅自动化验收时（WULAI_SMOKE=1）暴露窗口尺寸读写，正式运行包不注册这两个通道
  if (process.env.WULAI_SMOKE === '1') {
    ipcMain.handle('wulai:smoke-set-bounds', (_e, b) => {
      if (!mainWindow || mainWindow.isDestroyed()) return null;
      if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
      mainWindow.setBounds({ x: b.left ?? 40, y: b.top ?? 40, width: b.width, height: b.height });
      return { bounds: mainWindow.getBounds(), inner: mainWindow.getContentSize() };
    });
    ipcMain.handle('wulai:smoke-get-bounds', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return null;
      return { bounds: mainWindow.getBounds(), inner: mainWindow.getContentSize(), isFullScreen: mainWindow.isFullScreen() };
    });
  }

  ipcMain.handle('wulai:is-fullscreen', () => (
    mainWindow && !mainWindow.isDestroyed() ? mainWindow.isFullScreen() : false
  ));

  ipcMain.handle('wulai:quit-app', () => {
    app.quit();
    return true;
  });

  buildMenu();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 允许 Chromium 在部分无 GPU/老显卡机器上用软件 WebGL 兜底渲染
app.commandLine.appendSwitch('ignore-gpu-blocklist');
