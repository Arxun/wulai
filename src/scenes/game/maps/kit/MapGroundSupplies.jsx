import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getMapId } from '../registry';
import { terrainHeight } from '../ground';
import { createPickupInstance } from '../../equipment/pickupModels';
import { mapGroundSuppliesForMap } from './supplyBoostData';
import { chapter } from '../../story/chapter1';
import { combat, world, POTIONS, BUFF_ITEMS } from '../../stores/combatStore';
import { story } from '../../story/storyStore';
import { peekPlayerState } from '../../stores/gameSession';

/** 单个地上补给药瓶/药包（复用掉落药品同款 3D 模型 + 地面呼吸光环，远看近看都醒目）。 */
function GroundSupplyModel({ cfg, innerRef }) {
  const modelHostRef = useRef(null);

  useEffect(() => {
    let alive = true;
    let mounted = null;
    const host = modelHostRef.current;
    createPickupInstance(cfg.item).then((inst) => {
      if (!alive || !host || !inst) return;
      inst.scale.multiplyScalar(1.25); // 靠墙根/树下放置也清晰可辨，但不过度放大
      host.add(inst);
      mounted = inst;
    }).catch(() => {});
    return () => {
      alive = false;
      if (host && mounted && mounted.parent === host) host.remove(mounted);
    };
  }, [cfg.item]);

  useFrame(() => {
    const g = innerRef.current;
    if (!g) return;
    const y0 = terrainHeight(cfg.x, cfg.z);
    g.position.set(cfg.x, y0, cfg.z);
    if (modelHostRef.current) {
      // 贴地放置不悬浮（区别于打怪爆出的弹跳掉落物），像是谁搁在墙根/树根下的一瓶药
      modelHostRef.current.position.y = 0.02;
    }
  });

  const ringColor = cfg.kind === 'buff' ? '#ffcf6e' : '#7ef2c8';
  return (
    <group ref={innerRef} position={[cfg.x, terrainHeight(cfg.x, cfg.z), cfg.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} raycast={() => null}>
        <ringGeometry args={[0.22, 0.32, 28]} />
        <meshBasicMaterial color={ringColor} transparent opacity={0.26} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <group ref={modelHostRef} />
    </group>
  );
}

/**
 * 地图路肩散落药品补给层：
 * - 一次性拾取（chapter.picked[flag] 持久化防刷）；
 * - 玩家走近 1.85m 自动拾取（无需按 F），对话/菜单/暂停时不触发，避免提示被吞。
 */
export default function MapGroundSupplies() {
  const [mapId, setMapId] = useState(() => getMapId());
  const [ver, setVer] = useState(0);
  const curMapRef = useRef(mapId);
  const groupRefs = useRef({});

  useFrame(() => {
    const id = getMapId();
    if (id !== curMapRef.current) { curMapRef.current = id; setMapId(id); return; }

    if (story.talkId || world.paused || combat.dead) return;
    const s = peekPlayerState();
    const px = s?.pos ? s.pos.x : world.x;
    const pz = s?.pos ? s.pos.z : world.z;
    const list = mapGroundSuppliesForMap(id);
    let changed = false;
    const names = [];
    for (const it of list) {
      if (chapter.picked[it.flag]) continue;
      if (Math.hypot(px - it.x, pz - it.z) < 1.85) {
        chapter.picked[it.flag] = true;
        changed = true;
        if (it.kind === 'buff') {
          combat.buffPots[it.item] = Math.min(99, (combat.buffPots[it.item] || 0) + (it.n || 1));
          names.push(`${BUFF_ITEMS[it.item]?.name || it.item}×${it.n || 1}`);
        } else {
          combat.pots[it.item] = (combat.pots[it.item] || 0) + (it.n || 1);
          names.push(`${POTIONS[it.item]?.name || it.item}×${it.n || 1}`);
        }
      }
    }
    if (changed) {
      combat.toast = `拾取路边药品补给：${names.join('、')}`;
      combat.toastAge = 3.0;
      setVer((v) => v + 1);
    }
  });

  void ver;
  const visible = mapId ? mapGroundSuppliesForMap(mapId).filter((it) => !chapter.picked[it.flag]) : [];
  if (!visible.length) return null;
  return (
    <group>
      {visible.map((it) => (
        <GroundSupplyModel
          key={`${mapId}:${it.flag}`}
          cfg={it}
          innerRef={(el) => { groupRefs.current[it.flag] = el; }}
        />
      ))}
    </group>
  );
}
