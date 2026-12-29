import React, { useEffect, useMemo } from 'react';
import { standTextureUrl } from '../story/thumbAssetUrls';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { publicUrl } from '../../../lib/publicUrl';
import { buildGridGround } from './kit/GridGround';
import { groundDetail } from './kit/groundDetail';
import { isGamePerfMobile } from '../config/perf';
import { InstancedPack, StaticGeo } from './kit/Ch7Scenery';
import { CH8_MODELS } from './ch8-bloodsea/ch8Models';
import { buildCavernCeilingGeometry } from './ch8-bloodsea/ch8Geometry';
import { buildOuterRingPack } from './ch8OuterPack';

/** 湿滑石地面（不等距网格，复用 kit/GridGround 几何）。 */
export function Ch8Ground({ heightAt, xs, zs, paint, roughness = 0.56 }) {
  const geometry = useMemo(() => buildGridGround(heightAt, xs, zs, paint), [heightAt, xs, zs, paint]);
  const material = useMemo(() => {
    const detail = groundDetail(isGamePerfMobile());
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness: 0.08,
      map: detail.map,
      flatShading: false,
    });
    if (detail.normalMap) {
      mat.normalMap = detail.normalMap;
      mat.normalScale.set(0.7, 0.7);
    }
    return mat;
  }, [roughness]);
  useEffect(() => groundDetail(isGamePerfMobile()).whenReady((d) => {
    material.color.setRGB(d.lift * 1.04, d.lift * 1.0, d.lift * 1.02);
  }), [material]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

/** 外圈岩壁、石笋、断柱、裂纹板、洞顶与冷光缝。 */
export function Ch8OuterScenery({ packParams, withCeiling = true, ceilingScale = 1 }) {
  const items = useMemo(() => buildOuterRingPack(packParams), [packParams]);
  const ceilingGeo = useMemo(() => (withCeiling ? buildCavernCeilingGeometry() : null), [withCeiling]);
  useEffect(() => () => ceilingGeo?.dispose(), [ceilingGeo]);
  const cy = packParams.ceilingY ?? 30;
  return (
    <group>
      <InstancedPack items={items} models={CH8_MODELS} />
      {ceilingGeo ? (
        <group position={[packParams.cx ?? 0, 0, packParams.cz ?? 0]} scale={[ceilingScale, 1, ceilingScale]}>
          <StaticGeo geometry={ceilingGeo} roughness={0.95} castShadow={false} receiveShadow={false} />
          <mesh position={[0, cy + 4.5, -4.5]} rotation={[-Math.PI / 2, 0, 0.16]}>
            <planeGeometry args={[10, 34]} />
            <meshBasicMaterial color="#7d92ab" side={THREE.DoubleSide} fog />
          </mesh>
        </group>
      ) : null}
    </group>
  );
}

/** 立绘朝镜头组件（带可配置冷色 tint 与高度，立绘脚下无阴影圈可选）。 */
export function Ch8Stand({ url, position, height = 1.72, tint = '#ffffff', shadow = true }) {
  const map = useTexture(standTextureUrl(publicUrl(url)));
  useEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
  }, [map]);
  const ref = React.useRef(null);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    ref.current.rotation.y = Math.atan2(camera.position.x - position[0], camera.position.z - position[2]);
  });
  const aspect = map.image?.width && map.image?.height ? map.image.width / map.image.height : 0.4;
  return (
    <group position={position}>
      {shadow ? (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.34, 14]} />
          <meshBasicMaterial color="#100609" transparent opacity={0.36} depthWrite={false} />
        </mesh>
      ) : null}
      <mesh ref={ref} position={[0, height / 2, 0]}>
        <planeGeometry args={[height * aspect, height]} />
        <meshBasicMaterial map={map} color={tint} transparent alphaTest={0.2} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}


/** 冷光雾柱（低面数开口锥，additive 极淡，一次 draw call）。 */
export function ColdBeam({ from = [0, 26, -5], to = [0, 0, -8], topR = 1.8, botR = 6.0, opacity = 0.042 }) {
  const geo = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = new THREE.Vector3().subVectors(a, b);
    const g = new THREE.CylinderGeometry(topR, botR, dir.length(), 18, 1, true);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
    return g;
  }, [from[0], from[1], from[2], to[0], to[1], to[2], topR, botR]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} renderOrder={3}>
      <meshBasicMaterial color="#9cb2cc" transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} fog={false} />
    </mesh>
  );
}
