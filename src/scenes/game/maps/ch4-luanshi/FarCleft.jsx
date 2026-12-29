import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeParts, boxPart } from '../kit/ch7Geometry';
import { paintGeometry } from '../kit/ch4StoneCraft';
import { CLOUD_Y } from './heightfield';

/**
 * 西南深谷「不见村」远景（纯视觉，不可达，不挡人，零音效、零新增点光源）：
 * - 村子隐在云海与薄雾膜之下，只露出十余座黛青双坡屋顶与几角山墙（所以叫「不见村」）；
 * - 云隙间压着一线细窄的暖色灯窗光带（回望石俯瞰时可见那「一线暖色」）；
 * - 两座远山坳剪影合批进同一几何，合计 2 次绘制（静态几何 + 自发光暖色），无白边。
 */
function prismRoof(parts, x, y, z, w, h, d, rot) {
  // 双坡悬山顶（屋脊沿局部 X），自创顶点手工三角化，含正脊与檐口
  const hw = w * 0.5, hd = d * 0.5;
  const v = [
    [-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd], // 0..3 檐口四角
    [-hw * 1.04, h, 0], [hw * 1.04, h, 0], // 4..5 正脊两端
  ];
  const tris = [
    [0, 4, 5], [0, 5, 1], // 北坡
    [2, 5, 4], [2, 4, 3], // 南坡
    [0, 3, 4], [3, 2, 5], [3, 5, 4], // 西/东小山墙坡收边（补山墙三角）
    [1, 5, 2], [1, 2, 5],
  ];
  // 规范双坡顶五面：前后两梯形/矩形坡 + 左右两三角山墙
  const cleanTris = [[0, 4, 5], [0, 5, 1], [3, 2, 5], [3, 5, 4], [0, 3, 4], [1, 5, 2]];
  const pos = [];
  for (const t of cleanTris) {
    for (const idx of t) pos.push(...v[idx]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const p = paintGeometry(g, (px, py) => (py > h * 0.9 ? '#4b545a' : '#343c42'));
  p.rotateY(rot);
  p.translate(x, y, z);
  parts.push(p);
  void tris;
}

const HOUSES = [
  [-72, 148, 5.2, 3.6, 2.6, 0.22, 1.6],
  [-64, 152, 4.6, 3.4, 2.4, -0.15, 2.1],
  [-56, 146, 5.8, 4.0, 2.8, 0.1, 1.2],
  [-48, 154, 4.4, 3.2, 2.2, 0.35, 2.4],
  [-69, 160, 4.8, 3.5, 2.5, -0.25, 2.3],
  [-59, 161, 5.5, 3.8, 2.6, 0.18, 1.8],
  [-50, 164, 4.2, 3.0, 2.2, -0.08, 2.8],
  [-77, 157, 4.0, 3.0, 2.1, 0.4, 2.6],
  [-61, 141, 4.3, 3.2, 2.3, -0.32, 1.1],
];

export default function FarCleft() {
  const built = useMemo(() => {
    const parts = [];
    const glowParts = [];
    for (const [x, z, w, d, h, rot, aboveCloud] of HOUSES) {
      const yBase = CLOUD_Y + aboveCloud - h * 0.55;
      // 屋身（下半隐入云海）
      boxPart(parts, w * 0.92, h, d * 0.9, '#5a5953', x, yBase - h * 0.2, z, [0, rot, 0]);
      prismRoof(parts, x, yBase + h * 0.52, z, w + 0.7, h * 0.52, d + 0.75, rot);
    }
    // 云隙一线暖色灯窗光带（细长暖带 + 12 点错落灯窗，贴云海顶稍上）
    const bandY = CLOUD_Y + 0.32;
    boxPart(glowParts, 24, 0.07, 0.5, '#ffbe62', -60, bandY, 155.5, [0, -0.12, 0]);
    for (let i = 0; i < 14; i++) {
      const wx = -73 + i * 1.95;
      const wz = 154.6 + Math.sin(i * 1.7) * 0.55;
      boxPart(glowParts, 0.42 + (i % 3) * 0.12, 0.16, 0.16, i % 2 ? '#ffd082' : '#f5a84c', wx, bandY + 0.12 + (i % 2) * 0.05, wz, [0, -0.12, 0]);
    }
    const geo = mergeParts(parts);
    const glowGeo = mergeParts(glowParts);
    return { geo, glowGeo };
  }, []);

  useEffect(() => () => {
    built.geo.dispose();
    built.glowGeo.dispose();
  }, [built]);

  return (
    <group>
      <mesh geometry={built.geo} castShadow={false} receiveShadow={false}>
        <meshLambertMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={built.glowGeo} renderOrder={3} castShadow={false} receiveShadow={false}>
        <meshBasicMaterial vertexColors toneMapped={false} fog side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
