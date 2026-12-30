/**
 * 秘籍信物 → 习得技能展示信息映射（纯静态数据，供 relics.js 首次获得秘籍时触发炫彩横幅）。
 * 图标名与 gameIcons.jsx / GameIcon 对齐；颜色取技能主题色。
 */

export const SKILL_RELIC_LEARN_META = {
  skillWhirl: {
    skillName: '回旋斩',
    tag: '外功招式 · 谢孤鸿亲传',
    detail: '刀随身走，脚跟别软——刀光成圆，近身之敌一并扫开。',
    icon: 'skWhirl',
    color: '#9fe4ff',
    keyLabel: 'E',
    poolId: 'whirl',
  },
  skillBeng: {
    skillName: '崩击',
    tag: '外功招式 · 武学秘籍',
    detail: '把腰胯的劲一口气砸进剑脊，重劈破敌，威力远胜寻常挥砍。',
    icon: 'skHeavy',
    color: '#ffd27a',
    keyLabel: 'K / 鼠标右键',
    poolId: 'heavy',
  },
  skillJuqi: {
    skillName: '聚气诀',
    tag: '内功心法 · 武学秘籍',
    detail: '把散在四肢的气重新拢回丹田，内力源源不绝。',
    icon: 'bfQiFlow',
    color: '#8ef2c2',
    keyLabel: 'B',
    poolId: 'qiFlow',
  },
  skillYinxing: {
    skillName: '陨石天降',
    tag: '五行术法 · 参悟引星诀',
    detail: '引星力坠地成雷火，大范围轰击敌群；每次施展须耗 1 枚陨星令。',
    icon: 'spMeteor',
    color: '#ff9d5c',
    keyLabel: '6',
    poolId: 'eteru:6',
  },
  skillLie: {
    skillName: '裂天斩',
    tag: '五行术法 · 古剑诀',
    detail: '蓄足一口气斩开正面，重剑裂空直取敌阵。',
    icon: 'spRift',
    color: '#a8ccff',
    keyLabel: '4',
    poolId: 'eteru:4',
  },
  skillShuang: {
    skillName: '霜岚·双刃',
    tag: '五行术法 · 双剑诀',
    detail: '先以风刃开道，再引霜气封口，两刃交错冻彻寒骨。',
    icon: 'spDualFrost',
    color: '#8ef2ff',
    keyLabel: '5',
    poolId: 'eteru:5',
  },
  skillRuijin: {
    skillName: '锐金诀',
    tag: '内功心法 · 谢孤鸿补传',
    detail: '劲走金锋，刀锋见风就硬——与金刚护体同开更易暴击。',
    icon: 'bfSharpEdge',
    color: '#ffe08a',
    keyLabel: 'C',
    poolId: 'sharpEdge',
  },
};
