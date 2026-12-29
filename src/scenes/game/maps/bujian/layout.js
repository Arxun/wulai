/** 不见村的屋子和能走过去说话的点。门朝南（+Z），人站在门槛外。
 *  屋子退到村道两侧，祠堂在溪西、村西尽头。 */
export const HOUSES = [
  { id: 'elder', x: -9.2, z: 6.6, w: 7.6, d: 6.2, kind: 'elder' },
  { id: 'west', x: -9.0, z: -5.4, w: 7.0, d: 5.8, kind: 'plain' },
  { id: 'east', x: 9.2, z: 0.8, w: 7.0, d: 5.8, kind: 'plain' },
  { id: 'far', x: 9.0, z: -9.4, w: 7.0, d: 5.8, kind: 'plain' },
];

function front(id, out) {
  const house = HOUSES.find((item) => item.id === id);
  return { x: house.x, z: house.z + house.d / 2 + out };
}

const yard = front('west', 1.2);

/** 阿桑（针线摊主人、补鞋支线）立绘与 `asang` 热点位置：站在针线摊（SEWING_STALL）西侧守摊，不与门口「编竹篓的村妇」(-9.0,-1.3) 重叠。 */
export const ASANG_STAND = { x: -12.55, z: -1.65 };

export const VILLAGE = {
  elder: front('elder', 1.15),
  yard,
  child: { x: yard.x + 0.75, z: yard.z + 0.2 },
  qing: { x: 1.5, z: 3.6 },
  wan: { x: 2.6, z: 6.4 },
  rack: { x: 1.2, z: 2.2 },
  envoy: { x: 3.2, z: 13.2 },
  // 挡在仙使身前、朝村里的一侧，大约一步半。
  xie: { x: 2.85, z: 11.5 },
  // 法印把他砸开之后，人在界碑旁边。
  xieDown: { x: -3.4, z: 12.4 },
  stele: { x: -4.2, z: 10.6 },
  well: { x: 2.4, z: -6.2 },
};

/** 村西尽头、溪西的荒废祠堂。门朝东，对着石桥。尺寸是院子落地后的包围盒。 */
export const SHRINE = { x: -31.4, z: -4.2, w: 12.6, d: 12.8, rot: Math.PI / 2 };

/**
 * 优化不见村时加的屋舍和树石。都不动原有剧情点位，只往空处添；
 * 碰撞盒在 obstacles 里按同一份数据补上。
 */
export const EXTRA_BUILDINGS = [
  { id: 'raisedGranary', x: 18.5, z: 8.5, yaw: -1.76, scale: 0.76, hw: 3.04, hd: 1.52 },
  { id: 'kuraStorehouse', x: -21.5, z: 15.5, yaw: 2.02, scale: 0.8, hw: 2.4, hd: 1.6 },
];

export const EXTRA_PROPS = [
  { id: 'jujubeTree', x: 14.5, z: 2.5, yaw: 0.4, scale: 0.85, block: 0.55 },
  { id: 'mulberryTree', x: -5.8, z: 14.8, yaw: 1.2, scale: 0.9, block: 0.55 },
  { id: 'weepingWillow', x: -18.5, z: 6.5, yaw: 0.5, scale: 0.72, block: 0.7 },
  { id: 'bambooClump', x: -23, z: 9, yaw: 0.3, scale: 0.5, block: 0.65 },
  { id: 'cherryTree', x: 6.0, z: -16.5, yaw: 0.8, scale: 0.75, block: 0.5 },
  { id: 'taihuRock', x: -6.8, z: -11.8, yaw: 0.4, scale: 1.15, block: 0.4 },
  { id: 'streamWaterWheel', x: -13.2, z: 10.2, yaw: Math.PI / 2, scale: 0.82, block: 1.3 },
  { id: 'wineJar', x: 8.6, z: 8.8, yaw: 0.4, scale: 1.0, block: 0.25 },
  { id: 'barrel', x: 5.4, z: 7.4, yaw: 0.6, scale: 0.9, block: 0.32 },
  { id: 'handCart', x: 7.6, z: 12.6, yaw: 1.1, scale: 0.88, block: 0.65 },
  { id: 'stoneLantern', x: 3.4, z: 8.0, yaw: 0.2, scale: 0.9, block: 0.2 },
  { id: 'stoneLantern', x: -3.4, z: 0.5, yaw: 0.5, scale: 0.9, block: 0.2 },
  { id: 'stoneLantern', x: 3.4, z: -10, yaw: 0.2, scale: 0.9, block: 0.2 },
  { id: 'bronzeLampStand', x: -4.8, z: 12.8, yaw: 0.3, scale: 0.85, block: 0.14 },
  { id: 'tsukubaiBasin', x: -4.2, z: 1.7, yaw: 0.3, scale: 0.8, block: 0.34 },
];

/** 剥豆的老妇挪到周伯家西侧墙外，和门口递碗的周伯分开。 */
export const BEAN_WOMAN = { x: -12.8, z: 12.0 };

/** 青芜/晒场边的竹匾晒架（晒不干的松针）。 */
export const PINE_TRAYS = [
  { x: 3.5, z: -1.5, yaw: 0.2 },
  { x: 3.9, z: 0.0, yaw: -0.3 },
  { x: 3.5, z: 1.6, yaw: 0.1 },
];

/** 阿桑的缝补摊，摆在村西屋前。 */
export const SEWING_STALL = { x: -10.9, z: -1.65, yaw: 0.05 };

/** 荒废祠堂门前的旧香炉，和院子里打旋的灰白落叶。 */
export const CENSER = { x: -24.5, z: -6.2 };

/**
 * 村口断阶与村后小坡的磨损石阶（纯视觉，不挡路）。
 * 每项 [x, z, 宽, 厚, 偏转]：南口几步顺着裂隙绕过岩肩，断在雾幕前；
 * 北口顺着小坡往界碑走，最后一级半埋在土里。
 */
export const STONE_STEPS = [
  [1.7, 23.8, 2.9, 0.06, -0.32],
  [-0.3, 25.6, 2.6, 0.05, -0.38],
  [-2.1, 27.3, 2.3, 0.05, 0.24],
  [-1.0, 29.0, 2.1, 0.04, 0.42],
  [0.0, 30.5, 2.0, 0.04, 0.06],
  [0.7, -25.8, 2.8, 0.05, 0.3],
  [-0.7, -27.5, 3.0, 0.05, 0.22],
  [0.1, -29.0, 2.8, 0.04, -0.06],
  [0.0, -31.0, 2.6, 0.04, 0.04],
];

/** 自定义小件的碰撞盒（竹匾架、缝补桌、香炉）。 */
export const CUSTOM_SOLIDS = [
  { x: SEWING_STALL.x, z: SEWING_STALL.z, yaw: SEWING_STALL.yaw, hw: 0.85, hd: 0.42 },
  ...PINE_TRAYS.map((t) => ({ x: t.x, z: t.z, yaw: t.yaw, hw: 0.68, hd: 0.55 })),
  { x: CENSER.x, z: CENSER.z, yaw: 0, hw: 0.42, hd: 0.42 },
];

// 祠堂路两旁的石灯、老槐树
EXTRA_PROPS.push(
  { id: 'stoneLantern', x: -20.2, z: -6.2, yaw: 0.3, scale: 0.9, block: 0.2 },
  { id: 'stoneLantern', x: -20.2, z: -2.2, yaw: 0.6, scale: 0.9, block: 0.2 },
  { id: 'scholar', x: 14.2, z: -2.4, yaw: 0.4, scale: 0.62, block: 0.62 },
);
