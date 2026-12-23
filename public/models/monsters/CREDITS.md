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
