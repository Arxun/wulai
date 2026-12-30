/**
 * 老周/周伯交互与门牌针线纸鸢拾取提示支线（自 chapter1.js 按域纯抽取的支线模块）。
 * 架构约定：不反向 import chapter1（杜绝循环环与 TDZ）；外部依赖统一由调用方经 deps 运行时透传。
 */
export function createVillageErrandsApi(deps) {
  // 纯搬迁自 chapter1.js：talkZhou（逻辑原样，外部引用经 deps 透传）
  function talkZhou() {
    if (deps.chapter.zhouDone) {
      if (!deps.chapter.picked.zhouRopeTold) {
        deps.chapter.picked.zhouRopeTold = true;
        deps.playLines([
          deps.ch7Bubble('narr', '旁白', '', '老周还在石阶边的货担旁坐着，见你回来，放下手里的活计，在蓑衣上擦了擦手。'),
          deps.ch7Bubble('zhou', '货郎老周', deps.ZHOU_FACE, '那枚平安结你戴好，是用晚姝丫头在我摊上买的那把红绳搓的。剩下这截红绳我也收在筐里，托你捎给晚宁丫头——她姐妹俩在山上走动，平安回来比什么都强。'),
          deps.ch7Bubble('xiaowu', '小武', '', '周叔放心，这平安结和红绳的心意，我都替她带到。'),
        ], null);
        return;
      }
      deps.playLines([
        deps.ch7Bubble('narr', '旁白', '', '老周正低头把货筐里的旧油灯罩摆正，见你经过，抬头笑了笑。'),
        deps.ch7Bubble('zhou', '货郎老周', deps.ZHOU_FACE, '平安结戴着还合手不？别嫌绳子糙。要是见着晚宁丫头，也替我带句话——就说货郎老周还给她留着红绳呢。'),
        deps.ch7Bubble('xiaowu', '小武', '', '好，这话我记下了。周叔你自己下山也当心雾里。'),
      ], null);
      return;
    }
    if (deps.chapter.zhouPass) {
      deps.chapter.zhouPass = false; // 推辞不再永锁：重置后重新委托/等待，盐油热点在 zhouMet 后也已同步恢复可见
      if (deps.chapter.zhouSalt && deps.chapter.zhouOil) deps.playScript('zhou-reward-0');
      else if (deps.chapter.zhouSalt || deps.chapter.zhouOil) deps.playScript('zhou-part-1');
      else deps.playScript('zhou-wait-1');
      return;
    }
    if (!deps.chapter.zhouMet) deps.playScript('zhou-1');
    else if (deps.chapter.zhouSalt && deps.chapter.zhouOil) deps.playScript('zhou-reward-0');
    else if (deps.chapter.zhouSalt || deps.chapter.zhouOil) deps.playScript('zhou-part-1');
    else deps.playScript('zhou-wait-1');
  }

  /** 门牌支线谢礼「霜华杖」（替代原驱雾散）：开播即幂等发放并落 picked 标记，防玩家中途关掉感谢台词丢奖。 */
  function grantDoorPlatesFrost() {
    const ch = deps.chapter;
    if (!ch.picked) ch.picked = {};
    if (ch.picked.doorPlatesFrostGranted) return false;
    ch.picked.doorPlatesFrostGranted = true;
    if (deps.combat.owned.frost) {
      if (deps.gainXp) deps.gainXp(2400);
      deps.combat.toast = '周伯的谢礼：你已有「霜华杖」，折算修为 +2400';
      deps.combat.toastAge = 4.8;
      return true;
    }
    if (deps.grantWeapon) deps.grantWeapon('frost');
    // 比当前手持武器强时顺手装备，绝不顶掉玩家更好的兵器
    const curAtk = deps.liveStats ? deps.liveStats().weaponAtk : 0;
    if (curAtk < 48 && deps.equipWeapon) deps.equipWeapon('frost');
    deps.combat.toast = `门牌支线谢礼：获得「霜华杖」（攻 48）${deps.combat.weapon === 'frost' ? ' · 已装备' : ' · 已放入背包'}`;
    deps.combat.toastAge = 5.2;
    return true;
  }

  function talkZhoubo() {
    if (!deps.chapter.metDoor) deps.playScript('door-1');
    else if (deps.chapter.sideDoors === 'open' && deps.chapter.picked.plateChen && deps.chapter.picked.plateMan && deps.chapter.picked.plateZhou) {
      grantDoorPlatesFrost();
      deps.playScript('door-plates-done-0');
    } else if (deps.chapter.sideDoors === 'open') deps.playScript('door-plates-wait');
    else if (deps.chapter.sideDoors === 'done') {
      grantDoorPlatesFrost(); // 老档已 done 但未领过霜华杖者补发一次；已领过因标记幂等空操作
      deps.playLines([
        deps.ch7Bubble('narr', '旁白', '', '门槛内侧，老村长周伯正用袖口慢慢擦着一块旧门牌的木边。听见脚步声，他抬起头，浑浊的眼里有了点亮光。'),
        deps.ch7Bubble('elder', '老村长', deps.ELDER_FACE, '后生，那三块门牌我天天看一遍。门前有了姓氏，夜里回来的人才找得着自家门槛——这份情，村里人记着。'),
        deps.ch7Bubble('elder', '老村长', deps.ELDER_FACE, '你们要往山上去，我不拦。只盼你们回来的时候，也替我留意一眼村口的灯还亮不亮。'),
      ], null);
    } else deps.playScript('door-again');
  }

  // 纯搬迁自 chapter1.js：sidePickupToast（逻辑原样，外部引用经 deps 透传）
  function sidePickupToast(text, otherItemLeft) {
    deps.combat.toast = text + (otherItemLeft ? '；此处似还有别的物件' : '');
    deps.combat.toastAge = 4.8;
  }

  // 纯搬迁自 chapter1.js：platePickupText（逻辑原样，外部引用经 deps 透传）
  function platePickupText(itemLabel) {
    const p = deps.chapter.picked;
    const n = (p.plateChen ? 1 : 0) + (p.plateMan ? 1 : 0) + (p.plateZhou ? 1 : 0);
    return `拾到${itemLabel}（门牌 ${n}/3）${n < 3 ? `，还差 ${3 - n} 块` : '，可回周伯处交差了'}`;
  }

  // 纯搬迁自 chapter1.js：shoePickupText（逻辑原样，外部引用经 deps 透传）
  function shoePickupText(itemLabel) {
    const p = deps.chapter.picked;
    const n = (p.spool ? 1 : 0) + (p.sewingNeedle ? 1 : 0);
    const left = !p.sewingNeedle ? '，还差落针' : (!p.spool ? '，还差线轴' : '，可去送小鞋了');
    return `拾到${itemLabel}（针线 ${n}/2）${left}`;
  }

  // 纯搬迁自 chapter1.js：kitePickupText（逻辑原样，外部引用经 deps 透传）
  function kitePickupText(itemLabel) {
    const p = deps.chapter.picked;
    const n = (p.kiteBamboo ? 1 : 0) + (p.kitePaper ? 1 : 0);
    const left = n < 2 ? (!p.kiteBamboo ? '，还差竹篾' : '，还差旧纸') : '，可拿给小满了';
    return `拾到${itemLabel}（纸鸢材料 ${n}/2）${left}`;
  }

  return { talkZhou, talkZhoubo, sidePickupToast, platePickupText, shoePickupText, kitePickupText };
}
