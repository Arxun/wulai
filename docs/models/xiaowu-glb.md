# 小武 GLB 角色模型

低多边形展示用的 GLB 版本，**直接使用外部平台 HiTem3D 生成的小武 3D 模型**（用户在别的平台生成后放入 `public/models/cast/hitem3d.glb`）。
（游戏内走跑跳仍使用 `src/scenes/lowpoly/person/` 的程序化骨骼模型；这个 GLB 是静态展示模型，没有骨骼/蒙皮。）

## 模型说明

- 来源文件：`public/models/cast/hitem3d.glb`（只读保留原件），`public/models/hero/xiaowu.glb` 是它的同一份拷贝，`GlbHero` 加载后者。
- 规格：单网格单材质（PBR，roughness 0.5 / metallic 0），186,740 顶点、约 36.2 万三角面，一张 4096×4096 的 UV 贴图（glTF 内嵌 JPEG），文件约 8.6MB。
- GLB 里只有 POSITION / TEXCOORD_0 / indices，没有 NORMAL（trimesh 导出）；Three.js 的 GLTFLoader 会自动算平滑法线，Blender 导入也会自动处理，实测渲染正常。
- 姿态是模型自带的站姿（一手插兜、头微侧），和参考图集不完全一样，但整体是完整雕刻的头发、连帽冲锋衣、T 恤、工装裤、靴子与手。
- `GlbHero.jsx` 仍用 `useGLTF` + `normalizeModel(scene, 1.78)` 归一化到 1.78m、脚底落 y=0、水平居中，并开启投影。

## 文件

| 文件 | 说明 |
| --- | --- |
| `public/models/cast/hitem3d.glb` | 外部平台生成的原始模型（只读） |
| `public/models/hero/xiaowu.glb` | 展示用拷贝（`GlbHero` 加载） |
| `src/scenes/lowpoly/GlbHero.jsx` | `useGLTF` 加载 GLB，`normalizeModel` 归一化到 1.78m |
| `docs/models/xiaowu-blender-4view.jpg` / `xiaowu-blender-{front,three_quarter,side,back}.png` | Blender 四视图检查渲染 |
| `docs/models/xiaowu-blender-heads.jpg` | 头部近景四视图检查渲染 |

## 已知说明

- 面数和贴图比之前的本地方案大（36 万面 / 8.6MB / 4K 贴图）：本机桌面浏览器加载正常；如果要压移动端体积，可以后续用 Blender 减面到 ~8-10 万面并把贴图缩到 2048。
- 静态模型、无骨骼；`?mode=lowpoly&hero=lowpoly` 仍可回退到程序化低模（`Person`）。

## 在哪里看

- `?mode=lowpoly`：默认显示本 GLB（`GlbHero`）。
- `?mode=lowpoly&hero=lowpoly`：回退到程序化低模（`Person`）。
- 可加 `cam=x,y,z&tgt=x,y,z` 指定视角，例如侧面 `cam=2.6,1.02,0&tgt=0,0.95,0`。
