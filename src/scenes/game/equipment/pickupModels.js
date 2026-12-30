import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { publicUrl } from '../../../lib/publicUrl';

/**
 * 地上可拾取的道具模型（药品 / 增益药 / 饰品 / 衣甲）。
 *
 * 资产来自 Polyfork 的 CC-BY 小道具（见 public/models/items/CREDITS.md），
 * 已经按物品上过色；这里只负责加载、克隆、按目标高度归一化并落到底面。
 * 武器不在这里，仍走 Loot.jsx 里的程序化武器模型。
 */
const SPEC = {
  hp: { file: 'potion-hp', height: 0.36 },
  hpMid: { file: 'potion-hpMid', height: 0.38 },
  hpBig: { file: 'potion-hpBig', height: 0.42 },
  mp: { file: 'potion-mp', height: 0.37 },
  mpBig: { file: 'potion-mpBig', height: 0.42 },

  atkPowder: { file: 'buff-atkPowder', height: 0.34 },
  defOintment: { file: 'buff-defOintment', height: 0.30 },
  giantSoup: { file: 'buff-giantSoup', height: 0.32 },
  focusIncense: { file: 'buff-focusIncense', height: 0.42 },
  cleansePowder: { file: 'buff-cleansePowder', height: 0.34 },
  swiftPowder: { file: 'buff-swiftPowder', height: 0.34 },

  zhouKnot: { file: 'acc-zhouKnot', height: 0.24 },
  asangKit: { file: 'acc-asangKit', height: 0.29 },
  xiaomanSpool: { file: 'acc-xiaomanSpool', height: 0.31 },
  oldDreamLamp: { file: 'acc-oldDreamLamp', height: 0.43 },
  xuanyiLeaf: { file: 'acc-xuanyiLeaf', height: 0.23 },

  pineAmulet: { file: 'acc-pineAmulet', height: 0.26 },
  windIronToken: { file: 'acc-windIronToken', height: 0.3 },
  nightTwinBell: { file: 'acc-nightTwinBell', height: 0.3 },
  guardCopperPendant: { file: 'acc-guardCopperPendant', height: 0.28 },
  wardenIronSeal: { file: 'acc-wardenIronSeal', height: 0.38 },
  bloodSoulPendant: { file: 'acc-bloodSoulPendant', height: 0.29 },

  cloth: { file: 'armor-cloth', height: 0.27 },
  strawCloak: { file: 'armor-strawCloak', height: 0.28 },
  padded: { file: 'armor-padded', height: 0.29 },
  leather: { file: 'armor-leather', height: 0.29 },
  daoRobe: { file: 'armor-daoRobe', height: 0.30 },
  cityMail: { file: 'armor-cityMail', height: 0.30 },
  bloodVest: { file: 'armor-bloodVest', height: 0.30 },
};

const MODEL_VERSION = 'items-2';
const loader = new GLTFLoader();
const cache = new Map();
const templateCache = new Map();

export function pickupSpec(id) {
  return SPEC[id] || null;
}

export function hasPickupModel(id) {
  return Boolean(SPEC[id]);
}

function prepareTemplate(gltf, spec) {
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat) continue;
      mat.side = THREE.DoubleSide;
      if (mat.transparent) {
        // 玻璃瓶：透光但别把后面的药液/软木挡掉。
        mat.depthWrite = false;
      }
      if (mat.map) mat.map.anisotropy = 4;
    }
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const height = Math.max(0.001, size.y);
  return {
    template: root,
    height,
    scale: spec.height / height,
    offset: new THREE.Vector3(-center.x, -box.min.y, -center.z),
  };
}

function loadTemplate(file, spec) {
  if (templateCache.has(file)) return templateCache.get(file);
  const key = `${file}:${MODEL_VERSION}`;
  if (!cache.has(key)) {
    cache.set(key, loader.loadAsync(publicUrl(`/models/items/${file}.glb?v=${MODEL_VERSION}`)));
  }
  const task = cache.get(key).then((gltf) => prepareTemplate(gltf, spec));
  templateCache.set(file, task);
  return task;
}

/** 造一个独立的拾取物节点；几何和材质共用，节点变换归自己。 */
export async function createPickupInstance(id) {
  const spec = SPEC[id];
  if (!spec) return null;
  const tpl = await loadTemplate(spec.file, spec);
  const root = tpl.template.clone(true);
  root.scale.setScalar(tpl.scale);
  root.position.copy(tpl.offset).multiplyScalar(tpl.scale);
  return root;
}
