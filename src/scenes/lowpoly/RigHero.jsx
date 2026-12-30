import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react';
import { AnimationMixer, LoopOnce, LoopRepeat, MathUtils } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { resolveRigWeapon, rigWeaponSlot } from '../../config/rigPreviewWeapons';
import { normalizeModel } from '../../lib/three/normalizeModel';
import { HERO_RIG_MODEL } from '../../config/assets';
import { publicUrl } from '../../lib/publicUrl';
import { makeWeaponMesh } from '../game/equipment/weaponModels';
import { runWhenIdle } from '../game/lib/runWhenIdle';
import { makePreviewSword } from './previewSword';
import { groundHeight } from './Terrain';
import { makeWeaponPreviewFx } from './weaponPreviewFx';

const MODEL = HERO_RIG_MODEL;
const START_Y = groundHeight(0, 0);
const MOVEMENT = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space',
]);
const CLIPS = {
  idle: 'Idle', walk: 'Walk', jog: 'Jog', run: 'Run', jump: 'Jump', look: 'Look', hands: 'Hands',
  straight: 'Straight', hook: 'Hook', kick: 'FrontKick', seal: 'SealCast', mountain: 'MountainCast',
  swordhold: 'SwordHold', swordslash: 'SwordSlash', runarmed: 'RunArmed',
};

// Only mounted in the low-poly display scene, never by the story player.
export default function RigHero({ action = 'idle', weapon = '' }) {
  const gltf = useGLTF(MODEL, false);
  const canvas = useThree((state) => state.gl.domElement);
  const actor = useMemo(() => {
    const root = clone(gltf.scene);
    normalizeModel(root, 1.78);
    const swordAnchor = root.getObjectByName('WeaponEdge');
    const carryAnchor = root.getObjectByName('RightWeaponAnchor');
    const skeletons = new Set();
    root.traverse((obj) => {
      if (!obj.isSkinnedMesh) return;
      obj.castShadow = true;
      // Avoid computing a CPU bounding sphere across 186k skinned vertices.
      obj.frustumCulled = false;
      skeletons.add(obj.skeleton);
    });
    const mixer = new AnimationMixer(root);
    const actions = Object.fromEntries(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
    const { walkSpeed = .5, jogSpeed = 1.4 } = root.getObjectByName('world')?.userData ?? {};
    return { root, mixer, actions, skeletons, walkSpeed, jogSpeed, swordAnchor, carryAnchor };
  }, [gltf]);
  const group = useRef();
  const keys = useRef(new Set());
  const state = useRef({ current: null, requestJump: false, airborne: false });
  const equipped = useRef(null);
  const effects = useRef(null);
  const compactFx = useRef(null);
  const lightKey = useId();
  const three = useThree((state) => state.get);

  const slot = actor.actions[CLIPS[action]] ? rigWeaponSlot(action) : null;
  const weaponId = resolveRigWeapon(weapon);

  useLayoutEffect(() => {
    if (!slot) return;
    const anchor = slot === 'carry' ? actor.carryAnchor : actor.swordAnchor;
    if (!anchor) return;
    const practice = slot === 'twoHand' && !weaponId;
    const prop = practice ? makePreviewSword() : makeWeaponMesh(weaponId || 'wood');
    prop.visible = true;
    if (!practice) {
      // The slot and wrists use unnormalized GLB units; weapon meshes use meters.
      prop.scale.setScalar(1 / actor.root.scale.x);
      if (slot === 'twoHand') prop.position.y = .012;
    }
    anchor.add(prop);
    equipped.current = prop;
    return () => {
      equipped.current = null;
      effects.current?.equip('', null);
      prop.removeFromParent();
      prop.geometry.dispose();
      prop.material.dispose();
    };
  }, [actor, slot, weaponId]);

  useEffect(() => {
    let active = true;
    compactFx.current = window.matchMedia('(max-width: 600px), (pointer: coarse)');
    // Let the character draw first; the shared effect programs are prepared in idle.
    const firstFrame = requestAnimationFrame(() => {
      void runWhenIdle(() => {
        if (!active) return;
        const { gl, camera, scene } = three();
        const controller = makeWeaponPreviewFx(lightKey);
        try {
          controller.warm(gl, camera);
        } catch (error) {
          controller.dispose();
          throw error;
        }
        scene.add(controller.root);
        effects.current = controller;
      }, { timeout: 500 }).catch((error) => console.error('[小武·武器预览特效]', error));
    });
    return () => {
      active = false;
      cancelAnimationFrame(firstFrame);
      effects.current?.dispose();
      effects.current = null;
      compactFx.current = null;
    };
  }, [lightKey, three]);

  function play(name, oneShot = false, fade = .13) {
    // A cached copy of the GLB can predate newer preview actions.
    const next = actor.actions[name] ?? actor.actions.Idle;
    const current = state.current.current;
    if (next === current && (!oneShot || next.isRunning())) return;
    if (current && current !== next) {
      if (fade > 0) current.fadeOut(fade);
      else current.stop();
    }
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1);
    next.setLoop(oneShot ? LoopOnce : LoopRepeat, oneShot ? 1 : Infinity);
    next.clampWhenFinished = oneShot;
    if (current && current !== next && fade > 0) next.fadeIn(fade);
    next.play();
    state.current.current = next;
  }

  useEffect(() => {
    const previousFocus = document.activeElement;
    const oldTabIndex = canvas.getAttribute('tabindex');
    const oldLabel = canvas.getAttribute('aria-label');
    const clear = () => {
      keys.current.clear();
      state.current.requestJump = false;
    };
    const finish = ({ action: finished }) => {
      if (finished === actor.actions.Jump) state.current.airborne = false;
    };
    actor.mixer.addEventListener('finished', finish);
    const keyDown = (event) => {
      if (!MOVEMENT.has(event.code) || event.altKey || event.ctrlKey || event.metaKey ||
          event.target?.closest?.('input, textarea, select, [contenteditable], button, a')) return;
      event.preventDefault();
      if (event.code === 'Space') {
        if (!event.repeat) state.current.requestJump = true;
      } else {
        keys.current.add(event.code);
      }
    };
    const keyUp = (event) => keys.current.delete(event.code);
    if (action === 'control') {
      canvas.tabIndex = -1;
      canvas.setAttribute('aria-label', '小武动作预览键盘控制');
      canvas.focus({ preventScroll: true });
      window.addEventListener('keydown', keyDown);
      window.addEventListener('keyup', keyUp);
      window.addEventListener('blur', clear);
      document.addEventListener('visibilitychange', clear);
    }
    return () => {
      clear();
      state.current.airborne = false;
      state.current.current = null;
      actor.mixer.stopAllAction();
      actor.mixer.removeEventListener('finished', finish);
      if (action === 'control') {
        if (document.activeElement === canvas && previousFocus instanceof HTMLElement && previousFocus.isConnected) {
          previousFocus.focus({ preventScroll: true });
        }
        if (oldTabIndex === null) canvas.removeAttribute('tabindex');
        else canvas.setAttribute('tabindex', oldTabIndex);
        if (oldLabel === null) canvas.removeAttribute('aria-label');
        else canvas.setAttribute('aria-label', oldLabel);
        window.removeEventListener('keydown', keyDown);
        window.removeEventListener('keyup', keyUp);
        window.removeEventListener('blur', clear);
        document.removeEventListener('visibilitychange', clear);
      }
    };
  }, [actor, action, canvas]);

  useEffect(() => () => {
    actor.mixer.uncacheRoot(actor.root);
    for (const skeleton of actor.skeletons) skeleton.dispose();
  }, [actor]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, .05);
    const ref = group.current;
    if (!ref) return;
    const s = state.current;
    if (action !== 'control') {
      ref.position.set(0, START_Y, 0);
      ref.rotation.y = 0;
      play(CLIPS[action] ?? 'Idle');
    } else {
      const down = keys.current;
      const x = Number(down.has('KeyD') || down.has('ArrowRight')) - Number(down.has('KeyA') || down.has('ArrowLeft'));
      const z = Number(down.has('KeyS') || down.has('ArrowDown')) - Number(down.has('KeyW') || down.has('ArrowUp'));
      const jog = down.has('ShiftLeft') || down.has('ShiftRight');
      const move = x !== 0 || z !== 0;
      if (s.requestJump && !s.airborne) {
        s.airborne = true;
        play('Jump', true, .08);
      }
      s.requestJump = false;
      let stepped = false;
      if (move) {
        const heading = Math.atan2(x, z);
        const dYaw = Math.atan2(Math.sin(heading - ref.rotation.y), Math.cos(heading - ref.rotation.y));
        ref.rotation.y += MathUtils.clamp(dYaw, -dt * 13, dt * 13);
        const velocity = jog ? actor.jogSpeed : actor.walkSpeed;
        const d = velocity * dt / Math.hypot(x, z);
        const px = MathUtils.clamp(ref.position.x + d * x, -.85, .85);
        const pz = MathUtils.clamp(ref.position.z + d * z, -.35, 1.05);
        stepped = px !== ref.position.x || pz !== ref.position.z;
        ref.position.set(px, groundHeight(px, pz), pz);
      }
      if (!s.airborne) play(stepped ? (jog ? 'Jog' : 'Walk') : 'Idle');
    }
    actor.mixer.update(dt);
    const fx = effects.current;
    if (fx) {
      fx.equip(weaponId, equipped.current);
      if (fx.ready) {
        const slash = actor.actions.SwordSlash;
        const phase = action === 'swordslash' && slash ? slash.time / slash.getClip().duration : -1;
        fx.update(dt, camera, phase, compactFx.current?.matches ?? false);
      }
    }
  });

  return <group ref={group} position-y={START_Y}><primitive object={actor.root} /></group>;
}
