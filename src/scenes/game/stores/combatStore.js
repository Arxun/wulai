import { MOVES, resetMoves } from '../../../lib/animation/combatMoves';
import { innerBuffModifiers } from '../skills/buff/buffSkillDefs';
import { getMapId } from '../maps/registry';
import { isGamePerfMobile } from '../config/perf';
import { isPlayerInvulnerable, resetBackstep } from './dodgeStore';
import {
  ACCESSORIES,
  ACCESSORY_ORDER,
  ARMORS,
  ARMOR_ORDER,
  BUFF_ITEMS,
  BUFF_ORDER,
  MP_POTIONS,
  MP_POTION_ORDER,
} from './itemDefs';

// 新物品表从 itemDefs 统一导出，旧调用方仍从 combatStore 取，避免两套数据。
export {
  ACCESSORIES,
  ACCESSORY_ORDER,
  ARMORS,
  ARMOR_ORDER,
  BUFF_ITEMS,
  BUFF_ORDER,
  MP_POTIONS,
  MP_POTION_ORDER,
} from './itemDefs';

/**
 * 战斗数值：等级 / 经验 / 攻防血蓝 / 装备 / 掉落 / 飘字。
 *
 * 和 driftStore 一样是模块单例——玩家、怪物、左上角 HUD 都读这份，
 * 不走 React props，打一下不会把整棵树重渲染一遍。
 * 招式姿态和连段在 lib/animation/combatMoves.js。
 */

export const LEVEL_MAX = 99;

/** 死亡后多久回出生点（秒） */
export const DEATH_RESPAWN_SEC = 3;

/** 1 级的人物底板（不含武器）。用户指定：攻击 10、防御 5 */
export const BASE = { hp: 120, mp: 40, atk: 10, def: 5 };

/**
 * 升到下一级要多少经验。
 *   1→2 只要 28，前十级手感快；后面按 lv² 拉开，99 级不是刷一会儿就到。
 */
export function xpToNext(level) {
  if (level >= LEVEL_MAX) return 0;
  return Math.floor(22 * level + 6 * level * level);
}

/**
 * 某一级的人物白板属性（不含武器）。
 * 血：n*10 + floor(0.05*n²)（较原 8n+0.04n² 整体抬高约 15%~20%，1 级底板 120 不变）；
 * 攻：1~30 级沿用 2n+floor(n/10)；30 级之后每升一级固定 +3（30→31、31→32…全是 +3）；
 * 防：n+floor(n/12) 保持不变。
 */
export function statsAt(level) {
  const lv = Math.max(1, Math.min(LEVEL_MAX, level));
  const n = lv - 1;
  const atk30 = BASE.atk + 29 * 2 + Math.floor(29 / 10); // 30 级白板攻击 = 70
  return {
    maxHp: BASE.hp + n * 10 + Math.floor(n * n * 0.05),
    maxMp: BASE.mp + n * 3 + Math.floor(n * 0.2),
    atk: lv <= 30 ? BASE.atk + n * 2 + Math.floor(n / 10) : atk30 + (lv - 30) * 3,
    def: BASE.def + n * 1 + Math.floor(n / 12),
  };
}

/** 武器表。atk 是加算；color 只给背包格子上色用。 */
export const WEAPONS = {
  wood: { id: 'wood', name: '木质登山杖', atk: 10, color: '#e4d0a4', plate: '/props/ui/gear-wood.png', hint: '出门随便砍的一根', desc: '山路上随手折下的木杖。不趁手，但出门总比空着手强。' },
  iron: { id: 'iron', name: '玄铁短戟', atk: 28, color: '#c5cdd6', plate: '/props/ui/gear-iron.png', hint: '路边铁匠随手打的', desc: '铁匠铺里打出来的短戟，分量压手，戳出去比木杖疼得多。' },
  frost: { id: 'frost', name: '霜华杖', atk: 48, color: '#b7e7ff', plate: '/props/ui/gear-frost.png', hint: '杖头结着不化的冰', desc: '杖头凝着一层不化的霜。打在身上先是疼，接着是麻。' },
  ember: { id: 'ember', name: '赤焰矛', atk: 76, color: '#ff7a2a', plate: '/props/ui/gear-ember.png', hint: '矛尖一直在烧', desc: '矛尖常年烧着。靠近时能感到热气，刺中会多带一层灼痛。' },
  storm: { id: 'storm', name: '雷纹刀', atk: 118, color: '#9ecbff', plate: '/props/ui/gear-storm.png', hint: '刃上走着细雷', desc: '刀身刻着雷纹，挥起来有细碎的电光顺着刃走。' },
  blood: { id: 'blood', name: '血棘魔剑', atk: 156, color: '#ff2040', plate: '/props/ui/gear-blood.png', hint: '刃上长着会动的血刺', desc: '剑脊上生着会动的血刺。拿着它的时候，手心总是热的。' },
  zangmen: { id: 'zangmen', name: '血狱·葬门', atk: 228, color: '#e52648', plate: '/props/ui/gear-zangmen.png', hint: '血棘之上，暗金骨锁缠刃的无铭魔剑', desc: '沉在残碑迷宫碑后暗室里的终极魔剑，比血棘魔剑更暴戾。被动「血煞狂潮」：连续挥砍叠狂潮层数增伤（4 秒内续上，最高 5 层每层 +6% 伤害），暴击爆出暗红血刺波及近身敌人，挥砍伤害 3% 吸血。' },
};

export const WEAPON_ORDER = ['wood', 'iron', 'frost', 'ember', 'storm', 'blood'];

/** 蓝量自动回复（点/秒，相对原 3.2/s 为 70%） */
export const MP_REGEN_BASE = 3.2;
export const MP_REGEN_PER_SEC = MP_REGEN_BASE * 0.7;

/**
 * 血药：走近地上的瓶子捡起来，进背包。Q 键喝哪一种在背包里选（combat.quickPot）。
 * color / glow 是瓶身和光晕的颜色，地上的掉落物和背包格子共用。
 */
export const POTIONS = {
  hp: { id: 'hp', kind: 'hp', name: '回血丹', hp: 72, mp: 0, color: '#d63a32', glow: '#ff6a55', plate: '/props/ui/pot-hp.png', hint: '山脚药铺的寻常丹药', desc: '山脚药铺随处可买的丹药。苦，但能把伤口慢慢合上。' },
  hpMid: { id: 'hpMid', kind: 'hp', name: '凝元丹', hp: 180, mp: 0, color: '#e0942a', glow: '#ffc266', plate: '/props/ui/pot-hpmid.png', hint: '精怪身上才摸得到', desc: '从精怪身上搜出来的丹药，药力比寻常回血丹厚实一截。' },
  hpBig: { id: 'hpBig', kind: 'hp', name: '还魂丹', hp: 420, mp: 0, color: '#a04ae0', glow: '#d49bff', plate: '/props/ui/pot-hpbig.png', hint: '只有大妖才舍得带', desc: '大妖才带在身上的丹药。一口气灌下去，像把人从鬼门关拽回来。药力是救人，不是起死回生。' },
  ...MP_POTIONS,
};

export const POTION_ORDER = ['hp', 'hpMid', 'hpBig', ...MP_POTION_ORDER];

const START_POTS = { hp: 1, hpMid: 0, hpBig: 0, mp: 0, mpBig: 0 };

/**
 * 永久成长药：极难获取，只能由主线首通 / 隐藏支线 / 关键探索的剧情脚本发放；
 * 不可合成、不可从普通怪刷、不可用旧铜钱购买。每份给固定永久属性，cap 为全局上限。
 * 数据与存档字段先上线，具体投放条件由后续章节脚本用 grantPermanentItem() 发放。
 */
export const PERMANENT_ITEMS = {
  bodyDew: {
    id: 'bodyDew',
    name: '淬骨露',
    stat: 'maxHp',
    amount: 15,
    cap: 8,
    color: '#d9b8a0',
    icon: 'M13 3h6v4h-1v3.2c2.4 1.2 4 3.6 4 6.3 0 4-3.1 7.5-7 7.5s-7-3.5-7-7.5c0-2.7 1.6-5.1 4-6.3V7h-1V3z',
    plate: '/props/ui/perm-dew.png',
    hint: '山泉淬骨的章节奇物',
    desc: '极难寻得的一小瓶淬骨山露。服下永久增加 15 点最大生命，全局最多服用 8 次（共 +120）。不可合成，也不在寻常掉落里。',
  },
  edgeSand: {
    id: 'edgeSand',
    name: '砺锋砂',
    stat: 'atk',
    amount: 2,
    cap: 10,
    color: '#c0c8d2',
    icon: 'M6 24h20v4H6v-4zm3-4l11-15 3 2-9 13H9zm9-14l3-4 2 1.5-2.5 3.5L18 6z',
    plate: '/props/ui/perm-sand.png',
    hint: '磨剑用的旧砂',
    desc: '极难寻得的一小匣砺锋旧砂。服下永久增加 2 点攻击，全局最多服用 10 次（共 +20）。不可合成，也不在寻常掉落里。',
  },
  guardPowder: {
    id: 'guardPowder',
    name: '固元散',
    stat: 'def',
    amount: 1,
    cap: 10,
    color: '#b8c0a8',
    icon: 'M16 4l10 4v8c0 6-4 10-10 12C10 26 6 22 6 16V8l10-4zm0 4l-6 2.4V16c0 4 2.4 6.8 6 8.4 3.6-1.6 6-4.4 6-8.4V10.4L16 8z',
    plate: '/props/ui/perm-guard.png',
    hint: '固本培元的老方',
    desc: '极难寻得的一小包固元散。服下永久增加 1 点防御，全局最多服用 10 次（共 +10）。不可合成，也不在寻常掉落里。',
  },
  spiritDew: {
    id: 'spiritDew',
    name: '澄神露',
    stat: 'maxMp',
    amount: 4,
    cap: 5,
    color: '#9ab8c8',
    icon: 'M16 4c5 7 7 11 7 15a7 7 0 0 1-14 0c0-4 2-8 7-15zm0 5c-2.4 3.4-4 6-4 10a4 4 0 0 0 8 0c0-4-1.6-6.6-4-10z',
    plate: '/props/ui/perm-spirit.png',
    hint: '澄心静气的一滴',
    desc: '极难寻得的一小瓶澄神露。服下永久增加 4 点最大法力，全局最多服用 5 次（共 +20）。不可合成，也不在寻常掉落里。',
  },
};

export const PERMANENT_ORDER = ['bodyDew', 'edgeSand', 'guardPowder', 'spiritDew'];

const STAT_LABEL = { maxHp: '最大生命', maxMp: '最大法力', atk: '攻击', def: '防御' };

export const combat = {
  level: 1,
  xp: 0,
  hp: BASE.hp + ARMORS.cloth.maxHp,
  mp: BASE.mp + ARMORS.cloth.maxMp,
  weapon: 'wood',
  owned: { wood: true },
  /** 衣甲槽（默认粗布短褐）与已拥有衣甲 */
  armor: 'cloth',
  ownedArmor: { cloth: true },
  /** 配饰槽（支线纪念/小便利，不是神器） */
  accessory: '',
  ownedAccessory: {},
  /** 临时增益药剩余秒数：{ atk, def, maxHp, mpRegen }；不存档 */
  buffs: { atk: 0, def: 0, maxHp: 0, mpRegen: 0 },
  /** 背包里还没喝的临时增益药 */
  buffPots: { atkPowder: 0, defOintment: 0, giantSoup: 0, focusIncense: 0, cleansePowder: 2, swiftPowder: 2 },
  pots: { ...START_POTS },
  /** 永久成长药已经服下的属性加成（不随等级/装备变化） */
  permanent: { maxHp: 0, maxMp: 0, atk: 0, def: 0 },
  /** 背包里还没服用的永久成长药数量 */
  permanentPots: { bodyDew: 0, edgeSand: 0, guardPowder: 0, spiritDew: 0 },
  /** Q 键喝的血药 id，在背包里选 */
  quickPot: 'hp',
  toast: '',
  toastAge: 0,
  dead: false,
  /** 最近一次受伤的闪白，HUD 用 */
  hurt: 0,
  /** 这次挨打从哪边来（屏幕角度，弧度，0=正前方）。HUD 画受击方向弧 */
  hitAngle: 0,
  /** 这次挨打是不是挡下/免伤（只掉一半） */
  hitGuard: false,
  /** 死亡倒地处的血迹 { x, y, z, age } */
  deathStain: null,
  /** 本次死亡已过去的时间（秒），HUD / 复活用 */
  deathAge: 0,
  /** 武来剩余冷却（秒） */
  wulaiCd: 0,
  /** 回旋斩剩余冷却（秒） */
  whirlCd: 0,
  /** 已学会的技能 id。现在开局四种都会，存档会把这份记下来 */
  skills: ['attack', 'skill', 'whirl', 'wulai'],
  /** 苔缠、雾缠枝缠上之后的迟滞，秒。清苔水清掉。 */
  slow: 0,
  /** 中毒剩余秒数与跳伤害间隔计时（瘴毒怪攻击附带，持续 5s 轻掉血，清苔散/清苔水可解） */
  poison: 0,
  poisonTick: 0,
  /** 冰封定身剩余秒数（≤1.6s，不可移动出招）与解冻后短暂免连冻秒数 */
  frozen: 0,
  freezeImmune: 0,
  /** Eteru 术法 1–8 冷却剩余秒数（键为 '1'..'8'），瞬态不存档 */
  eteruCds: {},
  /** 内功增益（金刚护体/回春诀/聚气诀/锐金诀）激活剩余秒数，瞬态不存档 */
  innerBuffs: {},
  /** 内功增益冷却剩余秒数（键为内功 id），瞬态不存档 */
  innerBuffCds: {},
};

/** 地上的掉落物。Loot.jsx 每帧读这份。 */
export const loot = [];

/** 头顶飘字。FloatTexts.jsx 每帧读这份。 */
export const floats = [];

/** 玩家受中毒/冰封瞬间的命中视觉爆发事件队列（由 PlayerDebuffVisuals 读取推进 age 并淘汰，零常驻 DOM/特效池负担） */
export const debuffBursts = [];
let debuffBurstUid = 1;
function pushDebuffBurst(kind) {
  if (debuffBursts.length >= 20) debuffBursts.shift();
  debuffBursts.push({ id: debuffBurstUid++, kind, x: world.x, y: world.y + 0.95, z: world.z, age: 0 });
}

/** 局部顿帧四档（秒）：参考动作游戏常用 22/32/44/50ms 窗口，顿的是交手的双方而不是全场景 */
export const HITSTOP = Object.freeze({
  guard: 0.022,
  hit: 0.032,
  finisher: 0.044,
  knockdown: 0.05,
});
/** 主角单次顿帧上限：任何调用方都不许把主角完全冻结超过 50ms */
export const MAX_PLAYER_HITSTOP = 0.05;

/** 玩家命中怪物时主角自身的顿帧档位（格挡目标 / 多段旋斩 / 大招扫场不卡自己节奏） */
export function playerHitstopForMove({ moveId = '', mult = 1, crit = false, guarded = false, kill = false } = {}) {
  if (guarded) return HITSTOP.guard;
  if (moveId === 'wulai') return 0;
  if (kill) return HITSTOP.knockdown;
  if (moveId === 'whirl') return HITSTOP.guard;
  if (crit || mult >= 1.5) return HITSTOP.finisher;
  return HITSTOP.hit;
}

/** 玩家命中时目标怪物自身的顿帧档位（击杀目标不挂顿帧，尸体按正常时钟消散） */
export function monsterHitstopForHit({ mult = 1, crit = false, guarded = false } = {}) {
  if (guarded) return HITSTOP.guard;
  if (crit || mult >= 1.5) return HITSTOP.finisher;
  return HITSTOP.hit;
}

/**
 * 精确消耗一段冻结时间：从本帧可用时间里扣掉 pause，剩余时间交还给本帧继续跑，绝不多扣也不少扣。
 * @returns {{ left: number, dt: number, frozen: boolean }} left 剩余顿帧秒数；dt 本帧实际可用秒数；frozen 本帧是否完全冻结
 */
export function consumeFreeze(remaining, stepSeconds) {
  const hs = Math.max(0, Number(remaining) || 0);
  const step = Math.min(0.05, Math.max(0, Number(stepSeconds) || 0));
  if (hs <= 0 || step <= 0) return { left: hs, dt: step, frozen: false };
  const used = Math.min(hs, step);
  const left = hs - used <= 1e-9 ? 0 : hs - used;
  const dt = Math.max(0, step - used);
  return { left, dt, frozen: dt <= 1e-7 };
}

/** 消耗主角自身顿帧（存于 fx.stop）；bypass（大招霸体/开车）时清空顿帧并不打断动作 */
export function consumePlayerHitstop(dtRaw, { bypass = false } = {}) {
  if (bypass) {
    fx.stop = 0;
    return { dt: Math.min(0.05, Math.max(0, Number(dtRaw) || 0)), frozen: false };
  }
  const r = consumeFreeze(fx.stop, dtRaw);
  fx.stop = r.left;
  return r;
}

/** 消耗单只怪物的局部顿帧（存于 m.hitstop）；死亡怪清掉顿帧不冻结尸体消散 */
export function consumeMonsterHitstop(m, dtRaw) {
  if (!m || m.dead) {
    if (m) m.hitstop = 0;
    return { dt: Math.min(0.05, Math.max(0, Number(dtRaw) || 0)), frozen: false };
  }
  const r = consumeFreeze(m.hitstop, dtRaw);
  m.hitstop = r.left;
  return r;
}

/** 打击感：镜头震动 / 主角局部顿帧 / 人物击退（stop 只影响主角自己，不再假装全局慢动作） */
export const fx = {
  shake: 0,
  stop: 0,
  knockX: 0,
  knockZ: 0,
  /** K 砸中时屏幕金闪 */
  skill: 0,
  /** 打中时沿刀口飞出的火花 */
  sparks: [],
};

let lootUid = 1;
let floatUid = 1;

export function resetCombat() {
  resetBackstep();
  combat.level = 1;
  combat.xp = 0;
  combat.hp = BASE.hp;
  combat.mp = BASE.mp;
  combat.weapon = 'wood';
  combat.owned = { wood: true };
  combat.armor = 'cloth';
  combat.ownedArmor = { cloth: true };
  combat.accessory = '';
  combat.ownedAccessory = {};
  combat.buffs = { atk: 0, def: 0, maxHp: 0, mpRegen: 0 };
  combat.buffPots = { atkPowder: 0, defOintment: 0, giantSoup: 0, focusIncense: 0, cleansePowder: 2, swiftPowder: 2 };
  combat.pots = { ...START_POTS };
  combat.permanent = { maxHp: 0, maxMp: 0, atk: 0, def: 0 };
  combat.permanentPots = { bodyDew: 0, edgeSand: 0, guardPowder: 0, spiritDew: 0 };
  combat.quickPot = 'hp';
  combat.toast = '';
  combat.toastAge = 0;
  combat.dead = false;
  combat.hurt = 0;
  combat.hitAngle = 0;
  combat.hitGuard = false;
  combat.deathStain = null;
  combat.deathAge = 0;
  combat.wulaiCd = 0;
  combat.whirlCd = 0;
  combat.eteruCds = {};
  combat.innerBuffs = {};
  combat.innerBuffCds = {};
  clearPlayerDebuffs();
  combat.skills = ['attack', 'skill', 'whirl', 'wulai'];
  resetMoves(world);
  world.striking = false;
  world.paused = false;
  fx.shake = 0;
  fx.stop = 0;
  fx.knockX = 0;
  fx.knockZ = 0;
  fx.skill = 0;
  fx.sparks.length = 0;
  loot.length = 0;
  floats.length = 0;
  const initial = liveStats();
  combat.hp = initial.maxHp;
  combat.mp = initial.maxMp;
  spawnMapStarterLoot();
}

/** 黄山步道已经是第四程的山脊步道，不再往西北角丢自由区的剑。 */
export function spawnMapStarterLoot() {}

function computeLiveStatsWithGear(equip) {
  const s = statsAt(combat.level);
  const w = WEAPONS[equip.weapon] || null;
  const perm = combat.permanent || { maxHp: 0, maxMp: 0, atk: 0, def: 0 };
  const armor = ARMORS[equip.armor] || null;
  const acc = ACCESSORIES[equip.accessory] || null;
  let maxHp = s.maxHp + (perm.maxHp || 0) + (armor?.maxHp || 0) + (acc?.maxHp || 0);
  let maxMp = s.maxMp + (perm.maxMp || 0) + (armor?.maxMp || 0) + (acc?.maxMp || 0);
  let atk = s.atk + (w ? w.atk : 0) + (perm.atk || 0) + (acc?.atk || 0);
  let def = s.def + (perm.def || 0) + (armor?.def || 0) + (acc?.def || 0);
  const buffs = combat.buffs || { atk: 0, def: 0, maxHp: 0, mpRegen: 0 };
  if ((buffs.atk || 0) > 0) atk = Math.round(atk * (1 + BUFF_ITEMS.atkPowder.amount));
  if ((buffs.def || 0) > 0) def = Math.round(def * (1 + BUFF_ITEMS.defOintment.amount));
  if ((buffs.maxHp || 0) > 0) maxHp = Math.round(maxHp * (1 + BUFF_ITEMS.giantSoup.amount));
  // 内功增益（武功·内功 4 诀）：独立乘区，与药粉/药膏加成可叠加，瞬态不存档
  const ib = innerBuffModifiers(combat.innerBuffs);
  if (ib.atkPct > 0) atk = Math.round(atk * (1 + ib.atkPct));
  if (ib.defPct > 0) def = Math.round(def * (1 + ib.defPct));
  return {
    ...s,
    maxHp,
    maxMp,
    atk,
    def,
    weaponAtk: w ? w.atk : 0,
    weaponName: w ? w.name : '未装备',
    armorName: armor ? armor.name : '未装备',
    accessoryName: acc ? acc.name : '未装备',
    healBoost: acc?.healBoost || 0,
    slowResist: acc?.slowResist || 0,
    fogBoost: acc?.fogBoost || 0,
    critChance: acc?.critChance || 0,
    lifesteal: acc?.lifesteal || 0,
    permanentAtk: perm.atk || 0,
    permanentDef: perm.def || 0,
    xpNeed: xpToNext(combat.level),
  };
}

// 面板数值只取决于离散装备/等级/永久药与「增益是否 >0」（剩余秒数不进公式），标量签名缓存后零分配直接复用。
// 维护约束：以后若在 computeLiveStatsWithGear 中新增影响面板数值的变量（如新加攻 buff 键），必须把它的生效状态同步加进下方签名比较，否则缓存不刷新。
let _lsCache = null;
export function liveStats() {
  const p = combat.permanent || {};
  const b = combat.buffs || {};
  const ib = combat.innerBuffs || {};
  const bA = (b.atk || 0) > 0, bD = (b.def || 0) > 0, bH = (b.maxHp || 0) > 0;
  const iI = (ib.ironBody || 0) > 0, iS = (ib.sharpEdge || 0) > 0, iR = (ib.springRenew || 0) > 0, iQ = (ib.qiFlow || 0) > 0;
  if (_lsCache
    && _lsCache.level === combat.level && _lsCache.weapon === combat.weapon && _lsCache.armor === combat.armor && _lsCache.accessory === combat.accessory
    && _lsCache.pHp === (p.maxHp || 0) && _lsCache.pMp === (p.maxMp || 0) && _lsCache.pAtk === (p.atk || 0) && _lsCache.pDef === (p.def || 0)
    && _lsCache.bA === bA && _lsCache.bD === bD && _lsCache.bH === bH && _lsCache.iI === iI && _lsCache.iS === iS && _lsCache.iR === iR && _lsCache.iQ === iQ) {
    return _lsCache.result;
  }
  const result = Object.freeze(computeLiveStatsWithGear({ weapon: combat.weapon, armor: combat.armor, accessory: combat.accessory }));
  _lsCache = {
    result,
    level: combat.level, weapon: combat.weapon, armor: combat.armor, accessory: combat.accessory,
    pHp: p.maxHp || 0, pMp: p.maxMp || 0, pAtk: p.atk || 0, pDef: p.def || 0,
    bA, bD, bH, iI, iS, iR, iQ,
  };
  return result;
}

/** 预览把某件装备穿上后的面板数值（不改 combat 状态；换装对比用，公式与 liveStats 完全一致）。 */
export function previewGearStats(kind, id) {
  const equip = { weapon: combat.weapon, armor: combat.armor, accessory: combat.accessory };
  if (kind in equip) equip[kind] = id;
  const before = liveStats();
  const after = computeLiveStatsWithGear(equip);
  return {
    before,
    after,
    deltas: {
      maxHp: after.maxHp - before.maxHp,
      maxMp: after.maxMp - before.maxMp,
      atk: after.atk - before.atk,
      def: after.def - before.def,
    },
  };
}

/** 当前每秒回蓝（含凝神香临时增益）。 */
export function mpRegenRate() {
  const buffs = combat.buffs || {};
  return MP_REGEN_PER_SEC * ((buffs.mpRegen || 0) > 0 ? 1 + BUFF_ITEMS.focusIncense.amount : 1);
}

/** 玩家中毒与冰封负面状态配置（纯数值常量，方便测试与平衡调整）。 */
export const PLAYER_DEBUFF_CFG = Object.freeze({
  freezeMaxDuration: 1.6,      // 单次冰封 1.6 秒（严守不超过 2 秒）
  freezeImmuneAfter: 2.5,      // 自然解冻后 2.5 秒免疫再次冰封，防高攻速怪无限连控
  poisonDuration: 5,           // 中毒持续 5 秒
  poisonPctPerTick: 0.012,     // 每秒掉最大生命 1.2%（5 秒约 6%，温和不致命）
  poisonMinDmg: 2,
});

/** 统一清除玩家瞬时毒/冰/减速状态（死亡、读档、换图、重开新档调用）。 */
export function clearPlayerDebuffs() {
  combat.poison = 0;
  combat.poisonTick = 0;
  combat.frozen = 0;
  combat.freezeImmune = 0;
  combat.slow = 0;
  debuffBursts.length = 0;
}

/** 怪物攻击命中附带中毒/冰封（后撤步无敌帧在调用方已被拦截，不会走到这里）。 */
export function applyPlayerStatusOnHit(kind, duration) {
  if (combat.dead) return false;
  if (kind === 'freeze') {
    if ((combat.frozen || 0) > 0 || (combat.freezeImmune || 0) > 0) return false; // 已冻或刚解冻保护期不再续冻
    const d = Math.min(PLAYER_DEBUFF_CFG.freezeMaxDuration, duration || PLAYER_DEBUFF_CFG.freezeMaxDuration);
    combat.frozen = d;
    resetMoves(world); // 冰封瞬间收住手上挥招，不让冻住的剑继续结算伤害
    world.striking = false;
    spawnFloat(world.x, world.y + 1.9, world.z, '冰封', '#9fe5ff', 0.95, { label: '冰封' });
    combat.toast = `寒气入体 · 被冰封 ${d.toFixed(1)} 秒（化开前无法移动出招）`;
    combat.toastAge = 2.0;
    pushDebuffBurst('freeze');
    return true;
  }
  if (kind === 'poison') {
    const d = duration || PLAYER_DEBUFF_CFG.poisonDuration;
    const wasPoisoned = (combat.poison || 0) > 0;
    combat.poison = Math.max(combat.poison || 0, d);
    if (!wasPoisoned) combat.poisonTick = 0.65; // 首次约 0.65 秒后就跳第一下毒伤，反馈即时可见
    spawnFloat(world.x, world.y + 1.9, world.z, wasPoisoned ? '毒延' : '中毒', '#8fe07d', 0.95, { label: '中毒' });
    combat.toast = '中了瘴毒 · 持续掉血，吃清苔散或清苔水可解';
    combat.toastAge = 2.4;
    pushDebuffBurst('poison');
    return true;
  }
  return false;
}

/** 怪物命中后按 spec.onHitStatus.chance 概率掷签挂状态（非 100% 必挂；rand 可注入便于测试）。 */
export function rollMonsterOnHitStatus(spec, rand = Math.random) {
  const st = spec?.onHitStatus;
  if (!st) return false;
  const chance = st.chance ?? 1;
  if (!(chance > 0) || rand() >= chance) return false;
  return applyPlayerStatusOnHit(st.kind, st.duration);
}

/** 每帧扣临时增益药的剩余时间；药效结束时把临时上限收回并 clamp 当前血蓝。 */
const BUFF_TICK_KEYS = Object.freeze(['atk', 'def', 'maxHp', 'mpRegen', 'speed', 'cleanse']);

export function tickBuffs(dt) {
  const buffs = combat.buffs;
  if (!buffs || !(dt > 0)) return;
  let ended = false;
  for (const key of BUFF_TICK_KEYS) {
    if ((buffs[key] || 0) > 0) {
      buffs[key] = Math.max(0, buffs[key] - dt);
      if (buffs[key] === 0) ended = true;
    }
  }
  // 清苔散防缠期：每帧压制迟滞减速（等效免疫苔缠/雾缠，无需改动 sim.js）
  if ((buffs.cleanse || 0) > 0 && combat.slow > 0) combat.slow = 0;

  // ---- 中毒与冰封计时/结算（不读档保存，菜单暂停时 Player 不调 tickBuffs 自然停走） ----
  if (combat.freezeImmune > 0) combat.freezeImmune = Math.max(0, combat.freezeImmune - dt);
  if ((combat.frozen || 0) > 0) {
    combat.frozen = Math.max(0, combat.frozen - dt);
    if (combat.frozen === 0) combat.freezeImmune = PLAYER_DEBUFF_CFG.freezeImmuneAfter;
  }
  if ((combat.poison || 0) > 0) {
    if (!combat.dead) {
      combat.poisonTick = (combat.poisonTick || 0) - dt;
      if (combat.poisonTick <= 0) {
        combat.poisonTick += 1.0; // 每秒一跳
        const s = liveStats();
        const dmg = Math.max(PLAYER_DEBUFF_CFG.poisonMinDmg, Math.round(s.maxHp * PLAYER_DEBUFF_CFG.poisonPctPerTick));
        combat.hp = Math.max(1, combat.hp - dmg); // 温和扣血，最低留 1 血不直接毒死
        spawnFloat(world.x, world.y + 1.82, world.z, `毒 -${dmg}`, '#8fe07d', 0.76, { life: 0.75 });
      }
    }
    combat.poison = Math.max(0, combat.poison - dt);
  }

  if (ended) {
    const s = liveStats();
    combat.hp = Math.min(combat.hp, s.maxHp);
    combat.mp = Math.min(combat.mp, s.maxMp);
  }
}

export function grantBuffItem(id, n = 1) {
  if (!BUFF_ITEMS[id] || !(n > 0)) return false;
  const held = combat.buffPots?.[id] || 0;
  combat.buffPots[id] = Math.min(99, held + Math.round(n));
  combat.toast = `获得 ${BUFF_ITEMS[id].name}`;
  combat.toastAge = 2.2;
  return true;
}

/** 喝下临时增益药：同类药力还在时不能续喝；死亡或读档后清空。 */
export function useBuffItem(id) {
  const item = BUFF_ITEMS[id];
  if (!item || combat.dead) return false;
  if ((combat.buffPots?.[id] || 0) <= 0) return false;
  if ((combat.buffs?.[item.stat] || 0) > 0) {
    combat.toast = `${item.name}的药力还没散`;
    combat.toastAge = 1.8;
    return false;
  }
  combat.buffPots[id] -= 1;
  combat.buffs[item.stat] = item.duration;
  if (item.stat === 'cleanse') {
    combat.slow = 0;
    combat.poison = 0;
    combat.poisonTick = 0;
    combat.toast = `服下清苔散 · 苔缠与毒尽散，${item.duration}秒内不惧缠绕`;
    combat.toastAge = 2.6;
    return true;
  }
  if (item.stat === 'maxHp') {
    const s = liveStats();
    combat.hp = Math.min(s.maxHp, combat.hp + Math.round(s.maxHp * 0.1));
  }
  const label = { atk: '攻击', def: '防御', maxHp: '最大生命', mpRegen: '回蓝', speed: '移速' }[item.stat] || item.stat;
  const pct = Math.round(item.amount * 100);
  combat.toast = `服下${item.name} · ${label} +${pct}% · ${item.duration}秒`;
  combat.toastAge = 2.6;
  return true;
}

/** 神行散移速倍率（供 Player 移动速度公式调用，默认 1）。 */
export function playerSpeedMult() {
  const left = combat.buffs?.speed || 0;
  return left > 0 ? 1 + (BUFF_ITEMS.swiftPowder?.amount ?? 0.2) : 1;
}

/** 已服用的次数（按永久加成折算，存档只需保存 permanent 四项）。 */
export function permanentUsed(id) {
  const item = PERMANENT_ITEMS[id];
  if (!item) return 0;
  return Math.round((combat.permanent?.[item.stat] || 0) / item.amount);
}

/** 发放永久成长药到背包（章节脚本/首通/隐藏支线用；普通掉落不要调用）。 */
export function grantPermanentItem(id, n = 1) {
  const item = PERMANENT_ITEMS[id];
  if (!item || !(n > 0)) return false;
  const used = permanentUsed(id);
  const held = combat.permanentPots?.[id] || 0;
  const room = Math.max(0, item.cap - used - held);
  if (room <= 0) return false;
  const add = Math.min(room, Math.round(n));
  combat.permanentPots[id] = held + add;
  combat.toast = `获得 ${item.name} · ${add} 份（极稀有）`;
  combat.toastAge = 3.2;
  return true;
}

/** 服用永久成长药：消耗一份，永久增加属性；达到全局上限后不能再服。 */
export function usePermanentItem(id) {
  const item = PERMANENT_ITEMS[id];
  if (!item || combat.dead) return false;
  if ((combat.permanentPots?.[id] || 0) <= 0) return false;
  if (permanentUsed(id) >= item.cap) {
    combat.toast = `${item.name}已到服用上限`;
    combat.toastAge = 2.2;
    return false;
  }
  combat.permanentPots[id] -= 1;
  combat.permanent[item.stat] = (combat.permanent[item.stat] || 0) + item.amount;
  if (item.stat === 'maxHp') combat.hp = Math.min(liveStats().maxHp, combat.hp + item.amount);
  if (item.stat === 'maxMp') combat.mp = Math.min(liveStats().maxMp, combat.mp + item.amount);
  combat.toast = `服下${item.name} · 永久${STAT_LABEL[item.stat]}+${item.amount}（${permanentUsed(id)}/${item.cap}）`;
  combat.toastAge = 3;
  return true;
}

/** 伤害：攻 - 防×0.55，至少 1，再抖 15% */
export function rollDamage(atk, def) {
  const raw = atk - def * 0.55;
  return Math.max(1, Math.round(raw * (0.85 + Math.random() * 0.3)));
}

/** 玩家出手的暴击：直接命中的普攻、技能、大招才吃，持续灼烧不吃暴击。 */
export const PLAYER_CRIT_RATE = 0.16;
export const PLAYER_CRIT_MULT = 1.65;
/** 金刚护体与锐金诀同时生效时的共鸣暴击率加成（+10%）。 */
export const DUAL_INNER_CRIT_BONUS = 0.1;

export function dualInnerResonanceActive(buffs = combat.innerBuffs) {
  return (buffs?.ironBody || 0) > 0 && (buffs?.sharpEdge || 0) > 0;
}

export function playerCritRateBonus() {
  const accCrit = ACCESSORIES[combat.accessory]?.critChance || 0;
  return (dualInnerResonanceActive() ? DUAL_INNER_CRIT_BONUS : 0) + accCrit;
}

/** 配饰吸血纯结算：按实际造成伤害 ratio 回血，不超过血条缺口；当前满血不回，保底非满血至少回 1（当伤害足够时） */
export function accessoryLifestealHeal(dealtDmg, currentHp, maxHp, ratio) {
  const r = Number(ratio) || 0;
  const missing = Math.max(0, (Number(maxHp) || 0) - (Number(currentHp) || 0));
  if (!(dealtDmg > 0) || !(r > 0) || missing <= 0) return 0;
  return Math.min(missing, Math.round(dealtDmg * r));
}

export function rollPlayerHit(atk, def, critBonus = 0) {
  const base = rollDamage(atk, def);
  const crit = Math.random() < Math.min(0.55, PLAYER_CRIT_RATE + critBonus + playerCritRateBonus());
  return {
    dmg: crit ? Math.max(base + 1, Math.round(base * PLAYER_CRIT_MULT)) : base,
    crit,
  };
}

export function gainXp(amount) {
  if (combat.level >= LEVEL_MAX) return;
  combat.xp += amount;
  let up = 0;
  while (combat.level < LEVEL_MAX && combat.xp >= xpToNext(combat.level)) {
    combat.xp -= xpToNext(combat.level);
    combat.level += 1;
    up += 1;
  }
  if (up) {
    const s = liveStats();
    combat.hp = s.maxHp;
    combat.mp = s.maxMp;
    combat.toast = up > 1 ? `连升 ${up} 级！现在 ${combat.level} 级` : `升级！${combat.level} 级`;
    combat.toastAge = 3.2;
  }
}

export function takeHit(dmg, from) {
  if (combat.dead) return;
  if (isPlayerInvulnerable()) return; // 后撤步无敌帧：不掉血、不弹受击飘字、不震屏红屏
  const guarded = Boolean(world.lock || world.move === 'wulai');
  const dealt = guarded ? Math.max(1, Math.round(dmg * 0.5)) : dmg;
  combat.hp = Math.max(0, combat.hp - dealt);
  combat.hurt = 0.45;
  combat.hitGuard = guarded;
  if (from && Number.isFinite(from.x) && Number.isFinite(from.z)) {
    const dx = from.x - world.x;
    const dz = from.z - world.z;
    const lx = dx * Math.cos(world.yaw) - dz * Math.sin(world.yaw);
    const lz = dx * Math.sin(world.yaw) + dz * Math.cos(world.yaw);
    // 屏幕顺时针为正：本地 +X 在画面上偏左，所以取负
    combat.hitAngle = -Math.atan2(lx, lz);
  }
  spawnFloat(
    world.x,
    world.y + 1.72,
    world.z,
    `-${dealt}`,
    guarded ? '#ffc45a' : '#ff4a3a',
    guarded ? 0.86 : 1,
    { style: 'taken', label: guarded ? '格挡' : '受击', crit: false },
  );
  if (world.lock) {
    bang({ shake: 0.1, stop: 0 });
  } else {
    bang({ shake: 0.24, stop: HITSTOP.hit });
  }
  if (combat.hp <= 0) {
    combat.dead = true;
    combat.deathAge = 0;
    combat.deathStain = { x: world.x, y: world.y, z: world.z, age: 0 };
    combat.toast = '';
    combat.toastAge = 0;
    combat.buffs = { atk: 0, def: 0, maxHp: 0, mpRegen: 0 };
    combat.innerBuffs = {};
    clearPlayerDebuffs();
    resetMoves(world);
    world.lock = false;
    world.striking = false;
    world.move = '';
    world.swing = 0;
    world.heavy = 0;
    bang({ shake: 0.32, stop: HITSTOP.knockdown });
  }
}

export function healTo(frac = 0.55) {
  const s = liveStats();
  combat.hp = Math.max(combat.hp, Math.round(s.maxHp * frac));
  combat.mp = Math.max(combat.mp, Math.round(s.maxMp * 0.4));
  combat.dead = false;
  combat.deathAge = 0;
  combat.deathStain = null;
}

export function grantWeapon(id) {
  if (!WEAPONS[id] || combat.owned[id]) return false;
  combat.owned[id] = true;
  combat.toast = `获得 ${WEAPONS[id].name} · 点头像打开背包装备`;
  combat.toastAge = 3.6;
  return true;
}

export function equipWeapon(id) {
  if (!combat.owned[id]) return false;
  combat.weapon = id;
  combat.toast = `装备 ${WEAPONS[id].name}`;
  combat.toastAge = 1.6;
  return true;
}

/** 卸下当前武器。空手时攻击只剩人物底板。 */
export function unequipWeapon() {
  const w = WEAPONS[combat.weapon];
  if (!w) return false;
  combat.weapon = '';
  combat.toast = `卸下 ${w.name}`;
  combat.toastAge = 1.6;
  return true;
}

function clampVitalsToStats() {
  const s = liveStats();
  combat.hp = Math.min(combat.hp, s.maxHp);
  combat.mp = Math.min(combat.mp, s.maxMp);
}

export function grantArmor(id) {
  if (!ARMORS[id] || combat.ownedArmor?.[id]) return false;
  combat.ownedArmor[id] = true;
  combat.toast = `获得 ${ARMORS[id].name} · 头像背包里装备`;
  combat.toastAge = 3.6;
  return true;
}

export function equipArmor(id) {
  if (!ARMORS[id] || !combat.ownedArmor?.[id]) return false;
  combat.armor = id;
  combat.toast = `装备 ${ARMORS[id].name}`;
  combat.toastAge = 1.6;
  clampVitalsToStats();
  return true;
}

export function unequipArmor() {
  const a = ARMORS[combat.armor];
  if (!a) return false;
  combat.armor = '';
  combat.toast = `卸下 ${a.name}`;
  combat.toastAge = 1.6;
  clampVitalsToStats();
  return true;
}

export function grantAccessory(id) {
  if (!ACCESSORIES[id] || combat.ownedAccessory?.[id]) return false;
  combat.ownedAccessory[id] = true;
  combat.toast = `获得 ${ACCESSORIES[id].name} · 头像背包里装备`;
  combat.toastAge = 3.6;
  return true;
}

export function equipAccessory(id) {
  if (!ACCESSORIES[id] || !combat.ownedAccessory?.[id]) return false;
  combat.accessory = id;
  combat.toast = `装备 ${ACCESSORIES[id].name}`;
  combat.toastAge = 1.6;
  clampVitalsToStats();
  return true;
}

export function unequipAccessory() {
  const a = ACCESSORIES[combat.accessory];
  if (!a) return false;
  combat.accessory = '';
  combat.toast = `卸下 ${a.name}`;
  combat.toastAge = 1.6;
  clampVitalsToStats();
  return true;
}

/**
 * Q 槽里的药没货了，就换成背包里还有的最低一档（先喝便宜的）。
 * 什么药都没有时保持原选择。返回是否换了。
 */
function refillQuickPot() {
  if ((combat.pots[combat.quickPot] || 0) > 0) return false;
  const next = POTION_ORDER.find((id) => (combat.pots[id] || 0) > 0);
  if (!next) return false;
  combat.quickPot = next;
  return true;
}

/** 背包里选 Q 键喝哪种药。没货的不能选。 */
export function setQuickPotion(id) {
  if (!POTIONS[id] || (combat.pots[id] || 0) <= 0) return false;
  combat.quickPot = id;
  combat.toast = `Q 键用药：${POTIONS[id].name}`;
  combat.toastAge = 1.6;
  return true;
}

/** 喝一瓶恢复药（血药或蓝药）。不传 id 就喝 Q 槽里选的那种。 */
export function usePotion(id = combat.quickPot) {
  const pot = POTIONS[id];
  if (combat.dead || !pot) return false;
  if ((combat.pots[id] || 0) <= 0) return false;
  const s = liveStats();
  const kind = pot.kind || 'hp';
  const cap = kind === 'mp' ? s.maxMp : s.maxHp;
  const cur = kind === 'mp' ? combat.mp : combat.hp;
  if (cur >= cap - 0.5) return false;
  combat.pots[id] -= 1;
  const boost = 1 + (s.healBoost || 0);
  const raw = kind === 'mp' ? (pot.mp || 0) : (pot.hp || 0);
  const add = Math.min(Math.round(raw * boost), cap - cur);
  if (kind === 'mp') combat.mp += add;
  else combat.hp += add;
  spawnFloat(
    world.x,
    world.y + 1.7,
    world.z,
    `+${Math.round(add)}`,
    kind === 'mp' ? '#6ab8ff' : '#7dff9a',
    1.05,
  );
  combat.toast = `喝下${pot.name} +${Math.round(add)}`;
  combat.toastAge = 1.8;
  if (refillQuickPot()) {
    combat.toast += ` · Q 换成${POTIONS[combat.quickPot].name}`;
    combat.toastAge = 2.6;
  }
  return true;
}

export function spawnLoot(x, z, id) {
  loot.push({
    uid: lootUid++,
    id,
    x: x + (Math.random() - 0.5) * 0.7,
    z: z + (Math.random() - 0.5) * 0.7,
    spin: Math.random() * Math.PI * 2,
  });
}

// 前两章（半山夜雨、门前山道与东西支道、松间石阶）怪物掉落武器最高只到玄铁短戟（用户拍板 2026-12-30）：
// 运行时兜底拦截超档武器（含 extraDrop / 召唤物掉落），非武器的丹药、护甲、配饰与材料掉率不受影响。
export const EARLY_WEAPON_CAP_MAPS = Object.freeze(['banshan', 'yudao', 'yudao-east', 'yudao-west', 'songjie']);
export function isEarlyWeaponCapMap(mapId) {
  return EARLY_WEAPON_CAP_MAPS.includes(mapId);
}

export function rollDrops(table, x, z, mapId = null) {
  if (!table) return;
  const capWeaponToIron = isEarlyWeaponCapMap(mapId);
  for (const [id, p] of Object.entries(table)) {
    if (capWeaponToIron && WEAPONS[id] && id !== 'wood' && id !== 'iron') continue;
    if (WEAPONS[id] && combat.owned[id]) continue;
    if (ARMORS[id] && combat.ownedArmor?.[id]) continue;
    if (ACCESSORIES[id] && combat.ownedAccessory?.[id]) continue;
    if (Math.random() < p) spawnLoot(x, z, id);
  }
  // 清苔散/神行散小药袋惊喜掉落（6% 额外掉其一，不改动 kinds.js 原掉落表）
  if (Math.random() < 0.06) spawnLoot(x, z, Math.random() < 0.5 ? 'cleansePowder' : 'swiftPowder');
}

const PICK_R = 1.6;

/** 走到掉落物旁边就捡。武器和药都进背包：武器在背包里装备，药在背包里选 Q 键喝哪种。 */
export function tryPickup(x, z) {
  for (let i = loot.length - 1; i >= 0; i--) {
    const it = loot[i];
    const pickDist = ACCESSORIES[it.id] ? 3.2 : PICK_R; // 配饰小件更易漏捡，3.2m 内自动吸进包
    if (Math.hypot(it.x - x, it.z - z) > pickDist) continue;
    loot.splice(i, 1);
    const pot = POTIONS[it.id];
    if (pot) {
      combat.pots[pot.id] = (combat.pots[pot.id] || 0) + 1;
      refillQuickPot();
      // 手机端无 Q 键，统一提示「已放进背包」；桌面端快捷药才提示「按 Q 使用」
      combat.toast =
        combat.quickPot === pot.id && !isGamePerfMobile() ? `捡到${pot.name} · 按 Q 使用` : `捡到${pot.name} · 已放进背包`;
      combat.toastAge = 2.6;
    } else if (BUFF_ITEMS[it.id]) {
      grantBuffItem(it.id, 1);
    } else if (ARMORS[it.id]) {
      if (!grantArmor(it.id)) {
        combat.toast = '已经有这件衣甲了';
        combat.toastAge = 1.4;
      }
    } else if (ACCESSORIES[it.id]) {
      if (!grantAccessory(it.id)) {
        combat.toast = '已经有这件配饰了';
        combat.toastAge = 1.4;
      } else if (!combat.accessory) {
        equipAccessory(it.id);
        combat.toast = `捡到配饰「${ACCESSORIES[it.id].name}」· 已为你戴上`;
        combat.toastAge = 3.6;
      }
    } else if (!grantWeapon(it.id)) {
      combat.toast = '已经有这件武器了';
      combat.toastAge = 1.4;
    }
  }
}

const FLOAT_LIFE = { enemy: 0.84, skill: 1.0, crit: 1.16, dot: 0.74, taken: 0.96 };
/** 飘字池上限：与 FloatTexts 的 sprite 数量一致。永远只保留最新 N 条，杜绝新伤害飘字排在池外不显示。 */
export const FLOAT_MAX_ACTIVE = 36;

/** 返回当前应当渲染的最新一批飘字（兜底防止外部塞入超过上限时把新数字挤到池外）。 */
export function newestFloats(list, max = FLOAT_MAX_ACTIVE) {
  if (!Array.isArray(list) || !list.length) return [];
  return list.slice(Math.max(0, list.length - max));
}

/**
 * 头顶飘字。opts:
 *   style  enemy 普攻 / skill 技能 / crit 暴击 / dot 灼烧 / taken 玩家挨打
 *   label  小字标签（如技能名、「暴击」）
 *   life   可选自定义存活秒数（多段技能用它错开寿命让各段数字同屏可读）
 *   crit   是否暴击（额外的星芒与镜头反馈）
 * 同一点还在亮着的飘字会横向扇形错开，避免后一段直接盖在前一段数字上。
 */
export function spawnFloat(x, y, z, text, color, scale = 1, opts = {}) {
  const style = opts.style || 'enemy';
  // 仍在可见期内的同点飘字都计入堆叠，避免 0.5~1.3 秒后接上的下一段雷直接叠在前一段脸上
  const stack = floats.filter((f) => f.age < Math.min(1.5, (f.life || 1) * 0.85) && Math.hypot(f.x - x, f.z - z) < 1.1).length;
  let ox, oy, oz;
  if (stack === 0) {
    ox = (Math.random() - 0.5) * 0.12;
    oy = 0;
    oz = (Math.random() - 0.5) * 0.08;
  } else {
    // 1 左、2 右、3 更左、4 更右……横向拉开足够间距让大数字与小标签互不遮挡
    const dir = stack % 2 === 1 ? -1 : 1;
    const lane = Math.floor(stack / 2);
    ox = dir * (0.78 + lane * 0.72) + (Math.random() - 0.5) * 0.04;
    oy = 0;
    oz = 0;
  }
  // 先淘汰最老的，再入队：保证 floats 数组长度恒 <= FLOAT_MAX_ACTIVE，末尾永远是最新伤害
  while (floats.length >= FLOAT_MAX_ACTIVE) floats.shift();
  floats.push({
    uid: floatUid++,
    x,
    y,
    z,
    text,
    color,
    scale,
    age: 0,
    life: opts.life ?? FLOAT_LIFE[style] ?? 0.9,
    style,
    label: opts.label || '',
    crit: Boolean(opts.crit),
    ox: opts.ox ?? ox,
    oy: opts.oy ?? oy,
    oz: opts.oz ?? oz,
  });
}

export function noteHit(x, y, z, dx, dz, crit = false) {
  fx.sparks.push({
    x, y, z, dx, dz, crit, age: 0, life: crit ? 0.38 : 0.3,
  });
  if (fx.sparks.length > 10) fx.sparks.shift();
}

export function bang({ shake = 0.16, stop = 0, knockX = 0, knockZ = 0 } = {}) {
  fx.shake = Math.max(fx.shake, shake);
  // 纯击退调用不传 stop 时不应误触发顿帧；显式传入的顿帧也夹紧到上限保护主角手感
  if (stop > 0) fx.stop = Math.min(MAX_PLAYER_HITSTOP, Math.max(fx.stop, stop));
  fx.knockX += knockX;
  fx.knockZ += knockZ;
}

/** 玩家在世界里的位置，怪物每帧来读。不放进 React。 */
export const world = {
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  /** 相机绕 Y 的角度；镜头朝 (-sin, 0, -cos)，HUD 指北针用 */
  camYaw: Math.PI,
  air: false,
  /** 当前招式 id，见 combatMoves.MOVES */
  move: '',
  /** 普通 / 连招剩余时间 */
  swing: 0,
  /** K 技能剩余时间 */
  heavy: 0,
  /** 这一刀真正出伤的那一小段 */
  striking: false,
  queued: false,
  combo: 0,
  comboGate: 0,
  /** 旋转攻击的额外朝向（只转模型，不改判定面） */
  spin: 0,
  /** 大招霸体：锁移动 / 普攻 */
  lock: false,
  /** 系统菜单开着：人物、怪物、载具都停在这一帧 */
  paused: false,
  /** 武来冲击波当前半径 */
  waveR: 0,
  /** Eteru 5 号陨石镜头拉远进度：0 正常，1 完全拉远（EteruSkillFx 写入，Player 每帧读取） */
  eteruCamPull: 0,
  /** Eteru 测试技能 1~8 的施法动作：{ clip, t, duration }（EteruSkillFx 写入，小武读来播骨架动作） */
  cast: null,
  /** 这一发大招是否已经砸出深坑 */
  craterArmed: false,
  /** 砸地后留在世界里的岩浆坑 */
  crater: { on: false, x: 0, y: 0, z: 0, r: 6.5, age: 0 },
  /** 深雾里迷向。驱雾散把它按下去。 */
  mistLost: false,
  mistClear: 0,
};

export const SWING_TIME = MOVES.stab.time;
export const HEAVY_TIME = MOVES.skill.time;
export const HEAVY_MP = 14;
export const WHIRL_MP = 16;
/** 回旋斩冷却（秒），移动端与 PC 共用 */
export const WHIRL_CD = 10;
export const WULAI_MP = 28;
/** 大招「武来」冷却（秒），移动端与 PC 共用 */
export const WULAI_CD = 30;
export const HEAVY_MULT = MOVES.skill.mult;
export const WHIRL_MULT = MOVES.whirl.mult;
export const WULAI_MULT = MOVES.wulai.mult;
export const HIT_RANGE = MOVES.stab.range;
export const HEAVY_RANGE = MOVES.skill.range;
export const HIT_CONE = MOVES.stab.cone;
export const HEAVY_CONE = MOVES.skill.cone;
export const STRIKE_START = MOVES.stab.strike[0];
export const STRIKE_END = MOVES.stab.strike[1];
export const HEAVY_STRIKE_START = MOVES.skill.strike[0];
export const HEAVY_STRIKE_END = MOVES.skill.strike[1];
