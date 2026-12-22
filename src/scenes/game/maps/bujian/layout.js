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
