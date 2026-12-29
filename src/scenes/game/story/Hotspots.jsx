import { useFrame } from '@react-three/fiber';
import { spots } from './chapter1';
import { pickHotspot } from './hotspotPick';
import { setPrompt, story } from './storyStore';
import { world } from '../stores/combatStore';
import { isCh9BossFightActiveFlag } from './ch9BossBridge';
import { isCh7HanshuFightActiveFlag } from './ch7BossRuntime';
import CastStageDriver from './CastStands';
import Ch5EventStage from './Ch5EventStage';

/** 靠近柜台、汤、门、人，才出现交谈。 */
export default function Hotspots() {
  useFrame(() => {
    if (story.talkId || isCh9BossFightActiveFlag() || isCh7HanshuFightActiveFlag()) {
      setPrompt('', '');
      return;
    }
    const best = pickHotspot(spots(), world.x, world.z);
    if (!best) setPrompt('', '');
    else setPrompt(best.id, best.label);
  });
  return (
    <>
      <CastStageDriver />
      <Ch5EventStage />
    </>
  );
}
