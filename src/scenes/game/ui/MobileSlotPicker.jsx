import { useState } from 'react';
import {
  MOBILE_SKILL_BY_POOL_ID,
  getMobileSkillSlots,
  assignSkillToSlot,
  resetMobileSkillSlots,
  getMobilePotionSlots,
  assignPotionToSlot,
} from '../mobile/mobileSkillSlots';
import { POTIONS } from '../stores/combatStore';
import { isPoolSkillLearned } from '../skills/skillUnlocks';

/**
 * 系统菜单里的「手机摆放位置」设置：
 * - kind='skill'：把当前选中的武功/内功/术法指定到手机 8 个技能槽（技能 1～8）的任意一格；
 * - kind='potion'：把当前选中的药水指定到手机上方药瓶 1（左）/ 药瓶 2（右）。
 * 若该技能/药水已在另一格，自动两格互换，不丢已配置的位置。
 */
export default function MobileSlotPicker({ kind, poolId, potId, onChanged }) {
  const [, setTick] = useState(0);
  const [note, setNote] = useState('');

  if (kind === 'potion') {
    const pots = getMobilePotionSlots();
    const potName = POTIONS[potId]?.name || '';
    const curIdx = pots.indexOf(potId);
    return (
      <div className="paper-keybox paper-mobile-place" aria-label="手机药品快捷键位置">
        <div className="paper-place-title">手机药品快捷键位置</div>
        <p className="paper-tip">两个嗑药快捷键在右下环绕键上方：药瓶 1 在左、药瓶 2 在右。点此指定「{potName}」放到哪一个。</p>
        <div className="paper-place-btns paper-place-btns--two">
          {[0, 1].map((i) => {
            const on = curIdx === i;
            return (
              <button
                key={i}
                type="button"
                className={`paper-place-btn${on ? ' is-on' : ''}`}
                onClick={() => {
                  assignPotionToSlot(i, potId);
                  setNote(`已把「${potName}」放到药瓶 ${i + 1}（${i === 0 ? '左' : '右'}）位置。`);
                  setTick((t) => t + 1);
                  onChanged?.();
                }}
              >
                <b>药瓶 {i + 1}（{i === 0 ? '左' : '右'}）</b>
                <small>当前：{POTIONS[pots[i]]?.name || ''}{on ? ' · 已在此' : ''}</small>
              </button>
            );
          })}
        </div>
        {note && <p className="paper-bindnote">{note}</p>}
      </div>
    );
  }

  if (poolId === 'attack') {
    return (
      <div className="paper-keybox paper-mobile-place" aria-label="手机普攻位置说明">
        <div className="paper-place-title">普攻固定位置</div>
        <p className="paper-tip">「普攻」固定为手机右下角的大圆钮，不占用周围技能 1～8 的槽位。周围 4 个技能格请摆放武功、内功或术法（弧顶切换键可翻页看 5～8）。</p>
      </div>
    );
  }

  const slots = getMobileSkillSlots();
  const curIdx = slots.indexOf(poolId);
  const defName = MOBILE_SKILL_BY_POOL_ID[poolId]?.name || '';
  return (
    <div className="paper-keybox paper-mobile-place" aria-label="手机技能摆放位置">
      <div className="paper-place-title">手机技能摆放位置</div>
      <p className="paper-tip">
        右下大圆钮固定是普攻；周围 4 个技能键配弧顶切换键：按「1-4 / 5-8」切换键在两页间翻页（1～4 页显示技能 1～4，5～8 页显示技能 5～8）。点此把「{defName}」放到技能 1～8 任意位置（已在别的格会自动互换）。
      </p>
      <div className="paper-place-btns paper-place-btns--eight">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const on = curIdx === i;
          return (
            <button
              key={i}
              type="button"
              className={`paper-place-btn${on ? ' is-on' : ''}`}
              onClick={() => {
                assignSkillToSlot(i, poolId);
                setNote(`已把「${defName}」放到手机「技能 ${i + 1}」位置（已即时生效）。`);
                setTick((t) => t + 1);
                onChanged?.();
              }}
            >
              <b>技能 {i + 1}</b>
              <small>{MOBILE_SKILL_BY_POOL_ID[slots[i]]?.name || ''}{on ? '·在此' : (isPoolSkillLearned(slots[i]) ? '' : '·未学')}</small>
            </button>
          );
        })}
      </div>
      <div className="paper-key-actions" style={{ marginTop: 8 }}>
        <button
          type="button"
          className="paper-btn"
          onClick={() => {
            resetMobileSkillSlots();
            setNote('已恢复默认技能摆放（技能 1 起依次为：崩击、回旋斩、武来、术法一、四门内功）。');
            setTick((t) => t + 1);
            onChanged?.();
          }}
        >
          恢复默认摆放
        </button>
      </div>
      {note && <p className="paper-bindnote">{note}</p>}
    </div>
  );
}
