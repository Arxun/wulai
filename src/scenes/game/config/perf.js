/**
 * 武来模式渲染与模拟的性价比参数（改这里即可全局调优）。
 */
export const GAME_PERF = {
  /** 设备像素比上限：减轻 GPU  fill，高 DPI 屏更顺 */
  dpr: [1, 1.5],
  /** 主方向光阴影贴图边长 */
  shadowMapSize: 1024,
  /** PCF 软阴影的模糊半径（像素）。贴图不加大，靠滤波去掉硬边 */
  shadowRadius: 2,
  /** 地面网格分段（260m 地图）。近处要密，缓坡才能抹平而不是一块一块的三角形 */
  terrainSegments: 240,
  /** drei Environment 立方体分辨率 */
  environmentResolution: 48,
  /** 草簇散布数量（Instanced 顶点量） */
  grassClusterCount: 880,
  /** 进图后至少等若干帧再 idle 预热技能（等 Player/FX 挂载） */
  skillWarmupAfterFrames: 2,
  /** 找不到 FX 根节点时最多再等多少帧 */
  skillWarmupMaxFrames: 300,
  /** 遮罩上等待预热的兜底超时（毫秒，仅 gateLoadingOnSkillWarmup 时生效） */
  skillWarmupTimeoutMs: 12000,
  /** true：资源 100% 后仍等预热结束才进图（移动端会明显变慢） */
  gateLoadingOnSkillWarmup: false,
  /** 预热是否 compile 整场景（true 更重；进图后后台预热时仍建议 false） */
  skillWarmupFullScene: false,
  /** 移动端：进图后若干帧再预热（略早于 idle，减轻首技能卡顿） */
  skillWarmupAfterFramesMobile: 10,
  /** idle 预热最长等待（毫秒）；桌面更短 */
  skillWarmupIdleTimeoutMs: 600,
  skillWarmupIdleTimeoutMsMobile: 900,
};

const MOBILE_OVERRIDES = {
  dpr: [1, 1],
  shadowMapSize: 512,
  shadowRadius: 1,
  terrainSegments: 156,
  environmentResolution: 32,
  grassClusterCount: 520,
};

let mobileGameActive = false;

const HIGH_MOBILE_OVERRIDES = {
  dpr: [1, 1.85],         // 高清档：对齐红米 K50(天玑8100)~K70 性能区间，上限 1.85 倍像素（清晰度提升 3.4 倍且 K50 稳帧）
  shadowMapSize: 1024,    // 阴影 512→1024，影边明显更利落
  shadowRadius: 2,
  grassClusterCount: 880, // 草簇恢复全量密度
  textureMaxSize: 2048,   // 主角/怪物贴图高清档封顶 2048（约 21MB 显存，细节远高于 1024）
};
const LOW_MOBILE_TEXTURE = 1024;

const QUALITY_STORAGE = 'wulai.quality-mode.v1';
let qualityOverride = null;
const qualityListeners = new Set();

/** 是否运行在 Capacitor 等原生离线壳内（URL 带 ?nativeapp=1 可在浏览器模拟原生高清默认） */
export function isNativeAppShell() {
  try {
    if (typeof window === 'undefined') return false;
    if (/[?&]nativeapp=1(?:&|$)/.test(window.location.search)) return true;
    const cap = window.Capacitor;
    if (cap) {
      if (typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) return true;
      if (cap.platform === 'android' || cap.platform === 'ios') return true;
    }
  } catch (_) { /* 非浏览器环境 */ }
  return false;
}

/** 当前画质档位：'high' 高清 | 'low' 流畅。原生离线 APK 默认高清，手机浏览器（微信）默认流畅。 */
export function getQualityMode() {
  if (qualityOverride === 'high' || qualityOverride === 'low') return qualityOverride;
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(QUALITY_STORAGE) : null;
    if (saved === 'high' || saved === 'low') return saved;
  } catch (_) { /* 隐私模式禁用 storage */ }
  if (isNativeAppShell()) return 'high';
  // 手机端（含微信 UA / 触屏指针，或已进手机布局）默认流畅；桌面默认高清
  try {
    if (mobileGameActive) return 'low';
    if (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile|MicroMessenger/i.test(navigator.userAgent || '')) return 'low';
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) return 'low';
  } catch (_) { /* 忽略 */ }
  return 'high';
}

export function setQualityMode(mode) {
  if (mode !== 'high' && mode !== 'low') return false;
  qualityOverride = mode;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(QUALITY_STORAGE, mode);
  } catch (_) { /* 内存生效即可 */ }
  for (const fn of qualityListeners) {
    try { fn(mode); } catch (_) { /* 单个订阅异常不影响其余 */ }
  }
  return true;
}

export function subscribeQualityMode(fn) {
  qualityListeners.add(fn);
  return () => { qualityListeners.delete(fn); };
}

/** App 在移动端游戏布局切换时同步（Canvas 内场景读 getGamePerf） */
export function setGamePerfMobile(active) {
  mobileGameActive = !!active;
}

export function isGamePerfMobile() {
  return mobileGameActive;
}

/** 地面网格分段。每帧查高度走这个，避免移动端把整份配置展开成新对象 */
export function terrainSegmentCount() {
  return mobileGameActive ? MOBILE_OVERRIDES.terrainSegments : GAME_PERF.terrainSegments;
}

/** @returns {typeof GAME_PERF} */
export function getGamePerf() {
  if (!mobileGameActive) {
    return { ...GAME_PERF, textureMaxSize: 2048 };
  }
  if (getQualityMode() === 'high') {
    return { ...GAME_PERF, ...MOBILE_OVERRIDES, ...HIGH_MOBILE_OVERRIDES };
  }
  return { ...GAME_PERF, ...MOBILE_OVERRIDES, textureMaxSize: LOW_MOBILE_TEXTURE };
}
