import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * 武来落下来的那把剑。剑尖在原点，剑身朝 -Z 伸出去，所以把 +Z 对准飞的方向就是剑尖朝前。
 * 全长约 1.9 米：菱形截面的剑身、收尖的剑锋、中间一道血槽、两头上翘的护手、缠绳的柄、剑首。
 * 颜色烘在顶点里（亮刃、暗槽、金护手），ADD 材质下也能看出棱和层次。
 */

function part(geometry, shade, place) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  place?.(flat);
  const count = flat.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const normal = flat.attributes.normal;
  for (let i = 0; i < count; i += 1) {
    const value = typeof shade === 'function' ? shade(normal.getX(i), normal.getY(i), normal.getZ(i)) : shade;
    colors[i * 3] = value[0];
    colors[i * 3 + 1] = value[1];
    colors[i * 3 + 2] = value[2];
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  flat.deleteAttribute('uv');
  return flat;
}

// 剑身的四个斜面两亮两暗，转起来会闪
function facet(nx) {
  const lit = nx > 0 ? 1 : 0.5;
  return [lit, lit, lit];
}

const GOLD = [1, 0.78, 0.36];
const DARK = [0.34, 0.3, 0.26];
const DIM = [0.5, 0.42, 0.3];

export function makeWulaiSwordGeometry() {
  const parts = [];
  // 以下先按"剑尖朝 +Y、剑首朝 -Y"摆，最后整体转到 Z 轴上
  // 剑锋：四棱锥
  parts.push(part(new THREE.ConeGeometry(0.075, 0.34, 4, 1), facet, (g) => {
    g.rotateY(Math.PI / 4);
    g.scale(1, 1, 0.3);
    g.translate(0, -0.17, 0);
  }));
  // 剑身：菱形截面，往护手略收
  parts.push(part(new THREE.CylinderGeometry(0.075, 0.062, 1.02, 4, 1, true), facet, (g) => {
    g.rotateY(Math.PI / 4);
    g.scale(1, 1, 0.3);
    g.translate(0, -0.85, 0);
  }));
  // 血槽：贴在剑身两面的暗条
  for (const side of [-1, 1]) {
    parts.push(part(new THREE.BoxGeometry(0.02, 0.86, 0.006), DARK, (g) => g.translate(0, -0.84, side * 0.02)));
  }
  // 护手：中间一块，两翼往剑尖方向翘
  parts.push(part(new THREE.BoxGeometry(0.13, 0.06, 0.06), GOLD, (g) => g.translate(0, -1.385, 0)));
  for (const side of [-1, 1]) {
    parts.push(part(new THREE.ConeGeometry(0.036, 0.22, 4, 1), GOLD, (g) => {
      g.rotateZ(side * -1.25);
      g.translate(side * 0.16, -1.36, 0);
    }));
  }
  // 护手正中的菱形饰
  parts.push(part(new THREE.OctahedronGeometry(0.04, 0), [1, 1, 1], (g) => {
    g.scale(1, 1.3, 0.8);
    g.translate(0, -1.385, 0);
  }));
  // 柄：六棱，上面三道缠绳
  parts.push(part(new THREE.CylinderGeometry(0.024, 0.021, 0.3, 6, 1, true), DIM, (g) => g.translate(0, -1.565, 0)));
  for (let i = 0; i < 3; i += 1) {
    parts.push(part(new THREE.CylinderGeometry(0.029, 0.029, 0.022, 6, 1, true), GOLD, (g) => g.translate(0, -1.48 - i * 0.085, 0)));
  }
  // 剑首
  parts.push(part(new THREE.OctahedronGeometry(0.05, 0), GOLD, (g) => {
    g.scale(1, 1.25, 1);
    g.translate(0, -1.76, 0);
  }));

  const sword = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  // +Y（剑尖）转到 +Z
  sword.rotateX(Math.PI / 2);
  return sword;
}
