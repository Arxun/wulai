import { InstancedPack } from '../kit/Ch7Scenery';
import { CH4_MODELS } from '../kit/ch4Models';
import { getLuanshiPlacements } from './placements';

export default function Scatter() {
  const items = getLuanshiPlacements().instances;
  return <InstancedPack items={items} models={CH4_MODELS} />;
}
