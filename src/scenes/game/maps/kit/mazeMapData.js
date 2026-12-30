import { PERMANENT_ITEMS, POTIONS, WEAPONS, BUFF_ITEMS } from '../../stores/combatStore';
import { getMazeData } from '../ch8-stele-maze/mazeGen';
import { BLOOD_GATES, isBloodGateOpen } from '../ch8-stele-maze/bloodGates';
import { hiddenChestsOnMap, MAZE_VAULT_CHESTS } from './hiddenChestsData';
import { mapSupplyChestsForMap } from './supplyBoostData';

/**
 * 第 8 章碑阵迷宫藏宝图《碑阵迷图》纯数据与状态逻辑。
 * - 持有与未读红点状态存于 chapter.qflags（随 snapshotChapter 整袋深拷贝自动持久化入档，无需改存档白名单）；
 * - 本模块不 import chapter1 / React / Three，保持纯函数零循环依赖，方便单测直接驱动。
 */

export const MAZE_MAP_ITEM_ID = 'mazeMap';
export const MAZE_MAP_MAP_ID = 'ch8-stele-maze';

/** 卷轴在迷宫入口广场内的摆放位置：入口广场西侧廊边，净空充足，距出生点 (0,59) 约 10.9m（不会原地吸走） */
export const MAZE_MAP_PICKUP = Object.freeze({
  id: 'mazeMapScrollPickup',
  x: -4.8,
  z: 49.2,
  reach: 2.6,
  autoPickRadius: 2.2,
});

export const MAZE_MAP_META = Object.freeze({
  id: MAZE_MAP_ITEM_ID,
  name: '碑阵迷图',
  color: '#d9a441',
  hint: '碑阵迷宫藏宝舆图',
  icon: 'M6 5h3v22H6zm17 0h3v22h-3zM10 7h12v3H10zm0 5h12v2H10zm0 4h9v2h-9z',
  desc: '前人用炭条描在厚麻纸上的残碑巷全图。图上以墨线勾出碑墙走向，朱砂金印标着各处秘藏石函、暗室宝匣与最深剑冢里那把魔剑的位置。点「放大地图查看」可随时展开细查。',
});

export function hasMazeMap(ch) {
  return Boolean(ch?.qflags?.mazeMapScroll);
}

export function isMazeMapUnread(ch) {
  return Boolean(ch?.qflags?.mazeMapUnread);
}

export function markMazeMapRead(ch) {
  if (!ch) return;
  if (!ch.qflags) ch.qflags = {};
  ch.qflags.mazeMapUnread = false;
}

/** 拾取《碑阵迷图》：幂等，首次拾取发提示并点亮背包红点，返回本次是否真正新拾取 */
export function pickupMazeMapScroll(ch, combatLike = null) {
  if (!ch) return false;
  if (!ch.qflags) ch.qflags = {};
  if (ch.qflags.mazeMapScroll) return false;
  ch.qflags.mazeMapScroll = true;
  ch.qflags.mazeMapUnread = true;
  if (combatLike) {
    combatLike.toast = '拾得《碑阵迷图》！打开背包「道具」栏，点击地图可放大查看各宝箱与魔剑位置';
    combatLike.toastAge = 5.5;
  }
  return true;
}

/** 把宝箱 loot 对象拼成中文奖励清单（用于地图标记批注，跟真实发奖内容严格同源） */
export function describeChestLoot(loot = {}, extra = {}) {
  const parts = [];
  if (loot.perm && PERMANENT_ITEMS[loot.perm]) {
    const p = PERMANENT_ITEMS[loot.perm];
    parts.push(`${p.name}×1（永久${{ maxHp: '生命', atk: '攻击', def: '防御', maxMp: '法力' }[p.stat]} +${p.amount}）`);
  }
  if (loot.weapon) {
    const w = WEAPONS[loot.weapon];
    parts.push(w ? `${w.name}（若已持有则折算修为）` : `兵器 ${loot.weapon}`);
  }
  for (const [k, n] of Object.entries(loot.potions || {})) {
    parts.push(`${POTIONS[k]?.name || k}×${n}`);
  }
  for (const [k, n] of Object.entries(loot.buffs || {})) {
    parts.push(`${BUFF_ITEMS[k]?.name || k}×${n}`);
  }
  if (loot.xp) parts.push(`修为 ${loot.xp}`);
  if (Array.isArray(extra) && extra.length) parts.push(...extra);
  return parts.join('、') || '箱内封存着前人留下的物件';
}

const CASKET_LABELS = {
  mazeChestA: { label: '秘藏石函 · 甲', reward: '雷纹刀（已持有折算修为）+ 淬骨露×1（永久生命+15）+ 修为' },
  mazeChestB: { label: '秘藏石函 · 乙', reward: '砺锋砂×1（永久攻击+2）+ 壮魂汤×1（60秒内生命上限+15%）+ 修为1500（未参悟者另得《霜岚双诀》，习得术法「霜岚·双刃」）' },
  mazeChestC: { label: '秘藏石函 · 丙', reward: '固元散×1（永久防御+1）+ 澄神露×1（永久法力+4）+ 修为' },
  mazeChestBoss: { label: '镇魂秘藏大宝箱', reward: '血海玄纹护心（衣甲，已有折算修为）+ 砺锋砂×1 + 淬骨露×1 + 固元散×1（三份永久奇药）' },
};

/**
 * 汇总碑阵迷宫地图上要标出的全部标记。
 * @param {{ picked?: object, ch8State?: object, monolith?: object }} opts
 */
export function getMazeMapMarkers(opts = {}) {
  const picked = opts.picked || {};
  const ch8State = opts.ch8State || {};
  const openedCaskets = ch8State.mazeChests || {};
  const maze = getMazeData();
  const list = [];

  // 1) 迷宫 4 座秘藏石函
  for (const c of maze.chests || []) {
    const info = CASKET_LABELS[c.id] || { label: '秘藏石函', reward: '前人封存的奇物' };
    list.push({
      key: `casket:${c.id}`,
      kind: 'casket',
      x: c.x,
      z: c.z,
      label: info.label,
      rewardText: info.reward,
      hintText: c.bossGuarded
        ? '位于中心镇魂广场、无字巨碑后方。需先击败中心广场镇守的「残碑血魔」，镇魂石函的封泥才会脱落。'
        : '藏在迷宫一条偏僻死胡同的尽头。沿墨线巷路一直往里走到头即可找到。',
      opened: Boolean(openedCaskets[c.id]),
      locked: Boolean(c.bossGuarded && !ch8State.mazeBossDefeated),
      bossGuarded: Boolean(c.bossGuarded),
    });
  }

  // 2) 隐藏旧木箱 + 碑后暗室秘藏箱
  for (const c of hiddenChestsOnMap(MAZE_MAP_MAP_ID)) {
    const isVault = MAZE_VAULT_CHESTS.some((v) => v.id === c.id) || Boolean(c.requireFlag);
    list.push({
      key: `hidden:${c.id}`,
      kind: 'hidden',
      x: c.x,
      z: c.z,
      label: isVault ? '暗室秘藏木箱' : '碑巷暗角旧木箱',
      rewardText: describeChestLoot(c.loot),
      hintText: isVault
        ? '密封在秘库血纹碑门后。先在对应血纹碑门机关处消耗 1 枚「血纹潮核」让碑门沉入地下，才能走进去开箱。'
        : '藏在碑巷深处不显眼暗角里的旧木箱，不在主路上，留意巷底拐角。',
      opened: Boolean(picked[c.flag]),
      locked: Boolean(c.requireFlag && !picked[c.requireFlag]),
    });
  }

  // 3) 路边补给木箱（2 个）
  for (const c of mapSupplyChestsForMap(MAZE_MAP_MAP_ID)) {
    list.push({
      key: `supply:${c.id}`,
      kind: 'supply',
      x: c.x,
      z: c.z,
      label: '路边补给木箱',
      rewardText: describeChestLoot(c.loot),
      hintText: '沿路就能看到的普通补给木箱，装的是丹药与增益药，路过顺手开即可。',
      opened: Boolean(picked[c.flag]),
      locked: false,
    });
  }

  // 4) 两道血纹碑门（机关标记）
  for (const g of BLOOD_GATES) {
    const open = isBloodGateOpen(g.id, picked);
    list.push({
      key: `gate:${g.id}`,
      kind: 'gate',
      x: g.x,
      z: g.z,
      hw: g.hw || 2.6,
      label: g.kind === 'zangmen' ? '葬门血纹大碑门' : '秘库血纹碑门',
      rewardText: g.kind === 'zangmen' ? '门后就是插着终极魔剑的剑冢' : '门后是暗室秘藏木箱（砺锋砂与雷纹刀等厚赏）',
      hintText: open
        ? '此血纹碑门已经开启沉入地下，可以直接通行。'
        : '刻满血色符纹的封巷大碑。走近按提示开启：消耗 1 枚「血纹潮核」（击杀碑巷鬼怪掉落，残碑血魔掉落 3 枚）。',
      opened: open,
      locked: !open,
    });
  }

  // 5) 终极魔剑「血狱·葬门」剑冢
  const zg = BLOOD_GATES.find((b) => b.kind === 'zangmen');
  if (zg) {
    const taken = Boolean(picked.mazeZangmenTaken);
    const gateOpen = isBloodGateOpen(zg.id, picked);
    list.push({
      key: 'weapon:zangmen',
      kind: 'weapon',
      x: zg.contentX,
      z: zg.contentZ,
      label: '剑冢 · 终极魔剑「血狱·葬门」',
      rewardText: '终极魔剑【血狱·葬门】（攻 228，被动「血煞狂潮」觉醒，拔出即装备）',
      hintText: taken
        ? '魔剑已经认主入你手中，剑冢已空。'
        : gateOpen
          ? '挡路的血纹大碑门已开！直接走到剑冢前点击「斜插的暗金锁链魔剑」，触发认主剧情即可拔剑。'
          : '斜插在最深处黑曜石剑冢上。需先开启附近的「葬门血纹大碑门」（耗 1 枚血纹潮核）才能进龛拔剑。',
      opened: taken,
      locked: !taken && !gateOpen,
    });
  }

  return list;
}
