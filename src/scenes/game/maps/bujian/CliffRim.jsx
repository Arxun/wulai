import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { makeCliffFace } from '../kit/peakMesh';
import { GLADE, NORTH_PATH, SOUTH_PATH, terrainHeight } from './heightfield';

/**
 * 不见村四周的岩壁。地形抬升只是底下的慢坡，这里再沿裂隙边线贴一圈花岗岩崖面：
 *   - 村子外圈用宽面，山肩高低错开；
 *   - 南北两口的岩缝两侧用窄面，沿中心线一左一右排过去，像山被挤开的两壁。
 * 纯视觉，挡人的仍然是 edgeOver / stoneGate。
 */

const VARIANTS = [
  { width: 4.4, height: 8.8, depth: 2.1, seed: 11 },
  { width: 5.0, height: 9.9, depth: 2.2, seed: 23 },
  { width: 5.8, height: 11.2, depth: 2.3, seed: 37 },
  { width: 7.2, height: 12.4, depth: 2.5, seed: 41 },
  { width: 8.8, height: 13.6, depth: 2.7, seed: 53 },
  { width: 10.2, height: 14.8, depth: 2.8, seed: 67 },
];

function hash(i, salt = 0) {
  const s = Math.sin(i * 127.1 + salt * 47.3 + 11.7) * 43758.5453;
  return s - Math.floor(s);
}

/** 沿方向从里头往外走，找边线点；找不到返回 null。 */
function castEdge(ox, oz, dx, dz, maxD = 16) {
  let prev = 0;
  for (let d = 0.5; d <= maxD; d += 0.5) {
    if (GLADE.over(ox + dx * d, oz + dz * d) <= 0) {
      prev = d;
      continue;
    }
    let lo = prev;
    let hi = d;
    for (let k = 0; k < 16; k++) {
      const mid = (lo + hi) / 2;
      if (GLADE.over(ox + dx * mid, oz + dz * mid) < 0) lo = mid;
      else hi = mid;
    }
    return { x: ox + dx * (lo + hi) / 2, z: oz + dz * (lo + hi) / 2 };
  }
  return null;
}

function addCliff(list, x, z, inX, inZ, variant, floorY, off, tiltSeed) {
  const v = VARIANTS[variant];
  list.push({
    v: variant,
    x: x + inX * -off,
    y: floorY + v.height * 0.5 - 2.2 + (hash(tiltSeed, 3) - 0.5) * 0.5,
    z: z + inZ * -off,
    yaw: Math.atan2(inX, inZ) + (hash(tiltSeed, 5) - 0.5) * 0.2,
    tiltX: (hash(tiltSeed, 7) - 0.5) * 0.1,
    tiltZ: (hash(tiltSeed, 9) - 0.5) * 0.12,
  });
}

function buildPlacements() {
  const list = [];

  // 1) 外圈：沿盆地边线一圈错落的崖面
  const RING = 50;
  for (let i = 0; i < RING; i++) {
    const th = -Math.PI + ((i + 0.35) / RING) * Math.PI * 2;
    const cx = Math.cos(th);
    const cz = Math.sin(th);
    if (GLADE.over(cx * 3, cz * 3) >= 0) continue;
    let lo = 3;
    let hi = 58;
    for (let k = 0; k < 20; k++) {
      const mid = (lo + hi) / 2;
      if (GLADE.over(mid * cx, mid * cz) < 0) lo = mid;
      else hi = mid;
    }
    const r = (lo + hi) / 2;
    const px = cx * r;
    const pz = cz * r;
    // 两个口子中间不放，留给门和雾幕；裂口尽头也不封死
    if (pz > 28.5 && Math.abs(px) < 2.8) continue;
    if (pz < -28.5 && Math.abs(px) < 3.4) continue;
    if (pz > 35 && Math.abs(px) < 3.4) continue;
    if (pz < -35 && Math.abs(px) < 3.6) continue;
    const e = 0.35;
    const gx = (GLADE.over(px + e, pz) - GLADE.over(px - e, pz)) / (2 * e);
    const gz = (GLADE.over(px, pz + e) - GLADE.over(px, pz - e)) / (2 * e);
    const gl = Math.hypot(gx, gz) || 1;
    const nx = gx / gl;
    const nz = gz / gl;
    const narrow = Math.abs(px) < 9 && Math.abs(pz) > 17;
    const variant = narrow ? Math.floor(hash(i, 1) * 3) : 2 + Math.floor(hash(i, 1) * 4);
    const v = VARIANTS[variant];
    const off = (narrow ? 2.4 : 2.7) + hash(i, 2) * 1.1 + v.depth * 0.2;
    const floorY = terrainHeight(px - nx * 1.8, pz - nz * 1.8);
    addCliff(list, px, pz, -nx, -nz, variant, floorY, off, i * 3 + 1);
  }

  // 2) 两口岩缝：沿中心线两边排窄崖面，跟着弯一起转
  const paths = [SOUTH_PATH, NORTH_PATH];
  for (let p = 0; p < paths.length; p++) {
    const raw = paths[p];
    let k = 0;
    for (let i = 0; i < raw.length - 1; i++) {
      const a = raw[i];
      const b = raw[i + 1];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len;
      const tz = dz / len;
      const nx = tz;
      const nz = -tx;
      const steps = Math.max(1, Math.round(len / 3.6));
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const cx = a[0] + dx * t;
        const cz = a[1] + dz * t;
        const floorY = terrainHeight(cx, cz);
        for (const side of [-1, 1]) {
          k += 1;
          const hit = castEdge(cx, cz, nx * side, nz * side, 12);
          if (!hit) continue;
          if (hit.z > 29.2 && p === 0 && Math.abs(hit.x) < 3.0) continue;
          if (hit.z < -30.2 && p === 1 && Math.abs(hit.x) < 3.2) continue;
          const variant = Math.floor(hash(k, 11 + p) * 3);
          const v = VARIANTS[variant];
          const off = 2.2 + hash(k, 13 + p) * 0.8 + v.depth * 0.25;
          // 崖面法线朝里：in = -side * normal
          addCliff(list, hit.x, hit.z, -nx * side, -nz * side, variant, floorY, off, k * 5 + p * 17);
        }
      }
    }
  }
  return list;
}

export default function CliffRim() {
  const refs = useRef([]);
  const geos = useMemo(() => VARIANTS.map((v) => makeCliffFace(v)), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0,
  }), []);
  const groups = useMemo(() => {
    const grouped = VARIANTS.map(() => []);
    for (const item of buildPlacements()) grouped[item.v].push(item);
    return grouped;
  }, []);

  useEffect(() => () => {
    for (const g of geos) g.dispose();
    material.dispose();
  }, [geos, material]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    for (let vi = 0; vi < groups.length; vi++) {
      const mesh = refs.current[vi];
      if (!mesh) continue;
      const items = groups[vi];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(it.tiltX, it.yaw, it.tiltZ);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }, [groups]);

  return (
    <group>
      {VARIANTS.map((v, i) => (
        groups[i].length ? (
          <instancedMesh
            key={v.seed}
            ref={(el) => { refs.current[i] = el; }}
            args={[geos[i], material, groups[i].length]}
            castShadow={false}
            receiveShadow={false}
            frustumCulled={false}
          />
        ) : null
      ))}
    </group>
  );
}
