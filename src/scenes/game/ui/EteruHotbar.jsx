import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GameIcon } from './gameIcons';
import { ETERU_SKILL_DEFS } from '../skills/eteru/eteruSkillDefs';
import { getEteruCd, requestEteruSkill } from '../skills/eteru/eteruSkillRuntime';
import { getEteruKeyCodes, formatKeyLabel } from '../skills/keybinds';
import { combat, world } from '../stores/combatStore';
import { vehicle } from '../vehicles/runtime';
import { story } from '../story/storyStore';

/** PC 端底部 1–8 术法快捷栏（手机端由 MobileSpellWheel 承担，不渲染此条）。 */
export default function EteruHotbar({ mobileCompact = false }) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (mobileCompact) return undefined;
    const id = setInterval(() => setTick((t) => t + 1), 80);
    return () => clearInterval(id);
  }, [mobileCompact]);

  if (mobileCompact || world.paused || vehicle.inCar || typeof document === 'undefined') return null;
  void tick;

  const codes = getEteruKeyCodes();
  const talkOpen = !!(story.talkId || story.choices);

  return createPortal(
    <div className={`eteru-hotbar${talkOpen ? ' is-dimmed' : ''}`} aria-label="术法快捷栏">
      {ETERU_SKILL_DEFS.map((d, i) => {
        const cd = getEteruCd(d.key);
        const cdFrac = cd > 0 ? Math.min(1, cd / Math.max(1, d.cd)) : 0;
        const lowMp = combat.mp < d.mp;
        return (
          <button
            key={d.key}
            type="button"
            className={`eteru-hotbar-slot${lowMp ? ' is-lowmp' : ''}${cd > 0.05 ? ' is-cd' : ''}`}
            style={{ '--sp-c': d.color }}
            title={`${d.name}（${formatKeyLabel(codes[i])}）\n耗蓝 ${d.mp} · 冷却 ${d.cd}s\n${d.damageText}\n范围：${d.rangeText}`}
            aria-label={`术法 ${d.name} 快捷键 ${formatKeyLabel(codes[i])}`}
            onClick={() => {
              requestEteruSkill(d.key);
            }}
          >
            <span className="eteru-hotbar-key">{formatKeyLabel(codes[i])}</span>
            <GameIcon name={d.icon} color={d.color} className="eteru-hotbar-icon" />
            {cdFrac > 0 && <span className="mobile-cd-sweep" style={{ '--cd-frac': cdFrac }} />}
            {cd > 0.05 && <span className="eteru-hotbar-cd">{cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)}</span>}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}
