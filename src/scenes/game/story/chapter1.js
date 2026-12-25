import { publicUrl } from '../../../lib/publicUrl';
import { urlParam } from '../../../lib/hooks/useUrlParams';
import { BEAN_WOMAN, VILLAGE } from '../maps/bujian/layout';
import { CARVE, LOOK, SIGN, WIND1 } from '../maps/ch4-luanshi/layout';
import { BROKEN, DECK, STONE, WIND2, WIND3 } from '../maps/ch4-tingfeng/layout';
import { ASK, EDGE, FRONT } from '../maps/ch4-qingshan/layout';
import * as C7_STAIR from '../maps/ch7-stair/layout';
import * as C7_STREET from '../maps/ch7-street/layout';
import * as C7_GATE from '../maps/ch7-gate/layout';
import * as C6_CLOUD from '../maps/ch6-cloudroad/layout';
import * as C6_OUTER from '../maps/ch6-outer/layout';
import * as C6_INNER from '../maps/ch6-inner/layout';
import * as C6_WELL from '../maps/ch6-well/layout';
import { resetRiteToPhase, rite, startRite, stopRite } from './askRite';
import { HERB as EAST_HERB } from '../maps/yudao-east/layout';
import { HERB as WEST_HERB } from '../maps/yudao-west/layout';
import { hotspotOf } from '../maps/links';
import { storyAnchor } from '../maps/anchors';
import { enterMap, getMapId } from '../maps/registry';
import { terrainHeight } from '../maps/ground';
import { clearStoryFx, playStoryFx } from '../fx/storyFxStore';
import { clearStoryFade, playStoryFade } from './storyFade';
import { triggerWellBlackMist } from './ch6WellFx';
import { bootHoldsInn } from '../stores/boot';
import { combat, ARMOR_ORDER, equipArmor, equipWeapon, grantArmor, grantBuffItem, grantPermanentItem, liveStats, POTIONS, WEAPON_ORDER, world } from '../stores/combatStore';
import { peekPlayerState } from '../stores/gameSession';
import { giveMat, giveRelic, hasRelic, matCount, resetRelics, takeMat } from './relics';
import { sprinkle } from './mist';
import { bindScriptState, playChoice, playScript, playScriptWithCg } from './script';
import { closeTalk, closeTalkForce, onStoryChoose, onStoryFx, onStoryReset, story } from './storyStore';
import { bindCh8SyncProviders, ch8InteractSync, ch8Reset, ch8Restore, ch8Snapshot, ch8SpotsSync } from './ch8Bridge';
import { ch9InteractSync, ch9ResetBridge, ch9SpotsSync } from './ch9Bridge';

const WAN = publicUrl('/portraits/wanning/wanning-stand.png');
const QING = publicUrl('/portraits/qingwu/qingwu-stand.png');
const XIE = publicUrl('/portraits/xie/xie-stand.png');

/** 不见村第三程的可交互点。人物立绘/屋舍沿用现有点位，额外探索点错开站位。 */
const V3 = {
  asang: VILLAGE.yard,
  xiaoman: VILLAGE.child,
  yard: { x: VILLAGE.yard.x - 1.7, z: VILLAGE.yard.z + 1.7 },
  shaichang: { x: -1.0, z: 1.0 },
  citang: { x: -23.7, z: -4.2 },
  alley: { x: -1.8, z: 4.4 },
  bench: { x: -0.8, z: 12.8 },
  needle: { x: -2.0, z: 9.0 },
};

const CH7_FLAGS = [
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
  xieSpar: 0,
  askLook: false,
  askWind1: false,
  askWind2: false,
  askWind3: false,
  sideWind: false,
  askStele: false,
  askStone: false,
  askDeck: false,
  askFront: false,
  askVow: false,
  wulaiAwake: false,
  askHeard: false,
  askCost: false,
  askDown: false,
  picked: {},
};
for (const k of CH7_FLAGS) chapter[k] = false;
for (const k of CH6_FLAGS) chapter[k] = CH6_STR_FLAGS.has(k) ? '' : false;
for (const k of CH9_BOOL_FLAGS) chapter[k] = false;
for (const k of CH9_STR_FLAGS) chapter[k] = '';

function resetChapter() {
  ch8Reset();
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
  chapter.xieSpar = 0;
  chapter.askLook = false;
  chapter.askWind1 = false;
  chapter.askWind2 = false;
  chapter.askWind3 = false;
  chapter.sideWind = false;
  chapter.askStele = false;
  chapter.askStone = false;
  chapter.askDeck = false;
  chapter.askFront = false;
  chapter.askVow = false;
  chapter.wulaiAwake = false;
  chapter.askHeard = false;
  chapter.askCost = false;
  chapter.askDown = false;
  chapter.picked = {};
  stopRite();
  resetSpar();
  wander = 0;
  wanderLast = null;
  for (const k of CH7_FLAGS) chapter[k] = false;
  for (const k of CH6_FLAGS) chapter[k] = CH6_STR_FLAGS.has(k) ? '' : false;
  for (const k of CH9_BOOL_FLAGS) chapter[k] = false;
  for (const k of CH9_STR_FLAGS) chapter[k] = '';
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
  'songNorth', 'xieGone', 'xieSpar',
  'askLook', 'askWind1', 'askWind2', 'askWind3', 'sideWind',
  'askStele', 'askStone', 'askDeck', 'askFront', 'askVow', 'wulaiAwake', 'askHeard', 'askCost', 'askDown',
  'CH05_pact',
  ...CH7_FLAGS,
  ...CH6_FLAGS,
  ...CH9_BOOL_FLAGS,
  ...CH9_STR_FLAGS,
];

export function snapshotChapter() {
  const out = { picked: { ...chapter.picked }, ch8: ch8Snapshot() };
  for (const key of CHAPTER_SAVE_KEYS) out[key] = chapter[key];
  return out;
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
    if (relics.creed) chapter.xieGone = true;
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
    chapter.xieGone = true;
    if (chapter.woke == null) chapter.woke = true;
  }
}

export function applyChapter(raw, mapId, relics = {}) {
  ensureCh8Providers();
  if (raw && typeof raw === 'object') {
    ch8Restore(raw.ch8);
    for (const key of CHAPTER_SAVE_KEYS) {
      if (raw[key] !== undefined) chapter[key] = raw[key];
    }
    chapter.picked = raw.picked && typeof raw.picked === 'object' ? { ...raw.picked } : {};
    chapter.where = mapId || chapter.where;
    // 旧档没有悟得标记：已经过了请山台立誓的按已悟得处理
    if (raw.wulaiAwake === undefined && raw.askVow) chapter.wulaiAwake = true;
    chapter.started = true;
    if (relics.creed && raw.xieGone === undefined) chapter.xieGone = true;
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
export function prepareDrill(mapId = '') {
  chapter.started = true;
  chapter.beat = 'road';
  // 试招页：6 把武器默认都在背包里，方便直接切换试招（不影响正式流程的新档）
  for (const id of WEAPON_ORDER) combat.owned[id] = true;
  if (!chapter.fork) chapter.fork = 'alone';
  giveRelic('creed');
  closeTalk();
  const id = MAPS_DRILL.has(mapId) ? mapId : '';
  if (id.startsWith('ch8-')) applyCh8DrillBuild();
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

const MAPS_DRILL = new Set(['banshan', 'yudao', 'yudao-east', 'yudao-west', 'songjie', 'bujian', 'bujian-edge', 'huangshan', 'ch4-luanshi', 'ch4-tingfeng', 'ch4-qingshan', 'ch5-nightroad', 'ch5-market-a', 'ch5-market-b', 'ch6-cloudroad', 'ch6-outer', 'ch6-inner', 'ch6-well', 'ch7-stair', 'ch7-street', 'ch7-gate', 'ch8-bloodsea', 'ch8-fall', 'ch8-stele-maze', 'ch8-steps', 'ch9-well', 'ch9-night', 'ch9-pine']);

const CH8_MAP_IDS = new Set(['ch8-fall', 'ch8-bloodsea', 'ch8-stele-maze', 'ch8-steps']);
const CH9_MAP_IDS = new Set(['ch9-well', 'ch9-night', 'ch9-pine']);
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
};

function isStoryEntryInPlace(preset) {
  if (storyEntryAppliedKey !== preset) return false;
  if (getMapId() !== STORY_ENTRY_MAP[preset] || chapter.where !== STORY_ENTRY_MAP[preset]) return false;
  if (preset === 'bujian') return chapter.beat === 'village' || chapter.beat === 'hearth';
  if (preset === 'bujian-seal') return Boolean(story.talkId) || chapter.beat === 'rite' || chapter.beat === 'envoy' || chapter.seals > 0;
  return true; // bujian-return / ch4-front 只要人已在目标图且章节字段就位即算已生效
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
export async function startStoryEntry(name = 'bujian') {
  const preset = Object.hasOwn(STORY_ENTRY_MAP, name) ? name : 'bujian';
  if (isStoryEntryInPlace(preset)) return;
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
  if (storyEntry) {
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
  playScript('inn-soup');
}

function lookEarring() {
  if (chapter.beat === 'pack') {
    playScript(chapter.earring ? 'inn-rack' : 'inn-earring');
    return;
  }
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
  });
}

export function returnInn() {
  if (chapter.where !== 'yudao') return;
  chapter.where = 'banshan';
  return enterMap('banshan', { place: 'door' });
}

export function interact(id) {
  if (story.talkId) return;
  if (isLegacyCh6MapInCh9Progress()) {
    // 已进入第九程（旧档落在 ch6-* 图）时，严禁触发任何第六章旧剧情/下井/去夜市门，只放行回第九程
    if (id === 'ch9ReturnFromLegacyCh6') ch9InteractSync(id);
    return;
  }
  if (CH8_MAP_IDS.has(getMapId())) { ensureCh8Providers(); ch8InteractSync(id); return; }
  if (CH9_MAP_IDS.has(getMapId()) || CH9_GATE_HOTSPOTS.has(id) || (typeof id === 'string' && id.startsWith('ch9'))) { ch9InteractSync(id); return; }
  if (id === 'toDoorStreet') { leaveStairToStreet(); return; }
  if (id === 'toWellStair') { leaveStreetToStair(); return; }
  if (id === 'toGatehouse') { leaveStreetToGate(); return; }
  if (id === 'backDoorStreet') { leaveGateToStreet(); return; }
  if (id === 'toCloudroad') return leaveMarketBToCloudroad();
  if (id === 'backMarket') return returnMarketBFromCloudroad();
  if (typeof id === 'string' && id.startsWith('ch7')) { interactCh7(id); return; }
  if (typeof id === 'string' && id.startsWith('ch6')) { interactCh6(id); return; }
  if (id === 'wanning') {
    if (chapter.where === 'bujian') {
      if (chapter.beat === 'rite' || chapter.beat === 'envoy') playScript('village-wan-envoy');
      else if (chapter.metQing && chapter.metDoor && !chapter.metTruth) playScript('village-truth-1');
      else if (chapter.metTruth) playScript('village-hold');
      else playScript('village-wan');
      return;
    }
    if (chapter.where === 'songjie') {
      talkSongWan();
      return;
    }
    if (chapter.beat === 'look') playScript('inn-wan-look');
    else if (chapter.beat === 'pack') playScript(chapter.fork === 'alone' ? 'inn-wan-pack-alone' : 'inn-wan-pack-together');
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
      if (envoyStoryDone()) playScript('xie-after-1', () => playScriptWithCg('xie-after-12', 'ch3-xie-flashback'));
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
    playScript('song-guest-gone');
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
  else if (id === 'lookStone') {
    if (!chapter.askLook) {
      chapter.askLook = true;
      playScript('ch4-look');
    } else playScript('ch4-look-again');
  }
  else if (id === 'wind1') {
    chapter.askWind1 = true;
    markWind();
    playScript(chapter.askCost ? 'ridge-sign-lost' : 'ch4-wind1');
  }
  else if (id === 'wind2') {
    chapter.askWind2 = true;
    markWind();
    playScript(chapter.askCost ? 'ridge-sign-lost' : 'ch4-wind2');
  }
  else if (id === 'wind3') {
    chapter.askWind3 = true;
    markWind();
    playScript(chapter.askCost ? 'ridge-sign-lost' : 'ch4-wind3');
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
    if (chapter.askCost && !chapter.askDown) {
      chapter.askDown = true;
      chapter.beat = 'ask';
      playScript('ch4-down');
    } else if (chapter.askDown) playScript('ch4-down-again');
    else if (!chapter.askDeck) {
      chapter.askDeck = true;
      playScript('ch4-deck');
    } else playScript(chapter.askCost ? 'ch4-down-again' : 'ch4-deck-again');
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
  chapter.where = 'ch7-street';
  return enterMap('ch7-street', { place: 'north' });
}

/** 供第六章末或测试从井底直接进第七章入口（石阶单向向下，不做 walking leave 回井）。 */
export function enterLaiChengFromWell() {
  chapter.where = 'ch7-stair';
  return enterMap('ch7-stair', { place: 'top' }).then(() => {
    if (!chapter.ch7Entered && !urlParam.bool('drill')) playScript('ch7-stair-arrive');
  });
}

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
      ch7Toast('灯油快没了。可它还没灭。灯芯只剩很短一截，光晕压在冷青色的石板上。', 6.0);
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
        ch7Toast('在旧桌边坐过一会儿了。冷屋里那一点底火的热气，让人能接着往下走。');
      } else if (chapter.ch7SistersTalked) {
        playScript('ch7-food-rest');
      } else {
        ch7Toast('烟熏黑的布帘后头，两张旧桌、几条长凳，粗碗落着薄灰，后厨大灶冷着。现在还不是坐下歇脚的时候。', 6.2);
      }
      return;
    case 'ch7RiceTable':
      if (!chapter.ch7SistersTalked) {
        ch7Toast('靠窗的旧桌擦得很干净，只有旧痕。灶火还没起，这碗饭先别动。');
      } else if (hasRelic('rice') && !chapter.ch7RiceSentOff) {
        playScript('ch7-rice-send');
      } else if (chapter.woke === true || chapter.ch7RiceSentOff) {
        playScript('ch7-rice-already');
      } else {
        ch7Toast('桌面上有一圈很久以前留下的汤渍，像谁曾在这里吃过一顿。晚宁轻声：“有点可惜。”');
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
          ch7Toast('最后一遍更打完了。旧更铺小柜里留着一包【厚土膏】×1 和 3 枚旧铜钱。', 6.0);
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
      if (!chapter.ch7MetWanshu) playScript('ch7-wanshu-meet');
      else playScript('ch7-wanshu-again');
      return;
    case 'ch7Wanning':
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
      if (!chapter.ch7GateWarned) playScript('ch7-gate-warning');
      else ch7Toast('旧城门关得死死的。门缝里渗出的风冷得扎手，而下面的铜门环却被摸得发亮——那是守门的人一年年摸出来的。', 6.0);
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
  if (!chapter.picked.ch7FoundCityMail && !combat.ownedArmor?.cityMail) {
    list.push({ id: 'ch7Mail', label: '柜后的旧甲（可选）', x: S.mailChest.x, z: S.mailChest.z, priority: 1 });
  }
  if (!chapter.picked.ch7CoinJar) {
    list.push({ id: 'ch7CoinJar', label: '柜角的旧陶罐', x: S.coinJar.x, z: S.coinJar.z });
  }
  if (!chapter.ch7ShiliuLast) {
    list.push({ id: 'ch7Shiliu', label: '提灭灯的老更夫', x: C7_STREET.SHILIU_POS.x, z: C7_STREET.SHILIU_POS.z });
  }
  return list;
}

function ch7GateSpots() {
  const S = C7_GATE.LORE_SPOTS;
  const list = [
    { id: 'backDoorStreet', label: '回门底街', ...hotspotOf('ch7-gate', 'backDoorStreet') },
    { id: 'ch7Wanshu', label: chapter.ch7MetWanshu ? '晚姝' : '灯下的白衣女人', x: S.wanshu.x, z: S.wanshu.z },
    { id: 'ch7Wanning', label: '晚宁', x: S.wanning.x, z: S.wanning.z },
    { id: 'ch7Qingwu', label: '青芜', x: S.qingwu.x, z: S.qingwu.z },
    { id: 'ch7DaisEye', label: '守门台石环', x: S.daisEye.x, z: S.daisEye.z },
    { id: 'ch7OldGate', label: '旧城门与门隙', x: S.oldGate.x, z: S.oldGate.z },
    { id: 'ch7Score', label: chapter.ch7GotScore ? '石灯石案' : '石案上的旧纸', x: S.scorePaper.x, z: S.scorePaper.z },
    { id: 'ch7Point3', label: '更点三·门楼边收梆', x: S.shiliuPoint3.x, z: S.shiliuPoint3.z },
    { id: 'ch7WestWell', label: '偏院古井', x: S.westWell.x, z: S.westWell.z },
    { id: 'ch7EastPavilion', label: '石亭刻字', x: S.eastPavilion.x, z: S.eastPavilion.z },
  ];
  return list;
}


/* =====================================================================
 * 第六章 · 天都峰·天都观：探索旁白、观星台/祭器库/戒律廊线索、两条灯支线、
 * 井壁山纹玉片滑石门与单向石阶下井转场（全程不加音效，fade 只用黑场 'night'）。
 * ===================================================================== */
export const ch6Flow = {
  gateEnterPending: false,
  wellDescendBusy: false,
};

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
export function startWellDescent() {
  if (!chapter.ch6WellOpened || ch6Flow.wellDescendBusy) return;
  if (story.talkId) return;
  ch6Flow.wellDescendBusy = true;
  playScript('ch6-well-descend-1', () => {
    playScript('ch6-well-luchen-warn-1', () => {
      triggerWellBlackMist(3.3);
      playScript('ch6-well-final-1', () => {
        chapter.ch6BlackfogFollowed = true;
        // 'night' 背景为 #05070a 纯黑场，绝不使用白色雾白转场；在黑场最黑时切入第七章
        playStoryFade('night', '第六程 · 天都峰·天都观 完', 3.2);
        setTimeout(() => finishWellDescent(), 980);
      });
    });
  });
}

export function finishWellDescent() {
  if (!ch6Flow.wellDescendBusy) return;
  ch6Flow.wellDescendBusy = false;
  return enterLaiChengFromWell();
}

function interactCh6WellGate() {
  if (!chapter.ch6WellOpened) {
    if (story.talkId) return;
    // 青芜随身带着山纹玉片；即使老档背包计数缺失，也从布囊摸出，绝不锁主线
    playScript('ch6-well-jade-1', () => {
      chapter.ch6WellOpened = true;
      playScript('ch6-well-open-1');
    });
    return;
  }
  startWellDescent();
}

function interactCh6(id) {
  switch (id) {
    case 'ch6RoadFork':
      playScript(chapter.ch6SawRoad ? 'ch6-road-fork-1' : 'ch6-road-fork-1');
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
      if (!chapter.ch6PassedGate) playScript('ch6-gate-riddle-1');
      else ch6Toast('道童影已经让开石阶，山门的白石柱间安静得很。', 4.0);
      return;
    case 'ch6CloudWanning':
      playScript('ch6-cloud-wanning-1');
      return;
    case 'ch6CloudQingwu':
      playScript('ch6-cloud-qingwu-1');
      return;

    /* ---- 外院 ---- */
    case 'ch6Qinghe':
      if (chapter.ch6SideLamp === 'lit') { playScript('ch6-qinghe-thanks-1'); return; }
      if (!chapter.ch6MetQinghe) { playScript('ch6-qinghe-greet-1'); return; }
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

    /* ---- 内院 ---- */
    case 'ch6Commandment':
      playScript('ch6-commandments-1');
      return;
    case 'ch6PaperSlot':
      playScript('ch6-paper-slot-1');
      return;
    case 'ch6Luchen':
      playScript(chapter.ch6MetLuchen ? 'ch6-luchen-again-1' : 'ch6-luchen-tea-1');
      return;
    case 'ch6OilRack':
      if (chapter.ch6SideLamp === 'oil') {
        ch6Toast('小灯油壶已经取下了，送到外院东侧旧木门的灯龛去。');
        return;
      }
      if (chapter.ch6SideLamp === 'lit' || chapter.ch6SideLamp === 'done') {
        ch6Toast('铜壶里还剩小半壶灯油，壶身的灰被擦掉了。');
        return;
      }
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

    /* ---- 古井 ---- */
    case 'ch6Xuanyi':
      if (chapter.ch6WellLampLit && chapter.ch6WellLeavesDone && chapter.ch6SideWell !== 'done') {
        playScript('ch6-xuanyi-after-1');
        return;
      }
      if (!chapter.ch6SideWell) { playScript('ch6-xuanyi-intro-1'); return; }
      if (chapter.ch6WellLampLit && chapter.ch6WellLeavesDone) { playScript('ch6-xuanyi-after-1'); return; }
      playScript('ch6-xuanyi-remind-1');
      return;
    case 'ch6WellLeaves':
      if (!chapter.ch6WellLeavesDone) playScript('ch6-well-leaves-1');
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
      { id: 'ch6RoadFork', label: '失向的山路岔口', x: S.fork.x, z: S.fork.z, reach: 3.0 },
      { id: 'ch6PeakStele', label: '断碑“天都峰”', x: S.stele.x, z: S.stele.z, reach: 3.0 },
      { id: 'ch6GateStele', label: '镇山碑与山门旧联', x: S.gateStele.x, z: S.gateStele.z, reach: 3.2 },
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
      { id: 'ch6Qinghe', label: chapter.ch6SideLamp === 'lit' ? '清和（告诉他灯亮了）' : '小道童清和', x: S.qinghe.x, z: S.qinghe.z, reach: 2.8, priority: 1 },
      { id: 'ch6SideDoorLamp', label: chapter.ch6SideLamp === 'oil' ? '侧门灯座（添油点灯）' : '东侧门灯龛', x: S.sideDoor.x, z: S.sideDoor.z, reach: 2.6 },
      { id: 'ch6StarSteles', label: '观星台旧碑与星盘', x: S.starSteles.x, z: S.starSteles.z, reach: 3.2 },
      { id: 'ch6ArmoryItems', label: '祭器库的旧物与年份牌', x: S.armory.x, z: S.armory.z, reach: 2.6 },
      { id: 'ch6WoodHorse', label: '掉了漆的小木马', x: S.woodHorse.x, z: S.woodHorse.z, reach: 2.2, priority: 1 },
      { id: 'ch6Bell', label: '旧钟亭的铜钟', x: S.bell.x, z: S.bell.z, reach: 2.8 },
      { id: 'ch6OuterWanning', label: '晚宁', x: S.wanning.x, z: S.wanning.z, reach: 2.4 },
      { id: 'ch6OuterQingwu', label: '青芜', x: S.qingwu.x, z: S.qingwu.z, reach: 2.4 },
    ];
  }
  if (mapId === 'ch6-inner') {
    const S = C6_INNER.LORE_SPOTS;
    return [
      { id: 'ch6Commandment', label: '戒律廊刻字', x: S.commandment.x, z: S.commandment.z, reach: 3.0 },
      { id: 'ch6PaperSlot', label: '旧纸槽暗格', x: S.paperSlot.x, z: S.paperSlot.z, reach: 2.8 },
      { id: 'ch6Luchen', label: '陆沉（茶寮）', x: S.luchen.x, z: S.luchen.z, reach: 2.8, priority: 1 },
      { id: 'ch6OilRack', label: chapter.ch6SideLamp === 'open' || chapter.ch6SideLamp === '' ? '灶边旧灯油壶（取灯油）' : '灶边灯油架', x: S.oilRack.x, z: S.oilRack.z, reach: 2.4 },
      { id: 'ch6Ritual', label: '中庭戒律阵石台', x: S.ritual.x, z: S.ritual.z, reach: 3.2 },
      { id: 'ch6SealedHall', label: '封门的旧殿', x: S.sealedHall.x, z: S.sealedHall.z, reach: 3.0 },
      { id: 'ch6InnerWanning', label: '晚宁', x: S.wanning.x, z: S.wanning.z, reach: 2.4 },
      { id: 'ch6InnerQingwu', label: '青芜', x: S.qingwu.x, z: S.qingwu.z, reach: 2.4 },
    ];
  }
  if (mapId === 'ch6-well') {
    const S = C6_WELL.LORE_SPOTS;
    const list = [
      { id: 'ch6Xuanyi', label: '守井道人玄一', x: S.xuanyi.x, z: S.xuanyi.z, reach: 2.8, priority: 1 },
      { id: 'ch6WellLeaves', label: chapter.ch6WellLeavesDone ? '拾净的井边' : '井边湿落叶（帮玄一拾叶）', x: S.leaves.x, z: S.leaves.z, reach: 2.4 },
      { id: 'ch6WellLampOil', label: chapter.ch6WellLampLit ? '井边亮着的石灯' : '井边旧石灯（添油点灯）', x: S.wellLamp.x, z: S.wellLamp.z, reach: 2.8 },
      { id: 'ch6WellListen', label: chapter.ch6SongHeard ? '俯看井水倒影' : '俯身听井', x: S.listen.x, z: S.listen.z, reach: 2.4 },
      { id: 'ch6WellWater', label: '观后祖井', x: S.wellWater.x, z: S.wellWater.z, reach: 3.4 },
      { id: 'ch6WellWanning', label: '晚宁', x: S.wanning.x, z: S.wanning.z, reach: 2.4 },
      { id: 'ch6WellQingwu', label: '青芜', x: S.qingwu.x, z: S.qingwu.z, reach: 2.4 },
    ];
    if (chapter.ch6WellOpened) {
      list.push({ id: 'ch6WellStairGo', label: '沿石阶下井（单向）', x: S.goDown.x, z: S.goDown.z, reach: 3.2, priority: 2 });
      list.push({ id: 'ch6WellStairGate', label: '井壁旧石阶', x: S.gate.x, z: S.gate.z, reach: 3.0 });
    } else {
      list.push({ id: 'ch6WellStairGate', label: '井壁缺角旧纹（嵌山纹玉片）', x: S.gate.x, z: S.gate.z, reach: 3.4, priority: 1 });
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

function harvested(flag, relic) {
  return Boolean(chapter.picked[flag] || (relic && hasRelic(relic)));
}

function lookPlantain() {
  if (chapter.where !== 'yudao-east') return;
  if (harvested('plantain', 'plantain')) return;
  chapter.picked.plantain = true;
  playScript('road-plantain');
}

function lookMushroom() {
  if (chapter.where !== 'yudao-west') return;
  if (harvested('mushroom', 'mushroom')) return;
  chapter.picked.mushroom = true;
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
  return enterMap('ch6-cloudroad', { place: 'south' });
}

export function returnMarketBFromCloudroad() {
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
  return enterMap('ch5-market-a', { place: 'south' });
}

export function leaveMarketAToRoad() {
  return enterMap('ch5-nightroad', { place: 'north' });
}

export function leaveMarketAToB() {
  return enterMap('ch5-market-b', { place: 'south' });
}

export function leaveMarketBToA() {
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

function enterHuangshan() {
  if (!chapter.needleTaken) {
    chapter.needleTaken = true;
    giveRelic('needle');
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
  // 平滑把镜头转向两人之间，不瞬移切角度，玩家视线里正好看到谢孤鸿冲刺护人与法印砸胸
  const s = peekPlayerState();
  if (s) {
    s.camYaw = Math.atan2(px - 1.6, pz - 12.2);
    s.camPitch = 0.18;
    s.camDist = Math.max(5.2, Math.min(7.5, s.camDist || 6));
  }
  playScript('envoy-7');
  return true;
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

export function lookPeak() {
  if (chapter.where !== 'ch4-qingshan' && getMapId() !== 'ch4-qingshan') return;
  approachAsk();
}

function markWind() {
  if (chapter.askWind1 && chapter.askWind2 && chapter.askWind3) chapter.sideWind = true;
}

function approachAsk() {
  if (chapter.askHeard) {
    playScript('peak-look');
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
  playScript('ch4-allow', () => {
    chapter.askCost = true;
    playScriptWithCg('ch4-cost', 'ch4-memory-taken', () => {
      playScriptWithCg('ch4-village', 'ch4-first-outside', () => {
        playScript('ch4-qing', () => {
          playScript('ch4-hear', () => {
            chapter.where = 'ch4-tingfeng';
            enterMap('ch4-tingfeng', { place: 'deck' }).then(() => {
              if (!chapter.askDown) {
                chapter.askDown = true;
                chapter.beat = 'ask';
                playScript('ch4-down');
              }
            });
          });
        });
      });
    });
  });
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
    chapter.mistUsed = true;
    sprinkle('mistPack');
    playScript('song-fog-use');
  } else {
    playScript('song-fog-1');
  }
}

function talkGuest() {
  chapter.songGuestMet = true;
  if (chapter.woke === true) playScript('song-guest-gone');
  else if (chapter.woke === false) playScript('song-guest-loop');
  else playScript(chapter.qinDone ? 'song-guest-qin' : 'song-guest-1');
}

function talkXie() {
  if (chapter.xieGone || hasRelic('creed')) {
    playScript(chapter.xieGone ? 'song-xie-gone' : 'song-xie-after-hub');
    return;
  }
  if (chapter.xieSpar > 0) {
    combat.toast = '先接他这一轮。走近用 J，侧身让开他的慢招。';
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

function talkZhou() {
  if (chapter.zhouDone) return;
  if (chapter.zhouPass) playScript('zhou-passed-again');
  else if (!chapter.zhouMet) playScript('zhou-1');
  else if (chapter.zhouSalt && chapter.zhouOil) playScript('zhou-reward-0');
  else if (chapter.zhouSalt || chapter.zhouOil) playScript('zhou-one-1');
  else playScript('zhou-wait-1');
}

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

function talkZhoubo() {
  if (!chapter.metDoor) playScript('door-1');
  else if (chapter.sideDoors === 'open' && chapter.picked.plateChen && chapter.picked.plateMan && chapter.picked.plateZhou) playScript('door-plates-done-0');
  else if (chapter.sideDoors === 'open') playScript('door-plates-wait');
  else playScript('door-again');
}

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
    return;
  }
  if (chapter.sideDoors === 'open' && !chapter.picked.plateMan) {
    chapter.picked.plateMan = true;
    playScript('quest-plate-man');
    return;
  }
  playScript(chapter.metYard ? 'yard-again' : 'yard-1');
}

function lookShaichang() {
  if (chapter.sideDoors === 'open' && !chapter.picked.plateChen) {
    chapter.picked.plateChen = true;
    playScript('quest-plate-chen');
    return;
  }
  if (chapter.sideKite === 'open' && !chapter.picked.kitePaper) {
    chapter.picked.kitePaper = true;
    playScript('quest-kite-paper');
    return;
  }
  playScript(chapter.picked.shaichang ? 'shaichang-again' : 'shaichang-1');
  chapter.picked.shaichang = true;
}

function lookCitang() {
  if (chapter.sideDoors === 'open' && !chapter.picked.plateZhou) {
    chapter.picked.plateZhou = true;
    playScript('quest-plate-zhou');
    return;
  }
  playScript(chapter.picked.citang ? 'citang-again' : 'citang-1');
  chapter.picked.citang = true;
}

function lookWell() {
  if (chapter.sideShoes === 'open' && !chapter.picked.spool) {
    chapter.picked.spool = true;
    playScript('quest-spool');
    return;
  }
  playScript('well-1');
  chapter.picked.well = true;
}

function lookAlley() {
  if (chapter.sideShoes === 'open' && !chapter.picked.sewingNeedle) {
    chapter.picked.sewingNeedle = true;
    playScript('quest-sewing-needle');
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

export function spots() {
  if (isLegacyCh6MapInCh9Progress()) {
    return [{ id: 'ch9ReturnFromLegacyCh6', label: '回到观外（第九程·抉择）', x: world.x, z: world.z, reach: 12, priority: 9 }];
  }
  if (CH8_MAP_IDS.has(getMapId())) { ensureCh8Providers(); return ch8SpotsSync(); }
  if (CH9_MAP_IDS.has(getMapId())) return ch9SpotsSync();
  if (chapter.where === 'ch7-stair') return ch7StairSpots();
  if (chapter.where === 'ch7-street') return ch7StreetSpots();
  if (chapter.where === 'ch7-gate') return ch7GateSpots();
  if (chapter.where === 'ch5-market-b') return [
    { id: 'toCloudroad', label: '上云海长路（天都峰）', ...hotspotOf('ch5-market-b', 'toCloudroad'), reach: 3.6 },
  ];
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
    if (chapter.fork === 'together') list.push({ id: 'wanning', label: '晚宁', x: 3.6, z: 11 });
    list.push({ id: 'backInn', label: '回半山居', ...hotspotOf('yudao', 'backInn') });
    list.push({ id: 'toEast', label: '往山道东', ...hotspotOf('yudao', 'toEast') });
    list.push({ id: 'toWest', label: '往山道西', ...hotspotOf('yudao', 'toWest') });
    list.push({ id: 'song', label: '往松间石阶', ...hotspotOf('yudao', 'song') });
    list.push({ id: 'roadSign', label: '旧路标', x: 2.9, z: -6 });
    list.push({ id: 'roadPine', label: '松针', x: -3.8, z: 12 });
    list.push({ id: 'roadBeasts', label: '石阶上的动静', x: 1.2, z: 14.5 });
    if (!chapter.zhouDone) list.push({ id: 'zhou', label: '货郎老周', x: 6.0, z: 4.7 });
    if (chapter.zhouMet && !chapter.zhouPass && !chapter.zhouDone) {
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
    return list;
  }
  if (chapter.where === 'yudao-west') {
    const list = [
      { id: 'backWest', label: '回门前山道', ...hotspotOf('yudao-west', 'backWest') },
    ];
    if (!harvested('mushroom', 'mushroom')) list.push({ id: 'mushroom', label: '雨蘑菇', ...WEST_HERB });
    if (!chapter.picked.westMoss) list.push({ id: 'westMoss', label: '湿苔', x: 2.4, z: -2.2 });
    if (!chapter.picked.westChest) list.push({ id: 'westChest', label: '宝箱', x: -9, z: 0 });
    return list;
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
    else list.push({ id: 'riceBowl', label: '旧碗', x: 0.2, z: -16 });
    if (!chapter.qinStele && !chapter.qinDone) list.push({ id: 'steleHalf', label: '半截松风碑', x: -4.85, z: 43.6 });
    if (chapter.xieGone) list = list.filter((spot) => spot.id !== 'xie');
    return list;
  }
  if (chapter.where === 'bujian') {
    const list = [{ id: 'backSong', label: '回松间石阶', ...hotspotOf('bujian', 'backSong') }];
    if (chapter.beat === 'hearth' || chapter.beat === 'rite' || chapter.beat === 'envoy') {
      list.push({ id: 'yardWoman', label: '编竹篓的村妇', x: -9.0, z: -1.3 });
      list.push({ id: 'yardChild', label: '门槛边的孩童', x: -7.6, z: -1.1 });
      list.push({ id: 'beanWoman', label: '剥豆的老妇', x: BEAN_WOMAN.x, z: BEAN_WOMAN.z });
      list.push({ id: 'chairMan', label: '修木椅的汉子', x: 9.2, z: 4.9 });
      list.push({ id: 'gateSitter', label: '望村口的人', x: 2.2, z: 15.2 });
      list.push({ id: 'stoneAlley', label: '巷口的石脚村民', x: -24.4, z: -1.6 });
      list.push({ id: 'stoneSlope', label: '坡下的石脚村民', x: 1.6, z: -16 });
      list.push({ id: 'wanning', label: '晚宁', ...VILLAGE.wan });
      list.push({ id: 'qingwu', label: '青芜', ...VILLAGE.qing });
      list.push({ id: 'threshold', label: '老村长周伯', ...VILLAGE.elder });
      list.push({ id: 'asang', label: '阿桑', ...V3.asang });
      list.push({ id: 'xiaoman', label: '小满', ...V3.xiaoman });
      list.push({ id: 'yard', label: '村西篱笆院', ...V3.yard });
      list.push({ id: 'shaichang', label: '晒场', ...V3.shaichang });
      list.push({ id: 'citang', label: '荒废祠堂', ...V3.citang });
      list.push({ id: 'well', label: '井台', ...VILLAGE.well });
      list.push({ id: 'alley', label: '巷口石阶', ...V3.alley });
      list.push({ id: 'bound', label: '无字界碑', ...VILLAGE.stele });
    }
    if ((chapter.beat === 'hearth' && chapter.metQing && chapter.metDoor) || chapter.beat === 'rite') {
      list.push({ id: 'envoy', label: '村口来人', ...VILLAGE.envoy });
    }
    if (chapter.sideShoes === 'open' && chapter.picked.sewingNeedle && chapter.picked.spool && !chapter.picked.shoesDelivered) {
      list.push({ id: 'bench', label: '村口木凳', ...V3.bench });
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
  if (chapter.where === 'huangshan') {
    return [
      { id: 'backVillageTrail', label: '回不见村', ...hotspotOf('huangshan', 'backVillageTrail') },
      { id: 'toLuanshiTrail', label: '上乱石坡（往请山台）', ...hotspotOf('huangshan', 'toLuanshiTrail') },
      { id: 'ridgeSign', label: '旧行路标', x: -14.66, z: 38 },
      { id: 'ridgeCarve', label: '崖边石刻', x: 18.2, z: -14 },
    ];
  }
  if (chapter.where === 'ch4-luanshi') {
    return [
      { id: 'backHuangshan', label: '回黄山步道', ...hotspotOf('ch4-luanshi', 'backHuangshan') },
      { id: 'lookStone', label: '回望石', ...LOOK },
      { id: 'wind1', label: '乱石坡高石', ...WIND1 },
      { id: 'ridgeCarve', label: '崖边石刻', ...CARVE },
      { id: 'ridgeSign', label: '旧行路标', ...SIGN },
      { id: 'toTingfeng', label: '往断碑岭', ...hotspotOf('ch4-luanshi', 'toTingfeng') },
    ];
  }
  if (chapter.where === 'ch4-tingfeng') {
    return [
      { id: 'backLuanshi', label: '回乱石坡', ...hotspotOf('ch4-tingfeng', 'backLuanshi') },
      { id: 'wind2', label: '山脊风口', ...WIND2 },
      { id: 'brokenAsk', label: '断碑', ...BROKEN },
      { id: 'askStone', label: '崖边断石', ...STONE },
      { id: 'wind3', label: '听风台风口', ...WIND3 },
      { id: 'windDeck', label: '听风台', ...DECK },
      { id: 'toQingshan', label: '往请山台', ...hotspotOf('ch4-tingfeng', 'toQingshan') },
    ];
  }
  if (chapter.where === 'ch4-qingshan') {
    const list = [
      { id: 'backTingfeng', label: '回听风台', ...hotspotOf('ch4-qingshan', 'backTingfeng') },
      { id: 'askFront', label: '请山台前', ...FRONT },
    ];
    if (chapter.askFront && !chapter.askHeard) list.push({ id: 'askCenter', label: '台心', ...ASK });
    return list;
  }
  if (chapter.where !== 'banshan') return [];
  const list = [];
  if (chapter.beat === 'look' && !chapter.soup) list.push({ id: 'soup', label: '热汤', x: 3.35, z: 3.15 });
  if (chapter.beat === 'look' || chapter.beat === 'pack' || chapter.beat === 'ready') {
    list.push({ id: 'wanning', label: '晚宁', x: chapter.beat === 'pack' ? -0.9 : chapter.beat === 'ready' && chapter.fork === 'together' ? 0 : -0.7, z: chapter.beat === 'pack' ? -3.5 : chapter.beat === 'ready' && chapter.fork === 'together' ? 5.2 : 2.0 });
  }
  if (chapter.beat === 'look' || chapter.beat === 'pack') {
    list.push({ id: 'earring', label: '柜台', x: 0.9, z: 2.05 });
    list.push({ id: 'doorbed', label: '卧房', x: -0.2, z: -3.9 });
    list.push({ id: 'window', label: '木窗', x: -5.0, z: 0.2 });
    list.push({ id: 'cloth', label: '旧布', x: 4.6, z: -1.6 });
    list.push({ id: 'ledger', label: '账本', x: -0.8, z: 1.5 });
  }
  if (chapter.beat === 'look') {
    list.push({ id: 'innLook', label: '堂屋', x: 1.8, z: 0.9 });
    list.push({ id: 'stovefire', label: '灶火', x: 3.55, z: -2.3 });
  }
  if (chapter.beat === 'pack') {
    list.push({ id: 'stovefire', label: '汤罐', x: 3.55, z: -2.3 });
    list.push({ id: 'woodpile', label: '柴堆', x: -4.2, z: -3.2 });
  }
  if (chapter.beat === 'pack' && !chapter.letter) list.push({ id: 'letter', label: '灶台缝', x: 4.15, z: -2.4 });
  if (chapter.beat === 'pack') list.push({ id: 'wait', label: chapter.fork === 'alone' ? '等到寅时' : '在堂屋等她', x: 1.2, z: 3.2 });
  if (canLeaveInn()) list.push({ id: 'exit', label: '往门前山道', ...hotspotOf('banshan', 'exit') });
  else list.push({ id: 'rain', label: '屋外', x: 0, z: 6.7 });
  if (chapter.beat === 'ready' && chapter.fork === 'alone') {
    return list.filter((s) => s.id !== 'wanning');
  }
  return list;
}

function envoyOnStage() {
  const id = story.scriptId || '';
  const n = envoyLineNo(id);
  // 说到「化作金线退入村界外雾中」（envoy-13）起当场退走；演完后也不再站在村口
  if (story.talkId && id.startsWith('envoy') && n >= 13 && !id.startsWith('envoy-again')) return false;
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
  const id = story.scriptId || '';
  return envoyLineNo(id) >= 7 || id.startsWith('envoy-again') || id.startsWith('xie-after');
}

/** 法印砸中的那一句起，人就要到界碑旁。画面上再飞过去。 */
function xieDown() {
  if (chapter.beat === 'envoy') return true;
  if ((story.scriptId || '').startsWith('xie-after')) return true;
  const id = story.scriptId;
  return envoyLineNo(id) >= 9 || id.startsWith('envoy-again');
}

export function chapterView() {
  if (chapter.where === 'ch4-luanshi') {
    return {
      wanPose: { key: 'luanshi', url: WAN, x: -1.2, z: 104, yaw: 0 },
      qingPose: { key: 'luanshi', url: QING, x: -4.2, z: 103.2, yaw: 0 },
      envoy: false,
    };
  }
  if (chapter.where === 'ch4-tingfeng') {
    return {
      wanPose: { key: 'tingfeng', url: WAN, x: -8.4, z: -34.2, yaw: 0 },
      qingPose: { key: 'tingfeng', url: QING, x: -9.6, z: -33.4, yaw: 0 },
      envoy: false,
    };
  }
  if (chapter.where === 'ch4-qingshan') {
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
    const shown = chapter.beat === 'hearth' || chapter.beat === 'rite' || chapter.beat === 'envoy' || chapter.beat === 'village';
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

const SPAR_NEED = [0, 2, 3, 2];
const SPAR_GAP = [0, 2.5, 1.9, 2.7];
const SPAR_DMG = [0, 5, 7, 4];
let sparHits = 0;
let sparHitLock = 0;
let sparCd = 1.1;
let sparWind = 0;

function resetSpar() {
  sparHits = 0;
  sparHitLock = 0;
  sparCd = 1.1;
  sparWind = 0;
}

function tickXieSpar(dt) {
  const round = chapter.xieSpar;
  if (round < 1 || round > 3 || story.talkId) return;
  const dx = world.x - 3.4;
  const dz = world.z - (-40);
  const dist = Math.hypot(dx, dz);
  sparHitLock = Math.max(0, sparHitLock - dt);
  if (world.striking && dist < 2.35 && sparHitLock <= 0) {
    sparHits += 1;
    sparHitLock = 0.38;
    combat.toast = `拆开了 ${sparHits}/${SPAR_NEED[round]}`;
    combat.toastAge = 1.1;
  }
  if (sparHits >= SPAR_NEED[round]) {
    sparHits = 0;
    sparWind = 0;
    chapter.xieSpar = 0;
    if (round === 1) playScript('song-xie-r1-choice');
    else if (round === 2) playScript('song-xie-r2-1');
    else playScript('song-xie-r3-choice');
    return;
  }
  if (sparWind > 0) {
    sparWind -= dt;
    if (sparWind <= 0 && dist < 2.55) {
      combat.hp = Math.max(1, combat.hp - SPAR_DMG[round]);
      combat.hurt = 0.35;
      combat.toast = '他这一下带着酒气';
      combat.toastAge = 1.2;
    }
    return;
  }
  sparCd -= dt;
  if (sparCd > 0 || dist > 6.5) return;
  sparCd = SPAR_GAP[round];
  sparWind = 0.55;
  combat.toast = round === 2 ? '他连着抬手，先让开' : '他抬手了，侧身让开';
  combat.toastAge = 1.3;
}

/** 松间石阶：走近就开口，切磋按轮次拆招。不在对话里插战斗。 */
export function noteSong(pack, dt = 0.016) {
  if (urlParam.bool('drill')) return;
  if (chapter.where !== 'songjie') return;
  tickXieSpar(dt);
  if (hasRelic('creed') && chapter.songGuestMet && !chapter.xieGone && !story.talkId) chapter.xieGone = true;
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

export function noteInnWander(x, z) {
  if (urlParam.bool('drill')) return;
  if (chapter.where !== 'banshan' || chapter.beat !== 'look' || chapter.innWander || story.talkId) {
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
  eastChest: { pot: 'hp', n: 1 },
  westChest: { pot: 'hp', n: 1 },
  ...Object.fromEntries(SONG_CHESTS.map((c) => [c.id, c])),
};

function openChest(id) {
  const loot = CHEST_LOOT[id];
  if (!loot || chapter.picked[id]) return Boolean(loot);
  chapter.picked[id] = true;
  const names = [];
  if (loot.pot) {
    combat.pots[loot.pot] = (combat.pots[loot.pot] || 0) + (loot.n || 1);
    names.push(POTIONS[loot.pot].name);
  }
  if (loot.perm) {
    grantPermanentItem(loot.perm, 1);
    return true;
  }
  combat.toast = names.length ? `得到${names.join('、')}` : '箱子是空的';
  combat.toastAge = 1.8;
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
onStoryChoose(playChoice);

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
