import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '../../../../lib/math/random';
import { world } from '../../stores/combatStore';
import { MEADOW_STRIDE as STRIDE } from './place';

/**
 * 成片的草。一丛六片叶子，整片草地一个 InstancedMesh、一次绘制；
 * 风是顶点着色器里的两道正弦，只有一个 uTime，world.paused 时停。
 * 叶片法线一律朝上，草的明暗跟脚下的地一致，不会一半亮一半黑。
 * 不投影、不接影，不挡人。点位用 kit/place.js 的 meadowPoints 撒，固定种子，每次进图长在同一处。
 */

const BLADES = 6;
const uTime = { value: 0 };
const RAIN_GREEN = ['#4f5f40', '#66784a', '#7d8a55'];

/** 一丛草：每片叶子三个三角形，根宽梢尖，往外倒一点。顶点色是从根到梢的明暗。 */
function tuftGeometry() {
  const rnd = mulberry32(77);
  const pos = [];
  const col = [];
  const nrm = [];
  const push = (x, y, z, shade) => {
    pos.push(x, y, z);
    col.push(shade, shade, shade);
    nrm.push(0, 1, 0);
  };
  for (let b = 0; b < BLADES; b++) {
    const a = (b / BLADES) * Math.PI * 2 + rnd() * 0.9;
    const r = 0.04 + rnd() * 0.15;
    const rx = Math.cos(a) * r;
    const rz = Math.sin(a) * r;
    const face = rnd() * Math.PI;
    const wx = Math.cos(face);
    const wz = Math.sin(face);
    const h = 0.26 + rnd() * 0.3;
    const w = 0.018 + rnd() * 0.016;
    const lean = 0.1 + rnd() * 0.22;
    const lx = Math.cos(a) * lean;
    const lz = Math.sin(a) * lean;
    const mid = [rx + lx * 0.4, h * 0.55, rz + lz * 0.4];
    const tip = [rx + lx, h, rz + lz];
    const quad = [
      [rx - wx * w, 0, rz - wz * w, 0.42],
      [rx + wx * w, 0, rz + wz * w, 0.42],
      [mid[0] + wx * w * 0.7, mid[1], mid[2] + wz * w * 0.7, 0.8],
      [mid[0] - wx * w * 0.7, mid[1], mid[2] - wz * w * 0.7, 0.8],
    ];
    for (const i of [0, 1, 2, 0, 2, 3]) push(...quad[i]);
    push(...quad[3]);
    push(...quad[2]);
    push(tip[0], tip[1], tip[2], 1.05);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return geo;
}

function meadowMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 mdRoot = instanceMatrix[3].xyz;
        float mdGust = sin(uTime * 1.5 + mdRoot.x * 0.5 + mdRoot.z * 0.37) * 0.6
          + sin(uTime * 2.6 + mdRoot.x * 1.1 - mdRoot.z * 0.8) * 0.28 + 0.3;
        // 位移先换回这一丛自己的坐标，再除掉缩放，大丛小丛弯得一样多
        vec3 mdWind = (vec3(0.8, 0.0, 0.6) * mat3(instanceMatrix)) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
        float mdBend = position.y * position.y * 0.3;
        transformed += mdWind * (mdGust * mdBend);
      #endif`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `float faceDirection = 1.0;
      vec3 normal = normalize( vNormal );
      vec3 nonPerturbedNormal = normal;`,
    );
  };
  mat.customProgramCacheKey = () => 'wulai-meadow';
  return mat;
}

/**
 * @param {Float32Array} points meadowPoints（kit/place.js）的结果
 * @param {string[]} palette 两到三个草色，每丛在其间随机取。传模块级常量，别每次渲染新建数组
 */
export default function Meadow({ points, palette = RAIN_GREEN }) {
  const mesh = useMemo(() => {
    const n = points.length / STRIDE;
    const im = new THREE.InstancedMesh(tuftGeometry(), meadowMaterial(), Math.max(1, n));
    im.count = n;
    im.frustumCulled = false;
    im.castShadow = false;
    im.receiveShadow = false;
    const colors = palette.map((hex) => new THREE.Color(hex));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const at = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE;
      const tone = points[o + 4];
      const s = points[o + 3];
      q.setFromAxisAngle(up, tone * 53);
      at.set(points[o], points[o + 1] - 0.02, points[o + 2]);
      scl.set(s, s * (0.85 + ((tone * 7) % 1) * 0.4), s);
      m.compose(at, q, scl);
      im.setMatrixAt(i, m);
      const f = tone * (colors.length - 1);
      const k = Math.min(colors.length - 2, Math.floor(f));
      c.copy(colors[k]).lerp(colors[k + 1], f - k).multiplyScalar(0.88 + ((tone * 13) % 1) * 0.24);
      im.setColorAt(i, c);
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    return im;
  }, [points, palette]);

  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    },
    [mesh],
  );

  useFrame((_, dt) => {
    if (!world.paused) uTime.value += Math.min(dt, 0.05);
  });

  if (!points.length) return null;
  return <primitive object={mesh} />;
}
