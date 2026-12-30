import { DEFAULT_MAP_ID, setMapId } from '../maps/registry';
import { resetStory } from '../story/storyStore';
import { resetCombat } from './combatStore';
import { resetDrift } from './driftStore';
import { resetRide } from '../story/ride';
import { vehicle } from '../vehicles/runtime';

/**
 * 一局游戏的会话：等级 / 装备 / 氮气 / 人物位置与镜头都挂在这里，独立于 Canvas。
 *
 * 屏幕旋转、移动端布局切换都会让 Canvas 整个 remount，Player 也随之重建；
 * 会话只在离开游戏模式时重置，所以 remount 后接着玩，不回出生点、不掉级。
 */

/** Player 的可变运动状态（位置 / 朝向 / 镜头等），首次挂载时由 Player 创建 */
let playerState = null;

export function getPlayerState(create) {
  if (!playerState) playerState = create();
  return playerState;
}

/** 存档读取人物位置。还没进过场景时是 null */
export function peekPlayerState() {
  return playerState;
}

export function resetGameSession() {
  playerState = null;
  setMapId(DEFAULT_MAP_ID);
  resetStory();
  resetRide();
  resetDrift();
  resetCombat();
  vehicle.inCar = false;
  vehicle.near = false;
  vehicle.carPitch = NaN;
  vehicle.carRoll = NaN;
  vehicle.carGroundY = NaN;
  vehicle.fitStable = false;
}

// 注：不在模块顶层自执行 resetGameSession()——避免动态分包首次 import 本模块时把进行中的剧情/战斗状态清空；
// 会话重置统一由 App.jsx 退出游戏模式或测试显式调用 resetGameSession()。各 store 模块自身初始化即默认状态。
