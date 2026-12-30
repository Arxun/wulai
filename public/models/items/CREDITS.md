# 可拾取道具模型来源与许可

`public/models/items/` 里的药品、增益药、饰品与衣甲掉落小模型，来自 [Polyfork](https://polyfork.dev)
目录仓库 [`lucas-martinic/polyfork-catalog`](https://github.com/lucas-martinic/polyfork-catalog)
所收录的免费低模；GLB 网格按 **CC BY 4.0** 提供，重新分发时保留本出处与许可说明。
本项目只对部分道具重染了药液 / 玻璃 / 绳结 / 皮革颜色，并统一由 `tools/items/build_items.py` 输出。

| 输出文件 | Polyfork 原素材 | Kit / 作者 |
|---|---|---|
| `potion-hp.glb`、`buff-atkPowder.glb` | [Corked Potion Vial](https://polyfork.dev/asset/corked-potion-vial-a6e7e9) / [Alchemy Flask](https://polyfork.dev/asset/alchemy-flask-b1b4fb) | The Ultimate RPG Character |
| `potion-hpMid.glb`、`potion-mpBig.glb`（改染） | [Alchemy Flask](https://polyfork.dev/asset/alchemy-flask-b1b4fb) | The Ultimate RPG Character |
| `potion-hpBig.glb`、`potion-mpBig.glb`（改染） | [Potion Bottle](https://polyfork.dev/asset/potion-bottle-099ad7) | Dungeon Crypt |
| `potion-mp.glb`（改染） | [Potion Bottle](https://polyfork.dev/asset/potion-bottle-b28245) | Polyfork |
| `buff-defOintment.glb` | [Treat Jar](https://polyfork.dev/asset/treat-jar-49b8c4) | Polyfork |
| `buff-giantSoup.glb` | [Cazuela Pot](https://polyfork.dev/asset/cazuela-pot-79f0ee) | Chile Fiestas Patrias |
| `buff-focusIncense.glb` | [Healing Herb Bundle](https://polyfork.dev/asset/healing-herb-bundle-4d9724) | The Ultimate RPG Character |
| `acc-zhouKnot.glb`（改红） | [Rope Knot](https://polyfork.dev/asset/rope-knot-f7b0d9) | Polyfork |
| `acc-asangKit.glb` | [Leather Belt Pouch](https://polyfork.dev/asset/leather-belt-pouch-670fca) | Warlord Horsemen Kit |
| `acc-xiaomanSpool.glb` | [Kite Spool with Hilo](https://polyfork.dev/asset/kite-spool-with-hilo-fe7e05) | Chile Fiestas Patrias |
| `acc-oldDreamLamp.glb` | [Hooded Lantern](https://polyfork.dev/asset/hooded-lantern-b60021) | Dungeon Crypt |
| `acc-xuanyiLeaf.glb` | [Fallen Oak Leaf](https://polyfork.dev/asset/fallen-oak-leaf-5b15fe) | Insect World |
| `armor-*.glb`（按衣甲色改皮革） | [Leather Belt Pouch](https://polyfork.dev/asset/leather-belt-pouch-670fca) | Warlord Horsemen Kit |

> `potion-hp.glb` 的瓶身带红色封蜡，深蓝药液改成红色后作为回血丹；`potion-hpBig / potion-mpBig`
> 用带木牌的药瓶，分别染成紫色与深蓝；`potion-mp` 是蓝药圆瓶；`potion-hpMid` 与 `buff-atkPowder`
> 用同一个烧瓶形状分别染成琥珀色与赤橙。改染脚本与源素材下载地址都在 `tools/items/build_items.py`。

## 新实战配饰专属模型与图标（CC BY 4.0）

下列 6 个 `acc-*.glb` 同样来自 [`lucas-martinic/polyfork-catalog`](https://github.com/lucas-martinic/polyfork-catalog)（CC BY 4.0），
由 `tools/items/build_accessory_items.py` 下载、按部位重染/双实例组装输出；同名 `public/props/ui/acc-<key>.png` 图标由这 6 个模型在原图同底色（`#747451`）同柔光下离线渲染生成：

| 输出文件 | Polyfork 原素材 | Kit |
|---|---|---|
| `acc-pineAmulet.glb` | [Talisman](https://polyfork.dev/asset/talisman-10123f)（蓝符牌改染松青玉） | Primal Future Armory kit |
| `acc-windIronToken.glb` | 项目内程序化原创建模（`tools/items/build_wind_iron_token.py`，冷铁阳刻“听风”令牌 + 山印纹 + 红流苏） | 本项目原创，无外部素材依赖 |
| `acc-nightTwinBell.glb` | [Hand Bell](https://polyfork.dev/asset/hand-bell-cc0a37)（双实例并排，铃身染黄铜） | School |
| `acc-guardCopperPendant.glb` | [Copper Coin](https://polyfork.dev/asset/copper-coin-b4ebbb)（方孔古铜佩） | Loot & Lode kit |
| `acc-wardenIronSeal.glb` | [Lanyard And Badge](https://polyfork.dev/asset/lanyard-and-badge-941f5a)（立起改染古铜鎏金） | Office |
| `acc-bloodSoulPendant.glb` | [Power Gem](https://polyfork.dev/asset/power-gem-e28c25)（染血纹红宝石） | Primal Future Armory kit |
