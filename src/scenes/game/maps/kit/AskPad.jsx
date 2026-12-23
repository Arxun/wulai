import { Suspense, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { publicUrl } from '../../../../lib/publicUrl';

const URL = publicUrl('/models/ridge/ask-pad.glb');
const DRACO_PATH = publicUrl('/draco/gltf/');

function PadMesh({ x, y, z }) {
  const gltf = useGLTF(URL, DRACO_PATH, false);
  const geometry = useMemo(() => {
    let found = null;
    gltf.scene.traverse((node) => {
      if (!found && node.isMesh) found = node;
    });
    if (!found) return null;
    const geo = found.geometry.clone();
    const painted = geo.getAttribute('color_1') || geo.getAttribute('color');
    if (painted) geo.setAttribute('color', painted);
    return geo;
  }, [gltf]);
  if (!geometry) return null;
  return <FacetMesh geometry={geometry} position={[x, y, z]} roughness={0.95} />;
}

/** 请山台石台。进这张图才加载，不进首屏。 */
export default function AskPad(props) {
  return (
    <Suspense fallback={null}>
      <PadMesh {...props} />
    </Suspense>
  );
}
