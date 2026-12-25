import { readFileSync } from 'node:fs';
import { AnimationMixer, LoopOnce, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_MODE, resolveLowPolyHero } from '../../../config/modes';
import { resolveRigWeapon, rigWeaponSlot } from '../../../config/rigPreviewWeapons';
import { makePreviewSword } from '../previewSword';

const combatClips = ['Straight', 'Hook', 'FrontKick', 'SealCast', 'MountainCast'];
const swordClips = ['SwordHold', 'SwordSlash'];
// One two-hand clip per combo move and skill; the game plays each in step with its move.
const moveClips = ['ComboStab', 'ComboCleave', 'ComboSlash', 'ComboSpin', 'AirPlunge', 'SkillSmash', 'SkillWhirl', 'SkillWulai'];

it('defaults the low-poly display to the rig without changing the game entry or explicit overrides', () => {
  expect(DEFAULT_MODE).toBe('game');
  expect(resolveLowPolyHero('')).toBe('rig');
  expect(resolveLowPolyHero('unknown')).toBe('rig');
  expect(resolveLowPolyHero('rig')).toBe('rig');
  expect(resolveLowPolyHero('glb')).toBe('glb');
  expect(resolveLowPolyHero('lowpoly')).toBe('lowpoly');
  expect(resolveRigWeapon('storm')).toBe('storm');
  expect(resolveRigWeapon('__proto__')).toBe('');
  expect(rigWeaponSlot('runarmed')).toBe('carry');
  expect(rigWeaponSlot('swordhold')).toBe('twoHand');
  expect(rigWeaponSlot('swordslash')).toBe('twoHand');
  expect(rigWeaponSlot('run')).toBeNull();
});

function readModel(name) {
  const glb = readFileSync(new URL(`../../../../public/models/hero/${name}.glb`, import.meta.url));
  const jsonEnd = 20 + glb.readUInt32LE(12);
  return { glb, jsonEnd, doc: JSON.parse(glb.toString('utf8', 20, jsonEnd)) };
}

function parseGeometry({ glb, jsonEnd, doc }) {
  // Node has no image decoder. Strip only the material's image reference;
  // the browser preview verifies that the unmodified GLB also loads its JPEG.
  const json = structuredClone(doc);
  delete json.images;
  delete json.textures;
  delete json.materials[0].pbrMetallicRoughness.baseColorTexture;
  const bytes = Buffer.from(JSON.stringify(json));
  const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4, 0x20);
  bytes.copy(padded);
  const binChunk = glb.subarray(jsonEnd);
  const header = Buffer.from(glb.subarray(0, 20));
  header.writeUInt32LE(header.length + padded.length + binChunk.length, 8);
  header.writeUInt32LE(padded.length, 12);
  const probe = Buffer.concat([header, padded, binChunk]);
  return new GLTFLoader().parseAsync(probe.buffer.slice(probe.byteOffset, probe.byteOffset + probe.byteLength), '');
}

describe('Xiaowu standalone skeletal preview asset', () => {
  let base;
  let rigged;
  let loaded;
  let mesh;

  beforeAll(async () => {
    base = readModel('xiaowu');
    rigged = readModel('xiaowu-rig');
    loaded = await parseGeometry(rigged);
    mesh = loaded.scene.getObjectByName('geometry_0');
  });

  it('preserves the head, boots and leg UVs without adding draw calls', () => {
    const data = (file, semantic) => {
      const { doc, glb, jsonEnd } = file;
      const accessor = doc.accessors[doc.meshes[0].primitives[0].attributes[semantic]];
      const view = doc.bufferViews[accessor.bufferView];
      const start = jsonEnd + 8 + view.byteOffset + (accessor.byteOffset ?? 0);
      return glb.subarray(start, start + view.byteLength);
    };
    const points = data(base, 'POSITION');
    const uv = data(base, 'TEXCOORD_0');
    const repaired = data(rigged, 'POSITION');
    const repairedUV = data(rigged, 'TEXCOORD_0');
    // Match X/Z and UV exactly: only the knee region's height should change.
    const key = (i, p, t) => `${p.toString('hex', i * 12, i * 12 + 4)}${p.toString('hex', i * 12 + 8, i * 12 + 12)}${t.toString('hex', i * 8, i * 8 + 8)}`;
    const smooth = (a, b, x) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const kept = new Set();
    const newHeights = new Map();
    for (let i = 0; i < repaired.length / 12; i++) {
      const y = repaired.readFloatLE(i * 12 + 4);
      const k = key(i, repaired, repairedUV);
      if (y > .263 || y < -.390) kept.add(`${k}:${y}`);
      if (y < -.151) newHeights.set(k, y);
    }
    let missing = 0;
    for (let i = 0; i < points.length / 12; i++) {
      const y = points.readFloatLE(i * 12 + 4);
      const k = key(i, points, uv);
      if ((y > .263 || y < -.390) && !kept.has(`${k}:${y}`)) missing++;
      if (y >= -.390 && y < -.163) {
        const moved = newHeights.get(k);
        const target = y + .018 * smooth(-.390, -.246, y) * (1 - smooth(-.220, -.112, y));
        if (moved === undefined || Math.abs(moved - target) > 1e-6) missing++;
      }
    }
    expect(missing).toBe(0);
    expect(rigged.doc.materials).toEqual(base.doc.materials);
    expect(rigged.doc.meshes[0].primitives).toHaveLength(1);
    expect(rigged.doc.images).toHaveLength(1);
    expect(mesh.geometry.index.count).toBeLessThanOrEqual(base.doc.accessors[0].count);
  });

  it('loads one skinned mesh with valid joint indices and normalized weights', () => {
    expect(mesh.isSkinnedMesh).toBe(true);
    expect(mesh.skeleton.bones).toHaveLength(47);
    const indices = mesh.geometry.attributes.skinIndex.array;
    const weights = mesh.geometry.attributes.skinWeight.array;
    let bad = 0;
    for (let i = 0; i < weights.length; i += 4) {
      if (weights[i] + weights[i + 1] + weights[i + 2] + weights[i + 3] !== 255) bad++;
      for (let j = 0; j < 4; j++) if (indices[i + j] >= mesh.skeleton.bones.length) bad++;
    }
    expect(bad).toBe(0);
    expect(loaded.animations.map(({ name }) => name))
      .toEqual(['Idle', 'IdleArmed', 'Walk', 'Jog', 'Run', 'Jump', 'Look', 'Hands', ...combatClips, ...swordClips, ...moveClips, 'WalkArmed', 'JogArmed', 'RunArmed']);
    loaded.scene.updateMatrixWorld(true);
    const actual = new Vector3();
    const original = new Vector3();
    for (let i = 0; i < mesh.geometry.attributes.position.count; i += 127) {
      mesh.getVertexPosition(i, actual);
      original.fromBufferAttribute(mesh.geometry.attributes.position, i);
      expect(actual.distanceTo(original)).toBeLessThan(0.00001);
    }
  });

  it('checks parent links, skin influence and an animated channel for every joint', () => {
    const skeleton = mesh.skeleton.bones;
    expect(new Set(skeleton.map(({ name }) => name)).size).toBe(47);
    const weights = mesh.geometry.attributes.skinWeight.array;
    const indices = mesh.geometry.attributes.skinIndex.array;
    const weighted = new Set();
    for (let i = 0; i < weights.length; i++) if (weights[i] > 12) weighted.add(indices[i]);
    const expectedParents = {
      Hips: 'Motion', Spine: 'Hips', Neck: 'Spine', Head: 'Neck',
      Thigh_R: 'Hips', Shin_R: 'Thigh_R', Foot_R: 'Shin_R',
      Thigh_L: 'Hips', Shin_L: 'Thigh_L', Foot_L: 'Shin_L',
    };
    for (const [i, bone] of skeleton.entries()) {
      const root = bone.name === 'Motion';
      if (!root) {
        expect(skeleton).toContain(bone.parent);
        expect(weighted.has(i), `${bone.name} skin`).toBe(true);
      }
      if (expectedParents[bone.name]) expect(bone.parent.name).toBe(expectedParents[bone.name]);
      const animated = loaded.animations.some(({ tracks }) => {
        const track = tracks.find(({ name }) => name === `${bone.name}.${root ? 'position' : 'quaternion'}`);
        if (!track) return false;
        const size = track.getValueSize();
        return track.values.some((value, n) => n >= size && Math.abs(value - track.values[n % size]) > .001);
      });
      expect(animated, `${bone.name} motion`).toBe(true);
    }
  });

  it('turns the head on the neck and animates all ten independently bound fingers', () => {
    const skeleton = mesh.skeleton.bones;
    const used = new Uint32Array(skeleton.length);
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let i = 0; i < skinIndex.array.length; i++) if (skinWeight.array[i] > 28) used[skinIndex.array[i]]++;
    const mixer = new AnimationMixer(loaded.scene);
    const getClip = (name) => loaded.animations.find((clip) => clip.name === name);
    const head = loaded.scene.getObjectByName('Head');
    expect(head.parent.name).toBe('Neck');
    const look = getClip('Look');
    mixer.clipAction(look).play();
    mixer.setTime(0);
    const neutralHead = head.quaternion.clone();
    const neutralNeck = head.parent.quaternion.clone();
    mixer.setTime(look.duration * .25);
    expect(head.quaternion.angleTo(neutralHead)).toBeGreaterThan(.35);
    expect(head.parent.quaternion.angleTo(neutralNeck)).toBeGreaterThan(.09);
    mixer.stopAllAction();

    const hands = getClip('Hands');
    mixer.clipAction(hands).play();
    mixer.setTime(hands.duration * .5);
    for (const side of ['R', 'L']) {
      const palm = loaded.scene.getObjectByName(`Hand_${side}`);
      expect(palm.parent.name).toBe(`ForeArm_${side}`);
      expect(palm.parent.parent.name).toBe(`UpperArm_${side}`);
      expect(palm.quaternion.w).toBeLessThan(.98);
      for (const digit of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) {
        let parent = palm;
        for (let n = 1; n <= 3; n++) {
          const index = skeleton.findIndex((bone) => bone.name === `${digit}${n}_${side}`);
          const bone = skeleton[index];
          expect(bone.parent).toBe(parent);
          expect(used[index]).toBeGreaterThan(4);
          expect(Math.abs(bone.quaternion.z)).toBeGreaterThan(.08);
          parent = bone;
        }
      }
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(loaded.scene);
  });

  it('raises both shoulder sockets back into the jacket without moving the bind elbows or wrists', () => {
    loaded.scene.updateMatrixWorld(true);
    const shoulders = ['R', 'L'].map((side) => loaded.scene.getObjectByName(`UpperArm_${side}`));
    for (const shoulder of shoulders) {
      expect(shoulder.parent.name).toBe('Spine');
      const socket = shoulder.getWorldPosition(new Vector3());
      expect(socket.y).toBeCloseTo(.275, 5);
      expect(socket.z).toBeCloseTo(-.083, 5);
      const side = shoulder.name.at(-1);
      const forearm = loaded.scene.getObjectByName(`ForeArm_${side}`);
      const wrist = loaded.scene.getObjectByName(`Hand_${side}`);
      const elbow = forearm.getWorldPosition(new Vector3());
      expect(elbow.y).toBeCloseTo(.126, 5);
      expect(elbow.z).toBeCloseTo(-.062, 5);
      expect(wrist.getWorldPosition(new Vector3()).y).toBeCloseTo(.008, 5);
      expect(forearm.position.length()).toBeLessThan(.155);
      expect(wrist.position.length()).toBeGreaterThan(.115);
      expect(wrist.position.length()).toBeLessThan(.130);
    }

    const mixer = new AnimationMixer(loaded.scene);
    const clip = loaded.animations.find(({ name }) => name === 'Walk');
    mixer.clipAction(clip).play();
    mixer.setTime(0);
    const from = shoulders.map(({ quaternion }) => quaternion.clone());
    mixer.setTime(clip.duration / 2);
    for (const [i, shoulder] of shoulders.entries()) {
      expect(shoulder.quaternion.angleTo(from[i])).toBeGreaterThan(.3);
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(loaded.scene);
  });

  it('faces forward and brings both wrists closer in the stand pose', () => {
    const pos = mesh.geometry.attributes.position;
    const sample = new Vector3();
    // Eye-line points on the preserved source face, in the bind pose.
    const eyes = [new Vector3(.02578, .37127, -.00773), new Vector3(.05228, .37146, -.02873)]
      .map((eye) => {
        let closest;
        let best = Infinity;
        for (let i = 0; i < pos.count; i++) {
          if (pos.getY(i) < .35) continue;
          const d = sample.fromBufferAttribute(pos, i).distanceToSquared(eye);
          if (d < best) { closest = i; best = d; }
        }
        expect(best).toBeLessThan(1e-7);
        return closest;
      });
    const mixer = new AnimationMixer(loaded.scene);
    const clip = loaded.animations.find(({ name }) => name === 'Idle');
    mixer.clipAction(clip).play();
    mixer.setTime(0);
    loaded.scene.updateMatrixWorld(true);
    const [left, right] = eyes.map((i) => mesh.getVertexPosition(i, new Vector3()));
    expect(Math.abs(Math.atan2(right.z - left.z, right.x - left.x))).toBeLessThan(.07);
    for (const side of ['R', 'L']) {
      const wrist = loaded.scene.getObjectByName(`Hand_${side}`).getWorldPosition(new Vector3());
      expect(Math.abs(wrist.x)).toBeLessThan(.143);
      expect(Math.abs(wrist.x)).toBeGreaterThan(.134);
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(loaded.scene);
  });

  it('lengthens both shins without moving the ankle or hip landmarks', () => {
    loaded.scene.updateMatrixWorld(true);
    for (const side of ['R', 'L']) {
      const y = (name) => loaded.scene.getObjectByName(`${name}_${side}`).getWorldPosition(new Vector3()).y;
      expect(y('Thigh')).toBeCloseTo(.016, 5);
      expect(y('Foot')).toBeCloseTo(-.403, 5);
      expect(y('Shin')).toBeCloseTo(-.214, 5);
      expect(y('Shin') - y('Foot')).toBeCloseTo(.189, 5);
    }
  });

  it('keeps both sides of the jaw rigid with the face during head turns', () => {
    const pos = mesh.geometry.attributes.position;
    const p = new Vector3();
    const landmarks = [
      [.04372, .35081, -.00740], // nose
      [.03524, .32588, -.01768], // chin
      [.01244, .32796, -.02370], // near edge of the right jaw
      [.04355, .32588, -.02800], // near edge of the left jaw
    ].map((xyz) => {
      const target = new Vector3(...xyz);
      let nearest = -1;
      let best = Infinity;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < .31) continue;
        const dist = p.fromBufferAttribute(pos, i).distanceToSquared(target);
        if (dist < best) { best = dist; nearest = i; }
      }
      expect(best).toBeLessThan(3e-6);
      return nearest;
    });

    const head = loaded.scene.getObjectByName('Head');
    const mixer = new AnimationMixer(loaded.scene);
    for (const [name, fractions] of [['Idle', [0]], ['Look', [.25, .75]]]) {
      const clip = loaded.animations.find((item) => item.name === name);
      mixer.clipAction(clip).play();
      for (const phase of fractions) {
        mixer.setTime(clip.duration * phase);
        loaded.scene.updateMatrixWorld(true);
        const rotation = head.getWorldQuaternion(new Quaternion());
        const nose = mesh.getVertexPosition(landmarks[0], new Vector3());
        const bindNose = new Vector3().fromBufferAttribute(pos, landmarks[0]);
        for (const index of landmarks.slice(1)) {
          const expected = new Vector3().fromBufferAttribute(pos, index).sub(bindNose).applyQuaternion(rotation);
          const actual = mesh.getVertexPosition(index, new Vector3()).sub(nose);
          expect(actual.distanceTo(expected)).toBeLessThan(.0015);
        }
      }
      mixer.stopAllAction();
    }
    mixer.uncacheRoot(loaded.scene);
  });

  it('starts the thigh chain and its skinning at the hip, above the trouser inseam', () => {
    const bones = mesh.skeleton.bones;
    const pos = mesh.geometry.attributes.position;
    const indices = mesh.geometry.attributes.skinIndex.array;
    const weights = mesh.geometry.attributes.skinWeight.array;
    const { min, max } = base.doc.accessors[base.doc.meshes[0].primitives[0].attributes.POSITION];
    loaded.scene.updateMatrixWorld(true);
    for (const [side, mirror] of [['R', -1], ['L', 1]]) {
      const joint = bones.findIndex((bone) => bone.name === `Thigh_${side}`);
      const hip = bones[joint].getWorldPosition(new Vector3());
      expect((hip.y - min[1]) / (max[1] - min[1])).toBeGreaterThan(.50);
      let total = 0;
      let samples = 0;
      for (let i = 0; i < pos.count; i++) {
        const x = (pos.getX(i) - .012) * mirror;
        const y = pos.getY(i);
        if (x < .064 || x > .094 || y < hip.y - .084 || y > hip.y - .038) continue;
        if (pos.getZ(i) < -.10 || pos.getZ(i) > .022) continue;
        for (let j = 0; j < 4; j++) if (indices[4 * i + j] === joint) total += weights[4 * i + j] / 255;
        samples++;
      }
      expect(samples).toBeGreaterThan(30);
      expect(total / samples).toBeGreaterThan(.45);
    }
  });

  it.each([['Walk', .63], ['Jog', .46], ['Run', .362]])('%s keeps a narrow, forward-facing stance without foot drift', (name, stance) => {
    const pose = loaded.animations.find((clip) => clip.name === name);
    const mixer = new AnimationMixer(loaded.scene);
    const action = mixer.clipAction(pose).play();
    const feet = ['Foot_R', 'Foot_L'].map((side) => loaded.scene.getObjectByName(side));
    const getFeet = () => feet.map((foot) => foot.getWorldPosition(new Vector3()));
    loaded.scene.updateMatrixWorld(true);
    const bind = getFeet();
    // Measure the actual toe-to-heel axis from the lowest part of each shoe.
    // The boots are already splayed in the original geometry.
    const pos = mesh.geometry.attributes.position;
    const shoeAxes = feet.map((_, side) => {
      const xs = (side === 0 ? -1 : 1);
      const shoe = [];
      for (let i = 0; i < pos.count; i++) {
        if (pos.getX(i) * xs > 0 && pos.getY(i) < -.436) shoe.push(i);
      }
      const z = shoe.map((i) => pos.getZ(i));
      const low = Math.min(...z);
      const high = Math.max(...z);
      const center = (i) => {
        const x = i.map((j) => pos.getX(j));
        return (Math.min(...x) + Math.max(...x)) / 2;
      };
      return new Vector3(
        center(shoe.filter((i) => pos.getZ(i) > high - .025)) -
        center(shoe.filter((i) => pos.getZ(i) < low + .025)),
        0, high - low - .025,
      );
    });
    try {
      let largestError = 0;
      const stanceX = [];
      for (let i = 0; i < 80; i++) {
        const phase = i / 80;
        mixer.setTime(pose.duration * phase);
        loaded.scene.updateMatrixWorld(true);
        const ankles = getFeet();
        expect(ankles[1].x - ankles[0].x).toBeGreaterThan(.105);
        expect(ankles[1].x - ankles[0].x).toBeLessThan(.130);
        for (const [j, foot] of ankles.entries()) {
          const cycle = (phase + j / 2) % 1;
          if (cycle > .015 && cycle < stance - .015) {
            largestError = Math.max(largestError, Math.abs(foot.y - bind[j].y));
            stanceX[j] ??= foot.x;
            expect(Math.abs(foot.x - stanceX[j])).toBeLessThan(.003);
            const shoe = shoeAxes[j].clone().applyQuaternion(feet[j].getWorldQuaternion(new Quaternion()));
            expect(Math.abs(Math.atan2(shoe.x, shoe.z))).toBeLessThan(.12);
          }
        }
      }
      expect(largestError).toBeLessThan(.008);
    } finally {
      action.stop();
      mixer.uncacheRoot(loaded.scene);
    }
  });

  it('does not bounce the body on every running step', () => {
    const clip = loaded.animations.find((item) => item.name === 'Run');
    const mixer = new AnimationMixer(loaded.scene);
    mixer.clipAction(clip).play();
    const motion = loaded.scene.getObjectByName('Motion');
    const point = new Vector3();
    let low = Infinity;
    let high = -Infinity;
    try {
      for (let i = 0; i <= 48; i++) {
        mixer.setTime(clip.duration * i / 48);
        loaded.scene.updateMatrixWorld(true);
        motion.getWorldPosition(point);
        low = Math.min(low, point.y);
        high = Math.max(high, point.y);
      }
    } finally {
      mixer.stopAllAction();
      mixer.uncacheRoot(loaded.scene);
    }
    expect(high - low).toBeLessThan(.04);
  });

  it.each(['Walk', 'Run'])('%s keeps the pelvis continuous between steps', (name) => {
    const clip = loaded.animations.find((item) => item.name === name);
    const mixer = new AnimationMixer(loaded.scene);
    const action = mixer.clipAction(clip).play();
    const motion = loaded.scene.getObjectByName('Motion');
    const point = new Vector3();
    let previous = null;
    let largestStep = 0;
    try {
      for (let i = 0; i <= 48; i++) {
        mixer.setTime(clip.duration * i / 48);
        loaded.scene.updateMatrixWorld(true);
        const y = motion.getWorldPosition(point).y;
        if (previous !== null) largestStep = Math.max(largestStep, Math.abs(y - previous));
        previous = y;
      }
    } finally {
      action.stop();
      mixer.uncacheRoot(loaded.scene);
    }
    expect(largestStep).toBeLessThan(.015);
  });

  it.each(['Walk', 'Jog', 'Run'])('%s straightens the stance knee as the foot passes under the hip', (name) => {
    const clip = loaded.animations.find((item) => item.name === name);
    const mixer = new AnimationMixer(loaded.scene);
    mixer.clipAction(clip).play();
    const stance = { Walk: .63, Jog: .46, Run: .362 }[name];
    const hip = new Vector3();
    const knee = new Vector3();
    const ankle = new Vector3();
    try {
      for (const [j, side] of ['R', 'L'].entries()) {
        mixer.setTime(clip.duration * ((stance / 2 + j / 2) % 1));
        loaded.scene.updateMatrixWorld(true);
        loaded.scene.getObjectByName(`Thigh_${side}`).getWorldPosition(hip);
        loaded.scene.getObjectByName(`Shin_${side}`).getWorldPosition(knee);
        loaded.scene.getObjectByName(`Foot_${side}`).getWorldPosition(ankle);
        // A straight leg points hip→knee and knee→ankle in opposite directions.
        const flex = Math.PI - hip.clone().sub(knee).angleTo(ankle.clone().sub(knee));
        expect(flex, side).toBeLessThan(.5);
      }
    } finally {
      mixer.stopAllAction();
      mixer.uncacheRoot(loaded.scene);
    }
  });

  it('runs with a quicker cadence and two flight phases without a body hop', () => {
    const mixer = new AnimationMixer(loaded.scene);
    const feet = ['Foot_R', 'Foot_L'].map((side) => loaded.scene.getObjectByName(side));
    const world = new Vector3();
    const restY = feet.map((foot) => foot.getWorldPosition(world).y);
    const jog = loaded.animations.find(({ name }) => name === 'Jog');
    const run = loaded.animations.find(({ name }) => name === 'Run');
    expect(run.duration).toBeLessThan(jog.duration * .9);
    const sample = (clip) => {
      const action = mixer.clipAction(clip).play();
      const flight = [0, 0];
      for (let frame = 0; frame < 80; frame++) {
        mixer.setTime(clip.duration * frame / 80);
        const rightY = feet[0].getWorldPosition(world).y;
        const leftY = feet[1].getWorldPosition(world).y;
        if (rightY - restY[0] > .015 && leftY - restY[1] > .015) flight[Number(frame >= 40)]++;
      }
      action.stop();
      return { flight };
    };
    const jogMotion = sample(jog);
    const runMotion = sample(run);
    mixer.uncacheRoot(loaded.scene);
    if (runMotion.flight.some((f) => f <= 3)) console.log('DEBUG CADENCE restY=', restY, 'jogFlight=', jogMotion.flight, 'runFlight=', runMotion.flight);
    expect(jogMotion.flight).toEqual([0, 0]);
    for (const frames of runMotion.flight) expect(frames).toBeGreaterThan(3);

    for (const track of run.tracks) {
      const size = track.getValueSize();
      const last = track.values.length - size;
      for (let i = 0; i < size; i++) expect(track.values[i]).toBeCloseTo(track.values[last + i], 5);
    }
  });

  it('Run keeps ankle sagittal flexion natural without sideways roll, and flicks heel back behind hip', () => {
    const clip = loaded.animations.find(({ name }) => name === 'Run');
    const mixer = new AnimationMixer(loaded.scene);
    mixer.clipAction(clip).play();
    loaded.scene.updateMatrixWorld(true);
    const motion = loaded.scene.getObjectByName('Motion');
    const feet = ['Foot_R', 'Foot_L'].map((side) => loaded.scene.getObjectByName(side));
    const bindQ = feet.map((f) => f.quaternion.clone());
    const bindY = feet.map((f) => f.getWorldPosition(new Vector3()).y);
    let maxFlexX = 0, maxSwing = 0, bestLift = 0, bestBackZ = 0;
    try {
      for (let i = 0; i < 96; i++) {
        mixer.setTime(clip.duration * (i / 96));
        loaded.scene.updateMatrixWorld(true);
        for (const [j, foot] of feet.entries()) {
          const q = bindQ[j].clone().invert().multiply(foot.quaternion);
          // Swing-twist decomposition around lateral X: twist X = sagittal flexion, swing = lateral yaw/roll skew.
          const tl = Math.hypot(q.x, q.w) || 1;
          const qTwistInv = new Quaternion(-q.x / tl, 0, 0, q.w / tl).normalize();
          const qSwing = q.clone().multiply(qTwistInv).normalize();
          maxFlexX = Math.max(maxFlexX, 2 * Math.acos(Math.min(1, Math.abs(q.w / tl))) * 180 / Math.PI);
          maxSwing = Math.max(maxSwing, 2 * Math.acos(Math.min(1, Math.abs(qSwing.w))) * 180 / Math.PI);
          const pos = foot.getWorldPosition(new Vector3());
          const lift = (pos.y - bindY[j]) * 1.906;
          const backM = (motion.getWorldPosition(new Vector3()).z - pos.z) * 1.906;
          if (lift > bestLift) { bestLift = lift; bestBackZ = backM; }
        }
      }
    } finally {
      mixer.stopAllAction();
      mixer.uncacheRoot(loaded.scene);
    }
    expect(maxFlexX).toBeLessThan(58); // anatomical sagittal ankle ROM
    expect(maxSwing).toBeLessThan(20); // no sideways ankle twist/roll ("broken ankle" guard)
    expect(bestLift).toBeGreaterThan(.24); // heel visibly lifts in recovery
    expect(bestBackZ).toBeGreaterThan(.2); // and flicks back behind the hip, not forward
  });

  it('Run throws the thigh back and kicks the heel up with sole flipped upward instead of tucking inward', () => {
    const clip = loaded.animations.find(({ name }) => name === 'Run');
    const mixer = new AnimationMixer(loaded.scene);
    const action = mixer.clipAction(clip).play();
    loaded.scene.updateMatrixWorld(true);
    const feet = ['Foot_R', 'Foot_L'].map((side) => loaded.scene.getObjectByName(side));
    const bindY = feet.map((f) => f.getWorldPosition(new Vector3()).y);
    let maxThighBackDeg = 0;
    let bestScore = -Infinity;
    const peak = { soleY: 0, soleZ: 0, toeZ: 0, aboveKneeM: 0, behindHipM: 0 };
    try {
      for (let i = 0; i < 120; i++) {
        mixer.setTime(clip.duration * (i / 120));
        loaded.scene.updateMatrixWorld(true);
        for (const [j, side] of ['R', 'L'].entries()) {
          const hip = loaded.scene.getObjectByName(`Thigh_${side}`).getWorldPosition(new Vector3());
          const knee = loaded.scene.getObjectByName(`Shin_${side}`).getWorldPosition(new Vector3());
          const tv = knee.clone().sub(hip);
          maxThighBackDeg = Math.max(maxThighBackDeg, -Math.atan2(tv.z, -tv.y) * 180 / Math.PI);
          const pos = feet[j].getWorldPosition(new Vector3());
          const liftM = (pos.y - bindY[j]) * 1.906;
          const behindHipM = (hip.z - pos.z) * 1.906;
          if (behindHipM > .15 && liftM > .2) {
            const fq = feet[j].getWorldQuaternion(new Quaternion());
            const soleN = new Vector3(0, -1, 0).applyQuaternion(fq);
            const toeW = new Vector3(0, 0, 1).applyQuaternion(fq);
            const aboveKneeM = (pos.y - knee.y) * 1.906;
            const score = liftM * 2 + aboveKneeM * 3 + soleN.y * .3 + behindHipM;
            if (score > bestScore) {
              bestScore = score;
              Object.assign(peak, { soleY: soleN.y, soleZ: soleN.z, toeZ: toeW.z, aboveKneeM, behindHipM });
            }
          }
        }
      }
    } finally {
      action.stop();
      mixer.stopAllAction();
      mixer.uncacheRoot(loaded.scene);
    }
    expect(maxThighBackDeg).toBeGreaterThan(32); // hip extends thigh behind body on push-off/back-kick
    expect(peak.soleY).toBeGreaterThan(.45); // sole flips upward
    expect(peak.soleZ).toBeLessThan(-.3); // sole faces backward
    expect(peak.toeZ).toBeLessThan(-.4); // toes point backward along the flick, not tucked forward
    expect(peak.aboveKneeM).toBeGreaterThan(.02); // rear shin lifts the ankle above knee level
    expect(peak.behindHipM).toBeGreaterThan(.3); // foot stays behind hip instead of folding under the body
  });

  it('Run opens a wide forward stride with moderate heel lift and keeps head level like Walk', () => {
    const clip = loaded.animations.find(({ name }) => name === 'Run');
    const mixer = new AnimationMixer(loaded.scene);
    const action = mixer.clipAction(clip).play();
    loaded.scene.updateMatrixWorld(true);
    const head = loaded.scene.getObjectByName('Head');
    const feet = ['Foot_R', 'Foot_L'].map((side) => loaded.scene.getObjectByName(side));
    const bindY = feet.map((f) => f.getWorldPosition(new Vector3()).y);
    let maxHeadRollDeg = 0, maxThighFwdDeg = 0, maxFrontAheadHipM = 0, maxAnkleSepZM = 0, maxLiftM = 0;
    try {
      for (let i = 0; i < 120; i++) {
        mixer.setTime(clip.duration * (i / 120));
        loaded.scene.updateMatrixWorld(true);
        const hq = head.getWorldQuaternion(new Quaternion());
        const hRight = new Vector3(1, 0, 0).applyQuaternion(hq);
        maxHeadRollDeg = Math.max(maxHeadRollDeg, Math.asin(Math.min(1, Math.abs(hRight.y))) * 180 / Math.PI);
        const pR = feet[0].getWorldPosition(new Vector3()), pL = feet[1].getWorldPosition(new Vector3());
        maxAnkleSepZM = Math.max(maxAnkleSepZM, Math.abs(pR.z - pL.z) * 1.906);
        for (const [j, side] of ['R', 'L'].entries()) {
          const hip = loaded.scene.getObjectByName(`Thigh_${side}`).getWorldPosition(new Vector3());
          const knee = loaded.scene.getObjectByName(`Shin_${side}`).getWorldPosition(new Vector3());
          const pos = feet[j].getWorldPosition(new Vector3());
          const tv = knee.clone().sub(hip);
          maxThighFwdDeg = Math.max(maxThighFwdDeg, Math.atan2(tv.z, -tv.y) * 180 / Math.PI);
          maxFrontAheadHipM = Math.max(maxFrontAheadHipM, (pos.z - hip.z) * 1.906);
          maxLiftM = Math.max(maxLiftM, (pos.y - bindY[j]) * 1.906);
        }
      }
    } finally {
      action.stop();
      mixer.stopAllAction();
      mixer.uncacheRoot(loaded.scene);
    }
    expect(maxHeadRollDeg).toBeLessThan(2.0); // no sideways head tilt while sprinting
    expect(maxThighFwdDeg).toBeGreaterThan(58); // front thigh swings forward openly
    expect(maxFrontAheadHipM).toBeGreaterThan(.46); // foot reaches well ahead of hip
    expect(maxAnkleSepZM).toBeGreaterThan(1.12); // wide front-to-back scissor opening
    expect(maxLiftM).toBeLessThan(.45); // heel kick stays moderate, not over-lifted
  });

  it('Run and RunArmed keep shoulders settled without sideways upper-arm flare', () => {
    for (const name of ['Run', 'RunArmed']) {
      const clip = loaded.animations.find(({ name: n }) => n === name);
      const mixer = new AnimationMixer(loaded.scene);
      const action = mixer.clipAction(clip).play();
      loaded.scene.updateMatrixWorld(true);
      let maxLatL = 0, maxLatR = 0;
      try {
        for (let i = 0; i < 96; i++) {
          mixer.setTime(clip.duration * i / 96);
          loaded.scene.updateMatrixWorld(true);
          for (const [side, sgn] of [['L', 1], ['R', -1]]) {
            const sh = loaded.scene.getObjectByName(`UpperArm_${side}`).getWorldPosition(new Vector3());
            const el = loaded.scene.getObjectByName(`ForeArm_${side}`).getWorldPosition(new Vector3());
            const lat = sgn * (el.x - sh.x);
            if (side === 'L') maxLatL = Math.max(maxLatL, lat); else maxLatR = Math.max(maxLatR, lat);
          }
        }
      } finally {
        action.stop();
        mixer.stopAllAction();
        mixer.uncacheRoot(loaded.scene);
      }
      expect(maxLatL, `${name} L`).toBeLessThan(.04); // no chicken-wing abduction at left shoulder
      expect(maxLatR, `${name} R`).toBeLessThan(.04); // carrying arm also stays settled on torso
    }
  });

  function sampleCombat(name, poses) {
    const clip = loaded.animations.find((item) => item.name === name);
    const mixer = new AnimationMixer(loaded.scene);
    mixer.clipAction(clip).play();
    const read = (joint) => loaded.scene.getObjectByName(joint);
    try {
      for (const [phase, inspect] of poses) {
        mixer.setTime(phase * clip.duration);
        const point = (joint) => read(joint).getWorldPosition(new Vector3());
        inspect(point, read);
      }
    } finally {
      mixer.uncacheRoot(loaded.scene);
    }
  }

  const bendBetween = (point, root, joint, tip) => {
    const center = point(joint);
    return center.clone().sub(point(root)).angleTo(point(tip).sub(center));
  };

  it.each(['Straight', 'Hook'])('%s keeps both sets of fingers closed through every baked frame', (name) => {
    const clip = loaded.animations.find((item) => item.name === name);
    for (const side of ['R', 'L']) {
      for (const digit of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) {
        for (const segment of [1, 2, 3]) {
          const track = clip.tracks.find(({ name: binding }) => binding === `${digit}${segment}_${side}.quaternion`);
          expect(track).toBeDefined();
          for (let i = 2; i < track.values.length; i += 4) {
            expect(Math.abs(track.values[i])).toBeGreaterThan(digit === 'Thumb' ? .20 : .39);
          }
        }
      }
    }
    sampleCombat(name, [[.5, (point, joint) => {
      for (const side of ['R', 'L']) {
        const wrist = joint(`Hand_${side}`);
        const thumb = wrist.worldToLocal(point(`Thumb3_${side}`));
        const index = wrist.worldToLocal(point(`Index1_${side}`));
        expect(thumb.z).toBeLessThan(index.z);
      }
    }]]);
  });

  it('extends the straight punch almost fully, and gives the hook a wide, bent-elbow sweep', () => {
    let chamber;
    sampleCombat('Straight', [
      [.29, (point) => { chamber = point('Hand_R'); }],
      [.45, (point, joint) => {
        expect(point('Hand_R').z - chamber.z).toBeGreaterThan(.29);
        expect(point('Hand_L').z).toBeGreaterThan(.07);
        expect(bendBetween(point, 'UpperArm_R', 'ForeArm_R', 'Hand_R')).toBeLessThan(.10);
        expect(Math.abs(joint('Middle2_R').quaternion.z)).toBeGreaterThan(.30);
      }],
    ]);
    sampleCombat('Hook', [
      [.37, (point) => { chamber = point('Hand_L'); }],
      [.58, (point) => {
        expect(chamber.x - point('Hand_L').x).toBeGreaterThan(.31);
        expect(bendBetween(point, 'UpperArm_L', 'ForeArm_L', 'Hand_L')).toBeGreaterThan(.5);
      }],
    ]);
  });

  it('chambers the knee, reverses the hip and drives a near-straight front kick', () => {
    let chamber;
    let hip;
    sampleCombat('FrontKick', [
      [.345, (point, joint) => {
        chamber = point('Foot_R');
        hip = joint('Hips').quaternion.clone();
        expect(point('Shin_R').y).toBeGreaterThan(-.06);
        expect(bendBetween(point, 'Thigh_R', 'Shin_R', 'Foot_R')).toBeGreaterThan(1.5);
      }],
      [.48, (point, joint) => {
        expect(point('Foot_R').y).toBeGreaterThan(-.05);
        expect(point('Foot_R').z - chamber.z).toBeGreaterThan(.36);
        expect(hip.angleTo(joint('Hips').quaternion)).toBeGreaterThan(.7);
        expect(bendBetween(point, 'Thigh_R', 'Shin_R', 'Foot_R')).toBeLessThan(.10);
      }],
    ]);
  });

  it('opens the casting hand and distinguishes a single push from a two-handed raise and release', () => {
    sampleCombat('SealCast', [[.57, (point, joint) => {
      expect(point('Hand_R').z - point('Hand_L').z).toBeGreaterThan(.08);
      expect(Math.abs(joint('Middle2_R').quaternion.z)).toBeLessThan(.10);
    }]]);
    sampleCombat('MountainCast', [
      [.56, (point) => {
        for (const side of ['R', 'L']) expect(point(`Hand_${side}`).y).toBeGreaterThan(point('Neck').y + .06);
      }],
      [.68, (point) => {
        for (const side of ['R', 'L']) expect(point(`Hand_${side}`).z).toBeGreaterThan(.18);
        expect(point('Hand_R').z - point('Hand_L').z).toBeCloseTo(0, 3);
      }],
    ]);
  });

  it('builds a single small prop that is hidden until a sword action is selected', () => {
    const sword = makePreviewSword();
    try {
      expect(sword.visible).toBe(false);
      expect(sword.geometry.groups).toHaveLength(0);
      expect(sword.geometry.attributes.position.count).toBeLessThan(1400);
      expect(sword.material.vertexColors).toBe(true);
    } finally {
      sword.geometry.dispose();
      sword.material.dispose();
    }
  });

  it.each([...swordClips, ...moveClips])('%s keeps both hands locked to separate slots without over-rotating the joints', (name) => {
    const grip = {};
    const axialTwist = (q, axis) => {
      const projection = q.x * axis.x + q.y * axis.y + q.z * axis.z;
      return 2 * Math.atan2(Math.abs(projection), Math.abs(q.w));
    };
    sampleCombat(name, Array.from({ length: 121 }, (_, i) => [i / 121, (_, joint) => {
      const sword = joint('PreviewSwordAnchor');
      expect(sword.parent.name).toBe('Spine');
      for (const [side, sign] of [['R', -1], ['L', 1]]) {
        const upper = joint(`UpperArm_${side}`);
        const forearm = joint(`ForeArm_${side}`);
        const hand = joint(`Hand_${side}`);
        const upperAxis = forearm.position.clone().normalize();
        const forearmAxis = hand.position.clone().normalize();
        const wristBend = forearmAxis.angleTo(forearmAxis.clone().applyQuaternion(hand.quaternion));
        // The game moves swing through level cuts and ground strikes, where a
        // wrist really does fold further than in the upright practice slash.
        const wristLimit = name === 'SwordHold' ? .30 : moveClips.includes(name) ? .68 : .49;
        expect(wristBend, `${side} wrist bend at frame ${i}`).toBeLessThan(wristLimit);
        expect(axialTwist(hand.quaternion, forearmAxis)).toBeLessThan(.04);
        expect(axialTwist(upper.quaternion, upperAxis)).toBeLessThan(1.0);
        expect(axialTwist(forearm.quaternion, forearmAxis)).toBeLessThan(1.10);

        const contact = hand.localToWorld(new Vector3(-sign * .0184, -.0474, 0));
        const slot = sword.localToWorld(new Vector3(0, -sign * .029, 0));
        expect(contact.distanceTo(slot), `${side} at frame ${i}`).toBeLessThan(.0015);
        const relative = sword.getWorldQuaternion(new Quaternion()).invert()
          .multiply(hand.getWorldQuaternion(new Quaternion()));
        grip[side] ??= relative.clone();
        expect(relative.angleTo(grip[side]), `${side} regrips at frame ${i}`).toBeLessThan(.025);
        for (const digit of ['Index', 'Middle', 'Ring', 'Little']) {
          // Mirrored joints must flex into the palm, not away from the hilt.
          expect(-sign * joint(`${digit}2_${side}`).quaternion.z).toBeGreaterThan(.40);
        }
        const thumb = (k) => sword.worldToLocal(joint(`Thumb${k}_${side}`).getWorldPosition(new Vector3()));
        const index = sword.worldToLocal(joint(`Index1_${side}`).getWorldPosition(new Vector3()));
        const little = sword.worldToLocal(joint(`Little1_${side}`).getWorldPosition(new Vector3()));
        expect(thumb(2).y).toBeGreaterThan(thumb(1).y + .010);
        expect(thumb(2).y).toBeGreaterThan(index.y + .003);
        expect(index.y).toBeGreaterThan(little.y + .030);
      }
    }]));
  });

  it('keeps the jacket shoulder moving with the sleeve through a cross-body slash', () => {
    const position = mesh.geometry.attributes.position;
    const caps = { R: [], L: [] };
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const side = x < 0 ? 'R' : 'L';
      const dx = x - (side === 'R' ? -.108 : .108);
      const dy = position.getY(i) - .275;
      const dz = position.getZ(i) + .083;
      if (Math.abs(x) < .09 || position.getY(i) < .24 || position.getY(i) > .286 || Math.hypot(dx, dy, dz) > .045) continue;
      caps[side].push(i);
    }
    expect(caps.R.length).toBeGreaterThan(40);
    expect(caps.L.length).toBeGreaterThan(40);
    const rest = new Vector3();
    const armed = new Vector3();
    const deformed = new Vector3();
    sampleCombat('SwordSlash', [.31, .415, .525, .63].map((t) => [t, (_, joint) => {
      loaded.scene.updateMatrixWorld(true);
      for (const side of ['R', 'L']) {
        const bone = joint(`UpperArm_${side}`);
        const inverse = mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(bone)];
        for (const i of caps[side]) {
          rest.fromBufferAttribute(position, i);
          armed.copy(rest).applyMatrix4(inverse).applyMatrix4(bone.matrixWorld);
          mesh.localToWorld(mesh.getVertexPosition(i, deformed));
          expect(deformed.distanceTo(armed)).toBeLessThan(.012);
        }
      }
    }]));
  });

  it('keeps the inside of both sleeve roots anchored to the shoulder during a cross-body slash', () => {
    const position = mesh.geometry.attributes.position;
    const anchors = [];
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getY(i) - .277) > .00001) continue;
      const x = Math.abs(position.getX(i));
      if (x > .046 && x < .068 && position.getZ(i) < -.052 && position.getZ(i) > -.103) anchors.push(i);
    }
    expect(anchors.length).toBeGreaterThan(48);
    const rest = new Vector3();
    const deformed = new Vector3();
    const bindSpine = loaded.scene.getObjectByName('Spine').getWorldPosition(new Vector3());
    sampleCombat('SwordSlash', [.31, .49, .525, .63].map((t) => [t, (_, joint) => {
      loaded.scene.updateMatrixWorld(true);
      const spine = joint('Spine');
      for (const i of anchors) {
        rest.fromBufferAttribute(position, i).sub(bindSpine);
        spine.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(i, deformed)));
        expect(deformed.distanceTo(rest)).toBeLessThan(.004);
      }
    }]));
  });

  it('exports solid outward-facing hands and keeps their skinned surfaces outside the hilt core', () => {
    const { position, skinIndex } = mesh.geometry.attributes;
    const triangle = mesh.geometry.index.array;
    const parents = Int32Array.from({ length: position.count }, (_, i) => i);
    const root = (i) => {
      while (i !== parents[i]) {
        parents[i] = parents[parents[i]];
        i = parents[i];
      }
      return i;
    };
    for (let i = 0; i < triangle.length; i += 3) {
      const start = root(triangle[i]);
      parents[root(triangle[i + 1])] = start;
      parents[root(triangle[i + 2])] = start;
    }
    const seeds = {};
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > -.075) continue;
      const name = mesh.skeleton.bones[skinIndex.getX(i)].name;
      if (name.startsWith('Middle3_')) seeds[name.at(-1)] ??= root(i);
    }
    expect(Object.keys(seeds)).toHaveLength(2);
    const solid = Object.values(seeds).map((id) => ({ id, volume: 0, edges: new Map(), vertices: new Set() }));
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (let i = 0; i < triangle.length; i += 3) {
      const ab = triangle[i], bc = triangle[i + 1], ca = triangle[i + 2];
      const hand = solid.find(({ id }) => id === root(ab));
      if (!hand) continue;
      a.fromBufferAttribute(position, ab);
      b.fromBufferAttribute(position, bc);
      c.fromBufferAttribute(position, ca);
      hand.volume += a.dot(b.cross(c)) / 6;
      hand.vertices.add(ab).add(bc).add(ca);
      for (const [j, k] of [[ab, bc], [bc, ca], [ca, ab]]) {
        const key = `${Math.min(j, k)}:${Math.max(j, k)}`;
        hand.edges.set(key, (hand.edges.get(key) ?? 0) + 1);
      }
    }
    for (const hand of solid) {
      expect(hand.volume).toBeGreaterThan(.00004);
      expect([...hand.edges.values()].every((count) => count === 2)).toBe(true);
    }
    for (const [name, phases] of [['SwordHold', [0, .5]], ['SwordSlash', [.31, .46, .525, .63]]]) {
      sampleCombat(name, phases.map((t) => [t, (_, joint) => {
        const sword = joint('PreviewSwordAnchor');
        loaded.scene.updateMatrixWorld(true);
        for (const hand of solid) {
          let minRadius = Infinity;
          for (const i of hand.vertices) {
            mesh.localToWorld(mesh.getVertexPosition(i, a));
            sword.worldToLocal(a);
            if (Math.abs(a.y) > .059) continue;
            minRadius = Math.min(minRadius, Math.hypot(a.x, a.z));
          }
          expect(minRadius, `${name} ${t}: skin inside the hilt`).toBeGreaterThan(.0075);
          expect(minRadius, `${name} ${t}: hand floating away from the hilt`).toBeLessThan(.011);
        }
      }]));
    }
  });

  it('carries a rigid weapon from the right palm without changing the running legs or free arm', () => {
    const run = loaded.animations.find((clip) => clip.name === 'Run');
    const armed = loaded.animations.find((clip) => clip.name === 'RunArmed');
    expect(armed.duration).toBe(run.duration);
    for (const [i, track] of run.tracks.entries()) {
      expect(armed.tracks[i].name).toBe(track.name);
      if (!track.name.includes('_R') || /Thigh|Shin|Foot/.test(track.name)) {
        expect(armed.tracks[i].values).toEqual(track.values);
      }
    }
    const positions = [];
    sampleCombat('RunArmed', Array.from({ length: 60 }, (_, i) => [i / 59, (point, joint) => {
      const hand = joint('Hand_R');
      const anchor = joint('RightWeaponAnchor');
      expect(anchor.parent).toBe(hand);
      const center = anchor.getWorldPosition(new Vector3());
      const thumb = (k) => anchor.worldToLocal(joint(`Thumb${k}_R`).getWorldPosition(new Vector3()));
      expect(thumb(2).y - thumb(1).y).toBeGreaterThan(.010);
      expect(center.distanceTo(hand.localToWorld(new Vector3(.0184, -.0474, 0)))).toBeLessThan(1e-6);
      expect(point('Spine').x - center.x).toBeGreaterThan(.16);
      expect(Math.abs(hand.quaternion.x)).toBeLessThan(.04);
      const tip = anchor.localToWorld(new Vector3(0, .56, 0));
      expect(Math.abs(tip.z - center.z)).toBeGreaterThan(.5);
      positions.push(center);
    }]));
    expect(positions[0].distanceTo(positions[30])).toBeGreaterThan(.02);
    expect(positions[0].distanceTo(positions.at(-1))).toBeLessThan(.00001);
  });

  it('plants the advancing left foot and swings the side-back blade forward and diagonally', () => {
    let chamber;
    let launch;
    let foot;
    sampleCombat('SwordSlash', [
      [.31, (point, joint) => {
        chamber = joint('PreviewSwordAnchor').localToWorld(new Vector3(0, .544, 0));
        expect(chamber.z).toBeLessThan(point('Spine').z + .06);
        expect(point('Foot_L').y - point('Foot_R').y).toBeGreaterThan(.03);
      }],
      [.417, (point, joint) => {
        foot = point('Foot_L');
        launch = joint('PreviewSwordAnchor').localToWorld(new Vector3(0, .544, 0));
      }],
      [.47, (point, joint) => {
        const tip = joint('PreviewSwordAnchor').localToWorld(new Vector3(0, .544, 0));
        expect(tip.z - point('Spine').z).toBeGreaterThan(.43);
      }],
      [.525, (point, joint) => {
        const tip = joint('PreviewSwordAnchor').localToWorld(new Vector3(0, .544, 0));
        expect(tip.z - chamber.z).toBeGreaterThan(.33);
        expect(tip.x - launch.x).toBeGreaterThan(1.10);
        expect(tip.y).toBeLessThan(launch.y - .47);
        expect(point('Foot_L').distanceTo(foot)).toBeLessThan(.003);
        expect(point('Foot_L').z - point('Foot_R').z).toBeGreaterThan(.25);
        expect(point('Motion').z).toBeGreaterThan(.13);
        expect(bendBetween(point, 'Thigh_R', 'Shin_R', 'Foot_R')).toBeLessThan(.23);
        expect(bendBetween(point, 'Thigh_L', 'Shin_L', 'Foot_L')).toBeGreaterThan(.35);
      }],
      [.75, (point) => expect(point('Foot_L').distanceTo(foot)).toBeLessThan(.003)],
    ]);
  });

  it.each([...combatClips, ...swordClips])('%s loops cleanly with support feet fixed through the motion', (name) => {
    const clip = loaded.animations.find((item) => item.name === name);
    const start = new Quaternion();
    const end = new Quaternion();
    for (const track of clip.tracks) {
      const { values } = track;
      const size = track.getValueSize();
      const last = values.length - size;
      for (let i = 0; i < size; i++) expect(values[i]).toBeCloseTo(values[last + i], 5);
      if (size !== 4) continue;
      for (let i = size; i < values.length; i += size) {
        expect(start.fromArray(values, i - size).angleTo(end.fromArray(values, i)), track.name).toBeLessThan(.70);
      }
    }
    const support = name === 'FrontKick' ? ['Foot_L'] : name === 'SwordSlash' ? ['Foot_R'] : ['Foot_R', 'Foot_L'];
    const origin = {};
    sampleCombat(name, Array.from({ length: 60 }, (_, i) => [i / 60, (point) => {
      for (const foot of support) {
        const at = point(foot);
        origin[foot] ??= at;
        expect(at.distanceTo(origin[foot]), foot).toBeLessThan(.003);
      }
    }]));
  });

  it.each(['Walk', 'Jog', 'Run', 'RunArmed', 'Jump', ...combatClips, 'SwordSlash', ...moveClips])('%s moves skinned vertices and stays above the floor', (name) => {
    const pose = loaded.animations.find((clip) => clip.name === name);
    const mixer = new AnimationMixer(loaded.scene);
    const action = mixer.clipAction(pose).setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    const out = new Vector3();
    const rest = new Vector3();
    const pos = mesh.geometry.attributes.position;
    let lowest = Infinity;
    let motion = 0;
    for (let frame = 0; frame < 24; frame++) {
      mixer.setTime(pose.duration * frame / 24);
      loaded.scene.updateMatrixWorld(true);
      for (let i = 0; i < pos.count; i += 71) {
        rest.fromBufferAttribute(pos, i);
        if (rest.y > -.07) continue;
        mesh.getVertexPosition(i, out);
        motion = Math.max(motion, out.distanceTo(rest));
        lowest = Math.min(lowest, out.y);
      }
    }
    action.stop();
    mixer.uncacheRoot(loaded.scene);
    expect(motion).toBeGreaterThan(.065);
    expect(lowest).toBeGreaterThan(-.484);
  });
});
