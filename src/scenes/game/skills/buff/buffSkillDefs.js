/**
 * 内功增益武功（4 种）参数表 —— 归类在系统菜单「武功」大类下，支持 PC 改键与手机放入技能格。
 *
 * 本文件零 import（纯数据与纯函数），combatStore / 运行时 / UI 都可直接引用，杜绝循环依赖。
 * 设计约束（与用户拍板一致）：
 * - 持续时间全部在 10s ~ 20s 之间；CD 都较长（40s ~ 48s），蓝耗温和。
 * - 四类分工明确：加防御（金刚护体，金）、持续回血（回春诀，翠玉绿）、持续回蓝（聚气诀，冰蓝）、加攻击（锐金诀，赤橙）。
 * - 视觉主光环跟随小武脚下原点循环播放（Eteru 预设独立打包在 eteruBuffs.js，按需加载）。
 */

export const INNER_BUFF_SKILLS = [
  {
    id: 'ironBody',
    name: '金刚护体',
    tag: '内功·护体',
    defaultCode: 'KeyT',
    icon: 'buffArmor',
    color: '#ffc845',
    mp: 20,
    cd: 40,
    duration: 16,
    unlock: { type: 'level', level: 10 },
    effectText: '防御力 +60%（直接提升面板防御，怪物打你掉血更少）',
    rangeText: '自身增益 · 持续 16 秒（金光护体随人移动）',
    desc: '内息下沉丹田，周身笼起一层琥珀金光罩，金刚护体、刀剑难侵。护体持续期间每次挨打都会在金壳上荡开一圈金色涟漪。CD 较长，适合在拉群怪或迎战硬茬前开启。与「锐金诀」同时运转时两诀共鸣，暴击率额外 +10%。',
    effect: { defPct: 0.6 },
    visual: { presetId: 828, scale: 0.39, alpha: 0.28, offsetY: 0.36, ripplePresetId: 823, rippleScale: 0.24 },
  },
  {
    id: 'springRenew',
    name: '回春诀',
    tag: '内功·回春',
    defaultCode: 'KeyG',
    icon: 'buffHeal',
    color: '#6ef29a',
    mp: 20,
    cd: 48,
    duration: 20,
    unlock: { type: 'level', level: 15 },
    effectText: '每秒回复 5% 最大生命（持续 20 秒，全程最多共回 100% 最大生命，每跳至少 1 点）',
    rangeText: '自身增益 · 持续 20 秒（青玉花瓣环身，每秒一跳绿字回血）',
    desc: '运转青木回春真气，碧色花瓣绕身舒展，伤势在一呼一吸间慢慢愈合。不消耗药瓶就能持续抬血线，但调息回气很慢，CD 较长。',
    effect: { hpPctPerSec: 0.05 },
    visual: { presetId: 2616, scale: 0.15, alpha: 0.45, offsetY: 0.1 },
  },
  {
    id: 'qiFlow',
    name: '聚气诀',
    tag: '内功·聚气',
    defaultCode: 'KeyB',
    icon: 'buffMana',
    color: '#6ec8ff',
    mp: 10,
    cd: 40,
    duration: 15,
    unlock: { type: 'relic', relic: 'skillJuqi', how: '开启黄山步道的隐藏旧木匣，获秘籍《聚气归元诀》习得' },
    effectText: '每秒回复 10% 最大法力（持续 15 秒，全程最多共回 150% 最大法力，每跳至少 1 点）',
    rangeText: '自身增益 · 持续 15 秒（冰蓝灵光环身，每秒一跳蓝字回蓝）',
    desc: '引天地清气入百会，冰蓝灵环在身周流转汇聚，内力源源不断。花少量蓝引动大周天，持续回蓝让术法连着放；CD 较长，提前运转最划算。',
    effect: { mpPctPerSec: 0.1 },
    visual: { presetId: 2583, scale: 0.24, alpha: 0.5, offsetY: 0.4 },
  },
  {
    id: 'sharpEdge',
    name: '锐金诀',
    tag: '内功·锐金',
    defaultCode: 'KeyC',
    icon: 'buffAtk',
    color: '#ff7a45',
    mp: 25,
    cd: 45,
    duration: 12,
    unlock: { type: 'relic', relic: 'skillRuijin', short: '剧情', how: '第五程夜市落幕后，随剧情得谢孤鸿补传《锐金劲要诀》习得' },
    effectText: '攻击力 +35%（普攻、崩击、回旋斩、武来与全部术法都吃加成）',
    rangeText: '自身增益 · 持续 12 秒（赤金气劲升腾环身）',
    desc: '催动锐金战意，赤橙色气劲沿周身升腾如火，出手刀风与术法威力一并暴涨。持续 12 秒够打一套猛攻，CD 较长，留到 Boss 破防时爆发。与「金刚护体」同时运转时两诀共鸣，暴击率额外 +10%。',
    effect: { atkPct: 0.35 },
    visual: { presetId: 920, scale: 0.45, alpha: 0.55, offsetY: 0 },
  },
];

export const INNER_BUFF_BY_ID = Object.fromEntries(INNER_BUFF_SKILLS.map((d) => [d.id, d]));
export const INNER_BUFF_BY_CODE = Object.fromEntries(INNER_BUFF_SKILLS.map((d) => [d.defaultCode, d]));

/** 从当前生效中的内功秒数表算出 liveStats 的加攻/加防百分比。 */
export function innerBuffModifiers(activeMap = {}) {
  let atkPct = 0, defPct = 0;
  for (const d of INNER_BUFF_SKILLS) {
    const left = activeMap[d.id] || 0;
    if (left <= 0) continue;
    if (d.effect.atkPct) atkPct += d.effect.atkPct;
    if (d.effect.defPct) defPct += d.effect.defPct;
  }
  return { atkPct, defPct };
}

/** 给技能页展示「当前面板数值下这套内功的直观折算」。 */
export function describeInnerBuffEffect(def, stats) {
  if (!def) return '';
  if (def.id === 'ironBody') {
    const baseDef = stats?.baseDef ?? stats?.def ?? 0;
    const boosted = Math.round(baseDef * (1 + def.effect.defPct));
    return `当前面板基础防御约 ${baseDef}，开启后防御变为约 ${boosted}（若与其他防御加成同存则在此基础上叠加）`;
  }
  if (def.id === 'sharpEdge') {
    const baseAtk = stats?.baseAtk ?? stats?.atk ?? 0;
    const boosted = Math.round(baseAtk * (1 + def.effect.atkPct));
    return `当前面板基础攻击约 ${baseAtk}，开启后攻击变为约 ${boosted}（持续 ${def.duration} 秒）`;
  }
  if (def.id === 'springRenew') {
    const maxHp = stats?.maxHp ?? 0;
    const per = Math.max(1, Math.round(maxHp * def.effect.hpPctPerSec));
    return `按当前最大生命 ${maxHp} 折算：每秒回复约 ${per} 点生命，${def.duration} 秒共约 ${per * def.duration} 点`;
  }
  const maxMp = stats?.maxMp ?? 0;
  const per = Math.max(1, Math.round(maxMp * def.effect.mpPctPerSec));
  return `按当前最大法力 ${maxMp} 折算：每秒回复约 ${per} 点法力，${def.duration} 秒共约 ${per * def.duration} 点`;
}
