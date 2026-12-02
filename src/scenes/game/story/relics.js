/**
 * 剧情道具。不能装备，不能服用，也不能设成快捷键。
 * 背包里单独一页。没发到手上之前不出现。
 */

const counts = {};

export const RELICS = {
  letter: {
    id: 'letter',
    name: '宁字密信',
    color: '#c4b49a',
    chapter: '第一程',
    icon: 'M7 6h12l6 6v14H7V6zm11 .8V12h5.2',
    hint: '封皮上只有一个宁',
    desc: '灶台墙缝里的受潮信。字还看不懂。拿到它，第六程晚宁不会信陆沉的说辞。',
  },
  earring: {
    id: 'earring',
    name: '银耳环·半只',
    color: '#d5d8de',
    chapter: '第一程',
    icon: 'M11 7c7 0 11 4 11 9s-4 9-11 9',
    hint: '环上錾着山纹',
    desc: '本该成对的素银耳环，堂屋里只剩这一只。一只留给云海夜市，另一只牵着血海里的人。',
  },
  rice: {
    id: 'rice',
    name: '凉饭',
    color: '#c4a574',
    chapter: '第一程',
    icon: 'M6 15h20c0 7-4 10-10 10S6 22 6 15zm2-5h16l-2 5H10L8 10z',
    hint: '没赶上的那顿饭',
    desc: '旧客没能带回家的饭。唤醒他就把饭留在石阶上。绕开他，则留到来城再送一碗热的。',
  },
  resin: {
    id: 'resin',
    name: '松脂块',
    color: '#c4a15a',
    chapter: '第二程',
    icon: 'M10 8h12l3 8-9 10-9-10 3-8z',
    hint: '老松树洞里结的',
    desc: '裂开的老松里抠出来的两块松脂。能当火引，也能压一压潮气。',
  },
  gleam: {
    id: 'gleam',
    name: '归途微光印记',
    color: '#d7d2c2',
    chapter: '第二程',
    icon: 'M16 5l2 7h7l-6 4 2 7-5-4-5 4 2-7-6-4h7l2-7z',
    hint: '旧客散掉时留下的',
    desc: '执念了结之后留在石阶上的一道淡光。人已经不在了。',
  },
  gourd: {
    id: 'gourd',
    name: '酒葫芦',
    color: '#8d6a3a',
    chapter: '第二程',
    icon: 'M13 4h6c2 3 2 5 0 7h-6c-2-2-2-4 0-7zM10 13h12c4 4 2 11-6 11s-10-7-6-11z',
    hint: '谢孤鸿压魂饥的东西',
    desc: '谢孤鸿身上的葫芦。第九程他会交出来，自己的魂饥跟着加重。',
  },
  creed: {
    id: 'creed',
    name: '武来口诀',
    color: '#9aa4ae',
    chapter: '第二程',
    icon: 'M10 4h12v24H10V4zm2 6h8v2h-8V10zm0 5h8v2h-8v-2z',
    hint: '不可令山，唯可请山',
    desc: '谢孤鸿教的那句。不是招式。一对山开口，仙魔都听得见，还要押上一样东西。',
  },
  needle: {
    id: 'needle',
    name: '缝针',
    color: '#c9ccd0',
    chapter: '第三程',
    icon: 'M15.2 3h1.6L18 28h-4L15.2 3z',
    hint: '青芜的信物',
    desc: '守界战落下的针。结局二里，青芜用它划掉仙籍上自己的名字。',
  },
  jade: {
    id: 'jade',
    name: '山纹玉片',
    color: '#7fbfa8',
    chapter: '第三程',
    icon: 'M8 6h16v20H8V6zm3 11l5-5 5 5v2H11v-2z',
    hint: '和耳环是同一道纹',
    desc: '刻着山纹的玉片。第六程在天都观会自己发热，把旧约和半山居对上。',
  },
  mark: {
    id: 'mark',
    name: '山应印记',
    color: '#8aa0b8',
    chapter: '第四程',
    icon: 'M16 4l9 12H7L16 4zm-5 16h10v3H11v-3z',
    hint: '山记住了这道声音',
    desc: '第一次请山之后留下的印。归途的方向已经不在了。不是能握在手里的兵器。',
  },
  pact: {
    id: 'pact',
    name: '赎岁契',
    color: '#e6d7a8',
    chapter: '第五程',
    icon: 'M6 8h20v16H6V8zm8 4a4 4 0 1 0 .1 0',
    hint: '用半只耳环换的',
    desc: '夜市里赎回的一点寿元。第八程血海中，晚宁的剑会在最后偏开。',
  },
  page: {
    id: 'page',
    name: '名册残页',
    color: '#b7a48a',
    chapter: '第六程',
    icon: 'M8 5h11l6 6v16H8V5zM17 6v6h6',
    hint: '这一轮原本写着晚宁',
    desc: '陆沉交出的残页。名册上涂改过，顶替进来城的人是晚姝。',
  },
  score: {
    id: 'score',
    name: '镇门歌谱',
    color: '#a89880',
    chapter: '第七程',
    icon: 'M6 9c4-3 16-3 20 0v13c-4 3-16 3-20 0V9zm4 5h12v2H10v-2zm0 4h12v2H10v-2z',
    hint: '歌不停，门就还关着',
    desc: '晚姝用来镇住地府门的曲子。歌声一停，阴兵就会进来。',
  },
  roster: {
    id: 'roster',
    name: '涂改名册',
    color: '#6e6458',
    chapter: '第七程',
    icon: 'M7 5h13v22H7V5zm13 3h5v16h-5',
    hint: '晚姝改过的那一页',
    desc: '祭品的名字被换过。没在灶缝里拿过密信的人，在来城才看见这份名册。',
  },
  blade: {
    id: 'blade',
    name: '偏开的剑刃',
    color: '#b7c4ce',
    chapter: '第八程',
    icon: 'M8 25L22 6h3L12 25H8z',
    hint: '最后一刻没有刺中',
    desc: '血海里偏开的那一剑。证明晚宁的魂还认得人。没有赎岁契，就没有这件东西。',
  },
  luBond: {
    id: 'luBond',
    name: '陆沉契',
    color: '#8a9a88',
    chapter: '第九程',
    icon: 'M8 8h16v16H8V8zm4 5h8v2h-3v6h-2v-6h-3v-2z',
    hint: '秩序换晚宁回来',
    desc: '答应陆沉的凭证。青芜归位做针，旧约五十年一轮还在。',
  },
  moBond: {
    id: 'moBond',
    name: '魔界契',
    color: '#8a6670',
    chapter: '第九程',
    icon: 'M16 5l10 11-10 11L6 16 16 5z',
    hint: '破封换晚宁出来',
    desc: '答应魔界的凭证。地府门会开，阴潮进人间。',
  },
};

export const RELIC_ORDER = [
  'letter',
  'earring',
  'rice',
  'resin',
  'gleam',
  'gourd',
  'creed',
  'needle',
  'jade',
  'mark',
  'pact',
  'page',
  'score',
  'roster',
  'blade',
  'luBond',
  'moBond',
];

export function hasRelic(id) {
  return (counts[id] || 0) > 0;
}

/** 同一种剧情道具只进背包一次。 */
export function giveRelic(id) {
  if (!RELICS[id] || counts[id]) return false;
  counts[id] = 1;
  return true;
}

/** 这一程用掉的信物。没有的话不动。 */
export function takeRelic(id) {
  if (!counts[id]) return false;
  delete counts[id];
  return true;
}

export function relicSnapshot() {
  const out = {};
  for (const id of RELIC_ORDER) {
    if (counts[id]) out[id] = 1;
  }
  return out;
}

export function applyRelics(raw) {
  for (const id of RELIC_ORDER) delete counts[id];
  if (!raw || typeof raw !== 'object') return;
  for (const id of RELIC_ORDER) {
    if (raw[id]) counts[id] = 1;
  }
}

export function resetRelics() {
  applyRelics(null);
}
