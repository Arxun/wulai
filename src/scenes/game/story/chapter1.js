import { publicUrl } from '../../../lib/publicUrl';
import { enterMap } from '../maps/registry';
import { combat, liveStats } from '../stores/combatStore';
import { onStoryChoose, onStoryReset, playLines, story } from './storyStore';

const WAN = publicUrl('/portraits/wanning-stand.png');
const FACE = publicUrl('/portraits/wanning.jpg');
const QING = publicUrl('/portraits/qingwu-stand.png');
const QING_FACE = publicUrl('/portraits/qingwu.jpg');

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
  resetRoad?.();
}

onStoryReset(resetChapter);

function wan(text, choices) {
  return { id: 'wanning', name: '晚宁', portrait: FACE, text, choices };
}

function narr(text) {
  return { id: 'narr', name: '', portrait: '', text };
}

function qing(text) {
  return { id: 'qingwu', name: '青芜', portrait: QING_FACE, text };
}

function envoy(text) {
  return { id: 'envoy', name: '仙使', portrait: '', text };
}

function villager(text) {
  return { id: 'villager', name: '门里的人', portrait: '', text };
}

function guest(text) {
  return { id: 'guest', name: '石阶滞影·旧客', portrait: '', text };
}

const LEFT_INN = new Set(['ready', 'road', 'clear', 'song', 'village']);

export function canLeaveInn() {
  return LEFT_INN.has(chapter.beat);
}

export function startInn() {
  if (chapter.started || chapter.where !== 'banshan') return;
  chapter.started = true;
  chapter.beat = 'greet';
  playLines([
    wan('本店本不接待过路投宿的外人。这场山雨来得猝不及防，你暂且在此躲避，雨势一停，便要动身离开。', [
      { id: 'thanks', label: '劳店家姑娘，多谢容我避雨。' },
      { id: 'ask', label: '我沿着山道往上走，前面还有人家吗？' },
    ]),
  ]);
}

function afterGreeting() {
  chapter.beat = 'look';
}

function chooseThanks() {
  playLines(
    [
      wan('不必道谢。山雨无常，若是过路客淋出个好歹，滞留在此，反倒给我平添一桩麻烦。'),
      wan('灶上瓦罐炖着萝卜干菌汤，剩的不多。我给你盛一碗。喝完不要在堂屋来回踱步，别踩脏我刚刚扫净的青石地面。'),
      wan('先说清楚，这不是特意为你烹制。是我自己的晚饭，只是分你一口罢了。'),
      wan('喝完，碗就搁回灶台边上即可。'),
    ],
    afterGreeting,
  );
}

function chooseAsk() {
  playLines(
    [
      wan('往山巅方向，再无寻常百姓人家。继续前行，便是天都观的山道。那条山道终年浓雾缠绕，极容易迷失方向，往年已有不少行路人困死在这片山里。'),
      wan('看你的模样，莫非打算雨夜里继续向上登山？'),
      wan('随你的心意。只是山雨夜路，凶险难料。灶上炖着热汤，想喝便自己去后厨盛取，切莫碰翻灶内柴火。'),
      wan('汤趁热喝。不要指望我会再给你添第二碗。'),
    ],
    afterGreeting,
  );
}

function sisterTalk() {
  chapter.beat = 'sister';
  playLines([
    wan('姐姐晚姝，三天之前，替天都观递送一份文书上山，直至如今，人还没有归来。'),
    wan('按理本不该落到我们头上。往年，文书都是天都观门下道人亲自往返。这一回不知出了何等变故，这份文书辗转送到半山居。姐姐转述观中来人的说法：这份信函，必须由我们家中之人亲手送到山上。'),
    wan('明天天刚亮，我就要上山去找她。', [
      { id: 'together', label: '我陪你一起上山。' },
      { id: 'alone', label: '山路凶险，我劝你不要去。' },
    ]),
  ]);
}

function chooseTogether() {
  chapter.fork = 'together';
  playLines(
    [
      wan('随你便。我不会求你同行，同样也不会护佑你的安危。山上大雾重重，若是遭遇不测，我自顾尚且艰难，不可能分出心神施救于你。'),
      wan('倘若走到半路心生畏惧，你随时可以折返下山，我绝不会阻拦。'),
      wan('我需要整理进山所用物件。你若是决意同往，今夜便在客店凑合一宿，明日寅时，天色未亮就动身。'),
      wan('晚姝，等我。'),
    ],
    () => {
      chapter.beat = 'pack';
    },
  );
}

function chooseAlone() {
  chapter.fork = 'alone';
  playLines(
    [wan('那你便留在店中避雨。我自己上山。')],
    () => {
      chapter.beat = 'pack';
    },
  );
}

function drinkSoup() {
  if (chapter.soup || chapter.beat !== 'look') return;
  chapter.soup = true;
  const stats = liveStats();
  combat.hp = Math.min(stats.maxHp, combat.hp + 30);
  playLines(
    [narr('热汤驱散了浸透骨头的湿冷。萝卜和干菌的味道很淡。这一口记成热汤，身上缓了些。')],
    sisterTalk,
  );
}

function lookEarring() {
  if (chapter.earring) {
    playLines([narr('托架上还是只有这一只。另一只不在堂屋。')]);
    return;
  }
  chapter.earring = true;
  playLines([narr('柜台角落的托架上只搁着一只素银耳环，环身錾着山纹。本该成对的，这里只剩半只。')]);
}

function lookDoor() {
  playLines([narr('卧房门关着，门缝里没有声音。这一章进不去。')]);
}

function takeLetter() {
  if (chapter.letter || chapter.beat !== 'pack') return;
  chapter.letter = true;
  playLines([
    narr('灶台靠墙的缝里压着一张受潮的信。封皮上只有一个浓重的字：宁。'),
    narr('你还看不懂这封信。这个字先记住。'),
  ]);
}

function finishPack() {
  if (chapter.beat !== 'pack') return;
  if (chapter.fork === 'together') {
    playLines(
      [wan('行李已经收拾妥当。'), wan('早些歇息。寅时出发上山。')],
      () => {
        chapter.beat = 'ready';
      },
    );
    return;
  }
  playLines([narr('寅时天没亮，她已经走了。门开着，山道就在雨雾里。')], () => {
    chapter.beat = 'ready';
  });
}

export function leaveInn() {
  if (chapter.where !== 'banshan' || !canLeaveInn()) return;
  const first = chapter.beat === 'ready';
  chapter.where = 'yudao';
  if (first) chapter.beat = 'road';
  const lines =
    chapter.fork === 'together'
      ? [wan('雾比夜里更重。我站在石阶上看着，帮不上手。路要你自己清。'), narr('J 出剑，空格躲开，Q 喝药。')]
      : [narr('她已经在雾里了。石阶上的东西要先清开。J 出剑，空格躲开，Q 喝药。')];
  return enterMap('yudao', { place: true }).then(() => {
    if (first) playLines(lines);
  });
}

export function returnInn() {
  if (chapter.where !== 'yudao') return;
  chapter.where = 'banshan';
  return enterMap('banshan', { place: 'door' });
}

export function pick(id) {
  if (id === 'thanks') chooseThanks();
  else if (id === 'ask') chooseAsk();
  else if (id === 'together') chooseTogether();
  else if (id === 'alone') chooseAlone();
}

export function interact(id) {
  if (story.talkId) return;
  if (id === 'wanning') {
    if (chapter.where === 'bujian') {
      playLines([wan(chapter.beat === 'envoy' ? '先别让她跟着走。上面那座台子，还没到。' : '脚是石头的人，喊你进去坐。你要是跨进去，记得自己还能出来。')]);
      return;
    }
    if (chapter.beat === 'look') playLines([wan('汤还在桌上。喝完再说话。')]);
    else if (chapter.beat === 'pack') playLines([wan(chapter.fork === 'alone' ? '我自己收拾。你在堂屋等着。' : '我在卧房收拾。你在堂屋等着。')]);
    else if (chapter.beat === 'ready') playLines([wan(chapter.fork === 'together' ? '寅时了。出门。' : '人已经走了。')]);
    else if (chapter.beat === 'road') playLines([wan('我在这儿看着。你先把路清开。')]);
    else if (chapter.beat === 'clear') playLines([wan('路清开了。再往上，是松间石阶。')]);
    return;
  }
  if (id === 'qingwu') {
    if (chapter.metQing) {
      playLines([qing(chapter.beat === 'envoy' ? '他要带我走。今天的松针还没翻完。' : '松针还潮。你要坐，就在架子边上。')]);
      return;
    }
    playLines(
      [qing('松针要翻一翻，底下还潮。'), qing('我一直住在这儿。针是缝鞋用的。村里人脚不好，我也不往门槛外头走。')],
      () => {
        chapter.metQing = true;
      },
    );
    return;
  }
  if (id === 'threshold') {
    playLines(
      [narr('门里有人应了一声，很亲热，人却停在门槛里边。'), villager('进来坐。茶是热的。我们出不去。脚不听使唤。')],
      () => {
        chapter.metDoor = true;
      },
    );
    return;
  }
  if (id === 'envoy') {
    if (chapter.beat === 'envoy') {
      playLines([envoy('山妃的位子空着。我可以等。'), wan('先别让她跟着走。')]);
      return;
    }
    playLines(
      [
        narr('村口的雾里走出一个人，袍子不沾泥。'),
        envoy('山妃。本位在山上，不在这夹缝里。我来接你回去。'),
        qing('回去？我是这村里晒松针的。你说的本位，是我能回去的家吗？'),
        wan('他叫你山妃。你听，像在叫一个人，还是在叫一件东西？'),
        narr('使者站着不走。请山的台子还在更上面的雾里，这一程先到村口。'),
      ],
      () => {
        chapter.beat = 'envoy';
      },
    );
    return;
  }
  if (id === 'rain') {
    playLines([wan('外头雨还密。寅时之前，先别往山上去。')]);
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
  else if (id === 'backSong') returnSong();
}

export function leaveRoad() {
  if (chapter.where !== 'yudao' || !chapter.cleared) return;
  const first = chapter.beat !== 'song' && chapter.beat !== 'village';
  chapter.where = 'songjie';
  chapter.beat = 'song';
  return enterMap('songjie', { place: true }).then(() => {
    if (first) playLines([narr('雨停了。石阶没进雾里，松还在滴水。')]);
  });
}

export function returnRoad() {
  if (chapter.where !== 'songjie') return;
  chapter.where = 'yudao';
  return enterMap('yudao', { place: 'north' });
}

function villageOpening() {
  const lines = [narr('雾在这里薄了一层。村子没有写在任何山路上，门槛里头却有灯。')];
  if (chapter.fork !== 'together') lines.push(narr('晚宁从另一条雾里赶到村口，鞋上全是泥。'));
  lines.push(
    wan('人倒是热的。喊我进屋，自己却不把脚迈出来。'),
    wan('你看门槛里的脚。石头，边上还留着兽的轮廓。五十年前那场献祭，山把这些人藏下来了。'),
    narr('晒松针的架子旁边站着一个姑娘，像是这村里的人。'),
  );
  return lines;
}

export function leaveSong() {
  if (chapter.where !== 'songjie') return;
  const first = chapter.beat !== 'hearth' && chapter.beat !== 'envoy' && chapter.beat !== 'village';
  chapter.where = 'bujian';
  if (first) chapter.beat = 'village';
  return enterMap('bujian', { place: true }).then(() => {
    if (first) {
      playLines(villageOpening(), () => {
        chapter.beat = 'hearth';
      });
    }
  });
}

export function returnSong() {
  if (chapter.where !== 'bujian') return;
  chapter.where = 'songjie';
  return enterMap('songjie', { place: 'north' });
}

export function spots() {
  if (chapter.where === 'yudao') {
    const list = [];
    if (chapter.fork === 'together') list.push({ id: 'wanning', label: '晚宁', x: 3.6, z: 11 });
    list.push({ id: 'backInn', label: '回半山居', x: 0, z: 20 });
    list.push({ id: 'song', label: '往松间石阶', x: 0, z: -20 });
    return list;
  }
  if (chapter.where === 'songjie') {
    return [
      { id: 'backRoad', label: '回门前山道', x: 0, z: 40 },
      { id: 'toVillage', label: '往不见村', x: 0, z: -40 },
    ];
  }
  if (chapter.where === 'bujian') {
    const list = [{ id: 'backSong', label: '回松间石阶', x: 0, z: 17.5 }];
    if (chapter.beat === 'hearth' || chapter.beat === 'envoy') {
      list.push({ id: 'wanning', label: '晚宁', x: 1.4, z: 8.2 });
      list.push({ id: 'qingwu', label: '青芜', x: -1.5, z: 6.5 });
      list.push({ id: 'threshold', label: '门槛', x: -3.7, z: 2.2 });
    }
    if ((chapter.beat === 'hearth' && chapter.metQing && chapter.metDoor) || chapter.beat === 'envoy') {
      list.push({ id: 'envoy', label: chapter.beat === 'envoy' ? '仙使' : '村口来人', x: 0.2, z: 1.4 });
    }
    return list;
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
  if (canLeaveInn()) list.push({ id: 'exit', label: '往门前山道', x: 0, z: 7.35 });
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
    const lines = [guest('说好……要赶在暮色之前回去。'), guest('山路怎么走，我明明还记得。')];
    if (chapter.fork === 'together') {
      lines.push(wan('这是从前常常光顾半山居的过客。许多年前就没有下山。'));
    }
    playLines(lines, () => {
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
    return;
  }
  if (boss.dead && chapter.bossPhase === 1) {
    chapter.cleared = true;
    chapter.coldRice = true;
    chapter.beat = 'clear';
    const lines = [guest('那家小店的木刨香，我还记得。')];
    lines.push(narr('残影散了。地上留着一碗凉透的饭。往上的雾开了一道，走过他站过的地方，就是松间石阶。'));
    playLines(lines);
  }
}

let resetRoad = null;

export function bindRoadReset(fn) {
  resetRoad = fn;
}

export function resetChapterForTests() {
  resetChapter();
}

onStoryChoose(pick);
