// 调动作用的预览页：把一段动作按进度切成几格，几个机位并排看。只在本地用。
//   /wulai/tools/cast/strip.html?clip=ComboStab&n=6
//   控制台里 __show({ clip, phases, views, spin, weapon }) 换一段，不用重新载入页面；
//   __load() 重新读一遍刚烘焙的 glb；__probe() 给出刃根、刃尖、双手的位置（米）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeWeaponMesh } from '../../src/scenes/game/equipment/weaponModels.js';
import { normalizeModel } from '../../src/lib/three/normalizeModel.js';

const q = new URLSearchParams(location.search);
const VIEWS = {
  front: [1.8, 1.5, 4.6],
  side: [-5.4, 1.3, 0.6],
  back: [1.1, 3.0, -4.6],
  left: [5.4, 1.3, 0.6],
  top: [0, 7.2, 0.4],
  game: [0, 5.6, -6.6],
};
const state = {
  clip: q.get('clip') || 'ComboStab',
  weapon: q.get('weapon') || 'iron',
  phases: q.get('phases') ? q.get('phases').split(',').map(Number) : null,
  n: Number(q.get('n') || 6),
  from: Number(q.get('from') || 0),
  to: Number(q.get('to') || 1),
  spin: Number(q.get('spin') || 0),
  views: (q.get('views') || 'front,side,top').split(','),
  edge: q.get('edge') !== '0',
};

const canvas = document.getElementById('c');
const labels = document.getElementById('labels');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setScissorTest(true);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#1f232b');
scene.add(new THREE.HemisphereLight('#ffffff', '#3a3f4a', 1.5));
const sun = new THREE.DirectionalLight('#fff3df', 2.2);
sun.position.set(2.5, 5, 4);
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ color: '#2c323d' }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
const grid = new THREE.GridHelper(8, 16, '#566', '#3b4350');
grid.position.y = 0.002;
scene.add(grid);
// 人面朝 +Z，这条亮线从脚下指向正前方。
const arrow = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1.4), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
arrow.rotation.x = -Math.PI / 2;
arrow.position.set(0, 0.004, 0.9);
scene.add(arrow);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
const holder = new THREE.Group();
scene.add(holder);

let rig = null;

async function load() {
  const gltf = await new GLTFLoader().loadAsync(`/wulai/models/hero/xiaowu-rig.glb?t=${Date.now()}`);
  holder.clear();
  const root = gltf.scene;
  normalizeModel(root, 1.78);
  root.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; });
  holder.add(root);
  rig = { root, clips: gltf.animations, mixer: new THREE.AnimationMixer(root), action: null, clip: null, mesh: null };
  return gltf.animations.map((c) => `${c.name}:${c.duration.toFixed(2)}`).join(' ');
}

function phasesOf() {
  if (state.phases) return state.phases;
  return Array.from({ length: state.n }, (_, i) => state.from + (state.to - state.from) * (state.n === 1 ? 0 : i / (state.n - 1)));
}

function arm() {
  const clip = rig.clips.find((c) => c.name === state.clip) || rig.clips[0];
  rig.mixer.stopAllAction();
  rig.clip = clip;
  rig.action = rig.mixer.clipAction(clip);
  rig.action.play();
  rig.action.timeScale = 0;
  rig.mesh?.removeFromParent();
  rig.mesh = null;
  const carry = state.anchor === 'carry';
  const anchor = rig.root.getObjectByName(carry ? 'RightWeaponAnchor' : 'WeaponEdge');
  if (anchor && state.weapon !== 'none') {
    const mesh = makeWeaponMesh(state.weapon);
    mesh.scale.setScalar(1 / rig.root.scale.x);
    if (!carry) mesh.position.y = 0.012;
    if (!carry && state.edge) mesh.rotation.y = -Math.PI / 2;
    anchor.add(mesh);
    rig.mesh = mesh;
  }
}

function pose(phase) {
  rig.action.time = Math.min(phase, 0.9999) * rig.clip.duration;
  rig.mixer.update(0);
  holder.rotation.y = state.spin * phase * Math.PI * 2;
  scene.updateMatrixWorld(true);
}

function draw() {
  if (!rig) return;
  const w = innerWidth;
  const h = innerHeight;
  renderer.setSize(w, h, false);
  labels.width = w;
  labels.height = h;
  const ctx = labels.getContext('2d');
  ctx.font = '13px monospace';
  ctx.fillStyle = '#ffd166';
  const phases = phasesOf();
  const rows = state.views.filter((v) => VIEWS[v]);
  const cw = w / phases.length;
  const ch = h / rows.length;
  camera.aspect = cw / ch;
  camera.updateProjectionMatrix();
  rows.forEach((view, r) => {
    phases.forEach((phase, c) => {
      pose(phase);
      camera.position.fromArray(VIEWS[view]);
      camera.lookAt(0, 0.95, 0.4);
      const y = h - (r + 1) * ch;
      renderer.setViewport(c * cw, y, cw, ch);
      renderer.setScissor(c * cw, y, cw, ch);
      renderer.render(scene, camera);
      ctx.fillText(`${view} ${phase.toFixed(2)}`, c * cw + 6, r * ch + 16);
    });
  });
  ctx.fillText(`${rig.clip.name} · ${state.weapon}`, 6, h - 8);
}

window.__load = async () => {
  const names = await load();
  arm();
  draw();
  return names;
};
window.__show = (next = {}) => {
  if (next.phases === undefined && (next.n || next.from !== undefined || next.to !== undefined)) state.phases = null;
  Object.assign(state, next);
  if (typeof state.views === 'string') state.views = state.views.split(',');
  arm();
  draw();
  return `${rig.clip.name} ${rig.clip.duration.toFixed(2)}s`;
};
// 数值探针：刃根、刃尖、双手在人物坐标里的位置（米，+Z 朝前，脚底 y=0）。
window.__probe = (list = phasesOf()) => list.map((phase) => {
  pose(phase);
  holder.rotation.y = 0;
  scene.updateMatrixWorld(true);
  const at = (obj, y = 0) => new THREE.Vector3(0, y, 0).applyMatrix4(obj.matrixWorld).toArray().map((v) => +v.toFixed(2));
  const out = { phase };
  if (rig.mesh) {
    out.hilt = at(rig.mesh, 0);
    out.tip = at(rig.mesh, 1.0);
  }
  for (const name of ['Hand_R', 'Hand_L', 'Head']) {
    const bone = rig.root.getObjectByName(name);
    if (bone) out[name] = at(bone);
  }
  return out;
});

await window.__load();
window.__ready = true;
addEventListener('resize', draw);
