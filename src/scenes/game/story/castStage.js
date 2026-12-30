import { publicUrl } from '../../../lib/publicUrl';
import { VILLAGE, BEAN_WOMAN } from '../maps/bujian/layout';
import { getMapId, loadedMap } from '../maps/registry';
import { peekPlayerState } from '../stores/gameSession';
import { world } from '../stores/combatStore';
import { story } from './storyStore';
import { isStoryPointMap, storyPointForRole } from './storyPointCast';
import { hasSu7 } from './ride';

/**
 * 剧情人物在场与同行跟随层（纯逻辑，不依赖 Three/React，可在 vitest 直接驱动）。
 *
 * 两条铁律：
 * 1. 剧情点站位（用户最新拍板，已取消同行跟随）：晚宁、青芜不再跟着玩家走，直接站在当前「下一个未完成剧情点」旁
 *    （黄山步道 / 乱石坡 / 听风台 / 请山台 + yudao 同行段由 storyPointCast.js 纯逻辑决定）；
 *    先完成一个剧情，立绘才推进到下一个剧情点；本图该角色剧情全完成后隐去不在路上残留；
 *    全图只渲染 chapterView().wanPose / qingPose 唯一出口，结构上保证同图绝不出现重复立绘。
 * 2. 有头像必有人在场：每场对话（以 story.queue 引用为令牌——翻句只 shift 引用不变，after 连播/选项分支换新引用）开演时，
 *    从「当前句 + queue 剩余句」精确取本场露头像的说话人（collect 已按 when 过滤）：
 *    - 保持原位的角色（不见村仙使、谢孤鸿 xiePose、已在近处的晚宁/青芜/周伯）作舞台锚点，镜头对准他们；
 *    - 其余说话人按舞台扇形排在镜头前景左右两翼（不挡中央主体、不与人重叠、经 resolvePlayerObstacles 校正站硬地）；
 *    - 对话结束：同行角色回到 follow；非同行被请来的角色以步行速度自然走回原位（不瞬移消失）。
 */

const WAN = publicUrl('/portraits/wanning/wanning-stand.png');
const QING = publicUrl('/portraits/qingwu/qingwu-stand.png');
const ELDER = publicUrl('/portraits/villager/elder-stand.png');
const GUEST_VILLAGER = publicUrl('/portraits/yardwoman/yardwoman-stand.png');

const VILLAGE_SHOW_BEATS = new Set(['hearth', 'rite', 'envoy', 'village', 'ask']);

const ROLE_KEYS = ['wanning', 'qingwu', 'elder'];
const ROLE_URL = { wanning: WAN, qingwu: QING, elder: ELDER };
const ROLE_HOME = { wanning: () => VILLAGE.wan, qingwu: () => VILLAGE.qing, elder: () => VILLAGE.elder };

const SPEAKER_ID_KEYS = new Set(['wanning', 'qingwu', 'elder', 'villager', 'envoy', 'xie']);
const NAME_TO_KEY = { 晚宁: 'wanning', 青芜: 'qingwu', 老村长: 'elder', 仙使: 'envoy', 谢孤鸿: 'xie', 门里的人: 'villager' };

let chapterGetter = null;
let baseViewGetter = null;
/** 由 chapter1 注入依赖，避免循环 import 顶层求值。 */
export function bindCastStageDeps({ getChapter, getBaseView }) {
  chapterGetter = getChapter;
  baseViewGetter = getBaseView;
}

function getChapter() {
  return chapterGetter ? chapterGetter() : null;
}

const state = {
  mapId: '',
  lastPlayerX: null,
  lastPlayerZ: null,
  moveX: 0,
  moveZ: 1,
  queueToken: null,
  inDialogue: false,
  roles: {},
  guest: { visible: false, x: 0, z: 0, mode: '', returnTo: null, returnTime: 0 },
};

function freshRole(key) {
  const h = ROLE_HOME[key]();
  return { x: h.x, z: h.z, mode: 'base', visible: key === 'elder', returnHome: null, returnMode: '' };
}

export function resetCastStage() {
  state.mapId = '';
  state.lastPlayerX = null;
  state.lastPlayerZ = null;
  state.moveX = 0; state.moveZ = 1;
  state.queueToken = null;
  state.inDialogue = false;
  state.roles = { wanning: freshRole('wanning'), qingwu: freshRole('qingwu'), elder: freshRole('elder') };
  state.roles.envoy = { x: 0, z: 0, staged: false };
  state.guest = { visible: false, x: 0, z: 0, mode: '', returnTo: null, returnTime: 0 };
}
resetCastStage();

function playerXZ() {
  const s = peekPlayerState();
  if (s?.pos) return { x: s.pos.x, z: s.pos.z, s };
  return { x: world.x, z: world.z, s: null };
}

function resolveWalk(x, z, maxPush = 0.6) {
  const map = loadedMap();
  if (!map?.resolvePlayerObstacles) return { x, z, ok: true };
  const r = map.resolvePlayerObstacles(x, z);
  const push = Math.hypot(r.x - x, r.z - z);
  return { x: r.x, z: r.z, ok: push <= maxPush };
}

const CAST_POSE_FIELDS = Object.freeze([Object.freeze(['wanning', 'wanPose']), Object.freeze(['qingwu', 'qingPose'])]);
const _pointWalkCache = new Map();
let _pointWalkMapRef = null;

function storyPointPose(key, mapId) {
  const sp = storyPointForRole(key, mapId, getChapter());
  if (!sp) return null;
  // 剧情点位置只取决于地图、角色目标点 (x,z) 与车位状态：旗标未变时不再重复做全图碰撞推挤
  const mapObj = loadedMap();
  if (mapObj !== _pointWalkMapRef) { _pointWalkCache.clear(); _pointWalkMapRef = mapObj; }
  const wk = `${mapId}|${key}|${sp.key}|${sp.x}|${sp.z}|${hasSu7() ? 1 : 0}`;
  let w = _pointWalkCache.get(wk);
  if (!w) {
    const rw = resolveWalk(sp.x, sp.z, 1.2);
    w = { x: rw.x, z: rw.z };
    if (_pointWalkCache.size > 256) _pointWalkCache.clear();
    _pointWalkCache.set(wk, w);
  }
  return { key: sp.key, x: w.x, z: w.z };
}

function syncRoleToPoint(key, mapId) {
  const r = state.roles[key];
  const sp = storyPointPose(key, mapId);
  r.mode = 'point';
  r.returnHome = null;
  r.returnMode = '';
  r.returnTime = 0;
  if (sp) { r.x = sp.x; r.z = sp.z; r.visible = true; }
  else { r.visible = false; }
}

function isPointCastOnMap(who, mapId) {
  if (who !== 'wanning' && who !== 'qingwu') return false;
  return isStoryPointMap(mapId, getChapter());
}

function isManagedOnMap(who, mapId) {
  if (who === 'elder') return mapId === 'bujian';
  if (who === 'wanning' || who === 'qingwu') {
    if (mapId === 'bujian' || isPointCastOnMap(who, mapId)) return true;
    return false;
  }
  return false;
}

function baseVisibleOnMap(key, mapId, ch) {
  if (key === 'elder') return mapId === 'bujian';
  if (mapId === 'bujian') return VILLAGE_SHOW_BEATS.has(ch?.beat || '');
  return isPointCastOnMap(key, mapId);
}

function pickFreeSlot(px, pz, candidates, occupied, maxDist = 8.2) {
  for (const c of candidates) {
    const w = resolveWalk(c.x, c.z, 0.45);
    if (Math.hypot(w.x - px, w.z - pz) > maxDist) continue;
    let clash = false;
    for (const o of occupied) {
      if (Math.hypot(w.x - o.x, w.z - o.z) < (o.r || 1.6)) { clash = true; break; }
    }
    if (!clash) return { x: w.x, z: w.z };
  }
  for (let ring = 0; ring < 4; ring++) {
    const rad = 3.2 + ring * 1.2;
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      const w = resolveWalk(px + Math.sin(ang) * rad, pz + Math.cos(ang) * rad, 0.6);
      if (Math.hypot(w.x - px, w.z - pz) > maxDist) continue;
      let clash = false;
      for (const o of occupied) if (Math.hypot(w.x - o.x, w.z - o.z) < (o.r || 1.35)) { clash = true; break; }
      if (!clash) return { x: w.x, z: w.z };
    }
  }
  const w = resolveWalk(px + 2.5, pz + 2.5, 2.0);
  return { x: w.x, z: w.z };
}

function dialogueSpeakers() {
  const out = [];
  const pushKey = (k) => { if (k && SPEAKER_ID_KEYS.has(k) && !out.includes(k)) out.push(k); };
  if (story.portrait && story.speaker) pushKey(NAME_TO_KEY[story.speaker] || story.speaker);
  for (const b of story.queue || []) {
    if (b?.portrait) pushKey(b.id || NAME_TO_KEY[b.name] || '');
  }
  return out;
}

function queueTokenOf() {
  if (!story.talkId) return null;
  return story.scriptId ? story.queue : `open:${story.talkId}`;
}

function syncMapTransition(mapId, px, pz) {
  state.mapId = mapId;
  state.lastPlayerX = px;
  state.lastPlayerZ = pz;
  state.queueToken = null;
  state.inDialogue = false;
  for (const key of ROLE_KEYS) {
    const r = state.roles[key];
    const h = ROLE_HOME[key]();
    r.returnHome = null; r.returnMode = '';
    if (key === 'elder') {
      r.x = h.x; r.z = h.z; r.mode = 'base'; r.visible = mapId === 'bujian';
    } else if (isPointCastOnMap(key, mapId)) {
      syncRoleToPoint(key, mapId);
    } else {
      r.x = h.x; r.z = h.z; r.mode = 'base';
      r.visible = isManagedOnMap(key, mapId) && baseVisibleOnMap(key, mapId, getChapter());
    }
  }
  state.roles.envoy.staged = false;
  state.guest.visible = false; state.guest.mode = '';
}

function stageDialogue(baseView) {
  const mapId = state.mapId;
  const { x: px, z: pz, s } = playerXZ();
  const hasKey = (k) => dialogueSpeakers().includes(k);

  // 复位上一场临时 stage/hold 模式
  for (const key of ROLE_KEYS) {
    const r = state.roles[key];
    if (r.mode === 'stage' || r.mode === 'hold' || r.mode === 'stay') {
      if (isPointCastOnMap(key, mapId)) { syncRoleToPoint(key, mapId); }
      else {
        const h = ROLE_HOME[key]();
        r.mode = 'base'; r.x = h.x; r.z = h.z; r.returnHome = null; r.returnMode = '';
      }
    } else if (isPointCastOnMap(key, mapId) && r.mode !== 'stage') {
      syncRoleToPoint(key, mapId);
    }
  }

  const anchors = [];
  const movable = [];
  const occupied = [];
  state.roles.envoy.staged = false;

  // 仙使：不见村锁原位（FX 锚点与测试依赖），请山台在说话段落显影立绘
  if (hasKey('envoy')) {
    if (mapId === 'bujian' && baseView?.envoy) {
      anchors.push({ x: VILLAGE.envoy.x, z: VILLAGE.envoy.z, r: 1.7 });
    } else if (mapId === 'ch4-qingshan') {
      state.roles.envoy.staged = true;
    }
  }

  // 谢孤鸿：bujian 位置由 XieKnock 驱动，不动坐标，只作舞台锚点供镜头对准
  if (hasKey('xie') && mapId === 'bujian' && baseView?.xiePose) {
    anchors.push({ x: baseView.xiePose.x, z: baseView.xiePose.z, r: 1.7 });
  }

  // 老村长
  if (hasKey('elder') && mapId === 'bujian') {
    const home = VILLAGE.elder;
    if (Math.hypot(home.x - px, home.z - pz) <= 9.5) {
      state.roles.elder.mode = 'base';
      state.roles.elder.x = home.x; state.roles.elder.z = home.z;
      state.roles.elder.visible = true;
      anchors.push({ x: home.x, z: home.z, r: 1.4 });
    } else {
      movable.push('elder');
      state.roles.elder.returnHome = { x: home.x, z: home.z };
      state.roles.elder.returnMode = '';
    }
  }

  // 晚宁、青芜
  for (const key of ['wanning', 'qingwu']) {
    if (!hasKey(key)) continue;
    const r = state.roles[key];
    if (isPointCastOnMap(key, mapId)) {
      r.returnMode = 'point';
      r.returnHome = null;
      movable.push(key);
    } else if (mapId === 'bujian') {
      const home = ROLE_HOME[key]();
      const curDist = Math.hypot(r.x - px, r.z - pz);
      if (r.mode === 'base') { r.x = home.x; r.z = home.z; }
      if (curDist <= 6.0 || (r.mode === 'base' && Math.hypot(home.x - px, home.z - pz) <= 6.0)) {
        // 已在身边不挪动（保留当前可见位置）
        if (r.mode !== 'return') { r.mode = 'base'; r.x = home.x; r.z = home.z; }
        else { r.mode = 'stay'; r.returnHome = { x: home.x, z: home.z }; }
        r.visible = true;
        anchors.push({ x: r.x, z: r.z, r: 1.5 });
      } else {
        r.returnHome = { x: home.x, z: home.z };
        r.returnMode = '';
        movable.push(key);
      }
    }
  }

  // 门里的人（村民）代表立绘：周围没有近处村民立绘时才在前景放一位村民妇人立绘
  state.guest.visible = false;
  if (hasKey('villager') && mapId === 'bujian') {
    const fixedFolk = [
      { x: -9.0, z: -1.3 }, { x: -7.6, z: -1.1 }, { x: BEAN_WOMAN.x, z: BEAN_WOMAN.z },
      { x: 9.2, z: 4.9 }, { x: 2.2, z: 15.2 },
    ];
    let nearest = null, minD = Infinity;
    for (const f of fixedFolk) {
      const d = Math.hypot(f.x - px, f.z - pz);
      if (d < minD) { minD = d; nearest = f; }
    }
    if (nearest && minD <= 10.5) {
      anchors.push({ x: nearest.x, z: nearest.z, r: 1.4 });
    } else {
      state.guest.visible = true;
      state.guest.mode = 'stage';
      state.guest.returnTo = nearest ? { x: nearest.x, z: nearest.z } : { x: VILLAGE.elder.x, z: VILLAGE.elder.z };
      state.guest.returnTime = 0;
    }
  }

  // 第三人称相机始终以玩家为中心：若正对锚点会把锚点挡在小武身体后，因此用侧向过肩镜头（横向夹角 17°~30° 错开玩家轮廓）
  let focusYaw = s?.camYaw ?? 0;
  if (anchors.length) {
    const ax = anchors.reduce((sum, a) => sum + a.x, 0) / anchors.length;
    const az = anchors.reduce((sum, a) => sum + a.z, 0) / anchors.length;
    let ux = ax - px, uz = az - pz;
    const ul = Math.hypot(ux, uz) || 1;
    ux /= ul; uz /= ul;
    const curBackX = Math.sin(s?.camYaw ?? 0), curBackZ = Math.cos(s?.camYaw ?? 0);
    // 两个法向里选离当前相机方位更近的一侧，避免镜头甩到 180° 背后
    let nx = -uz, nz = ux;
    if (nx * curBackX + nz * curBackZ < 0) { nx = -nx; nz = -nz; }
    const bx = nx * 0.88 - ux * 0.47, bz = nz * 0.88 - uz * 0.47;
    focusYaw = Math.atan2(bx, bz);
    if (s) {
      s.camYaw = focusYaw;
      s.camPitch = 0.1;
      s.camDist = 4.8;
    }
  } else if (s) {
    s.camPitch = 0.1;
    s.camDist = 4.8;
  }
  const fx = -Math.sin(focusYaw), fz = -Math.cos(focusYaw);
  const rx = Math.cos(focusYaw), rz = -Math.sin(focusYaw);
  for (const a of anchors) occupied.push({ x: a.x, z: a.z, r: a.r });

  if (state.roles.envoy.staged) {
    const spot = pickFreeSlot(px, pz, [
      { x: px + fx * 4.8 + rx * 2.9, z: pz + fz * 4.8 + rz * 2.9 },
      { x: px + fx * 4.8 - rx * 2.9, z: pz + fz * 4.8 - rz * 2.9 },
      { x: px + fx * 5.4 + rx * 3.4, z: pz + fz * 5.4 + rz * 3.4 },
      { x: px + fx * 5.4 - rx * 3.4, z: pz + fz * 5.4 - rz * 3.4 },
    ], occupied, 9.5);
    state.roles.envoy.x = spot.x; state.roles.envoy.z = spot.z;
    occupied.push({ x: spot.x, z: spot.z, r: 1.7 });
  }

  const TEMPLATES = [
    [4.3, -2.7], [4.3, 2.7], [4.6, -4.5], [4.6, 4.5],
    [5.2, -3.0], [5.2, 3.0], [5.5, -4.8], [5.5, 4.8], [4.0, -2.6], [4.0, 2.6],
  ];
  for (const key of movable) {
    const r = state.roles[key];
    const cands = TEMPLATES.map(([d, side]) => ({ x: px + fx * d + rx * side, z: pz + fz * d + rz * side }));
    const spot = pickFreeSlot(px, pz, cands, occupied, 8.2);
    r.x = spot.x; r.z = spot.z; r.mode = 'stage'; r.visible = true;
    occupied.push({ x: spot.x, z: spot.z, r: 1.6 });
  }
  if (state.guest.visible) {
    const cands = TEMPLATES.map(([d, side]) => ({ x: px + fx * d + rx * side, z: pz + fz * d + rz * side }));
    const spot = pickFreeSlot(px, pz, cands, occupied, 8.2);
    state.guest.x = spot.x; state.guest.z = spot.z;
    occupied.push({ x: spot.x, z: spot.z, r: 1.5 });
  }

  // 点站位伙伴本场没台词时留在各自剧情点原位，不贴到玩家身后、不跟随
  for (const key of ['wanning', 'qingwu']) {
    if (isPointCastOnMap(key, mapId) && state.roles[key].mode !== 'stage') {
      syncRoleToPoint(key, mapId);
    }
  }
}

function endDialogueStage() {
  const mapId = state.mapId;
  const ch = getChapter();
  for (const key of ROLE_KEYS) {
    const r = state.roles[key];
    if (r.mode === 'stage' || r.mode === 'hold' || r.mode === 'stay' || (isPointCastOnMap(key, mapId) && r.mode === 'point')) {
      if (isPointCastOnMap(key, mapId)) {
        syncRoleToPoint(key, mapId);
      } else if (mapId === 'bujian' && (r.returnHome || ROLE_HOME[key])) {
        // 不见村驻留角色：若人在原位附近直接归 base，否则平滑走回
        const h = ROLE_HOME[key]();
        if (Math.hypot(r.x - h.x, r.z - h.z) < 0.6) { r.mode = 'base'; r.x = h.x; r.z = h.z; r.visible = baseVisibleOnMap(key, mapId, ch); }
        else { r.mode = 'return'; r.visible = true; r.returnTime = 0; r.stuckTime = 0; }
      } else {
        const h = ROLE_HOME[key]();
        r.mode = 'base'; r.x = h.x; r.z = h.z; r.visible = baseVisibleOnMap(key, mapId, ch);
      }
    }
    r.returnHome = null; r.returnMode = '';
  }
  state.roles.envoy.staged = false;
  if (state.guest.visible && state.guest.mode === 'stage') {
    state.guest.mode = 'return';
    state.guest.returnTime = 0;
  }
  state.inDialogue = false;
}

function ensureStage(baseView, pxArg, pzArg) {
  const ch = getChapter();
  const mapId = getMapId() || ch?.where || '';
  const pos = pxArg != null && pzArg != null ? { x: pxArg, z: pzArg } : playerXZ();
  const { x: px, z: pz } = pos;
  if (state.mapId !== mapId || state.lastPlayerX === null) syncMapTransition(mapId, px, pz);
  const token = queueTokenOf();
  if (story.talkId) {
    if (!state.inDialogue || state.queueToken !== token) {
      stageDialogue(baseView || (baseViewGetter ? baseViewGetter() : {}));
      state.inDialogue = true;
      state.queueToken = token;
    }
  } else if (state.inDialogue) {
    endDialogueStage();
    state.queueToken = null;
  }
}

/** chapterView 包装调用：用 castStage 实时状态覆盖晚宁/青芜/老村长/请山仙使立绘位置。 */
export function applyCastStageToView(base) {
  const ch = getChapter();
  if (!ch) return base;
  const mapId = ch.where || getMapId();
  const { x: px, z: pz } = playerXZ();
  if (state.mapId !== mapId || state.lastPlayerX === null) syncMapTransition(mapId, px, pz);
  ensureStage(base, px, pz);

  const out = { ...base };
  for (const [key, field] of CAST_POSE_FIELDS) {
    const r = state.roles[key];
    if (isPointCastOnMap(key, mapId) && r.mode === 'point') {
      // 点站位：直接实时取「下一个未完成剧情点」坐标，完成剧情瞬间推进或隐去，绝不读残留跟随位
      const sp = storyPointPose(key, mapId);
      out[field] = sp ? { key: sp.key, url: ROLE_URL[key], x: sp.x, z: sp.z, yaw: 0 } : null;
    } else if (isManagedOnMap(key, mapId)) {
      const visible = r.mode === 'base' ? baseVisibleOnMap(key, mapId, ch) : r.visible;
      const prev = base[field];
      out[field] = visible ? { key: prev?.key || key, url: ROLE_URL[key], x: r.x, z: r.z, yaw: 0 } : null;
    }
  }
  // 双人同点站位偶发障碍推挤过近时，给青芜再让开一步，防立绘叠在一起
  if (isPointCastOnMap('qingwu', mapId) && state.roles.qingwu.mode === 'point' && out.wanPose && out.qingPose) {
    if (Math.hypot(out.wanPose.x - out.qingPose.x, out.wanPose.z - out.qingPose.z) < 1.15) {
      const w = resolveWalk(out.wanPose.x, out.wanPose.z + 1.8, 1.0);
      out.qingPose = { ...out.qingPose, x: w.x, z: w.z };
    }
  }
  out.elderPose = mapId === 'bujian' && state.roles.elder.visible
    ? { x: state.roles.elder.x, z: state.roles.elder.z, url: ELDER }
    : null;
  if (mapId === 'ch4-qingshan' && state.roles.envoy.staged) {
    out.envoy = true;
    out.envoyPose = { x: state.roles.envoy.x, z: state.roles.envoy.z };
  }
  return out;
}

export function getGuestCastStand() {
  return state.guest.visible ? { x: state.guest.x, z: state.guest.z, url: GUEST_VILLAGER } : null;
}

/** 每帧驱动（仅由 Hotspots 中唯一的 CastStageDriver 调用一次）。 */
export function tickCastStage(rawDt) {
  const dt = Math.min(Math.max(rawDt || 0.016, 0.001), 0.15);
  const ch = getChapter();
  if (!ch) return;
  const mapId = getMapId() || ch.where || '';
  const { x: px, z: pz } = playerXZ();
  if (state.mapId !== mapId || state.lastPlayerX === null) syncMapTransition(mapId, px, pz);
  ensureStage();

  let pvx = 0, pvz = 0, pSpeed = 0;
  if (state.lastPlayerX !== null) {
    const dx = px - state.lastPlayerX, dz = pz - state.lastPlayerZ;
    const d = Math.hypot(dx, dz);
    if (d > 0.015) { pSpeed = d / dt; pvx = dx / d; pvz = dz / d; }
  }
  state.lastPlayerX = px; state.lastPlayerZ = pz;
  if (pSpeed > 0.3) { state.moveX = pvx; state.moveZ = pvz; }
  const dirX = state.moveX, dirZ = state.moveZ;

  for (const key of ROLE_KEYS) {
    const r = state.roles[key];
    if (!isManagedOnMap(key, mapId) && r.mode !== 'return') continue;

    if (r.mode === 'point' && !story.talkId) {
      if (isPointCastOnMap(key, mapId)) syncRoleToPoint(key, mapId);
    } else if (r.mode === 'return') {
      const home = ROLE_HOME[key]();
      const dx = home.x - r.x, dz = home.z - r.z;
      const dist = Math.hypot(dx, dz);
      r.returnTime = (r.returnTime || 0) + dt;
      if (dist <= 0.4) {
        r.x = home.x; r.z = home.z; r.mode = 'base'; r.returnTime = 0; r.stuckTime = 0;
        r.visible = baseVisibleOnMap(key, mapId, ch);
      } else if (r.returnTime > 5 || (r.stuckTime || 0) > 0.6) {
        // 村内房屋/竹栅挡路走不回原位时：在当前无碰撞安全点安稳站住（不贴墙抖动、不瞬移消失，热点跟随她）
        r.mode = 'base-free'; r.returnTime = 0; r.stuckTime = 0; r.visible = true;
      } else {
        const step = Math.min(dist, 4.2 * dt);
        const ox = r.x, oz = r.z;
        const w = resolveWalk(r.x + (dx / dist) * step, r.z + (dz / dist) * step, 1.2);
        r.x = w.x; r.z = w.z;
        if (Math.hypot(r.x - ox, r.z - oz) < 0.02) r.stuckTime = (r.stuckTime || 0) + dt;
        else r.stuckTime = 0;
      }
    } else if (r.mode === 'base' && mapId === 'bujian' && key !== 'elder') {
      const home = ROLE_HOME[key]();
      r.x = home.x; r.z = home.z;
      if (!story.talkId) r.visible = baseVisibleOnMap(key, mapId, ch);
    }
  }

  const g = state.guest;
  if (g.visible && g.mode === 'return') {
    g.returnTime += dt;
    if (g.returnTime > 5) { g.visible = false; g.mode = ''; }
    else if (g.returnTo) {
      const dx = g.returnTo.x - g.x, dz = g.returnTo.z - g.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.8) { g.visible = false; g.mode = ''; }
      else {
        const step = Math.min(dist, 4.5 * dt);
        const w = resolveWalk(g.x + (dx / dist) * step, g.z + (dz / dist) * step, 1.2);
        g.x = w.x; g.z = w.z;
      }
    }
  }
}
