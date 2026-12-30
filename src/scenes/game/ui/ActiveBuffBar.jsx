import { memo, useEffect, useState } from 'react';
import { BUFF_ITEMS, BUFF_ORDER } from '../stores/combatStore';
import { combat, world } from '../stores/combatStore';
import { INNER_BUFF_SKILLS } from '../skills/buff/buffSkillDefs';
import { getInnerBuffActive } from '../skills/buff/buffSkillRuntime';
import { story } from '../story/storyStore';

/**
 * 左上角「生效中药力与状态」实时倒计时条：
 * - 集中展示：① 驱雾散/松脂/磷粉清雾倒计时；② 6 种药瓶限时 buff（烈骨散/厚土膏/壮魂汤/凝神香/清苔散/神行散）；
 *   ③ 正在运转的内功增益（金刚护体/回春诀/聚气诀/锐金诀，和底部内功格同源）。
 * - 每行给出：道具名 + 具体加成效果 + 剩余秒数（<10s 变红预警）+ 剩余比例进度条，让玩家吃药后一眼确认「已生效、还剩多久」。
 * - 纯展示 pointer-events:none 不挡鼠标；无生效效果时返回 null 不占画面。
 */

const INNER_EFFECT_LABEL = {
  ironBody: '防御 +60%',
  springRenew: '持续回血 +5%/s',
  qiFlow: '持续回蓝',
  sharpEdge: '攻击 +35%',
};

function potionEffectLabel(stat, amount) {
  const pct = Math.round((amount || 0) * 100);
  if (stat === 'atk') return `攻击 +${pct}%`;
  if (stat === 'def') return `防御 +${pct}%`;
  if (stat === 'maxHp') return `生命上限 +${pct}%`;
  if (stat === 'mpRegen') return `回蓝速度 +${pct}%`;
  if (stat === 'speed') return `移速 +${pct}%`;
  if (stat === 'cleanse') return '解缠 · 免缠绕';
  return '药力生效中';
}

/** 纯数据收集：返回当前所有正在生效的限时条目（剩余秒数 left、总时长 duration、进度比例 frac）。 */
export function collectActiveBuffEntries() {
  const out = [];
  // 0) 最高优先控制与持续毒伤（置顶显示，玩家第一时间看到为什么不能动 / 为什么在掉血）
  if ((combat.frozen || 0) > 0) {
    const left = combat.frozen;
    const dur = 1.6;
    out.push({
      key: 'debuff:freeze',
      name: '冰封定身',
      tag: '冰封',
      effect: '无法移动出招 · 片刻自解',
      left,
      duration: dur,
      frac: Math.min(1, left / dur),
      color: '#8fdcff',
      variant: 'freeze',
    });
  }
  if ((combat.poison || 0) > 0) {
    const left = combat.poison;
    out.push({
      key: 'debuff:poison',
      name: '瘴毒中毒',
      tag: '中毒',
      effect: '持续掉血 · 清苔散/清苔水解',
      left,
      duration: 5,
      frac: Math.min(1, left / 5),
      color: '#8fe07d',
      variant: 'poison',
    });
  }
  // 1) 清雾状态
  if ((world.mistClear || 0) > 0) {
    const left = world.mistClear;
    const total = Math.max(left, world.mistClearTotal || 28);
    out.push({
      key: 'mist',
      name: world.mistSourceName || '驱雾散',
      tag: '清雾中',
      effect: '雾已退开 · 不迷向不磨血',
      left,
      duration: total,
      frac: Math.min(1, left / total),
      color: '#7fd8c8',
    });
  }
  // 2) 药瓶限时增益
  const buffs = combat.buffs || {};
  for (const id of BUFF_ORDER) {
    const item = BUFF_ITEMS[id];
    if (!item) continue;
    const left = buffs[item.stat] || 0;
    if (left <= 0) continue;
    out.push({
      key: `buff:${id}`,
      name: item.name,
      tag: '药力',
      effect: potionEffectLabel(item.stat, item.amount),
      left,
      duration: item.duration,
      frac: Math.min(1, left / item.duration),
      color: item.color || '#d2b37a',
      iconPath: item.icon,
    });
  }
  // 3) 苔缠/雾缠减速负面状态（明确告知玩家当前被减速及剩余秒数，解毒后立刻消失）
  if ((combat.slow || 0) > 0) {
    const left = combat.slow;
    out.push({
      key: 'debuff:slow',
      name: '苔缠迟滞',
      tag: '受阻',
      effect: '移速 -28% · 被缠住',
      left,
      duration: Math.max(left, 8),
      frac: Math.min(1, left / Math.max(left, 8)),
      color: '#d98c62',
    });
  }
  // 4) 内功运转增益
  for (const d of INNER_BUFF_SKILLS) {
    const active = getInnerBuffActive(d.id);
    if (!(active > 0)) continue;
    out.push({
      key: `inner:${d.id}`,
      name: d.name,
      tag: '内功',
      effect: INNER_EFFECT_LABEL[d.id] || '内力运转中',
      left: active,
      duration: d.duration,
      frac: Math.min(1, active / d.duration),
      color: d.color || '#e0c070',
    });
  }
  return out;
}

function ActiveBuffBar() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 100);
    return () => clearInterval(id);
  }, []);

  if (combat.dead) return null;
  const list = collectActiveBuffEntries();
  if (!list.length) return null;

  const dimmed = Boolean(world.paused || story.talkId);

  return (
    <div className={`abuffs${dimmed ? ' is-dimmed' : ''}`} aria-label="当前生效药力与倒计时" aria-live="off">
      <div className="abuffs__head">
        <span className="abuffs__seal" aria-hidden="true">药</span>
        <span>生效中 · {list.length} 项</span>
      </div>
      <div className="abuffs__list">
        {list.map((it) => {
          const secs = Math.ceil(it.left);
          const expiring = it.left <= 8;
          return (
            <div key={it.key} className={`abuff${it.tag === '受阻' ? ' is-debuff' : ''}${it.variant ? ` abuff--${it.variant}` : ''}${expiring ? ' is-expiring' : ''}`} style={{ '--bc': it.color }}>
              <span className="abuff__icon" aria-hidden="true">
                {it.iconPath ? (
                  <svg viewBox="0 0 32 32" width="18" height="18"><path d={it.iconPath} fillRule="evenodd" fill="currentColor" /></svg>
                ) : (
                  <i className="abuff__dot" />
                )}
              </span>
              <span className="abuff__body">
                <span className="abuff__line1">
                  <b className="abuff__name">{it.name}</b>
                  <em className="abuff__effect">{it.effect}</em>
                  <strong className="abuff__time" aria-label={`${it.name}剩余${secs}秒`}>{secs}<small>s</small></strong>
                </span>
                <span className="abuff__bar" aria-hidden="true">
                  <i className="abuff__bar-fill" style={{ width: `${Math.max(0, Math.min(100, it.frac * 100)).toFixed(1)}%` }} />
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default memo(ActiveBuffBar);
