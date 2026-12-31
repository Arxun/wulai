import { useGLTF } from '@react-three/drei';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimationMixer, LoopRepeat, MeshBasicMaterial } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { moveProgress } from '../../../lib/animation/combatMoves';
import { normalizeModel } from '../../../lib/three/normalizeModel';
import { capGltfTextures, textureMaxSizeForDevice } from '../../../lib/three/capGltfTextures';
import { publicUrl } from '../../../lib/publicUrl';
import { HERO_RIG_MODEL } from '../../../config/assets';
import { makeWeaponMesh } from '../equipment/weaponModels';
import { ZangmenRigAuraFX } from '../equipment/ZangmenSwordFX';
import { runWhenIdle } from '../lib/runWhenIdle';
import { combat, fx, world } from '../stores/combatStore';
import { vehicle } from '../vehicles/runtime';
import { makeWeaponPreviewFx } from '../../lowpoly/weaponPreviewFx';
import { attackClipPhase, gaitCycleMeters, playbackFor, weaponFxPhase } from './rigPlayback';

// 默认走 Meshopt 位级无损压缩版；?heroGlb=orig 可随时切回未压缩原模型做对比
const MODEL = HERO_RIG_MODEL;
// 离线另存的画质/减面候选副本（原 GLB 未动）：默认仍用 MODEL，仅 URL 带 ?heroGlb=opt1024 或 ?heroGlb=lod60 时切对比
const HERO_MODEL_CANDIDATES = {
  orig: publicUrl('/models/hero/xiaowu-rig.glb?v=run-shoulder-1'),
  opt1024: publicUrl('/models/hero/xiaowu-rig.opt1024.glb'),
  lod60: publicUrl('/models/hero/xiaowu-rig.lod60.glb'),
};
function resolveHeroModelUrl() {
  try {
    const key = new URLSearchParams(window.location.search).get('heroGlb');
    return HERO_MODEL_CANDIDATES[key] || MODEL;
  } catch {
    return MODEL;
  }
}
// 双手握的时候把武器绕握柄转四分之一圈，刃口朝着挥出去的方向，不是拿刀面拍人。
const EDGE_TURN = -Math.PI / 2;

function chainVisible(obj) {
  let node = obj;
  while (node) {
    if (!node.visible) return false;
    node = node.parent;
  }
  return true;
}

export default function RiggedXiaowu({ ghost = false }) {
  const modelUrl = useMemo(resolveHeroModelUrl, []);
  const gltf = useGLTF(modelUrl, false, true); // 第 3 参显式启用本地内嵌 WASM 的 MeshoptDecoder（无外部 CDN 请求）
  const getThree = useThree((state) => state.get);
  const lightKey = useId();
  const outer = useRef();
  const fx = useRef(null);
  const shown = useRef({ id: '', anchor: null, mesh: null });
  const [rigFxMesh, setRigFxMesh] = useState(null);
  const rigFxRef = useRef(null);
  const playState = useRef({ clip: '', action: null });
  const sample = useRef({ ready: false, x: 0, z: 0, phase: 0, death: 0 });
  const compact = useRef(null);
  const ghostMat = useMemo(() => (ghost ? new MeshBasicMaterial({
    color: '#ffb24a',
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  }) : null), [ghost]);

  const actor = useMemo(() => {
    // 主角原模型内嵌 4096×4096 贴图（显存近 90MB），上传前先按设备封顶（手机/微信 1024²，仅占 ~5MB 显存）
    capGltfTextures(gltf.scene, textureMaxSizeForDevice());
    const root = clone(gltf.scene);
    normalizeModel(root, 1.78);
    root.traverse((obj) => {
      if (!obj.isSkinnedMesh) return;
      obj.frustumCulled = false;
      obj.castShadow = !ghost;
      obj.receiveShadow = !ghost;
      if (ghostMat) obj.material = ghostMat;
    });
    const mixer = new AnimationMixer(root);
    // 动作按需懒绑定：Three 的 mixer.clipAction 内部按 clip.uuid + root.uuid 缓存同一实例，
    // 首次用到哪个招才绑定哪个招的轨道，避免挂载瞬间同步绑定全部 26 个动作的几千条 PropertyBinding。
    const clipsByName = Object.fromEntries(gltf.animations.map((clip) => [clip.name, clip]));
    const getAction = (name) => mixer.clipAction(clipsByName[name] || clipsByName.Idle);
    return {
      root,
      mixer,
      getAction,
      clipsByName,
      motion: root.getObjectByName('Motion'),
      carry: root.getObjectByName('RightWeaponAnchor'),
      sword: root.getObjectByName('WeaponEdge'),
    };
  }, [gltf, ghost, ghostMat]);

  // 闲时分片预建动作轨道缓存（只调 mixer.clipAction 建缓存，不 .play() 零视觉副作用）：
  // 避免每个招式第一次按的时候现场解析轨道插值器导致第一刀微顿；每片预算 4ms，多帧后台做完。
  useEffect(() => {
    let cancelled = false;
    const clips = Object.values(actor.clipsByName || {});
    // 战斗与移动常用动作优先预建，其余动作排后
    const scoreOf = (c) => {
      const n = String(c.name || '').toLowerCase();
      if (/idle/.test(n)) return 0;
      if (/attack|slash|punch|sword|heavy|skill/.test(n)) return 1;
      if (/whirl|wulai|mountain|seal|jump|roll|run|walk/.test(n)) return 2;
      return 3;
    };
    const queue = [...clips].sort((a, b) => scoreOf(a) - scoreOf(b));
    const step = async () => {
      while (!cancelled && queue.length) {
        await runWhenIdle(() => {}, { timeout: 600 });
        if (cancelled) break;
        const t0 = performance.now();
        while (queue.length && performance.now() - t0 < 4) {
          const clip = queue.shift();
          if (clip) actor.mixer.clipAction(clip);
        }
        // 每片之间让出一帧，绝不和渲染抢主线程
        await new Promise((r) => { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => r()); else setTimeout(r, 32); });
      }
    };
    void step();
    return () => { cancelled = true; };
  }, [actor]);

  useEffect(() => () => {
    actor.mixer.stopAllAction();
    actor.mixer.uncacheRoot(actor.root);
    shown.current.mesh?.geometry.dispose();
    if (!ghostMat) shown.current.mesh?.material.dispose();
    ghostMat?.dispose();
  }, [actor, ghostMat]);

  useEffect(() => {
    if (ghost) return undefined;
    let alive = true;
    compact.current = window.matchMedia('(max-width: 600px), (pointer: coarse)');
    const frame = requestAnimationFrame(() => {
      void runWhenIdle(() => {
        if (!alive) return;
        const { gl, camera, scene } = getThree();
        const effect = makeWeaponPreviewFx(lightKey);
        try {
          effect.warm(gl, camera);
        } catch (error) {
          effect.dispose();
          throw error;
        }
        scene.add(effect.root);
        fx.current = effect;
      }, { timeout: 800 }).catch((error) => console.error('[小武·武器特效]', error));
    });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      fx.current?.dispose();
      fx.current = null;
      compact.current = null;
    };
  }, [ghost, getThree, lightKey]);

  function mountWeapon(id, anchor) {
    const current = shown.current;
    if (current.id === id && current.anchor === anchor) return current.mesh;
    current.mesh?.removeFromParent();
    current.mesh?.geometry.dispose();
    if (!ghostMat) current.mesh?.material.dispose();
    current.mesh = null;
    current.id = id;
    current.anchor = anchor;
    if (!id || !anchor) return null;
    const mesh = makeWeaponMesh(id);
    if (ghostMat) {
      // 法相手里的是同一件武器的金色虚影，不投影。
      mesh.material.dispose();
      mesh.material = ghostMat;
      mesh.castShadow = false;
    }
    if (id === 'zangmen' && !ghostMat) {
      // 血狱·葬门本体金属黑曜质感与暗红刃光底色（叠加 weaponPreviewFx 的 zangmen 刀光丝）
      mesh.material.metalness = 0.4;
      mesh.material.roughness = 0.3;
      mesh.material.emissive.set('#38050c');
      mesh.material.emissiveIntensity = 0.55;
    }
    mesh.scale.setScalar(1 / actor.root.scale.x);
    if (anchor === actor.sword) mesh.position.y = .012;
    anchor.add(mesh);
    current.mesh = mesh;
    return mesh;
  }

  function play(name, mode) {
    const next = actor.getAction(name);
    const state = playState.current;
    if (state.action === next) return next;
    const previous = state.action;
    const fade = mode === 'sync' ? .06 : .14;
    if (previous) previous.fadeOut(fade);
    next.reset().setLoop(LoopRepeat, Infinity);
    if (previous) next.fadeIn(fade);
    else next.setEffectiveWeight(1);
    next.play();
    state.clip = name;
    state.action = next;
    return next;
  }

  useFrame((_, raw) => {
    const node = outer.current;
    if (!node) return;
    if (!ghost) node.visible = !vehicle.inCar;
    // 法相平时藏着，但手里的武器要先挂好：着色器预热时它得在场，不然第一次放大招才编译。
    if (ghost) mountWeapon(combat.weapon || '', actor.sword)?.rotation.set(0, EDGE_TURN, 0);
    if (!chainVisible(node)) return;
    // 主角局部顿帧期间骨骼与刀光一并定帧（dt=0 时下方步幅分母已有 1/120 保护），解冻后从原相位继续
    const dt = !ghost && !vehicle.inCar && fx.stop > 0 ? 0 : Math.min(raw, .05);
    const parent = node.parent;
    const remembered = sample.current;
    let step = 0;
    if (!ghost && parent) {
      if (remembered.ready) {
        step = Math.hypot(parent.position.x - remembered.x, parent.position.z - remembered.z);
      }
      remembered.x = parent.position.x;
      remembered.z = parent.position.z;
      remembered.ready = true;
    }
    const dead = !ghost && combat.dead;
    if (dead) remembered.death = Math.min(1, remembered.death + dt / .45);
    else remembered.death = 0;
    node.rotation.x = remembered.death * 1.15;
    node.position.y = remembered.death * -.35;

    const swinging = !ghost && (world.swing > 0 || world.heavy > 0);
    const weapon = combat.weapon || '';
    const plan = dead
      ? { clip: 'Idle', mode: 'hold', anchor: null, loops: 1, hold: 0 }
      : ghost
        ? { clip: 'SkillWulai', mode: 'sync', anchor: 'twoHand', loops: 1, hold: 0 }
        : playbackFor({
          moving: !!world.moving, pace: world.pace || 0, gait: playState.current.clip,
          air: world.air, weapon, move: world.move, swinging, cast: world.cast,
        });
    const action = play(plan.clip, plan.mode);
    const duration = action.getClip().duration;
    const gait = /Walk|Jog|Run/.test(plan.clip);
    if (plan.mode === 'loop' && gait) {
      // timeScale 0 leaves the mixer on its first frame, so the body slides
      // without a step. A positive scale lets the clip actually play.
      const gaitData = actor.root.userData.walkSpeed ? actor.root.userData : actor.root.children[0]?.userData || {};
      const authored = plan.clip.startsWith('Run') ? gaitData.runSpeed : gaitData.walkSpeed;
      const cycle = gaitCycleMeters(plan.clip, authored);
      const measured = step / Math.max(dt, 1 / 120);
      // EMA-smooth speed and playback rate so per-frame position jitter never shakes the pose.
      if (remembered.gaitClip !== plan.clip || !remembered.speedReady) {
        remembered.speedEma = Math.min(measured, 12);
        remembered.scaleEma = null;
      } else if (measured < 25) {
        remembered.speedEma += (measured - remembered.speedEma) * (1 - Math.exp(-dt / .08));
      }
      remembered.gaitClip = plan.clip;
      remembered.speedReady = true;
      action.enabled = true;
      action.paused = false;
      // Never call setEffectiveWeight(1) here: it overwrites play()'s fadeIn and pops on clip switches.
      const clipSpeed = duration > 0 ? cycle / duration : 0;
      // Low timeScale floor keeps decelerating steps from locking against the ground.
      const targetScale = clipSpeed > 0 ? Math.min(3.4, Math.max(.45, remembered.speedEma / clipSpeed)) : 1;
      if (remembered.scaleEma == null) remembered.scaleEma = targetScale;
      else remembered.scaleEma += (targetScale - remembered.scaleEma) * (1 - Math.exp(-dt / .06));
      action.timeScale = remembered.scaleEma;
    } else if (plan.mode === 'loop') {
      remembered.gaitClip = '';
      remembered.speedReady = false;
      action.timeScale = 1;
    } else {
      remembered.gaitClip = '';
      remembered.speedReady = false;
      action.timeScale = 0;
      action.setEffectiveWeight(1);
      const progress = typeof plan.progress === 'number'
        ? plan.progress
        : ghost || plan.mode === 'sync' ? moveProgress(world) : plan.hold;
      const phase = plan.mode === 'hold' ? plan.hold : attackClipPhase(world.move, progress) * plan.loops;
      action.time = (phase % 1) * duration;
    }
    actor.mixer.update(dt);
    // Gait clips rock the hips over the planted foot. Attacks must not walk
    // the mesh off the hit capsule, so only those offsets are removed.
    if (actor.motion && !/Walk|Jog|Run/.test(plan.clip)) {
      actor.motion.position.x = 0;
      actor.motion.position.z = 0;
    }
    const anchor = plan.anchor === 'carry' ? actor.carry : plan.anchor === 'twoHand' ? actor.sword : null;
    const mesh = mountWeapon(weapon, anchor);
    if (mesh) mesh.rotation.set(0, anchor === actor.sword ? EDGE_TURN : 0, 0);
    const wantRigFx = !ghost && weapon === 'zangmen' && plan.anchor ? mesh : null;
    if (rigFxRef.current !== wantRigFx) { rigFxRef.current = wantRigFx; setRigFxMesh(wantRigFx); }
    const effect = fx.current;
    if (!effect) return;
    effect.equip(plan.anchor ? weapon : '', mesh);
    if (effect.ready) {
      const whirling = !plan.cast && world.move === 'whirl' && world.swing > 0;
      if (whirling) remembered.whirl = ((remembered.whirl || 0) + dt / 0.42) % 1;
      const slash = whirling
        ? remembered.whirl
        : swinging && plan.mode === 'sync' && !plan.cast ? weaponFxPhase(world.move, moveProgress(world)) : -1;
      effect.update(dt, getThree().camera, slash, compact.current?.matches ?? false);
    }
  });

  return (
    <group ref={outer}>
      <primitive object={actor.root} />
      {rigFxMesh && !ghost ? createPortal(<ZangmenRigAuraFX />, rigFxMesh) : null}
    </group>
  );
}
