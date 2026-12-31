/**
 * 第八程退路逃亡：倒计时 + 血潮前锋与血魔蔓延 + 克制机关（纯逻辑，不 import three）。
 *
 * 用户拍板口径（见 docs/story/《武来·请山》第八章·血海.md 文末「资料归拢与实装补充」附录「二、第八程扩展决策记录：血海鬼蜮 · 逃亡倒计时与残碑支线」合并块，原临时决策记录已并入第八章细分文档）：
 * - 带不走晚宁，必须抓紧撤离；倒计时 + 身后血水与血魔蔓延制造紧迫感。
 * - 落石与潮涌只造压迫感与轻推挡：不掉血、不卡死（落石堆短时停路边后碎散，潮涌往岩壁安全侧轻推）。
 * - 失败不掉装备不 Game Over：血潮吞没或硬倒计时归零 → 红潮回 `ch8-steps` 起点检查点重新逃亡。
 * - SU7 可用：血潮放缓至 3.6 m/s，奔跑（7.4 m/s）稳定甩开；慢走（2.8 m/s）仍会被追上保持紧迫；SU7（14.8+ m/s）大幅甩开且急弯不误判。
 */

export const ESCAPE_DEFAULTS = {
  totalTime: 145, // 硬倒计时（秒）：门隙彻底闭合
  floodSpeed: 3.6, // 血潮前锋沿线推进速度（m/s）：比旧版 4.6 放慢约 22%；快于慢走 2.8，慢于奔跑 7.4 与 SU7（14.8m/s）
  initialGap: 34, // 开跑时血潮初始里程缓冲（米）：配合准确的里程跟踪，SU7 起步即可稳定甩开
  submergeSeconds: 2.2, // 玩家陷入血潮后多少秒被吞没回起点
};

const listeners = new Set();

export const escape = {
  epoch: 0,
  on: false, // 倒计时逃亡是否进行中（未开启时可自由观光退路）
  timeLeft: ESCAPE_DEFAULTS.totalTime,
  totalTime: ESCAPE_DEFAULTS.totalTime,
  floodSpeed: ESCAPE_DEFAULTS.floodSpeed,
  playerS: 0, // 玩家沿主路径连续跟踪的里程
  floodS: -38, // 血潮前锋里程
  gap: 38, // 血潮距离（playerS - floodS）
  submerge: 0, // 陷入血潮累计秒数
  overlay: 0, // 红色侵蚀遮罩强度 0..1
  drownWarned: false,
  failedCount: 0,
  finished: false,
  escapeCount: 0, // 第几次尝试（首次为 1）
  // 落石槽位（固定池复用，无每帧对象分配）：{ active, s, x, z, phase('warn'|'fall'|'rest'), t, side }
  rocks: Array.from({ length: 8 }, () => ({ active: false, s: 0, x: 0, z: 0, phase: 'warn', t: 0, side: 1 })),
  // 潮涌槽位
  surges: Array.from({ length: 4 }, () => ({ active: false, s: 0, t: 0, dir: 1 })),
  rockCooldown: 4.5,
  surgeTimer: 8.0,
};

function bump() {
  escape.epoch += 1;
  for (const fn of listeners) fn(escape.epoch);
}

export function subscribeEscape(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let route = [];
let routeCum = [];
let routeTotal = 0;

/** 注入主路径折线（[x, z] 或 [x, z, y]）与累计里程。 */
export function configureBloodseaEscape(pts, cum, total) {
  route = pts;
  routeCum = cum;
  routeTotal = total;
}

let baseTotalTime = ESCAPE_DEFAULTS.totalTime;
let baseFloodSpeed = ESCAPE_DEFAULTS.floodSpeed;
let onFailCb = null;
let onEventCb = null;
let rockIdx = 0;
let surgeIdx = 0;

export function startBloodseaEscape(opts = {}) {
  if (route.length < 2 && opts.route) {
    configureBloodseaEscape(opts.route, opts.cum, opts.total);
  }
  escape.on = true;
  escape.finished = false;
  if (!opts.isRetry) {
    baseTotalTime = opts.totalTime ?? ESCAPE_DEFAULTS.totalTime;
    baseFloodSpeed = opts.floodSpeed ?? ESCAPE_DEFAULTS.floodSpeed;
  }
  escape.totalTime = baseTotalTime;
  escape.timeLeft = escape.totalTime;
  escape.floodSpeed = baseFloodSpeed;
  const gap0 = opts.initialGap ?? ESCAPE_DEFAULTS.initialGap;
  escape.playerS = 0;
  escape.floodS = -gap0;
  escape.gap = gap0;
  escape.submerge = 0;
  escape.overlay = 0;
  escape.drownWarned = false;
  if (!opts.isRetry) escape.escapeCount = 1;
  else escape.escapeCount += 1;
  clearHazards();
  escape.rockCooldown = 4.0;
  escape.surgeTimer = 7.0;
  onFailCb = opts.onFail || null;
  onEventCb = opts.onEvent || null;
  bump();
}

export function stopBloodseaEscape() {
  escape.on = false;
  escape.overlay = 0;
  clearHazards();
  bump();
}

function clearHazards() {
  for (const r of escape.rocks) r.active = false;
  for (const s of escape.surges) s.active = false;
}

export function failEscapeToStart(reason = 'flood') {
  escape.failedCount += 1;
  const savedFail = onFailCb;
  const savedEvent = onEventCb;
  startBloodseaEscape({
    totalTime: baseTotalTime,
    floodSpeed: baseFloodSpeed,
    initialGap: ESCAPE_DEFAULTS.initialGap + 16, // 重试给更足起跑缓冲（50m），不挫败、不在起点门口被二次吞没
    isRetry: true,
    onFail: savedFail,
    onEvent: savedEvent,
  });
  onFailCb = savedFail;
  onEventCb = savedEvent;
  bump();
  // 通知外部把玩家（与车）拉回起点检查点——没有这一句只重置了数据人还在潮里
  savedFail?.(reason);
}

/** 里程 s 对应的路线坐标点（线性插值，纯 JS 供血潮前锋真实位置距离校验用） */
function pointAlongRoute(s) {
  if (route.length < 2 || !routeCum.length) return null;
  const cs = Math.max(0, Math.min(routeTotal || routeCum[routeCum.length - 1], s));
  for (let i = 0; i < route.length - 1; i++) {
    const s0 = routeCum[i], s1 = routeCum[i + 1];
    if (cs >= s0 && cs <= s1) {
      const t = s1 > s0 ? (cs - s0) / (s1 - s0) : 0;
      return {
        x: route[i][0] + (route[i + 1][0] - route[i][0]) * t,
        z: route[i][1] + (route[i + 1][1] - route[i][1]) * t,
      };
    }
  }
  const last = route[route.length - 1];
  return { x: last[0], z: last[1] };
}

function projectLocal(x, z, refS, window = 15) {
  let bestD = Infinity;
  let bestS = refS;
  for (let i = 0; i < route.length - 1; i++) {
    const s0 = routeCum[i];
    const s1 = routeCum[i + 1];
    if (s1 < refS - window || s0 > refS + window) continue;
    const ax = route[i][0];
    const az = route[i][1];
    const dx = route[i + 1][0] - ax;
    const dz = route[i + 1][1] - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const px = ax + dx * t;
    const pz = az + dz * t;
    const sProj = s0 + (s1 - s0) * t;
    if (Math.abs(sProj - refS) > window) continue;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestD) {
      bestD = d;
      bestS = sProj;
    }
  }
  return { s: bestS, dist: bestD };
}

/**
 * 每帧推进逃亡。ctx：
 *   playerX, playerZ: 玩家位置
 *   paused: boolean    （对话框开启或暂停时冻结倒计时与血潮，翻页不吃亏）
 * 返回横向推力建议 { pushX, pushZ } 供场景平滑施加到玩家/车上（潮涌轻推，不掉血）。
 */
export function tickBloodseaEscape(dt, ctx) {
  if (!escape.on || escape.finished || !route.length) return { pushX: 0, pushZ: 0 };
  const step = Math.min(Math.max(dt, 0), 0.1);
  if (ctx.paused) return { pushX: 0, pushZ: 0 };

  escape.timeLeft = Math.max(0, escape.timeLeft - step);
  const px = ctx.playerX;
  const pz = ctx.playerZ;
  // 投影窗口放宽到 ±32m、里程步长上限提到 45m/s（覆盖 SU7 氮气冲刺）：避免之字急弯或车速快时里程卡死被血潮隔空追上
  const proj = projectLocal(px, pz, escape.playerS, 32);
  const maxStepS = Math.max(0.5, 45 * step);
  escape.playerS = Math.max(escape.playerS - maxStepS, Math.min(escape.playerS + maxStepS, proj.s));

  // 血潮前锋推进（匀速蔓延）
  escape.floodS += escape.floodSpeed * step;
  escape.gap = escape.playerS - escape.floodS;

  // 真实物理距离双重校验：只有玩家既在里程上落后于前锋、又确实站在血潮前锋附近（22m 内）才计入吞没，绝不隔空误卷
  const fpt = pointAlongRoute(escape.floodS);
  const physFloodDist = fpt ? Math.hypot(px - fpt.x, pz - fpt.z) : 0;
  if (escape.playerS <= escape.floodS + 1.2 && physFloodDist < 22) {
    escape.submerge += step;
    escape.overlay = Math.min(1, escape.overlay + step * 1.8);
    if (!escape.drownWarned) {
      escape.drownWarned = true;
      onEventCb?.('floodWarning', { gap: escape.gap });
    }
    if (escape.submerge >= ESCAPE_DEFAULTS.submergeSeconds) {
      failEscapeToStart('flood');
      onEventCb?.('fail', { reason: 'flood' });
      return { pushX: 0, pushZ: 0 };
    }
  } else {
    escape.submerge = Math.max(0, escape.submerge - step * 1.6);
    // 血潮逼近（<12m）时屏幕边缘微红警示
    const danger = escape.gap < 12 ? (12 - escape.gap) / 12 * 0.28 : 0;
    escape.overlay += (Math.max(danger, escape.submerge * 0.3) - escape.overlay) * Math.min(1, step * 5);
    if (escape.submerge <= 0.01) escape.drownWarned = false;
  }

  // 硬倒计时归零：门隙闭合回起点
  if (escape.timeLeft <= 0) {
    failEscapeToStart('time');
    onEventCb?.('fail', { reason: 'time' });
    return { pushX: 0, pushZ: 0 };
  }

  // ---- 落石（不掉血不卡死：砸在路侧半边，预警 1.2s → 落地 6s 碎散）----
  escape.rockCooldown -= step;
  if (escape.rockCooldown <= 0) {
    // 在前方 14~28m 路面选一个里程点生成落石（由外部提供路面左右偏移基准）
    const aheadS = escape.playerS + 14 + ((Math.floor(escape.timeLeft) * 7) % 14);
    const slot = escape.rocks[rockIdx % escape.rocks.length];
    rockIdx += 1;
    slot.active = true;
    slot.s = Math.min(routeTotal - 8, Math.max(10, aheadS));
    slot.phase = 'warn';
    slot.t = 1.25;
    slot.side = (rockIdx % 2 === 0 ? 1 : -1); // 左右交替落在半边，中央始终可跑
    escape.rockCooldown = 6.5 + (rockIdx % 3) * 1.4;
  }
  for (const r of escape.rocks) {
    if (!r.active) continue;
    r.t -= step;
    if (r.t <= 0) {
      if (r.phase === 'warn') {
        r.phase = 'fall';
        r.t = 0.22;
      } else if (r.phase === 'fall') {
        r.phase = 'rest';
        r.t = 6.0; // 碎石块在路侧留 6 秒后碎散
        // 若玩家正好站在落石点极近处，仅给轻震提示（不掉血）
        if (Math.abs(escape.playerS - r.s) < 2.0) onEventCb?.('rockNear', {});
      } else {
        r.active = false;
      }
    }
  }

  // ---- 潮涌（从外侧潮海拍上石阶的水浪，把玩家向内侧安全方向轻推 0.9m/s，不掉血）----
  escape.surgeTimer -= step;
  let pushX = 0;
  let pushZ = 0;
  if (escape.surgeTimer <= 0) {
    const slot = escape.surges[surgeIdx % escape.surges.length];
    surgeIdx += 1;
    slot.active = true;
    slot.s = Math.min(routeTotal - 10, Math.max(10, escape.playerS + 6 + (surgeIdx % 3) * 4));
    slot.t = 2.6;
    // 内侧方向（往路径中心线推，绝不往崖外潮海推！由外部换算）
    escape.surgeTimer = 10.5 + (surgeIdx % 3) * 2.0;
    onEventCb?.('surge', { s: slot.s });
  }
  for (const s of escape.surges) {
    if (!s.active) continue;
    s.t -= step;
    if (s.t <= 0) {
      s.active = false;
      continue;
    }
    if (Math.abs(escape.playerS - s.s) < 5.5) {
      // 推回路径中心线方向由外部计算
      onEventCb?.('surgePush', { s: s.s, strength: Math.min(1, s.t) });
    }
  }

  return { pushX, pushZ };
}

/** 逃亡成功完成（到达山顶古井石门）：关闭计时器并返回结算参数。 */
export function completeBloodseaEscape() {
  if (escape.finished) return null;
  escape.finished = true;
  escape.on = false;
  escape.overlay = 0;
  clearHazards();
  const bonus = Math.round(escape.timeLeft * 18);
  bump();
  return { timeLeft: escape.timeLeft, bonusXp: bonus };
}

/**
 * 山顶古井引魂石门的撤退结算判定（纯函数，供 EscapeDirector 与单元测试共用）：
 * - fightDone=true：主线正式撤退（completeMain）；
 * - 未完成对峙但处于 drill 且玩家手动点预览（preview=true）：仅试玩预览结局（preview），
 *   EscapeDirector 调用 completeCh8RetreatToWell 时需显式传 allowUnfinished；
 * - 其余（未完成对峙的正式模式，含开启过「试跑逃亡」escape.on=true 的情况）：只停表结束试跑（trialStop），
 *   绝不写 CH08_retreated_to_well / 不伪造 CH08_wanning_fight_done。
 */
export function resolveWellGateFinish({ fightDone, drill = false, preview = false } = {}) {
  if (fightDone) return { mode: 'main', allowUnfinished: false };
  if (drill && preview) return { mode: 'preview', allowUnfinished: true };
  return { mode: 'trialStop', allowUnfinished: false };
}
