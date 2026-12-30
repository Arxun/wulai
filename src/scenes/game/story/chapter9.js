/**
 * 第九程《抉择》剧情、分支选择与状态主模块（懒加载分包，不进首屏入口包）。
 *
 * 对齐原剧本与附录 QA：
 * - 章节名统一《抉择》（内部代号 CH09_NIGHT_CHOICE 不变）。
 * - 无主线战斗/刷怪/Boss；酒葫芦绝不进背包、不加属性、不回血（只作场景 3D 道具与 CH09_gourd_branch 状态）。
 * - 顺序软门禁：开场 → 老松守夜 → 陆沉方案+仙界冷钟 → 井边魔界方案 → 老松交葫芦 → 夜坐/可选夜话 → 抉择 → 葫芦归属 → 天亮。
 * - 四条路线映射严格：
 *   luchen → ending1；mojie → ending3；ask_qingwu + hold → ending2；ask_qingwu + let_her_ask → ending4。
 * - 葫芦归属：ending4='returned'（挂回谢孤鸿腰上），ending1/2/3='taken'（收下，谢空腰但仍活着）。
 * - 选项不标好/坏/完美/隐藏，不设倒计时，不被 Enter/Space 自动跳过；结尾写 CH09_dawn / CH09_end_cliffhanger，
 *   绝不写任何 CH10_* 或结局完成旗标，绝不改变晚宁记忆/未救出状态。
 * - 状态存于 chapter（CH09_* 字段已入 CHAPTER_SAVE_KEYS），手动 Esc 存档/读档往返完整；不自动覆盖玩家 100 个手动存档格。
 */

import { publicUrl } from '../../../lib/publicUrl';
import { chapter } from './chapter1';
import { playLines, story, setCustomChoose, closeTalkForce } from './storyStore';
import { playStoryFade } from './storyFade';
import { enterMap, getMapId } from '../maps/registry';
import { ch8Snapshot } from './ch8Bridge';
import { registerCh9Module } from './ch9Bridge';
import { LINKS } from '../maps/links';
import { WELL } from '../maps/ch9-well/layout';
import {
  ch9Rt, XIE_POS, LU_PLAN_POS, LU_PINE_POS, QINGWU_BY_MAP, GOURD_FLOOR_POS, MOJIE_POS, GOLD_FROM, GOLD_TO, NIGHT_SPOT,
} from './chapter9RuntimeData';
import { combat, world, gainXp, liveStats } from '../stores/combatStore';
import { startCh9BossBattle, resetCh9BossBridge, isCh9BossFightActiveFlag } from './ch9BossBridge';

const FACES = {
  narr: { id: 'narr', name: '', portrait: '' },
  // 小武直接用仓库现成肩部特写 expr-calm.jpg（不新生成图；若要恢复全项目主角不露头像惯例改回 '' 即可）
  xiaowu: { id: 'xiaowu', name: '小武', portrait: publicUrl('/portraits/xiaowu/expr-calm.jpg') },
  qingwu: { id: 'qingwu', name: '青芜', portrait: publicUrl('/portraits/qingwu/qingwu.jpg') },
  luchen: { id: 'luchen', name: '陆沉', portrait: publicUrl('/portraits/luchan/luchan.jpg') },
  xie: { id: 'xie', name: '谢孤鸿', portrait: publicUrl('/portraits/xie/xie.jpg') },
  // 魔界使者：黑雾凝成瘦长人影、纯黑雾涡脸无五官（用户提供成品立绘）
  mojie: { id: 'mojie', name: '魔界使者', portrait: publicUrl('/portraits/mojie/mojie.jpg') },
  sovereign: { id: 'sovereign', name: '幽都之主', portrait: publicUrl('/portraits/boss/zhudu-mz.jpg') },
  avatar: { id: 'avatar', name: '执律雷尊', portrait: publicUrl('/portraits/boss/zhilv-leizun.jpg') },
  baien: { id: 'baien', name: '仙使 · 白岑', portrait: publicUrl('/portraits/envoy/envoy.jpg') }, // 仙使白岑沿用项目现成仙使立绘
};
export { FACES as CH9_FACES };

function L(who, text, opts = null) {
  const f = FACES[who] || FACES.narr;
  return {
    id: f.id,
    name: f.name,
    portrait: f.portrait,
    text,
    marks: opts?.marks || null,
    aside: opts?.aside || '',
    choices: opts?.choices || null,
  };
}

function say(lines, after = null) {
  playLines(lines, after || undefined);
}

function setToast(text, seconds = 3.2) {
  combat.toast = text;
  combat.toastAge = seconds;
}

function setHudBanner(text, seconds = 5) {
  ch9Banner.text = text;
  ch9Banner.timer = seconds;
  setToast(text, seconds); // 直接走原生 HUD toast 通道显示引导/章节钩子
}

export const ch9Banner = { text: '', timer: 0 };

// ---------------------------------------------------------------------------
// 旗标与路线映射（纯函数便于测试）
// ---------------------------------------------------------------------------
export function computeCh9Route(nightChoice, qingwuAnswer) {
  if (nightChoice === 'luchen') return { route_key: 'ending1', gourd_branch: 'taken', qingwu_answer: '' };
  if (nightChoice === 'mojie') return { route_key: 'ending3', gourd_branch: 'taken', qingwu_answer: '' };
  if (nightChoice === 'ask_qingwu') {
    if (qingwuAnswer === 'hold') return { route_key: 'ending2', gourd_branch: 'taken', qingwu_answer: 'hold' };
    if (qingwuAnswer === 'let_her_ask') return { route_key: 'ending4', gourd_branch: 'returned', qingwu_answer: 'let_her_ask' };
    return { route_key: '', gourd_branch: '', qingwu_answer: '' };
  }
  return { route_key: '', gourd_branch: '', qingwu_answer: '' };
}

/** 规范化对象上的 CH09_* 字段（以 choice/answer 为唯一准绳，防 route_key 不一致或空值进入第十程）。 */
export function normalizeCh9Flags(obj) {
  const r = computeCh9Route(obj.CH09_night_choice || '', obj.CH09_qingwu_answer || '');
  obj.CH09_night_choice = obj.CH09_night_choice || '';
  obj.CH09_qingwu_answer = r.qingwu_answer;
  obj.CH09_route_key = r.route_key;
  obj.CH09_gourd_branch = r.gourd_branch;
  return obj;
}

/** 当前主线阶段（由持久化旗标推导，读档恢复天然准确）。 */
export function ch9StageNow() {
  if (chapter.CH09_dawn) return 'dawn';
  if (chapter.CH09_route_key) return 'branchDone';
  if (chapter.CH09_xie_gave_gourd) return 'night';
  if (chapter.CH09_mojie_offer_heard) return 'gourd';
  if (chapter.CH09_lu_chen_plan_heard) return chapter.CH09_xian_warning_seen ? 'mojie' : 'xian';
  if (chapter.CH09_xie_guard_seen) return 'luchen';
  if (chapter.CH09_returned_to_guan) return 'guard';
  return 'intro';
}

// ---------------------------------------------------------------------------
// 扩展夜话题库（逐字取自原剧本第四节）
// ---------------------------------------------------------------------------
const TALK_TOPICS = {
  luchen: [
    { id: 'lu_t1', label: '你真的相信旧约换来了安宁？', lines: [
      L('luchen', '五十年前那场门开潮涌，我没赶上，是后来在观里旧档里看到的。可旧约立起来以后，山下的灯确实重新亮过。'),
      L('luchen', '我不信它天经地义。可没有它，许多人活不到今天。'),
      L('xiaowu', '所以就能每五十年吃一个人？'),
      L('luchen', '不能。'),
      L('luchen', '所以我才坐在这儿，不敢说自己手里拿的是个好法子。'),
    ] },
    { id: 'lu_t2', label: '青芜若不肯，你会逼她吗？', lines: [
      L('luchen', '不会。她不肯，这条路就断。我绑不了她，山也不收被人绑去的人。'),
      L('xiaowu', '那你还来问？'),
      L('luchen', '路总得先摆出来。不然连选的余地都没有。'),
    ] },
    { id: 'lu_t3', label: '你写完名字，山会认你吗？', lines: [
      L('luchen', '不知道。名册只是提名。真要绑，得我自己站到门前，让山听见我愿意。'),
      L('xiaowu', '它要是不认呢？'),
      L('luchen', '那就守不成。所以别把我说的话，当成已经办成的事。'),
    ] },
    { id: 'lu_t4', label: '五十年后你会怎样？', lines: [
      L('luchen', '若没人自愿接替，我会被耗尽。像第一任一样。'),
      L('luchen', '从亲眼看着他散掉那天起，我就晓得这个位置是什么了。'),
    ] },
    { id: 'lu_t5', label: '如果我不选你的路，你会拦我吗？', lines: [
      L('luchen', '不拦。拦你，我就成了借仙界的手逼人。那不成守约，成绑人了。'),
      L('xiaowu', '仙界会放过我们？'),
      L('luchen', '不会。他们不会因为我放你们走，就装作没看见。'),
    ] },
    { id: 'lu_t6', label: '你怕死吗？', lines: [
      L('luchen', '怕。'),
      L('luchen', '可怕归怕，总得有人先站进去。这话我只说给你听，不是叫你记我的情。'),
    ] },
  ],
  xie: [
    { id: 'x_t1', label: '你为什么把葫芦给我？', needGourd: true, lines: [
      L('xie', '不是送你，是放你那儿存两天。怎么，怕我老头子拿不动酒壶？'),
      L('xiaowu', '万一你晚上想喝一口呢？'),
      L('xie', '在老松根下踏踏实实睡到天亮，比什么都养人。谁规定人半夜非得抱着酒壶不撒手？'),
    ] },
    { id: 'x_t2', label: '魂饥到底是怎么回事？', lines: [
      L('xie', '魂饥啊……就是心里空了一块，拿酒填不上，拿话也填不上。填不好，人就把自己熬空了。'),
      L('xiaowu', '那你喝酒能治它？'),
      L('xie', '治不好，我也不拿它当药喝。酒是好东西，喝着痛快，能垫一垫心里的空。至于拿酒当药灌自己的人，多半只是怕醒着。'),
    ] },
    { id: 'x_t3', label: '五十年前你也这样选过？', lines: [
      L('xie', '选过。那时候我也觉着，总得有人站出来拿个主意。'),
      L('xie', '后来才知道，那些被我替着拿了主意的人，也都是有名有姓、有自己打算的活人。'),
      L('xiaowu', '你后悔吗？'),
      L('xie', '后悔啊，怎么不后悔。可蹲在这儿喝闷酒，后悔也翻不回五十年前。起身，眼前还能护住一个是一个。'),
    ] },
    { id: 'x_t4', label: '你为什么一直坐在这儿？', lines: [
      L('xie', '我不进血海，是替你在外头拦着天门探下来的金线——你在底下拼命的时候，它们一直在石阶外头往里探，总得有人把它们挡回去。'),
      L('xie', '真到了要紧处，我借风递一道剑气过去，也能替你们削那些金线一下。只是离得远，削不了几剑，好歹能让它们伸不下来。'),
      L('qingwu', '今晚风大。'),
      L('xie', '风大凉快。坐一会儿，天就快亮了。'),
    ] },
  ],
  qingwu: [
    { id: 'q_t1', label: '你怕吗？', lines: [
      L('qingwu', '怕。我怕死，也怕因为我，村里人再遭一回殃。'),
      L('qingwu', '可要我亲口应下「山妃」两个字，我做不到。'),
      L('xiaowu', '没人能替你说。'),
      L('qingwu', '你也不能。可你至少会问。'),
    ] },
    { id: 'q_t2', label: '你想回不见村吗？', lines: [
      L('qingwu', '想。阿桑姨的针线筐，周伯灶边那个最暖的座儿，还有小满追在后头喊我姐姐，我都记得。'),
      L('qingwu', '可我不想顶着山妃的名头回去。'),
    ] },
    { id: 'q_t3', label: '如果村里人知道会怎么想？', lines: [
      L('qingwu', '他们嘴上大概会说，别管我们，你自己活。可心里哪能不怕呢。'),
      L('qingwu', '我也怕。所以才拿不定主意。'),
    ] },
    { id: 'q_t4', label: '你相信陆沉吗？', lines: [
      L('qingwu', '他说话难听。可他没骗过我。'),
      L('qingwu', '他明告诉我回本源就回不来，也明说了他不逼我。'),
    ] },
    { id: 'q_t5', label: '你相信魔界使者吗？', lines: [
      L('qingwu', '他说的一半是真的。另一半，他不说。'),
      L('qingwu', '不说的那一半，往往才要命。', { aside: '看向井口' }),
    ] },
    { id: 'q_t6', label: '没人问，你会自己说吗？', lines: [
      L('qingwu', '会。我又不是石头。只是以前没人问我。'),
      L('qingwu', '你真问了，我又怕我自己答不好。'),
    ] },
  ],
};

// ---------------------------------------------------------------------------
// 会话瞬态（不落存档；读档由持久化旗标重建）
// ---------------------------------------------------------------------------
let drill = false;
let activeMenu = ''; // night_choice | qingwu_answer | talk_luchen | talk_xie | talk_qingwu | ''
let duskDawnAnim = false; // 天亮段渐亮进行中
let dawnDoneDelay = 0; // 黑屏字幕结束后弹章节钩子的延迟
let mojieBriefT = 0; // 选魔界时井口黑雾短暂回应显形时间
let bellTimer = 0;
let goldCycleT = 0; // 仙界金线探入-停-退回周期计时
let enteringDone = false; // 当前地图实例已进过开场/读档恢复
const talkedTopicIds = new Set(); // 本场夜话已聊过的话题（纯内存，不写存档旗标）
let talkWho = '';
let talkCat = 0;
let talkPage = 0;

// 夜话两级分页编组：一级固定 2 个分类 + 1 个退出（≤3 按钮）；二级每页至多 2 题 + 翻页/返回（≤3 按钮）
const TALK_GROUPS = {
  luchen: [
    { label: '问旧约与山门的事', ids: ['lu_t1', 'lu_t2', 'lu_t5'] },
    { label: '问他自己的打算', ids: ['lu_t3', 'lu_t4', 'lu_t6'] },
  ],
  qingwu: [
    { label: '问她心里的怕与想', ids: ['q_t1', 'q_t6', 'q_t3'] },
    { label: '问村里和两条路', ids: ['q_t2', 'q_t4', 'q_t5'] },
  ],
  xie: [
    { label: '问他的酒与旧事', ids: ['x_t2', 'x_t3'] },
    { label: '问他为何守在这儿', ids: ['x_t1', 'x_t4'] },
  ],
};
const TALK_INTRO = {
  luchen: '夜还长，陆沉坐在石桌旁。你想问他什么？',
  xie: '谢孤鸿靠在老松根旁看着你，酒葫芦搁在膝边。',
  qingwu: '青芜坐在井沿边，抬头看你。',
};

export function getCh9Runtime() {
  return { stage: ch9StageNow(), drill, activeMenu, dawnAnim: duskDawnAnim, gourdMode: ch9Rt.gourdMode, mojieAlpha: ch9Rt.mojieAlpha, dawnK: ch9Rt.dawnK };
}

function nearPlayer(x, z, r) {
  // 用全局 world 坐标（combatStore.world 包含主角实时位置）
  return Math.hypot(worldPos().x - x, worldPos().z - z) < r;
}
function worldPos() {
  return { x: world.x, z: world.z };
}

function goalInfo(st) {
  const m = getMapId();
  switch (st) {
    case 'guard':
      return m === 'ch9-pine' ? '老松根下与谢孤鸿说话（或走近他自动触发）' : '去【山门外·老松石阶】（古井走西北石门 / 冷茶庭院走北石门）找谢孤鸿';
    case 'luchen':
      return m === 'ch9-night' ? '在石桌冷茶旁与陆沉说话' : '去【观外冷茶·抉择庭院】（走「观外冷茶庭院」石门）找石桌旁的陆沉';
    case 'xian':
      return '仙界冷钟将至——原地静听';
    case 'mojie':
      return m === 'ch9-well' ? '去南侧古井边看井口渗出的黑雾' : '回【观后古井·夜井台】（走「古井夜台」石门）看井边黑雾';
    case 'gourd':
      return m === 'ch9-pine' ? '回老松根下找谢孤鸿' : '回【山门外·老松石阶】找谢孤鸿（石阶门）';
    case 'night':
      return m === 'ch9-pine' ? '可自由与三人夜话，或在石阶夜坐空地做今夜的选择' : '夜坐抉择在【山门外·老松石阶】（石阶夜坐空地）；也可先与当地同伴夜话';
    default:
      return '';
  }
}
export function getCh9GoalText() {
  if (chapter.CH09_dawn) return '天已亮 · 在任一 ch9 图点「天亮了，前往门隙前」进入终章（按 Esc 可手动存档）';
  return goalInfo(ch9StageNow());
}

// ---------------------------------------------------------------------------
// 主线场次函数（严格原剧本文本）
// ---------------------------------------------------------------------------
function runIntro() {
  if (chapter.CH09_returned_to_guan) return;
  chapter.CH09_returned_to_guan = true;
  setHudBanner('第九程 · 抉择｜先去山门外的老松根看看守夜的人', 7);
  say([
    L('narr', '从井里爬上来，上面的风比底下还冷。'),
    L('narr', '石阶上留了一串湿脚印，一会儿就让夜风吹干了。井口没有声息，暗红的潮水留在底下，没有跟上来。'),
    L('qingwu', '方才那条旧石阶没走来城街面。它在门隙下头绕了半圈，半路并进了这口井的井壁暗阶，一路就把我们送上来了。'),
    L('xiaowu', '下去走的是通往山腹来城的主石阶，上来倒走了另一条旧井道，直接爬回了白天这口祖井。'),
    L('qingwu', '……她还在下面。'),
    L('xiaowu', '嗯。'),
    L('narr', '小武摊开手。掌心还沾着一点暗红的水痕，在裤缝上擦了擦，就什么都没有了。'),
    L('qingwu', '刚才在底下，她护了你一把。我看见了。'),
    L('xiaowu', '我看见了。'),
    L('xiaowu', '可她没认出我。'),
    L('narr', '青芜没再接话。风从山门那边吹过来，井沿的寒气淡了些。'),
  ]);
}

function ch6LuchenToneLine() {
  // CH06_lu_chen_judgment 变体：代码六程对应字段为 chapter.ch6GateAnswer（'see'/'still'/'refuse'，映射如下）
  const v = chapter.ch6GateAnswer || '';
  if (v === 'refuse') return L('luchen', '你胆子大，心却不够硬。选了，就别到门前才回头看。');
  if (v === 'see') return L('luchen', '你还在等一个不疼的办法。我也等过。');
  if (v === 'still') return L('luchen', '你敢自己扛。这一点我信。可光敢扛不够。');
  return null;
}

function runGuard() {
  if (chapter.CH09_xie_guard_seen) return;
  chapter.CH09_xie_guard_seen = true;
  setHudBanner('接下来去东侧石桌冷茶旁找陆沉', 6);
  say([
    L('narr', '山门外的老松根下坐着个人。一身旧袍，腰侧挂着酒葫芦，像是已经坐了很久。'),
    L('narr', '山门外一缕金线悄悄探进来，到石阶边停了停，又缩了回去。坐着的人连眼皮都没抬。'),
    L('xie', '晚宁呢？'),
    L('xiaowu', '在下面。还活着，只是没认出我们。'),
    L('narr', '谢孤鸿抬眼看了小武一会儿，哈哈笑了一声。笑完他拔开葫芦塞喝了一口，用袖子抹了把嘴。'),
    L('xie', '人活着就好。认不认得，先放一放，以后有的是日子慢慢认。'),
    L('qingwu', '谢前辈，你的伤……'),
    L('narr', '他摆了摆手，往老松根上一靠。'),
    L('xie', '皮外伤！这点风还吹不倒我。'),
    L('xie', '陆沉在里头等你们呢，茶都放凉了。'),
    L('xiaowu', '你一直都在这儿守着？'),
    L('xie', '躺这儿凉快。刚才有只不长眼的虫子想往观里飞，我伸腿给挡回去了。', { aside: '朝山门外努了努嘴' }),
    L('xie', '你们去忙。我再在这儿坐会儿。'),
    L('narr', '他没再提那只「虫子」，只把身子往石阶外沿挪了挪，正坐在那道金线先前探进来的地方。'),
  ]);
}

function runLuchenPlan() {
  if (chapter.CH09_lu_chen_plan_heard) return;
  chapter.CH09_lu_chen_plan_heard = true;
  const lines = [
    L('narr', '石桌上的茶早凉透了。陆沉倒了一杯推到小武手边，杯口没有半点热气。'),
    L('luchen', '坐。'),
    L('xiaowu', '你等到这会儿，不是请我们喝凉茶的。'),
    L('luchen', '不是。'),
    L('luchen', '晚宁掉进了血海。她还挂在岸边没散，可门隙撑不了多久了。'),
    L('xiaowu', '你有法子。'),
    L('luchen', '有一条。代价很大。'),
    L('luchen', '我原原本本说给你们听，不哄人。'),
  ];
  const tone = ch6LuchenToneLine();
  if (tone) lines.push(tone);
  lines.push(
    L('luchen', '第一，青芜的补山本源要归位，拿去修补山体的旧伤。'),
    L('luchen', '仙界会来引。本源还回去，山能补好；可青芜这个人，回不来了。'),
    L('qingwu', '……回不来。'),
    L('luchen', '古书里倒有一句「器归山、人归人」，说本人自愿，山不强分。可那是旧话，五十年没人试成过。仙界来引，多半连人带本源一起收走。'),
    L('xiaowu', '第二呢？'),
    L('luchen', '第二，我把自己的名字写进守门名册，亲自到门前去，请山认我替下晚姝。'),
    L('luchen', '名册上写名字只是提名，不是生来就锁死的。当年晚姝能把晚宁的名换成她的，就因为她是自己走到门前、心甘情愿站进去的。'),
    L('luchen', '我也照这条路走：自己写名，自己到门前受这一职。山认不认，得等我真站进去了才见分晓。'),
    L('luchen', '至于仙界，他们只要门隙里有个活人撑着。站进去的叫晚姝还是叫陆沉，他们不在乎。'),
    L('xiaowu', '晚姝就能出来？'),
    L('luchen', '有人接替、山认了，她就能解绑，沿井壁旧路回到地面。'),
  );
  if (chapter.ch7SistersTalked) {
    lines.push(L('narr', '小武想起门楼里那盏守了多年的灯，喉咙动了动，没插话。'));
  }
  if (chapter.CH05_pact) {
    lines.push(L('narr', '他手指捻了捻袖口。夜市里押岁那张旧契，这会儿像还在手心里发沉。'));
  }
  lines.push(
    L('luchen', '第三，等青芜补了山、我压住门隙，才能走祖井通旧碑阵的引魂旧径。'),
    L('luchen', '那条路不能闯黄泉抢人，只能接已经自己走到门隙边、还没散尽的魂。晚宁眼下就在边上。'),
    L('xiaowu', '再往后呢？'),
    L('luchen', '立约总纲里还留着一句古话：「山不自持，借人相持；山伤既合，凡约自息。」'),
    L('luchen', '意思是山的伤若养好了，不再借人相持，这约自己就散了。可五十年没人见它应过一回。我不敢拿山下几百口人的命，去赌一句古话。'),
    L('luchen', '所以眼下能走的路，只有照旧。五十年后再寻下一任守门人。'),
    L('luchen', '若到时候没人肯接，我就会像第一任那样耗尽。'),
    L('xiaowu', '再没有别的法子？'),
    L('luchen', '我没有。', { aside: '把茶杯放回桌上，杯底轻响了一声' }),
    L('luchen', '我不是来劝你挑一条不疼的路。我手里这条，也要死人。'),
    L('xiaowu', '你把自己填进去，就觉着这法子干净了？'),
    L('luchen', '不觉得。'),
    L('luchen', '我也不替她应。她不肯，这条路就断在这儿。'),
    L('qingwu', '你问过山了么？'),
    L('luchen', '还没。得等我站到门前。'),
    L('qingwu', '那你怎知它肯认你？'),
    L('luchen', '不知。'),
    L('luchen', '总得有人先站进去。'),
  );
  say(lines, () => runXianBell());
}

function runXianBell() {
  if (chapter.CH09_xian_warning_seen) return;
  chapter.CH09_xian_warning_seen = true;
  bellTimer = 1.6; // 云隙冷光一闪（视觉表现远处冷钟一声，不加音效）
  ch9Rt.bellFlash = 1;
  setHudBanner('井口那边有黑雾渗出来了——去南侧古井看看', 7);
  say([
    L('narr', '远处响了一声钟。很轻，像从云上落下来。'),
    L('narr', '山门外的风铃齐齐停了一瞬。'),
    L('xiaowu', '什么钟？'),
    L('luchen', '仙界的冷钟。白岑已经在山门外候着了——这钟一响，仙部今夜不打算只派个传话的。'),
    L('xiaowu', '等你回话？'),
    L('luchen', '等我一个答复。再拖下去，雷罚就要下来了。'),
    L('qingwu', '他们明知道你拿不出第二条路？'),
    L('luchen', '知道。'),
    L('luchen', '仙界只要本源归位、旧约照旧。我的死活，他们不在乎。'),
    L('xiaowu', '那青芜呢？'),
    L('luchen', '一样不在乎。'),
    L('narr', '夜风掠过石桌，冷茶上起了一圈细纹。'),
    L('narr', '陆沉说完站起身，走到石阶背阴的地方。'),
    L('luchen', '你们想想。天亮前，给我个准话。'),
  ]);
}

function runMojieOffer() {
  if (chapter.CH09_mojie_offer_heard) return;
  chapter.CH09_mojie_offer_heard = true;
  setHudBanner('回西北山门老松根下找谢孤鸿', 7);
  say([
    L('narr', '井口的水面暗了下来。一缕黑雾从石缝里渗出，贴着井沿慢慢立成人形。风到了井边，像被什么吞了。'),
    L('mojie', '久等了。'),
    L('xiaowu', '你是谁？', { aside: '往前半步，挡在青芜前面' }),
    L('mojie', '陆沉的话你都听过了，我省些口舌。他的法子说穿了，就是搭进青芜一条命，再搭陆沉五十年，好让旧约接着转。'),
    L('xiaowu', '你有别的法子？'),
    L('mojie', '有。不用把人送进去。'),
    L('mojie', '山底下那道通黄泉的门隙，是旧约的锁钉着的。锁一松，门隙就裂开一道水路。晚宁就在水那头，水一引，她自己就顺着水回来了。', { aside: '语气轻缓' }),
    L('xiaowu', '那旧约呢？'),
    L('mojie', '锁断了，约也就垮了。往后不用五十年再垫一个活人，你们谁也不用送。'),
    L('qingwu', '开了门，会怎样？'),
    L('mojie', '会乱一阵。'),
    L('qingwu', '会死多少人？'),
    L('mojie', '……会有人死。'),
    L('xiaowu', '多少？'),
    L('mojie', '我算不准。可五十年杀一个、下一回还不知道轮到谁，难道这就算得清了？'),
    L('mojie', '你和晚宁，也用不着再欠天都观和仙界的。'),
    L('xiaowu', '你要我做什么？'),
    L('mojie', '天亮前到门隙来。用你那招武来，朝门上的仙锁砸出一道劲。你身上有山应印记，砸得动那把锁——锁一松，剩下的我来推。'),
    L('xiaowu', '为什么非我来砸？'),
    L('mojie', '锁上缠着仙界和山里的封条，旁人的蛮力撞不动。你身上带着山应印记，又练成了那一身拳劲，这一下你来最灵。不用你拿命去押。'),
    L('qingwu', '你没说的是什么？'),
    L('narr', '黑影里静了片刻。'),
    L('mojie', '说透了，今晚这话就谈不下去了。'),
    L('mojie', '放心，不是你想的那般吓人。只是借你的劲开一道缝让你接她，门开多大没人逼你。'),
    L('mojie', '我只保她能从血海里出来。旁的事，不归我管。'),
    L('narr', '黑雾慢慢退回井口。最后一点声音从井底飘上来。'),
    L('mojie', '天亮前。我在门边等你。'),
    L('narr', '井面重新静下来。青芜看了小武一眼，声音压得很低。'),
    L('qingwu', '他的话，别全信。'),
    L('xiaowu', '我知道。'),
  ]);
}

function runGourd() {
  if (chapter.CH09_xie_gave_gourd) return;
  chapter.CH09_xie_gave_gourd = true;
  // 葫芦放到石阶上（gourdMode 由 ch9Rt 同步切为 floor，无任何「获得道具」弹窗）
  setHudBanner('夜还很长：可先与同伴夜话，也可以到山门外老松石坪的夜坐空地，做今夜的选择', 8);
  say([
    L('narr', '山门外又静了下来。谢孤鸿坐在老松根旁解腰上的酒葫芦。绳子磨得发白，他低着头，解得很慢。'),
    L('xie', '都听过了？'),
    L('xiaowu', '听过了。'),
    L('xie', '那就坐一会儿。别人替你算好的账，先别急着往自己身上揽。'),
    L('narr', '他三两下解开绳扣，把酒葫芦递到小武面前，像递一坛寻常好酒。葫芦壳磕在石沿上，轻响了一声。'),
    L('xie', '拿着。五十年的陈酿，往年总舍不得开，本想着等哪天心里真痛快透了再启封。今儿陪你开了。'),
    L('xiaowu', '那你喝什么？'),
    L('xie', '前头村里镇上，哪儿还打不着一口酒？', { aside: '拍了拍膝盖，笑道' }),
    L('xie', '这次我不劝你。路怎么走是你的事，我就在这儿坐着，天亮前一步也不挪。'),
    L('qingwu', '谢前辈，你今夜……'),
    L('xie', '我落得个清净，省得有人跟我抢酒喝！', { aside: '哈哈一笑' }),
    L('xie', '葫芦拿不拿，你自己定。只记住：这不是药，就是一口好酒。哪天真熬不住想喝，别舍不得。'),
  ], () => {
    setTimeout(() => {
      if (!story.talkId && !chapter.CH09_dawn && ch9StageNow() === 'night') {
        setHudBanner('夜还很长。想清楚后，到山门外老松石坪的青芜身旁做今夜的选择；也可以先与他们夜话。', 10);
      }
    }, 2500);
  });
}

let bossBattleToken = 0;

function clearDecisionMenu() {
  activeMenu = '';
  chapter.CH09_choice_menu_open = false;
  story.choices = null;
}

function startStanceOneMenu() {
  activeMenu = 'decision_stance1';
  chapter.CH09_choice_menu_open = true;
  say([
    L('narr', '酒葫芦搁在石阶边。小武刚要坐下，风忽然停了。'),
    L('narr', '老松的针叶一动不动。井口的黑雾贴着石缝倒卷上来，在石坪前凝成一尊玄红魔影——头生双角，背后铁刺如冕。'),
    L('mojie', '……主上？您怎么亲自过来了。'),
    L('sovereign', '你们几个商量到天亮，也没商量出个所以然。'),
    L('sovereign', '本座乃幽都之主，魔界这一局由本座主事。'),
    L('sovereign', '小娃娃，开门吧。今夜你就能接她回家，何必在这儿空耗。'),
    L('narr', '陆沉横剑半步，挡在小武侧前。'),
    L('luchen', '幽都之主……魔界这一局派来主事的，原来是他。小武，他的话不能尽信。'),
    L('narr', '门环轻轻震了一声。门后有人屈指，不紧不慢地叩了两下。若低头开门，今夜便能破锁接人，可黄泉阴潮也会一并放出，青芜与山下人都可能被乱潮卷去；若拔剑应战，打赢他，今夜这门便不再逼你。先看清代价再选。', {
      choices: [
        { id: 'ch9AcceptMojie', label: '……不打了。开门吧。' },
        { id: 'ch9FightSovereign', label: '少拿她做买卖。这门我不开！' },
      ],
    }),
  ]);
}

function startStanceTwoMenu() {
  activeMenu = 'decision_stance2';
  chapter.CH09_choice_menu_open = true;
  say([
    L('narr', '魔影退回井底黑雾，小武刚直起身——天上极远的地方，仙界冷钟连着敲了三下。'),
    L('narr', '白金色的冷光压过云海。六枚玉笏落在石坪四角，雷鼓齐鸣，一尊白玉鎏金的人形神相披霜雪披风、执长矛，从冷光里一步步走下虚空。'),
    L('avatar', '吾乃仙界雷部执律雷尊。旧约不可废——器物归位，凡人退避。'),
    L('luchen', '……雷部正神都亲自到了。仙界今夜是非带走青芜不可。'),
    L('narr', '雷光最盛的时候，山门外落下一道细细的金线，在石栏外三步停住。金光里站着白岑，衣冠齐整，手托一柄尺长的令尺。他没往雷场里迈，只立在那儿。'),
    L('baien', '小武。村界外让你走脱了一次，请山台上也没拦住你。'),
    L('baien', '今夜雷尊在此执刑，我奉仙部法旨监刑，不进雷场，也不越权。'),
    L('baien', '你若低头，今夜还能留个转圜；若不低头，待正神问完话，仙部自会再来跟你算。'),
    L('narr', '雷矛缓缓抬起，矛尖凝起冷白的电光。若按陆沉的法子办，青芜的本源多半会被抽尽、人也回不来，陆沉则入门守五十年；若拔剑应战，打赢雷尊，今夜仙界便不再执刑。先看清代价再选。', {
      choices: [
        { id: 'ch9AcceptLuchen', label: '……罢了，按陆沉说的办。' },
        { id: 'ch9FightAvatar', label: '要拿人，先问我手里的剑。' },
      ],
    }),
  ]);
}

function startFinalChoiceMenu() {
  activeMenu = 'decision_final';
  chapter.CH09_choice_menu_open = true;
  say([
    L('narr', '白玉法相碎成的光尘落进松针里，冷钟的余音也散了。石坪上只剩风、你们几个人，和脚边那只酒葫芦。'),
    L('narr', '仙魔两方都退了。青芜抬头看着小武，眼圈微红。谢孤鸿靠在老松根旁，手搭在膝上，安安静静等小武开口。把她护到身后，今夜便替她拦下归位的催促，可仙界仍认本源归位，旧约的账往后还得熬；陪她往山跟前去亲口问山，就得担着本源离体后、她能否留下全看山答不答应的风险。看清代价，再做决定。', {
      choices: [
        { id: 'ch9FinalHold', label: '我替你选一次：躲到我身后' },
        { id: 'ch9FinalLetHer', label: '跟我往山跟前去，亲口说给我听' },
      ],
    }),
  ]);
}

function startNightChoiceFlow() {
  if (chapter.CH09_night_choice || chapter.CH09_route_key) return;
  const step = ch9DecisionStep();
  if (step === 'stance_1') startStanceOneMenu();
  else if (step === 'stance_2') startStanceTwoMenu();
  else if (step === 'final_choice') startFinalChoiceMenu();
}

function startBossBattleFromMenu(index) {
  clearDecisionMenu();
  closeTalkForce();
  // Boss 战公平满状态开打（内存中回满，不写任何奖励道具）
  combat.hp = liveStats().maxHp;
  combat.mp = liveStats().maxMp;
  combat.dead = false;
  combat.deathAge = 0;
  const token = ++bossBattleToken;
  setHudBanner(
    index === 1
      ? '第一局 · 幽都之主（HP 36000）｜崩击/武来贴身可破招；战败「认命」此败后将按魔界方案入夜，也可选「再战」'
      : '第二局 · 执律雷尊（HP 48000 + 四雷钉）｜砍四雷钉破金甲；战败「认命」此败后将按陆沉方案入夜，也可选「再战」',
    9,
  );
  startCh9BossBattle(index, {
    drill,
    onResult: (outcome) => {
      if (token !== bossBattleToken) return;
      handleBossBattleResult(index, outcome);
    },
  });
}

export function handleBossBattleResultForTest(index, outcome) {
  handleBossBattleResult(index, outcome);
}

function zangmenCh9Narr() {
  return combat.owned?.zangmen
    ? [L('narr', '小武背上那柄葬门魔剑忽然低低震了一声，像是闻到了旧门的气息，被掌心山应的暖意稳稳压住。')]
    : [];
}

function handleBossBattleResult(index, outcome) {
  closeTalkForce();
  activeMenu = '';
  if (outcome === 'abort') {
    setHudBanner('已退回夜坐——你随时可以再到夜坐点面对今夜', 6);
    return;
  }
  if (outcome === 'win') {
    // 首通一次性经验：正式流程发一次并持久化标记，试玩模式与重复重打不发，绝不刷经验
    if (!drill && index === 1 && !chapter.CH09_sovereign_xp_given) {
      chapter.CH09_sovereign_xp_given = true;
      gainXp(15000);
    } else if (!drill && index === 2 && !chapter.CH09_avatar_xp_given) {
      chapter.CH09_avatar_xp_given = true;
      gainXp(20000);
    }
    if (index === 1) {
      chapter.CH09_sovereign_repelled = true;
      say([
        L('narr', '幽都之主的魔相在小武剑下裂开一道长缝，背后黑铁魔冕当啷一声碎在湿石阶上。他退了半步，抬手按住肩甲，盯着小武的剑看了片刻。'),
        L('sovereign', '……剑使得不坏。今夜这门，本座不推了。'),
        L('mojie', '主上！'),
        L('sovereign', '本座既输在你剑下，这一局今夜便不再逼你。'),
        L('sovereign', '小娃娃，哪天你在山下撞了南墙，再来幽都寻我。'),
        ...zangmenCh9Narr(),
        L('narr', '漫天魔雾裹着黑铁碎屑退回古井，转眼散尽。小武刚喘匀一口气，头顶的夜色忽然冷了十倍。'),
      ], () => startStanceTwoMenu());
    } else {
      chapter.CH09_avatar_repelled = true;
      say([
        L('narr', '雷矛脱手插进石缝，白玉神相胸前的金纹寸寸断开，霜白披风碎成漫天光尘。执律雷尊退后半空，握着空了的右手，久久没有聚起第二柄矛。'),
        L('avatar', '……正神的雷矛，折在了凡人剑下。今夜，仙界不执第二次。'),
        L('narr', '山门外，白岑托着的令尺猛地一颤。他沉默了很久，慢慢把令尺收回袖中。'),
        L('baien', '正神已言今夜不执，仙使不敢越刑。'),
        L('baien', '今夜所见，我会一字不漏报回仙部。小武，你好自为之。'),
        L('narr', '金光一敛，白岑化作一道细线退回云海深处。冷钟不再响了，风重新吹过老松针。'),
        ...(combat.owned?.zangmen ? [L('narr', '刚折了正神的雷矛，小武背上那柄葬门魔剑忽然低鸣了一声，剑身血气被金雷余威激得翻涌，他按住剑柄，掌心山应的暖意缓缓把凶气压了下去。')] : []),
        L('luchen', '仙魔两边，今夜都退了。'),
      ], () => startFinalChoiceMenu());
    }
    return;
  }
  if (outcome === 'yield') {
    if (index === 1) {
      chapter.CH09_choice_via = 'lost1';
      say([
        L('narr', '剑脱手滑在湿石阶上。幽都之主的魔影沉沉罩下来，一只冷硬的魔爪按上你的肩，逼得你朝井口方向低下头。'),
        L('qingwu', '小武——！'),
        L('narr', '你挣了一下，没挣开。井口的黑雾一点点合拢过来。过了好一会儿，你才听见自己开口。'),
      ], () => runBranchMojie());
    } else {
      chapter.CH09_choice_via = 'lost2';
      say([
        L('narr', '雷光压弯了你的膝盖。你撑剑想再站起来，玉印落下的余波却把你的手背震得发麻。'),
        L('xiaowu', '……青芜。对不起。我没能……挡住它。'),
        L('narr', '小武垂下剑尖，朝石桌旁陆沉的方向极轻地低下了头。肩背上那道雷光未散，他连再抬一次剑的力气都没有了。'),
      ], () => runBranchLuchen());
    }
  }
}

export function ch9DecisionStep() {
  if (chapter.CH09_route_key) return 'done';
  if (!chapter.CH09_xie_gave_gourd) return 'locked';
  if (chapter.CH09_sovereign_repelled && chapter.CH09_avatar_repelled) return 'final_choice';
  if (chapter.CH09_sovereign_repelled) return 'stance_2';
  return 'stance_1';
}

function runBranchLuchen() {
  chapter.CH09_night_choice = 'luchen';
  normalizeCh9Flags(chapter);
  say([
    L('xiaowu', '按你说的做。'),
    L('luchen', '好。'),
    L('narr', '陆沉只点了点头，脸上没有半点松快的神色。'),
    L('luchen', '天亮前，把青芜带到祖井前，仙界自会来人接。'),
    L('qingwu', '……你没问我。'),
    L('narr', '小武没回头。他的手垂在身侧，攥了一下，又松开。'),
    L('luchen', '这一步算我领的。往后祖师爷要问罪，先问我。'),
    L('narr', '青芜没再说话。她低着头看自己的手，手指慢慢蜷了起来。'),
  ], runGourdOutcome);
}

function runBranchMojie() {
  chapter.CH09_night_choice = 'mojie';
  normalizeCh9Flags(chapter);
  mojieBriefT = 11; // 井口黑雾随回应短暂浮起
  say([
    L('xiaowu', '我答应你。'),
    L('narr', '井口的黑雾低低翻涌了一下，是使者的声音。'),
    L('mojie', '好。天亮前到门隙来，照井边说的法子，用山应印记和武来劲气砸松仙锁。'),
    L('mojie', '还是那句话——门开多大没人逼你，你自己拿稳分寸。'),
    L('narr', '小武垂眼看着井面，没有立刻作声。'),
    L('luchen', '小武。你知道你在应什么吗？', { aside: '门楼方向' }),
    L('xiaowu', '不知道。'),
    L('xiaowu', '可我不想再看着别人替我死。'),
    L('mojie', '那就别惊动天都观。悄悄来，悄悄开门。'),
    L('narr', '黑雾退进井里，水面很快静了。青芜站在几步外看着小武，嘴唇动了动，到底什么也没问。'),
  ], runGourdOutcome);
}

function runAskQingwu(fixedAnswer = '', preLines = null) {
  chapter.CH09_choice_via = chapter.CH09_choice_via || 'chosen';
  chapter.CH09_night_choice = 'ask_qingwu';
  normalizeCh9Flags(chapter); // route_key 此时保持 ''，等子选择决定
  const lead = preLines || [
    L('xiaowu', '青芜。'),
    L('qingwu', '嗯。'),
    L('xiaowu', '我想问你一句。'),
    L('xiaowu', '你自己到底想要什么？'),
  ];
  say([
    ...lead,
    L('narr', '青芜没有马上回答。她望着石坪外沉沉的夜色，看了很久。'),
    L('qingwu', '我要是不归位，村里的人会怎样？'),
    L('xiaowu', '不知道。可能会更坏。'),
    L('narr', '青芜轻轻点了点头，像是早料到他会这么答。'),
    L('qingwu', '陆沉说，我回本源，晚宁就能回来；魔界说，开了门，晚宁也能回来。他们说的，都是别人会怎样。'),
    fixedAnswer === 'let_her_ask' ? L('qingwu', '方才你问我想要什么……以前没人这么问过。') : L('qingwu', '没人问过我。'),
    fixedAnswer === 'let_her_ask' ? L('xiaowu', '那这句就再认真问你一回：抛开他们，你自己想过什么样的日子？') : L('xiaowu', '那我现在问：抛开他们，你自己想过什么样的日子？'),
    L('narr', '青芜抬起头看他，眼圈红了一圈。'),
    L('qingwu', '我不想被人当一件器物抹掉。我想作为青芜活着。'),
    L('qingwu', '可我也不想因为我，连他们那点安稳都保不住。我要是说自己想活，是不是就成了只顾自己？'),
    L('xiaowu', '我不知道。这笔账我算不来。'),
    L('qingwu', '我没让你替我算。'),
    L('qingwu', '我只问你一句。到了那一天，你会拦我吗？'),
  ], () => {
    if (fixedAnswer === 'hold') { runAnswerHold(); return; }
    if (fixedAnswer === 'let_her_ask') { runAnswerLetHerAsk(); return; }
    activeMenu = 'qingwu_answer';
    say([
      L('narr', '她没有移开目光。', {
        choices: [
          { id: 'hold', label: '我会拦。你不用拿自己去换任何人。' },
          { id: 'let_her_ask', label: '我不拦，但得是你自己走进去。' },
        ],
      }),
    ]);
  });
}

function runAnswerHold() {
  chapter.CH09_qingwu_answer = 'hold';
  normalizeCh9Flags(chapter);
  say([
    L('xiaowu', '我会拦。你不用拿自己去换任何人。'),
    L('narr', '青芜看着他没说话，搭在膝上的手慢慢收了回来。'),
    L('qingwu', '你拦不住我。'),
    L('narr', '她声音很轻。'),
    L('qingwu', '可这句话我记下了。不是谁送我回去，是我自己不回去。'),
    L('narr', '她转过头望向石坪外的夜色，眼眶红着。'),
    L('xiaowu', '青芜……'),
    L('qingwu', '别说了，天还没亮。'),
  ], runGourdOutcome);
}

function runAnswerLetHerAsk() {
  chapter.CH09_qingwu_answer = 'let_her_ask';
  normalizeCh9Flags(chapter);
  say([
    L('xiaowu', '我不拦。但到时候，得是你自己走进去的。不是被谁推的。'),
    L('narr', '青芜望向山腹深处，看了很久。'),
    L('qingwu', '那到时候我自己去问山。不用谁替我说。'),
    L('xiaowu', '嗯。'),
    L('qingwu', '我想把本源还给山，可我还想作为青芜活着。这一次，是我自己要这么选的。'),
    L('qingwu', '我还没想好该怎么问。'),
    L('xiaowu', '那就到跟前再想。'),
    L('narr', '她没再言语，捏着衣角的手慢慢松开了。'),
  ], runGourdOutcome);
}

let gourdOutcomeRan = false;

function runGourdOutcome() {
  normalizeCh9Flags(chapter);
  if (gourdOutcomeRan && !chapter.CH09_dawn) {
    return;
  }
  gourdOutcomeRan = true;
  if (chapter.CH09_route_key === 'ending4') {
    say([
      L('narr', '小武弯腰拿起葫芦，走到谢孤鸿面前，双手递还给他。'),
      L('xiaowu', '谢前辈，这壶酒还是留着你自己开。我选我的路，用不着借你的老酒壮胆。'),
      L('xie', '想定了？'),
      L('xiaowu', '嗯。你留着。下回路过古松下，我还想蹭你一口陈酿。'),
      L('narr', '谢孤鸿愣了半拍，仰头大笑一声，接过葫芦当场拔开塞子灌了一大口。'),
      L('xie', '哈哈——好！这话中听！好酒就该配痛快日子喝！'),
      L('narr', '他把葫芦往腰上一挂，自在地靠回老松根，抬腿冲小武晃了晃下巴。'),
    ], runDawn);
    return;
  }
  say([
    L('narr', '小武弯下腰把酒葫芦拿起来。葫芦拿在手里比看着沉。他没有拔塞子。'),
    L('narr', '谢孤鸿看他拿稳了，笑着点点头。'),
    L('xie', '收好喽。真熬不住的时候喝一口，别学我存上五十年，存到最后连喝它的兴致都没了。'),
    L('xiaowu', '你真舍得？'),
    L('xie', '给出去的东西哪有往回要的。今晚我睡我的觉，明早起来再给自己打一壶新的。'),
    L('narr', '他说完往老松根上一靠，抱起胳膊闭了眼。后半夜他真就这么靠着睡过去了，呼吸很匀，手搭在膝上，再没碰过酒。'),
  ], runDawn);
}

function runDawn() {
  normalizeCh9Flags(chapter);
  duskDawnAnim = true; // 天色在数秒内渐变为冷灰白
  setHudBanner('天边正在发白……', 6);
  say([
    L('narr', '天边慢慢泛白，看不见日头，只透出一线冷灰。观里的钟响了一声，老松针上落满灰白的天光。'),
    L('luchen', '天亮了。', { aside: '松阶阴影里' }),
    L('narr', '小武没说话，只朝山腹深处望了一眼。很远的地方，像有潮声。'),
    L('qingwu', '到时辰了。'),
    L('xiaowu', '嗯。'),
    L('narr', '他收回目光。夜风吹了一宿的石阶泛着冷白。这一夜熬过去了，门隙前头还在等他们。'),
  ], () => {
    duskDawnAnim = false;
    ch9Rt.dawnK = 1; // 黎明天光定格为冷灰白（不刺眼）
    chapter.CH09_dawn = true;
    chapter.CH09_end_cliffhanger = true;
    activeMenu = '';
    // 不播“第九程完”黑屏字幕动效；天光定格后直接给出下一步指引；绝不写 CH10_* 或提前结局
    dawnDoneDelay = 0.4;
    saveManualHint();
  });
}

function saveManualHint() {
  // 无专用自动存档槽，绝不覆盖玩家手动存档；提示玩家当前状态已随 chapter 完整入档
  combat.toast = '天亮了 · 点「前往门隙前」可入终章。当前进度尚未写入存档位，按 Esc 可手动存档';
  combat.toastAge = 8;
}

// ---------------------------------------------------------------------------
// 可选夜话菜单
// ---------------------------------------------------------------------------
function talkGroupList(who) {
  const all = TALK_TOPICS[who] || [];
  const visibleIds = new Set(all.filter((t) => !t.needGourd || chapter.CH09_xie_gave_gourd).map((t) => t.id));
  const out = [];
  (TALK_GROUPS[who] || []).forEach((g, gi) => {
    const topics = g.ids.map((id) => all.find((t) => t.id === id)).filter((t) => t && visibleIds.has(t.id));
    if (topics.length) out.push({ gi, label: g.label, topics });
  });
  return out;
}

function openTalkMenu(who) {
  if (!TALK_TOPICS[who]) return;
  activeMenu = `talk_${who}`;
  talkWho = who;
  talkCat = 0;
  talkPage = 0;
  if (who === 'luchen') chapter.CH09_optional_talk_luchen = true;
  if (who === 'xie') chapter.CH09_optional_talk_xie = true;
  if (who === 'qingwu') chapter.CH09_optional_talk_qingwu = true;
  const groups = talkGroupList(who).slice(0, 2);
  const choices = groups.map((g) => ({ id: `talk_cat_${g.gi}`, label: g.label }));
  choices.push({ id: 'talk_close', label: '先聊到这儿吧。' });
  say([L('narr', TALK_INTRO[who] || '夜还长。你想问什么？', { choices })]);
}

function openTalkCategoryPage(who, gi, page = 0) {
  const group = talkGroupList(who).find((g) => g.gi === gi);
  if (!group) { openTalkMenu(who); return; }
  activeMenu = `talk_sub_${who}`;
  talkWho = who;
  talkCat = gi;
  const pages = Math.max(1, Math.ceil(group.topics.length / 2));
  const curPage = Math.max(0, Math.min(pages - 1, page));
  talkPage = curPage;
  const slice = group.topics.slice(curPage * 2, curPage * 2 + 2);
  const choices = slice.map((t) => ({ id: t.id, label: talkedTopicIds.has(t.id) ? `${t.label}（聊过）` : t.label }));
  if (pages > 1 && curPage < pages - 1) {
    choices.push({ id: 'talk_next_page', label: '换一批话题 ›' });
  } else {
    choices.push({ id: 'talk_back', label: '换个话题 · 回上面 ›' });
  }
  const promptText = pages > 1
    ? `${group.label}（第 ${curPage + 1}/${pages} 页）。这一批想先听哪一件？`
    : `${group.label}。想先听哪一件？`;
  say([L('narr', promptText, { choices })]);
}

function handleCh9Choice(id) {
  // 只拦截当前 ch9 菜单声明过的选项 ID，其他章节选项一律放行（返回 false）
  if (!activeMenu) return false;
  if (activeMenu === 'night_choice') {
    if (id !== 'luchen' && id !== 'mojie' && id !== 'ask_qingwu') return false;
    activeMenu = '';
    chapter.CH09_choice_menu_open = false;
    story.choices = null;
    if (id === 'luchen') runBranchLuchen();
    else if (id === 'mojie') runBranchMojie();
    else runAskQingwu();
    return true;
  }
  if (activeMenu === 'decision_stance1') {
    if (id !== 'ch9AcceptMojie' && id !== 'ch9FightSovereign') return false;
    clearDecisionMenu();
    story.choices = null;
    if (id === 'ch9AcceptMojie') {
      chapter.CH09_choice_via = 'chosen';
      runBranchMojie();
    } else {
      startBossBattleFromMenu(1);
    }
    return true;
  }
  if (activeMenu === 'decision_stance2') {
    if (id !== 'ch9AcceptLuchen' && id !== 'ch9FightAvatar') return false;
    clearDecisionMenu();
    story.choices = null;
    if (id === 'ch9AcceptLuchen') {
      chapter.CH09_choice_via = 'chosen';
      runBranchLuchen();
    } else {
      startBossBattleFromMenu(2);
    }
    return true;
  }
  if (activeMenu === 'decision_final') {
    if (id !== 'ch9FinalHold' && id !== 'ch9FinalLetHer') return false;
    clearDecisionMenu();
    story.choices = null;
    chapter.CH09_choice_via = 'chosen';
    chapter.CH09_night_choice = 'ask_qingwu';
    if (id === 'ch9FinalHold') {
      // 次美好·深情守护：先亲口说出选项原句，再保留原 runAnswerHold 全部经典回应与旗标
      chapter.CH09_qingwu_answer = 'hold';
      normalizeCh9Flags(chapter);
      say([
        L('narr', '小武一步跨上前，把青芜挡在自己身后，回头冲她咧嘴一笑，说出来的话却没留半点商量。'),
        L('xiaowu', '青芜，什么本源、什么旧约，我不跟你算账。今天我把话撂在这儿——不许去。'),
        L('xiaowu', '我替你选一次。你只管好好活着，剩下的骂名和雷，全算我的。'),
        L('xiaowu', '青芜，躲到我身后，这一次换我来护着你。'),
        L('xiaowu', '我会拦。你不用拿自己去换任何人。'),
        L('narr', '青芜看着他的背影，慢慢把攥紧的手松开一点。'),
        L('qingwu', '你拦不住我。'),
        L('narr', '她的声音轻下来，不像在犟。'),
        L('qingwu', '可这句话我记下了。不是谁送我回去，是我自己不肯回去。'),
        L('narr', '她转过头望向老松石坪外的夜色，眼圈红着，没让眼泪掉下来。'),
        L('xiaowu', '青芜……'),
        L('qingwu', '别说了。天还没亮。'),
      ], runGourdOutcome);
    } else {
      // 更美好·天亮与她的日子：先亲口说出选项原句，自然引出青芜说出「没人问我」与两层愿望
      runAskQingwu('let_her_ask', [
        L('narr', '小武没有把她往身后拽，而是站到她身侧，牵起她发凉的手，陪她一起望向石坪外将亮的天色。魔雾和雷尘都散了，只剩天边一线将亮未亮的灰白。'),
        L('xiaowu', '青芜，把腰挺直了，跟我往山跟前去。他们有他们的规矩，你有你的嘴——今天你想说什么就说什么，说错了也不怕。'),
        L('xiaowu', '青芜，天快亮了——往后你想要什么样的日子，亲口说给我听，我想听。'),
        L('qingwu', '万一我说的话，连你也护不住呢？'),
        L('xiaowu', '护不住，我就替你接着。你要把话亲口说出去，剩下的天塌地陷——我站你前头。'),
      ]);
    }
    return true;
  }
  if (activeMenu === 'qingwu_answer') {
    if (id !== 'hold' && id !== 'let_her_ask') return false;
    activeMenu = '';
    chapter.CH09_choice_menu_open = false;
    story.choices = null;
    if (id === 'hold') runAnswerHold();
    else runAnswerLetHerAsk();
    return true;
  }
  if (activeMenu.startsWith('talk_')) {
    const who = talkWho || activeMenu.slice(5).replace(/^sub_/, '');
    if (id === 'talk_close') {
      activeMenu = '';
      talkWho = '';
      story.choices = null;
      closeTalkForce();
      return true;
    }
    if (id === 'talk_back') {
      story.choices = null;
      openTalkMenu(who);
      return true;
    }
    if (id === 'talk_next_page') {
      story.choices = null;
      openTalkCategoryPage(who, talkCat, talkPage + 1);
      return true;
    }
    if (id.startsWith('talk_cat_')) {
      const gi = Number(id.slice('talk_cat_'.length));
      if (!Number.isInteger(gi) || !talkGroupList(who).some((g) => g.gi === gi)) return false;
      story.choices = null;
      openTalkCategoryPage(who, gi, 0);
      return true;
    }
    const group = talkGroupList(who).find((g) => g.gi === talkCat);
    const inCurrentPage = Boolean(group && group.topics.slice(talkPage * 2, talkPage * 2 + 2).some((t) => t.id === id));
    const topic = (TALK_TOPICS[who] || []).find((t) => t.id === id);
    if (!topic || !inCurrentPage) return false;
    talkedTopicIds.add(topic.id);
    activeMenu = `talk_busy_${who}`;
    story.choices = null;
    say(topic.lines, () => {
      // 话题聊完回到当前二级页：已聊题目标注「聊过」，可继续翻页或点「回上面」回一级菜单关闭
      if (!chapter.CH09_dawn && ch9StageNow() === 'night') openTalkCategoryPage(who, talkCat, talkPage);
    });
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// 交互热点（软门禁 + 自由夜话 + drill 专用快捷测分支）
// ---------------------------------------------------------------------------
const CH9_MAP_SET = new Set(['ch9-well', 'ch9-night', 'ch9-pine']);

// 6 个双向门牌热点 → 目标图与对应 land 落点键（与 links.js 严格一致）
const CH9_GATE_TELEPORTS = {
  ch9ToNightFromWell: { to: 'ch9-night', place: 'fromWell' },
  ch9ToPineFromWell: { to: 'ch9-pine', place: 'fromWell' },
  ch9ToWellFromNight: { to: 'ch9-well', place: 'fromNight' },
  ch9ToPineFromNight: { to: 'ch9-pine', place: 'fromNight' },
  ch9ToWellFromPine: { to: 'ch9-well', place: 'fromPine' },
  ch9ToNightFromPine: { to: 'ch9-night', place: 'fromPine' },
};

export function ch9Spots() {
  const mid = getMapId();
  if (!CH9_MAP_SET.has(mid) || story.talkId || isCh9BossFightActiveFlag()) return [];
  const st = ch9StageNow();
  const list = [];

  // 本图三角互通门牌热点（走近有提示可点，踩进门洞触发盒也会自动切图）
  for (const g of LINKS[mid]?.leave || []) {
    list.push({ id: g.hotspot.id, label: g.hotspot.label, x: g.x, z: g.z, reach: 4.8, priority: 0 });
  }

  // 青芜跟随玩家在同图
  const q = QINGWU_BY_MAP[mid] || QINGWU_BY_MAP['ch9-pine'];
  if (!chapter.CH09_dawn) {
    list.push({ id: 'ch9TalkQingwu', label: st === 'night' ? '与青芜夜话' : '青芜', x: q.x - 1.1, z: q.z - 1.1, reach: 4.2, priority: 1 });
  } else {
    list.push({ id: 'ch9DawnQingwu', label: '青芜（天亮后）', x: q.x - 1.1, z: q.z - 1.1, reach: 4.2, priority: 1 });
  }

  if (mid === 'ch9-well') {
    if (st === 'mojie') {
      list.push({ id: 'ch9MainMojie', label: '井边石影里的黑雾人', x: MOJIE_POS.x - 2.0, z: MOJIE_POS.z + 1.2, reach: 5.5, priority: 3 });
    }
    list.push({ id: 'ch9WellLook', label: '看祖井水面', x: WELL.x, z: WELL.z + 2.2, reach: 3.6, priority: 0 });
    list.push({ id: 'ch9WellMainStairLook', label: '看通来城的主井壁石阶门', x: -16.3, z: -11.0, reach: 5.5, priority: 0 });
    list.push({ id: 'ch9WellBloodStepsLook', label: '看爬上来时的井壁暗阶', x: -4.2, z: 0.2, reach: 4.5, priority: 0 });
  } else if (mid === 'ch9-night') {
    if (st === 'luchen') {
      list.push({ id: 'ch9MainLuchen', label: '陆沉（石桌冷茶）', x: LU_PLAN_POS.x - 1.5, z: LU_PLAN_POS.z + 0.4, reach: 5.2, priority: 3 });
    } else if (chapter.CH09_lu_chen_plan_heard && !chapter.CH09_xian_warning_seen) {
      list.push({ id: 'ch9MainLuchen', label: '陆沉（接着说）', x: LU_PLAN_POS.x - 1.5, z: LU_PLAN_POS.z + 0.4, reach: 5.0, priority: 3 });
    } else if (ch9Rt.luchenMap === 'ch9-night' && chapter.CH09_lu_chen_plan_heard) {
      list.push({ id: 'ch9TalkLuchen', label: '与陆沉夜话', x: LU_PLAN_POS.x - 1.5, z: LU_PLAN_POS.z + 0.4, reach: 4.2, priority: 1 });
    } else if (!chapter.CH09_xie_guard_seen) {
      list.push({ id: 'ch9LuEarly', label: '陆沉', x: LU_PLAN_POS.x - 1.5, z: LU_PLAN_POS.z + 0.4, reach: 4.0, priority: 0 });
    }
    list.push({ id: 'ch9TeaLook', label: '看石桌上的冷茶', x: 10.0, z: 3.5, reach: 3.6, priority: 0 });
  } else if (mid === 'ch9-pine') {
    const xieSpotX = XIE_POS.x + 2.2, xieSpotZ = XIE_POS.z + 1.8;
    if (st === 'guard') {
      list.push({ id: 'ch9MainXie', label: '与老松下的谢孤鸿说话', x: xieSpotX, z: xieSpotZ, reach: 5.0, priority: 3 });
    } else if (st === 'gourd') {
      list.push({ id: 'ch9MainGourd', label: '谢孤鸿（解下葫芦）', x: xieSpotX, z: xieSpotZ, reach: 5.2, priority: 3 });
    } else if (!chapter.CH09_dawn) {
      list.push({ id: 'ch9TalkXie', label: st === 'night' ? '与谢孤鸿夜话' : '谢孤鸿（老松根下）', x: xieSpotX, z: xieSpotZ, reach: 4.5, priority: 1 });
      if (ch9Rt.luchenMap === 'ch9-pine' && chapter.CH09_xian_warning_seen) {
        list.push({ id: 'ch9TalkLuchen', label: '与陆沉说话（石阶暗处）', x: LU_PINE_POS.x + 1.2, z: LU_PINE_POS.z + 0.8, reach: 4.5, priority: 1 });
      }
    } else {
      list.push({ id: 'ch9DawnXie', label: '谢孤鸿（天亮后）', x: xieSpotX, z: xieSpotZ, reach: 4.5, priority: 1 });
      list.push({ id: 'ch9DawnLuchen', label: '陆沉（天亮后）', x: LU_PINE_POS.x + 1.2, z: LU_PINE_POS.z + 0.8, reach: 4.5, priority: 1 });
    }

    if (st === 'night') {
      const step = ch9DecisionStep();
      const label = step === 'stance_1' ? '面对这一夜 · 夜坐抉择（有变局！）'
        : step === 'stance_2' ? '夜坐抉择 · 继续面对仙界冷钟' : '夜坐抉择 · 做你自己的最后决定';
      list.push({ id: 'ch9NightChoice', label, x: NIGHT_SPOT.x, z: NIGHT_SPOT.z, reach: 6.5, priority: 2 });
    }
    if (st === 'branchDone') {
      list.push({ id: 'ch9DawnContinue', label: '迎来天亮（完成本程）', x: NIGHT_SPOT.x, z: NIGHT_SPOT.z, reach: 8.0, priority: 3 });
    }
  }

  if (chapter.CH09_dawn && CH9_MAP_SET.has(mid)) {
    list.push({ id: 'ch9EnterCh10', label: '天亮了，前往门隙前', x: world.x, z: world.z + 1.5, reach: 12, priority: 8 });
  }

  // drill 专用快捷项
  if (drill && st !== 'night' && st !== 'dawn' && st !== 'branchDone') {
    list.push({ id: 'ch9DrillSkipNight', label: '【试玩】快进听完三方方案，直接到夜坐抉择', x: world.x + 1.0, z: world.z, reach: 9.0, priority: 4 });
  }
  if (drill && st === 'night') {
    list.push({ id: 'ch9DrillOpenStance1', label: '【试玩】直接测表态①（选魔界或开打幽都之主）', x: world.x - 1.5, z: world.z + 1.0, reach: 14, priority: 4 });
    list.push({ id: 'ch9DrillOpenStance2', label: '【试玩】直接测表态②（选陆沉或开打执律雷尊）', x: world.x - 1.5, z: world.z - 1.0, reach: 14, priority: 4 });
    list.push({ id: 'ch9DrillOpenFinal', label: '【试玩】直接测最后二选一（结局二/四新台词）', x: world.x + 1.5, z: world.z - 1.0, reach: 14, priority: 4 });
  }
  if (drill && (chapter.CH09_night_choice || chapter.CH09_dawn)) {
    list.push({ id: 'ch9DrillResetChoice', label: '【试玩】回到抉择前，重选另一条路线', x: world.x + 1.0, z: world.z, reach: 9.0, priority: 4 });
  }
  return list;
}

function resetDecisionProgressFlags() {
  bossBattleToken += 1;
  resetCh9BossBridge();
  chapter.CH09_sovereign_repelled = false;
  chapter.CH09_avatar_repelled = false;
  chapter.CH09_choice_via = '';
}

function runDrillSkipToNight() {
  resetDecisionProgressFlags();
  chapter.CH09_returned_to_guan = true;
  chapter.CH09_xie_guard_seen = true;
  chapter.CH09_lu_chen_plan_heard = true;
  chapter.CH09_xian_warning_seen = true;
  chapter.CH09_mojie_offer_heard = true;
  chapter.CH09_xie_gave_gourd = true;
  chapter.CH09_night_choice = '';
  normalizeCh9Flags(chapter);
  chapter.CH09_dawn = false;
  chapter.CH09_end_cliffhanger = false;
  gourdOutcomeRan = false;
  duskDawnAnim = false;
  ch9Rt.dawnK = 0;
  activeMenu = '';
  closeTalkForce();
  ch9Rt.luchenX = LU_PINE_POS.x;
  ch9Rt.luchenZ = LU_PINE_POS.z;
  setHudBanner('【试玩】已到夜坐抉择前：可点青芜身旁热点自由选择四条分支', 8);
  setToast('试玩快进完成：已到夜坐抉择', 3.5);
}

function runDrillResetChoice() {
  resetDecisionProgressFlags();
  chapter.CH09_night_choice = '';
  chapter.CH09_qingwu_answer = '';
  chapter.CH09_route_key = '';
  chapter.CH09_gourd_branch = '';
  chapter.CH09_choice_menu_open = false;
  chapter.CH09_dawn = false;
  chapter.CH09_end_cliffhanger = false;
  gourdOutcomeRan = false;
  duskDawnAnim = false;
  dawnDoneDelay = 0;
  ch9Rt.dawnK = 0;
  activeMenu = '';
  closeTalkForce();
  setHudBanner('【试玩】已回到抉择前，可再测另一条路线', 6);
}

function runWellLook() {
  if (!chapter.CH09_lu_chen_plan_heard) {
    say([L('narr', '井口的水面很黑，映不出人；只有一点冷光碎在上面。井里有很远的潮声，闷着，像下面还有一片海。')]);
  } else if (!chapter.CH09_xie_guard_seen) {
    say([L('narr', '井口很安静。你还是先去山门外看看那个守了一夜的人吧。')]);
  } else if (!chapter.CH09_xian_warning_seen) {
    say([L('narr', '井沿青苔湿冷，手按上去有一层水。现在井口还没有别的动静——先听完石桌旁陆沉的话。')]);
  } else {
    say([L('narr', '井里的水很黑，风吹过时只碎开一点冷光。黑雾已经退回了石缝里。')]);
  }
}

export function interactCh9(id) {
  if (CH9_GATE_TELEPORTS[id]) {
    const t = CH9_GATE_TELEPORTS[id];
    closeTalkForce();
    activeMenu = '';
    chapter.where = t.to;
    enterMap(t.to, { place: t.place });
    return true;
  }
  if (id === 'ch9EnterFromWell' || id === 'enterFromWell') {
    closeTalkForce();
    chapter.where = 'ch9-well';
    enterMap('ch9-well', { place: 'fromWell' });
    return true;
  }
  // 旧存档兼容：已进第九程但人存在 ch6 图时，允许一键回到第九程对应图（绝不进入 ch6 剧情）
  if (id === 'ch9ReturnFromLegacyCh6') {
    closeTalkForce();
    activeMenu = '';
    const target = (chapter.CH09_xie_gave_gourd || chapter.CH09_dawn || chapter.CH09_mojie_offer_heard) ? 'ch9-pine' : 'ch9-well';
    chapter.where = target;
    enterMap(target, { place: target === 'ch9-pine' ? 'fromWell' : 'fromWell' });
    return true;
  }

  if (!CH9_MAP_SET.has(getMapId()) || story.talkId) return false;

  if (id === 'ch9DrillSkipNight' && drill) { runDrillSkipToNight(); return true; }
  if (id === 'ch9DrillResetChoice' && drill) { runDrillResetChoice(); return true; }
  if (id === 'ch9DrillOpenStance1' && drill && ch9StageNow() === 'night') {
    closeTalkForce(); chapter.CH09_sovereign_repelled = false; chapter.CH09_avatar_repelled = false;
    if (getMapId() !== 'ch9-pine') { chapter.where = 'ch9-pine'; enterMap('ch9-pine', { place: 'fromWell' }).then(() => startStanceOneMenu()); }
    else startStanceOneMenu();
    return true;
  }
  if (id === 'ch9DrillOpenStance2' && drill && ch9StageNow() === 'night') {
    closeTalkForce(); chapter.CH09_sovereign_repelled = true; chapter.CH09_avatar_repelled = false;
    if (getMapId() !== 'ch9-pine') { chapter.where = 'ch9-pine'; enterMap('ch9-pine', { place: 'fromWell' }).then(() => startStanceTwoMenu()); }
    else startStanceTwoMenu();
    return true;
  }
  if (id === 'ch9DrillOpenFinal' && drill && ch9StageNow() === 'night') {
    closeTalkForce(); chapter.CH09_sovereign_repelled = true; chapter.CH09_avatar_repelled = true;
    if (getMapId() !== 'ch9-pine') { chapter.where = 'ch9-pine'; enterMap('ch9-pine', { place: 'fromWell' }).then(() => startFinalChoiceMenu()); }
    else startFinalChoiceMenu();
    return true;
  }

  const mid = getMapId();
  switch (id) {
    case 'ch9MainXie':
      if (mid !== 'ch9-pine') return false;
      if (!chapter.CH09_returned_to_guan) { runIntro(); return true; }
      runGuard();
      return true;
    case 'ch9MainLuchen':
      if (mid !== 'ch9-night') return false;
      if (!chapter.CH09_xie_guard_seen) {
        say([L('narr', '石桌上的茶已经凉了。先去「山门外·老松石阶」看看那个守夜的人吧。')]);
        return true;
      }
      if (chapter.CH09_lu_chen_plan_heard && !chapter.CH09_xian_warning_seen) { runXianBell(); return true; }
      runLuchenPlan();
      return true;
    case 'ch9MainMojie':
      if (mid !== 'ch9-well') return false;
      if (!chapter.CH09_xian_warning_seen) { runWellLook(); return true; }
      runMojieOffer();
      return true;
    case 'ch9MainGourd':
      if (mid !== 'ch9-pine') return false;
      if (!chapter.CH09_mojie_offer_heard) {
        say([L('xie', '先别急着问我。把该听的话听完了，再过来坐。')]);
        return true;
      }
      runGourd();
      return true;
    case 'ch9NightChoice':
      if (mid === 'ch9-pine' && chapter.CH09_xie_gave_gourd && !chapter.CH09_night_choice) startNightChoiceFlow();
      return true;
    case 'ch9EnterCh10':
      if (chapter.CH09_dawn) {
        closeTalkForce();
        activeMenu = '';
        chapter.where = 'ch10-gate';
        enterMap('ch10-gate', { place: 'opening' });
      }
      return true;
    case 'ch9DawnContinue':
      if (chapter.CH09_route_key && !chapter.CH09_dawn) runDawn();
      return true;
    case 'ch9TalkLuchen':
      if (ch9Rt.luchenMap === mid) openTalkMenu('luchen');
      return true;
    case 'ch9TalkXie':
      if (mid === 'ch9-pine') openTalkMenu('xie');
      return true;
    case 'ch9TalkQingwu':
      if (ch9StageNow() === 'night') openTalkMenu('qingwu');
      else if (ch9StageNow() === 'branchDone') say([L('qingwu', '大家的说法都听完了，路也定了。我跟你一起去，到了门前，该我自己说的话，我亲口说。', { aside: '抬头看你，目光静下来' })]);
      return true;
    case 'ch9LuEarly':
      say([L('luchen', '先去山门外老松石阶看看。老松底下有人替你们守了一夜。')]);
      return true;
    case 'ch9WellLook': runWellLook(); return true;
    case 'ch9WellMainStairLook':
      say([
        L('narr', '西侧石门套里就是下去时的主石阶，第三级踏面上刻着「门内不问来处」。那一头往山腹里去，通的是来城。今夜石门紧闭，横木封着。'),
        L('qingwu', '我们从血海爬回来的旧阶，在半坡就并到井壁另一条暗阶去了……没走这扇门，也没再回来城街。'),
      ]);
      return true;
    case 'ch9WellBloodStepsLook':
      say([
        L('narr', '井台西南角的窄暗阶贴着井壁往深处旋，前三级湿石上留着暗红的水痕——你们刚才就是从这条并回井壁的暗阶爬上来的。'),
        L('narr', '出口的井沿、压顶石圈，跟白天下去前摸过的那一圈一模一样。这是同一口祖井。'),
      ]);
      return true;
    case 'ch9TeaLook':
      say([L('narr', '粗陶茶壶摆在石桌上，茶倒进杯里，没有热气，水面平得连一圈细纹都没有。')]);
      return true;
    case 'ch9DawnLuchen':
      say([L('luchen', chapter.CH09_route_key === 'ending1' ? '天亮后，祖井前见。路是你点的头，我不催你。' : '天亮了。你自己选的路，就走到门前去走完它。')]);
      return true;
    case 'ch9DawnXie':
      if (chapter.CH09_gourd_branch === 'returned') say([L('xie', '葫芦我还挂着呢。风小点的时候，该去古松下喝一口了。')]);
      else say([L('narr', '谢孤鸿靠在老松根旁，朝你轻轻摆了摆手，示意你先去。')]);
      return true;
    case 'ch9DawnQingwu':
      say([L('qingwu', chapter.CH09_route_key === 'ending4' ? '到了门前，我自己把那句话问出来。' : '走吧。到门隙前，还有最后一段路。')]);
      return true;
    default:
      return false;
  }
}

// ---------------------------------------------------------------------------
// 生命周期与每帧推进
// ---------------------------------------------------------------------------
export function enterCh9Scene(opts = {}) {
  const mid = getMapId();
  if (CH9_MAP_SET.has(mid)) {
    chapter.where = mid;
    ch9Rt.activeMap = mid;
  }
  drill = Boolean(opts.drill);
  activeMenu = '';
  setCustomChoose(handleCh9Choice);
  if (enteringDone) return;
  enteringDone = true;
  const st = ch9StageNow();
  if (st === 'intro') {
    introDelay = 0.8;
  } else if (st === 'dawn') {
    ch9Rt.dawnK = 1;
    duskDawnAnim = false;
  } else if (st === 'branchDone') {
    gourdOutcomeRan = true;
    ch9Rt.dawnK = 0.35;
    setHudBanner('你已做出今夜的选择（已随存档保留），可在老松石阶迎来天亮', 8);
  }
}

let introDelay = 0;

export function resetCh9Session() {
  ch9UrlMenuState = 0;
  // 切换/卸载第九程图时清理自定义选择与临时菜单，但保留持久化 chapter 旗标
  setCustomChoose(null);
  gourdOutcomeRan = false;
  activeMenu = '';
  talkWho = '';
  talkCat = 0;
  talkPage = 0;
  talkedTopicIds.clear();
  enteringDone = false;
  introDelay = 0;
  dawnDoneDelay = 0;
  mojieBriefT = 0;
  bossBattleToken += 1;
  resetCh9BossBridge();
  // 注意：跨 ch9 图走门牌切图时旧图卸载不要强关新图可能刚开的对话（本图切图一般在非对话态），保留原行为关旧对话防卡
  closeTalkForce();
}

let ch9UrlMenuState = 0;

export function tickCh9(dt, opts = {}) {
  if (typeof opts.drill === 'boolean') drill = opts.drill;
  if (ch9UrlMenuState !== 2 && drill && typeof location !== 'undefined' && new URLSearchParams(location.search).get('ch9menu') === 'stance1') {
    introDelay = 0;
    if (ch9UrlMenuState === 0) {
      ch9UrlMenuState = 1;
      if (ch9StageNow() !== 'night') runDrillSkipToNight();
    }
    if (ch9UrlMenuState === 1 && ch9StageNow() === 'night' && getMapId() === 'ch9-pine' && !story.talkId) {
      ch9UrlMenuState = 2;
      chapter.CH09_sovereign_repelled = false;
      chapter.CH09_avatar_repelled = false;
      startStanceOneMenu();
    }
  }
  const step = Math.max(0, Math.min(dt, 0.1));
  const mid = getMapId();
  ch9Rt.activeMap = CH9_MAP_SET.has(mid) ? mid : ch9Rt.activeMap;

  if (ch9Banner.timer > 0) {
    ch9Banner.timer -= step;
    if (ch9Banner.timer <= 0) ch9Banner.text = '';
  }

  if (CH9_MAP_SET.has(mid)) {
    // 冷钟若因切图打断未播，回到非对话态立即续播（阶段幂等）
    if (ch9StageNow() === 'xian' && !story.talkId) runXianBell();

    if (introDelay > 0) {
      introDelay -= step;
      if (introDelay <= 0) {
        introDelay = 0;
        if (!story.talkId) runIntro();
      }
    }

    // 按所在图触发走近自动主线（顺序严格）
    if (!story.talkId && !chapter.CH09_dawn && ch9StageNow() !== 'xian' && !isCh9BossFightActiveFlag()) {
      const st = ch9StageNow();
      if (st === 'guard' && mid === 'ch9-pine' && nearPlayer(XIE_POS.x, XIE_POS.z, 5.0)) runGuard();
      else if (st === 'luchen' && mid === 'ch9-night' && nearPlayer(LU_PLAN_POS.x, LU_PLAN_POS.z, 5.5)) runLuchenPlan();
      else if (st === 'mojie' && mid === 'ch9-well' && nearPlayer(MOJIE_POS.x, MOJIE_POS.z, 5.2)) runMojieOffer();
      else if (st === 'gourd' && mid === 'ch9-pine' && nearPlayer(XIE_POS.x, XIE_POS.z, 5.0)) runGourd();
    }

    if (dawnDoneDelay > 0) {
      dawnDoneDelay -= step;
      if (dawnDoneDelay <= 0) {
        dawnDoneDelay = 0;
        setHudBanner('天亮了。该带着这一夜的选择，去门隙前了。', 12);
      }
    }

    if (duskDawnAnim && ch9Rt.dawnK < 1) {
      ch9Rt.dawnK = Math.min(1, ch9Rt.dawnK + step / 7.0);
    }

    // 陆沉位置：冷钟前在冷茶庭院讲方案，冷钟后到老松山门侧阴影等答复
    const luMap = chapter.CH09_xian_warning_seen ? 'ch9-pine' : 'ch9-night';
    const prevLuMap = ch9Rt.luchenMap;
    ch9Rt.luchenMap = luMap;
    const luTarget = luMap === 'ch9-pine' ? LU_PINE_POS : LU_PLAN_POS;
    if (prevLuMap !== luMap) {
      // 跨图换场（冷钟后从冷茶庭院转到老松山门侧）：直接落位到新图目标点，不在本图滑步
      ch9Rt.luchenX = luTarget.x;
      ch9Rt.luchenZ = luTarget.z;
    } else {
      ch9Rt.luchenX += (luTarget.x - ch9Rt.luchenX) * Math.min(1, step * 2.5);
      ch9Rt.luchenZ += (luTarget.z - ch9Rt.luchenZ) * Math.min(1, step * 2.5);
    }

    // 青芜跟随小武当前所在 ch9 图
    ch9Rt.qingwuMap = mid;
    const qp = QINGWU_BY_MAP[mid] || QINGWU_BY_MAP['ch9-pine'];
    ch9Rt.qingwuX = qp.x;
    ch9Rt.qingwuZ = qp.z;
    ch9Rt.qingwuSitting = (ch9StageNow() === 'night' || ch9StageNow() === 'branchDone') && mid === 'ch9-pine';

    // 谢孤鸿固定在老松石阶
    ch9Rt.xieX = XIE_POS.x;
    ch9Rt.xieZ = XIE_POS.z;

    // 魔界黑雾：在古井夜台（陆沉+冷钟后、魔界方案前，或选魔界回应窗）凝聚
    const stNow = ch9StageNow();
    const mojieWant = (stNow === 'mojie' || mojieBriefT > 0) && !duskDawnAnim && !chapter.CH09_dawn;
    ch9Rt.mojieAlpha += ((mojieWant ? 1 : 0) - ch9Rt.mojieAlpha) * Math.min(1, step * 1.8);
    if (mojieBriefT > 0) mojieBriefT = Math.max(0, mojieBriefT - step);

    // 仙界金线：老松石阶守夜循环（方案听完后散去）
    const goldActive = !chapter.CH09_dawn && !chapter.CH09_lu_chen_plan_heard;
    if (goldActive) {
      goldCycleT = (goldCycleT + step) % 7.5;
      if (goldCycleT < 2.4) ch9Rt.goldAlpha = goldCycleT / 2.4;
      else if (goldCycleT < 3.6) ch9Rt.goldAlpha = 1.0;
      else if (goldCycleT < 5.4) ch9Rt.goldAlpha = Math.max(0, 1 - (goldCycleT - 3.6) / 1.8);
      else ch9Rt.goldAlpha = 0;
    } else {
      ch9Rt.goldAlpha = Math.max(0, ch9Rt.goldAlpha - step * 0.8);
    }

    if (ch9Rt.bellFlash > 0) ch9Rt.bellFlash = Math.max(0, ch9Rt.bellFlash - step * 0.6);

    // 酒葫芦：只在老松石阶渲染（waist 腰间 / floor 石阶 / taken 收下）
    let gm = 'waist';
    if (chapter.CH09_gourd_branch === 'returned') gm = 'waist';
    else if (chapter.CH09_gourd_branch === 'taken') gm = 'taken';
    else if (chapter.CH09_xie_gave_gourd) gm = 'floor';
    ch9Rt.gourdMode = gm;
    ch9Rt.gourdX = GOURD_FLOOR_POS.x;
    ch9Rt.gourdZ = GOURD_FLOOR_POS.z;
  }
}

export { GOLD_FROM, GOLD_TO };

// 模块加载即自注册到首屏桥，确保任何 import 路径下 ch9InteractSync/ch9SpotsSync 都同步可用
registerCh9Module({ ch9Spots, interactCh9, resetCh9Session });
