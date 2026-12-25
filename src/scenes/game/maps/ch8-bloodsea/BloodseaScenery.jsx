import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { publicUrl } from '../../../../lib/publicUrl';
import { FxLight } from '../../fx/FxLight';
import { InstancedPack, StaticGeo, GhostCrowd } from '../kit/Ch7Scenery';
import { mergeParts, coloredGeo, boxPart, beamBetween } from '../kit/ch7Geometry';
import { CH8_MODELS } from './ch8Models';
import { buildCh8Pack, buildMazeEntranceMarkers } from './ch8Placements';
import { LINKS } from '../links';
import {
  buildStairTreadsGeometry, buildRiftRimGeometry, buildQingwuRockGeometry, buildCavernCeilingGeometry, mergeColored,
  buildMazeEntranceGeometries,
} from './ch8Geometry';
import { RIFT_HOLE, QINGWU_ROCK, HALF, walkSdf } from './layout';
import { terrainHeight } from './heightfield';

/**
 * 血海环境总装：合批岩石/钟乳/断柱 + 台阶石条 + 洞顶冷光缝 + 坠落裂口与铁索 + 失序残魂残响。
 * 残魂只是远处/裂缝里的静态氛围群像（无血条、不追人、不可攻击），不进刷怪表。
 */

const CHAIN_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.5,
  metalness: 0.38,
  flatShading: true,
});

let chainTplPromise = null;
function getChainTemplate() {
  if (!chainTplPromise) {
    chainTplPromise = new GLTFLoader().loadAsync(publicUrl(CH8_MODELS.c8ChainSegment)).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const parts = [];
      gltf.scene.traverse((node) => {
        if (!node.isMesh || !node.geometry) return;
        const g = node.geometry.clone();
        g.applyMatrix4(node.matrixWorld);
        parts.push(coloredGeo(g, '#ffffff'));
      });
      const merged = mergeParts(parts);
      merged.computeBoundingBox();
      const b = merged.boundingBox;
      // 中心归零（铁索环中心对齐样条点），长轴保持 X
      merged.translate(-(b.min.x + b.max.x) * 0.5, -(b.min.y + b.max.y) * 0.5, -(b.min.z + b.max.z) * 0.5);
      return merged;
    });
  }
  return chainTplPromise;
}

export function ChainLinks({ links }) {
  const [geo, setGeo] = useState(null);
  useEffect(() => {
    let alive = true;
    getChainTemplate().then((g) => { if (alive) setGeo(g); });
    return () => { alive = false; };
  }, []);

  const matrices = useMemo(() => {
    if (!geo) return [];
    const m4 = new THREE.Matrix4();
    const qAlign = new THREE.Quaternion();
    const qRoll = new THREE.Quaternion();
    const xAxis = new THREE.Vector3(1, 0, 0);
    const dir = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    return links.map((l) => {
      dir.set(l.tx, l.ty, l.tz).normalize();
      qAlign.setFromUnitVectors(xAxis, dir);
      qRoll.setFromAxisAngle(xAxis, l.roll);
      qAlign.multiply(qRoll);
      pos.set(l.x, l.y, l.z);
      // 链环沿长轴搭接步进 0.66 倍，模型沿 X 拉伸使环与环扣住
      scale.set(l.scale * 1.05, l.scale, l.scale);
      m4.compose(pos, qAlign, scale);
      return m4.clone();
    });
  }, [geo, links]);

  if (!geo || !matrices.length) return null;
  return <ChainInstanced geo={geo} matrices={matrices} />;
}

function ChainInstanced({ geo, matrices }) {
  const ref = useRef();
  useLayoutEffect(() => {
    if (!ref.current) return;
    matrices.forEach((m, i) => ref.current.setMatrixAt(i, m));
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [matrices]);
  return (
    <instancedMesh
      ref={ref}
      args={[geo, CHAIN_MAT, matrices.length]}
      castShadow={false}
      receiveShadow
      frustumCulled={false}
    />
  );
}

/** 坠落裂口深坑内壁与底部的暗红潮光（脚底归 0 的台面往下挖视觉深坑，由碰撞圆挡住玩家不踏空）。 */
function buildRiftPitGeometries() {
  const wall = new THREE.CylinderGeometry(RIFT_HOLE.r + 0.02, RIFT_HOLE.r * 0.72, 3.1, 22, 1, true);
  const yTop = terrainHeight(RIFT_HOLE.x, RIFT_HOLE.z - RIFT_HOLE.r - 0.8);
  wall.translate(RIFT_HOLE.x, yTop - 1.5, RIFT_HOLE.z);
  const wallGeo = coloredGeo(wall, '#16070b');
  // CylinderGeometry 法线朝外，内面可见需翻转绕序或 DoubleSide：StaticGeo 本身 DoubleSide，直接用

  const bottom = new THREE.CircleGeometry(RIFT_HOLE.r * 0.95, 22);
  bottom.rotateX(-Math.PI / 2);
  bottom.translate(RIFT_HOLE.x, yTop - 3.05, RIFT_HOLE.z);
  const bottomGeo = coloredGeo(bottom, '#5c101c');

  // 洞里往下伸的几根斜断石骨柱（压住空旷感）
  const ribs = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const r0 = RIFT_HOLE.r * 0.82;
    beamBetween(
      ribs,
      [RIFT_HOLE.x + Math.cos(a) * r0, yTop - 0.4, RIFT_HOLE.z + Math.sin(a) * r0],
      [RIFT_HOLE.x + Math.cos(a) * r0 * 0.4, yTop - 2.9, RIFT_HOLE.z + Math.sin(a) * r0 * 0.4],
      0.16,
      0.16,
      '#2b1218',
    );
  }
  return { wallGeo: mergeParts([wallGeo, ...ribs]), bottomGeo };
}

/** 冷光缝上方的冷灰白光板与从裂口斜照到石脊的极淡冷光薄雾柱。 */
function ColdLightShaft() {
  const shaftGeo = useMemo(() => {
    // 圆锥顶在小圆（门隙冷光缝附近），底大圆落在石脊晚宁附近，斜照
    const top = new THREE.Vector3(0, 32.2, -4.5);
    const bot = new THREE.Vector3(0, 0.2, -8.0);
    const dir = new THREE.Vector3().subVectors(top, bot);
    const h = dir.length();
    const g = new THREE.CylinderGeometry(1.9, 6.2, h, 20, 1, true);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3().addVectors(top, bot).multiplyScalar(0.5),
      q,
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(m);
    return g;
  }, []);
  return (
    <group>
      {/* 冷光缝上方透光的冷灰白雾面（不是纯白天空盒，低亮度带雾） */}
      <mesh position={[0, 37.5, -4.5]} rotation={[-Math.PI / 2, 0, 0.16]}>
        <planeGeometry args={[9, 32]} />
        <meshBasicMaterial color="#8498b0" side={THREE.DoubleSide} fog />
      </mesh>
      <mesh geometry={shaftGeo} renderOrder={3}>
        <meshBasicMaterial
          color="#9cb2cc"
          transparent
          opacity={0.042}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          fog={false}
        />
      </mesh>
    </group>
  );
}

/** 石台外沿破碎的残门阶石栏/矮坎（只摆在非行走区外沿，当看得见的湿石边界语言）。 */
function buildRimRuinsGeometry() {
  const list = [];
  // 在入口观察台和主石脊部分外缘摆低矮残石墩（都放在 edgeOver > 0.25 外侧水里半埋，不占可走路面）
  const ringCenters = [
    [0, -1.5, 8.2, 6.8, 14],
    [0, 12.6, 7.4, 5.4, 12],
    [0, 32, 9.4, 7.2, 14],
  ];
  for (const [cx, cz, rx, rz, n] of ringCenters) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + cx * 0.1;
      const x = cx + Math.cos(a) * rx;
      const z = cz + Math.sin(a) * rz;
      if (walkSdf(x, z) < 0.35) continue;
      const y = terrainHeight(x, z);
      const h = 0.35 + ((i * 37) % 10) * 0.04;
      boxPart(list, 0.7, h, 0.65, '#2e2e36', x, y + h * 0.35, z, [0, a, (i % 3 - 1) * 0.08]);
    }
  }
  // 上方门隙裂口残门框（在两柱断柱顶搭一截断裂斜梁，标志门隙曾有的门框残骸，位于台后缘高处，不挡玩家通行）
  const yF = terrainHeight(0, 33);
  boxPart(list, 1.1, 4.2, 1.1, '#2c2b32', -4.6, yF + 1.8, 34.2, [0.04, 0.08, 0.06]);
  boxPart(list, 1.1, 3.3, 1.1, '#2c2b32', 4.6, yF + 1.4, 34.2, [-0.05, -0.06, -0.1]);
  // 两根残门框柱加进碰撞 OBB 由测试核对？它们在台后 x=±4.6 z=34.2，远离出生点与所有路，加碰撞盒放 layout 中。
  boxPart(list, 5.4, 0.72, 1.15, '#33323a', -2.4, yF + 3.85, 34.2, [0, 0, -0.18]);
  boxPart(list, 2.2, 0.65, 1.05, '#302f37', 2.9, yF + 2.95, 34.2, [0.12, 0.05, -0.38]);
  return mergeParts(list);
}

export default function BloodseaScenery() {
  const pack = useMemo(() => buildCh8Pack(terrainHeight), []);
  const entranceData = useMemo(() => {
    const bLink = LINKS['ch8-bloodsea']?.leave.find((g) => g.to === 'ch8-stele-maze') || { x: -48.5, z: -41.5, yaw: Math.PI * 0.25 };
    const markers = buildMazeEntranceMarkers(bLink, bLink.yaw ?? 0);
    return { markers, ...buildMazeEntranceGeometries(markers) };
  }, []);
  const geos = useMemo(() => {
    const pit = buildRiftPitGeometries();
    return {
      treads: buildStairTreadsGeometry(),
      riftRim: buildRiftRimGeometry(RIFT_HOLE.x, RIFT_HOLE.z, RIFT_HOLE.r),
      qingRock: buildQingwuRockGeometry(QINGWU_ROCK.x, QINGWU_ROCK.z, QINGWU_ROCK.r, QINGWU_ROCK.height),
      ceiling: buildCavernCeilingGeometry(),
      rimRuins: buildRimRuinsGeometry(),
      pitWall: pit.wallGeo,
      pitBottom: pit.bottomGeo,
    };
  }, []);

  // 失序残魂残响：裂口深坑里浮出的半身暗影 + 远水雾里回不了岸的残魂（不可达、无血条、不参战）
  const ghosts = useMemo(() => {
    const yHole = terrainHeight(RIFT_HOLE.x, RIFT_HOLE.z - RIFT_HOLE.r - 0.8);
    const list = [
      { pose: 3, x: -0.55, z: 35.3, y: yHole - 0.9, yaw: Math.PI, scale: 0.95, color: '#8f9aa8' },
      { pose: 4, x: 0.6, z: 35.8, y: yHole - 1.15, yaw: Math.PI - 0.4, scale: 0.9, color: '#9aa2ad' },
      { pose: 2, x: 0.05, z: 36.2, y: yHole - 1.35, yaw: Math.PI + 0.3, scale: 0.92, color: '#7f8a98' },
    ];
    const far = [
      [-19, -26, 0], [-27, -19, 3], [21, -25, 4], [15, -32, 1], [-11, -36, 2], [26, -36, 0],
    ];
    for (const [x, z, pose] of far) {
      if (walkSdf(x, z) < 5) continue;
      list.push({ pose, x, z, y: 0.02, yaw: Math.atan2(-x, -z - 4), scale: 1.02, color: '#7a828f' });
    }
    void HALF;
    return list;
  }, []);

  return (
    <group>
      <Suspense fallback={null}>
        <InstancedPack items={pack.items} models={CH8_MODELS} />
      </Suspense>
      <ChainLinks links={pack.chainLinks} />

      <StaticGeo geometry={geos.treads} roughness={0.56} metalness={0.04} castShadow={false} />
      <StaticGeo geometry={geos.riftRim} roughness={0.68} />
      <StaticGeo geometry={geos.qingRock} roughness={0.62} />
      <StaticGeo geometry={geos.rimRuins} roughness={0.7} />
      <StaticGeo geometry={entranceData.bodyGeo} roughness={0.64} metalness={0.04} castShadow={false} />
      <mesh geometry={entranceData.glowGeo}>
        <meshBasicMaterial vertexColors fog />
      </mesh>
      <StaticGeo geometry={geos.pitWall} roughness={0.85} castShadow={false} />
      <mesh geometry={geos.pitBottom}>
        <meshBasicMaterial vertexColors fog />
      </mesh>
      <StaticGeo geometry={geos.ceiling} roughness={0.95} castShadow={false} receiveShadow={false} />

      <ColdLightShaft />
      {/* 裂口暗红潮光与晚宁前方潮面反光（都走常驻 FxLight 池，绝不新增裸 pointLight） */}
      <FxLight color="#c82438" intensity={1.7} distance={10} decay={2} position={[RIFT_HOLE.x, terrainHeight(RIFT_HOLE.x, 33) + 1.1, RIFT_HOLE.z]} />
      <FxLight color="#a81e30" intensity={1.25} distance={13} decay={2} position={[0, 0.7, -11.5]} />
      {/* 支线石门 B 两侧冷青鬼火灯（全走 FxLight 池）：与暗红潮海形成冷暖对比，让偏僻入口在拐弯处可辨认 */}
      {entranceData.markers.lanterns.map((l, i) => (
        <FxLight key={`mazeLantern${i}`} color="#5be6d0" intensity={2.5} distance={19} decay={2} position={[l.x, 3.1, l.z]} />
      ))}

      <GhostCrowd ghosts={ghosts} />
    </group>
  );
}

export { mergeColored };
