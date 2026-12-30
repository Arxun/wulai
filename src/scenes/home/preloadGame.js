import { publicUrl } from '../../lib/publicUrl';
import { runWhenIdle } from '../game/lib/runWhenIdle';
import { standTextureUrl } from '../game/story/thumbAssetUrls';

/**
 * 人还在首页时，趁空闲把进游戏要下载的脚本和开场用到的图先放进缓存。
 * 不挂画布，不编译着色器，车和环境光仍等进图之后再拉。
 */

const OPENING_IMAGE = '/portraits/wanning/wanning.jpg';

const MAP_IMAGES = {
  songjie: ['/portraits/wanning/wanning-stand.png', '/portraits/guest/guest-stand.png', '/portraits/guest/guest.jpg', '/portraits/xie/xie-stand.png', '/portraits/xie/xie.jpg'],
  'ch4-luanshi': ['/portraits/wanning/wanning-stand.png', '/portraits/qingwu/qingwu-stand.png'],
  'ch4-tingfeng': ['/portraits/wanning/wanning-stand.png', '/portraits/qingwu/qingwu-stand.png'],
  'ch4-qingshan': [
    '/portraits/wanning/wanning-stand.png',
    '/portraits/qingwu/qingwu-stand.png',
    '/portraits/envoy/envoy-stand.png',
  ],
  bujian: [
    '/portraits/villager/elder-stand.png',
    '/portraits/villager/woman-stand.png',
    '/portraits/villager/child-stand.png',
    '/portraits/wanning/wanning-stand.png',
    '/portraits/qingwu/qingwu-stand.png',
  ],
};

let coreStarted = false;
let mobileStarted = false;

/** 半山居一定预热。另外只带最近的一档所在的图，避免把每张图都解析一遍。 */
export function mapsToWarm(slots, known) {
  const ids = ['banshan'];
  let latest = null;
  for (const slot of slots || []) {
    if (!slot?.map) continue;
    if (known && !known[slot.map]) continue;
    if (!latest || slot.savedAt > latest.savedAt) latest = slot;
  }
  if (latest && latest.map !== 'banshan') ids.push(latest.map);
  return ids;
}

function resolveImageUrl(path) {
  // -stand.png 原图动辄 600KB~1.2MB，实际 3D 立牌渲染用的是 30KB 左右的 WebP 派生图；预热直接暖 WebP
  return publicUrl(standTextureUrl(path));
}

function warmImage(path) {
  const img = new Image();
  img.decoding = 'async';
  img.crossOrigin = 'anonymous'; // 与 Three TextureLoader 的 CORS 模式一致，命中同一缓存
  img.src = resolveImageUrl(path);
}

function prefetchImage(path) {
  if (typeof document === 'undefined') return;
  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.as = 'image';
  link.href = resolveImageUrl(path);
  link.crossOrigin = 'anonymous'; // 缺它会导致浏览器预取为非 CORS 请求，Three 加载时完全复用不上、白下一遍
  link.fetchPriority = 'low';
  document.head.appendChild(link);
}

async function warmCore() {
  await runWhenIdle(() => {}, { timeout: 500 });
  await import('../game/GameCanvasInner');
  await runWhenIdle(() => {}, { timeout: 700 });
  await import('../game/GameModeUi');
  await runWhenIdle(() => {}, { timeout: 700 });
  const { MAPS } = await import('../game/maps/registry');
  const { readBook } = await import('../game/stores/saveStore');
  const ids = mapsToWarm(readBook().slots, MAPS);
  const images = new Set([OPENING_IMAGE]);
  for (const id of ids) {
    await runWhenIdle(() => {}, { timeout: 800 });
    await MAPS[id].load().catch(() => {});
    for (const path of MAP_IMAGES[id] || []) images.add(path);
  }
  warmImage(OPENING_IMAGE);
  for (const path of images) {
    if (path !== OPENING_IMAGE) prefetchImage(path);
  }
}

async function warmMobile() {
  await runWhenIdle(() => {}, { timeout: 900 });
  await import('../game/mobile/MobileGameFrame');
  await import('../game/mobile/MobileRotateFab');
  await import('../game/mobile/MobileViewRotator');
}

function shouldSkipWarmOnNetwork() {
  try {
    const c = typeof navigator !== 'undefined' ? navigator.connection : null;
    if (!c) return false;
    if (c.saveData) return true;
    return c.effectiveType === 'slow-2g' || c.effectiveType === '2g';
  } catch (_) {
    return false;
  }
}

export function preloadGame({ mobile = false } = {}) {
  if (typeof window === 'undefined') return;
  if (shouldSkipWarmOnNetwork()) return;
  if (!coreStarted) {
    coreStarted = true;
    void warmCore();
  }
  if (mobile && !mobileStarted) {
    mobileStarted = true;
    void warmMobile();
  }
}
