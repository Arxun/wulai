import { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../../../lib/publicUrl';
import { FxLight } from '../../fx/FxLight';
import { StaticGeo, GhostCrowd } from '../kit/Ch7Scenery';
import { mergeParts, coloredGeo, boxPart, beamBetween } from '../kit/ch7Geometry';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { interact } from '../../story/chapter1';
import FallDirector from './FallDirector';
import { buildBonesPack } from '../ch8BonesPack';
import { InstancedPack } from '../kit/Ch7Scenery';
import { CH8_MODELS } from '../ch8-bloodsea/ch8Models';
import { Ch8Ground, Ch8OuterScenery, Ch8Stand, ColdBeam } from '../ch8SceneKit';
import { ChainLinks } from '../ch8-bloodsea/BloodseaScenery';
import BloodseaSea from '../ch8-bloodsea/BloodseaSea';
import { buildRiftRimGeometry, buildQingwuRockGeometry } from '../ch8-bloodsea/ch8Geometry';
import { buildChainLinkItems } from '../ch8Common';
import { GRID_X, GRID_Z, terrainHeight, edgeOver } from './heightfield';
import { fallPaint } from './dress';
import { RIFT, QINGWU_ROCK, QINGWU_FALL, EXIT_GATE } from './layout';

/** 坠落台残门框、外台断碑与石栏远景几何（全部放在可走路线之外）。 */
function buildFallRuinsGeometry() {
  const list = [];
  const y0 = terrainHeight(0, 33.8);
  // 裂口台后方两截残门柱（在 x=±4.5,z=32.5 碰撞圆处）与一截半塌横梁
  for (const sx of [-1, 1]) {
    boxPart(list, 1.05, 4.4, 1.05, '#2e2e37', sx * 4.5, y0 + 1.9, 32.5, [0.03, 0.05 * sx, sx * 0.04]);
  }
  boxPart(list, 4.4, 0.7, 1.0, '#35343d', -2.3, y0 + 4.1, 32.5, [0, 0, -0.16]);

  // 外挑残台上的无字残碑（供玩家阅读探索，位置在台角不挡路）
  for (const [bx, bz] of [[-26.8, -6.2], [27.8, -4.2]]) {
    const by = terrainHeight(bx, bz);
    boxPart(list, 0.9, 0.28, 0.7, '#282830', bx, by + 0.1, bz);
    boxPart(list, 0.72, 1.65, 0.28, '#3c3d47', bx, by + 0.95, bz, [0.06, 0.2, 0.05]);
    // 碑面暗刻槽纹
    for (let k = 0; k < 4; k++) {
      boxPart(list, 0.42, 0.035, 0.03, '#1c1217', bx, by + 1.45 - k * 0.28, bz + 0.14, [0.06, 0.2, 0.05]);
    }
  }
  // 出口石门两侧门柱与门楣（立在 (0, -31) 两侧，门洞中央 x∈[-2.4,2.4] 空出可走人！碰撞与柱一致在 Scene 测试前核对——柱在 x=±3.2，远离 walkPolyline x=0）
  const yg = terrainHeight(EXIT_GATE.x, EXIT_GATE.z);
  boxPart(list, 1.1, 4.6, 1.1, '#2f3038', -3.3, yg + 2.1, EXIT_GATE.z);
  boxPart(list, 1.1, 4.6, 1.1, '#2f3038', 3.3, yg + 2.1, EXIT_GATE.z);
  boxPart(list, 8.2, 0.85, 1.3, '#383842', 0, yg + 4.55, EXIT_GATE.z);
  // 石栏远景（高处晚姝所在石栏后，在图外高处 y=20.5）
  for (let i = -4; i <= 4; i++) {
    boxPart(list, 0.7, 1.1, 0.5, '#2b2d35', i * 1.2 - 3, 20.4, 37.5);
  }
  boxPart(list, 10.5, 0.25, 0.6, '#383a44', -3, 21.05, 37.5);

  void edgeOver;
  return mergeParts(list);
}

/** 裂口深坑内壁与暗红底光。 */
function buildPitWallGeometry() {
  const topY = terrainHeight(0, 27);
  const wall = new THREE.CylinderGeometry(RIFT.r + 0.05, RIFT.r * 0.7, 5.2, 22, 1, true);
  wall.translate(RIFT.x, topY - 2.5, RIFT.z);
  return coloredGeo(wall, '#15060a');
}

export default function Scene() {
  const packParams = useMemo(() => ({
    walkSdf: (x, z) => edgeOver(x, z),
    terrainHeight,
    cx: 0, cz: 4, innerRx: 50, innerRz: 52, seed: 9101, waterY: 0.03, ceilingY: 30,
    anchors: [[0, 28, 12.5], [0, -24, 11.2], [-25, -4, 5.5], [26, -2, 5.5]],
    slabZones: [[0, 28, 8.5, 5.5, 14], [0, -24, 7.5, 4, 10], [-25, -4, 3.2, 3, 5], [26, -2, 3.2, 3, 5]],
  }), []);
  const geos = useMemo(() => ({
    ruins: buildFallRuinsGeometry(),
    riftRim: buildRiftRimGeometry(RIFT.x, RIFT.z, RIFT.r),
    qRock: buildQingwuRockGeometry(QINGWU_ROCK.x, QINGWU_ROCK.z, QINGWU_ROCK.r, QINGWU_ROCK.height),
    pit: buildPitWallGeometry(),
  }), []);

  const chains = useMemo(() => buildChainLinkItems([
    { a: [-30, 27, 42], b: [-7, 8.2, 33], sag: 3.5, scale: 1.6 },
    { a: [30, 27, 42], b: [7, 8.2, 33], sag: 3.5, scale: 1.6 },
  ]), []);

  // 裂口内浮出的失序残魂（纯氛围，不可打不追人；与外侧可刷鬼怪区分）
  const pitGhosts = useMemo(() => ([
    { pose: 3, x: -0.8, z: 30.2, y: terrainHeight(0, 27) - 2.2, yaw: Math.PI, scale: 0.95, color: '#a0aab8' },
    { pose: 4, x: 0.85, z: 30.8, y: terrainHeight(0, 27) - 2.6, yaw: Math.PI + 0.3, scale: 0.9, color: '#8f9aa8' },
    { pose: 2, x: 0.1, z: 31.2, y: terrainHeight(0, 27) - 2.9, yaw: Math.PI - 0.2, scale: 0.92, color: '#96a2b2' },
  ]), []);

  const gate = useMemo(() => gateOf('ch8-fall', 'ch8-bloodsea'), []);
  const bones = useMemo(() => buildBonesPack({
    walkSdf: (x, z) => edgeOver(x, z),
    terrainHeight,
    waterY: 0.03,
    seed: 9621,
    bounds: { x0: -36, x1: 36, z0: -36, z1: 38 },
    avoidCircles: [[0, 23.5, 5], [QINGWU_FALL.x, QINGWU_FALL.z, 3], [0, -31, 5.5], [-26.8, -6.2, 3], [27.8, -4.2, 3]],
    avoidSegments: [[0, 21, 0, -24, 4], [-8, 24, -16, -2, 3.5], [-16, -2, -3, -24, 3.5], [8, 24, 17, 0, 3.5], [17, 0, 3, -24, 3.5]],
    scale: 0.75,
    waterSkulls: 40,
  }), []);

  return (
    <group>
      <FallDirector />
      <Ch8Ground heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={fallPaint} />
      <BloodseaSea waterY={0.03} />
      <Ch8OuterScenery packParams={packParams} />
      <InstancedPack items={bones} models={CH8_MODELS} />

      <StaticGeo geometry={geos.ruins} roughness={0.72} />
      <StaticGeo geometry={geos.riftRim} roughness={0.66} />
      <StaticGeo geometry={geos.qRock} roughness={0.62} />
      <StaticGeo geometry={geos.pit} roughness={0.85} castShadow={false} />

      <ChainLinks links={chains} />
      <ColdBeam from={[0, 30, -2]} to={[0, 0.5, -6]} topR={2.4} botR={7.5} opacity={0.05} />
      <FxLight color="#c82438" intensity={1.9} distance={12} decay={2} position={[RIFT.x, terrainHeight(0, 27) + 0.8, RIFT.z]} />
      <GhostCrowd ghosts={pitGhosts} />

      {/* 青芜在坠落裂口边一手按石；晚姝在上方远处石栏后（只露极小远景，不可达） */}
      <Ch8Stand url="/portraits/qingwu/qingwu-stand.png" position={[QINGWU_FALL.x, terrainHeight(QINGWU_FALL.x, QINGWU_FALL.z), QINGWU_FALL.z]} height={1.68} />
      <Ch8Stand url="/portraits/wanshu/wanshu-stand.png" position={[-3, 21.15, 37.3]} height={1.72} tint="#bcc8d8" shadow={false} />

      {/* 出口石门上的去路标记（点击/走进触发剧情跳转） */}
      {gate ? (
        <MapGate
          {...gate}
          onEnter={() => interact('toBloodsea')}
        />
      ) : null}
    </group>
  );
}
