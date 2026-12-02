import { useGLTF, useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { normalizeModel } from '../../../lib/three/normalizeModel';
import { terrainHeight } from '../maps/huangshan/heightfield';
import { combat, world } from '../stores/combatStore';
import { CAST, nearestCast } from './cast';
import { openTalk, story } from './storyStore';

const tags = new Map();
const legGeo = new THREE.BoxGeometry(0.05, 0.68, 0.05);
const topGeo = new THREE.BoxGeometry(0.86, 0.05, 0.46);
const signGeo = new THREE.PlaneGeometry(0.42, 0.22);

function nameTexture(text) {
  const hit = tags.get(text);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 256, 72);
  g.fillStyle = 'rgba(16, 14, 12, 0.78)';
  g.fillRect(16, 10, 224, 52);
  g.fillStyle = '#f6f1e6';
  g.font = '600 30px "Songti SC", "STSong", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 38);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tags.set(text, tex);
  return tex;
}

function signTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f3ead7';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#6a4630';
  g.lineWidth = 10;
  g.strokeRect(8, 8, 240, 112);
  g.fillStyle = '#3c291f';
  g.font = '600 56px "Songti SC", "STSong", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('半山居', 128, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SIGN = signTexture();

const STAND_H = 1.78;
const TAG_Y = 1.92;
const STAND_GEO = new THREE.PlaneGeometry(1, 1);

/** 抠图留下的品红边是不透明的，只靠 alpha 去不掉。 */
function cutoutMaterial(map) {
  const material = new THREE.MeshBasicMaterial({
    map,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
  material.customProgramCacheKey = () => 'cast-cutout';
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      /* glsl */ `
        #ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, vMapUv );
          float spill = max(sampledDiffuseColor.r, sampledDiffuseColor.b) - sampledDiffuseColor.g;
          float magenta = step(0.16, spill)
            * step(sampledDiffuseColor.g * 1.35 + 0.03, min(sampledDiffuseColor.r, sampledDiffuseColor.b));
          float green = step(sampledDiffuseColor.r + 0.18, sampledDiffuseColor.g)
            * step(sampledDiffuseColor.b + 0.18, sampledDiffuseColor.g)
            * step(0.45, sampledDiffuseColor.g);
          if (sampledDiffuseColor.a < 0.45 || magenta > 0.5 || green > 0.5) discard;
          diffuseColor *= sampledDiffuseColor;
        #endif
      `,
    );
  };
  return material;
}

/** 身子就是那张全身图。单张照片转出来的网格留不住脸上的细节。 */
function NpcBody({ npc }) {
  const map = useTexture(npc.stand);
  const ref = useRef(null);
  const material = useMemo(() => cutoutMaterial(map), [map]);

  useLayoutEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;
    const img = map.image;
    const aspect = img && img.height ? img.width / img.height : 0.3;
    if (ref.current) ref.current.scale.set(STAND_H * aspect, STAND_H, 1);
  }, [map]);

  return (
    <mesh
      ref={ref}
      position={[0, STAND_H / 2, 0]}
      geometry={STAND_GEO}
      material={material}
      castShadow
    />
  );
}

/** 立体人。材质（皮肤贴图、布、头发、皮革的粗糙度）都写在 GLB 里，这里不改。 */
function NpcMesh({ npc }) {
  const gltf = useGLTF(npc.model, false);
  const scene = useMemo(() => gltf.scene.clone(true), [gltf]);

  useLayoutEffect(() => {
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
    });
    normalizeModel(scene, npc.height || STAND_H);
  }, [scene, npc.height]);

  return <primitive object={scene} />;
}

function Npc({ npc, rootRef }) {
  const y = useMemo(() => terrainHeight(npc.x, npc.z), [npc.x, npc.z]);
  const tag = useMemo(() => nameTexture(npc.name), [npc.name]);

  return (
    <group ref={rootRef} position={[npc.x, y, npc.z]} rotation={[0, npc.yaw, 0]}>
      <Suspense fallback={null}>
        {npc.model ? <NpcMesh npc={npc} /> : <NpcBody npc={npc} />}
      </Suspense>
      <sprite position={[0, npc.height ? npc.height + 0.14 : TAG_Y, 0]} scale={[0.96, 0.27, 1]} center={[0.5, 0]}>
        <spriteMaterial map={tag} transparent depthWrite={false} />
      </sprite>
    </group>
  );
}

for (const npc of CAST) {
  if (npc.stand) useTexture.preload(npc.stand);
  if (npc.model) useGLTF.preload(npc.model);
}

/** 晚宁身边一张桌，出生点这边才看得出是店门口 */
function Stall() {
  const npc = CAST[0];
  const x = npc.x - 1.05;
  const z = npc.z + 0.2;
  const y = useMemo(() => terrainHeight(x, z), [x, z]);
  return (
    <group position={[x, y, z]}>
      {[[-0.34, -0.16], [0.34, -0.16], [-0.34, 0.16], [0.34, 0.16]].map(([lx, lz]) => (
        <mesh key={`${lx}${lz}`} geometry={legGeo} position={[lx, 0.34, lz]} castShadow receiveShadow>
          <meshStandardMaterial color="#5c4030" roughness={0.9} />
        </mesh>
      ))}
      <mesh geometry={topGeo} position={[0, 0.7, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#efe6d4" roughness={0.84} />
      </mesh>
      <mesh geometry={signGeo} position={[0, 1.05, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
        <meshStandardMaterial map={SIGN} roughness={0.8} />
      </mesh>
    </group>
  );
}

/** 半山居门口和石阶上的人。走进去第一段话会自己打开。 */
export default function StoryNpcs() {
  const roots = useRef([]);
  useFrame(({ camera }) => {
    for (let i = 0; i < CAST.length; i++) {
      const g = roots.current[i];
      if (!g) continue;
      if (CAST[i].model) {
        g.rotation.y = CAST[i].yaw;
      } else {
        const dx = camera.position.x - g.position.x;
        const dz = camera.position.z - g.position.z;
        g.rotation.y = Math.atan2(dx, dz);
      }
    }
    const near = nearestCast(world.x, world.z);
    const id = near ? near.id : '';
    if (id !== story.nearId) {
      story.nearId = id;
      story.rev += 1;
    }
    if (!world.paused && !combat.dead && !story.talkId && id && !story.heard[id] && !story.greeted[id]) {
      story.greeted[id] = true;
      openTalk(id);
    }
  });

  return (
    <group>
      {CAST.map((npc, i) => (
        <Npc key={npc.id} npc={npc} rootRef={(node) => { roots.current[i] = node; }} />
      ))}
      <Stall />
    </group>
  );
}
