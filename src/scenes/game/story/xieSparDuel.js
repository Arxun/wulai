/**
 * 松间石阶 · 谢孤鸿「接他三招」纯逻辑状态机（零 Three / React 依赖，可在 vitest 直接驱动）。
 *
 * 原设定（ch2.json）：谢孤鸿不用兵器，以掌、袖与酒气劲风试小武的眼力与根基；三招试完亲授未名心法与册子。
 * 三招设计：
 *  第 1 招「醉里推山」：沉腰蓄力推出一道宽直酒气掌风（直线宽波）。
 *  第 2 招「回风拂柳」：旋身交错推出两道斜向月牙酒风（一左一右交叉连续到，间隔 0.52s）。
 *  第 3 招「松间归元浪」：抱酒聚气推出扇形大范围酒浪（宽 4.2m、蓄力久、声势最大）。
 *
 * 玩家接法（与 HUD 提示一致）：
 *  1) 完美拆解（一招破当前这一式）：
 *     - 掌风/气刃/酒浪飞到身前金色破招窗（parryNear <= d <= parryFar）时按 J；
 *     - 或蓄力锁定方向后最后 windupParryLead 秒「出手金光一闪」窗内近身（<=3.4m）按 J；
 *     - 或侧闪穿过招式触发「借势反击窗」（2.4s）后，在 4.5m 内对谢孤鸿或掌风按 J。
 *  2) 侧闪避让：闪步状态穿过掌风不掉血，掌风擦身飞过并点亮反击窗。
 *  3) 普通拆劲保底：近身（<=2.75m）按 J 每次积 1 点普通拆劲，满 SPAR_NEED（2/3/2）同样破招。
 *     —— 保留 SPAR_NEED 2/3/2 与 story.test.js 的 world.striking 2/3/2 脉冲驱动 100% 兼容。
 *
 * 分离原则：逻辑层的谢孤鸿坐标固定为锚点 (XIE_HOME_X, XIE_HOME_Z)，突进/震退/残影由表现层按事件驱动曲线播放，
 * 因此破招弹对话后逻辑暂停，视觉上的震退摇晃与酒葫芦飞回仍能完整播完。
 */

export const XIE_HOME_X = 3.4;
export const XIE_HOME_Z = -40;

export const SPAR_NEED = [0, 2, 3, 2];

export const XIE_MOVE_DEFS = {
  1: {
    round: 1,
    name: '醉里推山',
    shortHint: '宽掌风直推：冲到身前泛金时按 J 拆解',
    kind: 'wave',
    windup: 1.08,
    lockLead: 0.38,
    windupParryLead: 0.24,
    cooldown: 0.68,
    firstDelay: 0.8,
    speed: 11.5,
    maxDist: 15,
    hitR: 1.35,
    parryNear: 0.35,
    parryFar: 3.85,
    spread: 0,
    secondDelay: 0,
    dmg: 6,
    push: 1.25,
    color: '#8ef0e2',
  },
  2: {
    round: 2,
    name: '回风拂柳',
    shortHint: '双弧风刃交叉：劈开一道震散双风',
    kind: 'crescent',
    windup: 0.96,
    lockLead: 0.32,
    windupParryLead: 0.22,
    cooldown: 0.62,
    firstDelay: 0.85,
    speed: 13.0,
    maxDist: 15.5,
    hitR: 1.2,
    parryNear: 0.3,
    parryFar: 3.75,
    spread: 0.24,
    secondDelay: 0.52,
    dmg: 5,
    push: 1.05,
    color: '#8fd8ff',
  },
  3: {
    round: 3,
    name: '松间归元浪',
    shortHint: '扇形酒浪压顶：浪头泛金时按 J 借势推浪',
    kind: 'fan',
    windup: 1.36,
    lockLead: 0.46,
    windupParryLead: 0.28,
    cooldown: 0.72,
    firstDelay: 1.0,
    speed: 10.5,
    maxDist: 15.5,
    hitR: 2.05,
    parryNear: 0.4,
    parryFar: 4.35,
    spread: 0,
    secondDelay: 0,
    dmg: 8,
    push: 1.8,
    color: '#ffcf70',
  },
};

const s = {
  activeRound: 0,
  phase: 'idle', // 'cooldown' | 'windup' | 'release' | 'recover' | 'idle'
  phaseT: 0,
  phaseDur: 0,
  aimYaw: 0,
  aimLocked: false,
  hits: 0,
  need: 0,
  counterWindow: 0,
  strikeCooldown: 0,
  hurtIFrames: 0,
  whiffToastCd: 0,
  secondFired: false,
  projectiles: [],
  nextProjId: 1,
  lastEventId: 0,
};

let _events = [];
let _damageQueue = [];
let _toastMsg = '';
let _toastDur = 0;
let _visualHold = false;

/** 演出立牌保持期（破招震退后、进入对话前 1.5s 内静态立牌继续隐藏防重叠） */
export function isXieVisualHold() {
  return _visualHold;
}
export function setXieVisualHold(v) {
  _visualHold = Boolean(v);
}

export function resetXieDuel() {
  s.activeRound = 0;
  s.phase = 'idle';
  s.phaseT = 0;
  s.phaseDur = 0;
  s.aimYaw = 0;
  s.aimLocked = false;
  s.hits = 0;
  s.need = 0;
  s.counterWindow = 0;
  s.strikeCooldown = 0;
  s.hurtIFrames = 0;
  s.whiffToastCd = 0;
  s.secondFired = false;
  s.projectiles.length = 0;
  _events = [];
  _damageQueue = [];
  _toastMsg = '';
  _toastDur = 0;
  _visualHold = false;
}

export function getXieDuelState() {
  return s;
}

export function drainXieDuelEvents() {
  if (_events.length === 0) return [];
  const out = _events;
  _events = [];
  return out;
}

/** 伤害/击退结算队列（由 chapter1 适配层每帧消费，不与表现层抢 _events） */
export function drainXieDuelDamage() {
  if (_damageQueue.length === 0) return [];
  const out = _damageQueue;
  _damageQueue = [];
  return out;
}

export function takeXieDuelToast() {
  const m = _toastMsg;
  _toastMsg = '';
  return m ? { text: m, dur: _toastDur || 1.5 } : null;
}

function pushToast(text, dur = 1.5) {
  _toastMsg = text;
  _toastDur = dur;
}

function emit(ev) {
  s.lastEventId += 1;
  _events.push({ id: s.lastEventId, ...ev });
  if (_events.length > 160) _events.splice(0, _events.length - 160);
}

function dirOf(yaw) {
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

function yawTo(fromX, fromZ, toX, toZ) {
  return Math.atan2(toX - fromX, toZ - fromZ);
}

function startRound(round) {
  resetXieDuel();
  const def = XIE_MOVE_DEFS[round];
  s.activeRound = round;
  s.phase = 'cooldown';
  s.phaseDur = def.firstDelay;
  s.aimYaw = 0.4;
  s.need = SPAR_NEED[round];
  pushToast(`谢孤鸿第 ${round} 招 · ${def.name}`, 2.2);
  emit({ type: 'roundStart', round, name: def.name, hint: def.shortHint });
}

function spawnWave(aimYaw, offsetAngle = 0, tag = 0) {
  const def = XIE_MOVE_DEFS[s.activeRound];
  if (!def) return;
  const yaw = aimYaw + offsetAngle;
  const d = dirOf(yaw);
  const sx = XIE_HOME_X + d.x * 0.9;
  const sz = XIE_HOME_Z + d.z * 0.9;
  s.projectiles.push({
    id: s.nextProjId++,
    round: s.activeRound,
    kind: def.kind,
    tag,
    x: sx,
    z: sz,
    vx: d.x * def.speed,
    vz: d.z * def.speed,
    yaw,
    traveled: 0,
    maxDist: def.maxDist,
    speed: def.speed,
    halfW: def.kind === 'fan' ? 2.1 : def.kind === 'wave' ? 1.3 : 1.15,
    hitR: def.hitR,
    parryFar: def.parryFar,
    parryNear: def.parryNear,
    dmg: def.dmg,
    push: def.push,
    color: def.color,
    age: 0,
    inWindow: false,
    evaded: false,
    dead: false,
  });
}

/** 破招收束：清掉场上剩余掌风（发崩散事件）、发破招爆发与震退事件，通知 chapter1 播下一轮对话 */
function finishRound(def, variant, burstX, burstZ, px, pz) {
  const r = s.activeRound;
  for (const p of s.projectiles) {
    if (!p.dead) emit({ type: 'shatter', x: p.x, z: p.z, kind: p.kind, color: p.color });
  }
  s.projectiles.length = 0;
  s.phase = 'idle';
  emit({
    type: 'perfectBreak',
    round: r,
    variant, // 'parry'（掌风窗）| 'flash'（出手闪）| 'counter'（闪后反击）| 'normal'（普通拆满）
    moveName: def.name,
    x: burstX,
    z: burstZ,
    px,
    pz,
    ax: XIE_HOME_X,
    az: XIE_HOME_Z,
    big: variant !== 'normal',
    recoilDist: variant === 'normal' ? 1.4 : (r === 3 ? 3.2 : 2.4),
  });
  s.activeRound = 0;
  s.hits = 0;
  emit({ type: 'roundClear', round: r, variant });
}

function perfectParryNow(def, px, pz, variant) {
  let bx = (px + XIE_HOME_X) * 0.5;
  let bz = (pz + XIE_HOME_Z) * 0.5;
  for (const p of s.projectiles) {
    if (!p.dead && Math.hypot(px - p.x, pz - p.z) <= def.parryFar + 0.5) {
      bx = (px + p.x) * 0.5;
      bz = (pz + p.z) * 0.5;
      break;
    }
  }
  finishRound(def, variant, bx, bz, px, pz);
}

function handleStrike(def, px, pz) {
  // 1) 侧闪反击窗：借势反打
  if (s.counterWindow > 0) {
    const nearActor = Math.hypot(px - XIE_HOME_X, pz - XIE_HOME_Z) <= 4.8;
    const nearProj = s.projectiles.some((p) => !p.dead && Math.hypot(px - p.x, pz - p.z) <= def.parryFar + 0.6);
    if (nearActor || nearProj) {
      s.counterWindow = 0;
      perfectParryNow(def, px, pz, 'counter');
      return;
    }
  }

  // 2) 掌风进入金色破招窗：精准拆掌
  const target = s.projectiles.find((p) => {
    if (p.dead) return false;
    const d = Math.hypot(px - p.x, pz - p.z);
    return d <= def.parryFar && d >= def.parryNear;
  });
  if (target) {
    target.dead = true;
    perfectParryNow(def, px, pz, 'parry');
    return;
  }

  // 3) 蓄力锁定后出手金光一闪的贴身迎拆窗
  if (s.phase === 'windup' && s.aimLocked && (s.phaseDur - s.phaseT) <= def.windupParryLead) {
    if (Math.hypot(px - XIE_HOME_X, pz - XIE_HOME_Z) <= 3.4) {
      perfectParryNow(def, px, pz, 'flash');
      return;
    }
  }

  // 4) 普通近身拆劲保底（SPAR_NEED 2/3/2）
  const dActor = Math.hypot(px - XIE_HOME_X, pz - XIE_HOME_Z);
  if (dActor <= 2.75) {
    s.hits += 1;
    emit({ type: 'normalStrike', x: (px + XIE_HOME_X) * 0.5, z: (pz + XIE_HOME_Z) * 0.5, hits: s.hits, need: s.need, round: s.activeRound });
    pushToast(`拆劲 ${s.hits}/${s.need}`, 1.1);
    if (s.hits >= s.need) {
      finishRound(def, 'normal', (px + XIE_HOME_X) * 0.5, (pz + XIE_HOME_Z) * 0.5, px, pz);
    }
    return;
  }

  // 5) 打空：轻提示（限频）
  emit({ type: 'strikeWhiff', x: px, z: pz });
  if (s.whiffToastCd <= 0) {
    s.whiffToastCd = 2.4;
    pushToast('等掌风扑到身前泛金时按 J，或侧闪躲过后反击', 2.2);
  }
}

function updateProjectiles(dt, px, pz, dodging) {
  const arr = s.projectiles;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.traveled += p.speed * dt;

    const dx = px - p.x, dz = pz - p.z;
    const d = Math.hypot(dx, dz);
    p.inWindow = d <= p.parryFar && d >= p.parryNear;

    if (d <= p.hitR) {
      if (dodging || s.hurtIFrames > 0) {
        if (!p.evaded && dodging) {
          p.evaded = true;
          s.counterWindow = Math.max(s.counterWindow, 2.4);
          emit({ type: 'dodgeEvade', x: px, z: pz });
          pushToast('侧闪让开了！趁现在反击按 J', 2.0);
        }
      } else {
        _damageQueue.push({ x: px, z: pz, fromX: p.x, fromZ: p.z, yaw: p.yaw, dmg: p.dmg, push: p.push });
        emit({ type: 'playerHit', x: px, z: pz, yaw: p.yaw, dmg: p.dmg, push: p.push });
        pushToast('被酒气扫中了——掌风泛金时按 J 拆，或按 L 闪开', 2.2);
        s.hurtIFrames = 0.8;
        arr.splice(i, 1);
        continue;
      }
    }

    if (p.traveled >= p.maxDist || p.age > 2.2) {
      arr.splice(i, 1);
    }
  }
}

/**
 * 推进一帧切磋逻辑（由 chapter1.tickXieSpar 在非对话时调用）。
 * input: { playerX, playerZ, striking, dodging }
 * 返回 true 表示本轮已破招（chapter1 据此把 chapter.xieSpar 清 0 并播对应剧情）。
 */
export function stepXieDuel(dt, round, input) {
  const stepDt = Math.min(Math.max(dt || 0, 0), 0.2);
  if (round < 1 || round > 3) {
    if (s.activeRound !== 0 || s.projectiles.length > 0) resetXieDuel();
    return false;
  }

  if (s.activeRound !== round) startRound(round);
  const def = XIE_MOVE_DEFS[round];

  s.strikeCooldown = Math.max(0, s.strikeCooldown - stepDt);
  s.counterWindow = Math.max(0, s.counterWindow - stepDt);
  s.hurtIFrames = Math.max(0, s.hurtIFrames - stepDt);
  s.whiffToastCd = Math.max(0, s.whiffToastCd - stepDt);

  if (input.striking && s.strikeCooldown <= 0) {
    s.strikeCooldown = 0.3;
    handleStrike(def, input.playerX, input.playerZ);
    if (s.activeRound === 0) return true;
  }

  const px = input.playerX, pz = input.playerZ;
  // 玩家跑太远（>14.5m）时掌风自然飞完、暂停续招并提示回到松下，防止半路脱战卡死
  if (Math.hypot(px - XIE_HOME_X, pz - XIE_HOME_Z) > 14.5) {
    updateProjectiles(stepDt, px, pz, input.dodging);
    if (s.phase === 'windup' || s.phase === 'release') {
      s.projectiles.length = 0;
      s.phase = 'cooldown';
      s.phaseT = 0;
      s.phaseDur = 0.85;
      pushToast('走回古松树下接他的招', 2.0);
    }
    return false;
  }

  s.phaseT += stepDt;

  if (s.phase === 'cooldown') {
    if (s.phaseT >= s.phaseDur) {
      s.phase = 'windup';
      s.phaseT = 0;
      s.phaseDur = def.windup;
      s.aimYaw = yawTo(XIE_HOME_X, XIE_HOME_Z, px, pz);
      s.aimLocked = false;
      s.secondFired = false;
      emit({ type: 'windupStart', round, x: XIE_HOME_X, z: XIE_HOME_Z, yaw: s.aimYaw });
    }
  } else if (s.phase === 'windup') {
    const remain = s.phaseDur - s.phaseT;
    if (remain > def.lockLead) {
      const targetYaw = yawTo(XIE_HOME_X, XIE_HOME_Z, px, pz);
      let diff = targetYaw - s.aimYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      s.aimYaw += diff * Math.min(1, stepDt * 10);
      s.aimLocked = false;
    } else {
      if (!s.aimLocked) emit({ type: 'aimLocked', round, x: XIE_HOME_X, z: XIE_HOME_Z, yaw: s.aimYaw });
      s.aimLocked = true;
    }
    if (s.phaseT >= s.phaseDur) {
      s.phase = 'release';
      s.phaseT = 0;
      s.phaseDur = def.kind === 'crescent' ? def.secondDelay + 0.12 : 0.12;
      spawnWave(s.aimYaw, def.spread ? -def.spread : 0, 0);
      emit({ type: 'moveRelease', round, kind: def.kind, x: XIE_HOME_X, z: XIE_HOME_Z, yaw: s.aimYaw });
    }
  } else if (s.phase === 'release') {
    if (def.secondDelay > 0 && !s.secondFired && s.phaseT >= def.secondDelay) {
      s.secondFired = true;
      spawnWave(s.aimYaw, def.spread, 1);
      emit({ type: 'moveRelease2', round, kind: def.kind, x: XIE_HOME_X, z: XIE_HOME_Z, yaw: s.aimYaw + def.spread });
    }
    if (s.phaseT >= s.phaseDur) {
      s.phase = 'recover';
      s.phaseT = 0;
      s.phaseDur = 0.4;
    }
  } else if (s.phase === 'recover') {
    if (s.phaseT >= s.phaseDur) {
      s.phase = 'cooldown';
      s.phaseT = 0;
      s.phaseDur = def.cooldown;
    }
  }

  updateProjectiles(stepDt, px, pz, input.dodging);
  return false;
}

/**
 * 给 HUD 的纯函数视图模型（纯数据、易测）：返回阶段标题、提示文案、破招按钮是否亮、进度条比例、近身拆劲点、反击窗状态。
 */
export function computeXieHudView(playerX, playerZ) {
  const st = s;
  const r = st.activeRound;
  if (r < 1 || r > 3) return null;
  const def = XIE_MOVE_DEFS[r];
  const dActor = Math.hypot(playerX - XIE_HOME_X, playerZ - XIE_HOME_Z);
  const farAway = dActor > 14.5;

  let windowActive = false;
  let nearestProjD = Infinity;
  for (const p of st.projectiles) {
    const d = Math.hypot(playerX - p.x, playerZ - p.z);
    if (d < nearestProjD) nearestProjD = d;
    if (p.inWindow) windowActive = true;
  }

  let statusText = '';
  let mode = 'cool'; // 'cool' | 'windup' | 'aimlock' | 'window' | 'counter' | 'far'
  let progress = 0;

  if (farAway) {
    mode = 'far';
    statusText = '离古松太远——走近树下来接招';
  } else if (st.counterWindow > 0) {
    mode = 'counter';
    statusText = `借势反击窗（${st.counterWindow.toFixed(1)}s）· 按 J 反打！`;
    progress = st.counterWindow / 2.4;
  } else if (windowActive) {
    mode = 'window';
    statusText = '掌风到身前了 —— 按 J 拆招！';
    progress = 1;
  } else if (st.phase === 'windup') {
    progress = Math.min(1, st.phaseT / st.phaseDur);
    if (st.aimLocked) {
      mode = 'aimlock';
      const remain = st.phaseDur - st.phaseT;
      statusText = remain <= def.windupParryLead ? '金光一闪——近身按 J 迎拆，或准备躲开！' : '方向已锁定——盯准掌风落点';
    } else {
      mode = 'windup';
      statusText = '他蓄气聚酒势——看起手，掌风马上要出';
    }
  } else if (st.projectiles.length > 0) {
    mode = 'windup';
    const ratio = Number.isFinite(nearestProjD) ? Math.max(0, Math.min(1, 1 - (nearestProjD - def.parryFar) / 8)) : 0;
    statusText = `掌风逼近中（${Number.isFinite(nearestProjD) ? nearestProjD.toFixed(1) : '—'}m）· 近了按 J`;
    progress = ratio;
  } else if (dActor <= 2.75) {
    mode = 'cool';
    statusText = `近身可拆劲（${st.hits}/${st.need}）· 也等他出招打完美拆解`;
    progress = st.hits / st.need;
  } else {
    mode = 'cool';
    statusText = `${def.shortHint}`;
    progress = 0;
  }

  return {
    round: r,
    roundLabel: r === 1 ? '第一招' : r === 2 ? '第二招' : '第三招',
    name: def.name,
    hint: def.shortHint,
    statusText,
    mode,
    progress,
    windowActive,
    counterActive: st.counterWindow > 0,
    hits: st.hits,
    need: st.need,
  };
}
