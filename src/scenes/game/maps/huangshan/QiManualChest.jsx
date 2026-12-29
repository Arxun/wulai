import Chest from '../kit/Chest';
import { terrainHeight } from './heightfield';
import { QI_CHEST } from './layout';

/** 黄山步道隐藏旧木匣：内藏《聚气归元诀》（开启走 chapter1 热点 huangshanQiChest -> openChest）。 */
export default function QiManualChest() {
  return (
    <Chest
      flag="huangshanQiChest"
      position={[QI_CHEST.x, terrainHeight(QI_CHEST.x, QI_CHEST.z), QI_CHEST.z]}
      rotation={[0, 0.65, 0]}
    />
  );
}
