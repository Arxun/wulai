import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Suspense, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../../../lib/publicUrl';
import { world } from '../../stores/combatStore';

const URL = publicUrl('/models/ridge/waterfall.glb');
const DRACO_PATH = publicUrl('/draco/gltf/');
const MODEL_H = 20;

useGLTF.preload(URL, DRACO_PATH, false);

const VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;
#include <common>
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vColor = color.rgb;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec3 vColor;
#include <common>
#include <fog_pars_fragment>
float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float flow = vnoise(vec2(vUv.x * 6.0, vUv.y * 2.4 - uTime * 1.8));
  float streak = vnoise(vec2(vUv.x * 14.0, vUv.y * 0.8 - uTime * 2.8));
  float foam = smoothstep(0.55, 0.9, flow * 0.45 + streak * 0.7);
  vec3 col = mix(vColor, vec3(0.9, 0.96, 0.97), foam * 0.45);
  float alpha = 0.72 + foam * 0.22;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

function FallMesh({ x, y, z, yaw, lean, scale }) {
  const gltf = useGLTF(URL, DRACO_PATH, false);
  const geometry = useMemo(() => {
    let found = null;
    gltf.scene.traverse((node) => {
      if (!found && node.isMesh) found = node;
    });
    if (!found) return null;
    const geo = found.geometry.clone();
    const painted = geo.getAttribute('color') || geo.getAttribute('color_1');
    if (painted) geo.setAttribute('color', painted);
    return geo;
  }, [gltf]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 },
    },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  }), []);
  useEffect(() => () => {
    geometry?.dispose();
    material.dispose();
  }, [geometry, material]);
  useFrame((_, dt) => {
    if (world.paused) return;
    material.uniforms.uTime.value += Math.min(dt, 0.05);
  });
  if (!geometry) return null;
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <mesh
        geometry={geometry}
        material={material}
        rotation={[-lean, 0, 0]}
        scale={scale}
        renderOrder={2}
      />
    </group>
  );
}

/** 崖上落下的瀑布。模型从山顶落到崖脚，水纹往下走。 */
export default function Waterfall({ x, y = 0, z, yaw = 0, lean = 0, height = MODEL_H }) {
  const scale = height / MODEL_H;
  return (
    <Suspense fallback={null}>
      <FallMesh x={x} y={y} z={z} yaw={yaw} lean={lean} scale={scale} />
    </Suspense>
  );
}
