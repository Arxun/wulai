import { useLayoutEffect, useState } from 'react';
import { world } from './stores/combatStore';
import { GameIcon } from './ui/gameIcons';
import GearBagScreen from './ui/GearBagScreen';
import SkillBindScreen from './ui/SkillBindScreen';
import SaveBookScreen from './ui/SaveBookScreen';
import ControlsGuideScreen from './ui/ControlsGuideScreen';
import JournalScreen from './ui/JournalScreen';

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
