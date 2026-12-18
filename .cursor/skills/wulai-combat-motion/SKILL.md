---
name: wulai-combat-motion
description: 武来（mountain-3d）小武的打击动作和技能特效做法：双手持械动作的关键帧与烘焙、握法求解（手腕不折、手不离柄）、刀光跟着刃走、落点冲击、定格查看和验收。在这个项目里新增或修改连招（刺/劈/砍/旋/下砸）、K 崩击、E 回旋斩、R 武来的动作或特效时使用；用户提到动作不真实、手腕扭、腰扭、武器举着不打下去、刀光对不上、技能不够炫、打击感时也使用。
---

# 武来 · 打击动作与技能特效

三样东西分开放，改哪样只动哪一处：

| 管什么 | 在哪 | 备注 |
|---|---|---|
| 判定、伤害、时长、按键 | `src/lib/animation/combatMoves.js` | **不改**。动作和特效去对它的时间 |
| 身体和武器怎么动 | `tools/cast/rig-xiaowu.mjs` 烘焙进 `public/models/hero/xiaowu-rig.glb` | 每招一段动作，见下表 |
| 刀光、粒子、落点 | `src/scenes/game/skills/fx/` | 挂在玩家身上，跟着身体转 |

| 招 | 动作片段 | 时长 | 刃到位的进度 |
|---|---|---|---|
| 刺 stab | `ComboStab` | .30 s | .46 |
| 劈 cleave | `ComboCleave` | .36 s | .50 |
| 砍 slash | `ComboSlash` | .38 s | .50 |
| 旋 spin | `ComboSpin` | .56 s（游戏另外把人转一圈） | .50 |
| 下砸 plunge | `AirPlunge` | .52 s | .50 |
| K 崩击 skill | `SkillSmash` | .92 s，判定 .44–.78 | .54 |
| E 回旋斩 whirl | `SkillWhirl` | 3 s，每 .3 s 一圈 | 一直 |
| R 武来 wulai | `SkillWulai` | 3 s | 1.85 s 砸地出冲击波 |

片段的时间就是这一招的进度（0–1），`RiggedXiaowu.jsx` 按 `moveProgress(world)` 直接定位，不按时钟播。所以关键帧的 `t` 写进度，刃到位的那一帧必须落在上表的进度上。

## 改动作

1. 在 `rig-xiaowu.mjs` 里改这一招的关键帧。`move(t, { sword, turn, lean, drop, z, step, ease })`：
   - `sword` 用 `chop(柄的位置, 仰角, 偏航)`（竖面里挥）或 `sweep(柄的位置, 往左的角度, 下垂)`（平着扫）。角度相对脚下，不随胸口转。
   - `turn` 转身，`lean` 前俯（负数后仰），`drop` 沉身，`step` 前脚迈出，`ease: 'in'` 到这一帧时最快，`'out'` 离开上一帧时最快。
   - 只写柄在哪、刃朝哪。**握法和手肘不用写**，烘焙时解（见下）。
2. 新姿势先探一下柄放哪儿手腕最舒服：
   ```bash
   RIG_PROBE='[["劈到底","chop",-33,0,{"lean":0.45,"drop":0.15,"turn":0.12},[[-0.03,0],[0,0.02,0.04],[0.04,0.07]]]]' tools/cast/bake-rig.sh
   ```
   列出每个柄位的手腕弯折（弧度）和刃上一米处离地多高。只探不烘焙。
3. 烘焙：`RIG_DEBUG=1 tools/cast/bake-rig.sh`（约 10 秒）。看每招的 `worst wrist`（弧度）。这是求解步上的值，烘焙后中间帧还会高出约 .1，以第 4 步的测试为准；超过 .6 就回去挪柄位或改身体姿势。
4. 跑 `yarn vitest run src/scenes/lowpoly/__tests__/xiaowuRig.test.js`。
5. glb 变了要改缓存参数：`RiggedXiaowu.jsx` 和 `RigHero.jsx` 里的 `?v=moves-N` 一起加一。
6. 烘焙会重写 `skills/fx/bladePaths.js`，刀光自动跟上；弧的起止角不够宽时再去调特效。

### 握法是解出来的

关键帧只定柄的位置和刃的方向，还剩三样没定：柄在手里转了多少（roll）、左右手肘各往哪边撑。乱选就会折手腕。`solveGrip` 把整招切成小步，对每一步的每种握法算两条胳膊的负担（手腕弯折过 .42、前臂旋转过 1、上臂扭转过 .85 弧度开始重罚），再用动态规划挑一条整招下来负担最小、相邻两步又不突变的路。

- 双手锁在 `PreviewSwordAnchor` 上；武器网格挂在它的子节点 `WeaponEdge` 上，烘焙时反着转回去，所以柄在手里转，刃口朝向不变。**武器一律挂 `WeaponEdge`。**
- 手够不着时挪的是柄（`settleHilt`），不是单拉一只手。
- 练习动作 `SwordHold` / `SwordSlash` 是手调的，不走求解。

### 姿势怎么摆手腕才不折

这些是探出来的，新姿势照着起步：

- **举过头**：双手在额头前上方（柄约 `[.03, .30–.34, .12]`），不要举到头顶正上方。
- **砸到地**：双手压低到前腿边（柄约 `[-.03, .02, .05]`），刃和地面夹角 30° 上下，身体沉下去（`drop .15`）并前俯（`lean .45`）。手放在胸口高度、刃陡着往下指，刃就和前臂成一条线，手腕得折 60°。
- **平扫**：柄在腰的高度（`y` 约 .04–.10），不在胸口。
- **蓄力**：刃扛在右肩后（仰角 150° 上下）。拖在身后贴地的姿势手腕怎么解都超限。
- 一招收在哪一侧，下一招就从哪一侧起。收招时甩到对侧，两只手肘会在一瞬间翻面。

### 采样

`moveClips` 每项是 `[片段名, 秒数, 关键帧, 每秒采样数, [起, 止, 再细分几份]]`。骨骼在两个采样之间各自插值，采样太稀，快速挥动的中途手会离开柄。出手那一小段要细分到相邻采样之间刃转不过十几度。

## 改特效

- **刀光跟刃走，不抄角度表。** `bladePaths.js` 是烘焙生成的：每招刃上离手一米那一点的轨迹，米，相对脚下，x 朝左，y 朝上，z 朝前。用 `fxKit.js` 的 `bladeAngles(path, 'tall' | 'flat', a, b)` 在模块加载时换成角度表，每帧 `sampleTrack(表, t)` 取值；要位置用 `sampleBladePoint`。
- 竖劈的月牙绕身前一点转（现在是离地 1.0 米、往前 .15 米），平扫的绕身体中轴、放在腰的高度（.9 米）。月牙的起止角 `ARC` 要盖住角度表的整个范围。
- 落点的地裂、碎石、石刺走 `impacts.js` 的 `spawnImpactAhead(world, 往前几米, { kind, weapon })`，由 `ImpactFx.jsx` 留在原地画。种类：`chop` 劈、`slam` 下砸、`burst` K、`gust` 旋。每招只在刃到位那一刻出一次，用一个闩锁挡住重复。
- 颜色跟武器：`weaponPalette(combat.weapon)`。
- 材质、几何、粒子批次都用 `fxKit.js` 现成的（`makeSlashMaterial`、`makeArcGeometry`、`makeSparkBatch` 等），不另写着色器。
- 性能约束照 `.cursor/skills/wulai-perf-standards/SKILL.md`：光只用 `FxLight`；材质在挂载时建好并用 `useSkillFxWarmupRoot` 预热；重复粒子走合批；`useFrame` 里不分配对象。

## 定格查看

试招页加 `hold` 参数，把一招冻在某个进度上，从任意角度看：

```
http://localhost:5173/wulai/?drill=1&map=yudao&hold=2#move=cleave&p=0.52&cam=1.57,0.2,4.5&age=0.07&weapon=iron
```

- `move`：stab / cleave / slash / spin / plunge / skill / whirl / wulai；`p`：进度。
- `cam`：绕人的角度（0 在身后，1.57 侧面，3.14 正面）、俯仰、距离。`age`：落点特效已经过了几秒。
- 参数在 `#` 后面，改了不用重新加载。控制台报错会写进页面标题。
- 内嵌浏览器会被节流，改完参数后头一两张截图可能还是旧画面，再截一张。
- 只用地址栏参数驱动。**不要通过浏览器调试接口往页面里加载脚本。**
- 连贯播放和连招衔接定格看不出来，要真人上手试。

## 不要做

- 不要用运行时叠加骨骼偏移去扭腰、扭脊柱（`attackPose.js` 已删，不要再加回来）。身体怎么动都写在关键帧里。
- 不要给这八招手写手肘角度或握法，也不要为了过测试只放宽上限。
- 不要在特效里手抄刃的角度关键帧。
- 连招的武器要打下去、打到位；回旋斩是双手平举武器、人转。
- 不要改 `combatMoves.js` 的时间去迁就动作。

## 验收

- [ ] `RIG_DEBUG=1 tools/cast/bake-rig.sh` 每招 `worst wrist` 不超过 .6
- [ ] `yarn test` 全过（握持测试：手腕 < .68，手离柄 < .0015，换握 < .025，上臂扭转 < 1.0，前臂 < 1.10）
- [ ] 改了 glb 就改了两处 `?v=moves-N`
- [ ] 定格看过起手、刃到位、收招三帧，刀光的亮头压在刃上，落点特效在刃尖落地的位置
- [ ] `yarn build` 没有 `Circular chunk`；性能探针照性能规范那份跑
- [ ] 汇报时分开写：亲眼看过的、只确认没报错的、要用户上手试的
