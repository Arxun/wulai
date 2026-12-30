import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { chapter } from '../../story/chapter1';
import { getMapId } from '../registry';
import { terrainHeight } from '../ground';
import Stand from '../../story/Stand';
import { XIE_CLOUDROAD_PNG, XIE_CLOUDROAD_STAND, shouldShowXieStandOnCloudroad } from '../../story/xieCloudroadScene';

/**
 * 谢孤鸿在云海长路（ch6-cloudroad）山门外现身时的 3D 立牌层。
 * 使用主线同款 <Stand>（自动绕 Y 轴面朝镜头、正脸朝玩家，内置 Suspense 与贴地阴影）。
 */
export default function XieCloudroadStand() {
  const [mapId, setMapId] = useState(() => getMapId());
  const [, setVer] = useState(0);
  const accRef = useRef(0);

  useFrame((_, dt) => {
    const id = getMapId();
    if (id !== mapId) { setMapId(id); return; }
    accRef.current += dt || 0.016;
    if (accRef.current >= 0.25) { accRef.current = 0; setVer((v) => v + 1); }
  });

  if (mapId !== 'ch6-cloudroad' || !shouldShowXieStandOnCloudroad(chapter)) return null;

  const { x, z, height } = XIE_CLOUDROAD_STAND;
  const y = terrainHeight(x, z);
  return (
    <group position={[x, y, z]}>
      <Stand url={XIE_CLOUDROAD_PNG} position={[0, 0, 0]} height={height} />
    </group>
  );
}
