import { useMemo } from 'react';
import FacetMesh from '../../../lib/components/FacetMesh';
import { makeBlobGeometry } from '../../../lib/geometry/organic';
import { makeLoftGeometry } from '../../../lib/geometry/loft';
import { toColor } from '../../../lib/geometry/vertexColor';
import { fabricTextures } from '../../../lib/textures/procedural';
import { C } from './palette';

/**
 * 躯干：保暖红色冲锋衣（敞开）+ 黑色圆领内搭。
 * 横截面沿身高变化：肩宽、胸厚、腰部明显收窄、下摆自然落在髋部附近，
 * 形成轻微倒梯形而不是圆桶。肩线、立领、门襟、口袋、下摆都属于外套本身。
 */

const FRONT = Math.PI / 2;
const JACKET_KEYS = [
  { p: [0, 0.825, 0.0], a: 0.176, b: 0.112 },
  { p: [0, 0.88, 0.002], a: 0.182, b: 0.118 },
  { p: [0, 0.96, 0.002], a: 0.173, b: 0.112 },
  { p: [0, 1.06, 0.0], a: 0.158, b: 0.1 },
  { p: [0, 1.18, 0.0], a: 0.169, b: 0.108 },
  { p: [0, 1.29, -0.002], a: 0.178, b: 0.115 },
  { p: [0, 1.38, -0.005], a: 0.18, b: 0.112 },
  { p: [0, 1.44, -0.006], a: 0.162, b: 0.104 },
  { p: [0, 1.485, -0.006], a: 0.105, b: 0.08 },
];

function sectionAt(y) {
  const K = JACKET_KEYS;
  let i = 0;
  while (i < K.length - 2 && y > K[i + 1].p[1]) i += 1;
  const a = K[i];
  const b = K[i + 1];
  const t = Math.max(0, Math.min(1, (y - a.p[1]) / (b.p[1] - a.p[1])));
  return {
    x0: a.p[0] + (b.p[0] - a.p[0]) * t,
    z0: a.p[2] + (b.p[2] - a.p[2]) * t,
    a: a.a + (b.a - a.a) * t,
    b: a.b + (b.b - a.b) * t,
  };
}

/** 贴在外套表面的小细节（口袋/拉链）位置，避免悬空 */
function onJacket(side, localX, y, out = 0.012) {
  const s = sectionAt(y);
  const x = localX * side;
  const c = Math.max(-0.98, Math.min(0.98, x / s.a));
  const z = s.b * Math.sqrt(1 - c * c);
  const rotY = Math.atan2(x / (s.a * s.a), z / (s.b * s.b));
  return { position: [s.x0 + x, y, s.z0 + z + out], rotation: [0, rotY, 0] };
}

function jacketColor() {
  const base = toColor(C.jacket);
  const light = toColor(C.jacketLight);
  const dark = toColor(C.jacketDark);
  return (t, theta) => {
    const c = base.clone();
    const front = Math.max(0, Math.sin(theta));
    // 胸口略亮、腋下和下摆略沉，做柔和体积感
    c.lerp(light, 0.12 * Math.max(0, Math.sin((t - 0.25) * Math.PI)) * front);
    c.lerp(dark, 0.16 * Math.max(0, 1 - t * 3.5) + 0.05 * Math.max(0, -Math.sin(theta)));
    return c;
  };
}

let _torsoGeoCache = null;
function cachedTorsoGeo(build) {
  if (!_torsoGeoCache) _torsoGeoCache = build();
  return _torsoGeoCache;
}

export default function Torso() {
  const tex = useMemo(
    () => ({ jacket: fabricTextures('ripstop'), tee: fabricTextures('jersey') }),
    [],
  );

  const geo = useMemo(() => cachedTorsoGeo(() => {
    // ---- 红色冲锋衣：敞开前襟 + 收腰 + 肩线倾斜 ----
    const jacket = makeLoftGeometry({
      keys: JACKET_KEYS,
      samples: 24,
      segments: 28,
      smooth: { crease: 66 },
      gap: { center: FRONT, half: 0.3 },
      thickness: 0.012,
      jitter: 0.003,
      profile: (t, theta) => {
        // 胸/背轻微饱满，腰部自然收，肩胛后方略鼓
        const chest = Math.exp(-(((t - 0.62) / 0.18) ** 2));
        const back = Math.max(0, -Math.sin(theta));
        const front = Math.max(0, Math.sin(theta));
        return 1 + 0.016 * chest * (0.5 + 0.5 * back) + 0.01 * chest * front;
      },
      color: jacketColor(),
      innerColor: C.lining,
      rimColor: C.jacketDark,
      faceTint: 0.014,
      uvMeters: 0.08,
      seed: 3,
    });

    // ---- 黑色圆领内搭 ----
    const tee = makeLoftGeometry({
      keys: [
        { p: [0, 0.8, 0.0], a: 0.145, b: 0.095 },
        { p: [0, 0.88, 0.002], a: 0.15, b: 0.098 },
        { p: [0, 0.98, 0.002], a: 0.142, b: 0.09 },
        { p: [0, 1.1, 0.0], a: 0.136, b: 0.086 },
        { p: [0, 1.24, 0.0], a: 0.148, b: 0.094 },
        { p: [0, 1.36, -0.003], a: 0.143, b: 0.09 },
        { p: [0, 1.44, -0.005], a: 0.11, b: 0.075 },
        { p: [0, 1.49, -0.005], a: 0.072, b: 0.06 },
      ],
      samples: 20,
      segments: 24,
      smooth: { crease: 64 },
      color: (t) => {
        const c = toColor(C.tee);
        c.lerp(toColor(C.shirtDark), 0.25 * Math.max(0, 1 - t * 2.2));
        return c;
      },
      innerColor: C.shirtDark,
      rimColor: C.tee,
      faceTint: 0.012,
      uvMeters: 0.06,
      seed: 7,
    });

    // ---- 立领：外套本身的红色挡风领，前面开口，略外翻 ----
    const collar = makeLoftGeometry({
      keys: [
        { p: [0, 1.4, -0.006], a: 0.11, b: 0.09 },
        { p: [0, 1.452, -0.01], a: 0.096, b: 0.08 },
        { p: [0, 1.505, -0.016], a: 0.1, b: 0.084 },
      ],
      samples: 8,
      segments: 24,
      smooth: { crease: 64 },
      gap: { center: FRONT, half: 0.56 },
      thickness: 0.011,
      color: (t) => toColor(C.jacket).lerp(toColor(C.collar), 0.45 + 0.25 * t),
      innerColor: C.lining,
      rimColor: C.jacketDark,
      faceTint: 0.012,
      seed: 9,
    });

    // ---- 后颈收起的兜帽卷 ----
    const hood = makeBlobGeometry({
      radius: 0.075, detail: 2, scale: [1.35, 0.52, 0.72], jitter: 0.04,
      color: C.collar, smooth: true, seed: 13,
    });

    // ---- 袖口/下摆罗纹收边（用一圈短管表现，不是长垂线） ----
    const hem = makeLoftGeometry({
      keys: [
        { p: [0, 0.822, 0.0], a: 0.177, b: 0.113 },
        { p: [0, 0.845, 0.0], a: 0.178, b: 0.114 },
      ],
      samples: 3,
      segments: 28,
      smooth: { crease: 60 },
      gap: { center: FRONT, half: 0.3 },
      thickness: 0.013,
      caps: false,
      color: C.jacketDark,
      innerColor: C.lining,
      rimColor: C.jacketDark,
      faceTint: 0.008,
      seed: 15,
    });

    return { jacket, tee, collar, hood, hem };
  }), []);

  const sides = [-1, 1];
  return (
    <group>
      <FacetMesh geometry={geo.tee} side={2} roughness={0.86} texture={tex.tee} bumpScale={0.35} smooth />
      <FacetMesh geometry={geo.jacket} side={2} roughness={0.62} texture={tex.jacket} bumpScale={0.55} smooth />
      <FacetMesh geometry={geo.hem} side={2} roughness={0.7} smooth />
      <FacetMesh geometry={geo.collar} side={2} roughness={0.68} smooth />
      <FacetMesh geometry={geo.hood} position={[0, 1.445, -0.082]} rotation={[0.32, 0, 0]} roughness={0.75} smooth />

      {sides.map((s) => {
        const chest = onJacket(s, 0.098, 1.25);
        const pocketTop = onJacket(s, 0.112, 1.02);
        const pocketBot = onJacket(s, 0.1, 0.93);
        const zipPull = onJacket(s, 0.045, 1.135, 0.014);
        const midY = (pocketTop.position[1] + pocketBot.position[1]) / 2;
        const dx = pocketTop.position[0] - pocketBot.position[0];
        const dz = pocketTop.position[2] - pocketBot.position[2];
        const angleZ = Math.atan2(dx, pocketTop.position[1] - pocketBot.position[1]);
        void midY;
        void dz;
        return (
          <group key={s}>
            {/* 胸口短拉链口袋 */}
            <mesh {...chest} rotation={[0, chest.rotation[1], 0.06 * s]} castShadow={false}>
              <boxGeometry args={[0.006, 0.082, 0.006]} />
              <meshStandardMaterial color={C.jacketDark} roughness={0.65} />
            </mesh>
            <mesh {...zipPull} castShadow={false}>
              <boxGeometry args={[0.009, 0.018, 0.007]} />
              <meshStandardMaterial color={C.metal} roughness={0.45} metalness={0.35} />
            </mesh>
            {/* 腰部斜插口袋 / 袋盖 */}
            <group position={[
              (pocketTop.position[0] + pocketBot.position[0]) / 2,
              midY,
              (pocketTop.position[2] + pocketBot.position[2]) / 2,
            ]} rotation={[0, chest.rotation[1], angleZ]}>
              <mesh castShadow={false}>
                <boxGeometry args={[0.008, Math.hypot(dx, pocketTop.position[1] - pocketBot.position[1]), 0.008]} />
                <meshStandardMaterial color={C.jacketDark} roughness={0.68} />
              </mesh>
              <mesh position={[0.004 * s, 0.058, 0.002]} rotation={[0, 0, 1.35 * s]} castShadow={false}>
                <boxGeometry args={[0.056, 0.007, 0.007]} />
                <meshStandardMaterial color={C.jacketDark} roughness={0.68} />
              </mesh>
            </group>
          </group>
        );
      })}
    </group>
  );
}
