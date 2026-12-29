# 御剑接引过场：MP4 默认 + 蒙太奇备选 使用说明（2026-12-28 定稿）

> 用户拍板：**两种模式都保留，正式默认用 MP4 视频文件，回头性能不好时再切动态蒙太奇。**

## 一、正式默认与文件位置

- **默认模式常量**：`ESCORT_DEFAULT_MODE = 'video'`，位于 `src/scenes/game/story/daozhiEscortSequence.js` 顶部。
- **默认 MP4 文件路径（正式片源，以后换片直接同名覆盖这个文件）**：
  `public/video/cg/ch5/daozhi-rescue/escort-flight.mp4`
  - 当前片源为 1920×1080 H.264 MP4（静音播放）。你之后出好更满意的 720p / 1080p MP4，直接同名覆盖此文件即可，代码不用改。
- **480p AI 试片保留作回看参考（非正式默认）**：
  `public/video/cg/ch5/daozhi-rescue/ai-flight-main.mp4`（Seedance 2.5，480p，有灰白雾闪）。仅在预览切换条 C 按钮或 `?escortPreview=video-ai` 时播放，不进正式默认。

## 二、三种切换方式（正式触发走 `leaveTingfengToNightroad` 时生效）

模式解析函数 `resolveEscortMode(requested)` 优先级：**显式参数（如 URL `?escortMode=`） > `localStorage('wulai:escortMode')` > 常量 `ESCORT_DEFAULT_MODE`**。

1. **临时用 URL 切**：
   - 切回动态蒙太奇：在正式入口地址上加 `&escortMode=montage`
   - 强制默认 MP4：加 `&escortMode=video`
2. **在自己机器上持久切（不用改代码，性能不好时最顺手）**：
   - 浏览器控制台执行 `localStorage.setItem('wulai:escortMode','montage')` 后刷新 → 切到蒙太奇；
   - 改回 MP4：`localStorage.setItem('wulai:escortMode','video')`（或 `localStorage.removeItem('wulai:escortMode')`）后刷新。
3. **全局改默认值**：把 `src/scenes/game/story/daozhiEscortSequence.js` 里的 `ESCORT_DEFAULT_MODE` 从 `'video'` 改成 `'montage'`。

> **自动兼容兜底**：当 MP4 文件缺失、加载报错或解码失败时，飞行覆盖层会自动原地切回实时动态蒙太奇，绝不黑屏卡死。非浏览器单测、drill 或落地 CG 图缺失时，100% 回退原 3D 立牌 `playLines`（22 句全播、立即发药），原测试契约不变。

## 三、完整过场顺序（两种飞行模式一致的后半段）

1. 听风台触发「往云海栈道」（`leaveTingfengToNightroad`，首次 `CH05_escort_met`）→ 起飞行覆盖层并后台切到夜路南端 `(13, 99)`。
2. **飞行段**：默认播 `escort-flight.mp4`（静音 `<video muted playsInline>`，时长 8 秒，播完自动进下一段；可点「跳过飞行 ›」、或「跳过整场 ›」直达尾段、或 Esc 跳过整场）。
3. **落地 K01 `01-sword-cloud-sea.jpg`**：原 22 句中索引 `0–3` 共 4 句字幕（慢拉远）。此阶段**不发药**。
4. **赠药 K02 `02-soul-pill.jpg`**：索引 `4–9` 共 6 句字幕（慢推近）。**切入 K02 时（倒药旁白出现）通过 `onSlideEnter` 发放固魂丹**（`grantSoulPill` 幂等）；Esc 跳过也在 `onDone` 兜底发药。
5. **3D 立牌交底**：回到夜路实景，道人立牌站在 `(13, 94.5)`，播索引 `10–21` 共 12 句原词（保留“封关 / 定局仙印 / 坐实不可更易”与 `sword-ward` 剑幕特效），说完立牌撤下并放剑光离场小特效。`roadStart` 栈道余话加了 `CH05_road_open_seen` 一次性持久旗标，避免与主过场重复演。

## 四、验收结论与预览链接（端口 5179）

- 预览切换入口（左下带 A 蒙太奇 / B 正式默认 MP4 / C 480p AI 试片回看按钮）：
  - 默认打开自动播 MP4：`http://127.0.0.1:5179/wulai/?mode=game&drill=1&map=ch5-nightroad&escortPreview=video&escortPreviewUI=1`
  - 自动播蒙太奇：`http://127.0.0.1:5179/wulai/?mode=game&drill=1&map=ch5-nightroad&escortPreview=montage&escortPreviewUI=1`
- 独立并排对比工具页：`http://127.0.0.1:5179/wulai/tools/preview/escort-preview.html`
- 并行会话已完成三位新 NPC（巡院师兄、管库弟子、核档执事）的台词/热点/立牌数据与测试（`ch6NewNpcs.test.js` 通过），本次未覆盖其工作；清和/玄一立牌替换几何小人、古井警告段陆沉立牌为后续待补项（避免与并行场景文件冲突）。
