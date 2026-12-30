import { Suspense, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { getMapId } from '../registry';
import { terrainHeight } from '../ground';
import Chest from './Chest';
import { ACCESSORY_CHESTS_BY_MAP } from './accessoryChestsData';

function OneAccessoryChest({ cfg }) {
  const y = terrainHeight(cfg.x, cfg.z);
  return <Chest flag={cfg.flag} position={[cfg.x, y, cfg.z]} rotation={[0, cfg.yaw || 0, 0]} />;
}

/**
 * 配饰专属宝箱 3D 层：挂在常驻 Hotspots 内（位于 GameScene 的 group key={mapId} 中，切图自然重挂），
 * 按当前 getMapId() 渲染该图对应的配饰宝箱；开箱由 chapter1.spots()/interact() 写 chapter.picked[flag] 触发弹盖与金光。
 */
export default function AccessoryChests() {
  const [mapId, setMapId] = useState(() => getMapId());
  const curRef = useRef(mapId);
  useFrame(() => {
    const id = getMapId();
    if (id !== curRef.current) {
      curRef.current = id;
      setMapId(id);
    }
  });
  const list = mapId ? (ACCESSORY_CHESTS_BY_MAP.get(mapId) || []) : [];
  if (!list.length) return null;
  return (
    <Suspense fallback={null}>
      {list.map((c) => <OneAccessoryChest key={`${mapId}:${c.flag}`} cfg={c} />)}
    </Suspense>
  );
}
