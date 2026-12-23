/**
 * 图与图之间的路。每张图两块：
 *   leave  这张图通往别处的标记：牌子立在哪、什么样式、写什么字
 *   land   从别的图走进这张图时，人落在哪、脸朝哪
 * 场景的牌子、剧情的热点、读档的落点都从这里取，改一处不会漏。
 *
 * leave[].yaw 是牌子上字朝哪；land[].yaw 是人落下后脸朝哪。
 * hotspot 是这块牌子在剧情里对应哪个热点，坐标跟牌子是同一个。
 *
 * 纯数据，不 import 任何东西。
 */
export const LINKS = {
  banshan: {
    leave: [
      {
        to: 'yudao',
        kind: 'sign',
        x: 0,
        z: 7.35,
        yaw: Math.PI,
        label: '门前山道',
        hotspot: { id: 'exit', label: '往门前山道' },
      },
    ],
    land: { door: { x: 0.1, z: 4.6, yaw: 0 } },
  },
  yudao: {
    leave: [
      {
        to: 'banshan',
        kind: 'sign',
        x: 0,
        z: 41.6,
        yaw: Math.PI,
        label: '半山居',
        hotspot: { id: 'backInn', label: '回半山居' },
      },
      {
        to: 'songjie',
        kind: 'stele',
        x: 0,
        z: -41.6,
        yaw: 0,
        label: '松间石阶',
        hotspot: { id: 'song', label: '往松间石阶' },
      },
      {
        to: 'yudao-east',
        kind: 'sign',
        x: 41.4,
        z: 2,
        yaw: -Math.PI / 2,
        label: '山道东',
        hotspot: { id: 'toEast', label: '往山道东' },
      },
      {
        to: 'yudao-west',
        kind: 'sign',
        x: -41.4,
        z: 2,
        yaw: Math.PI / 2,
        label: '山道西',
        hotspot: { id: 'toWest', label: '往山道西' },
      },
    ],
    land: {
      north: { x: 0, z: -38.4, yaw: Math.PI },
      east: { x: 38.4, z: 2, yaw: Math.PI / 2 },
      west: { x: -38.4, z: 2, yaw: -Math.PI / 2 },
    },
  },
  'yudao-east': {
    leave: [
      {
        to: 'yudao',
        kind: 'sign',
        x: -15.4,
        z: 0.7,
        yaw: Math.PI / 2,
        label: '门前山道',
        hotspot: { id: 'backEast', label: '回门前山道' },
      },
    ],
    land: { west: { x: -11.2, z: 0.6, yaw: -Math.PI / 2 } },
  },
  'yudao-west': {
    leave: [
      {
        to: 'yudao',
        kind: 'sign',
        x: 15.4,
        z: -0.5,
        yaw: -Math.PI / 2,
        label: '门前山道',
        hotspot: { id: 'backWest', label: '回门前山道' },
      },
    ],
    land: { east: { x: 11.2, z: -0.9, yaw: Math.PI / 2 } },
  },
  songjie: {
    leave: [
      {
        to: 'yudao',
        kind: 'stele',
        x: 0,
        z: 76,
        yaw: Math.PI,
        label: '门前山道',
        hotspot: { id: 'backRoad', label: '回门前山道' },
      },
      {
        to: 'bujian',
        kind: 'gate',
        x: 0,
        z: -76,
        yaw: 0,
        label: '不见村',
        hotspot: { id: 'toVillage', label: '往不见村' },
      },
    ],
    land: { north: { x: 0, z: -72, yaw: Math.PI } },
  },
  bujian: {
    leave: [
      {
        to: 'songjie',
        kind: 'gate',
        x: 0,
        z: 32,
        yaw: Math.PI,
        label: '松间石阶',
        hotspot: { id: 'backSong', label: '回松间石阶' },
      },
      {
        to: 'ch4-luanshi',
        kind: 'stele',
        x: 0,
        z: -32,
        yaw: 0,
        label: '乱石坡',
        hotspot: { id: 'toTrail', label: '上乱石坡' },
      },
      {
        to: 'bujian-edge',
        kind: 'stele',
        x: 0,
        z: -30,
        yaw: 0,
        label: '村界外',
        hotspot: { id: 'toEdge', label: '往村界外' },
      },
    ],
    land: { north: { x: 0, z: -27, yaw: Math.PI } },
  },
  'bujian-edge': {
    leave: [
      {
        to: 'bujian',
        kind: 'gate',
        x: 0,
        z: 40,
        yaw: Math.PI,
        label: '不见村',
        hotspot: { id: 'edgeBack', label: '回不见村' },
      },
    ],
    land: {
      south: { x: 0, z: 32, yaw: 0 },
      north: { x: 0, z: -32, yaw: 0 },
    },
  },
  huangshan: {
    leave: [],
    land: { south: { x: 6.2, z: 112, yaw: 0 } },
  },
  'ch4-luanshi': {
    leave: [
      {
        to: 'bujian',
        kind: 'stele',
        x: 0,
        z: 114,
        yaw: Math.PI,
        label: '不见村',
        hotspot: { id: 'backVillage', label: '回不见村' },
      },
      {
        to: 'ch4-tingfeng',
        kind: 'stele',
        x: 0.2,
        z: -114,
        yaw: 0,
        label: '断碑岭',
        hotspot: { id: 'toTingfeng', label: '往断碑岭' },
      },
    ],
    land: {
      south: { x: 0, z: 108, yaw: 0 },
      north: { x: 0.1, z: -108, yaw: Math.PI },
    },
  },
  'ch4-tingfeng': {
    leave: [
      {
        to: 'ch4-luanshi',
        kind: 'stele',
        x: 0,
        z: 94,
        yaw: Math.PI,
        label: '乱石坡',
        hotspot: { id: 'backLuanshi', label: '回乱石坡' },
      },
      {
        to: 'ch4-qingshan',
        kind: 'stele',
        x: 0,
        z: -94,
        yaw: 0,
        label: '请山台',
        hotspot: { id: 'toQingshan', label: '往请山台' },
      },
    ],
    land: {
      south: { x: 0, z: 88, yaw: 0 },
      north: { x: 0, z: -88, yaw: Math.PI },
      deck: { x: -11.2, z: -37.2, yaw: 0.6 },
    },
  },
  'ch4-qingshan': {
    leave: [
      {
        to: 'ch4-tingfeng',
        kind: 'stele',
        x: 0,
        z: 103,
        yaw: Math.PI,
        label: '听风台',
        hotspot: { id: 'backTingfeng', label: '回听风台' },
      },
    ],
    land: { south: { x: 0, z: 90, yaw: 0 } },
  },
  'ch5-nightroad': {
    leave: [
      {
        to: 'ch5-market-a',
        kind: 'sign',
        x: -2,
        z: -86,
        yaw: 0,
        label: '云海夜市',
        hotspot: { id: 'toMarketA', label: '进云海夜市' },
      },
    ],
    land: { north: { x: -2, z: -78, yaw: Math.PI } },
  },
  'ch5-market-a': {
    leave: [
      {
        to: 'ch5-nightroad',
        kind: 'sign',
        x: 0,
        z: 115,
        yaw: Math.PI,
        label: '云海边缘',
        hotspot: { id: 'toNightroad', label: '回云海边缘' },
      },
      {
        to: 'ch5-market-b',
        kind: 'sign',
        x: 0,
        z: -100,
        yaw: 0,
        label: '灯街',
        hotspot: { id: 'toMarketB', label: '往灯街' },
      },
    ],
    land: {
      south: { x: 0, z: 105, yaw: 0 },
      north: { x: 0, z: -88, yaw: Math.PI },
    },
  },
  'ch5-market-b': {
    leave: [
      {
        to: 'ch5-market-a',
        kind: 'sign',
        x: 0,
        z: 115,
        yaw: Math.PI,
        label: '岁街',
        hotspot: { id: 'backMarketA', label: '回岁街' },
      },
      {
        to: 'ch6-cloudroad',
        kind: 'stele',
        x: 0,
        z: -108.6,
        yaw: 0,
        label: '天都峰',
        hotspot: { id: 'toCloudroad', label: '上云海长路' },
      },
    ],
    land: {
      south: { x: 0, z: 105, yaw: 0 },
      north: { x: 0, z: -102, yaw: Math.PI },
    },
  },
  'ch6-cloudroad': {
    leave: [
      {
        to: 'ch5-market-b',
        kind: 'stele',
        x: 0,
        z: 105.5,
        yaw: Math.PI,
        label: '云海夜市',
        hotspot: { id: 'backMarket', label: '回云海夜市' },
      },
      {
        to: 'ch6-outer',
        kind: 'gate',
        x: 0,
        z: -91,
        yaw: 0,
        label: '天都观',
        hotspot: { id: 'toOuter', label: '进天都观' },
      },
    ],
    land: {
      south: { x: 0, z: 99, yaw: 0 },
      north: { x: 0, z: -85, yaw: Math.PI },
    },
  },
  'ch6-outer': {
    leave: [
      {
        to: 'ch6-cloudroad',
        kind: 'gate',
        x: 0,
        z: 76,
        yaw: Math.PI,
        label: '云海长路',
        hotspot: { id: 'backCloudroad', label: '回云海长路' },
      },
      {
        to: 'ch6-inner',
        kind: 'gate',
        x: 0,
        z: -76,
        yaw: 0,
        label: '内院',
        hotspot: { id: 'toInner', label: '进内院' },
      },
    ],
    land: {
      south: { x: 0, z: 68, yaw: 0 },
      north: { x: 0, z: -67, yaw: Math.PI },
    },
  },
  'ch6-inner': {
    leave: [
      {
        to: 'ch6-outer',
        kind: 'gate',
        x: 0,
        z: 77,
        yaw: Math.PI,
        label: '外院',
        hotspot: { id: 'backOuter', label: '回外院' },
      },
      {
        to: 'ch6-well',
        kind: 'gate',
        x: 0,
        z: -77,
        yaw: 0,
        label: '观后古井',
        hotspot: { id: 'toWell', label: '往观后古井' },
      },
    ],
    land: {
      south: { x: 0, z: 68, yaw: 0 },
      north: { x: 0, z: -67, yaw: Math.PI },
    },
  },
  'ch6-well': {
    leave: [
      {
        to: 'ch6-inner',
        kind: 'gate',
        x: 0,
        z: 44,
        yaw: Math.PI,
        label: '内院',
        hotspot: { id: 'backInner', label: '回内院' },
      },
    ],
    land: { south: { x: 0, z: 37, yaw: 0 } },
  },
  'ch7-stair': {
    leave: [
      {
        to: 'ch7-street',
        kind: 'gate',
        x: 0,
        z: -43,
        yaw: 0,
        label: '门底街',
        hotspot: { id: 'toDoorStreet', label: '往门底街' },
      },
    ],
    land: {
      north: { x: 0, z: -34.5, yaw: Math.PI },
      top: { x: 0, z: 38.0, yaw: 0 },
    },
  },
  'ch7-street': {
    leave: [
      {
        to: 'ch7-stair',
        kind: 'sign',
        x: -3.8,
        z: 72.4,
        yaw: Math.PI,
        label: '古井石阶',
        hotspot: { id: 'toWellStair', label: '回古井石阶' },
      },
      {
        to: 'ch7-gate',
        kind: 'gate',
        x: 0.5,
        z: -73.8,
        yaw: 0,
        label: '门楼内侧',
        hotspot: { id: 'toGatehouse', label: '往门楼内侧' },
      },
    ],
    land: {
      south: { x: 0, z: 64.5, yaw: 0 },
      north: { x: 0.5, z: -63.5, yaw: Math.PI },
    },
  },
  'ch7-gate': {
    leave: [
      {
        to: 'ch7-street',
        kind: 'sign',
        x: -3.6,
        z: 62.5,
        yaw: Math.PI,
        label: '门底街',
        hotspot: { id: 'backDoorStreet', label: '回门底街' },
      },
    ],
    land: {
      south: { x: 0, z: 55.5, yaw: 0 },
      gateFront: { x: 0, z: -36, yaw: 0 },
    },
  },
};

/**
 * 牌子的摆放参数，按目的地取，加一张图也不会拿错。
 * 找不到就说一声，返回 null 让场景自己决定要不要画。
 */
export function gateOf(mapId, to) {
  const g = LINKS[mapId]?.leave.find((l) => l.to === to);
  if (!g) {
    console.warn(`[maps] ${mapId} 没有通往 ${to} 的牌子`);
    return null;
  }
  return { kind: g.kind, x: g.x, z: g.z, label: g.label, yaw: g.yaw };
}

/** 剧情热点的坐标。id 和牌子一一对应。找不到就说一声，落在原点总比崩掉好。 */
export function hotspotOf(mapId, id) {
  const g = LINKS[mapId]?.leave.find((l) => l.hotspot?.id === id);
  if (!g) {
    console.warn(`[maps] ${mapId} 没有热点「${id}」`);
    return { x: 0, z: 0 };
  }
  return { x: g.x, z: g.z };
}
