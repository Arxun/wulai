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
    plate: '/props/ui/prop-letter-ning.png',
    hint: '封皮上只有一个宁',
    desc: '晚姝临走按进灶缝的信。她让晚宁不要追，说有一件事已经担下。担的是什么，信上没写。',
  },
  earring: {
    id: 'earring',
    name: '银耳环',
    color: '#d5d8de',
    chapter: '第一程',
    icon: 'M11 7c7 0 11 4 11 9s-4 9-11 9',
    plate: '/props/ui/prop-earring-half.png',
    hint: '晚宁自己收着',
    desc: '一对完整的素银耳环。柜台上看见过一只，另一只在她匣里。两只都在她身上，没有进过这只背包。',
  },
  plantain: {
    id: 'plantain',
    name: '车前草',
    color: '#7d9a62',
    chapter: '第一程',
    icon: 'M16 28c0-8 6-14 6-20a6 6 0 0 0-12 0c0 6 6 12 6 20z',
    hint: '雨后贴在石阶边',
    desc: '山道东边摘的车前草。叶子还带着雨水。',
  },
  mushroom: {
    id: 'mushroom',
    name: '雨蘑菇',
    color: '#8a5a48',
    chapter: '第一程',
    icon: 'M6 16c0-6 4-10 10-10s10 4 10 10H6zm4 2h12v3c0 2-2 4-6 4s-6-2-6-4v-3z',
    hint: '倒木边上生的',
    desc: '山道西边摘的雨蘑菇。菌盖上还挂着水。',
  },
  rice: {
    id: 'rice',
    name: '凉饭',
    color: '#c4a574',
    chapter: '第一程',
    icon: 'M6 15h20c0 7-4 10-10 10S6 22 6 15zm2-5h16l-2 5H10L8 10z',
    plate: '/props/ui/prop-cold-rice.png',
    hint: '没赶上的那顿饭',
    desc: '旧客没能带回家的那碗饭。已经凉了。',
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
    plate: '/props/ui/prop-gourd.png',
    hint: '谢孤鸿压魂饥的东西',
    desc: '谢孤鸿腰上的葫芦。他自己留着压饿，没有交出来。',
  },
  creed: {
    id: 'creed',
    name: '武来口诀',
    color: '#9aa4ae',
    chapter: '第二程',
    icon: 'M10 4h12v24H10V4zm2 6h8v2h-8V10zm0 5h8v2h-8v-2z',
    hint: '借山风的一口气',
    desc: '谢孤鸿教的战斗大招“武来”口诀。可反复使用，费力气。真正向山开口是另一回事：山听得见，不一定应；若应了，会从你身上拿走一样东西。',
  },
  hunger: {
    id: 'hunger',
    name: '魂饥见闻',
    color: '#8d7a68',
    chapter: '第二程',
    icon: 'M8 18c2-6 6-8 8-8s6 2 8 8c-2 4-5 6-8 6s-6-2-8-6z',
    hint: '葫芦只能暂时压住',
    desc: '谢孤鸿说，葫芦里那口东西只能暂时压住身子里的空。葫芦还在他腰上。',
  },
  needle: {
    id: 'needle',
    name: '缝针',
    color: '#c9ccd0',
    chapter: '第三程',
    icon: 'M15.2 3h1.6L18 28h-4L15.2 3z',
    plate: '/props/ui/prop-seam-needle.png',
    hint: '她用来补衣服',
    desc: '青芜腰间那根旧银针。接引的时候震了一下。针还在她身上，没有落到手里。',
  },
  jade: {
    id: 'jade',
    name: '山纹玉片',
    color: '#7fbfa8',
    chapter: '第三程',
    icon: 'M8 6h16v20H8V6zm3 11l5-5 5 5v2H11v-2z',
    plate: '/props/ui/prop-jade-slip.png',
    hint: '记下山体的裂损',
    desc: '符印碎开时落下的薄玉。上面是山体裂开的纹，和几个磨掉的旧字。和耳环不是同一套花纹。',
  },
  mark: {
    id: 'mark',
    name: '山应印记',
    color: '#8aa0b8',
    chapter: '第四程',
    icon: 'M16 4l9 12H7L16 4zm-5 16h10v3H11v-3z',
    plate: '/props/ui/prop-mountain-mark.png',
    hint: '山记住了这道声音',
    desc: '向山开口之后留在身上的印。不是能握在手里的兵器。',
  },
  pact: {
    id: 'pact',
    name: '赎岁契',
    color: '#e6d7a8',
    chapter: '第五程',
    icon: 'M6 8h20v16H6V8zm8 4a4 4 0 1 0 .1 0',
    plate: '/props/ui/prop-age-pact.png',
    hint: '用她自己的耳环换的',
    desc: '晚宁用自己收着的一只耳环换来的薄契。纸很轻，字也轻。',
  },
  page: {
    id: 'page',
    name: '名册残页',
    color: '#b7a48a',
    chapter: '第六程',
    icon: 'M8 5h11l6 6v16H8V5zM17 6v6h6',
    hint: '有一个名字被涂过',
    desc: '名册上撕下的一页。字迹被人改过。',
  },
  score: {
    id: 'score',
    name: '镇门歌谱',
    color: '#a89880',
    chapter: '第七程',
    icon: 'M6 9c4-3 16-3 20 0v13c-4 3-16 3-20 0V9zm4 5h12v2H10v-2zm0 4h12v2H10v-2z',
    plate: '/props/ui/prop-gate-score.png',
    hint: '歌不停，门就还关着',
    desc: '一张压着折痕的歌谱。词还在，调子要人自己哼。',
  },
  roster: {
    id: 'roster',
    name: '涂改名册',
    color: '#6e6458',
    chapter: '第七程',
    icon: 'M7 5h13v22H7V5zm13 3h5v16h-5',
    plate: '/props/ui/prop-altered-roster.png',
    hint: '页边压着一枚私印',
    desc: '名册被人改过。原来的名字看不清了。',
  },
  blade: {
    id: 'blade',
    name: '偏开的剑刃',
    color: '#b7c4ce',
    chapter: '第八程',
    icon: 'M8 25L22 6h3L12 25H8z',
    hint: '最后一刻没有刺中',
    desc: '偏开的一剑。刃上没有留下血。',
  },
  luBond: {
    id: 'luBond',
    name: '陆沉契',
    color: '#8a9a88',
    chapter: '第九程',
    icon: 'M8 8h16v16H8V8zm4 5h8v2h-3v6h-2v-6h-3v-2z',
    hint: '写着秩序两个字',
    desc: '一张还没签下去的契。纸边压着一枚旧印。',
  },
  moBond: {
    id: 'moBond',
    name: '魔界契',
    color: '#8a6670',
    chapter: '第九程',
    icon: 'M16 5l10 11-10 11L6 16 16 5z',
    hint: '写着破封两个字',
    desc: '另一张还没签下去的契。纸是热的。',
  },
  mistPack: {
    id: 'mistPack',
    name: '驱雾散',
    color: '#b7c4a2',
    chapter: '第一程',
    icon: 'M10 8h12l2 6-8 12-8-12 2-6zm2 6h8v2h-8v-2z',
    plate: '/props/ui/prop-mist-pack.png',
    hint: '清苦药气的纸包',
    desc: '老周塞的一小包驱雾散。雾大时撒一点，能让人清醒些。',
  },
  steleHalf: {
    id: 'steleHalf',
    name: '半截松风碑',
    color: '#8a8478',
    chapter: '第二程',
    icon: 'M9 6h14v16H9V6zm2 5h10v2H11v-2zm0 4h7v2h-7v-2z',
    plate: '/props/ui/prop-stele-half.png',
    hint: '断口还沾着湿苔',
    desc: '从倒木下找回的半截碑。上面残着一个“归”字。',
  },
};

export const RELIC_ORDER = [
  'letter',
  'earring',
  'plantain',
  'mushroom',
  'rice',
  'resin',
  'gleam',
  'gourd',
  'creed',
  'hunger',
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
  'mistPack',
  'steleHalf',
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
