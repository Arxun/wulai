import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GameIcon } from './gameIcons';
import { INNER_BUFF_SKILLS } from '../skills/buff/buffSkillDefs';
import { getInnerBuffCd, getInnerBuffActive, requestInnerBuff } from '../skills/buff/buffSkillRuntime';
import { getInnerBuffKeyCodes, formatKeyLabel } from '../skills/keybinds';
import { combat, world, POTIONS, dualInnerResonanceActive } from '../stores/combatStore';
import { innerUnlockStatus } from '../skills/skillUnlocks';
import { drinkQuickPotionWithFeedback } from './potionClick';
import { vehicle } from '../vehicles/runtime';
import { story } from '../story/storyStore';

/** 底部术法栏上方的内功增益技能条 + 快捷药格：四格内功点击即可叠 buff（快捷键亦可用），末尾快捷药点击即喝。 */
export default function InnerBuffBar({ mobileCompact = false }) {
  const [, setTick] = useState(0);
  const sigRef = useRef('');

  useEffect(() => {
    const id = setInterval(() => {
      let parts = `${Math.floor(combat.mp)}|${Math.round(combat.pots.hp || 0)}|${Math.round(combat.pots.mp || 0)}|${Boolean(story.talkId)}|${Boolean(world.paused)}|${Boolean(vehicle.inCar)}|${combat.dead ? 1 : 0}`;
      for (const d of INNER_BUFF_SKILLS) {
        parts += `|${Math.ceil(getInnerBuffCd(d.id) * 10)}:${Math.ceil(getInnerBuffActive(d.id) * 10)}`;
      }
      if (sigRef.current === parts) return;
      sigRef.current = parts;
      setTick((t) => t + 1);
    }, 100);
    return () => clearInterval(id);
  }, []);

  if (typeof document === 'undefined') return null;
  if (world.paused || vehicle.inCar || combat.dead) return null;

  const codes = getInnerBuffKeyCodes();
  const talkOpen = !!(story.talkId || story.choices);

  return createPortal(
    <div
      className={`inner-buff-bar${mobileCompact ? ' is-mobile' : ''}${talkOpen ? ' is-dimmed' : ''}`}
      aria-label="内功增益状态"
    >
      <span className="inner-buff-bar__tag">{dualInnerResonanceActive(combat.innerBuffs) ? '金身锐锋 · 暴击+10%' : (INNER_BUFF_SKILLS.some((d) => innerUnlockStatus(d).ok) ? '内功 · 点一下叠 buff' : '内功 · 未习得时不显示')}</span>
      {INNER_BUFF_SKILLS.map((d, origIdx) => ({ d, i: origIdx })).filter(({ d }) => innerUnlockStatus(d).ok).map(({ d, i }) => {
        const cd = getInnerBuffCd(d.id);
        const active = getInnerBuffActive(d.id);
        const us = innerUnlockStatus(d);
        const resSlot = dualInnerResonanceActive(combat.innerBuffs) && (d.id === 'ironBody' || d.id === 'sharpEdge');
        const cdFrac = cd > 0 ? Math.min(1, cd / d.cd) : 0;
        const lowMp = us.ok && combat.mp < d.mp;
        const comboNote = d.id === 'ironBody' || d.id === 'sharpEdge' ? '\n共鸣：金刚护体与锐金诀同时运转，暴击率 +10%' : '';
        return (
          <button
            key={d.id}
            type="button"
            className={`inner-buff-slot${active > 0 ? ' is-active' : ''}${lowMp && active <= 0 ? ' is-lowmp' : ''}${!us.ok ? ' is-locked' : ''}${resSlot ? ' is-resonance' : ''}`}
            style={{ '--ib-c': d.color }}
            title={`${d.name}（${formatKeyLabel(codes[i])}）\n${d.effectText}${!us.ok ? `\n【未习得】${us.how || us.hint}` : ''}${comboNote}\n持续 ${d.duration}s · CD ${d.cd}s · 耗蓝 ${d.mp}`}
            aria-label={`内功 ${d.name}${!us.ok ? ' 未习得' : ''}${active > 0 ? ` 生效剩余${Math.ceil(active)}秒` : ''}`}
            onClick={() => requestInnerBuff(d.id, { verbose: true })}
          >
            <GameIcon name={d.icon} color={active > 0 ? d.color : undefined} className="inner-buff-icon" />
            {us.ok && cdFrac > 0 && active <= 0 && <span className="mobile-cd-sweep" style={{ '--cd-frac': cdFrac }} />}
            {active > 0 ? (
              <span className="inner-buff-left">{Math.ceil(active)}</span>
            ) : us.ok && cd > 0.05 ? (
              <span className="inner-buff-cd">{Math.ceil(cd)}</span>
            ) : null}
            {!mobileCompact && <span className="inner-buff-key">{formatKeyLabel(codes[i])}</span>}
          </button>
        );
      })}
      {(() => {
        const pot = POTIONS[combat.quickPot] || POTIONS.hp;
        const count = combat.pots[pot.id] || 0;
        return (
          <button
            type="button"
            className={`inner-buff-pot${count ? '' : ' is-empty'}`}
            style={{ '--pot-c': pot.color }}
            title={`${pot.name} ×${count}\n鼠标点击立即喝药（也可按 Q 键）`}
            aria-label={`快捷药 ${pot.name} 剩余${count}`}
            onClick={() => drinkQuickPotionWithFeedback()}
          >
            <svg viewBox="0 0 32 36" aria-hidden className="inner-buff-pot__svg">
              <rect x="11" y="3" width="10" height="5" rx="1.5" fill="#b8a488" />
              <path d="M11 8h10l6 9c2 5 1 15-11 15S3 22 5 17z" fill={pot.color} stroke="#f3e6c8" strokeWidth="1.6" />
              <path d="M9 19c4 2 10 2 14 0" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
            </svg>
            <span className="inner-buff-pot__count">{count}</span>
            <span className="inner-buff-key">Q</span>
          </button>
        );
      })()}
    </div>,
    document.body,
  );
}
