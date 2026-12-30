import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { isGamePerfMobile } from '../../config/perf';
import { DETAIL_TILE, groundDetail } from './groundDetail';

/**
 * 不等距网格的地面。`xs`、`zs` 是两条轴上的坐标（见 kit/terrain.js 的 gridAxis），
 * 人走得到的地方格子小，外圈山壁格子大，整块地一个网格、一次绘制。
 * `paint(x, z, y, slope, out, offset)` 写顶点色，和 HeightMesh 同一个签名。
 * 每个顶点的高度只算一次，坡度查相邻顶点。
 * uv 是世界坐标除以 DETAIL_TILE，给近看的土石细节贴图平铺用。
 */
/**
 * 模块级地形几何缓存（按 heightAt 函数 → paint 函数 → xs/zs 精确数值签名三层键）：
 * - 纯函数零副作用：返回的几何被所有调用方只读用于 <mesh>，从不原地改顶点；
 * - 卸图时的 geometry.dispose() 只释放 GPU 缓冲与监听，不清 CPU attributes，重挂/切回/未提交渲染重试时自动重传；
 * - WeakMap 键随函数 GC 自动回收，内层 Map 单对键最多 8 份网格签名防极端内联数组堆积。
 */
const _gridGroundCache = new WeakMap();

function cachedBuildGridGround(heightAt, xs, zs, paint, builder) {
  if (typeof heightAt !== 'function' || typeof paint !== 'function') return builder();
  let byPaint = _gridGroundCache.get(heightAt);
  if (!byPaint) { byPaint = new WeakMap(); _gridGroundCache.set(heightAt, byPaint); }
  let byGrid = byPaint.get(paint);
  if (!byGrid) { byGrid = new Map(); byPaint.set(paint, byGrid); }
  const sig = `${xs.join(',')}|${zs.join(',')}`;
  const hit = byGrid.get(sig);
  if (hit) return hit;
  const geom = builder();
  if (byGrid.size >= 8) {
    const oldest = byGrid.keys().next().value;
    byGrid.delete(oldest);
  }
  byGrid.set(sig, geom);
  return geom;
}

export function buildGridGround(heightAt, xs, zs, paint) {
  return cachedBuildGridGround(heightAt, xs, zs, paint, () => buildGridGroundUncached(heightAt, xs, zs, paint));
}

/** 未缓存原实现（保留供纯函数比对与测试基准调用）。 */
export function buildGridGroundUncached(heightAt, xs, zs, paint) {
  const nx = xs.length;
  const nz = zs.length;
  const count = nx * nz;
  const pos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const o = (j * nx + i) * 3;
      pos[o] = xs[i];
      pos[o + 1] = heightAt(xs[i], zs[j]);
      pos[o + 2] = zs[j];
      uv[(j * nx + i) * 2] = xs[i] / DETAIL_TILE;
      uv[(j * nx + i) * 2 + 1] = zs[j] / DETAIL_TILE;
    }
  }
  for (let j = 0; j < nz; j++) {
    const jn = j + 1 < nz ? j + 1 : j - 1;
    for (let i = 0; i < nx; i++) {
      const inx = i + 1 < nx ? i + 1 : i - 1;
      const o = (j * nx + i) * 3;
      const y = pos[o + 1];
      const rx = Math.abs(pos[(j * nx + inx) * 3 + 1] - y) / Math.abs(xs[inx] - xs[i]);
      const rz = Math.abs(pos[(jn * nx + i) * 3 + 1] - y) / Math.abs(zs[jn] - zs[j]);
      paint(xs[i], zs[j], y, Math.min(1, (rx + rz) / 1.6), colors, o);
    }
  }
  const index = new (count > 65535 ? Uint32Array : Uint16Array)((nx - 1) * (nz - 1) * 6);
  let k = 0;
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      index[k++] = a;
      index[k++] = c;
      index[k++] = b;
      index[k++] = b;
      index[k++] = c;
      index[k++] = d;
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.setIndex(new THREE.BufferAttribute(index, 1));
  geom.computeVertexNormals();
  return geom;
}

export default function GridGround({ heightAt, xs, zs, paint }) {
  const geometry = useMemo(() => buildGridGround(heightAt, xs, zs, paint), [heightAt, xs, zs, paint]);
  const material = useMemo(() => {
    const detail = groundDetail(isGamePerfMobile());
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, map: detail.map });
    if (detail.normalMap) {
      mat.normalMap = detail.normalMap;
      mat.normalScale.set(0.85, 0.85);
    }
    return mat;
  }, []);
  // 细节贴图只改明暗，底色按它的平均值提回来，大色块还是顶点色原来的亮度
  useEffect(() => groundDetail(isGamePerfMobile()).whenReady((d) => material.color.setRGB(d.lift, d.lift, d.lift)), [material]);
  // 贴图是所有图共用的，卸图只放几何和材质
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}
