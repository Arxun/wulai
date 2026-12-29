/**
 * 第四章山脊图（乱石坡 ch4-luanshi / 断碑岭·听风台 ch4-tingfeng）合批模型目录与实测尺寸表。
 * - 键统一加 `c4` 前缀：InstancedPack 模板缓存键为 `${model}|${tint}`（不含路径表），前缀防与其它章同名键串模型/串色。
 * - 全部为未 Draco 压缩、带 `COLOR_0` 顶点色的 GLB（InstancedPack 裸 GLTFLoader 可直接加载并保留原色）。
 * - `CH4_MODEL_SIZE` 由脚本读取各 GLB 世界空间 POSITION 包围盒实测得出 [宽 X, 高 Y, 深 Z] 米，供碰撞 OBB 与模型尺寸严格一致。
 * 许可与出处详见 `public/models/ch4/CREDITS.md` 及各复用目录 CREDITS。
 */

export const CH4_MODELS = {
  c4AndesiteBoulder: "/models/ch4/andesite-boulder.glb",
  c4BasaltColumns: "/models/ch6/basalt-column-outcrop.glb",
  c4BoulderCluster: "/models/ch6/boulder-field-cluster.glb",
  c4BoulderPair: "/models/ch4/angular-boulder-pair.glb",
  c4CairnRound: "/models/ch4/stone-cairn-round.glb",
  c4CairnSlate: "/models/ch4/stone-cairn-slate.glb",
  c4CloudBank: "/models/ch4/summit-cloud-bank.glb",
  c4CreekBridge: "/models/ch4/creek-footbridge.glb",
  c4DeadSnag: "/models/ch4/lightning-dead-snag.glb",
  c4ExposedRoots: "/models/ch4/exposed-roots.glb",
  c4FallenAshlar: "/models/ch7/fallen-ashlar.glb",
  c4HexPavilion: "/models/qingshan/chinese-hexagonal-pavilion.glb",
  c4IshigakiWall: "/models/ch6/ishigaki-stone-wall.glb",
  c4KarstPeak: "/models/ch5/karst-limestone-peak.glb",
  c4LogBridge: "/models/ch4/log-plank-bridge.glb",
  c4PaleBoulder: "/models/ch4/pale-limestone-boulder.glb",
  c4PineBlack: "/models/qingshan/japanese-black-pine.glb",
  c4PineSculpted: "/models/ch6/sculpted-pine.glb",
  c4QueTower: "/models/ch7/que-tower.glb",
  c4RockCascade: "/models/ch6/rock-cascade-waterfall.glb",
  c4RockOutcrop: "/models/ch6/rock-outcrop.glb",
  c4RockSpire: "/models/ch7/rock-spire.glb",
  c4RopeRail: "/models/ch4/rope-railing-posts.glb",
  c4RubbleMound: "/models/ch7/rubble-mound.glb",
  c4ShrineNiche: "/models/ch4/mountain-shrine-niche.glb",
  c4StoneFence: "/models/ch6/stone-fence-panel.glb",
  c4StoneLantern: "/models/ch10/stone-lantern.glb",
  c4StoneStair: "/models/ch4/stone-stair-flight.glb",
  c4StoneStairWide: "/models/ch4/stone-stair-santa-lucia.glb",
  c4Sugi: "/models/qingshan/sugi-cedar-tree.glb",
  c4SuspensionBridge: "/models/ch4/suspension-footbridge.glb",
  c4TwistedPineRock: "/models/ch5/twisted-pine-on-rock.glb",
  c4WindblownLarch: "/models/ch6/windblown-larch.glb",
};

/** 未缩放原 GLB 世界包围盒 [宽 X, 高 Y, 深 Z]（米，脚本实测）。 */
export const CH4_MODEL_SIZE = {
  c4AndesiteBoulder: [2.0, 1.8, 1.88],
  c4BasaltColumns: [1.5, 3.007, 2.0],
  c4BoulderCluster: [2.5, 1.452, 2.0],
  c4BoulderPair: [2.405, 1.541, 1.729],
  c4CairnRound: [0.987, 1.791, 0.999],
  c4CairnSlate: [1.0, 1.367, 1.0],
  c4CloudBank: [8.0, 2.61, 8.0],
  c4CreekBridge: [4.0, 1.509, 1.92],
  c4DeadSnag: [2.0, 7.0, 2.0],
  c4ExposedRoots: [2.492, 0.63, 1.672],
  c4FallenAshlar: [0.653, 0.262, 0.292],
  c4HexPavilion: [5.094, 5.051, 4.657],
  c4IshigakiWall: [2.0, 2.025, 2.0],
  c4KarstPeak: [8.165, 13.017, 7.649],
  c4LogBridge: [4.0, 1.33, 1.72],
  c4PaleBoulder: [1.5, 1.1, 1.0],
  c4PineBlack: [7.357, 5.99, 5.989],
  c4PineSculpted: [3.337, 3.171, 2.931],
  c4QueTower: [4.0, 9.163, 4.0],
  c4RockCascade: [1.274, 1.16, 1.288],
  c4RockOutcrop: [2.5, 2.047, 2.5],
  c4RockSpire: [1.292, 3.5, 1.458],
  c4RopeRail: [4.0, 1.0, 0.26],
  c4RubbleMound: [3.065, 1.208, 2.842],
  c4ShrineNiche: [1.0, 2.097, 0.9],
  c4StoneFence: [4.0, 1.0, 0.38],
  c4StoneLantern: [0.56, 1.4, 0.56],
  c4StoneStair: [2.0, 3.0, 4.0],
  c4StoneStairWide: [4.0, 3.25, 8.0],
  c4Sugi: [4.278, 18.0, 4.092],
  c4SuspensionBridge: [3.6, 8.0, 27.92],
  c4TwistedPineRock: [4.016, 5.025, 2.703],
  c4WindblownLarch: [7.953, 7.0, 3.578],
};

export function ch4ModelSize(model) {
  return CH4_MODEL_SIZE[model] || [1, 1, 1];
}

/** 限制色调种类，保证 InstancedPack 按 model|tint 合并后 draw call 数量有界。 */
export const CH4_TINT = Object.freeze({
  plain: 1,
  rock: "#c9d2da",
  paleRock: "#eef1f2",
  darkRock: "#9aa4ad",
  charred: "#8f9298",
  pine: "#b9c8bd",
  mistPine: "#9fb2b4",
  wood: "#cbb9a3",
  woodDark: "#a99580",
  stone: "#d4d8dc",
  weatheredWood: "#d6c5ae",
});
