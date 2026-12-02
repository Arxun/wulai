import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { leaveSong, returnRoad } from '../../story/chapter1';
import HeightMesh from '../HeightMesh';
import MapGate from '../MapGate';
import { groundPaint } from './dress';
import { HALF, stepCenters, terrainHeight } from './heightfield';

function release(mesh) {
  mesh.geometry.dispose();
  mesh.material.dispose();
  mesh.dispose();
}

function Steps() {
  const mesh = useMemo(() => {
    const zs = stepCenters();
    const geo = new THREE.BoxGeometry(4.4, 0.1, 1.35);
    const mat = new THREE.MeshStandardMaterial({ color: '#9a9184', roughness: 0.93 });
    const im = new THREE.InstancedMesh(geo, mat, zs.length);
    im.receiveShadow = true;
    im.frustumCulled = false;
    const m = new THREE.Matrix4();
    zs.forEach((z, i) => {
      m.makeTranslation(0, terrainHeight(0, z) + 0.05, z);
      im.setMatrixAt(i, m);
    });
    return im;
  }, []);
  useEffect(() => () => release(mesh), [mesh]);
  return <primitive object={mesh} />;
}

/** 石阶中段一块能歇脚的平石、石灯和倒着的枯枝。 */
function Landing() {
  const y = terrainHeight(3.3, -2);
  const ly = terrainHeight(-3.2, 14);
  return (
    <group>
      <mesh position={[3.3, y + 0.22, -2]} castShadow receiveShadow>
        <boxGeometry args={[1.6, 0.28, 0.55]} />
        <meshStandardMaterial color="#7d756c" roughness={0.94} />
      </mesh>
      <mesh position={[3.3, y + 0.72, -2.15]} castShadow>
        <boxGeometry args={[0.12, 0.7, 0.12]} />
        <meshStandardMaterial color="#5c5148" roughness={0.9} />
      </mesh>
      <mesh position={[3.3, y + 1.12, -2.15]}>
        <boxGeometry args={[0.28, 0.16, 0.28]} />
        <meshStandardMaterial color="#ffb060" emissive="#ff9a3a" emissiveIntensity={0.8} roughness={0.45} />
      </mesh>
      <mesh position={[-3.2, ly + 0.16, 14]} rotation={[0, 0.4, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 2.4, 6]} />
        <meshStandardMaterial color="#4a382c" roughness={0.92} />
      </mesh>
    </group>
  );
}

export default function SongjieScene() {
  return (
    <group>
      <HeightMesh heightAt={terrainHeight} half={HALF} seg={48} paint={groundPaint} />
      <Steps />
      <Landing />
      <MapGate kind="stele" x={0} z={40} label="门前山道" yaw={Math.PI} onEnter={returnRoad} />
      <MapGate kind="circle" x={0} z={-40} label="不见村" onEnter={leaveSong} />
    </group>
  );
}
