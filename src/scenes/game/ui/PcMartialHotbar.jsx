import { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GameIcon } from './gameIcons';
import { getEteruCd } from '../skills/eteru/eteruSkillRuntime';
import { getInnerBuffCd, getInnerBuffActive } from '../skills/buff/buffSkillRuntime';
import { combat, world, HEAVY_MP, WHIRL_MP, WULAI_MP } from '../stores/combatStore';
import { vehicle } from '../vehicles/runtime';
import { story } from '../story/storyStore';
import { matCount } from '../story/relics';
import {
  resolveBottomSlot,
  executeBottomSlot,
  installBottomBarKeyHandler,
} from './bottomBarSlots';

/**
 * PC 底部统一贴底技能栏（9 个技能快捷位，键位可在 Esc「技能」页右侧「修改快捷键」自定义）：
 * - 槽位顺序：武功槽 3 格（默认 K/E/R） + 内功槽 2 格（默认 T/G） + 分隔线 + 术法槽 4 格（默认 1/2/3/4）；
 * - 槽位角标显示该槽当前的自定义快捷键；格内显示「当前绑定在该键上的已习得技能」——
 *   改槽位键或改技能键使二者对应上，对应技能即出现在该槽；
 * - 未习得或未对应上时只留空槽与键角标（不展示未习得图标/名字，也不弹提示）；
 * - 键盘释放与点击释放走 bottomBarSlots 统一解析，显示什么就放什么。
 */

const MP_BY_OUTER = { heavy: HEAVY_MP, whirl: WHIRL_MP, wulai: WULAI_MP, attack: 0 };

function renderSkillSlot(r) {
  const { idx, keyLabel, skill } = r;
  if (!skill) {
    return (
      <div key={`slot-${idx}`} className="martial-hotbar-slot is-empty-slot" aria-label={`快捷技能槽 ${keyLabel} 空槽`}>
        <span className="martial-hotbar-key">{keyLabel}</span>
      </div>
    );
  }

  let cd = 0, maxCd = 1, active = 0, mp = 0, tokens = null, cdMaxFull = 1;
  if (skill.type === 'outer') {
    mp = MP_BY_OUTER[skill.id] || 0;
    if (skill.id === 'whirl') { cd = combat.whirlCd || 0; cdMaxFull = 4.5; }
    else if (skill.id === 'wulai') { cd = combat.wulaiCd || 0; cdMaxFull = 30; }
  } else if (skill.type === 'inner') {
    mp = skill.d.mp;
    cd = getInnerBuffCd(skill.d.id);
    active = getInnerBuffActive(skill.d.id);
    cdMaxFull = skill.d.cd || 1;
  } else if (skill.type === 'eteru') {
    mp = skill.d.mp;
    cd = getEteruCd(skill.d.key);
    cdMaxFull = skill.d.cd || 1;
    if (skill.d.costMat) tokens = matCount(skill.d.costMat);
  }

  const cdFrac = cd > 0.05 ? Math.min(1, cd / Math.max(1, cdMaxFull)) : 0;
  const lowMp = combat.mp < mp && active <= 0;
  const noToken = tokens != null && tokens < 1;
  const cls = [
    'martial-hotbar-slot',
    skill.type === 'eteru' ? 'eteru-hotbar-slot' : '',
    skill.type === 'inner' ? 'is-inner' : '',
    active > 0 ? 'is-active' : '',
    lowMp ? 'is-lowmp' : '',
    cd > 0.05 ? 'is-cd' : '',
    noToken ? 'is-notoken' : '',
  ].filter(Boolean).join(' ');

  return (
    <button
      key={`slot-${idx}`}
      type="button"
      className={cls}
      style={{ '--sp-c': skill.color }}
      title={`${skill.name}（${keyLabel}）${mp ? ` · 耗蓝 ${mp}` : ''}${cd > 0.05 ? ` · 冷却 ${cd.toFixed(1)}s` : ''}${active > 0 ? ` · 生效余 ${Math.ceil(active)}s` : ''} · 点击或按键释放`}
      aria-label={`快捷栏 ${skill.name} 快捷键 ${keyLabel}`}
      onClick={() => executeBottomSlot(idx)}
    >
      <span className="martial-hotbar-key">{keyLabel}</span>
      <GameIcon name={skill.icon} color={active > 0 ? skill.color : skill.color} className="martial-hotbar-icon" />
      {tokens != null && <span className={`eteru-token-badge${noToken ? ' is-empty' : ''}`}>{tokens}</span>}
      {cdFrac > 0 && active <= 0 && <span className="mobile-cd-sweep" style={{ '--cd-frac': cdFrac }} />}
      {active > 0 ? (
        <span className="martial-hotbar-cd is-buff">{Math.ceil(active)}</span>
      ) : cd > 0.05 ? (
        <span className="martial-hotbar-cd">{cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)}</span>
      ) : null}
    </button>
  );
}

function PcMartialHotbar({ mobileCompact = false }) {
  const [, setTick] = useState(0);

  useEffect(() => installBottomBarKeyHandler(), []);

  useEffect(() => {
    if (mobileCompact) return undefined;
    const id = setInterval(() => {
      if (world.paused || vehicle.inCar) return;
      setTick((t) => t + 1);
    }, 90);
    return () => clearInterval(id);
  }, [mobileCompact]);

  if (mobileCompact || world.paused || vehicle.inCar || typeof document === 'undefined') return null;

  const talkOpen = !!(story.talkId || story.choices);
  const s0 = resolveBottomSlot(0);
  const s1 = resolveBottomSlot(1);
  const s2 = resolveBottomSlot(2);
  const s3 = resolveBottomSlot(3);
  const s4 = resolveBottomSlot(4);
  const s5 = resolveBottomSlot(5);
  const s6 = resolveBottomSlot(6);
  const s7 = resolveBottomSlot(7);
  const s8 = resolveBottomSlot(8);

  return createPortal(
    <div className={`martial-hotbar${talkOpen ? ' is-dimmed' : ''}`} aria-label="底部技能快捷栏（武功/内功/术法）">
      {renderSkillSlot(s0)}
      {renderSkillSlot(s1)}
      {renderSkillSlot(s2)}
      {renderSkillSlot(s3)}
      {renderSkillSlot(s4)}
      <span className="martial-hotbar__sep" aria-hidden="true" />
      {renderSkillSlot(s5)}
      {renderSkillSlot(s6)}
      {renderSkillSlot(s7)}
      {renderSkillSlot(s8)}
    </div>,
    document.body,
  );
}

export default memo(PcMartialHotbar);
