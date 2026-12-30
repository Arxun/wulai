import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { publicUrl } from '../../../lib/publicUrl';
import { POSTURE_SPEC } from '../monsters/postureRules';
import * as THREE from 'three';
import { FxLight } from '../fx/FxLight';
import { terrainHeight } from '../maps/ground';
import { getMapId } from '../maps/registry';
import { getMonsterPack } from '../monsters/pack';
import { story } from './storyStore';
import { battleSay } from '../stores/battleSayStore';
import {
  hanshu, HANSHU_MOVES, readHanshuHud, tickHanshuBoss,
  chooseHanshuWipe, retreatHanshuBoss, setHanshuBossTarget, abortHanshuBossRuntime,
} from './ch7BossRuntime';

/**
 * 镇门校尉·韩戍：高细节玄甲长戈 3D 模型（多关节组，非方块堆）+ 战地驱动与预警 + 顶部大号 Boss 血条。
 *
 * 模型身高约 2.86m（小武 1.78m 的大半倍身高压制感），3.1m 青铜黑杆长戈（杆+锋刃+横胡倒刺+长缨+铁鐏）。
 * 导出 buildHanshuModel() 便于单元测试直接验证建模部件与尺寸。
 */

function mat(color, emissive, emissiveIntensity, metalness = 0.6, roughness = 0.42, transparent = false) {
  const m = new THREE.MeshStandardMaterial({
    color, emissive, emissiveIntensity, metalness, roughness, transparent, opacity: transparent ? 0.95 : 1,
  });
  m.userData.baseOpacity = m.opacity;
  return m;
}

export function buildHanshuModel() {
  const armorMat = mat('#25313e', '#123c4e', 0.55, 0.68, 0.36, true);
  const darkIron = mat('#171e28', '#0c2634', 0.45, 0.72, 0.4, true);
  const bronze = mat('#6e5836', '#2b200c', 0.4, 0.75, 0.35, true);
  const capeMat = mat('#1b2530', '#0e2c3c', 0.5, 0.2, 0.9, true);
  const glowMat = new THREE.MeshBasicMaterial({ color: '#6bf5ff', transparent: true, opacity: 0.95, toneMapped: false });
  glowMat.userData.baseOpacity = 0.95;
  const plumeMat = new THREE.MeshBasicMaterial({ color: '#38d6d0', transparent: true, opacity: 0.85, toneMapped: false });
  plumeMat.userData.baseOpacity = 0.85;
  const materials = [armorMat, darkIron, bronze, capeMat, glowMat, plumeMat];

  const root = new THREE.Group();
  const body = new THREE.Group(); // 髋部枢轴（站立离地 1.28m）
  body.position.set(0, 1.28, 0);
  root.add(body);

  const mesh = (geo, m, x, y, z, parent) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = false;
    o.receiveShadow = false;
    o.frustumCulled = false;
    parent.add(o);
    return o;
  };

  // —— 双腿（大腿甲 + 护膝 + 护胫 + 战靴，底端落在 y=0） ——
  const buildLeg = (sx) => {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.22, 0, 0);
    body.add(leg);
    mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.5, 8), armorMat, 0, -0.25, 0, leg);
    const knee = mesh(new THREE.SphereGeometry(0.12, 8, 8), bronze, 0, -0.52, 0.03, leg);
    knee.scale.set(1, 0.85, 1.05);
    mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.44, 8), darkIron, 0, -0.78, 0, leg);
    mesh(new THREE.BoxGeometry(0.06, 0.38, 0.05), bronze, 0, -0.78, 0.09, leg); // 胫甲前筋条
    mesh(new THREE.BoxGeometry(0.21, 0.14, 0.36), darkIron, 0, -1.2, 0.05, leg); // 战靴
    return leg;
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // —— 战裙甲（8 片围腰甲片 + 腰带 + 铜扣） ——
  const skirt = new THREE.Group();
  body.add(skirt);
  const skirtPlates = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pg = new THREE.Group();
    pg.position.set(Math.sin(a) * 0.31, -0.04, Math.cos(a) * 0.31);
    pg.rotation.y = a;
    skirt.add(pg);
    mesh(new THREE.BoxGeometry(0.24, 0.44, 0.04), i % 2 ? armorMat : darkIron, 0, -0.22, 0, pg);
    mesh(new THREE.BoxGeometry(0.25, 0.03, 0.045), bronze, 0, -0.43, 0, pg);
    skirtPlates.push(pg);
  }
  mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.1, 12), bronze, 0, 0.03, 0, skirt);

  // —— 上身躯干（胸甲 + 护心镜 + 叠层山文甲 + 披风） ——
  const torso = new THREE.Group();
  torso.position.set(0, 0.05, 0);
  body.add(torso);
  mesh(new THREE.CylinderGeometry(0.37, 0.29, 0.62, 10), armorMat, 0, 0.34, 0, torso);
  // 胸前护心铜镜（外圈暗铜、内圈幽青发光镜心）
  const mir1 = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 16), bronze, 0, 0.42, 0.33, torso);
  mir1.rotation.x = Math.PI / 2;
  const mir2 = mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.045, 16), glowMat, 0, 0.42, 0.34, torso);
  mir2.rotation.x = Math.PI / 2;
  // 腹前叠甲三排山文甲片
  for (let row = 0; row < 3; row++) {
    for (let c = -2; c <= 2; c++) {
      mesh(new THREE.BoxGeometry(0.09, 0.08, 0.025), row % 2 ? darkIron : armorMat, c * 0.085, 0.1 + row * 0.085, 0.3 - Math.abs(c) * 0.015, torso);
    }
  }
  // 披风后摆（向后斜垂 4 片叠拼）
  const cape = new THREE.Group();
  cape.position.set(0, 0.7, -0.27);
  torso.add(cape);
  for (let i = 0; i < 4; i++) {
    const p = mesh(new THREE.BoxGeometry(0.62 + i * 0.06, 0.36, 0.03), capeMat, 0, -0.17 - i * 0.32, -i * 0.055, cape);
    p.rotation.x = 0.08;
  }

  // —— 双肩饕餮护肩（兽首半球 + 双角 + 发光兽目） ——
  const buildPauldron = (sx) => {
    const sh = new THREE.Group();
    sh.position.set(sx * 0.48, 0.68, 0);
    torso.add(sh);
    const dome = mesh(new THREE.SphereGeometry(0.24, 10, 8), darkIron, sx * 0.04, 0, 0, sh);
    dome.scale.set(1.15, 0.82, 1.05);
    const rim = mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 10), bronze, sx * 0.04, -0.08, 0, sh);
    rim.scale.set(1.1, 1, 1);
    const h1 = mesh(new THREE.ConeGeometry(0.035, 0.22, 6), bronze, sx * 0.14, 0.14, -0.04, sh);
    h1.rotation.z = -sx * 0.55;
    const h2 = mesh(new THREE.ConeGeometry(0.03, 0.16, 6), bronze, sx * 0.08, 0.13, 0.09, sh);
    h2.rotation.x = 0.4;
    mesh(new THREE.SphereGeometry(0.022, 6, 6), glowMat, sx * 0.06, 0.03, 0.22, sh);
    return sh;
  };
  const shL = buildPauldron(-1);
  const shR = buildPauldron(1);

  // —— 铁兜鍪头盔（护耳、顿项帘、抹额、尖顶盔刹、发光双目与长盔缨） ——
  const head = new THREE.Group();
  head.position.set(0, 0.92, 0);
  torso.add(head);
  mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.16, 8), darkIron, 0, -0.12, 0, head); // 颈部
  mesh(new THREE.SphereGeometry(0.2, 12, 10), armorMat, 0, 0.05, 0, head).scale.set(1, 1.08, 1.05);
  mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.07, 12), bronze, 0, 0.0, -0.01, head); // 抹额铜圈
  // 面甲半帘（遮住口鼻只露幽青双目，残魂武将味）
  mesh(new THREE.BoxGeometry(0.28, 0.18, 0.05), darkIron, 0, -0.06, 0.18, head);
  mesh(new THREE.BoxGeometry(0.09, 0.035, 0.03), glowMat, -0.075, 0.06, 0.2, head); // 左幽青眼
  mesh(new THREE.BoxGeometry(0.09, 0.035, 0.03), glowMat, 0.075, 0.06, 0.2, head);  // 右幽青眼
  // 护耳与顿项
  mesh(new THREE.BoxGeometry(0.05, 0.24, 0.2), armorMat, -0.2, -0.04, -0.02, head);
  mesh(new THREE.BoxGeometry(0.05, 0.24, 0.2), armorMat, 0.2, -0.04, -0.02, head);
  mesh(new THREE.BoxGeometry(0.34, 0.3, 0.04), darkIron, 0, -0.12, -0.2, head);
  // 盔刹与长缨
  mesh(new THREE.ConeGeometry(0.07, 0.22, 8), bronze, 0, 0.32, 0, head);
  const plume = mesh(new THREE.BoxGeometry(0.06, 0.5, 0.14), plumeMat, 0, 0.48, -0.12, head);
  plume.rotation.x = -0.42;

  // —— 左臂（垂放护拳） ——
  const armL = new THREE.Group();
  armL.position.set(-0.48, 0.62, 0);
  torso.add(armL);
  mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.46, 8), armorMat, 0, -0.22, 0, armL);
  const forearmL = new THREE.Group();
  forearmL.position.set(0, -0.42, 0);
  armL.add(forearmL);
  mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.38, 8), darkIron, 0, -0.18, 0.02, forearmL);
  mesh(new THREE.BoxGeometry(0.14, 0.14, 0.15), bronze, 0, -0.4, 0.03, forearmL);

  // —— 右臂与肘关节 + 长戈（长戈局部 +Z 朝戈尖，原点在握把） ——
  const armR = new THREE.Group();
  armR.position.set(0.48, 0.62, 0);
  torso.add(armR);
  mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.44, 8), armorMat, 0, -0.2, 0.03, armR);
  const forearmR = new THREE.Group();
  forearmR.position.set(0, -0.4, 0.05);
  armR.add(forearmR);
  mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.36, 8), darkIron, 0, -0.17, 0.05, forearmR);
  mesh(new THREE.BoxGeometry(0.15, 0.15, 0.16), bronze, 0, -0.33, 0.08, forearmR); // 右拳（握戈位）

  const spear = new THREE.Group();
  spear.position.set(0, -0.33, 0.08);
  forearmR.add(spear);
  const shaftGeo = new THREE.CylinderGeometry(0.03, 0.034, 3.1, 10);
  shaftGeo.rotateX(Math.PI / 2); // +Y 轴转为 +Z
  mesh(shaftGeo, darkIron, 0, 0, 0.65, spear);
  // 长杆上的铜箍
  for (const zc of [-0.6, 0.4, 1.4, 1.88]) {
    const bandGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8);
    bandGeo.rotateX(Math.PI / 2);
    mesh(bandGeo, bronze, 0, 0, zc, spear);
  }
  // 主锋刃（锥尖朝 +Z）与血槽发光条
  const tipGeo = new THREE.ConeGeometry(0.075, 0.56, 6);
  tipGeo.rotateX(Math.PI / 2);
  mesh(tipGeo, bronze, 0, 0, 2.46, spear);
  const glowTipGeo = new THREE.ConeGeometry(0.042, 0.6, 6);
  glowTipGeo.rotateX(Math.PI / 2);
  mesh(glowTipGeo, glowMat, 0, 0, 2.48, spear);
  // 戈横枝（胡刃，侧向锋利横枝）与倒钩
  mesh(new THREE.BoxGeometry(0.52, 0.035, 0.055), bronze, -0.18, 0, 2.08, spear);
  mesh(new THREE.BoxGeometry(0.46, 0.018, 0.03), glowMat, -0.18, 0.02, 2.08, spear);
  const huGeo = new THREE.ConeGeometry(0.04, 0.3, 5);
  huGeo.rotateX(-Math.PI / 2); // 朝 -Z 倒钩
  mesh(huGeo, bronze, -0.42, 0, 1.94, spear);
  // 戈下长缨（幽青魂火流苏）
  const tassel = mesh(new THREE.ConeGeometry(0.08, 0.4, 7), plumeMat, 0, -0.16, 1.86, spear);
  tassel.rotation.x = Math.PI;
  // 尾部铁鐏
  const pomGeo = new THREE.ConeGeometry(0.04, 0.18, 6);
  pomGeo.rotateX(-Math.PI / 2);
  mesh(pomGeo, bronze, 0, 0, -0.95, spear);

  // 地面脱手掉落的长戈（死亡时显示在脚边，手中长戈隐藏）
  const droppedSpear = new THREE.Group();
  const dropShaftGeo = shaftGeo.clone();
  const dShaft = new THREE.Mesh(dropShaftGeo, darkIron);
  dShaft.position.z = 0.65;
  droppedSpear.add(dShaft);
  const dTip = new THREE.Mesh(tipGeo, bronze);
  dTip.position.z = 2.46;
  droppedSpear.add(dTip);
  const dCross = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.035, 0.055), bronze);
  dCross.position.set(-0.18, 0, 2.08);
  droppedSpear.add(dCross);
  droppedSpear.visible = false;
  root.add(droppedSpear);

  // 脚下幽青残魂双环与魂光
  const haloGeo = new THREE.RingGeometry(0.85, 1.0, 40).rotateX(-Math.PI / 2);
  const halo1 = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ color: '#4de8ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  halo1.position.y = 0.05;
  root.add(halo1);
  const halo2 = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.33, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2fb8d8', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  halo2.position.y = 0.04;
  root.add(halo2);

  return {
    root, body, torso, head, legL, legR, armL, armR, forearmR, spear, droppedSpear,
    cape, plume, skirtPlates, halo1, halo2,
    materials, glowMat, armorMat,
  };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * clamp01(t);
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

function bell(t, center, width) {
  const d = (t - center) / width;
  return Math.exp(-d * d);
}

/** 每帧关节姿态驱动（把 buildHanshuModel 的分件摆成呼吸/迈步/突刺/横扫/顿戈/冲阵/怒吼/战败跪伏）。 */
function applyHanshuPose(m, h, now) {
  const clip = h.animClip || 'Idle';
  const k = h.moveDur > 0 ? clamp01(h.moveT / h.moveDur) : 0;

  // 复位基准
  m.body.position.set(0, 1.28, 0);
  m.body.rotation.set(0, 0, 0);
  m.torso.rotation.set(0, 0, 0);
  m.torso.position.set(0, 0.05, 0);
  m.head.rotation.set(0, 0, 0);
  m.legL.rotation.set(0, 0, 0);
  m.legR.rotation.set(0, 0, 0);
  m.armL.rotation.set(0, 0, -0.12);
  m.armR.rotation.set(-0.35, 0, 0.08);
  m.forearmR.rotation.set(-0.35, 0, 0);
  m.spear.rotation.set(-1.05, 0, 0); // 斜立拄地
  m.spear.visible = true;
  m.droppedSpear.visible = false;

  let soulBright = 0.95 + Math.sin(now * 3.2) * 0.1;
  let fadeOpacity = 1;

  if (clip === 'Idle') {
    m.body.position.y = 1.28 + Math.sin(now * 2.2) * 0.015;
    m.torso.rotation.x = 0.03 + Math.sin(now * 2.2) * 0.02;
    m.head.rotation.y = Math.sin(now * 0.8) * 0.12;
    m.spear.rotation.x = -1.05 + Math.sin(now * 1.4) * 0.04;
    m.cape.rotation.x = 0.05 + Math.sin(now * 1.7) * 0.04;
  } else if (clip === 'Walk') {
    const wp = now * 7.2;
    const sw = Math.sin(wp);
    m.legL.rotation.x = sw * 0.52;
    m.legR.rotation.x = -sw * 0.52;
    m.body.position.y = 1.28 - Math.abs(Math.cos(wp)) * 0.06 + 0.04;
    m.torso.rotation.x = 0.1;
    m.torso.rotation.y = sw * 0.12;
    m.armL.rotation.x = -sw * 0.35;
    m.armR.rotation.x = -0.55 + sw * 0.12;
    m.spear.rotation.x = -0.85;
    m.cape.rotation.x = 0.28 + Math.sin(wp * 2) * 0.08;
  } else if (clip === 'Attack') {
    // 三段突刺：对应 HANSHU_MOVES.stab.hits = [0.40, 0.64, 0.86]
    const p1 = bell(k, 0.4, 0.09), p2 = bell(k, 0.64, 0.085), p3 = bell(k, 0.86, 0.08);
    const thrust = Math.max(p1, p2, p3);
    const wind = k < 0.32 ? smooth(k / 0.32) : 0;
    m.torso.rotation.y = lerp(0, -0.45, wind * (1 - thrust)) + thrust * 0.38;
    m.torso.rotation.x = 0.12 + thrust * 0.22;
    m.body.position.y = 1.28 - thrust * 0.1;
    m.legL.rotation.x = -0.35 - thrust * 0.35;
    m.legR.rotation.x = 0.3 + thrust * 0.15;
    m.armR.rotation.x = lerp(-0.7, -1.52, thrust) - wind * 0.2;
    m.armR.rotation.z = 0.1 + thrust * 0.08;
    m.forearmR.rotation.x = lerp(-0.7, -0.15, thrust);
    m.spear.rotation.x = lerp(-1.1, -0.05, thrust) + (1 - thrust) * wind * 0.4;
    m.armL.rotation.set(-0.6, 0.2, -0.5);
  } else if (clip === 'Combo2') {
    // 大横扫：蓄力（0~0.32）-> 横扫（0.32~0.62）-> 收势（0.62~1）
    const wind = smooth(k / 0.32);
    const sweepP = smooth((k - 0.32) / 0.3);
    m.torso.rotation.y = lerp(0, -1.15, wind) * (1 - sweepP) + lerp(0, 1.25, sweepP) * wind;
    m.torso.rotation.x = 0.18;
    m.body.position.y = 1.28 - 0.12;
    m.legL.rotation.x = -0.3;
    m.legR.rotation.x = 0.25;
    m.armR.rotation.x = -1.35;
    m.armR.rotation.z = lerp(0.2, 1.15, wind) * (1 - sweepP) + lerp(0, -0.4, sweepP) * wind;
    m.forearmR.rotation.x = -0.2;
    m.spear.rotation.x = -0.08;
    m.armL.rotation.set(-0.9, 0, -0.8);
  } else if (clip === 'Slam') {
    // 高举顿戈（0~0.42）-> 猛砸落地（0.42~0.6）-> 定身余威（0.6~1）
    const up = smooth(k / 0.42);
    const down = smooth((k - 0.42) / 0.18);
    const armAng = lerp(-0.4, -2.45, up) + down * 2.05;
    m.armR.rotation.x = armAng;
    m.forearmR.rotation.x = lerp(-0.3, -0.5, up) * (1 - down) - 0.1 * down;
    m.spear.rotation.x = lerp(-1.1, -0.55, down); // 举时朝天，砸下斜插地面
    m.torso.rotation.x = lerp(-0.18 * up, 0.48, down);
    m.body.position.y = lerp(1.28, 1.12, down);
    m.legL.rotation.x = -0.45 * down;
    m.legR.rotation.x = 0.32 * down;
    m.armL.rotation.set(lerp(-0.2, -1.9, up) + down * 1.3, 0, -0.35);
    soulBright = 1.1 + down * 0.6;
  } else if (clip === 'Charge') {
    const wp = now * 15;
    m.body.position.y = 1.22;
    m.torso.rotation.x = 0.42;
    m.legL.rotation.x = Math.sin(wp) * 0.75;
    m.legR.rotation.x = -Math.sin(wp) * 0.75;
    m.armR.rotation.x = -1.45;
    m.armR.rotation.z = 0.28;
    m.forearmR.rotation.x = -0.1;
    m.spear.rotation.x = -0.02;
    m.armL.rotation.set(0.6, 0, -0.4);
    m.cape.rotation.x = 0.6;
  } else if (clip === 'Roar') {
    const s = Math.sin(now * 9) * 0.03;
    m.torso.rotation.x = -0.16 + s;
    m.head.rotation.x = -0.28;
    m.armR.rotation.x = -2.3;
    m.spear.rotation.x = -1.5; // 长戈指天
    m.armL.rotation.set(-2.1, 0, -0.4);
    m.body.position.y = 1.3;
    soulBright = 1.5 + Math.sin(now * 14) * 0.3;
  } else if (clip === 'Defeat') {
    // 长戈脱手 -> 踉跄跪地低头 -> 残魂透明化消散
    const u = clamp01(h.deathT / 2.5);
    const fallK = smooth(u / 0.65);
    m.body.position.y = lerp(1.28, 0.62, fallK);
    m.legL.rotation.x = lerp(0, -1.35, fallK);
    m.legR.rotation.x = lerp(0, -1.2, fallK);
    m.torso.rotation.x = lerp(0, 0.55, fallK) + Math.sin(h.deathT * 9) * 0.05 * (1 - fallK);
    m.head.rotation.x = lerp(0, 0.5, fallK);
    m.armL.rotation.set(-0.4 * fallK, 0, -0.5);
    m.armR.rotation.set(-0.25 * fallK, 0, 0.35);
    m.spear.visible = u < 0.12; // 前 0.3s 脱手
    m.droppedSpear.visible = u >= 0.12;
    m.droppedSpear.position.set(0.75, 0.08 - (h.yOffset || 0), 0.55);
    m.droppedSpear.rotation.set(0, 0.7, 0.02);
    fadeOpacity = lerp(0.95, 0.18, smooth((u - 0.25) / 0.75));
    soulBright = lerp(1.4, 0.4, u);
  }

  m.spear.visible = m.spear.visible && !(clip === 'Defeat' && h.deathT > 0.3);
  m.cape.rotation.x = Math.max(m.cape.rotation.x, 0.04);
  // 甲片呼吸/残魂材质透明度与亮度统一写
  m.materials.forEach((matx) => {
    matx.opacity = matx.userData.baseOpacity * fadeOpacity;
    matx.transparent = true;
    matx.depthWrite = fadeOpacity > 0.75;
  });
  m.glowMat.opacity = Math.min(1, soulBright * fadeOpacity);
  m.halo1.rotation.z = now * 0.9;
  m.halo2.rotation.z = -now * 0.6;
  m.halo1.material.opacity = 0.55 * fadeOpacity;
  m.halo2.material.opacity = 0.35 * fadeOpacity;
}

/** 主角光环魂火星实例粒子（绕身螺旋上升）。 */
function buildSparkData() {
  return Array.from({ length: 36 }, (_, i) => ({
    ang: (i / 36) * Math.PI * 2,
    r: 0.55 + (i % 5) * 0.16,
    speed: 0.4 + (i % 7) * 0.08,
    phase: (i * 0.17) % 1,
  }));
}

/** 挂在 ch7-gate/Scene.jsx（Canvas 内）的韩戍 Boss 导演与精模组件。 */

function brokenRingVisible(pbLeft, show) { return Boolean(pbLeft > 0 && show); }
const _hanshuFxTexCache = new Map();
function getHanshuRuneTex() {
  if (_hanshuFxTexCache.has('rune')) return _hanshuFxTexCache.get('rune');
  const t = new THREE.TextureLoader().load(publicUrl('/props/fx/magic-circle-runes.png'));
  t.colorSpace = THREE.SRGBColorSpace;
  _hanshuFxTexCache.set('rune', t);
  return t;
}
function getHanshuBreakLabelTex() {
  if (_hanshuFxTexCache.has('label')) return _hanshuFxTexCache.get('label');
  let tex = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 384; c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 74px "Songti SC","STSong","Noto Serif SC",serif';
      ctx.shadowColor = 'rgba(255,190,40,0.85)'; ctx.shadowBlur = 18;
      ctx.lineWidth = 8; ctx.strokeStyle = '#3a2202';
      ctx.strokeText('破防！', 192, 66);
      const g = ctx.createLinearGradient(0, 20, 0, 112);
      g.addColorStop(0, '#fff7cf'); g.addColorStop(0.5, '#ffd54a'); g.addColorStop(1, '#ffae2b');
      ctx.fillStyle = g;
      ctx.fillText('破防！', 192, 66);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
    }
  }
  _hanshuFxTexCache.set('label', tex);
  return tex;
}

export function Ch7HanshuBossStage({ resolvePlayerObstacles = null }) {
  const groupRef = useRef();
  const kneelGroupRef = useRef(null);
  const breakCircleRef = useRef(null);
  const breakOuterRef = useRef(null);
  const breakInnerRef = useRef(null);
  const breakLabelRef = useRef(null);
  const breakLabelMatRef = useRef(null);
  const sparkRef = useRef();
  const fxLightRef = useRef();
  const model = useMemo(() => buildHanshuModel(), []);
  const sparkData = useMemo(() => buildSparkData(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const lastSwing = useRef(0);

  const geo = useMemo(() => ({
    circle: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
    sector: new THREE.CircleGeometry(1, 36, -Math.PI / 2 - 1.2, 2.4).rotateX(-Math.PI / 2),
    strip: (() => { const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.translate(0, 0, 0.5); return g; })(),
    ring: new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2),
  }), []);

  const teleRefs = {
    circleO: useRef(), circleI: useRef(),
    sectorO: useRef(), sectorI: useRef(),
    stripO: useRef(), stripI: useRef(),
  };
  const followRefs = [useRef(), useRef(), useRef(), useRef()];
  const ringRefs = [useRef(), useRef(), useRef(), useRef(), useRef(), useRef()];

  useEffect(() => () => {
    // 仅在组件真正卸载（切走 ch7-gate 或重进）时清运行时；正常 Boss 胜利后切 ch8-fall 也会卸载
    abortHanshuBossRuntime();
  }, []);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt || 0.016, 0.08);
    const now = state.clock.elapsedTime;

    // 绑定怪表中的 Boss 实体
    const ent = getMonsterPack().find((m) => m && (m.bossAi === 'ch7Boss' || m.kind === 'hanshuGeneral')) || null;
    if (ent) setHanshuBossTarget(ent);

    tickHanshuBoss(dt);
    void story;

    const show = hanshu.stage !== 'idle' && hanshu.stage !== 'aftermath';
    if (groupRef.current) {
      groupRef.current.visible = show;
      if (show) {
        groupRef.current.position.set(hanshu.x, terrainHeight(hanshu.x, hanshu.z) + (hanshu.yOffset || 0), hanshu.z);
        groupRef.current.rotation.y = hanshu.yaw;
        applyHanshuPose(model, hanshu, now);
        // 让 root 贴地，yOffset 只作用于身体起伏（Defeat 不悬浮）
        model.root.position.set(0, 0, 0);
      }
    }
    if (fxLightRef.current) {
      fxLightRef.current.intensity = show ? (3.2 + (hanshu.phase === 2 ? 1.5 : 0) + Math.sin(now * 5) * 0.4) : 0;
    }

    // 架势崩解（破防）：下沉 0.45m + 前倾 0.5rad 跪地姿态 + 脚下金色旋转法阵 + 头顶「破防！」金字
    const pbLeft = Math.max(hanshu.postureBrokenT || 0, ent ? (ent.postureBrokenT || 0) : 0);
    const pbK = pbLeft > 0 ? Math.max(0, Math.min(1, (POSTURE_SPEC.duration - pbLeft) / 0.16, pbLeft / 0.3)) : 0;
    if (kneelGroupRef.current) {
      kneelGroupRef.current.position.y = -0.45 * pbK;
      kneelGroupRef.current.rotation.x = 0.5 * pbK;
    }
    const showBreak = brokenRingVisible(pbLeft, show);
    if (breakCircleRef.current) {
      breakCircleRef.current.visible = showBreak;
      if (showBreak) {
        breakCircleRef.current.position.set(hanshu.x, terrainHeight(hanshu.x, hanshu.z) + 0.14, hanshu.z);
        if (breakOuterRef.current) { breakOuterRef.current.rotation.z += dt * 1.4; breakOuterRef.current.scale.setScalar(0.85 + pbK * 0.3); }
        if (breakInnerRef.current) breakInnerRef.current.rotation.z -= dt * 2.1;
      }
    }
    if (breakLabelRef.current) {
      breakLabelRef.current.visible = showBreak;
      if (showBreak) {
        breakLabelRef.current.position.set(hanshu.x, terrainHeight(hanshu.x, hanshu.z) + 3.45 + Math.sin(now * 5.5) * 0.08, hanshu.z);
        breakLabelRef.current.scale.set(2.3 * (0.85 + pbK * 0.25), 0.78 * (0.85 + pbK * 0.25), 1);
      }
      if (breakLabelMatRef.current) breakLabelMatRef.current.opacity = Math.min(1, pbK * 1.2);
    }

    // 魂火星
    if (sparkRef.current) {
      sparkRef.current.visible = show;
      if (show) {
        const burst = hanshu.stage === 'victory' ? 2.4 : 1;
        for (let i = 0; i < sparkData.length; i++) {
          const s = sparkData[i];
          const life = (now * s.speed + s.phase) % 1;
          const a = s.ang + now * 0.8;
          dummy.position.set(Math.cos(a) * s.r, life * 3.4 * burst, Math.sin(a) * s.r);
          dummy.scale.setScalar((1 - life) * 0.055 * (hanshu.stage === 'victory' ? 1.5 : 1));
          dummy.updateMatrix();
          sparkRef.current.setMatrixAt(i, dummy.matrix);
        }
        sparkRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // 技能预警红区
    for (const key of Object.keys(teleRefs)) {
      if (teleRefs[key].current) teleRefs[key].current.visible = false;
    }
    if (hanshu.stage === 'fight' && hanshu.warnKind && hanshu.warnKind !== 'none' && !story.talkId) {
      const y = terrainHeight(hanshu.x, hanshu.z) + 0.14;
      const pair = hanshu.warnKind === 'circle'
        ? [teleRefs.circleO, teleRefs.circleI]
        : hanshu.warnKind === 'sector'
          ? [teleRefs.sectorO, teleRefs.sectorI]
          : [teleRefs.stripO, teleRefs.stripI];
      const prog = clamp01(hanshu.warnProgress || 0);
      if (hanshu.warnKind === 'strip') {
        const w = hanshu.warnHalfW * 2, l = hanshu.warnLen;
        pair[0].current?.scale.set(w, 1, l);
        pair[1].current?.scale.set(w, 1, l * prog);
      } else {
        pair[0].current?.scale.set(hanshu.warnR, 1, hanshu.warnR);
        pair[1].current?.scale.set(hanshu.warnR * prog, 1, hanshu.warnR * prog);
      }
      pair.forEach((ref, idx) => {
        if (!ref.current) return;
        ref.current.visible = true;
        ref.current.position.set(hanshu.x, y + idx * 0.025, hanshu.z);
        ref.current.rotation.y = hanshu.warnYaw;
      });
    }

    // 阴火追魂预警圈
    followRefs.forEach((r) => { if (r.current) r.current.visible = false; });
    if (hanshu.stage === 'fight' && !story.talkId) {
      hanshu.followZones.forEach((z, i) => {
        const r = followRefs[i]?.current;
        if (!r || z.fired) return;
        const pr = clamp01(z.t / z.delay);
        r.visible = true;
        r.position.set(z.x, terrainHeight(z.x, z.z) + 0.15, z.z);
        r.scale.set(z.r, 1, z.r);
        const fill = r.children[1];
        if (fill) fill.scale.set(pr, 1, pr);
      });
    }

    // 冲击波扩散环
    ringRefs.forEach((r) => { if (r.current) r.current.visible = false; });
    hanshu.shockRings.slice(0, 6).forEach((sr, i) => {
      const r = ringRefs[i]?.current;
      if (!r) return;
      const k = clamp01(sr.t / sr.dur);
      const sc = Math.max(0.1, sr.maxR * k);
      r.visible = true;
      r.position.set(sr.x, terrainHeight(sr.x, sr.z) + 0.18, sr.z);
      r.scale.set(sc, 1, sc);
      r.material.color.set(sr.ghost ? '#5ef2d8' : (hanshu.stage === 'victory' ? '#5ef2ff' : '#ff4838'));
      r.material.opacity = (1 - k) * 0.75;
    });
    void lastSwing;
  });

  return (
    <group>
      <group ref={groupRef} visible={false}>
        <group ref={kneelGroupRef}>
          <primitive object={model.root} />
        </group>
        <FxLight ref={fxLightRef} position={[0, 2.1, 0.6]} color="#4de8ff" intensity={3.2} distance={11} decay={2} />
        <instancedMesh ref={sparkRef} args={[undefined, undefined, 36]} frustumCulled={false} visible={false}>
          <sphereGeometry args={[1, 6, 5]} />
          <meshBasicMaterial color="#6bf5ff" toneMapped={false} />
        </instancedMesh>
      </group>

      {/* 破防金色旋转裂纹法阵与头顶「破防！」金字（复用离线符文法阵贴图，纯视觉零音效） */}
      <group ref={breakCircleRef} visible={false}>
        <mesh ref={breakOuterRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={6}>
          <planeGeometry args={[5.4, 5.4]} />
          <meshBasicMaterial map={getHanshuRuneTex()} color="#ffcf4a" transparent opacity={0.92} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh ref={breakInnerRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} renderOrder={6}>
          <planeGeometry args={[3.6, 3.6]} />
          <meshBasicMaterial map={getHanshuRuneTex()} color="#ffe694" transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      </group>
      <sprite ref={breakLabelRef} visible={false} renderOrder={8}>
        <spriteMaterial ref={breakLabelMatRef} map={getHanshuBreakLabelTex()} transparent depthWrite={false} toneMapped={false} />
      </sprite>

      {/* 三种技能地面预警 */}
      <mesh ref={teleRefs.circleO} geometry={geo.circle} visible={false} renderOrder={4}>
        <meshBasicMaterial color="#ff1e30" transparent opacity={0.25} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={teleRefs.circleI} geometry={geo.circle} visible={false} renderOrder={5}>
        <meshBasicMaterial color="#ff4452" transparent opacity={0.48} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={teleRefs.sectorO} geometry={geo.sector} visible={false} renderOrder={4}>
        <meshBasicMaterial color="#ff1e30" transparent opacity={0.25} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={teleRefs.sectorI} geometry={geo.sector} visible={false} renderOrder={5}>
        <meshBasicMaterial color="#ff4452" transparent opacity={0.48} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={teleRefs.stripO} geometry={geo.strip} visible={false} renderOrder={4}>
        <meshBasicMaterial color="#ff1e30" transparent opacity={0.25} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={teleRefs.stripI} geometry={geo.strip} visible={false} renderOrder={5}>
        <meshBasicMaterial color="#ff4452" transparent opacity={0.48} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {/* 阴火追魂圈 */}
      {followRefs.map((r, i) => (
        <group key={`f${i}`} ref={r} visible={false}>
          <mesh geometry={geo.circle} renderOrder={4} position={[0, 0, 0]}>
            <meshBasicMaterial color="#2be8c8" transparent opacity={0.25} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={geo.circle} renderOrder={5} position={[0, 0.02, 0]}>
            <meshBasicMaterial color="#6fffe0" transparent opacity={0.45} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      {/* 冲击波环 */}
      {ringRefs.map((r, i) => (
        <mesh key={`r${i}`} ref={r} geometry={geo.ring} visible={false} renderOrder={6}>
          <meshBasicMaterial color="#ff4838" transparent opacity={0.7} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
      {/* resolvePlayerObstacles 由 chapter1 绑定到 deps，组件接收仅作透传说明 */}
      {resolvePlayerObstacles ? null : null}
    </group>
  );
}

/** 修复 followRefs 圆心子填充 mesh（组件渲染时填充圈需有子网格，补一个包装） */
export function Ch7HanshuBossHud() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 80);
    return () => clearInterval(id);
  }, []);

  // 韩戍二阶段开启时发一条底部非阻塞窄字幕提醒（不弹对话、不锁移动）；hooks 放在所有提前 return 之前
  useEffect(() => {
    let prevStage = '';
    let prevPhase = 0;
    const id = setInterval(() => {
      if (getMapId() !== 'ch7-gate') { prevStage = ''; prevPhase = 0; return; }
      const h = readHanshuHud();
      if (h.stage === 'fight' && prevStage === 'fight' && prevPhase === 1 && h.phase === 2) {
        battleSay('', '韩戍旧军令暴走！躲开红圈和青色追魂火，往他侧背打。', { priority: 2, duration: 4.2 });
      }
      prevStage = h.stage;
      prevPhase = h.phase;
    }, 100);
    return () => clearInterval(id);
  }, []);

  if (typeof document === 'undefined') return null;
  if (getMapId() !== 'ch7-gate') return null;
  const v = readHanshuHud();
  const fighting = ['intro', 'fight', 'victory'].includes(v.stage);
  const wiping = v.stage === 'wipe';
  if (!fighting && !wiping) return null;

  const target = document.querySelector('.mobile-game-frame') || document.querySelector('.page .frame') || document.body;
  const posMode = target !== document.body ? 'absolute' : 'fixed';
  const pct = Math.max(0, Math.min(100, (v.hp / v.maxHp) * 100));

  return createPortal(
    <div style={{ position: posMode, inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 45, overflow: 'hidden' }}>
      {fighting ? (
        <>
          <div
            style={{
              position: posMode, top: 8, left: '50%', transform: 'translateX(-50%)',
              width: 'min(460px, 50%)', background: 'rgba(10,14,20,0.8)', boxSizing: 'border-box',
              border: '1px solid rgba(110,230,255,0.34)', borderRadius: 8,
              padding: '6px 11px 9px', boxShadow: '0 3px 12px rgba(0,0,0,0.35)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
              <span style={{ color: '#e8f6ff', fontSize: 14, fontWeight: 700, letterSpacing: 1 }}>{v.name}</span>
              <span style={{ color: '#8fd8e8', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>{v.hp} / {v.maxHp}</span>
            </div>
            <div style={{ position: 'relative', height: 8, background: '#1a1418', borderRadius: 4, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.14)' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg,#8a0d18,#e01b2c 65%,#ff6a4a)', transition: 'width 80ms linear' }} />
              <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.45)' }} />
            </div>
            <div style={{ marginTop: 3 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, lineHeight: '11px', color: v.postureBroken ? '#ffe58a' : '#d7bd79', marginBottom: 2, fontWeight: v.postureBroken ? 700 : 400 }}>
                <span>{v.postureBroken ? '架势崩解 · 承伤 +30%' : '架势'}</span>
                <span>{v.postureBroken ? `${(v.postureBrokenLeft || 0).toFixed(1)}s` : `${v.posture || 0} / ${v.postureMax || 100}`}</span>
              </div>
              <div style={{ position: 'relative', height: 5, background: '#1b150b', borderRadius: 3, overflow: 'hidden', border: '1px solid rgba(255,210,90,0.34)' }}>
                <div style={{ width: `${v.postureBroken ? 100 : Math.min(100, ((v.posture || 0) / (v.postureMax || 100)) * 100)}%`, height: '100%', background: v.postureBroken ? 'linear-gradient(90deg,#fff2b0,#ffd24a,#fff8dc)' : 'linear-gradient(90deg,#9e7226,#ffd45a)', transition: 'width 80ms linear' }} />
              </div>
            </div>
            {v.moveLabel || v.stage === 'intro' ? (
              <div style={{
                display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 3, fontSize: 10.5, color: '#bfe9f2',
                whiteSpace: 'nowrap', overflow: 'hidden',
              }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.sub}</span>
                <span style={{ color: '#ffb86a', flex: 'none' }}>
                  {v.stage === 'intro' ? '准备迎敌' : `${v.moveLabel}（躲红区）`}
                </span>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => retreatHanshuBoss()}
            style={{
              position: posMode, top: 46, right: 10, pointerEvents: 'auto',
              padding: '3px 8px', borderRadius: 6, cursor: 'pointer',
              background: 'rgba(16,20,28,0.78)', border: '1px solid rgba(235,214,160,0.4)',
              color: '#f1dfb0', fontSize: 11,
            }}
          >
            暂退去练级
          </button>
        </>
      ) : null}

      {wiping ? (
        <div style={{ position: posMode, inset: 0, background: 'rgba(4,6,10,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'auto' }}>
          <div style={{ width: 'min(440px, 72%)', maxHeight: '88%', overflowY: 'auto', boxSizing: 'border-box', background: 'rgba(14,18,26,0.96)', border: '1px solid rgba(110,230,255,0.45)', borderRadius: 11, padding: '14px 18px' }}>
            <div style={{ color: '#7ee8ff', fontSize: 17, fontWeight: 700, marginBottom: 7, letterSpacing: 1 }}>被韩戍的军煞震退</div>
            <div style={{ color: '#e8eef2', fontSize: 12.5, lineHeight: 1.55, marginBottom: 6 }}>
              老校尉长戈一拄，没下死手，只把你震出了战圈。他守的是五十年的死规矩——硬拼拼不过，不丢人。
            </div>
            <div style={{ color: '#b8cad6', fontSize: 11.5, lineHeight: 1.5, marginBottom: 11 }}>
              打不过就去练级：回前几章山路、乱石坡或外圈阴兵处刷怪升级，或在门底街换件好兵器、找老灶换汤换药，随时再来。
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <button
                type="button"
                onClick={() => chooseHanshuWipe('retry')}
                style={{ padding: '8px 11px', borderRadius: 7, fontSize: 13, border: '1px solid rgba(110,230,255,0.55)', background: 'rgba(28,68,86,0.7)', color: '#e8fbff', cursor: 'pointer' }}
              >
                原地满状态再战（韩戍回阶段检查点血量）
              </button>
              <button
                type="button"
                onClick={() => chooseHanshuWipe('retreat')}
                style={{ padding: '7px 11px', borderRadius: 7, fontSize: 12.5, border: '1px solid rgba(235,214,160,0.45)', background: 'rgba(40,34,22,0.75)', color: '#f1dfb0', cursor: 'pointer' }}
              >
                先撤去练级整顿（不扣经验、不掉装备）
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>,
    target,
  );
}
