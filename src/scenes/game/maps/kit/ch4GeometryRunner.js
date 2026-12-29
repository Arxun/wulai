import { mergeParts } from './ch7Geometry';
import { buildMountainPaving, buildStele, buildTerraceRetainingWall } from './ch6Detail';
import {
  buildCutRockCluster, buildParapetWall, buildPlankBridgeParts, buildWeatheredPier,
  buildRuinedPassGate, buildCarvedRockFace, buildGrooveWall, buildWindChimeFrame, buildRoundPaving,
} from './ch4StoneCraft';

/**
 * 通用几何 spec 执行器（纯 JS 几何，无 canvas/GLTF，Node 可安全导入测试）。
 * 输入纯数据 specs 与上下文 ctx，输出待合批的几何零件组与文字贴图描述。
 * ctx: { yAt(x,z), groundY(x,z), spans: { [key]: deckSpan }, surfaces: { [key]: (x,z)=>y } }
 * 返回: { detailGeo, metalGeo, glowGeo, textItems, steleTexts, steleBoxes }
 */
export function runCh4GeometrySpecs(specs = [], ctx) {
  const detail = [];
  const metal = [];
  const glow = [];
  const textItems = [];
  const steleTexts = [];
  const steleBoxes = [];

  for (const sp of specs) {
    switch (sp.type) {
      case 'cutRock':
        buildCutRockCluster(detail, {
          ...sp,
          y: sp.y != null ? sp.y : ctx.yAt(sp.x, sp.z),
        });
        break;
      case 'parapet':
        buildParapetWall(detail, [], sp.ax, sp.az, sp.bx, sp.bz, ctx.yAt, { ...sp, skipCollision: true });
        break;
      case 'parapetOnBridge':
        buildParapetWall(detail, [], sp.ax, sp.az, sp.bx, sp.bz, ctx.surfaces[sp.bridgeKey], { ...sp, skipCollision: true });
        break;
      case 'carveRock':
        buildCarvedRockFace(detail, textItems, {
          ...sp,
          y: sp.y != null ? sp.y : ctx.yAt(sp.x, sp.z),
        });
        break;
      case 'grooveWall':
        buildGrooveWall(detail, { ...sp, y: sp.y != null ? sp.y : ctx.yAt(sp.x, sp.z) });
        break;
      case 'pier':
        buildWeatheredPier(detail, { ...sp, y: sp.y != null ? sp.y : ctx.yAt(sp.x, sp.z) });
        break;
      case 'ruinGate':
        buildRuinedPassGate(detail, [], {
          ...sp,
          yAt: ctx.yAt,
        });
        break;
      case 'plankBridge':
        buildPlankBridgeParts(detail, [], ctx.spans[sp.bridgeKey], ctx.surfaces[sp.bridgeKey], ctx.groundY, {
          ...sp,
          withCollisionRails: false,
        });
        break;
      case 'stoneDeckBridge': {
        // 石板平梁桥：桥面顶精确等于 surfaceY，两侧砌石护栏碰撞盒已由 placements 同源给出
        const span = ctx.spans[sp.bridgeKey];
        const surf = ctx.surfaces[sp.bridgeKey];
        buildStoneBeamBridge(detail, span, surf, sp);
        break;
      }
      case 'windChime':
        buildWindChimeFrame(detail, sp.x, sp.y != null ? sp.y : ctx.yAt(sp.x, sp.z), sp.z, sp.yaw || 0, sp.scale || 1);
        break;
      case 'stele': {
        const r = buildStele(detail, steleTexts, {
          ...sp,
          y: sp.y != null ? sp.y : ctx.yAt(sp.x, sp.z),
        });
        if (r?.boxes) steleBoxes.push(...r.boxes);
        break;
      }
      case 'mountainPaving':
        buildMountainPaving(detail, {
          routes: sp.routes,
          pads: sp.pads || [],
          walkSdf: sp.walkSdf || ctx.walkSdf,
          yAt: ctx.yAt,
          seed: sp.seed || 65,
          step: sp.step || 0.92,
          palette: sp.palette || ['#737b82', '#7e868c', '#697178', '#828a90'],
          exclude: sp.excludeKey ? ctx.excludes?.[sp.excludeKey] : undefined,
        });
        break;
      case 'roundPaving':
        buildRoundPaving(detail, {
          ...sp,
          yAt: ctx.yAt,
          exclude: sp.excludeKey ? ctx.excludes?.[sp.excludeKey] : undefined,
        });
        break;
      case 'terraceWall': {
        const exKey = sp.skipKey || sp.excludeKey;
        buildTerraceRetainingWall(detail, sp.cx, sp.cz, sp.rx, sp.rz, sp.rFrac, sp.baseY, sp.topY, exKey ? ctx.excludes?.[exKey] : undefined);
        break;
      }
      case 'routePlanks': {
        const yT = ctx.terrainY || ctx.yAt;
        const pts = sp.route.points;
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
          const segL = Math.hypot(bx - ax, bz - az);
          const n = Math.max(1, Math.round(segL / 0.32));
          const yaw = Math.atan2(bx - ax, bz - az);
          for (let k = 0; k < n; k++) {
            const t = (k + 0.5) / n;
            const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
            if (ctx.walkSdf && ctx.walkSdf(x, z) > -0.1) continue;
            // 沟壕内不铺步道板（沟上由 gBridge 跨沟桥负责）
            const top = yT(x, z) + 0.012;
            const col = (k + i) % 3 ? (sp.colorA || '#7a6046') : (sp.colorB || '#6b533c');
            boxPart(detail, sp.width || 2.4, 0.07, Math.min(0.28, (segL / n) * 0.86), col, x, top - 0.035, z, [0, yaw, 0]);
          }
        }
        break;
      }
      case 'brokenPlank': {
        const topY = sp.y + 0.45;
        const ex = sp.x + Math.sin(sp.seed) * 0.35, ez = sp.z + sp.dirZ * 0.85, ey = topY - 0.72;
        beamBetween(detail, [sp.x, topY, sp.z - sp.dirZ * 0.35], [ex, ey, ez], 0.24, 0.055, '#5c4733');
        break;
      }
      case 'deckCarvings': {
        // 听风台台面同心风纹刻槽与八方风向刻线（齐台面细石嵌条，深色凹槽视觉）
        const cy = sp.y + 0.016;
        for (const rr of [2.6, 4.9, 7.15]) {
          const segs = Math.round(rr * 10);
          for (let s = 0; s < segs; s++) {
            const a0 = (s / segs) * Math.PI * 2, a1 = ((s + 0.88) / segs) * Math.PI * 2;
            const x0 = sp.cx + Math.cos(a0) * rr, z0 = sp.cz + Math.sin(a0) * rr;
            const x1 = sp.cx + Math.cos(a1) * rr, z1 = sp.cz + Math.sin(a1) * rr;
            const len = Math.hypot(x1 - x0, z1 - z0);
            const yaw = Math.atan2(x1 - x0, z1 - z0);
            boxPart(detail, 0.055, 0.01, len, '#4d565d', (x0 + x1) / 2, cy, (z0 + z1) / 2, [0, yaw, 0]);
          }
        }
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const r0 = 1.1, r1 = k % 2 === 0 ? 6.9 : 5.1;
          const x0 = sp.cx + Math.cos(a) * r0, z0 = sp.cz + Math.sin(a) * r0;
          const x1 = sp.cx + Math.cos(a) * r1, z1 = sp.cz + Math.sin(a) * r1;
          const len = Math.hypot(x1 - x0, z1 - z0);
          boxPart(detail, 0.06, 0.01, len, '#4a535a', (x0 + x1) / 2, cy, (z0 + z1) / 2, [0, Math.atan2(x1 - x0, z1 - z0), 0]);
        }
        break;
      }
      case 'glowBox':
        glow.push(...boxGlow(sp));
        break;
      default:
        break;
    }
  }

  // 按 32m 空间网格把零件分桶合并：桶各自带包围球，渲染时开启视锥剔除，屏幕外整桶不画（避免一张超大网格永远全画）
  const buckets = new Map();
  for (const part of detail) {
    part.computeBoundingBox();
    const bb = part.boundingBox;
    const cx = (bb.min.x + bb.max.x) * 0.5, cz = (bb.min.z + bb.max.z) * 0.5;
    const key = `${Math.floor(cx / 32)},${Math.floor(cz / 32)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(part);
  }
  const detailGeos = [];
  for (const list of buckets.values()) detailGeos.push(mergeParts(list));

  return {
    detailGeos,
    detailGeo: detailGeos.length === 1 ? detailGeos[0] : null,
    metalGeo: metal.length ? mergeParts(metal) : null,
    glowGeo: glow.length ? mergeParts(glow) : null,
    textItems,
    steleTexts,
    steleBoxes,
  };
}

import { boxPart, beamBetween } from './ch7Geometry';
function boxGlow(sp) {
  const list = [];
  boxPart(list, sp.w || 0.4, sp.h || 0.4, sp.d || 0.4, sp.color || '#ffd27a', sp.x, sp.y, sp.z, sp.rot || null);
  return list;
}

function buildStoneBeamBridge(out, span, surf, sp) {
  const [ax, az] = span.ends[0], [bx, bz] = span.ends[1];
  const len = span.length;
  const yaw = Math.atan2((bx - ax) / len, (bz - az) / len);
  const cx = (ax + bx) / 2, cz = (az + bz) / 2;
  const cols = 3;
  const rows = Math.max(8, Math.round(len / 0.62));
  for (let r = 0; r < rows; r++) {
    const lz = -len / 2 + (r + 0.5) * (len / rows);
    for (let c = 0; c < cols; c++) {
      const lx = -span.width / 2 + (c + 0.5) * (span.width / cols);
      const p = localPoint(cx, cz, yaw, lx, lz);
      const top = surf(p[0], p[2]) - 0.008;
      const tone = (r + c) % 3;
      boxPart(out, span.width / cols - 0.025, 0.22, len / rows - 0.025, tone === 0 ? '#858c91' : tone === 1 ? '#798187' : '#90979c', p[0], top - 0.11, p[2], [0, yaw, 0]);
    }
  }
  // 桥台石墩伸入涧底
  for (const endSign of [-1, 1]) {
    for (const side of [-1, 1]) {
      const p = localPoint(cx, cz, yaw, side * (span.width * 0.5 - 0.42), endSign * (len * 0.5 - 0.7));
      const top = surf(p[0], p[2]) - 0.22;
      const bot = top - 12.0;
      boxPart(out, 0.75, top - bot, 1.15, '#676f76', p[0], (top + bot) / 2, p[2], [0, yaw, 0]);
    }
  }
}

function localPoint(cx, cz, yaw, lx, lz) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [cx + c * lx + s * lz, 0, cz - s * lx + c * lz];
}
