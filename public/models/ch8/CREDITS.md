# 第八程 · 血海（`ch8-bloodsea`）模型来源与许可

## 新下载模型（Polyfork · CC BY 4.0）

下列 GLB 来自 [Polyfork](https://polyfork.dev)（目录仓库：[`lucas-martinic/polyfork-catalog`](https://github.com/lucas-martinic/polyfork-catalog)）。
许可说明（Polyfork 页面）：免费模型可用于个人和商业项目、可修改且使用无需署名；模型网格文件按 **CC BY 4.0** 提供，重新分发仓库内的网格文件时保留本出处与许可说明。

以下文件已离线做**颜色预染**（不改网格拓扑与尺寸，仅将原棕色/橙色石色映射为湿黑铁灰，石板青色晶脉改为暗红水脉色，并统一材质 roughness 0.85），保持 Polyfork 未压缩 GLB 格式（单件 38~81KB，合计约 0.41MB），以便直接复用项目现成的 `<InstancedPack>` 合批管线（其内部 `GLTFLoader` 不带 DracoLoader）。
素材库原始名称、套件、来源页面与资产 id 如下（可在 `https://polyfork.dev/cdn/<asset-id>.glb` 重新拉取未压缩原版）：

| 本地文件 | Polyfork 原名 | 资产 id / 页面 | 所属套件 | 原始三角面 | 用途 |
|---|---|---|---|---:|---|
| `obsidian-fang-rock.glb` | Obsidian Fang Rock | [`obsidian-fang-rock-67e326`](https://polyfork.dev/asset/obsidian-fang-rock-67e326) | dragons-lair-dark-dragon | 320 | 黑曜石尖岩柱、远水孤石尖峰（染湿黑铁灰） |
| `basalt-column-outcrop.glb` | Basalt Column Outcrop | [`basalt-column-outcrop-f1339d`](https://polyfork.dev/asset/basalt-column-outcrop-f1339d) | prehistoric-valley | 408 | 围谷玄武岩黑柱群、门隙夹壁 |
| `cave-rock-wall.glb` | Cave Rock Wall（原名 Ruined Lair Wall） | [`ruined-lair-wall-176561`](https://polyfork.dev/asset/ruined-lair-wall-176561) | dragons-lair-dark-dragon | 576 | 洞窟残岩壁、裂口崖壁填充 |
| `cracked-stone-slab.glb` | Crystal-Veined Slab | [`crystal-veined-slab-375a56`](https://polyfork.dev/asset/crystal-veined-slab-375a56) | create-a-60-asset | 372 | 裂纹湿石板（原青色晶脉重染为暗红水脉，不发光） |
| `broken-stone-column.glb` | Broken Stone Column | [`broken-stone-column-c91287`](https://polyfork.dev/asset/broken-stone-column-c91287) | dragons-lair-dark-dragon | 700 | 旧门阶与岸边断方石柱 |
| `chain-segment.glb` | Chain Segment | [`chain-segment-0ef5e7`](https://polyfork.dev/asset/chain-segment-0ef5e7) | create-a-60-asset | 600 | 镇门悬垂铁索链环（沿悬链线排布合并） |
| `wall-manacle-fitting.glb` | Wall Manacle Fitting | [`wall-manacle-fitting-e80d3a`](https://polyfork.dev/asset/wall-manacle-fitting-e80d3a) | dungeon-crypt | 554 | 裂口崖壁铁镣环与垂链（旧门镇压遗存） |

## 复用项目已有模型（不重复入 ch8 目录）

| 复用路径 | 原出处 | 说明 |
|---|---|---|
| `/models/ch7/stalactite.glb` | 第七章已收录 Polyfork 素材（见 `public/models/ch7/CREDITS.md`） | 洞顶倒挂钟乳石（染色湿黑铁灰） |
| `/models/ch7/stalagmite.glb` | 第七章已收录 Polyfork 素材（见 `public/models/ch7/CREDITS.md`） | 远水黑石笋尖（对齐 `8xuehai.jpg` 封面） |
| `/models/ch7/rock-spire.glb` | 第七章已收录 Polyfork 素材（见 `public/models/ch7/CREDITS.md`） | 远处暗雾岩柱剪影 |

## 程序化精细几何（本项目代码自建，无外部来源）

按 `src/lib/geometry/loft.js`（`makeLoftGeometry`）与 `maps/kit/ch7Geometry.js` 工艺生成，不发光、无外部模型：

- 晚宁旧剑：素铁窄直剑身、暗红水痕、素铁小剑格与缠布柄（随三阶段招式摆动）。
- 血棘魔剑拾取体：与 `equipment/weapons.jsx` 中血棘剑同工艺的剑身/血棘棱几何，但按剧本要求去掉 aura、光球、粒子和发光件，作斜插石缝的暗红旧剑。
- 血海玄纹护心拾取体：微弧圆牌铁护心镜 + 暗红水纹凸筋 + 残旧皮革系带，半埋湿石碎石下。
  - 注：`public/models/items/armor-bloodVest.glb` 实为腰包节点（`leather-belt-pouch`），外形不是护心镜，故本章自建护心镜几何而不混用腰包。

## 筛选过的候选与未选用理由（每类留 2~3 候选备查）

| 类别 | 选用 | 备用候选（未进包，按上表 URL 规则可拉取） | 未选用原因 |
|---|---|---|---|
| 黑岩柱/崖壁 | `basalt-column-outcrop-f1339d` | `volcanic-boulder-cluster-7e29ea`（648 面，黑岩巨石堆，备用礁岩） | `claw-scored-boulder-c756f3` 三道爪痕装饰感重；`cliff-perch-ledge-afb065` 夹带零散小白骨点，出戏 |
| 石笋/尖岩 | `obsidian-fang-rock-67e326` + 复用 ch7 石笋/钟乳石 | `rock-spire-13819c`（378 面，备用岩尖） | `lair-stalagmite-7d4d95` 层叠圆塔状似怪蘑菇，不贴封面黑石笋；`stalactite-cluster-6cca9a` 顶带圆伞盖，倒挂易穿帮 |
| 断柱/石碑 | `broken-stone-column-c91287` | `broken-column-3092e3`（644 面）仅作西方场景备选 | `broken-column-3092e3` 为浅色希腊罗马圆槽柱；`carved-grave-stele-a1359c` 为西式十字架墓碑，宗教符号不符东方血海 |
| 石门残件 | 残断方柱 + 铁索组合 | `stone-moon-gate-dcd09f`（916 面，已在 ch7 库） | `stone-moon-gate` 为完整圆月门，不符「崩裂旧门隙」；不加西式石拱门框 |
| 祭台/石阶 | 高度场平滑坡阶 + 自建缺角踏条石 + 裂纹石板 | `stone-stair-flight-d621e2`（1012 面，备用） | `mossy-stone-steps-1beb4d`、`lair-stone-stair-4e09d5` 带明显绿苔绿草，违反血海无生机绿意设定；`stone-altar-8f3a0a` 有十字浮雕 |
| 锁链/镇压 | `chain-segment-0ef5e7` + `wall-manacle-fitting-e80d3a` | `broken-dragon-shackle-624412`（720 面，断龙枷锁石座，备用） | 不用锁链栅栏类现代链网（`chain-link-fence-run`） |
| 佩剑/旧剑 | 项目同工艺 loft 自建直剑 | Polyfork `sword-7afe6a`、`arming-sword-401972`（西式十字护手剑，备用参考） | 西式十字大护手与晚宁东方剑法/血棘魔剑定制造型不匹配 |

## 骷髅与骸骨道具（本机 Blender 程序化自建，无外部素材）

由 `tools/skulls/build_skulls.py` 程序化分件建模生成（带顶点色，静态合并单网格）：

- `skull.glb`（精细骷髅头）：颅顶骨缝、眉弓脊、颧骨弓、带骨环的深黑眼窝、梨形鼻腔黑孔、上/下两排独立牙齿、半张 U 形下颌骨；单件约 1200 面级，用于近景岸边与水缘半露颅骨。
- `skull-pile.glb`（骷髅头叠堆与长短骨堆）：多颗骨白骷髅与交错长骨、肋弓碎片紧凑堆叠，实例化合批摆台角与碑根。
- `bones-scatter.glb`（散落长骨与肋弓碎片）：薄片贴地装饰，不加碰撞。
- `rib-remains.glb`（半埋胸腔骸骨）：7 节椎骨 + 6 对弯肋笼 + 锁骨与骨盆环。

纯代码自建、不含外部模型或贴图，版权归属本项目。摆放全部走 `<InstancedPack>` 实例化，每种仅 1 次 draw call；骷髅与骨堆刻意避开主战区核心走位空地与主路正中，水缘浮头只摆在不可行走的潮海水域（不加碰撞）。
