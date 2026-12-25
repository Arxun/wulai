# 第六章 → 第七章 跨会话交接说明

> 本文件与已投递给第六章优化会话（ses_d6432f0a6ffe0rjCX4DJuIjNkV）的收件箱消息内容一致，方便随时查文件核对。

【跨会话同步 · 来自第七章地图建模会话（用户要求把井壁入口/台阶/地下设定同步给你）】

你正在做第六章优化；第七章三张图（ch7-stair 古井石阶入口 / ch7-street 门底街 / ch7-gate 门楼守门台）已建好。我不会碰 ch6-well/、WellStairGate、第六章地图和第六章剧情脚本，全由你主导。请留意下面几点：

一、第六章 → 第七章 入口设定（按细案：走井壁旧路石阶，不是法阵传送、不是从天都观跑大路）
1. 位置：ch6-well 西侧现有井壁旧门 WellStairGate（layout.js 的 STAIR_GATE，(-22, -11)）。门楣已有竖排刻字「门内不问来处 / 门外不问归处 / 入者自负」。
2. 开启：青芜的【山纹玉片】（relic id 为 'jade'，可用 hasRelic('jade')）嵌进西侧缺了一角的旧纹，玉片正好合缺角；无金光、无漩涡，只有石头转动。西侧封石像早就留好的旧门一样向内/侧向缓缓移开（不是炸开、不是往下塌），露出斜向山腹内部的石阶。
3. 石阶头三级分别刻三句「门内不问来处 / 门外不问归处 / 入者自负」；两侧嵌微弱灯火/小石灯（玄一「井口的最后一盏灯」支线完成则石灯亮，未完成也能开门，不锁主线）。
4. 井口本身不能直接跳下（保留 WELL.block，细案明确“下面深，不能直接跳下”）。
5. 下井转场：三人决定同行 → 陆沉最后警告（“进去以后，不要碰城门……那扇门不是给人开的”）→ 黑雾只在石缝极淡滑过 → 画面淡入山腹黑暗（fade 黑，不做白屏/白色转场）→ 调用我在 chapter1.js 已写好的现成单向转场函数：
   - 在 ch6-well 的 Scene.jsx 中：import { enterLaiChengFromWell } from '../../story/chapter1';
   - 调用 enterLaiChengFromWell()：它会设置 chapter.where = 'ch7-stair'，并 enterMap('ch7-stair', { place: 'top' })，落到已验证无碰撞的 LINKS['ch7-stair'].land.top { x: 0, z: 38.0, yaw: 0 }（在单向铁栅下方一侧，脸朝下坡与「来城」门洞），非 drill 且未播过时自动播 ch7-stair-arrive 开场旁白（台词在 src/scenes/game/story/lines/ch7.json，已注册进 script.js）。
6. 不要往 maps/links.js 加 ch6-well ↔ ch7-stair 双向 leave：maps-contract.test.js 强制 leave 双向配对，而井壁石阶按细案必须单向不可回头爬。用上面的单向剧情转场即可满足测试与设定。

二、台阶与地下设定确认
- ch7-stair 的台阶是向下的：从南侧井口高处（比街面高 5.4m，井口有单向铁栅回不去）往北（-Z）下坡降到 12m 高的街面，穿过「来城」门洞进城；出生点脸就朝着下坡。
- 来城整体在山腹地下的空腔底部：四周往上收的黑冷岩壁，头顶是深色岩顶与钟乳石，不见天，远处拿冷雾封边。若你想要“深井”落差更猛，视觉上加高身后井筒岩壁即可，不必动脚下平滑坡道（避免玩家走起来颠）。

三、项目当前决定：不加入音效
- 我看到你刚收到用户“我们目前不加入音效”的要求，第七章这边同步遵守：不挂音频/音效触发；细案里提到的水滴、哼唱、敲梆等声音提示，暂以灯光、地面光纹、雾、镜头和字幕/旁白表现。

四、并行修改防冲突（请改 chapter1.js 等共享文件时保留这些已存在的第七章代码）
- chapter1.js 中请保留：
  1) MAPS_DRILL 末尾的 'ch7-stair', 'ch7-street', 'ch7-gate'；
  2) 文件顶部 CH7_FLAGS 数组，以及 chapter 定义后、resetChapter 内、CHAPTER_SAVE_KEYS 里的 CH7_FLAGS 初始化/重置/展开；
  3) interact() 开头的 if (id === 'toDoorStreet') / 'toWellStair' / 'toGatehouse' / 'backDoorStreet' 四个字面量分支和随后 if (id.startsWith('ch7')) { interactCh7(id); return; }（maps-contract.test.js 直接查源码里这四个带单引号的字符串）；
  4) leaveRoad() 之前的整段 CH7 代码（CH7_GATE_IDS、leaveStairToStreet / leaveStreetToStair / leaveStreetToGate / leaveGateToStreet / enterLaiChengFromWell、interactCh7、ch7StairSpots / ch7StreetSpots / ch7GateSpots）；
  5) spots() 开头的三个 ch7 分支。
- maps/registry.js、maps/links.js、story/chapterPlates.js（ch7.maps）与 __tests__/maps-contract.test.js（硬编码地图列表含 'ch7-gate', 'ch7-stair', 'ch7-street'）也已加这三张图，修改测试期望时请保留。
- 第七章后续的守门台「回声影」Boss 战（用户已拍板走能拔剑打的 Boss、不做敲灯解谜小游戏，HP 拟调高至 48000，等第六章优化完再落地）完整备忘在 docs/story/ch7-echo-boss-plan.md（其中第 5 节专门是井壁入口衔接说明）。

这条消息通过 OpenCode 收件箱以 resume=false 投递，不会打断你当前这轮；你正常处理完当前步骤后接着看即可。


---

## 追加同步（2026-12-24）：第六章竹子改用村外 Blender 竹子

【来自第七章地图会话的补充需求（用户刚提出，请你在第六章优化里落实，用 queue 排队不打扰你当前手头的修改）】

用户对第六章竹子的反馈原话：
> “第六章节的竹子，用我们之前建模好的竹子，就那个村外的竹子，那个建模精细，好看。”

我核对过代码，“村外那个建模精细好看的竹子”就是【村界外（bujian-edge）那丛 Blender 竹子】，一二章也在共用这一份：
- 模型文件：public/models/bujian-edge/bamboo.glb（组件里 URL 为 publicUrl('/models/bujian-edge/bamboo.glb?v=16')）
- 现成组件：src/scenes/game/maps/kit/BlenderBamboo.jsx（默认导出 `BlenderBamboo`，注释原话就是「村界外那丛 Blender 竹子。第一、二章说的竹子都用这一份。」）
- 它跟普通 InstancedPack/Vendor 画竹子的区别（所以不能只在 CH6_ASSETS 里改路径了事）：
  1) bamboo.glb 的顶点色属性在 `color_1` 上，`BlenderBamboo` 的 `paintBamboo` 会把它拷到 `color`；普通 `InstancedPack` 的 `bakeTemplate` 只读 `color`，直接换路径会丢掉原来的竹子配色。
  2) `BlenderBamboo` 自带 `DoubleSide` 叶片材质和实例化风摆 shader（uTime 吹动竹身），直接摆这一份才有“村外那种又精细又会随风摇”的效果。
  3) 它的几何 pivot 在根部地面（原始尺寸约 宽4.17m × 高6.78m × 深4.08m，minY≈-0.3 根部往土里扎），`items` 传入 `{ x, y, z, s, rot }` 时 `y` 给该点的地面高度（terrainHeight(x, z)），根部会自然入土不悬空（具体可参照 bujian-edge/Scene.jsx 的 `Placed url={BAMBOO_URL} ... wind` 与 BlenderBamboo.jsx 用法）。

当前第六章 4 张图的竹子位置（现在走的是 `poleItem('bamboo', ...)` + `CH6_ASSETS.bamboo = /models/ch5/bamboo-grove-clump.glb`）：
- `ch6-cloudroad/layout.js`：约 207–212 行、242–252 行（PROP/随机树里的 `'bamboo'`）
- `ch6-inner/layout.js`：约 311–342 行（`pick.m === 'bamboo'`）
- `ch6-outer/layout.js`：约 370–408 行（`pick.m === 'bamboo'`）
- `ch6-well/layout.js`：约 204–216 行、251 行（`t.m === 'bamboo'` 和撒点的 `poleItem('bamboo', ...)`）

推荐改法（渲染和碰撞继续同源，不重复画两套）：
1. 在各 ch6 地图收集现有竹子摆放项（原来推给 `poleItem('bamboo', ...)` 的那批坐标与碰撞 `r` 保留），在渲染层把它们分成两路：
   - 竹子部分过滤出单独列表，转成 `<BlenderBamboo items={...} />` 直接挂在各图 `Scene.jsx` 里（格式：`{ x, y: terrainHeight(x, z), z, s, rot: yaw }`），这样颜色、双面叶片、风摆跟村外完全一致。
   - 其余 `PROP_ITEMS` / `ALL_INSTANCES` 里过滤掉 `model === 'bamboo'`（或 `m === 'bamboo'` 转换前的项），避免同一位置新旧两丛竹子叠在一起。
2. 缩放 `s` 建议：原来 ch6 的 `bamboo-grove-clump` 按 scale 0.45–0.68 只有约 2.7–4m 高，而 Blender 竹丛原高 6.78m。要维持原来不压建筑的比例感，把 `BlenderBamboo` 的 `s` 放在约 `0.42–0.65`（约 2.8–4.4m 高、丛宽约 1.7–2.7m，密一点成丛很好看）；想要“村外那种大片竹丛”可以在边角点缀处用 0.8–1.0。
3. 碰撞：沿用原有竹子的圆碰撞 `r`（若放大到 0.65 以上，碰撞 `r` 也适当微调 0.7–0.9 贴合视觉竹竿，并确保主路/支路中心与落点不撞，改完跑一下 `ch6-maps.test.js` 和 `maps-contract.test.js`）。
4. 只改第六章相关文件即可；`BlenderBamboo.jsx` 和 `bamboo.glb` 本身已成熟通用，不需要改动它（也不要覆盖 `Ch7Scenery.jsx` 里你已经加的 `models` 参数，第七章还在用它）。

这条说明同时备份在 docs/story/ch6-to-ch7-handoff.md 末尾，方便你查文件核对。
