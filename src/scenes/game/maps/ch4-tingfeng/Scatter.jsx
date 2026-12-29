import { InstancedPack } from '../kit/Ch7Scenery';
import { CH4_MODELS } from '../kit/ch4Models';
import { getTingfengPlacements } from './placements';

export default function Scatter() {
  const items = getTingfengPlacements().instances;
  return <InstancedPack items={items} models={CH4_MODELS} />;
}
