import { publicUrl } from '../../../lib/publicUrl';
import { urlParam } from '../../../lib/hooks/useUrlParams';
import { ASANG_STAND, BEAN_WOMAN, VILLAGE } from '../maps/bujian/layout';
import { CARVE, LOOK, SIGN, WIND1 } from '../maps/ch4-luanshi/layout';
import { BROKEN, DECK, STONE, WIND2, WIND3 } from '../maps/ch4-tingfeng/layout';
import { ASK, EDGE, FRONT } from '../maps/ch4-qingshan/layout';
import * as C7_STAIR from '../maps/ch7-stair/layout';
import { BLOOD_EGG, QI_CHEST, SU7_CORNER } from '../maps/huangshan/layout';
import { grantSu7, hasSu7 } from './ride';
import { canGroundAoeDodge, isPlayerInvulnerable } from '../stores/dodgeStore';
import { XIE_HOME_X, XIE_HOME_Z, drainXieDuelDamage, resetXieDuel, stepXieDuel, takeXieDuelToast } from './xieSparDuel';
import { placeSu7At } from '../vehicles/runtime';
import * as C7_STREET from '../maps/ch7-street/layout';
import * as C7_GATE from '../maps/ch7-gate/layout';
import * as C6_CLOUD from '../maps/ch6-cloudroad/layout';
import * as C6_OUTER from '../maps/ch6-outer/layout';
import * as C6_INNER from '../maps/ch6-inner/layout';
import * as C6_WELL from '../maps/ch6-well/layout';
import { resetRiteToPhase, rite, startRite, stopRite } from './askRite';
import { battleSay } from '../stores/battleSayStore';
import { HERB as EAST_HERB } from '../maps/yudao-east/layout';
import { HERB as WEST_HERB } from '../maps/yudao-west/layout';
import { LINKS, hotspotOf } from '../maps/links';
import { HIDDEN_CHEST_BY_ID, hiddenChestsOnMap } from '../maps/kit/hiddenChestsData';
import { BLOOD_GATES, BLOOD_GATE_BY_ID, isBloodGateOpen, getBloodCores, tryOpenBloodGate, canInteractZangmenTomb, bindBloodGateDeps } from '../maps/ch8-stele-maze/bloodGates';
import { resolvePlayerObstacles as mazeResolvePlayer } from '../maps/ch8-stele-maze/obstacles';
import { BUFF_ITEMS, PERMANENT_ITEMS, WEAPONS, takeHit, bang } from '../stores/combatStore';
import { ACCESSORIES } from '../stores/itemDefs';
import { ACCESSORY_CHESTS_BY_MAP, ACCESSORY_CHEST_BY_ID } from '../maps/kit/accessoryChestsData';
import { CH5_BOOL_FLAGS, CH5_STR_FLAGS, CH5_FLAG_DEFAULTS } from './ch5Flags';
import { CH5_STORY_SPOTS } from '../maps/ch5UpgradeData';
import { worldExtraNpcHotspots } from '../maps/worldExtraNpcData';
import { getMapSupplyChest, mapSupplyChestsForMap } from '../maps/kit/supplyBoostData';
import { handleWorldExtraNpcInteract } from './worldExtraNpcRuntime';
import { WORLD_NPC_FLAG_KEYS } from './worldNpcFlags';
import { MAZE_MAP_PICKUP, pickupMazeMapScroll } from '../maps/kit/mazeMapData';
import { XIE_CLOUDROAD_STAND, XIE_CLOUDROAD_HOTSPOT_ID, shouldShowXieStandOnCloudroad, interactXieCloudroadFarewell } from './xieCloudroadScene';
import { STAR_PLATE_SPOT_ID, STAR_PLATE_POS, startStarPlateEvent } from './starPlateScene';
import { bindCh5EventState, ch5EventSpots, handleCh5EventInteract, resetCh5EventSession } from './ch5Events';
import { storyAnchor } from '../maps/anchors';
import { enterMap, getMapId } from '../maps/registry';
import { terrainHeight } from '../maps/ground';
import { clearStoryFx, playStoryFx } from '../fx/storyFxStore';
import { clearStoryFade, playStoryFade } from './storyFade';
import { triggerWellBlackMist } from './ch6WellFx';
import { triggerTeleportPulse } from '../fx/teleportFxStore';
import { beginSoulRite, computeSoulRiteStage } from './soulRiteStore';
import { bootHoldsInn } from '../stores/boot';
import { combat, ARMOR_ORDER, equipArmor, equipWeapon, equipAccessory, grantArmor, grantWeapon, grantAccessory, grantBuffItem, grantPermanentItem, gainXp, liveStats, POTIONS, WEAPON_ORDER, world } from '../stores/combatStore';
import { peekPlayerState } from '../stores/gameSession';
import { applyCastStageToView, bindCastStageDeps, resetCastStage } from './castStage';
import { startCh7Cinema, ch7Cinema, GATE_TRI } from './ch7CinemaStore';
import { startHanshuBossBattle, isCh7HanshuFightActiveFlag, bindCh7BossDeps } from './ch7BossRuntime';
import { resolvePlayerObstacles as resolveCh7GateObstacles } from '../maps/ch7-gate/obstacles';
import { getMonsterPack } from '../monsters/pack';
import { RELICS, giveMat, giveRelic, hasRelic, matCount, resetRelics, takeMat, takeRelic, bindAlchemyUnlock, bindMeteorQflags } from './relics';
import { sprinkle } from './mist';
import { bindScriptState, playChoice, playScript, playScriptWithCg, scriptChainIds, syncStoryRewards } from './script';
import { startDaozhiEscortSequence, playCh6GateRiddleWithCg } from './daozhiEscortSequence';
import { cutsceneReady } from './cutscenes';
import { closeTalk, closeTalkForce, onStoryChoose, onStoryFx, onStoryReset, playLines, story } from './storyStore';
import { bindCh8SyncProviders, ch8InteractSync, ch8Reset, ch8Restore, ch8Snapshot, ch8SpotsSync } from './ch8Bridge';
import { ch9InteractSync, ch9ResetBridge, ch9SpotsSync } from './ch9Bridge';
import { isCh9BossFightActiveFlag } from './ch9BossBridge';
import { ch10InteractSync, ch10ResetBridge, ch10SpotsSync } from './ch10Bridge';
import { CH10_STR_KEYS, CH10_BOOL_KEYS, CH10_NUM_KEYS, CH10_ALL_KEYS } from './ch10SaveKeys';
import { requestOutInnTutorial } from '../ui/tutorialStore';
import { bindWulaiUnlock } from '../skills/skillUnlocks';
import { createSideWindApi } from './quests/sideWindQuest';
import { createVillageErrandsApi } from './quests/villageErrands';
import { createCh6WellDescentApi } from './quests/ch6WellDescent';

const WAN = publicUrl('/portraits/wanning/wanning-stand.png');
const QING = publicUrl('/portraits/qingwu/qingwu-stand.png');
const XIE = publicUrl('/portraits/xie/xie-stand.png');

/** 不见村第三程的可交互点。人物立绘/屋舍沿用现有点位，额外探索点错开站位。 */
const V3 = {
  asang: ASANG_STAND,
  xiaoman: VILLAGE.child,
  yard: { x: VILLAGE.yard.x - 1.7, z: VILLAGE.yard.z + 1.7 },
  shaichang: { x: -1.0, z: 1.0 },
  citang: { x: -23.7, z: -4.2 },
  alley: { x: -1.8, z: 4.4 },
  bench: { x: -0.8, z: 12.8 },
  needle: { x: -2.0, z: 9.0 },
};

const CH7_FLAGS = [
  'CH07_soul_restored',
  'ch7Entered',
  'ch7SawStreet',
  'ch7MetWanshu',
  'ch7SistersTalked',
  'ch7FoodRested',
  'ch7RiceSentOff',
  'ch7GateWarned',
  'ch7GotScore',
  'ch7StoveOpen',
  'ch7StoveWood',
  'ch7StoveFire',
  'ch7StoveDone',
  'ch7ShiliuOpen',
  'ch7ShiliuLamp',
  'ch7ShiliuP1',
  'ch7ShiliuP2',
  'ch7ShiliuLast',
];

const CH9_STR_FLAGS = ['CH09_night_choice', 'CH09_qingwu_answer', 'CH09_route_key', 'CH09_gourd_branch', 'CH09_choice_via'];
const CH9_BOOL_FLAGS = [
  'CH09_returned_to_guan', 'CH09_xie_guard_seen', 'CH09_lu_chen_plan_heard', 'CH09_xian_warning_seen',
  'CH09_mojie_offer_heard', 'CH09_xie_gave_gourd', 'CH09_dawn', 'CH09_end_cliffhanger', 'CH09_choice_menu_open',
  'CH09_optional_talk_luchen', 'CH09_optional_talk_xie', 'CH09_optional_talk_qingwu',
  'CH09_sovereign_repelled', 'CH09_avatar_repelled', 'CH09_sovereign_xp_given', 'CH09_avatar_xp_given',
];
const CH6_STR_FLAGS = new Set(['ch6GateAnswer', 'ch6SideLamp', 'ch6SideWell']);
const CH6_FLAGS = [
  'ch6SawRoad',
  'ch6SawPeakStele',
  'ch6PassedGate',
  'ch6GateAnswer',
  'ch6MetQinghe',
  'ch6SawStarTerrace',
  'ch6SawArmory',
  'ch6SawCommandments',
  'ch6FoundRegisterPage',
  'ch6SideLamp',
  'ch6SideLampDone',
  'ch6SideWell',
  'ch6WellLeavesDone',
  'ch6WellLampLit',
  'ch6SongHeard',
  'ch6WellOpened',
  'ch6QingwuGoesDown',
  'ch6BlackfogFollowed',
  'ch6MetLuchen',
  'ch6SawRitual',
  'ch6MetPatrolSenior',
  'ch6PatrolLampNoted',
  'ch6MetArchiveAttendant',
  'ch6MetRegistryDeacon',
  'ch6AlchemyLearned',
];

export const chapter = {
  started: false,
  where: 'banshan',
  beat: 'start',
  CH05_pact: false,
  fork: '',
  greet: '',
  soup: false,
  earring: false,
  letter: false,
  letterPut: false,
  riceOnGround: false,
  riceAsked: false,
  innWander: false,
  innAskAlone: false,
  innAskWindow: false,
  innAskMountain: false,
  roadMoss: false,
  roadMite: false,
  roadWraith: false,
  coldRice: false,
  bossPhase: 0,
  bossIntro: false,
  bossHint: false,
  cleared: false,
  metQing: false,
  metDoor: false,
  metYard: false,
  metYardChild: false,
  metTruth: false,
  metAsang: false,
  metXiaoman: false,
  sideDoors: '',
  sideShoes: '',
  sideKite: '',
  needleTaken: false,
  calmedAlley: false,
  calmedSlope: false,
  seals: 0,
  huTrailSeen: false,
  climbed: false,
  caught: false,
  woke: null,
  zhouMet: false,
  zhouSalt: false,
  zhouOil: false,
  zhouDone: false,
  zhouPass: false,
  qinMet: false,
  qinStele: false,
  qinDone: false,
  steleSeen: false,
  songFog: false,
  mistUsed: false,
  songWraith: false,
  songVine: false,
  songBug: false,
  songGuestMet: false,
  songAfterXie: false,
  songCloth: false,
  songWanAfter: false,
  songWanAskTog: false,
  songWanAskAlone: false,
  songWanAskFog: false,
  songWanAskWraith: false,
  songWanAskQin: false,
  songWanAskGuest: false,
  songNorth: false,
  xieGone: false,
  xieAfterPlayed: false,
  xieSpar: 0,
  askLook: false,
  askWind1: false,
  askWind2: false,
  askWind3: false,
  sideWind: false,
  askStele: false,
  askStone: false,
  askDeck: false,
  askTingfengSeed: false,
  askFront: false,
  askVow: false,
  wulaiAwake: false,
  askHeard: false,
  askCost: false,
  askDown: false,
  ch4DaozhiPresent: false,
  bloodEggSceneActive: false,
  picked: {},
  qflags: {}, // 支线自由标记命名空间：随 snapshotChapter 整袋深拷贝自动持久化，无需手工登记 CHAPTER_SAVE_KEYS
};
for (const k of CH7_FLAGS) chapter[k] = false;
for (const k of CH6_FLAGS) chapter[k] = CH6_STR_FLAGS.has(k) ? '' : false;
for (const k of CH9_BOOL_FLAGS) chapter[k] = false;
for (const k of CH9_STR_FLAGS) chapter[k] = '';
for (const k of [...CH5_BOOL_FLAGS, ...CH5_STR_FLAGS]) chapter[k] = CH5_FLAG_DEFAULTS[k];

function resetChapter() {
  resetCastStage();
  ch8Reset();
  ch10ResetBridge();
  for (const k of CH10_ALL_KEYS) delete chapter[k];
  chapter.started = false;
  chapter.where = 'banshan';
  chapter.beat = 'start';
  chapter.fork = '';
  chapter.greet = '';
  chapter.soup = false;
  chapter.earring = false;
  chapter.letter = false;
  chapter.letterPut = false;
  chapter.riceOnGround = false;
  chapter.riceAsked = false;
  chapter.innWander = false;
  chapter.innAskAlone = false;
  chapter.innAskWindow = false;
  chapter.innAskMountain = false;
  chapter.roadMoss = false;
  chapter.roadMite = false;
  chapter.roadWraith = false;
  chapter.coldRice = false;
  chapter.bossPhase = 0;
  chapter.bossIntro = false;
  chapter.bossHint = false;
  chapter.cleared = false;
  chapter.metQing = false;
  chapter.metDoor = false;
  chapter.metYard = false;
  chapter.metYardChild = false;
  chapter.metTruth = false;
  chapter.metAsang = false;
  chapter.metXiaoman = false;
  chapter.sideDoors = '';
  chapter.sideShoes = '';
  chapter.sideKite = '';
  chapter.needleTaken = false;
  chapter.calmedAlley = false;
  chapter.calmedSlope = false;
  chapter.seals = 0;
  chapter.climbed = false;
  chapter.huTrailSeen = false;
  chapter.caught = false;
  chapter.woke = null;
  chapter.zhouMet = false;
  chapter.zhouSalt = false;
  chapter.zhouOil = false;
  chapter.zhouDone = false;
  chapter.zhouPass = false;
  chapter.qinMet = false;
  chapter.qinStele = false;
  chapter.qinDone = false;
  chapter.steleSeen = false;
  chapter.songFog = false;
  chapter.mistUsed = false;
  chapter.songWraith = false;
  chapter.songVine = false;
  chapter.songBug = false;
  chapter.songGuestMet = false;
  chapter.songAfterXie = false;
  chapter.songCloth = false;
  chapter.songWanAfter = false;
  chapter.songWanAskTog = false;
  chapter.songWanAskAlone = false;
  chapter.songWanAskFog = false;
  chapter.songWanAskWraith = false;
  chapter.songWanAskQin = false;
  chapter.songWanAskGuest = false;
  chapter.songNorth = false;
  chapter.xieGone = false;
  chapter.xieAfterPlayed = false;
  chapter.xieSpar = 0;
  chapter.askLook = false;
  chapter.askWind1 = false;
  chapter.askWind2 = false;
  chapter.askWind3 = false;
  chapter.sideWind = false;
  chapter.askStele = false;
  chapter.askStone = false;
  chapter.askDeck = false;
  chapter.askTingfengSeed = false;
  chapter.askFront = false;
  chapter.askVow = false;
  chapter.wulaiAwake = false;
  chapter.askHeard = false;
  chapter.askCost = false;
  chapter.askDown = false;
  chapter.ch5DaozhiPresent = false;
  chapter.ch4DaozhiPresent = false;
  chapter.bloodEggSceneActive = false;
  chapter.picked = {};
  chapter.qflags = {};
  for (const k of WORLD_NPC_FLAG_KEYS) chapter[k] = false;
  stopRite();
  resetSpar();
  wander = 0;
  wanderLast = null;
  for (const k of CH7_FLAGS) chapter[k] = false;
  for (const k of CH6_FLAGS) chapter[k] = CH6_STR_FLAGS.has(k) ? '' : false;
  for (const k of CH9_BOOL_FLAGS) chapter[k] = false;
  for (const k of CH9_STR_FLAGS) chapter[k] = '';
for (const k of [...CH5_BOOL_FLAGS, ...CH5_STR_FLAGS]) chapter[k] = CH5_FLAG_DEFAULTS[k];
  ch9ResetBridge();
  resetRelics();
  clearStoryFade();
  resetRoad?.();
  resetSong?.();
  resetEast?.();
  resetVillage?.();
  resetEdge?.();
  resetWest?.();
  clearStoryFx();
}

onStoryReset(resetChapter);

/** 寅时之前关着南门。出过一次门，再回客店也出得去。 */
const HOLD_INN = new Set(['start', 'greet', 'look', 'sister', 'pack']);

export function canLeaveInn() {
  return !HOLD_INN.has(chapter.beat);
}

const CHAPTER_SAVE_KEYS = [
  'started', 'where', 'beat', 'fork', 'greet', 'soup', 'earring', 'letter', 'letterPut',
  'riceOnGround', 'riceAsked', 'innWander', 'innAskAlone', 'innAskWindow', 'innAskMountain',
  'roadMoss', 'roadMite', 'roadWraith',
  'coldRice', 'bossPhase', 'bossIntro', 'bossHint', 'cleared',
  'metQing', 'metDoor', 'metYard', 'metYardChild', 'metTruth', 'metAsang', 'metXiaoman',
  'sideDoors', 'sideShoes', 'sideKite', 'needleTaken', 'calmedAlley', 'calmedSlope',
  'seals', 'climbed', 'huTrailSeen', 'caught', 'woke',
  'zhouMet', 'zhouSalt', 'zhouOil', 'zhouDone', 'zhouPass',
  'qinMet', 'qinStele', 'qinDone',
  'steleSeen', 'songFog', 'mistUsed', 'songWraith', 'songVine', 'songBug',
  'songGuestMet', 'songAfterXie', 'songCloth', 'songWanAfter',
  'songWanAskTog', 'songWanAskAlone', 'songWanAskFog', 'songWanAskWraith', 'songWanAskQin', 'songWanAskGuest',
  'songNorth', 'xieGone', 'xieSpar', 'xieAfterPlayed',
  'askLook', 'askWind1', 'askWind2', 'askWind3', 'sideWind',
  'askStele', 'askStone', 'askDeck', 'askTingfengSeed', 'askFront', 'askVow', 'wulaiAwake', 'askHeard', 'askCost', 'askDown',
  ...CH5_BOOL_FLAGS,
  ...CH5_STR_FLAGS,
  ...CH7_FLAGS,
  ...CH6_FLAGS,
  ...CH9_BOOL_FLAGS,
  ...CH9_STR_FLAGS,
  ...CH10_STR_KEYS,
  ...CH10_BOOL_KEYS,
  ...CH10_NUM_KEYS,
  ...WORLD_NPC_FLAG_KEYS,
];

export function snapshotChapter() {
  const out = { picked: { ...chapter.picked }, qflags: { ...(chapter.qflags || {}) }, ch8: ch8Snapshot() };
  for (const key of CHAPTER_SAVE_KEYS) { if (chapter[key] !== undefined) out[key] = chapter[key]; }
  return out;
}

/** 谢孤鸿是否已教完回旋斩：教完前不因拿到口诀或跨图而隐去。 */
function hasXieWhirlLearned(relics = null) {
  return Boolean(chapter.picked?.xieWhirlGranted || hasRelic('skillWhirl') || relics?.skillWhirl);
}

function inferChapter(mapId, relics = {}) {
  chapter.started = true;
  chapter.where = mapId || 'banshan';
  if (relics.letter) chapter.letter = true;
  if (relics.rice) {
    chapter.coldRice = true;
    chapter.cleared = true;
  }
  if (relics.mistPack) chapter.zhouDone = true;
  if (mapId === 'banshan') {
    chapter.beat = relics.letter || relics.rice ? 'ready' : 'start';
    if (chapter.beat === 'start') chapter.started = false;
    return;
  }
  if (mapId === 'yudao' || mapId === 'yudao-east' || mapId === 'yudao-west') {
    chapter.beat = chapter.cleared ? 'clear' : 'road';
    if (!chapter.fork) chapter.fork = 'together';
    return;
  }
  if (mapId === 'songjie') {
    chapter.beat = 'song';
    chapter.cleared = true;
    if (!chapter.fork) chapter.fork = 'together';
    if (relics.creed && hasXieWhirlLearned(relics)) chapter.xieGone = true;
    return;
  }
  chapter.cleared = true;
  if (!chapter.fork) chapter.fork = 'together';
  if (mapId === 'bujian' || mapId === 'bujian-edge') chapter.beat = 'village';
  if (mapId === 'ch4-luanshi' || mapId === 'ch4-tingfeng' || mapId === 'ch4-qingshan' || mapId === 'huangshan') {
    chapter.beat = chapter.askDown ? 'ask' : 'envoy';
    if (mapId === 'huangshan' && chapter.seals < 3) chapter.seals = 3;
  }
  if (mapId === 'bujian' || mapId === 'bujian-edge' || mapId === 'huangshan' || mapId === 'ch4-luanshi' || mapId === 'ch4-tingfeng' || mapId === 'ch4-qingshan') {
    if (!relics.creed) giveRelic('creed');
    if (!relics.hunger) giveRelic('hunger');
    chapter.xieGone = hasXieWhirlLearned(relics);
    if (chapter.woke == null) chapter.woke = true;
  }
}

export function applyChapter(raw, mapId, relics = {}) {
  ensureCh8Providers();
  resetCh5EventSession();
  chapter.ch5DaozhiPresent = false;
  chapter.ch4DaozhiPresent = false;
  chapter.bloodEggSceneActive = false;
  if (raw && typeof raw === 'object') {
    ch8Restore(raw.ch8);
    for (const key of CHAPTER_SAVE_KEYS) {
      if (raw[key] !== undefined) chapter[key] = raw[key];
      else if (CH10_ALL_KEYS.includes(key)) delete chapter[key];
    }
    // 第五程旗标显式回落默认，避免旧档缺字段或同进程连读两档时残留上一局状态
    for (const k of [...CH5_BOOL_FLAGS, ...CH5_STR_FLAGS]) {
      chapter[k] = raw[k] !== undefined ? raw[k] : CH5_FLAG_DEFAULTS[k];
    }
    // 世界 NPC 首次/赠礼小旗标显式回落 false：防同进程连读两档或旧档缺字段时残留上一局已见状态、赠礼标记被吞
    for (const k of WORLD_NPC_FLAG_KEYS) chapter[k] = raw[k] !== undefined ? Boolean(raw[k]) : false;
    if (raw.CH05_earring_held === undefined) chapter.CH05_earring_held = !chapter.CH05_pact;
    chapter.picked = raw.picked && typeof raw.picked === 'object' ? { ...raw.picked } : {};
    chapter.qflags = raw.qflags && typeof raw.qflags === 'object' ? { ...raw.qflags } : {};
    chapter.where = mapId || chapter.where;
    // 旧档没有悟得标记：已经过了请山台立誓的按已悟得处理
    if (raw.wulaiAwake === undefined && raw.askVow) chapter.wulaiAwake = true;
    chapter.started = true;
    // 谢孤鸿须教完回旋斩才隐去：老档有口诀但未习得回旋斩时保持显形补课
    chapter.xieGone = Boolean(hasXieWhirlLearned(relics) && raw.xieGone !== false);
    // 旧档第六程已抽出名册副页但背包未补 relic：读档自动补回
    if (chapter.ch6FoundRegisterPage && !hasRelic('page')) giveRelic('page');
    // 旧档已过第十程「还针」结局（2 / 4）：针已交给青芜，背包不再残留
    if (chapter.CH10_ending_complete && (chapter.CH10_ending_key === 'ending2' || chapter.CH10_ending_key === 'ending4')) takeRelic('needle');
    return;
  }
  ch8Reset();
  inferChapter(mapId, relics);
}

/** 读档只记下了人在哪张图。图对上，寅时之前的关卡也放开，免得站在山道上还被客店门卡住。 */
export function noteLoadedPlace(mapId) {
  if (!mapId) return;
  chapter.where = mapId;
  if (mapId !== 'banshan' && HOLD_INN.has(chapter.beat)) chapter.beat = 'road';
}

/**
 * 血海四图（ch8-*）试玩专用战斗补给：外圈鬼怪攻 128–172、防 32–46，Lv.1 木杖 130 血会被一刀秒。
 * 给 Lv.60 + 血棘魔剑/血海玄纹护心 + 全武器全甲背包可切换 + 足量丹药（Q 默认喝还魂丹回 420）。
 * 只改内存中的 combat 字段，不写 localStorage（存档本就仅手动 Esc 保存）；仅用于 ?drill=1 且目标图是 ch8-*。
 */
export function applyCh8DrillBuild() {
  combat.level = 60;
  combat.xp = 0;
  for (const id of WEAPON_ORDER) combat.owned[id] = true;
  for (const id of ARMOR_ORDER) combat.ownedArmor[id] = true;
  equipWeapon('blood');
  equipArmor('bloodVest');
  combat.pots.hp = 30;
  combat.pots.hpMid = 30;
  combat.pots.hpBig = 50;
  combat.pots.mp = 30;
  combat.pots.mpBig = 30;
  combat.quickPot = 'hpBig';
  combat.dead = false;
  combat.deathAge = 0;
  combat.deathStain = null;
  const st = liveStats();
  combat.hp = st.maxHp;
  combat.mp = st.maxMp;
  combat.toast = '试玩补给：Lv.60 + 血棘魔剑/玄纹护心（Q 喝还魂丹，背包可换装）';
  combat.toastAge = 5.0;
}

/** 试招页：跳过序言和开场对白，人可以马上走、马上出招。`?drill=1`，可选 `?map=yudao`。 */
/** URL 直达（?story=xxx 或 ?drill=1&map=xxx）首帧就应进入的目标地图，避免先挂半山居拉一整套模型再切走抢带宽。 */
export function initialBootMapId() {
  try {
    const storyEntry = urlParam.string('story');
    if (storyEntry && Object.prototype.hasOwnProperty.call(STORY_ENTRY_MAP, storyEntry)) return STORY_ENTRY_MAP[storyEntry];
    if (urlParam.bool('drill')) {
      const id = urlParam.string('map');
      if (id && MAPS_DRILL.has(id)) return id;
    }
  } catch { /* 非浏览器环境忽略 */ }
  return '';
}

export function prepareDrill(mapId = '') {
  chapter.started = true;
  chapter.beat = 'road';
  // 试招页：6 把武器默认都在背包里，方便直接切换试招（不影响正式流程的新档）
  for (const id of WEAPON_ORDER) combat.owned[id] = true;
  if (!chapter.fork) chapter.fork = 'alone';
  giveRelic('creed');
  giveRelic('skillWhirl'); // 试招模式预置谢孤鸿已授的回旋斩，供直接试放（正式流程仍由谢孤鸿剧情传授）
  closeTalk();
  const id = MAPS_DRILL.has(mapId) ? mapId : '';
  if (id.startsWith('ch8-') || id.startsWith('ch9-') || id.startsWith('ch10-')) applyCh8DrillBuild();
  if (!id || id === getMapId()) return;
  chapter.where = id;
  if (id === 'bujian' || id === 'ch4-luanshi' || id === 'ch4-tingfeng' || id === 'ch4-qingshan') {
    // 试招从不见村就能上山脊，北口栅栏撤掉，三张四程图来回走得通
    chapter.beat = 'envoy';
    chapter.seals = 3;
    chapter.climbed = id !== 'bujian';
  } else if (id === 'bujian-edge') {
    chapter.beat = 'village';
  }
  enterMap(id, { place: true });
}

/** 武来战斗大招要等请山台悟得后才放得出；试招页放开。 */
export function canUseWulai() {
  if (urlParam.bool('drill')) return true;
  return chapter.wulaiAwake === true;
}

// 注入给 skillUnlocks 供技能栏判断「武来」是否已习得（skillUnlocks 不反向 import 本模块，零循环依赖）
bindWulaiUnlock(canUseWulai);

const MAPS_DRILL = new Set(['banshan', 'yudao', 'yudao-east', 'yudao-west', 'songjie', 'bujian', 'bujian-edge', 'huangshan', 'ch4-luanshi', 'ch4-tingfeng', 'ch4-qingshan', 'ch5-nightroad', 'ch5-market-a', 'ch5-market-b', 'ch6-cloudroad', 'ch6-outer', 'ch6-inner', 'ch6-well', 'ch7-stair', 'ch7-street', 'ch7-gate', 'ch8-bloodsea', 'ch8-fall', 'ch8-stele-maze', 'ch8-steps', 'ch9-well', 'ch9-night', 'ch9-pine', 'ch10-gate', 'ch10-well']);

const CH8_MAP_IDS = new Set(['ch8-fall', 'ch8-bloodsea', 'ch8-stele-maze', 'ch8-steps']);
const CH9_MAP_IDS = new Set(['ch9-well', 'ch9-night', 'ch9-pine']);
const CH10_MAP_IDS = new Set(['ch10-gate', 'ch10-well']);
const CH10_GATE_HOTSPOTS = new Set(['ch10ToWellFromGate', 'ch10ToGateFromWell']);
const LEGACY_CH6_MAP_IDS = new Set(['ch6-cloudroad', 'ch6-outer', 'ch6-inner', 'ch6-well']);
/** 已进入第九程主线进度（任何核心 CH09 旗标已亮）却读旧档落在 ch6 地图时，开启严格隔离防触发前章剧情。 */
export function isLegacyCh6MapInCh9Progress() {
  const mid = getMapId();
  if (!LEGACY_CH6_MAP_IDS.has(mid)) return false;
  return Boolean(
    chapter.CH09_returned_to_guan || chapter.CH09_xie_guard_seen || chapter.CH09_lu_chen_plan_heard
    || chapter.CH09_mojie_offer_heard || chapter.CH09_xie_gave_gourd || chapter.CH09_dawn
  );
}
const CH9_GATE_HOTSPOTS = new Set(['ch9ToNightFromWell', 'ch9ToPineFromWell', 'ch9ToWellFromNight', 'ch9ToPineFromNight', 'ch9ToWellFromPine', 'ch9ToNightFromPine']);
// 第八程路口门牌对应剧情热点（与 maps/links.js 的 leave.hotspot.id 一一对应）
const CH8_LINK_HOTSPOTS = new Set(['toBloodsea', 'backFall', 'toSteleMaze', 'backBloodseaFromMaze', 'toEscapeSteps', 'backBloodseaFromSteps']);
void CH8_LINK_HOTSPOTS;
let ch8ProvidersBound = false;
function ensureCh8Providers() {
  if (ch8ProvidersBound) return;
  ch8ProvidersBound = true;
  bindCh8SyncProviders({
    peekPlayer: peekPlayerState,
    readPact: () => Boolean(chapter.CH05_pact || urlParam.bool('pact')),
  });
}

let storyEntryRunSeq = 0;
let storyEntryAppliedKey = '';

/** 各档位的目标地图与“已经就位”判断，供自愈幂等用。 */
const STORY_ENTRY_MAP = {
  bujian: 'bujian',
  'bujian-seal': 'bujian',
  'bujian-return': 'bujian',
  'ch4-front': 'ch4-qingshan',
  'tingfeng-seed': 'ch4-tingfeng',
  'tingfeng-return': 'ch4-tingfeng',
  ch5: 'ch5-nightroad',
  ch6: 'ch6-cloudroad',
  'ch7-climax': 'ch7-gate',
  'ch7-fall': 'ch7-gate',
  'ch7-soul': 'ch7-gate',
  'ch4-tele': 'ch4-tingfeng',
  'combat-lab': 'ch4-tingfeng',
  starplate: 'ch6-outer',
};

function isStoryEntryInPlace(preset) {
  if (storyEntryAppliedKey !== preset) return false;
  if (getMapId() !== STORY_ENTRY_MAP[preset] || chapter.where !== STORY_ENTRY_MAP[preset]) return false;
  if (preset === 'bujian') return chapter.beat === 'village' || chapter.beat === 'hearth';
  if (preset === 'bujian-seal') return Boolean(story.talkId) || chapter.beat === 'rite' || chapter.beat === 'envoy' || chapter.seals > 0;
  if (preset === 'ch7-climax') return Boolean(chapter.picked.ch7CinemaBooted);
  if (preset === 'ch7-fall') return Boolean(chapter.picked.ch7FallLiveBooted);
  if (preset === 'starplate') return Boolean(chapter.picked.starPlateTestPlaced) && Math.hypot(world.x - STAR_PLATE_POS.x, world.z - STAR_PLATE_POS.z) < 9;
  return true; // 其余档位只要人已在目标图且章节字段就位即算已生效
}

/**
 * 剧情试玩直达入口（URL `?mode=game&story=<档位>`，跳过主菜单但不走试招作弊档）：
 * 全部复用真实剧情函数（leaveSong / interact('envoy') / lookPeak），初始化后玩家可顺着原状态机一路玩到底。
 * 幂等与自愈：开发模式 StrictMode 启动早期异步清理若把会话重置回半山居，startInn 会再次补进目标入口；
 * 已经就位时重复调用不会重播开场或打断玩家。
 * 档位：
 *  - bujian：第三章完整开场（松间石阶正常走进不见村，自动播 village-1，结束到 hearth）
 *  - bujian-seal：仙使已现身放符起点（直接播 envoy-1 仙使降临链 → rite 去拆三符）
 *  - bujian-return：三符刚拆完回到不见村北口，等玩家往村里走近触发谢孤鸿挡印冲突
 *  - ch4-front：第四章请山台前（青芜新「我不想选」链，随后台心立誓/20s 法阵/插图 CG）
 */
let storyEntryInflight = null;

export function startStoryEntry(name = 'bujian') {
  const preset = Object.hasOwn(STORY_ENTRY_MAP, name) ? name : 'bujian';
  if (isStoryEntryInPlace(preset)) return Promise.resolve();
  if (storyEntryInflight && storyEntryInflight.preset === preset) return storyEntryInflight.promise;
  const promise = runStoryEntryPreset(preset).finally(() => {
    if (storyEntryInflight && storyEntryInflight.promise === promise) storyEntryInflight = null;
  });
  storyEntryInflight = { preset, promise };
  return promise;
}

async function runStoryEntryPreset(preset) {
  const runId = ++storyEntryRunSeq;
  closeTalkForce();
  clearStoryFx();
  clearStoryFade();
  chapter.started = true;
  chapter.cleared = true;
  chapter.caught = true;
  chapter.woke = true;
  chapter.xieSpar = 1;
  if (!chapter.fork) chapter.fork = 'together';
  giveRelic('creed');
  combat.pots.hp = Math.max(combat.pots.hp || 0, 8);

  if (preset === 'starplate') {
    // URL 直达观星台古星图石盘前（?mode=game&story=starplate）：第 6 章观门已过状态，玩家未学陨石，走到石盘前按 F 触发参悟小剧场
    chapter.where = 'ch6-outer';
    chapter.ch6PassedGate = true;
    chapter.CH05_market_closed = true;
    combat.pots.hp = Math.max(combat.pots.hp || 0, 8);
    await enterMap('ch6-outer', { place: true });
    if (runId !== storyEntryRunSeq) return;
    const px = STAR_PLATE_POS.x; // -32.5
    const pz = STAR_PLATE_POS.z + 4.4; // -10.4，距石盘 4.4m（reach 3.0 外一步，正对石盘）
    const p = peekPlayerState();
    const y = terrainHeight(px, pz);
    if (p?.pos) {
      p.pos.set(px, y, pz);
      p.vel?.set(0, 0, 0);
      p.camYaw = 0; // 朝 -Z 正北正对石盘
      p.camPitch = 0.24;
      p.camDist = 6.0;
      p.camSnap = true;
    }
    world.x = px; world.z = pz; world.y = y;
    chapter.picked.starPlateTestPlaced = true;
    storyEntryAppliedKey = preset;
    return;
  }

  if (preset === 'bujian') {
    chapter.where = 'songjie';
    chapter.beat = 'song';
    storyEntryAppliedKey = preset;
    await leaveSong(); // 原生入口：设置 bujian + village 并播 village-1（末尾 beat=hearth）
    return;
  }

  if (preset === 'bujian-seal') {
    chapter.where = 'songjie';
    chapter.beat = 'song';
    await leaveSong();
    if (runId !== storyEntryRunSeq) return;
    closeTalkForce(); // 跳过村民开场闲聊，直接让仙使现身
    chapter.metQing = true;
    chapter.metDoor = true;
    storyEntryAppliedKey = preset;
    interact('envoy'); // 走正常 interact('envoy') → envoy-1 降临链 → beat=rite
    return;
  }

  if (preset === 'bujian-return') {
    chapter.metQing = true;
    chapter.metDoor = true;
    chapter.seals = 3;
    chapter.beat = 'rite';
    chapter.where = 'bujian';
    chapter.climbed = false;
    chapter.huTrailSeen = false;
    storyEntryAppliedKey = preset;
    await enterMap('bujian', { place: 'edge' }); // 落在左车道内侧 (-2.1, -27.3)，往村里走约 28m 触发
    if (runId !== storyEntryRunSeq) return;
    combat.toast = '三处仙符已拆完。顺着村道往南（画面深处）走，走到能看清仙使和谢孤鸿的位置会自动触发剧情。';
    combat.toastAge = 9;
    return;
  }

  if (preset === 'tingfeng-seed') {
    // 上山路过听风台埋种档：落点在触发圈外沿，往前走两步自动播 ch4-tingfeng-seed
    chapter.seals = 3;
    chapter.climbed = true;
    chapter.where = 'ch4-tingfeng';
    chapter.beat = 'envoy';
    chapter.askFront = false;
    chapter.askVow = false;
    chapter.askHeard = false;
    chapter.askCost = false;
    chapter.askDown = false;
    chapter.askTingfengSeed = false;
    storyEntryAppliedKey = preset;
    await enterMap('ch4-tingfeng', { place: 'seed' });
    if (runId !== storyEntryRunSeq) return;
    combat.toast = '上山途中到了听风台。往前方伸进云海的观景台方向再走两步，会自动触发这段剧情。';
    combat.toastAge = 9;
    return;
  }

  if (preset === 'tingfeng-return') {
    // 请山回来呼应档：北口落点，金色引路光点已铺好，顺着走约 50m 到观景台自动播 ch4-down
    chapter.seals = 3;
    chapter.climbed = true;
    chapter.askFront = true;
    chapter.askVow = true;
    chapter.askHeard = true;
    chapter.askCost = true;
    chapter.askDown = false;
    chapter.askTingfengSeed = true;
    chapter.where = 'ch4-tingfeng';
    chapter.beat = 'ask';
    storyEntryAppliedKey = preset;
    await enterMap('ch4-tingfeng', { place: 'north' });
    if (runId !== storyEntryRunSeq) return;
    combat.toast = '已替村民求到「允」，半条魂却被山收去作了押。顺着地上的金色引路光点走回听风台，走近会自动触发剧情。';
    combat.toastAge = 9;
    return;
  }

  if (preset === 'ch5') {
    // 第五程直达：先落到听风台再正式走 leaveTingfengToNightroad 触发道人御剑接引与赠固魂丹
    chapter.seals = 3;
    chapter.climbed = true;
    chapter.askFront = true; chapter.askVow = true; chapter.askHeard = true; chapter.askCost = true;
    chapter.askDown = true; chapter.askTingfengSeed = true;
    chapter.CH05_escort_met = false;
    chapter.where = 'ch4-tingfeng';
    await enterMap('ch4-tingfeng', { place: 'north' });
    if (runId !== storyEntryRunSeq) return;
    storyEntryAppliedKey = preset;
    return leaveTingfengToNightroad();
  }

  if (preset === 'ch6') {
    // 第六程直达：第五章夜市落幕已播完（不重播第五章尾戏），已持道人赠的固魂丹，落在云海长路南口从头进天都观
    chapter.seals = 3;
    chapter.climbed = true;
    chapter.askFront = true; chapter.askVow = true; chapter.askHeard = true; chapter.askCost = true;
    chapter.askDown = true; chapter.askTingfengSeed = true;
    chapter.metQing = true; chapter.metDoor = true; chapter.metYard = true;
    chapter.CH05_escort_met = true;
    chapter.CH05_soul_pill_taken = true;
    chapter.CH05_found_market = true;
    chapter.CH05_unrest_started = true;
    chapter.CH05_unrest_cleared = true;
    chapter.CH05_market_closed = true;
    chapter.CH05_leave_epilogue_played = true;
    chapter.CH05_blackfog_seen = true;
    giveRelic('soulPill');
    ch6GateMotivePlayed = false; // 直达档确保能看本次新增的山门动机铺垫
    chapter.where = 'ch6-cloudroad';
    storyEntryAppliedKey = preset;
    await leaveMarketBToCloudroad();
    if (runId !== storyEntryRunSeq) return;
    combat.toast = '第六程 · 天都观：沿石阶往北走到白石山门，先查清名册原本写谁，再问姐姐去了哪里（南口可随时回云海夜市）。';
    combat.toastAge = 9;
    return;
  }

  if (preset === 'ch7-climax') {
    // 直达「亲手打韩戍 Boss 战」：半魂已归、给一套能打的试玩等级与装备，落地直接开打
    chapter.seals = 3;
    chapter.climbed = true;
    chapter.askCost = true;
    chapter.askHeard = true;
    chapter.askDown = true;
    chapter.wulaiAwake = true;
    chapter.CH07_soul_restored = false;
    chapter.ch7MetWanshu = true;
    chapter.ch7SistersTalked = true;
    chapter.ch7Entered = true;
    chapter.picked.ch7HanshuDefeated = false;
    chapter.picked.ch7HoldDone = false;
    chapter.picked.ch7FallLiveDone = false;
    chapter.picked.ch7CinemaBooted = true;
    chapter.where = 'ch7-gate';
    chapter.beat = 'envoy';
    restoreHalfSoul();
    combat.level = Math.max(combat.level, 25);
    combat.xp = 0;
    grantWeapon('storm'); equipWeapon('storm');
    grantArmor('cityMail'); equipArmor('cityMail');
    combat.pots.hpMid = Math.max(combat.pots.hpMid || 0, 12);
    combat.pots.hpBig = Math.max(combat.pots.hpBig || 0, 8);
    const st0 = liveStats();
    combat.hp = st0.maxHp; combat.mp = st0.maxMp;
    storyEntryAppliedKey = preset;
    await enterMap('ch7-gate', { place: 'south' });
    if (runId !== storyEntryRunSeq) return;
    const setP = () => {
      const s = peekPlayerState();
      if (s?.pos) {
        s.pos.set(0, terrainHeight(0, -26.5), -26.5);
        s.camYaw = 0; s.camPitch = 0.2; s.camDist = 7.2; s.camSnap = true;
      }
    };
    setP();
    startCh7Climax();
    setTimeout(() => { if (runId === storyEntryRunSeq) setP(); }, 1200);
    return;
  }

  if (preset === 'combat-lab') {
    // 新战斗机制实验直达档：预解锁崩击+回旋斩、给雷纹刀与充足蓝血，落在听风台风灵（会打冰封）旁，方便直接试派生连段与破冰强闪
    chapter.seals = 3;
    chapter.climbed = true;
    chapter.askFront = false;
    chapter.askVow = false;
    chapter.askHeard = false;
    chapter.askCost = false;
    chapter.askDown = false;
    chapter.askTingfengSeed = true; // 关掉上山种子剧情自动触发，落地直接开打
    chapter.where = 'ch4-tingfeng';
    chapter.beat = 'ask';
    giveRelic('skillBeng');
    giveRelic('skillWhirl');
    grantWeapon('storm');
    equipWeapon('storm');
    combat.level = 35;
    combat.mp = 300; // 给高蓝上限后补满：liveStats 读等级上限，下面用 maxMp/maxHp 补齐
    combat.hp = liveStats().maxHp;
    combat.mp = liveStats().maxMp;
    combat.dead = false;
    await enterMap('ch4-tingfeng', { place: false });
    if (runId !== storyEntryRunSeq) return;
    closeTalkForce();
    const placeNearWindling = () => {
      const s = peekPlayerState();
      if (s?.pos) {
        const px = -1.5, pz = 47.0;
        s.pos.set(px, terrainHeight(px, pz), pz);
        if ('camEyeY' in s) s.camEyeY = s.pos.y + 1.55;
        s.yaw = Math.atan2(-3.6 - px, 51.0 - pz);
        s.camYaw = Math.atan2(px - (-3.6), pz - 51.0);
        s.camPitch = 0.18;
        s.camDist = 6.2;
        s.camSnap = true;
      }
    };
    placeNearWindling();
    storyEntryAppliedKey = preset;
    // 预置发秘籍与升级会触发自动领悟横幅排队，实验场前 4.5s 静默清掉，避免遮挡战斗画面
    import('../ui/skillLearnToastStore').then((m) => {
      const t0 = performance.now();
      const clearBanner = () => {
        m.skillLearnState.queue.length = 0;
        m.skillLearnState.current = null;
        m.dismissCurrentSkillLearn();
      };
      clearBanner();
      const iv = setInterval(() => {
        clearBanner();
        if (performance.now() - t0 > 4500) clearInterval(iv);
      }, 200);
    }).catch(() => {});
    combat.toast = '战斗实验场：普攻第2/3段按 K/E 派生横断斩/升风旋；崩击或回旋斩收招亮环 0.45s 内按 J 接裂地/突刺；被风灵冰封后按 L 破冰强闪震气！';
    combat.toastAge = 12;
    setTimeout(() => {
      if (runId !== storyEntryRunSeq) return;
      const s = peekPlayerState();
      if (s?.pos && Math.hypot(s.pos.x - (-1.5), s.pos.z - 47.0) < 2.0) placeNearWindling();
    }, 900);
    return;
  }

  if (preset === 'ch4-tele') {
    // 第四章传送法阵直达：听风台下山剧情已完毕（askDown）、已乘过道人首乘（不重复播 CG），木路已撤、传送法阵已亮起
    chapter.seals = 3;
    chapter.climbed = true;
    chapter.askFront = true;
    chapter.askVow = true;
    chapter.askHeard = true;
    chapter.askCost = true;
    chapter.askDown = true;
    chapter.askTingfengSeed = true;
    chapter.CH05_escort_met = true;
    chapter.where = 'ch4-tingfeng';
    chapter.beat = 'ask';
    grantSoulPill();
    await enterMap('ch4-tingfeng', { place: false });
    if (runId !== storyEntryRunSeq) return;
    closeTalkForce();
    const placeByCircle = () => {
      const s = peekPlayerState();
      if (s?.pos) {
        const px = -13.2, pz = -36.0;
        s.pos.set(px, terrainHeight(px, pz), pz);
        if ('camEyeY' in s) s.camEyeY = s.pos.y + 1.55;
        s.yaw = Math.atan2(-18.0 - px, -40.5 - pz);
        s.camYaw = Math.atan2(px - (-18.0), pz - (-40.5)) - 0.32;
        s.camPitch = 0.3;
        s.camDist = 6.6;
        s.camSnap = true;
      }
    };
    placeByCircle();
    storyEntryAppliedKey = preset;
    combat.toast = '听风台木路已撤：面前亮起的就是传送法阵，点它（或按 F）直达云海夜市；到夜市后点「传送法阵 · 回听风台」直接传回。';
    combat.toastAge = 11;
    setTimeout(() => {
      if (runId !== storyEntryRunSeq) return;
      const s = peekPlayerState();
      if (s?.pos && Math.hypot(s.pos.x - (-13.2), s.pos.z - (-36.0)) < 1.5) placeByCircle();
    }, 800);
    return;
  }

  if (preset === 'ch7-soul') {
    // 第七程寻魂直达：姐妹已说开、半魂未归位、背包有固魂丹、身上带护魂灯芯，手持木杖站在引魂石灯旁直接可点演出
    chapter.seals = 3;
    chapter.climbed = true;
    chapter.askCost = true;
    chapter.askHeard = true;
    chapter.ch7MetWanshu = true;
    chapter.ch7SistersTalked = true;
    chapter.ch7Entered = true;
    chapter.CH07_soul_restored = false;
    chapter.picked.ch7Wick = true;
    chapter.picked.ch7HanshuDefeated = false;
    chapter.picked.ch7HoldDone = false;
    chapter.picked.ch7CinemaBooted = false;
    chapter.picked.ch7FallLiveBooted = false;
    chapter.picked.ch7FallLiveDone = false;
    chapter.where = 'ch7-gate';
    chapter.beat = 'envoy';
    grantSoulPill();
    if (combat.weapon === 'wood' || !combat.weapon) { grantWeapon('wood'); equipWeapon('wood'); }
    await enterMap('ch7-gate', { place: 'south' });
    if (runId !== storyEntryRunSeq) return;
    closeTalkForce();
    frameSoulRitualShot();
    storyEntryAppliedKey = preset;
    combat.toast = '点「引魂旧石灯」看提前引魂（领雷纹刀保底、收固魂丹）；或直接去旧城门点韩戍，也会先引魂赠刀再当场开打。';
    combat.toastAge = 12;
    setTimeout(() => {
      if (runId !== storyEntryRunSeq) return;
      const cur = peekPlayerState();
      // 仅当玩家还没走开时保持镜头机位（玩家已移动则不打扰）
      if (cur?.pos && Math.hypot(cur.pos.x - computeCurrentSoulStage().playerX, cur.pos.z - computeCurrentSoulStage().playerZ) < 1.5) {
        frameSoulRitualShot();
      }
    }, 900);
    return;
  }

  if (preset === 'ch7-fall') {
    // 直达「韩戍已击败后的坠血海后段过场」：直接看晚宁推青芜坠血坑与晚姝金链拽跪、旧门阶升起
    chapter.seals = 3;
    chapter.climbed = true;
    chapter.askCost = true;
    chapter.askHeard = true;
    chapter.ch7MetWanshu = true;
    chapter.ch7SistersTalked = true;
    chapter.ch7Entered = true;
    restoreHalfSoul();
    chapter.picked.ch7HanshuDefeated = true;
    chapter.picked.ch7HoldDone = false;
    chapter.picked.ch7FallLiveDone = false;
    chapter.picked.ch7FallLiveBooted = true;
    chapter.where = 'ch7-gate';
    chapter.beat = 'envoy';
    storyEntryAppliedKey = preset;
    await enterMap('ch7-gate', { place: 'south' });
    if (runId !== storyEntryRunSeq) return;
    const setF = () => {
      const s = peekPlayerState();
      if (s?.pos) {
        s.pos.set(1.2, terrainHeight(1.2, -28.5), -28.5);
        s.camYaw = 0; s.camPitch = 0.18; s.camDist = 6.5; s.camSnap = true;
      }
    };
    setF();
    startFallCinemaFlow();
    setTimeout(() => { if (runId === storyEntryRunSeq) setF(); }, 1000);
    return;
  }

  // ch4-front
  chapter.seals = 3;
  chapter.climbed = true;
  giveRelic('needle');
  chapter.where = 'ch4-qingshan';
  chapter.beat = 'envoy';
  storyEntryAppliedKey = preset;
  return enterMap('ch4-qingshan', { place: 'south' }).then(() => {
    if (runId !== storyEntryRunSeq) return;
    if (!chapter.askFront) lookPeak(); // 播 ch4-front 青芜新「我不想选」链（幂等不重播）
  });
}

export function startInn() {
  const storyEntry = urlParam.string('story');
  if (storyEntry === 'song') {
    // URL 直达第 2 章松林同行开场（?mode=game&story=song，走原生 song-tog-1 链，非 drill 跳关）
    if (!chapter.fork) chapter.fork = 'together';
    chapter.started = true;
    chapter.where = 'songjie';
    chapter.beat = 'song';
    void enterMap('songjie', { place: true }).then(() => playScript('song-tog-1'));
    return;
  }
  if (storyEntry && storyEntry !== 'inn') {
    void startStoryEntry(storyEntry);
    return;
  }
  if (urlParam.bool('drill')) {
    prepareDrill(urlParam.string('map'));
    return;
  }
  if (bootHoldsInn()) return;
  if (chapter.started || chapter.where !== 'banshan') return;
  chapter.started = true;
  chapter.beat = 'greet';
  playStoryFade('mist', '', 1.4);
  playScript('inn-open-1');
}

function drinkSoup() {
  if (chapter.soup || chapter.beat !== 'look') return;
  chapter.soup = true;
  const stats = liveStats();
  combat.hp = Math.min(stats.maxHp, combat.hp + 30);
  // 喝汤是独立短剧情（喝完即关回自由态），姐姐身世长谈与同行抉择由之后找晚宁谈心触发，不与喝汤硬绑成一长串
  playScript('inn-soup', () => {
    combat.toast = '喝完热汤，身上暖了。去找晚宁聊聊她姐姐的事吧（走近她或点提示）。';
    combat.toastAge = 5.5;
  });
}

function lookEarring() {
  // 口径（与 ch1.json 同步）：晚宁随身戴一只、姐姐那只留在半山居木匣；看过后那只仍在木匣里，不再播「不见又收走」的 inn-rack
  playScript(chapter.earring ? 'inn-earring-again' : 'inn-earring');
}

function lookDoor() {
  playScript(chapter.beat === 'pack' ? 'inn-door-pack' : 'inn-door');
}

function takeLetter() {
  if (chapter.letter || chapter.beat !== 'pack') return;
  playScript(chapter.letterPut ? 'inn-letter-again' : 'inn-letter-1');
}

function finishPack() {
  if (chapter.beat !== 'pack') return;
  playScript(chapter.fork === 'together' ? 'inn-pack-together-0' : 'inn-pack-alone-0', () => {
    playStoryFade('night', '寅时', 2.1);
  });
}

export function leaveInn() {
  if (chapter.where !== 'banshan' || !canLeaveInn()) return;
  const first = chapter.beat === 'ready';
  chapter.where = 'yudao';
  if (first) chapter.beat = 'road';
  const lineId = chapter.fork === 'together' ? 'road-together-0' : 'road-alone-0';
  return enterMap('yudao', { place: 'south' }).then(() => {
    if (first) playScript(lineId);
    if (!chapter.picked.tutorialOutInnSeen) {
      chapter.picked.tutorialOutInnSeen = true;
      requestOutInnTutorial();
    }
  });
}

export function returnInn() {
  if (chapter.where !== 'yudao') return;
  chapter.where = 'banshan';
  return enterMap('banshan', { place: 'door' });
}

export function interact(id) {
  if (story.talkId) return;
  if (isCh9BossFightActiveFlag()) return; // Boss 战期间拦截热点与踩门，防止空格误开夜坐剧情或误踩门切走
  if (isCh7HanshuFightActiveFlag()) return; // 韩戍 Boss 战期间拦截热点与门牌，防误触剧情或切出战场
  if (openMapSupplyChest(id)) return; // 路边补给箱必须在第5~10章地图分流 return 之前处理，否则第6~10章全部点不开
  if (handleWorldExtraNpcInteract(id, chapter)) return; // 新增场景 NPC（夜市/来城/天都观）多分支闲聊与一次性赠礼
  if (id === MAZE_MAP_PICKUP.id) {
    pickupMazeMapScroll(chapter, combat);
    return;
  }
  if (id === STAR_PLATE_SPOT_ID) {
    startStarPlateEvent(chapter, playLines, combat);
    return;
  }
  if (id === XIE_CLOUDROAD_HOTSPOT_ID) {
    interactXieCloudroadFarewell(chapter, playLines);
    return;
  }
  if (HIDDEN_CHEST_BY_ID[id]) {
    // 后期各图隐秘角落木宝箱：统一在此处理，避免被 ch5~ch10 各自的章节交互分流提前吞掉
    const cfg = HIDDEN_CHEST_BY_ID[id];
    if (cfg.requireFlag && !chapter.picked[cfg.requireFlag]) {
      combat.toast = '这只木箱封在血纹碑门后面——先解开挡路的血纹碑门再来开';
      combat.toastAge = 3.4;
      return;
    }
    if (getMapId() === cfg.mapId || chapter.where === cfg.mapId) openHiddenChest(id);
    return;
  }
  if (ACCESSORY_CHEST_BY_ID[id]) {
    openAccessoryChest(id);
    return;
  }
  if (typeof id === 'string' && id.startsWith('mbGate:')) {
    openBloodGateByInteract(id.slice(7));
    return;
  }
  if (id === 'mazeZangmenTomb') {
    startZangmenTombScene();
    return;
  }
  if (isLegacyCh6MapInCh9Progress()) {
    // 已进入第九程（旧档落在 ch6-* 图）时，严禁触发任何第六章旧剧情/下井/去夜市门，只放行回第九程
    if (id === 'ch9ReturnFromLegacyCh6') ch9InteractSync(id);
    return;
  }
  if (CH8_MAP_IDS.has(getMapId())) { ensureCh8Providers(); ch8InteractSync(id); return; }
  if (CH10_MAP_IDS.has(getMapId()) || CH10_GATE_HOTSPOTS.has(id) || (typeof id === 'string' && id.startsWith('ch10'))) { ch10InteractSync(id); return; }
  if (CH9_MAP_IDS.has(getMapId()) || CH9_GATE_HOTSPOTS.has(id) || (typeof id === 'string' && id.startsWith('ch9'))) { ch9InteractSync(id); return; }
  if (id === 'toDoorStreet') { leaveStairToStreet(); return; }
  if (id === 'toWellStair') { leaveStreetToStair(); return; }
  if (id === 'toGatehouse') { leaveStreetToGate(); return; }
  if (id === 'backDoorStreet') { leaveGateToStreet(); return; }
  if (id === 'toCloudroad') return leaveMarketBToCloudroad();
  if (id === 'toNightroadDown') { leaveTingfengToNightroad(); return; }
  if (id === 'backTingfengFromRoad') { leaveNightroadToTingfeng(); return; }
  if (id === 'toMarketA') { leaveNightroad(); return; }
  if (id === 'toNightroad') { leaveMarketAToRoad(); return; }
  if (id === 'toMarketB') { leaveMarketAToB(); return; }
  if (id === 'backMarketA') { leaveMarketBToA(); return; }
  if (id === 'backMarket') return returnMarketBFromCloudroad();
  if (handleCh5EventInteract(id)) return;
  if (CH5_SPOT_IDS.has(id)) { interactCh5(id); return; }
  if (typeof id === 'string' && id.startsWith('ch7')) { interactCh7(id); return; }
  if (typeof id === 'string' && id.startsWith('ch6')) { interactCh6(id); return; }
  if (id === 'wanning') {
    if ((chapter.where === 'ch7-gate' || getMapId() === 'ch7-gate') && tryPlayWanshuNotesEcho()) return;
    if (chapter.where === 'bujian') {
      // 晚宁提示严格按谢孤鸿是否已登场分阶段：beat=rite（含三符拆完但未走近触发 envoy-7）时谢还没在村口挡住仙使，
      // 不提「谢孤鸿用身子卡住村口」和「请山台」；envoy-9 落下 beat=envoy 后才播原台词。
      if (chapter.beat === 'envoy') playScript('village-wan-envoy');
      else if (chapter.beat === 'rite' && chapter.seals >= 3) playScript('village-wan-seals-done');
      else if (chapter.beat === 'rite') playScript('village-wan-rite');
      else if (chapter.metQing && chapter.metDoor && !chapter.metTruth) playScript('village-truth-1');
      else if (chapter.metTruth) playScript('village-hold');
      else playScript('village-wan');
      return;
    }
    if (chapter.where === 'songjie') {
      talkSongWan();
      return;
    }
    if (chapter.beat === 'look') {
      // 喝过汤后找晚宁说话才进入姐姐上山的谈心与同行抉择；未喝汤时她仍提醒先喝汤
      if (chapter.soup) playScript('inn-after-1');
      else playScript('inn-wan-look');
    } else if (chapter.beat === 'sister') {
      // 若曾停在同行抉择菜单后中断，点晚宁可回到该抉择菜单继续选，不卡死
      playScript('inn-sister-3');
    } else if (chapter.beat === 'pack') playScript(chapter.fork === 'alone' ? 'inn-wan-pack-alone' : 'inn-wan-pack-together');
    else if (chapter.beat === 'ready') playScript(chapter.fork === 'together' ? 'inn-wan-ready-together' : 'inn-wan-ready-gone');
    else if (chapter.beat === 'road') playScript(chapter.cleared ? 'road-clear' : 'road-wan');
    else if (chapter.beat === 'clear') playScript('road-clear');
    return;
  }
  if (id === 'qingwu') {
    if (chapter.metQing) {
      playScript(chapter.beat === 'rite' || chapter.beat === 'envoy' ? 'qing-envoy' : 'qing-again');
      return;
    }
    playScript('qing-met-1');
    return;
  }
  if (id === 'threshold') {
    talkZhoubo();
    return;
  }
  if (id === 'asang') {
    talkAsang();
    return;
  }
  if (id === 'xiaoman') {
    talkXiaoman();
    return;
  }
  if (id === 'yard') {
    lookYard();
    return;
  }
  if (id === 'shaichang') {
    lookShaichang();
    return;
  }
  if (id === 'citang') {
    lookCitang();
    return;
  }
  if (id === 'well') {
    lookWell();
    return;
  }
  if (id === 'alley') {
    lookAlley();
    return;
  }
  if (id === 'bench') {
    takeShoesToBench();
    return;
  }
  if (id === 'needlePickup') {
    pickNeedle();
    return;
  }
  if (id === 'xie') {
    if (chapter.where === 'bujian') {
      if (!envoyStoryDone()) return;
      if (!chapter.xieAfterPlayed) {
        playScript('xie-after-1', () => playScriptWithCg('xie-after-12', 'ch3-xie-flashback', () => {
          chapter.xieAfterPlayed = true;
        }));
        return;
      }
      // 首次「早知道不见村 + 山应代价 + 前史闪回」已听过：再点改为问伤、白岑五十年前旧账与催上山的短聊，不重播 19 句与 CG
      facePointFrom(world.x, world.z, VILLAGE.xieDown.x, VILLAGE.xieDown.z, 0.14, 5.2);
      const nextHint = (chapter.askHeard || chapter.climbed)
        ? '请山的话你已经递到了。趁仙印还没改主意，收拾东西上天都观去——你姐姐那张灯帖，多拖一日便多一分险。'
        : '去村后请山台，把你要的跟山说清楚。我在这儿替你们看着山口，仙使再回来，我还能再挡他一挡。';
      playLines([
        ch7Bubble('xie-after-hurt-1', '', '', '界碑旁，谢孤鸿靠着碑沿坐着，右手按在胸口挨法印的地方。见你过来，他把酒葫芦往手边挪了挪，没硬撑着站起来。'),
        ch7Bubble('xie-after-hurt-2', '小武', '', '前辈，胸口那一掌……还撑得住么？方才白岑提五十年前——你以前就跟他交过手？'),
        ch7Bubble('xie-after-hurt-3', '谢孤鸿', publicUrl('/portraits/xie/xie.jpg'), '死不了。白岑那一掌留了分寸，他真正恼的是误了接引时辰，不是非要我的命。五十年前也是在这道界碑外，我拦过他一回，连阵边都没摸着就被掀翻了。'),
        ch7Bubble('xie-after-hurt-4', '谢孤鸿', publicUrl('/portraits/xie/xie.jpg'), '上一回输得不服气，这一回好歹把他拖到了误时。伤养两天就缓过来了，别在我身上耗工夫——' + nextHint),
      ]);
      return;
    }
    talkXie();
    return;
  }
  if (id === 'bound') {
    playScript('bound-1');
    return;
  }
  if (id === 'envoy') {
    if (chapter.beat === 'envoy') {
      playScript('envoy-again-1');
      return;
    }
    if (chapter.beat === 'rite') {
      playScript(chapter.seals >= 3 ? 'ch3-envoy-return-hint' : 'envoy-rite-wait');
      return;
    }
    playScript('envoy-1');
    return;
  }
  if (id === 'yardWoman') {
    playScript(chapter.metYard ? 'yard-woman-again' : 'yard-woman');
    chapter.metYard = true;
    return;
  }
  if (id === 'yardChild') {
    playScript(chapter.metYardChild ? 'yard-child-again' : 'yard-child');
    chapter.metYardChild = true;
    return;
  }
  if (id === 'beanWoman') {
    playScript('lane-beans');
    return;
  }
  if (id === 'chairMan') {
    playScript('lane-chair');
    return;
  }
  if (id === 'gateSitter') {
    playScript('lane-sitter');
    return;
  }
  if (id === 'stoneAlley') {
    playScript(chapter.calmedAlley ? 'stone-alley-calm' : 'stone-alley');
    chapter.calmedAlley = true;
    return;
  }
  if (id === 'stoneSlope') {
    playScript(chapter.calmedSlope ? 'stone-slope-calm' : 'stone-slope');
    chapter.calmedSlope = true;
    return;
  }
  if (id === 'stoneFoot') {
    playScript('stone-foot');
    return;
  }
  if (id === 'seal-gate' || id === 'seal-road' || id === 'seal-slope') {
    breakSeal(id);
    return;
  }
  if (id === 'edgeBack') {
    returnFromEdge();
    return;
  }
  if (id === 'toEdge') {
    enterEdge();
    return;
  }
  if (id === 'edgeTrail') {
    leaveEdgeNorth();
    return;
  }
  if (id === 'rain') {
    playScript('inn-rain');
    return;
  }
  if (id === 'window') {
    playScript('inn-window');
    return;
  }
  if (id === 'innLook') {
    playScript('inn-look');
    return;
  }
  if (id === 'stovefire') {
    playScript(chapter.beat === 'pack' ? 'inn-stovepot' : 'inn-stovefire');
    return;
  }
  if (id === 'stovepot') {
    playScript('inn-stovepot');
    return;
  }
  if (id === 'cloth') {
    playScript('inn-cloth');
    return;
  }
  if (id === 'ledger') {
    playScript('inn-ledger');
    return;
  }
  if (id === 'woodpile') {
    playScript('inn-woodpile');
    return;
  }
  if (id === 'roadSign') {
    playScript('road-sign-1');
    return;
  }
  if (id === 'roadPine') {
    takeOnce('roadPine', 'pineNeedle', '松针');
    playScript('road-pine-1');
    return;
  }
  if (id === 'roadBeasts') {
    if (!chapter.roadMoss) {
      chapter.roadMoss = true;
      playScript('road-beasts-1');
    } else if (!chapter.roadMite) {
      chapter.roadMite = true;
      playScript('road-beasts-5');
    } else if (!chapter.roadWraith) {
      chapter.roadWraith = true;
      playScript('road-beasts-10');
    } else {
      playScript('road-beasts-14');
    }
    return;
  }
  if (id === 'zhou') {
    talkZhou();
    return;
  }
  if (id === 'zhouSalt') {
    if (!chapter.zhouSalt) playScript('zhou-salt-1');
    return;
  }
  if (id === 'zhouOil') {
    if (!chapter.zhouOil) playScript('zhou-oil-1');
    return;
  }
  if (id === 'coldRice') {
    takeColdRice();
    return;
  }
  if (id === 'zhouBasket') {
    playScript('zhou-basket-1');
    return;
  }
  if (id === 'zhouRope') {
    playScript('zhou-rope-1');
    return;
  }
  if (id === 'qin') {
    talkQin();
    return;
  }
  if (id === 'steleHalf') {
    if (!chapter.qinStele && !chapter.qinDone) playScript('qin-stele-1');
    return;
  }
  if (id === 'fallenLog') {
    playScript('song-fallenlog');
    return;
  }
  if (id === 'songNeedles') {
    playScript('song-needles');
    return;
  }
  if (openChest(id)) return;
  if (id === 'fog') {
    lookFog();
    return;
  }
  if (id === 'qinTea') {
    restAtQin();
    return;
  }
  if (id === 'riceBowl') {
    if (chapter.picked.guestWokeWithRice === false) ch7Toast('石阶上只有一道淡淡的归途微光，没有留下旧碗——他是空着手听我们说完话才走的。');
    else playScript('song-guest-gone');
    return;
  }
  if (id === 'eastNeedle') {
    if (!chapter.picked.eastNeedle) takeOnce('eastNeedle', 'pineNeedle', '松针');
    return;
  }
  if (id === 'westMoss') {
    if (!chapter.picked.westMoss) takeOnce('westMoss', 'wetMoss', '湿苔');
    return;
  }
  if (id === 'songBeasts') {
    if (!chapter.songWraith) {
      chapter.songWraith = true;
      playScript('song-beasts-1');
    } else if (!chapter.songVine) {
      chapter.songVine = true;
      playScript('song-beasts-5');
    } else if (!chapter.songBug) {
      chapter.songBug = true;
      playScript('song-beasts-7');
    } else {
      playScript('song-beasts-4');
    }
    return;
  }
  if (id === 'soup') drinkSoup();
  else if (id === 'earring') lookEarring();
  else if (id === 'doorbed') lookDoor();
  else if (id === 'letter') takeLetter();
  else if (id === 'wait') finishPack();
  else if (id === 'exit') leaveInn();
  else if (id === 'backInn') returnInn();
  else if (id === 'toEast') leaveToEast();
  else if (id === 'toWest') leaveToWest();
  else if (id === 'backEast') returnFromEast();
  else if (id === 'backWest') returnFromWest();
  else if (id === 'plantain') lookPlantain();
  else if (id === 'mushroom') lookMushroom();
  else if (id === 'song') leaveRoad();
  else if (id === 'backRoad') returnRoad();
  else if (id === 'toVillage') leaveSong();
  else if (id === 'stele') {
    chapter.steleSeen = true;
    playScript(chapter.qinDone ? 'song-stele-done' : 'song-stele');
  }
  else if (id === 'hole') lookHole();
  else if (id === 'spring') {
    takeOnce('spring', 'water', '清水');
    playScript('song-spring');
  }
  else if (id === 'guest') talkGuest();
  else if (id === 'xie') talkXie();
  else if (id === 'edge') lookEdge();
  else if (id === 'backSong') returnSong();
  else if (id === 'toTrail') leaveVillage();
  else if (id === 'toHuangshan') leaveVillage();
  else if (id === 'backVillage') {
    if (chapter.where === 'huangshan' || getMapId() === 'huangshan') returnVillage();
    else returnFromLuanshi();
  }
  else if (id === 'backHuangshan') returnFromLuanshi();
  else if (id === 'backVillageTrail') returnVillage();
  else if (id === 'toLuanshiTrail') leaveHuangshan();
  else if (id === 'toTingfeng') leaveLuanshi();
  else if (id === 'backLuanshi') returnLuanshi();
  else if (id === 'toQingshan') leaveTingfeng();
  else if (id === 'backTingfeng') returnTingfeng();
  else if (id === 'peak') lookPeak();
  else if (id === 'ridgeCarve') playScript('ridge-carve');
  else if (id === 'ridgeSign') playScript(chapter.askCost ? 'ridge-sign-lost' : 'ridge-sign-1');
  else if (id === 'huangshanBloodSwordEgg') startBloodSwordEggScene();
  else if (id === 'huangshanSu7Car') startHuangshanSu7Scene();
  else if (id === 'lookStone') {
    if (!chapter.askLook) {
      chapter.askLook = true;
      playScript('ch4-look');
    } else playScript('ch4-look-again');
  }
  else if (id === 'wind1') {
    chapter.askWind1 = true;
    const echo1 = markWind();
    playScript(chapter.askCost ? 'ridge-sign-lost' : 'ch4-wind1', echo1 ? playWindAllEcho : undefined);
  }
  else if (id === 'wind2') {
    chapter.askWind2 = true;
    const echo2 = markWind();
    playScript(chapter.askCost ? 'ridge-sign-lost' : 'ch4-wind2', echo2 ? playWindAllEcho : undefined);
  }
  else if (id === 'wind3') {
    chapter.askWind3 = true;
    const echo3 = markWind();
    playScript(chapter.askCost ? 'ridge-sign-lost' : 'ch4-wind3', echo3 ? playWindAllEcho : undefined);
  }
  else if (id === 'brokenAsk') {
    chapter.askStele = true;
    playScript(chapter.askStone ? 'ch4-stone-again' : 'ch4-stele');
  }
  else if (id === 'askStone') {
    if (!chapter.askStele) playScript('ch4-stone-wait');
    else if (!chapter.askStone) {
      chapter.askStone = true;
      playScript('ch4-stone');
    } else playScript('ch4-stone-again');
  }
  else if (id === 'windDeck') {
    if (chapter.askHeard && !chapter.askDown) startAskDown();
    else if (chapter.askDown) playScript('ch4-down-again');
    else if (!chapter.askDeck) {
      chapter.askDeck = true;
      playScript('ch4-deck');
    } else playScript('ch4-deck-again');
  }
  else if (id === 'askFront') approachAsk();
  else if (id === 'askCenter') startVow();
}


export const CH7_GATE_IDS = ['toDoorStreet', 'toWellStair', 'toGatehouse', 'backDoorStreet'];
export const CH7_MAP_IDS = ['ch7-stair', 'ch7-street', 'ch7-gate'];

export function leaveStairToStreet() {
  chapter.where = 'ch7-street';
  const first = !chapter.picked.ch7StreetIntro;
  chapter.picked.ch7StreetIntro = true;
  return enterMap('ch7-street', { place: 'south' }).then(() => {
    if (first && !urlParam.bool('drill')) playScript('ch7-street-intro');
  });
}

export function leaveStreetToStair() {
  chapter.where = 'ch7-stair';
  return enterMap('ch7-stair', { place: 'north' });
}

export function leaveStreetToGate() {
  chapter.where = 'ch7-gate';
  return enterMap('ch7-gate', { place: 'south' });
}

export function leaveGateToStreet() {
  if (isCh7HanshuFightActiveFlag()) return Promise.resolve();
  chapter.where = 'ch7-street';
  return enterMap('ch7-street', { place: 'north' });
}

/** 供第六章末或测试从井底直接进第七章入口（石阶单向向下，不做 walking leave 回井）。 */
export function enterLaiChengFromWell() { return getCh6WellDescentApi().enterLaiChengFromWell(); }

function ch7Toast(text, age = 5.2) {
  combat.toast = text;
  combat.toastAge = age;
}

function giveSoupPot(n = 1) {
  combat.pots.hp = (combat.pots.hp || 0) + n;
}

/** 石六三处更点的顺序判定：更灯先亮、铺前→斜巷口→门楼边，不能乱。 */
function ch7WatchStep(pointNo) {
  if (chapter.ch7ShiliuLast) {
    ch7Toast('这一处更已经敲过了。空街里没有回声。');
    return;
  }
  if (!chapter.ch7ShiliuLamp) {
    ch7Toast('石六说过：“更灯先亮。”先去旧更铺点亮更灯、翻更簿。');
    return;
  }
  if (pointNo === 1) {
    if (chapter.ch7ShiliuP1) { ch7Toast('铺前这一处已经敲过了，去门底街斜巷口。'); return; }
    playScript('ch7-shiliu-p1');
    return;
  }
  if (pointNo === 2) {
    if (chapter.ch7ShiliuP2) { ch7Toast('斜巷口这一处已经敲过了，往门楼方向去。'); return; }
    if (!chapter.ch7ShiliuP1) { ch7Toast('更点不能乱：先在旧更铺前敲第一处，再来斜巷口。'); return; }
    playScript('ch7-shiliu-p2');
    return;
  }
  if (!chapter.ch7ShiliuP1 || !chapter.ch7ShiliuP2) {
    ch7Toast('顺序不能乱。三处更点从更铺往门楼走：先铺前，再斜巷口，最后在这里收梆。');
    return;
  }
  playScript('ch7-shiliu-p3', () => {
    ch7Toast('最后一遍更打完了。回旧更铺小柜，石六把东西留给了交班的人。', 6.0);
  });
}

/** 晚姝三札（更簿纸页、老灶暖碗、守门自述）都读过后，找晚宁可触发一次回应（跨组接口 ch7-wanshu-notes-after，非空保护，不吞标记）。 */
function tryPlayWanshuNotesEcho() {
  if (chapter.picked.ch7NotesEchoDone) return false;
  if (!chapter.picked.ch7WatchWanshuNote || !chapter.picked.ch7LaozaoWanshuNote || !chapter.picked.ch7WanshuWatchYears) return false;
  if (scriptChainIds('ch7-wanshu-notes-after').length === 0) return false;
  chapter.picked.ch7NotesEchoDone = true;
  playScript('ch7-wanshu-notes-after');
  return true;
}

function interactCh7(id) {
  switch (id) {
    /* ---- 古井石阶 / 来城入口 ---- */
    case 'ch7StairFoot':
      if (!chapter.ch7Entered) playScript('ch7-stair-arrive');
      else ch7Toast('脚下是来城的青石板。头顶井口的方向回不去，只能顺着街往里走。');
      return;
    case 'ch7ShaftGate':
      ch7Toast('单向铁栅在石阶上头落死了。从井里下来的人，回不去那条路。');
      return;
    case 'ch7AlleyWood':
      ch7Toast('巷子被木栅和塌下来的碎砖堵死了。栅后黑得看不见底，不像有路。');
      return;
    case 'ch7WellCircle':
      ch7Toast('井圈内壁全是湿苔，低头望下去只有黑，映不出天。这里离真正的地面已经太远了。');
      return;
    case 'ch7CityPlaque':
      ch7Toast('门洞上的旧石匾刻着两个字：“来城”。边角被潮气泡圆了，像在这里挂了很多年。');
      chapter.picked.ch7SawCity = true;
      return;

    /* ---- 门底街：生活痕迹与可选探索 ---- */
    case 'ch7Laundry':
      if (!chapter.picked.ch7SawLaundry) {
        chapter.picked.ch7SawLaundry = true;
        ch7Toast('衣服一直没干透。风从街口来，又绕回去。小武心里一动：“这里以前有人认真过日子。”', 6.5);
      } else {
        ch7Toast('洗到发白的短褂还是潮的，木夹夹在衣角，没有人来收。');
      }
      return;
    case 'ch7Abacus':
      if (!chapter.picked.ch7SawAbacus) {
        chapter.picked.ch7SawAbacus = true;
        ch7Toast('算盘停在某一档。摊开的账单最后一行写着：“明日再来取。”像掌柜只是被人叫走，很快就回来。', 6.5);
      } else {
        ch7Toast('账单上最后一行还是那四个字：明日再来取。');
      }
      return;
    case 'ch7Bowl':
      if (!chapter.picked.ch7SawBowl) {
        chapter.picked.ch7SawBowl = true;
        ch7Toast('碗是空的，碗沿干净，像每天都有人收去洗。青芜轻声：“这里离食肆不远。饭香以前一定闻得到。”', 6.5);
      } else {
        ch7Toast('小凳上的粗碗擦得很干净。门缝里塞着的旧纸，也没有人去抽。');
      }
      return;
    case 'ch7Lamp':
      chapter.picked.ch7SawLamp = true;
      ch7Toast('灯油快没了。可它还没灭。灯芯只剩很短一截，光晕压在冷青色的石板上。灯座底沿刻着一排极浅的小竖道，密密麻麻——像是谁怕忘了日子，又不敢记在明处。', 8.0);
      return;
    case 'ch7Notice':
      ch7Toast('告示纸已经脆了，手写的字被人一遍遍描过：“夜后闭门。旧城门侧，勿近。更响三遍，各归各屋。”', 6.5);
      return;
    case 'ch7Ghost':
      if (!chapter.picked.ch7SawGhosts) {
        chapter.picked.ch7SawGhosts = true;
        playScript('ch7-street-intro');
      } else {
        ch7Toast('他闭着眼，像只是站着打了个盹。你放轻脚步绕开他，没有碰。');
      }
      return;
    case 'ch7Mail':
      if (chapter.picked.ch7FoundCityMail || combat.ownedArmor?.cityMail) {
        ch7Toast('柜后的旧甲已经拿走了。铁箱上只剩一层薄灰。');
      } else {
        chapter.picked.ch7FoundCityMail = true;
        grantArmor('cityMail');
        ch7Toast('柜台后压着一件叠好的旧甲：铁片薄，擦净仍能穿，胸口有一道旧凹痕。获得【来城旧甲】。', 6.0);
      }
      return;
    case 'ch7CoinJar':
      if (!chapter.picked.ch7CoinJar) {
        chapter.picked.ch7CoinJar = true;
        giveMat('coin', 4);
        ch7Toast('陶罐底下藏着 4 枚旧铜钱，锈成了褐色。市井小铺不认灵砂，也许还有人认这个。', 5.2);
      } else {
        ch7Toast('装铜钱的陶罐已经空了。');
      }
      return;

    /* ---- 无名食肆：歇脚、凉饭、老灶 ---- */
    case 'ch7FoodDoor':
      ch7Toast('没有招牌的食肆，门帘被烟熏得发黑。推门能进，外厅两张旧桌，后厨有老灶，后门通柴院。', 5.2);
      return;
    case 'ch7FoodRest':
      if (chapter.ch7FoodRested) {
        if (chapter.ch7SistersTalked && !chapter.picked.ch7LaozaoWanshuNote && !story.talkId) {
          chapter.picked.ch7LaozaoWanshuNote = true;
          playScript('ch7-laozao-wanshu-bowl');
          return;
        }
        ch7Toast('在旧桌边坐过一会儿了。冷屋里那一点底火的热气，让人能接着往下走。');
      } else if (chapter.ch7SistersTalked) {
        // 晚姝立绘在 ch7-gate 门楼守着，不在这间食肆现场走动：播无「她走进后厨」走位冲突的内联歇脚段
        chapter.ch7FoodRested = true;
        playLines([
          ch7Bubble('narr', '旁白', '', '烟熏黑的布帘掀开，两张旧桌落着薄灰，后厨灶膛里还剩一点没断透的底火。晚姝留在门楼石灯下守门，并没有跟进食肆。'),
          ch7Bubble('xiaowu', '小武', '', '先坐下暖暖手吧。火虽不大，烤一会儿指尖就不僵了。'),
          ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '这桌子擦得这么干净……以前在这儿吃饭的人，大概总盼着下一顿还能凑齐一桌。'),
          ch7Bubble('narr', '旁白', '', '小武捏着烤暖的粗碗，指尖顿了一下。他也想起一张饭桌——从前总嫌厨房里油烟大、嫌有人一遍遍地催，如今连那声「吃饭了，快回来」的尾音，都要屏住气才敢去回想。'),
          ch7Bubble('xiaowu', '小武', '', '……是啊。能凑齐一桌吃顿热饭，在哪儿都是顶要紧的事。'),
          ch7Bubble('qingwu', '青芜', QING_PORTRAIT_URL, '灶灰是新翻过的，柴添得很少，像怕火太旺惊动外头的魂。'),
          ch7Bubble('narr', '旁白', '', '后厨老灶往里看了一眼，没多言，只又往灶膛里塞了一根细柴。火星轻轻一跳，冷屋里总算有了点暖意。'),
        ], null);
      } else {
        ch7Toast('烟熏黑的布帘后头，两张旧桌、几条长凳，粗碗落着薄灰，后厨大灶冷着。现在还不是坐下歇脚的时候。', 6.2);
      }
      return;
    case 'ch7RiceTable':
      if (!chapter.ch7SistersTalked) {
        ch7Toast('靠窗的旧桌擦得很干净，只有旧痕。灶火还没起，这碗饭先别动。');
      } else if (hasRelic('rice') && !chapter.ch7RiceSentOff) {
        chapter.picked.usedRice = true; // 真正在灶口热过饭送旧客才记此旗标（区别于第二章无饭暖手也置 true 的 woke）
        playScript('ch7-rice-send');
      } else if (chapter.ch7RiceSentOff || chapter.picked.usedRice || chapter.picked.guestWokeWithRice === true) {
        playScript('ch7-rice-already');
      } else {
        playLines([
          ch7Bubble('narr', '旁白', '', '桌面上有一圈很久以前留下的汤渍，没有人在这里摆过热饭。晚宁垂眼看了那圈印子一会儿，轻轻摇头。'),
          ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '桌上还是空的。……该放下的那碗饭，不在今日这张桌上。'),
        ], null);
      }
      return;
    case 'ch7WoodPile':
      if (chapter.ch7StoveDone) {
        ch7Toast('檐下剩下的干柴盖着旧油布。灶火已经烧稳了，不用再添。');
      } else if (!chapter.ch7StoveWood) {
        chapter.ch7StoveWood = true;
        ch7Toast('油布下的干柴捆很轻，木头已经干了。抱回后厨灶膛前吧。');
      } else {
        ch7Toast('干柴已经抱在怀里了，回后厨找老灶拨灰添柴。');
      }
      return;
    case 'ch7Stove':
      if (!chapter.ch7StoveOpen) {
        playScript('ch7-stove-intro');
      } else if (!chapter.ch7StoveFire) {
        if (chapter.ch7StoveWood) playScript('ch7-stove-feed');
        else ch7Toast('灶灰厚，潮柴烧不着。老灶偏头看了看后门：“后院檐下还压着一小捆。没受潮。”');
      } else if (!chapter.ch7StoveDone) {
        playScript('ch7-stove-boil', () => {
          giveSoupPot(1);
          grantBuffItem('atkPowder', 1);
          ch7Toast('灶火稳稳烧起来了！老灶把热汤和一包药推过来：回血丹×1、【烈骨散】×1（旧铜钱可继续换汤换药）。', 6.5);
        });
      } else {
        // 老灶兑换：1 枚旧铜钱轮换换热汤（回血丹）、烈骨散、厚土膏
        if (matCount('coin') < 1) {
          ch7Toast('老灶看着灶边的旧碗：“有旧铜钱就搁碗里，给你换口热的。”（门底街铺子柜角的陶罐里还有旧铜钱）');
          return;
        }
        takeMat('coin', 1);
        const turn = (chapter.picked.ch7TradeCount || 0) % 3;
        chapter.picked.ch7TradeCount = (chapter.picked.ch7TradeCount || 0) + 1;
        if (turn === 0) {
          giveSoupPot(1);
          ch7Toast('老灶舀了一碗滚热的汤（回血丹×1，已放进背包）。', 4.2);
        } else if (turn === 1) {
          grantBuffItem('atkPowder', 1);
          ch7Toast('老灶从灶后摸出一小包药散（【烈骨散】×1）。', 4.2);
        } else {
          grantBuffItem('defOintment', 1);
          ch7Toast('老灶递来一罐擦伤用的药膏（【厚土膏】×1）。', 4.2);
        }
      }
      return;

    /* ---- 旧更巷：石六「最后一遍更」 ---- */
    case 'ch7Shiliu':
      if (chapter.ch7ShiliuLast) {
        ch7Toast('更巷里那点脚步声已经停了。');
      } else if (!chapter.ch7ShiliuOpen) {
        playScript('ch7-shiliu-intro');
      } else if (!chapter.ch7ShiliuLamp) {
        ch7Toast('石六晃了晃手里灭了的更灯：“灯也灭了。更铺里还有油……”去旧更铺小柜旁取灯油、翻更簿。');
      } else if (!chapter.ch7ShiliuP1) {
        ch7Toast('石六朝铺门前的更点抬了抬下巴：“先铺前。”');
      } else if (!chapter.ch7ShiliuP2) {
        ch7Toast('石六提着灯往巷外走：“下一处，斜巷口。”（去门底街旧更巷外的更点木架）');
      } else {
        ch7Toast('石六先往门楼方向去了：“最后一下，在门楼边、旧城门内侧收梆。别靠近门扇。”');
      }
      return;
    case 'ch7WatchLamp':
      if (!chapter.ch7ShiliuOpen) {
        ch7Toast('更簿摊在桌上，竖行写着更点次序：铺前、斜巷、旧城门内侧。最后一页只写了“最后一遍”，没有写时辰。巷子里传来“笃、笃”的梆子声。', 6.5);
      } else if (!chapter.ch7ShiliuLamp) {
        playScript('ch7-shiliu-lamp');
      } else if (chapter.ch7SistersTalked && chapter.ch7ShiliuLast && chapter.picked.ch7WatchWanshuNote) {
        // 石六已交班散去：重翻更簿改播纯旁白回响链（先判非空再置标记），不让带 shiliu speaker 的台词复活他
        if (!chapter.picked.ch7WatchAfterShiliuDone && scriptChainIds('ch7-watchbook-after-shiliu').length > 0) {
          chapter.picked.ch7WatchAfterShiliuDone = true;
          playScript('ch7-watchbook-after-shiliu');
        } else {
          playScript('ch7-watchbook-wanshu-page'); // 原链 when 带 flagNot: ch7ShiliuLast，石六开口句自动跳过
        }
      } else if (chapter.ch7SistersTalked && !chapter.picked.ch7WatchWanshuNote) {
        chapter.picked.ch7WatchWanshuNote = true;
        playScript('ch7-watchbook-wanshu-page');
      } else {
        ch7Toast('更灯已经点亮。次序：旧更铺前 → 门底街斜巷口 → 门楼边（旧城门内侧）。');
      }
      return;
    case 'ch7WatchChest':
      if (chapter.ch7ShiliuLast) {
        if (!chapter.picked.ch7ShiliuReward) {
          chapter.picked.ch7ShiliuReward = true;
          chapter.picked.ch7SideShiliuDone = true;
          grantBuffItem('defOintment', 1);
          giveMat('coin', 3);
          giveRelic('skillLie');
          ch7Toast('最后一遍更打完了。旧更铺小柜里留着一包【厚土膏】×1、3 枚旧铜钱，还有一本油布包着的【裂天剑诀】（已习得术法「裂天斩」，按 4 施展）。', 7.0);
        } else if (!hasRelic('skillLie')) {
          giveRelic('skillLie');
          ch7Toast('小柜夹层里还卡着一本薄剑谱——《裂天剑诀》（已习得术法「裂天斩」，按 4 施展）。', 6.0);
        } else {
          ch7Toast('更铺小柜已经空了。柜底压着一截磨亮的旧木梆。');
        }
      } else {
        ch7Toast('更铺的小柜用铁丝拧着：“交班后再开。”（先帮石六把最后一遍更打完）');
      }
      return;
    case 'ch7Point1':
      ch7WatchStep(1);
      return;
    case 'ch7Point2':
      ch7WatchStep(2);
      return;

    /* ---- 门楼内侧 · 守门台 · 旧城门 ---- */
    case 'ch7Wanshu':
      if (!chapter.ch7MetWanshu) {
        playScript('ch7-wanshu-meet', () => {
          if (!chapter.CH07_soul_restored) {
            ch7Toast('晚姝侧耳听了听门隙潮声：你押给山的半缕魂没散，正漂在门隙外侧的聚魂雾滩。想提前领回就去门边点「引魂旧石灯」（或先在门底街旧灯龛找护魂灯芯）；不做的话，去旧城门打韩戍前晚姝也会先为你引魂。', 10.0);
          }
        });
      } else if (chapter.ch7SistersTalked && !chapter.picked.ch7WanshuWatchYears && !story.talkId) {
        chapter.picked.ch7WanshuWatchYears = true;
        playScript('ch7-wanshu-watch-years', () => {
          ch7Toast('想多听她守门时的事：回门底街无名食肆再坐下歇歇脚，或翻翻旧更铺点亮后的更簿——老灶和石六都还记得她。', 8.5);
        });
      } else playScript('ch7-wanshu-again-1');
      return;
    case 'ch7Wanning':
      if (tryPlayWanshuNotesEcho()) return;
      if (!chapter.ch7MetWanshu) ch7Toast('晚宁：……是我姐。她的头发和衣服都没散，她还活着。');
      else if (!chapter.ch7FoodRested) ch7Toast('晚宁：你问我为什么下来了？……先听她说吧。说完去街上那间食肆坐坐。');
      else ch7Toast('晚宁：我不要她替我决定。可我也不把她一个人留在这儿。');
      return;
    case 'ch7Qingwu':
      playScript('ch7-qingwu-sense');
      return;
    case 'ch7DaisEye':
      ch7Toast('守门台石面被长年踩出浅凹，三道石环刻槽外还有三道裂纹。晚姝低声：“……别踩台心。歌只是让他们停一停，不是能关门的东西。”', 6.5);
      return;
    case 'ch7OldGate':
      // 旧城门是「查看门隙」热点，主线开打走 ch7RiftSurge（韩戍 Boss 战主线热点）。
      // 未相认时只播环境查看短剧，不让尚未相认的晚姝提前对晚宁说亲近话，也不消耗 ch7GateWarned；
      // 相认后先看门隙可听晚姝完整警告（含韩戍军令底细），听完不再强拉进 Boss 战。
      // ch7HoldDone / ch7HanshuDefeated 保留 startCh7Climax 自愈切图/续播过场，防中途离开或读档困在第7章。
      if (chapter.ch7SistersTalked) {
        if (chapter.picked.ch7HoldDone || chapter.picked.ch7HanshuDefeated) { startCh7Climax(); return; }
        if (!chapter.ch7GateWarned) { playScript('ch7-gate-warning'); return; }
        ch7Toast('旧城门关得死死的，门缝里渗出的风冷得扎手。韩戍就在门前守着——备好兵刃后，点门楼下「旧城门镇守玄甲残将·韩戍」主线热点迎战。', 7.0);
        return;
      }
      if (!chapter.picked.ch7GateInspected) {
        chapter.picked.ch7GateInspected = true;
        playScript('ch7-gate-inspect');
      } else {
        ch7Toast('旧城门纹丝不动，门环被摸得发亮。先去石灯那边跟灯下的白衣女人把话说开，再来查看这扇门。', 6.0);
      }
      return;
    case 'ch7Score':
      if (chapter.ch7GotScore || hasRelic('score')) {
        ch7Toast('旧调谱已经收好了。上面只是晚姝从前哄晚宁睡觉的调子，没有符纹，也没有神力。');
      } else if (chapter.ch7SistersTalked) {
        playScript('ch7-wanshu-score');
      } else {
        ch7Toast('石灯旁的石案上压着一张折痕很深的旧纸，写着简单的记调符号。灯下的人还在哼唱，先过去见她吧。');
      }
      return;
    case 'ch7Point3':
      ch7WatchStep(3);
      return;
    case 'ch7WestWell':
      ch7Toast('偏院的古井口结着白霜似的水垢。桶绳断在井沿上，断口很齐。');
      return;
    case 'ch7EastPavilion':
      ch7Toast('石亭柱子上刻着更夫画下的正字，一笔一笔，密密麻麻记到某一年就断了。');
      return;
    case 'ch7SmithLow':
      upgradeCh7WeaponFree();
      return;
    case 'ch7SmithHigh':
      upgradeCh7WeaponFree();
      return;
    case 'ch7SmithRare':
      upgradeCh7WeaponFree();
      return;
    case 'ch7Wick':
      if (!chapter.picked.ch7Wick) {
        chapter.picked.ch7Wick = true;
        playLines([
          ch7Bubble('narr', '旁白', '', '门檐下旧灯龛里堆着半截没点完的灯烛。青芜拨开灯花灰烬，从干燥的夹层里抽出一截用粗纸包着的灯芯——灯芯浸透了旧灯油，颜色温润，居然一点都没受潮。'),
          ch7Bubble('xiaowu', '小武', '', '这灯芯摸上去是暖的……拿来引魂，正好。'),
          ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '姐姐那边有一盏守门台旧石灯。把灯芯带回去装上去，就能早点把他的半条魂从雾滩引回来，不用硬拖到后半夜。'),
        ], () => ch7Toast('获得引魂材料：护魂灯芯（回门楼守门台点「为半魂引魂的旧石灯」可提前引魂；不做也会在主线高潮由晚姝保底引回）', 7.0));
      }
      return;
    case 'ch7SoulLamp':
      startSoulLampAtGate();
      return;
    case 'ch7RiftSurge':
      startCh7Climax();
      return;
    default:
      ch7Toast('这里安安静静的，像人刚走开不久。', 3.2);
  }
}

function ch7StairSpots() {
  const S = C7_STAIR.LORE_SPOTS;
  return [
    { id: 'toDoorStreet', label: '往门底街', ...hotspotOf('ch7-stair', 'toDoorStreet') },
    { id: 'ch7StairFoot', label: '石阶尽头', x: S.stairFoot.x, z: S.stairFoot.z },
    { id: 'ch7ShaftGate', label: '井口单向铁栅', x: S.shaftGate.x, z: S.shaftGate.z },
    { id: 'ch7CityPlaque', label: '“来城”门匾', x: S.cityPlaque.x, z: S.cityPlaque.z },
    { id: 'ch7AlleyWood', label: '封巷木栅', x: S.alleyWood.x, z: S.alleyWood.z },
    { id: 'ch7WellCircle', label: '侧院旧井', x: S.well.x, z: S.well.z },
  ];
}

/** 铁铺免费锻升顺序：木杖 -> 玄铁短戟 -> 霜华杖 -> 赤焰矛 -> 雷纹刀 -> 血棘魔剑（最高封顶血棘魔剑，不用铜钱）。 */
export function nextWeaponTierForUpgrade(weaponId = combat.weapon) {
  const order = WEAPON_ORDER;
  const last = order.indexOf('blood');
  if (weaponId === 'blood' || weaponId === 'zangmen') return null; // 血棘魔剑与葬门魔剑均封顶，绝不降级回落木杖
  const idx = order.indexOf(weaponId);
  if (idx < 0) return 'wood'; // 空手时先升到基础一档木杖
  return order[Math.min(last, idx + 1)] || null;
}

/** 免费把当前装备武器升一档并装备，不消耗任何铜钱/材料；已达血棘魔剑时不再变化。 */
export function upgradeCh7WeaponFree() {
  if (combat.weapon === 'zangmen') {
    ch7Toast('葬门魔剑非凡铁可锻，无须再升', 4.8);
    return false;
  }
  const next = nextWeaponTierForUpgrade(combat.weapon);
  if (!next || next === combat.weapon) {
    ch7Toast('这把武器已经锻到顶了（血棘魔剑为最高一档），不能再往上升了。', 4.8);
    return false;
  }
  const oldLabel = combat.weapon && WEAPON_ORDER.includes(combat.weapon) ? weaponDisplayName(combat.weapon) : '手中兵器';
  grantWeapon(next);
  equipWeapon(next);
  ch7Toast(`铁铺免费锻造：「${oldLabel}」已升一档为「${weaponDisplayName(next)}」，不花铜钱，已替你装备好！`, 5.8);
  return true;
}

function weaponDisplayName(id) {
  const names = { wood: '木质登山杖', iron: '玄铁短戟', frost: '霜华杖', ember: '赤焰矛', storm: '雷纹刀', blood: '血棘魔剑' };
  return names[id] || id;
}

function ch7StreetSpots() {
  const S = C7_STREET.LORE_SPOTS;
  const W = C7_STREET.SHILIU_SPOTS;
  const list = [
    { id: 'toWellStair', label: '回古井石阶', ...hotspotOf('ch7-street', 'toWellStair') },
    { id: 'toGatehouse', label: '往门楼内侧', ...hotspotOf('ch7-street', 'toGatehouse') },
    { id: 'ch7Laundry', label: '旧衣竹竿', x: S.laundry.x, z: S.laundry.z },
    { id: 'ch7Abacus', label: '旧铺算盘与账单', x: S.abacus.x, z: S.abacus.z },
    { id: 'ch7Bowl', label: '门口的小凳与旧碗', x: S.bowl.x, z: S.bowl.z },
    { id: 'ch7Lamp', label: '门檐下残灯', x: S.streetLamp.x, z: S.streetLamp.z },
    { id: 'ch7Notice', label: '旧木牌与告示', x: S.notice.x, z: S.notice.z },
    { id: 'ch7Ghost', label: '站着睡着的亡魂', x: -5.4, z: 63.5 },
    { id: 'ch7FoodRest', label: '无名食肆·歇脚', x: S.restTable.x, z: S.restTable.z },
    { id: 'ch7FoodDoor', label: '无名食肆', x: S.foodDoor.x, z: S.foodDoor.z },
    { id: 'ch7RiceTable', label: '食肆角落的空桌', x: S.emptyTable.x, z: S.emptyTable.z },
    { id: 'ch7Stove', label: chapter.ch7StoveDone ? '老灶（换汤换药）' : '后厨老灶', x: S.stove.x, z: S.stove.z },
    { id: 'ch7WoodPile', label: '檐下干柴', x: S.woodPile.x, z: S.woodPile.z },
    { id: 'ch7WatchLamp', label: chapter.ch7ShiliuLamp ? '更簿' : '旧更铺·更灯与更簿', x: W.watchLamp.x, z: W.watchLamp.z },
    { id: 'ch7WatchChest', label: '旧更铺小柜', x: W.watchChest.x, z: W.watchChest.z },
    { id: 'ch7Point1', label: '更点一·铺前', x: W.watchPoint1.x, z: W.watchPoint1.z },
    { id: 'ch7Point2', label: '更点二·斜巷口', x: W.watchPoint2.x, z: W.watchPoint2.z },
  ];
  if (!chapter.picked.ch7Wick) {
    list.push({ id: 'ch7Wick', label: '门檐下旧灯龛·找护魂灯芯（引魂支线）', x: S.streetLamp.x + 1.3, z: S.streetLamp.z + 0.3, reach: 3.0 });
  }
  if (!chapter.picked.ch7FoundCityMail && !combat.ownedArmor?.cityMail) {
    list.push({ id: 'ch7Mail', label: '柜后的旧甲（可选）', x: S.mailChest.x, z: S.mailChest.z, priority: 1 });
  }
  if (!chapter.picked.ch7CoinJar) {
    list.push({ id: 'ch7CoinJar', label: '柜角的旧陶罐', x: S.coinJar.x, z: S.coinJar.z });
  }
  // 铁铺三处锻造点：不用铜钱，免费把当前武器升一档（封顶血棘魔剑）
  const nextW = nextWeaponTierForUpgrade(combat.weapon);
  const tagNames = { ch7SmithLow: '铁铺外锻造台', ch7SmithHigh: '铁铺里间军械炉', ch7SmithRare: '铁铺黑木匣精锻' };
  for (const [id, tag] of [['ch7SmithLow', tagNames.ch7SmithLow], ['ch7SmithHigh', tagNames.ch7SmithHigh], ['ch7SmithRare', tagNames.ch7SmithRare]]) {
    const label = nextW ? `${tag}·免费升一档（→${weaponDisplayName(nextW)}）` : `${tag}·已满档封顶`;
    const posMap = { ch7SmithLow: [-3.2, 46.2], ch7SmithHigh: [-3.2, 53.6], ch7SmithRare: [-3.0, 59.6] };
    const [sx, sz] = posMap[id];
    list.push({ id, label, x: sx, z: sz, reach: 2.8, priority: 1 });
  }
  if (!chapter.ch7ShiliuLast) {
    list.push({ id: 'ch7Shiliu', label: '提灭灯的老更夫', x: C7_STREET.SHILIU_POS.x, z: C7_STREET.SHILIU_POS.z });
  }
  return list;
}

/** 三姐妹在 ch7-gate 的站位：和解后一起移步到旧城门门庭（GATE_TRI，靠近大门）；未谈完在原石灯处。 */
export function ch7GateCastPositions() {
  const S = C7_GATE.LORE_SPOTS;
  if (chapter.ch7SistersTalked || chapter.picked.ch7CinemaBooted || chapter.picked.ch7FallLiveBooted || chapter.picked.ch7HanshuDefeated) {
    return {
      wanshu: { x: GATE_TRI.wanshu.x, z: GATE_TRI.wanshu.z },
      wanning: { x: GATE_TRI.wanning.x, z: GATE_TRI.wanning.z },
      qingwu: { x: GATE_TRI.qingwu.x, z: GATE_TRI.qingwu.z },
    };
  }
  return {
    wanshu: { x: S.wanshu.x, z: S.wanshu.z },
    wanning: { x: S.wanning.x, z: S.wanning.z },
    qingwu: { x: S.qingwu.x, z: S.qingwu.z },
  };
}

function ch7GateSpots() {
  if (isCh7HanshuFightActiveFlag() || ch7Cinema.active) return [];
  const S = C7_GATE.LORE_SPOTS;
  const cp = ch7GateCastPositions();
  const list = [
    { id: 'backDoorStreet', label: '回门底街', ...hotspotOf('ch7-gate', 'backDoorStreet') },
    { id: 'ch7Wanshu', label: chapter.ch7MetWanshu ? '晚姝' : '灯下的白衣女人', x: cp.wanshu.x, z: cp.wanshu.z },
    { id: 'ch7Wanning', label: '晚宁', x: cp.wanning.x, z: cp.wanning.z },
    { id: 'ch7Qingwu', label: '青芜', x: cp.qingwu.x, z: cp.qingwu.z },
    { id: 'ch7DaisEye', label: '守门台石环', x: S.daisEye.x, z: S.daisEye.z },
    { id: 'ch7OldGate', label: '旧城门与门隙', x: S.oldGate.x, z: S.oldGate.z },
    { id: 'ch7Score', label: chapter.ch7GotScore ? '石灯石案' : '石案上的旧纸', x: S.scorePaper.x, z: S.scorePaper.z },
    { id: 'ch7Point3', label: '更点三·门楼边收梆', x: S.shiliuPoint3.x, z: S.shiliuPoint3.z },
    { id: 'ch7WestWell', label: '偏院古井', x: S.westWell.x, z: S.westWell.z },
    { id: 'ch7EastPavilion', label: '石亭刻字', x: S.eastPavilion.x, z: S.eastPavilion.z },
  ];
  // 补魂石灯：晚姝在哪灯热点就在哪（近处立绘同框）；姐妹和解后就在大门门庭她身边
  if (!chapter.CH07_soul_restored && !chapter.picked.ch7HoldDone && !chapter.picked.ch7HanshuDefeated) {
    const sx = chapter.ch7SistersTalked ? 4.6 : 1.4;
    const sz = chapter.ch7SistersTalked ? -33.4 : 14.2;
    list.push({ id: 'ch7SoulLamp', label: chapter.picked.ch7Wick ? '引魂旧石灯（装护魂灯芯 · 引回半魂）' : '引魂旧石灯（领回雾滩半魂 · 需灯芯灯引）', x: sx, z: sz, reach: 3.0, priority: 2 });
  }
  // 主线：旧城门门前的韩戍 Boss 战（亲手击杀）→ 死后接坠血海过场；出发点就在旧城门下，不在南边广场！
  if (chapter.ch7SistersTalked) {
    let label = '旧城门镇守玄甲残将·韩戍【Boss 战主线】';
    if (chapter.picked.ch7HoldDone) label = '门隙 · 前往血海【继续主线】';
    else if (chapter.picked.ch7HanshuDefeated) label = '门隙崩裂·坠入血海【继续主线】';
    else if (!chapter.CH07_soul_restored && needsStormBladeGift()) label = '旧城门镇守玄甲残将·韩戍【先引魂补半魂·赠雷纹刀】';
    else if (!chapter.CH07_soul_restored) label = '旧城门镇守玄甲残将·韩戍【先引魂补半魂，再亲手击败他】';
    else if (needsStormBladeGift()) label = '旧城门镇守玄甲残将·韩戍【领雷纹刀保底并开打】';
    list.push({ id: 'ch7RiftSurge', label, x: -3.6, z: -37.6, reach: 3.4, priority: 6 });
  }
  return list;
}


// —— 第七章：晚姝护魂灯芯支线 + 守门台异动实时 3D 过场动画入口（接 ch8-fall） ——

const WAN_PORTRAIT = publicUrl('/portraits/wanning/wanning.jpg');
const WSH_PORTRAIT = publicUrl('/portraits/wanshu/wanshu.jpg');

function ch7Bubble(id, name, portrait, text, aside = '') {
  return { id, name, portrait, text, aside, marks: null, scriptId: id, choices: null };
}

function computeCurrentSoulStage() {
  const hotspot = { x: chapter.ch7SistersTalked ? 4.6 : 1.4, z: chapter.ch7SistersTalked ? -33.4 : 14.2 };
  const wanshu = ch7GateCastPositions().wanshu;
  return computeSoulRiteStage(hotspot, wanshu);
}

/** 引魂机位与朝向：小武站在石灯外侧与晚姝隔灯对望，身体面朝晚姝/石灯（不背对晚姝），镜头取侧前 65° 机位三人同框。 */
function frameSoulRitualShot() {
  const st = computeCurrentSoulStage();
  const s = peekPlayerState();
  if (s?.pos) {
    s.pos.set(st.playerX, terrainHeight(st.playerX, st.playerZ), st.playerZ);
    if ('camEyeY' in s) s.camEyeY = s.pos.y + 1.55;
    s.yaw = st.bodyYaw;
    s.vel?.set?.(0, 0, 0);
    s.camYaw = st.camYaw;
    s.camPitch = st.camPitch;
    s.camDist = st.camDist;
    s.camSnap = true;
    world.x = s.pos.x;
    world.y = s.pos.y;
    world.z = s.pos.z;
  }
  world.yaw = st.bodyYaw;
  world.camYaw = st.camYaw;
}

function buildSoulReturnLines(advanceMode) {
  const intro = advanceMode
    ? [
        ch7Bubble('narr', '旁白', '', '护魂灯芯装进守门台旧石灯的那一瞬，浸过阳间灯油的灯芯先把魂火稳稳拢住，豆大的火苗不再晃了。晚姝看了一眼火苗的方向，侧耳听了听门隙里的潮声。'),
      ]
    : [
        ch7Bubble('narr', '旁白', '', '门隙潮声忽然往上一涌，晚姝扶着石灯的手猛地一紧。她偏过头，像在嘈杂的水声里听见了一根极细的线。'),
        ch7Bubble('wanshu', '晚姝', WSH_PORTRAIT, '等一下……潮声里有一缕魂在喊小武的名字。不属于来城的亡籍，可气息跟掌心里的山印是一样的。'),
      ];
  return [
    ...intro,
    ...(advanceMode ? [
      ch7Bubble('wanshu', '晚姝', WSH_PORTRAIT, '有这截浸过阳间灯油的灯芯做引，魂认的是灯不是潮，少受许多门隙风的撕扯——这法子，姐记下了。'),
    ] : []),
    ch7Bubble('wanshu', '晚姝', WSH_PORTRAIT, '它没散。你在请山台替我妹、替村里那些人求山的时候，把半条魂押给了山；它顺着山气沉到门隙外侧的聚魂雾滩，被潮声裹着在这儿漂。'),
    ch7Bubble('qingwu', '青芜', publicUrl('/portraits/qingwu/qingwu.jpg'), '怪不得他越往下走，掌心的印子越烫……原来它一直在这下面，认得他。'),
    ch7Bubble('wanshu', '晚姝', WSH_PORTRAIT, '宁宁，扶他把手心山印贴在旧石灯上——姐叫这缕魂认路，灯一亮它就回来了。'),
    ch7Bubble('narr', '旁白', '', '晚姝的手指在旧石灯上一字一字叩出那支哄睡的调子。灯焰由青白转成暖黄，一缕带着微光的孤魂顺着灯芯一点点攀上来，停在小武心口前，轻轻没入。'),
    ch7Bubble('wanshu', '晚姝', WSH_PORTRAIT, '你替我妹、替那村子的魂求山的时候，把半条魂押出去了。今天姐替你把它领回来。往后你身子完整了，才有力气去接晚宁回来。'),
    ch7Bubble('xiaowu', '小武', '', '……回来了。这回是真的回来了。姐——等我把晚宁也平平安安带回来，再当面谢你。'),
  ];
}

function startSoulLampAtGate() {
  frameSoulRitualShot();
  if (chapter.CH07_soul_restored) {
    ch7Toast('小武半魂已归体、固魂丹已断。门楼晚姝身旁的门隙潮涌处可推进守门台主线。', 4.5);
    return;
  }
  if (story.talkId) return;
  if (chapter.picked.ch7Wick) {
    beginSoulRite('wick');
    const needsBlade = needsStormBladeGift();
    const lines = needsBlade ? [...buildSoulReturnLines(true), ...buildBladeGiftLines()] : buildSoulReturnLines(true);
    playLines(lines, () => {
      chapter.picked.soulRiteWickUsed = true; // 标记通过护魂灯芯支线提前引魂（跨章持久化，血海提供专属回响）
      restoreHalfSoul();
      const gave = giveStormBladeGiftIfWeak();
      ch7Toast(gave
        ? '半魂归位 · 心口裂口愈合（固魂丹已收）！已装备晚姝的「雷纹刀」（足够打韩戍）；门底街铁铺顺路可免费升「血棘魔剑」，不去也不耽误。'
        : '半魂归位 · 心口裂口愈合（固魂丹已收，小武已恢复成完整的人）', 8.0);
    });
  } else {
    playLines([
      ch7Bubble('wanshu', '晚姝', WSH_PORTRAIT, '他那半条魂就漂在门隙外的聚魂雾滩。要把它稳稳引回来，最好有一截浸过阳间灯油的「护魂灯芯」做灯引——门底街门檐下那处旧灯龛里许有剩的。'),
      ch7Bubble('wanshu', '晚姝', WSH_PORTRAIT, '找不到也不碍事。等门上这阵潮退了，我借这盏石灯也定能把他引回来，总不叫他缺着半条魂去血海。'),
    ]);
  }
}

function startHanshuFightNow() {
  const ok = startHanshuBossBattle({ placePlayer: true });
  if (ok) {
    // 原 7 秒顶部 52 字长 toast 改走底部非阻塞窄字幕（无 speaker 短战术提示，自动消隐不挡 Boss 细血条）
    battleSay('', '躲开红圈和青色追魂火！撑不住点右上撤退练级，不扣东西。', {
      priority: 2,
      duration: 4.8,
      key: 'ch7-hanshu-open-tip',
    });
  }
  return ok;
}

/** 韩戍死后（或已击杀读档续玩）进入后段「晚宁推青芜坠血海」实时 3D 过场，结束接第八章。 */
export function startFallCinemaFlow() {
  if (chapter.picked.ch7HoldDone || ch7Cinema.active) return false;
  return startCh7Cinema({
    onFinish: () => {
      if (!chapter.CH07_soul_restored) restoreHalfSoul();
      chapter.picked.ch7HoldStep = 4;
      chapter.picked.ch7HoldDone = true;
      chapter.picked.ch7FallLiveDone = true;
      chapter.where = 'ch8-fall';
      playStoryFade('bloodsea', '', 1.2);
      return enterMap('ch8-fall', { place: 'top' }).then((m) => {
        const s = peekPlayerState();
        if (s) {
          s.camYaw = Math.PI;
          s.camPitch = 0.2;
          s.camSnap = true;
        }
        return m;
      });
    },
  });
}

const STORM_BLADE_ATK = 118; // WEAPONS.storm.atk（雷纹刀 118 → 铁铺免费升一档即血棘魔剑 blood 156）

function needsStormBladeGift() {
  return liveStats().weaponAtk < STORM_BLADE_ATK;
}

function buildBladeGiftLines() {
  return [
    ch7Bubble('narr', '旁白', '', '晚姝垂眼看见小武手里兵刃单薄，眉心轻轻一蹙。她从守门台旧兵器架下取出一只长条布匣，解开布扣——里面横着一把刀身刻满雷纹的长刀，刀脊上有细碎的电光顺着纹路游走。'),
    ch7Bubble('wanshu', '晚姝', WSH_PORTRAIT, '这把雷纹刀是我守门那些年使的，刀沉、劲直，劈过潮里爬上来的阴祟。你拿去使——它够分量陪你过韩戍这一关。城门口铁匠铺还认这把旧刀，你日后在街里若碰见了，让他们免费锻一档，还能把它升成「血棘魔剑」。'),
    ch7Bubble('xiaowu', '小武', '', '雷纹刀……好，刀我收下了。韩戍守他的死规矩，咱们走咱们要走的活路——这一战，就拿它打！'),
  ];
}

function giveStormBladeGiftIfWeak() {
  if (!needsStormBladeGift()) return false;
  grantWeapon('storm');
  equipWeapon('storm');
  return true;
}

function buildPreBossSoulLines(includeBladeGift = false) {
  // 主线保底与灯芯支线同厚度：完整 8 句寻魂词；不赠刀时补一句战前提醒
  const soulLines = buildSoulReturnLines(false);
  if (includeBladeGift) return [...soulLines, ...buildBladeGiftLines()];
  const bridge = ch7Bubble('wanshu', '晚姝', WSH_PORTRAIT, '魂齐了！门隙的阴风压不住你了。韩戍认死军令，讲不通道理——当心他的长戈，别站地上的红圈，用你手里的刀真刀真枪打倒他！');
  return [...soulLines, bridge];
}

/**
 * 守门台主线：
 * - 未击败韩戍：先保底补全半魂（若未补），随后立刻进入真 3D Boss 战（玩家亲手打死韩戍）。
 * - 已击败韩戍但未播完过场：续播坠血海后段实时过场。
 */
function startCh7Climax() {
  if (chapter.where !== 'ch7-gate' && getMapId() !== 'ch7-gate') return;
  if (!chapter.ch7SistersTalked) {
    ch7Toast('先跟晚姝把话说开，再去旧城门。', 4.5);
    return;
  }
  if (story.talkId || ch7Cinema.active || isCh7HanshuFightActiveFlag()) return;
  if (chapter.picked.ch7HoldDone) {
    chapter.where = 'ch8-fall';
    return enterMap('ch8-fall', { place: 'top' });
  }
  if (chapter.picked.ch7HanshuDefeated) {
    return startFallCinemaFlow();
  }
  const needsBlade = needsStormBladeGift();
  if (chapter.CH07_soul_restored && !needsBlade) {
    return startHanshuFightNow();
  }
  // 引魂与镜头对准晚姝/石灯 → 播完补魂（若武器弱再赠雷纹刀作保底）→ 立即开打韩戍（铁铺升血棘魔剑非线性、顺路自愿）
  frameSoulRitualShot();
  const lines = chapter.CH07_soul_restored ? buildBladeGiftLines() : buildPreBossSoulLines(needsBlade);
  if (!chapter.CH07_soul_restored) beginSoulRite('preboss');
  playLines(lines, () => {
    if (!chapter.CH07_soul_restored) restoreHalfSoul();
    const gave = giveStormBladeGiftIfWeak();
    if (gave) {
      ch7Toast('已装备「雷纹刀」（足够迎战韩戍）。门底街铁铺可免费升「血棘魔剑」，非必经，顺路自去即可。', 4.5);
    }
    startHanshuFightNow();
  });
}

bindCh7BossDeps({
  peekPlayerState,
  resolvePlayerObstacles: (x, z) => resolveCh7GateObstacles(x, z),
  onBossKilled: () => {
    chapter.picked.ch7HanshuDefeated = true;
    if (!chapter.picked.ch7HanshuXpGiven) {
      chapter.picked.ch7HanshuXpGiven = true;
      gainXp(10000);
    }
  },
  onStartFallCinema: () => {
    startFallCinemaFlow();
  },
  onRetreat: () => {
    ch7Toast('已退回门庭安全处。打不过就去练级换装备：山道、村界外、乱石坡和外圈阴兵都会掉好兵器，多刷几轮经验升上去再来！', 8.0);
  },
});

/* =====================================================================
 * 第六章 · 天都峰·天都观：探索旁白、观星台/祭器库/戒律廊线索、两条灯支线、
 * 井壁山纹玉片滑石门与单向石阶下井转场（全程不加音效，fade 只用黑场 'night'）。
 * ===================================================================== */
export const ch6Flow = {
  gateEnterPending: false,
  wellDescendBusy: false,
};

let ch6GateMotivePlayed = false;

function ch6Toast(text, age = 5.2) {
  combat.toast = text;
  combat.toastAge = age;
}

/** 云海长路白石山门 MapGate 的 onEnter：未过戒律问路则先演三问，答完由 pollCh6GateEnter 放行。 */
export function enterCloudroadGate() {
  if (chapter.ch6PassedGate || urlParam.bool('drill')) {
    ch6Flow.gateEnterPending = false;
    return leaveCloudroadToOuter();
  }
  ch6Flow.gateEnterPending = true;
  return interact('ch6GateSpirit');
}

export function pollCh6GateEnter() {
  if (ch6Flow.gateEnterPending && chapter.ch6PassedGate && !story.talkId) {
    ch6Flow.gateEnterPending = false;
    leaveCloudroadToOuter();
  }
}

/** 井壁旧门已移开后，触发下井同行与陆沉警告，随后黑雾一闪、黑场进第七章。 */
export function startWellDescent() { return getCh6WellDescentApi().startWellDescent(); }

export function finishWellDescent() { return getCh6WellDescentApi().finishWellDescent(); }

function interactCh6WellGate() { return getCh6WellDescentApi().interactCh6WellGate(); }

function interactCh6(id) {
  switch (id) {
    case 'ch6RoadFork':
      playScript(chapter.ch6SawRoad ? 'ch6-road-fork-again' : 'ch6-road-fork-1');
      return;
    case 'ch6PeakStele':
      playScript('ch6-peak-stele-1');
      return;
    case 'ch6GateStele':
      playScript('ch6-gate-stele-1');
      return;
    case 'ch6XieRoot':
      playScript('ch6-xie-root-1');
      return;
    case 'ch6GateSpirit':
      if (!chapter.ch6PassedGate) {
        if (!ch6GateMotivePlayed) {
          ch6GateMotivePlayed = true;
          playScript('ch6-motive-gate-1', () => playCh6GateRiddleWithCg());
        } else {
          playCh6GateRiddleWithCg();
        }
      } else ch6Toast('道童影已经让开石阶，山门的白石柱间安静得很。', 4.0);
      return;
    case 'ch6CloudWanning':
      playScript('ch6-cloud-wanning-1');
      return;
    case 'ch6CloudQingwu':
      playScript('ch6-cloud-qingwu-1');
      return;

    /* ---- 外院 ---- */
    case 'ch6Qinghe':
      if (chapter.ch6SideLamp === 'done' || chapter.ch6SideLampDone) {
        playLines([
          ch7Bubble('narr', '旁白', '', '清和从廊柱后探出半个脑袋，先往东侧旧木门的方向望了一眼。侧门灯龛里那团暖光还稳稳亮着，把门缝外的石阶照出一小截。'),
          ch7Bubble('qinghe', '清和', publicUrl('/portraits/qinghe/qinghe.jpg'), '侧门那盏灯这几晚都亮着，夜里起风也没灭。我把灯芯剪得小小的，师兄路过看了两回，什么也没多说。'),
          ch7Bubble('qinghe', '清和', publicUrl('/portraits/qinghe/qinghe.jpg'), '他不点破，就是默许了。……谢谢你们，我夜里总算不用老惦记门阶上有没有人摔着了。'),
        ], null);
        return;
      }
      if (!chapter.ch6MetQinghe) {
        // 原 greet 链 set 把 ch6SideLamp 写死 'open'：先记旧进度，playScript 同步 applyEffects 后立刻还原，不让 'oil'/'lit' 被冲回 'open'
        const prevLamp = chapter.ch6SideLamp;
        playScript('ch6-qinghe-greet-1');
        if (prevLamp && prevLamp !== 'open') chapter.ch6SideLamp = prevLamp;
        return;
      }
      if (chapter.ch6SideLamp === 'lit') { playScript('ch6-qinghe-thanks-1'); return; }
      if (chapter.ch6SideLamp === 'open') { playScript('ch6-qinghe-remind-oil-1'); return; }
      if (chapter.ch6SideLamp === 'oil') { playScript('ch6-qinghe-remind-door-1'); return; }
      playScript('ch6-qinghe-daily-1');
      return;
    case 'ch6SideDoorLamp':
      if (chapter.ch6SideLamp === 'oil') { playScript('ch6-side-lamp-light-1'); return; }
      if (chapter.ch6SideLamp === 'lit' || chapter.ch6SideLamp === 'done') {
        ch6Toast('侧门灯龛里的灯亮着，暖暖地照出一小截山道石阶。');
        return;
      }
      playScript('ch6-side-lamp-dry-1');
      return;
    case 'ch6Bell':
      ch6Toast('钟亭的铜钟覆着薄灰，钟槌用旧布条缠着，像很久没人敲过。', 5.5);
      return;
    case 'ch6StarSteles':
      playScript('ch6-star-steles-1');
      return;
    case 'ch6ArmoryItems':
      playScript('ch6-armory-items-1');
      return;
    case 'ch6WoodHorse':
      playScript('ch6-armory-horse-1');
      return;
    case 'ch6OuterWanning':
      playScript('ch6-outer-wanning-1');
      return;
    case 'ch6OuterQingwu':
      playScript('ch6-outer-qingwu-1');
      return;
    case 'ch6PatrolSenior':
      if (!chapter.ch6MetPatrolSenior) {
        playScript(chapter.ch6SideLampDone ? 'ch6-patrol-lamp-1' : 'ch6-patrol-1');
        return;
      }
      if (chapter.ch6SideLampDone && !chapter.ch6PatrolLampNoted) {
        playScript('ch6-patrol-lamp-after-1');
        return;
      }
      playScript('ch6-patrol-daily-1');
      return;
    case 'ch6ArchiveAttendant':
      playScript(chapter.ch6MetArchiveAttendant ? 'ch6-archive-daily-1' : 'ch6-archive-1');
      return;

    /* ---- 内院 ---- */
    case 'ch6Commandment':
      playScript('ch6-commandments-1');
      return;
    case 'ch6PaperSlot':
      playScript('ch6-paper-slot-1');
      return;
    case 'ch6Luchen':
      if (!chapter.ch6AlchemyLearned) {
        // 主线新增：内院茶寮先跟老道人学「去芜存菁」药品合成秘方，秘方剧情自然播完才授予合成资格，随后紧接原陆沉名册主线
        playScript('ch6-alchemy-learn-1', () => {
          chapter.ch6AlchemyLearned = true;
          if (!chapter.ch6MetLuchen) playScript('ch6-luchen-tea-1', () => playScript('ch6-luchen-reveal-1'));
        });
      } else if (!chapter.ch6MetLuchen) {
        // 原链先讲完旧约与覆名规则（保留 ch6MetLuchen 语义），紧接正面点破原本写的是晚宁、井下去的是来城
        playScript('ch6-luchen-tea-1', () => playScript('ch6-luchen-reveal-1'));
      } else {
        playScript('ch6-luchen-again-1');
      }
      return;
    case 'ch6OilRack':
      if (chapter.ch6SideLamp === '' && chapter.picked.ch6OilTaken) chapter.ch6SideLamp = 'oil';
      if (chapter.ch6SideLamp === 'oil') {
        ch6Toast('小灯油壶已经取下了，送到外院东侧旧木门的灯龛去。');
        return;
      }
      if (chapter.ch6SideLamp === 'lit' || chapter.ch6SideLamp === 'done') {
        ch6Toast('铜壶里还剩小半壶灯油，壶身的灰被擦掉了。');
        return;
      }
      chapter.picked.ch6OilTaken = true;
      playScript('ch6-oil-take-1');
      return;
    case 'ch6Ritual':
      playScript('ch6-ritual-court-1');
      return;
    case 'ch6SealedHall':
      playScript('ch6-sealed-hall-1');
      return;
    case 'ch6InnerWanning':
      playScript('ch6-inner-wanning-1');
      return;
    case 'ch6InnerQingwu':
      playScript('ch6-inner-qingwu-1');
      return;
    case 'ch6RegistryDeacon':
      if (chapter.picked.genshengPromise && !chapter.picked.genshengDone && scriptChainIds('ch6-fix-gensheng').length > 0) {
        playScript('ch6-fix-gensheng', () => { chapter.picked.genshengDone = true; });
        return;
      }
      playScript(chapter.ch6MetRegistryDeacon ? 'ch6-registry-daily-1' : 'ch6-registry-1');
      return;

    /* ---- 古井 ---- */
    case 'ch6Xuanyi': {
      if (chapter.ch6SideWell === 'done') { playScript('ch6-xuanyi-daily-1'); return; }
      const metXuanyi = Boolean(chapter.picked?.ch6XuanyiIntroSeen);
      if (!metXuanyi) {
        chapter.picked.ch6XuanyiIntroSeen = true;
        // 先拾叶/点灯再第一次跟玄一说话：补回初识托咐；若两件都已干完，紧接完整交付致谢
        if (chapter.ch6WellLampLit && chapter.ch6WellLeavesDone) playScript('ch6-xuanyi-intro-1', () => playScript('ch6-xuanyi-after-1'));
        else playScript('ch6-xuanyi-intro-1');
        return;
      }
      if (chapter.ch6WellLampLit && chapter.ch6WellLeavesDone) { playScript('ch6-xuanyi-after-1'); return; }
      playScript('ch6-xuanyi-remind-1');
      return;
    }
    case 'ch6WellLeaves':
      // 不走 playScript 启动时 applyEffects 即时 set：等玄一末句亲手把叶子递给小武、对话收尾回调才写 ch6WellLeavesDone 并发叶配饰入包
      if (!chapter.ch6WellLeavesDone) playScript('ch6-well-leaves-1', () => {
        chapter.ch6WellLeavesDone = true;
        if (!chapter.ch6SideWell) chapter.ch6SideWell = 'open';
        syncStoryRewards(); // 幂等发放玄一赠叶配饰 xuanyiLeaf 并弹出获得提示（此时对话已结束）
      });
      else ch6Toast('井边石缝里的湿落叶已经拾干净了，玄一把簸箕摆得很齐。');
      return;
    case 'ch6WellLampOil':
      if (!chapter.ch6WellLampLit) playScript('ch6-well-lamp-oil-1');
      else ch6Toast('井边旧石灯亮着，灯焰被井风吹得微微晃。');
      return;
    case 'ch6WellListen':
      playScript(chapter.ch6SongHeard ? 'ch6-well-water-vision-1' : 'ch6-well-song-1');
      return;
    case 'ch6WellWater':
      playScript(chapter.ch6SongHeard ? 'ch6-well-water-vision-1' : 'ch6-well-water-still-1');
      return;
    case 'ch6WellStairGate':
      interactCh6WellGate();
      return;
    case 'ch6WellStairGo':
      startWellDescent();
      return;
    case 'ch6WellWanning':
      playScript('ch6-well-wanning-1');
      return;
    case 'ch6WellQingwu':
      playScript('ch6-well-qingwu-1');
      return;
    default:
      ch6Toast('山里的风很冷，石头上只剩旧苔。', 3.4);
  }
}

function ch6Spots(mapId) {
  if (mapId === 'ch6-cloudroad') {
    const S = C6_CLOUD.LORE_SPOTS;
    const list = [
      { id: 'ch6RoadFork', label: '云雾山路岔口', x: S.fork.x, z: S.fork.z, reach: 3.0 },
      { id: 'ch6PeakStele', label: '断碑“天都峰”', x: S.stele.x, z: S.stele.z, reach: 3.0 },
      { id: 'ch6GateStele', label: '镇山碑与山门旧联（观规石碑）', x: S.gateStele.x, z: S.gateStele.z, reach: 3.2 },
      { id: 'ch6XieRoot', label: '老松根下的旧袍人影', x: S.xieRoot.x, z: S.xieRoot.z, reach: 3.0 },
      { id: 'ch6GateSpirit', label: chapter.ch6PassedGate ? '观门道童影（已放行）' : '观门道童影·戒律问路', x: S.spirit.x, z: S.spirit.z, reach: 3.4, priority: chapter.ch6PassedGate ? 0 : 1 },
      { id: 'ch6CloudWanning', label: '晚宁', x: S.wanning.x, z: S.wanning.z, reach: 2.4 },
      { id: 'ch6CloudQingwu', label: '青芜', x: S.qingwu.x, z: S.qingwu.z, reach: 2.4 },
    ];
    return list;
  }
  if (mapId === 'ch6-outer') {
    const S = C6_OUTER.LORE_SPOTS;
    return [
      { id: 'ch6Qinghe', label: chapter.ch6SideLamp === 'lit' && !chapter.ch6SideLampDone ? '清和（告诉他灯亮了）' : (chapter.ch6SideLamp === 'done' || chapter.ch6SideLampDone ? '小道童清和' : '小道童清和（问内院方向 / 灯支线）'), x: S.qinghe.x, z: S.qinghe.z, reach: 2.8, priority: 1 },
      { id: 'ch6PatrolSenior', label: '巡院师兄（问观里规矩）', x: S.patrolSenior.x, z: S.patrolSenior.z, reach: 2.6, priority: 1 },
      { id: 'ch6ArchiveAttendant', label: '管库弟子（问入城旧物）', x: S.archiveAttendant.x, z: S.archiveAttendant.z, reach: 2.6, priority: 1 },
      { id: 'ch6SideDoorLamp', label: chapter.ch6SideLamp === 'oil' ? '侧门灯座（添油点灯）' : '东侧门灯龛（清和支线·可选）', x: S.sideDoor.x, z: S.sideDoor.z, reach: 2.6 },
      { id: 'ch6StarSteles', label: '观星台旧碑（看“五十年一人”古训）', x: S.starSteles.x, z: S.starSteles.z, reach: 3.2 },
      { id: 'ch6ArmoryItems', label: '祭器库旧物（看往届入城者遗物）', x: S.armory.x, z: S.armory.z, reach: 2.6 },
      { id: 'ch6WoodHorse', label: '掉了漆的小木马（遗物细节）', x: S.woodHorse.x, z: S.woodHorse.z, reach: 2.2, priority: 1 },
      { id: 'ch6Bell', label: '旧钟亭铜钟（环境）', x: S.bell.x, z: S.bell.z, reach: 2.8 },
      { id: 'ch6OuterWanning', label: '晚宁', x: S.wanning.x, z: S.wanning.z, reach: 2.4 },
      { id: 'ch6OuterQingwu', label: '青芜', x: S.qingwu.x, z: S.qingwu.z, reach: 2.4 },
    ];
  }
  if (mapId === 'ch6-inner') {
    const S = C6_INNER.LORE_SPOTS;
    return [
      { id: 'ch6Commandment', label: '戒律廊刻字（看“不得私改祭名”）', x: S.commandment.x, z: S.commandment.z, reach: 3.0 },
      { id: 'ch6PaperSlot', label: chapter.ch6FoundRegisterPage ? '旧纸槽（名册副页已看过）' : '查名册副稿 · 旧纸槽（陆沉指认处）', x: S.paperSlot.x, z: S.paperSlot.z, reach: 2.8 },
      { id: 'ch6Luchen', label: chapter.ch6MetLuchen ? '再问陆沉（茶寮）' : '问名册真相 · 陆沉（茶寮主线）', x: S.luchen.x, z: S.luchen.z, reach: 2.8, priority: 1 },
      { id: 'ch6RegistryDeacon', label: '核档执事（问封关与仙印期限）', x: S.registryDeacon.x, z: S.registryDeacon.z, reach: 2.6, priority: 1 },
      { id: 'ch6OilRack', label: chapter.ch6SideLamp === 'open' || chapter.ch6SideLamp === '' ? '灶边旧灯油壶（清和支线·取灯油）' : '灶边灯油架（清和支线）', x: S.oilRack.x, z: S.oilRack.z, reach: 2.4 },
      { id: 'ch6Ritual', label: '中庭戒律阵石台（环境）', x: S.ritual.x, z: S.ritual.z, reach: 3.2 },
      { id: 'ch6SealedHall', label: '封门的旧殿（环境）', x: S.sealedHall.x, z: S.sealedHall.z, reach: 3.0 },
      { id: 'ch6InnerWanning', label: '晚宁', x: S.wanning.x, z: S.wanning.z, reach: 2.4 },
      { id: 'ch6InnerQingwu', label: '青芜', x: S.qingwu.x, z: S.qingwu.z, reach: 2.4 },
    ];
  }
  if (mapId === 'ch6-well') {
    const S = C6_WELL.LORE_SPOTS;
    const list = [
      { id: 'ch6Xuanyi', label: '守井道人玄一', x: S.xuanyi.x, z: S.xuanyi.z, reach: 2.8, priority: 1 },
      { id: 'ch6WellLeaves', label: chapter.ch6WellLeavesDone ? '拾净的井边' : '井边湿落叶（玄一支线·可选）', x: S.leaves.x, z: S.leaves.z, reach: 2.4 },
      { id: 'ch6WellLampOil', label: chapter.ch6WellLampLit ? '井边亮着的石灯' : '井边旧石灯（玄一支线·添油点灯）', x: S.wellLamp.x, z: S.wellLamp.z, reach: 2.8 },
      { id: 'ch6WellListen', label: chapter.ch6SongHeard ? '俯看井水（井底的人影）' : '俯身听井（井底有人在哼歌）', x: S.listen.x, z: S.listen.z, reach: 2.4 },
      { id: 'ch6WellWater', label: '观后祖井', x: S.wellWater.x, z: S.wellWater.z, reach: 3.4 },
      { id: 'ch6WellWanning', label: '晚宁', x: S.wanning.x, z: S.wanning.z, reach: 2.4 },
      { id: 'ch6WellQingwu', label: '青芜', x: S.qingwu.x, z: S.qingwu.z, reach: 2.4 },
    ];
    if (chapter.ch6WellOpened) {
      list.push({ id: 'ch6WellStairGo', label: '沿石阶下井，去来城（单向）', x: S.goDown.x, z: S.goDown.z, reach: 3.2, priority: 2 });
      list.push({ id: 'ch6WellStairGate', label: '井壁旧石阶', x: S.gate.x, z: S.gate.z, reach: 3.0 });
    } else {
      list.push({ id: 'ch6WellStairGate', label: '开井壁石门（去山下的来城）', x: S.gate.x, z: S.gate.z, reach: 3.4, priority: 1 });
    }
    return list;
  }
  return [];
}

export function leaveRoad() {
  if (chapter.where !== 'yudao' || !chapter.cleared) return;
  if (chapter.riceOnGround && !hasRelic('rice') && !chapter.riceAsked) {
    chapter.riceAsked = true;
    playScript('boss-rice-ask');
    return;
  }
  const first = chapter.beat !== 'song' && chapter.beat !== 'village';
  chapter.where = 'songjie';
  chapter.beat = 'song';
  return enterMap('songjie', { place: true }).then(() => {
    if (!first) return;
    playScript(chapter.fork === 'together' ? 'song-tog-1' : 'song-alone-1');
  });
}

export function leaveToEast() {
  if (chapter.where !== 'yudao') return;
  chapter.where = 'yudao-east';
  return enterMap('yudao-east', { place: 'west' });
}

export function returnFromEast() {
  if (chapter.where !== 'yudao-east') return;
  chapter.where = 'yudao';
  return enterMap('yudao', { place: 'east' });
}

export function leaveToWest() {
  if (chapter.where !== 'yudao') return;
  chapter.where = 'yudao-west';
  return enterMap('yudao-west', { place: 'east' });
}

export function returnFromWest() {
  if (chapter.where !== 'yudao-west') return;
  chapter.where = 'yudao';
  return enterMap('yudao', { place: 'west' });
}

/** 车前草/雨蘑菇按「背包是否已持有一株」防重：合成消耗掉后可回原处重采，不再被一次性 picked 永久锁死。 */
function harvested(flag, relic) {
  void flag;
  return Boolean(relic && hasRelic(relic));
}

function lookPlantain() {
  if (chapter.where !== 'yudao-east') return;
  if (harvested('plantain', 'plantain')) return;
  playScript('road-plantain');
}

function lookMushroom() {
  if (chapter.where !== 'yudao-west') return;
  if (harvested('mushroom', 'mushroom')) return;
  playScript('road-mushroom');
}

export function returnRoad() {
  if (chapter.where !== 'songjie') return;
  chapter.where = 'yudao';
  return enterMap('yudao', { place: 'north' });
}

export function leaveSong() {
  if (chapter.where !== 'songjie') return;
  if (chapter.woke == null) {
    combat.toast = '山坳里还有人站着。先过去看看。';
    combat.toastAge = 2.2;
    return;
  }
  if (!hasRelic('creed')) {
    combat.toast = '古松下还有人。先过去。';
    combat.toastAge = 2.2;
    return;
  }
  const first = chapter.beat !== 'hearth' && chapter.beat !== 'rite' && chapter.beat !== 'envoy' && chapter.beat !== 'village';
  chapter.where = 'bujian';
  if (first) chapter.beat = 'village';
  return enterMap('bujian', { place: true }).then(() => {
    if (first) playScript('village-1');
  });
}

/** 第五章三张地图之间的走路切换。剧情接入前先用它们串起来。 */
export const CH5_GATE_IDS = ['toMarketA', 'toNightroad', 'toMarketB', 'backMarketA'];

/** 第六章四张地图之间的走路切换（地图已接好，剧情台词后接）。 */
export const CH6_GATE_IDS = [
  'toCloudroad', 'backMarket', 'toOuter', 'backCloudroad', 'toInner', 'backOuter', 'toWell', 'backInner',
];

export function leaveMarketBToCloudroad() {
  chapter.where = 'ch6-cloudroad';
  if (chapter.CH05_found_market && !chapter.CH05_child_last_words && !urlParam.bool('drill')) {
    combat.toast = '夜市里还有些话没问完（岁街无名巷的孩子、灯街支线可再看）；想回去随时走南口「回云海夜市」。';
    combat.toastAge = 5.0;
  }
  return enterMap('ch6-cloudroad', { place: 'south' });
}

export function returnMarketBFromCloudroad() {
  chapter.where = 'ch5-market-b';
  return enterMap('ch5-market-b', { place: 'north' });
}

export function leaveCloudroadToOuter() {
  return enterMap('ch6-outer', { place: 'south' });
}

export function returnCloudroadFromOuter() {
  return enterMap('ch6-cloudroad', { place: 'north' });
}

export function leaveOuterToInner() {
  return enterMap('ch6-inner', { place: 'south' });
}

export function returnOuterFromInner() {
  return enterMap('ch6-outer', { place: 'north' });
}

export function leaveInnerToWell() {
  return enterMap('ch6-well', { place: 'south' });
}

export function returnInnerFromWell() {
  return enterMap('ch6-inner', { place: 'north' });
}

export function leaveNightroad() {
  chapter.where = 'ch5-market-a';
  return enterMap('ch5-market-a', { place: 'south' });
}

export function leaveMarketAToRoad() {
  chapter.where = 'ch5-nightroad';
  return enterMap('ch5-nightroad', { place: 'north' });
}

export function leaveMarketAToB() {
  chapter.where = 'ch5-market-b';
  return enterMap('ch5-market-b', { place: 'south' });
}

export function leaveMarketBToA() {
  chapter.where = 'ch5-market-a';
  return enterMap('ch5-market-a', { place: 'north' });
}

export function returnSong() {
  if (chapter.where !== 'bujian') return;
  chapter.where = 'songjie';
  return enterMap('songjie', { place: 'north' });
}

/** 拆符窗口：仙使现身落下三符后（beat=rite），或异常卡在 envoy 但符未拆完时。 */
export function riteOpen() {
  return chapter.beat === 'rite' || (chapter.beat === 'envoy' && chapter.seals < 3);
}

/** 仙使剧情是否已处理完：三符已拆尽且仙使主线演完（或玩家已上过山/请过山后从第四章走回来，同样保持放行不锁回程）。 */
export function envoyStoryDone() {
  if (chapter.seals < 3) return false;
  if (chapter.climbed || chapter.askHeard) return true;
  return chapter.beat === 'envoy' || chapter.beat === 'ask';
}

/** 不见村左口（村界外仙符）：只在拆符窗口开放去拆符；仙使了结后可回访，其他前期不可随便进入。 */
export function canEnterEdge() {
  return !story.talkId && (riteOpen() || envoyStoryDone());
}

/** 不见村右口（直通黄山步道）与村外北口去黄山步道：都必须等仙使剧情处理完。 */
export function canLeaveVillage() {
  return !story.talkId && envoyStoryDone();
}

export function canLeaveEdgeNorth() {
  return !story.talkId && envoyStoryDone();
}

function lockedRidgeScript() {
  if (chapter.seals < 3) return 'ch3-gate-ridge-locked-seals';
  return 'ch3-gate-ridge-locked-envoy';
}

export function enterEdge() {
  if (chapter.where !== 'bujian' && getMapId() !== 'bujian') return;
  if (!canEnterEdge()) {
    if (!story.talkId) playScript('ch3-gate-edge-locked');
    return;
  }
  chapter.where = 'bujian-edge';
  return enterMap('bujian-edge', { place: 'south' });
}

export function returnFromEdge() {
  if (chapter.where !== 'bujian-edge' && getMapId() !== 'bujian-edge') return;
  chapter.where = 'bujian';
  return enterMap('bujian', { place: 'edge' });
}

/** 仙符崩碎时取世界坐标（与 bujian-edge/heightfield.js 的 SEALS 对齐），用于就地播放技能素材库特效。 */
const EDGE_SEAL_POS = [[-6.5, 8], [7.2, 1], [0.4, -10]];

/** 兼容保留：村外北端是落石封死的死路不是出口（上山一律走不见村的「黄山步道」口）。 */
export function leaveEdgeNorth() {
  if (chapter.where !== 'bujian-edge' && getMapId() !== 'bujian-edge') return;
  if (!story.talkId) playScript('ch3-edge-north-blocked');
}

const QING_PORTRAIT_URL = publicUrl('/portraits/qingwu/qingwu.jpg');

/** 黄山最西北角血棘魔剑彩蛋：触发拔剑短戏，演出期间晚宁/青芜立牌站到剑龛旁同框，播完获得并装备血棘魔剑。 */
function startBloodSwordEggScene() {
  if (chapter.picked.ch4BloodSwordEggTaken || story.talkId) return;
  if (chapter.where !== 'huangshan' && getMapId() !== 'huangshan') return;
  const px = world.x, pz = world.z;
  chapter.bloodEggSceneActive = true;
  if (Math.hypot(px - BLOOD_EGG.x, pz - BLOOD_EGG.z) < 20) facePointFrom(px, pz, BLOOD_EGG.x, BLOOD_EGG.z, 0.13, 5.6);
  playLines([
    ch7Bubble('narr', '旁白', '', '石龛塌了半边，里头没供神像，只斜插着一把暗红的旧剑。剑刃上起了一排细密的倒刺，剑格上的红绳褪得只剩个灰粉色。'),
    ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '这地方连条正经路都没有，谁大老远背把剑供在这儿？'),
    ch7Bubble('narr', '旁白', '', '晚宁原本转身要走，瞥见剑柄上那个绳结，又停住了脚。'),
    ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '等等……那是守灯人系灯帖的结。我姐以前给我扎过一模一样的。'),
    ch7Bubble('narr', '旁白', '', '剑柄旧结底下压着一枚暗红的小印痕，纹路与剑格倒刺同出一脉。晚宁指尖在那旧结上停了停——那结法、那印子，都像是她们姐妹家里早年的旧物，不知怎的流落到了这里。'),
    ch7Bubble('qingwu', '青芜', QING_PORTRAIT_URL, '后面石头上有字，我擦擦。'),
    ch7Bubble('narr', '旁白', '', '青芜蹲下去，拿袖口蹭掉石背上的泥苔，露出四个刻得很深的字：「棘饮山血」。'),
    ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '名字怪晦气的。小武，别碰了，咱们回去。'),
    ch7Bubble('narr', '旁白', '', '小武已经攥住剑柄往上提。第一下纹丝不动，再一使劲，掌心那道山印猛地一烫。'),
    ch7Bubble('xiaowu', '小武', '', '嘶——烫手！'),
    ch7Bubble('narr', '旁白', '', '第三下剑身忽然一松，顺着他手劲拔了出来，带起一撮石屑。剑刃上的倒刺慢慢伏平，红光也暗了下去。'),
    ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '手伸过来。……没破。下次先问过我，再乱拔这些脏东西。'),
    ch7Bubble('qingwu', '青芜', QING_PORTRAIT_URL, '回去找点水冲冲剑上这些暗锈吧。它能认灯帖结，说不定以前也是守灯人用过的。'),
  ], () => {
    chapter.bloodEggSceneActive = false;
    chapter.picked.ch4BloodSwordEggTaken = true;
    grantWeapon('blood');
    equipWeapon('blood');
    ch7Toast('获得「血棘魔剑」（攻击 156），已自动装备。', 4.2);
  });
}

/**
 * 黄山支线「崖下铁车」：序言暴雨坠崖时，小武那辆青蓝 SU7 随他一同摔进了黄山步道西南林谷角。
 * - 触发：未拥有 SU7 且未完成本支线时，车一直停在 SU7_CORNER 角落，走近车侧热点按 F / 点提示按钮 / 点车触发；
 * - 对话：线性连播不带选项（菜单按钮恒 ≤3），只有完整播完最后一句才在 after 里发奖；
 * - 发奖：写 chapter.picked[SU7_CORNER.flag]（随 snapshotChapter 自动进存档）并 grantSu7()（saveStore 的 su7 字段持久化），
 *   同时把 vehicle 车位固定在原地角落坐标——玩家看到的车不挪窝，原地就能按 F 上车，在黄山步道按 V 可召到身边。
 */
export function startHuangshanSu7Scene() {
  if (chapter.picked[SU7_CORNER.flag] || hasSu7() || story.talkId) return;
  if (chapter.where !== 'huangshan' && getMapId() !== 'huangshan') return;
  const px = world.x, pz = world.z;
  if (Math.hypot(px - SU7_CORNER.x, pz - SU7_CORNER.z) < 24) facePointFrom(px, pz, SU7_CORNER.x, SU7_CORNER.z, 0.14, 5.6);
  playLines([
    ch7Bubble('narr', '旁白', '', '林谷深处没有路，车就停在一汪干泥中央，车头朝外，四个轮子都落在了实地上。青蓝色的车身糊了大半泥壳，雨水冲净的几块地方，还透着一点熟悉的亮。'),
    ch7Bubble('narr', '旁白', '', '车标还在，边角磕掉了一小块。前保险杠的缝里卡着几根断枝，雨刮器停在挡风玻璃半腰，没有归位。'),
    ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '这就是你清醒以后念叨过的那个……四个轮、不用喂草的铁车？'),
    ch7Bubble('xiaowu', '小武', '', '……是我的。'),
    ch7Bubble('narr', '旁白', '', '他走近两步蹲下去，用袖口擦右前车门下沿的泥。泥底下露出一道半指长的浅划痕，漆面白白的。'),
    ch7Bubble('xiaowu', '小武', '', '这道印是上次在服务区蹭柱子留下的，我嫌麻烦一直没补漆。错不了。'),
    ch7Bubble('narr', '旁白', '', '他手指顺着那道划痕往下走，停在车门把手上，好一会儿没拉动。'),
    ch7Bubble('xiaowu', '小武', '', '那天雨也是这么突然落下来的。前头有落石砸在路中间，我一脚把刹车踩死，轮胎全滑了。撞上护栏那一下，气囊直接弹出来糊在脸上。'),
    ch7Bubble('xiaowu', '小武', '', '接着山崖、树、灰白的天，一起翻过来。我醒过来的时候躺在湿泥里，手机黑屏。我一直以为车摔回了原来的世界，只有我被扔在这。'),
    ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '一个落在山那头，一个落在这道谷里。那道裂口把你吞进来的时候，连你这铁车也一块儿吞了。'),
    ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '车窗里头方向盘上鼓着一团白乎乎的，那是什么？'),
    ch7Bubble('xiaowu', '小武', '', '安全气囊。那天就是它弹出来把我接住了，人没受大伤……车却滚到了这儿。'),
    ch7Bubble('narr', '旁白', '', '他从裤袋里摸出那枚一直没丢的车钥匙，按了下去。车头大灯猛地一亮，车门锁轻轻弹开。他拉开车门坐进去，按了启动键。'),
    ch7Bubble('narr', '旁白', '', '车机屏幕闪了闪，亮了。电台里只剩沙沙的空白声，导航图铺开来也是一片空白，只有一枚蓝点定在原地，连一条画出来的路都没有。'),
    ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '……灯真亮了。它认你。'),
    ch7Bubble('xiaowu', '小武', '', '电还剩不少，能开。这片山道平缓些，我能开它走一段；遇上台阶陡路，咱们还是靠腿走。'),
    ch7Bubble('narr', '旁白', '', '他刚要把车钥匙揣回兜里，车机屏幕角落忽然浮起一道淡金色的细纹路，弯弯曲曲像道古符，一闪又隐进蓝光里。那纹路他认得——跟他在山缝里睁开眼时，掌心沾过的那点金印同出一源。'),
    ch7Bubble('xiaowu', '小武', '', '……跟着车一块儿从裂口里掉进来的，还有这道印。难怪方才在山道上，我心里一动就觉得能把它叫到跟前。它像一道「车契」，把这车和我拴在了一块儿。'),
    ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '那出了这道谷，到城里或观里，也能把它从巴掌大的印子里变出来？'),
    ch7Bubble('xiaowu', '小武', '', '不成。方才在窄坡上它就只亮了一半——这道车契得借着接着山缝的宽车辙才使得动。只有黄山这种宽山道，或者古时走惯了车马的宽门阶唤得醒它；窄街、石阶和人家门口，印子不应，车也展不开。'),
    ch7Bubble('wanning', '晚宁', WAN_PORTRAIT, '原来还得挑路。那你开慢些。我可不想刚在这谷里找着你，转头又去沟底捞你。'),
  ], () => {
    chapter.picked[SU7_CORNER.flag] = true;
    grantSu7();
    placeSu7At(SU7_CORNER.x, SU7_CORNER.z, SU7_CORNER.yaw);
    ch7Toast('找回你的青蓝 SU7：车就在原地。靠近按 F 上车；在黄山步道按 V 可召到身边。', 8.5);
  });
}

function enterHuangshan() {
  if (!chapter.needleTaken) {
    chapter.needleTaken = true;
    giveRelic('needle');
    // leaveVillage 需同步切图且不能抢占 ch4-trail-intro：未手动捡针时用非阻塞长 toast 演临出村拾针与青芜托付，口径同 needle-pick / relics
    if (envoyStoryDone()) {
      ch7Toast('临出村，你在界碑内侧断金丝旁拾起那枚旧银针收进怀里。青芜远远望着，轻声说：“你先替我收着吧，我拿着它总觉得被牵着线。”', 9);
    }
  }
  chapter.where = 'huangshan';
  const first = !chapter.huTrailSeen;
  chapter.huTrailSeen = true;
  return enterMap('huangshan', { place: 'south' }).then(() => {
    if (first) {
      playStoryFade('mist', '黄山步道', 1.8);
      playScript('ch4-trail-intro');
    }
  });
}

const SEAL_ORDER = ['seal-gate', 'seal-road', 'seal-slope'];

export function breakSeal(id) {
  if (chapter.where !== 'bujian-edge' && getMapId() !== 'bujian-edge') return;
  if (SEAL_ORDER[chapter.seals] !== id) {
    playScript('seal-wait');
    return;
  }
  const idx = chapter.seals;
  chapter.seals += 1;
  const [sx, sz] = EDGE_SEAL_POS[idx] || [0, 0];
  const sy = terrainHeight(sx, sz);
  // 就地播放素材库剑气斩与仙符崩碎金屑地裂（纯画面无音效）
  playStoryFx('seal-shatter', { x: sx, z: sz, y: sy, duration: 2.4 });
  const p = peekPlayerState();
  if (p?.pos) {
    playStoryFx('sword-qi-slash', { x: sx, z: sz, y: sy, fromX: p.pos.x, fromZ: p.pos.z, fromY: p.pos.y, duration: 1.6 });
  }
  if (chapter.seals < 3) {
    playScript(`seal-${chapter.seals}`);
    return;
  }
  return new Promise((resolve) => {
    playScript('seal-3', () => {
      // 留在村外，明确提示玩家自己走回不见村；走近仙使与谢孤鸿附近再由 noteEnvoyReturnWatch 触发冲突
      chapter.where = 'bujian-edge';
      combat.toast = '三处仙符已拆尽。顺着金色光点往南回不见村，到能看见仙使和谢孤鸿的地方触发剧情。';
      combat.toastAge = 7.0;
      resolve();
    });
  });
}

/** 仙使冲突接近触发的观察点（仙使在 (3.2,13.2)，谢孤鸿挡位 (2.85,11.5)，触发半径 12 米保证能看清两人动画又不必贴脸）。 */
const ENVOY_CLASH_FOCUS = { x: 2.0, z: 12.2, radius: 12 };

/**
 * 拆完三符后玩家自己从村外走回不见村：走到能清楚看见仙使与谢孤鸿的位置自动触发 env-7 冲突链。
 * 场景 useFrame 每帧调用；单测也可直接传坐标验证远近触发边界。返回 true 表示本帧触发了剧情。
 */
export function noteEnvoyReturnWatch(px = world.x, pz = world.z) {
  if (getMapId() !== 'bujian' || chapter.where !== 'bujian') return false;
  if (chapter.seals < 3 || chapter.beat !== 'rite' || story.talkId) return false;
  if (Math.hypot(px - ENVOY_CLASH_FOCUS.x, pz - ENVOY_CLASH_FOCUS.z) > ENVOY_CLASH_FOCUS.radius) return false;
  // 对准谢当前真实站位（开场 ready 站位 -3.3,11.6，而非冲刺后站位）与仙使 (3.2,13.2) 的真实中点：
  // 镜头直接架在两人正前方约 7.4m（靠 storyCamFocus 把注视中心放到两人中点），谢从一侧冲向另一侧护人的全程都在正中视野内
  const curXie = chapterView().xiePose;
  const zx = curXie ? curXie.x : VILLAGE.xie.x;
  const zz = curXie ? curXie.z : VILLAGE.xie.z;
  aimCameraAndBodyAt(px, pz, (VILLAGE.envoy.x + zx) / 2, (VILLAGE.envoy.z + zz) / 2, { pitch: 0.18, minDist: 7.4, maxDist: 8.2 });
  playScript('envoy-7');
  return true;
}

/** 让镜头与小武身体正对焦点：camYaw 按 Player 球面相机约定 atan2(px-tx, pz-tz)，身体 yaw 按 atan2(tx-px, tz-pz)。 */
function aimCameraAndBodyAt(px, pz, tx, tz, { pitch = 0.16, dist = null, minDist = 5.2, maxDist = 9.5 } = {}) {
  const s = peekPlayerState();
  const fx = s?.pos ? s.pos.x : px;
  const fz = s?.pos ? s.pos.z : pz;
  const camYaw = Math.atan2(fx - tx, fz - tz);
  const bodyYaw = Math.atan2(tx - fx, tz - fz);
  if (s) {
    s.camYaw = camYaw;
    s.camPitch = pitch;
    if (dist != null) s.camDist = dist;
    else s.camDist = Math.max(minDist, Math.min(maxDist, s.camDist || 7.4));
    s.yaw = bodyYaw;
    s.vel?.set(0, 0, 0);
    s.camSnap = true; // 镜头立即吸附到位，不靠慢插值错过开场冲刺动画
  }
  world.camYaw = camYaw;
  world.yaw = bodyYaw;
  // 戏台聚焦点：对话期间 Player 相机围绕该中点取景（而不是隔着十几米外的小武远望），对话结束自动清回跟随小武
  world.storyCamFocus = { x: tx, z: tz };
}

/** envoy-9「法印撞胸」时镜头转向仙使与谢孤鸿的真实新中点（此时谢已被打到界碑旁 xieDown，不再用开场旧站位）。 */
export function focusEnvoySealFrame(px = world.x, pz = world.z) {
  const v = chapterView();
  const ax = v.xiePose ? v.xiePose.x : VILLAGE.xieDown.x;
  const az = v.xiePose ? v.xiePose.z : VILLAGE.xieDown.z;
  const bx = VILLAGE.envoy.x;
  const bz = VILLAGE.envoy.z;
  const cx = (ax + bx) / 2;
  const cz = (az + bz) / 2;
  aimCameraAndBodyAt(px, pz, cx, cz, { pitch: 0.16, dist: 7.4 });
  return { x: cx, z: cz };
}

/** 不见村右口「黄山步道」：仙使主线处理完才放行，进入黄山步道而不是直跳第四章。 */
export function leaveVillage() {
  if (chapter.where !== 'bujian' && getMapId() !== 'bujian') return;
  if (!canLeaveVillage()) {
    if (!story.talkId) playScript(lockedRidgeScript());
    return;
  }
  return enterHuangshan();
}

/** 黄山步道北口 → 乱石坡（第四章请山道起点）；首次踏入乱石坡播 ch4-arrive 并记 climbed。 */
export function leaveHuangshan() {
  if (chapter.where !== 'huangshan' && getMapId() !== 'huangshan') return;
  if (story.talkId) return;
  chapter.where = 'ch4-luanshi';
  const first = !chapter.climbed;
  chapter.climbed = true;
  return enterMap('ch4-luanshi', { place: 'south' }).then(() => {
    if (first) playScript('ch4-arrive');
  });
}

/** 从黄山步道南口回不见村（落在右车道内侧安全点 land.trail）。 */
export function returnVillage() {
  if (chapter.where !== 'huangshan' && getMapId() !== 'huangshan') return;
  chapter.where = 'bujian';
  return enterMap('bujian', { place: 'trail' });
}

/** 从乱石坡南口回黄山步道（落在黄山步道北口内侧 land.north）。 */
export function returnFromLuanshi() {
  if (chapter.where !== 'ch4-luanshi' && getMapId() !== 'ch4-luanshi') return;
  chapter.where = 'huangshan';
  return enterMap('huangshan', { place: 'north' });
}

export function leaveLuanshi() {
  if (chapter.where !== 'ch4-luanshi') return;
  chapter.where = 'ch4-tingfeng';
  return enterMap('ch4-tingfeng', { place: 'south' });
}

export function returnLuanshi() {
  if (chapter.where !== 'ch4-tingfeng') return;
  chapter.where = 'ch4-luanshi';
  return enterMap('ch4-luanshi', { place: 'north' });
}

export function leaveTingfeng() {
  if (chapter.where !== 'ch4-tingfeng') return;
  chapter.where = 'ch4-qingshan';
  return enterMap('ch4-qingshan', { place: 'south' });
}

export function returnTingfeng() {
  if (chapter.where !== 'ch4-qingshan') return;
  chapter.where = 'ch4-tingfeng';
  return enterMap('ch4-tingfeng', { place: 'north' });
}

/** 半魂仍被山押着未归（请山抵押已收、晚姝尚未引回半魂）。固魂丹只能压住症状，不改变此状态。 */
export function isHalfSoulMissing() {
  return Boolean(chapter.askCost && !chapter.CH07_soul_restored);
}

/** 固魂丹药力是否仍在护着小武（已服丹、且尚未在来城补回半魂）。 */
export function hasSoulPillProtection() {
  return Boolean(chapter.CH05_soul_pill_taken && !chapter.CH07_soul_restored);
}

/** 道人赠固魂丹（一瓶三粒，当场服一粒、余两粒随身）。幂等，可反复兜底调用。 */
export function grantSoulPill() {
  const fresh = giveRelic('soulPill');
  chapter.CH05_soul_pill_taken = true;
  if (fresh) {
    combat.toast = '获得信物：固魂丹（已服一粒压住剧痛，余两粒在瓶中）';
    combat.toastAge = 4.5;
  }
  return fresh;
}

/** 第七程晚姝引魂补回后调用：半魂归体、裂口愈合，彻底恢复成完整的人（持久化旗标 CH07_soul_restored，并收回不再需要的固魂丹）。 */
export function restoreHalfSoul() {
  if (chapter.CH07_soul_restored) return false;
  chapter.CH07_soul_restored = true;
  takeRelic('soulPill'); // 半魂归位后彻底断药，不再需要固魂丹压着裂口
  combat.toast = '半魂归位，心口那股撕裂般的剧痛彻底消散了。';
  combat.toastAge = 4.5;
  return true;
}

/** 道人 B 版（暗中相护）接引落地对话：赠固魂丹先顶住伤势，讲清“只固不补”，再暗中把三人往夜市真相处引。 */
function buildEscortArrivalLines() {
  return [
    { id: 'narr', name: "", portrait: '', text: "青白剑光在湿木栈口一收。方才一路飞得太快，风刀子似的往领口里灌，小武落地时腿一软，晚宁和青芜一左一右把他架住了。道人收剑入鞘，先往栈道两头看了看，才压低声音开口。" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "这儿不是说话的地方。贫道守拙，是天都观外堂管灯帖过名的执事道人，奉法旨接守灯人家验引过帖——只送到这儿，峰顶观前落不得剑。" },
    { id: 'wanning', name: "晚宁", portrait: publicUrl('/portraits/wanning/wanning.jpg'), text: "落不得剑？我看你刚才御剑飞得挺自在，怎么偏把剑收在这儿？你既然是管灯帖的，我问你——十天前上山送灯帖的晚姝，现在人在哪儿？观里为什么留她？" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "令姐……在观里好着呢，就是旧库档册多，留她多核几日。你，别硬撑了——把手腕伸过来。" },
    { id: 'narr', name: "", portrait: '', text: "道人的目光落在小武脸上，两根手指搭上脉，没一会儿眉头就皱起来了。他从袖里摸出个小瓷瓶，倒出三粒青白药丸，拈了一粒递到小武手心里，把剩下两粒连瓶子一块塞过来。" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "吞下这粒。这是固魂丹，我自己搓的粗丸子——止痛，把你剩下的魂先稳住。瓶里余下两粒不可沿路乱服，先收在贴身处封好；到了来城聚魂雾滩引魂时，我自有引魂的法子教你把它们一并化开收束。" },
    { id: 'narr', name: "", portrait: '', text: "药苦得舌根发麻。过了一会儿，胸口那种像被人硬生生扯着的剧痛慢慢退下去了，手脚也有了力气，只是胸口最深处还是空落落的一小块。" },
    { id: 'xiaowu', name: "小武", portrait: '', text: "……不疼了。劲也回来了。道长，这药能把我被山拿走的那半条补回来不？" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "想什么呢。只固不补——疼是药给你止住的，少的魂它一粒也补不回来。余下两粒是留到引魂时化开用的，不是叫你胸口一紧就再含一粒的糖丸。" },
    { id: 'wanning', name: "晚宁", portrait: publicUrl('/portraits/wanning/wanning.jpg'), text: "那跟我们去天都观！观里丹房总有好药，总有大夫吧？找观主说说情，把姐姐的灯帖回执也一道讨了！" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "姑奶奶，你可小点声！千万别去丹房求药。内堂丹房的药治不了山应的押，更要紧的是——你前脚报上去，后脚观主就知道有个缺了半条魂的人带着山应印记上山了。" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "你猜他见了先给你们治病，还是先把守灯户的名字往名册里一填？……这节骨眼，观门你们暂时别沾。这也是我不肯送你们到观门口的缘故。" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "还有件事，你们心里得有个数。今天一早，峰上传下来大年「封关」的令——封关以七日为期。七日一到开坛核档落印，盖的是「定局仙印」。" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "那枚仙印一落下去，名册上的名字便「坐实不可更易」，成了板上钉钉的仙籍，连观主自己也不能翻悔。" },
    { id: 'wanning', name: '晚宁', portrait: publicUrl('/portraits/wanning/wanning.jpg'), text: "七日？！我姐姐已经被扣了十天了——名册上到底写的谁的名字？你们现在封关，是要把谁的名字钉死在上面？！" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "我只知道前头核档拖了这些天，内堂已经在催落印的日子了。名字的事，等你们从灯市活着回来、弄清楚册页上的门道再说不迟。" },
    { id: 'narr', name: "", portrait: '', text: "道人把药瓶往小武怀里按了按。晚宁脸色一白，攥着小武袖口的手一下收紧了。道人看着她，眼神软了一瞬，又把脸板起来。" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "顺着这条栈道往北走，底下那片灯市夜里什么人都接待——跑阴差的、卖药的、打听的，消息比我们观里的文书活泛。你们想查灯帖去了哪、被山收走的魂往哪去了，去那儿比在观门口磕头有用。", fx: { id: 'sword-ward', at: 'player', duration: 3.4 } },
    { id: 'xiaowu', name: "小武", portrait: '', text: "道长……你这么帮我们，不怕观里知道了怪罪？" },
    { id: 'daozhi', name: "天都观执事道人", portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), text: "怪罪？外堂管了三十年灯帖，往上送的帖子我经手过不少。有些名字，我不想再一笔一笔记下去了。" },
    { id: 'narr', name: "", portrait: '', text: "他顿了顿，提剑转身。剑光重新掠起，一闪就化进了北面云海。晚宁望着剑光去的方向，轻声说：“他不是不肯送我们到观门口……他是在躲着观门，怕我们被认出来。”" },
    { id: 'xiaowu', name: "小武", portrait: '', text: "药先顶着。走，去灯市——姐姐的灯帖，还有我这半条魂，都得到那儿打听明白。" },
  ];
}

/** 第四程请山完成（askDown=true）后，由天都观执事道人施法御剑送至第五程云海栈道（不说下山），首次落地赠固魂丹。 */
export function leaveTingfengToNightroad() {
  if (chapter.where !== 'ch4-tingfeng' && getMapId() !== 'ch4-tingfeng') return Promise.resolve();
  if (!chapter.askDown && !urlParam.bool('drill')) {
    combat.toast = '先去北面的请山台看看。云海夜市的传送法阵，等从听风台剧情回稳了才会亮起。';
    combat.toastAge = 3.5;
    return Promise.resolve();
  }
  triggerTeleportPulse('toMarket');
  chapter.where = 'ch5-nightroad';
  const firstRide = !chapter.CH05_escort_met && !urlParam.bool('drill');
  if (firstRide) chapter.CH05_escort_met = true;
  const useCine = firstRide && typeof document !== 'undefined' && cutsceneReady('ch5-daozhi-rescue');
  if (useCine) {
    // 浏览器正式首乘：飞行段（默认 MP4 视频文件，可用 ?escortMode=montage 或 localStorage 切蒙太奇）→ K01/K02 → 3D 立牌后 12 句。
    // 非 DOM / drill / 图未齐一律走下方原逻辑，保证原测试与降级路径行为完全不变。
    const mapPromise = enterMap('ch5-nightroad', { place: 'south' });
    const modeParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('escortMode') : null;
    startDaozhiEscortSequence({
      mode: modeParam,
      lines: buildEscortArrivalLines(),
      mapPromise,
      grantPill: grantSoulPill,
      setDaozhiStand: (on) => {
        chapter.ch5DaozhiPresent = Boolean(on);
        if (on) chapter.ch5DaozhiPos = { x: 13.0, z: 94.5, yaw: 0 };
      },
    });
    return mapPromise;
  }
  return enterMap('ch5-nightroad', { place: 'south' }).then((m) => {
    if (firstRide) {
      grantSoulPill();
      if (!story.talkId) {
        chapter.ch5DaozhiPresent = true;
        chapter.ch5DaozhiPos = { x: 13.0, z: 94.5, yaw: 0 };
        playLines(buildEscortArrivalLines(), () => { chapter.ch5DaozhiPresent = false; });
      }
    }
    return m;
  });
}

/** 第五程夜路南端往回走，回第四程听风台侧台。 */
export function leaveNightroadToTingfeng() {
  if (chapter.where !== 'ch5-nightroad' && getMapId() !== 'ch5-nightroad') return Promise.resolve();
  triggerTeleportPulse('toTingfeng');
  chapter.where = 'ch4-tingfeng';
  return enterMap('ch4-tingfeng', { place: 'nightroad' });
}

const TINGFENG_DECK_FOCUS = { x: -11.6, z: -38, seedRadius: 16.0 };
/** 下山触发圆：圆心 (-9.5,-34) 半径 2m 内每个点朝晚宁(-12,-36.5)/青芜(-13,-35.5) 的镜头视线均经碰撞场验证无树干遮挡。 */
const TINGFENG_DOWN_SPOT = { x: -9.5, z: -34, radius: 2.0 };

/** 剧情期间定住附近怪，演完后给 8 秒攻击冷却，不让怪一收尾就扑脸打断情绪。 */
function withTingfengMonsterHold(run, onAfter) {
  const held = [];
  try {
    for (const m of getMonsterPack()) {
      if (m.dead) continue;
      if (Math.hypot(m.x - TINGFENG_DECK_FOCUS.x, m.z - TINGFENG_DECK_FOCUS.z) < 42) {
        m.hold = true;
        held.push(m);
      }
    }
  } catch { /* 无怪表时忽略 */ }
  const finish = () => {
    for (const m of held) {
      m.hold = false;
      m.cd = Math.max(m.cd || 0, 8);
    }
    onAfter?.();
  };
  run(finish);
}

function facePointFrom(px, pz, tx, tz, pitch = 0.13, dist = 4.6) {
  const s = peekPlayerState();
  if (!s) return;
  s.camYaw = Math.atan2(px - tx, pz - tz);
  s.camPitch = pitch;
  s.camDist = dist;
}

/** 上山呼应后的听风台失风收尾（唯一入口：走近自动触发或手动点「听风台」热点共用）。 */
/** 听风台道人现身引子三人立牌站位（均经校验：1m 圈内无障碍、不在任何门触发盒内、距触发圈玩家 ≤8.1m、互不叠图且在镜头前方扇面内）。 */
const TINGFENG_DAOZHI_STANDS = {
  daozhi: { x: -13.4, z: -37.5 },
  wanning: { x: -14.5, z: -35.3 },
  qingwu: { x: -11.4, z: -38.2 },
};

function startAskDown(px = world.x, pz = world.z) {
  if (chapter.askDown || chapter.askHeard !== true) return;
  chapter.askDown = true;
  chapter.beat = 'ask';
  facePointFrom(px, pz, -12.5, -36.0, 0.08, 4.6);
  withTingfengMonsterHold((done) => playScript('ch4-down', () => {
    // 请山回听风台：下山剧情完毕自动接道人传送显形引子，演完由道人直接带去云海夜市（同步接链保证测试与读档一致）。
    // drill 试招或非听风台地图只播 ch4-down 不跳图；若引子异常被打断，askDown 后开启的传送法阵可作兜底往返。
    if (urlParam.bool('drill') || getMapId() !== 'ch4-tingfeng') {
      done();
      return;
    }
    chapter.ch4DaozhiPresent = true;
    facePointFrom(px, pz, TINGFENG_DAOZHI_STANDS.daozhi.x, TINGFENG_DAOZHI_STANDS.daozhi.z, 0.1, 5.4);
    playScript('ch4-daozhi-arrive-1', () => {
      chapter.ch4DaozhiPresent = false;
      done();
      leaveTingfengToNightroad();
    });
  }), null);
}

/** 上山路过听风台观景台一带：看云海、伸手试风、埋下「记风/记路」与代价伏笔（只播一次）。 */
function startTingfengSeed(px, pz) {
  if (chapter.askTingfengSeed) return;
  chapter.askTingfengSeed = true;
  facePointFrom(px, pz, -9.2, -35.5, 0.14);
  withTingfengMonsterHold((done) => playScript('ch4-tingfeng-seed', done), null);
}

/**
 * 听风台剧情接近触发（由 ch4-tingfeng/Scene.jsx 的 useFrame Watcher 每帧调用，幂等）：
 * - 上山（未请山且未听过种子戏）：走到距听风台 DECK 16m 内自动播 ch4-tingfeng-seed（主路必经，落地南北口均离得远不会误触）；
 * - 下山（请山已应 askHeard、尚未播 ch4-down）：玩家自己从请山台走回听风台，走近 DECK 7m 内自动播呼应版 ch4-down。
 */
export function noteTingfengStoryWatch(px = world.x, pz = world.z) {
  if (urlParam.bool('drill')) return false;
  if (getMapId() !== 'ch4-tingfeng' || chapter.where !== 'ch4-tingfeng') return false;
  if (story.talkId || rite.on) return false;
  if (chapter.askHeard) {
    if (chapter.askDown || Math.hypot(px - TINGFENG_DOWN_SPOT.x, pz - TINGFENG_DOWN_SPOT.z) > TINGFENG_DOWN_SPOT.radius) return false;
    startAskDown(px, pz);
    return true;
  }
  const d = Math.hypot(px - TINGFENG_DECK_FOCUS.x, pz - TINGFENG_DECK_FOCUS.z);
  if (chapter.askCost || chapter.askTingfengSeed || chapter.askVow || d > TINGFENG_DECK_FOCUS.seedRadius) return false;
  startTingfengSeed(px, pz);
  return true;
}

export function lookPeak() {
  if (chapter.where !== 'ch4-qingshan' && getMapId() !== 'ch4-qingshan') return;
  approachAsk();
}

function markWind() { return getSideWindApi().markWind(); }

/** 三面风口都听过后的小回响（接在该风口原剧本播完之后，不顶掉原链与旗标）。 */
function playWindAllEcho() { return getSideWindApi().playWindAllEcho(); }

function approachAsk() {
  if (chapter.askHeard) {
    playScript('ch4-peak-after');
    return;
  }
  if (!chapter.askFront) {
    chapter.askFront = true;
    playScript('ch4-front');
    return;
  }
  playScript('peak-look');
}

function startVow() {
  if (chapter.askHeard || rite.on) return;
  if (!chapter.askFront) {
    approachAsk();
    return;
  }
  chapter.askVow = true;
  playScript('ch4-vow', () => {
    chapter.wulaiAwake = true;
    startRite(finishAsk, onAskPhase);
    combat.toast = '悟得·武来 · 站在台心把话说完';
    combat.toastAge = 3.0;
  });
}

/** 阶段喊话走非阻塞浮条 + 当场技能特效：共鸣一秒不停，不弹对话框卡玩家点字。 */
function onAskPhase(phase) {
  if (phase === 2) {
    rite.callout = { name: '小武', text: '那就再说一遍。让他们……走出村口。看看村外的天。', age: 0 };
    playStoryFx('mountain-pulse', { x: ASK.x, z: ASK.z, y: terrainHeight(ASK.x, ASK.z), duration: 2.4 });
  } else if (phase === 3) {
    rite.callout = { name: '', text: '请山台从边缘裂开，金光压得更低。台心那圈浅凹仍要人站着。', age: 0 };
    playStoryFx('heavenly-stamp', { x: ASK.x, z: ASK.z, y: terrainHeight(ASK.x, ASK.z), duration: 2.6 });
  } else if (phase === 78) {
    rite.callout = { name: '晚宁 / 小武', text: '「小武！够了！」——「还没说完。」', age: 0 };
  }
}

function finishAsk() {
  chapter.askHeard = true;
  chapter.beat = 'ask';
  playScript('ch4-allow', runPostAskCostChain);
}

/** 请山“允”之后的代价与村民出村链（幂等入口：askCost 只点亮一次，异常中断或半状态可读档/重进时自愈补播）。 */
function runPostAskCostChain() {
  if (chapter.askCost) return;
  chapter.askCost = true;
  playScriptWithCg('ch4-cost', 'ch4-memory-taken', () => {
    playScriptWithCg('ch4-village', 'ch4-first-outside', () => {
      playScript('ch4-qing', () => {
        playScript('ch4-hear', () => {
          // 不自动传送：留在请山台，晚宁青芜到南口引路，由玩家自己走回听风台触发 ch4-down
          chapter.where = 'ch4-qingshan';
          chapter.beat = 'ask';
          combat.toast = '先下山回听风台：顺着金色引路光点往南走，从南口「听风台」门出去。';
          combat.toastAge = 8;
        });
      });
    });
  });
}

/** 请山台自愈兜底（由 ch4-qingshan Scene 的 WatchRite 每帧调用）：出现 askHeard=true 但 askCost=false 的半状态时自动补播代价链。 */
export function noteAskAftercareWatch() {
  if (!chapter.askHeard || chapter.askCost) return false;
  if (story.talkId || rite.on) return false;
  if (getMapId() !== 'ch4-qingshan' || chapter.where !== 'ch4-qingshan') return false;
  runPostAskCostChain();
  return true;
}

export function noteAskFight() {
  if (!rite.on) return;
  if (combat.dead) {
    const stats = liveStats();
    combat.dead = false;
    combat.hp = stats.maxHp;
    combat.toast = '退开还来得及。回到台边，再站回去。';
    combat.toastAge = 2.4;
    resetRiteToPhase();
  }
}

function lookHole() {
  playScript(hasRelic('resin') ? 'song-hole-again' : 'song-hole');
}

function lookFog() {
  chapter.songFog = true;
  if (hasRelic('mistPack')) {
    if (sprinkle('mistPack')) {
      chapter.mistUsed = true;
      playScript('song-fog-use');
    }
    // 当前清雾仍在生效时 sprinkle 已提示且不扣包，不重复播「用了」的对白
    return;
  }
  playScript('song-fog-1');
}

function talkGuest() {
  chapter.songGuestMet = true;
  if (chapter.woke === true) {
    if (chapter.picked.guestWokeWithRice === false) {
      // 无饭暖手唤醒：石阶上并未留下饭碗，不播「石阶上搁着那只旧碗」
      playLines([
        ch7Bubble('narr', '旁白', '', '山坳里只剩一道极淡的归途微光，石阶上没有留下饭碗。旧客把那句话听进去了，已经安心上路。'),
      ], null);
    } else {
      playScript('song-guest-gone');
    }
    return;
  }
  if (chapter.woke === false) {
    // 绕行后凉饭仍在包内（或话未说透），旁白承诺「回头再端过去」：重开带「唤醒他/不惊扰」选项的原菜单入口
    playScript(scriptChainIds('song-guest-choice').length > 0 ? 'song-guest-choice' : 'song-guest-loop');
    return;
  }
  playScript(chapter.qinDone ? 'song-guest-qin' : 'song-guest-1');
}

function talkXie() {
  if (chapter.xieGone || (hasRelic('creed') && hasXieWhirlLearned())) {
    chapter.xieGone = true;
    playScript('song-xie-gone');
    return;
  }
  if (hasRelic('creed')) {
    // 已传口诀但尚未教回旋斩：不隐去，给一句短引导；对话结束后由 skillProgression 安静 2.2s 原地触发回旋斩教学
    playLines([
      ch7Bubble('xie', '谢孤鸿', publicUrl('/portraits/xie/xie.jpg'), '口诀记牢了？先别急着走。息一息气，我还有一手旋身省力的活儿没给你瞧——歇口气就演给你看。'),
      ch7Bubble('xiaowu', '小武', '', '好，前辈，我不催。我就在松下候着。'),
    ], null);
    return;
  }
  if (chapter.xieSpar > 0) {
    combat.toast = '看招：掌风泛金按 J 拆，或按 L 闪开再反击。';
    combat.toastAge = 2.2;
    return;
  }
  playScript('song-xie-1');
}

function restAtQin() {
  const stats = liveStats();
  combat.hp = stats.maxHp;
  combat.mp = stats.maxMp;
  combat.toast = '喝了老秦锅里的热水，身上暖了一点';
  combat.toastAge = 2;
  playScript(chapter.qinMet ? 'qin-tea' : 'qin-1');
}

const ZHOU_FACE = publicUrl('/portraits/zhou/zhou.jpg');
const ELDER_FACE = publicUrl('/portraits/villager/elder.jpg');

function talkZhou() { return getVillageErrandsApi().talkZhou(); }

function takeColdRice() {
  if (!chapter.riceOnGround || hasRelic('rice')) return;
  chapter.riceOnGround = false;
  chapter.coldRice = true;
  giveRelic('rice');
  playScript('boss-rice-1');
}

function talkQin() {
  if (!chapter.qinMet) playScript('qin-1');
  else if (chapter.qinDone) playScript('qin-again');
  else if (chapter.qinStele) playScript('qin-reward-1');
  else playScript('qin-hub');
}

function talkSongWan() {
  if (hasRelic('creed') && !chapter.songAfterXie) {
    chapter.songAfterXie = true;
    playScript(chapter.woke === false ? 'song-after-xie-pass-1' : 'song-after-xie-1');
    return;
  }
  if (!chapter.songWanAfter && chapter.woke === true) {
    chapter.songWanAfter = true;
    playScript('song-after-wake-1');
    return;
  }
  if (!chapter.songWanAfter && chapter.woke === false) {
    chapter.songWanAfter = true;
    playScript('song-after-pass-1');
    return;
  }
  playScript(chapter.fork === 'alone' ? 'song-wan-hub-alone' : 'song-wan-hub');
}

function talkZhoubo() { return getVillageErrandsApi().talkZhoubo(); }

function sidePickupToast(text, otherItemLeft) { return getVillageErrandsApi().sidePickupToast(text, otherItemLeft); }

function platePickupText(itemLabel) { return getVillageErrandsApi().platePickupText(itemLabel); }

function shoePickupText(itemLabel) { return getVillageErrandsApi().shoePickupText(itemLabel); }

function kitePickupText(itemLabel) { return getVillageErrandsApi().kitePickupText(itemLabel); }

function talkAsang() {
  if (!chapter.metAsang) playScript('asang-1');
  else if (chapter.sideShoes === 'open' && chapter.picked.shoesDelivered) playScript('asang-reward-0');
  else if (chapter.sideShoes === 'open') playScript('asang-wait');
  else playScript('asang-again');
}

function talkXiaoman() {
  if (!chapter.metXiaoman) playScript('xiaoman-1');
  else if (chapter.sideKite === 'open' && chapter.picked.kitePaper && chapter.picked.kiteBamboo) playScript('kite-fly-1');
  else if (chapter.sideKite === 'open') playScript('xiaoman-wait');
  else playScript('xiaoman-again');
}

function lookYard() {
  if (chapter.sideKite === 'open' && !chapter.picked.kiteBamboo) {
    chapter.picked.kiteBamboo = true;
    playScript('quest-bamboo');
    sidePickupToast(kitePickupText('竹篾'), chapter.sideDoors === 'open' && !chapter.picked.plateMan);
    return;
  }
  if (chapter.sideDoors === 'open' && !chapter.picked.plateMan) {
    chapter.picked.plateMan = true;
    playScript('quest-plate-man');
    sidePickupToast(platePickupText('“满”字门牌'), chapter.sideKite === 'open' && !chapter.picked.kiteBamboo);
    return;
  }
  playScript(chapter.metYard ? 'yard-again' : 'yard-1');
}

function lookShaichang() {
  if (chapter.sideDoors === 'open' && !chapter.picked.plateChen) {
    chapter.picked.plateChen = true;
    playScript('quest-plate-chen');
    sidePickupToast(platePickupText('“陈”字门牌'), chapter.sideKite === 'open' && !chapter.picked.kitePaper);
    return;
  }
  if (chapter.sideKite === 'open' && !chapter.picked.kitePaper) {
    chapter.picked.kitePaper = true;
    playScript('quest-kite-paper');
    sidePickupToast(kitePickupText('旧纸'), chapter.sideDoors === 'open' && !chapter.picked.plateChen);
    return;
  }
  playScript(chapter.picked.shaichang ? 'shaichang-again' : 'shaichang-1');
  chapter.picked.shaichang = true;
}

function lookCitang() {
  if (chapter.sideDoors === 'open' && !chapter.picked.plateZhou) {
    chapter.picked.plateZhou = true;
    playScript('quest-plate-zhou');
    sidePickupToast(platePickupText('“周”字门牌'), false);
    return;
  }
  playScript(chapter.picked.citang ? 'citang-again' : 'citang-1');
  chapter.picked.citang = true;
}

function lookWell() {
  if (chapter.sideShoes === 'open' && !chapter.picked.spool) {
    chapter.picked.spool = true;
    playScript('quest-spool');
    sidePickupToast(shoePickupText('线轴'), chapter.sideShoes === 'open' && !chapter.picked.sewingNeedle);
    return;
  }
  playScript('well-1');
  chapter.picked.well = true;
}

function lookAlley() {
  if (chapter.sideShoes === 'open' && !chapter.picked.sewingNeedle) {
    chapter.picked.sewingNeedle = true;
    playScript('quest-sewing-needle');
    sidePickupToast(shoePickupText('落针'), chapter.sideShoes === 'open' && !chapter.picked.spool);
    return;
  }
  playScript('alley-1');
  chapter.picked.alley = true;
}

function takeShoesToBench() {
  if (chapter.sideShoes !== 'open' || chapter.picked.shoesDelivered) return;
  if (!chapter.picked.sewingNeedle || !chapter.picked.spool) return;
  chapter.picked.shoesDelivered = true;
  playScript('quest-shoes-bench');
}

function pickNeedle() {
  if (chapter.beat !== 'envoy' || chapter.needleTaken) return;
  playScript('needle-pick-1');
}

function lookEdge() {
  chapter.songNorth = true;
  if (chapter.woke === false) playScript('song-north-pass');
  else if (chapter.woke == null) playScript('song-north-quiet');
  else playScript('song-north');
}

/** 第五章地图上的双向路牌/石碑热点（同时支持点提示按钮与踩门切图）。 */

/* ================= 第五章剧情交互与动态热点（ch5.json + ch5Events 机制状态机） ================= */
const CH5_MAP_IDS = new Set(['ch5-nightroad', 'ch5-market-a', 'ch5-market-b']);
const CH5_SPOT_IDS = (() => {
  const s = new Set();
  for (const mapId of CH5_MAP_IDS) {
    for (const [key, sp] of Object.entries(CH5_STORY_SPOTS[mapId] || {})) {
      s.add(key);
      s.add(sp.id);
    }
  }
  s.add('jarLidClue');
  s.add('redStringJarLid');
  return s;
})();

function currentCh5Map() {
  if (CH5_MAP_IDS.has(chapter.where)) return chapter.where;
  const m = getMapId();
  return CH5_MAP_IDS.has(m) ? m : chapter.where;
}

function toast5(text, dur = 4.0) {
  combat.toast = text;
  combat.toastAge = dur;
}

function ch5SpotLabel(mapId, key, sp) {
  switch (key) {
    case 'suiVendor':
      return chapter.CH05_learn_sui ? '与岁摊摊主交谈' : '问岁摊摊主：这些木牌是什么？';
    case 'wanTag':
      return chapter.CH05_saw_wan_tag ? '看“晚”字木牌原处的薄雾' : '雾里那块“晚……”木牌';
    case 'childIntro':
      return chapter.CH05_met_child ? '无名巷口散落的微光' : '无名巷口·捡光点的小孩';
    case 'lampGranny':
      if (chapter.CH05_side_seven === 'done') return '再陪掌灯婆婆说说话';
      if (chapter.CH05_seven_jar_taken) return '把七岁罐交还给掌灯婆婆';
      if (chapter.CH05_side_seven === 'open') return '掌灯婆婆（七岁罐的线索）';
      return '掌灯婆婆的旧梦灯摊';
    case 'greedSeat':
      return chapter.CH05_side_greed_done ? '在灯下喝汤的贪寿客' : '抱木牌的贪寿客';
    case 'hotSoup':
      return chapter.CH05_unrest_cleared && !chapter.CH05_soup_shared ? '食街热汤摊（收摊前的半碗热汤）' : '食街热汤摊';
    default:
      return sp.label;
  }
}

function ch5FullSpots(mapId) {
  const base = ch5LeaveSpots(mapId);
  const sMap = CH5_STORY_SPOTS[mapId] || {};
  const extra = [];
  for (const [key, sp] of Object.entries(sMap)) {
    extra.push({
      id: sp.id,
      label: ch5SpotLabel(mapId, key, sp),
      x: sp.x,
      z: sp.z,
      reach: sp.reach || 2.8,
      // 与门牌点位接近时不抢门牌：门牌优先由玩家站在正牌前触发
      priority: 0,
    });
  }
  return [...base, ...extra, ...ch5EventSpots(mapId)];
}

function talkToChild() {
  if (chapter.CH05_unrest_started && !chapter.CH05_unrest_cleared && currentCh5Map() === 'ch5-market-a') {
    toast5('卖岁的孩子（边捡边喊）：别踩我的岁！小武哥快把周围的小妖打散！', 4.2);
    return;
  }
  playScript(chapter.CH05_met_child ? 'ch5-child-hub' : 'ch5-child-intro');
}

function talkToLampGranny() {
  if (chapter.CH05_side_seven === 'done') { playScript('ch5-granny-after'); return; }
  if (chapter.CH05_seven_jar_taken) { playScript('ch5-granny-done'); return; }
  if (chapter.CH05_side_seven === 'open') { playScript('ch5-granny-remind-menu'); return; }
  playScript('ch5-granny-open');
}

function talkToHotSoup(alt = false) {
  if (!alt && chapter.CH05_unrest_started && !chapter.CH05_unrest_cleared) {
    toast5('热汤摊主：小兄弟先帮岁街把岁签小妖打退！热汤给你们留着，跑不了！', 4.0);
    return;
  }
  if (!alt && chapter.CH05_unrest_cleared && !chapter.CH05_soup_shared) {
    playScript('ch5-half-soup');
    return;
  }
  if (!chapter.CH05_clue_soup && (chapter.CH05_side_seven === 'open' || chapter.CH05_side_greed === 'open')) {
    playScript('ch5-soup-clue');
    return;
  }
  playScript(alt ? 'ch5-hot-soup-alt-daily' : 'ch5-hot-soup-daily');
}

function talkToGreed() {
  if (chapter.CH05_greed_fight_active && !chapter.CH05_side_greed_done) {
    toast5('先斩断空影周围写「岁」字的 3 只小妖锁链！锁链断尽再斩空影，别碰贪寿客本人！', 4.0);
    return;
  }
  if (chapter.CH05_side_greed_done) {
    playScript(chapter.CH05_met_greed ? 'ch5-greed-calm-short' : 'ch5-greed-calm-well');
    return;
  }
  if (chapter.CH05_seven_jar_taken) { playScript('ch5-greed-calm-well'); return; }
  if (chapter.CH05_side_greed === 'open') { playScript('ch5-greed-choice'); return; }
  if (chapter.CH05_side_seven === 'open') { playScript('ch5-greed-confront'); return; }
  playScript('ch5-greed-greet');
}

/** 第五章所有非门牌热点分发入口（门牌 toMarketA/toNightroad 等在 interact() 前段已处理）。 */
export function interactCh5(rawId) {
  const id = rawId === 'redStringJarLid' ? 'jarLidClue' : rawId;
  const mapId = currentCh5Map();
  switch (id) {
    /* ---- 夜路 ch5-nightroad ---- */
    case 'roadStart':
      if (!chapter.CH05_road_open_seen) playScript('ch5-road-open', () => { chapter.CH05_road_open_seen = true; });
      else ch6Toast('顺着栈道往北走，就是云海夜市。');
      return;
    case 'lostRoad': playScript('ch5-road-cross'); return;
    case 'entranceBoard': playScript('ch5-night-board'); return;
    case 'marketApproach': playScript('ch5-market-approach'); return;
    case 'nightTeaKeeper': playScript(chapter.CH05_heard_tea_keeper ? 'ch5-gift-tea-menu' : 'ch5-tea-keeper-1'); return;
    case 'lampMother':
      playScript(chapter.CH05_heard_lamp_mother ? 'ch5-lamp-mother-again' : 'ch5-lamp-mother-1', () => {
        chapter.picked.genshengPromise = true; // 芸娘托付代问「根生」后落持久旗标（跨组接口）
      });
      return;
    case 'roadPorter':
      if (!chapter.CH05_heard_porter) playScript('ch5-porter-1');
      else if (!chapter.CH05_gift_porter) playScript('ch5-gift-porter-menu');
      else playScript('ch5-porter-again');
      return;

    /* ---- 两图共名点位 ---- */
    case 'viewCloud':
      if (mapId === 'ch5-nightroad') {
        playScript(chapter.CH05_nightroad_vista ? 'ch5-night-vista-again' : 'ch5-night-vista');
      } else {
        playScript(chapter.CH05_qingwu_wish ? 'ch5-view-menu' : 'ch5-qingwu-wish');
      }
      return;

    /* ---- 岁街与无名巷 ch5-market-a ---- */
    case 'suiVendor': playScript(chapter.CH05_learn_sui ? 'ch5-sui-vendor-hub' : 'ch5-sui-main-1'); return;
    case 'suiHalfYear': playScript('ch5-sui-half-1'); return;
    case 'suiVendorAlt': playScript('ch5-sui-quarter-1'); return;
    case 'wanTag': playScript(chapter.CH05_saw_wan_tag ? 'ch5-wan-tag-again' : 'ch5-wan-tag'); return;
    case 'childIntro':
    case 'childTalk':
      talkToChild();
      return;
    case 'tagPile': playScript('ch5-tag-pile'); return;
    case 'jarLidClue': playScript(chapter.CH05_clue_lid ? 'ch5-jar-lid-again' : 'ch5-jar-lid'); return;
    case 'emptyStall': playScript('ch5-empty-stall'); return;
    case 'orphanSui': playScript(chapter.CH05_touched_orphan_sui ? 'ch5-orphan-sui-again' : 'ch5-orphan-sui'); return;
    case 'pactScribe':
      if (!chapter.CH05_scribe_read) playScript('ch5-scribe-1');
      else if (chapter.CH05_pact && !chapter.picked.ch5ScribePactNoted) {
        chapter.picked.ch5ScribePactNoted = true;
        playScript('ch5-scribe-pact-tail');
      } else playScript('ch5-scribe-again');
      return;
    case 'teaGrannyA':
      if (!chapter.CH05_tea_granny_a_talk) playScript('ch5-tea-granny-a-1');
      else if (!chapter.CH05_gift_tea_a) playScript('ch5-gift-tea-a-menu');
      else playScript('ch5-tea-granny-a-again');
      return;
    case 'suiWanderer':
      if (!chapter.CH05_wanderer_done) playScript('ch5-wanderer-1');
      else if (!chapter.CH05_gift_wanderer) playScript('ch5-gift-wanderer-menu');
      else playScript('ch5-wanderer-again');
      return;
    case 'lanternWeaver':
      if (!chapter.CH05_lantern_woman_met) playScript('ch5-lantern-weaver-1');
      else if (!chapter.CH05_gift_lantern_weaver) playScript('ch5-gift-lantern-menu');
      else playScript('ch5-lantern-weaver-again');
      return;
    case 'emptyStallLady': playScript(chapter.CH05_empty_stall_story ? 'ch5-empty-stall-lady-again' : 'ch5-empty-stall-lady-1'); return;
    case 'streetCryA': playScript('ch5-amb-sui-cry'); return;
    case 'streetTagShadow': playScript('ch5-amb-sui-shadow'); return;

    /* ---- 灯街 / 纸街 / 食街 ch5-market-b ---- */
    case 'lampGranny': talkToLampGranny(); return;
    case 'redString': playScript(chapter.CH05_clue_string ? 'ch5-red-string-again' : 'ch5-red-string'); return;
    case 'hotSoup': talkToHotSoup(false); return;
    case 'hotSoupAlt': talkToHotSoup(true); return;
    case 'greedSeat': talkToGreed(); return;
    case 'letterStall': playScript('ch5-letter-hub'); return;
    case 'paintingStall': playScript(chapter.CH05_painting_gift ? 'ch5-painting-again' : 'ch5-painting-1'); return;
    case 'lookBack': playScript('ch5-look-back'); return;
    case 'exitStele': playScript('ch5-exit-stele'); return;
    case 'lampMender':
      if (!chapter.CH05_mender_told_greed) playScript('ch5-lamp-mender-1');
      else if (!chapter.CH05_gift_lamp_mender) playScript('ch5-gift-lamp-menu');
      else if (chapter.CH05_side_greed_done && !chapter.picked.ch5MenderCalmNoted) {
        chapter.picked.ch5MenderCalmNoted = true;
        playScript('ch5-lamp-mender-calm');
      } else playScript('ch5-lamp-mender-again');
      return;
    case 'paperKiteMan': playScript(chapter.CH05_kite_talk ? 'ch5-paper-kite-again' : 'ch5-paper-kite-1'); return;
    case 'marketWatchman': playScript(chapter.CH05_watchman_rules ? 'ch5-watchman-again' : 'ch5-watchman-1'); return;
    case 'roadSeller': playScript(chapter.CH05_road_seller_talk ? 'ch5-road-seller-again' : 'ch5-road-seller-1'); return;
    case 'foodElder': playScript(chapter.CH05_food_elder_talk ? 'ch5-food-elder-again' : 'ch5-food-elder-1'); return;
    case 'emptyLantern': playScript('ch5-amb-lamp-empty'); return;
    case 'soupPrice': playScript('ch5-amb-soup-home'); return;
    default:
      toast5('夜市的灯火轻轻晃着，周围人声嘈杂。', 3.0);
  }
}

function ch5LeaveSpots(mapId) {
  return (LINKS[mapId]?.leave || []).map((g) => {
    const isReturnCircle = mapId === 'ch5-nightroad' && g.hotspot.id === 'backTingfengFromRoad';
    const pos = isReturnCircle ? { x: 15.2, z: 102.6 } : hotspotOf(mapId, g.hotspot.id);
    return {
      id: g.hotspot.id,
      label: isReturnCircle ? '传送法阵 · 回听风台' : (g.hotspot.label || g.label),
      ...pos,
      reach: 3.4,
    };
  });
}


export function spots() {
  const list = baseSpots();
  // 韩戍 Boss 战或门底街剧情过场期间 baseSpots() 刻意返回 []，外层追加的隐箱/场景 NPC 热点也不能填回去
  if (isCh7HanshuFightActiveFlag() || ch7Cinema.active) return [];
  if (isLegacyCh6MapInCh9Progress() || !Array.isArray(list)) return list;
  const mapId = getMapId() || chapter.where;
  for (const c of hiddenChestsOnMap(mapId)) {
    if (chapter.picked[c.flag]) continue;
    if (c.requireFlag && !chapter.picked[c.requireFlag]) continue; // 碑后暗室箱需先开对应血纹碑门
    list.push({ id: c.id, label: c.label, x: c.x, z: c.z, reach: 2.4, priority: 3 });
  }
  for (const c of (ACCESSORY_CHESTS_BY_MAP.get(mapId) || [])) {
    if (chapter.picked[c.flag]) continue;
    list.push({ id: c.id, label: c.label, x: c.x, z: c.z, reach: 2.4, priority: 3 });
  }
  if (mapId === 'ch8-stele-maze') {
    // 血纹碑门机关热点（未开启时站在碑门外侧出现）；最深剑冢门开启且未拔剑时出现剑冢热点
    for (const g of BLOOD_GATES) {
      if (!isBloodGateOpen(g.id)) {
        list.push({
          id: g.hotspotId,
          label: g.kind === 'zangmen' ? '刻满血槽符文的沉重大碑门' : '刻满血色符纹的封巷碑门',
          x: g.hotspotX,
          z: g.hotspotZ,
          reach: 3.0,
          priority: 4,
        });
      }
    }
    if (canInteractZangmenTomb(chapter.picked)) {
      const zg = BLOOD_GATES.find((b) => b.kind === 'zangmen');
      list.push({ id: 'mazeZangmenTomb', label: '剑冢上斜插的暗金锁链魔剑', x: zg.contentX, z: zg.contentZ, reach: 3.4, priority: 5 });
    }
  }
  for (const c of mapSupplyChestsForMap(mapId)) {
    if (!chapter.picked[c.flag]) list.push({ id: c.id, label: c.label, x: c.x, z: c.z, reach: 2.9, priority: 2 }); // 中后期新增路边补给木箱
  }
  if (mapId === 'ch8-stele-maze' && !chapter.qflags?.mazeMapScroll) {
    list.push({ id: MAZE_MAP_PICKUP.id, label: '拾取古卷：碑阵迷图', x: MAZE_MAP_PICKUP.x, z: MAZE_MAP_PICKUP.z, reach: MAZE_MAP_PICKUP.reach, priority: 4, cursorKind: 'hand' });
  }
  if (mapId === 'ch6-outer' && !chapter.picked.starPlateGranted && !hasRelic('skillYinxing')) {
    list.push({ id: STAR_PLATE_SPOT_ID, label: '参悟古星图石盘', x: STAR_PLATE_POS.x, z: STAR_PLATE_POS.z, reach: 3.0, priority: 5, cursorKind: 'hand' });
  }
  if (mapId === 'ch6-cloudroad' && shouldShowXieStandOnCloudroad(chapter)) {
    list.push({ id: XIE_CLOUDROAD_HOTSPOT_ID, label: '谢孤鸿', x: XIE_CLOUDROAD_STAND.x, z: XIE_CLOUDROAD_STAND.z, reach: 3.2, priority: 5, cursorKind: 'talk' });
  }
  for (const s of worldExtraNpcHotspots(mapId)) list.push(s); // 新增场景 NPC 热点（低优先级，不抢主线与门牌）
  return list;
}

// 热点静态/枚举模板缓存：仅用于坐标与 label 完全由缓存 key 所列离散变量决定的分支。
// 每次返回 tpl.slice() 新外层数组，外层 spots() 追加隐藏宝箱不会写回缓存；元素浅冻结防止原地改写。
// 维护约束：往这些分支新增读取的 chapter flag / 道具条件时，必须把新变量补进对应 key；含玩家/立绘实时坐标的分支不要用此缓存。
const _spotTemplateCache = new Map();
function cachedSpotList(key, build) {
  let tpl = _spotTemplateCache.get(key);
  if (!tpl) {
    tpl = Object.freeze(build().map((it) => Object.freeze({ ...it })));
    if (_spotTemplateCache.size > 512) _spotTemplateCache.clear();
    _spotTemplateCache.set(key, tpl);
  }
  return tpl.slice();
}

const BUJIAN_VILLAGER_BEATS = new Set(['hearth', 'rite', 'envoy', 'village', 'ask']);

function baseSpots() {
  if (isLegacyCh6MapInCh9Progress()) {
    return [{ id: 'ch9ReturnFromLegacyCh6', label: '回到观外（第九程·抉择）', x: world.x, z: world.z, reach: 12, priority: 9 }];
  }
  if (CH8_MAP_IDS.has(getMapId())) { ensureCh8Providers(); return ch8SpotsSync(); }
  if (CH10_MAP_IDS.has(getMapId())) return ch10SpotsSync();
  if (CH9_MAP_IDS.has(getMapId())) return ch9SpotsSync();
  if (chapter.where === 'ch7-stair') return cachedSpotList('ch7-stair', ch7StairSpots);
  if (chapter.where === 'ch7-street') return ch7StreetSpots();
  if (chapter.where === 'ch7-gate') return ch7GateSpots();
  if (chapter.where === 'ch5-nightroad' || chapter.where === 'ch5-market-a' || chapter.where === 'ch5-market-b') {
    return ch5FullSpots(chapter.where);
  }
  if (chapter.where && chapter.where.startsWith('ch6-')) {
    const list = ch6Spots(chapter.where);
    // 若已在古井图且第八程已撤退回井（兼容旧存档在 ch6-well 落地），给第九程手动接续入口，无需改 ch6-well 文件
    if (chapter.where === 'ch6-well' && ch8Snapshot()?.CH08_retreated_to_well && !chapter.CH09_returned_to_guan) {
      list.push({ id: 'ch9EnterFromWell', label: '上观外石阶（第九程 · 抉择）', x: 0, z: 30, reach: 16, priority: 2 });
    }
    return list;
  }
  if (chapter.where === 'yudao') {
    const list = [];
    if (chapter.fork === 'together') {
      // 取消跟随改为剧情点站位后：热点精确跟随立绘所在的剧情点；立绘已隐去（本图剧情全完成）时不留空热点
      const wp = chapterView().wanPose;
      if (wp) list.push({ id: 'wanning', label: '晚宁', x: wp.x, z: wp.z });
    }
    list.push({ id: 'backInn', label: '回半山居', ...hotspotOf('yudao', 'backInn') });
    list.push({ id: 'toEast', label: '往山道东', ...hotspotOf('yudao', 'toEast') });
    list.push({ id: 'toWest', label: '往山道西', ...hotspotOf('yudao', 'toWest') });
    list.push({ id: 'song', label: '往松间石阶', ...hotspotOf('yudao', 'song') });
    list.push({ id: 'roadSign', label: '旧路标', x: 2.9, z: -6 });
    list.push({ id: 'roadPine', label: '松针', x: -3.8, z: 12 });
    list.push({ id: 'roadBeasts', label: '石阶上的动静', x: 1.2, z: 14.5 });
    list.push({ id: 'zhou', label: '货郎老周', x: 6.0, z: 4.7 });
    if (chapter.zhouMet && !chapter.zhouDone) {
      if (!chapter.zhouSalt) list.push({ id: 'zhouSalt', label: '盐包', x: 6.4, z: -7.4, priority: 1 });
      if (!chapter.zhouOil) list.push({ id: 'zhouOil', label: '灯油壶', x: -5.6, z: -1.6, priority: 1 });
      list.push({ id: 'zhouBasket', label: '货筐', x: 7.45, z: 4.15, priority: 1 });
      if (chapter.zhouSalt) list.push({ id: 'zhouRope', label: '红绳', x: 6.3, z: 5.5, priority: 1 });
    }
    if (chapter.riceOnGround && !hasRelic('rice')) {
      list.push({ id: 'coldRice', label: '凉饭', x: 0.2, z: -15.2 });
    }
    return list;
  }
  if (chapter.where === 'yudao-east') {
    const list = [
      { id: 'backEast', label: '回门前山道', ...hotspotOf('yudao-east', 'backEast') },
    ];
    if (!harvested('plantain', 'plantain')) list.push({ id: 'plantain', label: '车前草', ...EAST_HERB });
    if (!chapter.picked.eastNeedle) list.push({ id: 'eastNeedle', label: '松针', x: -2.2, z: 3.4 });
    if (!chapter.picked.eastChest) list.push({ id: 'eastChest', label: '宝箱', x: 9, z: 0 });
    return cachedSpotList(`yudao-east|${harvested('plantain', 'plantain') ? 1 : 0}${chapter.picked.eastNeedle ? 1 : 0}${chapter.picked.eastChest ? 1 : 0}`, () => list);
  }
  if (chapter.where === 'yudao-west') {
    const list = [
      { id: 'backWest', label: '回门前山道', ...hotspotOf('yudao-west', 'backWest') },
    ];
    if (!harvested('mushroom', 'mushroom')) list.push({ id: 'mushroom', label: '雨蘑菇', ...WEST_HERB });
    if (!chapter.picked.westMoss) list.push({ id: 'westMoss', label: '湿苔', x: 2.4, z: -2.2 });
    if (!chapter.picked.westChest) list.push({ id: 'westChest', label: '宝箱', x: -9, z: 0 });
    return cachedSpotList(`yudao-west|${harvested('mushroom', 'mushroom') ? 1 : 0}${chapter.picked.westMoss ? 1 : 0}${chapter.picked.westChest ? 1 : 0}`, () => list);
  }
  if (chapter.where === 'songjie') {
    let list = [
      { id: 'backRoad', label: '回门前山道', ...hotspotOf('songjie', 'backRoad') },
      { id: 'wanning', label: '晚宁', x: 2.2, z: 18 },
      { id: 'stele', label: '断碑', x: -3.4, z: 44 },
      { id: 'hole', label: '树洞', x: -6.2, z: 16 },
      { id: 'spring', label: '冷泉', x: 6.2, z: 2 },
      { id: 'xie', label: '谢孤鸿', x: 3.4, z: -40 },
      { id: 'qin', label: '守松人老秦', x: 8.55, z: 29.75 },
      { id: 'qinTea', label: '泥炉热水', x: 7.9, z: 30.8 },
      { id: 'edge', label: '雾里的村子', x: 0, z: -60 },
      { id: 'toVillage', label: '往不见村', ...hotspotOf('songjie', 'toVillage') },
      { id: 'songNeedles', label: '湿松针', x: 4.8, z: 10 },
      { id: 'fog', label: '深雾', x: 0.8, z: 6 },
      { id: 'fallenLog', label: '倒木', x: -5.8, z: 26 },
      { id: 'songBeasts', label: '雾里的动静', x: 0.4, z: 34 },
    ];
    for (const chest of SONG_CHESTS) {
      if (!chapter.picked[chest.id]) list.push({ id: chest.id, label: '宝箱', x: chest.x, z: chest.z });
    }
    if (chapter.woke !== true) list.push({ id: 'guest', label: '旧客', x: 0.2, z: -16 });
    else if (chapter.picked.guestWokeWithRice !== false) list.push({ id: 'riceBowl', label: '旧碗', x: 0.2, z: -16 });
    if (!chapter.qinStele && !chapter.qinDone) list.push({ id: 'steleHalf', label: '半截松风碑', x: -4.85, z: 43.6 });
    if (chapter.xieGone || chapter.xieSpar > 0) list = list.filter((spot) => spot.id !== 'xie'); // 切磋期隐藏热点，左键点人不会被当成交互、不出招
    const sKey = SONG_CHESTS.map((c) => (chapter.picked[c.id] ? 1 : 0)).join('') + `${chapter.woke === true ? 1 : 0}${chapter.picked.guestWokeWithRice === false ? 0 : 1}${chapter.qinStele ? 1 : 0}${chapter.qinDone ? 1 : 0}${chapter.xieGone ? 1 : 0}${chapter.xieSpar > 0 ? 1 : 0}`;
    return cachedSpotList(`songjie|${sKey}`, () => list);
  }
  if (chapter.where === 'bujian') {
    const list = [{ id: 'backSong', label: '回松间石阶', ...hotspotOf('bujian', 'backSong') }];
    // 村民立牌在 bujian/Scene.jsx 常显；热点与 baseChapterView/castStage 立牌 beats 统一为同一集合，杜绝「立牌在点不动」
    if (BUJIAN_VILLAGER_BEATS.has(chapter.beat)) {
      const p = chapter.picked;
      const yardTags = [];
      if (chapter.sideDoors === 'open' && !p.plateMan) yardTags.push('门牌');
      if (chapter.sideKite === 'open' && !p.kiteBamboo) yardTags.push('竹篾');
      const shaichangTags = [];
      if (chapter.sideDoors === 'open' && !p.plateChen) shaichangTags.push('门牌');
      if (chapter.sideKite === 'open' && !p.kitePaper) shaichangTags.push('纸');
      const tagSuffix = (arr) => (arr.length ? `（找${arr.join('/')}）` : '');
      list.push({ id: 'yardWoman', label: '编竹篓的村妇', x: -9.0, z: -1.3 });
      list.push({ id: 'yardChild', label: '门槛边的孩童', x: -7.6, z: -1.1 });
      list.push({ id: 'beanWoman', label: '剥豆的老妇', x: BEAN_WOMAN.x, z: BEAN_WOMAN.z });
      list.push({ id: 'chairMan', label: '修木椅的汉子', x: 9.2, z: 4.9 });
      list.push({ id: 'gateSitter', label: '望村口的人', x: 2.2, z: 15.2 });
      list.push({ id: 'stoneAlley', label: '巷口的石脚村民', x: -24.4, z: -1.6 });
      list.push({ id: 'stoneSlope', label: '坡下的石脚村民', x: 1.6, z: -16 });
      const cvB = chapterView();
      list.push({ id: 'wanning', label: '晚宁', ...VILLAGE.wan, ...(cvB.wanPose ? { x: cvB.wanPose.x, z: cvB.wanPose.z } : {}) });
      list.push({ id: 'qingwu', label: '青芜', ...VILLAGE.qing, ...(cvB.qingPose ? { x: cvB.qingPose.x, z: cvB.qingPose.z } : {}) });
      list.push({ id: 'threshold', label: '老村长周伯', ...VILLAGE.elder });
      list.push({ id: 'asang', label: '阿桑', ...V3.asang });
      list.push({ id: 'xiaoman', label: '小满', ...V3.xiaoman });
      list.push({ id: 'yard', label: `村西篱笆院${tagSuffix(yardTags)}`, ...V3.yard });
      list.push({ id: 'shaichang', label: `晒场${tagSuffix(shaichangTags)}`, ...V3.shaichang });
      list.push({ id: 'citang', label: `荒废祠堂${chapter.sideDoors === 'open' && !p.plateZhou ? '（找门牌）' : ''}`, ...V3.citang });
      list.push({ id: 'well', label: `井台${chapter.sideShoes === 'open' && !p.spool ? '（找针线）' : ''}`, ...VILLAGE.well });
      list.push({ id: 'alley', label: `巷口石阶${chapter.sideShoes === 'open' && !p.sewingNeedle ? '（找针线）' : ''}`, ...V3.alley });
      list.push({ id: 'bound', label: '无字界碑', ...VILLAGE.stele });
    }
    if ((chapter.beat === 'hearth' && chapter.metQing && chapter.metDoor) || chapter.beat === 'rite') {
      list.push({ id: 'envoy', label: '村口来人', ...VILLAGE.envoy });
    }
    if (chapter.sideShoes === 'open' && chapter.picked.sewingNeedle && chapter.picked.spool && !chapter.picked.shoesDelivered) {
      list.push({ id: 'bench', label: '村口木凳（送小鞋）', ...V3.bench });
    }
    list.push({ id: 'toEdge', label: canEnterEdge() ? '往村界外（仙符）' : '村外竹栅（暂封）', ...hotspotOf('bujian', 'toEdge') });
    list.push({ id: 'toHuangshan', label: canLeaveVillage() ? '往黄山步道' : '黄山步道口（仙使未了结）', ...hotspotOf('bujian', 'toHuangshan') });
    if (envoyStoryDone()) {
      if (!chapter.needleTaken) list.push({ id: 'needlePickup', label: '地上的旧银针', ...V3.needle });
      list.push({ id: 'xie', label: '谢孤鸿', ...VILLAGE.xieDown });
    }
    return list;
  }
  if (chapter.where === 'bujian-edge') {
    const order = ['seal-gate', 'seal-road', 'seal-slope'];
    const next = order[chapter.seals];
    const list = [
      { id: 'edgeBack', label: '回不见村', ...hotspotOf('bujian-edge', 'edgeBack') },
    ];
    if (next) {
      const spot = [
        { x: -6.5, z: 8, label: '村口符印' },
        { x: 7.2, z: 1, label: '村道符印' },
        { x: 0.4, z: -10, label: '坡下符印' },
      ][chapter.seals];
      list.push({ id: next, label: spot.label, x: spot.x, z: spot.z });
    }
    return list;
  }
  if (chapter.where === 'huangshan' || getMapId() === 'huangshan') {
    const list = [
      { id: 'backVillageTrail', label: '回不见村', ...hotspotOf('huangshan', 'backVillageTrail') },
      { id: 'toLuanshiTrail', label: '上乱石坡（往请山台）', ...hotspotOf('huangshan', 'toLuanshiTrail') },
      { id: 'ridgeSign', label: '旧行路标', x: -14.66, z: 38 },
      { id: 'ridgeCarve', label: '崖边石刻', x: 18.2, z: -14 },
    ];
    if (!chapter.picked.ch4BloodSwordEggTaken) {
      list.push({ id: 'huangshanBloodSwordEgg', label: '石龛里的暗红旧剑', x: BLOOD_EGG.x + 0.6, z: BLOOD_EGG.z + 2.8, reach: 3.4, priority: 5 });
    }
    if (!chapter.picked.huangshanQiChest) {
      list.push({ id: 'huangshanQiChest', label: '路边的旧木匣', x: QI_CHEST.x, z: QI_CHEST.z, reach: 3.4 });
    }
    const su7QuestOpen = !chapter.picked[SU7_CORNER.flag] && !hasSu7();
    if (su7QuestOpen) {
      list.push({ id: 'huangshanSu7Car', label: SU7_CORNER.spotLabel, x: SU7_CORNER.spotX, z: SU7_CORNER.spotZ, reach: 3.6, priority: 4 });
    }
    return cachedSpotList(`huangshan|${getMapId()}|${chapter.picked.ch4BloodSwordEggTaken ? 1 : 0}${chapter.picked.huangshanQiChest ? 1 : 0}|${su7QuestOpen ? 1 : 0}`, () => list);
  }
  if (chapter.where === 'ch4-luanshi') {
    return cachedSpotList('ch4-luanshi', () => [
      { id: 'backHuangshan', label: '回黄山步道', ...hotspotOf('ch4-luanshi', 'backHuangshan') },
      { id: 'lookStone', label: '回望石', ...LOOK },
      { id: 'wind1', label: '乱石坡高石', ...WIND1 },
      { id: 'ridgeCarve', label: '崖边石刻', ...CARVE },
      { id: 'ridgeSign', label: '旧行路标', ...SIGN },
      { id: 'toTingfeng', label: '往断碑岭', ...hotspotOf('ch4-luanshi', 'toTingfeng') },
    ]);
  }
  if (chapter.where === 'ch4-tingfeng') {
    const tfKey = `ch4-tingfeng|${chapter.askDown ? 1 : 0}`;
    return cachedSpotList(tfKey, () => {
      const arr = [
        { id: 'backLuanshi', label: '回乱石坡', ...hotspotOf('ch4-tingfeng', 'backLuanshi') },
        { id: 'wind2', label: '山脊风口', ...WIND2 },
        { id: 'brokenAsk', label: '断碑', ...BROKEN },
        { id: 'askStone', label: '崖边断石', ...STONE },
        { id: 'wind3', label: '听风台风口', ...WIND3 },
        { id: 'windDeck', label: '听风台', ...DECK },
        { id: 'toQingshan', label: '往请山台', ...hotspotOf('ch4-tingfeng', 'toQingshan') },
      ];
      // 原西侧木路（云海栈道）门牌已撤：直到听风台下山剧情触发完毕（askDown）才放出去云海夜市的传送法阵
      if (chapter.askDown) {
        arr.push({ id: 'toNightroadDown', label: '传送法阵 · 前往云海夜市', ...hotspotOf('ch4-tingfeng', 'toNightroadDown'), reach: 3.4, priority: 3 });
      }
      return arr;
    });
  }
  if (chapter.where === 'ch4-qingshan') {
    const list = [
      { id: 'backTingfeng', label: '回听风台', ...hotspotOf('ch4-qingshan', 'backTingfeng') },
      { id: 'askFront', label: '请山台前', ...FRONT },
    ];
    if (chapter.askFront && !chapter.askHeard) list.push({ id: 'askCenter', label: '台心', ...ASK });
    return cachedSpotList(`ch4-qingshan|${chapter.askFront ? 1 : 0}${chapter.askHeard ? 1 : 0}`, () => list);
  }
  if (chapter.where !== 'banshan') return [];
  const list = [];
  if (chapter.beat === 'look' && !chapter.soup) list.push({ id: 'soup', label: '热汤', x: 3.35, z: 3.15, reach: 4.2 });
  if (chapter.beat === 'look' || chapter.beat === 'pack' || chapter.beat === 'ready') {
    const readyTalk = chapter.beat === 'look' && chapter.soup;
    list.push({
      id: 'wanning',
      label: readyTalk ? '晚宁（聊聊她姐姐的事）' : '晚宁',
      x: chapter.beat === 'pack' ? -0.9 : chapter.beat === 'ready' && chapter.fork === 'together' ? 0 : -0.7,
      z: chapter.beat === 'pack' ? -3.5 : chapter.beat === 'ready' && chapter.fork === 'together' ? 5.2 : 2.0,
      ...(readyTalk ? { reach: 3.4 } : {}),
    });
  }
  if (chapter.beat === 'look' || chapter.beat === 'pack') {
    list.push({ id: 'earring', label: '柜台', x: 0.9, z: 2.05 });
    list.push({ id: 'doorbed', label: '卧房', x: -0.2, z: -3.9 });
    list.push({ id: 'window', label: '木窗', x: -5.0, z: 0.2 });
    // 旧布只在 look 自由探索阶段显示；pack 收拾阶段不挂在灶台旁抢拿信提示，保证灶台只出拿信这一个剧情
    if (chapter.beat === 'look') list.push({ id: 'cloth', label: '旧布', x: 4.6, z: -1.6 });
    list.push({ id: 'ledger', label: '账本', x: -0.8, z: 1.5 });
  }
  if (chapter.beat === 'look') {
    list.push({ id: 'innLook', label: '堂屋', x: 1.8, z: 0.9 });
    list.push({ id: 'stovefire', label: '灶火', x: 3.55, z: -2.3, reach: 3.4 });
  }
  // pack 阶段灶台只保留一个「拿信」主线入口（不再另摆只说一句废话的「汤罐」或「柴堆」让玩家猜点哪个），范围扩大至 4.2m
  if (chapter.beat === 'pack' && !chapter.letter) {
    list.push({ id: 'letter', label: '灶台缝里藏着的信', x: 3.9, z: -2.35, reach: 4.2 });
  }
  // 堂屋等她：交互范围扩大到 6.5m（配合堂屋等待圈跨入自动触发，新手在堂屋一眼可见提示按钮）
  if (chapter.beat === 'pack') {
    list.push({ id: 'wait', label: chapter.fork === 'alone' ? '在堂屋等到寅时' : '在堂屋等她（等到寅时）', x: 1.2, z: 3.2, reach: 6.5 });
  }
  if (canLeaveInn()) list.push({ id: 'exit', label: '往门前山道', ...hotspotOf('banshan', 'exit') });
  else list.push({ id: 'rain', label: '屋外', x: 0, z: 6.7 });
  const bKey = `banshan|${chapter.beat}|${chapter.fork}|${chapter.soup ? 1 : 0}|${chapter.letter ? 1 : 0}|${canLeaveInn() ? 1 : 0}`;
  return cachedSpotList(bKey, () => (chapter.beat === 'ready' && chapter.fork === 'alone' ? list.filter((s) => s.id !== 'wanning') : list));
}

function envoyOnStage() {
  const id = story.scriptId || '';
  const n = envoyLineNo(id);
  // 说到「化作金线退入村界外雾中」（envoy-13）起当场退走；演完后也不再站在村口
  if (story.talkId && id.startsWith('envoy') && n >= 13 && !id.startsWith('envoy-again')) return false;
  // 对峙中段（谢挡人→谢挨印→白岑封正垭口与对话）白岑必须一直在场演到 envoy-13 才退走：
  // envoy-9 会把 chapter.beat 提前写成 'envoy'，若照旧按 beat 隐去，后面 7 句白岑台词就成「空气在讲话」、退场动画也没人了。
  if (story.talkId && !id.startsWith('envoy-again') && (
    id.startsWith('envoy-seal-road-') ||
    id.startsWith('fix1-ch3-envoy-retreat-') ||
    (n >= 7 && n < 13)
  )) return true;
  if (chapter.beat === 'rite') return true;
  if (chapter.beat === 'envoy') return false;
  if (chapter.beat === 'hearth' && chapter.metQing && chapter.metDoor) return true;
  return id.startsWith('envoy') && n < 13;
}

function envoyLineNo(id) {
  const m = /^envoy-(\d+)/.exec(id || '');
  return m ? Number(m[1]) : 0;
}

function xieOnStage() {
  if (chapter.beat === 'envoy') return true;
  if (chapter.seals >= 3 && chapter.beat === 'rite') return true; // 三符拆完后他在界碑旁候着，玩家走近能看见
  if (chapter.where === 'bujian' && envoyStoryDone()) return true; // 仙使退后至离开不见村前，他一直带伤在界碑旁（与 xie 热点一致）
  const id = story.scriptId || '';
  return envoyLineNo(id) >= 7 || id.startsWith('envoy-again') || id.startsWith('xie-after');
}

/** 法印砸中的那一句起，人就要到界碑旁。画面上再飞过去。 */
function xieDown() {
  if (chapter.beat === 'envoy') return true;
  if (chapter.where === 'bujian' && envoyStoryDone()) return true;
  if ((story.scriptId || '').startsWith('xie-after')) return true;
  const id = story.scriptId;
  return envoyLineNo(id) >= 9 || id.startsWith('envoy-again');
}

function baseChapterView() {
  if (chapter.where === 'ch4-luanshi') {
    return {
      wanPose: { key: 'luanshi', url: WAN, x: -1.2, z: 104, yaw: 0 },
      qingPose: { key: 'luanshi', url: QING, x: -4.2, z: 103.2, yaw: 0 },
      envoy: false,
    };
  }
  if (chapter.where === 'ch4-tingfeng') {
    return {
      wanPose: { key: 'tingfeng', url: WAN, x: -12, z: -36.5, yaw: 0 },
      qingPose: { key: 'tingfeng', url: QING, x: -13, z: -35.5, yaw: 0 },
      envoy: false,
    };
  }
  if (chapter.where === 'ch4-qingshan') {
    if (chapter.askHeard && !chapter.askDown) {
      // 祈请完毕回听风台路上：晚宁青芜在南口外引路（远离南口触发盒 z>101.95）
      return {
        wanPose: { key: 'descend', url: WAN, x: 2.4, z: 96.5, yaw: 0 },
        qingPose: { key: 'descend', url: QING, x: 4.1, z: 95.2, yaw: 0 },
        envoy: false,
      };
    }
    const atAsk = chapter.askFront || chapter.askHeard;
    return {
      wanPose: { key: atAsk ? 'ask' : 'qingshan', url: WAN, x: atAsk ? EDGE.x : -1.2, z: atAsk ? EDGE.z : 54, yaw: 0 },
      qingPose: { key: atAsk ? 'ask' : 'qingshan', url: QING, x: atAsk ? EDGE.x - 1.3 : -2.6, z: atAsk ? EDGE.z + 0.6 : 53.2, yaw: 0 },
      envoy: rite.on || (chapter.askVow && !chapter.askHeard),
      envoyPose: { x: ASK.x + 8.4, z: ASK.z - 2.2 },
    };
  }
  if (chapter.where === 'huangshan') {
    return {
      wanPose: { key: 'hu-trail-wan', url: WAN, x: -5.4, z: 24, yaw: 0 },
      qingPose: { key: 'hu-trail-qing', url: QING, x: -8.6, z: 21, yaw: 0 },
      envoy: false,
    };
  }
  if (chapter.where === 'bujian') {
    const shown = BUJIAN_VILLAGER_BEATS.has(chapter.beat);
    const xie = xieOnStage();
    return {
      wanPose: shown ? { key: 'village', url: WAN, x: VILLAGE.wan.x, z: VILLAGE.wan.z, yaw: 0 } : null,
      qingPose: shown ? { key: 'rack', url: QING, x: VILLAGE.qing.x, z: VILLAGE.qing.z, yaw: 0 } : null,
      xiePose: xie ? (chapter.beat === 'rite' && chapter.seals >= 3 && envoyLineNo(story.scriptId) < 7
        ? { key: 'ready', x: -3.3, z: 11.6, url: XIE, yaw: 0 }
        : {
          key: xieDown() ? 'hurt' : 'block',
          url: XIE,
          x: xieDown() ? VILLAGE.xieDown.x : VILLAGE.xie.x,
          z: xieDown() ? VILLAGE.xieDown.z : VILLAGE.xie.z,
          yaw: 0,
        }) : null,
      envoy: envoyOnStage(),
    };
  }
  if (chapter.where === 'yudao' && chapter.fork === 'together' && (chapter.beat === 'road' || chapter.beat === 'clear')) {
    // 南口过渡段先在前方石板路上提灯引路（玩家从 z≈35.2 出来能直接看见她回头等），走进山弯后再到前头高坎守望
    const p = peekPlayerState();
    const nearInnMouth = p?.pos ? p.pos.z > 24.5 : true;
    return {
      wanPose: nearInnMouth
        ? { key: 'road-guide', url: WAN, x: 1.85, z: 28.2, yaw: 0 }
        : { key: 'road', url: WAN, x: 3.6, z: 11, yaw: 0 },
      qingPose: null,
      envoy: false,
    };
  }
  if (chapter.beat === 'road' || chapter.beat === 'clear' || chapter.beat === 'song' || chapter.beat === 'village' || chapter.beat === 'hearth' || chapter.beat === 'rite' || chapter.beat === 'envoy') {
    return { wanPose: null, qingPose: null, envoy: false };
  }
  if (chapter.beat === 'ready' && chapter.fork === 'alone') return { wanPose: null, qingPose: null, envoy: false };
  if (chapter.beat === 'pack') {
    return { wanPose: { key: 'pack', url: WAN, x: -0.9, z: -3.5, yaw: 0 }, qingPose: null, envoy: false };
  }
  if (chapter.beat === 'ready' && chapter.fork === 'together') {
    return { wanPose: { key: 'door', url: WAN, x: 0, z: 5.2, yaw: Math.PI }, qingPose: null, envoy: false };
  }
  return { wanPose: { key: 'counter', url: WAN, x: -1.15, z: 0.55, yaw: Math.PI }, qingPose: null, envoy: false };
}

bindCastStageDeps({ getChapter: () => chapter, getBaseView: () => baseChapterView() });
bindBloodGateDeps({ getPicked: () => chapter.picked });

/** 剧情立绘视图：在原有剧情显隐规则上叠加 castStage 的同行跟随与对话临场站位。 */
export function chapterView() {
  const v = applyCastStageToView(baseChapterView());
  // 听风台道人现身引子期间：道人立牌与晚宁青芜立牌同时在镜头近处同台，满足“谁开口说话谁立绘在场”，引子结束即撤
  const inTingfengIntro = Boolean(chapter.ch4DaozhiPresent && chapter.where === 'ch4-tingfeng');
  v.daozhiPose = inTingfengIntro
    ? { key: 'ch4-daozhi-arrive', url: publicUrl('/portraits/daozhi/daozhi-stand.png'), x: TINGFENG_DAOZHI_STANDS.daozhi.x, z: TINGFENG_DAOZHI_STANDS.daozhi.z, yaw: 0 }
    : null;
  if (inTingfengIntro) {
    v.wanPose = { key: 'ch4-daozhi-wan', url: WAN, x: TINGFENG_DAOZHI_STANDS.wanning.x, z: TINGFENG_DAOZHI_STANDS.wanning.z, yaw: 0 };
    v.qingPose = { key: 'ch4-daozhi-qing', url: QING, x: TINGFENG_DAOZHI_STANDS.qingwu.x, z: TINGFENG_DAOZHI_STANDS.qingwu.z, yaw: 0 };
  }
  // 最西北角拔剑彩蛋演出期间：晚宁、青芜立牌临时站到剑龛南侧近处，演完退回原剧情点（角落在哪都有人在场）
  if (chapter.bloodEggSceneActive && chapter.where === 'huangshan') {
    v.wanPose = { key: 'ch4-blood-egg-wan', url: WAN, x: BLOOD_EGG.x - 2.2, z: BLOOD_EGG.z + 2.6, yaw: 0 };
    v.qingPose = { key: 'ch4-blood-egg-qing', url: QING, x: BLOOD_EGG.x + 2.6, z: BLOOD_EGG.z + 2.6, yaw: 0 };
  }
  return v;
}

export function noteBoss(boss, dist, fullHp, quiet) {
  if (chapter.where !== 'yudao' || chapter.cleared || !boss) return;
  // 已经挨了打就不再插话。开场白只在走近、路上没别的怪缠着的时候说。
  if (!chapter.bossIntro && boss.hp < fullHp) {
    chapter.bossIntro = true;
    boss.hold = false;
  }
  if (!chapter.bossIntro && quiet && !story.talkId && dist < 6.2) {
    chapter.bossIntro = true;
    boss.hold = true;
    playScript('boss-1', () => {
      boss.hold = false;
    });
  }
  if (boss.dead && chapter.bossPhase === 0) {
    boss.dead = false;
    boss.hp = fullHp;
    boss.fade = 0;
    boss.respawn = 99999;
    chapter.bossPhase = 1;
    boss.hold = false;
    rallyGuestMites?.();
    playScript('boss-reform');
    return;
  }
  if (boss.dead && chapter.bossPhase === 1) {
    chapter.cleared = true;
    chapter.riceOnGround = true;
    chapter.beat = 'clear';
    playScript('boss-end-1');
  }
}

export function noteRoad(pack) {
  if (urlParam.bool('drill')) return;
  if (chapter.where !== 'yudao' || story.talkId || !pack) return;
  const near = (kind, dist) => pack.some((m) => m.kind === kind && !m.dead && Math.hypot(worldPos().x - m.x, worldPos().z - m.z) < dist);
  if (!chapter.roadMoss && near('moss', 7.2)) {
    chapter.roadMoss = true;
    playScript('road-beasts-1');
    return;
  }
  if (chapter.roadMoss && !chapter.roadMite && near('mite', 7.2)) {
    chapter.roadMite = true;
    playScript('road-beasts-5');
    return;
  }
  if (chapter.roadMite && !chapter.roadWraith && near('wraith', 7.2)) {
    chapter.roadWraith = true;
    playScript('road-beasts-10');
  }
}

export function noteGuestGuard(pack, boss) {
  if (!boss || boss.dead) return;
  const guarded = pack.some((m) => m.kind === 'mite' && !m.dead && Math.hypot(m.x - boss.x, m.z - boss.z) < 8.5);
  boss.guarded = guarded;
}

export function notePlayerDown() {
  if (rite.on) {
    const stats = liveStats();
    combat.dead = false;
    combat.hp = stats.maxHp;
    combat.toast = '退开还来得及。回到台边，再站回去。';
    combat.toastAge = 2.4;
    resetRiteToPhase();
    return;
  }
  if (chapter.where === 'songjie' && chapter.xieSpar > 0) {
    const stats = liveStats();
    combat.dead = false;
    combat.hp = Math.max(1, Math.round(stats.maxHp * 0.45));
    combat.toast = '歇口气。这不是拼命，是接他的招。';
    combat.toastAge = 2.2;
    return;
  }
  if (chapter.where !== 'yudao' || chapter.cleared || chapter.bossHint) return;
  if (!chapter.bossIntro) return;
  chapter.bossHint = true;
  combat.toast = chapter.fork === 'together'
    ? '站稳。它不会追出来，你退两步它就停了。'
    : '别和雾硬拼。先清掉环绕的雾虱，再靠近残影。';
  combat.toastAge = 2.8;
}

let _sparStrikeQueued = false;
const _sparHeldMonsters = new Set();

function releaseSparHeldMonsters() {
  for (const m of _sparHeldMonsters) {
    if (!m) continue;
    m.hold = m._holdPrevVal != null ? m._holdPrevVal : false;
    m._holdByXieSpar = false;
    m.cd = Math.max(Number(m.cd) || 0, 0.6);
  }
  _sparHeldMonsters.clear();
}

/** 切磋期间定住古松附近的野怪并推离玩家近战圈，防止按 J 拆招误杀野怪或被野怪打断节奏 */
function holdMonstersForSpar(pack, px, pz) {
  if (!Array.isArray(pack)) return;
  for (const m of pack) {
    if (!m || m.dead) continue;
    if (Math.hypot(m.x - XIE_HOME_X, m.z - XIE_HOME_Z) > 18) continue;
    if (!m._holdByXieSpar) {
      m._holdPrevVal = Boolean(m.hold);
      m._holdByXieSpar = true;
      m.hold = true;
      _sparHeldMonsters.add(m);
    }
    const dx = m.x - px, dz = m.z - pz;
    const d = Math.hypot(dx, dz);
    if (d < 4.8) {
      const nx = d > 0.01 ? dx / d : 1;
      const nz = d > 0.01 ? dz / d : 0;
      m.x = px + nx * 4.8;
      m.z = pz + nz * 4.8;
      m.moving = false;
    }
  }
}

function resetSpar() {
  _sparStrikeQueued = false;
  releaseSparHeldMonsters();
  resetXieDuel();
}

/** 供键盘 J / 手机虚拟 J / HUD「J 拆招」按钮主动投递一次拆招输入（由下一帧 noteSong 消费，与普攻动作并行不冲突） */
export function notifyXieSparStrike() {
  if (!(chapter.xieSpar > 0) || story.talkId || world.paused || combat.dead) return;
  _sparStrikeQueued = true;
}

/**
 * 谢孤鸿「三招」桥接：驱动 xieSparDuel 纯逻辑状态机。
 * 破招一轮（完美拆解一招破式 或 近身普通拆满 SPAR_NEED）后清 xieSpar 并播原剧情链：
 *   第1招 → song-xie-r1-choice；第2招 → song-xie-r2-1（魂饥对话与 hunger 信物）；第3招 → song-xie-r3-choice（传心法与册子）。
 */
function tickXieSpar(dt, pack) {
  const round = chapter.xieSpar;
  if (round < 1 || round > 3 || story.talkId || world.paused) {
    _sparStrikeQueued = false;
    if (round < 1 || round > 3) resetSpar();
    return;
  }
  const plPos = world.player && world.player.pos ? world.player.pos : null;
  const px = plPos ? plPos.x : world.x;
  const pz = plPos ? plPos.z : world.z;
  holdMonstersForSpar(pack, px, pz);
  const queued = _sparStrikeQueued;
  _sparStrikeQueued = false;
  const cleared = stepXieDuel(dt, round, {
    playerX: px,
    playerZ: pz,
    striking: Boolean(world.striking || queued),
    dodging: isPlayerInvulnerable() || canGroundAoeDodge(),
  });

  // 非致命受击结算：标准 takeHit 自带 -xx 飘字、受击方向弧、hitGuard 复位与 bang 震屏顿帧；夹紧在 1 血以上绝不出死亡分支
  const dmgList = drainXieDuelDamage();
  for (const d of dmgList) {
    const safeDmg = Math.min(d.dmg || 5, Math.max(0, combat.hp - 1));
    if (safeDmg > 0) {
      takeHit(safeDmg, { x: d.fromX, z: d.fromZ });
    } else {
      combat.hurt = Math.max(combat.hurt || 0, 0.3);
      combat.hitGuard = false;
      bang({ shake: 0.18, stop: 0 });
    }
    const ps = peekPlayerState();
    if (ps && ps.knock && ps.knock.set) {
      ps.knock.set(Math.sin(d.yaw) * 4.2, 0, Math.cos(d.yaw) * 4.2);
    }
  }

  const toast = takeXieDuelToast();
  if (toast && !story.talkId) ch7Toast(toast.text, toast.dur);

  if (cleared) {
    releaseSparHeldMonsters();
    chapter.xieSpar = 0;
    if (round === 1) playScript('song-xie-r1-choice');
    else if (round === 2) playScript('song-xie-r2-1');
    else playScript('song-xie-r3-choice');
  }
}

/** 松间石阶：走近就开口，切磋按轮次拆招。不在对话里插战斗。 */
export function noteSong(pack, dt = 0.016) {
  if (urlParam.bool('drill')) return;
  if (chapter.where !== 'songjie') {
    if (chapter.xieSpar > 0 || _sparHeldMonsters.size > 0) {
      const hadSpar = chapter.xieSpar > 0;
      resetSpar();
      if (hadSpar && !story.talkId) chapter.xieSpar = 0;
    }
    return;
  }
  tickXieSpar(dt, pack);
  if (hasRelic('creed') && hasXieWhirlLearned() && chapter.songGuestMet && !chapter.xieGone && !story.talkId) chapter.xieGone = true;
  if (chapter.xieSpar > 0 || story.talkId || !pack) return;
  const pos = worldPos();
  const nearKind = (kind, dist) => pack.some((m) => m.kind === kind && !m.dead && Math.hypot(pos.x - m.x, pos.z - m.z) < dist);
  if (!chapter.songFog && pos.z < 50 && pos.z > -8) {
    chapter.songFog = true;
    playScript(hasRelic('mistPack') ? 'song-fog-ready' : 'song-fog-1');
    return;
  }
  if (!chapter.songWraith && nearKind('pineWraith', 7.2)) {
    chapter.songWraith = true;
    playScript('song-beasts-1');
    return;
  }
  if (chapter.songWraith && !chapter.songVine && nearKind('mistVine', 7.2)) {
    chapter.songVine = true;
    playScript('song-beasts-5');
    return;
  }
  if (chapter.songVine && !chapter.songBug && nearKind('woodborer', 7.2)) {
    chapter.songBug = true;
    playScript('song-beasts-7');
    return;
  }
  if (chapter.woke == null && !chapter.songGuestMet && Math.hypot(pos.x - 0.2, pos.z - (-16)) < 6.4) {
    talkGuest();
    return;
  }
  if (chapter.woke != null && !hasRelic('creed') && !chapter.xieGone && chapter.xieSpar === 0 && Math.hypot(pos.x - 3.4, pos.z - (-40)) < 6.2) {
    talkXie();
    return;
  }
  if (hasRelic('creed') && !chapter.songAfterXie && pos.z < -44) {
    talkSongWan();
    return;
  }
  // 5.1 路上的小事：古松之后、松林尽头之前，晚宁给划伤的手背缠旧布
  if (chapter.songAfterXie && !chapter.songCloth && !chapter.songNorth && pos.z < -49) {
    chapter.songCloth = true;
    playScript('song-cloth-1');
    return;
  }
  if (!chapter.songNorth && pos.z < -56) lookEdge();
}

let wander = 0;
let wanderLast = null;
let innPackAutoArmed = false; // 堂屋等她跨入自动触发闩锁：先出大圈再进圈触发，防刚选完分支原地连播下一串
let innWanTalkAutoArmed = false; // 喝完汤找晚宁谈心的跨入闩锁：避免喝汤关窗瞬间原地连弹姐姐长谈

export function noteInnWander(x, z) {
  if (urlParam.bool('drill')) return;
  if (chapter.where !== 'banshan') {
    innPackAutoArmed = false;
    innWanTalkAutoArmed = false;
    wanderLast = { x, z };
    return;
  }

  // 半山居主线自动触发：喝汤（look 未喝汤）与堂屋等她（pack）在大范围内走近即触发；喝完汤找晚宁谈心单独触发不合并
  if (!story.talkId && !world.paused && !combat.dead && !ch7Cinema.active) {
    if (chapter.beat === 'look' && !chapter.soup) {
      innWanTalkAutoArmed = false;
      if (Math.hypot(x - 3.35, z - 3.15) <= 4.2) {
        drinkSoup();
        wanderLast = { x, z };
        return;
      }
    } else if (chapter.beat === 'look' && chapter.soup) {
      // 晚宁谈心触发圈中心在柜台前 (-0.7, 2.0)：先离开 3.4m 圈外一次，再走入 2.6m 圈内自动开启谈心
      const dWan = Math.hypot(x - (-0.7), z - 2.0);
      if (dWan > 3.4) innWanTalkAutoArmed = true;
      if (innWanTalkAutoArmed && dWan <= 2.6) {
        innWanTalkAutoArmed = false;
        playScript('inn-after-1');
        wanderLast = { x, z };
        return;
      }
    } else {
      innWanTalkAutoArmed = false;
    }
    if (chapter.beat === 'pack') {
      const dWait = Math.hypot(x - 1.2, z - 3.2);
      if (dWait > 5.6) innPackAutoArmed = true;
      if (innPackAutoArmed && dWait <= 4.8) {
        innPackAutoArmed = false;
        finishPack();
        wanderLast = { x, z };
        return;
      }
    } else {
      innPackAutoArmed = false;
    }
  } else {
    innPackAutoArmed = false;
  }

  if (chapter.beat !== 'look' || chapter.innWander || story.talkId) {
    wanderLast = { x, z };
    return;
  }
  if (wanderLast) wander += Math.hypot(x - wanderLast.x, z - wanderLast.z);
  wanderLast = { x, z };
  if (wander < 16) return;
  chapter.innWander = true;
  playScript('inn-wander');
}

function worldPos() {
  const s = peekPlayerState();
  return s?.pos ? { x: s.pos.x, z: s.pos.z } : { x: 0, z: 0 };
}

let resetRoad = null;
let rallyGuestMites = null;
let resetSong = null;
let resetEast = null;
let resetVillage = null;
let resetEdge = null;
let resetWest = null;

export function bindRoadReset(fn) {
  resetRoad = fn;
}

export function bindGuestMites(fn) {
  rallyGuestMites = fn;
}

export function bindSongReset(fn) {
  resetSong = fn;
}

export function bindEastReset(fn) {
  resetEast = fn;
}

export function bindVillageReset(fn) {
  resetVillage = fn;
}

export function bindEdgeReset(fn) {
  resetEdge = fn;
}

export function bindWestReset(fn) {
  resetWest = fn;
}

/** 松间石阶的箱子。永久成长药只放在假岔路尽头和西坡林角。 */
const SONG_CHESTS = [
  { id: 'songChest', x: -3.0, z: -32.4, pot: 'hp', n: 1 },
  { id: 'songChestSW', x: -18, z: 52, pot: 'hp', n: 2 },
  { id: 'songChestSE', x: 16, z: 50, pot: 'mp', n: 1 },
  { id: 'songChestNE', x: 12, z: -52, pot: 'hp', n: 1 },
  { id: 'songChestFork', x: -14.4, z: -3.2, perm: 'bodyDew' },
  { id: 'songChestWest', x: -22, z: 36, perm: 'edgeSand' },
];

const CHEST_LOOT = {
  eastChest: { pot: 'hp', n: 1, relic: 'skillBeng', skillToast: '《崩山诀》' },
  westChest: { pot: 'hp', n: 1, accessory: 'pineAmulet' },
  huangshanQiChest: { pot: 'hp', n: 1, relic: 'skillJuqi', skillToast: '《聚气归元诀》' },
  ...Object.fromEntries(SONG_CHESTS.map((c) => [c.id, c])),
};

/** 血纹碑门交互：嵌 1 枚潮核，碑墙 1.5 秒沉入地下并同步撤碰撞（纯画面无音效）。 */
function openBloodGateByInteract(gateId) {
  const g = BLOOD_GATE_BY_ID[gateId];
  if (!g || isBloodGateOpen(gateId) || story.talkId) return false;
  if (getMapId() !== 'ch8-stele-maze' && chapter.where !== 'ch8-stele-maze') return false;
  const r = tryOpenBloodGate(gateId);
  if (!r.ok) {
    if (r.reason === 'needCore') {
      combat.toast = `碑面血槽是干的（现有血纹潮核 ${getBloodCores()} 枚，需 1 枚）——在碑巷猎杀鬼怪就会凝出潮核，攒够嵌进碑槽就能开碑`;
      combat.toastAge = 5.2;
    }
    return false;
  }
  combat.toast = g.kind === 'zangmen'
    ? '潮核嵌入血槽，暗红符纹一路烧亮——最深处的葬门禁龛碑门缓缓沉入地下，碑后暗室露了出来！'
    : '潮核嵌入血槽——封巷血纹碑门沉入地下，碑后秘库暗室已开启！';
  combat.toastAge = 5.5;
  return true;
}

// 剑冢专属剧情立绘站位（仅剑冢剧情对话进行中非 null，供迷宫场景两个 DynamicCastStand 渲染）
let zangmenTombCastState = null;
export function getZangmenTombCast() {
  if (!story.talkId) { zangmenTombCastState = null; return null; }
  return zangmenTombCastState;
}

function placePlayerMaze(x, z, lookX, lookZ) {
  const w = mazeResolvePlayer(x, z);
  const p = peekPlayerState();
  if (p?.pos) {
    p.pos.set(w.x, terrainHeight(w.x, w.z), w.z);
    p.vel?.set(0, 0, 0);
    p.camYaw = Math.atan2(w.x - lookX, w.z - lookZ);
    p.camPitch = 0.15;
    p.camDist = 5.8;
    p.camSnap = true;
  }
  world.x = w.x; world.z = w.z;
  return { x: w.x, z: w.z };
}

function startZangmenTombScene() {
  if (!canInteractZangmenTomb(chapter.picked) || story.talkId) return false;
  if (getMapId() !== 'ch8-stele-maze' && chapter.where !== 'ch8-stele-maze') return false;
  const zg = BLOOD_GATES.find((b) => b.kind === 'zangmen');
  const ux = zg.ux, uz = zg.uz;
  // 此处晚宁尚困血海失忆、青芜守约只留入口：二人立牌均不挂上，仅小武一人上前，与剑冢碑铭和旁白对话
  placePlayerMaze(zg.cx + ux * 1.35, zg.cz + uz * 1.35, zg.contentX, zg.contentZ);
  zangmenTombCastState = null;

  playLines([
    ch7Bubble('zangmen-tomb-1', '旁白', '', '碑门沉到底，暗龛里连一座石像都没有，只在正中垒着一座黑曜石的旧剑冢。冢上无名无姓，斜插着一把宽背黑剑，暗金骨锁一道道缠满剑身，剑脊里像封着一汪没有流干的血。'),
    ch7Bubble('zangmen-tomb-2', '旁白', '', '剑冢底座侧面被磨去大半，露出几列极深的凿字，笔画不像祭文，倒像有人拿剑尖一刀一刀刻上去的：「葬门非葬。葬者，门中之祸也。」'),
    ch7Bubble('zangmen-tomb-3', '小武', '', '葬门非葬……这名字不是叫人来葬谁，是要这扇门里的祸，永远烂在门里。'),
    ch7Bubble('zangmen-tomb-4', '旁白', '', '凿字往下还有一行小些的字迹，被血气浸得发乌：五十年前山隙初开，阴潮裹着凶物往上涌。守门人以凶剑为栓，把「门」与「葬送」两道气封在一处——所谓葬门，是要葬掉门里往外爬的东西。'),
    ch7Bubble('zangmen-tomb-5', '小武', '', '拿凶剑当门栓，把往外爬的东西连同这道门一起钉死……原来叫它葬门，是这个意思。'),
    ch7Bubble('zangmen-tomb-6', '旁白', '', '指尖离剑柄还差三寸，掌心的山印猛地一烫。剑身上缠着的暗金骨锁像活过来的蛇，一节一节立起，锁尖齐齐对准你的手腕。'),
    ch7Bubble('zangmen-tomb-7', '旁白', '', '碑座残刻忽然渗出暗红微光，几行被血垢糊住的字逐一亮起，字字都像敲在骨头上：「血棘饮血，只认山印。此剑饮过凶气，只认压得住它的山应印记。握不住，便拿你的骨头做栓。」'),
    ch7Bubble('zangmen-tomb-8', '小武', '', '只认压得住它的印记？好得很。那就看看是你先绞断我的手腕，还是我先镇住你这身凶气。'),
    ch7Bubble('zangmen-tomb-9', '旁白', '', '你没有退。迎着那排立起来的骨锁，一把握住冰得像寒铁一样的剑柄——掌心瞬间被震得发麻，暗金骨锁猛地收紧，像要连着你的骨血一起绞碎！'),
    ch7Bubble('zangmen-tomb-10', '小武', '', '五十年前守门人拿你当栓，是因为没人敢握你。今天换我来——给我松开！'),
    ch7Bubble('zangmen-tomb-11', '旁白', '', '暗红血气顺着剑脊往手腕里钻，眼前发黑，耳朵里响起千百块碑石同时摩擦的闷响。你守住请山台上悟得的那口气：意守丹田，劲走脊背——武来，镇！'),
    ch7Bubble('zangmen-tomb-12', '小武', '', '听见没有？你在碑底下饿了这么多年，等的不就是一只敢握你的手？我的命，轮不到一把剑来收！'),
    ch7Bubble('zangmen-tomb-13', '旁白', '', '话音落下的一瞬，掌心里山印金光大盛。那道金光顺着剑脊里的血海一路劈到底，方才还疯狂绞紧的暗金骨锁齐齐一颤，紧接着寸寸崩散，化成细碎的金红铁屑熔回了黑曜剑身。'),
    ch7Bubble('zangmen-tomb-14', '旁白', '', '剑身的暗红光芒慢慢敛回那道血脊里，沉下去，稳住了。冢座背面最后一道刻痕也亮了一亮——「剑在，门闭」，四个字只有刀痕，再没有一个多余的字。'),
    ch7Bubble('zangmen-tomb-15', '小武', '', '门里往外爬的东西，才该怕你。跟我出去——该算的账，咱们一笔一笔算清楚。'),
  ], () => {
    chapter.picked.mazeZangmenTaken = true;
    grantWeapon('zangmen');
    equipWeapon('zangmen');
    zangmenTombCastState = null;
    combat.toast = '终极魔剑认主 · 【血狱·葬门】（攻 228）已装备，被动「血煞狂潮」觉醒';
    combat.toastAge = 7.0;
  });
  return true;
}

/** 后期隐秘木宝箱：多种奖励合并一次入包与一次提示；武器/永久药已达上限或持有时自动折算，绝不给空箱也不给铜钱。 */
function grantAccessoryFromChest(accId) {
  if (!accId || !ACCESSORIES[accId]) return false;
  const ok = grantAccessory(accId);
  if (ok && !combat.accessory) equipAccessory(accId);
  return ok;
}

/** 配饰专属隐蔽宝箱：开箱写 chapter.picked[flag]（<Chest> 自动弹盖放金光），发对应配饰并支持老档补发与空槽自动穿戴 */
function openAccessoryChest(id) {
  const cfg = ACCESSORY_CHEST_BY_ID[id];
  if (!cfg) return false;
  if (getMapId() !== cfg.mapId && chapter.where !== cfg.mapId) return false;
  const aname = ACCESSORIES[cfg.accessory]?.name || '配饰';
  if (chapter.picked[cfg.flag]) {
    if (!combat.ownedAccessory?.[cfg.accessory] && grantAccessoryFromChest(cfg.accessory)) {
      combat.toast = `箱底还压着配饰「${aname}」· 已收入背包${combat.accessory === cfg.accessory ? '并戴上' : ''}`;
      combat.toastAge = 4.8;
      return true;
    }
    combat.toast = '这只木箱已经空了';
    combat.toastAge = 1.8;
    return true;
  }
  chapter.picked[cfg.flag] = true;
  if (grantAccessoryFromChest(cfg.accessory)) {
    const worn = combat.accessory === cfg.accessory;
    combat.toast = `打开隐秘木箱 · 获得配饰「${aname}」${worn ? '，已为你戴上' : '（背包「配饰」栏可穿戴）'}`;
    combat.toastAge = 5.4;
  } else {
    combat.pots.hpBig = (combat.pots.hpBig || 0) + 1;
    combat.toast = `打开隐秘木箱 · 配饰已拥有，折算还魂丹×1`;
    combat.toastAge = 3.6;
  }
  return true;
}

function openHiddenChest(id) {
  const cfg = HIDDEN_CHEST_BY_ID[id];
  if (!cfg) return false;
  if (chapter.picked[cfg.flag]) {
    combat.toast = '旧木箱已经空了';
    combat.toastAge = 1.6;
    return true;
  }
  chapter.picked[cfg.flag] = true;
  const loot = cfg.loot || {};
  const names = [];
  if (loot.potions) {
    for (const [k, n] of Object.entries(loot.potions)) {
      if (!POTIONS[k] || !(n > 0)) continue;
      combat.pots[k] = (combat.pots[k] || 0) + Math.round(n);
      names.push(n > 1 ? `${POTIONS[k].name}×${n}` : POTIONS[k].name);
    }
  }
  if (loot.buffs) {
    for (const [k, n] of Object.entries(loot.buffs)) {
      if (!BUFF_ITEMS[k] || !(n > 0)) continue;
      if (grantBuffItem(k, Math.round(n))) names.push(n > 1 ? `${BUFF_ITEMS[k].name}×${n}` : BUFF_ITEMS[k].name);
    }
  }
  if (loot.perm) {
    if (grantPermanentItem(loot.perm, 1)) {
      names.push(PERMANENT_ITEMS[loot.perm]?.name || '珍稀奇物');
    } else {
      // 已达全局服用上限：自动折算还魂丹，不让玩家白跑
      combat.pots.hpBig = (combat.pots.hpBig || 0) + 2;
      names.push('还魂丹×2');
    }
  }
  if (loot.weapon) {
    if (grantWeapon(loot.weapon)) {
      names.push(WEAPONS[loot.weapon]?.name || '兵器');
    } else {
      const xpFallback = loot.weaponXp || 4000;
      gainXp(xpFallback);
      names.push(`旧兵器心得（经验+${xpFallback}）`);
    }
  }
  if (loot.relic) {
    if (!hasRelic(loot.relic) && giveRelic(loot.relic)) names.push(RELICS[loot.relic]?.name || '武学秘籍');
  }
  if (loot.xp && loot.xp > 0) {
    gainXp(loot.xp);
    names.push(`经验+${loot.xp}`);
  }
  combat.toast = names.length ? `打开旧木箱 · 获得 ${names.join('、')}` : '箱底只余一层薄灰';
  combat.toastAge = 4.2;
  return true;
}

/** 中后期新增路边补给木箱：药 + 临时增益药 +（部分）永久奇物 + 经验；一次性开启写 chapter.picked[flag] */
function openMapSupplyChest(id) {
  const cfg = getMapSupplyChest(id);
  if (!cfg) return false;
  if (chapter.picked[cfg.flag]) return true; // 已开过不再重复发奖
  chapter.picked[cfg.flag] = true;
  const loot = cfg.loot || {};
  const names = [];
  for (const [pk, n] of Object.entries(loot.potions || {})) {
    const cnt = Math.max(1, Math.round(n));
    combat.pots[pk] = (combat.pots[pk] || 0) + cnt;
    names.push(`${POTIONS[pk]?.name || pk}×${cnt}`);
  }
  for (const [bk, n] of Object.entries(loot.buffs || {})) {
    const cnt = Math.max(1, Math.round(n));
    combat.buffPots[bk] = Math.min(99, (combat.buffPots[bk] || 0) + cnt);
    names.push(`${BUFF_ITEMS[bk]?.name || bk}×${cnt}`);
  }
  const permId = cfg.perm || loot.perm;
  if (permId) {
    const got = grantPermanentItem(permId, 1);
    if (got) {
      names.push(`${PERMANENT_ITEMS[permId]?.name || '永久奇物'}×1（极稀有）`);
    } else {
      // 撞全局服用上限：自动折算还魂丹×2，绝不吞掉宝箱奖励
      combat.pots.hpBig = (combat.pots.hpBig || 0) + 2;
      names.push('还魂丹×2（奇物满额折算）');
    }
  }
  if (loot.xp) gainXp(loot.xp);
  combat.toast = `开启补给木箱：获得 ${names.join('、')}`;
  combat.toastAge = 4.5;
  return true;
}

function openChest(id) {
  const loot = CHEST_LOOT[id];
  if (!loot) return false;
  const accId = loot.accessory && ACCESSORIES[loot.accessory] ? loot.accessory : null;
  if (chapter.picked[id]) {
    // 旧档兼容：箱子若在本版本前已开过，补发尚未持有的武功秘籍与配饰，绝不吞奖励
    const notes = [];
    if (loot.relic && !hasRelic(loot.relic)) {
      giveRelic(loot.relic);
      const book = RELICS[loot.relic]?.name || loot.skillToast || '武功秘籍';
      notes.push(`箱底还压着一本旧册 · 获得${book}（对应武学已习得）`);
    }
    if (accId && !combat.ownedAccessory?.[accId] && grantAccessoryFromChest(accId)) {
      notes.push(`箱底另留着配饰「${ACCESSORIES[accId].name}」（已收入背包）`);
    }
    if (notes.length) {
      combat.toast = notes.join('；');
      combat.toastAge = 3.6;
    }
    return true;
  }
  chapter.picked[id] = true;
  const names = [];
  if (loot.pot) {
    combat.pots[loot.pot] = (combat.pots[loot.pot] || 0) + (loot.n || 1);
    names.push(POTIONS[loot.pot].name);
  }
  if (loot.relic) {
    giveRelic(loot.relic);
    names.push(RELICS[loot.relic]?.name || '武功秘籍');
  }
  if (accId) {
    if (grantAccessoryFromChest(accId)) names.push(`配饰「${ACCESSORIES[accId].name}」`);
    else { combat.pots.hpMid = (combat.pots.hpMid || 0) + 1; names.push('凝元丹'); }
  }
  if (loot.perm) {
    grantPermanentItem(loot.perm, 1);
    if (names.length) {
      combat.toast = `得到${names.join('、')}`;
      combat.toastAge = 2.6;
    }
    return true;
  }
  combat.toast = names.length ? `得到${names.join('、')}${loot.relic ? ' · 武学已习得' : ''}` : '箱子是空的';
  combat.toastAge = loot.relic || accId ? 3.2 : 1.8;
  return true;
}

function takeOnce(flag, mat, name) {
  if (chapter.picked[flag]) {
    if (mat !== 'water') {
      combat.toast = `${name}已经捡过了`;
      combat.toastAge = 1.4;
    }
    return false;
  }
  chapter.picked[flag] = true;
  giveMat(mat);
  combat.toast = `得到${name}`;
  combat.toastAge = 1.6;
  return true;
}

export function resetChapterForTests() {
  resetChapter();
}

bindScriptState(() => chapter);
// 正式运行时必须注入秘方解锁读取（原只 import 未 bind，测试手动 bind 掩盖了漏绑，导致学完秘方材料页仍不显示）
bindAlchemyUnlock(() => Boolean(chapter.ch6AlchemyLearned));
bindMeteorQflags(() => chapter.qflags); // 陨石天降终身 10 次计数随 qflags 持久入档
bindCh5EventState(() => chapter);
onStoryChoose((choiceId) => {
  // 旧客点「唤醒他」这一刻记录是否端出凉饭：song-wake-rice 凉饭留下旧碗，song-wake-norice 无饭暖手不留碗
  if (choiceId === 'wake' && (story.scriptId || '') === 'song-guest-choice') {
    chapter.picked.guestWokeWithRice = Boolean(hasRelic('rice'));
  }
  playChoice(choiceId);
});

function playerSpot() {
  const s = peekPlayerState();
  return s?.pos ? { x: s.pos.x, z: s.pos.z } : null;
}

function anchorSpot(name) {
  if (!name) return null;
  if (name === 'player') return playerSpot();
  return storyAnchor(getMapId(), name);
}

/** 台词上挂着 fx 的，就按落点把那张特效排上。落点找不到就不放，不猜。 */
onStoryFx((fx) => {
  const list = Array.isArray(fx) ? fx : [fx];
  for (const item of list) {
    if (!item) continue;
    if (item.id === 'envoy-seal' && (getMapId() === 'bujian' || chapter.where === 'bujian')) {
      // envoy-9 切到这句时谢孤鸿已在界碑旁：自动把镜头与小武身体正对仙使和谢的中点，两人完整框在正中不斜对房屋
      focusEnvoySealFrame();
    }
    const spot = anchorSpot(item.at);
    if (!spot) continue;
    const from = anchorSpot(item.from);
    playStoryFx(item.id, {
      x: spot.x,
      z: spot.z,
      y: terrainHeight(spot.x, spot.z),
      fromX: from?.x,
      fromZ: from?.z,
      fromY: from ? terrainHeight(from.x, from.z) : undefined,
      duration: item.duration,
    });
  }
});

// 第四章三风口 sideWind 支线（惰性依赖注入单例：只在首次交互调用时组装 deps，模块顶层零提前求值）
let _sideWindApiInstance = null;
function getSideWindApi() {
  if (!_sideWindApiInstance) {
    _sideWindApiInstance = createSideWindApi({
      WAN_PORTRAIT, ch7Bubble, chapter, giveRelic, playLines
    });
  }
  return _sideWindApiInstance;
}

// 老周/周伯交互与门牌针线纸鸢拾取提示支线（惰性依赖注入单例：只在首次交互调用时组装 deps，模块顶层零提前求值）
let _villageErrandsApiInstance = null;
function getVillageErrandsApi() {
  if (!_villageErrandsApiInstance) {
    _villageErrandsApiInstance = createVillageErrandsApi({
      ELDER_FACE, ZHOU_FACE, ch7Bubble, chapter, combat, playLines, playScript, grantWeapon, equipWeapon, gainXp, liveStats
    });
  }
  return _villageErrandsApiInstance;
}

// 第六章玉片开井与下井进第七章流程支线（惰性依赖注入单例：只在首次交互调用时组装 deps，模块顶层零提前求值）
let _ch6WellDescentApiInstance = null;
function getCh6WellDescentApi() {
  if (!_ch6WellDescentApiInstance) {
    _ch6WellDescentApiInstance = createCh6WellDescentApi({
      ch6Flow, ch6Toast, chapter, enterMap, hasRelic, playScript, playStoryFade, scriptChainIds, story, triggerWellBlackMist, urlParam
    });
  }
  return _ch6WellDescentApiInstance;
}
