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
import { startCh9BossBattle, resetCh9BossBridge } from './ch9BossBridge';

const FACES = {
  narr: { id: 'narr', name: '', portrait: '' },
  // 小武直接用仓库现成肩部特写 expr-calm.jpg（不新生成图；若要恢复全项目主角不露头像惯例改回 '' 即可）
  xiaowu: { id: 'xiaowu', name: '小武', portrait: publicUrl('/portraits/xiaowu/expr-calm.jpg') },
  qingwu: { id: 'qingwu', name: '青芜', portrait: publicUrl('/portraits/qingwu/qingwu.jpg') },
  luchen: { id: 'luchen', name: '陆沉', portrait: publicUrl('/portraits/luchan/luchan.jpg') },
  xie: { id: 'xie', name: '谢孤鸿', portrait: publicUrl('/portraits/xie/xie.jpg') },
  // 魔界使者：黑雾凝成瘦长人影、纯黑雾涡脸无五官（用户提供成品立绘）
  mojie: { id: 'mojie', name: '魔界使者', portrait: publicUrl('/portraits/mojie/mojie.jpg') },
  sovereign: { id: 'sovereign', name: '幽都魔尊', portrait: publicUrl('/portraits/mojie/mojie.jpg') },
  avatar: { id: 'avatar', name: '执律雷尊', portrait: publicUrl('/portraits/envoy/envoy.jpg') }, // 专属雷尊立绘待用户生成后替换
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
      L('luchen', '五十年前，我眼睁睁看着门开，阴潮漫上来。后来旧约立了，山下的灯才重新亮起来。'),
      L('luchen', '我不信它天经地义。可我知道没有它，很多人活不到今天。'),
      L('xiaowu', '所以就能每五十年吃一个人？'),
      L('luchen', '不能。', { aside: '停了一下' }),
      L('luchen', '所以我才说，我没有别的办法。'),
    ] },
    { id: 'lu_t2', label: '青芜若不肯，你会逼她吗？', lines: [
      L('luchen', '不会。她不肯，这条路就断。我绑不了她，山也不认被绑去的人。'),
      L('xiaowu', '那你还来问？'),
      L('luchen', '得先有人把路摆出来。不然连选都没得选。'),
    ] },
    { id: 'lu_t3', label: '你写完名字，山会认你吗？', lines: [
      L('luchen', '不知道。名册只是提名。真要绑，得我自己站到门前，山听见我愿意。'),
      L('xiaowu', '它要是不认呢？'),
      L('luchen', '那就守不成。所以别把我说的话当成已经成了的事。', { aside: '看向观外的井/门方向' }),
    ] },
    { id: 'lu_t4', label: '五十年后你会怎样？', lines: [
      L('luchen', '若没人自愿接替，我会被耗尽。像第一任一样。'),
      L('luchen', '我从看见他消散那天起，就知道这个位置是什么。', { aside: '顿了顿' }),
    ] },
    { id: 'lu_t5', label: '如果我不选你的路，你会拦我吗？', lines: [
      L('luchen', '不拦。拦你，我就成了用仙界的手逼人。那不叫守约，那叫绑人。'),
      L('xiaowu', '仙界会放过我们？'),
      L('luchen', '不会。他们不会因为我放你们走，就装作没看见。'),
    ] },
    { id: 'lu_t6', label: '你怕死吗？', lines: [
      L('luchen', '怕。'),
      L('luchen', '可怕也得有人先站进去。我不打算拿这个来让你欠我。', { aside: '端起冷茶，没有喝' }),
    ] },
  ],
  xie: [
    { id: 'x_t1', label: '你为什么把葫芦给我？（需交葫芦后）', needGourd: true, lines: [
      L('xie', '不是给你。是放在这儿。你拿不拿，自己定。'),
      L('xiaowu', '没有它，你怎么办？'),
      L('xie', '熬着。少喝几口，死不了。'),
    ] },
    { id: 'x_t2', label: '魂饥是什么感觉？', lines: [
      L('xie', '饿。不是肚子饿。是里面空了一块，风一吹，能听见响。'),
      L('xiaowu', '葫芦能压住？'),
      L('xie', '能压住一点。压不住一辈子。'),
    ] },
    { id: 'x_t3', label: '五十年前你也这样选过？', lines: [
      L('xie', '选过。那时候我也觉得，总得有人做决定。', { aside: '低头看着酒葫芦' }),
      L('xie', '后来才知道，我决定的那些人，也有自己的名字。'),
      L('xiaowu', '你后悔吗？'),
      L('xie', '后悔。可后悔没把谁带回来。'),
    ] },
    { id: 'x_t4', label: '你为什么一直坐在这儿？', lines: [
      L('xie', '这座山我认识。路我熟。你们进去，我不一定帮得上。'),
      L('xie', '坐在外面，至少有人能看见你们回来。'),
      L('qingwu', '今晚风大。'),
      L('xie', '嗯。坐一坐，风就过去了。'),
    ] },
  ],
  qingwu: [
    { id: 'q_t1', label: '你怕吗？', lines: [
      L('qingwu', '怕。怕死，也怕村里的人因为我出事。更怕别人替我说“她愿意”。', { aside: '抱着膝盖，看着井口' }),
      L('xiaowu', '没人能替你说。'),
      L('qingwu', '你也不能。可你至少会问。'),
    ] },
    { id: 'q_t2', label: '你想回不见村吗？', lines: [
      L('qingwu', '想。想阿桑姨的针线筐，想周伯把灶边最暖的位子留给我，想小满追着我叫姐姐。'),
      L('qingwu', '可我不想以“山妃”回去。'),
    ] },
    { id: 'q_t3', label: '如果村里人知道会怎么想？', lines: [
      L('qingwu', '他们大概会说，别管我们，你自己活。可他们也会怕。'),
      L('qingwu', '我也怕。所以我才不知道该怎么选。'),
    ] },
    { id: 'q_t4', label: '你相信陆沉吗？', lines: [
      L('qingwu', '他说话很难听。可他没骗过我。'),
      L('qingwu', '他告诉我回本源就回不来，也告诉我他不逼我。'),
    ] },
    { id: 'q_t5', label: '你相信魔界使者吗？', lines: [
      L('qingwu', '他说的一半是真的。另一半，他不说。'),
      L('qingwu', '不说的那一半，通常才要命。', { aside: '看向井口' }),
    ] },
    { id: 'q_t6', label: '如果没人问你想怎样，你会自己说吗？', lines: [
      L('qingwu', '会。我又不是石头。只是以前没人问我。'),
      L('qingwu', '你问的时候，我也怕我自己答不好。'),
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
  if (chapter.CH09_dawn) return '第九程《抉择》已完 · 路线旗标已记录，可按 Esc 存档；第十程门隙衔接将在后续开放';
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
    L('narr', '从井里上来的时候，风比下面更冷。'),
    L('narr', '石阶上留下一串湿脚印，很快被夜风吹干。井口没有声音。暗红色的潮水留在下面，没有跟上来。'),
    L('qingwu', '刚才那条旧石阶，在门隙下头绕了半圈，半路并进了这口井的井壁暗阶……没经过来城街面，就把我们带上来了。'),
    L('xiaowu', '下去时走的是通往山腹来城的主石阶，上来倒是从另一条旧井道，直接爬回了白天这口祖井。'),
    L('qingwu', '……她还在下面。'),
    L('xiaowu', '嗯。'),
    L('narr', '他看着自己的手。手心里还有一点暗红水痕，擦掉之后，什么都没有。'),
    L('qingwu', '她刚才还护了你。我看见了。'),
    L('xiaowu', '我看见了。'),
    L('xiaowu', '她没认出我。'),
    L('narr', '青芜没有接话。风从山门方向吹来，把井沿的冷气吹散了一点。'),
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
    L('narr', '山门外的老松根下坐着一个人。旧袍，酒葫芦挂在腰侧。像已经坐了很久。'),
    L('narr', '山门外侧有一缕金线探进来，到了石阶边，停了停，又退回去。坐着的人没有动。'),
    L('xie', '青芜呢？'),
    L('xiaowu', '在下面。还活着。没认出我们。'),
    L('narr', '谢孤鸿沉默了一会儿。他拔开酒葫芦的塞子，又塞回去。没有喝。'),
    L('xie', '活着就好。认不认得……先放一放。'),
    L('qingwu', '谢前辈，你的伤……'),
    L('xie', '死不了。', { aside: '摆了摆手' }),
    L('xie', '陆沉在里头等你们。茶都凉了。'),
    L('xiaowu', '你一直在这儿？'),
    L('xie', '今夜风大。我替你们坐一会儿。'),
    L('narr', '他没解释挡了什么。只把身体往石阶外侧挪了一点，正好堵住那道金线刚才探进来的方向。'),
  ]);
}

function runLuchenPlan() {
  if (chapter.CH09_lu_chen_plan_heard) return;
  chapter.CH09_lu_chen_plan_heard = true;
  const lines = [
    L('narr', '石桌上的茶已经凉了。陆沉倒了一杯，推到靠近小武的一边。没有热气。'),
    L('luchen', '坐吧。'),
    L('xiaowu', '你等到现在，不是为了请我们喝凉茶。'),
    L('luchen', '不是。'),
    L('luchen', '晚宁掉进血海了。她还在边上，没散。门隙撑不了太久。'),
    L('xiaowu', '你有办法。'),
    L('luchen', '有一条。代价不小。'),
    L('luchen', '我说清楚，不哄你们。'),
  ];
  const tone = ch6LuchenToneLine();
  if (tone) lines.push(tone);
  lines.push(
    L('luchen', '第一，青芜的补山本源要归位，修补山体旧伤。'),
    L('luchen', '仙界会来接。她回补山本源，山体能修好；可“青芜”这个人，回不来。'),
    L('qingwu', '……回不来。'),
    L('luchen', '我没见过它能成。古时补山器与人身相合，有“器归山、人归人”的旧话，要本人自愿，山不能强分；可那是旧话，没有人试成过。仙界来引，是连人带器一起拉回本源。'),
    L('xiaowu', '第二呢？'),
    L('luchen', '第二，我把自己的名字写进守门名册，亲自到门前承担，请山确认，接替晚姝。'),
    L('luchen', '我守山这么多年，山认得我。可山认不认，要等我站到门前才算。'),
    L('xiaowu', '晚姝能出来？'),
    L('luchen', '有人接替、山确认，她能解绑，沿井壁旧路回地面。'),
  );
  if (chapter.ch7SistersTalked) {
    lines.push(L('narr', '你想起晚姝在门楼里守着的灯，喉咙动了一下，没有插话。'));
  }
  if (chapter.CH05_pact) {
    lines.push(L('narr', '你指腹下意识摩挲了一下袖口——夜市里那笔没白没黑的旧账，忽然在心里沉了一下。'));
  }
  lines.push(
    L('luchen', '第三，青芜修补山体、我压住门隙之后，才能借观后祖井和观星台旧碑阵那条引魂旧径。'),
    L('luchen', '那条路不能从黄泉抢人，只能接已经靠自己走到门隙边、还没散尽的魂。晚宁现在就在边上。'),
    L('xiaowu', '之后呢？'),
    L('luchen', '旧约继续。五十年后，还要新的守门者。'),
    L('luchen', '五十年后若没人自愿接替，我会像第一任一样耗尽。这是旧约的账。'),
    L('xiaowu', '没有别的办法吗？'),
    L('luchen', '我没有。', { aside: '把茶杯放回桌上，杯底轻响了一声' }),
    L('luchen', '我不是来劝你选一条不疼的路。我拿出来的路，也要死人。'),
    L('xiaowu', '你把自己放进去，就觉得这办法干净了？'),
    L('luchen', '不觉得。'),
    L('luchen', '我也不能替她答应。她若不肯，这条路就断。'),
    L('qingwu', '你问过山吗？'),
    L('luchen', '还没。要等我站到门前。'),
    L('qingwu', '那你怎么知道它认你？'),
    L('luchen', '不知道。', { aside: '他答得很平' }),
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
    L('narr', '远处响了一声钟。很轻，从云上面落下来。'),
    L('narr', '山门外风铃停了一瞬。'),
    L('xiaowu', '那是什么？'),
    L('luchen', '仙界在等。'),
    L('xiaowu', '等你？'),
    L('luchen', '等一个答复。雷罚不会等太久。'),
    L('qingwu', '他们知道你拿不出别的办法？'),
    L('luchen', '知道。'),
    L('luchen', '仙界只要补山本源归位、旧约继续。我的死活，他们不在意。'),
    L('xiaowu', '那青芜的死活呢？'),
    L('luchen', '也不在意。'),
    L('narr', '风把石桌上的冷茶吹出一圈细纹。'),
    L('luchen', '我不替他们说好话。'),
    L('luchen', '你们想。天亮前告诉我。', { aside: '转身往山门/石桌另一侧走去，背影停在石阶阴影里，没有走远' }),
  ]);
}

function runMojieOffer() {
  if (chapter.CH09_mojie_offer_heard) return;
  chapter.CH09_mojie_offer_heard = true;
  setHudBanner('回西北山门老松根下找谢孤鸿', 7);
  say([
    L('narr', '井口的水面暗了一下。一缕黑雾从石缝里渗出来，贴着井沿，慢慢立成一道人影。看不清脸。风到了井口，像被什么吞掉。'),
    L('mojie', '久等了。'),
    L('xiaowu', '你是谁？', { aside: '往前半步，挡在青芜前面' }),
    L('mojie', '你听陆沉说完了？那我就不重复了。简单说：一个女孩永远消失，一个老人走进去替五十年。旧约保住，下一轮再找一个人。这就是他的办法。'),
    L('xiaowu', '你有别的办法？'),
    L('mojie', '有。比他的干净。'),
    L('mojie', '门不是墙。门是被旧约钉住的。钉拔了，门自己会开一道缝。晚宁就在门边，她自己会顺着缝走回来。', { aside: '微微偏了一下头，像在笑' }),
    L('xiaowu', '那旧约呢？'),
    L('mojie', '一起垮。山下不必再每五十年垫一个活人。你也不用送谁进去。'),
    L('qingwu', '开了门，会怎样？'),
    L('mojie', '会乱一阵。'),
    L('qingwu', '会死多少人？'),
    L('mojie', '……会有人死。'),
    L('xiaowu', '多少？'),
    L('mojie', '我说不清。可每五十年死一个、还不知道下一个是谁，账就比这干净？'),
    L('mojie', '你和晚宁，也不必欠天都观和仙界什么。'),
    L('xiaowu', '你要我做什么？'),
    L('mojie', '天亮前，到门隙前。用你的“武来”开一次口。你喊她，门会听见。剩下的，我来。'),
    L('xiaowu', '你怎么知道门会听？'),
    L('mojie', '你开口的时候，仙界魔界都听得见。门也一样。你只要喊一声。不用给山什么，也不用再让谁替你死。'),
    L('qingwu', '你没说的是什么？'),
    L('narr', '暗影里安静了一会儿。'),
    L('mojie', '有些话，说了你们就不听了。'),
    L('mojie', '我只保证她能从血海出来。别的不归我管。'),
    L('narr', '黑雾慢慢退回井口。最后一点声音从井里传上来：'),
    L('mojie', '天亮前。我等你。'),
    L('narr', '井面平静下来。小武站在井边，没有动。'),
    L('qingwu', '他说的一半是真的。'),
    L('xiaowu', '嗯。'),
    L('qingwu', '另一半不是。'),
    L('xiaowu', '嗯。'),
  ]);
}

function runGourd() {
  if (chapter.CH09_xie_gave_gourd) return;
  chapter.CH09_xie_gave_gourd = true;
  // 葫芦放到石阶上（gourdMode 由 ch9Rt 同步切为 floor，无任何「获得道具」弹窗）
  setHudBanner('夜还很长：可自由夜话，也可在庭院井边（中心）做今夜的选择', 8);
  say([
    L('narr', '山门外又安静下来。谢孤鸿坐在老松根旁，低头解腰上的酒葫芦。绳子磨得发白，解的却很慢。'),
    L('xie', '听完了？'),
    L('xiaowu', '听完了。'),
    L('xie', '那就坐一会儿。别急着把别人的主意，当成自己的。'),
    L('narr', '他把酒葫芦解下来，放到小武手边/石阶上。葫芦壳磕在石面，轻轻响了一声。'),
    L('xie', '这次我不劝你。'),
    L('xiaowu', '你呢？'),
    L('xie', '少喝几口，死不了。', { aside: '说得轻，手却在膝盖上按了按，指节发白' }),
    L('xie', '我欠的命，比这口饿重。'),
    L('qingwu', '谢前辈，你没了它……'),
    L('xie', '死不了。夜里难熬一点。', { aside: '摆手' }),
    L('xie', '葫芦放这儿。你拿不拿，天亮前自己定。'),
    L('xie', '不是法宝，也不是酒。你别把它当救命的东西。'),
    L('xiaowu', '那你呢？'),
    L('xie', '我坐这儿。风大，替你们看着点。'),
  ], () => {
    // 留白 2.5 秒安静环境感（字幕给慢提示，不自动弹选择）
    setTimeout(() => {
      if (!story.talkId && !chapter.CH09_dawn && ch9StageNow() === 'night') {
        setHudBanner('夜还很长。想清楚后，到庭院中井边空地（青芜身旁）选择；也可以先与他们夜话。', 10);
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
    L('narr', '酒葫芦放在脚边，小武刚要在石阶上坐下来，四周的风忽然停了。'),
    L('narr', '老松针一动不动。井口方向的黑雾没有散，反倒贴着山道石缝倒卷上山，在石坪前方凝成一尊玄红魔躯、头生双角的巍峨魔影，背后铁刺如冕。'),
    L('mojie', '……主上？您怎么亲自过来了。', { aside: '黑雾里的声音第一次有了惧意' }),
    L('sovereign', '一帮小辈商量到天亮也商量不出个所以然。小娃娃，本座乃幽都之主、魔界此局的主事人——开门，今夜你就能带她回家。'),
    L('luchen', '幽都魔尊……黑雾使者背后的正主，居然是魔界这一局的尊主本人。'),
    L('narr', '门环轻轻震了一下。那声音贴得很近，近得像贴着你的耳骨。', {
      choices: [
        { id: 'ch9AcceptMojie', label: '“不用打了。开门吧，我要她回来。”' },
        { id: 'ch9FightSovereign', label: '“她我自己会找。这门，不能由你开。”' },
      ],
    }),
  ]);
}

function startStanceTwoMenu() {
  activeMenu = 'decision_stance2';
  chapter.CH09_choice_menu_open = true;
  say([
    L('narr', '门扉巨影轰然退回井底黑雾，你刚直起身——天上极远的地方，仙界冷钟忽然连着敲了三下。'),
    L('narr', '白金色的冷光压过云海。六枚玉笏落在石坪四角，雷鼓环鸣，一尊五米多高的白玉鎏金人形神相披着霜雪披风，执矛自冷光中一步步走下虚空。'),
    L('avatar', '吾乃仙界雷部执律雷尊。仙界冷钟为本座所鸣，雷律由本座执掌。旧约不可废——器物归位，凡人不许阻。'),
    L('luchen', '……连雷部的执律正神都亲自下来了。仙界今夜是铁了心要强收青芜。小武，你要挡，就小心他手里的雷。'),
    L('narr', '雷矛轻轻抬起。你只有一次表态的机会。', {
      choices: [
        { id: 'ch9AcceptLuchen', label: '“……罢手吧。按陆沉说的办。”' },
        { id: 'ch9FightAvatar', label: '“你们谁也别想替她点头。”' },
      ],
    }),
  ]);
}

function startFinalChoiceMenu() {
  activeMenu = 'decision_final';
  chapter.CH09_choice_menu_open = true;
  say([
    L('narr', '白玉法相碎成的光尘落进松针里，冷钟的余音终于散了。石坪上只剩风、你们三个人，和脚边那只酒葫芦。'),
    L('narr', '仙魔两方都退了。今夜再没有人能替你拿主意。'),
    L('narr', '青芜抬起头看着你，眼眶微红。谢孤鸿靠在老松根旁，手搁在膝上，安静地等你开口。', {
      choices: [
        { id: 'ch9FinalHold', label: '“青芜，别再一个人撑了——躲到我身后，这一次换我来护着你。”' },
        { id: 'ch9FinalLetHer', label: '“青芜，天快亮了——往后你想要什么样的日子，亲口说给我听，我想听。”' },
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
      ? '第一局 · 幽都魔尊（HP 36000）｜崩击/武来贴身可破招；战败可选「认命」或「再战」'
      : '第二局 · 执律雷尊（HP 48000 + 四雷钉）｜砍四雷钉破金甲；战败可「认命」或「再战」',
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
        L('narr', '幽都魔尊的魔相在你剑下裂开一道长缝，背后黑铁魔冕当啷一声碎在湿石阶上。魔尊后退半步，撑住身形，那双赤目死死盯着你，却第一次没有往前走。'),
        L('sovereign', '……好。好一个不肯低头的小辈。今夜这门——本座不推了。'),
        L('mojie', '主上！'),
        L('sovereign', '魔界立局认筹码。本尊今夜败在你剑下，便不再强逼你选魔界的路。走。'),
        L('narr', '漫天魔雾与黑铁碎屑退回古井方向，转瞬散尽。你还没来得及喘匀一口气，头顶的夜空忽然冷了十倍。'),
      ], () => startStanceTwoMenu());
    } else {
      chapter.CH09_avatar_repelled = true;
      say([
        L('narr', '雷矛脱手插进石缝，五米多高的白玉神相胸前金纹寸寸断开，霜白披风在雷光里碎成漫天光尘。执律雷尊退后半空，握住空荡荡的右手，久久没有聚起第二柄矛。'),
        L('avatar', '……剑是你的。规矩还是规矩——今夜，仙界不执第二次。'),
        L('luchen', '执律雷尊退了。今夜仙界不会再以仙律强收青芜，魔界也不会再逼你开门。'),
        L('narr', '冷钟不再响了。风重新吹过老松针。仙魔两方的人都退了，石阶上只剩你们自己。'),
      ], () => startFinalChoiceMenu());
    }
    return;
  }
  if (outcome === 'yield') {
    if (index === 1) {
      chapter.CH09_choice_via = 'lost1';
      say([
        L('narr', '你的剑脱手滑在湿石阶上。幽都魔尊的阴影沉沉罩下来，冷硬的魔爪按上你的肩，逼着你朝井口的方向低下头。'),
        L('qingwu', '小武——！'),
        L('narr', '你挣过一次，没挣开。井口黑雾重新立起，像早就料到了这一步。很久，小武才找回自己的声音，那一声轻得几乎听不见。'),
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
    L('xiaowu', '按你说的做。', { aside: '声音很低' }),
    L('luchen', '好。'),
    L('narr', '他没有露出得意或松了口气，只点了一下头。'),
    L('luchen', '天亮前，把青芜带到祖井前。仙界会来引。'),
    L('qingwu', '……你没问我。'),
    L('narr', '小武没有回头。他的手垂在身侧，握了一下，又松开。'),
    L('luchen', '这是他的选择。我会把我该做的做完。'),
    L('narr', '青芜没有再说话。她低头看着自己的手，手指慢慢蜷起。'),
  ], runGourdOutcome);
}

function runBranchMojie() {
  chapter.CH09_night_choice = 'mojie';
  normalizeCh9Flags(chapter);
  mojieBriefT = 11; // 井口黑雾随回应短暂浮起
  say([
    L('xiaowu', '我答应你。'),
    L('narr', '黑雾里传来魔界使者的声音，平静、很轻。'),
    L('mojie', '好。天亮前，到门隙前。用你的“武来”开一次口。你喊她，门会听见。'),
    L('narr', '小武没有立刻回答。'),
    L('luchen', '你知道自己在做什么吗？', { aside: '远远地' }),
    L('xiaowu', '不知道。'),
    L('xiaowu', '可我不想再有人替我死。'),
    L('narr', '黑雾退回井里。最后一点声音像从水底传上来。'),
    L('mojie', '别让天都观的人先到门前。'),
    L('narr', '井面恢复平静。青芜看着小武，嘴唇动了动，最后什么也没说。'),
  ], runGourdOutcome);
}

function runAskQingwu(fixedAnswer = '', preLines = null) {
  chapter.CH09_choice_via = chapter.CH09_choice_via || 'chosen';
  chapter.CH09_night_choice = 'ask_qingwu';
  normalizeCh9Flags(chapter); // route_key 此时保持 ''，等子选择决定
  const lead = preLines || [
    L('xiaowu', '青芜。'),
    L('qingwu', '嗯。'),
    L('xiaowu', '我想问你。'),
    L('xiaowu', '你真正想要什么？'),
  ];
  say([
    ...lead,
    L('narr', '青芜没有立刻回答。她看着井沿/井口的黑水，过了很久，才开口。'),
    L('qingwu', '如果我不归位，村里的人会怎样？'),
    L('xiaowu', '不知道。可能更差。'),
    L('narr', '青芜点了点头，像早就知道会听见这个答案。'),
    L('qingwu', '陆沉说，我回本源，晚宁能回来；魔界说，门开了，晚宁也能回来。他们说的都是别人会怎样。'),
    L('qingwu', '没人问我。'),
    L('xiaowu', '我现在问。'),
    L('narr', '青芜看着他，眼圈有一点红，却没有掉泪。'),
    L('qingwu', '我不想被当成器物抹掉。不是山妃，不是补山本源。我想作为青芜活着。'),
    L('qingwu', '可我也不想因为我，他们连那点安稳都没了。'),
    L('qingwu', '我要是说想活着，是不是就是不管他们？'),
    L('xiaowu', '我不知道。我没法替你算这笔账。'),
    L('qingwu', '我没让你算。'),
    L('qingwu', '到那一天，你会拦我吗？', { aside: '她抬起头，看着他' }),
  ], () => {
    if (fixedAnswer === 'hold') { runAnswerHold(); return; }
    if (fixedAnswer === 'let_her_ask') { runAnswerLetHerAsk(); return; }
    activeMenu = 'qingwu_answer';
    say([
      L('narr', '到那一天，你会拦我吗？', {
        choices: [
          { id: 'hold', label: '“我会拦。你不用拿自己去换任何人。”' },
          { id: 'let_her_ask', label: '“我不拦。但到时候，得是你自己走进去的，不是被谁推的。”' },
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
    L('narr', '青芜看着他，没有立刻说话。她慢慢把放在膝盖上的手收回去，握紧。'),
    L('qingwu', '你拦不住我。'),
    L('narr', '可她声音很轻，没有生气。'),
    L('qingwu', '可这句话我记下了。——不是你们送我回去，是我自己不肯回去。'),
    L('narr', '她转过头，看向山门/井口的方向，眼睛红着，没有掉泪。'),
    L('xiaowu', '青芜……'),
    L('qingwu', '别说了。天还没亮。'),
  ], runGourdOutcome);
}

function runAnswerLetHerAsk() {
  chapter.CH09_qingwu_answer = 'let_her_ask';
  normalizeCh9Flags(chapter);
  say([
    L('xiaowu', '我不拦。但到时候，得是你自己走进去的。不是被谁推的。'),
    L('narr', '青芜望着山腹/门隙方向，看了很久。'),
    L('qingwu', '那到时候，我去问山。不是你去，也不是你们替我说。'),
    L('xiaowu', '嗯。'),
    L('qingwu', '我还没想好怎么问。', { aside: '收回目光，声音很轻' }),
    L('xiaowu', '到时候再想。'),
    L('narr', '她没有再说话。但她的手松开了，不再攥着衣角。'),
  ], runGourdOutcome);
}

let gourdOutcomeRan = false;

function runGourdOutcome() {
  normalizeCh9Flags(chapter);
  if (gourdOutcomeRan && !chapter.CH09_dawn) {
    // 读档在已结算葫芦、未天亮状态：给热点手动迎来天亮，不重复播
    return;
  }
  gourdOutcomeRan = true;
  if (chapter.CH09_route_key === 'ending4') {
    say([
      L('narr', '小武拿起葫芦，走到谢孤鸿面前/手边，把葫芦放回他手边；谢孤鸿抬眼。'),
      L('xiaowu', '这次你留着。'),
      L('xie', '你确定？'),
      L('xiaowu', '不是替你决定。你留着，才有力气在古松下接着喝酒。'),
      L('narr', '谢孤鸿愣了愣。他低头看着那只酒葫芦，像看一个很久没见的老朋友。然后笑了一下。他拔开塞子，喝了一口。把葫芦重新挂回腰上。'),
      L('xie', '……行。'),
      L('narr', '酒葫芦磕在他腰侧，轻轻响了一声。谢孤鸿靠回老松根，肩膀松下来一点。他没有再说教，也没有问小武“想好了没有”。'),
    ], runDawn);
    return;
  }
  say([
    L('narr', '小武弯下腰，把酒葫芦拿起来。葫芦比看着沉，里面还有半壶冷酒。他没有喝。'),
    L('narr', '谢孤鸿看着他拿稳，点了点头。'),
    L('xie', '收下吧。别当酒喝。'),
    L('xiaowu', '你不留着？'),
    L('xie', '给出去的东西，不拿回来。'),
    L('narr', '他靠回老松根，把空着的手放到膝盖上。手有一点点抖。谢孤鸿没有去压它。'),
    L('narr', '他没有当场倒下。也没有再要回去。夜还长。后半夜，老松根下的人会一直坐着。风一阵一阵，把他的袖子吹得贴到空下来的腰侧。'),
  ], runDawn);
}

function runDawn() {
  normalizeCh9Flags(chapter);
  duskDawnAnim = true; // 天色在数秒内渐变为冷灰白
  setHudBanner('天边正在发白……', 6);
  say([
    L('narr', '天边慢慢发白。没有太阳。只是一条很冷的灰线，从云海上面渗出来。观里的钟响了一声。石桌上的茶，还是凉的。'),
    L('luchen', '天亮了。', { aside: '在石门口/石桌旁' }),
    L('narr', '小武没有说话。他看向山腹/门隙的方向。很远的地方，像有潮声。'),
    L('qingwu', '到时间了。'),
    L('xiaowu', '嗯。'),
    L('narr', '他收回目光。地上石阶被夜风吹得发白。这一夜过去了。接下来，得带着自己选的那条路，去门隙前。'),
  ], () => {
    duskDawnAnim = false;
    ch9Rt.dawnK = 1; // 黎明天光定格为冷灰白（不刺眼）
    chapter.CH09_dawn = true;
    chapter.CH09_end_cliffhanger = true;
    activeMenu = '';
    // 章节字幕（黑屏）+ 章节钩子；绝不写 CH10_* 或提前结局
    playStoryFade('night', '第九程 · 抉择 完', 4.4);
    dawnDoneDelay = 3.0;
    saveManualHint();
  });
}

function saveManualHint() {
  // 无专用自动存档槽，绝不覆盖玩家手动存档；提示玩家当前状态已随 chapter 完整入档
  combat.toast = '第九程《抉择》完成 · 路线已记入存档（Esc 可手动保存）';
  combat.toastAge = 8;
}

// ---------------------------------------------------------------------------
// 可选夜话菜单
// ---------------------------------------------------------------------------
function openTalkMenu(who) {
  const list = TALK_TOPICS[who] || [];
  const visible = list.filter((t) => !t.needGourd || chapter.CH09_xie_gave_gourd);
  activeMenu = `talk_${who}`;
  if (who === 'luchen') chapter.CH09_optional_talk_luchen = true;
  if (who === 'xie') chapter.CH09_optional_talk_xie = true;
  if (who === 'qingwu') chapter.CH09_optional_talk_qingwu = true;
  const speaker = who === 'luchen' ? 'luchen' : who === 'xie' ? 'xie' : 'qingwu';
  const introText = who === 'luchen'
    ? '夜还长。你想问陆沉什么？'
    : who === 'xie'
      ? '谢孤鸿靠在老松根旁看着你。'
      : '青芜坐在井沿边，抬头看你。';
  const choices = visible.map((t) => ({ id: t.id, label: t.label }));
  choices.push({ id: 'talk_close', label: '先聊到这儿。' });
  say([
    who === 'xie' ? L(speaker, introText, { choices }) : who === 'luchen' ? L(speaker, introText, { choices }) : L(speaker, introText, { choices }),
  ]);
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
        L('narr', '小武走到青芜身前，把她护在自己身后。他的手很稳，掌心还是烫的。'),
        L('xiaowu', '青芜，别再一个人撑了——躲到我身后，这一次换我来护着你。'),
        L('xiaowu', '我会拦。你不用拿自己去换任何人。'),
        L('narr', '青芜看着他宽阔了一点的背影，没有立刻说话。她慢慢把攥紧的手松开一点，握紧。'),
        L('qingwu', '你拦不住我。'),
        L('narr', '可她声音很轻，没有生气。'),
        L('qingwu', '可这句话我记下了。——不是你们送我回去，是我自己不肯回去。'),
        L('narr', '她转过头，看向山门/井口的方向，眼睛红着，没有掉泪。'),
        L('xiaowu', '青芜……'),
        L('qingwu', '别说了。天还没亮。'),
      ], runGourdOutcome);
    } else {
      // 更美好·天亮与她的日子：先亲口说出选项原句，自然引出青芜说出「没人问我」与两层愿望，自动落原 let_her_ask 回应
      runAskQingwu('let_her_ask', [
        L('narr', '小武松开攥了一夜的手，走到青芜面前蹲下身，跟她平视。身后魔雾与雷尘都散了，只剩将亮未亮的天光。'),
        L('xiaowu', '青芜，天快亮了——往后你想要什么样的日子，亲口说给我听，我想听。'),
        L('qingwu', '……你现在问，不怕我说出来的话，让你更难选吗？'),
        L('xiaowu', '我已经不做别人替我写好的选择题了。你真正想要什么？'),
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
    const who = activeMenu.slice(5);
    if (id === 'talk_close') {
      activeMenu = '';
      story.choices = null;
      closeTalkForce();
      return true;
    }
    const topic = (TALK_TOPICS[who] || []).find((t) => t.id === id);
    if (!topic) return false;
    story.choices = null;
    say(topic.lines, () => {
      // 话题聊完回到话题菜单（若仍在夜坐允许夜话阶段；否则直接关）
      if (!chapter.CH09_dawn && ch9StageNow() === 'night') openTalkMenu(who);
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
  if (!CH9_MAP_SET.has(mid) || story.talkId) return [];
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

  // drill 专用快捷项
  if (drill && st !== 'night' && st !== 'dawn' && st !== 'branchDone') {
    list.push({ id: 'ch9DrillSkipNight', label: '【试玩】快进听完三方方案，直接到夜坐抉择', x: world.x + 1.0, z: world.z, reach: 9.0, priority: 4 });
  }
  if (drill && st === 'night') {
    list.push({ id: 'ch9DrillOpenStance1', label: '【试玩】直接测表态①（选魔界或开打幽都魔尊）', x: world.x - 1.5, z: world.z + 1.0, reach: 14, priority: 4 });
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
        say([L('narr', '石桌上的茶已经凉了。先去【山门外·老松石阶】看看那个守夜的人吧。')]);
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
      else say([L('qingwu', '我没事。就是手还有点凉。先把大家的说法听完吧。', { aside: '看着自己的手' })]);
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
      say([L('narr', '粗陶茶壶摆在石桌上，茶倒进杯里，没有热气。茶面平静得像一面暗镜。')]);
      return true;
    case 'ch9DawnLuchen':
      say([L('luchen', chapter.CH09_route_key === 'ending1' ? '天亮后，祖井前见。路是你点的头，我不催你。' : '天亮了。你选的那条路，自己走到门前去把它做完。')]);
      return true;
    case 'ch9DawnXie':
      if (chapter.CH09_gourd_branch === 'returned') say([L('xie', '葫芦我还挂着呢。风小点的时候，该去古松下喝一口了。')]);
      else say([L('xie', '（他靠在老松根旁，手微微发着抖，朝你轻轻摆了一下，让你先去。）')]);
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
  // 切换/卸载第九程图时清理自定义选择与临时菜单，但保留持久化 chapter 旗标
  setCustomChoose(null);
  gourdOutcomeRan = false;
  activeMenu = '';
  enteringDone = false;
  introDelay = 0;
  dawnDoneDelay = 0;
  mojieBriefT = 0;
  bossBattleToken += 1;
  resetCh9BossBridge();
  // 注意：跨 ch9 图走门牌切图时旧图卸载不要强关新图可能刚开的对话（本图切图一般在非对话态），保留原行为关旧对话防卡
  closeTalkForce();
}

export function tickCh9(dt, opts = {}) {
  if (typeof opts.drill === 'boolean') drill = opts.drill;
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
    if (!story.talkId && !chapter.CH09_dawn && ch9StageNow() !== 'xian') {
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
