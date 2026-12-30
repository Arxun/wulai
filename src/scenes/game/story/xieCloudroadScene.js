import { combat } from '../stores/combatStore';
import { publicUrl } from '../../../lib/publicUrl';
import { giveRelic, hasRelic } from './relics';

/**
 * 谢孤鸿在第六程云海长路（天都峰山门外）现身传功小剧场：
 * - 立牌真实出现在山门外路边（不跟晚宁/青芜重叠），正脸随 <Stand> 自动面向玩家；
 * - 台词明确交代他怎么来的：夜市落幕后暗中一路尾随上山护送 + 避开道人行接引人（不合拍怕惹事）+ 不肯进天都观，只肯在山门外等；
 * - 陨石天降《引星诀》若第 5 章未参悟，在此由他亲口点破册中夹层并当场传授（交代一生最多十回的功力限制）；
 * - 锐金诀《锐金劲》若未学，也在此一并传授并亲口点破「护体 + 锐金同开更易暴击」；
 * - 奖励在剧情播完 after（或 Esc 强关后下一 tick 防吞兜底）统一授予，持久旗标入档不重复发。
 */

const XIE_FACE = publicUrl('/portraits/xie/xie.jpg');
const XIAOWU_FACE = publicUrl('/portraits/xiaowu/expr-calm.jpg');

export const XIE_CLOUDROAD_PNG = publicUrl('/portraits/xie/xie-stand.png');

/** 已实测净空且无遮挡位置：云海长路落点右前方路侧平地（路牌前侧方、不被路牌挡），距晚宁 6.2m、青芜 6.1m */
export const XIE_CLOUDROAD_STAND = Object.freeze({ x: 3.6, z: 92.5, height: 1.82 });

export const XIE_CLOUDROAD_HOTSPOT_ID = 'xieCloudroadChat';

function bubble(id, name, portrait, text) {
  return { id, name, portrait, text, aside: '', marks: null, scriptId: id, choices: null };
}

export function buildXieCloudroadLearnLines(needMeteorOrUnused = true, needRuijin = true) {
  void needMeteorOrUnused; // 保留参数兼容旧调用；引星诀不在此传授
  const lines = [
    bubble('xie-road-narr-1', '旁白', '', '道旁的老松后头转出个人来，肩头落着松针，腰后酒葫芦一晃一晃。他抬手拍了拍衣摆上的土，冲你咧嘴一笑。'),
    bubble('xie-road-xw-1', '小武', XIAOWU_FACE, '谢前辈？您怎么在这儿——您怎么也跟到天都峰山门外了？'),
    bubble('xie-road-xie-1', '谢孤鸿', XIE_FACE, '你从夜市出来，前脚刚迈出门槛，我后脚就混在散摊的人堆里溜出来了。夜市是收了，可天都观那头正闭观核名册呢，我知道你们要去哪儿。'),
    bubble('xie-road-xie-2', '谢孤鸿', XIE_FACE, '两个丫头片子加上你一个愣头青，一头扎进人家的山门，我喝着我的酒都喝不踏实——就远远吊在你们后头，一路跟上了山。'),
    bubble('xie-road-xw-2', '小武', XIAOWU_FACE, '那刚才在山脚怎么没瞧见您？'),
    bubble('xie-road-xie-3', '谢孤鸿', XIE_FACE, '接引你们那位道人行头太扎眼，我在老松林子里躲着呢。我跟他师父那辈就有点不对付，照了面三句话准呛起来——等他跟你们交代完走了，我才绕到前头路口等你们。'),
    bubble('xie-road-xie-4', '谢孤鸿', XIE_FACE, '再说，天都观里规矩多，我又没帖子，进去了反倒给你们添事。就在这道山门外把话交代清楚，观里头的事你们自己拿主意。'),
  ];

  // 陨石天降不再由谢孤鸿传授：老谢只指点一句观星台古星盘的线索，教不了那天外陨火
  lines.push(
    bubble('xie-road-clue-xie', '谢孤鸿', XIE_FACE, '对了，再多嘴一句：进了外院别光急着找名册。观星台上镇着一块老星盘，我早些年听人提过，说那是五十年前天上掉下来的东西封在里面——你掌心那枚印要是认它，自己去瞧瞧。那路引星的门道我可学不来，也没本事教你。'),
  );

  if (needRuijin) {
    lines.push(
      bubble('xie-road-xie-8', '谢孤鸿', XIE_FACE, '第二件事，把手伸出来——我试试你腕力。夜市出来这一路，架子是长了些，可劲还浮在皮肉外头，砍进去不留根。'),
      bubble('xie-road-narr-2', '旁白', '', '他两根手指搭上你手腕，一股又细又利的气息顺着胳膊直往上走，像烧热的针过了一遍凉水。'),
      bubble('xie-road-xie-9', '谢孤鸿', XIE_FACE, '这套锐金劲收好，运起来刀锋见风就硬。再教你个搭伙的笨法子：先把「金刚护体」那层硬壳子运起来，再开「锐金诀」。'),
      bubble('xie-road-xie-10', '谢孤鸿', XIE_FACE, '外头有壳替你挨刀，里头的狠劲才敢放开手脚使。两诀一块儿转，剑剑更容易见血见红——这句白送你，别往外传。'),
      bubble('xie-road-xw-5', '小武', XIAOWU_FACE, '先护住自己，再下狠手。谢前辈，这份情我记下了。'),
    );
  }

  lines.push(
    bubble('xie-road-end-xw', '小武', XIAOWU_FACE, '那您接下来去哪儿？跟我们一起上山吗？'),
    bubble('xie-road-end-xie', '谢孤鸿', XIE_FACE, '不去不去，看见那白玉石牌坊我就头疼。我在山下找个老相识的茶寮蹲几天，喝两盅酒。等你们把名册的事问明白了，下山来喊我一声，酒钱你们付。'),
  );
  return lines;
}

/** 幂等授予补传奖励（引星诀+3陨星令、锐金诀，按未学项发放） */
export function grantXieCloudroadRewards(ch, combatLike = combat) {
  if (!ch || !ch.picked) return [];
  if (ch.picked.xieCloudroadGranted) return [];
  const got = [];
  // 陨石天降不归谢孤鸿传授：这里只传他自己的锐金诀
  if (!hasRelic('skillRuijin') && !ch.picked.ruijinSceneDone) {
    giveRelic('skillRuijin');
    ch.picked.ruijinSceneDone = true;
    got.push('锐金诀');
  }
  ch.picked.xieCloudroadGranted = true;
  if (got.length && combatLike) {
    combatLike.toast = `谢孤鸿山门传功 · 习得${got.join('、')}（陨石天降须往观星台古星盘参悟）`;
    combatLike.toastAge = 4.2;
  }
  return got;
}

/** 立牌是否应出现在 ch6-cloudroad 路边 */
export function shouldShowXieStandOnCloudroad(ch) {
  return Boolean(ch?.qflags?.xiePresentOnRoad) && !ch?.picked?.xieRoadFarewellDone;
}

/** 玩家在立牌旁点「谢孤鸿」告别闲聊：两三句短话后他动身去山下茶寮（立牌隐去） */
export function interactXieCloudroadFarewell(ch, playFn) {
  const lines = [
    bubble('xie-bye-1', '谢孤鸿', XIE_FACE, '还不进去？站在山口吹风，天都观的门槛可不比山外的平。'),
    bubble('xie-bye-xw', '小武', XIAOWU_FACE, '谢前辈，方才您的话我都记牢了。您在山下保重。'),
    bubble('xie-bye-2', '谢孤鸿', XIE_FACE, '行了行了，我又不是头一回来这山脚下。喝完这葫芦就去山下茶寮寻个角落打盹——你只管往上走，别替我分心。'),
  ];
  if (typeof playFn === 'function') {
    playFn(lines, () => {
      if (!ch.qflags) ch.qflags = {};
      ch.qflags.xiePresentOnRoad = false;
      ch.picked.xieRoadFarewellDone = true;
    });
  } else {
    if (!ch.qflags) ch.qflags = {};
    ch.qflags.xiePresentOnRoad = false;
    ch.picked.xieRoadFarewellDone = true;
  }
}
