---
name: wulai-map-terrain
description: 武来（mountain-3d）地图建模、素材选型和地形精细度做法：优先去 GitHub 找开源素材并多留备用、风格贴合主题即可不限建筑风格、开放多路布局与门朝最近路、碰撞跟形、不规则边界（石坎 + 山壁，不是方框）、不等距地面网格、溪水和石桥、外圈林带、成片的草、地面细节贴图，以及这些东西的三角形预算、踩过的坑、验证命令和汇报方式。在这个项目里扩大或美化一张图、改 heightfield / dress / obstacles / links、加水加桥加草、找素材或换建筑模型时使用；用户说地图四四方方、边界难看、地面太平太假、不够精细、想要更好看、找 GitHub 素材、多找备选、建筑风格和美观时也使用。
---

# 武来 · 地形与地图精细度

这份做法来自门前山道、松间石阶、山道东、山道西四张图的改造，以及第四、五程和不见村的新图。先守常驻规则（剧情舞台、性能优先、地图建模与素材），这里写地图建模要求、素材选型和地形怎么做。

## 地图建模总要求（先看这一节）

1. **布局开放、多路可绕。** 村落、街市、台地要有主路、支路、侧巷、院子或环路，最好能绕圈；不能是一条直街、一个方框或一个封闭广场。请山台、云海夜市和不见村都按这个思路做。
2. **门朝最近的路。** 建筑正面朝最近的道路，用路网求门朝向；算不出来就朝南（`+Z`，`yaw = 0`）。只有剧情或构图明确要求时才固定朝向。碰撞盒要跟模型朝向一致。
3. **碰撞跟画面走。** 房屋、摊铺、牌坊柱、告示牌、树石、水塘、道具都要有对应碰撞（旋转建筑和摊位用 OBB，树石用圆，边界和水边推回）。路面、平台、落点、门口、剧情站位必须走得到，不留隐形墙、不穿模。
4. **素材优先 GitHub。** 先在 GitHub / 开源模型目录（如 Polyfork）里找，再考虑程序化补建。同一类（屋舍、店肆、摊位、牌坊、塔亭、桥、井、灯架、树石、水车、农具、旗幡、瑞兽等）尽量多找 2~3 个备用候选，按贴合度、比例、细节、面数和许可筛选，不将就一套。
5. **风格贴合游戏主题即可，不限建筑风格。** 素材要衬《武来·请山》的世界和这张图的主题气质：云海夜市有烟火气，请山台有仙山寺台感，不见村是暮色夹缝、旧土墙与旧木构。不要求必须纯中式或某一朝代形制，日式、幻想或其他风格的组件搭配得合适也能用；只要不出戏、不出现破坏氛围的现代元素就行。
6. **精细、美观优先。** 优先选细节完整、轮廓好看、材质干净的低模 GLB，保留原有的顶点色、贴图和材质；注意落地、朝向、比例、疏密变化与灯光雾色统一，关键建筑要经得起近看。性能仍守 perf-first，不能为好看堆爆 draw call 和三角形。
7. **来源与许可留档。** 新素材放进 `public/models/<map>` 或共用目录，并在 `CREDITS.md` 记作者、来源和许可；不收录来源不明的素材。
8. **剧情和设定优先于布景。** 剧情点、对话、热点、门/界碑/竹栏/桥/溪的坐标和语义不能因建模改动而变；不见村无鸟、无炊烟等设定要守住。
9. **验证。** 改图后用测试卡住点位、可走面、门朝向、素材 id 和碰撞；`vitest` 全过、`build` 通过、浏览器进图无报错。

## 动手之前，一次读完

并行读，不要一个个来：

- 方案文档对应章节（如 `docs/story/《武来·请山》第一章·半山夜雨.md` 或 `docs/story/《武来·请山》第二章·松间石阶.md` 文末地图附录与「## 资料归拢与实装补充（原临时文档并入）」内的地图优化提示词小节；P0 总控、P1 `Stream` 与 P6 验收在 `docs/story/跨章补充与决策归拢.md`「## 第一、二章通用地图优化提示词（P0 / P1 / P6 与检查表）」）里对应那一段，连同开头的总则
- 目标图目录的全部文件，加 `maps/links.js`
- `maps/kit/terrain.js`、`place.js`、`dress.js`、`kinds.js`（看注释和导出就够）
- `story/chapter1.js` 里这张图的热点坐标（搜 `chapter.where === '<图 id>'`）

样板直接照抄再改：小图看 `maps/yudao-east/`，带溪和桥的大图看 `maps/yudao/`。

## 一张图里谁管什么

| 文件 | 管什么 |
|---|---|
| `heightfield.js` | 纯函数：`terrainHeight`、边线 `edgeOver`、路心线、网格轴 `GRID`。不 import three，不 import 场景 |
| `layout.js` | 这张图的固定点：药、热点、怪的位置。纯数据，剧情和撒点都从这儿取 |
| `dress.js` | `getDress()` 撒点、`getMeadow()` 草点、`groundPaint` 顶点色 |
| `obstacles.js` | `pushCircles`（树石）再套 `pushInside`（边线） |
| `Scene.jsx` | 只负责挂：`GridGround`、`Meadow`、`Stream`、`StoneBridge`、`MapGate` |
| `maps/links.js` | 牌子和落点的坐标，全项目只此一份 |

`wulai-story-stage` 里说地面用 `HeightMesh`：不见村仍然如此。扩过的四张图用 `kit/GridGround.jsx`，新扩的图也用它。

## kit 里现成的件

| 件 | 用途 |
|---|---|
| `terrain.js` `makeGlade` / `ringPins` / `pushInside` | 小图的不规则空地：边线、沿边线摆一圈、把人挡在边线里 |
| `terrain.js` `overEdge` / `rimWall` | 大图的外圈山壁（圆角方框往外抬） |
| `terrain.js` `gridAxis` | 不等距网格轴，走得到的地方密、雾里疏 |
| `terrain.js` `smoothPath` / `makeChannel` / `bankPins` | 溪：顺滑折线、下切的溪床、沿岸摆石头和蕨 |
| `terrain.js` `makeDeck` + `StoneBridge.jsx` | 平桥的占地和模型 |
| `GridGround.jsx` + `groundDetail.js` | 整块地一个网格；自带土石细节贴图 |
| `Stream.jsx` | 水面条带，着色器流动 |
| `Meadow.jsx` + `place.js` `meadowPoints` | 成片的草，一次绘制，带风 |
| `paint.js` `lin` / `mixInto` | 顶点色混色 |

缺件就加进 kit，写成不认识任何一张图的纯函数或组件，别写死在某张图的目录里。

## 做法

### 边界：先定「人能走到哪」，再让画面和碰撞共用它

一个函数 `edgeOver(x, z)`：走出边线多远，负数在里面。地形、着色、撒点、碰撞全部读它，所以看得见的坎就是挡人的线。

```js
export const GLADE = makeGlade({ radius: 12.2, stretch: 1.1, waves: [[2, 1.4, 0.7], [3, 1.0, 2.1], [5, 0.5, 0.4]] });
export function edgeOver(x, z) {
  const o = GLADE.over(x, z);
  // 路口是个豁口，顺着路通进雾里
  return x < -6 ? Math.min(o, Math.abs(z - trailZ(x)) - 2.3) : o;
}
// terrainHeight 里：边上一道齐腰的坎，再往外抬成山壁
if (over > 0) h += 0.9 * smoothstep(0, 1.2, over) + rimWall(over, x, z, 7);
// obstacles.js
return pushInside(edgeOver, pushCircles(px, pz, 0.34, getDress().grid), 0.35);
```

- 人被钳在 `mapHalf() - 5`，怪在 `- 6`。**边线必须整圈落在 `HALF - 5` 以内**，否则人会先撞上看不见的方框。
- 镜头钳在 `max(half-1, half+border-16)`，所以 `BORDER_OUT` 要给够（小图 18，大图 24），地面网格铺到 `HALF + BORDER_OUT`，镜头才看不到地的断面。
- 大图不用空地曲线，用 `overEdge(x, z, HALF - 2)` + `rimWall`，在路口方向把山壁乘一个 `1 - smoothstep(...)` 开豁口。

### 地面

`<GridGround heightAt xs zs paint />`。走得到的地方 0.75–1.2 米一格，外圈 4–6 米一格。`paint(x, z, y, slope, out, offset)` 写顶点色：先铺草色，再按噪声混落叶、按坡度混石色、按离路距离混土色，边线外混岩色和苔。路走到尽头要淡进草里，别顶着石坎。

顶点色缓冲是线性色：颜色一律 `lin('#rrggbb')` 取，直接写 0–1 的 sRGB 数会发灰。

地形要有起伏但别动路：路心两米内保持原来的高度公式，起伏乘 `smoothstep(1.8, 4.2, 离路距离)`。

### 溪和桥

- 溪的点从上游往下游给。`makeChannel(points, { base })` 的床底是绝对高度、只往下游降，水不会倒流；`base` 传没挖溪之前的地面。
- 分两个高度函数：`groundHeight`（含溪床、不含桥面，给地面网格和 `Stream`）和 `terrainHeight`（桥上踩桥面，给人和怪）。
- 水面只有一个 `uTime`，`world.paused` 时停。溪不挡人，可以蹚过去。

### 撒点（`dressMap`）

- 每层可以单独覆盖 `half`、`edge`、`clearAt`、`avoid`、`maxSlope`、`minClear`。外圈林带的写法：`{ kind: 'conifer', count: 60, clearAt: onRim, half: HALF + 12, edge: 0, maxSlope: 2, minClear: 1, avoid: [] }`。
- `placeLayer` 是在整张图里均匀撒再筛。**窄带（溪岸、边线）用它几乎撒不上**，改用 `bankPins` / `ringPins` 生成 pins。
- 固定种子，不用 `Math.random()`。
- `AVOID` 要包含：牌子、落点、药、热点、每只怪的位置。

### 草

点位用 `meadowPoints({ count, seed, pick, allow, heightAt })`：`pick` 给候选点（沿路两侧的带子），`allow` 返回 0–1 的留下概率（路面、溪床、`AVOID` 里返回 0）。结果缓存在 `dress.js` 的模块变量里。手机上自动减到 45%。传给 `<Meadow>` 的 `palette` 必须是模块级常量，否则每次渲染都重建。

### 新着色器

用 `onBeforeCompile` 改内置材质时一定配 `customProgramCacheKey`；动画只加一个共享的 `uTime`；卸图时 `dispose` 几何和材质，共用的贴图不放。

## 预算（每个实例的三角形）

| 素材 | 三角形 |
|---|---|
| `pine` / `ancientPine` | 约 9–10k |
| `maple` / `broadleaf` | 约 1.5–1.8k |
| `conifer` / `fir` | 约 450–500 |
| `moss` 324，`bamboo` 280，`rock` 80–340，`boulder` 80–180 | |
| 草一丛 | 18 |

黄山松只放路边看得见的地方，一张小图 3–5 棵。外圈一律用 `conifer`、`boulder`。

现状基线（桌面、开发服务、站在出生点，读 `__perfGl.info.render`）：山道东 50 次绘制 / 53 万三角形，门前山道 73 次 / 72 万。改完比这个高得多就要解释。

## 红线

- 只动目标图目录、`maps/kit/`、`maps/links.js`、相关测试。不动 `chapter1.js` 的逻辑和文案。
- 地图 id 是 7 张，不增不减。热点 id 不改。
- `chapter1.js` 里硬编码的热点坐标一个都不能挪。动地形前先把它们列出来，写进 `layout.js` 给 `AVOID` 用，并在测试里断言它们还在平地上。
- 牌子和落点外移只改 `links.js`，同时把 `heightfield.js` 的 `SPAWN` 改成同一个落点。
- 工作区里有用户没提交的改动，不 stash、不 revert、不整文件覆盖别人改过的文件。

## 踩过的坑

| 症状 | 原因和做法 |
|---|---|
| 空气里撞到东西 | `dressMap` 的 `layers` 按 kind 存，同一个 kind 写两层，后一层盖掉前一层的画面，碰撞却两层都在。一个 kind 只写一层，要加就用 pins |
| 某层只撒出一两个 | 可放的带子太窄，换 `bankPins` / `ringPins` |
| 水往坡上爬、露出干床 | 溪床按相对深度挖的。用 `makeChannel` 的 `base` |
| 进图就被送回上一张图 | 落点离牌子太近，怪一推就进了牌子的触发框（木牌 ±1.2 × ±1.05）。落点离牌子至少 4 米 |
| 改了撒点参数画面没变 | `dressMap` 按图 id 缓存，热更新不清。刷新页面 |
| 地面颜色发灰 | 往顶点色里写了没转线性的颜色 |
| 碎石像一地圆点 | 程序贴图第一版总是太密、太匀、太圆。要成片分布、带棱、压低对比，看一眼再调 |
| 草像宽叶片 | 叶片半宽取 0.02–0.035 米，第一版的 0.04–0.065 太宽 |
| 测试偶发超时 5000ms | 刚跑完探针机器还忙。先重跑一次再判断 |
| 进图那一下卡 | 贴图、噪声这类计算别放在进图同步路径上。`groundDetail` 先给平的贴图，空闲时再填进同一张 |

## 验证

```bash
export NVM_DIR="$HOME/.nvm" && . "$NVM_DIR/nvm.sh" && nvm use 22 >/dev/null
npx vitest run          # 全量
npm run build           # 输出里搜 circular，有就是错
```

没装 eslint，用构建当检查。zsh 里别 `echo ====`。

**先用数字查，再看画面。** 写一个临时探针（放在 `.probe/`，`npx vite-node .probe/p.mjs`，用完删掉），一次打印：每层撒了多少、三角形合计、每个热点/落点/怪的 `edgeOver` 和离最近碰撞体的距离、沿路走一遍有没有被挡、边线一圈的山壁高度。这比截图快，也不会骗人。查出来的约束顺手写成测试（参考 `__tests__/maps-glade.test.js`、`maps-water.test.js`）。

加了着色器或贴图，按性能规则必须在浏览器里载入一次：

- `http://localhost:5173/wulai/?drill=1&map=<id>&perf=1`（开发服务通常已经在跑；可用的图：banshan、yudao、yudao-east、yudao-west、songjie）
- 读 `window.__perfGl.info.programs`，确认没有 `diagnostics.runnable === false`；读 `info.render.calls / triangles`；人的位置在 `window.__world`
- 不要在页面里 `import('/wulai/src/...')` 读状态，那是另一份模块实例，数全是初始值
- 截图上的地名不对，先查是不是被牌子送走了

现有测试卡着的数：门前山道 `terrainHeight(HALF-2, 0) - terrainHeight(0, 0) < 3`，松间石阶 `< 4`，松间石阶的 `HALF` 比门前山道大 10 以上，门前山道的松树 `|x| > 2.6`。

## 汇报

用户不看代码。先说结论，再按图列做了什么，然后把三类分开写：

- 实际看到的（哪张图、看到了什么）
- 只确认不报错的
- 没验证、需要用户试的（手机帧率、生产预览、玩法走查）

没有改动前的对照数据，就直说「证明不了没变差」，别写「性能无影响」。已知没解决的问题列出来，带上你建议的方向。和方案文档不一致的地方（例如溪不挡人）单独点名。

## 跟这位用户干活

- 中文回答。他要快，也要好看；验证和玩法走查他自己来，不用替他截一堆图。
- 建筑和道具风格只看是否贴合游戏主题，不要求统一中式；优先 GitHub 素材，多留备选，尽可能精细、美观。
- 中途他问进度，就一两句：做完了哪几块、还剩什么。
- 他给了参考（别人的 skill、截图）就真去读，说清楚参考里哪几条做法被采用、哪几条因为加载或性能没采用。
- 他主动给素材或工具就接上，不要坚持全用程序生成。
