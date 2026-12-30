import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HERO_RIG_MODEL } from '../../../config/assets';
import { clone as cloneSkel } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { makeWeaponMesh } from '../equipment/weaponModels';
import { ZangmenRigAuraFX } from '../equipment/ZangmenSwordFX';
import { createPickupInstance, pickupSpec } from '../equipment/pickupModels';
import { publicUrl } from '../../../lib/publicUrl';
import { GameIcon } from './gameIcons';

/** 3D 预览出错时优雅回退成图标卡片，绝不让菜单白屏。 */
class PreviewBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return this.props.fallback || null;
    return this.props.children;
  }
}

function LookAt({ y = 0 }) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.lookAt(0, y, 0);
    camera.updateProjectionMatrix();
  }, [camera, y]);
  return null;
}

function SpinGroup({ children, speed = 0.75 }) {
  const ref = useRef();
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * speed;
  });
  return (
    <group ref={ref} rotation={[0, -0.45, 0]}>
      {children}
    </group>
  );
}

function makeRadialGlowTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,70,30,0.95)');
  gr.addColorStop(0.32, 'rgba(255,30,10,0.55)');
  gr.addColorStop(0.68, 'rgba(180,12,6,0.18)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 背包「血狱·葬门」专属 3D 展台氛围：背后猩红余晖光幕 + 侧逆红金勾边光（不过曝剑身黑曜与暗金） */
function ZangmenPreviewBackdrop() {
  const glowTex = useMemo(() => makeRadialGlowTexture(), []);
  const haloRef = useRef(null);
  useFrame(({ clock }) => {
    if (haloRef.current) {
      const s = 2.0 + Math.sin(clock.elapsedTime * 2.4) * 0.12;
      haloRef.current.scale.set(s, s, 1);
    }
  });
  return (
    <group>
      {glowTex ? (
        <sprite ref={haloRef} position={[0, 0.04, -0.25]} scale={[2.0, 2.0, 1]} renderOrder={-1}>
          <spriteMaterial map={glowTex} color="#ff3a14" transparent opacity={0.62} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </sprite>
      ) : null}
      <pointLight position={[0.85, 0.75, 1.2]} color="#ff2410" intensity={1.5} distance={6} decay={2} />
      <pointLight position={[-0.85, -0.45, 1.0]} color="#ffb838" intensity={1.1} distance={6} decay={2} />
    </group>
  );
}

function WeaponModelMesh({ id }) {
  const built = useMemo(() => {
    const m = makeWeaponMesh(id);
    m.geometry.computeBoundingBox();
    const box = m.geometry.boundingBox;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const s = 1.15 / maxDim;
    if (id === 'zangmen') {
      m.material.metalness = 0.4;
      m.material.roughness = 0.3;
      m.material.emissive.set('#38050c');
      m.material.emissiveIntensity = 0.55;
    }
    return { m, s, pos: [-center.x * s, -center.y * s, -center.z * s] };
  }, [id]);
  useEffect(() => () => {
    built.m.geometry?.dispose?.();
    built.m.material?.dispose?.();
  }, [built]);
  return (
    <group rotation={id === 'zangmen' ? [0.16, 0, 0.44] : [0.12, 0, 0.38]}>
      {id === 'zangmen' ? <ZangmenPreviewBackdrop /> : null}
      <primitive object={built.m} scale={built.s} position={built.pos} />
      {id === 'zangmen' ? (
        <group scale={built.s} position={built.pos}>
          <ZangmenRigAuraFX spacious />
        </group>
      ) : null}
    </group>
  );
}

function PickupGlbMesh({ id }) {
  const [inst, setInst] = useState(null);
  const spec = pickupSpec(id);
  useEffect(() => {
    let alive = true;
    setInst(null);
    createPickupInstance(id)
      .then((obj) => {
        if (alive) setInst(obj);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id]);
  if (!inst || !spec) return null;
  // createPickupInstance 脚底在 y=0、水平居中，总高为 spec.height。缩放到统一舞台高度并把中心移到原点。
  const s = 1.15 / Math.max(0.05, spec.height);
  return (
    <group scale={s} position={[0, -(spec.height * s) / 2, 0]}>
      <primitive object={inst} dispose={null} />
    </group>
  );
}

let heroPreviewGltfPromise = null;
function loadHeroPreviewGltf() {
  if (!heroPreviewGltfPromise) {
    heroPreviewGltfPromise = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(HERO_RIG_MODEL);
  }
  return heroPreviewGltfPromise;
}

function HeroModelInner() {
  const [pack, setPack] = useState(null);
  useEffect(() => {
    let alive = true;
    let activeMixer = null;
    let activeRoot = null;
    loadHeroPreviewGltf().then((gltf) => {
      if (!alive) return;
      const root = cloneSkel(gltf.scene);
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const s = 1.62 / Math.max(0.01, size.y);
      const wrap = new THREE.Group();
      wrap.add(root);
      root.scale.setScalar(s);
      root.position.y = -box.min.y * s;
      root.position.x = -(box.min.x + box.max.x) * 0.5 * s;
      root.position.z = -(box.min.z + box.max.z) * 0.5 * s;
      const mixer = new THREE.AnimationMixer(root);
      const clip = gltf.animations.find((c) => c.name === 'Idle') || gltf.animations[0];
      if (clip) mixer.clipAction(clip).play();
      activeMixer = mixer;
      activeRoot = root;
      setPack({ wrap, mixer });
    }).catch(() => {});
    return () => {
      alive = false;
      if (activeMixer) {
        activeMixer.stopAllAction();
        if (activeRoot) activeMixer.uncacheRoot(activeRoot);
      }
    };
  }, []);
  useFrame((_, dt) => {
    if (pack?.mixer) pack.mixer.update(dt);
  });
  if (!pack) return null;
  return (
    <group rotation={[0, -0.32, 0]}>
      <primitive object={pack.wrap} dispose={null} />
    </group>
  );
}

const stageLights = (
  <>
    <ambientLight intensity={1.25} />
    <directionalLight position={[3, 5, 4]} intensity={2.2} />
    <directionalLight position={[-4, 2, -3]} intensity={1.1} color="#ffe6bd" />
    <hemisphereLight args={['#f4efe6', '#3b3328', 0.9]} />
  </>
);

export function ItemModelPreview({ kind, id, iconName, color }) {
  const iconFallback = (
    <div className="paper-icon-stage" style={{ '--item-c': color || '#c8a86b' }}>
      <GameIcon name={iconName} className="paper-icon-stage__svg" />
    </div>
  );

  const canWeapon = kind === 'weapon';
  const canGlb = Boolean(pickupSpec(id));
  if (!canWeapon && !canGlb) return iconFallback;

  return (
    <div className="item-3d-stage">
      <PreviewBoundary fallback={iconFallback}>
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.12, 3.05], fov: 30 }}
          gl={{ alpha: true, antialias: true }}
          style={{ background: 'transparent', width: '100%', height: '100%' }}
        >
          <LookAt y={0} />
          {stageLights}
          <SpinGroup speed={0.75}>
            <group>{canWeapon ? <WeaponModelMesh id={id} /> : <PickupGlbMesh id={id} />}</group>
          </SpinGroup>
          {/* 展台底座柔光细环（不随模型转动，衬托环绕展示层次） */}
          <group position={[0, -0.68, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh raycast={() => null}>
              <ringGeometry args={[0.56, 0.62, 48]} />
              <meshBasicMaterial color="#d8b36a" transparent opacity={0.38} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            <mesh raycast={() => null}>
              <circleGeometry args={[0.56, 40]} />
              <meshBasicMaterial color="#d8b36a" transparent opacity={0.06} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          </group>
        </Canvas>
      </PreviewBoundary>
    </div>
  );
}

/** 左栏纸娃娃小武 Idle 预览（脚底在舞台 y=-0.8，中心落在相机平视点 y≈0.0 附近）。 */
export function CharacterPaperDoll() {
  return (
    <div className="char-paper-stage" aria-hidden="true">
      <PreviewBoundary fallback={<div className="char-paper-fallback" />}>
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.0, 3.2], fov: 30 }}
          gl={{ alpha: true, antialias: true }}
          style={{ background: 'transparent', width: '100%', height: '100%' }}
        >
          <LookAt y={0} />
          {stageLights}
          <group position={[0, -0.82, 0]}>
            <HeroModelInner />
          </group>
        </Canvas>
      </PreviewBoundary>
    </div>
  );
}
