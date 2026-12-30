/**
 * 第六章玉片开井与下井进第七章流程支线（自 chapter1.js 按域纯抽取的支线模块）。
 * 架构约定：不反向 import chapter1（杜绝循环环与 TDZ）；外部依赖统一由调用方经 deps 运行时透传。
 */
export function createCh6WellDescentApi(deps) {
  // 纯搬迁自 chapter1.js：enterLaiChengFromWell（逻辑原样，外部引用经 deps 透传）
  function enterLaiChengFromWell() {
    deps.chapter.where = 'ch7-stair';
    return deps.enterMap('ch7-stair', { place: 'top' }).then(() => {
      if (!deps.chapter.ch7Entered && !deps.urlParam.bool('drill')) {
        // 抵城只播一次「认出『来城』石匾」链并落下 ch7Entered 旗标；石阶街景与入城认知已在井道 to-city 段演过，不重复连播两条落地链
        deps.chapter.ch7Entered = true;
        deps.playScript('ch6-well-arrive-city-1');
      }
    });
  }

  // 纯搬迁自 chapter1.js：startWellDescent（逻辑原样，外部引用经 deps 透传）
  function startWellDescent() {
    if (!deps.chapter.ch6WellOpened || deps.ch6Flow.wellDescendBusy) return;
    if (deps.story.talkId) return;
    if (!deps.chapter.ch6MetLuchen) {
      deps.ch6Toast('还没听陆沉把名册和守门的事说完。先回内院茶寮找他问清楚，再下这口井。', 5.2);
      return;
    }
    deps.ch6Flow.wellDescendBusy = true;
    // 单向提醒（纯 toast，不阻塞对话、不影响切图）：支线已接未了时提醒一次
    const lampUnfinished = (deps.chapter.ch6SideLamp === 'open' || deps.chapter.ch6SideLamp === 'oil' || deps.chapter.ch6SideLamp === 'lit') && !deps.chapter.ch6SideLampDone;
    if (lampUnfinished || deps.chapter.ch6SideWell === 'open') {
      deps.ch6Toast('下井去来城后暂时回不来：外院清和/井边玄一还有嘱托未办完（可在「记事」查看），此去请留意。', 6);
    }
    // 单线顺序：井口同行约定 → 陆沉井口叮嘱 → 黑雾跟随（ch6-well-final-1，不重复播）→ 盘旋石阶望见来城 → 黑场切第七章
    const finishDescendTalk = () => {
      deps.triggerWellBlackMist(3.3);
      deps.playScript('ch6-well-to-city-1', () => {
        deps.chapter.ch6BlackfogFollowed = true;
        // 'night' 无字纯黑场（不显示“第六程完”字幕，避免黑屏看字 3.2s），在纯黑最黑时照常切入第七章
        deps.playStoryFade('night', '', 1.4);
        setTimeout(() => finishWellDescent(), 980);
      });
    };
    deps.playScript('ch6-well-descend-1', () => {
      // 原 luchen-warn 链尾 next 本就连着 ch6-well-final-1：若已含则不再二次播放；若后续 JSON 断开则单独补播一次
      if (deps.scriptChainIds('ch6-well-luchen-warn-1').includes('ch6-well-final-1')) {
        deps.playScript('ch6-well-luchen-warn-1', finishDescendTalk);
      } else {
        deps.playScript('ch6-well-luchen-warn-1', () => deps.playScript('ch6-well-final-1', finishDescendTalk));
      }
    });
  }

  // 纯搬迁自 chapter1.js：finishWellDescent（逻辑原样，外部引用经 deps 透传）
  function finishWellDescent() {
    if (!deps.ch6Flow.wellDescendBusy) return;
    deps.ch6Flow.wellDescendBusy = false;
    return enterLaiChengFromWell();
  }

  // 纯搬迁自 chapter1.js：interactCh6WellGate（逻辑原样，外部引用经 deps 透传）
  function interactCh6WellGate() {
    if (!deps.chapter.ch6WellOpened) {
      if (deps.story.talkId) return;
      if (!deps.chapter.ch6MetLuchen) {
        deps.ch6Toast('井壁石门不能乱动。先去内院茶寮找陆沉问清名册真相，再回来开井。', 5.2);
        return;
      }
      if (!deps.hasRelic('jade')) {
        deps.ch6Toast('还缺山纹玉片：石门缺角须以玉片相合才能开启，去仙使散符的不见村村界外找找。', 6.2);
        return;
      }
      const openWithJade = () => deps.playScript('ch6-well-jade-1', () => {
        deps.chapter.ch6WellOpened = true;
        deps.playScript('ch6-well-open-1');
      });
      // 若玩家漏点了「俯身听井」，开井前自动先播井底歌声：让开井动机落在「听见姐姐在下面」上，而不是乱按石纹
      if (!deps.chapter.ch6SongHeard) {
        deps.playScript('ch6-well-song-1', openWithJade);
        return;
      }
      openWithJade();
      return;
    }
    startWellDescent();
  }

  return { enterLaiChengFromWell, startWellDescent, finishWellDescent, interactCh6WellGate };
}
