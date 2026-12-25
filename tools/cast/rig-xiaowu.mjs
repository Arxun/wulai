// Offline: node tools/cast/rig-xiaowu.mjs
// Joint landmarks are in the current xiaowu.glb's model space.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Matrix4, Quaternion, Vector3 } from 'three';

const source = new URL('../../public/models/hero/xiaowu.glb', import.meta.url);
const target = new URL('../../public/models/hero/xiaowu-rig.glb', import.meta.url);
// Where the blade is through each move, for the game's slash effects.
const bladeTarget = new URL('../../src/scenes/game/skills/fx/bladePaths.js', import.meta.url);
const BLADE_STEPS = 60;
// The game stands the model 1.78 m tall with its soles at 0. Set from the mesh in rig().
const stage = { metres: 1.906, floor: -.467 };
const joints = [
  ['Motion', -1, [0, 0, 0]],
  ['Hips', 0, [.010, .025, -.060]],
  ['Spine', 1, [.004, .076, -.059]],
  ['Neck', 2, [.003, .279, -.068]],
  ['Head', 3, [.011, .334, -.062]],
  ['Thigh_R', 1, [-.049, .016, -.074]],
  ['Shin_R', 5, [-.058, -.214, -.070]],
  ['Foot_R', 6, [-.063, -.403, -.094]],
  ['Thigh_L', 1, [.067, .016, -.052]],
  ['Shin_L', 8, [.086, -.214, -.033]],
  ['Foot_L', 9, [.102, -.403, -.050]],
];
const MOTION = 0;
const HIPS = 1;
const SPINE = 2;
const NECK = 3;
const HEAD = 4;
const legs = [5, 8];
const positions = joints.map(([, , xyz]) => new Vector3(...xyz));
const arms = [];
const chains = legs.map((i) => {
  const upper = positions[i + 1].clone().sub(positions[i]);
  const lower = positions[i + 2].clone().sub(positions[i + 1]);
  return { i, upper, lower, a: upper.length(), b: lower.length() };
});
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const TAU = Math.PI * 2;
const FPS = 30;
// Eye landmarks in the source mesh span a line turned ~38° toward +X.
// Spread the counter-rotation across neck and head so the hood stays put.
const NECK_YAW = -.18;
const HEAD_YAW = -.49;

const clamp = (x) => Math.min(1, Math.max(0, x));
function smooth(a, b, x) {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
}
const turn = (axis, angle) => new Quaternion().setFromAxisAngle(axis, angle);

function defineArms(ranges) {
  const append = (name, parent, xyz) => {
    const i = joints.push([name, parent, xyz]) - 1;
    positions.push(new Vector3(...xyz));
    return i;
  };
  for (const range of ranges) {
    const { side, shoulder, elbow, wrist } = range;
    const upper = append(`UpperArm_${side}`, SPINE, shoulder);
    const fore = append(`ForeArm_${side}`, upper, elbow);
    const hand = append(`Hand_${side}`, fore, wrist);
    const fingers = range.fingers.map(([name, path]) => {
      let prev = hand;
      return path.slice(0, -1).map((point, k) => {
        const i = append(`${name}${k + 1}_${side}`, prev, point);
        const motion = new Vector3(...path[k + 1]).sub(positions[i]);
        const seg = { i, prev, motion, length2: motion.lengthSq() };
        prev = i;
        return seg;
      });
    });
    arms.push({ ...range, upper, fore, handBone: hand, fingers, sign: side === 'R' ? -1 : 1 });
  }
}

function pack(weights) {
  const top = weights.sort((a, b) => b[1] - a[1]).slice(0, 4);
  while (top.length < 4) top.push([0, 0]);
  const sum = top.reduce((total, [, weight]) => total + weight, 0);
  let bytesLeft = 255;
  for (let i = 3; i > 0; i--) {
    top[i][1] = Math.floor(top[i][1] * 255 / sum);
    bytesLeft -= top[i][1];
  }
  top[0][1] = bytesLeft;
  return top.map(([joint, weight]) => [weight ? joint : 0, weight]);
}

const projected = new Vector3();
const handPoint = new Vector3();
function handWeights(arm, x, y, z) {
  handPoint.set(x, y, z);
  let best = Infinity;
  let choice;
  let amount = 0;
  for (const finger of arm.fingers) {
    for (const [k, seg] of finger.entries()) {
      const { i, motion, length2 } = seg;
      projected.copy(handPoint).sub(positions[i]);
      const t = projected.dot(motion) / length2;
      const d = projected.addScaledVector(motion, -clamp(t)).lengthSq();
      if (d < best) {
        best = d;
        choice = [finger, k];
        amount = t;
      }
    }
  }
  const [finger, k] = choice;
  const { i, prev } = finger[k];
  if (k === 0) {
    const flex = smooth(-.12, .23, amount) * (1 - smooth(.007, .012, Math.sqrt(best)));
    if (amount < .74) return pack([[arm.handBone, 1 - flex], [i, flex]]);
  } else if (amount < .26) {
    const w = smooth(-.20, .26, amount);
    return pack([[prev, 1 - w], [i, w]]);
  }
  const next = finger[k + 1];
  const w = next ? .49 * smooth(.75, 1.10, amount) : 0;
  return pack([[i, 1 - w], [next?.i ?? i, w]]);
}

function sleeveWeights(arm, y, amount) {
  const lower = 1 - smooth(arm.elbow[1] - .028, arm.elbow[1] + .029, y);
  // The sleeve rim moves with the hand; feather back to the forearm before
  // the gathered fabric so the wrist doesn't rotate out of its opening.
  const cuff = 1 - smooth(arm.wrist[1] + .004, arm.wrist[1] + .028, y);
  return [[arm.upper, amount * (1 - lower)], [arm.fore, amount * (lower - cuff)], [arm.handBone, amount * cuff]];
}

function boneWeights(x, y, z, index) {
  const part = arms.find((arm) => index >= arm.sleeve && index < arm.end);
  if (part && index >= part.hand) return handWeights(part, x, y, z);
  if (part) {
    // Only the buried inner rim stays on the jacket. The visible shoulder of
    // the sleeve rotates with the arm, instead of pulling out of the armhole.
    const buried = (1 - smooth(.070, .100, Math.abs(x)))
      * smooth(part.shoulder[1] - .040, part.shoulder[1] + .005, y);
    const follow = 1 - buried;
    return pack([[SPINE, 1 - follow], ...sleeveWeights(part, y, follow)]);
  }
  // Carry the lateral upper thigh from the hip socket; leave the trouser
  // inseam with a softer transition across the pelvis.
  const side = smooth(.018, .070, Math.abs(x - .012));
  const leg = 1 - smooth(-.157 + .063 * side, -.024 + .060 * side, y);
  const spine = (1 - leg) * smooth(.008, .238, y);
  const collar = 1 - (1 - smooth(.333, .363, y)) * (1 - smooth(-.131, -.100, z));
  const front = smooth(-.089, -.021, z);
  const neckBlend = spine * collar * smooth(.277, .320, y + .012 * front);
  // Use the source face's diagonal forward axis, not world Z. A Z-only
  // fade holds one side of the jaw back when the head turns to face forward.
  const dx = x - positions[HEAD].x;
  const dz = z - positions[HEAD].z;
  const faceDepth = .62 * dx + .785 * dz;
  const faceSide = .785 * dx - .62 * dz;
  const jaw = smooth(.303, .323, y) * smooth(.013, .029, faceDepth)
    * (1 - smooth(.043, .059, Math.abs(faceSide)));
  const head = Math.max(neckBlend * smooth(.322, .360, y + .028 * front), jaw);
  const neck = Math.max(neckBlend, head);
  const weights = [
    [HIPS, 1 - leg - spine], [SPINE, spine - neck], [NECK, neck - head], [HEAD, head],
  ];
  // The mesh is welded at the crotch. Blend left/right high in the inseam,
  // then split fully once the two trouser legs become separate surfaces.
  const width = .009 + .043 * smooth(-.184, -.088, y);
  const left = smooth(.012 - width, .012 + width, x);
  const shin = 1 - smooth(-.240, -.190, y);
  const foot = 1 - smooth(-.427, -.382, y);
  for (const [k, p] of [[legs[0], leg * (1 - left)], [legs[1], leg * left]]) {
    weights.push([k, p * (1 - shin)], [k + 1, p * (shin - foot)], [k + 2, p * foot]);
  }
  const arm = arms[x > 0 ? 1 : 0];
  if (arm) {
    // The deltoid cloth shares the socket's rotation. Falloff is measured from
    // the joint, so the collar and the lower side of the jacket stay put.
    const radial = Math.hypot(Math.abs(x) - Math.abs(arm.shoulder[0]), z - arm.shoulder[2]);
    const dy = y - arm.shoulder[1];
    const shoulder = .97 * (1 - smooth(.032, .078, radial))
      * smooth(-.105, -.028, dy) * (1 - smooth(.004, .026, dy));
    if (shoulder > 0) {
      for (const weight of weights) weight[1] *= 1 - shoulder;
      weights.push([arm.upper, shoulder]);
    }
  }
  return pack(weights);
}

function newPose() {
  const rotations = joints.map(() => new Quaternion());
  rotations[NECK].copy(turn(Y, NECK_YAW));
  rotations[HEAD].copy(turn(Y, HEAD_YAW));
  return { motion: new Vector3(), rotations };
}

function hipCenter(pose, i) {
  return positions[i].clone().sub(positions[HIPS])
    .applyQuaternion(pose.rotations[HIPS]).add(positions[HIPS]);
}

function ankleGoal(i, dy, dz) {
  return positions[i + 2].clone().add(new Vector3(0, dy, dz));
}

function reachThroughBend(a, b, from, to, blend) {
  // Near full extension a linear change in distance produces a sharp change
  // in joint angle. Ease the bend itself so the last few degrees don't snap.
  const bend = (d) => Math.acos(Math.max(-1, Math.min(1, (d * d - a * a - b * b) / (2 * a * b))));
  const start = bend(from);
  const angle = start + (bend(to) - start) * blend;
  return Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(angle));
}

function plantLeg(pose, { i, upper, lower, a, b }, goal, footYaw = 0, reachOverride) {
  const hip = hipCenter(pose, i).add(pose.motion);
  const dir = goal.clone().sub(hip);
  const reach = reachOverride ?? Math.min(dir.length(), a + b - .00005);
  dir.normalize();
  const kneeDistance = (a * a + reach * reach - b * b) / (2 * reach);
  const bend = Z.clone().addScaledVector(dir, -Z.dot(dir)).normalize();
  const thigh = dir.clone().multiplyScalar(kneeDistance)
    .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - kneeDistance * kneeDistance)));
  const shin = dir.multiplyScalar(reach).sub(thigh);
  const qThigh = new Quaternion().setFromUnitVectors(upper.clone().normalize(), thigh.normalize());
  const qShin = new Quaternion().setFromUnitVectors(lower.clone().normalize(), shin.normalize());
  pose.rotations[i].copy(pose.rotations[HIPS]).invert().multiply(qThigh);
  pose.rotations[i + 1].copy(qThigh).invert().multiply(qShin);
  // Cancel the shin's world rotation and set shoe heading around the vertical
  // axis. This rotates the toe without changing the planted sole's height.
  pose.rotations[i + 2].copy(qShin).invert().multiply(turn(Y, footYaw));
}

const walking = { duration: 1.2, stance: .63, span: .18, lift: .044, lower: .004, bob: .004, lean: .042, yaw: .046, roll: .014, narrow: .25 };
const jogging = { duration: .78, stance: .46, span: .198, lift: .086, lower: .006, bob: .010, lean: .072, yaw: .047, roll: .020, narrow: .31 };
// Athletic run on clean local skeleton axes (Walk/Jog keep gait() below untouched):
// wide forward stride with open scissor timing, moderate rear heel kick with sole flipping upward, level Walk-like head.
const running = {
  duration: .64, stance: 0.3586, span: 0.2013, narrow: 0.2814, lower: 0.0053, bob: 0.0067, drop: 0.0881, band: 0.0385,
  lean: 0.1359, yaw: 0.0111, roll: 0.001, spineYaw: 0.0223,
  k1: 0.0845, k2: 0.2024, k3: 0.6552, zKick1: -0.3331, zKick2: -0.2351, zApproach: 0.2725,
  lift1: 0.1958, lift2: 0.1939, lift3: 0.1195,
  aOff: 0.0121, aKick1: 0.4938, aKick2: 0.7534, aRec: -0.2552, aPre: -0.0795,
  swBack: 0.9607, swFwd: -0.4972, elBack: 1.4485, elFwd: 1.0997, apart: 0.05,
};

// Smooth cosine-interpolated piecewise curve on knots [[u, value], ...] -> C1 continuous, bounded between knot values.
function cosineKnots(knots, u) {
  if (u <= knots[0][0]) return knots[0][1];
  for (let i = 0; i < knots.length - 1; i++) {
    const [u0, v0] = knots[i], [u1, v1] = knots[i + 1];
    if (u <= u1) {
      const t = (u - u0) / Math.max(1e-6, u1 - u0);
      return v0 + (v1 - v0) * (.5 - .5 * Math.cos(Math.PI * t));
    }
  }
  return knots[knots.length - 1][1];
}

// Piecewise cubic Hermite on knots [[s, value, tangent|null], ...] with s in [0, 1]; non-overshooting secant interior tangents.
function hermiteKnots(knots, sRaw) {
  const s = clamp(sRaw);
  for (let i = 0; i < knots.length - 1; i++) {
    const [s0, v0, m0raw] = knots[i], [s1, v1, m1raw] = knots[i + 1];
    if (s <= s1 || i === knots.length - 2) {
      const h = Math.max(1e-6, s1 - s0);
      const sec = (v1 - v0) / h;
      let m0 = m0raw != null ? m0raw : sec;
      let m1 = m1raw != null ? m1raw : sec;
      if (m0raw == null) m0 = Math.abs(m0) > Math.abs(sec) * 2.5 ? sec * 2.5 : m0;
      if (m1raw == null) m1 = Math.abs(m1) > Math.abs(sec) * 2.5 ? sec * 2.5 : m1;
      const t = clamp((s - s0) / h), t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * h * m1;
    }
  }
  return knots[knots.length - 1][1];
}

function runFootGoal(i, cycle, cfg) {
  const goal = ankleGoal(i, 0, 0);
  goal.x += (positions[HIPS].x - goal.x) * cfg.narrow;
  const D = cfg.stance;
  if (cycle <= D) {
    goal.z += cfg.span * (1 - 2 * cycle / D);
    return goal;
  }
  const s = (cycle - D) / (1 - D);
  const stanceSlopeS = -2 * cfg.span * (1 - D) / D;
  const { k1, k2, k3 } = cfg;
  const zKnots = [
    [0, -cfg.span, stanceSlopeS], [k1, cfg.zKick1, null], [k2, cfg.zKick2, null],
    [k3, cfg.zApproach, null], [1, cfg.span, stanceSlopeS],
  ];
  const yKnots = [
    [0, 0, null], [k1, cfg.lift1, null], [k2, cfg.lift2, 0], [k3, cfg.lift3, null], [1, 0, null],
  ];
  goal.z += hermiteKnots(zKnots, s);
  goal.y += Math.max(0, hermiteKnots(yKnots, s));
  return goal;
}

function computeRunMotionYRaw(phase, cfg) {
  const p = newPose();
  p.rotations[HIPS].copy(turn(Y, cfg.yaw * Math.cos(TAU * phase))).multiply(turn(Z, cfg.roll * Math.sin(TAU * phase)));
  const bob = -cfg.lower - cfg.bob * (1 + Math.cos(TAU * phase * 2)) * .5;
  let target = bob;
  for (const [j, { i, a, b }] of chains.entries()) {
    const goal = runFootGoal(i, (phase + .5 * j) % 1, cfg);
    const hip = hipCenter(p, i);
    const dx = goal.x - hip.x, dz = goal.z - hip.z;
    const reachY = Math.sqrt(Math.max(0, (a + b - .001) ** 2 - dx * dx - dz * dz));
    target = softMin(target, goal.y + reachY - hip.y);
  }
  return Math.max(target, bob - cfg.drop);
}

// Walk's exact mean Neck & Head world quaternions: pure yaw calibration with near-zero roll, so a forward-leaning
// torso never tilts the head sideways through Ry(yaw) x Rx(lean) coupling. Computed once on demand.
let walkHeadRefs = null;
function getWalkHeadRefs() {
  if (walkHeadRefs) return walkHeadRefs;
  const cfg = walking;
  const sumN = new Quaternion(0, 0, 0, 1), sumH = new Quaternion(0, 0, 0, 1);
  const M = 64;
  for (let i = 0; i < M; i++) {
    const phase = i / M, wave = Math.sin(TAU * phase), lead = Math.cos(TAU * phase);
    const qHips = turn(Y, cfg.yaw * lead).multiply(turn(Z, cfg.roll * wave));
    const qSpine = qHips.clone().multiply(turn(X, cfg.lean).multiply(turn(Y, -.076 * lead)));
    const qNeck = qSpine.clone().multiply(turn(Y, NECK_YAW).multiply(turn(X, -cfg.lean * .45)));
    const qHead = qNeck.clone().multiply(turn(Y, HEAD_YAW).multiply(turn(Y, .026 * lead)));
    if (i === 0) { sumN.copy(qNeck); sumH.copy(qHead); } else {
      if (qNeck.dot(sumN) < 0) qNeck.set(-qNeck.x, -qNeck.y, -qNeck.z, -qNeck.w);
      if (qHead.dot(sumH) < 0) qHead.set(-qHead.x, -qHead.y, -qHead.z, -qHead.w);
      sumN.slerp(qNeck, 1 / (i + 1));
      sumH.slerp(qHead, 1 / (i + 1));
    }
  }
  walkHeadRefs = { neck: sumN.normalize(), head: sumH.normalize() };
  return walkHeadRefs;
}

// Circularly smoothed pelvis height ring; applied BEFORE leg IK so planted ankles stay locked to their ground targets.
let runMotionYRing = null;
function runGait(phase) {
  const cfg = running;
  if (!runMotionYRing) {
    const N = 128;
    let a = Array.from({ length: N }, (_, i) => computeRunMotionYRaw(i / N, cfg));
    for (let pass = 0; pass < 2; pass++) a = a.map((_, i) => (a[(i - 1 + N) % N] + 2 * a[i] + a[(i + 1) % N]) / 4);
    // Anchor the pelvis peak (mid-stance extension) and compress only downward dips into the bob budget.
    const lo = Math.min(...a), hi = Math.max(...a), band = cfg.band;
    if (hi - lo > band) { const k = band / (hi - lo); a = a.map((v) => hi - (hi - v) * k); }
    runMotionYRing = a;
  }
  const uRing = ((phase % 1) + 1) % 1, N = runMotionYRing.length;
  const posR = uRing * N, i0 = Math.floor(posR) % N, i1 = (i0 + 1) % N, f = posR - Math.floor(posR);
  const motionY = runMotionYRing[i0] * (1 - f) + runMotionYRing[i1] * f;

  const p = newPose();
  const wave = Math.sin(TAU * phase), lead = Math.cos(TAU * phase);
  p.motion.y = motionY;
  p.rotations[HIPS].copy(turn(Y, cfg.yaw * lead)).multiply(turn(Z, cfg.roll * wave));
  p.rotations[SPINE].copy(turn(X, cfg.lean)).multiply(turn(Y, -cfg.spineYaw * lead));
  // World-space head/neck targets from Walk -> zero lateral head tilt regardless of spine lean.
  const refs = getWalkHeadRefs();
  const qSpineWorld = p.rotations[HIPS].clone().multiply(p.rotations[SPINE]);
  p.rotations[NECK].copy(qSpineWorld).invert().multiply(refs.neck).normalize();
  const qNeckWorld = qSpineWorld.clone().multiply(p.rotations[NECK]);
  p.rotations[HEAD].copy(qNeckWorld).invert().multiply(refs.head).normalize();

  const D = cfg.stance;
  const cycles = chains.map((_, j) => (phase + .5 * j) % 1);
  const goals = chains.map(({ i }, j) => runFootGoal(i, cycles[j], cfg));
  chains.forEach((chain, j) => {
    plantLeg(p, chain, goals[j]);
    const i = chain.i, cycle = cycles[j];
    const qShinWorld = p.rotations[HIPS].clone().multiply(p.rotations[i]).multiply(p.rotations[i + 1]).normalize();
    // Flat sole throughout stance; pure local sagittal flex in swing (no sideways ankle roll or twist).
    const wFull = D + (1 - D) * .18, wOut0 = .86, wOut1 = .97;
    const swingBlend = cycle <= D ? 0 : cycle < wFull ? clamp((cycle - D) / (wFull - D)) : cycle < wOut0 ? 1 : clamp((wOut1 - cycle) / (wOut1 - wOut0));
    const smoothW = swingBlend * swingBlend * (3 - 2 * swingBlend);
    const uSw = clamp((cycle - D) / (1 - D));
    const localFlex = hermiteKnots([
      [0, cfg.aOff, 0], [cfg.k1, cfg.aKick1, null], [cfg.k2, cfg.aKick2, 0], [cfg.k3, cfg.aRec, null], [1, cfg.aPre, 0],
    ], uSw);
    const qFootFlat = turn(Y, footYawCorrection[j]);
    const qFootSwingWorld = qShinWorld.clone().multiply(turn(Y, footYawCorrection[j] * .5)).multiply(turn(X, localFlex));
    const qFootWorld = qFootFlat.clone().slerp(qFootSwingWorld, smoothW).normalize();
    p.rotations[i + 2].copy(qShinWorld).invert().multiply(qFootWorld).normalize();
  });

  // Counter-swing arms: u = same-side leg phase (leg forward at u=0 -> same-side arm back with swing > 0).
  for (const arm of arms) {
    const u = ((phase + (arm.sign < 0 ? 0 : .5)) % 1 + 1) % 1;
    const swing = cosineKnots([[0, cfg.swBack], [.5, cfg.swFwd], [1, cfg.swBack]], u);
    const elbow = cosineKnots([[0, cfg.elBack], [.5, cfg.elFwd], [1, cfg.elBack]], u);
    poseArm(p, arm, { swing, elbow, apart: cfg.apart, wrist: .05, curl: .6 });
  }
  return p;
}

function armedRunGait(phase) {
  return carryArm(runGait(phase), phase, 1, true);
}

// In the source mesh the shoes already point ~12° and ~10° outward;
// compensate most of that baked-in angle while walking/running.
const footYawCorrection = [.165, -.139];

function gaitFootGoal(i, cycle, cfg) {
  const goal = ankleGoal(i, 0, 0);
  goal.x += (positions[HIPS].x - goal.x) * cfg.narrow;
  if (cycle <= cfg.stance) {
    goal.z += cfg.span * (1 - 2 * cycle / cfg.stance);
    return goal;
  }
  const step = (cycle - cfg.stance) / (1 - cfg.stance);
  // Match horizontal velocity across both foot contacts.
  const tangent = -2 * cfg.span * (1 - cfg.stance) / cfg.stance;
  const arc = cfg.span * (6 * step * step - 4 * step ** 3 - 1)
    + tangent * (2 * step ** 3 - 3 * step * step + step);
  // Running lifts the heel quickly after toe-off and comes down gently near
  // landing. A walk keeps the symmetric, softer swing arc.
  const liftPhase = step ** (cfg.liftExp ?? 1);
  goal.y += cfg.lift * Math.sin(Math.PI * liftPhase) ** 1.4;
  goal.z += arc;
  return goal;
}

function softMin(a, b, k = .007) {
  const low = Math.min(a, b);
  return low - k * Math.log1p(Math.exp(-Math.abs(a - b) / k));
}

function lowerPelvisToReachFeet(pose, goals, airborneFoot = -1, maxDrop = Infinity) {
  const bob = pose.motion.y;
  let target = pose.motion.y;
  for (const [j, { i, a, b }] of chains.entries()) {
    // A swinging foot is allowed to fold. Pulling the pelvis down to reach it
    // keeps the standing leg in a permanent crouch.
    if (j === airborneFoot || goals[j] == null) continue;
    const goal = goals[j];
    const hip = hipCenter(pose, i);
    const dx = goal.x - hip.x - pose.motion.x;
    const dz = goal.z - hip.z - pose.motion.z;
    const reachY = Math.sqrt(Math.max(0, (a + b - .001) ** 2 - dx * dx - dz * dz));
    const limit = goal.y + reachY - hip.y;
    // Soft envelope: no pop when one foot hands over to the other.
    target = softMin(target, limit);
  }
  // A long running stride must not yo-yo the whole body twice a cycle.
  pose.motion.y = Math.max(target, bob - maxDrop);
}

function poseArm(p, arm, { swing = 0, elbow = .08, apart = .05, wrist = 0, curl = .12 } = {}) {
  p.rotations[arm.upper].copy(turn(Z, arm.sign * apart)).multiply(turn(X, swing));
  p.rotations[arm.fore].copy(turn(X, -elbow));
  p.rotations[arm.handBone].copy(turn(Y, arm.sign * wrist));
  for (const [k, digit] of arm.fingers.entries()) {
    const flex = curl * (k === 0 ? .50 : .90 + k * .05);
    for (const [j, { i }] of digit.entries()) {
      p.rotations[i].copy(turn(Z, -arm.sign * flex * (j === 1 ? 1.15 : .84)));
      if (k === 0 && j === 0) p.rotations[i].multiply(turn(Y, arm.sign * flex * .5));
    }
  }
}

function gait(phase, cfg) {
  const p = newPose();
  const wave = Math.sin(TAU * phase);
  const lead = Math.cos(TAU * phase);
  const run = cfg === running;
  p.motion.y = -cfg.lower - cfg.bob * (1 + Math.cos(TAU * phase * 2)) * .5;
  p.rotations[HIPS].copy(turn(Y, cfg.yaw * lead)).multiply(turn(Z, cfg.roll * wave));
  p.rotations[SPINE].copy(turn(X, cfg.lean)).multiply(turn(Y, -(run ? .085 : .076) * lead));
  if (run) p.rotations[SPINE].multiply(turn(Z, -cfg.roll * .55 * wave));
  p.rotations[NECK].multiply(turn(X, -cfg.lean * .45));
  p.rotations[HEAD].multiply(turn(Y, .026 * lead));
  if (run) p.rotations[HEAD].multiply(turn(X, -cfg.lean * .30));
  const cycles = chains.map((_, j) => (phase + .5 * j) % 1);
  const goals = chains.map(({ i }, j) => gaitFootGoal(i, cycles[j], cfg));
  const drop = run ? .036 : cfg === walking ? .052 : .04;
  // Use both foot goals, not just the planted one: the trailing foot handing
  // off at toe-off must not make the pelvis pop upward in a single frame.
  lowerPelvisToReachFeet(p, goals, -1, drop);
  chains.forEach((chain, j) => plantLeg(p, chain, goals[j], footYawCorrection[j]));
  const jog = cfg === jogging;
  for (const arm of arms) {
    const runBeat = -arm.sign * Math.cos(TAU * (phase - .018));
    if (run) {
      const forward = Math.max(0, -runBeat);
      poseArm(p, arm, {
        swing: .58 * runBeat + .10,
        elbow: 1.22 - .16 * runBeat,
        apart: .060 - .028 * forward,
        wrist: .06 * wave,
        curl: .66,
      });
      continue;
    }
    const beat = -arm.sign * lead;
    poseArm(p, arm, { swing: beat * (jog ? .30 : .18), elbow: (jog ? .29 : .13) + .05 * beat,
      apart: jog ? .08 : .045, wrist: .04 * wave, curl: jog ? .29 : .16 });
  }
  return p;
}

function carryArm(p, phase, stride = 1, run = false) {
  const right = arms[0];
  const beat = Math.cos(TAU * (phase - (run ? .015 : 0))) * stride;
  // The left arm keeps the gait's counter-swing. The right hand keeps one
  // grip outside the hip, close to the armed run, instead of a two-hand guard.
  if (run) {
    // Keep the right shoulder settled against the torso (no outward abduction shelf); clear the hip with a slight
    // outward forearm bend at the elbow instead of flaring the upper arm from the shoulder socket.
    poseArm(p, right, { swing: .15 + .15 * beat, elbow: .58 - .05 * beat, apart: .035 });
    p.rotations[right.fore].multiply(turn(Z, right.sign * .24));
    p.rotations[right.handBone].copy(turn(X, .04 + .02 * beat));
  } else {
    poseArm(p, right, { swing: .16 + .10 * beat, elbow: .58 - .08 * beat, apart: .19 });
    p.rotations[right.handBone].copy(turn(X, .04 + .025 * beat));
  }
  poseSwordFingers(p, right);
  return p;
}

function armedGait(phase, cfg) {
  return carryArm(gait(phase, cfg), phase, cfg === walking ? .35 : cfg === jogging ? .7 : 1, cfg === running);
}

function armedIdle(phase) {
  return carryArm(idle(phase), 0, 0);
}

function idle(phase) {
  const p = newPose();
  const v = Math.sin(phase * TAU);
  p.rotations[SPINE].copy(turn(X, .008 * v));
  for (const arm of arms) poseArm(p, arm, { swing: .008 * v, elbow: .035, apart: -.012 });
  return p;
}

function look(t) {
  const p = idle(t);
  const yaw = Math.sin(TAU * t) * .52;
  const nod = (1 - Math.cos(2 * TAU * t)) * .095;
  p.rotations[NECK].multiply(turn(Y, .24 * yaw)).multiply(turn(X, .36 * nod));
  p.rotations[HEAD].multiply(turn(Y, .76 * yaw)).multiply(turn(X, .64 * nod));
  return p;
}

function hands(t) {
  const p = idle(t);
  const up = smooth(.02, .25, t) * (1 - smooth(.76, 1, t));
  const fold = smooth(.27, .49, t) * (1 - smooth(.58, .78, t));
  for (const arm of arms) poseArm(p, arm, {
    swing: -.42 * up, elbow: .065 + .62 * up, apart: .035 + .15 * up,
    wrist: .50 * up, curl: .05 + .62 * fold,
  });
  p.rotations[NECK].multiply(turn(X, .12 * up));
  p.rotations[HEAD].multiply(turn(X, .13 * up));
  return p;
}

function jump(t) {
  const p = newPose();
  const rise = .30;
  const contact = .75;
  const air = clamp((t - rise) / (contact - rise));
  const lift = .143 * 4 * air * (1 - air);
  const crouch = smooth(0, .20, t) * (1 - smooth(.20, rise, t));
  const land = smooth(.71, .82, t) * (1 - smooth(.82, 1, t));
  const flex = Math.max(crouch, land * .8);
  p.motion.y = lift - .081 * flex - .016 * Math.sin(Math.PI * air);
  p.motion.z = -.028 * flex;
  p.rotations[SPINE].copy(turn(X, .20 * flex + .041 * Math.sin(Math.PI * air)));
  p.rotations[NECK].multiply(turn(X, -.10 * flex));
  const settle = Math.max(flex, Math.sin(Math.PI * air));
  for (const [i, chain] of chains.entries()) {
    // At the clip endpoints preserve the planted bind stance, not the IK bend.
    if (settle <= 0.00001) continue;
    const tuck = Math.sin(Math.PI * air);
    plantLeg(p, chain, ankleGoal(chain.i, lift + .022 * tuck, (i ? .031 : -.022) * tuck));
    const k = smooth(0, .18, settle);
    for (let n = chain.i; n <= chain.i + 2; n++) p.rotations[n].slerp(new Quaternion(), 1 - k);
  }
  for (const arm of arms) {
    const swing = .23 * flex - .48 * Math.sin(Math.PI * air);
    poseArm(p, arm, { swing, elbow: .07 + .22 * settle, apart: .038 + .08 * settle, curl: .19 + .18 * settle });
  }
  return p;
}

// Combat showcase poses, in the bind spine's coordinate system (+Z forward).
// Keyframes describe where a wrist should land; the elbow follows a bend
// plane instead of swinging through the chest on the way to that target.
const grip = (x, y, z, curl = .78) => ({ at: [x, y, z], curl });
const straightFist = (x, y, z) => ({ ...grip(x, y, z), extension: 1 });
const palm = (x, y, z, direction, normal, curl = .10) => ({ at: [x, y, z], direction, normal, curl });
const guardR = grip(-.112, .215, .126);
const guardL = grip(.112, .213, .128);
const throatR = palm(-.063, .224, .123, [.30, .88, .22], [1, -.26, .2], .24);
const throatL = palm(.063, .224, .123, [-.30, .88, .22], [-1, -.26, .2], .24);
const ready = { right: guardR, left: guardL, drop: .027 };
const frame = (t, pose = {}) => ({ t, ...pose });

const combatClips = [
  ['Straight', 1.24, [
    frame(0), frame(.19, ready),
    frame(.29, { ...ready, turn: -.37, lean: -.05, z: -.039, right: grip(-.150, .151, .023) }),
    frame(.43, { ...ready, turn: .47, lean: .16, z: .060, right: straightFist(-.084, .267, .251), left: grip(.133, .193, .096) }),
    frame(.47, { ...ready, turn: .45, lean: .14, z: .059, right: straightFist(-.085, .263, .248), left: grip(.127, .199, .100) }),
    frame(.55, { ...ready, turn: .24, lean: .09, z: .034, right: grip(-.092, .220, .170) }),
    frame(.70, ready), frame(.91), frame(1),
  ], true],
  ['Hook', 1.46, [
    frame(0), frame(.17, ready),
    frame(.37, { ...ready, turn: .49, lean: -.05, x: .025, z: -.025, left: grip(.248, .201, .007) }),
    frame(.47, { ...ready, turn: -.09, lean: .07, left: grip(.243, .255, .129) }),
    frame(.58, { ...ready, turn: -.57, lean: .12, x: -.034, z: .032,
      left: grip(-.046, .263, .114), right: grip(-.130, .176, .111) }),
    frame(.77, ready), frame(.94), frame(1),
  ], true],
  ['FrontKick', 1.6, [
    frame(0), frame(.18, ready),
    frame(.345, { ...ready, x: .054, turn: -.15, hipTurn: -.30, lean: -.12, z: -.023, foot: [.241, .103, -.34] }),
    frame(.465, { ...ready, x: .059, turn: .22, hipTurn: .51, lean: -.28, z: .039, foot: [.385, .535, -.88],
      right: grip(-.181, .124, .030), left: grip(.156, .227, .121) }),
    frame(.51, { ...ready, x: .057, turn: .18, hipTurn: .47, lean: -.25, z: .034, foot: [.375, .513, -.83],
      right: grip(-.172, .138, .046), left: grip(.148, .227, .121) }),
    frame(.65, { ...ready, x: .047, turn: -.10, hipTurn: -.18, lean: -.10, foot: [.221, .109, -.30] }),
    frame(.80, ready), frame(.95), frame(1),
  ]],
  ['SealCast', 1.92, [
    frame(0),
    frame(.25, { drop: .023, turn: -.16, right: throatR, left: throatL }),
    frame(.43, { drop: .029, turn: -.22, lean: -.06, z: -.021,
      right: palm(-.097, .226, .068, [.08, .93, .12], [.92, -.17, .30], .32), left: throatL }),
    frame(.57, { drop: .030, turn: .22, lean: .12, z: .038,
      right: palm(-.092, .220, .184, [.09, .88, .35], [0, -.38, 1], .05), left: throatL }),
    frame(.68, { drop: .025, turn: .19, lean: .09, z: .031,
      right: palm(-.098, .213, .177, [.09, .88, .35], [0, -.38, 1], .08), left: throatL }),
    frame(.81, { drop: .017, right: throatR, left: throatL }), frame(.98), frame(1),
  ]],
  ['MountainCast', 2.92, [
    frame(0),
    frame(.19, { drop: .030, right: throatR, left: throatL }),
    frame(.39, { drop: .059, lean: .08, z: -.022,
      right: palm(-.177, .131, .103, [.40, .15, .95], [0, 1, -.1], .22),
      left: palm(.177, .131, .103, [-.40, .15, .95], [0, 1, -.1], .22) }),
    frame(.56, { drop: .036, lean: -.11,
      right: palm(-.115, .366, .099, [.24, .95, .18], [.92, -.22, .3], .10),
      left: palm(.115, .366, .099, [-.24, .95, .18], [-.92, -.22, .3], .10) }),
    frame(.68, { drop: .053, lean: .15, z: .041,
      right: palm(-.138, .237, .178, [.12, .95, .18], [0, -.18, 1], .05),
      left: palm(.138, .237, .178, [-.12, .95, .18], [0, -.18, 1], .05) }),
    frame(.76, { drop: .042, lean: .12, z: .034,
      right: palm(-.153, .220, .171, [.12, .95, .18], [0, -.18, 1], .08),
      left: palm(.153, .220, .171, [-.12, .95, .18], [0, -.18, 1], .08) }),
    frame(.97), frame(1),
  ]],
];

function handBasis(direction, normal) {
  const y = direction.clone().negate().normalize();
  const z = normal.clone().cross(y).normalize();
  const x = y.clone().cross(z);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}

function poseGrip(p, arm, curl, amount = 1, tuckThumb = false) {
  for (const [k, digit] of arm.fingers.entries()) {
    const flex = curl * (k === 0 ? .50 : .90 + k * .05);
    for (const [j, { i }] of digit.entries()) {
      const joint = turn(Z, -arm.sign * flex * (j === 1 ? 1.15 : .84));
      if (k === 0 && j === 0) joint.multiply(turn(Y, arm.sign * flex * .5));
      // The thumb lies over the closed fingers instead of sticking up.
      if (k === 0 && tuckThumb) joint.multiply(turn(X, [.78, .38, .16][j]));
      p.rotations[i].slerp(joint, amount);
    }
  }
}

function poseCombatArm(p, arm, from, to, blend) {
  if (!from && !to) return;
  const a = from ?? to;
  const b = to ?? from;
  const mix = (x, y) => x + (y - x) * blend;
  const shoulder = positions[arm.upper];
  const upper = positions[arm.fore].clone().sub(shoulder);
  const lower = positions[arm.handBone].clone().sub(positions[arm.fore]);
  const fromGoal = new Vector3(...a.at).sub(shoulder);
  const toGoal = new Vector3(...b.at).sub(shoulder);
  const goal = fromGoal.clone().lerp(toGoal, blend);
  const u = upper.length();
  const l = lower.length();
  // Keep a small bend at full reach; only the straight punch requests near-lockout.
  const limit = (hand) => u + l - (hand.extension ? .00012 : .002);
  const reach = a.extension || b.extension
    ? reachThroughBend(u, l, Math.min(fromGoal.length(), limit(a)), Math.min(toGoal.length(), limit(b)), blend)
    : Math.min(goal.length(), limit(a));
  const axis = goal.normalize();
  const hint = new Vector3(arm.sign * .75, -1, -.36);
  const bend = hint.addScaledVector(axis, -hint.dot(axis)).normalize();
  const projection = (u * u + reach * reach - l * l) / (2 * reach);
  const elbow = bend.multiplyScalar(Math.sqrt(Math.max(0, u * u - projection ** 2)))
    .addScaledVector(axis, projection);
  const fore = axis.clone().multiplyScalar(reach).sub(elbow).normalize();
  const upperQ = new Quaternion().setFromUnitVectors(upper.normalize(), elbow.normalize());
  const foreQ = new Quaternion().setFromUnitVectors(lower.normalize().applyQuaternion(upperQ), fore).multiply(upperQ);

  const bindNormal = new Vector3(-arm.sign, 0, 0);
  const bindHand = handBasis(arm.fingers[2][0].motion, bindNormal).invert();
  const wrist = ({ direction, normal, rotation }) => rotation ?? handBasis(
    direction ? new Vector3(...direction) : fore,
    normal ? new Vector3(...normal) : new Vector3(-arm.sign, -.36, 0),
  ).multiply(bindHand);

  const amount = !from ? blend : !to ? 1 - blend : 1;
  p.rotations[arm.upper].slerp(upperQ, amount);
  p.rotations[arm.fore].slerp(upperQ.clone().invert().multiply(foreQ), amount);
  p.rotations[arm.handBone].slerp(foreQ.clone().invert().multiply(wrist(a).slerp(wrist(b), blend)), amount);
  poseGrip(p, arm, mix(a.curl, b.curl), amount);
}

function combatPose(t, frames, closedFists = false) {
  const next = frames.findIndex((key) => key.t >= t && key.t > 0);
  const a = frames[next - 1];
  const b = frames[next];
  const k = smooth(a.t, b.t, t);
  const mix = (x = 0, y = 0) => x + (y - x) * k;
  const p = idle(0);
  const yaw = mix(a.turn, b.turn);
  const hipYaw = mix(a.hipTurn ?? (a.turn ?? 0) * .39, b.hipTurn ?? (b.turn ?? 0) * .39);
  const lean = mix(a.lean, b.lean);
  p.motion.set(mix(a.x, b.x), -mix(a.drop, b.drop), mix(a.z, b.z));
  p.rotations[HIPS].copy(turn(Y, hipYaw));
  p.rotations[SPINE].copy(turn(Y, yaw - hipYaw)).multiply(turn(X, lean));
  p.rotations[NECK].multiply(turn(Y, -.40 * yaw)).multiply(turn(X, -.32 * lean));
  p.rotations[HEAD].multiply(turn(Y, -.43 * yaw));

  const [aY, aZ, aPitch] = a.foot ?? [];
  const [bY, bZ, bPitch] = b.foot ?? [];
  const kickY = mix(aY, bY);
  const goals = [ankleGoal(legs[0], kickY, mix(aZ, bZ)), ankleGoal(legs[1], 0, 0)];
  // A reaching kick must not drag the body down toward its airborne ankle.
  lowerPelvisToReachFeet(p, goals, kickY > 0 ? 0 : -1);
  const [kick, support] = chains;
  let kickReach;
  if (aY > 0 && bY > 0) {
    const hip = hipCenter(p, kick.i).add(p.motion);
    const reach = (y, z) => Math.min(ankleGoal(kick.i, y, z).distanceTo(hip), kick.a + kick.b - .00005);
    kickReach = reachThroughBend(kick.a, kick.b, reach(aY, aZ), reach(bY, bZ), k);
  }
  plantLeg(p, kick, goals[0], 0, kickReach);
  plantLeg(p, support, goals[1]);
  p.rotations[legs[0] + 2].multiply(turn(X, mix(aPitch, bPitch)));
  for (const arm of arms) {
    const side = arm.sign < 0 ? 'right' : 'left';
    poseCombatArm(p, arm, a[side], b[side], k);
    if (closedFists) poseGrip(p, arm, 1.11, 1, true);
  }
  return p;
}

// Sword and both hand contacts share one authored frame under Spine.
// In its local coordinates +Y points to the blade, X crosses the guard.
// Keys specify the hilt center, blade direction, guard facing and R/L elbow
// poles. Both grips keep the same clock angle on the handle for the whole clip.
const SWORD_READY = [[.005, .179, .155], [.080, .948, .307], [-.025, -.306, .952], [-.007, -.460]];
const swordGuard = { sword: SWORD_READY, drop: .023, turn: -.09, lean: .035 };
const swordHold = [
  frame(0, swordGuard),
  frame(.5, { ...swordGuard, sword: [[.003, .185, .157], ...SWORD_READY.slice(1)], lean: .048, drop: .019 }),
  frame(1, swordGuard),
];
const swordSlash = [
  frame(0, swordGuard),
  frame(.17, { sword: [[-.066, .216, .140], [-.437, .899, -.021], [-.249, -.098, .963], [.481, .087]], turn: -.36,
    drop: .044, z: .013, step: [.035, .064] }),
  frame(.31, { sword: [[-.096, .264, .115], [-.461, .757, -.463], [-.444, .255, .859], [.620, .422]], turn: -.57,
    drop: .046, z: .028, step: [.044, .186] }),
  frame(.415, { sword: [[-.087, .234, .176], [-.525, .820, .230], [-.068, -.309, .949], [.260, .042]], turn: -.34,
    drop: .032, x: .013, z: .071, lean: .085, step: [0, .265] }),
  frame(.525, { sword: [[.014, .132, .137], [.800, .249, .546], [-.351, -.543, .763], [-1.120, -1.065]], turn: .60,
    drop: .021, x: .039, z: .155, lean: .24, step: [0, .265] }),
  frame(.63, { sword: [[.059, .131, .109], [.884, .312, .314], [-.137, -.475, .868], [-1.010, -1.170]], turn: .70,
    drop: .028, x: .039, z: .157, lean: .20, step: [0, .265] }),
  frame(.76, { sword: [[.048, .116, .114], [.684, .448, .576], [-.194, -.649, .736], [-.730, -.930]], turn: .21,
    drop: .046, x: .027, z: .076, lean: .13, step: [0, .265] }),
  frame(.88, { sword: [[.049, .164, .155], [.378, .809, .451], [-.053, -.467, .883], [-.368, -.633]], turn: -.01,
    drop: .035, z: .035, lean: .07, step: [.040, .122] }),
  frame(1, swordGuard),
];

// Game attacks. Each clip is one move from combatMoves.js and its key times are
// that move's progress, so the blade lands inside the move's strike window.
// `facing` is the way the edge travels; the game turns the weapon mesh so its
// cutting edge points there.
const rad = (deg) => deg * Math.PI / 180;
// Elbow angles for moves are solved by the bake (see solveGrip); these only
// fill the slot the hand-keyed clips use.
const CHOP_POLES = [-.05, -.40];
const SWEEP_POLES = [.35, -.15];
// Blade swung in a vertical plane. `pitch` is degrees above straight ahead
// (past 90 it tips back over the head); `yaw` turns that plane to the left.
function chop(hilt, pitch, yaw = 0, poles = CHOP_POLES) {
  const p = rad(pitch), y = rad(yaw);
  return [hilt, [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)],
    [Math.sin(y) * Math.sin(p), -Math.cos(p), Math.cos(y) * Math.sin(p)], poles];
}
// Blade swept level, right to left. `angle` is degrees left of straight
// ahead; `dip` lowers the tip.
function sweep(hilt, angle, dip = 0, poles = SWEEP_POLES) {
  const a = rad(angle), d = rad(dip);
  return [hilt, [Math.sin(a) * Math.cos(d), -Math.sin(d), Math.cos(a) * Math.cos(d)],
    [Math.cos(a), 0, -Math.sin(a)], poles];
}
// Blade angles in these keys are relative to the feet, not to the turned and
// leaning chest, so "straight ahead" stays straight ahead through a lunge.
//
// Hilt positions are where the wrists can hold that blade angle without
// bending past what a wrist does (found with RIG_PROBE, see probeGrips):
// - overhead, the hands are in front of the forehead, not above the crown;
// - a blade driven into the ground is held low, by the front thigh, at a
//   shallow angle, with the body dropped and folded over it. Held at chest
//   height and pointed steeply down, the blade lines up with the forearms and
//   the wrists have to fold by sixty degrees;
// - a level cut travels at waist height.
const move = (t, pose) => frame(t, { ...pose, world: true });
// Where every ground move starts: both hands at the right hip, point forward.
const lowGuard = { sword: chop([-.050, .060, .080], 10), drop: .022, turn: -.10, lean: .03 };
const raised = [.030, .300, .120];
const tipped = [.030, .340, .120];
const falling = [-.030, .250, .200];
const planted = [-.030, .022, .050];
const afterChop = { sword: chop([0, .045, .060], -18), turn: .05, drop: .060, lean: .16, z: .03, step: [0, .16] };
const afterSweep = { sword: sweep([.040, .042, -.010], 88, 5), turn: .40, drop: .045, lean: .08, z: .03, step: [0, .16] };

const comboStab = [
  move(0, lowGuard),
  move(.20, { sword: chop([-.075, .080, .060], 3), turn: -.32, drop: .045, lean: .03, step: [.020, .06] }),
  move(.46, { sword: chop([-.030, .160, .180], -2), turn: .28, drop: .060, lean: .26, z: .08, step: [0, .24], ease: 'out' }),
  move(.70, { sword: chop([-.028, .158, .182], -3), turn: .31, drop: .062, lean: .28, z: .085, step: [0, .24] }),
  move(1, { sword: chop([-.045, .075, .085], 8), turn: 0, drop: .035, lean: .08, z: .03, step: [0, .12] }),
];
const comboCleave = [
  move(0, lowGuard),
  move(.22, { sword: chop(raised, 108), turn: -.12, drop: .020, lean: -.10, step: [.030, .10] }),
  move(.30, { sword: chop(tipped, 122), turn: -.14, drop: .024, lean: -.13, step: [.020, .14] }),
  move(.40, { sword: chop(falling, 45), turn: 0, drop: .045, lean: .10, z: .03, step: [0, .20], ease: 'in' }),
  move(.50, { sword: chop(planted, -33), turn: .12, drop: .150, lean: .45, z: .06, step: [0, .26], ease: 'out' }),
  move(.74, { sword: chop(planted, -31), turn: .12, drop: .146, lean: .43, z: .06, step: [0, .26] }),
  move(1, afterChop),
];
const comboSlash = [
  move(0, afterChop),
  move(.20, { sword: sweep([-.090, .075, .045], -125, -6), turn: -.50, drop: .045, lean: .04, step: [.020, .05] }),
  move(.27, { sword: sweep([-.092, .075, .040], -132, -6), turn: -.53, drop: .047, lean: .04, step: [.010, .08] }),
  move(.46, { sword: sweep([-.030, .045, .085], 5, 3), turn: .10, drop: .052, lean: .12, z: .04, step: [0, .20], ease: 'in' }),
  move(.60, { sword: sweep([.040, .048, -.015], 100, 6), turn: .50, drop: .055, lean: .14, z: .05, step: [0, .20], ease: 'out' }),
  move(.78, { sword: sweep([.042, .046, -.020], 114, 7), turn: .55, drop: .055, lean: .13, z: .05, step: [0, .20] }),
  move(1, afterSweep),
];
// The game spins the whole body once, to the left, across this clip. The
// blade is left behind first, then whipped through and past the front.
const comboSpin = [
  move(0, afterSweep),
  move(.18, { sword: sweep([-.060, .095, .115], -110, -3), turn: -.46, drop: .062, lean: .06, step: [.020, .04] }),
  move(.50, { sword: sweep([-.030, .100, .140], -18, 4), turn: 0, drop: .052, lean: .10, step: [.045, .02] }),
  move(.82, { sword: sweep([.040, .048, -.015], 105, 6), turn: .50, drop: .046, lean: .12, z: .04, step: [0, .18] }),
  move(1, { sword: sweep([.040, .045, -.010], 108, 6), turn: .52, drop: .042, lean: .08, z: .03, step: [0, .16] }),
];
const airPlunge = [
  move(0, lowGuard),
  move(.20, { sword: chop(raised, 110), drop: .070, lean: -.14, step: [.070, .04] }),
  move(.28, { sword: chop(tipped, 122), drop: .075, lean: -.17, step: [.080, .03] }),
  move(.50, { sword: chop(planted, -34), drop: .155, lean: .46, z: .03, step: [0, .22], ease: 'out' }),
  move(.70, { sword: chop(planted, -32), drop: .150, lean: .44, z: .03, step: [0, .22] }),
  move(1, { sword: chop([0, .045, .060], -22), drop: .070, lean: .18, z: .02, step: [0, .12] }),
];
// K: coil down to the right with the blade laid back over the right
// shoulder, rise under it, and bring it over the top into the ground. The
// charge ends at .42 and the hit lands by .54.
const skillSmash = [
  move(0, lowGuard),
  move(.16, { sword: chop([-.040, .310, .080], 150, 25), turn: -.50, drop: .092, lean: .05, step: [.015, -.05] }),
  move(.32, { sword: chop([-.042, .318, .076], 156, 27), turn: -.56, drop: .104, lean: .07, step: [0, -.07] }),
  move(.42, { sword: chop([.015, .345, .110], 118, 14), turn: -.26, drop: .012, lean: -.14, step: [.040, .08], ease: 'in' }),
  move(.47, { sword: chop(falling, 46, 5), turn: -.05, drop: .035, lean: .08, z: .03, step: [.020, .20] }),
  move(.54, { sword: chop(planted, -33), turn: .16, drop: .160, lean: .47, z: .07, step: [0, .28], ease: 'out' }),
  move(.78, { sword: chop(planted, -31), turn: .16, drop: .155, lean: .45, z: .07, step: [0, .28] }),
  move(1, { sword: chop([-.020, .050, .070], -10), turn: 0, drop: .050, lean: .12, z: .03, step: [0, .14] }),
];
// E: both hands hold the blade out level while the game spins the body ten
// times. Each .3 s turn pulls in a little, then reaches as the turn speeds up.
const whirlPull = { sword: sweep([-.055, .085, .110], -105, 1), turn: -.44, drop: .060, lean: .07, step: [0, .05] };
const whirlReach = { sword: sweep([-.020, .060, .100], -76, 2), turn: -.30, drop: .052, lean: .09, step: [0, .09] };
const skillWhirl = [move(0, lowGuard)];
for (let turnIndex = 0; turnIndex < 10; turnIndex++) {
  skillWhirl.push(move(.1 * turnIndex + .055, whirlReach));
  if (turnIndex < 9) skillWhirl.push(move(.1 * turnIndex + .1, whirlPull));
}
// Ends still coiled to the right: unwinding to the far side would flip both elbows in a tenth of a second.
skillWhirl.push(move(1, { sword: sweep([-.030, .065, .100], -68, 4), turn: -.22, drop: .045, lean: .06, step: [0, .08] }));
// R: three seconds. Blade upright at the chest, lifted to the sky, held while
// the swords gather, tipped back, and driven into the ground at 1.85 s.
const sec = (s) => s / 3;
const aloft = (pitch, lean, lift = 0) => ({
  sword: chop([-.020, .330 + lift, .180], pitch), drop: .004, lean, step: [0, .06],
});
const skillWulai = [
  move(0, lowGuard),
  move(sec(.40), { sword: chop([0, .175, .110], 88), drop: .075, lean: .09, step: [0, .04] }),
  move(sec(.70), { sword: chop([0, .185, .112], 90), drop: .082, lean: .10, step: [0, .04] }),
  move(sec(1.05), aloft(92, -.10)),
  move(sec(1.22), aloft(96, -.12, .006)),
  move(sec(1.40), aloft(91, -.11)),
  move(sec(1.58), aloft(97, -.14, .006)),
  move(sec(1.70), { sword: chop(tipped, 126), drop: .030, lean: -.20, step: [.030, .10] }),
  // Planted one sample early: the game fires the shockwave at exactly 1.85 s.
  move(sec(1.83), { sword: chop(planted, -34), drop: .165, lean: .48, z: .05, step: [0, .26], ease: 'in' }),
  move(sec(2.40), { sword: chop(planted, -32), drop: .160, lean: .46, z: .05, step: [0, .26] }),
  move(1, lowGuard),
];
// [name, clip seconds, keys, samples per clip second, [from, to, split]].
// A whole swing can sit inside a twentieth of a clip, so these are baked finer
// than the 30 fps gaits, and the strike itself (`from`..`to` in clip progress)
// has every sample split again. Joints are blended one by one between
// samples; with too few, the hands drift off the hilt in mid-swing.
const moveClips = [
  ['ComboStab', 1, comboStab, 72], ['ComboCleave', 1, comboCleave, 72, [.38, .54, 4]],
  ['ComboSlash', 1, comboSlash, 72, [.40, .64, 2]], ['ComboSpin', 1, comboSpin, 72],
  ['AirPlunge', 1, airPlunge, 72, [.28, .54, 2]], ['SkillSmash', 1, skillSmash, 90, [.40, .58, 4]],
  ['SkillWhirl', 3, skillWhirl, 40], ['SkillWulai', 3, skillWulai, 40, [.55, .63, 6]],
];

function swordRotation([, direction, facing]) {
  const blade = new Vector3(...direction).normalize();
  const across = blade.clone().cross(new Vector3(...facing)).normalize();
  return basisRotation(across, blade);
}

// Keys marked `world` aim the blade relative to the feet: undo that key's
// own body turn and lean before the sword goes under the spine.
function keyRotation(key) {
  const rotation = swordRotation(key.sword);
  if (!key.world) return rotation;
  const yaw = key.turn ?? 0;
  const chest = turn(Y, yaw * .49).multiply(turn(Y, yaw * .51)).multiply(turn(X, key.lean ?? 0));
  return chest.invert().multiply(rotation);
}

function basisRotation(x, y) {
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
}

function twistAbout(q, axis) {
  const component = axis.x * q.x + axis.y * q.y + axis.z * q.z;
  const angle = 2 * Math.atan2(component, q.w);
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function gripOffset(arm) {
  return new Vector3(-arm.sign * .0184, -.0474, 0);
}

function swordPalm(arm, rotation) {
  const blade = Y.clone().applyQuaternion(rotation);
  const roll = arm.sign < 0 ? .80 : -.50;
  const inward = X.clone().applyQuaternion(rotation).applyAxisAngle(blade, roll).multiplyScalar(-arm.sign);
  const fingers = inward.clone().cross(blade).multiplyScalar(-arm.sign).addScaledVector(blade, .30);
  const bindPalm = handBasis(arm.fingers[2][0].motion, new Vector3(-arm.sign, 0, 0)).invert();
  return handBasis(fingers, inward).multiply(bindPalm);
}

// Match the bind elbow's flexion plane to the authored bend, and put the
// axial rotation in the forearm. The wrist only supplies the remaining bend.
function swordArm(arm, gripCenter, rotation, elbowPole) {
  const shoulder = positions[arm.upper];
  const upper = positions[arm.fore].clone().sub(shoulder);
  const lower = positions[arm.handBone].clone().sub(positions[arm.fore]);
  const u = upper.length(), l = lower.length();
  upper.normalize();
  lower.normalize();
  const hinge = upper.clone().cross(lower).normalize();
  const bindFlex = upper.angleTo(lower);
  const inverseBindUpper = basisRotation(hinge, upper).invert();
  const blade = Y.clone().applyQuaternion(rotation);
  const slot = gripCenter.clone().addScaledVector(blade, -arm.sign * .029);
  const palm = swordPalm(arm, rotation);
  const contact = gripOffset(arm).applyQuaternion(palm);
  const axis = slot.sub(contact).sub(shoulder);
  const distance = axis.length();
  const reach = Math.min(distance, u + l - .003);
  axis.normalize();
  const hint = new Vector3(arm.sign * .69, -1, -.21);
  const bend = hint.addScaledVector(axis, -hint.dot(axis)).normalize().applyAxisAngle(axis, elbowPole);
  const projection = (u * u + reach * reach - l * l) / (2 * reach);
  const elbow = bend.multiplyScalar(Math.sqrt(Math.max(0, u * u - projection ** 2))).addScaledVector(axis, projection);
  const fore = axis.clone().multiplyScalar(reach).sub(elbow).normalize();
  const upperDir = elbow.normalize();
  const flex = upperDir.angleTo(fore);
  const upperRotation = basisRotation(upperDir.clone().cross(fore).normalize(), upperDir).multiply(inverseBindUpper);
  const forearm = turn(hinge, flex - bindFlex);
  const relative = upperRotation.clone().multiply(forearm).invert().multiply(palm);
  const wanted = twistAbout(relative, lower);
  const pronation = Math.max(-1.35, Math.min(1.35, wanted));
  const twist = turn(lower, pronation);
  const wrist = twist.clone().invert().multiply(relative);
  return { axis, excess: distance - reach, upperRotation, forearm: forearm.multiply(twist), wrist,
    // Joint loads: how far the hand is bent off the forearm, how much the
    // forearm was asked to twist, and how far the upper arm is rolled.
    bend: lower.angleTo(lower.clone().applyQuaternion(wrist)), pronation: Math.abs(wanted),
    shoulderTwist: Math.abs(twistAbout(upperRotation, upper)) };
}

// Both hands have to reach the hilt. When one cannot, the hilt comes to it.
function settleHilt(gripCenter, rotation) {
  for (let pass = 0; pass < 8; pass++) {
    let adjusted = false;
    for (const arm of arms) {
      const { excess, axis } = swordArm(arm, gripCenter, rotation, 0);
      if (excess < 1e-5) continue;
      gripCenter.addScaledVector(axis, -excess);
      adjusted = true;
    }
    if (!adjusted) break;
  }
  return gripCenter;
}

// The keys say where the hilt is and where the blade points. That leaves the
// handle's roll in the hands and the two elbow angles free, and most choices
// break a wrist. For each move the bake walks the swing in small steps and
// picks, over the whole swing at once, the roll and elbows that load the wrists,
// forearms and shoulders least without snapping from one step to the next.
// `lag` lets the blade trail or lead its authored arc by a few degrees.
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ROLLS = Array.from({ length: 60 }, (_, i) => (i - 30) * Math.PI / 30);
const LAGS = [-.1, 0, .1];
const POLES = Array.from({ length: 27 }, (_, i) => -1.4 + i * .1);
const GRIP_STEP = .034;

function authoredSword(frames, t) {
  const end = frames.findIndex((key) => key.t >= t && key.t > 0);
  const a = frames[end - 1];
  const b = frames[end];
  // A strike leaves its wind-up at full speed ('out') or arrives at full
  // speed ('in'); everything else eases at both ends.
  const u = clamp((t - a.t) / (b.t - a.t));
  const k = b.ease === 'out' ? 1 - (1 - u) ** 3 : b.ease === 'in' ? u * u : smooth(a.t, b.t, t);
  return { a, b, k, rotation: keyRotation(a).slerp(keyRotation(b), k),
    hilt: new Vector3(...a.sword[0]).lerp(new Vector3(...b.sword[0]), k) };
}

function gripRotation(authored, roll, lag) {
  const base = turn(X.clone().applyQuaternion(authored), lag).multiply(authored);
  return turn(Y.clone().applyQuaternion(base), roll).multiply(base);
}

function armLoad({ bend, pronation, shoulderTwist }) {
  return .25 * bend + 2.5 * Math.max(0, bend - .42) + 4 * Math.max(0, pronation - 1)
    + 3 * Math.max(0, shoulderTwist - .85);
}

// Cheapest path through `costs[step][state]` when moving between states costs `move(a, b)`.
function cheapestPath(costs, move) {
  const size = costs[0].length;
  let total = costs[0].slice();
  const from = [];
  for (let step = 1; step < costs.length; step++) {
    const next = new Array(size);
    const back = new Array(size);
    for (let to = 0; to < size; to++) {
      let best = Infinity, source = 0;
      for (let at = 0; at < size; at++) {
        const cost = total[at] + move(at, to, step);
        if (cost < best) { best = cost; source = at; }
      }
      next[to] = best + costs[step][to];
      back[to] = source;
    }
    total = next;
    from.push(back);
  }
  let state = total.indexOf(Math.min(...total));
  const path = [state];
  for (let step = from.length - 1; step >= 0; step--) path.unshift(state = from[step][state]);
  return path;
}

function solveGrip(frames) {
  const times = [];
  for (let i = 1; i < frames.length; i++) {
    const from = frames[i - 1].t, to = frames[i].t;
    const pieces = Math.ceil((to - from) / GRIP_STEP - 1e-6);
    for (let j = 0; j < pieces; j++) times.push(from + (to - from) * j / pieces);
  }
  times.push(frames.at(-1).t);
  const authored = times.map((t) => authoredSword(frames, t));
  // Load of the worse arm for every roll and lag, with each elbow at its best.
  const costs = authored.map(({ rotation, hilt }) => LAGS.flatMap((lag) => ROLLS.map((roll) => {
    const turned = gripRotation(rotation, roll, lag);
    const center = settleHilt(hilt.clone(), turned);
    const loads = arms.map((arm) => Math.min(...POLES.map((pole) => armLoad(swordArm(arm, center, turned, pole)))));
    return Math.max(...loads) + .3 * (loads[0] + loads[1]) + 6 * center.distanceTo(hilt) + .6 * Math.abs(lag);
  })));
  const pace = (step) => GRIP_STEP / Math.max(times[step] - times[step - 1], GRIP_STEP / 4);
  const states = cheapestPath(costs, (at, to, step) => {
    const roll = wrapAngle(ROLLS[to % 60] - ROLLS[at % 60]);
    const lag = LAGS[Math.floor(to / 60)] - LAGS[Math.floor(at / 60)];
    return (1.5 * roll * roll + 6 * lag * lag) * pace(step);
  });
  let roll = 0;
  const track = states.map((state, step) => {
    const target = ROLLS[state % 60];
    roll = step ? roll + wrapAngle(target - roll) : target;
    return { t: times[step], roll, lag: LAGS[Math.floor(state / 60)], poles: [0, 0], bend: 0 };
  });
  for (const [i, arm] of arms.entries()) {
    const hands = track.map((grip, step) => {
      const turned = gripRotation(authored[step].rotation, grip.roll, grip.lag);
      const center = settleHilt(authored[step].hilt.clone(), turned);
      return POLES.map((pole) => swordArm(arm, center, turned, pole));
    });
    const elbows = cheapestPath(hands.map((row) => row.map(armLoad)),
      (at, to, step) => 2 * (POLES[to] - POLES[at]) ** 2 * pace(step));
    elbows.forEach((state, step) => {
      track[step].poles[i] = POLES[state];
      track[step].bend = Math.max(track[step].bend, hands[step][state].bend);
    });
  }
  return track;
}

// Design aid, not part of the bake. RIG_PROBE is a JSON list of
// [label, 'chop' | 'sweep', angle, yaw or dip, body pose, [xs, ys, zs]]; for
// each it lists the reachable hilt positions that are easiest on the wrists.
//   RIG_DEBUG=1 RIG_PROBE='[["end of a chop","chop",-27,0,{"lean":0.45,"drop":0.15},[[0],[0,0.02],[0.04]]]]' tools/cast/bake-rig.sh
function probeGrips() {
  const poses = JSON.parse(process.env.RIG_PROBE);
  for (const [label, kind, angle, extra, body, grid] of poses) {
    console.log(`\n${label}`);
    const rows = [];
    const [xs, ys, zs] = grid;
    for (const x of xs) for (const y of ys) for (const z of zs) {
      const sword = kind === 'chop' ? chop([x, y, z], angle, extra) : sweep([x, y, z], angle, extra);
      const frames = [move(0, { ...body, sword }), move(.03, { ...body, sword })];
      const [grip] = frames.grip = solveGrip(frames);
      const pose = poseSword(0, frames);
      const moved = pose.sword.position.clone().add(positions[SPINE]).distanceTo(new Vector3(x, y, z));
      rows.push({ x, y, z, bend: grip.bend, roll: grip.roll, lag: grip.lag, poles: grip.poles, tip: pose.blade[1], moved });
    }
    rows.splice(0, rows.length, ...rows.filter((row) => row.moved < .004));
    rows.sort((a, b) => a.bend - b.bend);
    for (const row of rows.slice(0, Number(process.env.RIG_PROBE_ROWS ?? 8))) {
      console.log(`  hilt ${row.x.toFixed(3)} ${row.y.toFixed(3)} ${row.z.toFixed(3)}  wrist ${row.bend.toFixed(2)}  roll ${(row.roll * 57.3).toFixed(0)} lag ${(row.lag * 57.3).toFixed(0)} poles ${row.poles.map((v) => v.toFixed(1))}  1m-up ${row.tip.toFixed(2)}m  slid ${row.moved.toFixed(3)}`);
    }
  }
}

function solveMoveGrips() {
  for (const [name, , frames] of moveClips) {
    frames.grip = solveGrip(frames);
    if (!process.env.RIG_DEBUG) continue;
    const deg = (angle) => (angle * 180 / Math.PI).toFixed(0);
    console.log(`${name}\n  ${frames.filter((key) => key.t < 1 || key === frames.at(-1)).map((key) => {
      const grip = frames.grip.find((at) => at.t >= key.t - 1e-6);
      return `${key.t.toFixed(2)}: roll ${deg(grip.roll)}° lag ${deg(grip.lag)}° wrist ${grip.bend.toFixed(2)}`;
    }).join('\n  ')}\n  worst wrist ${Math.max(...frames.grip.map((grip) => grip.bend)).toFixed(2)}`);
  }
}

function poseSwordFingers(p, arm) {
  const close = [
    [.54, .49, .47],
    [-.03, .96, .94],
    [.20, 1.07, 1.00],
    [.09, 1.07, 1.05],
    [.11, .89, 1.06],
  ];
  for (const [digit, finger] of arm.fingers.entries()) {
    for (const [j, { i }] of finger.entries()) {
      // Finger flexion points into the palm on both hands (mirrored Z).
      // The thumbs start on the blade side and oppose the index fingers.
      const joint = turn(Z, -arm.sign * close[digit][j]);
      if (digit === 0) joint.multiply(turn(X, [.31, .23, .18][j]));
      p.rotations[i].copy(joint);
    }
  }
}

function poseSword(t, frames) {
  const { a, b, k, rotation, hilt: gripCenter } = authoredSword(frames, t);
  const mix = (x = 0, y = 0) => x + (y - x) * k;
  const p = newPose();
  const turnBody = mix(a.turn, b.turn);
  const lean = mix(a.lean, b.lean);
  p.motion.set(mix(a.x, b.x), -mix(a.drop, b.drop), mix(a.z, b.z));
  p.rotations[HIPS].copy(turn(Y, turnBody * .49));
  p.rotations[SPINE].copy(turn(Y, turnBody * .51)).multiply(turn(X, lean));
  p.rotations[NECK].multiply(turn(Y, -.40 * turnBody)).multiply(turn(X, -.35 * lean));
  p.rotations[HEAD].multiply(turn(Y, -.52 * turnBody)).multiply(turn(X, -.42 * lean));

  const [aY, aZ] = a.step ?? [];
  const [bY, bZ] = b.step ?? [];
  const stepY = mix(aY, bY);
  const goals = [ankleGoal(legs[0], 0, 0), ankleGoal(legs[1], stepY, mix(aZ, bZ))];
  lowerPelvisToReachFeet(p, goals);
  chains.forEach((chain, i) => plantLeg(p, chain, goals[i], footYawCorrection[i]));

  let elbows = a.sword[3].map((pole, i) => mix(pole, b.sword[3][i]));
  let roll = 0;
  if (frames.grip) {
    // Solved moves: the grip comes from the solved track, not from the keys.
    const next = Math.max(1, frames.grip.findIndex((grip) => grip.t >= t));
    const from = frames.grip[next - 1], to = frames.grip[next];
    const between = clamp((t - from.t) / (to.t - from.t));
    const blend = (x, y) => x + (y - x) * between;
    roll = blend(from.roll, to.roll);
    rotation.copy(gripRotation(rotation, roll, blend(from.lag, to.lag)));
    elbows = from.poles.map((pole, i) => blend(pole, to.poles[i]));
  }
  // Reach corrections move the common hilt, not an individual hand.
  settleHilt(gripCenter, rotation);
  for (const [i, arm] of arms.entries()) {
    const { upperRotation, forearm, wrist } = swordArm(arm, gripCenter, rotation, elbows[i]);
    p.rotations[arm.upper].copy(upperRotation);
    p.rotations[arm.fore].copy(forearm);
    p.rotations[arm.handBone].copy(wrist);
    poseSwordFingers(p, arm);
  }
  // The point one metre up the blade, in game metres from the feet: x to the
  // hero's left, y up, z ahead. The game pins the body in place during an
  // attack, so only the vertical part of `motion` counts.
  const point = Y.clone().multiplyScalar(1 / stage.metres).applyQuaternion(rotation).add(gripCenter).sub(positions[SPINE])
    .applyQuaternion(p.rotations[SPINE]).add(positions[SPINE]).sub(positions[HIPS])
    .applyQuaternion(p.rotations[HIPS]).add(positions[HIPS]);
  p.blade = [point.x * stage.metres, (point.y + p.motion.y - stage.floor) * stage.metres, point.z * stage.metres];
  // The handle may have rolled in the hands. The weapon itself is turned back
  // by the same amount, so its edge still leads the swing.
  p.sword = { position: gripCenter.sub(positions[SPINE]), rotation, edge: turn(Y, -roll) };
  return p;
}

function rig(input) {
  const base = readFileSync(input);
  const jsonLength = base.readUInt32LE(12);
  const doc = JSON.parse(base.toString('utf8', 20, 20 + jsonLength));
  if (doc.meshes?.length !== 1 || doc.meshes[0].primitives.length !== 1 || doc.skins?.length) {
    throw new Error('Expected the single, unskinned xiaowu.glb display mesh');
  }
  defineArms(doc.extras.armRanges);
  delete doc.extras.armRanges;
  if (process.env.RIG_PROBE) { probeGrips(); process.exit(0); }
  solveMoveGrips();
  const bin = base.subarray(28 + jsonLength, 28 + jsonLength + doc.buffers[0].byteLength);
  const parts = [bin];
  let offset = bin.length;
  const writeAccessor = (array, type, componentType, count, opts = {}) => {
    const padding = (4 - offset % 4) % 4;
    if (padding) parts.push(Buffer.alloc(padding));
    offset += padding;
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const bufferView = doc.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length }) - 1;
    offset += bytes.length;
    parts.push(bytes);
    return doc.accessors.push({ bufferView, componentType, type, count, ...opts }) - 1;
  };
  const attrs = doc.meshes[0].primitives[0].attributes;
  const pos = doc.accessors[attrs.POSITION];
  stage.metres = 1.78 / (pos.max[1] - pos.min[1]);
  stage.floor = pos.min[1];
  const baseOffset = (doc.bufferViews[pos.bufferView].byteOffset ?? 0) + (pos.byteOffset ?? 0);
  const indices = new Uint8Array(pos.count * 4);
  const weights = new Uint8Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const p = baseOffset + i * 12;
    const skin = boneWeights(bin.readFloatLE(p), bin.readFloatLE(p + 4), bin.readFloatLE(p + 8), i);
    for (const [j, [joint, weight]] of skin.entries()) {
      indices[i * 4 + j] = joint;
      weights[i * 4 + j] = weight;
    }
  }
  attrs.JOINTS_0 = writeAccessor(indices, 'VEC4', 5121, pos.count);
  attrs.WEIGHTS_0 = writeAccessor(weights, 'VEC4', 5121, pos.count, { normalized: true });

  const root = doc.nodes[doc.scenes[doc.scene ?? 0].nodes[0]];
  const mesh = doc.nodes.find((node) => node.mesh === 0);
  const first = doc.nodes.length;
  const inv = new Float32Array(joints.length * 16);
  for (const [i, [name, parent]] of joints.entries()) {
    const at = positions[i].clone();
    const relative = parent < 0 ? at : at.clone().sub(positions[parent]);
    doc.nodes.push({ name, translation: relative.toArray() });
    const par = parent < 0 ? root : doc.nodes[first + parent];
    (par.children ??= []).push(first + i);
    const m = new Matrix4().makeTranslation(-at.x, -at.y, -at.z);
    inv.set(m.elements, i * 16);
  }
  const swordNode = doc.nodes.push({ name: 'PreviewSwordAnchor' }) - 1;
  (doc.nodes[first + SPINE].children ??= []).push(swordNode);
  // The weapon mesh hangs here, not on the anchor the hands lock to.
  const edgeNode = doc.nodes.push({ name: 'WeaponEdge' }) - 1;
  doc.nodes[swordNode].children = [edgeNode];
  const right = arms[0];
  const carryRotation = swordPalm(right, new Quaternion()).invert();
  const carryNode = doc.nodes.push({
    name: 'RightWeaponAnchor',
    translation: gripOffset(right).toArray(),
    rotation: carryRotation.toArray(),
  }) - 1;
  (doc.nodes[first + right.handBone].children ??= []).push(carryNode);
  const inverseBindMatrices = writeAccessor(inv, 'MAT4', 5126, joints.length);
  doc.skins = [{ name: 'XiaowuHumanoidRig', skeleton: first, joints: joints.map((_, i) => first + i), inverseBindMatrices }];
  mesh.skin = 0;
  root.extras = {
    walkSpeed: worldSpeed(walking, pos),
    jogSpeed: worldSpeed(jogging, pos),
    runSpeed: worldSpeed(running, pos),
  };
  doc.animations = [
    ['Idle', 3.2, idle], ['IdleArmed', 3.2, armedIdle], ['Walk', walking.duration, (t) => gait(t, walking)],
    ['Jog', jogging.duration, (t) => gait(t, jogging)],
    ['Run', running.duration, runGait, 60], ['Jump', 1.05, jump],
    ['Look', 3.8, look], ['Hands', 3.4, hands],
    ...combatClips.map(([name, duration, frames, fists]) => [name, duration, (t) => combatPose(t, frames, fists)]),
    ['SwordHold', 2.6, (t) => poseSword(t, swordHold)], ['SwordSlash', 2.48, (t) => poseSword(t, swordSlash)],
    ...moveClips.map(([name, duration, frames, rate, strike]) => [name, duration, (t) => poseSword(t, frames), rate, strike]),
    ['WalkArmed', walking.duration, (t) => armedGait(t, walking)],
    ['JogArmed', jogging.duration, (t) => armedGait(t, jogging)],
    ['RunArmed', running.duration, armedRunGait, 60],
  ].map(([name, duration, getPose, rate = FPS, [from, to, split] = [0, 0, 1]]) => {
    const steps = Math.ceil(rate * duration);
    const at = [];
    for (let i = 0; i < steps; i++) {
      const pieces = i / steps >= from && (i + 1) / steps <= to ? split : 1;
      for (let j = 0; j < pieces; j++) at.push((i + j / pieces) / steps);
    }
    at.push(1);
    const count = at.length;
    const times = Float32Array.from(at, (t) => t * duration);
    const frames = at.map(getPose);
    const clip = { name, samplers: [], channels: [] };
    const input = writeAccessor(times, 'SCALAR', 5126, count, { min: [0], max: [times[count - 1]] });
    const track = (node, path, values, n) => {
      const a = Float32Array.from(values.flatMap((v) => v.toArray()));
      const output = writeAccessor(a, `VEC${n}`, 5126, count);
      const sampler = clip.samplers.push({ input, output, interpolation: 'LINEAR' }) - 1;
      clip.channels.push({ sampler, target: { node, path } });
    };
    track(first + MOTION, 'translation', frames.map((frame) => frame.motion), 3);
    for (let i = 1; i < joints.length; i++) {
      track(first + i, 'rotation', frames.map((frame) => frame.rotations[i]), 4);
    }
    if (frames[0].sword) {
      track(swordNode, 'translation', frames.map((frame) => frame.sword.position), 3);
      track(swordNode, 'rotation', frames.map((frame) => frame.sword.rotation), 4);
      track(edgeNode, 'rotation', frames.map((frame) => frame.sword.edge), 4);
    }
    return clip;
  });

  const moveNames = { ComboStab: 'stab', ComboCleave: 'cleave', ComboSlash: 'slash', ComboSpin: 'spin',
    AirPlunge: 'plunge', SkillSmash: 'skill', SkillWhirl: 'whirl', SkillWulai: 'wulai' };
  writeFileSync(bladeTarget, `// 由 tools/cast/bake-rig.sh 生成，不要手改。
// 每一招里，刃上离手一米那一点走过的路：按这一招的进度等分成 ${BLADE_STEPS} 段，
// 每个点是 [x, y, z]，单位米，相对脚下，x 朝小武的左手边，y 朝上，z 朝前。
// 刀光按这张表摆，动作改了重新烘焙，刀光跟着走。
export const BLADE_PATHS = {
${moveClips.map(([name, , frames]) => `  ${moveNames[name]}: [${Array.from({ length: BLADE_STEPS + 1 },
    (_, i) => poseSword(i / BLADE_STEPS, frames).blade.map((v) => +v.toFixed(2)).join(',')).join(', ')}],`).join('\n')}
};
`);

  const data = Buffer.concat(parts, offset);
  doc.buffers[0].byteLength = data.length;
  const actualMetadata = JSON.stringify(doc);
  const len = Buffer.byteLength(actualMetadata);
  const json = Buffer.alloc(Math.ceil(len / 4) * 4, 0x20);
  json.write(actualMetadata);
  const header = Buffer.alloc(20);
  header.write('glTF', 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + json.length + data.length, 8);
  header.writeUInt32LE(json.length, 12);
  header.write('JSON', 16);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(data.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  writeFileSync(target, Buffer.concat([header, json, binHeader, data]));
  console.log(`${fileURLToPath(target)}: ${joints.length} joints, ${doc.animations.length} clips, ${data.length} binary bytes`);
}

function worldSpeed(cfg, positionAccessor) {
  const scale = 1.78 / (positionAccessor.max[1] - positionAccessor.min[1]);
  return 2 * cfg.span / cfg.stance / cfg.duration * scale;
}

const work = mkdtempSync(join(tmpdir(), 'xiaowu-rig-'));
try {
  const script = fileURLToPath(new URL('./rebuild-xiaowu-arms.py', import.meta.url));
  const model = join(work, 'arms.glb');
  const atlas = process.argv.slice(2);
  execFileSync(process.env.PYTHON || 'python3',
    [script, fileURLToPath(source), model, ...atlas], { stdio: 'inherit' });
  rig(model);
} finally {
  rmSync(work, { recursive: true, force: true });
}
