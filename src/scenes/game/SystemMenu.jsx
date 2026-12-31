import { useEffect, useLayoutEffect, useState } from 'react';
import { world, combat } from './stores/combatStore';
import { getQualityMode, setQualityMode, subscribeQualityMode } from './config/perf';
import { hasSu7, subscribeRide } from './story/ride';
import { summonVehicleToPlayer, vehicle } from './vehicles/runtime';
import { GameIcon } from './ui/gameIcons';
import GearBagScreen from './ui/GearBagScreen';
import SkillBindScreen from './ui/SkillBindScreen';
import SaveBookScreen from './ui/SaveBookScreen';
import ControlsGuideScreen from './ui/ControlsGuideScreen';
import JournalScreen from './ui/JournalScreen';
import { version as APP_VERSION } from '../../../package.json';

const TABS = [
  { id: 'bag', label: '背包', icon: 'uiBag' },
  { id: 'skill', label: '技能', icon: 'uiSkill' },
  { id: 'save', label: '存档', icon: 'uiSave' },
  { id: 'journal', label: '记事', icon: 'uiRelic' },
  { id: 'guide', label: '操作指南', icon: 'uiRelic' },
];

/** 显式进入/退出全屏（优先桌面桥 wulaiDesktop，其次平台桥 WulaiPlatform，最后浏览器 Fullscreen API） */
export function setFullscreenMode(flag, win = typeof window !== 'undefined' ? window : null, doc = typeof document !== 'undefined' ? document : null) {
  if (win?.wulaiDesktop?.isDesktop && typeof win.wulaiDesktop.setFullscreen === 'function') {
    return win.wulaiDesktop.setFullscreen(Boolean(flag));
  }
  if (typeof win?.WulaiPlatform?.setFullscreen === 'function') {
    return win.WulaiPlatform.setFullscreen(Boolean(flag));
  }
  if (doc) {
    try {
      if (flag) {
        const req = doc.documentElement?.requestFullscreen || doc.documentElement?.webkitRequestFullscreen;
        return req?.call(doc.documentElement) || false;
      }
      const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
      return exit ? exit.call(doc) : false;
    } catch (_) {
      return false;
    }
  }
  return false;
}

/** 返回标题主界面：通知 App 切回 HomeScreen（App 离开 playing 时会 resetGameSession 清理会话） */
export function returnHomeToTitle(win = typeof window !== 'undefined' ? window : null, onClose) {
  if (win && typeof win.dispatchEvent === 'function' && typeof win.CustomEvent === 'function') {
    win.dispatchEvent(new win.CustomEvent('wulai:return-home'));
  }
  onClose?.();
}

/** 退出游戏：桌面壳走 quitGame 关闭整个应用；网页端退全屏并尝试关标签页（被浏览器拦截返回 false） */
export function performQuitGame(win = typeof window !== 'undefined' ? window : null, doc = typeof document !== 'undefined' ? document : null) {
  if (win?.wulaiDesktop?.isDesktop && typeof win.wulaiDesktop.quitGame === 'function') {
    void win.wulaiDesktop.quitGame();
    return true;
  }
  setFullscreenMode(false, win, doc);
  try { win?.close?.(); } catch (_) { /* 浏览器拦截 */ }
  return false;
}

/**
 * 宣纸墨韵 · 鎏金武侠风系统菜单（背包 / 技能 / 存档 / 记事 / 操作指南）。
 * 挂在 GameHud 内，移动端随整页容器旋转；按钮统一 onClick。打开时暂停世界，关闭恢复。
 */
export default function SystemMenu({ onClose, pc = false }) {
  const [tab, setTab] = useState('bag');
  const [quality, setQuality] = useState(getQualityMode);
  const isDesktop = typeof window !== 'undefined' && Boolean(window.wulaiDesktop?.isDesktop);
  const isMacDesktop = isDesktop && String(window.wulaiDesktop?.platform || '') === 'darwin';
  const [desktopFs, setDesktopFs] = useState(false);
  const [browserFs, setBrowserFs] = useState(() => (
    typeof document !== 'undefined' && Boolean(document.fullscreenElement || document.webkitFullscreenElement)
  ));
  const isFs = Boolean(desktopFs || browserFs);
  // 退出确认与网页退出受限提示：'home' | 'quit' | '' | 'notice'
  const [confirmKind, setConfirmKind] = useState('');

  useEffect(() => {
    if (!isDesktop || !window.wulaiDesktop) return undefined;
    let alive = true;
    window.wulaiDesktop.isFullscreen?.().then((f) => { if (alive) setDesktopFs(Boolean(f)); }).catch(() => {});
    const off = window.wulaiDesktop.onFullscreenChange?.((f) => setDesktopFs(Boolean(f)));
    return () => { alive = false; if (typeof off === 'function') off(); };
  }, [isDesktop]);

  // 浏览器 Fullscreen API 状态同步（网页全屏也能在菜单里一键退出全屏）
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const syncBrowserFs = () => setBrowserFs(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    syncBrowserFs();
    document.addEventListener('fullscreenchange', syncBrowserFs);
    document.addEventListener('webkitfullscreenchange', syncBrowserFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncBrowserFs);
      document.removeEventListener('webkitfullscreenchange', syncBrowserFs);
    };
  }, []);

  const setFs = (flag) => {
    try {
      const r = setFullscreenMode(flag);
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch (_) { /* 忽略不支持 Fullscreen API 的环境 */ }
  };

  const returnHome = () => returnHomeToTitle(window, onClose);

  const quitGame = () => {
    const quitByShell = performQuitGame(window, document);
    if (!quitByShell) setConfirmKind('notice');
  };
  const [carSnap, setCarSnap] = useState(() => ({ owned: hasSu7(), inCar: Boolean(vehicle.inCar) }));

  useEffect(() => subscribeQualityMode(() => setQuality(getQualityMode())), []);
  useEffect(() => {
    const syncCar = () => setCarSnap({ owned: hasSu7(), inCar: Boolean(vehicle.inCar) });
    const unsub = subscribeRide(syncCar);
    const id = setInterval(syncCar, 600);
    return () => { unsub(); clearInterval(id); };
  }, []);

  const onSummonCar = () => {
    summonVehicleToPlayer(world.x, world.z, world.yaw);
    void combat;
    // 召唤后关闭系统菜单恢复世界：车位置/贴地与主角近身检测在恢复帧立即生效，toast 直接可见
    onClose?.();
  };

  useLayoutEffect(() => {
    world.paused = true;
    const html = document.documentElement;
    html.classList.add('sysmenu-open');
    return () => {
      world.paused = false;
      html.classList.remove('sysmenu-open');
    };
  }, []);

  return (
    <div className="sysmenu sysmenu--inkpaper" role="dialog" aria-modal="true" aria-label="系统菜单">
      <div className="paper-shell">
        <i className="paper-corner paper-corner--tl" aria-hidden="true" />
        <i className="paper-corner paper-corner--tr" aria-hidden="true" />
        <i className="paper-corner paper-corner--bl" aria-hidden="true" />
        <i className="paper-corner paper-corner--br" aria-hidden="true" />

        <header className="sysmenu__head paper-head">
          <div className="paper-brand">
            <b className="sysmenu__title paper-logo">系 统</b>
            <span className="paper-seal">武来</span>
            <span className="sysmenu-version" aria-label={`版本号 v${APP_VERSION}`} title={`武来 · 离线版 v${APP_VERSION}`}>v{APP_VERSION}</span>
            <span className="sysmenu__pause paper-pause">战斗已暂停</span>
          </div>
          <nav className="sysmenu__tabs paper-nav" role="tablist" aria-label="系统分类" style={{ flexWrap: 'nowrap' }}>
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`sysmenu__tab paper-nav__btn${tab === t.id ? ' is-on' : ''}`}
                onClick={() => setTab(t.id)}
              >
                <GameIcon name={t.icon} className="paper-nav__icon" />
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
          <div className="paper-closebox">
            {isDesktop && window.wulaiDesktop && (
              <button
                type="button"
                className={`sys-quality-btn sys-fullscreen-btn${isFs ? ' is-on' : ''}`}
                aria-pressed={isFs}
                onClick={() => setFs(!isFs)}
                title={isFs ? '点击退出全屏回到窗口（Mac：Ctrl+Cmd+F；Win：F11）' : '点击进入全屏（Mac：Ctrl+Cmd+F；Win：F11）'}
              >
                {isFs ? '窗口' : '全屏'}
              </button>
            )}
            <div className="sys-quality-switch" role="group" aria-label="画质切换" title="高清：更高渲染分辨率、贴图与阴影（离线 APK 默认）；流畅：省电省显存防发热掉帧，切换即时生效">
              <button type="button" className={`sys-quality-btn${quality === 'low' ? ' is-on' : ''}`} aria-pressed={quality === 'low'} onClick={() => setQualityMode('low')}>流畅</button>
              <button type="button" className={`sys-quality-btn${quality === 'high' ? ' is-on' : ''}`} aria-pressed={quality === 'high'} onClick={() => setQualityMode('high')}>高清</button>
            </div>
            {carSnap.owned && !carSnap.inCar && (
              <button type="button" className="paper-btn sys-summon-car-btn" onClick={onSummonCar} title="把 SU7 召唤到你身边的空地（户外山路可用，召唤后自动关闭菜单方便直接上车）">
                召唤车辆
              </button>
            )}
            {pc && <span className="sysmenu__hint paper-esc">Esc 关闭</span>}
            <button type="button" className="sysmenu__close paper-close" onClick={onClose}>
              关闭
            </button>
          </div>
        </header>

        <div className="paper-body">
          {tab === 'bag' && <GearBagScreen pc={pc} />}
          {tab === 'skill' && <SkillBindScreen pc={pc} />}
          {tab === 'save' && <SaveBookScreen onClose={onClose} />}
          {tab === 'journal' && <JournalScreen pc={pc} />}
          {tab === 'guide' && <ControlsGuideScreen />}
        </div>

        {(pc || isDesktop || isFs) && (
          <footer className="sysmenu-exitbar" aria-label="全屏与退出">
            {confirmKind === 'home' ? (
              <div className="sysmenu-exitbar__confirm" role="group" aria-label="确认返回主界面">
                <span className="sysmenu-exitbar__tip">返回标题主界面？未手动保存的进度会丢失（可先到「存档」页保存）。</span>
                <button type="button" className="sysmenu-exitbar__btn is-gold" onClick={returnHome}>确认返回</button>
                <button type="button" className="sysmenu-exitbar__btn" onClick={() => setConfirmKind('')}>取消</button>
              </div>
            ) : confirmKind === 'quit' ? (
              <div className="sysmenu-exitbar__confirm" role="group" aria-label="确认退出游戏">
                <span className="sysmenu-exitbar__tip">确定退出游戏{isDesktop ? '并关闭窗口' : ''}？未手动保存的进度会丢失。</span>
                <button type="button" className="sysmenu-exitbar__btn is-danger" onClick={quitGame}>确认退出游戏</button>
                <button type="button" className="sysmenu-exitbar__btn" onClick={() => setConfirmKind('')}>取消</button>
              </div>
            ) : confirmKind === 'notice' ? (
              <div className="sysmenu-exitbar__confirm" role="group" aria-label="网页退出提示">
                <span className="sysmenu-exitbar__tip">浏览器不允许网页直接关闭标签页：请按 {isMacDesktop || (typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || '')) ? 'Cmd + W' : 'Ctrl + W'} 关闭本页，或点右侧「返回主界面」。</span>
                <button type="button" className="sysmenu-exitbar__btn" onClick={() => setConfirmKind('')}>知道了</button>
              </div>
            ) : (
              <>
                <span className="sysmenu-exitbar__tip">
                  {isFs
                    ? (isMacDesktop ? '当前为全屏模式：按 Ctrl + ⌘ + F 或点右侧「退出全屏」回到窗口（Esc 在全屏下只开关本菜单）' : '当前为全屏模式：按 F11 或点右侧「退出全屏」回到窗口')
                    : (isMacDesktop ? '全屏快捷键：Control + Command + F（Mac 的 F11 默认是音量键）' : '全屏快捷键：F11（也可按 Esc 打开本菜单切换）')}
                </span>
                <div className="sysmenu-exitbar__actions">
                  <button
                    type="button"
                    className={`sysmenu-exitbar__btn sysmenu-exitbar__fs-btn${isFs ? ' is-gold' : ''}`}
                    onClick={() => setFs(!isFs)}
                  >
                    {isFs ? '退出全屏' : '进入全屏'}
                  </button>
                  <button type="button" className="sysmenu-exitbar__btn sysmenu-exitbar__home-btn" onClick={() => setConfirmKind('home')}>
                    返回主界面
                  </button>
                  <button type="button" className="sysmenu-exitbar__btn sysmenu-exitbar__quit-btn is-danger-outline" onClick={() => setConfirmKind('quit')}>
                    退出游戏
                  </button>
                </div>
              </>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}
