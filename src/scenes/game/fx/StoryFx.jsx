import { useEffect, useState } from 'react';
import { storyFxList, subscribeStoryFx } from './storyFxStore';
import EnvoyArrival from './story/EnvoyArrival';
import EnvoyReach from './story/EnvoyReach';
import EnvoySeal from './story/EnvoySeal';
import GuestMist from './story/GuestMist';

/** 特效 id → 画法。加新特效就在这儿挂上。 */
const KINDS = {
  'envoy-arrival': EnvoyArrival,
  'envoy-reach': EnvoyReach,
  'envoy-seal': EnvoySeal,
  'guest-mist': GuestMist,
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
