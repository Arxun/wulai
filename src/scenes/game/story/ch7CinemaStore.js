import { publicUrl } from '../../../lib/publicUrl';
import { terrainHeight } from '../maps/ground';
import { playStoryFx, clearStoryFx } from '../fx/storyFxStore';
import { setDialogueInputGuard, story } from './storyStore';

/**
 * 第七章末「晚宁推青芜坠血海」后段实时 3D 过场（韩戍 Boss 被玩家亲手击败后才触发！）。
 *
 * 铁律与边界：
 * - 韩戍不再用假动作动画代打：玩家必须在旧城门门庭 Boss 战里亲手打倒他（ch7BossRuntime），
 *   胜利后才进入本过场（门隙失控反扑 → 晚宁推青芜坠血坑 → 晚姝被锚金链拽跪嘶喊 → 血路旧石阶升起）。
 * - 全程不加音效；普通 .talk 对话框隐藏（story.talkId='__ch7_cinema__'），字幕与「跳过」走 DOM 覆盖层；
 *   旁白不带头像，带头像的台词保证对应立绘/3D 人物在画面中可见。
 * - 位置全部落在旧城门（z=-56）正前方的门庭战区（z≈-32~-41），不在南边广场；镜头朝南→北拍，背景就是紧闭的旧城门。
 */

// 三姐妹在旧城门门庭的站位（与 chapter1 的 ch7GateCastPositions / Scene.jsx 立绘一致）
export const GATE_TRI = {
  wanning: { x: 0.6, z: -35.2 },
  qingwu: { x: -2.4, z: -35.6 },
  wanshu: { x: 3.4, z: -34.2 },
};
// 血坑中心（旧城门石栏 z=-46.2 内侧，旧城门正前方门庭地面）
export const BLOOD_PIT_POS = { x: -0.2, z: -40.0 };

const P_WAN = publicUrl('/portraits/wanning/wanning.jpg');
const P_WSH = publicUrl('/portraits/wanshu/wanshu.jpg');
const P_QING = publicUrl('/portraits/qingwu/qingwu.jpg');

const WAN0 = GATE_TRI.wanning;
const QING0 = GATE_TRI.qingwu;
const WSH0 = GATE_TRI.wanshu;
const CR0 = BLOOD_PIT_POS;

export const ch7Cinema = {
  active: false,
  shots: [],
  shotIndex: 0,
  shotT: 0,
  rev: 0,
  onFinish: null,
  firedDelayed: {},
  lastLineIdx: -1,
};

/** 3D 组件每帧直接读取的可变姿态对象（x/z 为世界水平坐标，y 为相对地面的垂直偏移）。 */
export const cinemaPose = {
  wanning: { x: WAN0.x, z: WAN0.z, y: 0, tiltX: 0, tiltZ: 0, visible: true },
  qingwu: { x: QING0.x, z: QING0.z, y: 0, tiltX: 0, visible: true },
  wanshu: { x: WSH0.x, z: WSH0.z, y: 0, tiltX: 0, tremble: 0, visible: true },
  general: { x: 0, z: -48, y: 0, bow: 0, visible: false },
  wisp: { x: 0, z: -39, y: 1.2, scale: 1, visible: false, kind: 'wraith' },
  cloth: { x: 0, y: 1.2, z: 0, visible: false, rot: 0 },
  ringRed: 0,      // 旧细红环强度（仅点缀，主视觉为血坑）
  crackOpen: 0,    // 兼容字段：与 bloodPit 同步
  bloodPit: 0,     // 0..1 大血坑张开度（黑红血池液面 + 焦黑坑沿）
  bloodErupt: 0,   // 0..1.8 血浪翻涌 / 血沫血雨喷发强度
  rocksUp: 0,      // 0..1 崩裂大石浮块悬浮开启度（晚宁坠坑后仍持续悬浮自转）
  stairOpen: 0,    // 0..1 旧门阶升起开启度
  cam: { px: 0, py: 3, pz: 0, lx: 0, ly: 1, lz: 0, shake: 0 },
  player: { x: 1.4, z: -31.2 },
};

const listeners = new Set();
let lastEndedAt = 0;

export function subscribeCh7Cinema(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  ch7Cinema.rev += 1;
  for (const fn of listeners) fn();
}

export function ch7CinemaJustEnded() {
  return Date.now() - lastEndedAt < 240;
}

function holdPlayerTalk(on) {
  if (on) {
    story.talkId = '__ch7_cinema__';
    story.text = '';
    story.speaker = '';
    story.portrait = '';
    story.choices = null;
    story.marks = null;
    story.aside = '';
    story.queue = [];
    story.after = null;
    story.promptId = '';
    story.promptLabel = '';
  } else if (story.talkId === '__ch7_cinema__') {
    story.talkId = '';
    story.choices = null;
  }
  story.rev += 1;
}

const ln = (name, portrait, text) => ({ name, text, portrait: portrait || '' });
const N = (text) => ({ name: '', text, portrait: '' });

function makeFallShots() {
  return [
    {
      id: 'ambush', dur: 7.0,
      fx: [],
      lines: [
        N('韩戍的玄甲残影散作漫天青白星点。老校尉一倒，门隙上那道压了五十年的旧军令也随之崩断——门后紧接着传来一声像海底闷雷似的轰鸣。'),
        N('门隙深处的暗红潮光猛地暴涨，混着浓血腥与烂纸腥气的阴风贴着石板卷出来。几缕从裂口挤出的失序血影被倒卷的气流拧成一道暗红扑线，直扑站在最外侧的青芜！'),
        ln('晚宁', P_WAN, '青芜——！后面，快躲开——！！'),
      ],
    },
    {
      id: 'pushFall', dur: 24.0,
      fx: [
        { id: 'sword-qi-slash', x: CR0.x, z: CR0.z + 1.5, dur: 1.4, atTime: 0.25 },
      ],
      lines: [
        N('晚宁连想都没想，整个人横着撞过去，双臂用尽全力把青芜朝安全的石灯方向狠狠推了出去！'),
        N('青芜摔出去两丈多远，落在干净的青石板外沿。晚宁脚下的旧石板却在同一瞬发出一声牙酸的脆响——像被人从地底硬生生掰开了一张黑口。'),
        N('裂缝底下根本不是泥土，而是一整片看不见底的黑红血海。浓稠发亮的暗红血水在深处翻涌，泡烂的纸灰、碎骨与浓血腥气混成一股阴风扑面而来，冻得人骨头缝里发疼。'),
        N('血海像认出了活人的气息，翻起一道暗红的浪脊往上舔。晚宁脚下的大块青石板崩离地面，十几块巨石悬在半空打转；她脚下一空，整个人失去重心向后仰了下去！'),
        N('小武脑子一片空白，撒腿扑了过去。他这辈子从没跑得这么快过——指尖擦过晚宁的手腕，死死攥住了她袖口那截被潮气浸得冰凉的衣角！'),
        N('「晚宁——！！」小武的嗓子当场喊哑了。晚宁悬在暗红潮光上方，长发被血海里卷上来的阴风扯得四散飞舞。她回过头来看了他一眼，嘴唇轻轻动了动，像在说：别跟来。'),
        N('血坑深处猛地传出一声低吼般的闷响，暗红潮头高高拱起，一股阴冷吸力死死咬住她的脚踝往下拽。指缝间那截湿透的布料被拉得笔直，一寸、一寸往外滑。'),
        N('布料终于从指缝里滑脱。晚宁的身影被骤然掀起的血色浪头一口吞没——只有一大片暗红血沫冲上坑口，又化作密集的红雨哗哗砸落。翻涌的血浪盖过她消失的地方，只剩十几块大碎石还在血池上方缓缓地一沉一浮。'),
      ],
    },
    {
      id: 'sisterAnchored', dur: 11.5,
      fx: [
        { id: 'golden-tethers', x: WSH0.x - 0.2, z: WSH0.z - 0.5, dur: 3.6, atTime: 0.5, fromAnchor: true },
        { id: 'heavenly-stamp', x: WSH0.x, z: WSH0.z - 0.4, dur: 2.4, atTime: 0.55 },
      ],
      lines: [
        ln('晚姝', P_WSH, '宁宁——！！'),
        N('晚姝疯了一样朝血坑扑过去——可守门锚的金色光链瞬间把她脚踝与手腕死死锁住，像焊死的铁链，把她整个人硬生生拽回原地跪倒！'),
        ln('晚姝', P_WSH, '放开我……放开我！那是宁宁——让我去替她！为什么非要她替我——'),
        N('她离血坑只差一步，手拼命往前伸，却连一寸也挪不过去。锚不许她离开半步；她也不能松锚，一松门就开，底下的人都会死。'),
      ],
    },
    {
      id: 'stairOpen', dur: 14.0,
      fx: [
        { id: 'mountain-pulse', x: WSH0.x - 1.2, z: WSH0.z - 1.0, dur: 3.4 },
        { id: 'wulai-charge', x: CR0.x + 1.6, z: CR0.z + 2.0, dur: 3.0, atTime: 2.0 },
      ],
      lines: [
        N('晚姝额头抵着冰冷的锚石，浑身抖得像风里的草。她慢慢直起身，咬破掌心把血按进锚石纹路上，守门石灯一盏接一盏亮成暗金色。'),
        ln('晚姝', P_WSH, '它不许我离锚……那我就拿我的血，把去底下的旧路压开！'),
        N('沉重的石磨声里，封存了几十年的旧门阶在血坑边缘一级级升起、展开，斜斜地延伸进翻涌的暗红血海深处。'),
        ln('晚姝', P_WSH, '旧门阶我给你们压开了！顺着它下去……我不去拉晚宁的手了，我先把这块石头按住——她的手只能靠你去拉回来了！'),
        ln('青芜', P_QING, '我跟你一起下去！石头我来按，我帮你撑住外侧石台——小武，你先把人找着，剩下的交给我们！'),
        ln('小武', '', '姐，你守好上面。晚宁……我一定把她带回来。'),
      ],
    },
  ];
}


function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function lerp(a, b, t) { return a + (b - a) * clamp01(t); }
function easeOut(t) { t = clamp01(t); return 1 - (1 - t) * (1 - t); }

function resetPoseBase() {
  Object.assign(cinemaPose.wanning, { x: WAN0.x, z: WAN0.z, y: 0, tiltX: 0, tiltZ: 0, visible: true });
  Object.assign(cinemaPose.qingwu, { x: QING0.x, z: QING0.z, y: 0, tiltX: 0, visible: true });
  Object.assign(cinemaPose.wanshu, { x: WSH0.x, z: WSH0.z, y: 0, tiltX: 0, tremble: 0, visible: true });
  Object.assign(cinemaPose.general, { visible: false });
  cinemaPose.wisp.visible = false;
  cinemaPose.cloth.visible = false;
  cinemaPose.ringRed = 0;
  cinemaPose.crackOpen = 0;
  cinemaPose.bloodPit = 0;
  cinemaPose.bloodErupt = 0;
  cinemaPose.rocksUp = 0;
  cinemaPose.stairOpen = 0;
  Object.assign(cinemaPose.player, { x: 1.4, z: -31.2 });
  Object.assign(cinemaPose.cam, { px: CR0.x - 4, py: 3, pz: CR0.z + 11, lx: CR0.x, ly: 1, lz: CR0.z, shake: 0 });
}

function setCam(px, pyOff, pz, lx, lyOff, lz, shake = 0) {
  const gyL = terrainHeight(lx, lz);
  Object.assign(cinemaPose.cam, {
    px,
    py: terrainHeight(px, pz) + pyOff,
    pz,
    lx,
    ly: gyL + lyOff,
    lz,
    shake,
  });
}

function sampleCurrentPose() {
  const shot = ch7Cinema.shots[ch7Cinema.shotIndex];
  if (!shot) return;
  resetPoseBase();
  const t = ch7Cinema.shotT;
  const CRX = CR0.x, CRZ = CR0.z;
  const w = cinemaPose.wanning, q = cinemaPose.qingwu;

  switch (shot.id) {
    case 'ambush': {
      // 旧城门下的门庭：镜头在南侧朝北拍，三姐妹在前景、门隙血影扑向青芜、背景是旧城门
      const uCam = easeOut(clamp01(t / 7));
      setCam(lerp(-5.8, -4.6, uCam), lerp(2.7, 2.3, uCam), lerp(-27.5, -28.4, uCam), -0.6, lerp(1.1, 0.95, uCam), -36.2, t > 2.4 && t < 4.6 ? 0.014 : 0);
      cinemaPose.player.x = 2.0; cinemaPose.player.z = -31.0;
      cinemaPose.wanshu.x = WSH0.x; cinemaPose.wanshu.z = WSH0.z;
      // 晚宁在 3.6s 看见扑线扑向青芜
      const wRush = easeOut(clamp01((t - 3.2) / 1.4));
      w.x = lerp(WAN0.x, QING0.x + 1.3, wRush);
      w.z = lerp(WAN0.z, QING0.z - 0.2, wRush);
      // 门隙血影扑线从北面大门门隙（z≈-47）卷向青芜
      if (t > 1.4 && t < 6.4) {
        cinemaPose.wisp.visible = true;
        cinemaPose.wisp.kind = 'wraith';
        const uw = easeOut(clamp01((t - 1.4) / 3.4));
        cinemaPose.wisp.x = lerp(CRX + 0.6, QING0.x - 0.2, uw);
        cinemaPose.wisp.z = lerp(CRZ - 5.0, QING0.z - 0.4, uw);
        cinemaPose.wisp.y = 1.1 + Math.sin(t * 5) * 0.15;
        cinemaPose.wisp.scale = lerp(1.2, 2.0, uw);
      }
      cinemaPose.ringRed = lerp(0.15, 0.5, clamp01(t / 7));
      cinemaPose.bloodPit = clamp01((t - 4.5) / 2.5) * 0.2; // 地面刚被潮气压出暗红微裂，真正崩坑在 pushFall
      cinemaPose.bloodErupt = 0.12;
      break;
    }

    case 'pushFall': {
      // 8 句超详细坠血海字幕（dur 24s，每句约 3s）与动作严格对齐；相机在血坑南偏西俯拍，旧城门巨门在正后方背景
      const CRX_ = CRX, CRZ_ = CRZ + 1.2; // 晚宁悬停点：血坑中央偏南、正对镜头
      const uCam = easeOut(clamp01(t / 22));
      const shake = (t > 3.0 && t < 5.6) ? 0.022 : (t > 20.8 && t < 22.4) ? 0.03 : (t > 9.4 && t < 12.4) ? 0.012 : 0;
      setCam(lerp(CRX - 5.8, CRX - 4.5, uCam), lerp(3.4, 2.75, uCam), lerp(CRZ + 10.4, CRZ + 8.9, uCam), CRX + 0.2, lerp(1.0, 0.5, uCam), CRZ + 0.5, shake);

      // 青芜：L0（0~3s）被推出扑线跌坐在西南安全区，之后一直跌坐/惊坐在安全区可见
      const qPush = easeOut(clamp01((t - 0.15) / 1.05));
      q.x = lerp(QING0.x, -9.5, qPush);
      q.z = lerp(QING0.z, -44.2, qPush);
      q.y = t >= 1.25 ? -0.55 * Math.min(1, (t - 1.25) / 0.35) : 0;
      q.tiltX = t >= 1.25 ? -0.22 : -0.14 * Math.sin(qPush * Math.PI);

      // 门隙扑来的暗红残魂：扑向青芜被晚宁横身截散（0~2.6s）
      if (t < 2.6) {
        cinemaPose.wisp.visible = true;
        cinemaPose.wisp.kind = 'wraith';
        const uw = easeOut(clamp01(t / 1.3));
        cinemaPose.wisp.x = lerp(QING0.x - 0.6, -0.6, uw);
        cinemaPose.wisp.z = lerp(QING0.z - 1.2, -35.2, uw);
        cinemaPose.wisp.scale = t < 1.3 ? 1.5 : lerp(1.5, 0.08, clamp01((t - 1.3) / 1.3));
      }

      // 晚宁水平轨迹：L0 横冲到血坑南岸 -> L4 后被往血坑中心拽滑
      const wRush = easeOut(clamp01(t / 1.35));
      const pullIn = easeOut(clamp01((t - 18.4) / 3.0));
      w.x = lerp(WAN0.x, CRX_, wRush) + (CRX - CRX_) * pullIn;
      w.z = lerp(WAN0.z, CRZ_, wRush) + (CRZ - CRZ_) * pullIn;
      w.tiltZ = 0;

      if (t < 3.0) {
        // L0：推开青芜，自己停在崩裂中心
        w.y = 0;
        w.tiltX = t > 1.4 ? 0.08 * Math.sin((t - 1.4) * 8) : 0;
      } else if (t < 6.0) {
        // L1：脚下石板崩裂，身子一晃
        w.y = 0;
        w.tiltX = -0.12 * Math.sin(clamp01((t - 3.0) / 3.0) * Math.PI);
      } else if (t < 9.4) {
        // L2：血海显露，阴风扑面站立不稳
        w.y = 0;
        w.tiltX = -0.08 + 0.04 * Math.sin(t * 6);
        w.tiltZ = 0.05 * Math.sin(t * 5);
      } else if (t < 12.4) {
        // L3：浪脊上舔、大石浮起，晚宁向后侧仰倒（tiltX+tiltZ 合成，屏幕上一眼看出在倒下去）
        const u = easeOut(clamp01((t - 9.4) / 3.0));
        w.tiltX = -0.5 * u;
        w.tiltZ = -0.36 * u;
        w.y = -0.14 * u;
      } else if (t < 15.4) {
        // L4：小武扑到攥住衣角，小腿没入血面，身体微微后仰吊着，腰以上全露在血面上
        const u = easeOut(clamp01((t - 12.4) / 3.0));
        w.tiltX = lerp(-0.5, -0.16, u);
        w.tiltZ = lerp(-0.36, -0.1, u);
        w.y = lerp(-0.14, -0.24, u);
      } else if (t < 18.4) {
        // L5：回头特写——正身微倾悬在暗红血面上，正脸对着他看他一眼「别跟来」
        const u = (t - 15.4) / 3.0;
        w.tiltX = lerp(-0.16, -0.1, u);
        w.tiltZ = lerp(-0.1, -0.06, u);
        w.y = lerp(-0.24, -0.32, u);
      } else if (t < 20.8) {
        // L6：吸力拽脚踝，身体猛被拽歪往下拖沉
        const u = easeOut(clamp01((t - 18.4) / 2.4));
        w.tiltX = lerp(-0.1, -0.65, u);
        w.tiltZ = lerp(-0.06, -0.62, u);
        w.y = lerp(-0.32, -1.05, u);
      } else {
        // L7：脱手横着栽进血池深处，被血池液面真实遮挡
        const u = clamp01((t - 20.8) / 2.0);
        w.tiltX = lerp(-0.68, -1.0, u);
        w.tiltZ = lerp(-0.6, -1.15, u);
        w.y = lerp(-1.05, -3.6, u * u);
        if (t >= 22.8) w.visible = false;
      }

      // 小武：0~12.4s 在后方惊呆往前抢，12.4s 猛扑到血坑南岸边缘（血坑外沿，不踩血面！）
      const pRush = easeOut(clamp01((t - 12.4) / 1.0));
      cinemaPose.player.x = lerp(1.4, CRX + 0.58, pRush);
      cinemaPose.player.z = lerp(-32.2, CRZ + 3.35, pRush);

      // 血坑、浮块、血浪参数
      cinemaPose.bloodPit = clamp01((t - 3.0) / 4.2); // 3.0~7.2s 崩开成 8 米宽血坑
      cinemaPose.crackOpen = cinemaPose.bloodPit;
      cinemaPose.rocksUp = easeOut(clamp01((t - 3.2) / 3.8)); // 大碎石崩起并进入悬浮
      if (t < 3.0) cinemaPose.ringRed = lerp(0.2, 0.4, clamp01(t / 3));
      else if (t < 9.4) cinemaPose.ringRed = lerp(0.4, 0.85, (t - 3.0) / 6.4);
      else if (t < 18.4) cinemaPose.ringRed = lerp(0.85, 0.95, (t - 9.4) / 9.0);
      else if (t < 21.8) cinemaPose.ringRed = lerp(0.95, 1.0, (t - 18.4) / 3.4);
      else cinemaPose.ringRed = lerp(1.0, 0.6, clamp01((t - 21.8) / 2.2));

      if (t < 9.4) cinemaPose.bloodErupt = lerp(0.2, 0.55, clamp01((t - 3.0) / 6.4));
      else if (t < 12.4) cinemaPose.bloodErupt = lerp(0.55, 1.15, (t - 9.4) / 3.0); // 浪脊往上舔
      else if (t < 18.4) cinemaPose.bloodErupt = lerp(0.6, 0.8, (t - 12.4) / 6.0);
      else if (t < 20.8) cinemaPose.bloodErupt = lerp(0.8, 1.35, (t - 18.4) / 2.4); // 潮头高拱吸力拽人
      else if (t < 21.9) cinemaPose.bloodErupt = lerp(1.35, 1.85, (t - 20.8) / 1.1); // 吞没爆浪高峰
      else cinemaPose.bloodErupt = lerp(1.85, 0.65, clamp01((t - 21.9) / 2.1)); // 余浪与红雨回落

      // 衣角：L4（12.4s）被小武攥在指尖手边 -> L6 绷紧外滑 -> L7（20.8s）脱手旋转坠入血池
      if (t >= 12.4 && t < 23.0) {
        cinemaPose.cloth.visible = true;
        if (t < 18.4) {
          const u = (t - 12.4) / 6.0;
          cinemaPose.cloth.x = lerp(CRX + 0.42, CRX + 0.34, u);
          cinemaPose.cloth.z = lerp(CRZ + 2.78, CRZ + 2.58, u);
          cinemaPose.cloth.y = 1.32 + Math.sin(t * 13) * 0.025;
          cinemaPose.cloth.rot = Math.sin(t * 8) * 0.2;
        } else if (t < 20.8) {
          const u = (t - 18.4) / 2.4;
          cinemaPose.cloth.x = lerp(CRX + 0.34, CRX + 0.26, u);
          cinemaPose.cloth.z = lerp(CRZ + 2.58, CRZ + 2.2, u);
          cinemaPose.cloth.y = lerp(1.32, 1.22, u) + Math.sin(t * 20) * 0.035;
          cinemaPose.cloth.rot = lerp(0.1, 0.5, u);
        } else {
          const u = (t - 20.8) / 2.2;
          cinemaPose.cloth.x = lerp(CRX + 0.26, CRX, u);
          cinemaPose.cloth.z = lerp(CRZ + 2.2, CRZ + 0.6, u);
          cinemaPose.cloth.y = lerp(1.2, -1.8, u * u);
          cinemaPose.cloth.rot = t * 5.2;
        }
      }
      break;
    }

    case 'sisterAnchored': {
      // 晚姝在血坑东南侧被金链拽跪；背景里血坑、浮块、血雾与旧城门同框，小武在血坑边
      const push = easeOut(clamp01(t / 1.8));
      setCam(lerp(WSH0.x - 2.9, WSH0.x - 3.3, push), lerp(1.85, 1.6, push), lerp(WSH0.z + 4.2, WSH0.z + 3.5, push), WSH0.x - 0.5, lerp(1.05, 0.8, push), WSH0.z - 0.3, t > 0.5 && t < 1.5 ? 0.012 : 0);
      cinemaPose.player.x = CRX + 1.3; cinemaPose.player.z = CRZ + 3.2;
      cinemaPose.wanning.visible = false; // 晚宁已坠血海
      cinemaPose.qingwu.x = -9.5; cinemaPose.qingwu.z = -44.2; cinemaPose.qingwu.y = 0; cinemaPose.qingwu.tiltX = 0;
      cinemaPose.ringRed = 0.9;
      cinemaPose.bloodPit = 1;
      cinemaPose.crackOpen = 1;
      cinemaPose.rocksUp = 1;
      cinemaPose.bloodErupt = 0.65;
      const s = cinemaPose.wanshu;
      if (t < 0.5) {
        const u = easeOut(clamp01(t / 0.5));
        s.x = lerp(WSH0.x, WSH0.x - 1.5, u);
        s.z = lerp(WSH0.z, WSH0.z - 1.5, u); // 朝西北血坑方向猛扑
        s.tiltX = 0.38 * u;
      } else {
        const back = easeOut(clamp01((t - 0.5) / 0.45));
        s.x = lerp(WSH0.x - 1.5, WSH0.x - 0.15, back);
        s.z = lerp(WSH0.z - 1.5, WSH0.z - 0.15, back);
        s.tiltX = lerp(0.38, 0.48, back);
        s.y = -0.34 * back;
        s.tremble = 0.03;
      }
      break;
    }

    case 'stairOpen': {
      const u = easeOut(clamp01(t / 3.5));
      setCam(lerp(CRX + 8.6, CRX + 7.6, u), lerp(4.2, 4.5, u), lerp(CRZ + 9.4, CRZ + 8.6, u), CRX + 0.6, lerp(1.0, 0.9, u), CRZ + 1.0, 0);
      cinemaPose.player.x = CRX + 3.9; cinemaPose.player.z = CRZ + 3.5; // 站在台阶东侧外侧，不被石阶挡住
      cinemaPose.wanning.visible = false;
      cinemaPose.qingwu.x = lerp(-9.5, -3.6, easeOut(clamp01(t / 4)));
      cinemaPose.qingwu.z = lerp(-44.2, CRZ + 4.4, easeOut(clamp01(t / 4)));
      cinemaPose.qingwu.y = 0;
      cinemaPose.qingwu.tiltX = 0;
      cinemaPose.ringRed = 0.85;
      cinemaPose.bloodPit = 1;
      cinemaPose.crackOpen = 1;
      cinemaPose.rocksUp = 1;
      cinemaPose.bloodErupt = 0.6;
      const s = cinemaPose.wanshu;
      s.x = WSH0.x - 0.15; s.z = WSH0.z - 0.15;
      s.tiltX = 0.42; s.y = -0.28; s.tremble = t < 2 ? 0.018 : 0.004;
      cinemaPose.stairOpen = easeOut(clamp01((t - 1.6) / 4.2));
      break;
    }
    default:
      break;
  }
}

function fireShotFx(shot) {
  for (const fx of shot.fx || []) {
    if (fx.atTime) continue;
    playFxOne(fx);
  }
}

function playFxOne(fx) {
  const y = terrainHeight(fx.x, fx.z) + (fx.yOff || 0);
  const opts = { x: fx.x, z: fx.z, y, duration: fx.dur };
  if (fx.fromAnchor) { opts.fromX = fx.x - 1.35; opts.fromZ = fx.z - 0.9; opts.fromY = y; }
  if (fx.fromPlayer) {
    const { peekPlayerState } = cinemaDeps;
    const s = peekPlayerState ? peekPlayerState() : null;
    if (s?.pos) { opts.fromX = s.pos.x; opts.fromZ = s.pos.z; opts.fromY = s.pos.y; }
  }
  playStoryFx(fx.id, opts);
}

const cinemaDeps = { peekPlayerState: null };
export function bindCh7CinemaDeps(deps) { Object.assign(cinemaDeps, deps || {}); }

export function ch7CinemaLineIndex() {
  const shot = ch7Cinema.shots[ch7Cinema.shotIndex];
  if (!shot || !shot.lines.length) return 0;
  return Math.max(0, Math.min(shot.lines.length - 1, Math.floor(((ch7Cinema.shotT + 0.002) / shot.dur) * shot.lines.length)));
}

export function ch7CinemaView() {
  if (!ch7Cinema.active) return { active: false, rev: ch7Cinema.rev };
  const shot = ch7Cinema.shots[ch7Cinema.shotIndex];
  const idx = ch7CinemaLineIndex();
  return {
    active: true,
    rev: ch7Cinema.rev,
    line: shot?.lines[idx] || { name: '', text: '', portrait: '' },
    shotIndex: ch7Cinema.shotIndex,
    shotCount: ch7Cinema.shots.length,
    isLastLine: idx >= (shot?.lines.length || 1) - 1,
    isLastShot: ch7Cinema.shotIndex >= ch7Cinema.shots.length - 1,
  };
}

function enterShot(i) {
  clearStoryFx();
  ch7Cinema.shotIndex = i;
  ch7Cinema.shotT = 0;
  ch7Cinema.firedDelayed = {};
  ch7Cinema.lastLineIdx = -1;
  fireShotFx(ch7Cinema.shots[i]);
  sampleCurrentPose();
  emit();
}

/** 启动韩戍战后「坠血海」后段实时 3D 过场（needSoulReturn 参数保留兼容但不再造假韩戍镜头）。 */
export function startCh7Cinema({ onFinish = null } = {}) {
  if (ch7Cinema.active) return false;
  ch7Cinema.shots = makeFallShots();
  ch7Cinema.onFinish = onFinish;
  ch7Cinema.active = true;
  ch7Cinema.shotIndex = 0;
  ch7Cinema.shotT = 0;
  ch7Cinema.firedDelayed = {};
  ch7Cinema.lastLineIdx = 0;
  setDialogueInputGuard(() => ch7Cinema.active);
  holdPlayerTalk(true);
  resetPoseBase();
  fireShotFx(ch7Cinema.shots[0]);
  sampleCurrentPose();
  emit();
  return true;
}

export function startCh7FallCinema(opts = {}) {
  return startCh7Cinema(opts);
}

export function tickCh7Cinema(rawDt) {
  if (!ch7Cinema.active) return;
  const dt = Math.min(Math.max(rawDt || 0, 0), 0.15);
  ch7Cinema.shotT += dt;
  const shot = ch7Cinema.shots[ch7Cinema.shotIndex];
  for (let i = 0; i < (shot.fx || []).length; i++) {
    const fx = shot.fx[i];
    if (!fx.atTime || ch7Cinema.firedDelayed[i]) continue;
    if (ch7Cinema.shotT >= fx.atTime) {
      ch7Cinema.firedDelayed[i] = true;
      playFxOne(fx);
    }
  }
  if (ch7Cinema.shotT >= shot.dur) {
    if (ch7Cinema.shotIndex + 1 < ch7Cinema.shots.length) enterShot(ch7Cinema.shotIndex + 1);
    else { finishCh7Cinema({ skipped: false }); return; }
  } else {
    sampleCurrentPose();
    const li = ch7CinemaLineIndex();
    if (li !== ch7Cinema.lastLineIdx) { ch7Cinema.lastLineIdx = li; emit(); }
  }
}

export function advanceCh7Cinema() {
  if (!ch7Cinema.active) return false;
  const shot = ch7Cinema.shots[ch7Cinema.shotIndex];
  const li = ch7CinemaLineIndex();
  if (li < shot.lines.length - 1) {
    ch7Cinema.shotT = Math.min(shot.dur - 0.001, ((li + 1) / shot.lines.length) * shot.dur + 0.02);
    ch7Cinema.lastLineIdx = ch7CinemaLineIndex();
    sampleCurrentPose();
    emit();
    return true;
  }
  if (ch7Cinema.shotIndex + 1 < ch7Cinema.shots.length) {
    enterShot(ch7Cinema.shotIndex + 1);
    return true;
  }
  return finishCh7Cinema({ skipped: false });
}

export function skipCh7Cinema() {
  return finishCh7Cinema({ skipped: true });
}

export function finishCh7Cinema({ skipped = true } = {}) {
  if (!ch7Cinema.active) return false;
  const done = ch7Cinema.onFinish;
  lastEndedAt = Date.now();
  ch7Cinema.active = false;
  ch7Cinema.shots = [];
  ch7Cinema.shotIndex = 0;
  ch7Cinema.shotT = 0;
  ch7Cinema.onFinish = null;
  resetPoseBase();
  clearStoryFx();
  setDialogueInputGuard(null);
  holdPlayerTalk(false);
  emit();
  try {
    done?.({ skipped });
  } catch (err) {
    console.error('[ch7Cinema] onFinish error', err);
  }
  return true;
}
