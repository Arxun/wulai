import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { standTextureUrl } from '../../story/thumbAssetUrls';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { StaticGeo } from './Ch7Scenery';
import { TextAtlasBatch } from './TextAtlasBatch';
import { boxPart, cylPart, mergeParts } from './ch7Geometry';
import { getCh6NpcStands } from '../ch6NpcData';

const _v = new THREE.Vector3();

function NpcStandInner({ url, x, z, height, charHfrac, botPad, aspect, yAt }) {
  const map = useTexture(standTextureUrl(url));
  const ref = useRef();
  const groundY = yAt(x, z);
  const planeH = height / charHfrac;
  const planeW = planeH * aspect;
  const cy = groundY + planeH * (0.5 - botPad);

  useLayoutEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
  }, [map]);

  useFrame(({ camera, clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.getWorldPosition(_v);
    mesh.rotation.y = Math.atan2(camera.position.x - _v.x, camera.position.z - _v.z);
    mesh.scale.y = 1 + Math.sin(clock.elapsedTime * 1.15) * 0.0045;
  });

  return (
    <group position={[x, 0, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, groundY + 0.025, 0]}>
        <circleGeometry args={[0.34, 16]} />
        <meshBasicMaterial color="#080a0d" transparent opacity={0.42} depthWrite={false} />
      </mesh>
      <mesh ref={ref} position={[0, cy, 0]}>
        <planeGeometry args={[planeW, planeH]} />
        <meshBasicMaterial map={map} transparent alphaTest={0.22} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function NpcStand(props) {
  return (
    <Suspense fallback={null}>
      <NpcStandInner {...props} />
    </Suspense>
  );
}

export function Ch6NpcStands({ mapId, L, yAt }) {
  const stands = useMemo(() => getCh6NpcStands(mapId, L), [mapId, L]);
  const plaques = useMemo(() => {
    const wood = [];
    const signs = [];
    stands.forEach((st) => {
      const y0 = yAt(st.x, st.z);
      const yaw = st.yaw || 0;
      const lx = st.height * 0.3 + 0.18;
      const lz = -0.3;
      const wx = st.x + Math.cos(yaw) * lx + Math.sin(yaw) * lz;
      const wz = st.z - Math.sin(yaw) * lx + Math.cos(yaw) * lz;
      const w = 0.78;
      cylPart(wood, 0.016, 0.02, 0.62, 5, '#4b3422', wx, y0 + 0.31, wz);
      boxPart(wood, w + 0.06, 0.22, 0.028, '#3d291a', wx, y0 + 0.6, wz, [0, yaw, 0]);
      signs.push({
        text: st.name,
        x: wx + Math.sin(yaw) * 0.017,
        y: y0 + 0.6,
        z: wz + Math.cos(yaw) * 0.017,
        yaw,
        w,
        h: 0.17,
        bg: '#3d291a',
        fg: '#f2e2b8',
        edge: '#87653f',
      });
    });
    return { geometry: wood.length ? mergeParts(wood) : null, signs };
  }, [stands, yAt]);

  if (!stands.length) return null;
  return (
    <group>
      {stands.map((st) => (
        <NpcStand
          key={st.id}
          url={st.stand}
          x={st.x}
          z={st.z}
          height={st.height}
          charHfrac={st.charHfrac}
          botPad={st.botPad}
          aspect={st.aspect}
          yAt={yAt}
        />
      ))}
      {plaques.geometry ? <StaticGeo geometry={plaques.geometry} castShadow={false} /> : null}
      <TextAtlasBatch items={plaques.signs} />
    </group>
  );
}
