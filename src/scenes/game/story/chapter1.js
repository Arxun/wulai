import { publicUrl } from '../../../lib/publicUrl';
import { hotspotOf } from '../maps/links';
import { enterMap, getMapId } from '../maps/registry';
import { combat, liveStats } from '../stores/combatStore';
import { giveRelic, hasRelic, resetRelics } from './relics';
import { bindScriptState, playChoice, playScript } from './script';
import { onStoryChoose, onStoryReset, story } from './storyStore';

const WAN = publicUrl('/portraits/wanning-stand.png');
const QING = publicUrl('/portraits/qingwu-stand.png');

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
  climbed: false,
  caught: false,
  woke: null,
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
  chapter.climbed = false;
  chapter.caught = false;
  chapter.woke = null;
  resetRelics();
  resetRoad?.();
}

onStoryReset(resetChapter);

const LEFT_INN = new Set(['ready', 'road', 'clear', 'song', 'village']);

export function canLeaveInn() {
  return LEFT_INN.has(chapter.beat);
}

export function startInn() {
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
  playScript(chapter.earring ? 'inn-earring-again' : 'inn-earring');
}

function lookDoor() {
  playScript('inn-door');
}

function takeLetter() {
  if (chapter.letter || chapter.beat !== 'pack') return;
  playScript('inn-letter-1');
}

function finishPack() {
  if (chapter.beat !== 'pack') return;
  playScript(chapter.fork === 'together' ? 'inn-pack-together-0' : 'inn-pack-alone');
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
      playScript(chapter.beat === 'envoy' ? 'village-wan-envoy' : 'village-wan');
      return;
    }
    if (chapter.beat === 'look') playScript('inn-wan-look');
    else if (chapter.beat === 'pack') playScript(chapter.fork === 'alone' ? 'inn-wan-pack-alone' : 'inn-wan-pack-together');
    else if (chapter.beat === 'ready') playScript(chapter.fork === 'together' ? 'inn-wan-ready-together' : 'inn-wan-ready-gone');
    else if (chapter.beat === 'road') playScript('road-wan');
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
    playScript('door-1');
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
  if (id === 'soup') drinkSoup();
  else if (id === 'earring') lookEarring();
  else if (id === 'doorbed') lookDoor();
  else if (id === 'letter') takeLetter();
  else if (id === 'wait') finishPack();
  else if (id === 'exit') leaveInn();
  else if (id === 'backInn') returnInn();
  else if (id === 'song') leaveRoad();
  else if (id === 'backRoad') returnRoad();
  else if (id === 'toVillage') leaveSong();
  else if (id === 'stele') playScript('song-stele');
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
  playScript(hasRelic('creed') ? 'song-xie-again' : 'song-xie-1');
}

function lookEdge() {
  playScript(chapter.fork === 'together' || chapter.caught ? 'song-north' : 'song-north-quiet');
}

export function spots() {
  if (chapter.where === 'yudao') {
    const list = [];
    if (chapter.fork === 'together') list.push({ id: 'wanning', label: '晚宁', x: 3.6, z: 11 });
    list.push({ id: 'backInn', label: '回半山居', ...hotspotOf('yudao', 'backInn') });
    list.push({ id: 'song', label: '往松间石阶', ...hotspotOf('yudao', 'song') });
    return list;
  }
  if (chapter.where === 'songjie') {
    const list = [
      { id: 'backRoad', label: '回门前山道', ...hotspotOf('songjie', 'backRoad') },
      { id: 'stele', label: '断碑', x: -3.4, z: 44 },
      { id: 'hole', label: '树洞', x: -6.2, z: 16 },
      { id: 'spring', label: '冷泉', x: 6.2, z: 2 },
      { id: 'xie', label: '谢孤鸿', x: 3.4, z: -40 },
      { id: 'edge', label: '雾里的村子', x: 0, z: -60 },
      { id: 'toVillage', label: '往不见村', ...hotspotOf('songjie', 'toVillage') },
    ];
    if (chapter.woke !== true) list.push({ id: 'guest', label: '旧客', x: 0.2, z: -16 });
    return list;
  }
  if (chapter.where === 'bujian') {
    const list = [{ id: 'backSong', label: '回松间石阶', ...hotspotOf('bujian', 'backSong') }];
    if (chapter.beat === 'hearth' || chapter.beat === 'envoy') {
      list.push({ id: 'wanning', label: '晚宁', x: 1.4, z: 8.2 });
      list.push({ id: 'qingwu', label: '青芜', x: -1.5, z: 6.5 });
      list.push({ id: 'threshold', label: '门槛', x: -3.7, z: 2.2 });
    }
    if ((chapter.beat === 'hearth' && chapter.metQing && chapter.metDoor) || chapter.beat === 'envoy') {
      list.push({ id: 'envoy', label: chapter.beat === 'envoy' ? '仙使' : '村口来人', x: 0.2, z: 1.4 });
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

export function chapterView() {
  if (chapter.where === 'bujian') {
    const shown = chapter.beat === 'hearth' || chapter.beat === 'envoy' || chapter.beat === 'village';
    return {
      wanPose: shown ? { key: 'village', url: WAN, x: 1.4, z: 8.2, yaw: 0 } : null,
      qingPose: shown ? { key: 'rack', url: QING, x: -1.5, z: 6.5, yaw: 0 } : null,
      envoy: chapter.beat === 'envoy',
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

export function bindRoadReset(fn) {
  resetRoad = fn;
}

export function resetChapterForTests() {
  resetChapter();
}

bindScriptState(() => chapter);
onStoryChoose(playChoice);
