# 小武 GLB 角色模型

低多边形展示用的 GLB 版本，基于外部平台 HiTem3D 生成的小武 3D 模型，局部微调了面部表情。
主线里走动的小武用这份蒙皮模型，替换原来的程序化低模。站着和赶路都是右手单手持械。短按方向是走，按住约一秒才跑。走和跑的动画按人实际走过的距离往前播，脚跟着地面走，不会在原地搓，也不会一下滑出去。奔跑不再每一步把身子抬起落下。低多边形展示区也用它，并保留静态原版作为回退。车上的半身和旧低模零件还留着，开车时不显示这具全身。

## 模型说明

- 来源：HiTem3D 生成的原模仅留在 Git 历史，不再随游戏发布。`GlbHero` 加载的是 `public/models/hero/xiaowu.glb`，已微调头部倾角、眼位和嘴角，并按角色正脸参考在原贴图上局部调整上眼睑轮廓与瞳孔。拓扑、UV、材质和贴图分辨率不变。
- 规格：单网格单材质（PBR，roughness 0.5 / metallic 0），186,740 顶点、约 36.2 万三角面，一张 4096×4096 的 UV 贴图（glTF 内嵌 JPEG），文件约 8.6MB。
- GLB 里只有 POSITION / TEXCOORD_0 / indices，没有 NORMAL（trimesh 导出）；Three.js 的 GLTFLoader 会自动算平滑法线，Blender 导入也会自动处理，实测渲染正常。
- 保留了模型自带的站姿（一手插兜、头微侧）及服装，头部略微扶正以减小双眼的高度差。
- `GlbHero.jsx` 仍用 `useGLTF` + `normalizeModel(scene, 1.78)` 归一化到 1.78m、脚底落 y=0、水平居中，并开启投影。

## 文件

| 文件 | 说明 |
| --- | --- |
| `public/models/hero/xiaowu.glb` | 面部微调后的展示版（`GlbHero` 加载） |
| `public/models/hero/xiaowu-rig.glb` | 蒙皮版：47 根骨骼、15 段动作，双手剑及右手武器挂点不计入蒙皮骨骼 |
| `tools/cast/rebuild-xiaowu-arms.py` | 局部重建袖子、衣侧与双手，新纹理放在原 4K 贴图的空白区域 |
| `tools/cast/xiaowu-sleeve-reference.png` | 从小武侧身参考截取的布纹，离线烘焙袖子用，不由游戏单独加载 |
| `tools/cast/rig-xiaowu.mjs` | 调用离线网格重建，再生成骨骼、权重与动作 |
| `src/scenes/lowpoly/GlbHero.jsx` | `useGLTF` 加载 GLB，`normalizeModel` 归一化到 1.78m |
| `docs/models/xiaowu-blender-4view.jpg` / `xiaowu-blender-{front,three_quarter,side,back}.png` | 原版 Blender 四视图 |
| `docs/models/xiaowu-blender-heads.jpg` | 原版头部近景四视图 |

## 已知说明

- 面数和贴图比之前的本地方案大（36 万面 / 8.6MB / 4K 贴图）：本机桌面浏览器加载正常；如果要压移动端体积，可以后续用 Blender 减面到 ~8-10 万面并把贴图缩到 2048。
- 蒙皮版重建原先和衣兜相连的袖子、手部和衣侧，并微调膝部高度；脸、靴子与腿部 UV 保留。新的袖纹和衣侧纹理使用原 4K 贴图的空白区域，仍是一个网格、一个材质，仅在打开骨骼展示时下载。主线的武器槽、握持和战斗动画尚未接入。
- 默认站姿正视前方、双臂靠近衣侧。下巴与两侧下颌随头部转动，颈部权重在下颌下方过渡，避免转正时拉歪脸。上移膝关节以略微加长小腿，髋部和踝部位置不变；走路和小跑仍由髋部带动，离线 IK 收窄脚步并保持支撑脚贴地。肩关节上移并向背侧收进衣肩，绑定姿势的肘、腕位置不变。肩头一圈衣服和袖子外侧跟着上臂转，只有埋进衣身的袖根留在身上，挥刀时肩窝不再裂开。左右臂各有肩、肘、腕与五指三节，颈与头可以分别旋转。
- 重新导出（离线工具，不用于游戏运行）：`python3 -m pip install -r tools/cast/requirements-rig.txt`，然后用 Node 20 执行 `node tools/cast/rig-xiaowu.mjs`；可用 `PYTHON` 指定已安装依赖的 Python。
- 仅修改网格或蒙皮时，也可用 `node tools/cast/rig-xiaowu.mjs --reuse-atlas /path/to/previous-rig.glb`。生成器会确认 UV 未变，再复用原 JPEG。

## 在哪里看

- `?mode=lowpoly`：默认加载 `xiaowu-rig.glb` 并展示正视前方的站姿。面板可切换站立、走路、小跑、奔跑、跳跃、转头点头和手指开合；`action=idle|walk|jog|run|jump|look|hands` 可指定打开时播放的动作，`auto=0` 可停止自动旋转。奔跑是独立的循环动作，步频更快、步幅更大，每个周期有两次双脚腾空。旧链接的 `hero=rig` 仍有效。
- 新版小武的「预览武器」下拉框可以在持械奔跑、双手持剑和跨步斜斩中直接切换六件新武器，无需刷新。也可加 `weapon=wood|iron|frost|ember|storm|blood` 指定。选择「随动作默认」时，跑步用木杖，双手动作使用练习长剑。六件新模型仅在这个展示区使用，不改主线旧角色的装备外观。
- 霜华杖有冰晶光和冷雾，赤焰矛有火舌和上飘火星，雷纹刀有跳动电弧，血棘魔剑有沿刃涌动的红光和斜斩爆发。可用 `?mode=lowpoly&action=swordslash&weapon=blood&auto=0` 看残光和冲击环。特效共用两批渲染和场景现有光源池；窄屏减少粒子与电弧分段。木杖、短戟和练习剑无附魔。
- `?mode=lowpoly&action=runarmed`（持械奔跑）：保留空手跑的腿部节奏和左臂摆动，右手稳定持械。武器固定到 GLB 右手掌心的 `RightWeaponAnchor`，挂点 `+Y` 朝武器尖。
- 新增的动作只在展示区循环播放，不改主线战斗、攻击判定或按键。可点面板按钮，或通过 `action` 直接打开：
  - `straight`（直拳）：双手握拳，右拳后收后转胯前送，肘接近伸直，左拳留在胸前。
  - `hook`（摆拳）：双手保持握拳，左拳由身体外侧大幅横扫。
  - `kick`（前踢）：左脚踩稳，右腿提膝蓄力，反向转胯后以脚跟向前蹬至膝接近伸直，再收腿落地。
  - `swordhold`（双手持剑）：右手靠近护手、左手握住柄尾，两个拇指朝向护手，五指分别贴合剑柄；持剑时保留轻微呼吸起伏。
  - `swordslash`（跨步斜斩）：左脚跨出踩稳，后腿蹬地，转胯带肩快速斜斩，之后收剑回防。两只手锁在同一剑柄上；肘按弯曲平面活动，绕臂轴的转动由前臂承担，避免手腕翻转。袖根埋入衣肩，袖口随腕部衔接，五指围绕柄径弯曲。
  - `seal`（单手推诀）：双手在胸前聚诀，右掌向前推出，左手留在胸前。
  - `mountain`（双手引山）：沉身蓄力，双手从两侧托起至肩线上方，再一同向前推出。
- 点「键盘移动」或加 `action=control`，用 WASD / 方向键移动、Shift 小跑、空格跳跃。
- `?mode=lowpoly&hero=glb`：回退静态版 `xiaowu.glb`（`GlbHero`）。
- `?mode=lowpoly&hero=lowpoly`：回退到程序化低模（`Person`）。
- 可加 `cam=x,y,z&tgt=x,y,z` 指定视角，例如侧面 `cam=2.6,1.02,0&tgt=0,0.95,0`。
