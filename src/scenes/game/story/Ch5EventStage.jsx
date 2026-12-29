import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getMapId } from '../maps/registry';
import { terrainHeight } from '../maps/ground';
import { getMonsterPack } from '../monsters/pack';
import {
  CH5_GREED_ARENA,
  CH5_UNREST_ORBS,
  isCh5GreedActiveFlag,
  isCh5UnrestActiveFlag,
  ch5Evt,
  tickCh5Events,
} from './ch5Events';

/**
 * 第五章机制 3D 舞台（挂在 Hotspots 内，随地图挂载）：
 * - 每帧推进 ch5Events 状态机（tickCh5Events）；
 * - 护岁异动的散岁光团（暖金自发光球，不需外部资源）；
 * - 贪寿客空影战的岁签锁链指示细金柱、脚下空影冷影与岁钱暴雨预警圈。
 * 全部直接改 ref.visible/position，不做每帧 setState 重渲染。
 */
export default function Ch5EventStage() {
  const orbRefs = useRef([]);
  const pillarRefs = useRef([]);
  const quakeRing = useRef(null);
  const quakeDisc = useRef(null);
  const auraRef = useRef(null);

  const ringGeo = useMemo(() => new THREE.RingGeometry(0.86, 1, 36), []);
  const discGeo = useMemo(() => new THREE.CircleGeometry(1, 36), []);
  const orbGeo = useMemo(() => new THREE.SphereGeometry(0.22, 12, 10), []);
  const haloGeo = useMemo(() => new THREE.SphereGeometry(0.5, 12, 10), []);
  const pillarGeo = useMemo(() => new THREE.CylinderGeometry(0.055, 0.055, 3.4, 6), []);
  const auraGeo = useMemo(() => new THREE.CircleGeometry(1, 24), []);
  useEffect(() => () => {
    ringGeo.dispose(); discGeo.dispose(); orbGeo.dispose(); haloGeo.dispose(); pillarGeo.dispose(); auraGeo.dispose();
  }, [ringGeo, discGeo, orbGeo, haloGeo, pillarGeo, auraGeo]);

  useFrame(({ clock }, dt) => {
    // tickCh5Events 含跨图撤场/ch6 尾声逻辑，保留每帧跑；3D 舞台只在两张对应地图写入 ref，不构造 ch5EventView
    tickCh5Events(Math.min(dt || 0.016, 0.1));
    const mapId = getMapId();
    if (mapId !== 'ch5-market-a' && mapId !== 'ch5-market-b') return;
    const t = clock?.elapsedTime || 0;

    // 散岁光团（仅 market-a 分支处理；其它地图 remount 后初始 JSX 已是 visible=false）
    const unrestShow = mapId === 'ch5-market-a' && isCh5UnrestActiveFlag();
    for (let i = 0; i < orbRefs.current.length; i++) {
      const g = orbRefs.current[i];
      if (!g) continue;
      const show = unrestShow;
      g.visible = show;
      if (!show) continue;
      const o = CH5_UNREST_ORBS[i];
      g.position.set(o.x, terrainHeight(o.x, o.z) + 0.85 + Math.sin(t * 2.4 + i) * 0.1, o.z);
      const pulse = 1 + Math.sin(t * 3.1 + i * 1.7) * 0.12;
      g.scale.setScalar(pulse);
    }

    // 空影战舞台
    const g = ch5Evt.greed;
    const showGreed = isCh5GreedActiveFlag();

    if (auraRef.current) {
      auraRef.current.visible = showGreed;
      if (showGreed) {
        const pack = getMonsterPack() || [];
        const shadow = pack.find((m) => m.id === g.shadowId);
        const sx = shadow ? shadow.x : CH5_GREED_ARENA.x;
        const sz = shadow ? shadow.z : CH5_GREED_ARENA.z;
        auraRef.current.position.set(sx, terrainHeight(sx, sz) + 0.06, sz);
      }
    }

    for (let i = 0; i < 3; i++) {
      const p = pillarRefs.current[i];
      if (!p) continue;
      p.visible = false;
    }
    if (showGreed) {
      const pack = getMonsterPack() || [];
      const aliveChains = pack.filter((m) => m.ch5GreedRole === 'chain' && !m.dead && m.hp > 0).slice(0, 3);
      for (let i = 0; i < aliveChains.length; i++) {
        const m = aliveChains[i];
        const p = pillarRefs.current[i];
        if (!p) continue;
        p.visible = true;
        p.position.set(m.x, terrainHeight(m.x, m.z) + 2.4 + Math.sin(t * 3 + i) * 0.08, m.z);
      }
    }

    const q = g.quake;
    const showQ = showGreed && Boolean(q);
    if (quakeRing.current) quakeRing.current.visible = showQ;
    if (quakeDisc.current) quakeDisc.current.visible = showQ;
    if (showQ && q) {
      const y = terrainHeight(q.x, q.z) + 0.07;
      const hot = q.warn <= 0;
      for (const mesh of [quakeRing.current, quakeDisc.current]) {
        if (!mesh) continue;
        mesh.position.set(q.x, y, q.z);
        mesh.scale.setScalar(q.r);
        mesh.material.color.set(hot ? '#ff5b3a' : '#e5a94e');
        mesh.material.opacity = mesh === quakeDisc.current ? (hot ? 0.42 : 0.18) : 0.92;
      }
    }
  });

  return (
    <group>
      {CH5_UNREST_ORBS.map((o, i) => (
        <group
          key={o.label}
          ref={(el) => { orbRefs.current[i] = el; }}
          visible={false}
          position={[o.x, terrainHeight(o.x, o.z) + 0.85, o.z]}
        >
          <mesh geometry={orbGeo}>
            <meshBasicMaterial color="#ffe08a" toneMapped={false} />
          </mesh>
          <mesh geometry={haloGeo}>
            <meshBasicMaterial color="#f2b85c" transparent opacity={0.28} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {[0, 1, 2].map((i) => (
        <mesh key={`pillar-${i}`} ref={(el) => { pillarRefs.current[i] = el; }} geometry={pillarGeo} visible={false}>
          <meshBasicMaterial color="#ffd27a" transparent opacity={0.78} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      <mesh ref={auraRef} geometry={auraGeo} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <meshBasicMaterial color="#16101d" transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <mesh ref={quakeRing} geometry={ringGeo} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={5}>
        <meshBasicMaterial color="#e5a94e" transparent opacity={0.92} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={quakeDisc} geometry={discGeo} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={4}>
        <meshBasicMaterial color="#e5a94e" transparent opacity={0.18} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
