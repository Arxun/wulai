import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { standTextureUrl } from '../../story/thumbAssetUrls';
import { worldExtraNpcsForMap, WORLD_NPC_CHARACTERS } from '../worldExtraNpcData';

/**
 * 新增场景 NPC 立牌渲染器（夜市补人、来城亡魂街坊、天都观道人共用）：
 * - 非 Suspense 手动 TextureLoader 加载派生 WebP（失败回退原 PNG），挂载即用；
 * - 同一立绘贴图的所有位置合并进 1 个 InstancedMesh（17 张立绘全场最多 17 次绘制调用）；
 * - 精确按 alpha 实测 charHfrac/botPad 对齐脚底到地面，只做极轻微呼吸缩放（脚底不动）；
 * - 摊位后摊主按 standYaw 面朝摊外顾客方向，其余按站位 yaw 朝向街心/巷口。
 */

const loaderCache = new Map();
function loadStandTexture(url, onReady) {
  if (loaderCache.has(url)) {
    const cur = loaderCache.get(url);
    if (cur.tex) onReady(cur.tex);
    cur.listeners.add(onReady);
    return () => cur.listeners.delete(onReady);
  }
  const entry = { tex: null, listeners: new Set([onReady]) };
  loaderCache.set(url, entry);
  const applyTex = (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    entry.tex = tex;
    entry.listeners.forEach((fn) => fn(tex));
  };
  const loader = new THREE.TextureLoader();
  const primary = standTextureUrl(url);
  loader.load(primary, applyTex, undefined, () => {
    if (primary !== url) loader.load(url, applyTex, undefined, () => {});
  });
  return () => entry.listeners.delete(onReady);
}

const _dummy = new THREE.Object3D();

function TextureStandGroup({ url, list, yAt }) {
  const ref = useRef();
  const [tex, setTex] = useState(() => loaderCache.get(url)?.tex || null);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    transparent: true,
    alphaTest: 0.25,
    depthWrite: true,
    side: THREE.DoubleSide,
  }), []);

  useEffect(() => loadStandTexture(url, setTex), [url]);
  useEffect(() => { mat.map = tex || null; mat.needsUpdate = true; }, [mat, tex]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);

  const prepared = useMemo(() => list.map((it, i) => {
    const ch = WORLD_NPC_CHARACTERS[it.assetId];
    const height = it.height || 1.68;
    const planeH = height / ch.charHfrac;
    return {
      x: it.standX,
      z: it.standZ,
      yaw: it.standYaw || 0,
      groundY: yAt(it.standX, it.standZ),
      planeW: planeH * ch.aspect,
      planeH,
      cyFactor: planeH * (0.5 - ch.botPad),
      phase: i * 1.73,
    };
  }), [list, yAt]);

  // 与主线 <Stand> 一致：立牌只绕竖直 Y 轴实时转向镜头，正脸始终面朝玩家（摊主与普通 NPC 均不露侧纸片/背影）
  const writeMatrices = (clockTime, camPos = null) => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < prepared.length; i++) {
      const p = prepared[i];
      const sy = 1 + Math.sin(clockTime * 1.15 + p.phase) * 0.0045;
      const faceYaw = camPos ? Math.atan2(camPos.x - p.x, camPos.z - p.z) : p.yaw;
      _dummy.position.set(p.x, p.groundY + p.cyFactor * sy, p.z);
      _dummy.rotation.set(0, faceYaw, 0);
      _dummy.scale.set(p.planeW, p.planeH * sy, 1);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  useLayoutEffect(() => {
    writeMatrices(0);
    ref.current?.computeBoundingSphere?.();
  }, [prepared]);

  useFrame(({ clock, camera }) => writeMatrices(clock.elapsedTime, camera.position));

  return <instancedMesh ref={ref} args={[geo, mat, list.length]} frustumCulled={false} renderOrder={2} />;
}

export default function WorldExtraNpcStands({ mapId, yAt }) {
  const items = useMemo(() => worldExtraNpcsForMap(mapId), [mapId]);
  const groups = useMemo(() => {
    const m = new Map();
    for (const it of items) {
      const ch = WORLD_NPC_CHARACTERS[it.assetId];
      if (!ch) continue;
      if (!m.has(ch.url)) m.set(ch.url, []);
      m.get(ch.url).push(it);
    }
    return Array.from(m.entries()).map(([url, list]) => ({ key: url, url, list }));
  }, [items]);

  const shadowRef = useRef();
  const shadowGeo = useMemo(() => new THREE.CircleGeometry(0.34, 16), []);
  const shadowMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#070a0e', transparent: true, opacity: 0.4, depthWrite: false,
  }), []);
  useEffect(() => () => { shadowGeo.dispose(); shadowMat.dispose(); }, [shadowGeo, shadowMat]);

  useLayoutEffect(() => {
    const im = shadowRef.current;
    if (!im) return;
    items.forEach((it, i) => {
      const y = yAt(it.standX, it.standZ) + 0.03;
      _dummy.position.set(it.standX, y, it.standZ);
      _dummy.rotation.set(-Math.PI / 2, 0, 0);
      const sc = (it.height || 1.68) * 0.72;
      _dummy.scale.set(sc, sc * 0.85, 1);
      _dummy.updateMatrix();
      im.setMatrixAt(i, _dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere?.();
  }, [items, yAt]);

  if (!items.length) return null;
  return (
    <group>
      <instancedMesh ref={shadowRef} args={[shadowGeo, shadowMat, items.length]} frustumCulled={false} renderOrder={1} />
      {groups.map((g) => (
        <TextureStandGroup key={g.key} url={g.url} list={g.list} yAt={yAt} />
      ))}
    </group>
  );
}
