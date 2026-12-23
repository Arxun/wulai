
/** 第七章外部素材。新模型出处见 public/models/ch7/CREDITS.md。 */
export const CH7_MODELS = {
  cityGate: '/models/ch7/city-gate.glb',
  cityWall: '/models/ch7/city-wall.glb',
  wallCornerTower: '/models/ch7/wall-corner-tower.glb',
  wallWatchtower: '/models/ch7/wall-watchtower.glb',
  queTower: '/models/ch7/que-tower.glb',
  smithy: '/models/ch7/smithy.glb',
  minkaFarmhouse: '/models/ch7/minka-farmhouse.glb',
  dobeiWall: '/models/ch7/dobei-wall.glb',
  ishigakiWall: '/models/ch7/ishigaki-wall.glb',
  cryptWall: '/models/ch7/crypt-wall.glb',
  ironDoor: '/models/ch7/iron-door.glb',
  portcullis: '/models/ch7/portcullis.glb',
  fieldBarricade: '/models/ch7/field-barricade.glb',
  rubbleMound: '/models/ch7/rubble-mound.glb',
  fallenAshlar: '/models/ch7/fallen-ashlar.glb',
  ironChest: '/models/ch7/iron-chest.glb',
  laundryLine: '/models/ch7/laundry-line.glb',
  laundryLineSmall: '/models/ch7/laundry-line-small.glb',
  laundryBasket: '/models/ch7/laundry-basket.glb',
  grainSack: '/models/ch7/grain-sack.glb',
  feedSack: '/models/ch7/feed-sack.glb',
  clayPot: '/models/ch7/clay-pot.glb',
  crate: '/models/ch7/crate.glb',
  table: '/models/ch7/table.glb',
  stool: '/models/ch7/stool.glb',
  bucket: '/models/ch7/bucket.glb',
  basketProduce: '/models/ch7/basket-produce.glb',
  dryingRack: '/models/ch7/drying-rack.glb',
  riceDrying: '/models/ch7/rice-drying.glb',
  ironBrazier: '/models/ch7/iron-brazier.glb',
  standingBrazier: '/models/ch7/standing-brazier.glb',
  crockery: '/models/ch7/crockery.glb',
  stoneWell: '/models/ch7/stone-well.glb',
  waterTrough: '/models/ch7/water-trough.glb',
  mossPatch: '/models/ch7/moss-patch.glb',
  rootIntrusion: '/models/ch7/root-intrusion.glb',
  stalactite: '/models/ch7/stalactite.glb',
  rockSpire: '/models/ch7/rock-spire.glb',
  stalagmite: '/models/ch7/stalagmite.glb',
  caveArch: '/models/ch7/cave-arch.glb',
  flagstoneTile: '/models/ch7/flagstone-tile.glb',
  drainGrate: '/models/ch7/drain-grate.glb',
  mossySteps: '/models/ch7/mossy-steps.glb',
  stoneMoonGate: '/models/ch7/stone-moon-gate.glb',
  stoneAltar: '/models/ch7/stone-altar.glb',
  // 已有素材复用
  machiyaTownhouse: '/models/ch5/machiya-townhouse.glb',
  kuraStorehouse: '/models/ch5/kura-storehouse.glb',
  rammedEarthFarmhouse: '/models/ch5/rammed-earth-farmhouse.glb',
  courtyardResidence: '/models/ch5/courtyard-residence.glb',
  wineInn: '/models/ch5/wine-inn.glb',
  marketStall: '/models/ch5/market-stall.glb',
  timberTowerHouse: '/models/ch5/timber-tower-house.glb',
  raisedGranary: '/models/ch5/raised-granary.glb',
  ancestralShrine: '/models/ch5/ancestral-shrine.glb',
  bench: '/models/ch5/teahouse-bench.glb',
  noticeBoard: '/models/ch5/bamboo-notice-board.glb',
  guardianBeast: '/models/ch5/stone-guardian-beast.glb',
  wineJar: '/models/ch5/clay-wine-jar.glb',
  barrel: '/models/ch5/wooden-barrel.glb',
  handCart: '/models/ch5/wooden-hand-cart.glb',
  lanternPost: '/models/ch5/lantern-post.glb',
  floorLantern: '/models/ch5/andon-floor-lantern.glb',
  stoneLantern: '/models/qingshan/stone-lantern.glb',
  scholarTree: '/models/ch5/chinese-scholar-tree.glb',
  mulberryTree: '/models/ch5/mulberry-tree.glb',
  potionRed: '/models/items/potion-hp.glb',
  potionBlue: '/models/items/potion-mp.glb',
  potionPurple: '/models/items/potion-hpBig.glb',
  soupPot: '/models/items/buff-giantSoup.glb',
  herbBundle: '/models/items/buff-focusIncense.glb',
  // 跨章节复用的院墙/石栏/钟楼/石狮素材
  woodenFence: '/models/ch6/wooden-fence-section.glb',
  stoneFence: '/models/ch6/stone-fence-panel.glb',
  gardenWall: '/models/ch6/chinese-garden-wall.glb',
  cryptWellHead: '/models/ch6/crypt-well-head.glb',
  boulderCluster: '/models/ch6/boulder-field-cluster.glb',
  largeBoulder: '/models/ch6/large-boulder.glb',
  rockOutcrop: '/models/ch6/rock-outcrop.glb',
  bellPavilion: '/models/ch6/temple-bell-pavilion.glb',
  templeHall: '/models/ch6/temple-main-hall.glb',
  guardianLion: '/models/ch6/guardian-lion-statue.glb',
  ironLanternPost: '/models/ch6/iron-trail-lantern-post.glb',
  bellTower: '/models/qingshan/temple-bell-tower.glb',
  hexPavilion: '/models/qingshan/chinese-hexagonal-pavilion.glb',
  fireBasket: '/models/ch5/kagaribi-fire-basket.glb',
};

/** 原 GLB 的未缩放尺寸 [宽 X, 高 Y, 深 Z]，用来和摆放共用碰撞盒。 */
export const CH7_MODEL_SIZE = {
  "cityGate": [
    12,
    13.904,
    8
  ],
  "cityWall": [
    4,
    7.2,
    4
  ],
  "wallCornerTower": [
    8,
    12.435,
    8
  ],
  "wallWatchtower": [
    4,
    4.805,
    4
  ],
  "queTower": [
    4,
    9.163,
    4
  ],
  "smithy": [
    8,
    5.638,
    4
  ],
  "minkaFarmhouse": [
    8,
    7.27,
    6
  ],
  "dobeiWall": [
    2,
    2,
    0.648
  ],
  "ishigakiWall": [
    2,
    2.025,
    2
  ],
  "cryptWall": [
    2,
    3,
    0.4
  ],
  "ironDoor": [
    1.5,
    2.35,
    0.381
  ],
  "portcullis": [
    2,
    2.62,
    0.4
  ],
  "fieldBarricade": [
    2,
    1.4,
    0.842
  ],
  "rubbleMound": [
    3.065,
    1.208,
    2.842
  ],
  "fallenAshlar": [
    0.653,
    0.262,
    0.292
  ],
  "ironChest": [
    0.905,
    0.587,
    0.586
  ],
  "laundryLine": [
    3.96,
    1.198,
    0.469
  ],
  "laundryLineSmall": [
    3.358,
    1.814,
    0.521
  ],
  "laundryBasket": [
    0.313,
    0.443,
    0.32
  ],
  "grainSack": [
    0.58,
    0.726,
    0.555
  ],
  "feedSack": [
    0.523,
    0.697,
    0.386
  ],
  "clayPot": [
    0.479,
    0.5,
    0.394
  ],
  "crate": [
    0.9,
    0.605,
    0.66
  ],
  "table": [
    1.6,
    0.762,
    0.7
  ],
  "stool": [
    0.5,
    0.5,
    0.5
  ],
  "bucket": [
    0.398,
    0.473,
    0.313
  ],
  "basketProduce": [
    0.5,
    0.53,
    0.5
  ],
  "dryingRack": [
    1.3,
    2.114,
    0.856
  ],
  "riceDrying": [
    2,
    1.21,
    0.702
  ],
  "ironBrazier": [
    0.673,
    1.59,
    0.672
  ],
  "standingBrazier": [
    0.922,
    1.107,
    0.972
  ],
  "crockery": [
    0.747,
    0.221,
    0.243
  ],
  "stoneWell": [
    1.569,
    1.86,
    1.6
  ],
  "waterTrough": [
    1.6,
    0.5,
    0.8
  ],
  "mossPatch": [
    0.714,
    0.076,
    0.593
  ],
  "rootIntrusion": [
    0.95,
    1.43,
    1.48
  ],
  "stalactite": [
    1.475,
    1.8,
    0.983
  ],
  "rockSpire": [
    1.292,
    3.5,
    1.458
  ],
  "stalagmite": [
    2.085,
    3,
    2.087
  ],
  "caveArch": [
    25.311,
    14.674,
    9.87
  ],
  "flagstoneTile": [
    4,
    0.062,
    4
  ],
  "drainGrate": [
    2,
    0.119,
    2
  ],
  "mossySteps": [
    2.83,
    1.3,
    2.895
  ],
  "stoneMoonGate": [
    3,
    3.115,
    0.5
  ],
  "stoneAltar": [
    1.575,
    0.98,
    1
  ],
  "machiyaTownhouse": [
    8,
    7.66,
    4
  ],
  "kuraStorehouse": [
    6,
    5.94,
    4
  ],
  "rammedEarthFarmhouse": [
    8,
    6.196,
    4
  ],
  "courtyardResidence": [
    16,
    5.786,
    16
  ],
  "wineInn": [
    8,
    8.878,
    8
  ],
  "marketStall": [
    4,
    3.958,
    4
  ],
  "timberTowerHouse": [
    8,
    12.651,
    8
  ],
  "raisedGranary": [
    8,
    5.814,
    4
  ],
  "ancestralShrine": [
    4,
    5.486,
    4
  ],
  "bench": [
    1.5,
    0.46,
    0.499
  ],
  "noticeBoard": [
    2.7,
    2.682,
    0.82
  ],
  "guardianBeast": [
    1,
    2.059,
    2
  ],
  "wineJar": [
    0.539,
    0.705,
    0.582
  ],
  "barrel": [
    0.6,
    0.9,
    0.585
  ],
  "handCart": [
    1.455,
    0.963,
    2.406
  ],
  "lanternPost": [
    0.468,
    2.4,
    0.934
  ],
  "floorLantern": [
    0.5,
    0.87,
    0.5
  ],
  "stoneLantern": [
    0.56,
    1.4,
    0.56
  ],
  "scholarTree": [
    8.272,
    6.527,
    8.155
  ],
  "mulberryTree": [
    3.89,
    5.085,
    3.573
  ],
  "potionRed": [
    0.043,
    0.158,
    0.046
  ],
  "potionBlue": [
    0.169,
    0.265,
    0.169
  ],
  "potionPurple": [
    0.079,
    0.18,
    0.079
  ],
  "soupPot": [
    0.527,
    0.294,
    0.392
  ],
  "herbBundle": [
    0.185,
    0.308,
    0.153
  ],

  "woodenFence": [2, 1.1, 0.24],
  "stoneFence": [4, 1, 0.38],
  "gardenWall": [3, 2.95, 1.267],
  "cryptWellHead": [2, 1.385, 2],
  "boulderCluster": [2.5, 1.452, 2],
  "largeBoulder": [2.2, 0.66, 1.389],
  "rockOutcrop": [2.5, 2.047, 2.5],
  "bellPavilion": [8, 6.634, 8],
  "templeHall": [24, 16.62, 20],
  "guardianLion": [0.62, 1.203, 0.72],
  "ironLanternPost": [1.213, 2.399, 0.49],
  "bellTower": [4, 6.8, 4],
  "hexPavilion": [5.094, 5.051, 4.657],
  "fireBasket": [0.62, 1.244, 0.62]
};
