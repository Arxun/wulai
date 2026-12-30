/**
 * 第四章三风口 sideWind 支线（自 chapter1.js 按域纯抽取的支线模块）。
 * 架构约定：不反向 import chapter1（杜绝循环环与 TDZ）；外部依赖统一由调用方经 deps 运行时透传。
 */
export function createSideWindApi(deps) {
  // 纯搬迁自 chapter1.js：markWind（逻辑原样，外部引用经 deps 透传）
  function markWind() {
    if (!deps.chapter.askWind1 || !deps.chapter.askWind2 || !deps.chapter.askWind3) return false;
    deps.chapter.sideWind = true;
    if (deps.chapter.picked.windAllBonus) return false;
    deps.chapter.picked.windAllBonus = true;
    deps.giveRelic('mistPack'); // 驱雾散为按包计数的消耗品，赠 1 包不改 relics 定义
    return true;
  }

  // 纯搬迁自 chapter1.js：playWindAllEcho（逻辑原样，外部引用经 deps 透传）
  function playWindAllEcho() {
    deps.playLines([
      deps.ch7Bubble('narr', '旁白', '', '乱石坡、山脊、听风台——三面的风口都站过一遍，风灌进领口的凉意各不相同，小武心里的那杆秤却慢慢定了下来。'),
      deps.ch7Bubble('wanning', '晚宁', deps.WAN_PORTRAIT, '你方才还在问风往哪边吹。现在不问了？'),
      deps.ch7Bubble('xiaowu', '小武', '', '不问了。风各有各的去处，人心里认准要往哪儿走，比追着风跑强。'),
      deps.ch7Bubble('wanning', '晚宁', deps.WAN_PORTRAIT, '……那就记着你今天这句话。这包驱雾散是沿路顺手收来的，你带着，前头雾浓时撒一点。'),
    ], null);
  }

  return { markWind, playWindAllEcho };
}
