import { Suspense, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { getMapId } from '../registry';
import { terrainHeight } from '../ground';
import Chest from './Chest';
import { hiddenChestsOnMap } from './hiddenChestsData';

function OneHiddenChest({ cfg }) {
  const y = terrainHeight(cfg.x, cfg.z);
  return <Chest flag={cfg.flag} position={[cfg.x, y, cfg.z]} rotation={[0, cfg.yaw || 0, 0]} />;
}

/**
 * 全局隐秘角落木宝箱层：只挂一次（GameScene 内），按当前 getMapId() 渲染该图配置的隐秘木宝箱。
 * 开箱由 <Chest> 自监听 chapter.picked[flag] 掀开并给金光特效；交互/奖励由 chapter1.spots()/interact() 分发。
 * 不改动各章 Scene.jsx，避免与并行开发争抢场景文件。
 */
export default function HiddenChests() {
  const [mapId, setMapId] = useState(() => getMapId());
  const curRef = useRef(mapId);
  useFrame(() => {
    const id = getMapId();
    if (id !== curRef.current) {
      curRef.current = id;
      setMapId(id);
    }
  });
  const list = mapId ? hiddenChestsOnMap(mapId) : [];
  if (!list.length) return null;
  return (
    <Suspense fallback={null}>
      {list.map((c) => <OneHiddenChest key={`${mapId}:${c.flag}`} cfg={c} />)}
    </Suspense>
  );
}
