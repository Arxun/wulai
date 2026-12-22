# Eteru 技能动画接入（测试）

来源：https://github.com/SunneV/Eteru-ThreeJS-VFX （Apache-2.0）
生成方式：用 Eteru 的 `makeTemplate(kinds)` 打包了 6 个预设，再由 `renderModule` 的同一套 runtime 生成包；
许可原文见同目录 `LICENSE`、`NOTICE`、`THIRD_PARTY.md`（不要删除）。

## 数字键映射（任意地图生效）

| 键 | 预设 | Eteru ID | 说明 |
|---|---|---|---|
| 1 | Wind Slash | 277 | 风刃斩：斜向风刃 + 风尘 |
| 2 | Frost Nova | 454 | 冰霜新星：冰环 + 冰刺 |
| 3 | Summit Thunderstorm | 4785 | 雷暴落顶：三道落雷 |
| 4 | Judgment from Heaven | 4561 | 天罚光裁：光柱/光枪冲击 |
| 5 | Heart of the Asteroid | 4601 | 陨石天降：陨石撞击 + 坑 |
| 6 | Firmament Cleaver | 4721 | 裂天斩：空间裂隙斜斩 |

## 测试入口

在地图里直接按 `1`～`6`，可配合 `?drill=1&map=yudao` 跳过开场直接进门前山道：

```
http://localhost:5173/?drill=1&map=yudao
```

每次按键会清掉上一发当前测试效果，在角色前方地面生成对应 Eteru 特效，持续到预设时长结束。
`EteruSkillFx.jsx` 里调了 `scale` 适配本项目的第三人称镜头，按实际视觉可继续调。
