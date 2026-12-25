import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkel } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { makeWeaponMesh } from '../equipment/weaponModels';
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

function WeaponModelMesh({ id }) {
  const built = useMemo(() => {
    const m = makeWeaponMesh(id);
    m.geometry.computeBoundingBox();
    const box = m.geometry.boundingBox;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const s = 1.15 / maxDim;
    return { m, s, pos: [-center.x * s, -center.y * s, -center.z * s] };
  }, [id]);
  return (
    <group rotation={[0.12, 0, 0.38]}>
      <primitive object={built.m} scale={built.s} position={built.pos} />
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

function HeroModelInner() {
  const [pack, setPack] = useState(null);
  useEffect(() => {
    let alive = true;
    const loader = new GLTFLoader();
    loader.load(publicUrl('/models/hero/xiaowu-rig.glb?v=run-shoulder-1'), (gltf) => {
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
      setPack({ wrap, mixer });
    });
    return () => {
      alive = false;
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
          camera={{ position: [0, 0.2, 2.65], fov: 30 }}
          gl={{ alpha: true, antialias: true }}
          style={{ background: 'transparent', width: '100%', height: '100%' }}
        >
          <LookAt y={0} />
          {stageLights}
          <SpinGroup>
            <group>{canWeapon ? <WeaponModelMesh id={id} /> : <PickupGlbMesh id={id} />}</group>
          </SpinGroup>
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
