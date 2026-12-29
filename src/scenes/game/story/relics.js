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
    desc: '晚姝塞进灶缝的留信。说被观里留下核旧库档，叮嘱晚宁守好店和灯，若有人提起帖上写的名字莫要替谁应承。',
  },
  earring: {
    id: 'earring',
    name: '银耳环',
    color: '#d5d8de',
    chapter: '第一程',
    icon: 'M11 7c7 0 11 4 11 9s-4 9-11 9',
    plate: '/props/ui/prop-earring.png',
    hint: '晚宁自己收着一只',
    desc: '一对完整的素银耳环。一只由晚宁随身保管，另一只留在半山居木匣里，是姐姐的。两只都是完整的，没有进过这只背包。',
  },
  plantain: {
    id: 'plantain',
    name: '车前草',
    color: '#7d9a62',
    chapter: '第一程',
    icon: 'M16 28c0-8 6-14 6-20a6 6 0 0 0-12 0c0 6 6 12 6 20z',
    plate: '/props/ui/prop-plantain.png',
    hint: '雨后贴在石阶边',
    desc: '山道东边摘的车前草。叶子还带着雨水。和雨蘑菇放在一起，能做出一包驱雾散。',
  },
  mushroom: {
    id: 'mushroom',
    name: '雨蘑菇',
    color: '#8a5a48',
    chapter: '第一程',
    icon: 'M6 16c0-6 4-10 10-10s10 4 10 10H6zm4 2h12v3c0 2-2 4-6 4s-6-2-6-4v-3z',
    plate: '/props/ui/prop-mushroom.png',
    hint: '倒木边上生的',
    desc: '山道西边摘的雨蘑菇。菌盖上还挂着水。配车前草，或配一颗虱囊，都能做出驱雾散。',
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
    plate: '/props/ui/prop-resin.png',
    hint: '老松树洞里结的',
    desc: '裂开的老松里抠出来的两块松脂。能当火引，也能压一压潮气。',
  },
  gleam: {
    id: 'gleam',
    name: '归途微光印记',
    color: '#d7d2c2',
    chapter: '第二程',
    icon: 'M16 5l2 7h7l-6 4 2 7-5-4-5 4 2-7-6-4h7l2-7z',
    plate: '/props/ui/prop-gleam.png',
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
    plate: '/props/ui/prop-creed.png',
    hint: '古松下得来的未名心法口诀',
    desc: '谢孤鸿五十年琢磨出的外家心法口诀，传给小武时尚未命名。后来小武在请山台悟得此招，以己之名唤作“武来”。真正向山开口是另一回事：山听得见，不一定应；若应了，会从你身上拿走一样东西。',
  },
  wulaiManual: {
    id: 'wulaiManual',
    name: '武来秘籍',
    color: '#c7b48c',
    chapter: '第二程',
    icon: 'M6 4h14l4 4v16H6V4zm2 4v14h12V9h-3V6H8zm2 5h8v2h-8v-2zm0 4h8v2h-8v-2z',
    plate: '/props/ui/prop-creed.png',
    hint: '古松下得来的手抄心法旧册子',
    desc: '谢孤鸿这五十年亲手记的旧册子，纸页发黄，写着他琢磨的心法口诀和走劲图。传给小武时还没有名字——后来小武把它练成了属于自己的“武来”。光看册子使不出来，真悟了才用得上。',
  },
  hunger: {
    id: 'hunger',
    name: '魂饥见闻',
    color: '#8d7a68',
    chapter: '第二程',
    icon: 'M8 18c2-6 6-8 8-8s6 2 8 8c-2 4-5 6-8 6s-6-2-8-6z',
    plate: '/props/ui/prop-hunger.png',
    hint: '心里缺了一块的人，拿笑和酒往前走',
    desc: '谢孤鸿所讲的“魂饥”：大难过后心里像缺了一块，留着长久的空与隐痛。有人被它拖垮，有人像谢孤鸿这样拿笑和酒硬扛——酒不治病，只是让人有力气接着往前走。',
  },
  skillWhirl: {
    id: 'skillWhirl',
    name: '《回旋剑诀》',
    color: '#f0b44c',
    chapter: '第二程',
    icon: 'M16 6a10 10 0 1 1-7 3M16 3v6h-6',
    hint: '谢孤鸿塞来的一张皱纸，画着个大圆圈',
    desc: '纸中央画了个大圆圈，旁边小字注着「刀随身走，脚跟别软」，底下歪歪扭扭落了四个大字：德玛西亚。谢孤鸿说这招是他跟一个异乡剑痴学的。已参悟：外功「回旋斩」（E）习得。',
  },
  skillBeng: {
    id: 'skillBeng',
    name: '《崩山诀》',
    color: '#e0a24a',
    chapter: '第一程',
    icon: 'M6 4h14l4 4v16H6V4zm2 4v14h12V9h-3V6H8zm2 5h8v2h-8v-2zm0 4h8v2h-8v-2z',
    hint: '山道东侧宝箱里的旧册子',
    desc: '前人用炭条写的一册发力图，专讲怎么把腰胯的劲一口气砸进剑脊里。已照着练熟：外功「崩击」（K / 鼠标右键）习得。',
  },
  skillJuqi: {
    id: 'skillJuqi',
    name: '《聚气归元诀》',
    color: '#7fc4e8',
    chapter: '第四程',
    icon: 'M6 4h14l4 4v16H6V4zm2 4v14h12V9h-3V6H8zm2 5h8v2h-8v-2zm0 4h8v2h-8v-2z',
    hint: '黄山步道旧木匣里的内功抄本',
    desc: '山里采药人传下来的调息法子，教人把散在四肢的气重新拢回丹田。已照着练熟：内功「聚气诀」习得（默认 B 键，可在「技能」页自行改键），持续回复法力。',
  },
  skillYinxing: {
    id: 'skillYinxing',
    name: '《引星诀残页》',
    color: '#d96b4b',
    chapter: '第五程',
    icon: 'M16 3l5 10h-4l4 15-12-11h5l-2-14z',
    hint: '谢孤鸿夹在旧册夹层里的薄纸',
    desc: '画着星轨的一张薄纸，背面写着接引星力的法门。已参悟：术法「陨石天降」（6）习得。此招威力极猛，每次施展须烧掉一枚「陨星令」；陨星令可用陨星残铁 ×2 在材料页合成（背包合成上限 10 枚，特殊赠礼最多可到全局最大 15 枚）。',
  },
  skillLie: {
    id: 'skillLie',
    name: '《裂天剑诀》',
    color: '#e8c56a',
    chapter: '第七程',
    icon: 'M6 4h14l4 4v16H6V4zm2 4v14h12V9h-3V6H8l8 8-2 2-6-6z',
    hint: '旧更铺小柜里油布包着的剑谱',
    desc: '不知哪代更夫压在柜底的一套重剑路子，讲究蓄足一口气斩开正面。已参悟：术法「裂天斩」（4）习得。',
  },
  skillShuang: {
    id: 'skillShuang',
    name: '《霜岚双诀》',
    color: '#9fdcf2',
    chapter: '第八程',
    icon: 'M7 5l6 22M25 5l-6 22M5 12l9 6M27 12l-9 6',
    hint: '碑阵迷宫石函底的一卷薄绢',
    desc: '写在薄绢上的双剑交错图，先以风刃开道，再引霜气封口。已参悟：术法「霜岚·双刃」（5）习得。',
  },
  skillRuijin: {
    id: 'skillRuijin',
    name: '《锐金劲要诀》',
    color: '#f2a15c',
    chapter: '第六程',
    icon: 'M6 4h14l4 4v16H6V4zm2 4v14h12V9h-3V6H8zm2 5h8v2h-8v-2zm0 4h8v2h-8v-2z',
    hint: '谢孤鸿随手写在酒纸背面的走劲口诀',
    desc: '谢孤鸿亲传的锐金劲走法。已习得内功「锐金诀」（默认 C 键，可在「技能」页自行改键）：攻击 +35%。要诀末了他添了一笔——先把金刚护体运起来再开锐金诀，外头有壳子挡着，里头敢下狠手，两诀同开暴击率 +10%。',
  },
  needle: {
    id: 'needle',
    name: '缝针',
    color: '#c9ccd0',
    chapter: '第三程',
    icon: 'M15.2 3h1.6L18 28h-4L15.2 3z',
    plate: '/props/ui/prop-seam-needle.png',
    hint: '青芜那根旧银针',
    desc: '青芜平时缝衣的旧银针。接引仪式中断时落到小武手里，由小武先替她收着，以后再还给她。不是武器，也不是神器。',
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
  oldSewingKit: {
    id: 'oldSewingKit',
    name: '旧针线包',
    color: '#6f7f96',
    chapter: '第三程',
    icon: 'M6 11h20v12H6V11zm3 4h14v2H9v-2zm2 4h10v2H11v-2z',
    hint: '蓝染布缝的小包',
    desc: '阿桑塞来的旧针线包。几根针、一卷粗线，还有她替青芜收着的念想。',
  },
  rubbing: {
    id: 'rubbing',
    name: '残碑拓片',
    color: '#9a8f7c',
    chapter: '第四程',
    icon: 'M8 5h16v22H8V5zm3 4h10v2H11V9zm0 5h10v2H11v-2zm0 5h7v2h-7v-2z',
    hint: '两句拼在一起',
    desc: '断碑岭上拓下来的两句。山不救人。山只记人。没有解释。',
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
  // 赎岁契不是小武背包里的普通道具：它进入晚宁魂魄，由剧情状态/flag 记录，
  // 第八程只影响她的一次本能停顿；不列入 RELIC_ORDER，不占背包。
  page: {
    id: 'page',
    name: '名册残页',
    color: '#b7a48a',
    chapter: '第六程',
    icon: 'M8 5h11l6 6v16H8V5zM17 6v6h6',
    plate: '/props/ui/prop-page.png',
    hint: '有一个名字被涂过',
    desc: '名册上撕下的一页。字迹被人改过。',
  },
  score: {
    id: 'score',
    name: '旧调谱',
    color: '#a89880',
    chapter: '第七程',
    icon: 'M6 9c4-3 16-3 20 0v13c-4 3-16 3-20 0V9zm4 5h12v2H10v-2zm0 4h12v2H10v-2z',
    plate: '/props/ui/prop-gate-score.png',
    hint: '晚姝从前哄小孩的调子',
    desc: '一张压着折痕的旧谱。上面没有阵纹，也不是能关门的封印；只是晚姝从前哄晚宁睡觉时哼的那支调子。门隙靠活着的守门者撑着，不靠这支歌。',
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
    plate: '/props/ui/prop-blade.png',
    hint: '最后一刻没有刺中',
    desc: '偏开的一剑。刃上没有留下血。',
  },
  luBond: {
    id: 'luBond',
    name: '陆沉契',
    color: '#8a9a88',
    chapter: '第九程',
    icon: 'M8 8h16v16H8V8zm4 5h8v2h-3v6h-2v-6h-3v-2z',
    plate: '/props/ui/prop-lu-bond.png',
    hint: '写着秩序两个字',
    desc: '一张还没签下去的契。纸边压着一枚旧印。',
  },
  moBond: {
    id: 'moBond',
    name: '魔界契',
    color: '#8a6670',
    chapter: '第九程',
    icon: 'M16 5l10 11-10 11L6 16 16 5z',
    plate: '/props/ui/prop-mo-bond.png',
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
    desc: '撒在松间石阶的深雾里，大约半分钟不再迷向，也不再磨血。用完就没了。车前草配雨蘑菇，或虱囊配雨蘑菇，能再做一包。',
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
  dreamLamp: {
    id: 'dreamLamp',
    name: '旧梦灯',
    color: '#f0cf8a',
    chapter: '第五程',
    icon: 'M12 3h8l3 4v12l-3 5h-8l-3-5V7l3-4zm0 4l-1.5 2v9l1.5 2h8l1.5-2V9L20 7h-8zm3 2h2v9h-2V9zM11 28h10v2H11v-2z',
    hint: '旧梦灯摊借出的那盏灯，后来添了根不灭灯芯',
    desc: '照不得路，也打不了妖怪。天黑的时候点着，能照见一段你还记得的暖。灯罩上贴着几片褪色的纸花。',
  },
  soulPill: {
    id: 'soulPill',
    name: '固魂丹',
    color: '#9ec4b2',
    chapter: '第五程',
    icon: 'M10 3h12v4H10V3zm-2 6h16a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3zm5 5v3h-3v3h3v3h2v-3h3v-3h-3v-3h-2z',
    hint: '道人私配的固魂药，只固不补',
    desc: '青瓷小瓶里还剩两粒。已服过一粒：药力把撕裂心口的剧痛压了下去、箍住剩下的半条魂，能正常赶路动手。但它补不回被山收走的那半条，进了阴气重的地方药劲还会发薄。',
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
  'wulaiManual',
  'hunger',
  'needle',
  'jade',
  'oldSewingKit',
  'rubbing',
  'mark',
  'page',
  'score',
  'roster',
  'blade',
  'luBond',
  'moBond',
  'mistPack',
  'steleHalf',
  'dreamLamp',
  'soulPill',
  'skillWhirl',
  'skillBeng',
  'skillJuqi',
  'skillYinxing',
  'skillLie',
  'skillShuang',
  'skillRuijin',
];

export function hasRelic(id) {
  return (counts[id] || 0) > 0;
}

export function relicCount(id) {
  return counts[id] || 0;
}

/** 同一种剧情道具只进背包一次。驱雾散是消耗品，可以再合成一包。 */
export function giveRelic(id) {
  if (!RELICS[id]) return false;
  if (id === 'mistPack') {
    counts[id] = (counts[id] || 0) + 1;
    return true;
  }
  if (counts[id]) return false;
  counts[id] = 1;
  return true;
}

/** 这一程用掉的信物。驱雾散按包减。没有的话不动。 */
export function takeRelic(id) {
  if (!counts[id]) return false;
  if (id === 'mistPack' && counts[id] > 1) {
    counts[id] -= 1;
    return true;
  }
  delete counts[id];
  return true;
}

export function relicSnapshot() {
  const out = {};
  for (const id of RELIC_ORDER) {
    if (counts[id]) out[id] = counts[id];
  }
  return out;
}

export function applyRelics(raw) {
  for (const id of RELIC_ORDER) delete counts[id];
  if (!raw || typeof raw !== 'object') return;
  for (const id of RELIC_ORDER) {
    if (!raw[id]) continue;
    counts[id] = id === 'mistPack' ? Math.max(1, Math.round(Number(raw[id]) || 1)) : 1;
  }
}

export function resetRelics() {
  applyRelics(null);
  applyMats(null);
}

/** 能叠的材料。不进剧情信物那一页的唯一清单，打死怪或采集才有。 */
export const MATS = {
  wetMoss: { id: 'wetMoss', name: '湿苔', color: '#6d8a58', icon: 'M6 22c4-8 6-10 10-10s6 2 10 10', plate: '/props/ui/prop-wet-moss.png', hint: '苔缠身上撕下来的', desc: '还潮着。和清水一起，能煮一碗清苔水。' },
  miteSac: { id: 'miteSac', name: '虱囊', color: '#8a7848', icon: 'M10 10h12v12H10V10z', plate: '/props/ui/prop-mite-sac.png', hint: '雾虱肚子里的一小囊', desc: '有一股潮腥。配雨蘑菇，能做出驱雾散。' },
  pineNeedle: { id: 'pineNeedle', name: '松针', color: '#4e6a40', icon: 'M16 4v24M10 10l6-4 6 4', plate: '/props/ui/prop-pine-needle.png', hint: '带着露水', desc: '松枝上摘的针叶。留着引火、垫手。' },
  cloth: { id: 'cloth', name: '旧布片', color: '#8a7a68', icon: 'M8 8h16v16H8V8z', plate: '/props/ui/prop-cloth.png', hint: '雨绊魂挂着的', desc: '一块旧布。包上半片干粮，能做成能吃的干粮。' },
  halfRation: { id: 'halfRation', name: '半片干粮', color: '#c4a574', icon: 'M8 14h16v6H8v-6z', plate: '/props/ui/prop-half-ration.png', hint: '受了潮的半块', desc: '一个人吃不饱。和旧布片包在一起，能做成一份干粮，放进背包再吃。' },
  packedRation: { id: 'packedRation', name: '干粮', color: '#c4a06a', icon: 'M7 12h18v10H7V12zm2-3h14v3H9V9z', plate: '/props/ui/prop-packed-ration.png', hint: '布包好的一份', desc: '旧布片裹着半片干粮。自己吃的时候回一截血。' },
  coin: { id: 'coin', name: '旧铜钱', color: '#a88448', icon: 'M16 6a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 6v8', plate: '/props/ui/prop-coin.png', hint: '锈成褐色', desc: '山道上捡来的旧铜钱。人间小摊还认它；云海夜市只问等价之物，不收这种旧钱，也买不到岁。' },
  water: { id: 'water', name: '清水', color: '#7f989c', icon: 'M16 6c6 8 8 12 8 16a8 8 0 0 1-16 0c0-4 2-8 8-16z', plate: '/props/ui/prop-water.png', hint: '冷泉里舀的', desc: '凉。和湿苔一起，能煮清苔水。' },
  mossWater: { id: 'mossWater', name: '清苔水', color: '#8aaf78', icon: 'M10 8h12l2 6H8l2-6zm1 8h10v8H11v-8z', plate: '/props/ui/prop-moss-water.png', hint: '湿苔煮出来的', desc: '喝下去回一点血，并把苔腥造成的迟滞散掉。' },
  vine: { id: 'vine', name: '枯雾藤', color: '#5c6848', icon: 'M8 24c6-4 8-10 8-16M24 24c-6-4-8-10-8-16', plate: '/props/ui/prop-vine.png', hint: '雾缠枝上斩下来的', desc: '干了还带着雾气。能缚，能垫。' },
  core: { id: 'core', name: '木芯', color: '#8a6244', icon: 'M12 6h8v20h-8V6z', plate: '/props/ui/prop-wood-core.png', hint: '藤心里的一段', desc: '还没朽透。修东西用得上。' },
  shell: { id: 'shell', name: '朽木壳', color: '#6a5344', icon: 'M8 12h16l-2 12H10L8 12z', plate: '/props/ui/prop-shell.png', hint: '夜行蠹的背壳', desc: '一捏就碎。空的。' },
  phosphor: { id: 'phosphor', name: '磷粉', color: '#d2c49a', icon: 'M16 8l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6z', plate: '/props/ui/prop-phosphor.png', hint: '壳缝里抖出来的', desc: '暗处会亮一点。没有驱雾散时，撒开也能把雾压一会儿。' },
  straw: { id: 'straw', name: '破蓑衣碎片', color: '#a88452', icon: 'M8 20c4-10 12-10 16 0', plate: '/props/ui/prop-straw.png', hint: '松风残魂披着的', desc: '一缕旧蓑。不成件。' },
  ash: { id: 'ash', name: '残魂灵屑', color: '#c8c4bc', icon: 'M10 18h12M12 22h8M14 14h4', plate: '/props/ui/prop-ash.png', hint: '散掉时落下的', desc: '捏不住，过一会儿就淡。先收着。' },
  meteorIron: { id: 'meteorIron', name: '陨星残铁', color: '#b07a5c', icon: 'M7 11l7-6 10 3 2 10-9 9-10-4zM13 12l4 3-2 5', hint: '打小怪掉的天外暗铁', desc: '各路小怪身上都能掉出来的一点暗红铁屑，黄山步道掉得最勤。集齐 2 枚就能在材料页炼成 1 枚「陨星令」。' },
  meteorToken: { id: 'meteorToken', name: '陨星令', color: '#e2573f', cap: 15, icon: 'M16 2l8 7-3 20H11L8 9zM13 11l3 7 3-7', hint: '释放陨石天降用的符令（背包上限 10）', desc: '引星时替肉身承接星力的铁符。每放一次「陨石天降」（6 号术法）烧掉 1 枚。日常合成最多随身携带 10 枚；特殊赠礼可突破背包线，最多到 15 枚（全局游戏最大上限 15）。用陨星残铁 ×2 可在材料页合成 1 枚。' },
};

/** 背包常规合成携带上限（材料页合成最多合到 10 枚）。 */
export const METEOR_TOKEN_BAG_CAP = 10;
/** 全局游戏最大上限（特殊赠礼、读档等任何途径绝不能超过 15 枚）。 */
export const METEOR_TOKEN_CAP = 15;
export const METEOR_IRON_COST = 2;

const MAT_ORDER = Object.keys(MATS);
const matCounts = {};

export function matCount(id) {
  return matCounts[id] || 0;
}

export function giveMat(id, n = 1) {
  if (!MATS[id] || n <= 0) return false;
  const cap = MATS[id].cap || 0;
  const cur = matCounts[id] || 0;
  if (cap > 0 && cur >= cap) return false;
  matCounts[id] = cap > 0 ? Math.min(cap, cur + n) : cur + n;
  return true;
}

/** 特殊赠礼发放陨星令：允许突破背包 10 枚线，但硬卡在全局最大 15 枚内，返回实际增加枚数。 */
export function giveMeteorTokens(n = 1) {
  const cur = matCount('meteorToken');
  const add = Math.max(0, Math.min(METEOR_TOKEN_CAP - cur, Math.round(n)));
  if (add <= 0) return 0;
  matCounts.meteorToken = cur + add;
  return add;
}

export function takeMat(id, n = 1) {
  if ((matCounts[id] || 0) < n) return false;
  matCounts[id] -= n;
  if (matCounts[id] <= 0) delete matCounts[id];
  return true;
}

export function matSnapshot() {
  const out = {};
  for (const id of MAT_ORDER) {
    if (matCounts[id]) out[id] = matCounts[id];
  }
  return out;
}

export function applyMats(raw) {
  for (const id of MAT_ORDER) delete matCounts[id];
  if (!raw || typeof raw !== 'object') return;
  for (const id of MAT_ORDER) {
    const n = Math.round(Number(raw[id]) || 0);
    const cap = MATS[id]?.cap || 0;
    if (n > 0) matCounts[id] = cap > 0 ? Math.min(cap, n) : n;
  }
}

export function rollStoryMats(table) {
  if (!table) return;
  for (const [id, chance] of Object.entries(table)) {
    if (Math.random() < chance) giveMat(id);
  }
}

export const RECIPES = [
  { id: 'mist-herb', name: '驱雾散', detail: '车前草 + 雨蘑菇', take: { plantain: 1, mushroom: 1 }, relic: 'mistPack' },
  { id: 'mist-mite', name: '驱雾散', detail: '虱囊 + 雨蘑菇', take: { mushroom: 1 }, mats: { miteSac: 1 }, relic: 'mistPack' },
  { id: 'moss-water', name: '清苔水', detail: '湿苔 + 清水。煮好放进道具栏，喝的时候再回血', mats: { wetMoss: 1, water: 1 }, out: 'mossWater' },
  { id: 'ration', name: '干粮', detail: '旧布片 + 半片干粮。包好放进背包', mats: { cloth: 1, halfRation: 1 }, out: 'packedRation' },
  { id: 'mp-dew', name: '清心露', detail: '松针 + 清水。煮一小瓶回蓝药，放进背包', mats: { pineNeedle: 1, water: 1 }, potion: 'mp' },
  { id: 'meteor-token', name: '陨星令', detail: '陨星残铁 ×2（背包合成上限 10 枚）', mats: { meteorIron: METEOR_IRON_COST }, out: 'meteorToken', outCap: METEOR_TOKEN_BAG_CAP },
];

function canCraft(recipe) {
  for (const [id, n] of Object.entries(recipe.take || {})) {
    if (relicCount(id) < n) return false;
  }
  for (const [id, n] of Object.entries(recipe.mats || {})) {
    if (matCount(id) < n) return false;
  }
  const cap = recipe.outCap || (recipe.out && MATS[recipe.out]?.cap) || 0;
  if (cap > 0 && recipe.out && matCount(recipe.out) >= cap) return false;
  return true;
}

/** 材料页「合成陨星令」可用性：背包合成上限 10 枚，满 10（或更高赠礼存量）或残铁不足时禁用，绝不扣料不给货。 */
export function canCraftMeteorToken() {
  const cur = matCount('meteorToken');
  if (cur >= METEOR_TOKEN_BAG_CAP) {
    return {
      ok: false,
      reason: cur > METEOR_TOKEN_BAG_CAP
        ? `背包已满（现有 ${cur} 枚，合成上限 ${METEOR_TOKEN_BAG_CAP}）`
        : `背包陨星令已满（${METEOR_TOKEN_BAG_CAP} / ${METEOR_TOKEN_BAG_CAP}）`,
    };
  }
  if (matCount('meteorIron') < METEOR_IRON_COST) {
    return { ok: false, reason: `陨星残铁不足（需 ${METEOR_IRON_COST} 枚，现有 ${matCount('meteorIron')} 枚）` };
  }
  return { ok: true, reason: '' };
}

export function craftMeteorToken() {
  const check = canCraftMeteorToken();
  if (!check.ok) return false;
  if (!takeMat('meteorIron', METEOR_IRON_COST)) return false;
  const added = giveMeteorTokens(1);
  if (added <= 0) {
    giveMat('meteorIron', METEOR_IRON_COST); // 兜底退还
    return false;
  }
  return true;
}

export function readyRecipes() {
  return RECIPES.filter(canCraft);
}

/** 当前这件已经凑齐、可以拿去合成的配方。别的材料不显示按钮。 */
export function readyRecipesFor(id) {
  if (!id) return [];
  return readyRecipes().filter((recipe) =>
    (recipe.take && recipe.take[id] > 0) || (recipe.mats && recipe.mats[id] > 0));
}

export function tryCraft(id) {
  const recipe = RECIPES.find((item) => item.id === id);
  if (!recipe || !canCraft(recipe)) return false;
  for (const [rid, n] of Object.entries(recipe.take || {})) {
    for (let i = 0; i < n; i += 1) takeRelic(rid);
  }
  for (const [mid, n] of Object.entries(recipe.mats || {})) takeMat(mid, n);
  if (recipe.relic) giveRelic(recipe.relic);
  if (recipe.out) giveMat(recipe.out);
  return recipe;
}
