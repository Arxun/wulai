import { useMemo } from 'react';
import FacetMesh from '../../../lib/components/FacetMesh';
import { makeLoftGeometry } from '../../../lib/geometry/loft';
import { skinTextures } from '../../../lib/textures/procedural';
import { toColor } from '../../../lib/geometry/vertexColor';
import { C } from './palette';

/**
 * 手：掌骨 + 四根自然弯曲的手指 + 从侧面绕出的拇指。
 * 局部坐标：+X 手腕侧、-X 指尖、+Z 手背、-Z 掌心；食指在 +Y。
 * 手长约 0.17m（约 0.7H），手指从根到尖逐渐收细，握杖/抓肩带时围成自然的拳形。
 */

const FINGERS = [
  { y: 0.03, len: 1.0, r: 0.0105, bend: 0.062 }, // 食指
  { y: 0.0105, len: 1.08, r: 0.011, bend: 0.068 }, // 中指
  { y: -0.009, len: 1.02, r: 0.0105, bend: 0.064 }, // 无名指
  { y: -0.0275, len: 0.88, r: 0.0095, bend: 0.056 }, // 小指
];

const fingerColor = (base, shade) => {
  const b = toColor(base);
  const s = toColor(shade);
  const warm = toColor('#dca28c');
  return (t, theta) => {
    const c = b.clone();
    const crease = Math.exp(-(((t - 0.34) / 0.05) ** 2)) + Math.exp(-(((t - 0.68) / 0.05) ** 2));
    c.lerp(s, Math.min(0.45, crease * 0.4));
    c.lerp(warm, 0.18 * Math.max(0, Math.sin(theta)) * Math.exp(-(((t - 0.5) / 0.4) ** 2)));
    // 指尖略深一点点
    c.multiplyScalar(1 - 0.05 * t);
    return c;
  };
};

/** 指节轻微鼓起、指间收腰：让手指不是水管 */
const fingerProfile = (t, theta) => {
  const joint =
    0.06 * Math.exp(-(((t - 0.08) / 0.1) ** 2)) +
    0.08 * Math.exp(-(((t - 0.38) / 0.09) ** 2)) +
    0.055 * Math.exp(-(((t - 0.7) / 0.08) ** 2));
  const waist = -0.04 * (Math.exp(-(((t - 0.23) / 0.08) ** 2)) + Math.exp(-(((t - 0.54) / 0.08) ** 2)));
  const flat = -0.06 * Math.max(0, Math.cos(theta)) ** 2;
  return 1 + joint + waist + flat;
};

let _handGeoCache = null;
function cachedHandGeo(build) {
  if (!_handGeoCache) _handGeoCache = build();
  return _handGeoCache;
}

export default function Hand() {
  const tex = useMemo(() => skinTextures({ ruddy: 0.08 }), []);
  const g = useMemo(() => cachedHandGeo(() => {
    const finger = (f, i) => {
      const L = f.len;
      return makeLoftGeometry({
        keys: [
          // 近节指骨从掌指关节伸出 → 中节弯曲 → 远节折进掌心
          { p: [0.012, f.y, 0.018], a: f.r * 1.04, b: f.r * 0.98 },
          { p: [0.012 - 0.026 * L, f.y, 0.03], a: f.r, b: f.r * 0.95 },
          { p: [0.012 - 0.048 * L, f.y, 0.026], a: f.r * 0.93, b: f.r * 0.9 },
          { p: [0.012 - 0.06 * L, f.y - 0.001, 0.006], a: f.r * 0.86, b: f.r * 0.82 },
          { p: [0.012 - 0.055 * L, f.y - 0.002, f.bend * -0.48], a: f.r * 0.7, b: f.r * 0.66 },
          { p: [0.012 - 0.038 * L, f.y - 0.0025, f.bend * -0.72], a: f.r * 0.42, b: f.r * 0.4 },
        ],
        ref: [0, 1, 0],
        samples: 26,
        segments: 14,
        smooth: { crease: 68 },
        profile: fingerProfile,
        color: fingerColor(C.skin, C.skinShade),
        faceTint: 0.006,
        uvMeters: 0.055,
        seed: 300 + i,
      });
    };

    // 手掌：手腕窄、掌骨位置变宽变薄，手背微隆
    const back = makeLoftGeometry({
      keys: [
        { p: [0.086, 0.0, -0.004], a: 0.018, b: 0.028 },
        { p: [0.064, 0.001, 0.0], a: 0.021, b: 0.038 },
        { p: [0.042, 0.002, 0.006], a: 0.023, b: 0.047 },
        { p: [0.022, 0.002, 0.012], a: 0.023, b: 0.05 },
        { p: [0.008, 0.0, 0.01], a: 0.019, b: 0.045 },
      ],
      ref: [0, 1, 0],
      samples: 22,
      segments: 20,
      smooth: { crease: 70 },
      profile: (t, theta) => {
        const back2 = Math.max(0, -Math.cos(theta));
        const palm = Math.max(0, Math.cos(theta));
        const side = Math.max(0, -Math.sin(theta));
        return (
          1
          + 0.06 * side * Math.exp(-(((t - 0.42) / 0.3) ** 2))
          + 0.08 * palm * Math.exp(-(((t - 0.32) / 0.22) ** 2))
          + 0.06 * back2 * Math.exp(-(((t - 0.42) / 0.28) ** 2))
        );
      },
      color: (t, theta) => {
        const c = toColor(C.skin);
        c.lerp(toColor(C.skinShade), 0.16 * Math.max(0, Math.cos(theta)) + 0.08 * (1 - t));
        return c;
      },
      faceTint: 0.006,
      uvMeters: 0.065,
      seed: 320,
    });

    // 拇指：从手掌侧面自然伸出，贴着掌面包过去
    const thumb = makeLoftGeometry({
      keys: [
        { p: [0.068, 0.028, -0.008], a: 0.016, b: 0.015 },
        { p: [0.045, 0.047, -0.006], a: 0.015, b: 0.014 },
        { p: [0.017, 0.056, 0.0], a: 0.0132, b: 0.0125 },
        { p: [-0.008, 0.052, 0.007], a: 0.0115, b: 0.0108 },
        { p: [-0.026, 0.043, 0.01], a: 0.0085, b: 0.008 },
      ],
      ref: [0, 1, 0],
      samples: 20,
      segments: 16,
      smooth: { crease: 68 },
      profile: (t) => 1 + 0.06 * Math.exp(-(((t - 0.58) / 0.12) ** 2)) - 0.03 * Math.exp(-(((t - 0.34) / 0.1) ** 2)),
      color: fingerColor(C.skin, C.skinShade),
      faceTint: 0.006,
      uvMeters: 0.06,
      seed: 310,
    });

    return { fingers: FINGERS.map(finger), back, thumb };
  }), []);

  return (
    <group>
      <FacetMesh geometry={g.back} roughness={0.68} texture={tex} bumpScale={0.16} smooth />
      {g.fingers.map((geo, i) => (
        <FacetMesh key={i} geometry={geo} roughness={0.66} texture={tex} bumpScale={0.14} smooth />
      ))}
      <FacetMesh geometry={g.thumb} roughness={0.66} texture={tex} bumpScale={0.14} smooth />
    </group>
  );
}
