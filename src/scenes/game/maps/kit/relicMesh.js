import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';

/**
 * 要摆进地图的信物。一件一个硬面网格，原点在底面中心。
 * 背包里的剪影另算。纸上的字用小块面搭，不把平面图立在地上。
 */

function box(w, h, d, color, x, y, z) {
  const geo = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  geo.translate(x, y, z);
  paintSolid(geo, color);
  return geo;
}

function cyl(rTop, rBot, h, seg, color, x, y, z) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, seg).toNonIndexed();
  geo.translate(x, y, z);
  paintSolid(geo, color);
  return geo;
}

function ball(r, color, x, y, z) {
  const geo = new THREE.IcosahedronGeometry(r, 0);
  const out = geo.index ? geo.toNonIndexed() : geo;
  out.translate(x, y, z);
  paintSolid(out, color);
  return out;
}

function lean(r, h, color, yaw, leanAmt, x, y, z) {
  const geo = new THREE.ConeGeometry(r, h, 4).toNonIndexed();
  geo.translate(0, h / 2, 0);
  geo.rotateZ(leanAmt);
  geo.rotateY(yaw);
  geo.translate(x, y, z);
  paintSolid(geo, color);
  return geo;
}

function build(parts, seed) {
  const geo = mergeGeometries(parts, false);
  applyFaceTint(geo, 0.05, seed);
  geo.computeVertexNormals();
  return geo;
}

function earring() {
  const hoop = new THREE.TorusGeometry(0.028, 0.0032, 5, 16, Math.PI * 1.7).toNonIndexed();
  hoop.translate(0, 0.032, 0);
  paintSolid(hoop, '#e4e0d6');
  return build([hoop, box(0.022, 0.004, 0.006, '#9fb8a4', 0, 0.01, 0.02)], 81);
}

function letter() {
  return build(
    [
      box(0.12, 0.006, 0.15, '#d9c7a4', 0.003, 0.003, 0.002),
      box(0.118, 0.007, 0.148, '#e7d7b6', 0, 0.008, 0),
      box(0.05, 0.004, 0.01, '#1c140e', 0, 0.014, 0.03),
      box(0.012, 0.004, 0.055, '#1c140e', -0.016, 0.014, 0.004),
      box(0.01, 0.004, 0.032, '#1c140e', 0.014, 0.014, 0.006),
      box(0.024, 0.004, 0.008, '#1c140e', 0.004, 0.014, -0.016),
    ],
    82,
  );
}

function rice() {
  return build(
    [
      cyl(0.07, 0.05, 0.045, 8, '#c4b49a', 0, 0.024, 0),
      ball(0.012, '#efe6d4', 0, 0.05, 0),
      ball(0.01, '#e4d8c0', 0.02, 0.048, 0.012),
      ball(0.01, '#ddd0b4', -0.016, 0.046, -0.01),
      ball(0.008, '#f3ecdc', 0.008, 0.055, -0.014),
    ],
    83,
  );
}

function needle() {
  const shaft = new THREE.CylinderGeometry(0.0024, 0.0007, 0.16, 5).toNonIndexed();
  shaft.rotateZ(Math.PI / 2);
  shaft.translate(0, 0.003, 0);
  paintSolid(shaft, '#e8e4da');
  const eye = new THREE.TorusGeometry(0.0045, 0.0011, 4, 8).toNonIndexed();
  eye.translate(0.07, 0.003, 0);
  paintSolid(eye, '#d5d0c4');
  return build([shaft, eye], 84);
}

function jade() {
  return build(
    [
      box(0.1, 0.012, 0.06, '#c5ddd0', 0, 0.008, 0),
      box(0.055, 0.005, 0.01, '#8fbfa8', 0, 0.016, 0),
      box(0.022, 0.005, 0.008, '#e7f3ec', -0.028, 0.016, 0.008),
      box(0.022, 0.005, 0.008, '#e7f3ec', 0.03, 0.016, -0.008),
    ],
    85,
  );
}

function gourd() {
  return build(
    [
      ball(0.048, '#6a3028', 0, 0.048, 0),
      ball(0.032, '#7a3830', 0, 0.112, 0),
      cyl(0.012, 0.016, 0.028, 6, '#5a2822', 0, 0.148, 0),
      box(0.004, 0.03, 0.004, '#3a2418', -0.02, 0.13, 0.01),
    ],
    86,
  );
}

function plantain() {
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const yaw = (i / 6) * Math.PI * 2;
    parts.push(lean(0.018, 0.24, i % 2 ? '#6d8a48' : '#97b56e', yaw, 0.62, Math.cos(yaw) * 0.02, 0, Math.sin(yaw) * 0.02));
  }
  return build(parts, 87);
}

function raincap() {
  const spots = [
    [0, 0, 1],
    [0.16, 0.05, 0.78],
    [-0.13, 0.08, 0.7],
    [0.05, -0.14, 0.62],
    [-0.08, -0.1, 0.52],
  ];
  const parts = [];
  for (let i = 0; i < spots.length; i++) {
    const [x, z, s] = spots[i];
    parts.push(cyl(0.028 * s, 0.036 * s, 0.16 * s, 6, '#d2c4ae', x, 0.08 * s, z));
    parts.push(ball(0.11 * s, i % 2 ? '#8a4e3c' : '#9a5a44', x, 0.17 * s, z));
    parts.push(cyl(0.02 * s, 0.09 * s, 0.03 * s, 6, '#c4a090', x, 0.145 * s, z));
  }
  return build(parts, 88);
}

function wetmoss() {
  const parts = [
    ball(0.16, '#6a675c', 0, 0.07, 0),
    ball(0.11, '#5c5a52', 0.12, 0.05, 0.04),
    ball(0.09, '#747168', -0.1, 0.045, -0.05),
  ];
  const tufts = [
    [0.02, 0.12, 0.02, 0.11],
    [0.1, 0.1, 0.06, 0.08],
    [-0.08, 0.09, 0.04, 0.09],
    [0.04, 0.08, -0.1, 0.07],
    [-0.04, 0.07, -0.08, 0.06],
    [0.14, 0.07, -0.02, 0.06],
  ];
  for (let i = 0; i < tufts.length; i++) {
    const [x, y, z, r] = tufts[i];
    parts.push(ball(r, i % 2 ? '#3f6a38' : '#527a42', x, y, z));
  }
  return build(parts, 98);
}

function resin() {
  return build(
    [
      ball(0.04, '#c4a15a', 0, 0.032, 0),
      ball(0.026, '#d7b56a', 0.028, 0.04, 0.012),
      ball(0.018, '#8a6428', -0.02, 0.028, -0.01),
    ],
    89,
  );
}

function seal() {
  return build(
    [
      box(0.028, 0.032, 0.028, '#b7b2a6', 0, 0.016, 0),
      box(0.02, 0.004, 0.02, '#8a3a32', 0, 0.034, 0),
    ],
    90,
  );
}

function token() {
  return build(
    [
      box(0.07, 0.012, 0.048, '#8a6844', 0, 0.008, 0),
      cyl(0.006, 0.006, 0.014, 6, '#3a2418', -0.022, 0.014, 0),
      box(0.004, 0.004, 0.022, '#1c140e', 0.008, 0.016, 0),
      box(0.016, 0.004, 0.004, '#1c140e', 0.012, 0.016, 0.008),
    ],
    91,
  );
}

function board() {
  return build(
    [
      box(0.16, 0.016, 0.07, '#6b4632', 0, 0.01, 0),
      box(0.1, 0.004, 0.004, '#3a2418', -0.01, 0.02, 0.01),
      box(0.08, 0.004, 0.004, '#3a2418', 0.02, 0.02, -0.012),
      box(0.06, 0.004, 0.004, '#3a2418', 0, 0.02, 0.02),
    ],
    92,
  );
}

function plaque() {
  return build(
    [
      box(0.09, 0.018, 0.07, '#4a3428', 0, 0.012, 0),
      box(0.028, 0.006, 0.04, '#2a1c14', 0, 0.022, 0),
      box(0.012, 0.006, 0.012, '#2a1c14', 0, 0.022, 0.02),
    ],
    93,
  );
}

function sheet() {
  return build(
    [
      box(0.14, 0.004, 0.18, '#e4d3b4', 0, 0.004, 0),
      box(0.1, 0.003, 0.004, '#5c4030', 0, 0.008, 0.02),
      box(0.08, 0.003, 0.004, '#5c4030', 0, 0.008, -0.01),
      box(0.06, 0.003, 0.004, '#5c4030', 0.01, 0.008, -0.04),
    ],
    94,
  );
}

function jadeBook() {
  return build(
    [
      box(0.12, 0.008, 0.16, '#e7f0ea', 0.004, 0.006, 0.004),
      box(0.12, 0.008, 0.16, '#d5e6dc', 0.002, 0.014, 0.002),
      box(0.122, 0.01, 0.162, '#f4f7f4', 0, 0.024, 0),
      box(0.006, 0.028, 0.006, '#c5ddd0', -0.05, 0.016, 0.04),
      box(0.006, 0.028, 0.006, '#c5ddd0', -0.05, 0.016, -0.04),
    ],
    95,
  );
}


function mistPack() {
  return build(
    [
      box(0.12, 0.07, 0.09, '#cfc4a2', 0, 0.035, 0),
      box(0.13, 0.012, 0.1, '#8a6a40', 0, 0.075, 0),
      box(0.012, 0.08, 0.1, '#7a5a36', 0, 0.04, 0),
      box(0.045, 0.01, 0.06, '#6a4a2c', 0.03, 0.082, 0.01),
    ],
    96,
  );
}

function steleHalf() {
  const slab = new THREE.BoxGeometry(0.16, 0.24, 0.055).toNonIndexed();
  slab.rotateZ(0.1);
  slab.translate(0, 0.12, 0);
  paintSolid(slab, '#8a8478');
  return build(
    [
      box(0.22, 0.035, 0.09, '#6e6a62', 0, 0.018, 0),
      slab,
      box(0.012, 0.16, 0.01, '#5a554e', -0.025, 0.12, 0.032),
      box(0.08, 0.012, 0.01, '#5a554e', 0.02, 0.08, 0.032),
    ],
    97,
  );
}

const BUILD = {
  earring,
  letter,
  rice,
  needle,
  jade,
  gourd,
  plantain,
  raincap,
  wetmoss,
  resin,
  seal,
  token,
  board,
  plaque,
  sheet,
  jadeBook,
  mistPack,
  steleHalf,
};

const cache = new Map();

export function relicGeometry(kind) {
  const hit = cache.get(kind);
  if (hit) return hit;
  const make = BUILD[kind];
  if (!make) throw new Error(`未知信物模型: ${kind}`);
  const geo = make();
  cache.set(kind, geo);
  return geo;
}

export const RELIC_MESH_KINDS = Object.keys(BUILD);
