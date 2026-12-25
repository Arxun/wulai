import * as THREE from 'three';
import { mulberry32 } from '../../../../lib/math/random';

/**
 * 第六章汉字刻文 / 木牌 canvas 纹理（独立模块，无 React / 音频依赖）。
 * 支持竖排多列（从右往左）、横排、石面风化水渍青苔、木板纹理、古山纹、凿改划痕与横向石阶刻字。
 */

const TEX = new Map();

export function textTexture({
  lines = [],
  vertical = true,
  bg = '#817d73',
  fg = '#34312b',
  hi = '#bbb4a5',
  width = 512,
  height = 768,
  seed = 1,
  motif = '',
  stone = true,
  border = 0,
  fontScale = 1,
  align = 'center',
  scratched = false,
  inkless = false,
  transparentBg = false,
  aspect = 0,
}) {
  let cw = Math.max(32, Math.round(width));
  let ch = Math.max(32, Math.round(height));
  // 按贴图平面宽高比匹配 canvas 像素宽高比，确保每个汉字物理上都是正方形（不横拉、不竖压）
  if (aspect && Number.isFinite(aspect) && aspect > 0) {
    ch = vertical ? Math.max(256, ch) : Math.max(96, ch);
    cw = Math.round(ch * aspect);
    if (cw > 2048) { cw = 2048; ch = Math.max(32, Math.round(cw / aspect)); }
    if (ch > 2048) { ch = 2048; cw = Math.max(32, Math.round(ch * aspect)); }
  }
  const key = JSON.stringify([lines, vertical, bg, fg, hi, cw, ch, seed, motif, stone, border, fontScale, align, scratched, inkless, transparentBg]);
  if (TEX.has(key)) return TEX.get(key);
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const w = c.width;
  const h = c.height;
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);

  if (transparentBg) {
    g.clearRect(0, 0, w, h);
  } else {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  if (stone && !transparentBg) {
    for (let i = 0; i < 300; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = 1 + rnd() * 4.5;
      g.fillStyle = rnd() > 0.5 ? `rgba(255,255,245,${0.03 + rnd() * 0.07})` : `rgba(10,12,10,${0.03 + rnd() * 0.08})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 7; i++) {
      const x = rnd() * w;
      const grd = g.createLinearGradient(x, 0, x + (rnd() - 0.5) * 36, h);
      grd.addColorStop(0, 'rgba(30,34,28,0)');
      grd.addColorStop(0.5, `rgba(30,36,30,${0.04 + rnd() * 0.08})`);
      grd.addColorStop(1, 'rgba(30,34,28,0)');
      g.fillStyle = grd;
      g.fillRect(x - 8, 0, 14 + rnd() * 18, h);
    }
    if (vertical || h > w) {
      const moss = g.createLinearGradient(0, h * 0.78, 0, h);
      moss.addColorStop(0, 'rgba(58,72,48,0)');
      moss.addColorStop(1, 'rgba(58,72,48,0.32)');
      g.fillStyle = moss;
      g.fillRect(0, h * 0.72, w, h * 0.28);
    }
  } else if (!transparentBg) {
    for (let i = 0; i < 22; i++) {
      const y = (i + 0.5) * (h / 22);
      g.strokeStyle = i % 3 === 0 ? 'rgba(255,235,200,0.06)' : 'rgba(0,0,0,0.13)';
      g.lineWidth = 1 + (i % 2);
      g.beginPath();
      g.moveTo(0, y + Math.sin(i * 1.7) * 3);
      g.bezierCurveTo(w * 0.3, y + 5, w * 0.7, y - 5, w, y + 2);
      g.stroke();
    }
  }
  if (border > 0) {
    g.strokeStyle = 'rgba(16,14,12,0.55)';
    g.lineWidth = border;
    g.strokeRect(border, border, w - border * 2, h - border * 2);
  }
  if (motif === 'mountain') {
    // 古山裂水波纹：画在下半部，给「天都峰」「镇山」等碑压纹
    g.save();
    g.strokeStyle = 'rgba(34,32,28,0.45)';
    g.lineWidth = Math.max(2.5, Math.min(w, h) * 0.012);
    for (let row = 0; row < 3; row++) {
      const base = h * (0.74 + row * 0.055);
      g.beginPath();
      for (let i = 0; i <= 48; i++) {
        const x = (w * i) / 48;
        const y = base - Math.abs(Math.sin(i * 0.52 + row * 1.7)) * h * 0.042 - Math.sin(i * 1.3 + row) * h * 0.01;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.restore();
  }

  if (lines.length && !inkless) {
    g.textAlign = align;
    g.textBaseline = 'middle';
    const family = '"Songti SC", "STSong", "Kaiti SC", "KaiTi", "Noto Serif CJK SC", serif';
    if (vertical) {
      const cols = lines.length;
      const maxChars = Math.max(...lines.map((l) => [...l].length), 1);
      const fs = Math.min(w / (cols + 0.6), h / (maxChars + 0.9)) * 0.88 * fontScale;
      g.font = `700 ${fs}px ${family}`;
      const stepX = Math.min(w / (cols + 0.2), fs * 1.35);
      const startX = w / 2 + ((cols - 1) * stepX) / 2;
      const colH = maxChars * fs * 1.1;
      const startY = h / 2 - colH / 2 + fs * 0.62;
      lines.forEach((line, ci) => {
        const chars = [...line];
        const cx = startX - ci * stepX;
        chars.forEach((ch, i) => {
          const cy = startY + i * fs * 1.1;
          g.fillStyle = hi;
          g.fillText(ch, cx + fs * 0.025, cy + fs * 0.03);
          g.fillStyle = fg;
          g.fillText(ch, cx, cy);
        });
      });
    } else {
      const maxChars = Math.max(...lines.map((l) => [...l].length), 1);
      const fs = Math.min((w * 0.88) / (maxChars + 0.5), (h * 0.8) / (lines.length + 0.45)) * fontScale;
      g.font = `700 ${fs}px ${family}`;
      const lh = fs * 1.22;
      const startY = h / 2 - ((lines.length - 1) * lh) / 2;
      lines.forEach((line, i) => {
        const cx = align === 'left' ? w * 0.08 : w / 2;
        const cy = startY + i * lh;
        g.fillStyle = hi;
        g.fillText(line, cx + fs * 0.02, cy + fs * 0.025);
        g.fillStyle = fg;
        g.fillText(line, cx, cy);
      });
    }
  }

  if (scratched) {
    // 后人盗掘/凿改条文留下的凌乱錾痕
    for (let i = 0; i < 26; i++) {
      const x = w * (0.18 + rnd() * 0.64);
      const y = h * (0.14 + rnd() * 0.7);
      const len = h * (0.05 + rnd() * 0.12);
      const a = -0.9 + rnd() * 1.8;
      g.strokeStyle = 'rgba(205,200,188,0.55)';
      g.lineWidth = 2 + rnd() * 3;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
      g.strokeStyle = 'rgba(30,28,24,0.6)';
      g.lineWidth = 1.5;
      g.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  TEX.set(key, tex);
  return tex;
}
