/**
 * Eteru 1–6 术法战斗参数表（标准平衡档，三类混合释放）。
 *
 * 这是唯一数据源：
 * - 战斗结算（蓝耗、CD、各波伤害倍率与范围、灼烧坑、冰缓僵直）读这里；
 * - 系统菜单「技能 → 术法（1–6）」的伤害参数介绍、技能描述、范围文案也读这里；
 * - EteruSkillFx 按 `code`（'Digit1'..'Digit8' 默认键 / key '1'..'8'）合并这里的参数和视觉特效配置。
 *
 * 伤害公式沿用 combatStore：主伤害 `rollPlayerHit(liveStats().atk * mult, 怪物防御)`（吃暴击），
 * 灼烧坑用 `rollDamage`（不吃暴击，与武来火坑一致）。倍率标尺参考：崩击 2.4×、武来主段 6.5×、陨石天降主段 16×。
 */

export const ETERU_FALLBACK_DIST = 5; // 范围内无怪时，落点兜底在角色前方 6 米

export const ETERU_SKILL_DEFS = [
  {
    id: 'windSlash',
    key: '1',
    code: 'Digit1',
    name: '风刃斩',
    icon: 'spWind',
    color: '#aee8d8',
    mode: 'line',
    modeText: '朝向性直线穿透（中距离剑气，沿角色面朝方向，不自动扭头）',
    mp: 10,
    cd: 3,
    unlock: { type: 'level', level: 2 },
    speed: 1.8,
    visualEnd: 0.646, // 实测预设 duration/speed（含各 stage at 偏移）
    stages: [ { id: 277, at: 0, scale: 1.1, forward: 1.2 } ],
    damageText: '1.8× 攻击（单段穿透，吃暴击）',
    rangeText: '前方直线长 8m × 宽 2.4m（中距离穿透，线上的怪物全部命中）',
    desc: '削出一道青白风刃笔直破空，贯穿正前方一条直线上的所有敌人。出手快、手比刀长，适合中距离开手、穿串补刀。',
    waves: [
      { at: 0.15, mult: 1.8, shape: 'line', length: 8, width: 2.4 },
    ],
  },
  {
    id: 'frostNova',
    key: '2',
    code: 'Digit2',
    name: '冰霜新星',
    icon: 'spFrost',
    color: '#9fdcff',
    mode: 'selfNova',
    modeText: '自身圆心瞬发（以自身为圆心，不需选点也不转身）',
    mp: 15,
    cd: 7,
    unlock: { type: 'level', level: 7 },
    speed: 1.8,
    visualEnd: 0.947, // 实测预设 duration/speed（含各 stage at 偏移）
    stages: [ { id: 454, at: 0, scale: 1.0, forward: 0 } ],
    damageText: '2.0× 攻击（单段，吃暴击）+ 0.9 秒冰缓僵直',
    rangeText: '以自身为圆心，半径 4.2m 圆形范围',
    desc: '寒气自脚下炸成一圈冰环，冻伤周围所有敌人并令其僵直 0.9 秒。近身被怪群包围时用来解围、断招最稳。',
    waves: [
      { at: 0.18, mult: 2.0, shape: 'selfCircle', radius: 4.2, stun: 0.9 },
    ],
  },
  {
    id: 'thunderStorm',
    key: '3',
    code: 'Digit3',
    name: '雷暴落顶',
    icon: 'spThunder',
    color: '#c9b6ff',
    mode: 'groundAoe',
    modeText: '落点圆范围伤害（锁 10m 内最近怪脚下；10m 内无怪落身前 5m）',
    mp: 22,
    cd: 8,
    unlock: { type: 'level', level: 12 },
    speed: 2.0,
    visualEnd: 2.3, // 实测预设 duration/speed（含各 stage at 偏移）
    stages: [ { id: 4785, at: 0, scale: 0.66, forward: 0, followTarget: true } ],
    targetRange: 10,
    fallbackDist: 5,
    damageText: '三段各 1.3× 攻击（单怪同区全吃共 3.9×，吃暴击）',
    rangeText: '锁怪施法距离 10m（超出不锁怪，落身前 5m）；落点圆半径 3.5m（三波同心圆）',
    desc: '召来山巅雷云，朝前方敌群降下三道连环落雷，反复轰击同一片区域。10m 内自动锁定最近怪脚下，罩住不动怪能连吃三道雷。',
    // mult/at/radius 保持原伤害契约不变；floatLife/floatLabel 仅用于飘字错开寿命与标注段数，方便看清三段各打多少
    waves: [
      { at: 0.35, mult: 1.3, shape: 'targetCircle', radius: 3.5, floatLife: 2.5, floatLabel: '第1道雷' },
      { at: 0.85, mult: 1.3, shape: 'targetCircle', radius: 3.5, floatLife: 2.1, floatLabel: '第2道雷' },
      { at: 1.35, mult: 1.3, shape: 'targetCircle', radius: 3.5, floatLife: 1.8, floatLabel: '第3道雷' },
    ],
  },
  {
    id: 'skyRend',
    key: '4',
    code: 'Digit4',
    name: '裂天斩',
    icon: 'spRift',
    color: '#b8d4ff',
    mode: 'cone',
    modeText: '朝向性前方扇形（中距离重斩，沿角色面朝方向，不自动扭头）',
    mp: 28,
    cd: 10,
    unlock: { type: 'relic', relic: 'skillLie', how: '开启旧更铺小柜得《裂天剑诀》习得（需先帮石六打完最后一遍更）' },
    speed: 2.4,
    visualEnd: 2.333,
    stages: [ { id: 4721, at: 0, scale: 0.86, forward: 2.5 } ],
    damageText: '5.6× 攻击（单段重斩，吃暴击）',
    rangeText: '正前方扇形半径 6.2m、张角 100°（明显远于普攻与崩击）',
    desc: '蓄力斩开一道空间裂隙，将正前方扇形区域内的敌人一并撕裂。手比刀长、爆发极高，是正面破阵与斩 Boss 的杀手锏。',
    waves: [
      { at: 0.45, mult: 5.6, shape: 'cone', radius: 6.2, angle: (100 * Math.PI) / 180 },
    ],
  },
  {
    id: 'frostTwin',
    key: '5',
    code: 'Digit5',
    name: '霜岚·双刃',
    icon: 'spDualFrost',
    color: '#a8f0ff',
    mode: 'hybrid',
    modeText: '前两段顺身前交叉风刃（不扭头），第三段锁 9m 内最近怪落点引爆霜环（无怪落身前 4m）',
    mp: 26,
    cd: 9,
    unlock: { type: 'relic', relic: 'skillShuang', how: '开启碑阵迷宫深处的秘藏石函（其中一只）得《霜岚双诀》习得' },
    speed: 1.8,
    visualEnd: 1.113, // 实测预设 duration/speed（含各 stage at 偏移）
    stages: [
      { id: 277, at: 0, scale: 0.8, forward: 1.45, lateral: -0.6, turn: 0.4 },
      { id: 277, at: 0.14, scale: 0.8, forward: 1.55, lateral: 0.6, turn: -0.4 },
      { id: 454, at: 0.3, scale: 0.8, forward: 0, followTarget: true },
    ],
    targetRange: 9,
    fallbackDist: 4,
    damageText: '交叉风刃两段各 1.5×（共 3.0×）+ 落点霜爆 2.6×，全吃共 5.6×（吃暴击）',
    rangeText: '前两段身前交叉风带（前伸 6m、单带宽 2.2m）；第三段霜爆圆半径 3.4m（锁 9m 内最近怪，无怪落身前 4m）',
    desc: '先斩出两道左右交错的风刃撕开身前中距敌阵，紧接着在落点引爆一轮霜环。半秒内即可收势，连招接招不断档。',
    waves: [
      { at: 0.08, mult: 1.5, shape: 'line', length: 6, width: 2.2, yawOffset: 0.4, lateral: -0.6 },
      { at: 0.16, mult: 1.5, shape: 'line', length: 6, width: 2.2, yawOffset: -0.4, lateral: 0.6 },
      { at: 0.32, mult: 2.6, shape: 'targetCircle', radius: 3.4 },
    ],
  },
  {
    id: 'meteorFall',
    key: '6',
    code: 'Digit6',
    name: '陨石天降',
    icon: 'spMeteor',
    color: '#ff9b5e',
    mode: 'groundAoe',
    modeText: '落点圆范围伤害 + 持续灼烧坑（锁 10m 内最近怪脚下；10m 内无怪落身前 5m）',
    mp: 12,
    cd: 60,
    costMat: 'meteorToken',
    unlock: { type: 'relic', relic: 'skillYinxing', short: '剧情', how: '第 6 程天都观外院·观星台，在古星图石盘前亲历引星事件、以山印镇星自行参悟习得（首悟得石匣旧令 3 枚）' },
    speed: 2.6,
    visualEnd: 3.308, // 实测预设 duration/speed（含各 stage at 偏移）
    stages: [ { id: 4601, at: 0, scale: 1.8, forward: 0, followTarget: true } ],
    zoom: { out: 0.45, restore: 0.6 },
    targetRange: 10,
    fallbackDist: 5,
    damageText: '主砸 16.0× 攻击（吃暴击）+ 火坑灼烧 1.0×/秒 × 4 秒（共 4.0×，不吃暴击），合计最高约 20.0×（远胜武来）',
    rangeText: '锁怪施法距离 10m（超出不锁怪，落身前 5m）；主爆炸半径 4.6m；灼烧坑半径 4.0m、持续 4s',
    desc: '天外陨石拖火砸落，核心爆点威力约为武来大招的两倍。此术太耗费功力，一生只可用 10 次（每次施展消耗 1 枚「陨星令」，可用陨星残铁 ×2 在材料页合成；调息冷却 60 秒，每次施展都会提示还能施展几次）。',
    waves: [
      {
        at: 0.85,
        mult: 16.0,
        shape: 'targetCircle',
        radius: 4.6,
        dot: { radius: 4.0, duration: 4, dpsMult: 1.0, tick: 0.5 },
      },
    ],
  },
];

export const ETERU_SKILL_BY_KEY = Object.fromEntries(ETERU_SKILL_DEFS.map((d) => [d.key, d]));
export const ETERU_SKILL_BY_CODE = Object.fromEntries(ETERU_SKILL_DEFS.map((d) => [d.code, d]));

export function normalizeAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** 怪物是否可被术法选为伤害对象（与普攻/AI 过滤规则对齐）。 */
export function isMonsterTargetable(m) {
  if (!m || m.dead || (m.hp != null && m.hp <= 0)) return false;
  if ((m.bossAi === 'ch8Lord' || m.bossAi === 'ch9Boss' || m.bossAi === 'ch9Pin' || m.bossAi === 'ch9Add') && (!m.spawned || m.dissolved)) return false;
  return true;
}

/**
 * 落点型技能的智能选点（纯函数）：
 * 在 range 内找离角色最近的活怪，用「按下这一刻」它的坐标作为固定落点圆心；
 * 范围内没怪则落在角色面朝方向（yaw 下前进向量为 (sin(yaw), cos(yaw))）前方 fallbackDist 米处。
 */
export function selectGroundTarget(range, fallbackDist, px, pz, yaw, monsters) {
  let best = null;
  let bestD = Infinity;
  for (const m of monsters || []) {
    if (!isMonsterTargetable(m)) continue;
    const d = Math.hypot(m.x - px, m.z - pz);
    if (d <= range && d < bestD) {
      bestD = d;
      best = m;
    }
  }
  if (best) return { x: best.x, z: best.z, monsterId: best.id ?? null, lockedOnMonster: true };
  return { x: px + Math.sin(yaw) * fallbackDist, z: pz + Math.cos(yaw) * fallbackDist, monsterId: null, lockedOnMonster: false };
}

/**
 * 某一波伤害是否命中一只怪（bodyR 为怪物碰撞半径）。
 * ctx 为按下瞬间锁定的上下文：{ ox, oz, yaw, tx, tz }，world 当前玩家坐标仅 selfCircle 用。
 */
export function waveHitsMonster(wave, ctx, m, bodyR = 0.5, selfPos = null) {
  const dx = m.x, dz = m.z;
  if (wave.shape === 'selfCircle') {
    const cx = selfPos ? selfPos.x : ctx.ox, cz = selfPos ? selfPos.z : ctx.oz;
    return Math.hypot(dx - cx, dz - cz) <= wave.radius + bodyR;
  }
  if (wave.shape === 'targetCircle') {
    return Math.hypot(dx - ctx.tx, dz - ctx.tz) <= wave.radius + bodyR;
  }
  if (wave.shape === 'cone') {
    const ox = ctx.ox, oz = ctx.oz;
    const dist = Math.hypot(dx - ox, dz - oz);
    if (dist > wave.radius + bodyR) return false;
    const dirYaw = Math.atan2(dx - ox, dz - oz);
    const half = (wave.angle || 1) / 2;
    return Math.abs(normalizeAngle(dirYaw - ctx.yaw)) <= half;
  }
  // 'line'：线段起点从施法原点沿 oy 偏移 startForward/lateral，方向为 oy + yawOffset
  const oy = ctx.yaw;
  const yaw = oy + (wave.yawOffset || 0);
  const sf = wave.startForward || 0;
  const lat = wave.lateral || 0;
  const sx = ctx.ox + Math.sin(oy) * sf + Math.cos(oy) * lat;
  const sz = ctx.oz + Math.cos(oy) * sf - Math.sin(oy) * lat;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const vx = dx - sx, vz = dz - sz;
  const proj = vx * fx + vz * fz;
  if (proj < -bodyR || proj > wave.length + bodyR) return false;
  const perp = vx * rx + vz * rz;
  return Math.abs(perp) <= wave.width / 2 + bodyR;
}

/** 给 UI 的伤害参数卡片算「当前攻击下的未减防参考伤害」。 */
export function describeDamageNumbers(def, atk) {
  const items = def.waves
    .filter((w) => w.mult > 0)
    .map((w, i) => ({
      label: def.waves.length > 1 ? `第 ${i + 1} 波` : '主伤害',
      mult: w.mult,
      raw: Math.round(atk * w.mult),
    }));
  const sumMult = def.waves.reduce((acc, w) => acc + (w.mult || 0), 0);
  const dotDps = def.waves.find((w) => w.dot)?.dot?.dpsMult || 0;
  const dotSeconds = def.waves.find((w) => w.dot)?.dot?.duration || 0;
  const totalMult = sumMult + dotDps * dotSeconds;
  return {
    items,
    totalMult: +totalMult.toFixed(2),
    refTotalRaw: Math.round(atk * totalMult),
    dotDps,
    dotSeconds,
  };
}
