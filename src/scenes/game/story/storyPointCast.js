/**
 * 剧情点立绘站位（纯逻辑，不依赖 Three/React，可在 vitest 直接验证）。
 *
 * 用户拍板规则（替代旧的同行跟随）：
 * 1. 晚宁、青芜不再跟着玩家满地图跑，直接站在「要触发剧情的剧情点」旁（各原剧情热点 / 自动触发圈位置）；
 * 2. 严格按剧情先后：先完成一个，立绘才推进到下一个她本人有头像台词的未完成剧情点；本图她的剧情全完成后不在路上站桩；
 * 3. 每个角色在每一张图永远只输出至多一个站位（wanning / qingwu 各自唯一），由 chapterView().wanPose / qingPose 唯一出口
 *    供 <Ch4Cast> 与 yudao <DynamicCastStand> 渲染——结构上保证同图绝不出现重复立绘。
 *
 * 完成判定：原有业务完成 flag 与「本场对白完整播完标记」（castStage 写入 chapter.picked['heard:' + 起始行id]）双保险。
 */

export const STORY_POINT_FOLLOW_FREE_MAPS = ['huangshan', 'ch4-luanshi', 'ch4-tingfeng', 'ch4-qingshan'];

const WAN = 'wanning';
const QING = 'qingwu';

function heardKey(startLineId) {
  return `heard:${startLineId}`;
}

function wasHeard(ch, startLineId) {
  return Boolean(ch?.picked?.[heardKey(startLineId)]);
}

/**
 * 是否为「剧情点站位模式」接管的地图：
 * - 第四程黄山步道、乱石坡、听风台、请山台（晚宁、青芜均不跟随，只站剧情点）；
 * - 门前山道 yudao 同行分支 road / clear（晚宁同行段不跟随，只站剧情点）；
 * - 不见村 bujian 等非跟随图不在此列，保留原驻留/对话走位逻辑。
 */
export function isStoryPointMap(mapId, ch) {
  if (STORY_POINT_FOLLOW_FREE_MAPS.includes(mapId)) return true;
  if (mapId === 'yudao' && ch?.fork === 'together' && (ch?.beat === 'road' || ch?.beat === 'clear')) return true;
  return false;
}

/** 各图按剧情先后顺序排列的剧情点表。pos 里只列该段有头像台词角色的站位坐标。 */
export const STORY_POINT_BEATS = {
  huangshan: [
    {
      id: 'trail-intro', key: 'hu-trail-intro',
      pos: { [WAN]: { x: 5.0, z: 104.4 }, [QING]: { x: 7.4, z: 104.4 } },
      done: (ch, heard) => Boolean(ch.huTrailSeen) || heard('ch4-trail-intro'),
    },
    {
      id: 'ridge-sign', key: 'hu-trail-ridge-sign',
      pos: { [WAN]: { x: -13.35, z: 37.7 }, [QING]: { x: -15.95, z: 38.2 } },
      done: (ch, heard) => heard('ridge-sign-1'),
    },
  ],
  'ch4-luanshi': [
    {
      id: 'luanshi-arrive', key: 'luanshi',
      pos: { [WAN]: { x: 1.3, z: 106.4 }, [QING]: { x: -1.3, z: 106.4 } },
      done: (ch, heard) => Boolean(ch.climbed) || heard('ch4-arrive'),
    },
    {
      id: 'look', key: 'luanshi-look',
      pos: { [WAN]: { x: -4.05, z: 85.6 }, [QING]: { x: -6.75, z: 86.4 } },
      done: (ch, heard) => Boolean(ch.askLook) || heard('ch4-look'),
    },
    {
      id: 'ridge-sign', key: 'luanshi-ridge-sign',
      pos: { [WAN]: { x: -3.25, z: -36.4 }, [QING]: { x: -5.95, z: -35.6 } },
      done: (ch, heard) => heard('ridge-sign-1'),
    },
  ],
  'ch4-tingfeng': [
    {
      id: 'seed', key: 'tingfeng-seed',
      pos: { [WAN]: { x: -9.2, z: -33.0 }, [QING]: { x: -10.8, z: -32.0 } },
      done: (ch, heard) => Boolean(ch.askTingfengSeed || ch.askCost || ch.askVow) || heard('ch4-tingfeng-seed'),
    },
    {
      id: 'stone', key: 'tingfeng-stone',
      pos: { [WAN]: { x: -14.8, z: -34.1 } },
      done: (ch, heard) => Boolean(ch.askStone) || heard('ch4-stone'),
    },
    {
      id: 'deck', key: 'tingfeng-deck',
      pos: { [WAN]: { x: -11.6, z: -39.8 } },
      done: (ch, heard) => Boolean(ch.askDeck) || heard('ch4-deck'),
    },
    {
      id: 'down', key: 'tingfeng-down',
      when: (ch) => Boolean(ch.askHeard),
      pos: { [WAN]: { x: -8.3, z: -33.6 } },
      done: (ch, heard) => Boolean(ch.askDown) || heard('ch4-down'),
    },
  ],
  'ch4-qingshan': [
    {
      id: 'front', key: 'qingshan-front',
      pos: { [WAN]: { x: -0.15, z: -12.2 }, [QING]: { x: -3.05, z: -12.2 } },
      done: (ch, heard) => Boolean(ch.askFront || ch.askHeard) || heard('ch4-front'),
    },
    {
      id: 'vow', key: 'qingshan-vow',
      pos: { [WAN]: { x: 1.2, z: -26.6 }, [QING]: { x: -5.2, z: -26.6 } },
      done: (ch) => Boolean(ch.askHeard),
    },
    {
      id: 'descend', key: 'descend',
      when: (ch) => Boolean(ch.askHeard && !ch.askDown),
      pos: { [WAN]: { x: 2.4, z: 96.5 }, [QING]: { x: 4.1, z: 95.2 } },
      done: (ch) => Boolean(ch.askDown),
    },
  ],
  yudao: [
    {
      id: 'road-moss', key: 'road-moss',
      pos: { [WAN]: { x: 2.8, z: 12.0 } },
      done: (ch, heard) => Boolean(ch.roadMoss) || heard('road-beasts-1'),
    },
    {
      id: 'road-mite', key: 'road-mite',
      pos: { [WAN]: { x: 2.8, z: 5.5 } },
      done: (ch, heard) => Boolean(ch.roadMite) || heard('road-beasts-5'),
    },
    {
      id: 'road-wraith', key: 'road-wraith',
      pos: { [WAN]: { x: 2.6, z: -2.2 } },
      done: (ch, heard) => Boolean(ch.roadWraith) || heard('road-beasts-10'),
    },
    {
      id: 'boss-intro', key: 'road-boss',
      pos: { [WAN]: { x: -2.2, z: -10.4 } },
      done: (ch, heard) => Boolean(ch.bossIntro || ch.cleared) || heard('boss-1'),
    },
    {
      id: 'road-clear', key: 'road-clear',
      when: (ch) => Boolean(ch.cleared || ch.beat === 'clear'),
      pos: { [WAN]: { x: 1.6, z: -13.2 } },
      done: (ch, heard) => heard('road-clear'),
    },
  ],
};

/** 指定角色在给定地图上「下一个该去（尚未完成）的剧情点」站位；无则返回 null。同一角色永远只返回一个位置。 */
export function storyPointForRole(role, mapId, ch) {
  if (!ch || (role !== WAN && role !== QING)) return null;
  if (!isStoryPointMap(mapId, ch)) return null;
  const beats = STORY_POINT_BEATS[mapId] || [];
  const heard = (startLineId) => wasHeard(ch, startLineId);
  for (const b of beats) {
    if (!b.pos[role]) continue; // 该剧情没有这个角色露头像说话，不算她的剧情点
    if (b.when && !b.when(ch)) continue;
    if (b.done(ch, heard)) continue;
    const p = b.pos[role];
    return { key: b.key, x: p.x, z: p.z, beatId: `${mapId}:${b.id}`, scriptHint: b.id };
  }
  return null;
}

/** 供测试/诊断列出当前图所有剧情点的原始站位坐标（碰撞检查用）。 */
export function allStoryPointCoords(mapId) {
  const list = [];
  for (const b of STORY_POINT_BEATS[mapId] || []) {
    for (const [role, p] of Object.entries(b.pos)) {
      list.push({ beatId: `${mapId}:${b.id}`, role, x: p.x, z: p.z });
    }
  }
  return list;
}
