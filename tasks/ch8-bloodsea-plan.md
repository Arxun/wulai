# 第八程 · 血海（`ch8-bloodsea`）地图与本能剑机制战实施清单

> 依据：`docs/story/《武来·请山》第八章·血海.md`（V10.0 细案与附录地图规范）、
> `.cursor/rules/map-modeling.mdc`、`.cursor/rules/story-stage.mdc`、`.cursor/rules/perf-first.mdc`、
> `.cursor/rules/prop-model.mdc` 及 `wulai-map-terrain`。
> 边界：不碰第六章并行施工文件（`ch6-well/`、`ch6Assets.js`、`ch6Detail.js`、`ch6Temple.jsx` 等），不覆盖 `tasks/todo.md`，不改动 `combatMoves.js` 判定表。

## 剧本硬约束（先对齐预期）
- 第八章唯一主线机制战是「晚宁·本能剑」：**不可锁定、无血条、不可伤害、不可击杀**；回返确认值 4400（阈值 1452 / 2904）。
- 玩家只操控小武；攻击/武来输入被自动收势（不扣蓝、不进 CD、不造成伤害、不推进确认值）；胜利提示为「她停手了」，无胜利礼花/击杀掉落。
- 无常规刷怪；「血海噬影」默认不启用（仅保留默认关闭的规格常量与预留接口）。
- 无 SU7、无车辆（`vehicleSpawn: null`，全项目召唤车本身仅限 `huangshan`）。
- 晚宁不妖魔化、不长角、不血泪；立绘套苍白湿冷色，另配三维旧剑（剧本立绘原图空手，补剑表现垂水/直刺/横斩/回身斩/偏剑/护人/垂剑）。
- 青芜在后方高石台岩壁旁一手按石（不进浅水、不放绿光柱/神光），晚姝只在上方门楼/门隙喊话（不进本图近景）。
- 可选旧物：【血棘魔剑】`blood`（+156 攻）与【血海玄纹护心】`bloodVest`（+16 防 / +80 生命 / +10 法力），**不发光**，若已持有不重复发放；战前/战后撤退前均可拿。
- 色调对齐封面 `public/props/zhangjie/8xuehai.jpg`：黑红穹洞、钟乳石/石笋、深红吞光潮水、水面暗红薄雾、湿黑岩石。不露白边/天空盒/硬切方框。

## 地图规格
- 单张主图 `ch8-bloodsea`，label「门隙下·血海边缘」，进图章节封面挂 `8xuehai.jpg`。
- `HALF = 52`（MAP_SIZE 104m，附录 90–120m），`BORDER_OUT = 26`。
- 分区（北 = -Z）：
  1. 南侧高处坠落裂口台（y≈4.6m）：破裂门隙深缝（暗红潮光上透，碰撞挡在沿外）、断铁索、断方柱残迹；`SPAWN` 在此，脸朝北 `-Z`。
  2. 下行旧石阶双路：主折线石阶（东）+ 西侧残门阶支路，汇到血海边缘入口观察台（y≈0.5m），两路可互相绕行。
  3. 血海主战区：约 14×11m 湿石核心台（高于 12×8m 底线），前缘接脚踝深浅滩（晚宁站位 `y≈0.05`）；外围半露石台与石梁形成左右外环与北侧残台环（开放多路可绕）。
  4. 两块可选旧物半露石台：分设主战区东、西外侧，台间潮沟约 3m（由 2.4m 宽湿石梁连通，不踩深水可达可返）；旧物摆放点距主战区外缘约 4.3m（落在 3–5m 区间）。
  5. 东侧旧门阶退路：沿岩壁斜向上通往冷光残门台，结尾黑屏 `enterMap('ch6-well', { place: 'south' })`（既有 `land.south` 落点），不新增地面图。
- `LINKS['ch8-bloodsea']` 用 `leave: []` + `land`（撤退为剧情黑屏转场而非步行路牌，符合契约 `leave` 成对与 kind 规则）；`land` 含 `top`、`south`、`ledge`。

## 素材选型（GitHub / Polyfork 优先，CREDITS 记全候选与许可）
- 新下载 `public/models/ch8/`（Draco 压缩，加载器配 DRACOLoader）：
  - `obsidian-fang-rock.glb` ← `obsidian-fang-rock-67e326`（黑曜石尖岩）
  - `basalt-column-outcrop.glb` ← `basalt-column-outcrop-f1339d`（玄武岩柱群）
  - `cave-rock-wall.glb` ← `ruined-lair-wall-176561`（洞窟残岩壁）
  - `cracked-stone-slab.glb` ← `crystal-veined-slab-375a56`（裂纹石板，青色纹映射为暗红水脉）
  - `broken-stone-column.glb` ← `broken-stone-column-c91287`（断方柱）
  - `chain-segment.glb` ← `chain-segment-0ef5e7`（粗铁链环，连成悬索）
  - `wall-manacle-fitting.glb` ← `wall-manacle-fitting-e80d3a`（岩壁铁镣环垂链）
- 复用项目已有：`ch7/stalactite.glb`、`ch7/stalagmite.glb`、`ch7/rock-spire.glb`。
- 不选用项（记录理由）：十字架墓碑/十字祭台（西式宗教符号出戏）、希腊圆槽柱（风格不符）、绿苔石阶（血海无绿意）、盘龙蝠翼柱（西龙+藤曼）、塔状层叠石笋（形态失真）。候选与备用 GLB 拉取地址写入 `CREDITS.md`。
- 精细几何自建（项目 `makeLoftGeometry` / 几何合批工艺）：晚宁旧剑（暗铁水痕，无光晕）、血棘魔剑拾取体（暗红剑体，去掉 aura/光球/粒子发光件）、圆牌暗红玄纹旧护心镜（`armor-bloodVest.glb` 实为腰包模型，不拿来冒充护心）。

## 代码与最小挂点（已完成）
- [x] 新图目录 `src/scenes/game/maps/ch8-bloodsea/`（`env/layout/heightfield/obstacles/dress/spawns/ch8Models/ch8Placements/ch8Geometry/BloodseaGround/BloodseaSea/BloodseaScenery/BloodseaWanning/BloodseaDirector/Scene/map/index`）。
- [x] `src/scenes/game/story/bloodseaRite.js`：纯逻辑状态机（不依赖 three），覆盖三阶段、攻击收势拦截、有契 50% 偏剑 1.8s（窗口内按攻击仍收势不伤害）、无契青芜多确认（退半步收势 + 22s 保底防锁死）、失忆步只落非深水可走区、HP 归零 0.8s 红潮回阶段检查点（不触发全局 `combat.dead`、保留已达阈值与偏剑标记）、P3 潮头逼近→晚宁挡人斩潮→水圈散开→收势推满 4400 垂剑停手。
- [x] `src/scenes/game/story/chapter8.js` + `src/scenes/game/story/ch8Bridge.js`（首屏空壳桥 + 动态 `import()`）：第八章逻辑与机制不进首屏包（首屏 entry 409.3KB，不含第八章代码；独立异步 chunk `chapter8` ~22KB）。`CH08_*` 旗标与文档同名；旧档 `entered && !fell` 自动补 `fell=true`；`CH08_wanning_memory`/`rescued` 锁死为 false；台词走 `playLines` + 战斗非阻塞字幕；支持读档/中途退出后按已达阶段检查点续打。
- [x] 最小挂点（全部向后兼容）：
  - `src/scenes/game/skills/index.js`：包装 `tryLightAttack/trySkill/tryWhirl/tryWulai` 加 `setAttackRestraint` 钩子（`combatMoves.js` 判定表未改），未挂钩子时行为完全不变；拦截返回 false，不扣蓝、不进 CD。
  - `chapter1.js`：仅 import `ch8Bridge` 空壳桥；`CHAPTER_SAVE_KEYS` 加 `'CH05_pact'`、`snapshotChapter`/`applyChapter`/`resetChapter` 接入 ch8 快照与恢复、`MAPS_DRILL` 加 `'ch8-bloodsea'`、`spots()`/`interact()` 按 `getMapId()==='ch8-bloodsea'` 转发（不动第 1–7 程既有分支与第六章段）。
  - `GameHud.jsx`：挂 `<BloodseaHud />`（只 import `ch8Bridge` 读快照）。
  - `registry.js`、`links.js`（`leave: []` + `land` top/south/ledge）、`chapterPlates.js`（ch8 maps 填 `ch8-bloodsea`）追加第八章。
- [x] 测试：`__tests__/ch8-bloodsea.test.js` 24 条全过；`maps-contract.test.js` 已同步列表。相关回归（第八章+地图契约+存档+剧情）68/68 通过。
- [x] 生产构建与分包：全项目 Rollup/Vite 构建通过、`Circular warnings: 0`、第八章全部代码拆进异步 chunk。
- [ ] 全项目正式 `yarn build` 与全量 `vitest` 当前受阻于**并行任务的未提交改动**（非本章文件，未代为修改）：
  - `src/scenes/game/maps/ch6-outer/layout.js:5` 重复 import `localOBB`（磁盘文件原样会导致 `yarn build` 报错）；
  - `public/models/hero/xiaowu-rig.glb` 与 `tools/cast/rig-xiaowu.mjs` 被并行改动，`xiaowuRig.test.js` 跑步脚部/膝部误差超标、并出现临时调试测试 `tmp-run-probe.test.js`。
  - 内存中仅去掉上述一个重复 token 后全项目正式 `yarn build` 已验证 0 循环分包通过；第八章自身独立生产构建亦通过。
- [ ] 按 `prop-model.mdc`：建模/出模完成后**先通知用户进游戏测**（提供 `?drill=1&map=ch8-bloodsea` 直达链接与看点），未经用户明确要求不自行开浏览器进游戏验收。
