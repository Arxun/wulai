# 源模型与动作来源（均 CC BY 4.0，可修改可分发，需署名并注明修改）

1. `horned-demon.glb`（幽都魔尊底座）：`"Horned Demon" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`
   原始下载：https://vinish-models.pages.dev/monsters/horned-demon.glb
2. `samurai-general.glb`（执律雷尊人形武神底座）：`"Samurai General" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`
   原始下载：https://vinish-models.pages.dev/samurai-and-ninja/samurai-general.glb
3. `mannequin-man.glb`（雷尊重定向动作源，纯代码原创 36 段动作，非 Mixamo 文件）：`"Mannequin Man" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`
   原始下载：https://models.vinish.dev/animations/mannequin-man.glb

复现脚本：
- `tools/monsters/prepare_ch9_bosses.py` → 生成 `public/models/monsters/thresholdSovereign.glb`（幽都魔尊）
- `tools/monsters/prepare_ch9_avatar.py` → 生成 `public/models/monsters/thunderAvatar.glb`（执律雷尊，人形重定向）
