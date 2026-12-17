import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';

/**
 * 场景小件。一件一个网格，原点在地面，正面朝 +Z。
 * 名字对照在 catalog.js：同一类外形共用一个模型，进图才建模。
 */

const WOOD = '#5c4030';
const DARK = '#3e2c22';
const LEAF = '#3f6a32';
const PALE = '#d8d4cc';
const TOP = '#8d6244';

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

function cone(r, h, color, x, y, z) {
  const geo = new THREE.ConeGeometry(r, h, 5).toNonIndexed();
  geo.translate(x, y + h / 2, z);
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
  applyFaceTint(geo, 0.06, seed);
  geo.computeVertexNormals();
  return geo;
}

function leanCone(r, h, color, yaw, lean, x, y, z) {
  const geo = new THREE.ConeGeometry(r, h, 4).toNonIndexed();
  geo.translate(0, h / 2, 0);
  geo.rotateZ(lean);
  geo.rotateY(yaw);
  geo.translate(x, y, z);
  paintSolid(geo, color);
  return geo;
}

function birch() {
  return build(
    [
      cyl(0.1, 0.16, 3.1, 6, PALE, 0, 1.55, 0),
      box(0.04, 0.9, 0.04, '#b7b2a8', 0.02, 1.2, 0.12),
      cone(0.55, 1.1, LEAF, 0, 2.7, 0),
      cone(0.38, 0.8, '#4f7a3c', 0.2, 3.15, 0.1),
    ],
    31,
  );
}

function deadTree() {
  return build(
    [
      cyl(0.08, 0.16, 2.8, 5, '#4a4038', 0.15, 1.4, 0),
      leanCone(0.05, 1.1, DARK, 0.4, 1.2, 0.2, 2.2, 0),
      leanCone(0.04, 0.9, DARK, 2.2, 1.15, -0.1, 1.8, 0.1),
      leanCone(0.04, 0.7, '#5c5148', 4.2, 1.3, 0.25, 1.4, 0),
    ],
    32,
  );
}

function stump() {
  return build([cyl(0.28, 0.34, 0.42, 7, WOOD, 0, 0.21, 0), cyl(0.22, 0.22, 0.04, 7, '#c9a97c', 0, 0.44, 0)], 33);
}

function bush() {
  return build(
    [ball(0.42, LEAF, 0, 0.32, 0), ball(0.28, '#4f7a3c', 0.22, 0.38, 0.08), ball(0.22, '#2f5528', -0.2, 0.3, -0.06)],
    34,
  );
}

function thorn() {
  const parts = [ball(0.22, '#2a3828', 0, 0.2, 0)];
  for (let i = 0; i < 7; i++) parts.push(leanCone(0.04, 0.45, '#3a4034', i * 0.9, 0.6, 0, 0.15, 0));
  return build(parts, 35);
}

function fern() {
  const parts = [];
  for (let i = 0; i < 6; i++) parts.push(leanCone(0.1, 0.55, '#3d6a34', (i / 6) * Math.PI * 2, 0.7, 0, 0.02, 0));
  return build(parts, 36);
}

function mushroom() {
  return build([cyl(0.04, 0.05, 0.16, 5, '#e6d8c4', 0, 0.08, 0), ball(0.1, '#c4b49a', 0, 0.18, 0)], 37);
}

function toadstool() {
  return build(
    [cyl(0.035, 0.045, 0.14, 5, '#f3efe6', 0, 0.07, 0), ball(0.09, '#8a3030', 0, 0.16, 0), ball(0.025, '#f3efe6', 0.04, 0.18, 0.03)],
    38,
  );
}

function fallenLog() {
  const geo = new THREE.CylinderGeometry(0.14, 0.16, 1.7, 6).toNonIndexed();
  geo.rotateZ(Math.PI / 2);
  geo.translate(0, 0.16, 0);
  paintSolid(geo, WOOD);
  return build([geo, cyl(0.1, 0.1, 0.04, 6, '#c9a97c', 0.86, 0.16, 0)], 39);
}

function roots() {
  return build(
    [
      leanCone(0.06, 0.7, DARK, 0.2, 1.15, 0, 0.02, 0),
      leanCone(0.05, 0.55, WOOD, 2.2, 1.2, 0, 0.02, 0),
      leanCone(0.05, 0.5, '#4a382c', 4.1, 1.25, 0, 0.02, 0),
    ],
    40,
  );
}

function berry() {
  return build(
    [
      ball(0.28, LEAF, 0, 0.26, 0),
      ball(0.04, '#8a3040', 0.12, 0.32, 0.1),
      ball(0.035, '#a04048', -0.1, 0.28, 0.08),
      ball(0.03, '#6a2838', 0.02, 0.36, -0.08),
    ],
    41,
  );
}

function cairn() {
  return build(
    [box(0.42, 0.16, 0.34, '#7a756c', 0, 0.08, 0), box(0.28, 0.14, 0.24, '#8a847c', 0.02, 0.22, 0.02), box(0.16, 0.12, 0.14, '#6e6a64', -0.02, 0.34, 0)],
    42,
  );
}

function fence() {
  return build(
    [
      box(0.08, 0.72, 0.08, WOOD, -0.55, 0.36, 0),
      box(0.08, 0.72, 0.08, WOOD, 0.55, 0.36, 0),
      box(1.15, 0.05, 0.04, '#7a5a40', 0, 0.32, 0),
      box(1.15, 0.05, 0.04, '#7a5a40', 0, 0.52, 0),
    ],
    43,
  );
}

function tool() {
  return build([box(0.04, 0.9, 0.04, WOOD, 0, 0.45, 0), box(0.28, 0.04, 0.08, '#6a6a68', 0.1, 0.86, 0)], 44);
}

function milestone() {
  return build([box(0.28, 0.7, 0.1, '#8a8478', 0, 0.35, 0), box(0.36, 0.08, 0.16, '#6e6a62', 0, 0.06, 0)], 45);
}

function scarecrow() {
  return build(
    [
      box(0.06, 1.35, 0.06, WOOD, 0, 0.67, 0),
      box(0.7, 0.05, 0.05, WOOD, 0, 0.95, 0),
      ball(0.12, '#c4a06a', 0, 1.2, 0),
      cone(0.16, 0.12, DARK, 0, 1.28, 0),
    ],
    46,
  );
}

function lotus() {
  return build(
    [box(0.36, 0.02, 0.36, '#2f6a40', 0, 0.02, 0), ball(0.08, '#e6b0c0', 0, 0.1, 0), cone(0.05, 0.16, '#d090a8', 0, 0.08, 0)],
    47,
  );
}

function driftwood() {
  const geo = new THREE.CylinderGeometry(0.08, 0.1, 1.2, 5).toNonIndexed();
  geo.rotateZ(Math.PI / 2 + 0.2);
  geo.translate(0, 0.12, 0);
  paintSolid(geo, '#8a7a68');
  return build([geo], 48);
}

function shell() {
  return build([cone(0.06, 0.1, '#e6d8c4', 0, 0, 0), ball(0.04, '#f3efe6', 0.03, 0.04, 0)], 49);
}

function ore() {
  return build(
    [ball(0.32, '#5a534c', 0, 0.22, 0), ball(0.08, '#c4b06a', 0.12, 0.28, 0.08), ball(0.05, '#d8d4c8', -0.1, 0.24, 0.06)],
    50,
  );
}

function crystal() {
  return build(
    [cone(0.06, 0.45, '#b7d4d8', 0, 0, 0), cone(0.04, 0.28, '#d5e6e8', 0.08, 0, 0.04), cone(0.035, 0.22, '#9ec4c8', -0.07, 0, -0.02)],
    51,
  );
}

function iceSpike() {
  return build([cone(0.1, 0.9, '#d5e8ea', 0, 0, 0), cone(0.05, 0.4, '#eef6f6', 0.1, 0, 0.04)], 52);
}

function hut() {
  return build(
    [
      box(1.35, 0.85, 1.05, '#6b4632', 0, 0.42, 0),
      box(0.36, 0.55, 0.04, '#241c16', 0, 0.32, 0.53),
      cone(0.95, 0.55, '#4a4038', 0, 0.85, 0),
    ],
    53,
  );
}

function vegPatch() {
  const parts = [box(1.1, 0.06, 0.7, '#5a4030', 0, 0.03, 0)];
  for (let i = -2; i <= 2; i++) parts.push(cone(0.06, 0.22, '#5a8a3a', i * 0.2, 0.05, 0));
  return build(parts, 54);
}

function hay() {
  return build([cone(0.45, 0.7, '#c4a05a', 0, 0.05, 0), cone(0.28, 0.4, '#d8b86a', 0.05, 0.45, 0)], 55);
}

function jar() {
  return build([cyl(0.16, 0.2, 0.32, 8, '#6a5044', 0, 0.16, 0), cyl(0.18, 0.16, 0.06, 8, '#7a5a40', 0, 0.34, 0)], 56);
}

function crate() {
  return build(
    [box(0.46, 0.36, 0.36, WOOD, 0, 0.18, 0), box(0.48, 0.04, 0.06, DARK, 0, 0.28, 0.16), box(0.06, 0.04, 0.38, DARK, 0, 0.28, 0)],
    71,
  );
}

function woodpile() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const geo = new THREE.CylinderGeometry(0.07, 0.08, 0.7, 5).toNonIndexed();
    geo.rotateZ(Math.PI / 2);
    geo.translate(0, 0.1 + i * 0.1, (i - 1.5) * 0.12);
    paintSolid(geo, i % 2 ? WOOD : DARK);
    parts.push(geo);
  }
  return build(parts, 57);
}

function millstone() {
  return build([cyl(0.42, 0.46, 0.16, 8, '#8a8478', 0, 0.08, 0), cyl(0.08, 0.08, 0.04, 6, '#5a554e', 0, 0.18, 0)], 58);
}

function signpost() {
  return build([box(0.06, 1.05, 0.06, WOOD, 0, 0.52, 0), box(0.46, 0.22, 0.04, '#c4a06a', 0.16, 0.85, 0)], 59);
}

function lantern() {
  return build(
    [box(0.06, 0.9, 0.06, DARK, 0, 0.45, 0), box(0.16, 0.2, 0.16, '#ffcc88', 0, 0.95, 0), box(0.2, 0.04, 0.2, DARK, 0, 1.06, 0)],
    60,
  );
}

function fruitTree() {
  return build(
    [
      cyl(0.08, 0.14, 1.3, 6, WOOD, 0, 0.65, 0),
      ball(0.48, LEAF, 0, 1.55, 0),
      ball(0.28, '#4f7a3c', 0.28, 1.45, 0.1),
      ball(0.06, '#e09040', 0.2, 1.4, 0.22),
      ball(0.05, '#d07038', -0.18, 1.5, 0.16),
      ball(0.05, '#c86040', 0.05, 1.25, -0.2),
    ],
    61,
  );
}

function cactus() {
  return build(
    [
      cyl(0.12, 0.14, 0.9, 6, '#3d6a44', 0, 0.45, 0),
      cyl(0.07, 0.08, 0.35, 5, '#4a7a50', 0.2, 0.55, 0),
      cyl(0.06, 0.07, 0.28, 5, '#2f5a38', -0.18, 0.42, 0.04),
    ],
    62,
  );
}

function snowBush() {
  return build([ball(0.4, '#e4eef2', 0, 0.28, 0), ball(0.22, '#f4f7f8', 0.16, 0.36, 0.06)], 63);
}

function ruinPillar() {
  return build(
    [cyl(0.18, 0.22, 1.3, 6, '#8a8478', 0, 0.65, 0), box(0.28, 0.12, 0.22, '#6e6a62', 0.2, 0.1, 0.15), cyl(0.24, 0.2, 0.08, 6, '#9a948c', 0, 1.32, 0)],
    64,
  );
}

function chicken() {
  return build(
    [
      ball(0.12, '#e6d2a4', 0, 0.16, 0),
      ball(0.06, '#f3e6c8', 0.1, 0.24, 0),
      cone(0.02, 0.06, '#c47a3a', 0.16, 0.22, 0),
      box(0.02, 0.08, 0.02, '#c47a3a', -0.04, 0.04, 0.04),
      box(0.02, 0.08, 0.02, '#c47a3a', 0.04, 0.04, 0.04),
    ],
    65,
  );
}

function rabbit() {
  return build(
    [
      ball(0.1, '#d8d0c4', 0, 0.12, 0),
      ball(0.05, '#e6e0d4', 0.08, 0.16, 0),
      box(0.02, 0.12, 0.02, '#e6e0d4', 0.1, 0.26, 0),
      box(0.02, 0.1, 0.02, '#e6e0d4', 0.06, 0.24, 0),
    ],
    66,
  );
}

function bird() {
  return build([ball(0.07, '#4a4038', 0, 0.1, 0), cone(0.02, 0.08, '#c4a06a', 0.08, 0.08, 0), box(0.12, 0.02, 0.06, '#5c5148', 0, 0.14, 0)], 67);
}

function fish() {
  return build([ball(0.1, '#6a8a78', 0.04, 0.1, 0), cone(0.06, 0.12, '#4a6a58', -0.12, 0.04, 0)], 68);
}

function butterfly() {
  return build(
    [
      box(0.02, 0.02, 0.08, '#2a241c', 0, 0.08, 0),
      box(0.1, 0.008, 0.07, '#e6d2a4', 0.07, 0.09, 0),
      box(0.1, 0.008, 0.07, '#d2b0b4', -0.07, 0.09, 0),
    ],
    69,
  );
}

function palm() {
  const parts = [];
  for (let i = 0; i < 5; i++) {
    parts.push(cyl(0.08, 0.11, 0.7, 5, '#6b5340', Math.sin(i) * 0.08, 0.35 + i * 0.62, 0));
  }
  for (let i = 0; i < 6; i++) parts.push(leanCone(0.08, 1.05, LEAF, (i / 6) * Math.PI * 2, 1.15, 0.15, 3.2, 0));
  return build(parts, 70);
}


function basket() {
  return build(
    [
      cyl(0.24, 0.19, 0.24, 8, '#b08a56', 0, 0.13, 0),
      cyl(0.26, 0.25, 0.035, 8, '#8a6a40', 0, 0.26, 0),
      cyl(0.21, 0.24, 0.025, 8, '#6d5234', 0, 0.1, 0),
      box(0.025, 0.22, 0.025, '#7a5a36', -0.23, 0.34, 0),
      box(0.025, 0.22, 0.025, '#7a5a36', 0.23, 0.34, 0),
      box(0.46, 0.025, 0.025, '#7a5a36', 0, 0.45, 0),
    ],
    101,
  );
}

function carryingPole() {
  return build(
    [
      box(1.9, 0.035, 0.035, '#a88452', 0, 0.055, 0),
      box(0.025, 0.16, 0.025, '#7a5a36', -0.78, 0.14, 0),
      box(0.025, 0.16, 0.025, '#7a5a36', 0.78, 0.14, 0),
      box(0.035, 0.035, 0.26, '#8a6a40', -0.78, 0.22, 0),
      box(0.035, 0.035, 0.26, '#8a6a40', 0.78, 0.22, 0),
    ],
    102,
  );
}

function saltPack() {
  return build(
    [
      box(0.24, 0.15, 0.18, '#d6c7a2', 0, 0.08, 0),
      box(0.26, 0.025, 0.2, '#8a6a40', 0, 0.165, 0),
      box(0.025, 0.16, 0.19, '#7a5a36', 0, 0.08, 0),
      box(0.18, 0.02, 0.015, '#6a4a2c', 0, 0.1, 0.095),
    ],
    103,
  );
}

function oilPot() {
  return build(
    [
      cyl(0.095, 0.12, 0.19, 8, '#8a6a3a', 0, 0.1, 0),
      cyl(0.045, 0.058, 0.07, 6, '#7a5a30', 0, 0.22, 0),
      cyl(0.06, 0.06, 0.02, 6, '#b08a48', 0, 0.265, 0),
      box(0.045, 0.05, 0.14, '#8a6a3a', 0.13, 0.14, 0),
      box(0.03, 0.16, 0.03, '#6a4a28', -0.12, 0.15, 0),
      box(0.13, 0.025, 0.03, '#6a4a28', -0.18, 0.23, 0),
    ],
    104,
  );
}

function rationPack() {
  return build(
    [
      box(0.28, 0.16, 0.2, '#b7a27a', 0, 0.08, 0),
      box(0.3, 0.04, 0.22, '#9a8458', 0, 0.17, 0),
      box(0.05, 0.18, 0.22, '#6a4a2c', 0, 0.09, 0),
      box(0.16, 0.025, 0.23, '#d2c49a', 0, 0.13, 0),
    ],
    105,
  );
}

function redString() {
  const coil = new THREE.TorusGeometry(0.08, 0.016, 5, 10).toNonIndexed();
  coil.rotateX(Math.PI / 2);
  coil.translate(0, 0.03, 0);
  paintSolid(coil, '#a83a34');
  return build([coil, box(0.1, 0.012, 0.018, '#b84a3a', 0.09, 0.025, 0.02)], 106);
}

function teaShed() {
  const roof = new THREE.BoxGeometry(3.0, 0.12, 2.3).toNonIndexed();
  roof.rotateZ(0.05);
  roof.translate(0, 2.08, 0);
  paintSolid(roof, '#4a4038');
  const awning = new THREE.BoxGeometry(1.2, 0.05, 2.2).toNonIndexed();
  awning.rotateZ(-0.25);
  awning.translate(-1.55, 1.82, 0);
  paintSolid(awning, '#6a5a48');
  return build(
    [
      box(0.13, 2.05, 0.13, DARK, -1.25, 1.025, 0.85),
      box(0.13, 2.05, 0.13, DARK, -1.25, 1.025, -0.85),
      box(0.13, 2.05, 0.13, DARK, 1.25, 1.025, 0.85),
      box(0.13, 2.05, 0.13, DARK, 1.25, 1.025, -0.85),
      box(2.1, 1.05, 0.06, '#5c4332', 0, 0.54, -0.86),
      box(1.45, 0.07, 0.4, '#6b4632', 0, 0.77, 0.55),
      box(0.06, 0.75, 0.06, DARK, -0.62, 0.38, 0.55),
      box(0.06, 0.75, 0.06, DARK, 0.62, 0.38, 0.55),
      roof,
      awning,
    ],
    107,
  );
}

function teaTable() {
  return build(
    [
      box(0.78, 0.06, 0.62, TOP, 0, 0.47, 0),
      box(0.2, 0.06, 0.56, '#6d4c36', -0.46, 0.47, 0.04),
      box(0.06, 0.44, 0.06, DARK, -0.34, 0.22, 0.22),
      box(0.06, 0.44, 0.06, DARK, 0.32, 0.22, 0.22),
      box(0.06, 0.44, 0.06, DARK, 0.32, 0.22, -0.22),
      box(0.06, 0.3, 0.06, DARK, -0.34, 0.15, -0.22),
      box(0.6, 0.035, 0.035, DARK, 0, 0.14, 0.2),
    ],
    108,
  );
}

function teaBench() {
  return build(
    [
      box(1.0, 0.055, 0.3, TOP, 0, 0.41, 0),
      box(0.06, 0.38, 0.06, DARK, -0.4, 0.19, 0.1),
      box(0.06, 0.38, 0.06, DARK, 0.4, 0.19, 0.1),
      box(0.06, 0.38, 0.06, DARK, -0.4, 0.19, -0.1),
      box(0.06, 0.38, 0.06, DARK, 0.4, 0.19, -0.1),
      box(0.72, 0.035, 0.035, DARK, 0, 0.14, 0.11),
    ],
    109,
  );
}

function teaPot() {
  return build(
    [
      ball(0.13, '#5a4636', 0, 0.14, 0),
      cyl(0.055, 0.06, 0.035, 8, '#4a382a', 0, 0.275, 0),
      ball(0.025, '#3a2a20', 0, 0.305, 0),
      box(0.05, 0.045, 0.18, '#5a4636', 0.13, 0.16, 0.04),
      box(0.035, 0.11, 0.035, '#4a382a', -0.14, 0.15, 0),
      box(0.11, 0.03, 0.035, '#4a382a', -0.19, 0.22, 0),
    ],
    110,
  );
}

function clayStove() {
  return build(
    [
      box(0.62, 0.42, 0.58, '#7a5a48', 0, 0.21, 0),
      box(0.7, 0.06, 0.66, '#6a4a3a', 0, 0.45, 0),
      box(0.24, 0.17, 0.03, '#1e1410', 0, 0.19, 0.295),
      box(0.14, 0.06, 0.025, '#c45a22', 0, 0.13, 0.3),
      cyl(0.1, 0.12, 0.13, 8, '#4a4038', 0.12, 0.55, 0),
      cyl(0.055, 0.065, 0.02, 8, '#3a342e', 0.12, 0.625, 0),
      box(0.03, 0.1, 0.2, '#4a4038', 0.26, 0.52, 0.02),
    ],
    111,
  );
}

function paperLantern() {
  return build(
    [
      box(0.055, 1.45, 0.055, DARK, 0, 0.725, 0),
      box(0.36, 0.04, 0.04, DARK, 0.16, 1.38, 0),
      box(0.25, 0.32, 0.25, '#e6c98a', 0.29, 1.19, 0),
      box(0.29, 0.04, 0.29, DARK, 0.29, 1.37, 0),
      box(0.29, 0.04, 0.29, DARK, 0.29, 1.02, 0),
      box(0.02, 0.12, 0.02, '#6a5848', 0.29, 0.97, 0),
    ],
    112,
  );
}

function brokenStele() {
  const slab = new THREE.BoxGeometry(0.42, 0.95, 0.16).toNonIndexed();
  slab.rotateZ(0.05);
  slab.translate(-0.05, 0.58, 0);
  paintSolid(slab, '#8a8478');
  const chunk = new THREE.BoxGeometry(0.24, 0.28, 0.14).toNonIndexed();
  chunk.rotateZ(-0.4);
  chunk.translate(0.28, 0.2, 0.06);
  paintSolid(chunk, '#7a746a');
  return build(
    [
      box(0.58, 0.12, 0.3, '#6e6a62', 0, 0.06, 0),
      slab,
      chunk,
      box(0.012, 0.5, 0.02, '#5a554e', -0.04, 0.55, 0.085),
    ],
    113,
  );
}

function springPool() {
  return build(
    [
      cyl(0.58, 0.66, 0.12, 10, '#6f6a60', 0, 0.06, 0),
      cyl(0.48, 0.48, 0.03, 10, '#7f989c', 0, 0.135, 0),
      ball(0.14, '#8a8478', 0.55, 0.08, 0.18),
      ball(0.1, '#7a756c', -0.5, 0.06, -0.24),
      ball(0.08, '#9a9488', 0.18, 0.05, -0.52),
    ],
    114,
  );
}


function hollowStump() {
  return build(
    [
      cyl(0.38, 0.48, 0.78, 8, '#6a4a32', 0, 0.39, 0),
      cyl(0.32, 0.2, 0.04, 8, '#8a6a48', 0, 0.78, 0),
      box(0.22, 0.26, 0.06, '#1e1610', 0, 0.46, 0.41),
      cyl(0.16, 0.16, 0.05, 7, '#1e1610', 0, 0.79, 0),
      box(0.12, 0.16, 0.18, '#5c4030', -0.42, 0.08, 0.12),
      box(0.16, 0.13, 0.2, '#4e3424', 0.38, 0.065, -0.14),
    ],
    115,
  );
}


function bamboo() {
  const parts = [];
  const stalks = [
    [0, 0, 2.2, 0.0],
    [0.16, 0.1, 1.9, 0.06],
    [-0.15, 0.06, 1.75, -0.05],
    [0.06, -0.14, 2.0, 0.04],
    [-0.07, 0.17, 1.55, -0.03],
  ];
  for (const [x, z, h, tilt] of stalks) {
    const geo = new THREE.CylinderGeometry(0.035, 0.05, h, 5, 1).toNonIndexed();
    geo.translate(0, h / 2, 0);
    geo.rotateZ(tilt);
    geo.translate(x, 0, z);
    paintSolid(geo, '#5e7b42');
    parts.push(geo);
    for (let k = 0; k < 3; k++) {
      const ly = h * (0.45 + k * 0.18);
      const lean = k % 2 ? 0.9 : -0.9;
      const yaw = k * 2.1 + x * 4;
      parts.push(leanCone(0.045, 0.58, k === 1 ? '#6f8f4e' : '#53743c', yaw, lean, x, ly, z));
    }
  }
  return build(parts, 116);
}

const BUILD = {
  birch,
  deadTree,
  stump,
  bush,
  thorn,
  fern,
  mushroom,
  toadstool,
  fallenLog,
  roots,
  berry,
  cairn,
  fence,
  tool,
  milestone,
  scarecrow,
  lotus,
  driftwood,
  shell,
  ore,
  crystal,
  iceSpike,
  hut,
  vegPatch,
  hay,
  jar,
  crate,
  woodpile,
  millstone,
  signpost,
  lantern,
  fruitTree,
  cactus,
  snowBush,
  ruinPillar,
  chicken,
  rabbit,
  bird,
  fish,
  butterfly,
  palm,
  basket,
  carryingPole,
  saltPack,
  oilPot,
  rationPack,
  redString,
  teaShed,
  teaTable,
  teaBench,
  teaPot,
  clayStove,
  paperLantern,
  brokenStele,
  springPool,
  hollowStump,
  bamboo,
};

export const PROP_SPEC = {
  birch: { block: 0.4, roughness: 0.86, sink: 0.1, scale: 1 },
  deadTree: { block: 0.48, roughness: 0.9, sink: 0.08, scale: 1 },
  stump: { block: 0.36, roughness: 0.9, sink: 0.02, scale: 1 },
  bush: { block: 0.38, roughness: 0.9, sink: 0.04, scale: 1 },
  thorn: { block: 0.28, roughness: 0.9, sink: 0.02, scale: 1 },
  fern: { block: 0, roughness: 0.9, sink: 0, scale: 1 },
  mushroom: { block: 0, roughness: 0.86, sink: 0, scale: 1 },
  toadstool: { block: 0, roughness: 0.86, sink: 0, scale: 1 },
  fallenLog: { block: 0.56, roughness: 0.9, sink: 0.02, scale: 1 },
  roots: { block: 0.24, roughness: 0.9, sink: 0, scale: 1 },
  berry: { block: 0.3, roughness: 0.88, sink: 0.02, scale: 1 },
  cairn: { block: 0.34, roughness: 1, sink: 0.02, scale: 1 },
  fence: { block: 0.36, roughness: 0.88, sink: 0, scale: 1 },
  tool: { block: 0.1, roughness: 0.86, sink: 0, scale: 1 },
  milestone: { block: 0.16, roughness: 0.96, sink: 0, scale: 1 },
  scarecrow: { block: 0.2, roughness: 0.88, sink: 0, scale: 1 },
  lotus: { block: 0, roughness: 0.8, sink: 0, scale: 1 },
  driftwood: { block: 0.16, roughness: 0.92, sink: 0.02, scale: 1 },
  shell: { block: 0, roughness: 0.7, sink: 0, scale: 1 },
  ore: { block: 0.26, roughness: 0.9, sink: 0.06, scale: 1 },
  crystal: { block: 0.1, roughness: 0.35, sink: 0, scale: 1 },
  iceSpike: { block: 0.12, roughness: 0.4, sink: 0, scale: 1 },
  hut: { block: 0.7, roughness: 0.9, sink: 0, scale: 1 },
  vegPatch: { block: 0.3, roughness: 0.95, sink: 0, scale: 1 },
  hay: { block: 0.4, roughness: 0.95, sink: 0.02, scale: 1 },
  jar: { block: 0.2, roughness: 0.84, sink: 0, scale: 1 },
  crate: { block: 0.24, roughness: 0.88, sink: 0, scale: 1 },
  woodpile: { block: 0.36, roughness: 0.9, sink: 0, scale: 1 },
  millstone: { block: 0.42, roughness: 0.96, sink: 0, scale: 1 },
  signpost: { block: 0.12, roughness: 0.86, sink: 0, scale: 1 },
  lantern: { block: 0.1, roughness: 0.7, sink: 0, scale: 1 },
  fruitTree: { block: 0.4, roughness: 0.88, sink: 0.08, scale: 1 },
  cactus: { block: 0.2, roughness: 0.86, sink: 0, scale: 1 },
  snowBush: { block: 0.28, roughness: 0.8, sink: 0.04, scale: 1 },
  ruinPillar: { block: 0.28, roughness: 0.95, sink: 0, scale: 1 },
  chicken: { block: 0.14, roughness: 0.8, sink: 0, scale: 1 },
  rabbit: { block: 0.12, roughness: 0.82, sink: 0, scale: 1 },
  bird: { block: 0, roughness: 0.8, sink: 0, scale: 1 },
  fish: { block: 0, roughness: 0.6, sink: 0, scale: 1 },
  butterfly: { block: 0, roughness: 0.6, sink: 0, scale: 1 },
  palm: { block: 0.28, roughness: 0.86, sink: 0.05, scale: 1 },
  basket: { block: 0.24, roughness: 0.9, sink: 0.02, scale: 1 },
  carryingPole: { block: 0.12, roughness: 0.9, sink: 0.01, scale: 1 },
  saltPack: { block: 0, roughness: 0.86, sink: 0, scale: 1 },
  oilPot: { block: 0.12, roughness: 0.76, sink: 0, scale: 1 },
  rationPack: { block: 0, roughness: 0.86, sink: 0, scale: 1 },
  redString: { block: 0, roughness: 0.8, sink: 0, scale: 1 },
  teaShed: { block: 1.55, roughness: 0.9, sink: 0.02, scale: 1 },
  teaTable: { block: 0.45, roughness: 0.9, sink: 0.02, scale: 1 },
  teaBench: { block: 0.34, roughness: 0.9, sink: 0.02, scale: 1 },
  teaPot: { block: 0.12, roughness: 0.86, sink: 0, scale: 1 },
  clayStove: { block: 0.32, roughness: 0.95, sink: 0.01, scale: 1 },
  paperLantern: { block: 0.12, roughness: 0.75, sink: 0, scale: 1 },
  brokenStele: { block: 0.34, roughness: 0.95, sink: 0.02, scale: 1 },
  springPool: { block: 0.56, roughness: 0.8, sink: 0.01, scale: 1 },
  hollowStump: { block: 0.42, roughness: 0.92, sink: 0.02, scale: 1 },
  bamboo: { block: 0.34, roughness: 0.86, sink: 0.02, scale: 1 },
};

const cache = new Map();

export function propMesh(kind, seed = 1) {
  const key = `${kind}:${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const make = BUILD[kind];
  if (!make) throw new Error(`未知小件: ${kind}`);
  const geo = make(seed);
  cache.set(key, geo);
  return geo;
}
