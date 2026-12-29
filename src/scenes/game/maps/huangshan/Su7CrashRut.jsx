import { useMemo } from 'react';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { boxPart, cylPart, mergeParts } from '../kit/ch7Geometry';
import { groundMeshHeight, terrainHeight } from './heightfield';
import { SU7_CORNER } from './layout';

function groundAt(x, z) {
  const g = groundMeshHeight(x, z);
  return Number.isFinite(g) ? g : terrainHeight(x, z);
}

/**
 * 崖下落车留在地面上的痕迹：两道从西北坡滑下来的湿泥刮槽、一路散落的碎枝断木。
 * 用短段贴合地面高度拼成，合并为单个 geometry —— 全场只有 1 次 draw call，静态不跑 useFrame。
 * 车被领走开走后，泥槽与断枝仍留在原地（环境叙事痕迹）。
 */
export default function Su7CrashRut() {
  const geo = useMemo(() => {
    const parts = [];
    // 车后方（车头朝 yaw=1.83，车尾沿 -车头方向向西北坡延伸）拉出两道车辙刮槽
    const fx = Math.sin(SU7_CORNER.yaw);
    const fz = Math.cos(SU7_CORNER.yaw);
    const rx = Math.cos(SU7_CORNER.yaw);
    const rz = -Math.sin(SU7_CORNER.yaw);
    const halfTrack = 0.82;
    const segs = 16;
    for (let i = 0; i < segs; i++) {
      const backDist = 2.2 + i * 1.35;
      for (const side of [-1, 1]) {
        const x = SU7_CORNER.x - fx * backDist + rx * halfTrack * side;
        const z = SU7_CORNER.z - fz * backDist + rz * halfTrack * side;
        const y = groundAt(x, z);
        const w = i < 3 ? 0.46 : 0.36;
        boxPart(parts, w, 0.05, 1.25, i % 3 === 0 ? '#2c241c' : '#3a2f24', x, y + 0.012, z, [0, SU7_CORNER.yaw, 0]);
      }
    }
    // 翻搅起来的几块湿泥团与折断的树枝
    for (let i = 0; i < 14; i++) {
      const d = 2.6 + i * 1.55;
      const off = ((i * 37) % 11 - 5) * 0.55;
      const x = SU7_CORNER.x - fx * d + rx * off;
      const z = SU7_CORNER.z - fz * d + rz * off;
      const y = groundAt(x, z);
      boxPart(parts, 0.24 + (i % 3) * 0.08, 0.14, 0.22, '#46382a', x, y + 0.05, z, [0.1, i * 0.7, 0.15]);
    }
    for (let i = 0; i < 7; i++) {
      const d = 3.4 + i * 3.0;
      const off = ((i * 53) % 13 - 6) * 0.6;
      const x = SU7_CORNER.x - fx * d + rx * off;
      const z = SU7_CORNER.z - fz * d + rz * off;
      const y = groundAt(x, z);
      cylPart(parts, 0.035, 0.055, 1.3 + (i % 3) * 0.4, 5, '#4d3d2b', x, y + 0.04, z, [Math.PI * 0.5 - 0.06, i * 1.1, 0.2]);
    }
    return mergeParts(parts);
  }, []);

  return <FacetMesh geometry={geo} roughness={0.96} castShadow={false} receiveShadow />;
}
