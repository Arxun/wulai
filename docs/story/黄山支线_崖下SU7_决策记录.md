# 黄山支线「崖下铁车」（找回序言 SU7）决策记录

## 最新用户拍板（优先于 V10 旧文档口径）

用户明确要求：**在黄山步道引入一个支线，把之前那辆 SU7 放在黄山步道的一个角落里；支线剧情就是原来序言里小武跌落悬崖，车掉落到了这里；安排触发与剧情对话，剧情过后获得 SU7。**

- 本条用户决策覆盖旧文档（如《武来·请山 V10 大纲》「SU7 留在现实世界、不进入山中世界」）中关于这辆车下落的旧口径：
  **小武在序言暴雨坠崖时，连人带车被卷进了山里的裂缝——人落在半山居外湿泥上，车（青蓝小米 SU7，车漆 `#26d6e9`）掉进了黄山步道西南林谷角的一处僻静洼地。**
- **第五章禁车铁律不变**：第五章云海夜市仍不出现 SU7、不出现赠车/买车台词，`ch5.json` 禁词测试照旧全过。
- **第 8 章兜底兼容**：`ch8-steps` `EscapeDirector` 原有的 `grantSu7()` 幂等调用保持不动，正常流程下玩家最早可在黄山找回这辆车；未走黄山支线的旧存档/测试档在第 8 章仍可由车契剧情补发。

## 实装位置与数据契约

- 车位常量：`src/scenes/game/maps/huangshan/layout.js` 的 `SU7_CORNER`（车心 `(-49, 15)`，`yaw = 1.83`；车侧热点 `(-48.58, 16.59)`，`reach = 3.6`）。
  - 离主路约 42m，周围 8m 内无树石圆形碰撞体，坡度极缓（pitch≈0.9°），远离南北门牌/落点/主线立绘站位/固定怪与补刷怪活动区。
- 剧情触发与对话：`chapter1.js` 的 `startHuangshanSu7Scene()`，热点 id `'huangshanSu7Car'`。
  - 出现条件：`!chapter.picked['huangshanSu7Found']`（键名常量 `SU7_CORNER.flag`）且 `!hasSu7()`。
  - 触发路径：靠近车侧按 F / Enter、点底部交互提示按钮、鼠标点击车或热点（统一进 `interact('huangshanSu7Car')`）。
  - 形式：17 句线性 `playLines`（晚宁、小武、旁白），不带 `choices`（玩家可见选项按钮恒 0 ≤ 3）；晚宁通过 `ch7Bubble('wanning', ...)` 由 `castStage` 安排立绘近身在场。
  - 发奖时机：`after` 回调（完整播完才执行；中途 `closeTalkForce` 不发半截奖励）。写 `chapter.picked.huangshanSu7Found = true`（随 `snapshotChapter` 存档）、`grantSu7()`（随存档 `su7` 字段持久化），并 `placeSu7At(SU7_CORNER)` 让车留在原地可立即按 F 上车、按 V 在黄山步道召唤。
- 车模型挂载：`IdleDeferredLoad` 在黄山步道常驻挂载同一辆真车 `Su7Car`（未领前由 effect 放在 `SU7_CORNER`，领走后交给 `vehicle` / `parkVehicleOnMap` 常规逻辑），无第二辆车、无静态/真车切换闪烁。地面痕迹由 `Su7CrashRut.jsx` 合并为单 draw call 静态网格表现。
- 车辆可用地图白名单保持 `huangshan` 与 `ch8-steps`：其它地图召唤提示「这地方停不了车」，非可停车地图不亮「按 F 上车」、不能上幽灵车，跨图自动退出 `inCar`。
