/**
 * 第八章模型表（直接兼容 kit/Ch7Scenery.jsx 的 `<InstancedPack models={...}>`）。
 * 注意：Ch7Scenery 的模板缓存 key 是 `${model}|${tint}`（不含 models 路径），
 * 因此本章所有 key 统一加 `c8` 前缀，避免与第五/六/七章同名模型串模板缓存或串色。
 * 新下载件已离线预染血海湿铁灰/暗红水脉，保持 Polyfork 原 GLB 格式供 InstancedPack 的裸 GLTFLoader 读取。
 * 出处、许可与候选筛选记录见 `public/models/ch8/CREDITS.md`。
 */
export const CH8_MODELS = {
  c8ObsidianFang: '/models/ch8/obsidian-fang-rock.glb',
  c8BasaltColumn: '/models/ch8/basalt-column-outcrop.glb',
  c8CaveWall: '/models/ch8/cave-rock-wall.glb',
  c8CrackedSlab: '/models/ch8/cracked-stone-slab.glb',
  c8BrokenColumn: '/models/ch8/broken-stone-column.glb',
  c8ChainSegment: '/models/ch8/chain-segment.glb',
  c8Manacle: '/models/ch8/wall-manacle-fitting.glb',
  // 跨章复用第七章已收录素材（独立 c8 键隔离缓存）
  c8Stalactite: '/models/ch7/stalactite.glb',
  c8Stalagmite: '/models/ch7/stalagmite.glb',
  c8RockSpire: '/models/ch7/rock-spire.glb',
  // 骷髅与骸骨道具（Blender 程序化自建，见 CREDITS）
  c8Skull: '/models/ch8/skull.glb',
  c8SkullPile: '/models/ch8/skull-pile.glb',
  c8BonesScatter: '/models/ch8/bones-scatter.glb',
  c8RibRemains: '/models/ch8/rib-remains.glb',
};

/** 原 GLB 未缩放尺寸 [宽 X, 高 Y, 深 Z]。 */
export const CH8_MODEL_SIZE = {
  c8ObsidianFang: [1.229, 2.9, 0.945],
  c8BasaltColumn: [1.5, 3.007, 2.0],
  c8CaveWall: [4.0, 6.0, 1.46],
  c8CrackedSlab: [0.902, 0.06, 0.938],
  c8BrokenColumn: [2.165, 2.507, 1.646],
  c8ChainSegment: [0.983, 0.231, 0.25],
  c8Manacle: [0.45, 1.059, 0.134],
  c8Stalactite: [1.475, 1.8, 0.983],
  c8Stalagmite: [2.085, 3, 2.087],
  c8RockSpire: [1.292, 3.5, 1.458],
  c8Skull: [0.167, 0.199, 0.215],
  c8SkullPile: [0.696, 0.399, 0.62],
  c8BonesScatter: [0.631, 0.096, 0.528],
  c8RibRemains: [0.641, 0.302, 0.188],
};

/** CREDITS 中对应的资产 id（测试用于核对来源记录完整）。 */
export const CH8_NEW_ASSET_IDS = {
  c8ObsidianFang: 'obsidian-fang-rock-67e326',
  c8BasaltColumn: 'basalt-column-outcrop-f1339d',
  c8CaveWall: 'ruined-lair-wall-176561',
  c8CrackedSlab: 'crystal-veined-slab-375a56',
  c8BrokenColumn: 'broken-stone-column-c91287',
  c8ChainSegment: 'chain-segment-0ef5e7',
  c8Manacle: 'wall-manacle-fitting-e80d3a',
};
