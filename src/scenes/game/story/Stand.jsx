import { useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';

const H = 1.72;
const _v = new THREE.Vector3();

/** 全身立绘立在地上，始终转向镜头，正面朝屏幕中心。 */
export default function Stand({ url, position }) {
  const ref = useRef(null);
  const map = useTexture(url);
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
  return (
    <mesh ref={ref} position={[position[0], position[1] + H / 2, position[2]]}>
      <planeGeometry args={[H * aspect, H]} />
      <meshBasicMaterial map={map} transparent alphaTest={0.2} side={THREE.DoubleSide} />
    </mesh>
  );
}
