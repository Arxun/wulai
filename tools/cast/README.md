# tools/cast：用距离场雕人物

把一个人拆成几十个形体，每个形体写成一个「到表面的距离」函数，程序把它切成网格、减面、上色，写成 three.js 直接能读的 GLB。

它**不读图片**。照着立绘量比例、写形体的是人（或者 AI）；程序只负责把写好的形体变成模型。

```
tools/cast/
  sculptkit.py   通用工具：形体、部件、画脸、切网格、写 GLB
  xiaohe.py      小禾（卡通小姑娘）
  qingwu.py      青芜（仙侠，大袖衫）
  build.sh       tools/cast/build.sh <角色> [输出.glb] [只建哪几个部件...]
```

## 跑一遍

```bash
# 依赖：numpy scipy scikit-image Pillow fast-simplification（最后一个装在 tools/cast/pydeps）
python3.11 -m pip install --no-deps --target tools/cast/pydeps fast-simplification

tools/cast/build.sh qingwu                 # 写到 public/models/cast/qingwu.glb，约 40 秒
tools/cast/build.sh qingwu /tmp/a.glb hair head   # 只重建头发和头，几秒，调细节时用
```

游戏里用：在 `src/scenes/game/story/cast.js` 给这个人写 `model` 和 `height`（米）。

目前 `public/models/cast/` 只发布用距离场雕刻的 `qingwu.glb`。青芜的原立绘仍在 `public/portraits/qingwu/qingwu-stand.png`；晚宁、谢孤鸿、陆沉在场景里用各自的立绘，和对话头像共用人物目录。小禾不在主线里，保留生成脚本作为示例，默认把 GLB 写到系统临时目录。

## 做一个新角色

1. **量比例。** 在立绘上量头顶、下巴、眼、肩、腰、手、下摆、脚底的像素位置，乘一个比例换成米。脚底 y = 0，人面朝 +Z，+X 是她的左手。
2. **抄一个最像的角色文件改。** 短打、小孩抄 `xiaohe.py`；长袍、大袖抄 `qingwu.py`。
3. **一个部件一个部件加**，每加一个就只重建它看一眼。顺序：头 → 脸 → 头发 → 衣身 → 袖子 → 手 → 腰带 → 鞋 → 绣花饰品。
4. 放进游戏里远近各看一眼。

## 工具箱里有什么

| 要做的东西 | 用什么 |
| --- | --- |
| 头、躯干、鞋这类圆鼓鼓的东西 | `sd_ellipsoid`、`sd_cone`，用 `smin` 融在一起 |
| 发丝、带子、领缘、绣线 | `tube(点, 半径)`；要扁就加 `flat_n`、`flat` |
| 裙子、长袍、罩衫 | `Revolved`：给几个高度上的宽和厚，自带竖褶。里外几层共用一个，只改 `inset` |
| 袖子 | `Sleeve`：窄袖、大袖都是它；`cut_between` 开斜袖口；`band` 做袖口的边 |
| 手 | `Hand`：大小、粗细、手指长短、弯多少 |
| 眼睛眉毛嘴 | `FacePainter`：`eye`、`brow`、`lips`（写实一点）或 `smile`（卡通），再用 `blob` 加腮红和阴影 |
| 把线贴到衣服表面 | `on_front`、`Revolved.arc_points`、`Sleeve.point` |
| 花、叶、云纹 | `flower`、`leaf`、`swirl` |
| 组装输出 | `Sculpt`：`add` 布料头发，`add_skin` 皮肤，`set_face` 贴脸，`build` 写文件。包围盒自动算 |

材质按名字分：`skin`、`cloth`、`silk`、`hair`、`leather`、`jade`，粗糙度在 `Sculpt.ROUGH` 里。

## 踩过的坑

- **薄的东西至少 4 个体素厚。** 再薄，减面以后边缘会起毛。下摆做成实心加圆角，细东西单独一个部件、用小体素。
- **里外几层布用同一个褶子函数**，只差一个 `inset`，不然里层会从外层戳出来。
- **脸上少用形体做五官。** 眼窝、鼻梁、嘴唇用形体做，面数不够时明暗会碎成一块一块；只留一个小鼻头，其余画在贴图上。
- **袖子和衣身融成一个形体**（`smin(衣身, SLEEVE.solid(p))` 再减 `SLEEVE.hollow(p)`），肩上才没有球。
- **自动包围盒报「太大」或「没找到形体」时**，给那个部件写 `bounds=(lo, hi)`。带 `mirror=True` 的部件只定义 +X 一侧。
- 皮肤的自发光跟着贴图走，所以眼珠是黑的、背光的脸不发灰；别在游戏里再改材质。

## 它做不到的

- 出来的是干净的卡通 / 国风手办质感，不是照片级真人。
- 人是站着不动的，没有骨骼，不会眨眼、走路。
- 布不透明，纱的通透感做不出来。
- 每个新角色都要照着图手写一遍形体，不是丢一张图就出模型。
