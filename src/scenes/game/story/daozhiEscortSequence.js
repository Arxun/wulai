import { publicUrl } from '../../../lib/publicUrl';
import { startCutscene, cutscene, finishCutscene } from './cutsceneStore';
import { cutsceneReady } from './cutscenes';
import { playScript } from './script';
import { playLines } from './storyStore';
import { playStoryFx } from '../fx/storyFxStore';
import { startFlightOverlay, bindFlightDone, forceStopFlightOverlay } from './escortFlightOverlayStore';
import { cgAssetUrl, ESCORT_FLIGHT_FILES } from './escortMontageCore';

/**
 * 道人「御剑接引 → 落地赠固魂丹 → 3D 立牌交底」完整过场总控。
 *
 * 铁律：
 * - 非 DOM（单测）或首两张 CG 未齐时：100% 回退原 playLines(22句) + 立即发固魂丹，原测试断言全部不受影响。
 * - 浏览器正片：飞行段（蒙太奇或视频，视频缺失/报错自动由组件退回蒙太奇）→ 原 22 句切片：K01(0–3)、K02(4–9) → 3D 后 12 句(10–21，保留原生 fx)。
 * - 固魂丹幂等发放：K02 进入时发一次，onDone / 跳过兜底再调一次（grantPill 本身幂等），任何路径都不漏药。
 * - runToken 防重入：新一场或取消会把旧 token.cancelled 置真，旧异步回调不会再开新对话。
 */

/** 正式默认飞行模式：'video'（MP4 视频文件） | 'montage'（实时动态蒙太奇）。性能不够时可改成 'montage'。 */
export const ESCORT_DEFAULT_MODE = 'video';

const VALID_ESCORT_MODES = new Set(['video', 'montage', 'video-ai', 'video-local']);

/**
 * 模式解析优先级：显式传入（如 URL ?escortMode=... 或预览按钮）> localStorage('wulai:escortMode') > 常量 ESCORT_DEFAULT_MODE。
 * 玩家机器上性能不好时无需改代码：控制台执行 localStorage.setItem('wulai:escortMode','montage') 后刷新即可。
 */
export function resolveEscortMode(requested) {
  if (requested && VALID_ESCORT_MODES.has(requested)) return requested;
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('wulai:escortMode');
      if (saved && VALID_ESCORT_MODES.has(saved)) return saved;
    }
  } catch { /* 隐私模式禁用 localStorage 时忽略 */ }
  return ESCORT_DEFAULT_MODE;
}

let activeRunToken = null;

export function cancelDaozhiEscortSequence() {
  if (activeRunToken) activeRunToken.cancelled = true;
  activeRunToken = null;
  forceStopFlightOverlay();
  if (cutscene.active && cutscene.id === 'ch5-daozhi-rescue') finishCutscene();
}

function toCardLine(l) {
  return { name: l.name || '', text: l.text || '', portrait: l.portrait || '', marks: l.marks || null };
}

export function buildLandingSlidesFromLines(lines, onGrantPill) {
  return [
    {
      file: ESCORT_FLIGHT_FILES[0] ? 'ch5/daozhi-rescue/01-sword-cloud-sea.jpg' : '',
      src: cgAssetUrl('ch5/daozhi-rescue/01-sword-cloud-sea.jpg'),
      motion: 'zoomOut',
      lines: lines.slice(0, 4).map(toCardLine),
    },
    {
      file: 'ch5/daozhi-rescue/02-soul-pill.jpg',
      src: cgAssetUrl('ch5/daozhi-rescue/02-soul-pill.jpg'),
      motion: 'zoomIn',
      onEnter: () => { onGrantPill?.(); },
      lines: lines.slice(4, 10).map(toCardLine),
    },
  ];
}

export function startDaozhiEscortSequence({
  mode: requestedMode,
  lines,
  grantPill,
  setDaozhiStand,
  onMapEnter,
  mapPromise,
  onDone,
  forceReady = false,
} = {}) {
  if (!Array.isArray(lines) || lines.length < 10) {
    onMapEnter?.();
    return { mode: 'noop' };
  }

  const mode = resolveEscortMode(requestedMode);
  const ready = (forceReady || typeof document !== 'undefined') && cutsceneReady('ch5-daozhi-rescue');
  if (!ready) {
    // 原 3D 回退：立即发药 + 立牌过场（与非 DOM 原行为完全一致）
    const playNow = () => {
      grantPill?.();
      setDaozhiStand?.(true);
      playLines(lines, () => {
        setDaozhiStand?.(false);
        onDone?.();
      });
    };
    if (mapPromise || onMapEnter) {
      return Promise.resolve(mapPromise || onMapEnter()).then((m) => { playNow(); return m; });
    }
    playNow();
    return { mode: 'fallback' };
  }

  cancelDaozhiEscortSequence();
  const token = { cancelled: false };
  activeRunToken = token;

  // 地图加载 Promise 仅作后台并行加载与离场特效时机参考，绝不阻塞 DOM 图卡/对话推进（防地图慢/挂起卡死过场）
  const enterP = mapPromise || (onMapEnter ? onMapEnter() : Promise.resolve());
  let decision = ''; // '' | 'cards' | 'tail' —— 互斥决策锁：图卡与 3D 尾段永远只二选一进入一次

  const setStand = (on) => { setDaozhiStand?.(on); };
  const givePillOnce = () => { try { grantPill?.(); } catch {} };

  const runTail3D = () => {
    if (token.cancelled) return;
    givePillOnce(); // 兜底幂等发药
    setStand(true);
    playLines(lines.slice(10), () => {
      if (token.cancelled) return;
      setStand(false);
      // 道人剑光离场特效纯视觉：等地图就绪后再放，绝不拖住剧情回调
      Promise.resolve(enterP).then(() => {
        if (token.cancelled) return;
        try { playStoryFx('sword-ward', { x: 13.0, z: 94.5, y: 0.4, duration: 1.6 }); } catch { /* noop */ }
      }, () => {});
      activeRunToken = null;
      onDone?.();
    });
  };

  const playCards = () => {
    if (token.cancelled) return;
    const slides = buildLandingSlidesFromLines(lines, givePillOnce);
    const ok = startCutscene({
      id: 'ch5-daozhi-rescue',
      title: '栈道落地 · 赠固魂丹',
      slides,
      onDone: () => { runTail3D(); },
    });
    if (!ok) {
      givePillOnce();
      runTail3D();
    }
  };

  const commitTail = () => {
    if (token.cancelled || decision) return;
    decision = 'tail';
    runTail3D();
  };

  const commitCards = () => {
    if (token.cancelled || decision) return;
    decision = 'cards';
    playCards();
  };

  startFlightOverlay(mode);
  bindFlightDone((result) => {
    if (token.cancelled) return;
    if (result?.action === 'skipAll') commitTail();
    else commitCards();
  });

  return enterP;
}

/** 山门观门道童影 K05 开场图卡：只播原链前两句，随后交还原 JSON 剧本链第 3 句（前两句无 set 旗标）。 */
export function playCh6GateRiddleWithCg() {
  if (typeof document === 'undefined' || !cutsceneReady('ch6-gate-riddle')) {
    playScript('ch6-gate-riddle-1');
    return false;
  }
  const face = publicUrl('/portraits/daotong/daotong.jpg');
  const slides = [{
    file: 'ch6/gate-riddle/01-gate-riddle.jpg',
    src: publicUrl('/cg/ch6/gate-riddle/01-gate-riddle.jpg'),
    motion: 'zoomIn',
    lines: [
      { name: '', text: '一个道童模样的人站在阶前。他脚下没有影子。不是鬼，更像一段留下来的规矩。', portrait: '', marks: null },
      { name: '观门道童影', text: '来者何人？', portrait: face, marks: null },
    ],
  }];
  const ok = startCutscene({
    id: 'ch6-gate-riddle',
    title: '观门 · 戒律问路',
    slides,
    onDone: () => { playScript('ch6-gate-riddle-3'); },
  });
  if (!ok) playScript('ch6-gate-riddle-1');
  return ok;
}
