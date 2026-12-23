import { useFrame } from '@react-three/fiber';
import { spots } from './chapter1';
import { pickHotspot } from './hotspotPick';
import { setPrompt, story } from './storyStore';
import { world } from '../stores/combatStore';

/** 靠近柜台、汤、门、人，才出现交谈。 */
export default function Hotspots() {
  useFrame(() => {
    if (story.talkId) {
      setPrompt('', '');
      return;
    }
    const best = pickHotspot(spots(), world.x, world.z);
    if (!best) setPrompt('', '');
    else setPrompt(best.id, best.label);
  });
  return null;
}
