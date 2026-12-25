# 怪物模型来源与许可

`public/models/monsters/` 里第四程以后新换的模型，分两类：

## 一、本项目新做的程序化雕刻（原创，项目内许可）

由 `tools/monsters/legionkit.py`、`build_legion.py`、`build_more.py`、`build_titan.py`
在 Blender 里现做：分区顶点色 + 独立骨架 + `Idle / Walk / Attack`。颜色与形体按
`docs/combat/怪物图鉴与建模描述.md` 的配色与剧情重做，不是旧 `monsterMeshes` 的拼零件。

- `pebble.glb` 青石蟹（重做）
- `crow.glb` 赤鸦（重做）
- `golem.glb` 岩灵（重做）
- `oni.glb` 山魈（重做）
- `titan.glb` 玄甲天魁（重做）
- `stone.glb` 裂石精（重做）
- `talisman.glb` 岁签小妖（新增）
- `talismanElder.glb` 大岁签（新增）

## 二、外部 CC0 / CC-BY 底座（保留原作署名）

原始素材从 GitHub 上的公开仓库获取，转换脚本是 `tools/monsters/convert_assets.py`。
只取模型与动作，统一了比例、落地高度与动作名（`Idle / Walk / Attack`），并改了配色或压缩贴图。

| 文件 | 原素材 | 作者 | 许可 | 来源 | 本项目改动 |
|---|---|---|---|---|---|
| `fox.glb` | Fox（Ultimate Animated Animals） | Quaternius | CC0 1.0 | GitHub `Dallolz/moorfall-assets` → `enemies/Fox.glb`；原包 https://quaternius.com/packs/ultimateanimatedanimals.html | 改雾狸配色（橘褐背、奶油胸、深褐足）、缩放到 0.86m、动作重命名与裁剪 |
| `ridgebeast.glb` | Wolf（Ultimate Animated Animals） | Quaternius | CC0 1.0 | GitHub `Dallolz/moorfall-assets` → `enemies/Wolf.glb`；原包同上 | 改石脊兽灰白石色、眼睛改琥珀、缩放到 1.08m、动作重命名与裁剪 |
| `windling.glb` | Hywirl（Ultimate Monsters） | Quaternius | CC0 1.0 | Poly Pizza https://poly.pizza/m/zjr7CmWGER （Ultimate Monsters Bundle） | 改青灰风灵配色、缩放到 1.18m、动作映射为 `Idle / Walk / Attack` |
| `wyrm.glb` | 奇石龙（Tarisland Dragon） | Dr A（https://sketchfab.com/doctorA） | CC BY 4.0 | GitHub `BabylonJS/Assets` → `meshes/tarisland_dragon/tarisland_dragon_high_poly.glb`；原模 https://skfb.ly/oPPnU | 缩放到赤鳞魇龙体型、贴图缩到 1024、只保留 `Idle / Walk / Attack` 动作并重剪攻击段 |

`wyrm.glb` 的 CC BY 4.0 署名：**“Tarisland Dragon” by Dr A, licensed under CC BY 4.0, source via Babylon.js Assets / Sketchfab。Changes: rescaled, textures resized, animation clips trimmed and renamed.**

## 第八程 · 血海鬼怪（本项目程序化自建，无外部素材）

以下 4 只骨骼蒙皮模型由本仓库脚本 `tools/monsters/build_bloodsea.py`（基于项目自有 `legionkit.py` / `kit.py`）在 Blender 中分件生成、人工权重绑定并烘焙 `Idle / Walk / Attack` 三段动作；全部使用顶点色，不含外部贴图或外部模型：

- `soulDrowned.glb`（溺名游魂）：湿破多层长袍、遮脸湿发、裂名籍木牌、细长枯爪。
- `crimsonGhoul.glb`（赤潮魍魉）：铁锈暗红裂岩躯体、墨黑骨刺肩甲、交叉铁链、獠牙弯角、右手断碑石刀。
- `soulLantern.glb`（冥灯鬼火）：中式瓜棱纸灯笼、16 道竹篾骨架、下浸暗红潮血、破口鬼火、悬浮黄符与红穗流苏。
- `bloodFiend.glb`（血魔，兼作迷宫守关 Boss `残碑血魔` 放大模型）：暗红潮血瘦长躯体、反关节长爪腿、背脊刺列与肩刺扇、三刃弯爪。

- `bloodseaLord.glb`（血海魔主，第八程主线镇守 Boss）：高模骨骼魔躯（原生含角冠高约 4.08m、约 7350 顶点/1.67 万三角面、单蒙皮网格单 draw call），魔王角冠、左潮岩刺肩甲、右叠铁弯角肩甲、背脊骨刺列、五片分骨战裙与厚布褶皱披风、魔颅腰带扣、黑铁护手六面菱形血纹重刃；共烘焙 `Idle / Walk / Attack / Combo2 / Slam / TideLash / TideSpray / Charge / Roar / Defeat` 十段独立骨骼动作。由 `tools/monsters/build_bloodsea_lord.py` 基于项目自有 `legionkit.py` / `kit.py` 在 Blender 中生成，武器部件 100% 硬权重绑定 `Weapon` 子骨（位于右手掌心），不含任何外部模型或贴图。

代码所有者拥有完整权利，可随本项目自由使用与修改。


## 第九程 · 门前两位重量级 Boss（开源 CC BY 4.0 底座改制，非自搓方块）

### `thresholdSovereign.glb` — 第九程门前第一局 Boss「幽都魔尊」
- 原素材：`"Horned Demon" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`
- 原始链接：https://vinish-models.pages.dev/monsters/horned-demon.glb ；页面：https://vinish.dev/free-3d-models/monsters
- 许可证：CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）
- 本项目改动（Changes）：
  - 用 `tools/monsters/prepare_ch9_bosses.py`（离线脚本 `tools/monsters/source_ch9/horned-demon.glb`）减面至约 3 万面、贴图缩至 1024；
  - 去除 `COLOR_0` 以走游戏外源贴图材质分支，明度映射重上色为玄紫墨黑魔肌带暗红肌纹、苍白古角利爪、赤红发光眼；
  - 增加 100% 硬权重绑定 `Chest` 骨的黑铁断门框魔冕与垂链（`SovereignCrownIron`）；
  - 将原 6 段动作（Idle/Walk/Run/Attack/Roar/Die）截取重定时重编为游戏 10 段通用动作（`Idle / Walk / Attack / Combo2 / Slam / TideLash / TideSpray / Charge / Roar / Defeat`）。
  - 场上身高 4.3m（高于血海魔主本体 4.08m），单 Boss 独立骨骼动作。

### `thunderAvatar.glb` — 第九程门前第二局 Boss「执律雷尊」
- 人形角色底座原素材：`"Samurai General" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`
  - 原始链接：https://vinish-models.pages.dev/samurai-and-ninja/samurai-general.glb
- 动作重定向来源原素材：`"Mannequin Man" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`
  - 原始链接：https://models.vinish.dev/animations/mannequin-man.glb （作者页面明确说明其 36 段动作全部为 vinish.dev 纯代码原创、非 Mixamo 原文件）
- 许可证：均为 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）
- 本项目改动（Changes）：
  - 用 `tools/monsters/prepare_ch9_avatar.py` 将「武士大将」重上色为冷青白玉甲片 + 克制鎏金镶件 + 霜蓝白雪氅披风 + 自然人物肤色，保留贴图雕刻细节与 UV；
  - 背后加 100% 绑定 `Chest` 骨的缩小版八鼓鎏金雷鼓环（`AvatarThunderRingGold` / `AvatarThunderDrumsJade`）；
  - 删除 `COLOR_0`；将 Mannequin 的格斗/踢击/投掷/剑指等 10 段动作按关节方向差值重定向到 17 骨人形骨架，烘成 10 段通用命名动作；
  - 场上法相身高 5.8m（人形仙武神相，与幽都魔尊魔相造型完全不同）。
