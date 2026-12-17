import { publicUrl } from '../../../lib/publicUrl';
import { VILLAGE } from '../maps/bujian/layout';
import { HERB as EAST_HERB } from '../maps/yudao-east/layout';
import { HERB as WEST_HERB } from '../maps/yudao-west/layout';
import { hotspotOf } from '../maps/links';
import { storyAnchor } from '../maps/anchors';
import { enterMap, getMapId } from '../maps/registry';
import { terrainHeight } from '../maps/ground';
import { clearStoryFx, playStoryFx } from '../fx/storyFxStore';
import { bootHoldsInn } from '../stores/boot';
import { combat, liveStats } from '../stores/combatStore';
import { peekPlayerState } from '../stores/gameSession';
import { giveRelic, hasRelic, resetRelics } from './relics';
import { bindScriptState, playChoice, playScript } from './script';
import { onStoryChoose, onStoryFx, onStoryReset, story } from './storyStore';

const WAN = publicUrl('/portraits/wanning/wanning-stand.png');
const QING = publicUrl('/portraits/qingwu/qingwu-stand.png');
const XIE = publicUrl('/portraits/xie/xie-stand.png');

export const chapter = {
  started: false,
  where: 'banshan',
  beat: 'start',
  fork: '',
  soup: false,
  earring: false,
  letter: false,
  coldRice: false,
  bossPhase: 0,
  bossIntro: false,
  cleared: false,
  metQing: false,
  metDoor: false,
  metYard: false,
  metTruth: false,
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
};

function resetChapter() {
  chapter.started = false;
  chapter.where = 'banshan';
  chapter.beat = 'start';
  chapter.fork = '';
  chapter.soup = false;
  chapter.earring = false;
  chapter.letter = false;
  chapter.coldRice = false;
  chapter.bossPhase = 0;
  chapter.bossIntro = false;
  chapter.cleared = false;
  chapter.metQing = false;
  chapter.metDoor = false;
  chapter.metYard = false;
  chapter.metTruth = false;
  chapter.climbed = false;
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
  resetRelics();
  resetRoad?.();
  resetSong?.();
  clearStoryFx();
}

onStoryReset(resetChapter);

/** 寅时之前关着南门。出过一次门，再回客店也出得去。 */
const HOLD_INN = new Set(['start', 'greet', 'look', 'sister', 'pack']);

export function canLeaveInn() {
  return !HOLD_INN.has(chapter.beat);
}

/** 读档只记下了人在哪张图。图对上，寅时之前的关卡也放开，免得站在山道上还被客店门卡住。 */
export function noteLoadedPlace(mapId) {
  if (!mapId) return;
  chapter.where = mapId;
  if (mapId !== 'banshan' && HOLD_INN.has(chapter.beat)) chapter.beat = 'road';
}

export function startInn() {
  if (bootHoldsInn()) return;
  if (chapter.started || chapter.where !== 'banshan') return;
  chapter.started = true;
  chapter.beat = 'greet';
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
  playScript('inn-letter-1');
}

function finishPack() {
  if (chapter.beat !== 'pack') return;
  playScript(chapter.fork === 'together' ? 'inn-pack-together-0' : 'inn-pack-alone-0');
}

export function leaveInn() {
  if (chapter.where !== 'banshan' || !canLeaveInn()) return;
  const first = chapter.beat === 'ready';
  chapter.where = 'yudao';
  if (first) chapter.beat = 'road';
  const lineId = chapter.fork === 'together' ? 'road-together-0' : 'road-alone-0';
  return enterMap('yudao', { place: true }).then(() => {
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
  if (id === 'wanning') {
    if (chapter.where === 'bujian') {
      if (chapter.beat === 'envoy') playScript('village-wan-envoy');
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
      playScript(chapter.beat === 'envoy' ? 'qing-envoy' : 'qing-again');
      return;
    }
    playScript('qing-met-1');
    return;
  }
  if (id === 'threshold') {
    playScript(chapter.metDoor ? 'door-again' : 'door-1');
    return;
  }
  if (id === 'yard') {
    playScript(chapter.metYard ? 'yard-again' : 'yard-1');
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
    playScript('envoy-1');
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
    playScript('road-pine-1');
    return;
  }
  if (id === 'roadBeasts') {
    playScript('road-beasts-1');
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
  if (id === 'fog') {
    playScript(hasRelic('mistPack') ? 'song-fog-use' : 'song-fog-1');
    return;
  }
  if (id === 'songBeasts') {
    playScript('song-beasts-1');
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
  else if (id === 'stele') playScript(chapter.qinDone ? 'song-stele-done' : 'song-stele');
  else if (id === 'hole') lookHole();
  else if (id === 'spring') playScript('song-spring');
  else if (id === 'guest') talkGuest();
  else if (id === 'xie') talkXie();
  else if (id === 'edge') lookEdge();
  else if (id === 'backSong') returnSong();
  else if (id === 'toTrail') leaveVillage();
  else if (id === 'backVillage') returnVillage();
  else if (id === 'peak') lookPeak();
}

export function leaveRoad() {
  if (chapter.where !== 'yudao' || !chapter.cleared) return;
  const first = chapter.beat !== 'song' && chapter.beat !== 'village';
  chapter.where = 'songjie';
  chapter.beat = 'song';
  return enterMap('songjie', { place: true }).then(() => {
    if (first) playScript(chapter.fork === 'together' ? 'song-tog-1' : 'song-alone-1');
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

function lookPlantain() {
  if (chapter.where !== 'yudao-east') return;
  playScript(hasRelic('plantain') ? 'road-plantain-again' : 'road-plantain');
}

function lookMushroom() {
  if (chapter.where !== 'yudao-west') return;
  playScript(hasRelic('mushroom') ? 'road-mushroom-again' : 'road-mushroom');
}

export function returnRoad() {
  if (chapter.where !== 'songjie') return;
  chapter.where = 'yudao';
  return enterMap('yudao', { place: 'north' });
}

export function leaveSong() {
  if (chapter.where !== 'songjie') return;
  const first = chapter.beat !== 'hearth' && chapter.beat !== 'envoy' && chapter.beat !== 'village';
  chapter.where = 'bujian';
  if (first) chapter.beat = 'village';
  return enterMap('bujian', { place: true }).then(() => {
    if (first) {
      playScript('village-1');
    }
  });
}

export function returnSong() {
  if (chapter.where !== 'bujian') return;
  chapter.where = 'songjie';
  return enterMap('songjie', { place: 'north' });
}

export function leaveVillage() {
  if (chapter.where !== 'bujian' || chapter.beat !== 'envoy') return;
  const first = !chapter.climbed;
  chapter.where = 'huangshan';
  chapter.climbed = true;
  return enterMap('huangshan', { place: 'south' }).then(() => {
    if (first) playScript('trail-arrive');
  });
}

export function returnVillage() {
  if (chapter.where !== 'huangshan' && getMapId() !== 'huangshan') return;
  chapter.where = 'bujian';
  return enterMap('bujian', { place: 'north' });
}

export function lookPeak() {
  if (chapter.where !== 'huangshan' && getMapId() !== 'huangshan') return;
  playScript('peak-look');
}

function lookHole() {
  playScript(hasRelic('resin') ? 'song-hole-again' : 'song-hole');
}

function talkGuest() {
  if (chapter.woke === true) playScript('song-guest-gone');
  else if (chapter.woke === false) playScript('song-guest-loop');
  else playScript('song-guest-1');
}

function talkXie() {
  playScript(hasRelic('creed') ? 'song-xie-after-hub' : 'song-xie-1');
}

function talkZhou() {
  if (chapter.zhouPass) playScript('zhou-passed-again');
  else if (!chapter.zhouMet) playScript('zhou-1');
  else if (chapter.zhouDone) playScript('zhou-again');
  else if (chapter.zhouSalt && chapter.zhouOil) playScript('zhou-reward-0');
  else if (chapter.zhouSalt || chapter.zhouOil) playScript('zhou-one-1');
  else playScript('zhou-wait-1');
}

function talkQin() {
  if (!chapter.qinMet) playScript('qin-1');
  else if (chapter.qinDone) playScript('qin-again');
  else if (chapter.qinStele) playScript('qin-reward-1');
  else playScript('qin-hub');
}

function talkSongWan() {
  if (chapter.woke === true) playScript('song-after-wake-1');
  else if (chapter.woke === false) playScript('song-after-pass-1');
  else playScript('song-wan-hub');
}

function lookEdge() {
  playScript(chapter.woke === false ? 'song-north-pass' : 'song-north');
}

export function spots() {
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
    list.push({ id: 'zhou', label: '货郎老周', x: 6.0, z: 4.7 });
    if (chapter.zhouMet && !chapter.zhouPass && !chapter.zhouDone) {
      if (!chapter.zhouSalt) list.push({ id: 'zhouSalt', label: '盐包', x: 6.2, z: 4.05 });
      if (!chapter.zhouOil) list.push({ id: 'zhouOil', label: '灯油壶', x: 6.55, z: 5.3 });
      list.push({ id: 'zhouBasket', label: '货筐', x: 5.45, z: 4.3 });
      if (chapter.zhouSalt) list.push({ id: 'zhouRope', label: '红绳', x: 5.75, z: 5.0 });
    }
    return list;
  }
  if (chapter.where === 'yudao-east') {
    return [
      { id: 'backEast', label: '回门前山道', ...hotspotOf('yudao-east', 'backEast') },
      { id: 'plantain', label: '车前草', ...EAST_HERB },
    ];
  }
  if (chapter.where === 'yudao-west') {
    return [
      { id: 'backWest', label: '回门前山道', ...hotspotOf('yudao-west', 'backWest') },
      { id: 'mushroom', label: '雨蘑菇', ...WEST_HERB },
    ];
  }
  if (chapter.where === 'songjie') {
    const list = [
      { id: 'backRoad', label: '回门前山道', ...hotspotOf('songjie', 'backRoad') },
      { id: 'wanning', label: '晚宁', x: 2.2, z: 18 },
      { id: 'stele', label: '断碑', x: -3.4, z: 44 },
      { id: 'hole', label: '树洞', x: -6.2, z: 16 },
      { id: 'spring', label: '冷泉', x: 6.2, z: 2 },
      { id: 'xie', label: '谢孤鸿', x: 3.4, z: -40 },
      { id: 'qin', label: '守松人老秦', x: 8.55, z: 29.75 },
      { id: 'edge', label: '雾里的村子', x: 0, z: -60 },
      { id: 'toVillage', label: '往不见村', ...hotspotOf('songjie', 'toVillage') },
      { id: 'songNeedles', label: '湿松针', x: 4.8, z: 10 },
      { id: 'fog', label: '深雾', x: 0.8, z: 6 },
      { id: 'fallenLog', label: '倒木', x: -5.8, z: 26 },
      { id: 'songBeasts', label: '雾里的动静', x: 0.4, z: 34 },
    ];
    if (chapter.woke !== true) list.push({ id: 'guest', label: '旧客', x: 0.2, z: -16 });
    if (!chapter.qinStele && !chapter.qinDone) list.push({ id: 'steleHalf', label: '半截松风碑', x: -4.85, z: 43.6 });
    return list;
  }
  if (chapter.where === 'bujian') {
    const list = [{ id: 'backSong', label: '回松间石阶', ...hotspotOf('bujian', 'backSong') }];
    if (chapter.beat === 'hearth' || chapter.beat === 'envoy') {
      list.push({ id: 'wanning', label: '晚宁', ...VILLAGE.wan });
      list.push({ id: 'qingwu', label: '青芜', ...VILLAGE.qing });
      list.push({ id: 'threshold', label: '老村长', ...VILLAGE.elder });
      list.push({ id: 'yard', label: '篱笆院', ...VILLAGE.yard });
      list.push({ id: 'bound', label: '无字界碑', ...VILLAGE.stele });
    }
    if ((chapter.beat === 'hearth' && chapter.metQing && chapter.metDoor) || chapter.beat === 'envoy') {
      list.push({ id: 'envoy', label: chapter.beat === 'envoy' ? '仙使' : '村口来人', ...VILLAGE.envoy });
    }
    if (chapter.beat === 'envoy') list.push({ id: 'toTrail', label: '上黄山步道', ...hotspotOf('bujian', 'toTrail') });
    return list;
  }
  if (chapter.where === 'huangshan') {
    return [
      { id: 'backVillage', label: '回不见村', ...hotspotOf('huangshan', 'backVillage') },
      { id: 'peak', label: '请山台', x: 5, z: -110 },
    ];
  }
  if (chapter.where !== 'banshan') return [];
  const list = [];
  if (chapter.beat === 'look' || chapter.beat === 'pack' || chapter.beat === 'ready') {
    list.push({ id: 'wanning', label: '晚宁', x: chapter.beat === 'pack' ? -0.9 : chapter.beat === 'ready' && chapter.fork === 'together' ? 0 : -0.7, z: chapter.beat === 'pack' ? -3.5 : chapter.beat === 'ready' && chapter.fork === 'together' ? 5.2 : 2.0 });
  }
  if (chapter.beat === 'look' && !chapter.soup) list.push({ id: 'soup', label: '热汤', x: 3.35, z: 3.15 });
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
  if (chapter.beat === 'envoy') return true;
  if (chapter.beat === 'hearth' && chapter.metQing && chapter.metDoor) return true;
  return story.scriptId.startsWith('envoy');
}

function xieOnStage() {
  if (chapter.beat === 'envoy') return true;
  const id = story.scriptId;
  return id === 'envoy-7' || id === 'envoy-8' || id === 'envoy-9' || id.startsWith('envoy-again');
}

/** 法印砸中的那一句起，人就要到界碑旁。画面上再飞过去。 */
function xieDown() {
  if (chapter.beat === 'envoy') return true;
  const id = story.scriptId;
  return id === 'envoy-9' || id.startsWith('envoy-again');
}

export function chapterView() {
  if (chapter.where === 'bujian') {
    const shown = chapter.beat === 'hearth' || chapter.beat === 'envoy' || chapter.beat === 'village';
    const xie = xieOnStage();
    return {
      wanPose: shown ? { key: 'village', url: WAN, x: VILLAGE.wan.x, z: VILLAGE.wan.z, yaw: 0 } : null,
      qingPose: shown ? { key: 'rack', url: QING, x: VILLAGE.qing.x, z: VILLAGE.qing.z, yaw: 0 } : null,
      xiePose: xie ? {
        key: xieDown() ? 'hurt' : 'block',
        url: XIE,
        x: xieDown() ? VILLAGE.xieDown.x : VILLAGE.xie.x,
        z: xieDown() ? VILLAGE.xieDown.z : VILLAGE.xie.z,
        yaw: 0,
      } : null,
      envoy: envoyOnStage(),
    };
  }
  if (chapter.where === 'yudao' && chapter.fork === 'together' && (chapter.beat === 'road' || chapter.beat === 'clear')) {
    return { wanPose: { key: 'road', url: WAN, x: 3.6, z: 11, yaw: 0 }, qingPose: null, envoy: false };
  }
  if (chapter.beat === 'road' || chapter.beat === 'clear' || chapter.beat === 'song' || chapter.beat === 'village' || chapter.beat === 'hearth' || chapter.beat === 'envoy') {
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
    playScript('boss-reform');
    return;
  }
  if (boss.dead && chapter.bossPhase === 1) {
    chapter.cleared = true;
    chapter.coldRice = true;
    giveRelic('rice');
    chapter.beat = 'clear';
    playScript('boss-end-1');
  }
}

let resetRoad = null;
let resetSong = null;

export function bindRoadReset(fn) {
  resetRoad = fn;
}

export function bindSongReset(fn) {
  resetSong = fn;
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
  const spot = anchorSpot(fx.at);
  if (!spot) return;
  const from = anchorSpot(fx.from);
  playStoryFx(fx.id, {
    x: spot.x,
    z: spot.z,
    y: terrainHeight(spot.x, spot.z),
    fromX: from?.x,
    fromZ: from?.z,
    fromY: from ? terrainHeight(from.x, from.z) : undefined,
    duration: fx.duration,
  });
});
