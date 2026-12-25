import { useEffect, useState } from 'react';
import { storyFxList, subscribeStoryFx } from './storyFxStore';
import EnvoyArrival from './story/EnvoyArrival';
import EnvoyReach from './story/EnvoyReach';
import EnvoySeal from './story/EnvoySeal';
import GuestMist from './story/GuestMist';
import SwordQiSlash from './story/SwordQiSlash';
import GoldenTethers from './story/GoldenTethers';
import SealShatterFx from './story/SealShatterFx';
import SwordWardFx from './story/SwordWardFx';
import HeavenlyStampFx from './story/HeavenlyStampFx';
import WulaiChargeFx from './story/WulaiChargeFx';
import WulaiCleavesFx from './story/WulaiCleavesFx';
import MountainPulseFx from './story/MountainPulseFx';
import MountainAnswerFx from './story/MountainAnswerFx';

/** 特效 id → 画法。加新特效就在这儿挂上。 */
const KINDS = {
  'envoy-arrival': EnvoyArrival,
  'envoy-reach': EnvoyReach,
  'envoy-seal': EnvoySeal,
  'guest-mist': GuestMist,
  'sword-qi-slash': SwordQiSlash,
  'golden-tethers': GoldenTethers,
  'seal-shatter': SealShatterFx,
  'sword-ward': SwordWardFx,
  'heavenly-stamp': HeavenlyStampFx,
  'wulai-charge': WulaiChargeFx,
  'wulai-cleave': WulaiCleavesFx,
  'mountain-pulse': MountainPulseFx,
  'mountain-answer': MountainAnswerFx,
};

export default function StoryFx() {
  const [list, setList] = useState(() => storyFxList());

  useEffect(() => subscribeStoryFx(() => setList(storyFxList())), []);

  return (
    <group>
      {list.map((inst) => {
        const Kind = KINDS[inst.id];
        if (!Kind) return null;
        return <Kind key={inst.key} inst={inst} />;
      })}
    </group>
  );
}
