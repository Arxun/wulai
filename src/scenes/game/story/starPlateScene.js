import { combat } from '../stores/combatStore';
import { publicUrl } from '../../../lib/publicUrl';
import { giveRelic, giveMeteorTokens, hasRelic } from './relics';

/**
 * 第 6 章天都观外院「观星台 · 古星图石盘」专属参悟小剧场（习得术法「陨石天降」的唯一正式渠道）：
 * - 玩家主动走到观星台旧碑旁的古星图石盘前交互触发（非挂机自动弹出）；
 * - 三人对手戏：晚宁识古篆点破五十年前「星堕」封星盘来历；小武触碰引动禁制星力暴走；青芜护人急切；
 * - 小武掌心「山印」反客为主，亲自以山印镇住逆行星轨自悟引星古法——不靠任何师父传授；
 * - 石盘被金光擦亮的古篆揭示「一生十回」代价；震开的石座暗格露出前人封存的 3 枚旧陨星令（媒介来历交代）；
 * - 剧场进行时石盘两侧显示晚宁/青芜临时立牌（结束自动隐去），奖励播完授予并带 Esc 防吞补发。
 */

const WANNING_FACE = publicUrl('/portraits/wanning/wanning.jpg');
const QINGWU_FACE = publicUrl('/portraits/qingwu/qingwu.jpg');
const XIAOWU_FACE = publicUrl('/portraits/xiaowu/expr-calm.jpg');

export const WANNING_STAND_PNG = publicUrl('/portraits/wanning/wanning-stand.png');
export const QINGWU_STAND_PNG = publicUrl('/portraits/qingwu/qingwu-stand.png');

/** 古星图石盘位置（观星台旧碑东北侧 4m 处平地，已验证不卡碰撞、离现有热点 ≥3.5m） */
export const STAR_PLATE_POS = Object.freeze({ x: -32.5, z: -14.8 });
/** 参悟剧场期间晚宁、青芜站在石盘两侧的对位立牌坐标（均在石盘旁 3.8m，已验证无碰撞） */
export const STAR_PLATE_COMPANIONS = Object.freeze({
  wanning: Object.freeze({ x: -32.5, z: -18.6 }),
  qingwu: Object.freeze({ x: -32.5, z: -11.0 }),
});

export const STAR_PLATE_SPOT_ID = 'observatoryStarPlate';

function bubble(id, name, portrait, text) {
  return { id, name, portrait, text, aside: '', marks: null, scriptId: id, choices: null };
}

export function buildStarPlateLearnLines() {
  return [
    bubble('sp-narr-1', '旁白', '', '观星台旧碑后头几丈远，搁着一座半人高的青石圆台。台面刻着密密麻麻的星点连线，三道暗金铜环把盘面箍得死紧，环上全是磨得发亮的手印。'),
    bubble('sp-qw-1', '青芜', QINGWU_FACE, '哇，这石盘子上的道道会发光！小武你看，这星星怎么跟咱们夜里瞧见的不一样，像是倒过来排的。'),
    bubble('sp-wan-1', '晚宁', WANNING_FACE, '别上手碰。……这不是看天象的星图。边上刻的是「镇星」「封隙」，是五十年前封住那颗掉下来的东西用的镇盘。'),
    bubble('sp-xw-1', '小武', XIAOWU_FACE, '五十年前……观星台旧碑上写「五十年一人」，原来镇的不只是名册，还有天上掉下来的这东西。'),
    bubble('sp-wan-2', '晚宁', WANNING_FACE, '小武？你手里——你掌心的印怎么自己亮了！'),
    bubble('sp-narr-2', '旁白', '', '小武只是把手靠近盘沿想看看那些古篆，掌心那枚山印忽然烫得像块烙铁。金光顺着指尖一下窜进三道铜环——咔的一声，最外一道铜环硬生生震开了半寸！'),
    bubble('sp-narr-3', '旁白', '', '下一瞬，青石盘面上几百颗星点疯了一样倒转起来。一道暗红色的光柱从盘心直冲上天，滚烫的风压扑面而来，地上的碎石都跟着浮了半尺高！'),
    bubble('sp-qw-2', '青芜', QINGWU_FACE, '小武！你的手被吸在上面了！快松开——晚宁姐，我拉不开，这风跟刀子似的！'),
    bubble('sp-narr-4', '旁白', '', '青芜扑上来拉你的袖子，被一股热浪硬生生掀退了两步。你觉得整条右臂像塞了一炉烧红的炭，那股蛮力顺着胳膊直往心口撞。'),
    bubble('sp-wan-3', '晚宁', WANNING_FACE, '小武，听我说！别跟它对着拔——它是被你的山印引醒的！你用请山台上那口气去压它，把它往你自己的印里带！'),
    bubble('sp-xw-2', '小武', XIAOWU_FACE, '……好。我请过山，还镇不住你一颗掉下来的石头？'),
    bubble('sp-narr-5', '旁白', '', '你咬住牙，不往外拽，反而把掌心那道山纹整个贴进盘面。金光从你掌心里一层层漫出来，像山脊压住潮水——先前还疯转的星轨，竟一根一根慢了下来，顺着你的金光重新排好。'),
    bubble('sp-narr-6', '旁白', '', '冲天而起的暗红光柱收拢成一颗拳头大的火核，悬在你掌心上方缓缓打转。你没躲，五指一拢，将它整个攥进了手心。'),
    bubble('sp-narr-7', '旁白', '', '那一瞬间，星图的走法在你脑子里全通了：不是把一整颗星拽下来，是把那一缕封了五十年的天外陨火收进气海，要用的时候，一口气推出去——「陨石天降」四个字，自己在你心里立住了。'),
    bubble('sp-narr-8', '旁白', '', '石盘彻底静了下来。盘沿被方才的金光擦过，一行原本被黑垢盖住的细小古篆慢慢亮了起来。'),
    bubble('sp-wan-4', '晚宁', WANNING_FACE, '借星力者，以身为引，星力蚀骨……你们听，上面写的是：一生十回，多一回，经脉俱焚。小武，这是古碑上刻死的规矩，这招一辈子只能使十回！'),
    bubble('sp-qw-3', '青芜', QINGWU_FACE, '一生才十回啊……你可得拿命省着点！刚才差点把我魂都吓飞了，以后使之前先想想我和晚宁姐。'),
    bubble('sp-narr-9', '旁白', '', '青芜话音刚落，石座底下咔地弹开一道暗格——方才那一震把封死的机簧震松了。暗格里垫着褪色的红布，端端正正摆着三枚暗红色铁铸的旧符牌。'),
    bubble('sp-narr-10', '旁白', '', '晚宁弯腰从红布上拈起一枚，凑到眼前借着天光看了一眼。'),    bubble('sp-wan-5', '晚宁', WANNING_FACE, '你们看，背面刻着跟石盘一样的星纹，还有「陨星令」三个字……是前人用那颗星剩下的铁料铸好留在这里的。先收着这三枚，往后要用，再想法子铸新的。'),
    bubble('sp-xw-3', '小武', XIAOWU_FACE, '明白。十回，一回是一回的用处——该砸碎什么的时候，它才配落地。'),
  ];
}

/** 幂等授予观星台自悟奖励：skillYinxing + 3 枚旧陨星令（首次），写持久旗标，关闭临时立牌 */
export function grantStarPlateMeteor(ch, combatLike = combat) {
  if (!ch || !ch.picked) return false;
  if (ch.picked.starPlateGranted) return false;
  const firstLearn = giveRelic('skillYinxing');
  if (firstLearn) giveMeteorTokens(3);
  ch.picked.yinxingSceneDone = true; // 兼容旧总完成旗标
  ch.picked.starPlateGranted = true;
  if (ch.qflags) ch.qflags.starPlateSceneOn = false;
  if (combatLike) {
    combatLike.toast = `观星台引星自悟 · 习得术法「陨石天降」（6）${firstLearn ? '，得旧陨星令 ×3' : ''}`;
    combatLike.toastAge = 4.8;
  }
  return true;
}

/** 主动触发观星台参悟小剧场（仅未习得时） */
export function startStarPlateEvent(ch, playFn, combatLike = combat) {
  if (!ch || !ch.picked) return false;
  if (ch.picked.starPlateGranted || hasRelic('skillYinxing')) return false;
  ch.picked.starPlateSceneStarted = true;
  if (!ch.qflags) ch.qflags = {};
  ch.qflags.starPlateSceneOn = true; // 石盘旁亮起晚宁/青芜同场立牌
  if (typeof playFn === 'function') {
    playFn(buildStarPlateLearnLines(), () => grantStarPlateMeteor(ch, combatLike));
  } else {
    grantStarPlateMeteor(ch, combatLike);
  }
  return true;
}
