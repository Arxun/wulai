import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { HERO_RIG_MODEL } from '../../../config/assets';
import { clone as cloneSkel } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { makeWeaponMesh } from '../equipment/weaponModels';
import { ZangmenRigAuraFX } from '../equipment/ZangmenSwordFX';
import { createPickupInstance, pickupSpec } from '../equipment/pickupModels';
import { publicUrl } from '../../../lib/publicUrl';
import { avatarThumb } from '../story/thumbAssetUrls';
import { preferFlat2DPreview } from '../../../lib/three/capGltfTextures';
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

function HeroModelInner({ onReady }) {
  // 与主场景 RiggedXiaowu 完全相同的 useGLTF 参数：命中同一个 suspend-react / drei 缓存。
  // 主场景模型已下载过时这里同步命中内存，零网络重复下载；同时报告就绪以隐去 2D 兜底立绘。
  const gltf = useGLTF(HERO_RIG_MODEL, false, true);
  const pack = useMemo(() => {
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
    return { wrap, mixer };
  }, [gltf]);

  useEffect(() => {
    onReady?.();
    return () => {
      pack.mixer.stopAllAction();
      pack.mixer.uncacheRoot(pack.wrap);
    };
  }, [pack, onReady]);

  useFrame((_, dt) => {
    pack.mixer.update(dt);
  });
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
  const [glLost, setGlLost] = useState(false);
  const lightCtx = preferFlat2DPreview();
  const iconFallback = (
    <div className="paper-icon-stage" style={{ '--item-c': color || '#c8a86b' }}>
      <GameIcon name={iconName} className="paper-icon-stage__svg" />
    </div>
  );

  const canWeapon = kind === 'weapon';
  const canGlb = Boolean(pickupSpec(id));
  if (!canWeapon && !canGlb || glLost) return iconFallback;

  return (
    <div className="item-3d-stage">
      <PreviewBoundary fallback={iconFallback}>
        <Canvas
          dpr={lightCtx ? 1 : [1, 1.5]}
          camera={{ position: [0, 0.12, 3.05], fov: 30 }}
          gl={{ alpha: true, antialias: !lightCtx, powerPreference: lightCtx ? 'low-power' : 'default' }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault?.(); setGlLost(true); }, { once: true });
          }}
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

/** 左栏纸娃娃小武预览：手机/微信直接用轻量透明立绘卡（不新开 WebGL 上下文）；PC 用共享缓存的 3D 模型（加载前同样立绘兜底）。 */
export function CharacterPaperDoll() {
  const flat2d = useMemo(() => preferFlat2DPreview(), []);
  const [ready, setReady] = useState(false);
  const [srcIdx, setSrcIdx] = useState(0);
  const standSrcs = [
    publicUrl('/portrait-stands/xiaowu/stand.webp'),
    publicUrl('/portraits/xiaowu/stand.png'),
    avatarThumb(publicUrl('/portraits/xiaowu/stand.jpg')),
  ];
  const src = standSrcs[Math.min(srcIdx, standSrcs.length - 1)];
  const standImg = (
    <img
      className="char-paper-stand-instant"
      src={src}
      alt=""
      style={{ opacity: !flat2d && ready ? 0 : 1, height: flat2d ? '100%' : '94%' }}
      onError={() => setSrcIdx((i) => Math.min(i + 1, standSrcs.length - 1))}
    />
  );
  if (flat2d) {
    return (
      <div className="char-paper-stage is-flat-2d" aria-hidden="true">
        {standImg}
      </div>
    );
  }
  return (
    <div className="char-paper-stage" aria-hidden="true">
      {standImg}
      <PreviewBoundary fallback={null}>
        <Canvas
          dpr={[1, 1.25]}
          camera={{ position: [0, 0.0, 3.2], fov: 30 }}
          gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
          style={{ background: 'transparent', width: '100%', height: '100%', position: 'relative', zIndex: 1 }}
        >
          <LookAt y={0} />
          {stageLights}
          <group position={[0, -0.82, 0]}>
            <Suspense fallback={null}>
              <HeroModelInner onReady={() => setReady(true)} />
            </Suspense>
          </group>
        </Canvas>
      </PreviewBoundary>
    </div>
  );
}
