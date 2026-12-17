import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyFaceTint, paintByPosition, paintSolid } from '../../../../lib/geometry/vertexColor';

/**
 * 室内家具。每件是一块带顶点色的硬面网格，原点在地面中心，正面朝 +Z。
 * 烛火不在网格里，摆的时候另加一盏不增点光数量的火。
 */

const WOOD = '#6b4632';
const TOP = '#8d6244';
const DARK = '#4a3224';
const WORN = '#c4a06a';
const PALE = '#e6c98a';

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

function build(parts, seed) {
  const geo = mergeGeometries(parts, false);
  applyFaceTint(geo, 0.05, seed);
  geo.computeVertexNormals();
  return geo;
}

function legs(h, insetX, insetZ, t, color) {
  return [
    [-insetX, -insetZ],
    [insetX, -insetZ],
    [-insetX, insetZ],
    [insetX, insetZ],
  ].map(([x, z]) => box(t, h, t, color, x, h / 2, z));
}

function squareTable() {
  const topY = 0.75;
  return build(
    [
      box(1.16, 0.06, 1.16, TOP, 0, topY, 0),
      box(1.04, 0.045, 1.04, DARK, 0, topY - 0.05, 0),
      box(1.02, 0.12, 0.045, WOOD, 0, 0.62, 0.5),
      box(1.02, 0.12, 0.045, WOOD, 0, 0.62, -0.5),
      box(0.045, 0.12, 0.92, WOOD, 0.5, 0.62, 0),
      box(0.045, 0.12, 0.92, WOOD, -0.5, 0.62, 0),
      ...legs(0.66, 0.48, 0.48, 0.07, DARK),
      box(0.86, 0.04, 0.04, DARK, 0, 0.16, 0.46),
      box(0.86, 0.04, 0.04, DARK, 0, 0.16, -0.46),
      box(0.04, 0.04, 0.78, DARK, 0.46, 0.16, 0),
      box(0.04, 0.04, 0.78, DARK, -0.46, 0.16, 0),
    ],
    11,
  );
}

function stool() {
  return build(
    [
      box(0.38, 0.045, 0.38, TOP, 0, 0.46, 0),
      ...legs(0.44, 0.15, 0.15, 0.045, DARK),
      box(0.26, 0.03, 0.03, DARK, 0, 0.14, 0.14),
      box(0.26, 0.03, 0.03, DARK, 0, 0.14, -0.14),
      box(0.03, 0.03, 0.22, DARK, 0.14, 0.14, 0),
      box(0.03, 0.03, 0.22, DARK, -0.14, 0.14, 0),
    ],
    12,
  );
}

function bench() {
  return build(
    [
      box(1.1, 0.05, 0.32, TOP, 0, 0.46, 0),
      box(1.02, 0.04, 0.24, DARK, 0, 0.42, 0),
      ...legs(0.42, 0.46, 0.11, 0.05, DARK),
      box(0.92, 0.03, 0.03, DARK, 0, 0.14, 0.1),
      box(0.92, 0.03, 0.03, DARK, 0, 0.14, -0.1),
    ],
    13,
  );
}

function counter() {
  return build(
    [
      box(2.36, 0.78, 0.56, WOOD, 0, 0.47, 0),
      box(2.52, 0.07, 0.74, TOP, 0, 0.885, 0),
      box(2.16, 0.08, 0.48, '#3a281c', 0, 0.05, 0.02),
      box(2.16, 0.6, 0.02, '#3e2a1e', 0, 0.44, 0.27),
      box(0.86, 0.48, 0.03, '#7d5640', -0.52, 0.44, 0.29),
      box(0.86, 0.48, 0.03, '#7d5640', 0.52, 0.44, 0.29),
      box(0.05, 0.6, 0.035, DARK, 0, 0.44, 0.3),
      box(0.22, 0.02, 0.22, WORN, -1.05, 0.93, 0.22),
    ],
    14,
  );
}

function cabinet() {
  return build(
    [
      box(0.86, 1.22, 0.44, WOOD, 0, 0.73, 0),
      box(0.92, 0.045, 0.5, TOP, 0, 1.36, 0),
      box(0.34, 0.96, 0.025, '#7a5340', -0.2, 0.68, 0.23),
      box(0.34, 0.96, 0.025, '#7a5340', 0.2, 0.68, 0.23),
      box(0.03, 0.08, 0.02, WORN, -0.04, 0.7, 0.25),
      box(0.03, 0.08, 0.02, WORN, 0.04, 0.7, 0.25),
      ...legs(0.1, 0.36, 0.16, 0.06, DARK),
    ],
    15,
  );
}

function door() {
  return build(
    [
      box(0.96, 1.9, 0.07, DARK, 0, 0.95, 0),
      box(0.72, 0.04, 0.02, WOOD, 0, 0.98, 0.04),
      box(0.34, 0.62, 0.02, '#5c4030', 0, 0.48, 0.045),
      box(0.34, 0.62, 0.02, '#5c4030', 0, 1.42, 0.045),
      box(0.04, 0.16, 0.03, '#b7b1a8', 0.34, 0.95, 0.05),
    ],
    16,
  );
}

function windowFrame() {
  const y = 1.42;
  const bars = [];
  for (let i = -1; i <= 1; i++) bars.push(box(0.025, 0.58, 0.03, WOOD, i * 0.22, y, 0.02));
  for (let i = -1; i <= 1; i++) bars.push(box(0.86, 0.025, 0.03, WOOD, 0, y + i * 0.18, 0.02));
  return build(
    [
      box(1.08, 0.8, 0.07, DARK, 0, y, 0),
      box(0.9, 0.62, 0.02, '#243038', 0, y, -0.02),
      ...bars,
      box(1.16, 0.045, 0.14, TOP, 0, y - 0.4, 0.04),
    ],
    17,
  );
}

function candle() {
  return build(
    [
      cyl(0.07, 0.075, 0.025, 8, DARK, 0, 0.012, 0),
      cyl(0.016, 0.016, 0.2, 6, '#5c5348', 0, 0.12, 0),
      cyl(0.038, 0.03, 0.045, 8, '#6a6258', 0, 0.24, 0),
      cyl(0.014, 0.014, 0.09, 6, '#f3e6c8', 0, 0.3, 0),
    ],
    18,
  );
}

function rug() {
  return build(
    [
      box(1.75, 0.012, 1.75, '#6e2e2a', 0, 0.06, 0),
      box(1.5, 0.014, 1.5, '#8f4a3a', 0, 0.062, 0),
      box(0.55, 0.016, 0.08, '#c4a06a', 0, 0.064, 0.42),
      box(0.55, 0.016, 0.08, '#c4a06a', 0, 0.064, -0.42),
    ],
    19,
  );
}

function painting() {
  const y = 1.48;
  const canvas = new THREE.PlaneGeometry(0.58, 0.78, 8, 6).toNonIndexed();
  canvas.translate(0, y, 0.03);
  paintByPosition(canvas, (px, py) => {
    const u = px / 0.58 + 0.5;
    const v = (py - y) / 0.78 + 0.5;
    const ridge = 0.42 + Math.abs(u - 0.35) * 0.35 + (u > 0.62 ? (u - 0.62) * 0.5 : 0);
    if (v > ridge + 0.08) return '#9eb0b4';
    if (v > ridge) return '#3e4c3c';
    return '#6a5844';
  });
  return build(
    [
      box(0.74, 0.96, 0.045, DARK, 0, y, 0),
      box(0.64, 0.84, 0.02, '#cbb892', 0, y, 0.02),
      canvas,
    ],
    20,
  );
}

function plank() {
  return build([box(0.74, 0.04, 0.18, PALE, 0, 0.02, 0), box(0.7, 0.012, 0.02, WORN, 0, 0.04, 0.04)], 21);
}

function shavings() {
  const bits = [];
  const spots = [
    [-0.08, 0.02, 0, 0.4],
    [0.05, 0.015, 0.04, -0.6],
    [0.01, 0.03, -0.05, 1.1],
    [-0.02, 0.012, 0.06, 0.2],
  ];
  for (const [x, y, z, ry] of spots) {
    const geo = new THREE.BoxGeometry(0.14, 0.008, 0.045).toNonIndexed();
    geo.rotateY(ry);
    geo.rotateZ(0.5);
    geo.translate(x, y, z);
    paintSolid(geo, PALE);
    bits.push(geo);
  }
  return build(bits, 22);
}

function firewood() {
  const logs = [
    [0.72, 0.07, '#5e4a39', 0, 0.08, 0, 0],
    [0.66, 0.065, '#6b5340', 0.02, 0.08, 0.13, 0.15],
    [0.6, 0.06, '#4a382c', -0.04, 0.2, 0.06, -0.2],
    [0.55, 0.055, '#7a6248', 0.06, 0.3, 0.02, 0.4],
  ];
  return build(
    logs.map(([len, r, color, x, y, z, tilt]) => {
      const geo = new THREE.CylinderGeometry(r * 0.85, r, len, 6).toNonIndexed();
      geo.rotateZ(Math.PI / 2 + tilt);
      geo.translate(x, y, z);
      paintSolid(geo, color);
      const cap = new THREE.CircleGeometry(r * 0.8, 6).toNonIndexed();
      cap.rotateY(Math.PI / 2);
      cap.translate(x + len / 2, y, z);
      paintSolid(cap, '#c9a97c');
      return mergeGeometries([geo, cap], false);
    }),
    23,
  );
}

function stove() {
  return build(
    [
      box(1.3, 0.7, 0.82, '#6a5044', 0, 0.4, 0),
      box(1.38, 0.06, 0.9, '#5a4538', 0, 0.76, 0),
      box(0.46, 0.28, 0.06, '#241612', 0, 0.28, 0.42),
      box(0.28, 0.12, 0.04, '#8a3018', 0, 0.22, 0.4),
      cyl(0.2, 0.22, 0.26, 8, '#4a4038', 0.12, 0.92, -0.02),
      cyl(0.16, 0.17, 0.04, 8, '#3a342e', 0.12, 1.06, -0.02),
    ],
    24,
  );
}

function bowl() {
  return build(
    [
      cyl(0.11, 0.08, 0.06, 10, '#efe4d4', 0, 0.03, 0),
      cyl(0.07, 0.05, 0.02, 8, '#7f8f62', 0, 0.055, 0),
    ],
    25,
  );
}

function vat() {
  return build(
    [
      cyl(0.28, 0.34, 0.48, 8, '#6a5044', 0, 0.24, 0),
      cyl(0.32, 0.28, 0.06, 8, '#7a5a40', 0, 0.5, 0),
      cyl(0.22, 0.22, 0.04, 8, '#1c2428', 0, 0.5, 0),
    ],
    26,
  );
}

function broom() {
  return build([box(0.03, 0.85, 0.03, '#c4a06a', 0, 0.42, 0), box(0.16, 0.04, 0.22, '#8a7048', 0, 0.08, 0)], 27);
}


function oilLamp() {
  return build(
    [
      cyl(0.09, 0.075, 0.025, 8, DARK, 0, 0.012, 0),
      cyl(0.024, 0.03, 0.22, 6, '#6a5848', 0, 0.14, 0),
      cyl(0.105, 0.07, 0.05, 8, '#7a6652', 0, 0.27, 0),
      cyl(0.012, 0.012, 0.055, 5, '#f3e6c8', 0, 0.32, 0),
      box(0.05, 0.012, 0.015, '#c4a06a', 0.12, 0.13, 0),
    ],
    31,
  );
}

function woodPlane() {
  return build(
    [
      box(0.3, 0.065, 0.13, '#8d6244', 0, 0.035, 0),
      box(0.045, 0.095, 0.14, DARK, -0.11, 0.035, 0),
      box(0.035, 0.15, 0.055, WORN, 0.01, 0.115, 0),
      box(0.14, 0.02, 0.14, '#b7b1a8', 0.08, 0.075, 0),
      box(0.08, 0.02, 0.03, '#5c4030', 0.04, 0.14, 0.01),
    ],
    32,
  );
}

function soupPot() {
  return build(
    [
      cyl(0.165, 0.19, 0.22, 10, '#6a5044', 0, 0.11, 0),
      cyl(0.195, 0.17, 0.04, 10, '#7a5a40', 0, 0.235, 0),
      cyl(0.17, 0.17, 0.018, 10, '#8a7a62', 0, 0.26, 0),
      ball(0.035, '#4a3428', 0, 0.3, 0),
      box(0.05, 0.035, 0.17, '#5c4030', -0.2, 0.18, 0),
      box(0.05, 0.035, 0.17, '#5c4030', 0.2, 0.18, 0),
    ],
    33,
  );
}

function ladle() {
  return build(
    [
      box(0.028, 0.032, 0.34, '#c4a06a', 0, 0.03, 0.09),
      cyl(0.06, 0.045, 0.035, 8, '#8d6244', 0, 0.025, -0.09),
      box(0.03, 0.025, 0.05, '#a88252', 0, 0.045, -0.12),
    ],
    34,
  );
}

const BUILD = {
  squareTable,
  stool,
  bench,
  counter,
  cabinet,
  door,
  window: windowFrame,
  candle,
  rug,
  painting,
  plank,
  shavings,
  firewood,
  stove,
  bowl,
  vat,
  broom,
  oilLamp,
  woodPlane,
  soupPot,
  ladle,
};

/** 挡人的占地。窗户、挂画、地毯和台面上的小件不挡。 */
export const FOOT = {
  squareTable: { hw: 0.58, hd: 0.58 },
  stool: { hw: 0.2, hd: 0.2 },
  bench: { hw: 0.55, hd: 0.16 },
  counter: { hw: 1.26, hd: 0.37 },
  cabinet: { hw: 0.46, hd: 0.25 },
  door: { hw: 0.5, hd: 0.06 },
  firewood: { hw: 0.4, hd: 0.28 },
  stove: { hw: 0.69, hd: 0.45 },
  vat: { hw: 0.34, hd: 0.34 },
};

const cache = new Map();

export function furnitureGeometry(kind) {
  const hit = cache.get(kind);
  if (hit) return hit;
  const make = BUILD[kind];
  if (!make) throw new Error(`未知家具: ${kind}`);
  const geo = make();
  cache.set(kind, geo);
  return geo;
}

const floors = new Map();

/** 一条条木地板，铺在调用方给的范围内。 */
export function woodFloorGeometry(w, d, plank = 0.2) {
  const key = `${w}x${d}`;
  const hit = floors.get(key);
  if (hit) return hit;
  const n = Math.ceil(d / plank);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const z = -d / 2 + plank * 0.5 + i * plank;
    const color = i % 7 === 0 ? '#6d4c34' : i % 2 ? '#8d6848' : '#a07858';
    parts.push(box(w, 0.04, plank - 0.012, color, 0, 0.03, z));
  }
  const geo = build(parts, 4);
  floors.set(key, geo);
  return geo;
}

export const FURNITURE_KINDS = Object.keys(BUILD);
