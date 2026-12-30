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
      south: { x: 0, z: 35.2, yaw: 0 },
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
        to: 'bujian-edge',
        kind: 'stele',
        x: -2.1,
        z: -30.6,
        yaw: 0,
        halfW: 1.1,
        halfD: 1.4,
        label: '村界外',
        hotspot: { id: 'toEdge', label: '往村界外（仙符）' },
      },
      {
        to: 'huangshan',
        kind: 'stele',
        x: 2.2,
        z: -30.6,
        yaw: 0,
        halfW: 1.25,
        halfD: 1.4,
        label: '黄山步道',
        hotspot: { id: 'toHuangshan', label: '往黄山步道' },
      },
    ],
    land: {
      north: { x: 0, z: -27, yaw: Math.PI },
      edge: { x: -2.1, z: -27.3, yaw: Math.PI },
      trail: { x: 2.2, z: -27.3, yaw: Math.PI },
    },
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
    leave: [
      {
        to: 'bujian',
        kind: 'stele',
        x: 8.1,
        z: 114,
        yaw: Math.PI,
        halfW: 1.8,
        halfD: 1.2,
        label: '不见村',
        hotspot: { id: 'backVillageTrail', label: '回不见村' },
      },
      {
        to: 'ch4-luanshi',
        kind: 'stele',
        x: 4,
        z: -118,
        yaw: 0,
        halfW: 1.8,
        halfD: 1.2,
        label: '乱石坡',
        hotspot: { id: 'toLuanshiTrail', label: '上乱石坡（往请山台）' },
      },
    ],
    land: {
      south: { x: 6.25, z: 106, yaw: 0 },
      north: { x: 4, z: -114, yaw: 0 },
    },
  },
  'ch4-luanshi': {
    leave: [
      {
        to: 'huangshan',
        kind: 'stele',
        x: 0,
        z: 114,
        yaw: Math.PI,
        label: '黄山步道',
        hotspot: { id: 'backHuangshan', label: '回黄山步道' },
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
      {
        // 山应后往天都峰方向去：自听风台侧台穿云/栈道往第五程夜路（askDown 后放行）
        to: 'ch5-nightroad',
        kind: 'sign',
        x: -18.2,
        z: -40.5,
        yaw: Math.PI / 2,
        label: '云海栈道',
        halfW: 1.6,
        halfD: 1.2,
        hotspot: { id: 'toNightroadDown', label: '往云海栈道（去天都峰）' },
      },
    ],
    land: {
      south: { x: 0, z: 88, yaw: 0 },
      north: { x: 0, z: -88, yaw: Math.PI },
      deck: { x: -11.2, z: -37.2, yaw: 0.6 },
      seed: { x: -2, z: -23, yaw: 0.568 }, // 剧情试玩上山档落点：距种子戏触发圈外沿 1.8m，镜头朝听风台观景台
      nightroad: { x: -14.8, z: -43.0, yaw: 2.2 }, // 从第五程夜路回听风台的安全落点（不压触发盒）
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
      {
        to: 'ch4-tingfeng',
        kind: 'stele',
        x: 11.54,
        z: 106.8,
        yaw: 1.735,
        label: '听风台',
        halfW: 1.1,
        halfD: 1.0,
        hotspot: { id: 'backTingfengFromRoad', label: '回听风台（第四程）' },
      },
    ],
    land: {
      north: { x: -2, z: -78, yaw: Math.PI },
      south: { x: 13.0, z: 99.0, yaw: 0 },
    },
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
        kind: 'gate',
        x: 0,
        z: -108.6,
        yaw: 0,
        label: '天都峰',
        halfW: 2.3,
        halfD: 1.7,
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
        kind: 'gate',
        x: 0,
        z: 105.6,
        yaw: Math.PI,
        label: '云海夜市',
        halfW: 3.6,
        halfD: 1.4,
        hotspot: { id: 'backMarket', label: '回云海夜市' },
      },
      {
        to: 'ch6-outer',
        kind: 'gate',
        x: 0,
        z: -91,
        yaw: 0,
        label: '天都观',
        halfW: 5.1,
        halfD: 1.3,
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
        halfW: 5.1,
        halfD: 1.3,
        hotspot: { id: 'backCloudroad', label: '回云海长路' },
      },
      {
        to: 'ch6-inner',
        kind: 'gate',
        x: 0,
        z: -76,
        yaw: 0,
        label: '内院',
        halfW: 1.6,
        halfD: 1.2,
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
        halfW: 1.6,
        halfD: 1.2,
        hotspot: { id: 'backOuter', label: '回外院' },
      },
      {
        to: 'ch6-well',
        kind: 'gate',
        x: 42,
        z: -18,
        yaw: -Math.PI / 2,
        label: '观后古井',
        halfW: 1.2,
        halfD: 1.6,
        hotspot: { id: 'toWell', label: '往观后古井' },
      },
    ],
    land: {
      south: { x: 0, z: 68, yaw: 0 },
      north: { x: 0, z: -67, yaw: Math.PI },
      east: { x: 38.0, z: -18, yaw: Math.PI / 2 },
    },
  },
  'ch6-well': {
    leave: [
      {
        to: 'ch6-inner',
        kind: 'gate',
        x: 22,
        z: 16,
        yaw: -Math.PI / 2,
        label: '内院',
        halfW: 1.2,
        halfD: 1.6,
        hotspot: { id: 'backInner', label: '回内院' },
      },
    ],
    land: {
      east: { x: 18.0, z: 16, yaw: Math.PI / 2 },
      south: { x: 18.0, z: 16, yaw: Math.PI / 2 },
    },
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
        halfW: 2.9,
        halfD: 1.4,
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
        halfW: 2.3,
        halfD: 1.2,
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

  // 第八程血海四图（用户 2026-12-24 扩展：坠落石台 → 浅滩石脊主战区 → 退路逃亡长图；残碑骨道为偏僻支线秘境）
  // 回古井不走普通路牌：在 ch8-steps 山顶古井石门完成撤退由 completeCh8RetreatToWell 切第九章 ch9-well（place: 'fromWell'，祖井栏边），不再回第六章 ch6-well。
  'ch8-fall': {
    leave: [
      { to: 'ch8-bloodsea', kind: 'gate', x: 0, z: -31, yaw: 0, label: '血海浅滩', hotspot: { id: 'toBloodsea', label: '下往血海浅滩' } },
    ],
    land: {
      backFromBloodsea: { x: 0, z: -26.2, yaw: Math.PI },
      top: { x: 0, z: 23.5, yaw: 0 },
    },
  },
  'ch8-bloodsea': {
    leave: [
      { to: 'ch8-fall', kind: 'stele', x: -6.5, z: 42.2, yaw: Math.PI * 0.9, label: '门隙裂口', hotspot: { id: 'backFall', label: '回门隙裂口' } },
      { to: 'ch8-stele-maze', kind: 'gate', x: -48.5, z: -41.5, yaw: Math.PI * 0.25, label: '残石窄缝', hotspot: { id: 'toSteleMaze', label: '残石堆里一道窄石缝' } },
      { to: 'ch8-steps', kind: 'gate', x: 47.6, z: -42.2, yaw: -Math.PI * 0.28, label: '旧门阶退路', hotspot: { id: 'toEscapeSteps', label: '往旧门阶退路' } },
    ],
    land: {
      fromFall: { x: 0, z: 37.0, yaw: 0 }, // 走坠落图北口石门下来落此，面北看向主战区
      fromMaze: { x: -44.5, z: -37.5, yaw: -Math.PI * 0.7 }, // 走迷宫南出口回来落 B 石门内侧，面朝东南沿支线栈道回主路
      fromSteps: { x: 43.4, z: -39.2, yaw: Math.PI * 0.85 }, // 从退路回来落东北角顶层残台上（距 C 石门 5.16m 防弹回），面朝西南顺石阶看主岛
    },
  },
  'ch8-stele-maze': {
    leave: [
      { to: 'ch8-bloodsea', kind: 'gate', x: 0, z: 64.0, yaw: Math.PI, label: '血海浅滩', hotspot: { id: 'backBloodseaFromMaze', label: '回主血海浅滩' } },
    ],
    land: {
      fromBloodsea: { x: 0, z: 59.0, yaw: 0 },
    },
  },
  // 第九程《抉择》三张专属夜图：两两双向成环互连（契约 leave 全部成对；land 距各门牌 ≥5m 且 |x|,|z|<35 防落地弹回）
  // 第十程两张终章舞台图：只与彼此互通，不回第九程（想回第九章重选请 Esc 读手动档）
  'ch10-gate': {
    leave: [
      { to: 'ch10-well', kind: 'gate', x: -20.0, z: 16.0, yaw: Math.PI * 0.5, halfW: 1.3, halfD: 1.1, label: '观后祖井旧阵', hotspot: { id: 'ch10ToWellFromGate', label: '往观后祖井·旧碑阵（切镜）' } },
    ],
    land: {
      opening: { x: 0.0, z: 12.0, yaw: 0 },                      // camYaw=0 镜头在南朝北：小武面北 -Z 望向引魂桥与地府魔门
      fromWell: { x: -15.0, z: 14.0, yaw: -0.64 },               // 镜头在西南，小武面东北望向场心与魔门
    },
  },
  'ch10-well': {
    leave: [
      { to: 'ch10-gate', kind: 'gate', x: 16.0, z: 15.0, yaw: Math.PI, halfW: 1.3, halfD: 1.1, label: '来城门隙前', hotspot: { id: 'ch10ToGateFromWell', label: '往门隙前（切镜）' } },
    ],
    land: {
      fromGate: { x: 11.0, z: 13.0, yaw: 0.58 },                 // 镜头在东南偏南，小武面西北看祖井与旧碑阵
      well: { x: 0.0, z: 5.5, yaw: 0 },                          // camYaw=0 镜头在南朝北，面北看祖井与古碑山门
    },
  },
  'ch9-well': {
    leave: [
      { to: 'ch9-night', kind: 'gate', x: 19.0, z: 12.0, yaw: -Math.PI * 0.5, halfW: 1.2, halfD: 1.6, label: '半山冷茶台', hotspot: { id: 'ch9ToNightFromWell', label: '穿月门往半山冷茶台' } },
      { to: 'ch9-pine', kind: 'gate', x: -11.0, z: 20.5, yaw: 0, halfW: 1.5, halfD: 0.9, label: '山门外老松', hotspot: { id: 'ch9ToPineFromWell', label: '沿下山石阶往老松石阶' } },
    ],
    land: {
      fromWell: { x: 0.0, z: -0.6, yaw: 0 },              // 血海撤退上来：就在祖井栏正南，抬头即见同一口井
      fromNight: { x: 13.2, z: 12.0, yaw: -Math.PI * 0.5 }, // 从东侧茶台月门回来
      fromPine: { x: -11.0, z: 14.5, yaw: Math.PI },        // 从南侧老松石阶门回来
    },
  },
  'ch9-night': {
    leave: [
      { to: 'ch9-well', kind: 'gate', x: -20.0, z: 10.5, yaw: Math.PI * 0.5, halfW: 1.2, halfD: 1.5, label: '观后古井', hotspot: { id: 'ch9ToWellFromNight', label: '穿月门回观后古井' } },
      { to: 'ch9-pine', kind: 'gate', x: -13.0, z: -20.0, yaw: 0, halfW: 1.4, halfD: 0.9, label: '老松石阶', hotspot: { id: 'ch9ToPineFromNight', label: '沿北山径往老松石阶' } },
    ],
    land: {
      fromWell: { x: -13.5, z: 10.5, yaw: -Math.PI * 0.5 },  // 从西月门进来，面朝东北石桌
      fromPine: { x: -12.5, z: -13.5, yaw: Math.PI * 0.65 }, // 从西北山径门进来
      night: { x: 1.5, z: 7.5, yaw: -0.7 },                  // 默认落点：迎面见石桌冷茶与回廊暖窗
    },
  },
  'ch9-pine': {
    leave: [
      { to: 'ch9-well', kind: 'gate', x: -15.5, z: 20.0, yaw: 0, halfW: 1.4, halfD: 0.9, label: '观后古井', hotspot: { id: 'ch9ToWellFromPine', label: '往观后古井夜台' } },
      { to: 'ch9-night', kind: 'gate', x: 15.5, z: 20.0, yaw: 0, halfW: 1.4, halfD: 0.9, label: '冷茶茶台', hotspot: { id: 'ch9ToNightFromPine', label: '往半山冷茶茶台' } },
    ],
    land: {
      fromWell: { x: -10.5, z: 18.0, yaw: 0 },               // 从西南古井山径进来，迎面见登山石阶与老松
      fromNight: { x: 10.5, z: 18.0, yaw: 0 },               // 从东南茶台山径进来
    },
  },
  'ch8-steps': {
    leave: [
      { to: 'ch8-bloodsea', kind: 'stele', x: 0, z: 82.0, yaw: Math.PI, label: '血海浅滩', hotspot: { id: 'backBloodseaFromSteps', label: '回血海浅滩（未开逃亡时）' } },
    ],
    land: {
      fromBloodsea: { x: 0, z: 76.0, yaw: 0 },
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
  return { kind: g.kind, x: g.x, z: g.z, label: g.label, yaw: g.yaw, halfW: g.halfW, halfD: g.halfD };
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
