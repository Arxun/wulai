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

/**
 * 宣纸墨韵 · 鎏金武侠风系统菜单（背包 / 技能 / 存档 / 记事 / 操作指南）。
 * 挂在 GameHud 内，移动端随整页容器旋转；按钮统一 onClick。打开时暂停世界，关闭恢复。
 */
export default function SystemMenu({ onClose, pc = false }) {
  const [tab, setTab] = useState('bag');
  const [quality, setQuality] = useState(getQualityMode);
  const isDesktop = typeof window !== 'undefined' && Boolean(window.wulaiDesktop?.isDesktop);
  const [isFs, setIsFs] = useState(false);

  useEffect(() => {
    if (!isDesktop || !window.wulaiDesktop) return undefined;
    let alive = true;
    window.wulaiDesktop.isFullscreen?.().then((f) => { if (alive) setIsFs(Boolean(f)); }).catch(() => {});
    const off = window.wulaiDesktop.onFullscreenChange?.((f) => setIsFs(Boolean(f)));
    return () => { alive = false; if (typeof off === 'function') off(); };
  }, [isDesktop]);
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
                onClick={() => { window.wulaiDesktop.toggleFullscreen(); }}
                title="切换窗口 / 全屏（快捷键 F11）"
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
      </div>
    </div>
  );
}
