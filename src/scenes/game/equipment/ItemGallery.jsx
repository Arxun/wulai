import { Canvas, useFrame, useThree as useThreeReal } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { urlParam } from '../../../lib/hooks/useUrlParams';
import { POTIONS, POTION_ORDER } from '../stores/combatStore';
import { ACCESSORIES, ACCESSORY_ORDER, ARMORS, ARMOR_ORDER, BUFF_ITEMS, BUFF_ORDER } from '../stores/itemDefs';
import { createPickupInstance, pickupSpec } from './pickupModels';
import '../monsters/MonsterGallery.css';

const GROUPS = [
  { id: 'potion', label: '恢复药', ids: POTION_ORDER, table: POTIONS },
  { id: 'buff', label: '临时药', ids: BUFF_ORDER, table: BUFF_ITEMS },
  { id: 'accessory', label: '饰品', ids: ACCESSORY_ORDER, table: ACCESSORIES },
  { id: 'armor', label: '衣甲掉落', ids: ARMOR_ORDER, table: ARMORS },
];
const ROSTER = GROUPS.flatMap((g) => g.ids.map((id) => ({ id, group: g.label, table: g.table })));
const BY_ID = Object.fromEntries(ROSTER.map((r) => [r.id, r]));

function initialItem() {
  const want = urlParam.string('item');
  return BY_ID[want] ? want : 'hp';
}

function PickupActor({ id, onBounds }) {
  const host = useRef();
  const spin = useRef();
  useEffect(() => {
    let alive = true;
    let node = null;
    createPickupInstance(id).then((model) => {
      if (!alive || !model || !host.current) return;
      node = model;
      host.current.add(node);
      host.current.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(host.current);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      onBounds?.({
        height: Math.max(0.12, size.y),
        span: Math.max(size.x, size.z),
        centerY: Math.max(0.05, center.y),
      });
    });
    return () => {
      alive = false;
      if (node) node.parent?.remove(node);
    };
  }, [id, onBounds]);
  useFrame(({ clock }, dt) => {
    if (!spin.current) return;
    spin.current.rotation.y += Math.min(dt, 0.05) * 0.55;
  });
  return (
    <group ref={host}>
      <group ref={spin} />
    </group>
  );
}

function LookRig({ bounds, controlsRef }) {
  const camera = useThreeReal((s) => s.camera);
  useEffect(() => {
    if (!bounds) return;
    const { height, span } = bounds;
    const target = new THREE.Vector3(0, bounds.centerY, 0);
    const dist = Math.max(height * 3.6, span * 3.2, 0.82) + 0.38;
    camera.position.set(dist * 0.42, target.y + height * 0.32, dist * 0.9);
    camera.near = 0.02;
    camera.far = 40;
    camera.updateProjectionMatrix();
    if (controlsRef.current) {
      controlsRef.current.target.copy(target);
      controlsRef.current.minDistance = Math.max(0.28, dist * 0.45);
      controlsRef.current.maxDistance = Math.max(2.2, dist * 3.4);
      controlsRef.current.update();
    }
  }, [bounds, camera, controlsRef]);
  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={[0, 0.15, 0]}
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={Math.PI / 2 + 0.08}
    />
  );
}

function Stage({ item }) {
  const [bounds, setBounds] = useState(null);
  const controlsRef = useRef();
  const onBounds = useCallback((next) => setBounds(next), []);
  const meta = BY_ID[item];
  const color = meta?.table?.[item]?.color || '#c99a45';
  return (
    <>
      <color attach="background" args={['#11151c']} />
      <fog attach="fog" args={['#11151c', 5, 16]} />
      <hemisphereLight args={['#e7efff', '#2a241f', 0.75]} />
      <directionalLight
        position={[2.2, 3.4, 2.8]}
        intensity={2.5}
        color="#fff2dc"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-1.5}
        shadow-camera-right={1.5}
        shadow-camera-top={1.5}
        shadow-camera-bottom={-1.5}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-2.2, 1.6, -1.6]} intensity={1.15} color="#83aee8" />
      <pointLight position={[0, 0.4, 1.4]} intensity={2.2} distance={4} color={color} />
      <Environment resolution={128} frames={1} environmentIntensity={0.55}>
        <Lightformer form="rect" intensity={2.2} color="#eef4ff" position={[0, 3, 1]} rotation-x={Math.PI / 2} scale={[5, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#ffcf9a" position={[-3, 1.5, -2]} rotation-y={Math.PI / 2} scale={[3, 3, 1]} />
      </Environment>
      <Suspense fallback={null}>
        <PickupActor id={item} onBounds={onBounds} />
      </Suspense>
      <group position={[0, -0.012, 0]}>
        <mesh receiveShadow>
          <cylinderGeometry args={[0.86, 0.94, 0.08, 44]} />
          <meshStandardMaterial color="#1c242f" roughness={0.82} metalness={0.08} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.044, 0]}>
          <ringGeometry args={[0.52, 0.55, 48]} />
          <meshBasicMaterial color={color} transparent opacity={0.45} />
        </mesh>
      </group>
      <ContactShadows position={[0, 0.032, 0]} opacity={0.58} scale={2.4} blur={2.1} far={1.4} resolution={384} color="#03050a" />
      <LookRig bounds={bounds} controlsRef={controlsRef} />
    </>
  );
}

export default function ItemGallery() {
  const [item, setItem] = useState(initialItem);
  const listRef = useRef();
  const meta = BY_ID[item];
  const def = meta?.table?.[item];
  const index = useMemo(() => ROSTER.findIndex((r) => r.id === item), [item]);

  useEffect(() => {
    const active = listRef.current?.querySelector('button.active');
    active?.scrollIntoView({ block: 'nearest' });
  }, [item]);

  const move = useCallback((dir) => {
    setItem((prev) => {
      const i = ROSTER.findIndex((r) => r.id === prev);
      return ROSTER[(i + dir + ROSTER.length) % ROSTER.length].id;
    });
  }, []);

  useEffect(() => {
    document.title = `道具图鉴 · ${def?.name || item} | 武来·请山`;
    const onKey = (e) => {
      if (e.target?.closest?.('input, textarea, select, button')) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') move(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') move(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move, def?.name, item]);

  const spec = pickupSpec(item);
  return (
    <div className="gallery-page item-gallery">
      <div className="gallery-canvas">
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ fov: 34, near: 0.04, far: 50, position: [1.2, 0.6, 2.2] }}
          gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
        >
          <Stage item={item} />
        </Canvas>
      </div>

      <aside className="gallery-side">
        <div className="gallery-head">
          <span className="gallery-kicker">武来 · 请山</span>
          <h1>道具图鉴</h1>
          <p>地上可拾取的药品 · 增益药 · 饰品 · 衣甲</p>
        </div>
        <div ref={listRef} className="gallery-list" role="listbox" aria-label="选择道具">
          {ROSTER.map((entry) => {
            const d = entry.table[entry.id];
            const active = entry.id === item;
            return (
              <button
                key={entry.id}
                role="option"
                aria-selected={active}
                className={active ? 'active' : ''}
                onClick={() => setItem(entry.id)}
              >
                <span className="g-name">{d.name}</span>
                <span className="g-meta">{entry.group} · {entry.id}</span>
              </button>
            );
          })}
        </div>
        <div className="gallery-foot">拖动旋转 · 滚轮缩放 · ← → 换道具</div>
      </aside>

      <div className="gallery-hud item-hud">
        <div className="gallery-current">
          <span className="g-chapter">{meta?.group} · 地面拾取</span>
          <strong>{def?.name}</strong>
          <span className="g-id">{spec?.file}.glb</span>
        </div>
        <p className="item-desc">{def?.desc || def?.hint || ''}</p>
      </div>

      <button className="gallery-arrow left" onClick={() => move(-1)} aria-label="上一个道具">‹</button>
      <button className="gallery-arrow right" onClick={() => move(1)} aria-label="下一个道具">›</button>
      <div className="gallery-index">{String(index + 1).padStart(2, '0')} / {String(ROSTER.length).padStart(2, '0')}</div>
    </div>
  );
}
