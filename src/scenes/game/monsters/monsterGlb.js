import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { publicUrl } from '../../../lib/publicUrl';

/** 图生模后收过的静模。前三章已经换成带骨骼的模型，这里留空给以后还没绑骨的种类。 */
export const MONSTER_GLB = {};

/** 带骨骼和动作的怪。不能收成 InstancedMesh，否则动作播不出来。 */
export const MONSTER_RIG = {
  moss: '/models/monsters/moss.glb?v=meshopt1-rig-1',
  mite: '/models/monsters/mite.glb?v=meshopt1-rig-1',
  wraith: '/models/monsters/wraith.glb?v=meshopt1-rig-1',
  guest: '/models/monsters/guest.glb?v=meshopt1-rig-1',
  pineWraith: '/models/monsters/pineWraith.glb?v=meshopt1-rig-1',
  mistVine: '/models/monsters/mistVine.glb?v=meshopt1-rig-1',
  woodborer: '/models/monsters/woodborer.glb?v=meshopt1-rig-1',
  shade: '/models/monsters/shade.glb?v=meshopt1-rig-1',
  brink: '/models/monsters/brink.glb?v=meshopt1-rig-2',
  // 第四程以后：新做的骨骼怪；雾狸与赤鳞魇龙用的是外部优质底座（见 CREDITS）。
  pebble: '/models/monsters/pebble.glb?v=meshopt1-legion-1',
  fox: '/models/monsters/fox.glb?v=meshopt1-legion-1',
  crow: '/models/monsters/crow.glb?v=meshopt1-legion-1',
  golem: '/models/monsters/golem.glb?v=meshopt1-legion-1',
  oni: '/models/monsters/oni.glb?v=meshopt1-legion-1',
  titan: '/models/monsters/titan.glb?v=meshopt1-legion-1',
  wyrm: '/models/monsters/wyrm.glb?v=meshopt1-legion-1',
  stone: '/models/monsters/stone.glb?v=meshopt1-legion-1',
  ridgebeast: '/models/monsters/ridgebeast.glb?v=meshopt1-legion-1',
  windling: '/models/monsters/windling.glb?v=meshopt1-legion-1',
  talisman: '/models/monsters/talisman.glb?v=meshopt1-legion-1',
  talismanElder: '/models/monsters/talismanElder.glb?v=meshopt1-legion-1',
  // 第八程 · 血海鬼蜮（本机 Blender 分件骨骼自建，见 build_bloodsea.py 与 CREDITS）
  soulDrowned: '/models/monsters/soulDrowned.glb?v=meshopt1-blood-1',
  crimsonGhoul: '/models/monsters/crimsonGhoul.glb?v=meshopt1-blood-1',
  soulLantern: '/models/monsters/soulLantern.glb?v=meshopt1-blood-1',
  bloodFiend: '/models/monsters/bloodFiend.glb?v=meshopt1-blood-1',
  steleBloodFiend: '/models/monsters/bloodFiend.glb?v=meshopt1-blood-1',
  bloodseaLord: '/models/monsters/bloodseaLord.glb?v=meshopt1-lord-1',
  thresholdSovereign: '/models/monsters/thresholdSovereign.glb?v=meshopt1-ch9boss-4',
  thunderAvatar: '/models/monsters/thunderAvatar.glb?v=meshopt1-ch9boss-6',
  ch9BossAdd: '/models/monsters/soulDrowned.glb?v=meshopt1-blood-1',
};

export function isRiggedKind(kind) {
  return Boolean(MONSTER_RIG[kind]);
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

function paintWhite(geometry) {
  const n = geometry.attributes.position.count;
  const colors = new Float32Array(n * 3);
  colors.fill(1);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** 把 glb 收成一份带顶点色的几何，给 InstancedMesh 用。 */
export function geometryFromGltf(gltf) {
  const geos = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    const g = node.geometry.clone();
    g.applyMatrix4(node.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.color) paintWhite(g);
    geos.push(g);
  });
  if (!geos.length) throw new Error('怪物 glb 里没有网格');
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  if (geos.length > 1) for (const g of geos) g.dispose();
  merged.computeBoundingSphere();
  return merged;
}

export function loadMonsterGlb(kind) {
  const path = MONSTER_GLB[kind];
  if (!path) return Promise.resolve(null);
  if (!cache.has(kind)) {
    cache.set(
      kind,
      loader.loadAsync(publicUrl(path)).then((gltf) => geometryFromGltf(gltf)),
    );
  }
  return cache.get(kind);
}

export async function loadMonsterGlbs(kinds) {
  const out = {};
  await Promise.all(
    [...kinds].map(async (kind) => {
      if (!MONSTER_GLB[kind]) return;
      out[kind] = await loadMonsterGlb(kind);
    }),
  );
  return out;
}
