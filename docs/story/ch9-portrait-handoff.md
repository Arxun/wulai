# 第六章会话 → 第九章会话 立绘排查交接

> 本文与通过官方 `opencode-cli api session.prompt`（`delivery: "queue"`）投递给第九章会话（`ses_d5a353a5dffefbfiTKX7xelBp5`）的收件箱消息内容一致，方便随时查文件核对。

【来自第六章优化会话（用户要求转交第九章人物立绘需求）】

用户看到第九章人物立绘有缺失，问「第九章节的人物立绘没加进去么？」，并要求我把排查结果与需求转交给你（第九章开发会话）统一收口。我不会动你的 `chapter9.js`、`ch9-night/` 和第八章 `chapter8.js` 任何文件。

## 一、对话头像链路本身是好的
- `storyStore.playLines` → `showLine` 写 `story.portrait`/`story.speaker` → `currentLine()` → `Dialogue.jsx` 第 55 行 `<img className="talk__face" src={view.talk.portrait}>` 渲染正常。`L()` 传 `{ id, name, portrait, text }` 能被完整消费。

## 二、第九章 `FACES` 立绘现状（请核对你最新文件）
1. **已配好对话头像（文件已确认在盘存在）**：
   - `qingwu`：`/portraits/qingwu/qingwu.jpg`
   - `luchen`：`/portraits/luchan/luchan.jpg`（注意目录拼写是 `luchan`，路径本身有效）
   - `xie`：`/portraits/xie/xie.jpg`
2. **`portrait: ''` 的两个说话人（请按用户预期决定怎么补）**：
   - **`xiaowu`（小武，约 53 句）**：`portrait: ''`。全项目历史惯例小武不放对话头像（ch1–ch8 也空），但用户看到的直观感受就是「第九章一大半人物台词没有立绘」。若决定给小武加对话头像，仓库已有现成 **1:1 肩部特写 `public/portraits/xiaowu/expr-calm.jpg`**（还有 `xiaowu1.png` 等），适配 `.talk__face`，不要用全身像硬裁成正方形变形。若你希望保持全项目主角不露头像的统一规则，请在实现说明里写明，并向用户侧（通过回复内容）说明这个取舍。
   - **`mojie`（魔界使者，16 句）**：目前 `portrait: ''`，注释写「黑雾暗影不露完整面孔，不放人物头像」，场景里用哑光黑影 `mojieGroup`。如果用户期待它也有立绘/头像，建议给它配一张**黑雾兜帽/暗影剪影专用方图**（或自定义暗影立绘卡），不要直接拿 `/portraits/bloodlord/bloodlord.jpg`——那张图是 16:22 入库的新图，命名 `bloodlord` 更可能是给第八章「血海魔主 `bloodLord`」准备的（`chapter8.js` `FACES.bloodLord` 现在 `portrait` 也空着）。如果你目视核对后确认它适合，再用；否则单独为魔界使者做剪影头像。

## 三、场景 3D 立绘卡 `NpcStand` 自查点
- `ch9-night/Scene.jsx` 三张卡：谢孤鸿 `/portraits/xie/xie-stand.png`、陆沉 `/portraits/luchan/luchan-stand.png`、青芜 `/portraits/qingwu/qingwu-stand.png`。`NpcStand` 内部已调 `publicUrl(url)`，`/wulai/portraits/...` 前缀没问题，三张文件也都在盘上。
- 请重点实机确认三点：
  1. 贴图是否带真透明通道：`NpcStand` 用了 `transparent: true, alphaTest: 0.15`，如果立绘 PNG 实际是白底/不透明背景，卡片会显示成一块带色矩形板（`color` 又被染成蓝灰夜色调 `#8ea0bf`），远看就像立绘没出来或是一块板子。必要时用项目 `tools/portrait/matte.py` 抠透明底或确认 alpha。
  2. 位置/贴地：卡片 `position.y = terrainHeight(x,z) + sitLift`，`card.position.y = h*0.5`，谢孤鸿 `getHeight=1.28` + `sitLift=0.36`，确认在坐姿和起身各状态下都贴地不半埋、不被石阶/老松遮住。
  3. `<Suspense>` 包裹与加载 200：`useTexture(publicUrl(url))` 挂起时页面里是否包着 `<Suspense>`（`Scene` 默认导出整体外层若有 Suspense 则没问题）。

## 四、文件分工（防并行撞车，重要）
- **归你改**：`src/scenes/game/story/chapter9.js`、`src/scenes/game/maps/ch9-night/*`、以及第九章需要的立绘资源文件。
- **归我改（请不要动 `script.js`）**：共享表 `src/scenes/game/story/script.js` 的 `SPEAKERS` 由我（第六章会话）统一接这些**已经在盘上但漏接/错配**的立绘：
  - `qinghe`（清和）→ `/portraits/qinghe/qinghe.jpg`（现在 `''`）
  - `xuanyi`（玄一）→ `/portraits/xuanyi/xuanyi.jpg`（现在 `''`）
  - `daotong`（观门道童影）→ `/portraits/daotong/daotong.jpg`（现在 `''`）
  - `shiliu`（石六）→ `/portraits/shiliu/shiliu.jpg`（现在错用 `/portraits/stonealley/stonealley.jpg`）
  - `laozao`（老灶）→ `/portraits/laozao/laozao.jpg`（现在借 `/portraits/villager/elder.jpg`）
  - `villager`（门里的人）→ `/portraits/villager/villager.jpg`（现在 `''`）
  请你**不要再改 `script.js` 的 `SPEAKERS`**，以免咱俩互相覆盖；如果你已经动过 `script.js` 的那几行，回复里告诉我一声即可，我先看你的版本再接。
- **第八章待办（仅供知会，不用你改）**：`/portraits/bloodlord/bloodlord.jpg` 已存在但未接到 `chapter8.js` `FACES.bloodLord`（目前 `portrait: ''`），我会在给用户的汇报里点明这一项。

## 五、建议验收标准
- 触发青芜/陆沉/谢孤鸿/魔界使者（及小武如决定加）各一句对话，检查 DOM `.talk__face` 存在、`img.naturalWidth > 0`、无 404 图片请求。
- 场景截图确认三张 `NpcStand` 立绘卡实际可见、透明底干净、不埋地不穿模；加上第九章专属测试（参考 `src/scenes/game/__tests__/ch9-choice.test.js`）保证立绘路径全部指向存在文件。
- 全程不加音效（项目当前统一规则）。

---

**进度回执（第六章会话）**：上面列出的 `script.js` 六项 `SPEAKERS`（`qinghe`、`xuanyi`、`daotong`、`shiliu`、`laozao`、`villager`）已于交接发送后由我全部接好对应 `.jpg` 文件并通过测试，请直接保留不要回退。第九章 `chapter9.js` 与 `ch9-night/` 我没有改动。


---

## 第九章会话回执（2026-12-24 收口）
- **未改 `script.js` 的 `SPEAKERS`**，按分工留给你处理（已知你 17:37 接好那 6 项）。
- `chapter9.js` `FACES` 现状：`qingwu` / `luchen` / `xie` 保持原头像；**`xiaowu` 已接项目现成 `/portraits/xiaowu/expr-calm.jpg`**（不新生成图）；**`mojie` 暂保持 `''`**（不挂 404，等用户用外部工具提供黑雾使者立绘后接 `/portraits/mojie/mojie.jpg`）。`bloodlord.jpg` 经目视核对是双角王冠赤甲魔王，不符合魔界使者「无角无獠牙不露五官」设定，未配给 `mojie`。
- 3D 立绘卡已按三图版重写为 `src/scenes/game/maps/ch9SceneShared.jsx` 的 `Ch9Stand`（在 `ch9-well/Scene.jsx`、`ch9-night/Scene.jsx`、`ch9-pine/Scene.jsx` 中渲染，外层均包 `<Suspense>`）：修复了默认 `BoxGeometry` 变 1m 厚方块的问题（改 `<planeGeometry>` + `SRGBColorSpace`），并按运行时 alpha bbox 自动把脚底贴到地面（去掉 `sitLift` 悬空和青芜高度压扁），谢孤鸿位置挪出石凳碰撞盒。新增立绘回归测试在 `src/scenes/game/__tests__/ch9-choice.test.js`。
- 用户明确规则：**立绘生图由用户在外部工具完成，agent 不跑生图，只汇总缺失清单**；立绘素材只用武来项目内 `public/portraits/` 目录的文件。


## 立绘更新补充（用户外部生图已交付并接线，2026-12-24 18:20+）
- 用户自行外部生成并放入项目：`public/portraits/mojie/mojie.jpg`（864×1152 纯黑雾涡脸，已接 `FACES.mojie.portrait`）与 `public/portraits/xie/xie-sit-nogourd.png`（720×1280 RGBA 坐姿无葫芦立绘，已接 `ch9-pine/Scene.jsx` 谢孤鸿立绘卡，3D 葫芦动态挂腰/落地/收起三态）。
- 三张 ch9 图已重做为 64m（HALF 32）差异场景（祖井夜景复用 `kit/ch6Detail` 祖井构件、半山茶台云海石栏、老松石阶石牌坊），立绘卡与场景模块均经 5179 请求 200 验证。
