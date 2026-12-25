import { Suspense, useMemo } from 'react';
import { InstancedPack, StaticGeo } from '../kit/Ch7Scenery';
import { FxLight } from '../../fx/FxLight';
import { ch9Rt } from '../../story/chapter9RuntimeData';
import { GOLD_FROM, GOLD_TO, XIE_POS } from '../../story/chapter9RuntimeData';
import { GRID_X, GRID_Z, terrainHeight } from './heightfield';
import { nightPinePaint } from './dress';
import { walkSdf, WALL_BOXES, OLD_PINE, WHITE_GATE } from './layout';
import { buildWhiteStoneGate } from '../kit/ch6Detail';
import { mergeParts } from '../kit/ch7Geometry';
import { InscriptionBatch } from '../kit/Ch6Scenery';
import { CH6_MODELS } from '../kit/ch6Assets';
import {
  buildPerimeterWallGeo, buildPineRootsAndBowlGeo, buildPineStepTreadsGeo, buildClosedShanmenDoorGeo,
} from '../ch9SceneGeos';
import {
  Ch9Director, Ch9Gates, Ch9Gourds, Ch9GoldAndBell, Ch9DawnEnv, Ch9Stand, Ch9Ground,
} from '../ch9SceneShared';
import Ch9BossBattle from '../Ch9BossBattle';
import FarPeaks from '../kit/FarPeaks';

/** 第九程③ 山门外·老松石阶：真高差登山石阶 + 紧闭的天都观白石山门 + 苍松盘根 + 坐姿谢孤鸿（腰间/地面 3D 葫芦三态） */
export default function Scene() {
  const gateBuilt = useMemo(() => {
    const detail = [], texts = [];
    buildWhiteStoneGate(detail, texts, { x: WHITE_GATE.x, y: WHITE_GATE.y, z: WHITE_GATE.z, yaw: WHITE_GATE.yaw, yAt: terrainHeight });
    return { geo: mergeParts(detail), texts };
  }, []);
  const doorGeo = useMemo(() => buildClosedShanmenDoorGeo(terrainHeight, WHITE_GATE), []);
  const wallGeo = useMemo(() => buildPerimeterWallGeo(WALL_BOXES, terrainHeight, 'balustrade'), []);
  const treadsGeo = useMemo(() => buildPineStepTreadsGeo(terrainHeight), []);
  const pineBaseGeo = useMemo(() => buildPineRootsAndBowlGeo(terrainHeight, OLD_PINE, XIE_POS), []);

  const packItems = useMemo(() => {
    const items = [
      // 主老松：13m 级苍松罩住中腰石坪（树径碰撞 r=1.05 与主干对齐）
      { model: 'pineBlack', x: OLD_PINE.x, y: terrainHeight(OLD_PINE.x, OLD_PINE.z) - 0.06, z: OLD_PINE.z, yaw: 0.5, scale: [2.35, 2.3, 2.35] },
      { model: 'guardianLion', x: -3.8, y: terrainHeight(-3.8, -16.5), z: -16.5, yaw: 0.2, scale: 1.5 },
      { model: 'guardianLion', x: 3.8, y: terrainHeight(3.8, -16.5), z: -16.5, yaw: -0.2, scale: 1.5 },
      { model: 'lanternPostWood', x: -5.2, y: terrainHeight(-5.2, 5.2), z: 5.2, yaw: 0, scale: 1.0 },
      { model: 'lanternPostWood', x: 5.2, y: terrainHeight(5.2, 5.2), z: 5.2, yaw: Math.PI, scale: 1.0 },
      { model: 'stoneLantern', x: -11.5, y: terrainHeight(-11.5, 3.2), z: 3.2, yaw: 0.4, scale: 1.15 },
    ];
    // 外圈山石与松树（严格在 walkSdf > 3.0 外沿，不占台阶与路）
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      for (let r = 24; r < 46; r += 1) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (walkSdf(x, z) > 3.2) {
          items.push({ model: i % 2 === 0 ? 'pineSculpted' : 'rockOutcrop', x, y: terrainHeight(x, z) - 1.2, z, yaw: a * 3.1, scale: i % 2 === 0 ? 1.7 : 2.0 });
          break;
        }
      }
    }
    return items;
  }, []);

  return (
    <group>
      <Ch9Ground terrainHeight={terrainHeight} gridX={GRID_X} gridZ={GRID_Z} paint={nightPinePaint} />
      <FarPeaks half={32} border={14} y={-2.0} seed={73} />
      <StaticGeo geometry={wallGeo} roughness={0.82} castShadow={false} />
      <StaticGeo geometry={treadsGeo} roughness={0.78} castShadow={false} />
      <StaticGeo geometry={pineBaseGeo} roughness={0.88} castShadow={false} />
      <StaticGeo geometry={gateBuilt.geo} roughness={0.86} />
      <StaticGeo geometry={doorGeo} roughness={0.85} />
      <InscriptionBatch texts={gateBuilt.texts} />

      <Suspense fallback={null}>
        <InstancedPack items={packItems} yAt={terrainHeight} models={CH6_MODELS} />
      </Suspense>

      {/* 老松石灯、夜坐石灯、山门冷灯 */}
      <FxLight color="#e8ad64" intensity={2.8} distance={16} decay={2} position={[XIE_POS.x + 1.8, terrainHeight(XIE_POS.x, XIE_POS.z) + 2.4, XIE_POS.z + 2.0]} />
      <FxLight color="#e2a35c" intensity={2.2} distance={14} decay={2} position={[-5.2, terrainHeight(-5.2, 5.2) + 2.4, 5.2]} />
      <FxLight color="#b8d2c8" intensity={2.0} distance={20} decay={2} position={[0, terrainHeight(0, -20) + 4.2, -19.5]} />

      <Suspense fallback={null}>
        {/* 坐姿谢孤鸿（腰间无葫芦，葫芦由 Ch9Gourds 按状态挂在腰间/放在地上/收起） */}
        <Ch9Stand url="/portraits/xie/xie-sit-nogourd.png" who="xie" mapId="ch9-pine" terrainHeight={terrainHeight} getX={() => ch9Rt.xieX} getZ={() => ch9Rt.xieZ} getHeight={() => 1.28} />
        <Ch9Stand url="/portraits/luchan/luchan-stand.png" who="luchen" mapId="ch9-pine" terrainHeight={terrainHeight} getX={() => ch9Rt.luchenX} getZ={() => ch9Rt.luchenZ} getHeight={() => 1.77} />
        <Ch9Stand url="/portraits/qingwu/qingwu-stand.png" who="qingwu" mapId="ch9-pine" terrainHeight={terrainHeight} getX={() => ch9Rt.qingwuX} getZ={() => ch9Rt.qingwuZ} getHeight={() => 1.62} />
      </Suspense>
      <Ch9Gourds mapId="ch9-pine" terrainHeight={terrainHeight} showWaistGourd />
      <Ch9GoldAndBell mapId="ch9-pine" terrainHeight={terrainHeight} from={GOLD_FROM} to={GOLD_TO} />
      <Ch9Gates mapId="ch9-pine" />
      <Ch9DawnEnv />
      <Ch9Director />
      <Ch9BossBattle />
    </group>
  );
}
