/** 不见村的屋子和能走过去说话的点。门朝南（+Z），人站在门槛外。
 *  房子散开，不左右对称排成一条槽。 */
export const HOUSES = [
  { id: 'elder', x: -8.2, z: 6.2, w: 4.6, d: 3.5 },
  { id: 'west', x: -5.4, z: -5.2, w: 4.2, d: 3.4 },
  { id: 'east', x: 8.6, z: -0.6, w: 3.8, d: 3.3 },
  { id: 'far', x: 5.2, z: -9.4, w: 4.4, d: 3.6 },
];

function front(id, out) {
  const house = HOUSES.find((item) => item.id === id);
  return { x: house.x, z: house.z + house.d / 2 + out };
}

const yard = front('west', 1.2);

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

/** 村西尽头的荒废祠堂。门朝南，人站在门槛外。尺寸是模型落地后的包围盒。 */
export const SHRINE = { x: -11.4, z: -6.4, w: 3.09, d: 3.08 };
