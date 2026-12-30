import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { chapter, spots } from './chapter1';
import { syncProgressAccessories, tickAccessoryToast } from './accessoryRewards';
import { pickHotspot } from './hotspotPick';
import { setPrompt, story } from './storyStore';
import { world } from '../stores/combatStore';
import { isCh9BossFightActiveFlag } from './ch9BossBridge';
import { isCh7HanshuFightActiveFlag } from './ch7BossRuntime';
import CastStageDriver from './CastStands';
import Ch5EventStage from './Ch5EventStage';
import AccessoryChests from '../maps/kit/AccessoryChests';
import MapSupplyChests from '../maps/kit/MapSupplyChests';
import MapGroundSupplies from '../maps/kit/MapGroundSupplies';
import MazeMapScrollPickup from '../maps/kit/MazeMapScrollPickup';
import XieCloudroadStand from '../maps/kit/XieCloudroadStand';
import ObservatoryStarPlate from '../maps/kit/ObservatoryStarPlate';

/** 靠近柜台、汤、门、人，才出现交谈。 */
export default function Hotspots() {
  const accSyncT = useRef(0);
  const hotT = useRef(0);
  const lastPos = useRef({ x: 1e9, z: 1e9 });
  useFrame((_, dt) => {
    tickAccessoryToast(dt, !story.talkId && !world.paused);
    // 每 0.6s 兜底同步一次配饰里程碑（对话与菜单打开时延后，避免顶掉剧情提示）：覆盖切图/击杀等非剧本 flag 触发
    accSyncT.current += Math.min(dt || 0.016, 0.25);
    if (accSyncT.current >= 0.6) {
      accSyncT.current = 0;
      if (!story.talkId && !world.paused) syncProgressAccessories(chapter);
    }
    if (story.talkId || isCh9BossFightActiveFlag() || isCh7HanshuFightActiveFlag()) {
      setPrompt('', '');
      hotT.current = 0.2; // 对话/战斗结束立刻恢复重算
      return;
    }
    // 热点扫描节流：移动超过 0.45m 立即重算保证跟手，静止时最多 10Hz 重算，消除每帧整份 spots() 对象分配洪峰
    hotT.current += Math.min(dt || 0.016, 0.25);
    const movedSq = (world.x - lastPos.current.x) ** 2 + (world.z - lastPos.current.z) ** 2;
    if (hotT.current < 0.1 && movedSq < 0.45 * 0.45) return;
    hotT.current = 0;
    lastPos.current.x = world.x;
    lastPos.current.z = world.z;
    const best = pickHotspot(spots(), world.x, world.z);
    if (!best) setPrompt('', '');
    else setPrompt(best.id, best.label);
  });
  return (
    <>
      <CastStageDriver />
      <Ch5EventStage />
      <AccessoryChests />
      <MapSupplyChests />
      <MapGroundSupplies />
      <MazeMapScrollPickup />
      <XieCloudroadStand />
      <ObservatoryStarPlate />
    </>
  );
}
