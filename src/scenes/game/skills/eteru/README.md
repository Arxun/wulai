# Eteru 技能动画接入（测试）

来源：https://github.com/SunneV/Eteru-ThreeJS-VFX （Apache-2.0）
生成方式：用 Eteru 的 `makeTemplate(kinds)` 打包了 9 个预设（6 个单发 + 3 个用于 7/8 拼装的预设），
再由 `renderModule` 的同一套 runtime 生成包；7/8 是 `EteruSkillFx.jsx` 里按时间/位置/朝向拼装的新招式。
许可原文见同目录 `LICENSE`、`NOTICE`、`THIRD_PARTY.md`（不要删除）。

## 数字键映射（任意地图生效）

| 键 | 技能 | 施法动作 | Eteru ID | 倍速 | 实际时长 | 说明 |
|---|---|---|---|---|---|---|
| 1 | 风刃斩 | SealCast | 277 Wind Slash | 1.8× | ~0.81s | 斜向风刃 + 风尘 |
| 2 | 冰霜新星 | SealCast | 454 Frost Nova | 1.8× | ~1.18s | 冰环 + 冰刺 |
| 3 | 雷暴落顶 | MountainCast | 4785 Summit Thunderstorm | 2.0× | ~2.30s | 三道落雷 |
| 4 | 天罚光裁 | SealCast | 4561 Judgment from Heaven | 2.5× | ~3.20s | 光柱/光枪冲击 |
| 5 | 陨石天降 | MountainCast | 4601 Heart of the Asteroid | 2.6× | ~3.31s | 陨石撞击 + 坑 |
| 6 | 裂天斩 | MountainCast | 4721 Firmament Cleaver | 2.4× | ~2.33s | 空间裂隙斜斩 |
| 7 | 霜岚·双刃（自编） | SealCast | 277 + 454 | 1.8× | ~1.35s | 两道左右交叉风刃，0.17s 后脚下冰霜新星 |
| 8 | 天裂·雷殛（自编） | MountainCast | 4722 + 4786 + 4787 | 2.2× | ~2.32s | 三叠裂隙 0.05s 后垂直雷柱，0.24s 后落雷补刀 |

每个技能顶层的 `cast` 决定小武播哪段施法动作（骨架 glb 里的 `SealCast` / `MountainCast`）：
触发时 `EteruSkillFx` 写 `world.cast = { clip, t, duration }`，`RiggedXiaowu` 按 `t / duration` 把动作整段同步播完。
施法动作时长按技能可见时长取 40%，夹在 **0.4~1.0 秒**（`castTime()`）；动作收势后 `world.cast` 立刻清空，人物马上可以移动/攻击，特效继续播完。
换动作或调时长改 `ETERU_SKILLS` 里的 `cast` / `speed`（或 `castTime` 的比例与上下限）即可。

`EteruSkillFx.jsx` 里每个技能顶层的 `speed` 是整套技能的时间倍率（含 stage 延迟），改它即可整体调快/调慢。
`scale`（范围）与 `forward / lateral / turn`（落点、偏移、朝向）同样在 `ETERU_SKILLS` 里逐 stage 可调；
5 号陨石另有 `zoom: { out: 0.45, restore: 0.6 }`：开场 0.45s 拉远镜头、技能播完后 0.6s 还原到之前距离/视野（`Player.jsx` 读 `world.eteruCamPull` 应用）。
当前 5/6/7/8 已放大范围：5 陨石 `scale 2.16 / forward 3.0`（在 0.72 基础上再 ×3）、6 裂天斩 `1.0 / 2.8`、7 风刃 `0.9` + 冰爆 `1.2`、8 裂隙 `0.85` + 雷柱/落雷 `1.0`。

## 测试入口

在地图里直接按 `1`～`8`，可配合 `?drill=1&map=yudao` 跳过开场直接进门前山道：

```
http://localhost:5173/?drill=1&map=yudao
```

每次按键会清掉上一发当前测试效果，在角色前方地面生成对应 Eteru 特效，持续到预设时长结束。
`EteruSkillFx.jsx` 里调了 `scale` / `forward` / `lateral` / `turn` 适配本项目的第三人称镜头，按实际视觉可继续调。
`eteruSkills.js` 由 Eteru 仓库的 `makeTemplate(kinds)` 生成后注入 `PRESETS` 与 `createEffectById`；
需要新增预设 ID 时，确认其所需 kind 已在打包列表里（当前：slash, motes, nova, shards, snow, judgment, bolide, fracture, electric）。
