import { useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { standTextureUrl } from './thumbAssetUrls';

const H = 1.72;
const _v = new THREE.Vector3();

function StandInner({ url, position, height = H, groundShadow = true, opacity = 1, charHfrac = 1, botPad = 0 }) {
  const ref = useRef(null);
  const map = useTexture(standTextureUrl(url));
  useLayoutEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
  }, [map]);
  useFrame(({ camera }) => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.getWorldPosition(_v);
    mesh.rotation.y = Math.atan2(camera.position.x - _v.x, camera.position.z - _v.z);
  });
  const aspect = map.image?.width && map.image?.height ? map.image.width / map.image.height : 0.3;
  const planeH = height / (charHfrac || 1);
  const cy = planeH * (0.5 - (botPad || 0));
  return (
    <group position={position}>
      {groundShadow ? (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <circleGeometry args={[0.34, 14]} />
          <meshBasicMaterial color="#1a120e" transparent opacity={0.32} depthWrite={false} />
        </mesh>
      ) : null}
      <mesh ref={ref} position={[0, cy, 0]}>
        <planeGeometry args={[planeH * aspect, planeH]} />
        <meshBasicMaterial map={map} transparent alphaTest={0.08} opacity={opacity} depthWrite={opacity >= 0.99} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** 全身立绘立在地上，始终转向镜头，正面朝屏幕中心。内置局部 Suspense 防 useTexture 挂起整屏场景。 */
export default function Stand(props) {
  return (
    <Suspense fallback={null}>
      <StandInner {...props} />
    </Suspense>
  );
}
