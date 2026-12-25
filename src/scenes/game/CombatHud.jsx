import { useEffect, useState } from 'react';
import { moveOf } from './skills';
import { HERO_NAME } from '../../config/lore';
import { LEVEL_MAX, POTIONS, combat, liveStats, usePotion } from './stores/combatStore';
import EteruHotbar from './ui/EteruHotbar';

/**
 * 人物信息：头像 + 血蓝 + 等级经验 + 攻防武器 + Q 键血药（位于 MapHudHeader 下方）。
 * 100ms 读一次 combatStore，和右上角氮气面板同一套路。
 * 点头像打开系统菜单。PC 也可以按 Esc。见 SystemMenu.jsx。
 */

/** 头部特写：黑色蓬松短发、无墨镜，呼应首屏原画。点一下打开系统菜单 */
function Avatar({ onOpen, mobileCompact }) {
  return (
    <button
      type="button"
      className="av"
      aria-label={`${HERO_NAME} · 打开系统菜单`}
      title={mobileCompact ? '系统菜单' : '系统菜单（Esc）'}
      onClick={onOpen}
    >
      <svg viewBox="0 0 64 64" aria-hidden>
        <defs>
          <linearGradient id="av-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4a5d6e" />
            <stop offset="1" stopColor="#222c36" />
          </linearGradient>
          <linearGradient id="av-skin" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#efc29c" />
            <stop offset="1" stopColor="#c99272" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#av-bg)" />
        {/* 红色外套领口 */}
        <path d="M8 64 C10 53 19 49 22 48 L42 48 C45 49 54 53 56 64 Z" fill="#b83a25" />
        <path d="M24 48 L32 58 L40 48 L36 46 L28 46 Z" fill="#1d1f25" />
        {/* 耳朵 + 脸 */}
        <ellipse cx="15" cy="36" rx="2.8" ry="4.2" fill="#c99272" />
        <ellipse cx="49" cy="36" rx="2.8" ry="4.2" fill="#c99272" />
        <path d="M16 28 C16 15 48 15 48 28 V37 C48 48 41 55 32 55 C23 55 16 48 16 37 Z" fill="url(#av-skin)" />
        {/* 黑色蓬松短发 + 碎刘海 */}
        <path
          d="M12 35 C10 24 13 14 20 9 L24 6 L27 9 L32 5 L36 9 L42 7 L46 12 C53 17 55 26 52 35 L48 30 L46 23 L40 27 L37 20 L31 26 L27 19 L22 26 L17 22 L17 31 Z"
          fill="#17130f"
        />
        {/* 眉毛 */}
        <path d="M21 28 L28 29.2 M36 29.2 L43 28" stroke="#1a1410" strokeWidth="1.9" fill="none" strokeLinecap="round" />
        {/* 眼睛 */}
        <ellipse cx="24.5" cy="33.2" rx="3.1" ry="1.7" fill="#f3eee7" />
        <ellipse cx="39.5" cy="33.2" rx="3.1" ry="1.7" fill="#f3eee7" />
        <circle cx="24.7" cy="33.2" r="1.55" fill="#3b261a" />
        <circle cx="39.3" cy="33.2" r="1.55" fill="#3b261a" />
        <circle cx="24.2" cy="32.7" r="0.45" fill="#fffaf3" />
        <circle cx="38.8" cy="32.7" r="0.45" fill="#fffaf3" />
        {/* 鼻子 + 嘴 */}
        <path d="M32 35 L31.4 40 L33 41" stroke="#b47f68" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <path d="M27.8 45.8 Q32 47.3 36.2 45.8" stroke="#8a4d42" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </svg>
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

export default function CombatHud({ mobileCompact = false, onOpenMenu }) {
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

  return (
    <>
    <div
      className={`chud${combat.hurt > 0 ? ' hit' : ''}${combat.dead ? ' down' : ''}${
        folded ? ' chud--folded' : ''
      }${mobileCompact ? ' chud--mobile' : ''}`}
    >
      <Avatar onOpen={onOpenMenu} mobileCompact={mobileCompact} />
      <div className="chud-main">
        <button
          type="button"
          className="chud-fold-toggle"
          aria-expanded={!folded}
          onClick={() => setFolded((f) => !f)}
        >
          {!folded ? (
            <>
              <b>{HERO_NAME}</b>
              <span>
                Lv.{combat.level}
                {combat.level >= LEVEL_MAX ? ' MAX' : ''}
              </span>
            </>
          ) : (
            <span className="chud-fold-toggle__hint">人物</span>
          )}
          <span className="chud-fold-toggle__chev" aria-hidden>
            {folded ? '▸' : '▾'}
          </span>
        </button>
        <div className="chud-bars">
          <div className="chud-bar hp">
            <i style={{ width: `${Math.max(0, hp) * 100}%` }} />
            <em>
              {Math.ceil(combat.hp)} / {s.maxHp}
            </em>
          </div>
          <div className="chud-bar mp">
            <i style={{ width: `${Math.max(0, mp) * 100}%` }} />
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
              <span>攻 {s.atk}</span>
              <span>防 {s.def}</span>
              <span className="chud-wep">{s.weaponName}</span>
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
            <b
              className={`hp${quickCount ? ' own' : ''}`}
              title={`${quickPot.name} · ${(quickPot.kind || 'hp') === 'mp' ? `回蓝 +${quickPot.mp}` : `回血 +${quickPot.hp}`}（点头像在背包里换）`}
              onClick={() => usePotion()}
            >
              Q {quickPot.name} ×{quickCount}
            </b>
          </div>
        </div>
      )}
    </div>
    <EteruHotbar mobileCompact={mobileCompact} />
    </>
  );
}
