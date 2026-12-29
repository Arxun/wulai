import { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { combat, world, usePotion, POTIONS, liveStats } from '../stores/combatStore';
import { vehicle } from '../vehicles/runtime';
import { story } from '../story/storyStore';
import { cutscene } from '../story/cutsceneStore';
import { drinkQuickPotionWithFeedback } from './potionClick';

/**
 * PC 右下角双药品快捷图标（仅 PC 桌面端渲染；手机端继续走原移动端快捷药 UI）。
 * - 槽 1（Q）：现有 quickPot 快捷药（默认血药，背包可换绑），点击或按 Q 喝；
 * - 槽 2（X）：一键回蓝药，优先喝清心露，清心露喝完时自动用凝神露，点击或按 X 喝。
 */

export function pickQuickMpPotion(pots = {}) {
  if ((pots.mp || 0) > 0) return 'mp';
  if ((pots.mpBig || 0) > 0) return 'mpBig';
  return 'mp';
}

export function drinkMpPotionWithFeedback() {
  const id = pickQuickMpPotion(combat.pots);
  const pot = POTIONS[id];
  if (combat.dead || !pot) return false;
  if ((combat.pots[id] || 0) <= 0) {
    combat.toast = '蓝药喝完了 · 清心露可在材料页用松针与清水合成';
    combat.toastAge = 2.4;
    return false;
  }
  const ok = usePotion(id);
  if (!ok) {
    const s = liveStats();
    const full = combat.mp >= s.maxMp - 0.5;
    combat.toast = full ? '内力正满着，先留着蓝药应急吧' : `${pot.name}暂时喝不了`;
    combat.toastAge = 2.0;
  }
  return ok;
}

/** 蓝药快捷键 X 是否应当响应（抽纯函数便于单测：排除输入框、修饰键、对话/CG/暂停/车内/死亡态）。 */
export function shouldHandleBluePotionKey(eLike, state) {
  if (!eLike || eLike.code !== 'KeyX') return false;
  if (eLike.repeat || eLike.metaKey || eLike.ctrlKey || eLike.altKey) return false;
  const tag = eLike.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
  const s = state || {};
  if (s.paused || s.talkId || s.choices || s.cutscene || s.inCar || s.dead) return false;
  return true;
}

function PotionBottleSvg({ mp = false }) {
  const liquid = mp ? '#3f9dff' : '#e04343';
  const hi = mp ? '#a8dcff' : '#ffc4b8';
  return (
    <svg viewBox="0 0 24 24" className="pc-quick-potion__icon" aria-hidden="true">
      <path
        d="M10 3.2h4v3.1c0 .8 3.8 2.4 3.8 7.2 0 4.4-2.6 7.4-5.8 7.4s-5.8-3-5.8-7.4c0-4.8 3.8-6.4 3.8-7.2z"
        fill="rgba(220,230,255,.08)"
        stroke="currentColor"
        strokeWidth="1.35"
      />
      <path
        d="M7.1 13.1c1.4-.7 3 .5 4.9-.2 1.7-.6 3 .3 4.9-.4.2 3.8-1.7 6.8-4.9 6.8-3 0-4.9-2.9-4.9-6.2z"
        fill={liquid}
      />
      <rect x="9.4" y="1.9" width="5.2" height="2.5" rx=".6" fill="#e8c884" />
      <path d="M10.2 10.3c-.7.9-1.1 1.9-1.1 3.2" stroke={hi} strokeWidth="1.2" strokeLinecap="round" fill="none" opacity=".8" />
    </svg>
  );
}

function PcQuickPotions({ mobileCompact = false }) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (mobileCompact) return undefined;
    const id = setInterval(() => {
      if (world.paused) return;
      setTick((t) => t + 1);
    }, 80);
    return () => clearInterval(id);
  }, [mobileCompact]);

  useEffect(() => {
    if (mobileCompact || typeof window === 'undefined') return undefined;
    const onKey = (e) => {
      if (!shouldHandleBluePotionKey(e, {
        paused: world.paused,
        talkId: story.talkId,
        choices: story.choices,
        cutscene: cutscene.active,
        inCar: vehicle.inCar,
        dead: combat.dead,
      })) return;
      e.preventDefault();
      drinkMpPotionWithFeedback();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [mobileCompact]);

  if (mobileCompact || world.paused || vehicle.inCar || typeof document === 'undefined') return null;

  const quickPot = POTIONS[combat.quickPot] || POTIONS.hp;
  const qMp = (quickPot.kind || 'hp') === 'mp';
  const qCount = combat.pots[quickPot.id] || 0;
  const qInfo = `${quickPot.name} · ${qMp ? `回蓝 +${quickPot.mp}` : `回血 +${quickPot.hp}`}（按 Q 或点击服用；背包里可换绑 Q 药）`;

  const mpId = pickQuickMpPotion(combat.pots);
  const mpPot = POTIONS[mpId];
  const mpCount = combat.pots[mpId] || 0;
  const mpInfo = `回蓝快捷药：${mpPot.name} · 回蓝 +${mpPot.mp}（按 X 或点击服用；优先用清心露，清心露喝完自动用凝神露）`;

  return createPortal(
    <div className="pc-quick-potions" aria-label="右下角快捷药品">
      <button
        type="button"
        className={`pc-quick-potion q${qMp ? ' mp' : ''}${qCount <= 0 ? ' is-empty' : ''}`}
        title={qInfo}
        aria-label={`快捷药 Q ${quickPot.name} 剩余 ${qCount}`}
        onClick={() => drinkQuickPotionWithFeedback()}
      >
        <span className="pc-quick-potion__key">Q</span>
        <span className="pc-quick-potion__count">×{qCount}</span>
        <PotionBottleSvg mp={qMp} />
        <span className="pc-quick-potion__name">{quickPot.name}</span>
      </button>
      <button
        type="button"
        className={`pc-quick-potion mp${mpCount <= 0 ? ' is-empty' : ''}`}
        title={mpInfo}
        aria-label={`快捷蓝药 X ${mpPot.name} 剩余 ${mpCount}`}
        onClick={() => drinkMpPotionWithFeedback()}
      >
        <span className="pc-quick-potion__key">X</span>
        <span className="pc-quick-potion__count">×{mpCount}</span>
        <PotionBottleSvg mp />
        <span className="pc-quick-potion__name">{mpPot.name}</span>
      </button>
    </div>,
    document.body,
  );
}

export default memo(PcQuickPotions);
