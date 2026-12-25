import { Suspense, useMemo } from 'react';
import { InstancedPack, StaticGeo } from '../kit/Ch7Scenery';
import { FxLight } from '../../fx/FxLight';
import { ch9Rt } from '../../story/chapter9RuntimeData';
import { GRID_X, GRID_Z, terrainHeight } from './heightfield';
import { nightCourtPaint } from './dress';
import {
  walkSdf, WALL_BOXES, TEA_TABLE, STONE_STOOLS, WEST_MOON, TEA_HOUSE_CORRIDOR,
} from './layout';
import { buildMoonWall } from '../kit/ch6Detail';
import { mergeParts } from '../kit/ch7Geometry';
import { InscriptionBatch } from '../kit/Ch6Scenery';
import { CH6_MODELS } from '../kit/ch6Assets';
import { buildPerimeterWallGeo, buildRoundTeaTableGeo } from '../ch9SceneGeos';
import {
  Ch9Director, Ch9Gates, Ch9Gourds, Ch9DawnEnv, Ch9Stand, Ch9Ground,
} from '../ch9SceneShared';
import FarPeaks from '../kit/FarPeaks';
import CloudSea from '../kit/CloudSea';

/** 第九程② 观外冷茶·抉择庭院：半山悬崖茶台——加大冷茶石桌、茶寮木回廊暖纸窗、石栏外云海远峰、两互通门 + 回内院侧门 */
export default function Scene() {
  const moonBuilt = useMemo(() => {
    const detail = [], texts = [];
    buildMoonWall(detail, texts, { ...WEST_MOON, y: terrainHeight(WEST_MOON.x, WEST_MOON.z) });
    return { geo: mergeParts(detail), texts };
  }, []);
  const wallGeo = useMemo(() => buildPerimeterWallGeo(WALL_BOXES, terrainHeight, 'balustrade'), []);
  const tableGeo = useMemo(() => buildRoundTeaTableGeo(terrainHeight, TEA_TABLE, STONE_STOOLS), []);

  const packItems = useMemo(() => {
    const items = [];
    // 北侧茶寮木回廊：4 座茶寮屋宇总包围盒 x∈[-2,14]、z∈[-17,-13]，与碰撞 OBB 1:1
    for (const cx of [0, 4, 8, 12]) {
      items.push({ model: 'openTeahouse', x: cx, y: terrainHeight(cx, -13.0), z: TEA_HOUSE_CORRIDOR.z, yaw: 0, scale: 1.0 });
    }
    // 石栏外苍松与山石（全部在 walkSdf > 2.8 外沿）
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      for (let r = 22; r < 44; r += 1) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (walkSdf(x, z) > 3.0) {
          items.push({ model: i % 3 === 0 ? 'rockOutcrop' : 'pineSculpted', x, y: terrainHeight(x, z) - 1.2, z, yaw: a * 2.4, scale: i % 3 === 0 ? 2.2 : 1.5 });
          break;
        }
      }
    }
    // 石桌旁两棵造型松（在东侧茶台边界外，不挡动线）
    items.push({ model: 'pineSculpted', x: 24.5, y: terrainHeight(24.5, 11) - 0.2, z: 11, yaw: 0.6, scale: 1.4 });
    items.push({ model: 'lanternPostWood', x: 7.5, y: terrainHeight(7.5, 9.5), z: 9.5, yaw: 0.3, scale: 0.95 });
    items.push({ model: 'lanternPostWood', x: -8.5, y: terrainHeight(-8.5, -10), z: -10, yaw: 1.2, scale: 0.95 });
    return items;
  }, []);

  // 茶寮前檐暖纸窗光带（4 扇大纸窗）
  const paperWindows = [0, 4, 8, 12];

  return (
    <group>
      <Ch9Ground terrainHeight={terrainHeight} gridX={GRID_X} gridZ={GRID_Z} paint={nightCourtPaint} />
      {/* 石栏外的翻涌云海与层叠远山（跟古井院墙完全不同的天际线） */}
      <CloudSea y={-4.6} size={420} seed={61} amp={0.12} opacity={0.62} />
      <FarPeaks half={32} border={14} y={-5.2} seed={61} />

      <StaticGeo geometry={wallGeo} roughness={0.8} castShadow={false} />
      <StaticGeo geometry={tableGeo} roughness={0.68} castShadow={false} />
      <StaticGeo geometry={moonBuilt.geo} roughness={0.82} castShadow={false} />
      <InscriptionBatch texts={moonBuilt.texts} />

      <Suspense fallback={null}>
        <InstancedPack items={packItems} yAt={terrainHeight} models={CH6_MODELS} />
      </Suspense>

      {/* 茶寮暖纸窗与暖光（把石桌和白衣陆沉照亮，与冷青夜色形成冷暖对比） */}
      {paperWindows.map((px, i) => (
        <group key={i} position={[px, terrainHeight(px, -13) + 1.85, -12.94]}>
          <mesh>
            <planeGeometry args={[1.7, 1.15]} />
            <meshBasicMaterial color="#d9a05b" transparent opacity={0.34} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <FxLight color="#efb56b" intensity={3.0} distance={18} decay={2} position={[6, terrainHeight(6, -13) + 2.8, -11.5]} />
      <FxLight color="#f2c27a" intensity={2.4} distance={12} decay={2} position={[TEA_TABLE.x - 2.2, terrainHeight(TEA_TABLE.x, TEA_TABLE.z) + 2.4, TEA_TABLE.z + 2.2]} />
      <FxLight color="#f0ba6e" intensity={2.0} distance={11} decay={2} position={[WEST_MOON.x + 1.5, terrainHeight(WEST_MOON.x, WEST_MOON.z) + 2.2, WEST_MOON.z]} />

      <Suspense fallback={null}>
        <Ch9Stand url="/portraits/luchan/luchan-stand.png" who="luchen" mapId="ch9-night" terrainHeight={terrainHeight} getX={() => ch9Rt.luchenX} getZ={() => ch9Rt.luchenZ} getHeight={() => 1.77} />
        <Ch9Stand url="/portraits/qingwu/qingwu-stand.png" who="qingwu" mapId="ch9-night" terrainHeight={terrainHeight} getX={() => ch9Rt.qingwuX} getZ={() => ch9Rt.qingwuZ} getHeight={() => 1.62} />
      </Suspense>
      <Ch9Gourds mapId="ch9-night" terrainHeight={terrainHeight} />
      <Ch9Gates mapId="ch9-night" noModelIds={['ch9ToWellFromNight']} />
      <Ch9DawnEnv />
      <Ch9Director />
    </group>
  );
}
