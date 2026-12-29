import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import FacetMesh from '../../../lib/components/FacetMesh';
import { makeBlobGeometry } from '../../../lib/geometry/organic';
import { makeLoftGeometry } from '../../../lib/geometry/loft';
import { pivotGeometry, sub3 } from '../../../lib/geometry/pivot';
import { toColor } from '../../../lib/geometry/vertexColor';
import { fabricTextures, skinTextures } from '../../../lib/textures/procedural';
import Hand from './Hand';
import HeldWeapon from '../../game/equipment/weapons';
import { WEAPON_DEFS } from '../../game/equipment/weaponDefs';
import { combat, world } from '../../game/stores/combatStore';
import { C } from './palette';

/**
 * 双手：袖子从肩峰连续放样到肘、再到腕口，肘部/腋下有轻微布褶；
 * 出招时双手握杖，左手用两骨 IK 够到第二握点。
 * 数组顺序 [人物右侧(-X), 人物左侧(+X)]。
 */

const v3 = (a) => new THREE.Vector3(...a);
const mid = (a, b, t = 0.5) => v3(a).lerp(v3(b), t).toArray();

const _tgt = new THREE.Vector3();
const _sh = new THREE.Vector3();
const _to = new THREE.Vector3();
const _n = new THREE.Vector3();
const _bin = new THREE.Vector3();
const _elb = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _mWorld = new THREE.Matrix4();
const _mLocal = new THREE.Matrix4();
const _mParent = new THREE.Matrix4();
const _scl = new THREE.Vector3();

/** 掌心握孔。站着杖尖朝下；出招两掌叠在握把上，杖尖朝前好挥。 */
const PALM = [0.028, 0, -0.012];
const HANG_ROT = [Math.PI + 0.04, 0.04, 0.06];
const GRASP_ROT = [0.28, 0.12, 0.18];
const GRASP_HAND = [0.22, 0.52, 1.12];

function slotInv(rot) {
  return new THREE.Matrix4()
    .compose(new THREE.Vector3(...PALM), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1))
    .invert();
}
const _graspInv = slotInv(GRASP_ROT);

function weaponSpec() {
  return WEAPON_DEFS[combat.weapon] || null;
}

function twoHanding() {
  const spec = weaponSpec();
  if (!spec?.twoHand) return false;
  return world.swing > 0 || world.heavy > 0 || world.lock;
}

function gripLeftToStaff(left, grip) {
  const upper = left.upper;
  const fore = left.fore;
  if (!upper || !fore || !grip || !upper.parent) return;
  const parent = upper.parent;
  const L1 = left.L1;
  const L2 = left.L2;
  if (!L1 || !L2) return;

  grip.getWorldPosition(_tgt);
  parent.worldToLocal(_tgt);
  _sh.copy(upper.position);
  _to.copy(_tgt).sub(_sh);
  const maxD = L1 + L2 - 0.1;
  const minD = Math.abs(L1 - L2) + 0.08;
  const d = THREE.MathUtils.clamp(_to.length(), minD, maxD);
  if (_to.lengthSq() < 1e-8) return;
  _to.setLength(d);
  _n.copy(_to).normalize();

  _pole.set(_sh.x + 0.72, _sh.y - 0.28, _sh.z + 0.42);
  _bin.crossVectors(_n, _pole.sub(_sh));
  _bin.cross(_n);
  if (_bin.lengthSq() < 1e-5) _bin.set(0, 0, 1);
  _bin.normalize();
  const midLen = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - midLen * midLen));
  _elb.copy(_sh).addScaledVector(_n, midLen).addScaledVector(_bin, h);

  _n.copy(_elb).sub(_sh).normalize();
  _q.setFromUnitVectors(left.restUpper, _n);
  upper.quaternion.copy(_q);

  grip.getWorldPosition(_tgt);
  upper.worldToLocal(_tgt);
  _to.copy(_tgt).sub(fore.position);
  if (_to.lengthSq() < 1e-8) return;
  _q.setFromUnitVectors(left.restFore, _to.normalize());
  fore.quaternion.copy(_q);
  upper.updateWorldMatrix(true, false);
  fore.updateWorldMatrix(true, false);

  if (left.hand && grip) snapPalmToGrip(left.hand, grip, _graspInv);
}

function snapPalmToGrip(hand, grip, inv) {
  if (!hand?.parent) return;
  grip.updateWorldMatrix(true, false);
  hand.parent.updateWorldMatrix(true, false);
  _mWorld.multiplyMatrices(grip.matrixWorld, inv);
  _mParent.copy(hand.parent.matrixWorld).invert();
  _mLocal.multiplyMatrices(_mParent, _mWorld);
  _mLocal.decompose(_tgt, _q, _scl);
  hand.position.copy(_tgt);
  hand.quaternion.copy(_q);
}

const extend = (a, b, len) => v3(b).add(v3(b).sub(v3(a)).normalize().multiplyScalar(len)).toArray();

const sleeveColor = (t, theta, cuffStart = 1) => {
  const c = toColor(C.jacket);
  const front = Math.max(0, Math.sin(theta));
  c.lerp(toColor(C.jacketLight), 0.08 * front + 0.04 * Math.sin(t * Math.PI));
  if (t > cuffStart) c.lerp(toColor(C.jacketDark), 0.65);
  // 腋下/内侧略暗
  c.lerp(toColor(C.jacketDark), 0.08 * Math.max(0, -Math.sin(theta)));
  return c;
};

const _armGeoCache = new WeakMap();

function Arm({ joints, jointRef }) {
  const { shoulder, elbow, wrist, radii, handRot, stick, seed } = joints;
  const tex = useMemo(() => fabricTextures('ripstop'), []);
  const skin = useMemo(() => skinTextures({ ruddy: 0.06 }), []);

  const g = useMemo(() => {
    const cached = _armGeoCache.get(joints);
    if (cached) return cached;
    const cuffEnd = extend(elbow, wrist, 0.05);
    return {
      upper: pivotGeometry(
        makeLoftGeometry({
          keys: [
            { p: shoulder, a: radii[0] * 1.02, b: radii[0] },
            { p: mid(shoulder, elbow, 0.36), a: radii[1] * 1.02, b: radii[1] },
            { p: mid(shoulder, elbow, 0.72), a: radii[2] * 1.03, b: radii[2] * 0.98 },
            { p: elbow, a: radii[2], b: radii[2] * 0.96 },
          ],
          samples: 12,
          segments: 18,
          smooth: { crease: 60 },
          caps: false,
          jitter: 0.004,
          profile: (t, theta) => {
            // 三角肌/肱二头轻微起伏，腋下收一点；不是一根等粗水管
            const front = Math.max(0, Math.sin(theta));
            return 1 + 0.035 * Math.exp(-(((t - 0.28) / 0.24) ** 2)) * (0.5 + 0.5 * front)
              - 0.02 * Math.exp(-(((t - 0.72) / 0.16) ** 2)) * Math.max(0, -Math.sin(theta));
          },
          color: (t, theta) => sleeveColor(t, theta),
          faceTint: 0.01,
          uvMeters: 0.075,
          seed,
        }),
        shoulder,
      ),
      fore: pivotGeometry(
        makeLoftGeometry({
          keys: [
            { p: elbow, a: radii[2], b: radii[2] * 0.97 },
            { p: mid(elbow, wrist, 0.3), a: radii[3] * 1.02, b: radii[3] },
            { p: mid(elbow, wrist, 0.68), a: radii[3] * 0.95, b: radii[3] * 0.93 },
            { p: wrist, a: radii[4], b: radii[4] * 0.95 },
            { p: cuffEnd, a: radii[4] * 0.97, b: radii[4] * 0.94 },
          ],
          samples: 12,
          segments: 18,
          smooth: { crease: 60 },
          caps: false,
          jitter: 0.004,
          profile: (t, theta) => {
            // 肘下和前臂有少量布料褶皱，袖口略收
            const fold = 0.018 * Math.sin(t * Math.PI * 5.5) * Math.exp(-(((t - 0.45) / 0.32) ** 2));
            const taper = 1 - 0.05 * Math.max(0, (t - 0.82) / 0.18);
            return 1 + fold * (0.5 + 0.5 * Math.max(0, Math.sin(theta))) * taper;
          },
          color: (t, theta) => sleeveColor(t, theta, 0.84),
          faceTint: 0.01,
          uvMeters: 0.075,
          seed: seed + 1,
        }),
        elbow,
      ),
      wristSkin: pivotGeometry(
        makeLoftGeometry({
          keys: [
            { p: extend(elbow, wrist, 0.018), a: radii[4] * 0.82, b: radii[4] * 0.8 },
            { p: extend(elbow, wrist, 0.055), a: radii[4] * 0.78, b: radii[4] * 0.76 },
            { p: extend(elbow, wrist, 0.09), a: radii[4] * 0.74, b: radii[4] * 0.72 },
          ],
          samples: 8,
          segments: 16,
          smooth: { crease: 70 },
          color: C.skin,
          faceTint: 0.005,
          uvMeters: 0.07,
          seed: seed + 5,
        }),
        elbow,
      ),
      shoulderCap: makeBlobGeometry({
        radius: radii[0] * 1.0, detail: 2, scale: [1.0, 0.94, 1.08], jitter: 0.01,
        color: C.jacket, smooth: { crease: 60 }, seed,
      }),
      elbowCap: makeBlobGeometry({
        radius: radii[2] * 1.015, detail: 2, scale: [0.98, 1.0, 1.0], jitter: 0.01,
        color: C.jacket, smooth: { crease: 60 }, seed: seed + 2,
      }),
      hand: extend(elbow, wrist, 0.073),
    };
  }, [joints, shoulder, elbow, wrist, radii, seed]);
  if (!_armGeoCache.has(joints)) _armGeoCache.set(joints, g);

  const rest = useMemo(
    () => ({
      L1: v3(elbow).distanceTo(v3(shoulder)),
      L2: v3(g.hand).distanceTo(v3(elbow)),
      restUpper: new THREE.Vector3(...sub3(elbow, shoulder)).normalize(),
      restFore: new THREE.Vector3(...sub3(g.hand, elbow)).normalize(),
      handRest: sub3(g.hand, elbow),
    }),
    [shoulder, elbow, g.hand],
  );

  const refs = useRef({});
  refs.current.L1 = rest.L1;
  refs.current.L2 = rest.L2;
  refs.current.restUpper = rest.restUpper;
  refs.current.restFore = rest.restFore;
  refs.current.handRest = rest.handRest;
  refs.current.handRot = handRot;
  jointRef(refs);

  return (
    <group position={shoulder} ref={(r) => { refs.current.upper = r; }}>
      <FacetMesh geometry={g.shoulderCap} roughness={0.62} smooth />
      <FacetMesh geometry={g.upper} side={2} roughness={0.6} texture={tex} bumpScale={0.55} smooth />
      <FacetMesh geometry={g.elbowCap} position={sub3(elbow, shoulder)} roughness={0.62} smooth />
      <group position={sub3(elbow, shoulder)} ref={(r) => { refs.current.fore = r; }}>
        <FacetMesh geometry={g.fore} side={2} roughness={0.6} texture={tex} bumpScale={0.55} smooth />
        <FacetMesh geometry={g.wristSkin} roughness={0.68} texture={skin} bumpScale={0.12} smooth />
        <group
          position={sub3(g.hand, elbow)}
          rotation={handRot}
          ref={(r) => { refs.current.hand = r; }}
        >
          <Hand />
          {stick && (
            <group
              ref={(r) => { refs.current.weaponSlot = r; }}
              position={PALM}
              rotation={HANG_ROT}
            >
              <HeldWeapon />
              <group ref={(r) => { refs.current.leftGrip = r; }} position={[0, 0.062, 0]} />
            </group>
          )}
        </group>
      </group>
    </group>
  );
}

export default function Arms({ rig, poseRef, active }) {
  const joints = useRef([]);
  useFrame(() => {
    if (active && !active()) return; // 不可见（如未上车时的司机）时跳过 IK/关节空转；未传 active 保持原行为
    const pose = poseRef?.current;
    if (!pose) return;
    const spec = weaponSpec();
    const hold = twoHanding();
    const right = joints.current[0]?.current;
    if (right?.weaponSlot) right.weaponSlot.visible = !!spec;
    if (right?.leftGrip && spec?.offHand) {
      right.leftGrip.position.set(spec.offHand[0], spec.offHand[1], spec.offHand[2]);
    }
    for (let i = 0; i < joints.current.length; i++) {
      const r = joints.current[i]?.current;
      const a = pose.arms[i];
      if (!r || !a) continue;
      const sw = world.lock || world.swing > 0 || world.heavy > 0 || Math.abs(a.shoulder) > 1 ? 1 : (rig[i].swing ?? 1);
      if (r.upper) r.upper.rotation.set(-a.shoulder * sw, a.yaw ?? 0, a.roll ?? 0);
      if (r.fore) r.fore.rotation.set(-a.elbow * (0.35 + 0.65 * sw), 0, 0);
      if (r.hand && !hold) {
        const hr = r.handRot || rig[i].handRot || [0, 0, 0];
        const hp = r.handRest;
        r.hand.rotation.set(hr[0], hr[1], hr[2]);
        if (hp) r.hand.position.set(hp[0], hp[1], hp[2]);
      }
    }
    if (right?.weaponSlot) {
      const rot = hold ? GRASP_ROT : HANG_ROT;
      right.weaponSlot.rotation.set(rot[0], rot[1], rot[2]);
    }
    if (hold && right?.hand) {
      right.hand.rotation.set(GRASP_HAND[0], GRASP_HAND[1], GRASP_HAND[2]);
      const hp = right.handRest;
      if (hp) right.hand.position.set(hp[0], hp[1], hp[2]);
    }
    if (hold) {
      const left = joints.current[1]?.current;
      if (right?.leftGrip && left) gripLeftToStaff(left, right.leftGrip);
    }
  });

  return (
    <group>
      {rig.map((arm, i) => (
        <Arm key={i} joints={arm} jointRef={(r) => { joints.current[i] = r; }} />
      ))}
    </group>
  );
}
