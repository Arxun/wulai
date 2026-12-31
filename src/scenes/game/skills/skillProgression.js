/**
 * 技能随剧情推进习得与升级领悟的运行时调度（纯 JS，不 import chapter1，由挂载组件传入 chapter）。
 *
 * 覆盖三件事：
 * 1. 等级自动领悟播报：每次跨越门槛等级时合并弹一条「升级！新领悟：……」，读档/初次挂载不补弹旧账；
 * 2. 金刚护体 + 锐金诀首次双开轻提示（实际暴击加成在 combatStore.rollPlayerHit 内置生效）；
 * 3. 剧情习得两段短演出：
 *    - 《引星诀残页》：第五程夜市主线落幕（chapter.CH05_market_closed）后，安静时触发一次，
 *      习得「陨石天降」并附赠 3 枚陨星令（首次）；
 *    - 谢孤鸿补传「锐金诀」：第五程夜市落幕后，进入第六章地界（或后续山野地图）且安静时触发一次，
 *      习得「锐金诀」，并由谢孤鸿亲口点破「护体 + 锐金同开更易暴击」的搭配。
 * 奖励均在剧情开播瞬间原子发放并写入 chapter.picked 持久旗标：读档入档，Esc 跳对话也绝不丢、绝不重复发。
 */
import { combat, world, dualInnerResonanceActive } from '../stores/combatStore';
import { story, playLines as defaultPlayLines } from '../story/storyStore';
import { giveRelic, giveMeteorTokens, hasRelic } from '../story/relics';
import { buildXieCloudroadLearnLines, grantXieCloudroadRewards } from '../story/xieCloudroadScene';
import { grantStarPlateMeteor } from '../story/starPlateScene';
import { getMonsterPack } from '../monsters/pack';
import { MONSTER_KINDS } from '../monsters/kinds';
import { vehicle } from '../vehicles/runtime';
import { publicUrl } from '../../../lib/publicUrl';
import { listLevelUnlockSkills } from './skillUnlocks';
import { showSkillLearnToast } from '../ui/skillLearnToastStore';

const XIAOWU_FACE = publicUrl('/portraits/xiaowu/expr-calm.jpg');
const XIE_FACE = publicUrl('/portraits/xie/xie.jpg');


function bubble(id, name, portrait, text) {
  return { id, name, portrait, text, aside: '', marks: null, scriptId: id, choices: null };
}

export function buildYinxingLearnLines() {
  return [
    bubble('narr', '旁白', '', '歇脚时解开包袱，谢孤鸿给的那本旧册子散了线，夹层里滑出一张薄纸，打着旋儿落在膝盖上。纸上拿炭条画着一颗往下掉的星，线条压得很重。'),
    bubble('xiaowu', '小武', XIAOWU_FACE, '引星……字是他的。老头子把这么一页纸藏在书脊里，也不吱一声。'),
    bubble('narr', '旁白', '', '纸角一行小楷：「星力烈，非人身能连承。以天外铁画令，令毁则力至。持令不过十五，多藏无益。」薄纸在掌心忽然一烫，自行折成三面暗红色的铁符。'),
    bubble('xiaowu', '小武', XIAOWU_FACE, '好家伙，拿符替人挨雷。行，回头找块空地试试深浅。'),
  ];
}

/** 谢孤鸿亲授回旋斩：轻松有梗，顺带把「德玛西亚的盖伦」这个出处由他自己认领。 */
export function buildXieWhirlLearnLines() {
  return [
    bubble('narr', '旁白', '', '刚得闲歇口气，背后有人拿剑鞘敲了敲石头。谢孤鸿不知什么时候晃了过来，酒葫芦挂在腕上，剑连拔都没拔。'),
    bubble('xie', '谢孤鸿', XIE_FACE, '光会直来直去地抡，真叫四五个人围上来，你手先酸了。来，前辈再教你一手省事的。'),
    bubble('narr', '旁白', '', '他往空地当中一站，脚尖一碾，连人带剑滴溜溜转开，越转越快，衣摆扫出一圈风声。末了脚尖停住，人也稳稳立住，只有葫芦口洒出两滴酒。'),
    bubble('xiaowu', '小武', XIAOWU_FACE, '……就这么转圈？'),
    bubble('xie', '谢孤鸿', XIE_FACE, '就这么转。刀随身走，脚跟别软，转圆了谁都近不了你的身。练顺手了喊一嗓子更带劲——来，跟我喊，德玛西亚！'),
    bubble('xiaowu', '小武', XIAOWU_FACE, '德玛……什么？前辈，这四个字我怎么听着不像中原话。'),
    bubble('xie', '谢孤鸿', XIE_FACE, '本来也不是。实话跟你讲，这招是跟德玛西亚的盖伦学的——高鼻深目的一个异乡剑痴，打起架来就爱抡大风车，嘴里翻来覆去念叨德玛西亚。'),
    bubble('xiaowu', '小武', XIAOWU_FACE, '他自己边转边喊？'),
    bubble('xie', '谢孤鸿', XIE_FACE, '喊得震天响，还说这叫什么「审判」。名字起得吓人，拆开看就是转着砍人。我练过两天，劲是好劲，就是口号太吵，我灌口酒压压。'),
    bubble('narr', '旁白', '', '他从怀里摸出一张皱纸塞过来，纸上就画了一个大圆圈，底下歪歪扭扭写了四个字：德玛西亚。'),
    bubble('xie', '谢孤鸿', XIE_FACE, '收好了，自己找空地练去。头一回转晕撞树上，可别赖我。'),
  ];
}

export function buildRuijinLearnLines() {
  return [
    bubble('narr', '旁白', '', '道旁的老松上不知什么时候坐了个人，一条腿悬在枝外晃着，酒葫芦搁在膝头，拔了塞子，风一吹满是酒香。'),
    bubble('xie', '谢孤鸿', XIE_FACE, '小子，打夜市出来这一路，剑还使得动吗？'),
    bubble('xiaowu', '小武', XIAOWU_FACE, '谢前辈？您怎么坐这儿……'),
    bubble('xie', '谢孤鸿', XIE_FACE, '路过讨口酒喝。观里那帮牛鼻子规矩多，我不乐意进门，就在树上坐着。下来，把手伸出来。'),
    bubble('narr', '旁白', '', '他两根手指搭上你手腕，一股又细又利的气顺着胳膊直往上走，像烧热的针过了遍凉水。'),
    bubble('xie', '谢孤鸿', XIE_FACE, '架子是够了，劲还浮在外头，砍进去留不下根。这手锐金劲收好，运起来刀锋见风就硬。'),
    bubble('xie', '谢孤鸿', XIE_FACE, '还有个搭伙的法子，顺带教你：先把金刚护体那层壳子运起来，再开锐金。'),
    bubble('xie', '谢孤鸿', XIE_FACE, '外头有壳替你挨刀，里头的劲才敢往死里放。两诀一块儿转，剑剑更容易见红——这句是白送你的，别提酒钱。'),
    bubble('xiaowu', '小武', XIAOWU_FACE, '先护住自己，再下狠手。我记住了。'),
    bubble('xie', '谢孤鸿', XIE_FACE, '去吧去吧，别杵在树下馋我的酒。'),
  ];
}

const runtime = {
  lastLevel: null,
  lastMapId: null,
  calmSec: 0,
  sceneCooldown: 0,
  resonanceToastDone: false,
};

/**
 * 读档恢复专用：把调度器记录的「上次等级」对齐到存档等级。
 * 避免读档把 combat.level 从旧局改到存档等级时被当成「连升多级」补弹一堆领悟横幅和假升级 toast。
 */
export function syncSkillProgressionAfterLoad(level = combat.level) {
  runtime.lastLevel = Number.isFinite(level) ? level : (combat.level || 1);
  runtime.lastMapId = null;
  runtime.calmSec = 0;
  runtime.sceneCooldown = Math.max(runtime.sceneCooldown, 3.0);
}

export function resetSkillProgressionRuntime() {
  runtime.lastLevel = null;
  runtime.lastMapId = null;
  runtime.calmSec = 0;
  runtime.sceneCooldown = 0;
  runtime.resonanceToastDone = false;
}

function hasLiveBossNearby(monsters) {
  for (const m of monsters || []) {
    if (!m || m.dead || (m.hp != null && m.hp <= 0)) continue;
    if (!(m.bossAi || m.isBoss || MONSTER_KINDS[m.kind]?.boss)) continue;
    // 只挡 28m 内的近身 Boss（远处地图另一头的常驻 Boss 睡觉时不影响玩家领悟剧情）
    const dx = (m.x ?? world.x) - world.x;
    const dz = (m.z ?? world.z) - world.z;
    if (Math.hypot(dx, dz) <= 28) return true;
  }
  return false;
}

function isCalm(ctx) {
  if (story.talkId || story.choices) return false;
  if (world.paused || world.lock || combat.dead || vehicle.inCar) return false;
  if (ctx.inCutscene) return false;
  if (hasLiveBossNearby(ctx.monsters ?? getMonsterPack())) return false;
  return true;
}

/** 剧情结束（after 回调）才正式授予回旋斩；授予幂等且写持久旗标。 */
function grantWhirlFromXie(chapter) {
  if (chapter.picked.xieWhirlGranted) {
    chapter.xieGone = true;
    return;
  }
  chapter.picked.xieWhirlGranted = true;
  giveRelic('skillWhirl');
  chapter.xieGone = true; // 教完回旋斩后才隐去，此前一直在松下显形候着
  combat.toast = '谢孤鸿传授 · 习得外功「回旋斩」（E）';
  combat.toastAge = 4.8;
}

/**
 * 每 0.2s 调用一次（由 SkillProgressionWatcher 驱动，也可单测直接调用）。
 * ctx: { chapter, mapId, monsters?, playLines?, inCutscene? }
 */
export function tickSkillProgression(dt = 0.2, ctx = {}) {
  const chapter = ctx.chapter;
  if (!chapter || !chapter.picked) return;

  // 回旋斩防吞兜底：若玩家在传功剧情中途 Esc 强关（after 未执行），关闭后自动补发；正常播完则由 after 当场授予
  if (chapter.picked.xieWhirlSceneDone && !chapter.picked.xieWhirlGranted && !story.talkId && !story.choices) {
    grantWhirlFromXie(chapter);
  }

  // 谢孤鸿山门外补传防吞兜底：若玩家在传功对话中途 Esc 强关（after 未执行），关闭后下一 tick 自动补发
  if (chapter.picked.xieCloudroadSceneDone && !chapter.picked.xieCloudroadGranted && !story.talkId && !story.choices) {
    grantXieCloudroadRewards(chapter);
  }

  // 观星台参悟防吞兜底：Esc 中途强关后下一 tick 补发陨石天降并收起临时立牌
  if (chapter.picked.starPlateSceneStarted && !chapter.picked.starPlateGranted && !story.talkId && !story.choices) {
    grantStarPlateMeteor(chapter);
  }

  // 1) 等级自动领悟合并播报
  const lv = combat.level || 1;
  if (runtime.lastLevel == null) {
    runtime.lastLevel = lv;
  } else if (lv !== runtime.lastLevel) {
    const prev = runtime.lastLevel;
    runtime.lastLevel = lv;
    if (lv > prev) {
      const learned = listLevelUnlockSkills().filter((s) => s.level > prev && s.level <= lv);
      if (learned.length) {
        combat.toast = `升级！新领悟武学：${learned.map((s) => s.name).join('、')}`;
        combat.toastAge = 4.8;
        for (const sk of learned) {
          showSkillLearnToast({ skillName: sk.name.replace(/（.*）$/, ''), tag: '升级领悟', title: '境 界 精 进', icon: 'uiSkill', color: '#ffd76a', keyLabel: sk.name.match(/（(.*)）/)?.[1] || '已解锁', detail: `升至 Lv.${lv} 自动领悟 · 已可在战斗中使用` });
        }
      }
    }
  }

  // 2) 金刚护体 + 锐金诀首次双开轻提示（避开已有 toast 时再弹，不抢别的提示）
  if (!runtime.resonanceToastDone && dualInnerResonanceActive(combat.innerBuffs)) {
    if ((combat.toastAge || 0) <= 0) {
      combat.toast = '金身锐锋 · 金刚护体与锐金诀同开：暴击率 +10%';
      combat.toastAge = 3.2;
      runtime.resonanceToastDone = true;
    }
  }

  // 3) 剧情习得触发
  const mapId = ctx.mapId || '';
  if (mapId !== runtime.lastMapId) {
    runtime.lastMapId = mapId;
    runtime.calmSec = 0;
  }
  runtime.sceneCooldown = Math.max(0, runtime.sceneCooldown - dt);
  if (!isCalm(ctx)) {
    runtime.calmSec = 0;
    return;
  }
  runtime.calmSec += dt;
  if (runtime.calmSec < 2.2 || runtime.sceneCooldown > 0) return;
  if (!mapId || ctx.drill) return; // 试招模式不自动弹传功小剧场，免得打断试招

  const play = ctx.playLines || defaultPlayLines;
  const marketClosed = chapter.CH05_market_closed === true;

  // 3) 谢孤鸿亲授回旋斩：在松间石阶本人尚未隐去（mapId === 'songjie' 且未 xieGone）时，拿到口诀后非切磋、非战斗安静触发；剧情结束才授予
  if (
    mapId === 'songjie'
    && !chapter.xieGone
    && hasRelic('creed')
    && !hasRelic('skillWhirl')
    && !chapter.picked.xieWhirlSceneDone
    && !(Number(chapter.xieSpar || 0) > 0)
  ) {
    chapter.picked.xieWhirlSceneDone = true;
    runtime.sceneCooldown = 4;
    runtime.calmSec = 0;
    play(buildXieWhirlLearnLines(), () => grantWhirlFromXie(chapter));
    return;
  }

  // （原第 5 章歇脚自动参悟《引星诀》已按拍板撤销：陨石天降统一在观星台古星图石盘主动触发专属剧情参悟）

  // 3b) 谢孤鸿在第六程云海长路（天都峰山门外）现身补传：立牌在场、亲口交代来路；引星诀未学也一并在此传授
  const needRuijinOnRoad = !hasRelic('skillRuijin') && !chapter.picked.ruijinSceneDone;
  if (marketClosed && mapId === 'ch6-cloudroad' && !chapter.ch5DaozhiPresent && needRuijinOnRoad && !chapter.picked.xieCloudroadSceneDone) {
    chapter.picked.xieCloudroadSceneDone = true;
    if (!chapter.qflags) chapter.qflags = {};
    chapter.qflags.xiePresentOnRoad = true; // 先让老谢立牌站在山门外右侧路边，再播他的对话
    runtime.sceneCooldown = 4;
    runtime.calmSec = 0;
    play(buildXieCloudroadLearnLines(false, needRuijinOnRoad), () => grantXieCloudroadRewards(chapter));
    return;
  }
}
