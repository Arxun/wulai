/**
 * 实战配饰专属隐蔽宝箱（纯数据，不 import React/Three）。
 * 独立于 hiddenChestsData.js 的 14 个老隐箱（那边有 toHaveLength(14) 与章节分布硬锁，不能往里塞）。
 * 这 4 件宝箱配饰不走主线里程碑自动发，保证玩家真的找到隐蔽角落开箱才能获得（另有 2%~3% 野怪掉落者除外）。
 * 坐标均按真实 OBB/圆碰撞净距（箱身不插墙不插道具、离可走外沿 >0.6m、地面平坦不悬空）、多方向视线无遮挡站位与 4 连通 BFS 可达验证，
 * 且贴仓库货箱麻袋 / 东外墙根石笋 / 柴堆后窄院墙根 / 西侧乱石断柱台等实景隐蔽角落。
 */
export const ACCESSORY_CHESTS = [
  {
    id: 'accChestNightBell',
    flag: 'accChestNightBell',
    mapId: 'ch5-market-a',
    chapterLabel: '第五章 · 云海夜市',
    x: -36.1,
    z: 26.4,
    yaw: 0.5,
    minRoad: 30,
    label: '后巷货箱夹缝里的无名木箱',
    accessory: 'nightTwinBell',
  },
  {
    id: 'accChestGuardCopper',
    flag: 'accChestGuardCopper',
    mapId: 'ch6-outer',
    chapterLabel: '第六章 · 天都观外院',
    x: 64.85,
    z: 12.4,
    yaw: -1.55,
    minRoad: 45,
    label: '外院东墙根背阴处的旧木箱',
    accessory: 'guardCopperPendant',
  },
  {
    id: 'accChestWardenSeal',
    flag: 'accChestWardenSeal',
    mapId: 'ch7-street',
    chapterLabel: '第七章 · 门底街',
    x: 33.5,
    z: -5.5,
    yaw: 2.6,
    minRoad: 25,
    label: '柴棚旁木箱夹缝里的铁扣木箱',
    accessory: 'wardenIronSeal',
  },
  {
    id: 'accChestBloodSoul',
    flag: 'accChestBloodSoul',
    mapId: 'ch8-bloodsea',
    chapterLabel: '第八章 · 血海边缘',
    x: -34,
    z: 6,
    yaw: 0.85,
    minRoad: 23,
    label: '西侧乱石台断柱间的暗木箱',
    accessory: 'bloodSoulPendant',
  },
];

export const ACCESSORY_CHESTS_BY_MAP = (() => {
  const m = new Map();
  for (const c of ACCESSORY_CHESTS) {
    if (!m.has(c.mapId)) m.set(c.mapId, []);
    m.get(c.mapId).push(c);
  }
  return m;
})();

export const ACCESSORY_CHEST_BY_ID = Object.fromEntries(ACCESSORY_CHESTS.map((c) => [c.id, c]));
