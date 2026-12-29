# 第四章 · 乱石坡 / 断碑岭·听风台 模型来源、许可与备选记录

> 本轮按 `map-modeling.mdc` 与 `wulai-map-terrain` 规则从 GitHub / Polyfork 开源低模库重新选素材，先做每类 2~3 个候选并拉取官方渲染缩略图逐一“看图”比对轮廓、细节、色调与出戏风险，再决定选用、备用入库或淘汰。
> **许可：** 下列 Polyfork 模型网格按 [Polyfork 许可页](https://polyfork.dev/licensing)以 **CC BY 4.0** 提供，重新分发保留出处与许可说明。
> **GitHub 目录仓库：** [`lucas-martinic/polyfork-catalog`](https://github.com/lucas-martinic/polyfork-catalog)（`catalog.json` 登记各模型的 CDN 地址）。
> **加载管线说明：** 为兼容项目合批组件 `InstancedPack`（内部使用不带 DRACOLoader 的 `GLTFLoader`，依赖 `COLOR_0` 顶点色），本目录 GLB 保留 Polyfork 原始**未压缩、带 `COLOR_0` 顶点色、非透明材质**格式（已逐个用脚本核验非 Draco、无透明件被跳过）。其中 3 件仅做顶点色调色以贴合武侠山域色调，脚本见 `tools/ch4/recolor_assets.py`。

## 一、本目录新入库模型（`public/models/ch4/`）

| 本地文件 | 用途与状态 | 原素材与页面链接 | 所属套件 | 三角形 | 实测尺寸 [宽,高,深] m | 顶点色调整 |
|---|---|---|---|---|---|---|
| `suspension-footbridge.glb` | 深涧古索桥主体（选用，配桥面高度函数精确贴合板面） | [Suspension Footbridge](https://polyfork.dev/asset/suspension-footbridge-cd21b1) | `this-is-a-whimsical-dd1bde` | 1164 | [3.6, 8.0, 27.92] | 红钢塔改深栗铁木色、浅灰水泥板改深浅交错木板色 |
| `log-plank-bridge.glb` | 原木栏杆板桥（备用候选入库） | [Log Plank Bridge](https://polyfork.dev/asset/log-plank-bridge-a5f74f) | `nature-forest-kit-f29d6a` | 704 | [4.0, 1.33, 1.72] | 保留原 `COLOR_0` 顶点色 |
| `creek-footbridge.glb` | 溪木拱桥（备用候选入库） | [Creek Footbridge](https://polyfork.dev/asset/creek-footbridge-d35cf7) | `campground-lake-ad32b0` | 780 | [4.0, 1.509, 1.92] | 保留原 `COLOR_0` 顶点色 |
| `rope-railing-posts.glb` | 山脊栈道/观景台麻绳木桩护栏（选用） | [Pier Rope Railing](https://polyfork.dev/asset/pier-rope-railing-616f5d) | `pirate-cove-2ebea4` | 796 | [4.0, 1.0, 0.26] | 保留原 `COLOR_0` 顶点色 |
| `stone-cairn-slate.glb` | 板岩叠石堆点缀（备用候选入库） | [Stone Cairn](https://polyfork.dev/asset/stone-cairn-a9bf48) | `alpine-and-snow-092f66` | 805 | [1.0, 1.367, 1.0] | 保留原 `COLOR_0` 顶点色 |
| `stone-cairn-round.glb` | 山脊堆石路标/风口堆石（选用） | [Pipi Horeko Cairn](https://polyfork.dev/asset/pipi-horeko-cairn-f5db4b) | `easter-island-rapa-nui-368e86` | 732 | [0.987, 1.791, 0.999] | 保留原 `COLOR_0` 顶点色 |
| `mountain-shrine-niche.glb` | 山道旁山神小石龛/地蔵小祠（选用，正面开间朝最近道路） | [Kyoto Street-Corner Jizo Shrine](https://polyfork.dev/asset/kyoto-street-corner-jizo-3befb3) | `contemporary-kyoto-64a86d` | 1541 | [1.0, 2.097, 0.9] | 保留原 `COLOR_0` 顶点色 |
| `lightning-dead-snag.glb` | 雷劈焦黑尖裂残干（选用，断碑岭雷劈标志） | [Dead Snag](https://polyfork.dev/asset/dead-snag-0b1891) | `prehistoric-valley-8638dc` | 849 | [2.0, 7.0, 2.0] | 亮绿藤叶改灰褐干苔色，主干保留焦黑 |
| `exposed-roots.glb` | 崖边松根/抱石裸根（选用，贴「崖边松根下」叙事） | [Exposed Tree Roots](https://polyfork.dev/asset/exposed-tree-roots-e1409c) | `campground-lake-ad32b0` | 597 | [2.492, 0.63, 1.672] | 亮橙棕树根改风化深褐松根色 |
| `andesite-boulder.glb` | 棱角安山岩巨砾（选用，乱石坡主景石） | [Andesite Hill Boulder](https://polyfork.dev/asset/andesite-hill-boulder-81148d) | `contemporary-santiago-de-chile-b5eb99` | 372 | [2.0, 1.8, 1.88] | 保留原 `COLOR_0` 顶点色 |
| `pale-limestone-boulder.glb` | 白棱石灰岩巨石（选用，乱石坡“棱角发白”石） | [Limestone Boulder](https://polyfork.dev/asset/limestone-boulder-60c5ca) | `myths-of-olympus-d03622` | 606 | [1.5, 1.1, 1.0] | 保留原 `COLOR_0` 顶点色 |
| `angular-boulder-pair.glb` | 双色断口巨石组（选用，乱石群补充轮廓） | [Large Coastal Boulder](https://polyfork.dev/asset/large-coastal-boulder-a2cab1) | `pirate-cove-2ebea4` | 242 | [2.405, 1.541, 1.729] | 保留原 `COLOR_0` 顶点色 |
| `stone-stair-flight.glb` | 带石勒墙完整石阶（选用，台基/坡段踏阶） | [Stone Stair Flight](https://polyfork.dev/asset/stone-stair-flight-d621e2) | `dungeon-crypt-c27d93` | 1012 | [2.0, 3.0, 4.0] | 保留原 `COLOR_0` 顶点色 |
| `stone-stair-santa-lucia.glb` | 宽石阶（备用候选入库） | [Santa Lucia Stone Stair Flight](https://polyfork.dev/asset/santa-lucia-stone-stair-4b1898) | `contemporary-santiago-de-chile-b5eb99` | 938 | [4.0, 3.25, 8.0] | 保留原 `COLOR_0` 顶点色 |
| `summit-cloud-bank.glb` | 积云团云海堤（选用，崖下与深涧立体云团） | [Summit Cloud Bank](https://polyfork.dev/asset/summit-cloud-bank-c93c6b) | `myths-of-olympus-d03622` | 2651 | [8.0, 2.61, 8.0] | 保留原 `COLOR_0` 顶点色 |

## 二、候选中明确淘汰、未入库的模型与淘汰理由（均来自 Polyfork 同目录）

| 候选（页面链接） | 淘汰理由 |
|---|---|
| [Carved Grave Stele](https://polyfork.dev/asset/carved-grave-stele-a1359c) | 碑面带西式十字架浮雕，宗教符号出戏，不能冒充中国山脊古碑 |
| [Crossroads Herm Pillar](https://polyfork.dev/asset/crossroads-herm-pillar-38f0e6) | 希腊式人面胸像方柱，西方古典味过重，与断碑岭山野断石不符 |
| [Broken Column](https://polyfork.dev/asset/broken-column-3092e3) / [Broken Cathedral Column](https://polyfork.dev/asset/broken-cathedral-column-edcc8c) | 希腊凹槽柱/哥特人面雕柱，西方神庙教堂味强，用作山道残柱不贴合 |
| [Cemetery Lantern Post](https://polyfork.dev/asset/cemetery-lantern-post-fed352) | 维多利亚式铸铁街灯，破坏古代山脊古道时代感 |
| [Dock Lantern Post](https://polyfork.dev/asset/dock-lantern-post-5e58a4) | 现代码头挂灯杆，山道石灯用更合适的石灯笼与自建石灯 |
| [Boardwalk Railing Run](https://polyfork.dev/asset/boardwalk-railing-run-4851f1) | 带救生圈的现代白色栈道护栏，严重出戏 |
| [Wooden Bridge](https://polyfork.dev/asset/wooden-bridge-9d2308) / [Chinese Zigzag Bridge](https://polyfork.dev/asset/chinese-zigzag-bridge-d8519e) | 朱红大漆底配绿栏/朱红尖柱栏杆色彩过艳，与冷灰断碑荒岭不合 |
| [Scorched Tree](https://polyfork.dev/asset/scorched-tree-e927a3) | 半棵鲜亮绿柳半棵焦木，鲜绿枝叶与雷劈焦黑岭色调冲突 |
| [Dwarf Pine Mat](https://polyfork.dev/asset/dwarf-pine-mat-faee77) / [Scree Heap](https://polyfork.dev/asset/scree-heap-42cce5) | 带厚白雪盖；第四章为高山非积雪线，按 `story-stage` 不铺雪 |
| [Claw-Scored Boulder](https://polyfork.dev/asset/claw-scored-boulder-c756f3) | 表面三道平行抓痕偏怪兽抓挠意象，非雷劈风化断石 |
| [Tattered Warning Banner](https://polyfork.dev/asset/tattered-warning-banner-772efa) / [Tattered Sea Banner](https://polyfork.dev/asset/tattered-sea-banner-e909e8) | 黑鹰纹章 / 蓝色金三叉戟徽，西式奇幻/纹章风出戏；山道风幡改由自建素麻水墨山纹布实现 |
| [Torii Gate](https://polyfork.dev/asset/torii-gate-402f30) | 朱红日式鸟居神社色彩过跳；山脊关口改用风化石阙/断石夹道与半塌石关口 |

## 三、直接复用项目已有本地模型（沿用各目录既有 `CREDITS.md` 许可）

| 代码 key（`kit/ch4Models.js` 内 `c4` 前缀，防跨章模板缓存串色） | 本地文件路径 | 原出处 |
|---|---|---|
| `c4RockOutcrop` | `/models/ch6/rock-outcrop.glb` | `ch6/CREDITS.md` Polyfork CC BY 4.0 |
| `c4BoulderCluster` | `/models/ch6/boulder-field-cluster.glb` | `ch6/CREDITS.md` Polyfork CC BY 4.0 |
| `c4RockSpire` | `/models/ch7/rock-spire.glb` | `ch7/CREDITS.md` Polyfork CC BY 4.0 |
| `c4BasaltColumns` | `/models/ch6/basalt-column-outcrop.glb` | `ch6/CREDITS.md` Polyfork CC BY 4.0 |
| `c4FallenAshlar` | `/models/ch7/fallen-ashlar.glb` | `ch7/CREDITS.md` Polyfork CC BY 4.0 |
| `c4RubbleMound` | `/models/ch7/rubble-mound.glb` | `ch7/CREDITS.md` Polyfork CC BY 4.0 |
| `c4TwistedPineRock` | `/models/ch5/twisted-pine-on-rock.glb` | `ch5/CREDITS.md` Polyfork CC BY 4.0 |
| `c4WindblownLarch` | `/models/ch6/windblown-larch.glb` | `ch6/CREDITS.md` Polyfork CC BY 4.0 |
| `c4PineBlack` | `/models/qingshan/japanese-black-pine.glb` | 请山台既有日本黑松 GLB |
| `c4PineSculpted` | `/models/ch6/sculpted-pine.glb` | `ch6/CREDITS.md` Polyfork CC BY 4.0 |
| `c4Sugi` | `/models/qingshan/sugi-cedar-tree.glb` | 请山台既有杉木 GLB |
| `c4StoneFence` | `/models/ch6/stone-fence-panel.glb` | `ch6/CREDITS.md` Polyfork CC BY 4.0 |
| `c4HexPavilion` | `/models/qingshan/chinese-hexagonal-pavilion.glb` | 请山台既有六角亭 GLB |
| `c4IshigakiWall` | `/models/ch6/ishigaki-stone-wall.glb` | `ch6/CREDITS.md` Polyfork CC BY 4.0 |
| `c4KarstPeak` | `/models/ch5/karst-limestone-peak.glb` | `ch5/CREDITS.md` Polyfork CC BY 4.0 |
| `c4StoneLantern` | `/models/ch10/stone-lantern.glb` | `ch10/CREDITS.md` Polyfork CC BY 4.0（id `stone-lantern-d56d0a`） |
| `c4QueTower` | `/models/ch7/que-tower.glb` | `ch7/CREDITS.md` Polyfork CC BY 4.0（Que Pillar Tower） |
