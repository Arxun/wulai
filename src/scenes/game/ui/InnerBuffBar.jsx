import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GameIcon } from './gameIcons';
import { INNER_BUFF_SKILLS } from '../skills/buff/buffSkillDefs';
import { getInnerBuffCd, getInnerBuffActive, requestInnerBuff } from '../skills/buff/buffSkillRuntime';
import { getInnerBuffKeyCodes, formatKeyLabel } from '../skills/keybinds';
import { combat, world } from '../stores/combatStore';
import { vehicle } from '../vehicles/runtime';
import { story } from '../story/storyStore';

/** 屏幕左上血蓝面板下方的 4 格内功状态条：显示键位、冷却与生效倒计时，也可点击释放。 */
export default function InnerBuffBar({ mobileCompact = false }) {
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 100);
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
      {INNER_BUFF_SKILLS.map((d, i) => {
        const cd = getInnerBuffCd(d.id);
        const active = getInnerBuffActive(d.id);
        const cdFrac = cd > 0 ? Math.min(1, cd / d.cd) : 0;
        const lowMp = combat.mp < d.mp;
        return (
          <button
            key={d.id}
            type="button"
            className={`inner-buff-slot${active > 0 ? ' is-active' : ''}${lowMp && active <= 0 ? ' is-lowmp' : ''}`}
            style={{ '--ib-c': d.color }}
            title={`${d.name}（${formatKeyLabel(codes[i])}）\n${d.effectText}\n持续 ${d.duration}s · CD ${d.cd}s · 耗蓝 ${d.mp}`}
            aria-label={`内功 ${d.name}${active > 0 ? ` 生效剩余${Math.ceil(active)}秒` : ''}`}
            onClick={() => requestInnerBuff(d.id, { verbose: true })}
          >
            <GameIcon name={d.icon} color={active > 0 ? d.color : undefined} className="inner-buff-icon" />
            {cdFrac > 0 && active <= 0 && <span className="mobile-cd-sweep" style={{ '--cd-frac': cdFrac }} />}
            {active > 0 ? (
              <span className="inner-buff-left">{Math.ceil(active)}</span>
            ) : cd > 0.05 ? (
              <span className="inner-buff-cd">{Math.ceil(cd)}</span>
            ) : null}
            {!mobileCompact && <span className="inner-buff-key">{formatKeyLabel(codes[i])}</span>}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}
