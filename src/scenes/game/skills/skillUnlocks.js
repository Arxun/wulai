/**
 * 三轨技能解锁统一判定（物攻 / 术法 / 内功）。
 * - 等级自动领悟：看当前 combat.level（升级即会，不另存标记）；
 * - 宝箱武功秘籍：看是否持有对应秘籍信物（relics 自动入档）；
 * - 剧情推进习得：剧情演出时发放对应心法信物（同样自动入档，Esc 跳对话也不丢）。
 * 本模块不 import chapter1，杜绝循环依赖；wulai 的解锁仍由原 canUseWulai() 管辖。
 */
import { combat } from '../stores/combatStore';
import { hasRelic } from '../story/relics';
import { INNER_BUFF_BY_ID, INNER_BUFF_SKILLS } from './buff/buffSkillDefs';
import { ETERU_SKILL_BY_KEY, ETERU_SKILL_BY_CODE, ETERU_SKILL_DEFS } from './eteru/eteruSkillDefs';

export const PHYSICAL_UNLOCKS = {
  attack: { type: 'always', how: '开局自带' },
  heavy: {
    type: 'relic',
    relic: 'skillBeng',
    how: '开启山道东侧宝箱，得武功秘籍《崩山诀》习得',
  },
  whirl: {
    type: 'relic',
    relic: 'skillWhirl',
    short: '剧情',
    how: '由谢孤鸿亲自传授（得他古松未名心法后，安静歇脚时触发传功剧情，剧情结束即习得）',
  },
  wulai: { type: 'story', how: '第四程请山台主线悟得（沿用原剧情进度）' },
};

export function isUnlockMet(unlock, ctx = {}) {
  if (!unlock || unlock.type === 'always') return true;
  if (unlock.type === 'level') {
    const lv = ctx.level ?? combat.level;
    return lv >= unlock.level;
  }
  if (unlock.type === 'relic') {
    const fn = ctx.hasRelic || hasRelic;
    return Boolean(fn(unlock.relic));
  }
  return true;
}

export function unlockShortTag(unlock) {
  if (!unlock || unlock.type === 'always') return '';
  if (unlock.short) return unlock.short;
  if (unlock.type === 'level') return `Lv.${unlock.level}`;
  if (unlock.type === 'relic') return '秘籍';
  return '剧情';
}

export function unlockHowText(unlock, name) {
  if (!unlock || unlock.type === 'always') return '';
  if (unlock.type === 'level') return `${name}尚未领悟 · 升至 Lv.${unlock.level} 自动学会`;
  return `${name}尚未习得 · ${unlock.how || '寻得对应武功秘籍或推进剧情后习得'}`;
}

export function physicalUnlockStatus(moveId, ctx = {}) {
  const u = PHYSICAL_UNLOCKS[moveId];
  if (!u || moveId === 'wulai') return { ok: true, hint: '', shortTag: '', how: u?.how || '' };
  const ok = isUnlockMet(u, ctx);
  return { ok, hint: ok ? '' : unlockHowText(u, moveNameOf(moveId)), shortTag: ok ? '' : unlockShortTag(u), how: u.how || '' };
}

function moveNameOf(id) {
  return ({ attack: '普攻', heavy: '崩击', whirl: '回旋斩', wulai: '武来' })[id] || id;
}

export function innerUnlockStatus(idOrDef, ctx = {}) {
  const def = typeof idOrDef === 'object' && idOrDef ? idOrDef : INNER_BUFF_BY_ID[idOrDef];
  if (!def) return { ok: false, hint: '', shortTag: '', how: '' };
  const u = def.unlock;
  const ok = isUnlockMet(u, ctx);
  return { ok, hint: ok ? '' : unlockHowText(u, def.name), shortTag: ok ? '' : unlockShortTag(u), how: u?.how || '' };
}

export function eteruUnlockStatus(keyOrDef, ctx = {}) {
  const def = typeof keyOrDef === 'object' && keyOrDef
    ? keyOrDef
    : (ETERU_SKILL_BY_KEY[String(keyOrDef)] || ETERU_SKILL_BY_CODE[String(keyOrDef)]);
  if (!def) return { ok: false, hint: '', shortTag: '', how: '' };
  const u = def.unlock;
  const ok = isUnlockMet(u, ctx);
  return { ok, hint: ok ? '' : unlockHowText(u, def.name), shortTag: ok ? '' : unlockShortTag(u), how: u?.how || '' };
}

/** 所有「等级自动领悟」技能清单，供升级跨级时合并播报「同时领悟：……」。 */
export function listLevelUnlockSkills() {
  const out = [];
  if (PHYSICAL_UNLOCKS.whirl?.type === 'level') out.push({ name: '回旋斩（E）', level: PHYSICAL_UNLOCKS.whirl.level });
  for (const d of ETERU_SKILL_DEFS) {
    if (d.unlock?.type === 'level') out.push({ name: `${d.name}（${d.key}）`, level: d.unlock.level });
  }
  for (const d of INNER_BUFF_SKILLS) {
    if (d.unlock?.type === 'level') out.push({ name: `${d.name}（内功）`, level: d.unlock.level });
  }
  return out.sort((a, b) => a.level - b.level);
}

// 武来（wulai）是否已习得由剧情层 canUseWulai() 判定，通过注入避免本模块循环 import chapter1
let _wulaiUnlockFn = null;
export function bindWulaiUnlock(fn) { _wulaiUnlockFn = typeof fn === 'function' ? fn : null; }

/** 统一判定某个技能池 id（attack/heavy/whirl/wulai / 内功 id / eteru:<key>）是否已习得——未习得在任何技能栏与菜单里都不展示。 */
export function isPoolSkillLearned(poolId) {
  if (!poolId || typeof poolId !== 'string') return false;
  if (poolId === 'attack') return true;
  if (poolId === 'heavy') return Boolean(physicalUnlockStatus('heavy').ok);
  if (poolId === 'whirl') return Boolean(physicalUnlockStatus('whirl').ok);
  if (poolId === 'wulai') return _wulaiUnlockFn ? Boolean(_wulaiUnlockFn()) : false;
  if (poolId.startsWith('eteru:')) return Boolean(eteruUnlockStatus(poolId.slice(6)).ok);
  return Boolean(innerUnlockStatus(poolId).ok);
}
