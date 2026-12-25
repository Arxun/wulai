import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { FxLight } from '../../fx/FxLight';
import { urlParam } from '../../../../lib/hooks/useUrlParams';
import { loadCh8Module } from '../../story/ch8Bridge';
import { terrainHeight } from './heightfield';

/**
 * 东北角退路石门（C）的「血色潮封」视觉（仅在正式剧情未守到晚宁停手时出现；?drill=1 试玩不封）。
 * 通过 ch8Bridge 动态加载 chapter8 并订阅旗标，不静态 import chapter8（不进首屏包）。
 * 纯静态网格 + 常驻 FxLight 池，无每帧分配、无材质变体切换；守望解除后整体消失。
 */
export default function RetreatGateSeal({ x, z, yaw = 0 }) {
  const drill = urlParam.bool('drill');
  const [locked, setLocked] = useState(!drill);

  useEffect(() => {
    if (drill) {
      setLocked(false);
      return undefined;
    }
    let alive = true;
    let unsub = null;
    loadCh8Module().then((mod) => {
      if (!alive) return;
      const sync = () => {
        const s = mod.getCh8();
        if (alive) setLocked(!(s.CH08_wanning_fight_done && s.CH08_bloodsea_boss_defeated));
      };
      sync();
      unsub = mod.subscribeCh8(sync);
    }).catch(() => {});
    return () => {
      alive = false;
      if (unsub) unsub();
    };
  }, [drill]);

  if (drill || !locked) return null;

  return (
    <group position={[x, terrainHeight(x, z), z]} rotation={[0, yaw, 0]}>
      {/* 门洞内的暗红潮封薄幕（不挡物理，仅作「此门尚未开启」的可读视觉提示） */}
      <mesh position={[0, 1.7, 0]}>
        <planeGeometry args={[2.3, 3.3]} />
        <meshBasicMaterial color="#9e1526" transparent opacity={0.24} side={THREE.DoubleSide} depthWrite={false} fog />
      </mesh>
      {/* 潮封血纹环与交叉封纹（原创几何，无文字） */}
      <mesh position={[0, 1.7, 0.06]}>
        <torusGeometry args={[0.95, 0.06, 8, 28]} />
        <meshBasicMaterial color="#d92b3f" transparent opacity={0.78} fog />
      </mesh>
      <mesh position={[0, 1.7, 0.06]} rotation={[0, 0, 0.6]}>
        <boxGeometry args={[1.9, 0.09, 0.05]} />
        <meshBasicMaterial color="#d92b3f" transparent opacity={0.78} fog />
      </mesh>
      <mesh position={[0, 1.7, 0.08]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.42, 0.42, 0.05]} />
        <meshBasicMaterial color="#f04a5c" transparent opacity={0.85} fog />
      </mesh>
      <FxLight color="#c81e32" intensity={1.3} distance={8} decay={2} position={[0, 2.0, 0.6]} />
    </group>
  );
}
