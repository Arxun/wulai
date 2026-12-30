import { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GameIcon } from './gameIcons';
import { ETERU_SKILL_DEFS } from '../skills/eteru/eteruSkillDefs';
import { getEteruCd, requestEteruSkill } from '../skills/eteru/eteruSkillRuntime';
import { getEteruKeyCodes, formatKeyLabel } from '../skills/keybinds';
import { combat, world } from '../stores/combatStore';
import { vehicle } from '../vehicles/runtime';
import { story } from '../story/storyStore';
import { matCount } from '../story/relics';
import { eteruUnlockStatus } from '../skills/skillUnlocks';

/** PC 端底部 1–8 术法快捷栏（手机端由 MobileSpellWheel 承担，不渲染此条）。 */
function EteruHotbar({ mobileCompact = false }) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (mobileCompact) return undefined;
    const id = setInterval(() => {
      if (world.paused || vehicle.inCar) return; // 暂停菜单/车内组件本就 return null，不空转 setState
      setTick((t) => t + 1);
    }, 80);
    return () => clearInterval(id);
  }, [mobileCompact]);

  if (mobileCompact || world.paused || vehicle.inCar || typeof document === 'undefined') return null;
  void tick;

  const codes = getEteruKeyCodes();
  const talkOpen = !!(story.talkId || story.choices);

  return createPortal(
    <div className={`eteru-hotbar${talkOpen ? ' is-dimmed' : ''}`} aria-label="术法快捷栏">
      {ETERU_SKILL_DEFS.map((d, origIdx) => ({ d, origIdx })).filter(({ d }) => eteruUnlockStatus(d).ok).map(({ d, origIdx }) => {
        const i = origIdx;
        const cd = getEteruCd(d.key);
        const cdFrac = cd > 0 ? Math.min(1, cd / Math.max(1, d.cd)) : 0;
        const us = eteruUnlockStatus(d);
        const tokens = d.costMat ? matCount(d.costMat) : 0;
        const noToken = Boolean(d.costMat && tokens < 1);
        const lowMp = us.ok && combat.mp < d.mp;
        const tipLines = [
          `${d.name}（${formatKeyLabel(codes[i])}）`,
          `耗蓝 ${d.mp} · 冷却 ${d.cd}s`,
          !us.ok ? `【未习得】${us.how || us.hint}` : '',
          d.costMat ? `每次释放耗 1 枚陨星令（当前 ${tokens} 枚；陨星残铁 ×2 可在材料页合成）` : '',
          d.damageText,
          `范围：${d.rangeText}`,
        ].filter(Boolean);
        return (
          <button
            key={d.key}
            type="button"
            className={`eteru-hotbar-slot${lowMp ? ' is-lowmp' : ''}${cd > 0.05 && us.ok ? ' is-cd' : ''}${!us.ok ? ' is-locked' : ''}${us.ok && noToken ? ' is-notoken' : ''}`}
            style={{ '--sp-c': d.color }}
            title={tipLines.join('\n')}
            aria-label={`术法 ${d.name}${us.ok ? '' : ' 未解锁'} 快捷键 ${formatKeyLabel(codes[i])}`}
            onClick={() => {
              requestEteruSkill(d.key);
            }}
          >
            <span className="eteru-hotbar-key">{formatKeyLabel(codes[i])}</span>
            <GameIcon name={d.icon} color={d.color} className="eteru-hotbar-icon" />
            {us.ok && d.costMat && <span className={`eteru-token-badge${noToken ? ' is-empty' : ''}`} title="剩余陨星令">{tokens}</span>}
            {cdFrac > 0 && us.ok && <span className="mobile-cd-sweep" style={{ '--cd-frac': cdFrac }} />}
            {cd > 0.05 && us.ok && <span className="eteru-hotbar-cd">{cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)}</span>}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}

export default memo(EteruHotbar);
