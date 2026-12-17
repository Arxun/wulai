import { useMemo } from 'react';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { furnitureGeometry, woodFloorGeometry } from './furniture';

function Flame({ y = 0.36 }) {
  return (
    <mesh position={[0, y, 0]}>
      <sphereGeometry args={[0.018, 6, 6]} />
      <meshBasicMaterial color="#ffcc88" />
    </mesh>
  );
}

/** 摆一件家具。kind 见 furniture.js。烛台自带火苗，不带点光。 */
export function Piece({ kind, ...props }) {
  const geometry = useMemo(() => furnitureGeometry(kind), [kind]);
  const cloth = kind === 'rug' || kind === 'painting';
  return (
    <group {...props}>
      <FacetMesh geometry={geometry} roughness={cloth ? 0.96 : 0.84} />
      {kind === 'candle' ? <Flame /> : kind === 'oilLamp' ? <Flame y={0.36} /> : null}
    </group>
  );
}

export function WoodFloor({ w, d, ...props }) {
  const geometry = useMemo(() => woodFloorGeometry(w, d), [w, d]);
  return <FacetMesh geometry={geometry} roughness={0.92} {...props} />;
}
