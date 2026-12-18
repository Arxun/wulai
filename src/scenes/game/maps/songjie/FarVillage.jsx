import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';
import { groundHeight } from './heightfield';

/**
 * 石门外雾里的不见村：几间只有轮廓的屋子，两三点暖光。
 * 都在走不到的洼地里，只当远景，不挡人、不刷怪。[x, z, 宽, 深, 墙高, 朝向]
 */
const HOUSES = [
  [-17, -99, 5.2, 4.2, 2.6, 0.2],
  [-8.5, -102.5, 6.0, 4.6, 2.9, -0.1],
  [-1.5, -98.5, 4.6, 4.0, 2.5, 0.05],
  [7, -103, 6.4, 4.8, 3.0, 0.15],
  [14.5, -99.5, 5.0, 4.2, 2.6, -0.2],
  [22, -103.5, 5.6, 4.4, 2.8, 0.1],
];
/** 哪几间亮着灯：[屋子序号, 沿墙偏多少] */
const LIT = [
  [1, -1.2],
  [2, 0.9],
  [4, -0.6],
];

function housesGeometry() {
  const parts = [];
  for (const [x, z, w, d, h, rot] of HOUSES) {
    const y = groundHeight(x, z + d / 2) - 0.25;
    const wall = paintSolid(new THREE.BoxGeometry(w, h, d).toNonIndexed(), '#4b4a45');
    wall.rotateY(rot).translate(x, y + h / 2, z);
    const roof = paintSolid(new THREE.ConeGeometry(1, 1, 4).toNonIndexed(), '#383b3a');
    roof.rotateY(Math.PI / 4).scale((w + 0.9) / Math.SQRT2, 1.5, (d + 0.9) / Math.SQRT2);
    roof.rotateY(rot).translate(x, y + h + 0.75, z);
    parts.push(wall, roof);
  }
  const geom = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return applyFaceTint(geom, 0.06, 11);
}

function glowGeometry() {
  const parts = LIT.map(([i, off]) => {
    const [x, z, , d] = HOUSES[i];
    const y = groundHeight(x, z + d / 2) - 0.25;
    return new THREE.PlaneGeometry(2.4, 2.4).translate(x + off, y + 1.35, z + d / 2 + 0.12);
  });
  const geom = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return geom;
}

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,214,150,1)');
  grad.addColorStop(0.22, 'rgba(255,190,110,0.55)');
  grad.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function FarVillage() {
  const houses = useMemo(() => housesGeometry(), []);
  const glow = useMemo(() => glowGeometry(), []);
  const tex = useMemo(() => glowTexture(), []);
  useEffect(
    () => () => {
      houses.dispose();
      glow.dispose();
      tex.dispose();
    },
    [houses, glow, tex],
  );
  return (
    <group>
      <FacetMesh geometry={houses} roughness={0.95} castShadow={false} receiveShadow={false} />
      <mesh geometry={glow}>
        <meshBasicMaterial map={tex} transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
