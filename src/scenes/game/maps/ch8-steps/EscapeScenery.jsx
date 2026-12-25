import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { StaticGeo, InstancedPack } from '../kit/Ch7Scenery';
import { mergeParts, boxPart, beamBetween } from '../kit/ch7Geometry';
import { CH8_MODELS } from '../ch8-bloodsea/ch8Models';
import { pointAtS } from '../ch8Common';
import { escape } from '../../story/bloodseaEscape';
import { ROUTE, ROUTE_CUM_LEN, ROUTE_TOTAL_LEN, LOOKOUTS } from './layout';
import { terrainHeight, edgeOver } from './heightfield';
import { EDGE } from './layout';

/**
 * 退路逃亡专用环境视觉：
 * 1) 沿主路径铺的血潮水带（里程属性 aS + uniform uFloodS discard 裁剪：血潮推进到哪，红潮就淹到哪）；
 * 2) 前锋处 110 个暗红血魔影 InstancedMesh（1 次 draw call 摆出一片追兵浪潮）；
 * 3) 可见路缘石坎（挡车边界与画面一致）、坠落巨石预警与碎堆、潮涌水浪。
 */

const FLOOD_VERT = /* glsl */ `
attribute float aS;
varying float vS;
varying vec3 vWorld;
#include <common>
#include <fog_pars_vertex>
void main() {
  vS = aS;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FLOOD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFloodS;
varying float vS;
varying vec3 vWorld;
#include <common>
#include <fog_pars_fragment>
void main() {
  // 未推进到的路段不画血水
  if (vS > uFloodS) discard;
  float dEdge = uFloodS - vS; // 距前锋距离
  float wave = sin(vWorld.x * 1.7 + uTime * 3.1) * cos(vWorld.z * 1.9 - uTime * 2.7);
  vec3 deep = vec3(0.16, 0.012, 0.024);
  vec3 foam = vec3(0.48, 0.055, 0.085);
  float crest = smoothstep(2.8, 0.0, dEdge); // 前锋 3m 内翻起潮头亮浪
  float rip = smoothstep(0.3, 0.95, wave * 0.5 + 0.5);
  vec3 col = mix(deep, foam, crest * 0.85 + rip * 0.22);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

function buildFloodRibbonGeometry() {
  const positions = [];
  const sArr = [];
  const indices = [];
  let vIdx = 0;
  // 沿 ROUTE 每段按 2.5m 细分铺横条（略宽于路面，淹没石阶边缘）
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const ax = ROUTE[i][0], az = ROUTE[i][1], ay = ROUTE[i][2];
    const bx = ROUTE[i + 1][0], bz = ROUTE[i + 1][1], by = ROUTE[i + 1][2];
    const segLen = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(segLen / 2.5));
    const nx = -(bz - az) / (segLen || 1);
    const nz = (bx - ax) / (segLen || 1);
    const halfW = i === 5 || i === 11 ? 3.35 : 4.75;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const y = (ay + (by - ay) * t) + 0.06;
      const s = ROUTE_CUM_LEN[i] + (ROUTE_CUM_LEN[i + 1] - ROUTE_CUM_LEN[i]) * t;
      positions.push(x + nx * halfW, y, z + nz * halfW, x - nx * halfW, y, z - nz * halfW);
      sArr.push(s, s);
      if (k < steps) {
        const a = vIdx + k * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    vIdx += (steps + 1) * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(sArr, 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** 单个血魔魔影基础几何（瘦长黑红尖影，几面即一鬼，合批用）。 */
function buildFiendProtoGeometry() {
  const parts = [];
  // 躯干尖锥（拉长多面体）
  const body = new THREE.ConeGeometry(0.32, 2.2, 5, 1);
  body.translate(0, 1.1, 0);
  const nonIdx = body.toNonIndexed();
  const n = nonIdx.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const y = nonIdx.attributes.position.getY(i);
    col[i * 3] = 0.12 + y * 0.08;
    col[i * 3 + 1] = 0.008;
    col[i * 3 + 2] = 0.02;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(nonIdx.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'color') nonIdx.deleteAttribute(k);
  }
  parts.push(nonIdx);
  // 双肩爪刺两条
  for (const sx of [-1, 1]) {
    const claw = new THREE.ConeGeometry(0.08, 0.9, 4);
    claw.translate(sx * 0.35, 1.55, 0.2);
    claw.rotateX(-0.7);
    const cni = claw.toNonIndexed();
    for (const k of Object.keys(cni.attributes)) {
      if (k !== 'position' && k !== 'normal') cni.deleteAttribute(k);
    }
    const cc = new Float32Array(cni.attributes.position.count * 3);
    for (let i = 0; i < cc.length; i += 3) { cc[i] = 0.2; cc[i + 1] = 0.01; cc[i + 2] = 0.03; }
    cni.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    parts.push(cni);
  }
  return mergeGeometries(parts, false);
}

const FIEND_COUNT = 110;
const _dummy = new THREE.Object3D();
const _pt = { x: 0, z: 0, yaw: 0 };

export function FloodAndFiends() {
  const ribbonGeo = useMemo(() => buildFloodRibbonGeometry(), []);
  const fiendGeo = useMemo(() => buildFiendProtoGeometry(), []);
  const ribbonMat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: FLOOD_VERT,
    fragmentShader: FLOOD_FRAG,
    fog: true,
    transparent: false,
    side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { uTime: { value: 0 }, uFloodS: { value: -38 } },
    ]),
  }), []);
  const fiendMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), []);
  const fiendRef = useRef(null);

  useEffect(() => () => {
    ribbonGeo.dispose();
    ribbonMat.dispose();
    fiendGeo.dispose();
    fiendMat.dispose();
  }, [ribbonGeo, ribbonMat, fiendGeo, fiendMat]);

  useFrame(({ clock }) => {
    ribbonMat.uniforms.uTime.value = clock.elapsedTime;
    // 未开启逃亡且非战后状态时血潮退在起点后方远处，只起装饰红线；开启时按 floodS 推进
    const sNow = escape.on ? escape.floodS : -42;
    ribbonMat.uniforms.uFloodS.value = sNow;
    const mesh = fiendRef.current;
    if (!mesh) return;
    // 110 个魔影分布在前锋后方 26m 内，按时间正弦摆动跳跃扑腾（只查预计算路径，不 new 对象）
    const t = clock.elapsedTime;
    for (let i = 0; i < FIEND_COUNT; i++) {
      const lane = ((i % 7) - 3) / 3; // -1..1
      const back = (i / FIEND_COUNT) * 26 + ((i * 13) % 5) * 0.3;
      const s = sNow - back;
      if (s < -2 || s > ROUTE_TOTAL_LEN) {
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
      } else {
        pointAtS(ROUTE, ROUTE_CUM_LEN, s, _pt);
        const half = (s > 0) ? 4.2 : 4.2;
        const ox = Math.cos(_pt.yaw) * lane * half;
        const oz = -Math.sin(_pt.yaw) * lane * half;
        const hop = Math.abs(Math.sin(t * 5.5 + i * 1.7)) * 0.55;
        _dummy.position.set(_pt.x + ox, terrainHeight(_pt.x + ox, _pt.z + oz) + hop, _pt.z + oz);
        _dummy.rotation.set(0.25, _pt.yaw, 0);
        const sc = 1.1 + (i % 4) * 0.16;
        _dummy.scale.set(sc, sc * (0.95 + 0.15 * Math.sin(t * 7 + i)), sc);
      }
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <mesh geometry={ribbonGeo} material={ribbonMat} frustumCulled={false} />
      <instancedMesh ref={fiendRef} args={[fiendGeo, fiendMat, FIEND_COUNT]} frustumCulled={false} />
    </group>
  );
}

/** 路缘石坎、回望断碑、终点石拱门静态几何（摆在路线 SDF 外缘，碰撞已在 layout 配好）。 */
function buildStepsStaticGeometry() {
  const list = [];
  // 路缘石坎（只摆 walkSdf > 0.35 的路外缘，绝不占走道，供跑车看着石坎跑）
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const a = ROUTE[i];
    const b = ROUTE[i + 1];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / (segLen || 1);
    const nz = (b[0] - a[0]) / (segLen || 1);
    const halfW = i === 5 || i === 11 ? 3.25 : 4.6;
    const n = Math.floor(segLen / 3.4);
    for (let k = 0; k <= n; k++) {
      const t = k / Math.max(1, n);
      const cx = a[0] + (b[0] - a[0]) * t;
      const cz = a[1] + (b[1] - a[1]) * t;
      const cy = a[2] + (b[2] - a[2]) * t;
      for (const side of [-1, 1]) {
        const px = cx + nx * halfW * side;
        const pz = cz + nz * halfW * side;
        if (edgeOver(px, pz) < 0.1) continue;
        const h = 0.45 + ((k * 7 + i * 3) % 5) * 0.08;
        boxPart(list, 0.85, h, 1.2, '#2f2f38', px, cy + h * 0.25, pz, [0, Math.atan2(b[0] - a[0], b[1] - a[1]), 0]);
      }
    }
  }
  // 回望台残碑（位置与 layout OBSTACLES 圆一致）
  for (const l of LOOKOUTS) {
    const y = terrainHeight(l.stoneX, l.stoneZ);
    boxPart(list, 0.8, 0.24, 0.7, '#292931', l.stoneX, y + 0.08, l.stoneZ);
    boxPart(list, 0.68, 1.55, 0.3, '#42424e', l.stoneX, y + 0.95, l.stoneZ, [0.05, 0, 0.04]);
  }
  // 终点古井引魂石门框（高 6m 厚重古石门，门洞内是深黑古井道与冷光）
  const gx = 0, gz = -84;
  const gy = terrainHeight(0, -80);
  boxPart(list, 1.2, 6.4, 1.4, '#2d2e38', -3.8, gy + 3.0, gz);
  boxPart(list, 1.2, 6.4, 1.4, '#2d2e38', 3.8, gy + 3.0, gz);
  boxPart(list, 9.4, 1.2, 1.6, '#393a46', 0, gy + 6.4, gz);
  // 门洞内深处的冷色石阶与井口微光面
  boxPart(list, 5.6, 0.4, 3.0, '#46586c', 0, gy + 0.2, gz - 1.5);
  return mergeParts(list);
}

/** 落石与潮涌的预建池（无动态 JSX 分配，每帧只改 position/visible/opacity）。 */
function HazardPools() {
  const rockRefs = useRef([]);
  const ringRefs = useRef([]);
  const surgeRefs = useRef([]);
  const rockGeo = useMemo(() => {
    const g1 = new THREE.DodecahedronGeometry(0.72, 0);
    const g2 = new THREE.DodecahedronGeometry(0.5, 0);
    g2.translate(0.55, -0.1, 0.3);
    g1.translate(0, 0.5, 0);
    const m = mergeGeometries([g1.toNonIndexed(), g2.toNonIndexed()], false);
    return m;
  }, []);
  useEffect(() => () => rockGeo.dispose(), [rockGeo]);

  useFrame(() => {
    const pt = { x: 0, z: 0, yaw: 0 };
    for (let i = 0; i < 8; i++) {
      const r = escape.rocks[i];
      const mesh = rockRefs.current[i];
      const ring = ringRefs.current[i];
      if (!mesh || !ring) continue;
      if (!r.active) {
        mesh.visible = false;
        ring.visible = false;
        continue;
      }
      pointAtS(ROUTE, ROUTE_CUM_LEN, r.s, pt);
      // 横向偏到路侧半边（±2.6m），路中央 5m 永远畅通不卡人
      const lat = r.side * 2.7;
      const x = pt.x + Math.cos(pt.yaw) * lat;
      const z = pt.z - Math.sin(pt.yaw) * lat;
      const gy = terrainHeight(x, z);
      if (r.phase === 'warn') {
        ring.visible = true;
        ring.position.set(x, gy + 0.08, z);
        ring.material.opacity = 0.55 + 0.3 * Math.sin(r.t * 22);
        mesh.visible = true;
        mesh.position.set(x, gy + 5.5 * Math.max(0, r.t / 1.25), z); // 半空落下来的巨石
      } else {
        ring.visible = false;
        mesh.visible = true;
        const sink = r.phase === 'rest' ? Math.max(0, (0.8 - r.t) * 0.8) : 0;
        mesh.position.set(x, gy - sink, z);
        mesh.rotation.set(0, i, 0.1);
      }
    }
    for (let i = 0; i < 4; i++) {
      const s = escape.surges[i];
      const mesh = surgeRefs.current[i];
      if (!mesh) continue;
      if (!s.active) {
        mesh.visible = false;
        continue;
      }
      pointAtS(ROUTE, ROUTE_CUM_LEN, s.s, pt);
      const gy = terrainHeight(pt.x, pt.z);
      const u = 1 - s.t / 2.6;
      mesh.visible = true;
      // 水浪从外侧潮海（路径右侧外侧）往路内扫过，再回落
      const sweep = -5.0 + u * 9.0;
      mesh.position.set(pt.x + Math.cos(pt.yaw) * sweep, gy + 0.7, pt.z - Math.sin(pt.yaw) * sweep);
      mesh.rotation.set(0, pt.yaw, 0);
      mesh.material.opacity = Math.sin(u * Math.PI) * 0.55;
    }
  });

  return (
    <group>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <group key={`r-${i}`}>
          <mesh ref={(el) => { rockRefs.current[i] = el; }} geometry={rockGeo} visible={false}>
            <meshStandardMaterial color="#3a3640" roughness={0.85} flatShading />
          </mesh>
          <mesh ref={(el) => { ringRefs.current[i] = el; }} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
            <ringGeometry args={[0.9, 1.5, 24]} />
            <meshBasicMaterial color="#d83246" transparent opacity={0.6} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={`s-${i}`} ref={(el) => { surgeRefs.current[i] = el; }} visible={false}>
          <boxGeometry args={[0.5, 1.5, 9]} />
          <meshBasicMaterial color="#8a1a2b" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export default function EscapeScenery() {
  const staticGeo = useMemo(() => buildStepsStaticGeometry(), []);
  // 外圈高山崖壁与石柱群（把退路围成一条在黑色山体中盘升的峡谷道，不露天空）
  const cliffItems = useMemo(() => {
    const items = [];
    for (let i = 0; i < ROUTE.length - 1; i++) {
      const a = ROUTE[i];
      const b = ROUTE[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = -(b[1] - a[1]) / (len || 1);
      const nz = (b[0] - a[0]) / (len || 1);
      const n = Math.ceil(len / 9);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        for (const side of [-1, 1]) {
          const dist = 14 + (k % 3) * 4;
          const x = a[0] + (b[0] - a[0]) * t + nx * dist * side;
          const z = a[1] + (b[1] - a[1]) * t + nz * dist * side;
          if (Math.abs(x) > 96 || Math.abs(z) > 96) continue;
          if (edgeOver(x, z) < 8) continue;
          items.push({
            model: (k + side) % 2 === 0 ? 'c8CaveWall' : 'c8BasaltColumn',
            x, z, y: -1.5, yaw: Math.atan2(-nx * side, -nz * side),
            scale: [7.5, 8.5 + (k % 3) * 1.4, 8.5], tint: 1,
          });
        }
      }
    }
    // 外围远景玄武岩圈
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2;
      items.push({
        model: 'c8BasaltColumn', x: Math.cos(a) * 88, z: Math.sin(a) * 88, y: -2,
        yaw: a, scale: [6.5, 14, 6.5], tint: 1,
      });
    }
    return items;
  }, []);

  return (
    <group>
      <InstancedPack items={cliffItems} models={CH8_MODELS} />
      <StaticGeo geometry={staticGeo} roughness={0.68} />
      {/* 石门洞内冷光 */}
      <mesh position={[0, terrainHeight(0, -80) + 2.8, -86.5]}>
        <planeGeometry args={[5.6, 5.4]} />
        <meshBasicMaterial color="#6d869e" side={THREE.DoubleSide} fog />
      </mesh>
      {/* 门隙高处冷光缝板（在山顶上方约 54m，被黑崖夹着的冷光） */}
      <mesh position={[0, 54, -40]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6, 90]} />
        <meshBasicMaterial color="#4d6078" side={THREE.DoubleSide} fog />
      </mesh>
      <FloodAndFiends />
      <HazardPools />
    </group>
  );
}
