import * as THREE from 'three';
import { mulberry32 } from '../../../../lib/math/random';
import {
  ballPart,
  beamBetween,
  boxPart,
  coloredGeo,
  cylPart,
  mergeParts,
  slopedSheet,
  tileRoof,
} from '../kit/ch7Geometry';
import { furnitureGeometry } from '../kit/furniture';
import { propMesh } from '../kit/props';
import { ROOM } from './furnish';

/**
 * 半山居 · 新建模模式几何拼装（纯 JS，无 React / 无 DOM / 无音频依赖，可直接进 vitest）。
 *
 * 碰撞对齐原则（与 banshan/obstacles.js 的 2D AABB 一一对应，不留隐形墙、不让人穿进木构件）：
 * - 西墙碰撞 x∈[-6.08,-5.72]：墙面最内表面严格收在 x = -5.72；
 * - 东墙碰撞 x∈[5.72,6.08]：最内面收在 x = 5.72；
 * - 北墙碰撞 z∈[-5.03,-4.67]：最内面收在 z = -4.67；
 * - 南墙两段碰撞 z∈[5.97,6.33]、x∈[-5.8,-1.4]∪[1.4,5.8]：最内面收在 z = 5.97，敞开门扇贴内墙且 z ≥ 5.975；
 * - 院墙碰撞 z∈[7.97,8.33]、x∈[-8.2,-1.2]∪[1.2,8.2]：矮墙与瓦墙帽都收在这个盒子里；
 * - 院门双扇是可动组件（gateLeafGeometry），关闭时盖住 |x|≤1.15 对应闭门碰撞盒，敞开时转到门外侧 z>8.33；
 * - 屋顶、椽檩、瓜柱、烟囱、檐下挂灯全部在 y ≥ 1.88m 高空或墙外，只做画面不占地面碰撞；
 * - 静态小道具只摆在原有碰撞盒 footprint 内（柜台面、桌面、已锁碰撞的缸/篮/木箱原位），不新增无碰撞障碍。
 */

export const INN_DIMS = {
  wallH: 3.0,
  eaveY: 3.05,
  ridgeY: 5.25,
  ridgeZ: 0.65,
  halfSpan: 7.1,
  roofLength: 13.4,
  doorHalfW: 1.4,
  doorH: 2.32,
  gateZ: 8.15,
};

const C = {
  timber: '#2f2118',
  post: '#38281d',
  wood: '#4a3528',
  plankA: '#3b2b21',
  plankB: '#33251c',
  floorA: '#4e3a2b',
  floorB: '#554030',
  floorC: '#473428',
  plaster: '#a19784',
  plasterDamp: '#7d7566',
  stone: '#515a59',
  stoneDark: '#3e4645',
  stoneMoss: '#495349',
  brass: '#c49a4c',
  tileDark: '#242b33',
  tileMid: '#323c47',
  ridge: '#20262d',
};

/** 复制缓存几何并套矩阵放进待合并列表（不修改 furniture/props 的共享缓存）。 */
function appendGeo(list, src, x, y, z, yaw = 0) {
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.color) {
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  }
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  list.push(g);
}

function conePart(list, r, h, seg, color, x, y, z, rot = null) {
  const g = new THREE.ConeGeometry(r, h, seg);
  if (rot) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)));
  } else {
    g.translate(x, y, z);
  }
  list.push(coloredGeo(g, color));
}

/** 传统竹骨油纸红灯笼：灯盖、竹篾箍、灯穗进 solid，暖光灯身进 glow（自发光）。 */
function addLantern(solid, glow, x, y, z, scale = 1, cordLen = 0.24) {
  const s = scale;
  boxPart(solid, 0.016 * s, cordLen, 0.016 * s, '#1c1510', x, y + 0.19 * s + cordLen * 0.5, z);
  cylPart(solid, 0.13 * s, 0.18 * s, 0.06 * s, 8, '#2b1d14', x, y + 0.16 * s, z);
  cylPart(glow, 0.165 * s, 0.165 * s, 0.26 * s, 12, '#ffb45f', x, y, z);
  for (const off of [-0.085, 0, 0.085]) {
    cylPart(solid, 0.17 * s, 0.17 * s, 0.011 * s, 12, '#6a2b20', x, y + off * s, z);
  }
  cylPart(solid, 0.17 * s, 0.12 * s, 0.06 * s, 8, '#2b1d14', x, y - 0.16 * s, z);
  boxPart(solid, 0.026 * s, 0.2 * s, 0.026 * s, '#9a2d22', x, y - 0.28 * s, z);
}

/**
 * 一面分格无重叠的木构墙（裙板、压线、潮痕带、粉墙、阑额分段严丝合缝拼成，最内表面统一在 inner，绝不 z-fight）。
 * axis='z' 墙沿 Z 延伸（东西墙），axis='x' 墙沿 X 延伸（南北墙）；dir 从墙面指向室内（+1 或 -1）。
 */
function addFinishedWall(solid, upper, { axis, inner, dir, from, to, y0 = 0, y1 = 3.0, columns = [] }) {
  const boxTo = (list, s0, s1, ya, yb, thick, color, inset = 0) => {
    if (s1 - s0 <= 0.002 || yb - ya <= 0.002) return;
    const face = inner - dir * inset; // 最内表面
    const c = face - dir * (thick * 0.5);
    if (axis === 'z') boxPart(list, thick, yb - ya, s1 - s0, color, c, (ya + yb) * 0.5, (s0 + s1) * 0.5);
    else boxPart(list, s1 - s0, yb - ya, thick, color, (s0 + s1) * 0.5, (ya + yb) * 0.5, c);
  };
  const box = (s0, s1, ya, yb, thick, color, inset = 0) => boxTo(solid, s0, s1, ya, yb, thick, color, inset);
  const boxUp = (s0, s1, ya, yb, thick, color, inset = 0) => boxTo(upper, s0, s1, ya, yb, thick, color, inset);


  // 墙内芯背衬（完全藏在碰撞厚度内，最内退 5cm；0.97 以下留 solid，以上随 upper 剖切）
  box(from, to, y0, 0.97, 0.31, '#231913', 0.05);
  boxUp(from, to, 0.97, y1, 0.31, '#231913', 0.05);

  // 面层层段切分：柱位置扣除，保证同层盒体互不相交
  const cuts = [...columns].sort((a, b) => a - b);
  const spans = [];
  let cur = from;
  for (const c of cuts) {
    if (c - 0.11 > cur) spans.push([cur, c - 0.11]);
    cur = c + 0.11;
  }
  if (to > cur) spans.push([cur, to]);

  // 墙面分层带：[ya, yb, color]
  // 墙裙竖板（仅 0~0.88 做分板留缝；柱子在裙板处嵌进面层与面层前表面齐平但不共面重叠——柱比裙板薄退 0.012 藏裙板后）
  for (const [a, b] of spans) {
    const n = Math.max(1, Math.floor((b - a) / 0.35));
    const step = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const c = i % 3 === 0 ? C.plankA : i % 2 ? C.plankB : '#3e2e24';
      box(a + i * step + 0.012, a + (i + 1) * step - 0.012, y0, 0.88, 0.05, c);
    }
  }
  // 0.88m 以上全部做连续通长面层（不被柱切断 → 绝无拼缝细线），面层内退 1.4cm，柱身凸出 1.4cm 压在上面
  box(from, to, 0.88, 0.97, 0.05, C.wood, 0.014);
  boxUp(from, to, 0.97, 1.17, 0.05, C.plasterDamp, 0.014);
  boxUp(from, to, 1.17, 2.74, 0.05, C.plaster, 0.014);
  boxUp(from, to, 2.74, y1, 0.05, C.timber, 0.014);

  // 柱段：柱础在裙板段内嵌不凸出；柱身从 0.97 起直接压在上层面层前（z 深度 0.07 盖住面层前沿，凸出 1.4cm 无共面）
  for (const c of cuts) {
    box(c - 0.11, c + 0.11, y0, 0.88, 0.045, '#505756'); // 0.88 以下裙板位置换成暗石柱础：与面层 inset 0.014 不共面
    boxUp(c - 0.11, c + 0.11, 0.88, 2.74, 0.07, C.post, 0); // 从 0.88 起连续柱身压在压线/面层前（与压线 inset 0.014 有 1.4cm 高差）
    boxUp(c - 0.11, c + 0.11, 2.74, y1, 0.07, C.timber, 0);
  }
}

/** 窗套：围绕 ROOM 里 windowFrame 的位置做窗框套（前沿与窗台齐平在 |x|=5.61）。 */
function addWindowSurround(solid, side) { // solid 参数此处传 upper 数组
  const zc = side < 0 ? 0.2 : -0.55; // 与 furnish.js ROOM 里两扇 window 对齐
  const inner = side < 0 ? -5.72 : 5.72;
  const dir = side < 0 ? 1 : -1;
  const boxAt = (yy, h, dz, wz, color) => {
    const face = inner - dir * 0.11; // 与 windowFrame 窗台最前缘齐平
    const thick = 0.2; // 往墙体内嵌，不与窗套互相重叠
    const c = face - dir * (thick * 0.5);
    boxPart(solid, thick, h, wz, color, c, yy, zc + dz);
  };
  boxAt(1.87, 0.1, 0, 1.36, C.timber);
  boxAt(1.42, 0.8, -0.6, 0.12, C.timber);
  boxAt(1.42, 0.8, 0.6, 0.12, C.timber);
  boxAt(0.99, 0.06, 0, 1.32, '#5b6060');
}

/** 合批家具与有碰撞依托的道具：全部并进 solid / glow。 */
function appendFurnishings(solid, glow) {
  for (const it of ROOM) {
    appendGeo(solid, furnitureGeometry(it.kind), it.x, it.y || 0, it.z, it.yaw || 0);
  }
  // ROOM 里 candle 在 (-0.85,0.92,1.32)，oilLamp 在 (2.98,0.78,3.3) 已随 ROOM 合批，火苗进自发光层
  ballPart(glow, 0.024, '#ffd88a', -0.85, 1.245, 1.32, [0.8, 1.4, 0.8], 0);
  ballPart(glow, 0.022, '#ffd88a', 2.98, 1.135, 3.3, [0.8, 1.4, 0.8], 0);
  // 灶台膛口炭火（stove 在 (4.15,-2.4)，膛口框前表面 z=-1.95）
  boxPart(glow, 0.3, 0.13, 0.014, '#e86320', 4.15, 0.28, -1.942);
  boxPart(glow, 0.17, 0.07, 0.014, '#ffc062', 4.15, 0.26, -1.932);

  const props = [
    ['oilPot', -1.0, 0.92, 1.52, 0.3], // 柜台面碰撞盒内
    ['redString', 1.02, 0.92, 1.5, 0.2], // 柜台面内
    ['saltPack', 0.92, 0.92, 1.18, -0.2], // 柜台面内
    ['rationPack', 0.58, 0.92, 1.32, 0.35], // 柜台面内（干粮包，呼应台词）
    ['jar', 5.0, 0, -3.95, 0.4], // obstacles.js 有碰撞 (5.0,-3.95)
    ['basket', 4.75, 0, -3.35, 0.2], // obstacles.js 有碰撞 (4.75,-3.35)
    ['teaPot', 3.72, 0.78, 3.03, 0.6], // 方桌面碰撞盒内
  ];
  for (const [kind, x, y, z, yaw] of props) {
    appendGeo(solid, propMesh(kind), x, y, z, yaw);
  }
  // oilLamp 是家具件不是 propMesh（原 Scene.jsx 用 <Piece kind="oilLamp"> 摆在方桌上）
  appendGeo(solid, furnitureGeometry('oilLamp'), 2.98, 0.78, 3.3, 0);
  // obstacles.js 锁死的院里木箱与竹篮（原位合批）
  appendGeo(solid, propMesh('crate'), -3.6, 0, 7.25, 0.2);
  appendGeo(solid, propMesh('basket'), 3.15, 0, 7.18, 0.4);

  // 北墙高处干辣椒串与横杆（嵌在墙内 z≤-4.67 碰撞侧）
  boxPart(solid, 1.7, 0.05, 0.06, C.wood, 3.9, 2.28, -4.69);
  for (let i = 0; i < 5; i++) {
    const x = 3.35 + i * 0.28;
    boxPart(solid, 0.04, 0.26, 0.04, i % 2 ? '#9c2f20' : '#b03b24', x, 2.05 - (i % 3) * 0.04, -4.69);
  }
  // 东墙内侧浅搁板与陶碗（嵌在碰撞厚度 [5.72,6.08] 内，最内面 x=5.73 不越界）
  for (const sy of [1.5, 2.05]) {
    boxPart(solid, 0.05, 0.035, 1.5, C.wood, 5.765, sy, -3.2);
    for (let k = 0; k < 3; k++) {
      cylPart(solid, 0.055, 0.045, 0.07, 8, k % 2 ? '#c9bca4' : '#8d7b62', 5.765, sy + 0.053, -3.6 + k * 0.38);
    }
  }
}

/** 屋顶曲面（沿 X 双坡）标高，供 cutaway 判断镜头是否升到屋面之上。 */
export function roofSurfaceY(x, z) {
  const { ridgeZ, ridgeY, eaveY, halfSpan, roofLength } = INN_DIMS;
  if (Math.abs(x) > roofLength * 0.5 + 0.15) return -Infinity;
  if (Math.abs(z - ridgeZ) > halfSpan + 0.15) return -Infinity;
  return ridgeY - (Math.abs(z - ridgeZ) / halfSpan) * (ridgeY - eaveY);
}

function buildRoof(solid, roof, glow) {
  const { eaveY, ridgeY, ridgeZ, halfSpan, roofLength } = INN_DIMS;
  tileRoof(roof, {
    cx: 0,
    cz: ridgeZ,
    yEave: eaveY,
    yTop: ridgeY,
    halfSpan,
    length: roofLength,
    along: 'x',
    dark: C.tileDark,
    mid: C.tileMid,
  });
  // 正脊两端翘起的鸱吻简形
  for (const sx of [-1, 1]) {
    const xEnd = sx * (roofLength * 0.5 + 0.1);
    boxPart(roof, 0.42, 0.34, 0.46, C.ridge, xEnd - sx * 0.1, ridgeY + 0.28, ridgeZ);
    boxPart(roof, 0.22, 0.34, 0.3, C.ridge, xEnd - sx * 0.05, ridgeY + 0.54, ridgeZ);
  }

  const slope = (ridgeY - eaveY) / halfSpan;
  for (const sz of [-1, 1]) {
    const zEave = ridgeZ + sz * halfSpan;
    boxPart(roof, roofLength + 0.1, 0.16, 0.1, C.timber, 0, eaveY - 0.04, zEave - sz * 0.03);
    const nCap = Math.floor(roofLength / 0.36);
    for (let i = 0; i <= nCap; i++) {
      const x = -roofLength * 0.5 + i * (roofLength / nCap);
      cylPart(roof, 0.055, 0.055, 0.08, 8, C.tileMid, x, eaveY + 0.02, zEave - sz * 0.02, [Math.PI / 2, 0, 0]);
    }
    // 彻上明造的木望板内衬（深木色，从屋里抬头看是木顶板）+ 顺坡椽 + 檩条
    const zIn = ridgeZ + sz * 5.45;
    const yIn = ridgeY - Math.abs(zIn - ridgeZ) * slope - 0.16;
    const yOut = eaveY - 0.16;
    const zOut = zEave - sz * 0.1;
    slopedSheet(roof, [0, yIn, zIn], [0, yOut, zOut], [1, 0, 0], roofLength - 0.3, 0.035, '#433226');
    for (let x = -5.6; x <= 5.61; x += 0.62) {
      beamBetween(roof, [x, yIn - 0.09, zIn], [x, yOut - 0.1, zOut], 0.075, 0.095, '#2e2118');
    }
    for (const t of [0.2, 0.52, 0.84]) {
      const zz = zIn + (zOut - zIn) * t;
      const yy = yIn + (yOut - yIn) * t - 0.16;
      boxPart(roof, roofLength - 1.2, 0.16, 0.16, C.timber, 0, yy, zz);
    }
  }

  // 室内五道跨间大梁（高空梁架，随屋顶一起 cutaway）
  for (const z of [-3.5, -1.25, 1.0, 3.25, 5.3]) {
    boxPart(roof, 11.5, 0.24, 0.2, C.timber, 0, 2.84, z);
  }
  // 脊檩下纵向随梁
  boxPart(roof, 11.5, 0.2, 0.2, C.timber, 0, 4.85, ridgeZ);

  // 东西山墙封板（阶梯收分贴墙 y≥2.95，全部在墙碰撞厚度内 x∈[5.8,6.06]）与搏风板
  for (const sx of [-1, 1]) {
    const steps = 10;
    const z0 = -4.85;
    const z1 = 6.15;
    for (let i = 0; i < steps; i++) {
      const za = z0 + ((z1 - z0) * i) / steps;
      const zb = z0 + ((z1 - z0) * (i + 1)) / steps;
      const zTopAt = Math.min(roofSurfaceY(sx * 5.9, za), roofSurfaceY(sx * 5.9, zb)) - 0.2;
      const h = Math.max(0.05, zTopAt - 2.95);
      boxPart(roof, 0.26, h, zb - za, i % 2 ? '#6e604e' : '#776955', sx * 5.93, 2.95 + h * 0.5, (za + zb) * 0.5);
    }
    beamBetween(roof, [sx * 6.78, eaveY - 0.05, ridgeZ - halfSpan], [sx * 6.78, ridgeY + 0.05, ridgeZ], 0.1, 0.24, C.timber);
    beamBetween(roof, [sx * 6.78, eaveY - 0.05, ridgeZ + halfSpan], [sx * 6.78, ridgeY + 0.05, ridgeZ], 0.1, 0.24, C.timber);
  }

  // 厨房烟囱（集烟罩从 y=1.88 起高空不碰人，烟囱管穿出东屋面）
  const chX = 4.78;
  const chZ = -2.62;
  const chTop = roofSurfaceY(chX, chZ) + 0.95;
  boxPart(solid, 0.56, 0.3, 0.56, '#4d4842', chX, 2.03, chZ); // y∈[1.88,2.18]
  boxPart(solid, 0.44, chTop - 2.18, 0.44, '#5c564e', chX, 2.18 + (chTop - 2.18) * 0.5, chZ);
  for (let yy = 2.45; yy < chTop - 0.1; yy += 0.34) {
    boxPart(solid, 0.46, 0.03, 0.46, '#46413b', chX, yy, chZ);
  }
  boxPart(solid, 0.66, 0.08, 0.66, '#35312d', chX, chTop + 0.04, chZ);
  boxPart(solid, 0.5, 0.1, 0.5, '#5c564e', chX, chTop + 0.22, chZ);
  boxPart(solid, 0.72, 0.06, 0.72, '#2b2825', chX, chTop + 0.3, chZ);

  // 南正立面外檐下红灯笼（吊在 y=2.36，灯笼下沿与穗 >1.95m 不碰人）与门匾底板
  for (const sx of [-1, 1]) {
    addLantern(solid, glow, sx * 2.35, 2.36, 6.62, 1.15, 0.36);
    boxPart(solid, 0.07, 0.3, 0.07, '#5d6740', sx * 4.1, 2.66, 6.46);
    boxPart(solid, 0.16, 0.16, 0.12, '#6c764a', sx * 4.1, 2.52, 6.46);
  }

}

/** 院墙（严格贴合 z∈[7.97,8.33] 碰撞盒）、院门石柱门楼。 */
function buildCourtyard(solid, gatehouse, glow) {
  for (const sx of [-1, 1]) {
    const cx = sx * 4.7;
    const hw = 3.5;
    boxPart(solid, hw * 2, 0.5, 0.3, C.stoneDark, cx, 0.25, 8.15);
    const rnd = mulberry32(sx < 0 ? 71 : 72);
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 14; i++) {
        const x = cx - hw + 0.26 + i * 0.5 + (row ? 0.22 : 0);
        if (Math.abs(x - cx) > hw - 0.2) continue;
        boxPart(solid, 0.44, 0.2, 0.02, rnd() > 0.5 ? C.stone : '#48514f', x, 0.13 + row * 0.23, 7.995);
      }
    }
    boxPart(solid, hw * 2, 0.6, 0.28, C.plaster, cx, 0.8, 8.15);
    boxPart(solid, hw * 2, 0.08, 0.32, C.wood, cx, 1.12, 8.15);
    slopedSheet(solid, [cx, 1.36, 8.15], [cx, 1.14, 7.97], [1, 0, 0], hw * 2 + 0.06, 0.06, C.tileDark);
    slopedSheet(solid, [cx, 1.36, 8.15], [cx, 1.14, 8.33], [1, 0, 0], hw * 2 + 0.06, 0.06, C.tileDark);
    boxPart(solid, hw * 2 + 0.08, 0.07, 0.09, C.ridge, cx, 1.38, 8.15);
  }

  // 石门垛（x∈[1.2,1.6] 在两侧院墙碰撞内，升到 2.26 顶托门楼横梁）
  for (const sx of [-1, 1]) {
    boxPart(solid, 0.4, 2.26, 0.36, '#5c6462', sx * 1.4, 1.13, 8.15);
  }
  // 门楼横梁、小瓦顶与「半山居」内门楣大匾（独立 gatehouse 网格：镜头退到院门处往屋里看时自动隐去不挡视线）
  boxPart(gatehouse, 3.4, 0.22, 0.32, C.timber, 0, 2.16, 8.15);
  boxPart(gatehouse, 1.86, 0.48, 0.05, '#2b1d14', 0, 2.24, 7.965); // 板北面 z=7.94，贴图放 7.932
  tileRoof(gatehouse, {
    cx: 0,
    cz: 8.15,
    yEave: 2.42,
    yTop: 3.02,
    halfSpan: 0.72,
    length: 4.2,
    along: 'x',
    dark: C.tileDark,
    mid: C.tileMid,
  });
  // 门垛外侧挂一对暖灯（x=±1.54 位于院墙碰撞带内，玩家身体碰不到）
  for (const sx of [-1, 1]) {
    addLantern(solid, glow, sx * 1.54, 1.62, 7.92, 0.85, 0.2);
  }
  // 门槛外三步贴地青石板（高 0.03 不挡脚）
  for (let s = 0; s < 3; s++) {
    boxPart(solid, 2.6 + s * 0.3, 0.03, 0.36, s % 2 ? C.stone : '#5c6664', 0, 0.005, 8.5 + s * 0.4);
  }
}

/** 屋外地表与院外松林远山（替换原来的光灰板）。 */
function buildGroundAndScenery(solid) {
  boxPart(solid, 46, 0.04, 46, '#29302b', 0, -0.045, 1.5);

  // 室内老榆木地板（板缝清晰，最上表面 y=0.028）
  boxPart(solid, 11.44, 0.02, 10.64, '#241a12', 0, 0.004, 0.65);
  const rnd = mulberry32(2024);
  const nPlank = 38;
  const pw = 11.4 / nPlank;
  for (let i = 0; i < nPlank; i++) {
    const x = -5.7 + pw * (i + 0.5);
    const col = i % 3 === 0 ? C.floorA : i % 3 === 1 ? C.floorB : C.floorC;
    boxPart(solid, pw - 0.014, 0.02, 10.62, col, x, 0.014, 0.65);
    for (let k = 0; k < 2; k++) {
      const jz = -4.2 + rnd() * 9.8;
      boxPart(solid, pw - 0.016, 0.004, 0.016, '#261b13', x, 0.025, jz);
    }
  }

  // 院内青石板天井（z∈[6.24,7.9]，全部高 0.025 贴地）与院门外延伸石径
  for (let row = 0; row < 19; row++) {
    const z = 6.24 + row * 0.3;
    const inYard = z < 8.12;
    const halfW = inYard ? 8.0 : 2.3;
    if (z > 8.3 && z < 8.42) continue;
    const nCol = Math.ceil((halfW * 2) / 0.62);
    for (let c = 0; c < nCol; c++) {
      const x0 = -halfW + c * ((halfW * 2) / nCol) + (row % 2 ? 0.2 : 0);
      if (x0 + 0.58 > halfW || x0 < -halfW) continue;
      const r = rnd();
      const col = r < 0.3 ? C.stone : r < 0.65 ? '#596261' : r < 0.88 ? C.stoneDark : C.stoneMoss;
      boxPart(solid, 0.56, 0.024, 0.27, col, x0 + 0.29, 0.01, z);
    }
  }
  // 屋檐下阶条石（贴南墙外侧，高 0.045）
  for (let i = 0; i < 16; i++) {
    const x = -5.2 + i * 0.69;
    if (Math.abs(x) < 1.35) continue;
    boxPart(solid, 0.66, 0.045, 0.24, i % 2 ? C.stoneDark : C.stone, x, 0.022, 6.46);
  }

  // 院外苔草地面斑块（纯平面薄片，贴在地面顶）
  for (let i = 0; i < 90; i++) {
    const x = (rnd() - 0.5) * 36;
    const z = -8 + rnd() * 26;
    const insideRoom = Math.abs(x) < 6.2 && z > -5.2 && z < 6.5;
    const onStones = Math.abs(x) < 8.3 && z > 6.1 && z < 12.0;
    if (insideRoom || onStones) continue;
    boxPart(solid, 0.9 + rnd() * 1.6, 0.01, 0.8 + rnd() * 1.4, rnd() > 0.5 ? '#2f3b32' : '#343f35', x, -0.022, z, [0, rnd() * Math.PI, 0]);
  }

  // 墙外雨夜松林（全部在 |x|≥9.8 或 z≤-7.2 或 z≥11.2：超出 banshan 玩家 HALF-5=9 的边界钳制或墙外，无碰撞绝不穿模）
  const treeSpots = [
    [-10.2, -3.5, 1.1], [-11.6, 1.2, 1.3], [-9.9, 4.6, 0.95], [-12.4, -6.8, 1.4], [-10.6, 9.8, 1.05],
    [10.4, -3.8, 1.15], [11.8, 0.6, 1.35], [9.9, 4.8, 1.0], [12.8, -7.2, 1.45], [10.8, 9.8, 1.1],
    [-5.6, -7.4, 1.2], [-1.8, -8.2, 1.35], [2.6, -7.8, 1.15], [6.4, -7.4, 1.25],
    [-7.8, 11.6, 1.15], [-3.6, 12.2, 1.3], [4.2, 11.8, 1.2], [8.4, 11.4, 1.05],
  ];
  for (const [x, z, s] of treeSpots) {
    const trunkH = 3.2 * s;
    cylPart(solid, 0.12 * s, 0.22 * s, trunkH, 6, '#241e19', x, trunkH * 0.5 - 0.2, z);
    for (let layer = 0; layer < 4; layer++) {
      const y = trunkH * 0.55 + layer * 0.95 * s;
      const r = (2.0 - layer * 0.38) * s;
      conePart(solid, r, 1.55 * s, 7, layer % 2 ? '#1f2d2b' : '#253633', x + (layer % 2 ? 0.12 : -0.1) * s, y, z);
    }
  }
  // 远山暗影收天际线（r≈21~23m，半隐在雾里）
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 21.5 + (i % 3) * 2;
    conePart(solid, 6.5, 11 + (i % 4) * 2.5, 6, '#263038', Math.cos(a) * r, 3.0, Math.sin(a) * r + 1.5, [0, a, 0]);
  }
}

/** 可动院门单扇几何（原点在合页处，local x 从 0 往 -side*1.25 延伸）。 */
export function gateLeafGeometry(side) {
  const parts = [];
  const len = 1.25;
  const s = -side;
  const cx = s * (len * 0.5);
  boxPart(parts, len, 0.1, 0.1, '#3b281d', cx, 0.08, 0);
  boxPart(parts, len, 0.1, 0.1, '#3b281d', cx, 1.78, 0);
  boxPart(parts, 0.09, 1.8, 0.1, '#3b281d', s * 0.06, 0.9, 0);
  boxPart(parts, 0.09, 1.8, 0.1, '#3b281d', s * (len - 0.05), 0.9, 0);
  for (let i = 0; i < 5; i++) {
    boxPart(parts, 0.2, 0.86, 0.055, i % 2 ? '#543a2b' : '#4d3528', s * (0.15 + i * 0.22), 0.53, 0);
  }
  boxPart(parts, len - 0.06, 0.08, 0.09, '#3b281d', cx, 1.0, 0);
  for (let i = 0; i < 6; i++) {
    boxPart(parts, 0.045, 0.72, 0.045, '#4a3427', s * (0.12 + i * 0.2), 1.38, 0);
  }
  beamBetween(parts, [s * 0.08, 0.14, 0.03], [s * (len - 0.1), 0.96, 0.03], 0.06, 0.07, '#35251b');
  boxPart(parts, 0.08, 0.12, 0.12, C.brass, s * (len - 0.16), 0.98, 0);
  return mergeParts(parts);
}

export const GATE_HINGE = { x: 1.25, z: 8.15 };

/**
 * 一次生成半山居全部静态合批几何：
 * solid（建筑+地面+小院+全部静态家具道具+窗外松林+门匾底板）1 draw call；
 * roof（青瓦屋顶+椽檩梁架+山墙）1 draw call（支持镜头剖切淡出）；
 * glow（灯笼灯身+灶火+烛火自发光）1 draw call。
 */
export function buildInnGeometry() {
  const solid = [];
  const upperW = [];
  const upperE = [];
  const upperN = [];
  const upperS = [];
  const roof = [];
  const gatehouse = [];
  const glow = [];

  addFinishedWall(solid, upperW, {
    axis: 'z', inner: -5.72, dir: 1, from: -5.03, to: 6.33, y0: 0, y1: INN_DIMS.wallH,
    columns: [-4.55, -2.3, 0.05, 2.4, 4.75],
  });
  addFinishedWall(solid, upperE, {
    axis: 'z', inner: 5.72, dir: -1, from: -5.03, to: 6.33, y0: 0, y1: INN_DIMS.wallH,
    columns: [-4.55, -2.3, 0.05, 2.4, 4.75],
  });
  addFinishedWall(solid, upperN, {
    axis: 'x', inner: -4.67, dir: 1, from: -5.8, to: 5.8, y0: 0, y1: INN_DIMS.wallH,
    columns: [-4.6, -2.2, 1.9, 4.6],
  });
  // 南墙左段到 -1.62、右段从 1.62 起，中间 [-1.62,-1.40]/[1.40,1.62] 恰好由抱框填满，同面不重叠不 z-fight
  addFinishedWall(solid, upperS, {
    axis: 'x', inner: 5.97, dir: -1, from: -5.8, to: -1.62, y0: 0, y1: INN_DIMS.wallH, columns: [-4.5, -2.6],
  });
  addFinishedWall(solid, upperS, {
    axis: 'x', inner: 5.97, dir: -1, from: 1.62, to: 5.8, y0: 0, y1: INN_DIMS.wallH, columns: [2.6, 4.5],
  });
  // 门楣过梁与门楣上方墙段上下相接不重叠，进 upperS
  boxPart(upperS, 3.24, 0.24, 0.36, C.timber, 0, INN_DIMS.doorH + 0.12, 6.15);
  boxPart(upperS, 3.24, INN_DIMS.wallH - (INN_DIMS.doorH + 0.24), 0.3, C.plaster, 0, (INN_DIMS.doorH + 0.24) + (INN_DIMS.wallH - INN_DIMS.doorH - 0.24) * 0.5, 6.18);
  // 屋内南门两侧楹联底板进 upperS（贴室内一侧 z≈5.95，贴图在 5.944）
  for (const sx of [-1, 1]) {
    boxPart(upperS, 0.28, 1.34, 0.025, '#2b1d14', sx * 2.08, 1.62, 5.965);
  }

  // 门框抱框（内面恰好 x=±1.4，z 内表面 5.97 填满墙段缺口）与雀替（y≥2.06 高空放 upper）
  for (const sx of [-1, 1]) {
    boxPart(solid, 0.22, INN_DIMS.doorH, 0.36, C.timber, sx * 1.51, INN_DIMS.doorH * 0.5, 6.15);
  }
  boxPart(solid, 2.8, 0.055, 0.32, '#4b3a2e', 0, 0.028, 6.15); // 低门槛（y 与抱框 0.1 以下的底板不共面：放在门洞 x∈[-1.4,1.4] 内不碰抱框）

  // 敞开的双扇正门：平贴南墙内表面（z∈[5.975,6.025]，全部在碰撞线 z≥5.97 一侧）
  for (const sx of [-1, 1]) {
    const x0 = sx * 1.4;
    const leafW = 0.84;
    const cx = x0 + sx * (leafW * 0.5);
    boxPart(solid, 0.07, 2.18, 0.05, '#3e2b20', x0 + sx * 0.035, 1.14, 6.0);
    boxPart(solid, 0.07, 2.18, 0.05, '#3e2b20', x0 + sx * (leafW - 0.035), 1.14, 6.0);
    boxPart(solid, leafW, 0.08, 0.05, '#3e2b20', cx, 2.19, 6.0);
    boxPart(solid, leafW, 0.1, 0.05, '#3e2b20', cx, 0.1, 6.0);
    boxPart(solid, leafW, 0.07, 0.05, '#3e2b20', cx, 1.12, 6.0);
    boxPart(solid, leafW - 0.12, 0.94, 0.032, '#5a3f2f', cx, 0.6, 6.009);
    boxPart(solid, leafW - 0.12, 0.96, 0.032, '#5a3f2f', cx, 1.64, 6.009);
    cylPart(solid, 0.035, 0.035, 0.014, 8, C.brass, x0 + sx * 0.13, 1.05, 5.985, [Math.PI / 2, 0, 0]);
  }

  addWindowSurround(upperW, -1);
  addWindowSurround(upperE, 1);
  appendFurnishings(solid, glow);
  buildRoof(solid, roof, glow);
  buildCourtyard(solid, gatehouse, glow);
  buildGroundAndScenery(solid);

  return {
    solid: mergeParts(solid),
    upperN: mergeParts(upperN),
    upperS: mergeParts(upperS),
    upperE: mergeParts(upperE),
    upperW: mergeParts(upperW),
    roof: mergeParts(roof),
    gatehouse: mergeParts(gatehouse),
    glow: mergeParts(glow),
  };
}

/** 牌匾与楹联配置（给 InscriptionBatch 用；yaw=Math.PI 让贴图法线朝 -Z，站在北侧 z 较小处朝南看时文字正读不镜像）。 */
export const INN_PLAQUES = [
  {
    x: 0, y: 2.24, z: 7.932, yaw: Math.PI, w: 1.76, h: 0.45, lines: ['半山居'],
    options: { vertical: false, stone: false, bg: '#231711', fg: '#e2be72', hi: '#fae3a4', border: 5 },
  },
  // 站在堂屋里面朝南（+Z）看南门：右手边 -X 挂上联，左手边 +X 挂下联（面南时右手在西 -X）
  {
    x: -2.08, y: 1.62, z: 5.944, yaw: Math.PI, w: 0.24, h: 1.28, lines: ['松风煮茗迎客至'],
    options: { vertical: true, stone: false, bg: '#2a1d15', fg: '#d5c49c', hi: '#efe2bd', border: 4 },
  },
  {
    x: 2.08, y: 1.62, z: 5.944, yaw: Math.PI, w: 0.24, h: 1.28, lines: ['山雨留灯伴夜归'],
    options: { vertical: true, stone: false, bg: '#2a1d15', fg: '#d5c49c', hi: '#efe2bd', border: 4 },
  },
];
