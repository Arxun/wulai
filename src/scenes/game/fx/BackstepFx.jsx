import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { backstepState } from '../stores/dodgeStore';
import { world } from '../stores/combatStore';

/**
 * 后撤步瞬移残影特效（纯视觉无音频）：
 * 后撤位移途中沿途留下人形竖环与贴地光圈，快速扩散淡出；全部池化复用，零每帧 new mesh。
 */
const POOL = 18;

export default function BackstepFx() {
  const geoBody = useMemo(() => new THREE.RingGeometry(0.34, 0.44, 20), []);
  const geoGround = useMemo(() => new THREE.RingGeometry(0.3, 0.46, 24), []);
  const items = useRef(Array.from({ length: POOL }, () => ({ life: 0, dur: 0.32, x: 0, y: 0, z: 0, body: null, ground: null })));
  const cursor = useRef(0);
  const lastSerial = useRef(0);
  const lastSpawn = useRef({ x: 0, z: 0 });

  useEffect(() => () => {
    geoBody.dispose();
    geoGround.dispose();
    for (const it of items.current) {
      it.body?.material?.dispose();
      it.ground?.material?.dispose();
    }
  }, [geoBody, geoGround]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, Math.max(0, rawDt || 0));

    const spawnPair = () => {
      const it = items.current[cursor.current % POOL];
      cursor.current += 1;
      it.life = it.dur;
      it.x = world.x;
      it.y = world.y;
      it.z = world.z;
      lastSpawn.current.x = world.x;
      lastSpawn.current.z = world.z;
      if (it.body) {
        it.body.visible = true;
        it.body.position.set(it.x, it.y + 1.0, it.z);
      }
      if (it.ground) {
        it.ground.visible = true;
        it.ground.position.set(it.x, it.y + 0.05, it.z);
      }
    };

    if (backstepState.serial !== lastSerial.current) {
      lastSerial.current = backstepState.serial;
      spawnPair();
    }
    if (backstepState.active) {
      const d = Math.hypot(world.x - lastSpawn.current.x, world.z - lastSpawn.current.z);
      if (d >= 0.85) spawnPair();
    }

    for (const it of items.current) {
      if (it.life <= 0) continue;
      it.life = Math.max(0, it.life - dt);
      const k = 1 - it.life / it.dur;
      const alpha = (1 - k) * 0.7;
      if (it.body) {
        it.body.visible = it.life > 0;
        it.body.material.opacity = alpha;
        it.body.scale.set(1 + k * 0.5, 1 + k * 0.3, 1);
        it.body.rotation.y = backstepState.dirX || backstepState.dirZ ? Math.atan2(backstepState.dirX, backstepState.dirZ) + Math.PI / 2 : 0;
      }
      if (it.ground) {
        it.ground.visible = it.life > 0;
        it.ground.material.opacity = alpha * 0.8;
        const sc = 1 + k * 1.8;
        it.ground.scale.set(sc, sc, sc);
      }
    }
  });

  return (
    <group>
      {items.current.map((it, i) => (
        <group key={i}>
          <mesh
            ref={(m) => { it.body = m; if (m) m.visible = false; }}
            geometry={geoBody}
          >
            <meshBasicMaterial color="#9fe8ff" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
          </mesh>
          <mesh
            ref={(m) => { it.ground = m; if (m) { m.visible = false; m.rotation.x = -Math.PI / 2; } }}
            geometry={geoGround}
          >
            <meshBasicMaterial color="#ffe0a0" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
