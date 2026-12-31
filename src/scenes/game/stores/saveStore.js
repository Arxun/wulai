import { terrainHeight } from '../maps/ground';
import { DEFAULT_MAP_ID, MAPS, enterMap, getMapId } from '../maps/registry';
import { MATS, RELIC_ORDER, applyMats, applyRelics, matSnapshot, relicSnapshot } from '../story/relics';
import { hasSu7, setSu7Owned } from '../story/ride';
import { applyChapter, chapter, snapshotChapter } from '../story/chapter1';
import { closeTalkForce, setDialogueInputGuard } from '../story/storyStore';
import { abortCutscene } from '../story/cutsceneStore';
import { forceStopFlightOverlay } from '../story/escortFlightOverlayStore';
import { isStoryPresentationBusy } from '../story/storyBusy';
import { syncProgressAccessories, clearPendingAccessoryToast } from '../story/accessoryRewards';
import { syncCarFromPlayer, vehicle, placeSu7At, isSu7AllowedMap } from '../vehicles/runtime';
import { resetMoves } from '../../../lib/animation/combatMoves';
import { suppressSkillLearnToasts } from '../ui/skillLearnToastStore';
import { drift } from './driftStore';
import { peekPlayerState } from './gameSession';
import {
  ACCESSORIES,
  ACCESSORY_ORDER,
  ARMORS,
  ARMOR_ORDER,
  BUFF_ITEMS,
  BUFF_ORDER,
  LEVEL_MAX,
  PERMANENT_ITEMS,
  PERMANENT_ORDER,
  POTION_ORDER,
  POTIONS,
  WEAPON_ORDER,
  WEAPONS,
  combat,
  statsAt,
  world,
  clearPlayerDebuffs,
} from './combatStore';

/** 浏览器本地存档。10 页，每页 10 格，后写的覆盖同一格。 */
export const SAVE_KEY = 'wulai.save.v1';
export const SAVE_PAGE_SIZE = 10;
export const SAVE_PAGES = 10;
export const SAVE_SLOTS = SAVE_PAGE_SIZE * SAVE_PAGES;
const SKILL_IDS = ['attack', 'skill', 'whirl', 'wulai'];

function browserStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function emptyBook() {
  return { version: 1, slots: Array.from({ length: SAVE_SLOTS }, () => null) };
}

function num(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/** 丢掉坏档，只留认得的装备、药和技能 */
export function normalizeSlot(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const level = clamp(Math.round(num(raw.level, 1)), 1, LEVEL_MAX);
  const stats = statsAt(level);
  const owned = {};
  const srcOwned = raw.owned && typeof raw.owned === 'object' ? raw.owned : {};
  for (const id of Object.keys(WEAPONS)) {
    if (Object.hasOwn(WEAPONS, id) && srcOwned[id]) owned[id] = true;
  }
  if (!Object.keys(owned).length) owned.wood = true;
  let weapon = typeof raw.weapon === 'string' ? raw.weapon : 'wood';
  if (weapon && !owned[weapon]) weapon = Object.keys(owned)[0];
  const pots = {};
  const srcPots = raw.pots && typeof raw.pots === 'object' ? raw.pots : {};
  for (const id of POTION_ORDER) pots[id] = clamp(Math.round(num(srcPots[id], 0)), 0, 99);
  let quickPot = POTIONS[raw.quickPot] ? raw.quickPot : 'hp';
  if (!pots[quickPot]) quickPot = POTION_ORDER.find((id) => pots[id] > 0) || 'hp';
  // 永久成长药：属性加成上限固定为各项封顶总和；背包计数 0..该药 cap。
  const srcPermanent = raw.permanent && typeof raw.permanent === 'object' ? raw.permanent : {};
  const permCapBonus = (id) => (PERMANENT_ITEMS[id]?.cap || 0) * (PERMANENT_ITEMS[id]?.amount || 0);
  const permanent = {
    maxHp: clamp(Math.round(num(srcPermanent.maxHp, 0)), 0, permCapBonus('bodyDew')),
    maxMp: clamp(Math.round(num(srcPermanent.maxMp, 0)), 0, permCapBonus('spiritDew')),
    atk: clamp(Math.round(num(srcPermanent.atk, 0)), 0, permCapBonus('edgeSand')),
    def: clamp(Math.round(num(srcPermanent.def, 0)), 0, permCapBonus('guardPowder')),
  };
  const srcPermanentPots = raw.permanentPots && typeof raw.permanentPots === 'object' ? raw.permanentPots : {};
  const permanentPots = {};
  for (const id of PERMANENT_ORDER) {
    permanentPots[id] = clamp(Math.round(num(srcPermanentPots[id], 0)), 0, PERMANENT_ITEMS[id].cap);
  }
  // 衣甲/配饰：旧档没有这两栏时默认只有初始布衣、无配饰。
  const ownedArmor = {};
  const srcOwnedArmor = raw.ownedArmor && typeof raw.ownedArmor === 'object' ? raw.ownedArmor : {};
  for (const id of ARMOR_ORDER) if (srcOwnedArmor[id]) ownedArmor[id] = true;
  if (!Object.keys(ownedArmor).length) ownedArmor.cloth = true;
  let armor = typeof raw.armor === 'string' ? raw.armor : 'cloth';
  if (armor && !ownedArmor[armor]) armor = Object.keys(ownedArmor)[0] || '';
  const ownedAccessory = {};
  const srcOwnedAccessory = raw.ownedAccessory && typeof raw.ownedAccessory === 'object' ? raw.ownedAccessory : {};
  for (const id of ACCESSORY_ORDER) if (srcOwnedAccessory[id]) ownedAccessory[id] = true;
  let accessory = typeof raw.accessory === 'string' ? raw.accessory : '';
  if (accessory && !ownedAccessory[accessory]) accessory = '';
  const buffPots = {};
  const srcBuffPots = raw.buffPots && typeof raw.buffPots === 'object' ? raw.buffPots : {};
  for (const id of BUFF_ORDER) buffPots[id] = clamp(Math.round(num(srcBuffPots[id], 0)), 0, 99);
  const armorMeta = ARMORS[armor] || null;
  const accessoryMeta = ACCESSORIES[accessory] || null;
  const maxHpWithGear = stats.maxHp + permanent.maxHp + (armorMeta?.maxHp || 0) + (accessoryMeta?.maxHp || 0);
  const maxMpWithGear = stats.maxMp + permanent.maxMp + (armorMeta?.maxMp || 0) + (accessoryMeta?.maxMp || 0);
  const skills = [];
  const srcSkills = Array.isArray(raw.skills) ? raw.skills : SKILL_IDS;
  for (const id of srcSkills) {
    if (SKILL_IDS.includes(id) && !skills.includes(id)) skills.push(id);
  }
  if (!skills.length) skills.push(...SKILL_IDS);
  const x = clamp(num(raw.x, 0), -400, 400);
  const z = clamp(num(raw.z, 0), -400, 400);
  const map = MAPS[raw.map] ? raw.map : DEFAULT_MAP_ID;
  const relics = {};
  const srcRelics = raw.relics && typeof raw.relics === 'object' ? raw.relics : {};
  for (const id of RELIC_ORDER) {
    if (!srcRelics[id]) continue;
    relics[id] = id === 'mistPack' ? Math.max(1, Math.round(num(srcRelics[id], 1))) : 1;
  }
  const mats = {};
  const srcMats = raw.mats && typeof raw.mats === 'object' ? raw.mats : {};
  for (const id of Object.keys(MATS)) {
    const n = Math.round(num(srcMats[id], 0));
    const cap = MATS[id]?.cap || 0;
    if (n > 0) mats[id] = cap > 0 ? Math.min(cap, n) : n;
  }
  return {
    savedAt: num(raw.savedAt, Date.now()),
    map,
    place: MAPS[map].label,
    level,
    xp: Math.max(0, Math.round(num(raw.xp, 0))),
    hp: clamp(num(raw.hp, maxHpWithGear), 1, maxHpWithGear),
    mp: clamp(num(raw.mp, maxMpWithGear), 0, maxMpWithGear),
    weapon,
    owned,
    armor,
    ownedArmor,
    accessory,
    ownedAccessory,
    buffPots,
    pots,
    quickPot,
    permanent,
    permanentPots,
    relics,
    mats,
    chapter: raw.chapter && typeof raw.chapter === 'object' ? raw.chapter : null,
    skills,
    x,
    /** 高度只是参考：换图读档时按目标图的地形重算 */
    y: num(raw.y, 0),
    z,
    yaw: num(raw.yaw, Math.PI),
    camYaw: num(raw.camYaw, Math.PI),
    camPitch: clamp(num(raw.camPitch, 0.3), -0.25, 1.15),
    camDist: clamp(num(raw.camDist, 5.2), 2.8, 9),
    su7: !!raw.su7,
    inCar: !!raw.inCar && !!raw.su7,
    // 车位快照（停在某地的车位置随档入存；旧档无此字段时 null，保持地图默认车位）
    carX: Number.isFinite(raw.carX) && Number.isFinite(raw.carZ) ? clamp(Number(raw.carX), -400, 400) : null,
    carZ: Number.isFinite(raw.carX) && Number.isFinite(raw.carZ) ? clamp(Number(raw.carZ), -400, 400) : null,
    carYaw: Number.isFinite(raw.carX) && Number.isFinite(raw.carZ) ? num(raw.carYaw, 0) : null,
    nitro: clamp(Math.round(num(raw.nitro, 0)), 0, 3),
    nitroDist: Math.max(0, num(raw.nitroDist, 0)),
  };
}

// 缓存键：storage 对象（WeakMap 隔离测试 mock）+ 存储内原始字符串 raw；raw 未变跳过 JSON.parse 与 100 次 normalizeSlot
const _bookCache = new WeakMap();

function wrapCachedSlots(slotsArr) {
  // 每次返回新的外层 slots 数组，保证 saveToSlot 的 book.slots[index] = slot 不会改坏缓存数组本身
  return { version: 1, slots: slotsArr.slice() };
}

export function readBook(storage = browserStorage()) {
  if (!storage) return emptyBook();
  try {
    const raw = storage.getItem(SAVE_KEY) || 'null';
    const hit = _bookCache.get(storage);
    if (hit && hit.raw === raw) return wrapCachedSlots(hit.slots);
    const data = JSON.parse(raw);
    const book = emptyBook();
    if (data && data.version === 1 && Array.isArray(data.slots)) {
      for (let i = 0; i < SAVE_SLOTS; i++) book.slots[i] = normalizeSlot(data.slots[i]);
    }
    _bookCache.set(storage, { raw, slots: book.slots.slice() });
    return wrapCachedSlots(book.slots);
  } catch {
    return emptyBook();
  }
}

function writeBook(book, storage) {
  const raw = JSON.stringify(book);
  // 先写本地存储：只有 setItem 真正成功（未抛 quota 错误）才更新缓存，绝不缓存假档
  storage.setItem(SAVE_KEY, raw);
  try { _bookCache.set(storage, { raw, slots: book.slots.slice() }); } catch { /* 忽略非对象缓存键 */ }
}

/** 画面上这个人。菜单暂停后帧循环不再跑，模块里那份记录也可能已经被清掉 */
function livePlayer() {
  if (world.player?.pos) return world.player;
  const peeked = peekPlayerState();
  return peeked?.pos ? peeked : null;
}

/** 把当前人物收成一档。人还没进场景时返回 null */
export function captureSave() {
  const s = livePlayer();
  if (!s) return null;
  const stats = statsAt(combat.level);
  return normalizeSlot({
    savedAt: Date.now(),
    level: combat.level,
    xp: combat.xp,
    hp: combat.dead ? 1 : combat.hp,
    mp: combat.mp,
    weapon: combat.weapon,
    owned: combat.owned,
    armor: combat.armor,
    ownedArmor: combat.ownedArmor,
    accessory: combat.accessory,
    ownedAccessory: combat.ownedAccessory,
    buffPots: combat.buffPots,
    pots: combat.pots,
    quickPot: combat.quickPot,
    permanent: combat.permanent,
    permanentPots: combat.permanentPots,
    skills: combat.skills,
    x: s.pos.x,
    y: s.pos.y,
    z: s.pos.z,
    yaw: s.yaw,
    camYaw: s.camYaw,
    camPitch: s.camPitch,
    camDist: s.camDist,
    map: getMapId(),
    su7: hasSu7(),
    carX: Number.isFinite(vehicle.carX) ? vehicle.carX : null,
    carZ: Number.isFinite(vehicle.carZ) ? vehicle.carZ : null,
    carYaw: Number.isFinite(vehicle.carYaw) ? vehicle.carYaw : 0,
    relics: relicSnapshot(),
    mats: matSnapshot(),
    chapter: snapshotChapter(),
    inCar: vehicle.inCar && hasSu7(),
    nitro: drift.nitro,
    nitroDist: drift.dist,
    maxHp: stats.maxHp,
    maxMp: stats.maxMp,
  });
}

function putVec(obj, x, y, z) {
  if (!obj) return;
  if (typeof obj.set === 'function') obj.set(x, y, z);
  else {
    obj.x = x;
    obj.y = y;
    obj.z = z;
  }
}

/** 把一档写回正在玩的这局。菜单还开着，暂停标志不动 */
export async function applySave(slot) {
  const data = normalizeSlot(slot);
  const s = livePlayer();
  if (!data || !s) return false;
  // 读档第一刻即开启技能习得横幅静默并清掉旧队列，杜绝恢复等级/旗标时连弹一排「习得 xxx 技能」
  suppressSkillLearnToasts(9000);
  // 读档兜底清场：静默停掉所有对话、CG、飞行覆盖层与道人出场序列（不执行旧档 after/onDone 闭包），并重置瞬态立牌与输入锁
  const [{ cancelDaozhiEscortSequence }, { syncSkillProgressionAfterLoad }] = await Promise.all([
    import('../story/daozhiEscortSequence'),
    import('../skills/skillProgression'),
  ]);
  cancelDaozhiEscortSequence();
  forceStopFlightOverlay();
  abortCutscene();
  closeTalkForce();
  setDialogueInputGuard(null);
  chapter.ch5DaozhiPresent = false;
  combat.level = data.level;
  syncSkillProgressionAfterLoad(data.level);
  combat.xp = data.xp;
  combat.hp = data.hp;
  combat.mp = data.mp;
  combat.weapon = data.weapon;
  combat.owned = { ...data.owned };
  combat.armor = data.armor;
  combat.ownedArmor = { ...data.ownedArmor };
  combat.accessory = data.accessory;
  combat.ownedAccessory = { ...data.ownedAccessory };
  combat.buffPots = { ...data.buffPots };
  combat.buffs = { atk: 0, def: 0, maxHp: 0, mpRegen: 0 };
  clearPlayerDebuffs();
  // 读档同步清掉上局残留的临时内功光环视觉实例，避免数值已清零但特效还挂身上
  void import('../skills/buff/buffSkillRuntime').then((m) => m.clearInnerBuffVisuals?.()).catch(() => {});
  combat.pots = { ...data.pots };
  combat.quickPot = data.quickPot;
  combat.permanent = { ...data.permanent };
  combat.permanentPots = { ...data.permanentPots };
  applyRelics(data.relics);
  applyMats(data.mats);
  if (data.map === 'huangshan' && data.chapter?.climbed) {
    data.map = data.chapter.askHeard && !data.chapter.askDown
      ? 'ch4-tingfeng'
      : data.chapter.askFront || data.chapter.askVow
        ? 'ch4-qingshan'
        : 'ch4-luanshi';
    const land = data.map === 'ch4-qingshan'
      ? { x: -0.4, z: 46 }
      : data.map === 'ch4-tingfeng'
        ? { x: 3.6, z: -26 }
        : { x: -3.5, z: 70 };
    data.x = land.x;
    data.z = land.z;
  }
  applyChapter(data.chapter, data.map, data.relics);
  const accGrantedOnLoad = syncProgressAccessories(chapter);
  if (accGrantedOnLoad.length) clearPendingAccessoryToast();
  combat.skills = data.skills.slice();
  combat.dead = false;
  combat.deathAge = 0;
  combat.deathStain = null;
  combat.wulaiCd = 0;
  combat.whirlCd = 0;
  const loadToastText = (accGrantedOnLoad && accGrantedOnLoad.length)
    ? `读档 · ${data.place} · 补发配饰 ${accGrantedOnLoad.length} 件（背包「配饰」栏可穿戴）`
    : `读档 · ${data.place} · ${data.level} 级`;
  const loadToastAge = (accGrantedOnLoad && accGrantedOnLoad.length) ? 5.4 : 2.4;
  combat.toast = loadToastText;
  combat.toastAge = loadToastAge;
  drift.nitro = data.nitro;
  drift.dist = data.nitroDist;
  drift.progress = 0;
  drift.boost = 0;
  drift.air = false;
  // 换图要等新图的地形进来，否则摆位用的是旧图的高度，人会浮空或陷进地里
  const changed = data.map !== getMapId();
  if (changed) await enterMap(data.map);
  const y = changed ? terrainHeight(data.x, data.z) : data.y;
  putVec(s.pos, data.x, y, data.z);
  putVec(s.vel, 0, 0, 0);
  putVec(s.knock, 0, 0, 0);
  s.yaw = data.yaw;
  s.camYaw = data.camYaw;
  s.camPitch = data.camPitch;
  s.camDist = data.camDist;
  // 与 isSu7AllowedMap 的户外山路开车名单保持一致（原来写死黄山/旧门阶，扩开后山路车内存档会掉回车外）
  const canRestoreInCar = data.inCar && data.su7 && isSu7AllowedMap(data.map);
  s.camEyeY = y + (canRestoreInCar ? 1.15 : 1.3);
  s.camSnap = true;
  s.vy = 0;
  s.air = false;
  s.charging = false;
  s.charge = 0;
  s.wantJump = false;
  s.steer = 0;
  vehicle.driveSpeed = 0;
  setSu7Owned(data.su7);
  if (canRestoreInCar) {
    vehicle.inCar = true;
    syncCarFromPlayer(s);
  } else {
    vehicle.inCar = false;
    // 恢复存档时车停的位置（必须在 await enterMap 触发默认停车之后执行，避免被 parkVehicleOnMap 覆盖）
    if (data.su7 && data.carX != null && data.carZ != null && isSu7AllowedMap(data.map)) {
      placeSu7At(data.carX, data.carZ, data.carYaw ?? 0);
    }
  }
  world.x = data.x;
  world.y = y;
  world.z = data.z;
  world.yaw = data.yaw;
  world.camYaw = data.camYaw;
  world.air = false;
  resetMoves(world);
  // 收尾再对齐一次等级基线并开启落地后短暂静默、清空期间任何残留队列；恢复「读档」提示文字不被中途覆盖
  syncSkillProgressionAfterLoad(data.level);
  suppressSkillLearnToasts(6000);
  combat.toast = loadToastText;
  combat.toastAge = loadToastAge;
  return true;
}

export function saveToSlot(index, storage = browserStorage()) {
  if (!storage || index < 0 || index >= SAVE_SLOTS) return { ok: false, reason: '档位不对' };
  if (isStoryPresentationBusy()) return { ok: false, reason: '剧情对话或过场播放中，看完这段再存档。' };
  const slot = captureSave();
  if (!slot) return { ok: false, reason: '人物还没就绪' };
  const book = readBook(storage);
  const overwrite = !!book.slots[index];
  book.slots[index] = slot;
  try {
    writeBook(book, storage);
  } catch {
    return { ok: false, reason: '写不进本地存档' };
  }
  combat.toast = overwrite ? `已覆盖存档 ${index + 1}` : `已存到存档 ${index + 1}`;
  combat.toastAge = 2.2;
  return { ok: true, overwrite, slot };
}

export async function loadSlot(index, storage = browserStorage()) {
  if (!storage || index < 0 || index >= SAVE_SLOTS) return { ok: false, reason: '档位不对' };
  if (isStoryPresentationBusy()) return { ok: false, reason: '剧情对话或过场播放中，看完这段再读档。' };
  const slot = readBook(storage).slots[index];
  if (!slot) return { ok: false, reason: '这是空档' };
  if (!(await applySave(slot))) return { ok: false, reason: '人物还没就绪' };
  return { ok: true, slot };
}
