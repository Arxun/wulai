import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { publicUrl } from '../../../lib/publicUrl';
import { MONSTER_RIG } from './monsterGlb';

const loader = new GLTFLoader();
const cache = new Map();
const LIVE = new THREE.Color('#ffffff');
const DEAD = new THREE.Color('#8a8a8a');

function paintRig(root) {
  root.traverse((node) => {
    if (!node.isMesh && !node.isSkinnedMesh) return;
    node.frustumCulled = false;
    node.castShadow = true;
    node.receiveShadow = true;
    const src = node.material;
    const color = node.geometry?.attributes?.color;
    if (color && color.itemSize > 3) {
      // 游戏材质按 rgb 顶点色乘，四通道里的 alpha 用不上
      const rgb = new Float32Array(color.count * 3);
      for (let i = 0; i < color.count; i++) {
        rgb[i * 3] = color.getX(i);
        rgb[i * 3 + 1] = color.getY(i);
        rgb[i * 3 + 2] = color.getZ(i);
      }
      node.geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    }
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: Boolean(node.geometry?.attributes?.color),
      color: LIVE,
      roughness: src?.roughness ?? 0.94,
      metalness: 0,
      flatShading: false,
      side: THREE.DoubleSide,
    });
    node.material = mat;
  });
}

export function loadMonsterRig(kind) {
  const path = MONSTER_RIG[kind];
  if (!path) return Promise.resolve(null);
  if (!cache.has(kind)) {
    cache.set(kind, loader.loadAsync(publicUrl(path)));
  }
  return cache.get(kind);
}

export async function loadMonsterRigs(kinds) {
  const out = {};
  await Promise.all(
    [...kinds].map(async (kind) => {
      if (!MONSTER_RIG[kind]) return;
      out[kind] = await loadMonsterRig(kind);
    }),
  );
  return out;
}

export function createRigActor(gltf) {
  const root = clone(gltf.scene);
  paintRig(root);
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of gltf.animations) {
    const action = mixer.clipAction(clip);
    action.enabled = true;
    actions[clip.name] = action;
  }
  return { root, mixer, actions, clip: '', swingId: 0 };
}

export function disposeRigActor(actor) {
  if (!actor) return;
  actor.mixer.stopAllAction();
  actor.mixer.uncacheRoot(actor.root);
  actor.root.traverse((node) => {
    if (node.isMesh || node.isSkinnedMesh) node.material?.dispose();
  });
}

function fadeTo(actor, name, { once = false, restart = false } = {}) {
  const next = actor.actions[name] || actor.actions.Idle;
  if (!next) return;
  if (!restart && actor.clip === name) return;
  const prev = actor.actions[actor.clip];
  next.reset();
  next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
  next.clampWhenFinished = once;
  next.fadeIn(0.12);
  next.play();
  if (prev && prev !== next) prev.fadeOut(0.12);
  actor.clip = name;
}

export function tickRigActor(actor, m, dt) {
  if (!actor) return;
  if (m.dead) {
    fadeTo(actor, 'Idle');
  } else if (m.swing > 0) {
    fadeTo(actor, 'Attack', { once: true, restart: actor.swingId !== m.swingId });
    actor.swingId = m.swingId;
  } else if (m.moving) {
    fadeTo(actor, 'Walk');
  } else {
    fadeTo(actor, 'Idle');
  }
  actor.mixer.update(dt);
  const dead = Boolean(m.dead);
  const fade = dead ? Math.max(0.15, (m.fade || 0) / 3) : 1;
  actor.root.traverse((node) => {
    if (!node.material) return;
    node.material.color.copy(dead ? DEAD : LIVE);
    node.material.opacity = fade;
  });
}
