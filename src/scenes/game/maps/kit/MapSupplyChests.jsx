import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { getMapId } from '../registry';
import { terrainHeight } from '../ground';
import Chest from './Chest';
import { mapSupplyChestsForMap } from './supplyBoostData';

function OneSupplyChest({ cfg }) {
  const y = terrainHeight(cfg.x, cfg.z);
  return <Chest flag={cfg.flag} position={[cfg.x, y, cfg.z]} rotation={[0, cfg.yaw || 0, 0]} />;
}

/**
 * 中后期各章新增「路边补给木箱」层（挂常驻 Hotspots，不改各章 Scene.jsx）。
 * 开箱弹盖金光由 <Chest> 自监听 chapter.picked[flag]；奖励由 chapter1.spots()/interact() 分发。
 */
export default function MapSupplyChests() {
  const [mapId, setMapId] = useState(() => getMapId());
  const curRef = useRef(mapId);
  useFrame(() => {
    const id = getMapId();
    if (id !== curRef.current) { curRef.current = id; setMapId(id); }
  });
  const list = mapId ? mapSupplyChestsForMap(mapId) : [];
  if (!list.length) return null;
  return (
    <group>
      {list.map((c) => <OneSupplyChest key={`${mapId}:${c.flag}`} cfg={c} />)}
    </group>
  );
}
