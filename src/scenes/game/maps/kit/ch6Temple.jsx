import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';
import { mulberry32 } from '../../../../lib/math/random';
import { world } from '../../stores/combatStore';
import { Steam } from './MarketKit';

/**
 * 第六章「天都峰 · 天都观」的自定义建筑件。
 * 风格按剧本：白石、白墙青瓦、旧木、裂纹与苔，不金碧辉煌。
 * 模型尽量按材质/部件合成一个顶点色网格（FacetMesh），文字/纹样走 canvas 贴图。
 */

const GEO = new Map();
function cached(key, build) {
  if (!GEO.has(key)) GEO.set(key, build());
  return GEO.get(key);
}

const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();

/** 把一个基础几何体上色、转好位置，返回非索引几何体，供后面 merge。 */
function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  paintSolid(g, color);
  if (rx || ry || rz) {
    _euler.set(rx, ry, rz, 'YXZ');
    _quat.setFromEuler(_euler);
    g.applyQuaternion(_quat);
  }
  if (x || y || z) g.translate(x, y, z);
  return g;
}

function box(w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  return part(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
}
function cyl(rt, rb, h, color, seg, x, y, z, rx = 0, ry = 0, rz = 0) {
  return part(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, rx, ry, rz);
}
function sph(r, color, x, y, z, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.SphereGeometry(r, 8, 6);
  g.scale(sx, sy, sz);
  return part(g, color, x, y, z);
}

function join(parts, { tint = 0.055, seed = 1 } = {}) {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (tint) applyFaceTint(g, tint, seed);
  return g;
}

/* ---------------- 瓦顶 ---------------- */
/**
 * 坡屋顶：默认屋脊沿 X，两坡往 ±Z 落。ridgeAxis='z' 时屋脊沿 Z、两坡往 ±X 落。
 * 原点在檐口高度 y=0，屋脊在 y=rise。
 */
function roofParts(parts, {
  w, d, rise, y = 0, x = 0, z = 0, ridgeAxis = 'x',
  tile = '#3d474a', tileDark = '#30393c', ridge = '#2a3235', ornament = '#4a5557',
}) {
  const span = ridgeAxis === 'x' ? d : w;
  const length = ridgeAxis === 'x' ? w : d;
  const half = span / 2;
  const slopeLen = Math.hypot(half, rise);
  const ang = Math.atan2(rise, half);
  const thick = 0.12;
  const roofColor = (i) => (i % 2 ? tile : tileDark);
  // 两片斜坡
  for (const s of [-1, 1]) {
    const cz = s * (half / 2);
    const cy = y + rise - (rise / 2) + thick * 0.5;
    if (ridgeAxis === 'x') {
      parts.push(box(w, thick, slopeLen, roofColor(0), x, cy, z + cz, s * ang, 0, 0));
    } else {
      parts.push(box(slopeLen, thick, d, roofColor(0), x + cz, cy, z, 0, 0, -s * ang));
    }
  }
  // 屋脊
  if (ridgeAxis === 'x') {
    parts.push(box(w + 0.12, 0.2, 0.26, ridge, x, y + rise + 0.04, z));
    // 两端翘角 / 脊饰
    for (const s of [-1, 1]) {
      parts.push(box(0.34, 0.44, 0.3, ornament, x + s * (w / 2 - 0.1), y + rise + 0.22, z, 0, 0, -s * 0.32));
      parts.push(box(0.5, 0.14, 0.38, ridge, x + s * (w / 2 - 0.2), y + rise + 0.05, z));
    }
  } else {
    parts.push(box(0.26, 0.2, d + 0.12, ridge, x, y + rise + 0.04, z));
    for (const s of [-1, 1]) {
      parts.push(box(0.3, 0.44, 0.34, ornament, x, y + rise + 0.22, z + s * (d / 2 - 0.1), s * 0.32, 0, 0));
      parts.push(box(0.38, 0.14, 0.5, ridge, x, y + rise + 0.05, z + s * (d / 2 - 0.2)));
    }
  }
  // 瓦垄：沿坡向一条条窄瓦脊
  const rows = Math.max(4, Math.round(length / 0.55));
  for (let i = 0; i < rows; i++) {
    const along = -length / 2 + ((i + 0.5) / rows) * length;
    for (const s of [-1, 1]) {
      const cz = s * (half / 2);
      const cy = y + rise - rise / 2 + thick + 0.055;
      const color = i % 2 ? tile : tileDark;
      if (ridgeAxis === 'x') {
        parts.push(box(0.11, 0.1, slopeLen * 0.94, color, x + along, cy, z + cz, s * ang, 0, 0));
      } else {
        parts.push(box(slopeLen * 0.94, 0.1, 0.11, color, x + cz, cy, z + along, 0, 0, -s * ang));
      }
    }
  }
  // 檐口一条深色封檐
  if (ridgeAxis === 'x') {
    for (const s of [-1, 1]) parts.push(box(w + 0.16, 0.16, 0.16, ridge, x, y - 0.02, z + s * half));
  } else {
    for (const s of [-1, 1]) parts.push(box(0.16, 0.16, d + 0.16, ridge, x + s * half, y - 0.02, z));
  }
}

/* ---------------- 文字贴图 ---------------- */
const TEX = new Map();
function textTexture({
  lines = [], vertical = true, bg = '#817d73', fg = '#34312b', hi = '#bbb4a5',
  width = 512, height = 768, seed = 1, motif = '', stone = true, border = 0.0,
  fontScale = 1, align = 'center',
}) {
  const key = JSON.stringify([lines, vertical, bg, fg, hi, width, height, seed, motif, stone, border, fontScale, align]);
  if (TEX.has(key)) return TEX.get(key);
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  // 底
  g.fillStyle = bg;
  g.fillRect(0, 0, width, height);
  if (stone) {
    // 石面颗粒和竖向水渍
    for (let i = 0; i < 260; i++) {
      const x = rnd() * width;
      const y = rnd() * height;
      const r = 1 + rnd() * 5;
      g.fillStyle = rnd() > 0.5 ? `rgba(255,255,245,${0.03 + rnd() * 0.08})` : `rgba(10,12,10,${0.03 + rnd() * 0.08})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 6; i++) {
      const x = rnd() * width;
      const grd = g.createLinearGradient(x, 0, x + (rnd() - 0.5) * 40, height);
      grd.addColorStop(0, 'rgba(30,34,28,0)');
      grd.addColorStop(0.5, `rgba(30,36,30,${0.05 + rnd() * 0.08})`);
      grd.addColorStop(1, 'rgba(30,34,28,0)');
      g.fillStyle = grd;
      g.fillRect(x - 8, 0, 16 + rnd() * 18, height);
    }
    // 底部青苔
    const moss = g.createLinearGradient(0, height * 0.78, 0, height);
    moss.addColorStop(0, 'rgba(58,72,48,0)');
    moss.addColorStop(1, 'rgba(58,72,48,0.34)');
    g.fillStyle = moss;
    g.fillRect(0, height * 0.72, width, height * 0.28);
  } else {
    // 旧木板
    for (let i = 0; i < 20; i++) {
      const y = (i + 0.5) * (height / 20);
      g.strokeStyle = i % 3 === 0 ? 'rgba(255,235,200,0.06)' : 'rgba(0,0,0,0.12)';
      g.lineWidth = 1 + (i % 2);
      g.beginPath();
      g.moveTo(0, y + Math.sin(i * 1.7) * 3);
      g.bezierCurveTo(width * 0.3, y + 5, width * 0.7, y - 5, width, y + 2);
      g.stroke();
    }
  }
  if (border > 0) {
    g.strokeStyle = 'rgba(16,14,12,0.55)';
    g.lineWidth = border;
    g.strokeRect(border, border, width - border * 2, height - border * 2);
  }
  // 山纹
  if (motif === 'mountain') {
    g.save();
    g.strokeStyle = 'rgba(34,32,28,0.42)';
    g.lineWidth = Math.max(3, width * 0.012);
    for (let row = 0; row < 3; row++) {
      const base = height * (0.72 + row * 0.07);
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const x = (width * i) / 40;
        const y = base - Math.abs(Math.sin(i * 0.55 + row * 1.7)) * height * 0.07 - Math.sin(i * 1.3 + row) * height * 0.015;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.restore();
  }
  if (lines.length) {
    g.textAlign = align;
    g.textBaseline = 'middle';
    const family = '"Songti SC", "STSong", "Kaiti SC", "KaiTi", "Noto Serif CJK SC", serif';
    if (vertical) {
      const cols = lines.length;
      const maxChars = Math.max(...lines.map((l) => [...l].length));
      const fs = Math.min(width / (cols + 0.6), height / (maxChars + 0.9)) * 0.88 * fontScale;
      g.font = `700 ${fs}px ${family}`;
      const stepX = Math.min(width / (cols + 0.2), fs * 1.35);
      const startX = width / 2 + ((cols - 1) * stepX) / 2;
      const colH = maxChars * fs * 1.1;
      const startY = height / 2 - colH / 2 + fs * 0.62;
      lines.forEach((line, ci) => {
        const chars = [...line];
        const cx = startX - ci * stepX;
        chars.forEach((ch, i) => {
          const cy = startY + i * fs * 1.1;
          // 刻痕高光 + 墨色
          g.fillStyle = hi;
          g.fillText(ch, cx + fs * 0.025, cy + fs * 0.03);
          g.fillStyle = fg;
          g.fillText(ch, cx, cy);
        });
      });
    } else {
      const maxChars = Math.max(...lines.map((l) => [...l].length));
      const fs = Math.min((width * 0.86) / (maxChars + 0.5), (height * 0.8) / (lines.length + 0.45)) * fontScale;
      g.font = `700 ${fs}px ${family}`;
      const lh = fs * 1.22;
      const startY = height / 2 - ((lines.length - 1) * lh) / 2;
      lines.forEach((line, i) => {
        const cx = align === 'left' ? width * 0.08 : width / 2;
        const cy = startY + i * lh;
        g.fillStyle = hi;
        g.fillText(line, cx + fs * 0.02, cy + fs * 0.025);
        g.fillStyle = fg;
        g.fillText(line, cx, cy);
      });
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  TEX.set(key, tex);
  return tex;
}

/** 贴面文字片：用于石碑、木牌、柱联。局部法线 +Z。 */
export function InscribedPlane({
  lines, x = 0, y = 0, z = 0, w = 1, h = 1, yaw = 0, options,
  transparent = false, depthTest = true,
}) {
  const tex = useMemo(() => textTexture({ lines, ...options }), [lines, options]);
  return (
    <mesh position={[x, y, z]} rotation={[0, yaw, 0]}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial
        map={tex}
        toneMapped={false}
        transparent={transparent}
        alphaTest={transparent ? 0.05 : 0}
        depthTest={depthTest}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/* ---------------- 青瓦白墙山门 ---------------- */
const GATE_H = 4.9;
export const WHITE_GATE_TEXT = {
  plaque: ['天都观'],
  right: ['守山者', '不问善恶'],
  left: ['守约者', '不问亲疏'],
};

/** 白石山门：三间白石材，青瓦顶，额「天都观」，两联刻在柱上。正面朝 +Z。 */
export function WhiteStoneGate({ x, z, y, yaw = 0 }) {
  const geo = useMemo(() => cached('whiteGate', () => {
    const p = [];
    const stone = '#c6c1b4';
    const stoneDark = '#a9a497';
    const stoneShade = '#948f83';
    const wood = '#4c3d31';
    // 台基与踏步
    p.push(box(13.2, 0.16, 3.6, stoneShade, 0, 0.08, 0));
    p.push(box(8.6, 0.12, 4.4, stoneDark, 0, 0.06, 0));
    for (const s of [-1, 1]) {
      p.push(box(4.8, 0.14, 0.65, stone, 0, 0.07, s * 2.2));
      p.push(box(4.2, 0.12, 0.55, stoneDark, 0, 0.06, s * 2.8));
    }
    // 四柱：柱础、柱身、柱头
    const pillarX = [-5.45, -2.75, 2.75, 5.45];
    for (const px of pillarX) {
      const outer = Math.abs(px) > 3;
      const pw = outer ? 0.95 : 0.78;
      const ph = outer ? 4.55 : 4.25;
      p.push(box(pw + 0.34, 0.36, pw + 0.34, stoneShade, px, 0.18, 0));
      p.push(box(pw + 0.14, 0.22, pw + 0.14, stoneDark, px, 0.47, 0));
      p.push(box(pw, ph - 0.55, pw, stone, px, 0.55 + (ph - 0.55) / 2, 0));
      p.push(box(pw + 0.2, 0.2, pw + 0.2, stoneDark, px, 1.35, 0));
      p.push(box(pw + 0.22, 0.26, pw + 0.22, stoneDark, px, ph - 0.02, 0));
      // 柱顶小斗
      p.push(box(pw + 0.36, 0.22, pw + 0.36, stoneShade, px, ph + 0.13, 0));
    }
    // 额枋、下枋
    p.push(box(11.6, 0.52, 0.62, stone, 0, 4.42, 0));
    p.push(box(11.1, 0.18, 0.7, stoneDark, 0, 4.08, 0));
    p.push(box(11.9, 0.3, 0.76, stoneShade, 0, 4.82, 0));
    // 左右两间的小额枋
    for (const s of [-1, 1]) {
      p.push(box(2.4, 0.3, 0.5, stoneDark, s * 4.1, 3.85, 0));
      // 侧墙半截，夹住两边的风
      p.push(box(0.22, 2.5, 1.3, stoneShade, s * 6.0, 1.35, 0));
    }
    // 青瓦屋顶
    roofParts(p, { w: 13.8, d: 4.9, rise: 1.65, y: 4.95, tile: '#3a4447', tileDark: '#2f383b', ridge: '#252d30', ornament: '#495558' });
    // 檐下木椽
    for (let i = -8; i <= 8; i++) {
      p.push(box(0.14, 0.16, 2.8, wood, i * 0.78, 4.95, 0));
    }
    // 门槛
    p.push(box(4.9, 0.18, 0.5, stoneShade, 0, 0.09, 0));
    return join(p, { tint: 0.06, seed: 61 });
  }), []);
  const yBase = y;
  return (
    <group position={[x, yBase, z]} rotation={[0, yaw, 0]}>
      <FacetMesh geometry={geo} roughness={0.94} castShadow={false} />
      <InscribedPlane
        lines={WHITE_GATE_TEXT.plaque}
        x={0} y={4.46} z={0.325} w={2.9} h={0.82}
        options={{
          vertical: false, bg: '#2e2a24', fg: '#d6c8a4', hi: '#8d8168', stone: false,
          width: 640, height: 192, seed: 7, border: 12, fontScale: 1.02,
        }}
      />
      <InscribedPlane
        lines={WHITE_GATE_TEXT.plaque}
        x={0} y={4.46} z={-0.325} w={2.9} h={0.82} yaw={Math.PI}
        options={{
          vertical: false, bg: '#2e2a24', fg: '#d6c8a4', hi: '#8d8168', stone: false,
          width: 640, height: 192, seed: 7, border: 12, fontScale: 1.02,
        }}
      />
      {[
        { lines: WHITE_GATE_TEXT.right, px: -2.75 },
        { lines: WHITE_GATE_TEXT.left, px: 2.75 },
      ].map((c, i) => (
        <InscribedPlane
          key={i}
          lines={c.lines}
          x={c.px} y={2.45} z={0.4} w={0.56} h={2.75}
          options={{
            vertical: true, bg: '#b5b0a3', fg: '#34312b', hi: '#d2ccbd', stone: true,
            width: 150, height: 700, seed: 17 + i, motif: '', fontScale: 1.02,
          }}
        />
      ))}
    </group>
  );
}

/* ---------------- 古碑 ---------------- */
/**
 * 一块旧石碑。broken=true 时顶是斜断口；motif='mountain' 在字下压一道山纹。
 * 局部正面朝 +Z。
 */
export function StoneStele({
  x, z, y, yaw = 0, scale = 1, lines = [], vertical = true, broken = false,
  motif = '', width = 1.05, height = 2.35, depth = 0.3, plaque = null, seed = 3, textScale = 1,
  stone = '#8a877e', ink = '#33312c', hi = '#b9b3a4', bg = '#8a877e',
}) {
  const geoKey = `stele:${broken}:${width}:${height}:${depth}:${seed}:${stone}`;
  const geo = useMemo(() => cached(geoKey, () => {
    const p = [];
    const w = width;
    const h = height;
    const d = depth;
    // 座与垫
    p.push(box(w * 1.36, 0.24, d * 2.3, '#77746c', 0, 0.12, 0));
    p.push(box(w * 1.14, 0.22, d * 1.7, '#85827a', 0, 0.35, 0));
    // 碑身：轮廓挤出，顶部有断口/缺角
    const sh = new THREE.Shape();
    const hw = w / 2;
    const h0 = 0.46;
    const top = h0 + h;
    sh.moveTo(-hw, h0);
    sh.lineTo(hw, h0);
    if (broken) {
      sh.lineTo(hw * 0.94, h0 + h * 0.62);
      sh.lineTo(hw * 0.6, h0 + h * 0.58);
      sh.lineTo(hw * 0.42, h0 + h * 0.8);
      sh.lineTo(hw * 0.05, top - 0.12);
      sh.lineTo(-hw * 0.18, top);
      sh.lineTo(-hw * 0.35, h0 + h * 0.86);
      sh.lineTo(-hw * 0.64, h0 + h * 0.9);
      sh.lineTo(-hw * 0.82, h0 + h * 0.72);
      sh.lineTo(-hw, h0 + h * 0.75);
    } else {
      sh.lineTo(hw, top - 0.24);
      sh.quadraticCurveTo(hw * 0.92, top, hw * 0.55, top);
      sh.lineTo(-hw * 0.55, top);
      sh.quadraticCurveTo(-hw * 0.92, top, -hw, top - 0.24);
    }
    sh.closePath();
    const body = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 6 });
    body.translate(0, 0, -d / 2);
    paintSolid(body, stone);
    p.push(body.index ? body.toNonIndexed() : body);
    // 侧边小缺口（风化）
    p.push(box(w * 0.18, 0.12, d * 1.02, '#6b6962', -hw * 0.72, h0 + h * 0.28, 0));
    return join(p, { tint: 0.075, seed });
  }), [geoKey]);

  const textW = width * 0.8;
  const textH = height * (broken ? 0.76 : 0.86);
  const textY = 0.5 + height * 0.5;
  const opts = useMemo(() => ({
    vertical,
    bg, fg: ink, hi, stone: true,
    width: vertical ? Math.max(180, Math.round(120 * lines.length)) : 512,
    height: vertical ? 640 : 300,
    seed, motif, fontScale: textScale,
  }), [vertical, bg, ink, hi, seed, motif, lines.length, textScale]);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]} scale={scale}>
      <FacetMesh geometry={geo} roughness={0.97} castShadow={false} />
      {lines.length ? (
        <InscribedPlane
          lines={lines}
          x={0} y={textY} z={depth / 2 + 0.018} w={textW} h={textH}
          options={opts}
        />
      ) : null}
      {plaque ? (
        <InscribedPlane
          lines={plaque.lines}
          x={0} y={plaque.y ?? 0.85} z={depth / 2 + 0.024}
          w={plaque.w ?? textW * 1.15} h={plaque.h ?? 0.42}
          options={{
            vertical: false, bg: plaque.bg ?? '#5e5a52', fg: plaque.fg ?? '#d9d4c4',
            hi: plaque.hi ?? '#9a9587', stone: true, width: 640, height: 180,
            seed: seed + 3, fontScale: 0.95,
          }}
        />
      ) : null}
    </group>
  );
}

/* ---------------- 月洞门 ---------------- */
/** 白墙青瓦的月洞门。墙沿局部 X，门洞可走；墙两端接院墙。正面/背面同墙。 */
export function MoonGate({ x, z, y, yaw = 0, width = 6.4, height = 3.5, radius = 1.95, thick = 0.58 }) {
  const geo = useMemo(() => cached(`moonGate:${width}:${height}:${radius}:${thick}`, () => {
    const sh = new THREE.Shape();
    sh.moveTo(-width / 2, 0);
    sh.lineTo(width / 2, 0);
    sh.lineTo(width / 2, height);
    sh.lineTo(-width / 2, height);
    sh.closePath();
    const hole = new THREE.Path();
    const cy = radius * 0.55;
    hole.absarc(0, cy, radius, 0, Math.PI * 2, true);
    sh.holes.push(hole);
    const wall = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 24 });
    wall.translate(0, 0, -thick / 2);
    paintSolid(wall, '#dedad0');
    const parts = [wall.index ? wall.toNonIndexed() : wall];
    // 底部石裙
    for (const s of [-1, 1]) {
      const sideW = width / 2 - radius * 0.8;
      const cx = s * (radius * 0.8 + sideW / 2);
      parts.push(box(sideW, 0.46, thick + 0.08, '#9a958b', cx, 0.23, 0));
    }
    // 门洞石圈（用 24 段小石块围一圈）
    const segs = 26;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const r = radius + 0.11;
      const px = Math.cos(a) * r;
      const py = radius * 0.55 + Math.sin(a) * r;
      if (py < -0.15) continue;
      parts.push(box(0.34, 0.24, thick + 0.12, i % 2 ? '#b2ada1' : '#a7a296', px, py, 0, 0, 0, a + Math.PI / 2));
    }
    // 青瓦墙帽
    roofParts(parts, {
      w: width + 0.35, d: thick + 1.15, rise: 0.46, y: height + 0.02,
      tile: '#3b4548', tileDark: '#313a3d', ridge: '#262e31', ornament: '#4b575a',
    });
    // 门前地面石槛
    parts.push(box(radius * 1.6, 0.08, thick + 0.9, '#8f8c84', 0, 0.04, 0));
    return join(parts, { tint: 0.05, seed: 71 });
  }), [width, height, radius, thick]);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <FacetMesh geometry={geo} roughness={0.95} castShadow={false} />
    </group>
  );
}

/* ---------------- 东侧旧木门（关闭） ---------------- */
export function SideDoor({ x, z, y, yaw = 0, width = 4.4, height = 3.1 }) {
  const geo = useMemo(() => cached(`sideDoor:${width}:${height}`, () => {
    const p = [];
    p.push(box(width, height, 0.56, '#dcd8ce', 0, height / 2, 0));
    p.push(box(width + 0.1, 0.5, 0.66, '#99948a', 0, 0.25, 0));
    // 门框与双扇旧木门（正面 +Z）
    p.push(box(2.25, 2.55, 0.16, '#4f4336', 0, 1.36, 0.34));
    p.push(box(2.02, 2.36, 0.12, '#3a3028', -0.52, 1.34, 0.42));
    p.push(box(2.02, 2.36, 0.12, '#40362c', 0.52, 1.34, 0.42));
    for (const dx of [-0.85, -0.52, -0.2, 0.2, 0.52, 0.85]) {
      p.push(box(0.04, 2.3, 0.03, '#231d18', dx, 1.34, 0.49));
    }
    p.push(box(1.9, 0.09, 0.05, '#241e18', 0, 2.15, 0.49));
    p.push(box(1.9, 0.09, 0.05, '#241e18', 0, 0.62, 0.49));
    // 铜环
    for (const s of [-1, 1]) {
      p.push(part(new THREE.TorusGeometry(0.09, 0.022, 5, 10), '#7f7658', s * 0.16, 1.25, 0.52));
      p.push(sph(0.045, '#6f674d', s * 0.16, 1.34, 0.52));
    }
    // 门侧小灯龛
    p.push(box(0.46, 0.62, 0.14, '#736c60', 1.55, 1.64, 0.3));
    p.push(cyl(0.11, 0.13, 0.26, '#6f675a', 8, 1.55, 1.55, 0.4));
    p.push(cyl(0.04, 0.05, 0.16, '#c9b98e', 6, 1.55, 1.76, 0.4));
    // 墙帽
    roofParts(p, { w: width + 0.3, d: 1.5, rise: 0.36, y: height + 0.02, tile: '#3b4548', tileDark: '#30393c', ridge: '#262e31', ornament: '#4b575a' });
    return join(p, { tint: 0.05, seed: 73 });
  }), [width, height]);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <FacetMesh geometry={geo} roughness={0.95} castShadow={false} />
    </group>
  );
}

/* ---------------- 风铃 ---------------- */
/** 檐下挂的几管旧铜风铃，轻轻摆。 */
export function WindChimes({ x, y, z, width = 1.5, count = 6, seed = 1, scale = 1 }) {
  const mesh = useRef();
  const group = useRef();
  const items = useMemo(() => {
    const rnd = mulberry32(seed * 97 + 3);
    return Array.from({ length: count }, (_, i) => ({
      ox: (i / Math.max(1, count - 1) - 0.5) * width,
      len: 0.28 + rnd() * 0.3,
      ph: rnd() * Math.PI * 2,
      sp: 0.6 + rnd() * 0.5,
    }));
  }, [count, width, seed]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (group.current) group.current.rotation.z = Math.sin(t * 0.9 + seed) * 0.04;
    if (!mesh.current) return;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const sway = Math.sin(t * 1.1 + it.ph) * 0.12 + Math.sin(t * 0.4 + seed) * 0.03;
      dummy.position.set(it.ox + sway * it.len, -0.15 - it.len / 2, 0);
      dummy.rotation.set(0, 0, sway);
      dummy.scale.set(1, it.len / 0.4, 1);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={group} position={[x, y, z]} scale={scale}>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[width + 0.2, 0.06, 0.08]} />
        <meshStandardMaterial color="#4b4137" roughness={0.9} flatShading />
      </mesh>
      <instancedMesh ref={mesh} args={[null, null, count]} frustumCulled={false}>
        <cylinderGeometry args={[0.022, 0.028, 0.4, 5]} />
        <meshStandardMaterial color="#a9afa8" roughness={0.42} metalness={0.45} flatShading />
      </instancedMesh>
    </group>
  );
}

/* ---------------- 祭器库 ---------------- */
export const ARMORY_ITEMS = [
  { label: '五十年一纪·三', kind: 'comb' },
  { label: '五十年一纪·五', kind: 'sandal' },
  { label: '五十年一纪·六', kind: 'knife' },
  { label: '五十年一纪·八', kind: 'bundle' },
  { label: '五十年一纪·九', kind: 'jade' },
  { label: '五十年一纪·十', kind: 'bottle' },
  { label: '五十年一纪·？', kind: 'horse' },
];

function armoryGeo() {
  return cached('armory', () => {
    const p = [];
    const white = '#ded9cd';
    const stone = '#9a958a';
    const wood = '#4a3a2e';
    const woodDark = '#33261d';
    // 台基
    p.push(box(11.2, 0.32, 5.9, stone, 0, 0.16, 0));
    // 三面白墙
    p.push(box(10.6, 3.05, 0.4, white, 0, 1.82, -2.55));
    p.push(box(0.4, 3.05, 5.2, white, -5.1, 1.82, 0));
    p.push(box(0.4, 3.05, 5.2, white, 5.1, 1.82, 0));
    // 墙脚石
    p.push(box(10.8, 0.5, 0.5, stone, 0, 0.55, -2.55));
    p.push(box(0.5, 0.5, 5.4, stone, -5.1, 0.55, 0));
    p.push(box(0.5, 0.5, 5.4, stone, 5.1, 0.55, 0));
    // 前檐木柱与横梁
    for (const px of [-5.05, -2.2, 2.2, 5.05]) {
      p.push(box(0.34, 3.0, 0.34, wood, px, 1.84, 2.55));
      p.push(box(0.52, 0.2, 0.52, stone, px, 0.45, 2.55));
      p.push(box(0.54, 0.18, 0.54, woodDark, px, 3.34, 2.55));
    }
    p.push(box(10.6, 0.3, 0.36, woodDark, 0, 3.36, 2.55));
    p.push(box(10.9, 0.2, 0.46, wood, 0, 3.62, 2.55));
    // 白墙檐下小瓦檐
    roofParts(p, { w: 11.9, d: 7.4, rise: 1.5, y: 3.66, tile: '#3a4447', tileDark: '#2e373a', ridge: '#252d30', ornament: '#4b575a' });
    // 前檐挂落
    for (let i = -8; i <= 8; i++) p.push(box(0.08, 0.34, 0.08, wood, i * 0.6, 3.25, 2.62));
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) p.push(box(0.08, 0.2, 0.08, wood, s * (2.55 + i * 0.62), 3.1, 2.62));
    // 门槛与围栏（不可入内）
    p.push(box(5.0, 0.36, 0.22, woodDark, 0, 0.5, 2.76));
    for (const y of [0.86, 1.12]) p.push(box(4.6, 0.1, 0.12, wood, 0, y, 2.76));
    for (const px of [-2.25, -0.75, 0.75, 2.25]) p.push(box(0.16, 1.12, 0.16, woodDark, px, 0.78, 2.76));
    // 木架：三层
    p.push(box(8.8, 0.12, 0.66, wood, 0, 0.74, -2.18));
    p.push(box(8.8, 0.1, 0.62, wood, 0, 1.42, -2.2));
    p.push(box(8.8, 0.1, 0.62, wood, 0, 2.1, -2.2));
    p.push(box(8.8, 0.1, 0.66, wood, 0, 2.78, -2.18));
    for (const px of [-4.45, -2.25, 0, 2.25, 4.45]) {
      p.push(box(0.12, 2.1, 0.12, woodDark, px, 1.72, -2.18));
    }
    // 供品旧物：每层摆几样
    const shelfY = [0.8, 1.47, 2.15];
    const put = (g, idx) => {
      const li = Math.floor(idx / 2);
      const row = idx % 2;
      const x = -3.8 + li * 2.55 + (row ? 0.85 : 0);
      const y = shelfY[Math.min(2, Math.floor(idx / 3))] + 0.08;
      return [x, y];
    };
    const items = [];
    // 木梳
    {
      const [ix, iy] = put(0, 0);
      p.push(box(0.52, 0.07, 0.1, '#7c5636', ix, iy + 0.03, -2.18));
      for (let k = 0; k < 8; k++) p.push(box(0.025, 0.12, 0.035, '#6d4a2d', ix - 0.2 + k * 0.055, iy - 0.02, -2.18));
      items.push([ix, iy - 0.03]);
    }
    // 草鞋一双
    {
      const [ix, iy] = put(1, 1);
      for (const s of [-1, 1]) {
        p.push(box(0.36, 0.05, 0.15, '#b39a61', ix + s * 0.11, iy + 0.02, -2.18, 0, s * 0.12, 0));
        p.push(box(0.3, 0.03, 0.02, '#8d784a', ix + s * 0.11, iy + 0.09, -2.12, 0, s * 0.12, 0));
      }
      items.push([ix, iy - 0.03]);
    }
    // 小刀（缠红布）
    {
      const [ix, iy] = put(2, 0);
      p.push(box(0.42, 0.035, 0.08, '#9a9c98', ix - 0.04, iy + 0.04, -2.18));
      p.push(box(0.18, 0.06, 0.09, '#5c3b28', ix + 0.22, iy + 0.04, -2.18));
      p.push(box(0.07, 0.075, 0.1, '#8a2d24', ix + 0.23, iy + 0.04, -2.18));
      items.push([ix, iy - 0.02]);
    }
    // 布包
    {
      const [ix, iy] = put(3, 1);
      p.push(sph(0.2, '#6b6b82', ix, iy + 0.13, -2.18, 1.25, 0.72, 0.8));
      p.push(sph(0.08, '#8a8aa0', ix + 0.14, iy + 0.24, -2.18, 1.2, 0.8, 0.8));
      items.push([ix, iy - 0.08]);
    }
    // 玉佩
    {
      const [ix, iy] = put(4, 0);
      p.push(part(new THREE.TorusGeometry(0.12, 0.038, 5, 12), '#7f9b86', ix, iy + 0.16, -2.18));
      p.push(cyl(0.012, 0.012, 0.24, '#8c352b', 5, ix, iy + 0.32, -2.18));
      items.push([ix, iy - 0.01]);
    }
    // 空药瓶
    {
      const [ix, iy] = put(5, 1);
      p.push(cyl(0.085, 0.11, 0.3, '#79817c', 8, ix, iy + 0.16, -2.18));
      p.push(cyl(0.05, 0.06, 0.1, '#6b726d', 8, ix, iy + 0.35, -2.18));
      p.push(box(0.13, 0.035, 0.13, '#4f4538', ix, iy + 0.41, -2.18));
      items.push([ix, iy - 0.04]);
    }
    // 掉漆小木马
    {
      const [ix, iy] = put(6, 0);
      p.push(box(0.42, 0.18, 0.17, '#8d6a46', ix, iy + 0.21, -2.18));
      p.push(box(0.15, 0.2, 0.13, '#8d6a46', ix + 0.22, iy + 0.34, -2.18, 0, 0, -0.35));
      p.push(box(0.1, 0.06, 0.11, '#6e5034', ix + 0.29, iy + 0.43, -2.18));
      for (const lx of [-0.15, 0.15]) for (const lz of [-0.055, 0.055]) p.push(box(0.05, 0.17, 0.045, '#75573a', ix + lx, iy + 0.08, -2.18 + lz));
      p.push(box(0.36, 0.05, 0.05, '#5f4630', ix, iy + 0.02, -2.18));
      items.push([ix, iy - 0.02]);
    }
    return { geo: join(p, { tint: 0.065, seed: 77 }), labels: items };
  });
}

export function Armory({ x, z, y, yaw = 0, scale = 1 }) {
  const built = useMemo(() => armoryGeo(), []);
  const plaqueOpts = useMemo(() => ({
    vertical: false, bg: '#2f2b25', fg: '#d4c7a5', hi: '#857b67', stone: false,
    width: 520, height: 180, seed: 31, border: 10, fontScale: 1,
  }), []);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]} scale={scale}>
      <FacetMesh geometry={built.geo} roughness={0.95} castShadow={false} />
      <InscribedPlane
        lines={['祭器库']}
        x={0} y={3.15} z={2.84} w={2.15} h={0.64}
        options={plaqueOpts}
      />
      {ARMORY_ITEMS.map((item, i) => {
        const [lx, ly] = built.labels[i];
        return (
          <InscribedPlane
            key={item.kind}
            lines={[item.label]}
            x={lx} y={ly + 0.03} z={-1.84} w={0.62} h={0.12}
            options={{
              vertical: false, bg: '#4a3a28', fg: '#d9c9a0', hi: '#7f6e52', stone: false,
              width: 384, height: 96, seed: 40 + i, border: 5, fontScale: 0.95,
            }}
          />
        );
      })}
    </group>
  );
}

/* ---------------- 封闭的旧殿 ---------------- */
/** 白墙青瓦的封门旧殿：门关着，檐下有风铃，进不去。正面 +Z。 */
export function SealedHall({ x, z, y, yaw = 0, width = 11.2, depth = 6.8, scale = 1 }) {
  const geo = useMemo(() => cached(`sealedHall:${width}:${depth}`, () => {
    const p = [];
    const white = '#ddd8cc';
    const stone = '#98938a';
    const wood = '#47382d';
    const dark = '#2b2722';
    const hw = width / 2;
    const hd = depth / 2;
    p.push(box(width + 1.0, 0.56, depth + 1.2, stone, 0, 0.28, 0));
    p.push(box(width, 3.45, depth, white, 0, 2.28, 0));
    // 石墙裙
    p.push(box(width + 0.08, 0.7, depth + 0.08, '#a29d92', 0, 0.78, 0));
    // 正面木柱
    for (const px of [-hw + 0.35, -hw * 0.5, hw * 0.5, hw - 0.35]) {
      p.push(box(0.3, 3.3, 0.3, wood, px, 2.26, hd + 0.2));
      p.push(box(0.5, 0.16, 0.5, stone, px, 0.62, hd + 0.2));
    }
    // 横枋
    p.push(box(width + 0.2, 0.26, 0.34, wood, 0, 3.86, hd + 0.2));
    p.push(box(width + 0.1, 0.14, 0.4, wood, 0, 4.14, hd + 0.2));
    // 关闭的双扇木门
    p.push(box(3.3, 3.0, 0.22, dark, 0, 1.75, hd + 0.12));
    p.push(box(1.52, 2.84, 0.16, '#3a2f26', -0.78, 1.72, hd + 0.24));
    p.push(box(1.52, 2.84, 0.16, '#40342a', 0.78, 1.72, hd + 0.24));
    for (let i = -3; i <= 3; i++) {
      p.push(box(0.06, 2.78, 0.04, '#211b16', i * 0.23 + (i > 0 ? 0.78 : -0.78 - 0.23), 1.72, hd + 0.33));
    }
    for (const yy of [0.72, 1.65, 2.58]) {
      p.push(box(3.05, 0.14, 0.06, '#5d5146', 0, yy, hd + 0.34));
    }
    for (const s of [-1, 1]) {
      p.push(part(new THREE.TorusGeometry(0.11, 0.025, 5, 10), '#7b7258', s * 0.2, 1.58, hd + 0.38));
    }
    // 门侧格窗
    for (const s of [-1, 1]) {
      p.push(box(1.5, 1.35, 0.1, '#3a2f26', s * 3.6, 2.25, hd + 0.12));
      for (let r = 0; r < 4; r++) p.push(box(1.35, 0.05, 0.06, '#6b5c47', s * 3.6, 1.78 + r * 0.32, hd + 0.18));
      for (let c = 0; c < 3; c++) p.push(box(0.06, 1.25, 0.06, '#6b5c47', s * 3.6 + (c - 1) * 0.42, 2.25, hd + 0.18));
    }
    // 门前石阶
    for (let i = 0; i < 3; i++) {
      p.push(box(5.2 - i * 0.4, 0.16, 0.75, i % 2 ? '#8e8a82' : '#98948b', 0, 0.45 - i * 0.15, hd + 0.95 + i * 0.74));
    }
    // 青瓦大屋顶
    roofParts(p, {
      w: width + 2.2, d: depth + 2.5, rise: 1.85, y: 4.2,
      tile: '#394346', tileDark: '#2e3639', ridge: '#242c2f', ornament: '#4d595c',
    });
    // 檐下椽
    for (let i = -9; i <= 9; i++) p.push(box(0.12, 0.14, depth + 1.7, wood, i * 0.62, 4.18, 0));
    return join(p, { tint: 0.06, seed: 83 });
  }), [width, depth]);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]} scale={scale}>
      <FacetMesh geometry={geo} roughness={0.95} castShadow={false} />
    </group>
  );
}

/* ---------------- 戒律廊 ---------------- */
export const CORRIDOR_LINES = [
  '守山者不问善恶',
  '守约者不问亲疏',
  '五十年一纪',
  '名册既定不可追问',
  '不得私改祭名',
  '一人入城众生得安',
  '已入名册者物归旧约',
  '入观者卸尘',
  '门内不问来处',
  '门外不问归处',
];

/** 一段有顶石廊的几何体（缓存按长度）。本地 Z 是沿廊方向，+X 是外侧刻字墙。 */
function corridorGeo(length) {
  return cached(`corridor:${length.toFixed(2)}`, () => {
    const p = [];
    const stone = '#8d8a80';
    const stoneLight = '#a39f94';
    const wood = '#49392d';
    const woodDark = '#30251c';
    const white = '#d9d5ca';
    // 廊地面
    p.push(box(3.8, 0.1, length + 0.12, stoneLight, 0, 0.05, 0));
    // 外侧石墙（刻字那面在本地 -X 方向）
    p.push(box(0.32, 2.55, length + 0.04, white, 1.72, 1.42, 0));
    p.push(box(0.4, 0.62, length + 0.1, stone, 1.72, 0.45, 0));
    // 内侧两根木柱
    for (const rz of [-length / 2 + 0.25, length / 2 - 0.25]) {
      p.push(box(0.22, 3.05, 0.22, wood, -1.55, 1.62, rz));
      p.push(box(0.36, 0.18, 0.36, stone, -1.55, 0.19, rz));
      p.push(box(0.34, 0.14, 0.34, woodDark, -1.55, 3.12, rz));
      // 外侧对应的小柱贴着墙
      p.push(box(0.16, 2.8, 0.16, wood, 1.48, 1.55, rz));
    }
    // 横梁 / 纵枋 / 挂落
    for (const rz of [-length / 2 + 0.25, length / 2 - 0.25]) {
      p.push(box(3.4, 0.22, 0.2, woodDark, 0, 3.2, rz));
    }
    for (const rx of [-1.55, 0, 1.5]) {
      p.push(box(0.14, 0.18, length, wood, rx, 3.34, 0));
    }
    // 内柱之间的小木栏（低矮，不挡人）
    for (const rz of [-length / 2 + 0.25, length / 2 - 0.25]) {
      p.push(box(0.08, 0.1, 1.1, woodDark, -1.55, 0.82, rz + (rz > 0 ? -0.5 : 0.5)));
    }
    // 青瓦廊顶，屋脊沿 Z
    roofParts(p, {
      w: 4.7, d: length + 0.22, rise: 0.62, y: 3.45, ridgeAxis: 'z',
      tile: '#3a4447', tileDark: '#2f383b', ridge: '#252d30', ornament: '#495558',
    });
    return join(p, { tint: 0.055, seed: 91 });
  });
}

/** 一段有顶石廊：本地 Z 是沿廊方向，+X 是外侧刻字墙，正面朝 -X 的那边走人。 */
export function CorridorSegment({ x, z, y, yaw = 0, length = 3.2, index = 0 }) {
  const geo = useMemo(() => corridorGeo(length), [length]);
  const line = CORRIDOR_LINES[index % CORRIDOR_LINES.length];
  const tex = useMemo(() => textTexture({
    lines: [line], vertical: true, bg: '#b4b0a4', fg: '#38352e', hi: '#d2ccbd', stone: true,
    width: 220, height: 620, seed: 100 + index, fontScale: 1.08,
  }), [line, index]);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <FacetMesh geometry={geo} roughness={0.95} castShadow={false} />
      <mesh position={[1.53, 1.48, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[length * 0.74, 2.05]} />
        <meshBasicMaterial map={tex} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/**
 * 把整条戒律廊并成两份网格来画：廊身一份，同一条石刻文字的所有墙面并成一份。
 * 这样二十几段长廊只有十来次绘制，不再一段一次。
 */
export function InscribedCorridor({ segments, heightAt }) {
  const built = useMemo(() => {
    const parts = [];
    const byLine = new Map();
    const yAxis = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const groupM = new THREE.Matrix4();
    const planeM = new THREE.Matrix4();
    const worldM = new THREE.Matrix4();
    const planeQ = new THREE.Quaternion().setFromAxisAngle(yAxis, -Math.PI / 2);
    for (const seg of segments) {
      const y = heightAt(seg.x, seg.z);
      const q = new THREE.Quaternion().setFromAxisAngle(yAxis, seg.yaw);
      groupM.compose(new THREE.Vector3(seg.x, y, seg.z), q, one);
      const base = corridorGeo(seg.length);
      parts.push(base.clone().applyMatrix4(groupM));
      const line = CORRIDOR_LINES[seg.index % CORRIDOR_LINES.length];
      planeM.compose(new THREE.Vector3(1.53, 1.48, 0), planeQ, one);
      worldM.multiplyMatrices(groupM, planeM);
      const pg = new THREE.PlaneGeometry(seg.length * 0.74, 2.05);
      pg.applyMatrix4(worldM);
      if (!byLine.has(line)) byLine.set(line, []);
      byLine.get(line).push(pg);
    }
    const merged = parts.length ? mergeGeometries(parts, false) : null;
    for (const g of parts) g.dispose();
    const texts = [];
    for (const [line, geos] of byLine) {
      const tg = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      const li = CORRIDOR_LINES.indexOf(line);
      const tex = textTexture({
        lines: [line], vertical: true, bg: '#b4b0a4', fg: '#38352e', hi: '#d2ccbd', stone: true,
        width: 220, height: 620, seed: 100 + li, fontScale: 1.08,
      });
      texts.push({ geo: tg, tex });
    }
    return { merged, texts };
  }, [segments, heightAt]);
  useEffect(() => () => {
    built.merged?.dispose();
    for (const t of built.texts) t.geo.dispose();
  }, [built]);
  if (!built.merged) return null;
  return (
    <group>
      <FacetMesh geometry={built.merged} roughness={0.95} castShadow={false} />
      {built.texts.map((t, i) => (
        <mesh key={i} geometry={t.geo}>
          <meshBasicMaterial map={t.tex} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- 星盘 / 浑仪 ---------------- */
export function StarDisc({ x, z, y, radius = 4.2, seed = 5 }) {
  const tex = useMemo(() => {
    const key = `starDisc:${seed}`;
    if (TEX.has(key)) return TEX.get(key);
    const S = 1024;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#8f918a';
    g.beginPath();
    g.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2);
    g.fill();
    const rnd = mulberry32(seed * 41 + 9);
    // 石面斑驳
    for (let i = 0; i < 700; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * (S / 2 - 10);
      g.fillStyle = rnd() > 0.5 ? `rgba(255,255,245,${0.03 + rnd() * 0.06})` : `rgba(20,24,20,${0.03 + rnd() * 0.06})`;
      g.beginPath();
      g.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, 1 + rnd() * 4, 0, Math.PI * 2);
      g.fill();
    }
    // 同心刻度
    g.strokeStyle = 'rgba(42,44,39,0.72)';
    g.lineWidth = 4;
    for (const rr of [0.96, 0.8, 0.62, 0.4, 0.22]) {
      g.beginPath();
      g.arc(S / 2, S / 2, (S / 2 - 12) * rr, 0, Math.PI * 2);
      g.stroke();
    }
    // 放射刻线
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const r0 = (S / 2 - 12) * (i % 7 === 0 ? 0.22 : 0.62);
      const r1 = (S / 2 - 12) * 0.96;
      g.strokeStyle = i % 7 === 0 ? 'rgba(42,44,39,0.75)' : 'rgba(42,44,39,0.38)';
      g.lineWidth = i % 7 === 0 ? 4 : 2;
      g.beginPath();
      g.moveTo(S / 2 + Math.cos(a) * r0, S / 2 + Math.sin(a) * r0);
      g.lineTo(S / 2 + Math.cos(a) * r1, S / 2 + Math.sin(a) * r1);
      g.stroke();
    }
    // 星官连线
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(34,38,35,0.75)';
    for (let k = 0; k < 9; k++) {
      const base = rnd() * Math.PI * 2;
      const rad = 0.18 + rnd() * 0.68;
      const n = 3 + Math.floor(rnd() * 4);
      let px = 0;
      let py = 0;
      for (let i = 0; i < n; i++) {
        const a = base + (rnd() - 0.5) * 0.9;
        const r = (S / 2 - 20) * rad * (0.7 + rnd() * 0.3);
        const x = S / 2 + Math.cos(a) * r;
        const y = S / 2 + Math.sin(a) * r;
        if (i > 0) {
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(x, y);
          g.stroke();
        }
        g.fillStyle = 'rgba(30,34,30,0.85)';
        g.beginPath();
        g.arc(x, y, 4 + rnd() * 3, 0, Math.PI * 2);
        g.fill();
        px = x;
        py = y;
      }
    }
    // 中央太极/山纹意象
    g.strokeStyle = 'rgba(40,42,38,0.72)';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(S / 2, S / 2, (S / 2 - 12) * 0.16, 0, Math.PI * 2);
    g.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    TEX.set(key, tex);
    return tex;
  }, [seed]);
  return (
    <mesh position={[x, y + 0.035, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[radius, 48]} />
      <meshBasicMaterial map={tex} transparent opacity={0.86} toneMapped={false} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}

/** 浑仪：三圈铜环架在石座上，观星台中央的旧仪器。 */
export function Armillary({ x, z, y, yaw = 0, scale = 1 }) {
  const geo = useMemo(() => cached('armillary', () => {
    const p = [];
    const stone = '#8c8a82';
    const bronze = '#8d7e5c';
    const bronzeDark = '#6c6047';
    // 石座
    p.push(box(1.5, 0.22, 1.5, '#77756e', 0, 0.11, 0));
    p.push(box(1.15, 0.24, 1.15, stone, 0, 0.34, 0));
    p.push(cyl(0.38, 0.48, 0.55, stone, 8, 0, 0.72, 0));
    p.push(cyl(0.22, 0.3, 0.22, '#9d9a90', 8, 0, 1.08, 0));
    // 三圈
    p.push(part(new THREE.TorusGeometry(0.98, 0.055, 6, 30), bronze, 0, 2.18, 0, Math.PI / 2, 0, 0));
    p.push(part(new THREE.TorusGeometry(0.88, 0.05, 6, 28), bronzeDark, 0, 2.18, 0, 0, 0, 0.35));
    p.push(part(new THREE.TorusGeometry(0.76, 0.045, 6, 26), bronze, 0, 2.18, 0, 0.0, Math.PI / 2 - 0.25, 0.8));
    // 中轴
    p.push(cyl(0.045, 0.045, 1.75, bronzeDark, 6, 0, 2.18, 0, 0.22, 0, 0.2));
    p.push(sph(0.12, '#a99a72', 0, 2.18, 0));
    return join(p, { tint: 0.06, seed: 87 });
  }), []);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]} scale={scale}>
      <FacetMesh geometry={geo} roughness={0.68} metalness={0.25} castShadow={false} />
    </group>
  );
}

/* ---------------- 茶桌/炭炉 ---------------- */
/** 茶寮前的矮桌、粗陶杯、茶壶，旁边炭炉上坐着水壶，壶嘴冒白汽。 */
export function TeaTable({ x, z, y, yaw = 0 }) {
  const geo = useMemo(() => cached('teaTable', () => {
    const p = [];
    const wood = '#4a392b';
    const woodDark = '#2f241c';
    // 矮桌
    p.push(box(1.9, 0.1, 1.0, wood, 0, 0.66, 0));
    for (const lx of [-0.78, 0.78]) for (const lz of [-0.36, 0.36]) p.push(box(0.1, 0.66, 0.1, woodDark, lx, 0.33, lz));
    // 粗陶杯四只
    for (const [cx, cz] of [[-0.6, -0.16], [-0.34, 0.2], [0.28, 0.16], [0.56, -0.16]]) {
      p.push(cyl(0.09, 0.075, 0.11, '#8b8172', 8, cx, 0.77, cz));
      p.push(cyl(0.07, 0.07, 0.01, '#5d5d54', 8, cx, 0.825, cz));
    }
    // 茶壶
    p.push(sph(0.19, '#6f6558', -0.02, 0.88, 0.02, 1, 0.85, 1));
    p.push(cyl(0.055, 0.065, 0.07, '#7b7163', 8, -0.02, 1.05, 0.02));
    p.push(sph(0.05, '#544c41', -0.02, 1.1, 0.02));
    p.push(cyl(0.035, 0.055, 0.24, '#6c6255', 6, -0.24, 0.9, 0.02, 0, 0, -1.02));
    p.push(part(new THREE.TorusGeometry(0.11, 0.025, 5, 10), '#5b5247', 0.16, 0.89, 0.02, 0, 0, 0.3));
    // 炭炉（旁边地上）
    p.push(box(0.9, 0.68, 0.78, '#544943', 1.45, 0.34, 0));
    p.push(box(0.74, 0.32, 0.62, '#1c1715', 1.45, 0.58, 0));
    for (let i = 0; i < 5; i++) {
      p.push(sph(0.09, i % 2 ? '#b34832' : '#d06438', 1.24 + i * 0.1, 0.6, 0.02 + (i % 2) * 0.12, 1.1, 0.6, 1.1));
    }
    // 铁壶
    p.push(sph(0.24, '#3c3c3a', 1.45, 0.92, 0, 1, 0.85, 1));
    p.push(cyl(0.1, 0.14, 0.1, '#4b4a46', 8, 1.45, 1.14, 0));
    p.push(cyl(0.035, 0.055, 0.22, '#3b3a38', 6, 1.66, 0.98, 0, 0, 0, -0.95));
    p.push(part(new THREE.TorusGeometry(0.16, 0.028, 5, 10), '#302f2c', 1.45, 1.16, 0, Math.PI / 2, 0, 0));
    return join(p, { tint: 0.06, seed: 93 });
  }), []);
  const ySteam = y + 1.62;
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <FacetMesh geometry={geo} roughness={0.94} castShadow={false} />
      <Steam x={2.1} y={ySteam} z={0.05} count={5} rise={1.5} size={0.16} spread={0.25} />
    </group>
  );
}

/* ---------------- 古井水面 ---------------- */
const WELL_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(0.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float t = uTime;
  float ring = sin(r * 18.0 - t * 1.25) * 0.5 + 0.5;
  float n = vn(p * 2.2 + vec2(t * 0.08, -t * 0.05));
  vec3 deep = vec3(0.055, 0.12, 0.14);
  vec3 tone = vec3(0.18, 0.31, 0.33);
  vec3 col = mix(deep, tone, clamp(n * 0.65 + ring * 0.22, 0.0, 1.0));
  col += vec3(0.35, 0.46, 0.46) * smoothstep(0.86, 1.0, ring * (1.0 - r * 0.7)) * 0.22;
  float alpha = 1.0 - smoothstep(0.76, 1.0, r);
  gl_FragColor = vec4(col, alpha);
}
`;
const WELL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export function WellWater({ x, z, y, radius = 0.62 }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: WELL_VERT,
    fragmentShader: WELL_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => {
    if (world.paused) return;
    mat.uniforms.uTime.value += Math.min(dt, 0.05);
  });
  return (
    <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]} material={mat}>
      <circleGeometry args={[radius, 28]} />
    </mesh>
  );
}

/* ---------------- 井壁石阶封石 ---------------- */
/** 井壁西侧旧纹石板与向下的井壁石阶：现在被刻纹封石堵着，只留可望的暗口。 */
export function WellStairGate({ x, z, y, yaw = 0, scale = 1 }) {
  const geo = useMemo(() => cached('wellStairGate', () => {
    const p = [];
    const stone = '#7d7a71';
    const stoneLight = '#98948a';
    const stoneDark = '#5f5d57';
    // 山壁/挡墙框
    p.push(box(6.2, 0.5, 1.4, stoneDark, 0, 0.25, 0));
    for (const s of [-1, 1]) {
      p.push(box(0.85, 3.2, 1.1, stone, s * 2.35, 1.85, 0));
      p.push(box(1.05, 0.35, 1.25, stoneDark, s * 2.35, 0.72, 0));
      p.push(box(0.72, 2.5, 0.95, stoneLight, s * 2.35, 2.0, 0.08));
    }
    p.push(box(5.9, 0.92, 1.15, stone, 0, 3.38, 0));
    p.push(box(6.0, 0.32, 1.3, stoneDark, 0, 3.95, 0));
    // 暗口与斜向下的几级石阶
    p.push(box(3.2, 2.8, 0.16, '#0b0e10', 0, 1.55, -0.34));
    for (let i = 0; i < 5; i++) {
      p.push(box(3.0, 0.2, 0.5, i % 2 ? '#3c3f40' : '#45494a', 0, 1.05 - i * 0.22, 0.08 + i * 0.28, -0.42, 0, 0));
    }
    // 封石：缺一角的旧纹石板
    p.push(box(2.55, 2.35, 0.24, '#777870', 0, 1.55, 0.66, -0.04, 0, 0));
    p.push(box(1.5, 0.35, 0.26, '#606159', -0.42, 2.64, 0.66, 0.12, 0, 0));
    p.push(box(0.2, 2.2, 0.26, '#5c5d56', 1.22, 1.5, 0.66));
    return join(p, { tint: 0.075, seed: 99 });
  }), []);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]} scale={scale}>
      <FacetMesh geometry={geo} roughness={0.98} castShadow={false} />
      <InscribedPlane
        lines={['门内不问来处', '门外不问归处', '入者自负']}
        x={0} y={3.38} z={0.59} w={4.6} h={0.82}
        options={{
          vertical: true, bg: '#85837b', fg: '#2d2b27', hi: '#b8b2a4', stone: true,
          width: 660, height: 180, seed: 141, fontScale: 0.95,
        }}
      />
    </group>
  );
}

/* ---------------- 扫帚、簸箕、落叶小件 ---------------- */
export function WellClutter({ x, z, y, yaw = 0 }) {
  const geo = useMemo(() => cached('wellClutter', () => {
    const p = [];
    const wood = '#6d5b42';
    const twig = '#8c7850';
    // 竹扫帚靠在墙边
    p.push(cyl(0.03, 0.035, 1.9, wood, 6, 0, 0.98, 0, 0.18, 0, 0.22));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9 - 0.5) * 0.7;
      p.push(box(0.035, 0.62, 0.03, twig, Math.sin(a) * 0.22 + 0.2, 0.2, Math.cos(a) * 0.1 - 0.05, 0.25 + a * 0.35, a * 0.6, 0));
    }
    // 簸箕
    p.push(box(0.62, 0.1, 0.46, '#85795c', -0.75, 0.08, 0.2));
    p.push(box(0.66, 0.16, 0.06, '#6d6249', -0.75, 0.2, 0.44));
    // 簸箕里的枯叶
    for (let i = 0; i < 6; i++) {
      p.push(box(0.16, 0.025, 0.09, i % 2 ? '#9a7d4d' : '#ad8f5c', -0.96 + (i % 3) * 0.19, 0.135, 0.05 + Math.floor(i / 3) * 0.19, 0, i * 0.7, 0));
    }
    return join(p, { tint: 0.08, seed: 103 });
  }), []);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <FacetMesh geometry={geo} roughness={0.96} castShadow={false} />
    </group>
  );
}

/* ---------------- 戒律阵石台地面 ---------------- */
/** 中庭石面上的旧刻阵：同心圆、八卦爻纹、八方刻度，没有发光，只是石刻。 */
export function RitualDisc({ x, z, y, radius = 5.0, seed = 9 }) {
  const tex = useMemo(() => {
    const key = `ritualDisc:${seed}`;
    if (TEX.has(key)) return TEX.get(key);
    const S = 1024;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d');
    const cx = S / 2;
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#8b8c86';
    g.beginPath();
    g.arc(cx, cx, cx - 4, 0, Math.PI * 2);
    g.fill();
    const rnd = mulberry32(seed * 53 + 11);
    for (let i = 0; i < 800; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * (cx - 8);
      g.fillStyle = rnd() > 0.5 ? `rgba(255,255,245,${0.03 + rnd() * 0.06})` : `rgba(18,22,18,${0.03 + rnd() * 0.07})`;
      g.beginPath();
      g.arc(cx + Math.cos(a) * r, cx + Math.sin(a) * r, 1 + rnd() * 4, 0, Math.PI * 2);
      g.fill();
    }
    const ink = 'rgba(38,40,36,0.76)';
    const inkSoft = 'rgba(38,40,36,0.45)';
    g.strokeStyle = ink;
    for (const rr of [0.95, 0.86, 0.7, 0.46, 0.26, 0.12]) {
      g.lineWidth = rr > 0.8 ? 5 : 3;
      g.beginPath();
      g.arc(cx, cx, (cx - 10) * rr, 0, Math.PI * 2);
      g.stroke();
    }
    // 八方刻度
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const r0 = (cx - 10) * (i % 8 === 0 ? 0.7 : 0.86);
      const r1 = (cx - 10) * 0.95;
      g.strokeStyle = i % 8 === 0 ? ink : inkSoft;
      g.lineWidth = i % 8 === 0 ? 4 : 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, cx + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a) * r1, cx + Math.sin(a) * r1);
      g.stroke();
    }
    // 八卦：每卦三爻，阳爻整条，阴爻断开
    const gua = [
      [1, 1, 1], [0, 1, 1], [1, 0, 1], [0, 0, 1],
      [1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0],
    ];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const rad = (cx - 10) * 0.58;
      const px = cx + Math.cos(a) * rad;
      const py = cx + Math.sin(a) * rad;
      g.save();
      g.translate(px, py);
      g.rotate(a + Math.PI / 2);
      for (let row = 0; row < 3; row++) {
        const yOff = (row - 1) * 30;
        g.strokeStyle = ink;
        g.lineWidth = 10;
        g.lineCap = 'butt';
        if (gua[k][row]) {
          g.beginPath();
          g.moveTo(-42, yOff);
          g.lineTo(42, yOff);
          g.stroke();
        } else {
          g.beginPath();
          g.moveTo(-42, yOff);
          g.lineTo(-9, yOff);
          g.moveTo(9, yOff);
          g.lineTo(42, yOff);
          g.stroke();
        }
      }
      g.restore();
    }
    // 内圈水波纹
    g.strokeStyle = inkSoft;
    g.lineWidth = 3;
    for (let row = 0; row < 3; row++) {
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const a = (i / 60) * Math.PI * 2;
        const rr = (cx - 10) * (0.3 + row * 0.04) + Math.sin(a * 8 + row) * 8;
        const px = cx + Math.cos(a) * rr;
        const py = cx + Math.sin(a) * rr;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    TEX.set(key, t);
    return t;
  }, [seed]);
  return (
    <mesh position={[x, y + 0.038, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[radius, 52]} />
      <meshBasicMaterial map={tex} transparent opacity={0.84} toneMapped={false} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}

/* ---------------- 沿路石板 ---------------- */
/**
 * 把若干条路线铺成一串浅色石板（只是薄薄盖在地上的视觉件，不碰碰撞）。
 * routes: [{ points, from, to, width, step }]，heightAt 取地面高度。
 */
export function PathSlabs({ routes, heightAt, seed = 1, thickness = 0.07 }) {
  const geo = useMemo(() => {
    const p = [];
    const rnd = mulberry32(seed * 131 + 7);
    for (const r of routes) {
      const pts = r.points;
      const step = r.step ?? 2.6;
      let acc = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz) || 1;
        acc += len;
        if (acc < step) continue;
        acc = 0;
        const tx = dx / len;
        const tz = dz / len;
        const t = rnd();
        const f = t < 0.34 ? 0 : t < 0.68 ? 0.5 : 0.92;
        // 在段内取点，沿路向摆一块石板
        const px = a[0] + dx * f + (rnd() - 0.5) * 0.16;
        const pz = a[1] + dz * f + (rnd() - 0.5) * 0.16;
        const half = (a[2] + (b[2] - a[2]) * f) * (r.width ?? 0.76);
        const y = heightAt(px, pz) + thickness * 0.4;
        const yaw = Math.atan2(-tz, tx) + (rnd() - 0.5) * 0.12;
        const w = half * 2 * (0.88 + rnd() * 0.2);
        const d = 0.66 + rnd() * 0.4;
        const color = rnd() > 0.55 ? '#aca79a' : rnd() > 0.4 ? '#989488' : '#8c897f';
        const g = new THREE.BoxGeometry(w, thickness, d).toNonIndexed();
        g.rotateY(yaw);
        g.translate(px, y, pz);
        paintSolid(g, color);
        p.push(g);
      }
    }
    if (!p.length) return null;
    const g = mergeGeometries(p, false);
    for (const x of p) x.dispose();
    applyFaceTint(g, 0.075, seed);
    return g;
  }, [routes, heightAt, seed, thickness]);
  if (!geo) return null;
  return <FacetMesh geometry={geo} roughness={0.97} castShadow={false} />;
}
