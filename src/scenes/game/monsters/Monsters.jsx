import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { story } from '../story/storyStore';
import { consumeMonsterHitstop, world } from '../stores/combatStore';
import { applyInstanceAlpha, instanceAlphaAttribute } from '../../../lib/materials/instanceAlpha';
import { buildMonsterBatches, MONSTER_LAYOUT } from './monsterBatch';
import { isRiggedKind, loadMonsterGlbs } from './monsterGlb';
import { createRigActor, disposeRigActor, loadMonsterRigs, tickRigActor } from './monsterRig';
import { MONSTER_KINDS } from './kinds';
import { attachBossSkinAndWeapon, HuangshanBossAura } from './HuangshanBossExtras';
import { loadedMap } from '../maps/registry';
import { ritePackKey, subscribeRite } from '../story/askRite';
import { bindMonsterPack, unbindMonsterPack, subscribeMonsterPack, getMonsterPackRev } from './pack';
import { guardFrame, reportGameError } from '../debug/reportError';
import { DEATH_FADE, tickMonster } from './sim';
import { balanceMonsterPack, createWildRespawnState, guardWildRespawns } from './wildBalance';

/**
 * 地图怪物：单 useFrame 驱动全部 AI + 血条，避免 100+ 订阅卡进游戏。
 * 身体按「种类 × 粗糙度」合批成 InstancedMesh；每只怪只保留空的 group/body 节点给 AI 写变换。
 */

const DEAD_GRAY = new THREE.Color('#8a8a8a');
const LIVE = new THREE.Color('#ffffff');
/** 死亡后不透明度高于这个值时仍按不透明画（原先逐材质版本此时也写深度） */
const OPAQUE_FADE = 0.92;
const _m = new THREE.Matrix4();

const BAR_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BAR_FRAG = /* glsl */ `
uniform float uHp;
uniform float uLag;
uniform float uFlash;
uniform float uBoss;
uniform float uAspect;
varying vec2 vUv;
float sdRound(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  float outer = sdRound(p, vec2(uAspect * 0.5 - 0.015, 0.455), 0.4);
  float aOuter = 1.0 - smoothstep(-0.025, 0.015, outer);
  if (aOuter < 0.01) discard;
  vec3 rimTop = mix(vec3(0.78, 0.75, 0.68), vec3(1.0, 0.86, 0.52), uBoss);
  vec3 rimBot = mix(vec3(0.20, 0.20, 0.20), vec3(0.44, 0.31, 0.16), uBoss);
  vec3 col = mix(rimBot, rimTop, smoothstep(-0.46, 0.46, p.y));
  float inset = 0.105;
  float inner = sdRound(p, vec2(uAspect * 0.5 - 0.015 - inset, 0.455 - inset), 0.3);
  float aInner = 1.0 - smoothstep(-0.025, 0.005, inner);
  col = mix(col, mix(vec3(0.055, 0.065, 0.085), vec3(0.09, 0.055, 0.06), uBoss), aInner);
  float xL = -uAspect * 0.5 + 0.015 + inset;
  float xR = uAspect * 0.5 - 0.015 - inset;
  float span = max(0.001, xR - xL);
  float inY = smoothstep(-0.34, -0.30, p.y) * (1.0 - smoothstep(0.30, 0.34, p.y));
  float lagX = xL + uLag * span;
  float lagMask = smoothstep(xL - 0.008, xL + 0.012, p.x) * (1.0 - smoothstep(lagX - 0.006, lagX + 0.012, p.x)) * inY * aInner;
  vec3 lagCol = mix(vec3(0.82, 0.76, 0.64), vec3(1.0, 0.86, 0.52), uBoss * 0.6);
  float hpX = xL + uHp * span;
  float hpMask = smoothstep(xL - 0.008, xL + 0.012, p.x) * (1.0 - smoothstep(hpX - 0.004, hpX + 0.012, p.x)) * inY * aInner;
  float low = 1.0 - smoothstep(0.24, 0.42, uHp);
  vec3 cTop = mix(vec3(1.0, 0.42, 0.30), vec3(1.0, 0.78, 0.34), low * 0.85);
  vec3 cBot = mix(vec3(0.70, 0.10, 0.12), vec3(0.78, 0.36, 0.08), low * 0.85);
  if (uBoss > 0.5) {
    cTop = mix(cTop, vec3(1.0, 0.33, 0.22), 0.5);
    cBot = mix(cBot, vec3(0.46, 0.03, 0.06), 0.55);
  }
  vec3 fillCol = mix(cBot, cTop, smoothstep(-0.3, 0.32, p.y));
  fillCol += vec3(1.0, 0.94, 0.82) * smoothstep(0.12, 0.26, p.y) * (1.0 - smoothstep(0.26, 0.36, p.y)) * 0.22;
  fillCol = mix(fillCol, vec3(1.0, 0.97, 0.88), uFlash * 0.72);
  col = mix(col, lagCol, lagMask);
  col = mix(col, fillCol, hpMask);
  if (uBoss > 0.5) {
    vec2 d1 = vec2(p.x + uAspect * 0.5 - 0.4, p.y);
    vec2 d2 = vec2(p.x - uAspect * 0.5 + 0.4, p.y);
    float g1 = 1.0 - smoothstep(0.04, 0.06, abs(d1.x) + abs(d1.y));
    float g2 = 1.0 - smoothstep(0.04, 0.06, abs(d2.x) + abs(d2.y));
    col = mix(col, vec3(1.0, 0.86, 0.46), (g1 + g2) * 0.9);
  }
  gl_FragColor = vec4(col, aOuter);
}
`;


function makeMaterial(rough, dying) {
  const mat = new THREE.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    color: dying ? DEAD_GRAY : LIVE,
    roughness: rough,
    metalness: 0,
  });
  if (dying) {
    mat.transparent = true;
    mat.depthWrite = false;
    applyInstanceAlpha(mat);
  }
  return mat;
}

function makeInstanced(geometry, material, cap) {
  const mesh = new THREE.InstancedMesh(geometry, material, cap);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function buildRenderBatches(pack, glbByKind) {
  const caps = {};
  for (const m of pack) caps[m.kind] = (caps[m.kind] || 0) + 1;
  // 先筛真正需要旧程序化合批的怪（非骨骼怪且在 MONSTER_LAYOUT 中定义）；当前生产怪表全不满足，直接零烘焙返回
  const batchKinds = Object.keys(caps).filter((k) => !isRiggedKind(k) && MONSTER_LAYOUT[k]);
  const byKind = {};
  const meshes = [];
  if (!batchKinds.length) return { byKind, meshes };
  const baked = buildMonsterBatches(undefined, glbByKind);
  for (const kind of batchKinds) {
    const cap = caps[kind];
    byKind[kind] = (baked[kind] || []).map(({ rough, geometry }) => {
      const alpha = instanceAlphaAttribute(cap);
      geometry.setAttribute('aAlpha', alpha);
      const live = makeInstanced(geometry, makeMaterial(rough, false), cap);
      for (let i = 0; i < cap; i++) live.setColorAt(i, LIVE);
      live.instanceColor.setUsage(THREE.DynamicDrawUsage);
      const dying = makeInstanced(geometry, makeMaterial(rough, true), cap);
      meshes.push(live, dying);
      return { live, dying, alpha };
    });
  }
  return { byKind, meshes };
}

const MonsterVisual = memo(function MonsterVisual({ state, register, unregister }) {
  const group = useRef();
  const body = useRef();
  const bar = useRef();
  const fill = useRef();
  const spec = MONSTER_KINDS[state.kind];
  const barW = spec.boss ? 1.9 : 0.86;
  const barH = spec.boss ? 0.13 : 0.095;
  const barMat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: BAR_VERT,
    fragmentShader: BAR_FRAG,
    uniforms: {
      uHp: { value: 1 },
      uLag: { value: 1 },
      uFlash: { value: 0 },
      uBoss: { value: spec.boss ? 1 : 0 },
      uAspect: { value: barW / barH },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  }), [barW, barH, spec.boss]);
  useEffect(() => () => barMat.dispose(), [barMat]);

  useLayoutEffect(() => {
    register(state.id, { group, body, bar, fill });
    return () => unregister(state.id);
  }, [state.id, register, unregister]);

  return (
    <group ref={group} position={[state.x, state.y, state.z]} scale={spec.scale}>
      {(state.kind === 'titan' || state.kind === 'wyrm') ? <HuangshanBossAura kind={state.kind} scale={spec.scale} /> : null}
      <group ref={body} />
      <group ref={bar} position={[0, spec.hpY + (spec.boss ? 0.26 : 0), 0]}>
        <mesh ref={fill} material={barMat} scale={[barW, barH, 1]} renderOrder={12} frustumCulled={false}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      </group>
    </group>
  );
});

/** 把本帧每只怪的 group×body 变换写进对应批次 */
function writeInstances(pack, refs, byKind, counts) {
  for (const kind in counts) counts[kind].live = counts[kind].dying = 0;
  for (let i = 0; i < pack.length; i++) {
    const m = pack[i];
    const batches = byKind[m.kind];
    const r = refs.get(m.id);
    const group = r?.group.current;
    const body = r?.body.current;
    if (!batches || !group || !body || !group.visible) continue;
    group.updateMatrix();
    body.updateMatrix();
    _m.multiplyMatrices(group.matrix, body.matrix);
    const k = m.dead ? m.fade / DEATH_FADE : 1;
    const c = counts[m.kind];
    if (!m.dead || k > OPAQUE_FADE) {
      const idx = c.live++;
      for (const b of batches) {
        b.live.setMatrixAt(idx, _m);
        b.live.setColorAt(idx, m.dead ? DEAD_GRAY : LIVE);
      }
    } else {
      const idx = c.dying++;
      for (const b of batches) {
        b.dying.setMatrixAt(idx, _m);
        b.alpha.array[idx] = k;
      }
    }
  }
  for (const kind in counts) {
    const c = counts[kind];
    for (const b of byKind[kind]) {
      b.live.count = c.live;
      b.live.instanceMatrix.needsUpdate = true;
      b.live.instanceColor.needsUpdate = true;
      b.dying.count = c.dying;
      b.dying.instanceMatrix.needsUpdate = true;
      b.alpha.needsUpdate = true;
    }
  }
}


/**
 * 黄山步道（第四程练级图）专属普通小怪血量与药品掉率（只作用于本图普通小怪，不污染全局 MONSTER_KINDS 与第二章同种怪）：
 * - 正常同阶段武器（木杖/玄铁短戟/霜华杖）打小怪约 3~5 刀，不会一刀秒；拿血棘魔剑照样一两刀速刷（不设锁血）；
 * - 普通怪在原有掉落外再独立掷一份丹药补充表（回血丹/回蓝药/凝元丹等），配合 18~26s 自动刷新方便囤药带到后面章节；
 * - 血棘魔剑仍只归西北山坳彩蛋，普通怪不掉血剑；两只小 Boss 数值与掉落保持不变。
 */
export const HUANGSHAN_MOB_HP_MAX = Object.freeze({ pebble: 220, fox: 260, crow: 240, golem: 360 });
export const HUANGSHAN_EXTRA_DROP = Object.freeze({ hp: 0.4, mp: 0.25, hpMid: 0.22, hpBig: 0.05, mpBig: 0.08 });

export function applyHuangshanGrindPack(pack, mapId) {
  if (mapId !== 'huangshan' || !Array.isArray(pack)) return pack;
  return pack.map((m) => {
    if (!m || MONSTER_KINDS[m.kind]?.boss || !(MONSTER_KINDS[m.kind]?.xp > 0)) return m;
    const hpMax = HUANGSHAN_MOB_HP_MAX[m.kind];
    if (!hpMax) return m;
    return { ...m, hpMax, hp: hpMax, extraDrop: { ...HUANGSHAN_EXTRA_DROP } };
  });
}

export default function Monsters({ mapId }) {
  const [riteKey, setRiteKey] = useState(() => ritePackKey());
  useEffect(() => subscribeRite(() => setRiteKey(ritePackKey())), []);
  const [packRev, setPackRev] = useState(() => getMonsterPackRev());
  useEffect(() => subscribeMonsterPack(() => setPackRev(getMonsterPackRev())), []);
  const pack = useMemo(() => {
    const map = loadedMap();
    // 怪表由地图自己声明。别的图没准备好时宁可空着，也不能把青石蟹、雾狸拉进来。
    if (typeof map?.buildMonsters !== 'function') return [];
    let raw;
    try {
      raw = map.buildMonsters();
    } catch (err) {
      reportGameError(`monsters/build/${mapId}`, err);
      return [];
    }
    // 野外均衡：普通小怪加密+补空隙均匀分布并开启自动刷新；Boss 与剧情怪不刷新、不克隆。
    return applyHuangshanGrindPack(balanceMonsterPack(raw, mapId, map), mapId);
  }, [mapId, riteKey, packRev]);
  const wildRespawnState = useMemo(() => createWildRespawnState(), [pack]);

  useEffect(() => {
    bindMonsterPack(pack);
    return () => unbindMonsterPack();
  }, [pack]);
  const [glbByKind, setGlbByKind] = useState({});
  const [rigByKind, setRigByKind] = useState({});
  useEffect(() => {
    let live = true;
    const kinds = new Set(pack.map((m) => m.kind));
    loadMonsterGlbs(kinds).then(
      (loaded) => {
        if (live && Object.keys(loaded).length) setGlbByKind(loaded);
      },
      (err) => {
        console.warn('怪物模型没加载上，先用原来的外形', err);
      },
    );
    loadMonsterRigs(kinds).then(
      (loaded) => {
        if (live && Object.keys(loaded).length) setRigByKind(loaded);
      },
      (err) => {
        console.warn('带骨骼的怪物没加载上', err);
      },
    );
    return () => {
      live = false;
    };
  }, [pack]);
  const { byKind, meshes } = useMemo(() => buildRenderBatches(pack, glbByKind), [pack, glbByKind]);
  const counts = useMemo(() => {
    const c = {};
    for (const kind of Object.keys(byKind)) c[kind] = { live: 0, dying: 0 };
    return c;
  }, [byKind]);
  const refs = useRef(new Map());
  const actors = useRef(new Map());
  const frame = useRef(0);
  const rigScanNeeded = useRef(true);

  useEffect(() => {
    rigScanNeeded.current = true;
    const live = actors.current;
    for (const m of pack) {
      const gltf = rigByKind[m.kind];
      const body = refs.current.get(m.id)?.body.current;
      if (!gltf || !body || live.has(m.id)) continue;
      const actor = createRigActor(gltf);
      attachBossSkinAndWeapon(actor, m.kind);
      body.add(actor.root);
      live.set(m.id, actor);
    }
    return () => {
      for (const actor of live.values()) {
        actor.root.parent?.remove(actor.root);
        disposeRigActor(actor);
      }
      live.clear();
      rigScanNeeded.current = true;
    };
  }, [pack, rigByKind]);

  useEffect(
    () => () => {
      for (const mesh of meshes) {
        mesh.material.dispose();
        mesh.dispose();
      }
      for (const kind of Object.keys(byKind)) for (const b of byKind[kind]) b.live.geometry.dispose();
    },
    [byKind, meshes],
  );

  const register = useMemo(
    () => (id, r) => {
      refs.current.set(id, r);
      rigScanNeeded.current = true;
    },
    [],
  );
  const unregister = useMemo(
    () => (id) => {
      refs.current.delete(id);
    },
    [],
  );

  useFrame(
    guardFrame('monsters/Monsters', ({ camera }, dtRaw) => {
      // 稳态所有骨骼 actor 已挂接时不再每帧扫全 pack 做 Map 查询（暂停/对话期间同样静默）
      if (rigScanNeeded.current) {
        for (let i = 0; i < pack.length; i++) {
          const m = pack[i];
          const r = refs.current.get(m.id);
          const gltf = rigByKind[m.kind];
          if (!gltf || !r?.body.current || actors.current.has(m.id)) continue;
          const actor = createRigActor(gltf);
          attachBossSkinAndWeapon(actor, m.kind);
          r.body.current.add(actor.root);
          actors.current.set(m.id, actor);
        }
        rigScanNeeded.current = !pack.every((m) => !rigByKind[m.kind] || actors.current.has(m.id));
      }
      if (world.paused || story.talkId) return;
      frame.current += 1;
      const dt = Math.min(dtRaw, 0.05);
      const ctx = { dt, dtRaw, camera, frame: frame.current };
      for (let i = 0; i < pack.length; i++) {
        const m = pack[i];
        const r = refs.current.get(m.id);
        if (!r) continue;
        try {
          // 每只怪独立消耗自己的局部顿帧：被顿住的怪 AI/前摇/冷却与骨骼动画同冻，其他怪与任务时钟照常
          const hs = consumeMonsterHitstop(m, dt);
          tickMonster(m, r, { dt: hs.dt, dtRaw, camera, frame: ctx.frame, frozen: hs.frozen });
          tickRigActor(actors.current.get(m.id), m, hs.dt);
        } catch (err) {
          reportGameError(`monsters/tick/${m.kind}:${m.id}`, err);
        }
      }
      guardWildRespawns(pack, dtRaw, wildRespawnState, { map: loadedMap() });
      if (meshes.length) writeInstances(pack, refs.current, byKind, counts);
    }),
  );

  return (
    <group>
      {meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      {pack.map((m) => (
        <MonsterVisual key={m.id} state={m} register={register} unregister={unregister} />
      ))}
    </group>
  );
}
