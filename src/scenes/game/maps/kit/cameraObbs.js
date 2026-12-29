/**
 * 相机防穿墙三维碰撞盒生成器（供地图 cameraObstacles 导出使用）。
 * 原则：只收封闭建筑主体、明确的墙体、月门墩柱与牌坊立柱；
 * 矮护栏（h < 2.3m）、圆碰撞树干、桌椅长凳小道具、摊棚薄顶一律不收，避免镜头被小物件乱拉。
 * 摊布/屋檐的视觉遮挡由透视点阵处理。
 */
const SKIP_BUILDING_IDS = new Set(['openFrontTeahouse', 'windlassWell']);

/** 未预分类盒列表里需要排除的小物件 / 栏杆 / 碑牌 tag */
const EXCLUDE_BOX_TAGS = new Set([
  'table', 'bench', 'prop', 'sign', 'tree', 'stoneLamp', 'lamp', 'pillar',
  'courtStele', 'stele', 'sealBar', 'tray', 'censer', 'fence', 'rail', 'barrier',
]);

function obb({ x, z, yaw = 0, hw, hd, y0, height }) {
  return { x, z, yaw: yaw || 0, hw, hd, y0, y1: y0 + height };
}

function dims(b) {
  if (!b) return null;
  const hw = b.hw != null ? b.hw : (b.w != null ? b.w / 2 : NaN);
  const hd = b.hd != null ? b.hd : (b.d != null ? b.d / 2 : NaN);
  if (!(hw > 0) || !(hd > 0)) return null; // 圆形碰撞（r）直接排除，树干石墩不拉镜头
  return { hw, hd, minSide: Math.min(hw, hd), maxSide: Math.max(hw, hd) };
}

/** 显式分类：walls 为真墙体/长墙段数组（h<2.3 的矮墙自动跳过），buildings 为封闭建筑碰撞块数组 */
export function buildWallAndBuildingCameraObbs({
  walls = [],
  buildings = [],
  groundYAt = null,
  wallHeight = 4.2,
  buildingHeight = 5.4,
} = {}) {
  const out = [];
  const seen = new Set();
  const pushBox = (src, height) => {
    const d = dims(src);
    if (!d) return;
    const y0 = groundYAt ? groundYAt(src.x, src.z) : (src.y0 ?? 0);
    const yaw = src.yaw || 0;
    const key = `${src.x.toFixed(2)},${src.z.toFixed(2)},${d.hw.toFixed(2)},${d.hd.toFixed(2)},${yaw.toFixed(2)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(obb({ x: src.x, z: src.z, yaw, hw: d.hw, hd: d.hd, y0, height }));
  };

  for (const w of walls) {
    const d = dims(w);
    if (!d) continue;
    if (w.h != null && w.h < 2.3) continue; // 矮院墙/石栏不挡高处镜头
    const h = w.h != null && w.h >= 2.3 ? w.h : wallHeight;
    pushBox(w, h);
  }
  for (const b of buildings) {
    if (!b || SKIP_BUILDING_IDS.has(b.id)) continue;
    const d = dims(b);
    if (!d || d.minSide < 1.0) continue; // 小于 2m 厚的小块不当房体
    const h = b.h != null && b.h >= 2.3 ? b.h : buildingHeight;
    pushBox(b, h);
  }
  return out;
}

/**
 * 未预分类混合碰撞盒的安全过滤（供 ch10 等只给 boxes 总表的地图使用）：
 * 排除圆盒/黑名单 tag/带真实高度且 <2.3m 的矮栏；只收厚度 ≥2.9m 的实体块或长度 ≥5m 的长墙段。
 */
export function buildMixedCameraObbs(boxes = [], { groundYAt = null, wallHeight = 3.2, buildingHeight = 4.6 } = {}) {
  const walls = [];
  const buildings = [];
  for (const b of boxes) {
    if (!b || (b.tag && EXCLUDE_BOX_TAGS.has(b.tag))) continue;
    const d = dims(b);
    if (!d) continue;
    if (b.h != null && b.h < 2.3) continue;
    if (d.minSide >= 1.45) buildings.push(b);
    else if (d.maxSide >= 2.5 && d.minSide >= 0.12 && d.minSide <= 1.35) walls.push(b);
  }
  return buildWallAndBuildingCameraObbs({ walls, buildings, groundYAt, wallHeight, buildingHeight });
}

/**
 * 第五章夜市构建器（只收封闭建筑主体、月门墩柱与牌坊立柱；摊棚顶不进相机碰撞盒）
 */
export function buildArchitectureCameraObbs({
  buildings = [],
  moonPillarBoxes = [],
  paifangPostBoxes = [],
  groundYAt = null,
} = {}) {
  const out = [];
  for (const b of buildings) {
    if (!b || SKIP_BUILDING_IDS.has(b.id)) continue;
    if (!(b.hw > 0) || !(b.hd > 0)) continue;
    const y0 = groundYAt ? groundYAt(b.x, b.z) : 0;
    const height = (b.id === 'drumTower' ? 6.8 : 5.8) * (b.scale || 1);
    out.push(obb({ x: b.x, z: b.z, yaw: b.yaw, hw: b.hw, hd: b.hd, y0, height }));
  }
  for (const p of moonPillarBoxes) {
    if (!p || !(p.hw > 0) || !(p.hd > 0)) continue;
    const y0 = groundYAt ? groundYAt(p.x, p.z) : 0;
    out.push(obb({ x: p.x, z: p.z, yaw: p.yaw, hw: p.hw, hd: p.hd, y0, height: 3.6 }));
  }
  for (const p of paifangPostBoxes) {
    if (!p || !(p.hw > 0) || !(p.hd > 0)) continue;
    const y0 = groundYAt ? groundYAt(p.x, p.z) : 0;
    out.push(obb({ x: p.x, z: p.z, yaw: p.yaw, hw: p.hw, hd: p.hd, y0, height: 5.2 }));
  }
  return out;
}
