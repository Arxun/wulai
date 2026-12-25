import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../../../lib/publicUrl';
import { chapter, returnFromEdge } from '../../story/chapter1';
import Meadow from '../kit/Meadow';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { MEADOW_PALETTE, getMeadow } from './dress';
import { SEALS, terrainHeight } from './heightfield';
import { EDGE_NORTH_PERMA_BOXES } from '../bujian/gatePlan';
import { BAMBOO, GATE_ROCKS, HERO_PINES, HERO_ROCKS } from './layout';

const BACK = gateOf('bujian-edge', 'bujian');
const SEAL_URL = publicUrl('/models/bujian-edge/seal.glb');
const PINE_URL = publicUrl('/models/bujian-edge/pine.glb?v=14');
const ROCK_URL = publicUrl('/models/bujian-edge/rock.glb?v=16');
const GROUND_URL = publicUrl('/models/bujian-edge/ground.glb');
const BAMBOO_URL = publicUrl('/models/bujian-edge/bamboo.glb?v=16');
useGLTF.preload(SEAL_URL, false);
useGLTF.preload(PINE_URL, false);
useGLTF.preload(ROCK_URL, false);
useGLTF.preload(GROUND_URL, false);
useGLTF.preload(BAMBOO_URL, false);

const pineTime = { value: 0 };

function swayPine(root) {
  root.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const painted = node.geometry?.getAttribute('color_1');
    if (painted) node.geometry.setAttribute('color', painted);
    node.castShadow = true;
    node.receiveShadow = true;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      mat.vertexColors = true;
      mat.metalness = 0;
      mat.roughness = 1;
      if (mat.userData.pineWind) continue;
      mat.userData.pineWind = true;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = pineTime;
        shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float pineBend = position.y * position.y * 0.004;
          float pineGust = sin(uTime * 1.15 + position.x * 0.2) ;
          transformed.x += pineGust * pineBend;
          transformed.z += pineGust * pineBend * 0.45;`,
        );
      };
      mat.customProgramCacheKey = () => 'wulai-edge-pine';
    }
  });
}

function stillModel(root) {
  root.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const painted = node.geometry?.getAttribute('color_1');
    if (painted) node.geometry.setAttribute('color', painted);
    node.castShadow = true;
    node.receiveShadow = true;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      mat.vertexColors = true;
      mat.metalness = 0;
      mat.roughness = 1;
    }
  });
}

function Placed({ url, spots, wind = false }) {
  const gltf = useGLTF(url, false);
  const models = useMemo(
    () =>
      spots.map(() => {
        const root = gltf.scene.clone(true);
        if (wind) swayPine(root);
        else stillModel(root);
        return root;
      }),
    [gltf, spots, wind],
  );
  return models.map((model, i) => {
    const spot = spots[i];
    const y = terrainHeight(spot.x, spot.z);
    return (
      <primitive
        key={`${spot.x},${spot.z}`}
        object={model}
        position={[spot.x, y, spot.z]}
        rotation={[0, spot.yaw || 0, 0]}
        scale={spot.s || 1}
      />
    );
  });
}

function SculptedGround() {
  const gltf = useGLTF(GROUND_URL, false);
  const model = useMemo(() => {
    const root = gltf.scene.clone(true);
    stillModel(root);
    return root;
  }, [gltf]);
  return <primitive object={model} />;
}

function ConceptPieces() {
  useFrame((_, dt) => {
    pineTime.value += Math.min(dt, 0.05);
  });
  return (
    <Suspense fallback={null}>
      <SculptedGround />
      <Placed url={PINE_URL} spots={HERO_PINES} wind />
      <Placed url={ROCK_URL} spots={HERO_ROCKS} />
      <Placed url={ROCK_URL} spots={GATE_ROCKS} />
      <Placed url={BAMBOO_URL} spots={BAMBOO} wind />
    </Suspense>
  );
}

function paintSeal(root, broken) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const src = Array.isArray(node.material) ? node.material : [node.material];
    const mats = src.map((mat) => {
      if (!mat) return mat;
      const next = mat.clone();
      next.metalness = 0;
      next.roughness = 1;
      if (broken && next.color) next.color.multiplyScalar(0.42);
      return next;
    });
    node.material = Array.isArray(node.material) ? mats : mats[0];
  });
}

function SealMesh({ seal, broken, breaking, onBreakDone }) {
  const gltf = useGLTF(SEAL_URL, false);
  const intact = useMemo(() => {
    const root = gltf.scene.clone(true);
    paintSeal(root, false);
    return root;
  }, [gltf]);
  const shards = useMemo(
    () =>
      [-1, 1, 0].map((_, i) => {
        const root = gltf.scene.clone(true);
        paintSeal(root, true);
        root.position.set(i === 0 ? -0.34 : i === 1 ? 0.32 : 0.04, -0.16, (i - 1) * 0.14);
        root.rotation.set(0.85 + i * 0.2, i * 0.7, i === 0 ? -0.55 : 0.48);
        root.scale.setScalar(0.74);
        root.visible = false;
        return root;
      }),
    [gltf],
  );
  const group = useRef();
  const crack = useRef();
  const intactRef = useRef();
  const shardRefs = useRef([]);
  const age = useRef(0);
  const done = useRef(false);
  const y = terrainHeight(seal.x, seal.z);
  const yaw = Math.atan2(-seal.x, -seal.z);

  useLayoutEffect(() => {
    intact.visible = !broken;
    shards.forEach((shard) => {
      shard.visible = broken && !breaking;
    });
  }, [intact, shards, broken, breaking]);

  useFrame((_, dt) => {
    if (intactRef.current) intactRef.current.visible = !broken || (breaking && age.current < 0.2);
    shards.forEach((shard, i) => {
      const node = shardRefs.current[i];
      if (!node) return;
      node.visible = broken;
      if (!breaking) {
        node.position.set(i === 0 ? -0.34 : i === 1 ? 0.32 : 0.04, -0.16, (i - 1) * 0.14);
        node.rotation.set(0.85 + i * 0.2, i * 0.7, i === 0 ? -0.55 : 0.48);
        node.scale.setScalar(0.74);
      }
    });
    if (!breaking || done.current) return;
    age.current += dt;
    const t = Math.min(1, age.current / 0.92);
    const shake = t < 0.22 ? Math.sin(age.current * 48) * 0.035 : 0;
    if (group.current) group.current.position.x = seal.x + shake;
    if (crack.current) {
      const flash = t < 0.28 ? t / 0.28 : Math.max(0, 1 - (t - 0.28) / 0.4);
      crack.current.scale.setScalar(0.4 + t * 1.6);
      crack.current.material.opacity = flash * 0.7;
    }
    shards.forEach((shard, i) => {
      const node = shardRefs.current[i];
      if (!node) return;
      const side = i === 0 ? -1 : i === 1 ? 1 : 0.15;
      const fall = Math.max(0, t - 0.18) / 0.82;
      node.visible = t >= 0.18;
      node.position.set(side * fall * 0.38, 0.08 - fall * 0.22, (i - 1) * fall * 0.16);
      node.rotation.set(fall * (0.7 + i * 0.25), side * fall * 0.8, side * fall * 0.55);
      node.scale.setScalar(0.92 - fall * 0.18);
    });
    if (t >= 1) {
      done.current = true;
      onBreakDone?.();
    }
  });

  return (
    <group ref={group} position={[seal.x, y, seal.z]} rotation={[0, yaw, 0]}>
      <primitive ref={intactRef} object={intact} />
      {shards.map((shard, i) => (
        <primitive
          key={i}
          ref={(el) => {
            shardRefs.current[i] = el;
          }}
          object={shard}
        />
      ))}
      {breaking ? (
        <mesh ref={crack} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.28, 0.46, 20]} />
          <meshBasicMaterial color="#ffe6a8" transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
        </mesh>
      ) : null}
    </group>
  );
}

function SealMarks() {
  const [brokenCount, setBrokenCount] = useState(() => chapter.seals);
  const [breaking, setBreaking] = useState(-1);
  useFrame(() => {
    const next = chapter.seals;
    if (next > brokenCount && breaking < 0) setBreaking(brokenCount);
    if (next !== brokenCount && breaking < 0) setBrokenCount(next);
  });
  return (
    <Suspense fallback={null}>
      {SEALS.map((seal, i) => (
        <SealMesh
          key={seal.id}
          seal={seal}
          broken={brokenCount > i || breaking === i}
          breaking={breaking === i}
          onBreakDone={() => {
            setBrokenCount(chapter.seals);
            setBreaking(-1);
          }}
        />
      ))}
    </Suspense>
  );
}

/** 村外北端尽头：可见落石塌方与竹篱封住去路（与 EDGE_NORTH_PERMA_BOXES 碰撞对齐），提醒从南口回村。 */
function NorthClosedEnd() {
  return (
    <group>
      {EDGE_NORTH_PERMA_BOXES.map((b, i) => (
        <group key={i}>
          {[-0.36, 0, 0.36].map((f, k) => {
            const x = b.x + f * (b.hw * 2);
            return (
              <mesh key={k} position={[x, terrainHeight(x, b.z) + 0.45, b.z]} rotation={[i * 0.2, x * 0.7, 0]} castShadow receiveShadow>
                <dodecahedronGeometry args={[0.85 + (k % 2) * 0.25, 0]} />
                <meshStandardMaterial color={k % 2 ? '#5b5a54' : '#6d6a62'} roughness={0.95} flatShading />
              </mesh>
            );
          })}
          <mesh position={[b.x, terrainHeight(b.x, b.z) + 0.75, b.z - 0.25]} castShadow>
            <boxGeometry args={[b.hw * 1.8, 0.12, 0.12]} />
            <meshStandardMaterial color="#5c4630" roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** 三符拆完后铺在回南门路上的金色引路光点：玩家不用记地图也知道顺着光往南回不见村（贴地纯视觉无碰撞）。 */
function ReturnGuideLights() {
  const ref = useRef();
  const count = 14;
  const showRef = useRef(chapter.seals >= 3 && chapter.beat === 'rite');
  useFrame((state) => {
    const show = chapter.seals >= 3 && chapter.beat === 'rite';
    showRef.current = show;
    const mesh = ref.current;
    if (!mesh) return;
    mesh.visible = show;
    if (!show) return;
    const t = state.clock.elapsedTime;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const z = -8 + i * 3.1;
      const x = Math.sin(z * 0.18) * 0.35;
      const pulse = 0.8 + Math.sin(t * 3.5 - i * 0.6) * 0.22;
      p.set(x, terrainHeight(x, z) + 0.08 + Math.sin(t * 2.5 - i) * 0.03, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * 1.2 + i);
      s.set(pulse, pulse, pulse);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <octahedronGeometry args={[0.17, 0]} />
      <meshBasicMaterial color="#ffd36b" transparent opacity={0.88} toneMapped={false} />
    </instancedMesh>
  );
}

export default function EdgeScene() {
  return (
    <group>
      <Meadow points={getMeadow()} palette={MEADOW_PALETTE} />
      <SealMarks />
      <ConceptPieces />
      <MapGate {...BACK} onEnter={returnFromEdge} />
      <NorthClosedEnd />
      <ReturnGuideLights />
    </group>
  );
}
