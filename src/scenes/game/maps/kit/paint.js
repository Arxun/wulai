import * as THREE from 'three';

/** 顶点色缓冲里是线性色。把 '#rrggbb' 换成可以直接往里混的三元组。 */
export function lin(hex) {
  return new THREE.Color(hex).toArray();
}

/** 把 `out[offset..offset+2]` 往 `color` 混过去 k（0..1）。 */
export function mixInto(out, offset, color, k) {
  if (k <= 0) return;
  const t = k > 1 ? 1 : k;
  out[offset] += (color[0] - out[offset]) * t;
  out[offset + 1] += (color[1] - out[offset + 1]) * t;
  out[offset + 2] += (color[2] - out[offset + 2]) * t;
}
