# 第六程地图重制/优化计划（对齐第七程建模水准，不加音效）

- [x] 读取第七章地图的建模、合批、铺装、地形、模型表与测试方式
- [x] 建立第六章通用模型表 `ch6Assets.js`、InstancedPack 目录参数与精细几何库 `ch6Detail.js`
- [x] 重做 `ch6-cloudroad`：山体路肩（不再细飘带）、层层石阶与勒墙、断碑山坳、塌方路障、山门外白石山门/镇山碑/道童影与门外谢孤鸿、丰富山石松雾
- [x] 重做 `ch6-outer`：平整台基与连续围墙、前院/侧院环路、精细祭器库内部旧物与年份牌、观星台高台星盘浑仪古碑、东侧旧木门灯龛、清和与奉茶道具、古树苔石水沟
- [x] 重做 `ch6-inner`：密集刻字戒律廊（合并网格）、旧纸槽与密信暗格、竹帘炭炉茶寮与陆沉、中庭石台八卦阵纹与旧灾三处证据意象、封门旧殿与庭院环路
- [x] 重做 `ch6-well`：砌筑青苔古井与清水、井沿石灯、玄一扫叶、院墙角落与老松、侧墙渗细流、井壁三句刻字单向石阶与滑石玉片门、下井纯黑场进第七章
- [x] 更新与补充第六章测试（可走性、碰撞盒与模型尺寸一致、路障可推挡、主环路不堵、GLB 文件与 CREDITS）
- [x] 全量 vitest / build 通过，浏览器逐图看出生点与关键景点、检查控制台与性能 draw calls

## Review（第六章）
- 四图 draw calls 47–100（同基准 `ch7-street` 为 163），tris 约 80–147 万；无头 SwiftShader 实机截图零控制台报错。
- 全程无音频（`<audio>` 数量为 0）；四图竹子统一改用村外精细竹 `BlenderBamboo`。
- 六段双向门（长路↔外院↔内院↔古井）均用真按 W 走通、落点与 `land` 误差 0 且无来回弹跳；井壁嵌玉开门、三句石阶刻字、黑雾 + `'night'` 黑场进 `ch7-stair`（0, 38）真按键流程已实测通过。
- 顺手修了 `warmupShaders.js` 在 `compileAsync` 轮询期间切图释放材质导致的 `currentProgram.isReady` 未捕获异常（延后 dispose 到编译结束）。
- 全量 `vitest run` 与 `npm run build` 通过；`Player.jsx` 临时验收钩子已全部移除；改动未提交。
- 追加调整（按用户反馈）：
  - 古井与内院中轴错开：内院正北月洞封成带窗棂的青砖盲月花窗墙（可见实体+匹配碰撞），改从内院东侧月洞门 `MOON_EAST(42, -18)` 进入古井院东侧月洞门 `(22, 16)`；古井旧正南入口封成连续实墙。双向 `place: 'east'` 真按 W 走通、落点与 `land.east` 完全一致；下井去来城仍为黑雾+黑场单向转场。
  - 出口远景（`kit/Ch6Vistas.jsx`，纯展示不进碰撞、不压触发盒）：长路南望云海夜市暖灯屋檐、北望天都观殿院重檐剪影；外院南门外下山松林石道、北门外内院屋檐；内院南门外外院屋顶、东门外偏院曲折小径亭墙；古井东门外回内院甬道与殿阁。全程无音效。
- 追加修复（夜市回不到天都峰 + 瀑布）：
  - `ch5-market-b` 北口石阶原先是纯装饰未挂 `MapGate` 且 `interact`/`spots` 未接 `toCloudroad`；现已挂上 `marker={false}` 的 `MapGate`（触发盒对齐 4.3m 宽石阶入口）、补 `interact` 分支与石阶「上云海长路（天都峰）」提示，并在 `GameScene` `subscribeMap` 补 `noteLoadedPlace(id)` 同步 `chapter.where`。真按 W 走上长路落 `(0, 99)`，按空格也能上；从长路走回夜市落 `(0, -102)`。
  - 新建 `kit/Ch6Waterfalls.jsx`（自建花岗岩多面山岩 + 三层流动青白水帘 shader + 崖脚翻涌水雾，每图 3 draw call、无碰撞、全在可走路廊之外）：替换古井原大白柱瀑布，并在长路、外院、内院、古井四周山上安排群峰飞瀑。
- 跨章节出入口全面排查与收口（应用户要求）：
  - 写了多车道法线越门模拟 + 全图 BFS 泛洪可达 + `pickHotspot` 真实提示挑选审计（26 图），把问题定位后逐一收口：
    - 夜市→长路石阶：两侧加可见收口石栏 + 旧扶手墩补碰撞（OBB 同源），栏杆伸入路缘外不可绕，`halfW 2.3 / halfD 1.7`。
    - 长路→夜市南端：`kind: 'stele'` 固定窄盒改为 `gate`（`halfW 3.6 / halfD 1.4`），两侧摆 `stoneFence` 石栏收口并配 OBB。
    - 两座四柱三间白石山门（长路北、外院南）：`halfW` 由 `2.15` 扩到 `5.1`（中门+两侧柱间门洞全触发）；长路北翼墙外沿 `z=-91` 接两段 `dobeiWall` 白墙到路缘外，封住绕外圈缺口。
    - 第七章两处直通门：`ch7-stair` 北拱门 `halfW 2.9 / halfD 1.4`、`ch7-street` 北门 `halfW 2.3 / halfD 1.2`（原先默认 `0.72` 偏侧穿门不触发）。
    - `MapGate.jsx` 导出纯函数 `gateInside` 并让 `sign/stele` 也支持可选 `halfW/halfD`（缺省默认值不变，向后兼容）；ch8 门为剧情封印门未改其封印规则。
  - 新增 `__tests__/exit-gates-audit.test.js`（4 条跨章节锁：落点安全、多车道全触发、零绕过、参数兼容）。全量 `vitest run` 35 文件 376 条全过，`npm run build` 通过；浏览器真按 W 6 组跨章穿门全过、零报错、无音频。

# 第五章深化与市井扩容（当前进行）

- [x] 清理第五章细纲与游戏内残余「失向/归途方向」旧口径
- [x] 扩充 CH05 旗标注册（自动入 FLAG_KEYS 与自动存档）
- [x] 新增 13 位有专属剧情的外乡 NPC 站位（已过碰撞/门洞/落点验证）与立牌布局（不撞不见村残魂立绘）
- [x] 常态夜市怪物隐藏蛰伏（保留 spawns 数量满足 monsterRig），异动/空影战时才显形
- [x] 编写 ch5.json 完整剧本（主线全流程、赎岁契 A/B、半魂问价、两条支线双分支、13 位新 NPC、同伴话题、环境旁白）并过 checkScript
- [x] 编写 ch5Events.js 状态驱动机制（护岁异动真打小妖、空影战锁链锁血/反噬/失败无惩罚重试、状态驱动自动剧情触发）
- [x] Ch5EventStage / Ch5EventHud / Hotspots / GameHud 挂载与 chapter1 spots/interact/Scene 门控接线（chapter.where 踩门同步）
- [x] 编写第五章生图需求交付文档（我不生图，交用户生图后切换专属立牌头像；可选 CG 清单）
- [x] 新增 ch5StoryDeep.test.js 覆盖全流程/双分支/支线/机制战/碰撞锚点；全量 vitest 与 build 验证


- Review（第五章深化）：ch5.json 803 句通过 checkScript；新增 13 位外乡市井 NPC（立牌名牌+专属故事链）与同伴谈心菜单；护岁异动（5 妖持久驱散+散岁抢回）与贪寿客空影战（3 锁链 hpLock 锁血+本体市规反噬+失败无惩罚重试）由 ch5Events 状态驱动；修正旧 Ch5Cast 重复立牌与三图 spots 只有门牌的空洞根因；立牌按 url 合批后 draw calls 90–130、浏览器实测零 404、点气泡与选项分支实测通过。生图严格交由用户（见 `docs/story/《武来·请山》第五章·云海夜市.md`（见第五章末「资料归拢与实装补充」节））。

- [x] 第五章台词去 AI 味人话化重写（ch5.json 全链文本精修 + 道人赠丹过场口语化 + 合并并行七日封关/定局仙印规则）
- [x] 接入用户做好的 14 套专属立绘与头像（13 新 NPC + 道人），PIL 实测 alpha 参数入 CH5_CUSTOM_STAND_META，SPEAKERS 头像全切专属；道人过场临时立牌随对话开闭；阿葵与温伯站位避柱微调；浏览器逐张验收通过


---

# 游戏架构优化四批（2026-12-30 架构专项，用户批准分批执行）

> 红线：不 commit / 不 git add / 不动 package-lock.json 与 5179 服务；保留开局测试魔剑 ZangmenBagDrop 与对应测试；不破坏静态 >3 菜单=20、「德玛西亚」台词、30 张地图契约；严防玩到一半黑屏/卡死/报错。每批验收三件套：AST/esbuild 语法与未定义变量扫描 + 全量 vitest + 生产 build，最后做生产包 vite preview 30 图实机加载挂载与交互冒烟。

- [x] 批次 1：`chapter1.js` 支线按域 AST 纯搬迁抽取到 `story/quests/*.js`（ctx 惰性依赖注入 + `chapter1` 同名转发门面，零对外签名变化）
- [x] 批次 2：解开唯一静态 import 循环环 `gameSession.js ↔ castStage.js ↔ chapter1.js`，加全库纯静态 import 0 环 DAG 契约测试永久锁死
- [x] 批次 3：第 8~10 章内联剧本统一静态契约预检测试（choices ≤3、speaker 白名单、去开发腔）；`chapter.qflags` 自动持久化兜底；审慎清理零引用孤儿节点/死默认串（不碰测试锁与 20 大菜单）
- [x] 批次 4：将非 R3F 内部、可用真实函数验证的「搜源码字符串」测试改为行为测试（R3F 组件内部源码检查与开局魔剑测试锁保留）
- [x] 终验：全量 vitest + build + esbuild 全量语法 + 未定义标识符扫描 + 生产包 `vite preview`（隔离端口）30 张地图逐张真实 WebGL 挂载与跨图/菜单/存读档交互冒烟（pageerror=0、HTTP≥400=0、无黑屏）


# 平台兼容与默认事件治理专项（2026-12-30 用户追加）

- [x] 审计普通桌面浏览器/手机浏览器/微信内置默认行为缺口与浏览器兼容 API 裸用点
- [x] 建统一 utils 模块 `src/lib/platformUtils.js`：平台识别 + 默认事件/CSS 集中治理（输入白名单与滚动保护）+ 双通道音频解锁 + 安全存储与原生存储适配器 + 生命周期桥 + `window.WulaiPlatform`（含硬件返回键闭环）
- [x] 接入 `main.jsx`/`index.html`（内联 favicon 消 404 + iOS 全屏 meta）/ `useMobileInputGuard` 输入白名单与根节点 `touch-action` 修正 / `vite.config.js` 预留 `VITE_BASE` 开关（默认不变）
- [x] 借鉴 GitHub 案例补齐 `WeixinJSBridge` 双通道、MIUI 多指非 passive、`safeStorage` 防 SecurityError 与存储/生命周期适配器，补 `platformUtils.test.js`（8 用例）
- [x] 全量 vitest（116 文件/941 项全过）+ build + 桌面 Chrome 与 iOS/Android 微信模拟生产包实机验证（0 pageerror / 0 console error、右键框选已禁、滚轮可滚、返回键开关菜单实测通过）


# 首屏加载与 SU7 加载提速专项（2026-12-30）

- [x] 4x CPU + 10Mbps 4G 节流 + CPU Profiler 定位首屏与 SU7 慢根因（血门顶层 BFS 3.6s 炸弹、主角 11.48MB 无局部 Suspense + WulaiUlt 法相虚影同资源挂起、React 未提交重试重算 24 万顶点地形、SU7 被遮罩 phase 扣到怪物洪流、门模型顶层无差别 preload）
- [x] bloodGates 静态坐标离线烘焙 + 离线重算/校验脚本 `tools/maze/regen-blood-gates.mjs`（模块加载 1034ms → 0.56ms）
- [x] 主角模型位级无损 Meshopt 压缩 11.48MB → 5.85MB（`tools/cast/compress-hero-meshopt.mjs`），三处加载器共用 `HERO_RIG_MODEL` 并配齐 MeshoptDecoder，保留原文件与 `?heroGlb=orig` 回退；动作 clip 改为按需懒绑定
- [x] `Player`/`WulaiUlt`/`GameScene` 细粒度局部 `<Suspense>`；黄山 Ground/FarMountains 模块级几何缓存；SU7 挂载即预取；去掉 MapGate/Chest 顶层 preload；`runWhenIdle` iOS 兜底让帧；首页 `<picture>` 单图下载与弱网预取守卫
- [x] 契约测试 `heroMeshoptAndLoading.test.js`（1284 accessor + 贴图逐字节无损断言）+ 更新体积锁测试；`npm run build` 通过；A/B 实测与截图复核零失真
- [ ] 待并行会话收尾其正在调试的迷宫卷轴改动后，重跑全量 `vitest run` 确认 `zz-e2e-mainline-audit.test.js` 恢复（当前唯一失败项来自并行会话 16:53 对 `chapter1.js` 的迷宫卷轴改动，非本专项引入）


# 移动端 8 技能键改版 + 四项续做性能优化（2026-12-30 用户拍板）

- [x] 移动端 8 技能按键全部同屏常驻保留（去掉分页切换钮），未习得显示暗色「未」占位不隐藏，点击只提示不放招；学会自动在默认槽点亮；系统菜单「技能」页 `MobileSlotPicker` 支持指定到 1～8 任意槽（互换 + 恢复默认摆放 + 格内显示当前技能名）并同步清理旧分页文案
- [x] 8 键双平行弧贴近普攻（内圈 1–4 实测离普攻圆边仅 7.8px）+ `clip-path: circle(50%)` 圆形触控命中区（真机 117 点采样 0 串键）；新增 `mobileEightSkillSlots.test.js` 并更新 `innerBuffsAndDock`/`interactJumpDodgeBackstep`/`uiControls` 旧锁
- [x] 怪物 GLB 位级无损压缩（20 个文件缩小 ≥15% 原子替换，无损 WebP 贴图像素级核验，总库 20.69MB→14.45MB 省 6.24MB），`monsterRig`/`monsterGlb` 挂 `MeshoptDecoder` 并刷新 `?v=meshopt1-` 缓存号，补 `monsterMeshoptLossless.test.js` 与浏览器逐浮点比对；`wyrm` 贴图有损可选优化留待用户拍板
- [x] 共享 `buildGridGround` 模块级几何缓存（覆盖约 24 张图）+ `Ch10World` `TexturedGround` 缓存，补 `terrainGeometryCache.test.js`
- [x] `chapter1` 真实大头台词 JSON 拆分为纯数据 `storyLines` 块（`chapter1` 代码块 1079.5KB→490.3KB，`storyLines` 589KB 并行下载且独立缓存，热更不重下台词）
- [x] 首页与 Three 解耦：`ModeCanvas` 拆懒加载 `src/ModeCanvas.jsx` + `onlyExplicitManualChunks: true`，首屏入口静态 JS 闭包 1.17MB→179KB，首页 4G 按钮前 JS 下载 373KB→61KB；全量 vitest 124 文件 / 974 项全过（exit=0）、`npm run build` 通过


# 剧情对话全文硬伤与 AI 味专项精修（2026-12-30 用户追问）

- [x] 机械全审：checkScript 0 错、2953 JSON 句 speaker/when 白名单/FLAG_KEYS 登记/relic 引用全合规、无占位符/叠标点/meta 泄漏；新增永久锁 `storyDialogueQualityLocks.test.js`（正式入口秘方解锁绑定实测 + 经典断线契约）
- [x] 4 路只读子代理精读十章+世界 NPC+支线/卷轴/炼丹/四结局全文，汇总核实后精修约 130+ 处对话文本、分支条件与交互路由
- [x] 关键实机修复：`chapter1` 补 `bindAlchemyUnlock` 正式绑定；`ch4` 去掉吞主线问答的错误 `when`；`lampMender`/`ch5-scribe-pact-tail` 补一次性标记防无限重播特差分；结局四虚构前史记忆回扣改写为真实 `inn-open`/`song-cloth`/`ch7-arg-11` 口径；夜坐横幅与错景词改准到 `ch9-pine` 老松石坪；结局二 `e2_2b` 立牌回图；石函批注与徽章对齐真实发奖与解锁机制
- [x] 同步更新 5 处锁住旧 Bug 原句的过时测试单条期望；全量 vitest 127 文件 / 980 项全过（exit=0）+ 新增 3 项质量锁后通过，`npm run build` 通过
- [ ] 待用户拍板项：① 5 组跨图同名分身 NPC 拆独立身份（需增角色数破 17/69 硬锁）；② `ch7OldGate` 门隙警告顺序重排（需同步调 `zzfixJsonCh7` 与软锁自愈测试）；③ `wyrm.glb` 贴图质量 95 有损 WebP 再压至 ~2.8MB（可选）；④ 开局测试魔剑移除（等用户最后发话）

# 分身 NPC 拆分与七城门职责归位（用户拍板，2026-12-30）

- [x] 5 组跨图同名分身（岁街→灯街）拆独立身份：沿用点位级 speakerId/speakerName/metFlag/firstStart/repeatStart 覆盖机制，WORLD_NPC_CHARACTERS 仍为 17、WORLD_EXTRA_NPCS 仍为 69；灯街新增「跑堂阿泉、卖布老宋、灯街汤饼嫂、挎篮嫂子、提灯阿豆」5 套独立树（各 12 节点，含 CH05_market_closed 差分对，无 gift 选项避开共享 wnGift_asset 契约，again-0 不带 -act 保 acts=51）
- [x] 顺带修复全部 69 个世界 NPC 旗标持久化漏洞：WORLD_NPC_FLAG_KEYS 入 CHAPTER_SAVE_KEYS；applyChapter 缺字段回落 false 防跨档残留；resetChapter 清零防新开局串档
- [x] 第七章 ch7OldGate（「旧城门与门隙」查看热点）职责归位：未相认播 3 句新短剧 ch7-gate-inspect（不消耗 ch7GateWarned、无晚姝提前亲近话）；相认后播完整 ch7-gate-warning（门隙/阴祟/韩戍军令背景不再被正常玩家漏掉）且不直接强拉进 Boss；ch7HoldDone/ch7HanshuDefeated 自愈保留；开打统一走 ch7RiftSurge
- [x] 记事本同步修正 ch7 开打指引与 ch9 天亮按钮名（对齐「天亮了，前往门隙前」）；story-softlock-guards 异步切图轮询预算 200ms→1.5s 去抖
- [x] 永久契约测试 storyDialogueQualityLocks.test.js 新增 3 项（跨图分身独立/封市分支、wnMet_/wnGift_ 存读档与跨档清零、ch7RiftSurge 直接开打契约）；全量 vitest 130 文件 / 993 项全过（exit=0，零排除），npm run build 通过

# 正式发版准备（2026-12-30 用户拍板：等另一个 agent 结束后 commit/tag + 构建发一版）

- [x] 正式版删掉开局免费送「血狱·葬门」：移除 GameScene.jsx `ZangmenBagDrop`（用户 12-30 19:15 明确拍板删除，覆盖此前「保留到发话」约定）；`zangmen-weapon.test.js` 改为「正式版禁止开局赠送、正常剑冢 grantWeapon 契约」；相关 5 测试文件 58 项全过。正常获取途径为第 8 章残碑迷宫 `mazeZangmenTomb` 15 句认主剧情后 `grantWeapon('zangmen')` 并装备
- [ ] **等另一个 agent 彻底结束**（19:15–19:17 仍在活跃写 `relics.js`、`starPlateScene.js`、`star-plate-meteor-learn.test.js` 等星盘/陨石习得相关文件）——在它结束前绝不 commit、不 tag、不打正式发布 commit
- [ ] 发版执行顺序（用户确认范围后）：① 核对近 5 分钟无并行写入且无 vitest/build 在跑 → ② 全量 `npx vitest run` 0 失败（nvm use 22）→ ③ 按用户圈定范围 `git add`（注意必须用含未跟踪文件的 add，不能只 `git commit -am`，否则漏 `xiaowu-rig.meshopt.glb` 5.85MB、85+ 立绘资源、89+ src 新模块导致克隆构建即坏）→ ④ `git commit` + `git tag` → ⑤ 提交后再次 `npm run build` 产出最新 `dist/` 并做静态冒烟 → ⑥ 汇报 commit hash、tag 名、dist 大小与验收结果

---

# 武来 Android 离线 APK 打包计划（Capacitor 6 + 全十章精简资源 + GitHub Actions）

- [ ] 安装 @capacitor/core、@capacitor/cli、@capacitor/android（v6，JDK17 / compileSdk34 兼容）
- [ ] 写离线资源精简收集脚本（只带实际用到的模型压缩版/WebP立牌/缩略图/道具图/压缩CG，剔除未用模型候选副本、-stand.png 原图、外部网络依赖），生成 `dist-apk/`
- [ ] 配置 `capacitor.config.json`（appId、appName「武来」、webDir `dist-apk`）并 `cap add android` 生成原生工程，配置横屏与 configChanges 防旋转重载
- [ ] 在忽略规则中加入 `dist-apk` 与 `android/app/src/main/assets/public`（不把离线大包二进制重复提交进 git）
- [ ] 本地启动静态服务器加载 `dist-apk` 遍历全部 31 张地图验证：0 外部网络请求、0 资源 404、首屏与立牌/模型正常显示
- [ ] 本地使用 JDK17 + ~/Library/Android/sdk 执行 `./gradlew assembleDebug` 编译出可直接安装的 APK 并验证 APK 体积与内容
- [ ] 新增 `.github/workflows/build-android-apk.yml`（workflow_dispatch + tag `apk-*` 触发，云端编译并用 GitHub Releases 发布 APK）

---

# 移动端/APK 七项问题修复计划（2026-12-31）
- [x] 1. 自制矢量「武」字武侠风 App 图标（PIL/SVG 程序化绘制，不调生图 API），替换安卓各密度 ic_launcher / round / foreground 与启动背景
- [x] 2. 新增「流畅 / 高清」画质切换：原生离线 APK 默认高清（dpr 提高、阴影 1024、贴图上限 2048），可一键切回流畅；系统菜单提供切换入口
- [x] 3. 修复章节进图封面一闪而过（PLATE_MIN_MS 400→1800ms，局中点跳过仍可秒关），确认章节图正常展示不被误删
- [x] 4. 不见村拆完石碑回村仙使剧情：镜头与主角朝向面向仙使/谢方向；核实并汇报当前剧情（僵持去青山台 vs 打完 NPC 消失）状态
- [x] 5. 修复移动端新摇杆开车轻滑即漂移：漂移仅在按住漂移键时触发
- [x] 6. 系统菜单加「召唤车辆」按钮（有 SU7 时显示，跨地图可在允许路段召唤到身边再上车，不可用车区域明确提示）
- [x] 7. 不见村出来的操作介绍弹窗加 3 秒倒计时关闭（倒计时内点按钮/遮罩/Esc 均不可关）
- [ ] 全量测试与 build、重新生成离线 APK 到桌面、提交 push 并触发云端 Releases APK 打包
