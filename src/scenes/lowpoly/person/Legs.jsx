import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import FacetMesh from '../../../lib/components/FacetMesh';
import { makeBlobGeometry } from '../../../lib/geometry/organic';
import { makeLoftGeometry } from '../../../lib/geometry/loft';
import { pivotGeometry, sub3 } from '../../../lib/geometry/pivot';
import { toColor } from '../../../lib/geometry/vertexColor';
import { fabricTextures } from '../../../lib/textures/procedural';
import { C } from './palette';
import { IDLE_RIG } from './rigs';

/**
 * 双腿：深灰户外长裤 + 黑色登山鞋。
 * 大腿从髋到膝渐收，小腿有腓肠肌轮廓，裤脚在鞋帮上方自然堆叠；
 * 登山鞋有独立鞋底、鞋面、鞋头、鞋跟、鞋舌与鞋带。
 */

const pantColor = (base, light, dark) => (t, theta) => {
  const c = toColor(base);
  const front = Math.max(0, Math.sin(theta));
  const side = Math.max(0, -Math.cos(theta));
  // 面料受光面略亮、内侧略暗，膝盖/裤脚有一点点磨白
  c.lerp(toColor(light), 0.08 * front + 0.05 * side);
  c.lerp(toColor(dark), 0.12 * Math.max(0, -Math.sin(theta)) + 0.05 * Math.max(0, 1 - t * 3));
  return c;
};

function pantSegment({ keys, pivot, seed, profile, color }) {
  return pivotGeometry(
    makeLoftGeometry({
      keys,
      samples: 18,
      segments: 20,
      smooth: { crease: 64 },
      caps: false,
      jitter: 0.003,
      profile,
      color,
      faceTint: 0.012,
      uvMeters: 0.075,
      seed,
    }),
    pivot,
  );
}

function Boot({ position, rotY, seed }) {
  const tex = useMemo(() => fabricTextures('nubuck'), []);
  const g = useMemo(() => {
    // 大底：沿 Z 方向放样（ref +Y 时 a=左右宽、b=上下厚）
    const sole = makeLoftGeometry({
      keys: [
        { p: [0, 0.018, -0.078], a: 0.032, b: 0.018 },
        { p: [0, 0.018, -0.045], a: 0.041, b: 0.019 },
        { p: [0, 0.018, 0.03], a: 0.044, b: 0.019 },
        { p: [0, 0.019, 0.115], a: 0.042, b: 0.018 },
        { p: [0, 0.022, 0.165], a: 0.032, b: 0.015 },
        { p: [0, 0.024, 0.185], a: 0.015, b: 0.011 },
      ],
      ref: [0, 1, 0],
      samples: 16,
      segments: 14,
      smooth: { crease: 55 },
      caps: true,
      color: C.sole,
      faceTint: 0.015,
      seed,
    });
    const midsole = makeLoftGeometry({
      keys: [
        { p: [0, 0.037, -0.073], a: 0.032, b: 0.012 },
        { p: [0, 0.037, 0.02], a: 0.045, b: 0.012 },
        { p: [0, 0.038, 0.12], a: 0.043, b: 0.012 },
        { p: [0, 0.041, 0.176], a: 0.027, b: 0.01 },
      ],
      ref: [0, 1, 0],
      samples: 14,
      segments: 14,
      smooth: { crease: 55 },
      color: '#34363b',
      faceTint: 0.014,
      seed: seed + 1,
    });
    const upper = makeLoftGeometry({
      keys: [
        { p: [0, 0.085, -0.064], a: 0.034, b: 0.04 },
        { p: [0, 0.075, -0.02], a: 0.041, b: 0.038 },
        { p: [0, 0.064, 0.045], a: 0.043, b: 0.03 },
        { p: [0, 0.054, 0.115], a: 0.041, b: 0.023 },
        { p: [0, 0.048, 0.16], a: 0.032, b: 0.017 },
        { p: [0, 0.046, 0.182], a: 0.016, b: 0.012 },
      ],
      ref: [0, 1, 0],
      samples: 16,
      segments: 14,
      smooth: { crease: 60 },
      color: (t, theta) => {
        const c = toColor(C.boot);
        c.lerp(toColor('#2b2d35'), 0.22 * Math.max(0, Math.sin(theta)) + 0.1 * Math.sin(t * Math.PI));
        return c;
      },
      faceTint: 0.012,
      seed: seed + 2,
    });
    // 鞋头包胶
    const toeCap = makeLoftGeometry({
      keys: [
        { p: [0, 0.052, 0.118], a: 0.04, b: 0.023 },
        { p: [0, 0.049, 0.155], a: 0.034, b: 0.018 },
        { p: [0, 0.047, 0.181], a: 0.019, b: 0.012 },
      ],
      ref: [0, 1, 0],
      samples: 8,
      segments: 14,
      smooth: { crease: 55 },
      color: '#292b32',
      faceTint: 0.012,
      seed: seed + 3,
    });
    // 鞋帮：从脚踝后侧包上来
    const shaft = makeLoftGeometry({
      keys: [
        { p: [0, 0.075, -0.026], a: 0.041, b: 0.05 },
        { p: [0, 0.125, -0.02], a: 0.043, b: 0.047 },
        { p: [0, 0.17, -0.013], a: 0.043, b: 0.045 },
        { p: [0, 0.196, -0.012], a: 0.042, b: 0.043 },
      ],
      samples: 10,
      segments: 18,
      smooth: { crease: 62 },
      caps: false,
      color: (t) => toColor(C.boot).lerp(toColor(C.bootDark), 0.2 + 0.15 * t),
      faceTint: 0.012,
      seed: seed + 4,
    });
    // 鞋口软垫圈
    const collar = makeLoftGeometry({
      keys: [
        { p: [0, 0.19, -0.012], a: 0.044, b: 0.046 },
        { p: [0, 0.205, -0.013], a: 0.042, b: 0.044 },
      ],
      samples: 4,
      segments: 18,
      smooth: { crease: 65 },
      caps: false,
      color: '#1a1b20',
      faceTint: 0.01,
      seed: seed + 5,
    });
    // 鞋舌 + 鞋带
    const tongue = makeBlobGeometry({ radius: 0.03, detail: 2, scale: [0.68, 1.35, 0.3], jitter: 0.02, color: '#25272e', smooth: { crease: 62 }, seed: seed + 6 });
    const lace = makeBlobGeometry({ radius: 0.0055, detail: 2, scale: [3.2, 0.55, 0.5], jitter: 0.02, color: C.lace, smooth: true, seed: seed + 7 });
    // 后跟稳定片
    const heel = makeBlobGeometry({ radius: 0.032, detail: 2, scale: [1.22, 0.92, 0.42], jitter: 0.03, color: '#191a1f', smooth: { crease: 62 }, seed: seed + 8 });
    return { sole, midsole, upper, toeCap, shaft, collar, tongue, lace, heel };
  }, [seed]);

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <FacetMesh geometry={g.sole} roughness={0.9} smooth />
      <FacetMesh geometry={g.midsole} roughness={0.82} smooth />
      <FacetMesh geometry={g.upper} roughness={0.72} texture={tex} bumpScale={0.45} smooth />
      <FacetMesh geometry={g.toeCap} roughness={0.62} smooth />
      <FacetMesh geometry={g.shaft} roughness={0.74} texture={tex} bumpScale={0.4} smooth />
      <FacetMesh geometry={g.collar} roughness={0.8} smooth />
      <FacetMesh geometry={g.tongue} position={[0, 0.155, 0.028]} rotation={[0.24, 0, 0]} roughness={0.8} smooth />
      {[0, 1, 2].map((i) => (
        <FacetMesh
          key={i}
          geometry={g.lace}
          position={[0, 0.118 + i * 0.026, 0.044 - i * 0.006]}
          rotation={[0.16, 0, 0]}
          roughness={0.75}
          castShadow={false}
          smooth
        />
      ))}
      <FacetMesh geometry={g.heel} position={[0, 0.098, -0.066]} roughness={0.68} smooth />
    </group>
  );
}

/** 一条腿：髋（整条腿前后摆）→ 膝（小腿弯曲）→ 踝（脚掌俯仰） */
function Leg({ joints, jointRef }) {
  const { hip, knee, ankle, boot, bootRotY, seed } = joints;
  const tex = useMemo(() => fabricTextures('twill'), []);

  const g = useMemo(() => {
    const thighEnd = [knee[0] + (knee[0] - hip[0]) * 0.06, knee[1] - 0.03, knee[2] + (knee[2] - hip[2]) * 0.1];
    const thigh = pantSegment({
      keys: [
        { p: hip, a: 0.09, b: 0.088 },
        { p: [(hip[0] + knee[0]) / 2, (hip[1] + knee[1]) * 0.5, (hip[2] + knee[2]) / 2], a: 0.086, b: 0.083 },
        { p: thighEnd, a: 0.068, b: 0.07 },
      ],
      pivot: hip,
      seed,
      profile: (t, theta) => {
        // 大腿外侧略饱满，膝盖上方有一圈布料堆褶
        const side = Math.max(0, Math.cos(theta));
        const kneeFold = 0.024 * Math.exp(-(((t - 0.9) / 0.1) ** 2)) * (0.6 + 0.4 * Math.sin(t * 42 + theta * 2));
        return 1 + 0.035 * side * Math.exp(-(((t - 0.4) / 0.28) ** 2)) + kneeFold;
      },
      color: pantColor(C.pants, C.pantsLight, '#17181e'),
    });

    const shinStart = [knee[0] - (knee[0] - hip[0]) * 0.08, knee[1] + 0.03, knee[2] - (knee[2] - hip[2]) * 0.08];
    const shin = pantSegment({
      keys: [
        { p: shinStart, a: 0.069, b: 0.07 },
        { p: [knee[0] + (ankle[0] - knee[0]) * 0.32, 0.365, 0.02], a: 0.07, b: 0.072 },
        { p: [knee[0] + (ankle[0] - knee[0]) * 0.66, 0.275, 0.015], a: 0.061, b: 0.063 },
        { p: [ankle[0], 0.215, 0.012], a: 0.055, b: 0.056 },
        { p: [ankle[0], 0.188, 0.014], a: 0.059, b: 0.06 },
      ],
      pivot: knee,
      seed: seed + 1,
      profile: (t, theta) => {
        // 腓肠肌在 1/3 处鼓起，裤脚轻微堆叠
        const calf = 0.06 * Math.exp(-(((t - 0.34) / 0.2) ** 2)) * (0.5 + 0.5 * Math.max(0, -Math.sin(theta)));
        const stack = 0.05 * Math.exp(-(((t - 0.92) / 0.08) ** 2)) * (0.5 + 0.5 * Math.cos(theta * 3));
        return 1 + calf + stack;
      },
      color: pantColor(C.pants, C.pantsLight, '#17181e'),
    });
    return { thigh, shin, tex };
  }, [hip, knee, ankle, seed]);

  const refs = useRef({});
  jointRef(refs);
  const outer = hip[0] < 0 ? -1 : 1;

  return (
    <group position={hip} ref={(r) => { refs.current.thigh = r; }}>
      <FacetMesh geometry={g.thigh} roughness={0.86} side={2} texture={tex} bumpScale={0.5} smooth />
      {/* 工装裤侧袋：放在外套下摆以下 */}
      <group position={[outer * 0.088, -0.22, 0.005]} rotation={[0, outer * 0.08, 0]}>
        <RoundedBox args={[0.018, 0.12, 0.086]} radius={0.008} smoothness={1} castShadow>
          <meshStandardMaterial color={C.pantsLight} roughness={0.9} map={tex.map} bumpMap={tex.bump} bumpScale={0.4} flatShading />
        </RoundedBox>
        <mesh position={[outer * 0.002, 0.055, 0.004]} castShadow={false}>
          <boxGeometry args={[0.022, 0.018, 0.092]} />
          <meshStandardMaterial color="#262830" roughness={0.9} flatShading />
        </mesh>
      </group>
      <group position={sub3(knee, hip)} ref={(r) => { refs.current.shin = r; }}>
        <FacetMesh geometry={g.shin} roughness={0.86} side={2} texture={tex} bumpScale={0.5} smooth />
        <group position={sub3(ankle, knee)} ref={(r) => { refs.current.foot = r; }}>
          <Boot position={sub3(boot, ankle)} rotY={bootRotY} seed={seed + 20} />
        </group>
      </group>
    </group>
  );
}

export default function Legs({ rig = IDLE_RIG.legs, poseRef }) {
  const pelvis = useMemo(
    () =>
      makeLoftGeometry({
        keys: [
          { p: [0, 0.845, 0.0], a: 0.132, b: 0.092 },
          { p: [0, 0.88, 0.002], a: 0.152, b: 0.102 },
          { p: [0, 0.925, 0.002], a: 0.16, b: 0.108 },
          { p: [0, 0.975, 0.0], a: 0.162, b: 0.11 },
          { p: [0, 1.02, 0.0], a: 0.155, b: 0.105 },
        ],
        samples: 12,
        segments: 24,
        smooth: { crease: 62 },
        jitter: 0.002,
        profile: (t, theta) => {
          // 臀部后侧略饱满、前面略平
          const back = Math.max(0, -Math.sin(theta));
          return 1 + 0.04 * back * Math.exp(-(((t - 0.45) / 0.35) ** 2));
        },
        color: pantColor(C.pants, C.pantsLight, '#17181e'),
        faceTint: 0.012,
        uvMeters: 0.08,
        seed: 51,
      }),
    [],
  );

  const joints = useRef([]);
  useFrame(() => {
    const pose = poseRef?.current;
    if (!pose) return;
    for (let i = 0; i < joints.current.length; i++) {
      const r = joints.current[i]?.current;
      const a = pose.legs[i];
      if (!r || !a) continue;
      if (r.thigh) r.thigh.rotation.x = -a.thigh;
      if (r.shin) r.shin.rotation.x = a.knee;
      if (r.foot) r.foot.rotation.x = a.ankle;
    }
  });

  return (
    <group>
      <FacetMesh geometry={pelvis} roughness={0.86} texture={fabricTextures('twill')} bumpScale={0.5} smooth />
      {rig.map((leg, i) => (
        <Leg key={i} joints={leg} jointRef={(r) => { joints.current[i] = r; }} />
      ))}
    </group>
  );
}
