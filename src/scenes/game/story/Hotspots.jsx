import { useFrame } from '@react-three/fiber';
import { spots } from './chapter1';
import { setPrompt, story } from './storyStore';
import { world } from '../stores/combatStore';

const REACH = 1.85;

/** 靠近柜台、汤、门、人，才出现交谈。 */
export default function Hotspots() {
  useFrame(() => {
    if (story.talkId) {
      setPrompt('', '');
      return;
    }
    let best = null;
    let bestD = REACH;
    for (const spot of spots()) {
      const d = Math.hypot(world.x - spot.x, world.z - spot.z);
      if (d < bestD) {
        best = spot;
        bestD = d;
      }
    }
    if (!best) setPrompt('', '');
    else setPrompt(best.id, best.label);
  });
  return null;
}
