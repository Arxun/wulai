import { useMemo } from 'react';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { relicGeometry } from './relicMesh';

/** 摆一件信物模型。kind 见 relicMesh.js。原点在底面。 */
export default function RelicPiece({ kind, metalness = 0, roughness = 0.72, ...props }) {
  const geometry = useMemo(() => relicGeometry(kind), [kind]);
  const shine = kind === 'earring' || kind === 'needle' ? 0.35 : metalness;
  return <FacetMesh geometry={geometry} roughness={roughness} metalness={shine} {...props} />;
}
