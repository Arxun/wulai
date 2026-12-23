import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { urlParam } from '../../../lib/hooks/useUrlParams';
import { MONSTER_KINDS } from './kinds';
import { createRigActor, disposeRigActor, loadMonsterRig } from './monsterRig';
import './MonsterGallery.css';

/** 第四~五程新怪物。点左侧换怪，底部切待机 / 行走 / 攻击。 */
const ROSTER = [
  { kind: 'pebble', chapter: '第四程 · 乱石坡' },
  { kind: 'ridgebeast', chapter: '第四程 · 乱石坡' },
  { kind: 'windling', chapter: '第四程 · 听风台' },
  { kind: 'stone', chapter: '第四程 · 请山台' },
  { kind: 'golem', chapter: '第四程 · 请山台' },
  { kind: 'oni', chapter: '第四程 · 请山台' },
  { kind: 'titan', chapter: '第四程 · 请山台 Boss' },
  { kind: 'wyrm', chapter: '第四程 · 请山台 Boss' },
  { kind: 'fox', chapter: '黄山步道' },
  { kind: 'crow', chapter: '黄山步道' },
  { kind: 'talisman', chapter: '第五程 · 云海夜市' },
  { kind: 'talismanElder', chapter: '第五程 · 云海夜市' },
];
const BY_KIND = Object.fromEntries(ROSTER.map((item) => [item.kind, item]));
const ACTIONS = [
  { id: 'idle', label: '待机' },
  { id: 'walk', label: '行走' },
  { id: 'attack', label: '攻击' },
];
const ACT_CLIP = { idle: 'Idle', walk: 'Walk', attack: 'Attack' };

function initialKind() {
  const want = urlParam.string('monster');
  return BY_KIND[want] ? want : 'titan';
}

function initialAct() {
  const want = urlParam.string('act');
  return ACTIONS.some((a) => a.id === want) ? want : 'idle';
}

function MonsterActor({ kind, act, auto, onBounds }) {
  const group = useRef();
  const actorRef = useRef(null);
  const clock = useRef(0);
  const spec = MONSTER_KINDS[kind];

  useEffect(() => {
    let cancelled = false;
    let actor = null;
    setReady(false);
    loadMonsterRig(kind).then((gltf) => {
      if (cancelled || !gltf || !group.current) return;
      actor = createRigActor(gltf);
      actor.root.scale.setScalar(spec.scale ?? 1);
      group.current.add(actor.root);
      actorRef.current = actor;
      clock.current = 0;
      // 宽高：给相机一个稳定一点的取景范围。必须先刷新骨架矩阵，
      // 否则蒙皮节点会拿绑定前的矩阵算出几十米的假包围盒。
      actor.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(actor.root);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const sane = Number.isFinite(size.y) && size.y > 0.15 && size.y < 24 && size.x < 30 && size.z < 30;
      onBounds?.(sane ? {
        height: Math.max(0.45, size.y),
        span: Math.max(size.x, size.z),
        centerY: center.y,
      } : {
        height: Math.max(0.8, (spec.hpY ?? 1.2) * 0.82),
        span: Math.max(1.2, (spec.radius ?? 0.5) * 2.6),
        centerY: Math.max(0.4, (spec.hpY ?? 1.2) * 0.42),
      });
      setReady(true);
    });
    return () => {
      cancelled = true;
      if (actor) {
        actor.root.parent?.remove(actor.root);
        disposeRigActor(actor);
      }
      actorRef.current = null;
    };
  }, [kind, spec.scale, onBounds]);

  const [ready, setReady] = useState(false);

  useEffect(() => {
    const actor = actorRef.current;
    if (!actor || !ready) return;
    for (const action of Object.values(actor.actions)) action.stop();
    const name = ACT_CLIP[act] || 'Idle';
    const next = actor.actions[name] || actor.actions.Idle;
    if (!next) return;
    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.setLoop(act === 'attack' ? THREE.LoopOnce : THREE.LoopRepeat, act === 'attack' ? 1 : Infinity);
    next.clampWhenFinished = act === 'attack';
    next.play();
    actor.clip = name;
    clock.current = 0;
  }, [act, ready, auto]);

  useFrame((_, dt) => {
    const actor = actorRef.current;
    if (!actor) return;
    actor.mixer.update(Math.min(dt, 0.06));
    if (act === 'attack' && auto) {
      clock.current += Math.min(dt, 0.06);
      const action = actor.actions.Attack;
      const dur = action?.getClip().duration ?? 1.2;
      if (clock.current > dur + 0.55) {
        clock.current = 0;
        action?.reset().play();
      }
    }
  });

  return <group ref={group} />;
}

function CameraRig({ bounds, controlsRef, rotate }) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (!bounds) return;
    const { height, span } = bounds;
    const target = new THREE.Vector3(0, bounds.centerY ?? height * 0.5, 0);
    const dist = Math.max(height * 1.85, span * 1.65, 1.6) + 0.65;
    camera.position.set(dist * 0.52, target.y + height * 0.26, dist * 0.86);
    camera.near = Math.max(0.02, dist * 0.02);
    camera.far = Math.max(80, dist * 20);
    camera.updateProjectionMatrix();
    if (controlsRef.current) {
      controlsRef.current.target.copy(target);
      controlsRef.current.minDistance = Math.max(0.35, dist * 0.34);
      controlsRef.current.maxDistance = Math.max(4, dist * 2.8);
      controlsRef.current.update();
    }
  }, [bounds, camera, controlsRef]);
  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={[0, 1, 0]}
      autoRotate={rotate}
      autoRotateSpeed={0.85}
      enableDamping
      dampingFactor={0.075}
      maxPolarAngle={Math.PI / 2 + 0.06}
    />
  );
}

function Stage({ kind, act, auto, rotate }) {
  const [bounds, setBounds] = useState(null);
  const controlsRef = useRef();
  const onBounds = useCallback((next) => setBounds(next), []);
  const isNight = kind.startsWith('talisman');
  const isMist = kind === 'fox' || kind === 'crow';

  return (
    <>
      <color attach="background" args={[isNight ? '#120f15' : isMist ? '#141b1d' : '#121821']} />
      <fog attach="fog" args={[isNight ? '#120f15' : isMist ? '#141b1d' : '#121821', 9, 24]} />
      <hemisphereLight args={[isNight ? '#b9a3ff' : '#dbe7ff', isNight ? '#2a1a12' : '#26231d', 0.62]} />
      <directionalLight
        position={[4.2, 6.2, 4.6]}
        intensity={2.35}
        color={isNight ? '#ffd2a4' : '#eef3ff'}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />
      <directionalLight position={[-4.5, 2.6, -2.2]} intensity={isNight ? 1.2 : 1.1} color={isNight ? '#9c7bff' : '#7faed8'} />
      <directionalLight position={[0.5, 2.4, 7]} intensity={1.25} color="#dfe8ff" />
      <pointLight position={[0, 0.5, 2.8]} intensity={isNight ? 9 : 5} distance={8} color={isNight ? '#ff9a4a' : '#9ec9ff'} />

      <Environment resolution={128} frames={1} environmentIntensity={0.55}>
        <Lightformer form="rect" intensity={2.4} color="#dfe9ff" position={[0, 5, 2]} rotation-x={Math.PI / 2} scale={[8, 5, 1]} />
        <Lightformer form="rect" intensity={1.3} color={isNight ? '#ffb06a' : '#8fc2ff'} position={[-5, 2, -3]} rotation-y={Math.PI / 2} scale={[4, 5, 1]} />
        <Lightformer form="rect" intensity={1.0} color="#a388ff" position={[5, 1.5, -3]} rotation-y={-Math.PI / 2} scale={[4, 4, 1]} />
      </Environment>

      <Suspense fallback={null}>
        <MonsterActor kind={kind} act={act} auto={auto} onBounds={onBounds} />
      </Suspense>

      {/* 展台 */}
      <group position={[0, -0.03, 0]}>
        <mesh receiveShadow>
          <cylinderGeometry args={[3.3, 3.55, 0.14, 56]} />
          <meshStandardMaterial color={isNight ? '#241a1c' : '#1d2631'} roughness={0.82} metalness={0.08} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.076, 0]}>
          <ringGeometry args={[2.25, 2.34, 64]} />
          <meshBasicMaterial color={isNight ? '#b2864a' : '#4f7fa2'} transparent opacity={0.42} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.076, 0]}>
          <ringGeometry args={[1.15, 1.19, 48]} />
          <meshBasicMaterial color={isNight ? '#8e5a33' : '#39566e'} transparent opacity={0.35} />
        </mesh>
      </group>
      <ContactShadows position={[0, 0.02, 0]} opacity={0.55} scale={7.5} blur={2.2} far={4} resolution={512} color="#03050a" />
      <CameraRig bounds={bounds} controlsRef={controlsRef} rotate={rotate} />
    </>
  );
}

export default function MonsterGallery() {
  const [kind, setKind] = useState(initialKind);
  const [act, setAct] = useState(initialAct);
  const [auto, setAuto] = useState(() => urlParam.bool('auto', false));
  const [rotate, setRotate] = useState(() => urlParam.bool('rotate', true));
  const index = useMemo(() => ROSTER.findIndex((m) => m.kind === kind), [kind]);
  const spec = MONSTER_KINDS[kind];
  const item = BY_KIND[kind];

  const move = useCallback((dir) => {
    setKind((prev) => {
      const i = ROSTER.findIndex((m) => m.kind === prev);
      return ROSTER[(i + dir + ROSTER.length) % ROSTER.length].kind;
    });
  }, []);

  useEffect(() => {
    const title = `怪物图鉴 · ${spec.name} | 武来·请山`;
    document.title = title;
    const onKey = (event) => {
      if (event.target?.closest?.('input, textarea, select, button')) return;
      if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') move(-1);
      else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') move(1);
      else if (event.key === '1') setAct('idle');
      else if (event.key === '2') setAct('walk');
      else if (event.key === '3' || event.key === ' ') {
        event.preventDefault();
        setAct('attack');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move, spec.name]);

  return (
    <div className="gallery-page">
      <div className="gallery-canvas">
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ fov: 36, near: 0.05, far: 240, position: [3.4, 2.2, 5.2] }}
          gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
        >
          <Stage kind={kind} act={act} auto={auto} rotate={rotate} />
        </Canvas>
      </div>

      <aside className="gallery-side">
        <div className="gallery-head">
          <span className="gallery-kicker">武来 · 请山</span>
          <h1>怪物图鉴</h1>
          <p>第四程 · 请山台 / 第五程 · 云海夜市 新模</p>
        </div>
        <div className="gallery-list" role="listbox" aria-label="选择怪物">
          {ROSTER.map((entry) => {
            const s = MONSTER_KINDS[entry.kind];
            const active = entry.kind === kind;
            return (
              <button
                key={entry.kind}
                role="option"
                aria-selected={active}
                className={active ? 'active' : ''}
                onClick={() => setKind(entry.kind)}
              >
                <span className="g-name">{s.name}</span>
                <span className="g-meta">{entry.chapter}{s.boss && !entry.chapter.includes('Boss') ? ' · Boss' : ''}</span>
              </button>
            );
          })}
        </div>
        <div className="gallery-foot">
          拖动旋转 · 滚轮缩放 · ← → 换怪
        </div>
      </aside>

      <div className="gallery-hud">
        <div className="gallery-current">
          <span className="g-chapter">{item?.chapter}</span>
          <strong>{spec.name}</strong>
          <span className="g-id">{kind}.glb</span>
        </div>
        <div className="gallery-actions">
          {ACTIONS.map((a) => (
            <button key={a.id} className={act === a.id ? 'active' : ''} onClick={() => setAct(a.id)}>
              {a.label}
            </button>
          ))}
          <span className="g-sep" />
          <button className={auto ? 'active' : ''} onClick={() => setAuto((v) => !v)} title="攻击动作自动重播">
            连续攻击
          </button>
          <button className={rotate ? 'active' : ''} onClick={() => setRotate((v) => !v)}>
            自动旋转
          </button>
        </div>
      </div>

      <button className="gallery-arrow left" onClick={() => move(-1)} aria-label="上一只">‹</button>
      <button className="gallery-arrow right" onClick={() => move(1)} aria-label="下一只">›</button>
      <div className="gallery-index">{String(index + 1).padStart(2, '0')} / {String(ROSTER.length).padStart(2, '0')}</div>
    </div>
  );
}
