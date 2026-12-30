import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { standTextureUrl } from './thumbAssetUrls';

const H = 1.72;
const _v = new THREE.Vector3();

/**
 * 立牌贴图缓存加载器（非阻塞、不进 Suspense 死等）：
 * - 优先加载 640px WebP 派生立牌（约 30KB）；
 * - 手机弱网/微信抖动失败时自动重试 1 次，再失败回退原 PNG（绝不整张图 404 或网络闪断就永久不显示）；
 * - 同一贴图多立牌共享缓存与并发请求。
 */
const _texCache = new Map(); // primaryUrl -> { tex?: THREE.Texture, listeners: Set<fn>, loading: boolean }

function subscribeStandTexture(url, cb) {
  const primary = standTextureUrl(url);
  let entry = _texCache.get(primary);
  if (!entry) {
    entry = { tex: null, listeners: new Set(), loading: false };
    _texCache.set(primary, entry);
  }
  entry.listeners.add(cb);
  if (entry.tex) cb(entry.tex);

  const applyTex = (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    entry.tex = tex;
    for (const fn of entry.listeners) fn(tex);
  };

  if (!entry.tex && !entry.loading) {
    entry.loading = true;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    const tryPng = () => {
      if (entry.tex) return;
      loader.load(url, (tex) => applyTex(tex), undefined, () => { entry.loading = false; });
    };
    const tryWebpRetry = (attempt) => {
      loader.load(primary, (tex) => applyTex(tex), undefined, () => {
        if (attempt < 1) setTimeout(() => tryWebpRetry(attempt + 1), 450);
        else tryPng();
      });
    };
    if (primary !== url) tryWebpRetry(0);
    else tryPng();
  }

  return () => { entry.listeners.delete(cb); };
}

function StandInner({ url, position, height = H, groundShadow = true, opacity = 1, charHfrac = 1, botPad = 0 }) {
  const ref = useRef(null);
  const [map, setMap] = useState(() => _texCache.get(standTextureUrl(url))?.tex || null);
  useEffect(() => {
    setMap(_texCache.get(standTextureUrl(url))?.tex || null);
    return subscribeStandTexture(url, setMap);
  }, [url]);
  useLayoutEffect(() => {
    if (!map) return;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
  }, [map]);
  useFrame(({ camera }) => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.getWorldPosition(_v);
    mesh.rotation.y = Math.atan2(camera.position.x - _v.x, camera.position.z - _v.z);
  });
  const aspect = map?.image?.width && map?.image?.height ? map.image.width / map.image.height : 0.34;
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
      {map ? (
        <mesh ref={ref} position={[0, cy, 0]} raycast={() => null}>
          <planeGeometry args={[planeH * aspect, planeH]} />
          <meshBasicMaterial map={map} transparent alphaTest={0.08} opacity={opacity} depthWrite={opacity >= 0.99} side={THREE.DoubleSide} />
        </mesh>
      ) : null}
    </group>
  );
}

/** 全身立绘立在地上，始终转向镜头，正面朝屏幕中心。自带 WebP 重试与原 PNG 兜底，弱网不丢立牌。 */
export default function Stand(props) {
  return <StandInner {...props} />;
}
