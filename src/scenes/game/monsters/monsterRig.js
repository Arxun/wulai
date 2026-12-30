import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { publicUrl } from '../../../lib/publicUrl';
import { MONSTER_RIG } from './monsterGlb';
import { capGltfTextures, textureMaxSizeForDevice } from '../../../lib/three/capGltfTextures';

// 怪物 GLB 已做位级无损 Meshopt 压缩（部分 PNG 贴图做无损 WebP）：统一挂载内嵌 WASM 的 MeshoptDecoder
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
const LIVE = new THREE.Color('#ffffff');
const DEAD = new THREE.Color('#8a8a8a');
const BLACK = new THREE.Color('#000000');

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
    const hasColor = Boolean(node.geometry?.attributes?.color);
    let mat;
    if (hasColor) {
      // 顶点色模型：白底乘顶点色；贴图只作为额外细节。
      mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: LIVE,
        map: src?.map ?? null,
        roughness: src?.roughness ?? 0.90,
        metalness: 0,
        flatShading: false,
        side: THREE.DoubleSide,
      });
      node.userData.baseColor = null;
      node.userData.baseEmissive = null;
    } else {
      // 外部资产：保留材质颜色 / 贴图；模型之间不能共享一份材质，死亡变灰会串。
      mat = src && typeof src.clone === 'function' ? src.clone() : new THREE.MeshStandardMaterial({ color: LIVE });
      const base = (src?.color ?? LIVE).clone();
      mat.color = base.clone();
      mat.metalness = 0;
      mat.roughness = src?.roughness ?? 0.86;
      mat.vertexColors = false;
      mat.side = THREE.DoubleSide;
      node.userData.baseColor = base;
      node.userData.baseEmissive = src?.emissive ? src.emissive.clone() : null;
    }
    node.userData.baseTransparent = Boolean(mat.transparent);
    node.userData.baseDepthWrite = mat.depthWrite !== false;
    node.material = mat;
  });
}

export function loadMonsterRig(kind) {
  const path = MONSTER_RIG[kind];
  if (!path) return Promise.resolve(null);
  // 按 URL 缓存而非 kind：不同 kind 别名指向同一 GLB 时（如 bloodFiend/steleBloodFiend）不重复请求与解析几何
  if (!cache.has(path)) {
    cache.set(path, loader.loadAsync(publicUrl(path)).then((gltf) => {
      if (gltf?.scene) capGltfTextures(gltf.scene, textureMaxSizeForDevice());
      return gltf;
    }));
  }
  return cache.get(path);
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
  // 初始化一次性预收集材质条目（顺序与原 root.traverse 完全一致），运行期不再每帧遍历骨骼节点树
  const matList = [];
  root.traverse((node) => {
    if (!node.material) return;
    matList.push({
      mat: node.material,
      baseColor: node.userData.baseColor || null,
      baseEmissive: node.userData.baseEmissive || null,
      baseTransparent: node.userData.baseTransparent ?? false,
      baseDepthWrite: node.userData.baseDepthWrite ?? true,
    });
  });
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of gltf.animations) {
    const action = mixer.clipAction(clip);
    action.enabled = true;
    actions[clip.name] = action;
  }
  return { root, mixer, actions, clip: '', swingId: 0, matList, lastMatKey: null };
}

export function disposeRigActor(actor) {
  if (!actor) return;
  actor.mixer.stopAllAction();
  actor.mixer.uncacheRoot(actor.root);
  actor.root.traverse((node) => {
    if (node.isMesh || node.isSkinnedMesh) {
      node.material?.dispose();
      if (node.skeleton) node.skeleton.dispose();
      // 只释放 Boss 自有挂剑（标记 __hsOwnWeapon）的几何；GLB 共享几何绝不 dispose
      if (node.isMesh && node.userData?.__hsOwnWeapon) node.geometry?.dispose();
    }
  });
}

function fadeTo(actor, name, once = false, restart = false) {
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

const ANIM_ONCE_CLIPS = new Set(['Attack', 'Combo2', 'Slam', 'TideLash', 'TideSpray', 'Charge', 'Roar', 'Defeat']);

export function tickRigActor(actor, m, dt) {
  if (!actor) return;
  if (m.animClip && actor.actions[m.animClip]) {
    // 多招式 Boss 等外部 AI 指定动作名：m.swingId 递增触发重播，循环动作持续播；支持 m.animSpeed 调速
    fadeTo(actor, m.animClip, ANIM_ONCE_CLIPS.has(m.animClip), m.swingId !== actor.swingId);
    actor.swingId = m.swingId;
    const act = actor.actions[m.animClip];
    if (act) act.timeScale = m.animSpeed || 1;
  } else if (m.dead) {
    fadeTo(actor, 'Idle');
  } else if (m.swing > 0) {
    fadeTo(actor, 'Attack', true, actor.swingId !== m.swingId);
    actor.swingId = m.swingId;
  } else if (m.moving) {
    fadeTo(actor, 'Walk');
  } else {
    fadeTo(actor, 'Idle');
  }
  if (!m.animClip && actor.actions[actor.clip]) actor.actions[actor.clip].timeScale = 1;
  actor.mixer.update(dt);
  const dead = Boolean(m.dead);
  const fade = dead ? Math.max(0.15, (m.fade || 0) / 3) : 1;
  // 存活怪材质状态恒为常亮：只有首次或死亡淡出数值变化时才批量写材质，平时零遍历、零闭包、零属性写入
  const matKey = dead ? fade : -1;
  if (actor.lastMatKey !== matKey) {
    actor.lastMatKey = matKey;
    const list = actor.matList || [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const mat = e.mat;
      if (!mat) continue;
      if (e.baseColor) mat.color.copy(dead ? DEAD : e.baseColor);
      else mat.color.copy(dead ? DEAD : LIVE);
      if (e.baseEmissive) mat.emissive.copy(dead ? BLACK : e.baseEmissive);
      if (fade < 0.999) {
        mat.transparent = true;
        mat.opacity = fade;
        mat.depthWrite = false;
      } else {
        mat.transparent = e.baseTransparent;
        mat.opacity = 1;
        mat.depthWrite = e.baseDepthWrite;
      }
    }
  }
}
