import GameHud from './GameHud';

/** 武来 DOM HUD（由 App lazy 引入，落在 game chunk）。加载遮罩由 App 同步挂载，不随本 lazy 包延迟出现。 */
export default function GameModeUi({ mobileActive = false }) {
  return <GameHud mobileActive={mobileActive} />;
}
