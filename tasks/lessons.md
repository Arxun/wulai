# Lessons（纠错与防再犯记录）

## 2026-12-28 正典基线与游戏实装并行时的判断纪律

- **错误模式：** 用户已明确采用游戏实装的新设定（第四程半魂入山作押、外堂道人御剑暗护赠固魂丹）时，助手仍拿尚未同步的旧批准知识 `v2` 条文反问用户“选 A 还是回基线 B”，给用户造成“是不是还要推翻现在剧情”的困扰；同时把“晚姝过去已失联十天”与“今日新下的七日封关期限”误判成时间冲突。
- **防再犯规则：**
  1. 核对剧情正典时先看**最新用户决策、现行实装代码与当前剧本**，`files/knowledge/versions/v2` 若落后于实装，只标“待同步/待晋升”，不得反过来要求用户废弃现行玩法去迁就旧版本。
  2. 区分**过去累计时长**（已发生十天）与**未来期限窗口**（今日起七日）：两条时间轴可以同时成立。先用章节时间线核算（如夜市后次日清晨进天都观，七日只过了约一天），再判断是否冲突。
  3. 区分**剧情叙事期限**（给玩家紧迫感与世界观压力）与**游戏机制硬超时**（倒计时归零卡关/失败）；不要把叙事上的七日封关自动等同于必须做实时/天数 Game Over。

## 2026-12-28 交互选项多选参数与跨文件批量改 import 的验证盲区

- **错误模式：** ① 提问用 `question` 工具时文案写「可多选」却漏传 JSON 字段 `multiple: true`，导致用户只能单选①，随后要求四批重跑返工；② 批量性能改造里用 Python 字符串拼接 import 列表，原列表末尾已带逗号时拼出 `vehicle,, isSu7PlacementMounted`；另处加 `useEffect` cleanup 却漏往 react import 里加 `useEffect`。这两处问题没有全部被 `vitest`（node 环境不挂载多数 R3F 场景组件，部分测试只 readFileSync 源码）和 `esbuild.transform`（只查单文件语法、不查未声明变量）抓到，最终由用户的 dev server overlay 和浏览器冒烟报错暴露。
- **防再犯规则：**
  1. 提供多选给用户时**必须显式写 `"multiple": true`**，并在选项中附「全部执行」一键项降低误选成本。
  2. 修改 JS/JSX import 优先用精确完整块替换或 AST 工具，禁止裸字符串尾接名称；追加 React hook（`useEffect`/`useLayoutEffect`/`useMemo` 等）时同步改同一文件的 `from 'react'` 导入。
  3. 改完批量代码后的验收三件套缺一不可：`esbuild.transform` 全文件语法解析 → 「代码里用到的 hook 是否都在 react import 中」静态扫描 → 独立端口真实浏览器挂载冒烟（收集 `pageerror` 并断言为 0，验关键交互行为），不能只靠 vitest 通过就交付。

## 2026-12-30 数组/导入拼接手滑产生崩溃、AST 工具与懒加载副作用雷（架构专项实测）

- **错误模式与抓出的真雷：**
  1. 并行会话往 `import { ... }` 列表里用拼接塞名字写出 `METEOR_IRON_COST,, isAlchemyUnlocked`，往 `RECIPES` 数组元素间留出一行孤立 `,`——后者在 JS 里形成**稀疏数组 hole（遍历产出 undefined 元素）**，`Object.fromEntries(RECIPES.map(r => r.id))` 或 `canCraft` 读 `recipe.take` 会直接抛 TypeError，**玩家一打开背包材料页就会报错白屏**（语法本身合法，esbuild transform 能过！）。
  2. 模块顶层裸执行破坏性重置（`gameSession.js` 底部的 `resetGameSession()` 调 `resetStory/resetCombat`）与「`gameSession` 反向 import `chapter1`」组合：正常入口靠 import 顺序掩盖，一旦切断正向边让某个动态分包/测试在**运行中途首次 import `gameSession`**，就会当场把进行中的剧情/战斗状态全部清空（玩到一半状态被重置/黑屏的隐患）。
  3. 写 AST 扫描辅助脚本时省略花括号：`else if (A) for (...) if (B) f(); else if (C)` 触发 JS **悬垂 else**（else 绑到内层 if），导致顶层函数收集 `fns.size = 0`；往源码插 import 时按「最后一个以 import 开头的行」插入，结果插进了多行 `import { ... }` 中间导致语法坏。
  4. 用**共用立绘 ID（`assetId`）**而不是**专属点位 ID（`spotId`）**做剧情路由特判（如把 `tghostTeaElder` 立绘共享的长路茶贩、外院茶叟、井道巡符老道全部当成「茶寮老道人」教秘方），误伤同立绘路人。
- **防再犯规则：**
  1. 数组/对象/import 拼接一律在 AST 节点上改或用完整语句块替换；新增「数组每项非空非 hole 且 id 唯一」防稀疏测试锁（`zzfixTexts.test.js` 已加）。遇到 `Iterator value undefined` 或遍历炸 `undefined` 优先查数组孤立逗号。
  2. 状态/session store 模块禁止在顶层裸调用 `resetGameSession/resetStory/resetCombat` 等破坏性重置（会话重置由 `App.jsx` 退出模式时显式调用）；抽 `chapter1` 域逻辑用**惰性单例工厂 + deps 运行时透传**（绝不在新模块反向 `import chapter1`、绝不在模块顶层立即读取 `const` 注入），并跑 `moduleDependencyDag.test.js` 锁死全库纯静态 import **SCC=0**。
  3. 所有 `if/else if` 与 `for/if` 嵌套一律写 `{}`；插入 import 只用「放在第 1 行（所有 import 之前）」或完整 `ImportDeclaration.end` 定位。
  4. 基于角色立绘的特判交互必须限定 `spotId` 或「`mapId + spotId`」，禁止按 `assetId` 一刀切误伤共用立绘的路人。

## 2026-12-30 网页游戏性能优化测量与池化防坑实录

- **测量先行与模拟弱机**：开发机上技能/切图帧耗时常看不出瓶颈，必须用 Playwright CDP `Emulation.setCPUThrottlingRate({ rate: 4 })` 模拟中端手机 CPU 测 15 秒连续释放与切图长任务（`PerformanceObserver` `longtask` 原生记录 >50ms 主线程阻塞，比受 vsync 钳制的 RAF 间隔更准）。模拟按键进图测试**切勿盲按 Escape**（会把系统菜单按开进入「战斗已暂停」导致全程在菜单里空测）；清剧情优先鼠标点击对话框（`KeyF` 会被热点交互优先级或防连点 inputGuard 拦截）。
- **SDF AABB 剪枝数学严格性**：折线 `routeSdf` 首尾「平端面切平」分支公式是切线旋转坐标系的 `Math.max(e, lat - w)`（L∞ 范数，最小可只有欧氏距离 `1/√2`），不能用 `boxDist > best + halfW` 剪枝（实测远端外点差出 0.09~0.42m）！只有中间圆角段（严格 `d = L2 - w`）才可用该下界跳过，首尾两段保留精算；多边形 `polySdf` 距离是非负欧氏距离可用 `best>=0 && boxDistSq > best²` 剪枝（inside 射线奇偶判定所有边照常算）。改完必须跑 5 万~50 万随机点 `===` 严格全等断言（`perfOptimizations.test.js` 已锁）。
- **Eteru 特效池化三铁律**：① `eteruSkillRuntime` 保持纯 JS 不 import three，池数据与渲染预热分离（R3F 预热组件 `EteruPoolWarmup` 复用 `warmupSkillFxShaders`）；② 池内待机实例 `visible=false` 不进活跃 `visualList`，与 React `<primitive>` 生命周期解耦（归池先置 `run.items = []` 触发卸载再复用）；③ 池化后必须实机验证**第二次从池取出释放时 `fx.group.parent !== null` 且引用 `===` 确实复用**，且 `clearAllEteruRuntime` / `clearInnerBuffVisuals` 必须连空闲池一起 `dispose` 防显存跨场景驻留。
- **React/HUD 性能优化不动 SSR 断言**：对 20Hz/80ms `setInterval` 的 `setV/setSnap` 用「字段浅比较/量化一致则返回 `prev`」去重、组件默认导出包 `memo`，对 SSR 测试（`renderToString` 只跑首帧）完全无影响。

## 2026-12-30 网页/微信默认事件治理与 APK/EXE 预留（GitHub 案例借鉴）

- **来源借鉴**：MDN `touch-action` 规范与 Poki HTML5 游戏门户指南（`touch-action` 在触摸开始时按「目标到最近滚动容器祖先链」取交集，`none` 放画布/摇杆而非整页根节点，否则菜单长列表滑不动；`overscroll-behavior: none` 管下拉刷新）；GameMaker GitHub #12977（小米 MIUI/HyperOS 默认 passive 手势判定 300ms 延迟，多指拦截必须显式 `{ passive: false }`，单指不拦列表滚动）；微信 H5 音频解锁实践（`WeixinJSBridgeReady` 必须先查 `window.WeixinJSBridge` 是否已注入防脚本晚加载漏事件，桥通道只静默 `resume()` WebAudio 不自动 `play` 发声扰民）；Capacitor 官方 Storage 指南（WebView `localStorage` 在系统低空间/iOS 回收下可能被清，重要存档预留原生 Preferences/Filesystem 适配器；WebView 必须开 `domStorageEnabled` 否则抛 `SecurityError`）。
- **防再犯细节**：① UA 判断 Mac 微信不能子串匹配 `mac os`（iPhone UA 含 `like Mac OS X`），先算 `os` 再判；② `addEventListener`/`removeEventListener` 传同一个 `{ capture: true }` 对象引用确保所有引擎 100% 解绑；③ 静态 import 零环原则下工具模块 `platformUtils.js` 不 import 任何业务模块（单向被入口/守卫引用）；④ 硬件返回键 `handleBackAction` 用 `.sysmenu__close.click()` 与 `button.av` 走 React 正规点击路径（手机模式忽略 Esc），绝不直接关闭窗口丢进度。

## 2026-12-30 首屏/SU7 加载瓶颈真凶与防再犯规则（CPU Profiler + 4xCPU/4G 节流实证）

- **入口顶层预计算地雷（本案最大主线程炸弹）**：`ch8-stele-maze/bloodGates.js` 曾在模块顶层跑 12 万格 `walkSdf` + 5 万候选点 BFS 枚举来算 2 道静态血门坐标（1x CPU 1034ms / 4x CPU 移动端 ~3.6s 单次长任务），被 `chapter1.js` 静态引用导致进任何图甚至首页闲时预拉都卡 3.6 秒，把地图/主角模型网络请求全堵到 5s 后。已把静态坐标离线烘焙成字面量（原算法迁至 `tools/maze/bloodGatesOffline.mjs` + `regen-blood-gates.mjs`，支持 `--check` 校验）。**防再犯规则：纯静态确定性的关卡点位/坐标结果一律离线预计算成字面量，严禁模块顶层做全图网格 BFS/SDF 批量扫描；`heroMeshoptAndLoading.test.js` 已加静态锁。**
- **隐性兄弟节点挂起整树（局部 Suspense 必须包全所有 `useGLTF` 实例）**：给 `Player.jsx` 的 `<RiggedXiaowu />` 包了局部 `<Suspense>` 后，`GameScene` 依然被挂起到主角模型下完，真凶是 `WulaiUlt.jsx` 里常驻预热用的 `<RiggedXiaowu ghost />` 在同一个 Promise 上挂起且无局部边界。React 18 中兄弟树只要还有一个无局部边界的 `useGLTF` 挂起，外层 `<Suspense>` 就不 commit，所有兄弟 `useEffect`（含触发下一张图的 `startInn`）一起被扣住。**改 Suspense 边界时必须 grep 同一模型/资源的所有渲染点。**
- **React 18 未提交渲染重试丢弃 `useMemo` 大几何**：当 `<GameScene>` 顶层 `<Suspense>` 下的子树挂起重试时，未提交的 `useMemo` 计算结果会被丢弃重算——黄山 24 万顶点 `<Ground>` + 远山因此被反复重算（Profiler 看到每 ~1.4s 一次 ~1s 长任务连算多遍）。修复：`GameScene` 内 `<Terrain>`/`<Scatter>`/`<Monsters>`/`<Hotspots>`/`<Player>` 各自包局部 `<Suspense>`，并对重型纯程序几何做模块级缓存（`dispose()` 只释放 GPU 监听，CPU 属性仍在可重传）。注意相邻 Python `str.replace` 锚点不可重叠，写完立刻 `esbuild.transformSync` 验语法 + `sed` 核对。
- **闲时预取与网络带宽错峰**：① `IdleDeferredLoad` 原先等 `gameLoadingStore.phase` 进入 `enter`/`hidden` 才 `start()`，导致 SU7 预取排在主角模型下载与遮罩关闭之后；现在挂载 effect 先立刻 `prefetchSu7()` 拉网络（Worker Draco 解码不占主线程），挂载档位仍走闲时。② `MapGate.jsx`/`Chest.jsx` 模块顶层 `useGLTF.preload` 会把当前图用不到的 5 个门模型（含 593KB 石门）和宝箱一起抢首屏带宽；组件本身已有局部 Suspense，删掉顶层无差别 preload 后按真实用到的门按需加载。③ 黄山图 `wyrm.glb`（8.5MB 未压缩）与怪模包会和 SU7 同时抢带宽，SU7 提前到 ~1.7s 拉完即可避开洪流。
- **位级无损模型压缩方案**：用项目已有的 `meshoptimizer`（`MeshoptEncoder.encodeGltfBuffer`，`INDICES` 模式压 32 位索引、`ATTRIBUTES` 模式不加 filter 压顶点属性与动画曲线）生成 `EXT_meshopt_compression` GLB。32 位索引不能用 `TRIANGLES` 模式（`meshopt_decodeIndexBuffer` 按 uint16 输出），必须 `INDICES`（`encodeIndexSequence`）。`drei` 的 `useGLTF(url, false)` 默认 `useMeshopt=true` 自动用 `three-stdlib` 的 `MeshoptDecoder`（WASM 内嵌，零外部请求）；裸 `new GLTFLoader()` 必须显式 `.setMeshoptDecoder(MeshoptDecoder)`。`tools/cast/compress-hero-meshopt.mjs` 写盘前逐字节验真，11.48MB → 5.85MB（-49%）零失真。

## 2026-12-30 移动端 8 技能键常驻贴近普攻 + 怪物无损压缩 + 地形缓存 + 首页剥离 Three

- **圆形触控钮贴紧排布不串键的标准做法**：圆形 `border-radius:50%` 只裁视觉不裁 DOM 点击框，排紧时外接正方形角会重叠误触邻钮；加上 `clip-path: circle(50%)`（CSS Masking 规范同时裁指针命中区）后点击区严格为圆（已用 Chromium `elementFromPoint` 实测与真机每钮 9 个圆内点验证）。多圈环绕几何要凑巧可用「反向三角不等式」保证跨圈不重叠：`R2 - R1 >= btnSize + minGap` 时内外圈任意两圆心距恒 ≥ `R2 - R1`，不受角度错位影响。
- **SSR 字符串断言小心 React 注释分隔符**：`renderToString` 会在相邻文本节点间插 `<!-- -->`（如 `<b>技能 <!-- -->1</b>`），断言按钮文字前用 `.replace(/<!--[\s\S]*?-->/g, '')` 去掉注释再比对。
- **manualChunks 默认会把 React/jsx-runtime 吸进第三方 vendor 包**：Rollup 4 默认 `onlyExplicitManualChunks: false`，`manualChunks` 指定 `r3f`/`drei` 时会把它们的依赖 `react`、`jsx-runtime` 一并塞进 `r3f`/`drei` chunk，结果即使源码 `App.jsx` 已删掉所有 `three` 引用，产物入口 `index` 仍因 import `jsx-runtime` 静态预载整个 `three`（1.15MB）。开启 `output.onlyExplicitManualChunks: true` 后 HTML 入口闭包降到 179KB（纯 React DOM），`three` 只在首页画完后由 `preloadGame` 闲时预取。验证首页是否干净要用产物 HTML `<script>/<link rel="modulepreload">` + 浏览器 `performance.getEntriesByType('resource')` 实测，不能只看源码 import。
- **拆包前先量产物真实字节大头**：`chapter1` chunk 1.08MB 里约 600KB 是 `script.js` 静态合并的 `lines/*.json` 台词，而不是 `chapter1.js` 函数代码（压缩后仅几十 KB），所以继续静态拆 `chapter1` 函数只减行数不减包。对**纯 JSON**（零 import 纯数据导出）用 `manualChunks` 拆 `storyLines` 数据块无 TDZ 风险（不要对相互引用的业务 JS 按目录硬拆 manualChunks），且代码热更不使玩家重下台词缓存；剧情 `script.js` 同步 `book` 契约不要改异步加载（几十个同步 `checkScript`/`playScript` 测试依赖完整 `book`）。
- **大 GLB 无损压缩瓶颈先拆 image vs geometry 字节**：`wyrm.glb` 8.33MB 内嵌 4 张 1024² 手绘 PNG 占 5.7MB（69%），几何动作只占 2.2MB，故纯无损 Meshopt+无损 WebP 极限约 6.6MB；不要擅自上 lossy WebP 压法线/ORM 贴图（PSNR 29~31dB 提示数据贴图），先把纯无损做透并给用户可选项。工具幂等：二次重跑时从 `git show HEAD:<path>` 读未压缩原版基准，保留 `POSITION` 的 `min/max` 而删除非 `POSITION` 的非必需 `min/max`。
- **共享纯函数几何构建器是模块缓存的最佳杠杆点**：`kit/GridGround.jsx` 的 `buildGridGround` 被 20+ 地图共用且调用方只读用于 `<mesh>`、从不原地改顶点，加一层 `WeakMap(heightAt)->WeakMap(paint)->Map(xs/zs数值签名)`（内层上限 8 防内联数组膨胀）即可一次覆盖绝大多数地图；Three `BufferGeometry.dispose()` 只发事件释放 GPU 缓冲不清 CPU 数组，缓存实例卸图后安全复用。

## 2026-12-30 十章剧情对话全文精审与硬伤精修（4 路只读子代理 + 机械交叉校验）

- **典型 AI 痕迹不在烂俗词，在补丁拼接缝**：全量 2953 句 JSON 台词里「命运的齿轮/闭环/逻辑自洽/任务提示」等模板词为 0，真正的 AI 感来自多轮补丁后的断片、复读、前后打架——`when` 错挂主线句导致问句被滤只剩答句、`fix2-*`/`__h2` 续接句推翻前句（旁白说没说下句又说了、前句没吃下句吐了）、`-alt` 时态句吞掉子菜单前提、结局后日谈为回扣而现编前作没有的对话与事件（如编第一章问收不收钱/分干粮肚子叫，而真实原句是晚宁主动喊借宿、`song-cloth` 晚宁给小武缠伤小武提干粮袋）。
- **测试里手动 `bind` 会掩盖正式入口漏绑**：`bindAlchemyUnlock` 在 `chapter1.js` 只 import 未调用，多个测试自己手动调用导致全绿而实机学完秘方不解锁。凡 `bindXxx` 注入 getter 的模块级依赖，必须在正式入口模块初始化绑定，并加「不手动 bind、直接 import 正式入口验证 flag 变化即生效」的永久测试（已落 `storyDialogueQualityLocks.test.js`）。
- **子代理改文建议仍需主代理二次核原文与测试锁**：① 子代理偶有人称/参数名笔误（如把 `song-cloth` 缠手人写反、`runAskQingwu` 第二参 `preLines` 误写成 `lead`）；② 多条旧测试锁着 Bug 原句（如三处锁 `小武在观里旧纸槽暗格里抽出来` 与第 6 章原文冲突、`ch7-climax`/`ch7-maps`/`zzfixJsonCh7`），改前先 grep 子串锁，`=== hasPage` 条件只改节点 `when` 不影响分支；③ 修差分链若怕断 `next` 拓扑，给原节点补 `when` 让 `collect` 自动跳过即可（`collect` 在链开播前判定 `when` 并沿 `next` 跳过），菜单按钮直接指向的节点若两条路径都被 `when` 滤空会出现「点了没反应」——所以菜单 `next` 直跳节点的 `when` 必须留兜底分支；④ 写 JSON 用 `json.load`/`json.dump(indent=2, ensure_ascii=False)+'\n'` 并校验 round-trip 与原文件逐字节一致（不手拼含引号中文句）。
- **世界 NPC 角色数/立牌数与零孤儿节点硬锁**：`zzfixWorldNpcs.test.js` 锁 `WORLD_NPC_CHARACTERS` 17 角色、`WORLD_EXTRA_NPCS` 69 立牌、所有节点静态可达、`again-0` 无冒号且 `kind=say/speaker 非 narr`；跨图同名分身 NPC 拆分属于改角色 roster 结构，留给用户拍板而非夹带在文案精修里。

## 2026-12-30 分身 NPC 拆分与 ch7OldGate 职责归位经验

- **同立绘分身拆分优先用点位级覆盖而非加角色数**：`WORLD_EXTRA_NPCS` 点位自带 `speakerId/speakerName/metFlag/firstStart/repeatStart` 覆盖（runtime `npc.xxx || ch.xxx` 回退），`WORLD_NPC_EXTRA_SPEAKERS` 负责注册名牌与头像。沿用这套机制可在 `角色数=17、立牌数=69` 硬锁不动的前提下拆独立人物。
- **新增世界 NPC 对话树的隐形计数锁**：`zzfixWorldNpcs.test.js` 锁 `endsWith('-again-0')` 总数（原 64，每加一棵 `-again-0` 复聊树需同步 +1）和 `endsWith('-again-0-act')` 总数（恒 51，新树不要建 `-act` 节点，`repeatStart` 直接指 `-again-0`）、`kind:'narr'&&speaker:'narr'` 菜单总数恒 56（新菜单必须 `kind:'say'` 且自带 `bye`）；新树菜单不带 `gift` 可避开 `world-extra-npcs.test.js` 对 `wnGift_${assetId}` 的硬检查。`again-0` 文本禁止含中文冒号「：」。
- **测试模拟连续事件切勿中途调 `resetStory()`**：`storyStore.resetStory()` 末尾会触发 `onReset?.()`（即 `chapter1.resetChapter()`），把 `chapter` 所有小旗标清空。测试模拟「先聊 A 再聊 B」跨图连续行为时只能调 `closeTalkForce()`，或调完 `resetStory()` 后重新布置旗标。
- **`applyChapter`/`snapshotChapter`/`resetChapter` 白名单三件套必须一起查**：只往 `FLAG_KEYS` 注册新旗标不够，不在 `CHAPTER_SAVE_KEYS` 就不会入档；`applyChapter` 对缺失键不重置会跨档残留；`resetChapter` 漏清会让新开局继承上一局 `wnMet_*` 状态。
- **把「查看热点」与「开打热点」职责分开能绕开 Boss 测试硬锁**：`startCh7Climax`/`ch7RiftSurge` 被多个测试锁死「立即引魂/立即开打」，往里塞前置剧情必炸；把 `ch7OldGate` 恢复为查看本职（保留 `ch7HoldDone`/`ch7HanshuDefeated` 自愈分支）就能既补上主线门隙警告又不碰 Boss 流程。
- **异步切图断言轮询预算别卡 200ms**：并发跑全量 vitest 时动态 import 大地图模块常超过 200ms，会把防死锁自愈测试打成间歇性失败；放宽轮询窗口到 1.5s 不改变「自动切图」断言本质。

## 2026-12-31 全台词去 AI 腔精修（655 句）护栏经验

- **锁词提取三来源缺一不可**：除测试里的 `toContain/toBe` 外，`.includes()/indexOf()` 子串断言和**后文/结局里用 `「…」` 原句引用的对白**（如第10章回引第7章「姐跟你认错」）都是硬锁——后者单靠跑测试甚至不一定能抓到，但玩家一读就穿帮。精修前自动提取锁词注入子代理，落盘前二次校验 old 里出现的锁词必须全保留。
- **人工终审重点抓三类子代理偏改**：① 删掉看似抒情实为关键规矩/线索的后半句（如「忌讳在雾里被叫名字」）；② 为压字数自行补设定（加原文没有的「不在观里当值」）；③ 改错情绪指向或歧义缩写（「不能跳着走」缩成「不能跳」歧义为蹦跳、「聚起一点光」写成「茫然散了」）。数字机检要过滤「一张→张/一点→有点」正常汉语量词省略避免误报噪音。
- **对比 git HEAD 的测试在模型正式入库后必改基线**：压缩模型一旦 commit 进 HEAD，`git show HEAD:...` 取到的已是压缩模型，`monsterMeshoptLossless` 这类测试金标准必须固定到压缩前基线提交；`ItemPreview3D` 改用 drei `useGLTF(path, false, true)` 后第 3 参自动挂 `MeshoptDecoder`，旧的裸 `new GLTFLoader().setMeshoptDecoder...` 字符串锁要同步改成结构契约断言。
