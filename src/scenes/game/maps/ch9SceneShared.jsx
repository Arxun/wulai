import { useEffect, useMemo, useRef } from 'react';
import { standTextureUrl } from '../story/thumbAssetUrls';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { buildGridGround } from './kit/GridGround';
import { groundDetail } from './kit/groundDetail';
import { isGamePerfMobile } from '../config/perf';
import { publicUrl } from '../../../lib/publicUrl';
import { loadCh9Module } from '../story/ch9Bridge';
import { interact } from '../story/chapter1';
import { LINKS } from './links';
import MapGate from './MapGate';
import { ch9Rt } from '../story/chapter9RuntimeData';
import { buildCh9GourdGeo, buildCh9MojieGeo } from './ch9SceneGeos';

/** 第九程统一地面（夜青石/花岗岩顶点色 + 细颗粒贴图） */
export function Ch9Ground({ terrainHeight, gridX, gridZ, paint }) {
  const geo = useMemo(() => buildGridGround(terrainHeight, gridX, gridZ, paint), [terrainHeight, gridX, gridZ, paint]);
  const detail = useMemo(() => groundDetail(isGamePerfMobile()), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.66} metalness={0.06} map={detail.map} />
    </mesh>
  );
}

/** 懒加载第九程剧情导演（三张 ch9 图各自挂载，切换地图安全重入） */
export function Ch9Director() {
  const drill = useMemo(() => (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('drill') === '1' : false), []);
  const modRef = useRef(null);
  useEffect(() => {
    let alive = true;
    loadCh9Module().then((mod) => {
      if (!alive) return;
      modRef.current = mod;
      mod.enterCh9Scene({ drill });
    }).catch((err) => console.error('[ch9] 逻辑加载失败', err));
    return () => {
      alive = false;
      if (modRef.current) modRef.current.resetCh9Session();
      modRef.current = null;
    };
  }, [drill]);
  useFrame((_, dt) => {
    if (modRef.current) modRef.current.tickCh9(Math.min(dt, 0.1), { drill });
  });
  return null;
}

/** 双向互通门牌：支持 noModelIds 只跑踩盒切图不画石门楼（月洞门用自己的实景门墙） */
export function Ch9Gates({ mapId, noModelIds = [] }) {
  const leaves = LINKS[mapId]?.leave || [];
  return (
    <group>
      {leaves.map((g) => {
        const hide = noModelIds.includes(g.hotspot.id);
        return (
          <MapGate
            key={g.to}
            kind={g.kind}
            x={g.x}
            z={g.z}
            yaw={g.yaw}
            label={g.label}
            halfW={g.halfW}
            halfD={g.halfD}
            showModel={!hide}
            marker={!hide}
            onEnter={() => interact(g.hotspot.id)}
          />
        );
      })}
    </group>
  );
}

/** 读取立绘 PNG 的真实人物像素上下边距（离屏 2D canvas 下采样一次，换任何新立绘都自动贴地） */
function measureStandTrim(img) {
  try {
    if (!img || !img.width || !img.height) return { topFrac: 0, bottomFrac: 0 };
    const w = 128, h = Math.max(16, Math.min(256, Math.round((img.height / img.width) * w)));
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    let topY = -1, botY = -1;
    for (let y = 0; y < h; y++) {
      let hit = false;
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 40) { hit = true; break; }
      }
      if (hit) { if (topY < 0) topY = y; botY = y; }
    }
    if (topY < 0) return { topFrac: 0, bottomFrac: 0 };
    return { topFrac: (topY + 0.5) / h, bottomFrac: (h - 1 - botY) / h };
  } catch {
    return { topFrac: 0, bottomFrac: 0 };
  }
}

/** 角色立绘卡：纯平面 planeGeometry、SRGB、脚底自动精确贴地、仅角色在本图时显示 */
export function Ch9Stand({ url, who, mapId, terrainHeight, getX, getZ, getHeight }) {
  const map = useTexture(standTextureUrl(publicUrl(url)));
  useEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
  }, [map]);
  const trim = useMemo(() => measureStandTrim(map.image), [map]);
  const group = useRef(), card = useRef();
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    map, transparent: true, alphaTest: 0.2, depthWrite: true, side: THREE.DoubleSide, color: '#c8d4e6',
  }), [map]);
  const nightTint = useMemo(() => new THREE.Color('#c8d4e6'), []);
  const dawnTint = useMemo(() => new THREE.Color('#ffffff'), []);

  useFrame(({ camera, clock }) => {
    if (!group.current || !card.current) return;
    const whoMap = who ? ch9Rt[`${who}Map`] : mapId;
    const vis = whoMap === mapId && (ch9Rt.activeMap === mapId || !ch9Rt.activeMap);
    group.current.visible = vis;
    if (!vis) return;
    const x = getX(), z = getZ();
    group.current.position.set(x, terrainHeight(x, z), z);
    const imgAspect = map.image?.width && map.image?.height ? map.image.width / map.image.height : 0.5625;
    const visFrac = Math.max(0.4, 1 - trim.topFrac - trim.bottomFrac);
    const planeH = getHeight() / visFrac;
    card.current.scale.set(planeH * imgAspect, planeH, 1);
    card.current.position.y = planeH * (0.5 - trim.bottomFrac);
    card.current.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z);
    card.current.rotation.z = Math.sin(clock.elapsedTime * 1.2) * 0.004;
    mat.color.copy(nightTint).lerp(dawnTint, ch9Rt.dawnK);
  });

  return (
    <group ref={group}>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.34, 16]} />
        <meshBasicMaterial color="#070a10" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <mesh ref={card} material={mat}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </group>
  );
}

/**
 * 酒葫芦 3D 道具（坐姿谢孤鸿立绘腰间本身无葫芦，由这里驱动三态）：
 * - waist：挂在坐姿立绘左腰（卡前方 10cm，随镜头朝向绕身同步）
 * - floor：放在他面前石板地上，贴地躺稳
 * - taken：腰间和地上都不渲染
 */
export function Ch9Gourds({ mapId, terrainHeight, showWaistGourd = true }) {
  const geo = useMemo(() => buildCh9GourdGeo(), []);
  const waistRef = useRef(), floorRef = useRef();
  useFrame(({ camera }) => {
    const here = ch9Rt.gourdMap === mapId && (ch9Rt.activeMap === mapId || !ch9Rt.activeMap);
    const gm = ch9Rt.gourdMode;
    if (waistRef.current) {
      waistRef.current.visible = here && showWaistGourd && gm === 'waist';
      if (waistRef.current.visible) {
        const wx = ch9Rt.xieX, wz = ch9Rt.xieZ;
        const gy = terrainHeight(wx, wz);
        const rotY = Math.atan2(camera.position.x - wx, camera.position.z - wz);
        const lx = 0.13, lz = 0.1;
        waistRef.current.position.set(
          wx + Math.sin(rotY) * lz + Math.cos(rotY) * lx,
          gy + 0.49,
          wz + Math.cos(rotY) * lz - Math.sin(rotY) * lx,
        );
        waistRef.current.rotation.set(0.06, rotY, -0.12);
      }
    }
    if (floorRef.current) {
      floorRef.current.visible = here && gm === 'floor';
      if (floorRef.current.visible) {
        const gx = ch9Rt.gourdX, gz = ch9Rt.gourdZ;
        floorRef.current.position.set(gx, terrainHeight(gx, gz) + 0.085, gz);
        floorRef.current.rotation.set(0, 0.6, Math.PI * 0.48);
      }
    }
  });
  return (
    <group>
      <mesh ref={waistRef} geometry={geo} visible={false}><meshStandardMaterial vertexColors roughness={0.58} /></mesh>
      <mesh ref={floorRef} geometry={geo} visible={false}><meshStandardMaterial vertexColors roughness={0.58} /></mesh>
    </group>
  );
}

/** 魔界黑雾暗影（仅 ch9-well 按 mojieAlpha 显示；不发光不露脸） */
export function Ch9MojieShadow({ mapId, terrainHeight }) {
  const geo = useMemo(() => buildCh9MojieGeo(), []);
  const group = useRef(), mat = useRef(), fogMat = useRef();
  useFrame(({ clock }) => {
    const here = ch9Rt.mojieMap === mapId && (ch9Rt.activeMap === mapId || !ch9Rt.activeMap);
    const a = here ? ch9Rt.mojieAlpha : 0;
    if (group.current) {
      group.current.visible = a > 0.02;
      if (group.current.visible) {
        group.current.position.set(ch9Rt.mojieX, terrainHeight(ch9Rt.mojieX, ch9Rt.mojieZ), ch9Rt.mojieZ);
        group.current.rotation.y = Math.sin(clock.elapsedTime * 0.4) * 0.12;
        if (mat.current) mat.current.opacity = a * 0.92;
        if (fogMat.current) fogMat.current.opacity = a * 0.28;
      }
    }
  });
  return (
    <group ref={group} visible={false}>
      <mesh geometry={geo}><meshBasicMaterial ref={mat} vertexColors transparent opacity={0} depthWrite={false} fog /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[0.3, 1.55, 32]} />
        <meshBasicMaterial ref={fogMat} color="#10121c" transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} fog />
      </mesh>
    </group>
  );
}

/** 仙界金线（沿坡面从山下探向老松石坪）与冷钟冷光，只在 ch9-pine 显示 */
export function Ch9GoldAndBell({ mapId, terrainHeight, from, to }) {
  const lineRef = useRef(), lineMat = useRef();
  const bellRef = useRef(), bellMat = useRef();
  const dx = to.x - from.x, dz = to.z - from.z;
  const lenH = Math.hypot(dx, dz);
  useFrame(() => {
    const here = ch9Rt.goldMap === mapId && (ch9Rt.activeMap === mapId || !ch9Rt.activeMap);
    if (lineRef.current) {
      const ga = here ? ch9Rt.goldAlpha : 0;
      lineRef.current.visible = ga > 0.02;
      if (lineRef.current.visible) {
        const yA = terrainHeight(from.x, from.z) + 0.9;
        const yB = terrainHeight(to.x, to.z) + 0.9;
        lineRef.current.position.set(from.x + dx * 0.5 * ga, (yA + yB) * 0.5, from.z + dz * 0.5 * ga);
        lineRef.current.rotation.order = 'YXZ';
        lineRef.current.rotation.set(-Math.atan2(yB - yA, lenH), Math.atan2(dx, dz), 0, 'YXZ');
        const len3 = Math.hypot(lenH, yB - yA);
        lineRef.current.scale.set(1, 1, len3 * ga);
        if (lineMat.current) lineMat.current.opacity = ga * 0.85 * (1 - ch9Rt.dawnK);
      }
    }
    if (bellRef.current) {
      const on = here && ch9Rt.bellFlash > 0.01;
      bellRef.current.visible = on;
      if (bellMat.current) bellMat.current.opacity = on ? ch9Rt.bellFlash * 0.3 : 0;
    }
  });
  return (
    <group>
      <mesh ref={lineRef} visible={false}>
        <boxGeometry args={[0.035, 0.035, 1]} />
        <meshBasicMaterial ref={lineMat} color="#e8dfb0" transparent opacity={0} depthWrite={false} fog={false} />
      </mesh>
      <mesh ref={bellRef} position={[0, 36, -30]} visible={false}>
        <circleGeometry args={[15, 32]} />
        <meshBasicMaterial ref={bellMat} color="#bcd4f0" transparent opacity={0} depthWrite={false} fog={false} />
      </mesh>
    </group>
  );
}

/** 黎明天光同步器：场景雾色、半球光、方向光、天空球向冷灰白晨光插值 */
export function Ch9DawnEnv() {
  const scene = useThree((s) => s.scene);
  const cache = useRef(null);
  const nightC = useMemo(() => ({
    top: new THREE.Color('#060a12'), horizon: new THREE.Color('#1a2434'), bottom: new THREE.Color('#0b1019'),
    fog: new THREE.Color('#131c29'), hemiS: new THREE.Color('#6e82a6'), hemiG: new THREE.Color('#1b202c'), sun: new THREE.Color('#a9bddc'),
  }), []);
  const dawnC = useMemo(() => ({
    top: new THREE.Color('#56657a'), horizon: new THREE.Color('#9aa5b2'), bottom: new THREE.Color('#4a5462'),
    fog: new THREE.Color('#8d98a6'), hemiS: new THREE.Color('#b8c6d8'), hemiG: new THREE.Color('#4f5865'), sun: new THREE.Color('#dfe7f2'),
  }), []);

  useFrame(() => {
    if (!cache.current || cache.current.scene !== scene) {
      const c = { scene, fog: scene.fog, hemi: null, suns: [], sky: null };
      scene.traverse((o) => {
        if (o.isHemisphereLight && !c.hemi) c.hemi = o;
        else if (o.isDirectionalLight) c.suns.push(o);
        else if (o.isMesh && o.geometry?.type === 'SphereGeometry' && o.material?.uniforms?.uTop) c.sky = o.material;
      });
      cache.current = c;
    }
    const c = cache.current;
    const k = ch9Rt.dawnK;
    if (c.fog) c.fog.color.copy(nightC.fog).lerp(dawnC.fog, k);
    if (c.hemi) {
      c.hemi.color.copy(nightC.hemiS).lerp(dawnC.hemiS, k);
      c.hemi.groundColor.copy(nightC.hemiG).lerp(dawnC.hemiG, k);
      c.hemi.intensity = 0.85 + k * 0.55;
    }
    for (let i = 0; i < c.suns.length; i++) {
      if (i === 0) {
        c.suns[i].color.copy(nightC.sun).lerp(dawnC.sun, k);
        c.suns[i].intensity = 0.65 + k * 0.75;
      } else {
        c.suns[i].intensity = 0.35 + k * 0.2;
      }
    }
    if (c.sky?.uniforms) {
      c.sky.uniforms.uTop.value.copy(nightC.top).lerp(dawnC.top, k);
      c.sky.uniforms.uHorizon.value.copy(nightC.horizon).lerp(dawnC.horizon, k);
      c.sky.uniforms.uBottom.value.copy(nightC.bottom).lerp(dawnC.bottom, k);
    }
  });
  return null;
}
