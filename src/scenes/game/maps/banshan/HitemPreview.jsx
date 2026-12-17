import { useGLTF } from '@react-three/drei';
import { Suspense, useLayoutEffect, useMemo } from 'react';
import { publicUrl } from '../../../../lib/publicUrl';
import { normalizeModel } from '../../../../lib/three/normalizeModel';

const URL = publicUrl('/models/cast/hitem3d.glb');
/** 跟立绘差不多高，脚底落在堂屋地板上。 */
const HEIGHT = 1.72;

function HitemBody() {
  const gltf = useGLTF(URL, false);
  const scene = useMemo(() => gltf.scene.clone(true), [gltf]);

  useLayoutEffect(() => {
    scene.traverse((o) => {
      if (!o.isMesh) return;
      if (o.geometry && !o.geometry.getAttribute('normal')) o.geometry.computeVertexNormals();
      o.castShadow = true;
      o.receiveShadow = true;
    });
    normalizeModel(scene, HEIGHT);
  }, [scene]);

  return <primitive object={scene} />;
}

/** 开局半山居里临时摆一份，用来看这份 GLB 能不能出来。 */
export default function HitemPreview() {
  return (
    <group position={[1.55, 0, 2.15]} rotation={[0, -Math.PI / 2, 0]}>
      <Suspense fallback={null}>
        <HitemBody />
      </Suspense>
    </group>
  );
}
