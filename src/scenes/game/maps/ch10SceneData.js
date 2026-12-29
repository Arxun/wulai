/**
 * 第十章两张舞台图的 3D 布景纯数据（零 three / React，供渲染组件、obstacles 与 vitest 共用）。
 * - 模型均为 Polyfork CC BY 4.0 GLB（顶点色驱动）与本章 Blender 自建阴刻古碑，尺寸经 Blender 实测（见 CH10_MODEL_SIZE）；
 * - 摆件与碰撞同源生成，保证「看到的东西撞得到、剧情站位绝不压在碰撞体里」；
 * - 地府之门与引魂石桥：晚宁从血海沿窄石阶回城的坐标为 (2.5,-30)→(2.2,-22)→(1.6,-14)，故在 x∈[-0.6,4.6] 铺设引魂石桥，
 *   立绘贴地统一走 ch10StageGroundY（桥面高度），保证她每一步踩在石桥上、不穿模不悬空。
 */

export const CH10_MODELS = {
  underworldGate: '/models/ch10/underworld-gate.glb',
  runePortal: '/models/ch10/megalith-rune-portal.glb',
  cityGate: '/models/ch10/city-gate.glb',
  cityWall: '/models/ch10/city-wall.glb',
  queTower: '/models/ch10/que-tower.glb',
  cornerTower: '/models/ch10/wall-corner-tower.glb',
  guardianBeast: '/models/ch10/stone-guardian-beast.glb',
  shrine: '/models/ch10/ancestral-shrine.glb',
  windlassWell: '/models/ch10/windlass-well.glb',
  wellHead: '/models/ch10/crypt-well-head.glb',
  fireBrazier: '/models/ch10/dragonfire-brazier.glb',
  crystalPyre: '/models/ch10/witchfire-pyre.glb',
  crystalCluster: '/models/ch10/dark-crystal-cluster.glb',
  brokenColumn: '/models/ch10/broken-column.glb',
  tatteredBanner: '/models/ch10/tattered-banner.glb',
  deadTree: '/models/ch10/dead-tree.glb',
  fencePanel: '/models/ch10/stone-fence-panel.glb',
  stoneLantern: '/models/ch10/stone-lantern.glb',
  flagstoneTile: '/models/ch10/flagstone-tile.glb',
  paifang: '/models/ch10/paifang.glb',
  hexPavilion: '/models/ch10/hex-pavilion.glb',
  obsidianFang: '/models/ch10/obsidian-fang.glb',
  ishigakiWall: '/models/ch10/ishigaki-wall.glb',
  templeWall: '/models/ch10/temple-wall.glb',
  portcullis: '/models/ch10/portcullis.glb',
  chainSegment: '/models/ch10/chain-segment.glb',
  stoneAltar: '/models/ch10/stone-altar.glb',
  standingBrazier: '/models/ch10/standing-brazier.glb',
  roundAltar: '/models/ch10/ancient-round-altar.glb',
  pine: '/models/ch10/pine.glb',
  guyueStele: '/models/ch10/guyue-stele.glb',
  sideStele: '/models/ch10/ch10-stele.glb',
};

/** 原 GLB 尺寸 [宽 X, 高 Y, 深 Z]（Blender 实测，顶底与包围盒规格表，测试用来核对）。 */
export const CH10_MODEL_SIZE = {
  underworldGate: [3.055, 3.2, 1.585],
  runePortal: [3.398, 4.007, 1.402],
  cityGate: [12.0, 13.904, 8.0],
  cityWall: [4.0, 7.2, 4.0],
  queTower: [4.0, 9.163, 4.0],
  cornerTower: [8.0, 12.435, 8.0],
  guardianBeast: [1.0, 2.059, 2.0],
  shrine: [4.0, 5.486, 4.0],
  windlassWell: [4.0, 3.75, 4.0],
  wellHead: [2.0, 1.385, 2.0],
  fireBrazier: [1.04, 1.589, 1.205],
  crystalPyre: [1.699, 1.198, 1.839],
  crystalCluster: [1.51, 1.638, 1.131],
  brokenColumn: [1.785, 2.695, 2.432],
  tatteredBanner: [1.612, 4.0, 0.911],
  deadTree: [3.187, 5.0, 1.872],
  fencePanel: [4.0, 1.0, 0.38],
  stoneLantern: [0.56, 1.4, 0.56],
  flagstoneTile: [4.0, 0.062, 4.0],
  paifang: [8.252, 7.017, 2.892],
  hexPavilion: [5.094, 5.051, 4.657],
  obsidianFang: [1.229, 2.9, 0.945],
  ishigakiWall: [2.0, 2.025, 2.0],
  templeWall: [4.0, 2.6, 0.944],
  portcullis: [2.0, 2.62, 0.4],
  chainSegment: [0.983, 0.231, 0.25],
  stoneAltar: [1.575, 0.98, 1.0],
  standingBrazier: [0.922, 1.107, 0.972],
  roundAltar: [1.2, 1.018, 1.2],
  pine: [7.357, 5.992, 5.99],
  guyueStele: [1.938, 3.512, 0.754],
  sideStele: [1.494, 2.912, 0.659],
};

export const GATE_BRIDGE = { x0: -0.6, x1: 4.6, z0: -32.2, z1: -20.5, yGate: -0.55 };

/** 引魂石桥面高度（城台 z=-20.5 处 y=0 平缓接到魔门台基 z=-33.2 处 y=-0.55）。 */
export function ch10BridgeDeckY(z) {
  const { z0, z1, yGate } = GATE_BRIDGE;
  const t = Math.max(0, Math.min(1, (z - z0) / (z1 - z0)));
  // 引魂古石拱桥：栏口 y=0 缓升到桥中拱顶约 +0.45m 再落向魔门台基 yGate
  const base = yGate * (1 - t);
  const arch = 0.52 * Math.sin(Math.PI * t);
  return base + arch;
}

/** 立绘贴地统一高度：在引魂石桥/魔门高台上时踩在桥板/台面上，其余走地图 terrainHeight。 */
export function ch10StageGroundY(x, z, terrainHeight) {
  const { x0, x1, z0, z1 } = GATE_BRIDGE;
  if (x >= x0 && x <= x1 && z >= z0 - 4.2 && z <= z1 + 0.05) {
    if (z <= z0) return GATE_BRIDGE.yGate;
    return ch10BridgeDeckY(z);
  }
  return terrainHeight(x, z);
}

function makePackBuilder() {
  const items = [];
  const boxes = [];
  const circles = [];
  function add(model, x, z, opts = {}) {
    items.push({
      model, x, z,
      yaw: opts.yaw || 0,
      rx: opts.rx || 0,
      rz: opts.rz || 0,
      scale: opts.scale ?? 1,
      desat: opts.desat || 0,
      y: opts.y,
      yOffset: opts.yOffset || 0,
      tint: opts.tint || '#ffffff',
      tag: opts.tag || '',
    });
    if (opts.r) circles.push({ x, z, r: opts.r });
    if (opts.hw && opts.hd) boxes.push({ x, z, hw: opts.hw, hd: opts.hd });
  }
  return { items, boxes, circles, add };
}

// ───────────────────────── ch10-gate（门隙前 · 来城门楼高台与地府深渊） ─────────────────────────
const gate = makePackBuilder();
export const GATE_LAMP_POS = [[-5.6, -18.6], [9.2, -17.8], [12.8, -9.5], [11.5, -1.5]];

{
  const { add } = gate;
  // 1) 北侧石栏：沿 z=-21.0 连续铺满，只在引魂石桥口 x∈[-0.6,4.6] 留缺（无缝拼接，不留悬浮断块）
  // 左段 [-26, -0.6]：用 5 段每段宽 5.08（原宽 4m，scaleX=1.27）
  const leftStart = -26.0, leftEnd = -0.6;
  const lSegs = 5, lW = (leftEnd - leftStart) / lSegs;
  for (let i = 0; i < lSegs; i++) {
    add('fencePanel', leftStart + lW * (i + 0.5), -21.05, { scale: [lW / 4, 1.22, 1.15], tint: '#cfd6df' });
  }
  // 右段 [4.6, 26]：5 段
  const rightStart = 4.6, rightEnd = 26.0;
  const rSegs = 5, rW = (rightEnd - rightStart) / rSegs;
  for (let i = 0; i < rSegs; i++) {
    add('fencePanel', rightStart + rW * (i + 0.5), -21.05, { scale: [rW / 4, 1.22, 1.15], tint: '#cfd6df' });
  }
  // 桥口两侧一对石镇兽（面朝南迎人，也镇住断桥口），位置避开晚宁走桥 x≈2.5 与陆沉 (3.5,-16)
  add('guardianBeast', -3.6, -20.0, { scale: 1.05, yaw: 0.12, r: 0.72 });
  add('guardianBeast', 7.6, -20.0, { scale: 1.05, yaw: -0.12, r: 0.72 });

  // 2) 来城门楼（西北高处，双层飞檐城楼+红漆拱门上墙，宏伟正面朝向城内 +Z）
  add('cityGate', -18.4, -24.6, { scale: 1.04, yaw: 0.32, desat: 0.78, tint: '#b8c6d8' });
  // 城楼与西、东方向的夯土城墙衔接（全部在 walkSdf 外圈或北沿外，围合城头）
  for (let i = 0; i < 7; i++) {
    // 北段西翼与东翼沿 z=-24 延伸，避开城楼下红门及古桥视线
    add('cityWall', -27.5 - i * 4.0, -26.0, { yaw: 0, scale: 1, desat: 0.8, tint: '#aebfd4' });
  }
  // 城内沿东西边界的城墙（在 |x|=27.5，可走范围 |x|<=25 之外，形成环抱感且不碰任何 NPC 站位）
  for (let z = -22; z <= 26; z += 4.0) {
    add('cityWall', -28.0, z, { yaw: Math.PI * 0.5, scale: 1, desat: 0.8, tint: '#aebfd4' });
    add('cityWall', 28.0, z, { yaw: Math.PI * 0.5, scale: 1, desat: 0.8, tint: '#aebfd4' });
  }
  // 南界城墙（z=28.5，双汉阙之间留出神道豁口）
  for (let x = -26; x <= 26; x += 4.0) {
    if (Math.abs(x) < 9) continue;
    add('cityWall', x, 28.5, { scale: 1, desat: 0.8, tint: '#aebfd4' });
  }
  // 四角城角楼
  for (const [cx, cz] of [[-28, -26], [28, -26], [-28, 28.5], [28, 28.5]]) {
    add('cornerTower', cx, cz, { scale: 0.95 });
  }
  // 南入口神道双汉阙（玩家身后回望或余光看城时有巍峨汉阙，不挡主北向视线）
  add('queTower', -11.5, 24.5, { scale: 1.08, yaw: 0, r: 1.9 });
  add('queTower', 11.5, 24.5, { scale: 1.08, yaw: 0, r: 1.9 });

  // 城内来城殿宇屋宇错落（全部在可走区外圈 x=±26~33 或 z=29~35，绝不挡 NPC 也不挡主视线）
  const houses = [[-26.5, -8, 0.4, 1.35], [-26.5, 4, 0.2, 1.2], [-26.5, 15, 0.5, 1.3], [26.5, -10, -0.4, 1.3], [26.5, 2, -0.3, 1.2], [26.5, 14, -0.5, 1.35], [-18, 31, Math.PI, 1.25], [-4, 32, Math.PI, 1.2], [4, 32, Math.PI, 1.2], [18, 31, Math.PI, 1.25]];
  for (const [hx, hz, yaw, s] of houses) {
    add('shrine', hx, hz, { yaw, scale: s });
  }
  // 城内古树（避开所有 NPC 点与切镜门牌 (-20,16)：xie(-21.5,5) 与 (-20,16) 附近只放远界外树）
  for (const [tx, tz, s, yaw] of [[-25.5, -15.5, 1.25, 0.4], [24.5, -16, 1.3, 2.1], [24.8, 7.5, 1.2, 1.2], [-24.8, -2, 1.1, 0.8], [22, 24, 1.2, 2.8]]) {
    add('pine', tx, tz, { scale: s, yaw, r: 0.7 });
  }

  // 3) 深渊血海两岸的黑曜石尖碑林、断柱与魔晶簇（在引魂桥两侧，绝不占桥道 x∈[-0.6,4.6]）
  const fangs = [
    [-19, -27, 4.6], [-15, -31, 6.2], [-11, -26, 4.2], [-8.5, -34, 7.8], [-14, -39, 9.5], [-21, -36, 8.4], [-6, -38, 5.4], [-3.2, -25.5, 3.6],
    [22, -28, 5.0], [18, -32, 6.8], [13.5, -27.5, 4.6], [11.8, -35, 8.0], [24, -38, 9.0], [16, -40, 10.2], [8.2, -39, 6.0], [7.4, -24.8, 3.8],
  ];
  fangs.forEach(([x, z, h], i) => {
    const s = h / 2.9;
    add('obsidianFang', x, z, { y: -3.0, scale: [s, s, s], yaw: i * 1.37, rz: (i % 2 ? -1 : 1) * 0.05, tint: '#ffffff' });
  });
  // 深渊外围玄武岩与断石柱（残破封门遗迹）
  for (const [x, z, s, yaw] of [[-23, -29, 1.6, 0.2], [-17, -33, 1.3, 1.1], [21, -30, 1.7, -0.3], [15.5, -35, 1.4, 2.4], [-13, -24, 1.1, 0.7], [16.5, -23.5, 1.2, 2.2]]) {
    add('brokenColumn', x, z, { y: -2.6, scale: s, yaw, tint: '#9aa3b0' });
  }
  // 魔晶簇（染暗血红晶）
  for (const [x, z, s] of [[-6.2, -22.8, 1.1], [8.4, -22.4, 1.2], [-9.5, -29.5, 1.5], [12.5, -30.5, 1.4], [-4.8, -32.5, 1.0], [9.2, -33.0, 1.1]]) {
    add('crystalCluster', x, z, { y: -2.2, scale: s, yaw: x * 0.7, tint: '#d85262' });
  }
  // 残破战幡：斜插在深渊两岸高台，营造大战后封门古战场气象
  for (const [x, y, z, yaw, rz] of [[-7.6, -1.8, -23.0, 0.3, 0.08], [10.2, -1.8, -22.8, -0.4, -0.08], [-12.4, -1.6, -28.5, 0.5, 0.12], [15.8, -1.6, -28.0, -0.2, -0.1], [-18, -1.5, -24, 0.1, 0.06], [19, -1.5, -25, -0.3, -0.06]]) {
    add('tatteredBanner', x, z, { y, scale: 1.35, yaw, rz, tint: '#b9a9a6' });
  }
}

export const GATE_PACK_ITEMS = gate.items;
export const GATE_OBSTACLES = { boxes: gate.boxes, circles: gate.circles };

// 地府魔门主件独立渲染（可单独控制红光门缝、震动、后仰崩裂）的锚点常量
export const GATE_UNDERWORLD = { x: 2.0, y: GATE_BRIDGE.yGate, z: -34.9, scaleXZ: 6.2, scaleY: 6.2, scaleZ: 3.1 };
export const GATE_FIRE_BRAZIERS = [
  { x: -4.6, z: -24.2, y: -1.35, scale: 2.35 },
  { x: 8.6, z: -24.2, y: -1.35, scale: 2.35 },
  { x: -8.2, z: -33.6, y: -1.2, scale: 3.0 },
  { x: 12.2, z: -33.6, y: -1.2, scale: 3.0 },
];
export const GATE_RUNE_PORTALS = [
  { x: -11.6, y: -2.6, z: -38.5, scale: 3.3, yaw: 0.22 },
  { x: 15.6, y: -2.6, z: -38.5, scale: 3.3, yaw: -0.22 },
];
/** 六道上古封门仙锁金链：从魔门左侧锁柱锚点到右侧锁柱锚点的斜交叉封门链 */
export const GATE_CHAIN_ANCHORS = [{ x: -7.3, z: -32.35 }, { x: 11.3, z: -32.35 }];
export const GATE_CHAIN_RUNS = [
  { a: [-7.3, 5.2, -32.2], b: [11.3, 3.8, -32.2], sag: 0.55 },
  { a: [-7.3, 7.8, -32.2], b: [11.3, 6.2, -32.2], sag: 0.6 },
  { a: [-7.3, 10.4, -32.25], b: [11.3, 8.8, -32.25], sag: 0.6 },
  { a: [-7.3, 3.6, -32.15], b: [11.3, 10.8, -32.3], sag: 0.45 },
  { a: [-7.3, 13.0, -32.3], b: [11.3, 5.0, -32.15], sag: 0.4 },
  { a: [-7.3, 14.8, -32.35], b: [11.3, 12.4, -32.35], sag: 0.5 },
];

// ───────────────────────── ch10-well（观后祖井 · 古碑阵与天都观山门旧阵） ─────────────────────────
const well = makePackBuilder();
export const WELL_LAMP_POS = [[-8.5, 3.5], [12.8, -3.0], [-12.5, 9.5], [13.5, 7.5]];

export const WELL_ARRAY_STELE = { x: 5.8, z: -10.8, yaw: 0.1, scale: 0.95 };
export const WELL_MAIN_STELE = { x: -8.8, z: -13.6, yaw: 0.22, scale: 1.18 };
export const WELL_SIDE_STELES = [
  { x: -12.8, z: -12.2, yaw: 0.42, scale: 1.0 },
  { x: -14.0, z: -7.6, yaw: 0.85, scale: 1.0 },
  { x: -13.6, z: -3.0, yaw: 1.05, scale: 0.96 },
  { x: -4.6, z: -16.8, yaw: 0.05, scale: 1.0 },
  { x: -10.8, z: -17.2, yaw: 0.25, scale: 0.95 },
];

{
  const { add } = well;
  // 1) 祖井：中式辘轳瓦顶石井亭 windlassWell 主体（WELL_WELL_POS = [0, -4]）
  add('windlassWell', 0, -4, { scale: 1.42, yaw: 0, r: 2.35 });
  // 井前一方古圆祭坛/井台供石（偏离井心正前与 qingwu(-3,0) 站位，放东南侧 (3.4, -1.4)）
  add('roundAltar', 3.5, -1.2, { scale: 0.95, r: 0.62 });

  // 2) 六块古碑阵全部单独 <GlbObject> 渲染（主碑带 glyphInlay 金发光字芯，副碑刻「不得私改祭名」），此处只加碰撞圆
  for (const s of [WELL_MAIN_STELE, ...WELL_SIDE_STELES]) {
    well.circles.push({ x: s.x, z: s.z, r: 0.95 * s.scale });
  }

  // 3) 天都观山门旧阵与山门建筑（东北侧，陆沉站位 (2.8,-8.5) 与 (3,-8.5) 留足空间）
  // 阵眼旧祭石碑台（陆沉抬手按碑处，距 luchen(3,-8.5) 约 2.5m 侧身可及且不挡人）
  // 阵眼旧章碑：单独 <GlbObject> 渲染 sideStele（阴刻「不得私改祭名」，结局四被陆沉磨平），此处只加碰撞圆
  well.circles.push({ x: WELL_ARRAY_STELE.x, z: WELL_ARRAY_STELE.z, r: 0.78 });
  // 山门大牌坊（北侧界外 z=-24.5 作恢弘背景）
  add('paifang', 10.0, -24.8, { scale: 1.75, yaw: -0.16 });
  // 牌坊前两尊石镇兽（界外背景）
  add('guardianBeast', 4.6, -22.6, { scale: 1.3, yaw: 0.06 });
  add('guardianBeast', 15.4, -22.6, { scale: 1.3, yaw: -0.06 });
  // 牌坊后方的天都观主殿大屋宇（重檐高殿从牌坊上方露出）
  add('shrine', 10.0, -31.8, { scale: 2.65, yaw: 0 });
  // 观墙围合（北界 z=-21.5 左段与右段、东界 x=22.8 南北段、西界 x=-22.8，均在可走边界外不碰任何 NPC）
  for (let x = -20; x <= 2; x += 2.0) {
    add('ishigakiWall', x, -21.6, { scale: [1.05, 1.25, 0.8], tint: '#aeb8c4' });
  }
  for (let x = 17.5; x <= 22.5; x += 2.0) {
    add('ishigakiWall', x, -21.6, { scale: [1.05, 1.25, 0.8], tint: '#aeb8c4' });
  }
  for (let z = -20; z <= 24; z += 4.0) {
    add('templeWall', 23.2, z, { yaw: Math.PI * 0.5, scale: 1.1 });
    add('templeWall', -23.2, z, { yaw: Math.PI * 0.5, scale: 1.1 });
  }
  for (let x = -22; x <= 22; x += 4.0) {
    add('templeWall', x, 25.2, { scale: 1.1 });
  }

  // 山门旧阵两侧铜火盆（陆沉按碑两侧照明火盆，距陆沉 >2m 不挡不撞）
  add('standingBrazier', 0.2, -9.6, { scale: 1.6, r: 0.55 });
  add('standingBrazier', 7.6, -9.2, { scale: 1.6, r: 0.55 });

  // 苍松山林背景（全部放在界外或远离 NPC 处，树冠撑起道观山林天际线）
  const pines = [
    [-19.5, -18.5, 1.5, 0.2], [-20.5, -6, 1.35, 1.5], [-19.8, 8.5, 1.4, 2.4], [-18.5, 21.5, 1.5, 0.8],
    [20.0, -16.5, 1.55, 1.1], [20.5, -4.5, 1.35, 0.5], [20.0, 9.0, 1.45, 2.0], [17.5, 22.5, 1.5, 1.7],
    [-6, 27.5, 1.5, 0.3], [7, 27.8, 1.45, 1.9], [-13, -25.5, 1.8, 2.2], [19, -26.5, 1.85, 0.9],
  ];
  for (const [x, z, s, yaw] of pines) add('pine', x, z, { scale: s, yaw });

  // 枯树与断石点缀荒古碑林（避人）
  add('deadTree', -16.5, -16.5, { scale: 1.3, yaw: 0.4 });
  add('brokenColumn', -16.8, -0.5, { scale: 0.85, yaw: 1.2 });
}

for (const [lx, lz] of WELL_LAMP_POS) well.circles.push({ x: lx, z: lz, r: 0.55 });
export const WELL_PACK_ITEMS = well.items;
export const WELL_OBSTACLES = { boxes: well.boxes, circles: well.circles };
export const WELL_FIRE_BRAZIERS = [
  { x: 0.2, z: -9.6, scale: 1.6 },
  { x: 7.6, z: -9.2, scale: 1.6 },
];
export const WELL_WELL_POS = { x: 0, z: -4 };
export const WELL_ARRAY_CENTER = { x: 4.2, z: -9.8, r: 5.2 };
