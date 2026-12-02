import { useMemo } from 'react';
import * as THREE from 'three';

/**
 * 按高度场铺一块地面。只在所属地图挂上时才会建网格。
 * `paint(x, z, y, slope, out, offset)` 写顶点色；不传就用单色。
 */
export default function HeightMesh({ heightAt, half, seg = 28, color = '#6a655c', paint = null }) {
  const geometry = useMemo(() => {
    const geom = new THREE.PlaneGeometry(half * 2, half * 2, seg, seg);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position;
    const eps = (half * 2) / seg;
    const colors = paint ? new Float32Array(pos.count * 3) : null;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = heightAt(x, z);
      pos.setY(i, y);
      if (!colors) continue;
      const slope = Math.min(1, (Math.abs(heightAt(x + eps, z) - y) + Math.abs(heightAt(x, z + eps) - y)) / (eps * 1.6));
      paint(x, z, y, slope, colors, i * 3);
    }
    if (colors) geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    return geom;
  }, [heightAt, half, seg, paint]);

  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial color={paint ? '#ffffff' : color} vertexColors={!!paint} roughness={0.94} metalness={0} />
    </mesh>
  );
}
