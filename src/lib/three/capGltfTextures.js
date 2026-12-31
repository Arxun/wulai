import * as THREE from 'three';
import { detectPlatformRuntime } from '../platformUtils';
import { getQualityMode } from '../../scenes/game/config/perf';

/**
 * GLB 贴图显存封顶与移动端轻量预览判断（纯本地 Canvas 重采样，不调任何外部服务/生图）。
 *
 * 背景：主角 xiaowu-rig.meshopt.glb 内嵌了一张 4096×4096 JPEG——
 * 解码上传进显存后 RGBA + mipmap 约 89MB（若同时存在主画布与菜单预览两个 WebGL 上下文，则翻倍近 180MB）。
 * 手机浏览器（尤其微信 iOS WKWebView / 安卓 X5）GPU 内存配额有限，极易因此触发 context lost 或整页重载。
 * 把超大贴图在上传前用离屏 canvas 压到 ≤1024px（PC 封顶 2048px）：
 * - 4096² → 1024² 显存从 ~89MB 降到 ~5.3MB（节省约 94% 显存）；
 * - 在手机 390~430px 宽的小屏上，1024² 贴图观感几乎无差别。
 */

const TEX_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap',
  'aoMap', 'alphaMap', 'bumpMap', 'displacementMap', 'lightMap',
];

const _seenTextures = new WeakSet();

/** 是否为手机系统或手机端微信（区别于电脑桌面/电脑微信窗口） */
export function isMobileDeviceRuntime() {
  try {
    const info = detectPlatformRuntime();
    if (info.isMobileOS) return true;
    if (info.isWeChat && !info.isWeChatPC) return true;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 1100) return true;
    }
  } catch (_) { /* SSR / 测试环境安全兜底 */ }
  return false;
}

/** 当前设备纹理最大边长：手机/微信 1024，桌面 2048 */
export function textureMaxSizeForDevice() {
  if (isMobileDeviceRuntime()) {
    // 手机端：高清档 2048（原生离线 APK 默认高清），流畅档 1024（微信省显存）；4096 任何情况都不直接上，防 89MB 显存单图爆炸
    return getQualityMode() === 'high' ? 2048 : 1024;
  }
  return 2048;
}

/**
 * 菜单左栏人物卡是否直接用轻量 2D 立绘（不开额外 WebGL Canvas）：
 * - 手机 / 手机微信一律用 2D 立绘（零额外 WebGL 上下文、零重复贴图上传、零着色器重编译卡顿）；
 * - PC 与电脑微信窗口保留 3D 环绕小人（桌面内存与 GPU 充裕）。
 */
export function preferFlat2DPreview() {
  return isMobileDeviceRuntime();
}

function imageDims(img) {
  if (!img) return { w: 0, h: 0 };
  return {
    w: img.width || img.naturalWidth || img.videoWidth || 0,
    h: img.height || img.naturalHeight || img.videoHeight || 0,
  };
}

function downscaleImageToCanvas(img, w, h, maxW, maxH) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const scale = Math.min(maxW / w, maxH / h, 1);
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  if (cw === w && ch === h) return null;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, cw, ch);
  return canvas;
}

/**
 * 遍历 gltf.scene / group，把所有超过 maxSize 的材质贴图替换成压缩后的 CanvasTexture 源。
 * 通过 WeakSet 保证同一纹理只压一次（useGLTF 共享缓存下主场景与预览共用同一份压后贴图）。
 */
export function capGltfTextures(root, maxSize = 1024) {
  if (!root || typeof root.traverse !== 'function' || maxSize <= 0) return 0;
  let scaledCount = 0;
  const mats = new Set();

  root.traverse((obj) => {
    const m = obj?.material;
    if (!m) return;
    if (Array.isArray(m)) for (const x of m) { if (x) mats.add(x); }
    else mats.add(m);
  });

  for (const mat of mats) {
    for (const slot of TEX_SLOTS) {
      const tex = mat[slot];
      if (!tex || !tex.isTexture || _seenTextures.has(tex)) continue;
      const { w, h } = imageDims(tex.image);
      if (!w || !h || (w <= maxSize && h <= maxSize)) continue;
      try {
        const canvas = downscaleImageToCanvas(tex.image, w, h, maxSize, maxSize);
        if (!canvas) continue;
        const oldImg = tex.image;
        tex.image = canvas;
        tex.needsUpdate = true;
        _seenTextures.add(tex);
        scaledCount += 1;
        // 若原图源是 ImageBitmap，主动 close 释放浏览器侧解码位图内存
        if (oldImg && typeof oldImg.close === 'function' && oldImg !== canvas) {
          try { oldImg.close(); } catch (_) { /* 已被释放则忽略 */ }
        }
      } catch (_) { /* 单张贴图压缩失败不影响原图正常显示 */ }
    }
  }
  return scaledCount;
}
