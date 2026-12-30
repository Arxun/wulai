import { memo, useEffect, useState } from 'react';
import { moveOf } from './skills';
import { HERO_NAME } from '../../config/lore';
import { LEVEL_MAX, POTIONS, combat, liveStats, usePotion } from './stores/combatStore';
import PcMartialHotbar from './ui/PcMartialHotbar';
import PcQuickPotions from './ui/PcQuickPotions';
import { drinkQuickPotionWithFeedback } from './ui/potionClick';
import { publicUrl } from '../../lib/publicUrl';

/**
 * 人物信息：头像 + 血蓝 + 等级经验 + 攻防武器 + Q 键血药（位于 MapHudHeader 下方）。
 * 100ms 读一次 combatStore，和右上角氮气面板同一套路。
 * 点头像打开系统菜单。PC 也可以按 Esc。见 SystemMenu.jsx。
 */

/** 水墨宣纸胸像令牌框（与剧情对话同源的 expr-calm 裁切像）：点一下打开系统菜单 */
function Avatar({ onOpen, mobileCompact }) {
  return (
    <button
      type="button"
      className="av"
      aria-label={`${HERO_NAME} · 打开系统菜单`}
      title={mobileCompact ? '系统菜单' : '系统菜单（Esc）'}
      onClick={onOpen}
    >
      <span className="av__mat">
        <img className="av__img" src={publicUrl('/portraits/xiaowu/hud-avatar.jpg')} alt="" draggable={false} />
      </span>
    </button>
  );
}

function CdChip({ name, cd }) {
  if (cd <= 0) return null;
  return (
    <span className="chud-cd">
      {name} {Math.ceil(cd)}s
    </span>
  );
}

function CombatHud({ mobileCompact = false, onOpenMenu }) {
  const [tick, setTick] = useState(0);
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  const s = liveStats();
  const hp = s.maxHp ? combat.hp / s.maxHp : 0;
  const mp = s.maxMp ? combat.mp / s.maxMp : 0;
  const xp = s.xpNeed ? combat.xp / s.xpNeed : 1;
  const quickPot = POTIONS[combat.quickPot] || POTIONS.hp;
  const quickCount = combat.pots[quickPot.id] || 0;
  void tick;

  const isZang = combat.weapon === 'zangmen';
  const lowHp = !combat.dead && hp > 0 && hp <= 0.3;

  return (
    <>
      <div
        className={`chud${combat.hurt > 0 ? ' hit' : ''}${combat.dead ? ' down' : ''}${lowHp ? ' chud--lowhp' : ''}${
          folded ? ' chud--folded' : ''
        }${mobileCompact ? ' chud--mobile' : ''}`}
      >
        <Avatar onOpen={onOpenMenu} mobileCompact={mobileCompact} />
        <div className="chud-main">
          <i className="chud-corner chud-corner--tl" aria-hidden="true" />
          <i className="chud-corner chud-corner--tr" aria-hidden="true" />
          <i className="chud-corner chud-corner--bl" aria-hidden="true" />
          <i className="chud-corner chud-corner--br" aria-hidden="true" />
          <button
            type="button"
            className="chud-fold-toggle"
            aria-expanded={!folded}
            onClick={() => setFolded((f) => !f)}
          >
            <span className="chud-name">
              <b>{HERO_NAME}</b>
              <span className="chud-seal" aria-hidden="true">
                武
              </span>
              <em className="chud-lv">
                Lv.{combat.level}
                {combat.level >= LEVEL_MAX ? ' MAX' : ''}
              </em>
            </span>
            <span className="chud-fold-toggle__chev" aria-hidden>
              {folded ? '▸' : '▾'}
            </span>
          </button>
          <div className="chud-bars">
            <div className="chud-bar hp">
              <i style={{ width: `${Math.max(0, Math.min(1, hp)) * 100}%` }} />
              <span className="chud-bar__tag">气血</span>
              <em>
                {Math.ceil(combat.hp)} / {s.maxHp}
              </em>
            </div>
            <div className="chud-bar mp">
              <i style={{ width: `${Math.max(0, Math.min(1, mp)) * 100}%` }} />
              <span className="chud-bar__tag">内力</span>
              <em>
                {Math.ceil(combat.mp)} / {s.maxMp}
              </em>
            </div>
            <div className="chud-bar xp">
              <i style={{ width: `${xp > 0 ? Math.max(2, Math.min(100, xp * 100)) : 0}%` }} />
              <em className="chud-xp-label">
                {combat.level >= LEVEL_MAX
                  ? `Lv.${combat.level} MAX`
                  : folded
                    ? `Lv.${combat.level} · ${Math.floor(combat.xp)}/${s.xpNeed}`
                    : `经验 ${Math.floor(combat.xp)}/${s.xpNeed}`}
              </em>
            </div>
          </div>
          {!folded && (
            <div className="chud-extra">
              <div className="chud-meta">
                <span className="chud-stat">
                  <em>攻</em>
                  {s.atk}
                </span>
                <span className="chud-stat">
                  <em>防</em>
                  {s.def}
                </span>
                <span className={`chud-wep${isZang ? ' chud-wep--zang' : ''}`} title={`当前兵刃：${s.weaponName}`}>
                  <svg viewBox="0 0 16 16" className="chud-wep__ico" aria-hidden="true">
                    <path d="M12.6 1.6 14.4 3.4 6.6 11.2 4.8 9.4z" fill="currentColor" />
                    <path d="M3.2 9.5 6.5 12.8 5.5 13.8 4.9 13.2 2.1 16 1.2 15.1 4 12.3 3.4 11.7z" fill="currentColor" opacity="0.9" />
                  </svg>
                  <span>{s.weaponName}</span>
                </span>
              </div>
              {!mobileCompact && (combat.whirlCd > 0 || combat.wulaiCd > 0) && (
                <div className="chud-cds">
                  <CdChip name={moveOf('whirl').name} cd={combat.whirlCd} />
                  <CdChip name={moveOf('wulai').name} cd={combat.wulaiCd} />
                </div>
              )}
            </div>
          )}
        </div>
        {!mobileCompact && !folded && (
          <div className="chud-side">
            <div className="chud-pots">
              <button
                type="button"
                className={`chud-potion-btn hp${quickCount ? ' own' : ''}${(quickPot.kind || 'hp') === 'mp' ? ' mp' : ''}`}
                title={`${quickPot.name} · ${(quickPot.kind || 'hp') === 'mp' ? `回蓝 +${quickPot.mp}` : `回血 +${quickPot.hp}`}（鼠标点击直接喝，也可按 Q；点头像进背包换绑）`}
                aria-label={`快捷药 ${quickPot.name} 点击服用`}
                onClick={() => drinkQuickPotionWithFeedback()}
              >
                <span className="chud-potion-btn__key">Q</span>
                <span className="chud-potion-btn__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path
                      d="M10 3.4h4v3c0 .8 3.8 2.4 3.8 7.2 0 4.4-2.6 7.4-5.8 7.4s-5.8-3-5.8-7.4c0-4.8 3.8-6.4 3.8-7.2z"
                      fill="rgba(210,179,122,.12)"
                      stroke="currentColor"
                      strokeWidth="1.3"
                    />
                    <path d="M7.2 13.4c1.4-.8 3 .5 4.8-.2 1.7-.6 3 .3 4.8-.4.2 3.7-1.7 6.8-4.8 6.8-3 0-4.8-2.8-4.8-6.2z" fill="#d93b3b" />
                    <rect x="9.5" y="2.1" width="5" height="2.4" rx=".5" fill="#e6c47a" />
                    <path d="M10.3 10.4c-.8.9-1.3 2-1.3 3.4" stroke="rgba(255,255,255,.5)" strokeWidth="1.1" strokeLinecap="round" fill="none" />
                  </svg>
                </span>
                <span className="chud-potion-btn__txt">
                  <b>{quickPot.name}</b>
                  <em>×{quickCount}</em>
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
      <PcMartialHotbar mobileCompact={mobileCompact} />
      <PcQuickPotions mobileCompact={mobileCompact} />
    </>
  );
}

export default memo(CombatHud);
