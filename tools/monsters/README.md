# 第四~五程怪物建模

旧的前三程怪物用 `build_chapter.py` + `kit.py` 做；第四程以后改用新的做法，
不再沿用那套圆球/放样灰模。

- `legionkit.py`：新工具箱（分件、顶点色、任意旋转椭球、岩石、甲片、膜翼、渲染）。
- `build_legion.py`：青石蟹 `pebble`、赤鸦 `crow`。
- `build_more.py`：岩灵 `golem`、山魈 `oni`、裂石精 `stone`。
- `build_titan.py`：玄甲天魁 `titan`、岁签小妖 `talisman`、大岁签 `talismanElder`。
- `convert_assets.py`：把外部 CC0/CC-BY 底座转成游戏怪物 GLB。
  来源与许可见 `public/models/monsters/CREDITS.md`。

## 重新生成

```bash
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
$BLENDER -b -P tools/monsters/build_legion.py -- pebble crow
$BLENDER -b -P tools/monsters/build_more.py -- golem oni stone
$BLENDER -b -P tools/monsters/build_titan.py -- titan talisman talismanElder
# 外部底座需先把源文件下到本地（路径任意）：
$BLENDER -b -P tools/monsters/convert_assets.py -- fox path/to/Fox.glb
$BLENDER -b -P tools/monsters/convert_assets.py -- ridgebeast path/to/Wolf.glb
$BLENDER -b -P tools/monsters/convert_assets.py -- windling path/to/Hywirl.glb
$BLENDER -b -P tools/monsters/convert_assets.py -- wyrm path/to/tarisland_dragon_high_poly.glb
```

预览图默认写到 `tools/monsters/legion_preview/<kind>/`（不随仓库提交，可删）。
所有模型在游戏里由 `src/scenes/game/monsters/MonsterGallery.jsx` 预览：
`/?monsters=1&monster=titan&act=attack&auto=1`。
