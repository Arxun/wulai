import { RoundedBox } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import FacetMesh from '../../../lib/components/FacetMesh';
import { fabricTextures } from '../../../lib/textures/procedural';
import { C } from './palette';

/**
 * 身上的非武器装备：黑色斜挎包 + 肩带。
 * 肩带从右肩沿胸口斜落到左髋的包上，背面再绕回右肩；IDLE 时左手正好抓在胸前肩带上。
 */

function makeStrapGeometry(points, width = 0.036, thick = 0.007) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const N = 28;
  const up = new THREE.Vector3(0, 1, 0);
  const pos = [];
  const col = [];
  const c = new THREE.Color(C.bag);
  const cLight = new THREE.Color(C.bagLight);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const p = curve.getPoint(t);
    const T = curve.getTangent(t).normalize();
    let side = new THREE.Vector3().crossVectors(T, up);
    if (side.lengthSq() < 0.01) side.crossVectors(T, new THREE.Vector3(0, 0, 1));
    side.normalize();
    const normal = new THREE.Vector3().crossVectors(side, T).normalize();
    const w = width * (0.92 + 0.08 * Math.sin(t * Math.PI));
    const h = thick / 2;
    const pts = [
      p.clone().addScaledVector(side, w / 2).addScaledVector(normal, h),
      p.clone().addScaledVector(side, -w / 2).addScaledVector(normal, h),
      p.clone().addScaledVector(side, -w / 2).addScaledVector(normal, -h),
      p.clone().addScaledVector(side, w / 2).addScaledVector(normal, -h),
    ];
    for (let k = 0; k < 4; k++) {
      pos.push(pts[k].x, pts[k].y, pts[k].z);
      const cc = c.clone().lerp(cLight, k < 2 ? 0.22 : 0.04);
      col.push(cc.r, cc.g, cc.b);
    }
  }
  const idx = [];
  for (let i = 0; i < N - 1; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      idx.push(a + k, b + k, a + k2, b + k, b + k2, a + k2);
    }
  }
  // 展开成非索引几何体（与项目其余顶点色模型一致）
  const src = new THREE.BufferGeometry();
  src.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  src.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  src.setIndex(idx);
  const out = src.toNonIndexed();
  src.dispose();
  out.computeVertexNormals();
  return out;
}

function Bag() {
  const tex = useMemo(() => fabricTextures('canvas'), []);
  return (
    <group position={[0.2, 0.915, -0.01]} rotation={[0.03, -0.1, -0.06]}>
      {/* 包身 */}
      <RoundedBox args={[0.085, 0.29, 0.17]} radius={0.028} smoothness={2} castShadow receiveShadow>
        <meshStandardMaterial color={C.bag} roughness={0.86} map={tex.map} bumpMap={tex.bump} bumpScale={0.35} />
      </RoundedBox>
      {/* 翻盖 */}
      <RoundedBox args={[0.018, 0.145, 0.178]} radius={0.01} smoothness={2} position={[0.044, 0.062, 0]} castShadow>
        <meshStandardMaterial color="#24262c" roughness={0.82} map={tex.map} bumpMap={tex.bump} bumpScale={0.3} />
      </RoundedBox>
      {/* 前袋 */}
      <RoundedBox args={[0.02, 0.11, 0.125]} radius={0.008} smoothness={2} position={[0.05, -0.065, 0]} castShadow>
        <meshStandardMaterial color={C.bagLight} roughness={0.86} />
      </RoundedBox>
      {/* 顶部拉链 */}
      <mesh position={[0, 0.145, 0]} castShadow={false}>
        <boxGeometry args={[0.076, 0.01, 0.12]} />
        <meshStandardMaterial color="#4a4e57" roughness={0.65} />
      </mesh>
      {/* 搭扣 */}
      <mesh position={[0.056, 0.03, 0.0]} rotation={[0, 0, Math.PI / 2]} castShadow={false}>
        <cylinderGeometry args={[0.012, 0.012, 0.008, 10]} />
        <meshStandardMaterial color={C.metal} roughness={0.4} metalness={0.45} />
      </mesh>
      {/* 侧边小挂环 */}
      <mesh position={[0.0, 0.08, -0.088]} castShadow={false}>
        <boxGeometry args={[0.036, 0.02, 0.012]} />
        <meshStandardMaterial color={C.bagLight} roughness={0.8} />
      </mesh>
    </group>
  );
}

export default function Gear() {
  const straps = useMemo(() => {
    const front = makeStrapGeometry(
      [
        [-0.125, 1.475, -0.004],
        [-0.1, 1.43, 0.072],
        [-0.02, 1.365, 0.108],
        [0.065, 1.315, 0.134],
        [0.125, 1.275, 0.153],
        [0.175, 1.17, 0.127],
        [0.205, 1.05, 0.09],
        [0.212, 0.97, 0.045],
      ],
      0.038,
      0.008,
    );
    const back = makeStrapGeometry(
      [
        [-0.125, 1.475, -0.004],
        [-0.085, 1.415, -0.082],
        [0.005, 1.29, -0.105],
        [0.115, 1.13, -0.09],
        [0.185, 1.0, -0.05],
        [0.205, 0.955, -0.02],
      ],
      0.036,
      0.007,
    );
    return [front, back];
  }, []);

  return (
    <group>
      <Bag />
      {straps.map((geo, i) => (
        <FacetMesh key={i} geometry={geo} roughness={0.86} side={2} smooth />
      ))}
    </group>
  );
}
