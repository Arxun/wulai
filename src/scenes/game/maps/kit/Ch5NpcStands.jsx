import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { StaticGeo } from './Ch7Scenery';
import { TextAtlasBatch } from './TextAtlasBatch';
import { boxPart, cylPart, mergeParts } from './ch7Geometry';
import { getCh5NpcStands } from '../ch5NpcData';
import { chapter } from '../../story/chapter1';
import { story } from '../../story/storyStore';
import { standTextureUrl } from '../../story/thumbAssetUrls';

/**
 * 第五章 NPC 立牌合批（直接放立绘，不做 3D NPC 建模）：
 * - 手动 TextureLoader 加载（不走 Suspense，避免子树挂起后整块立牌与名牌不显示）；
 * - 按立绘贴图分组 InstancedMesh（同一角色多人只占 1 次 draw call）；
 * - 按实测 alpha 人体边界对齐脚底，脚底不动做极轻微呼吸；
 * - 所有立牌共用一个地影 InstancedMesh；
 * - 只给有名字的剧情/主交互 NPC 立一块小木名牌（走 TextAtlasBatch 一次 draw call）。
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
  loader.load(primary, applyTex, undefined, (err) => {
    if (primary !== url) {
      // 派生 WebP 意外缺失时回退原 PNG，绝不黑牌
      loader.load(url, applyTex, undefined, (err2) => console.warn('[ch5] 立牌贴图加载失败', url, err2));
    } else {
      console.warn('[ch5] 立牌贴图加载失败', url, err);
    }
  });
  return () => entry.listeners.delete(onReady);
}

const _standDummy = new THREE.Object3D();

function StandTextureGroup({ url, list, yAt }) {
  const ref = useRef();
  const [tex, setTex] = useState(() => loaderCache.get(url)?.tex || null);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    transparent: true,
    alphaTest: 0.25,
    depthWrite: true,
    side: THREE.DoubleSide,
  }), []);

  useEffect(() => {
    const unsub = loadStandTexture(url, setTex);
    return unsub;
  }, [url]);

  useEffect(() => {
    mat.map = tex || null;
    mat.needsUpdate = true;
  }, [mat, tex]);

  useEffect(() => () => {
    geo.dispose();
    mat.dispose();
  }, [geo, mat]);

  // 静态位置/高度/面片尺寸在 list 变化时预计算一次；呼吸帧只算 sin 系数与矩阵，复用同一个 dummy
  const prepared = useMemo(() => list.map((st, i) => {
    const planeH = st.height / st.charHfrac;
    return {
      x: st.x, z: st.z, yaw: st.yaw,
      groundY: yAt(st.x, st.z),
      planeW: planeH * st.aspect,
      planeH,
      cyFactor: planeH * (0.5 - st.botPad),
      phase: i * 1.73,
    };
  }), [list, yAt]);

  // 与主线 <Stand> / 第 6 章立牌一致：立牌只绕竖直 Y 轴实时转向镜头，正脸始终面朝玩家（脚底不动、不露侧纸片）
  const writeMatrices = (clockTime, camPos = null) => {
    if (!ref.current) return;
    for (let i = 0; i < prepared.length; i++) {
      const p = prepared[i];
      const sy = 1 + Math.sin(clockTime * 1.15 + p.phase) * 0.0045;
      const faceYaw = camPos ? Math.atan2(camPos.x - p.x, camPos.z - p.z) : p.yaw;
      _standDummy.position.set(p.x, p.groundY + p.cyFactor * sy, p.z);
      _standDummy.rotation.set(0, faceYaw, 0);
      _standDummy.scale.set(p.planeW, p.planeH * sy, 1);
      _standDummy.updateMatrix();
      ref.current.setMatrixAt(i, _standDummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  };

  useLayoutEffect(() => {
    writeMatrices(0);
    ref.current?.computeBoundingSphere?.();
  }, [prepared]);

  useFrame(({ clock, camera }) => {
    writeMatrices(clock.elapsedTime, camera.position);
  });

  return <instancedMesh ref={ref} args={[geo, mat, list.length]} frustumCulled={false} renderOrder={2} />;
}

function InnerStands({ stands = [], yAt }) {
  const groups = useMemo(() => {
    // 按贴图 url 合批：同一角色多位占位/专属立牌只要 url 相同就共用一个 InstancedMesh（矩阵各自独立写入）
    const m = new Map();
    for (const st of stands) {
      if (!m.has(st.url)) m.set(st.url, []);
      m.get(st.url).push(st);
    }
    return Array.from(m.entries()).map(([url, list]) => ({ key: url, url, list }));
  }, [stands]);

  // 共用地影（1 个 InstancedMesh）
  const shadowRef = useRef();
  const shadowGeo = useMemo(() => new THREE.CircleGeometry(0.34, 16), []);
  const shadowMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#070a0e', transparent: true, opacity: 0.42, depthWrite: false,
  }), []);

  useEffect(() => () => { shadowGeo.dispose(); shadowMat.dispose(); }, [shadowGeo, shadowMat]);

  useLayoutEffect(() => {
    if (!shadowRef.current) return;
    const dummy = new THREE.Object3D();
    stands.forEach((st, i) => {
      const y = yAt(st.x, st.z) + 0.03;
      dummy.position.set(st.x, y, st.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      const sc = st.height * 0.75;
      dummy.scale.set(sc, sc * 0.85, 1);
      dummy.updateMatrix();
      shadowRef.current.setMatrixAt(i, dummy.matrix);
    });
    shadowRef.current.instanceMatrix.needsUpdate = true;
  }, [stands, yAt]);

  // 有名字的 NPC 脚边小木名牌（桩与木牌底板合批，字走 TextAtlasBatch）
  const plaques = useMemo(() => {
    const wood = [];
    const signs = [];
    stands.filter((s) => s.named).forEach((st) => {
      const y0 = yAt(st.x, st.z);
      // 立在立牌侧前方，不挡立牌身体
      const yaw = st.yaw;
      // 放在立牌右后侧一点（不挡人物正身和腿部），做成小巧木名牌
      const lx = st.height * 0.3 + 0.18;
      const lz = -0.30;
      const wx = st.x + Math.cos(yaw) * lx + Math.sin(yaw) * lz;
      const wz = st.z - Math.sin(yaw) * lx + Math.cos(yaw) * lz;
      const w = (st.labelW || 0.78) * 0.86;
      cylPart(wood, 0.016, 0.02, 0.62, 5, '#4b3422', wx, y0 + 0.31, wz);
      boxPart(wood, w + 0.06, 0.22, 0.028, '#3d291a', wx, y0 + 0.6, wz, [0, yaw, 0]);
      const fx = wx + Math.sin(yaw) * 0.017;
      const fz = wz + Math.cos(yaw) * 0.017;
      signs.push({
        text: st.name, x: fx, y: y0 + 0.6, z: fz, yaw,
        w, h: 0.17, bg: '#3d291a', fg: '#f2e2b8', edge: '#87653f',
      });
    });
    return { geometry: wood.length ? mergeParts(wood) : null, signs };
  }, [stands, yAt]);

  return (
    <group>
      {stands.length ? (
        <instancedMesh ref={shadowRef} args={[shadowGeo, shadowMat, stands.length]} frustumCulled={false} renderOrder={1} />
      ) : null}
      {groups.map((g) => (
        <StandTextureGroup key={g.key} url={g.url} list={g.list} yAt={yAt} />
      ))}
      {plaques.geometry ? <StaticGeo geometry={plaques.geometry} castShadow={false} /> : null}
      <TextAtlasBatch items={plaques.signs} />
    </group>
  );
}

export function Ch5NpcStands({ mapId, L, yAt }) {
  const [flagTick, setFlagTick] = useState(0);
  useEffect(() => {
    const sigOf = () => `${chapter.CH05_side_greed_done}|${chapter.CH05_unrest_started}|${chapter.CH05_unrest_cleared}|${chapter.ch5DaozhiPresent ? '1' : '0'}|${story.talkId ? '1' : '0'}`;
    let last = sigOf();
    const id = setInterval(() => {
      const sig = sigOf();
      if (sig !== last) {
        last = sig;
        setFlagTick((t) => t + 1);
      }
    }, 250);
    return () => clearInterval(id);
  }, []);
  const stands = useMemo(() => getCh5NpcStands(mapId, L, {
    CH05_side_greed_done: Boolean(chapter.CH05_side_greed_done),
    CH05_unrest_started: Boolean(chapter.CH05_unrest_started),
    CH05_unrest_cleared: Boolean(chapter.CH05_unrest_cleared),
    daozhiPresent: Boolean(chapter.ch5DaozhiPresent && story.talkId),
    daozhiPos: chapter.ch5DaozhiPos || { x: 13.0, z: 94.5, yaw: 0 },
  }), [mapId, L, flagTick]);
  if (!stands.length) return null;
  return <InnerStands stands={stands} yAt={yAt} />;
}
