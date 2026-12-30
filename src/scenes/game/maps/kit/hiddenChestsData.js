/**
 * 后期各章隐秘角落木宝箱纯数据配置（纯数据，不 import React/Three，供剧情逻辑、场景组件、单测共用）。
 *
 * 选点经真实碰撞函数 resolvePlayerObstacles、箱体 0.55m 净空与从出生/落点 BFS 洪泛可达验证：
 * - 全部偏离各图主街/主脊中心线，藏在侧台凹室、后巷堆垛、松林荒台、盘阶外弯等贴墙根/乱石的偏僻角落；
 * - 不压既有门牌、落点与剧情 POI，不会被建筑/岩石碰撞吞掉，玩家确实能走近点开；
 * - 奖励不含铜钱：高阶丹药、临时增益药、少量永久成长奇物（撞 cap 自动折算还魂丹+经验，绝不吞奖励）、武器（已持有自动折算经验）与经验。
 */
import { BLOOD_GATES, bloodGateFlag } from '../ch8-stele-maze/bloodGates';

export const HIDDEN_CHESTS = [
  {
    "id": "hcCh5NightWest",
    "flag": "hcCh5NightWest",
    "mapId": "ch5-nightroad",
    "x": -52,
    "z": 39,
    "yaw": 0.8,
    "label": "栈道侧台乱石后的旧木箱",
    "minRoad": 4.2,
    "loot": {
      "potions": {
        "hpBig": 2,
        "mpBig": 2
      },
      "buffs": {
        "giantSoup": 1
      },
      "xp": 1500
    }
  },
  {
    "id": "hcCh5MarketAWest",
    "flag": "hcCh5MarketAWest",
    "mapId": "ch5-market-a",
    "x": -52,
    "z": 28,
    "yaw": 1.2,
    "label": "后巷堆垛夹缝里的旧木箱",
    "minRoad": 12,
    "loot": {
      "potions": {
        "hpMid": 3,
        "mpBig": 2
      },
      "perm": "spiritDew",
      "xp": 1800
    }
  },
  {
    "id": "hcCh5MarketBWest",
    "flag": "hcCh5MarketBWest",
    "mapId": "ch5-market-b",
    "x": -69,
    "z": -2,
    "yaw": 0.5,
    "label": "灯街外缘灯柱后的旧木箱",
    "minRoad": 12,
    "loot": {
      "weapon": "storm",
      "weaponXp": 4500,
      "potions": {
        "hpBig": 2
      },
      "xp": 2000
    }
  },
  {
      "id": "hcCh6CloudHollow",
      "flag": "hcCh6CloudHollow",
      "mapId": "ch6-cloudroad",
      "x": 23,
      "z": 47,
      "yaw": -0.7,
      "label": "崖边凹谷石根下的旧木箱",
      "minRoad": 4.5,
      "loot": {
          "potions": {
              "hpBig": 3,
              "mpBig": 2
          },
          "buffs": {
              "atkPowder": 2
          },
          "xp": 3500,
          "perm": "edgeSand"
      }
  },
  {
    "id": "hcCh6OuterWest",
    "flag": "hcCh6OuterWest",
    "mapId": "ch6-outer",
    "x": -61,
    "z": 12,
    "yaw": 0.9,
    "label": "院墙西隅苔痕木箱",
    "minRoad": 10,
    "loot": {
      "perm": "edgeSand",
      "potions": {
        "hpMid": 3
      },
      "xp": 3500
    }
  },
  {
      "id": "hcCh6InnerSide",
      "flag": "hcCh6InnerSide",
      "mapId": "ch6-inner",
      "x": 23,
      "z": 4,
      "yaw": -1.1,
      "label": "内院东隅花坛后的旧木箱",
      "minRoad": 9,
      "loot": {
          "potions": {
              "hpBig": 2,
              "mpBig": 3
          },
          "buffs": {
              "defOintment": 2,
              "focusIncense": 1
          },
          "xp": 4000,
          "perm": "guardPowder"
      }
  },
  {
      "id": "hcCh7StairWestAlcove",
      "flag": "hcCh7StairWestAlcove",
      "mapId": "ch7-stair",
      "x": -19,
      "z": 6.5,
      "yaw": 1.57,
      "label": "西凹室残垣下的旧木箱",
      "minRoad": 7.5,
      "loot": {
          "potions": {
              "hpBig": 3,
              "mpBig": 2
          },
          "buffs": {
              "defOintment": 2
          },
          "xp": 5000,
          "perm": "guardPowder"
      }
  },
  {
      "id": "hcCh7StreetEastCourt",
      "flag": "hcCh7StreetEastCourt",
      "mapId": "ch7-street",
      "x": 38,
      "z": 25,
      "yaw": -0.6,
      "label": "东院柴堆角落的旧木箱",
      "minRoad": 12,
      "loot": {
          "weapon": "storm",
          "weaponXp": 7000,
          "potions": {
              "hpBig": 2
          },
          "xp": 5000,
          "perm": "edgeSand"
      }
  },
  {
      "id": "hcCh7StreetShrineBack",
      "flag": "hcCh7StreetShrineBack",
      "mapId": "ch7-street",
      "x": -23,
      "z": -36,
      "yaw": 0.4,
      "label": "小祠后墙根下的旧木箱",
      "minRoad": 12,
      "loot": {
          "potions": {
              "hpBig": 3,
              "mpBig": 3
          },
          "buffs": {
              "giantSoup": 2
          },
          "xp": 6000,
          "perm": "guardPowder"
      }
  },
  {
      "id": "hcCh8BloodseaNw",
      "flag": "hcCh8BloodseaNw",
      "mapId": "ch8-bloodsea",
      "x": -42,
      "z": -44,
      "yaw": 0.9,
      "label": "西北孤台乱石掩着的旧木箱",
      "minRoad": 6,
      "loot": {
          "potions": {
              "hpBig": 4,
              "mpBig": 3
          },
          "xp": 9000,
          "perm": "edgeSand"
      }
  },
  {
    "id": "hcCh8MazeFar",
    "flag": "hcCh8MazeFar",
    "mapId": "ch8-stele-maze",
    "x": -54,
    "z": -58,
    "yaw": 0.2,
    "label": "碑巷深处暗角里的旧木箱",
    "minRoad": 0,
    "loot": {
      "perm": "bodyDew",
      "potions": {
        "hpBig": 3
      },
      "xp": 8000
    }
  },
  {
      "id": "hcCh8StepsOuter",
      "flag": "hcCh8StepsOuter",
      "mapId": "ch8-steps",
      "x": -11,
      "z": 69,
      "yaw": 2.2,
      "label": "盘阶外弯石栏后的旧木箱",
      "minRoad": 4.5,
      "loot": {
          "potions": {
              "hpBig": 3,
              "mpBig": 3
          },
          "buffs": {
              "atkPowder": 2,
              "defOintment": 2
          },
          "xp": 8000,
          "perm": "guardPowder"
      }
  },
  {
      "id": "hcCh9NightPine",
      "flag": "hcCh9NightPine",
      "mapId": "ch9-night",
      "x": 25,
      "z": -22,
      "yaw": -0.8,
      "label": "松林荒台乱石后的旧木箱",
      "minRoad": 8,
      "loot": {
          "potions": {
              "hpBig": 4,
              "mpBig": 4
          },
          "xp": 12000,
          "perm": "guardPowder"
      }
  },
  {
      "id": "hcCh9PineEastLedge",
      "flag": "hcCh9PineEastLedge",
      "mapId": "ch9-pine",
      "x": 26,
      "z": -4,
      "yaw": -1.4,
      "label": "东侧松林荒台边的旧木箱",
      "minRoad": 6,
      "loot": {
          "potions": {
              "hpBig": 5,
              "mpBig": 3
          },
          "buffs": {
              "giantSoup": 2,
              "atkPowder": 2
          },
          "xp": 14000,
          "perm": "edgeSand"
      }
  }
];

// 血纹碑门秘库内的 2 只木宝箱：只有对应秘库碑门开启（requireFlag 写入 picked）后才会弹热点/可开启
const vaultGates = BLOOD_GATES.filter((g) => g.kind === 'vault');
export const MAZE_VAULT_CHESTS = vaultGates.map((g, i) => {
  const solo = vaultGates.length === 1;
  return {
    id: g.chestId || `hcMazeVault${i + 1}`,
    flag: g.chestId || `hcMazeVault${i + 1}`,
    mapId: 'ch8-stele-maze',
    x: g.contentX,
    z: g.contentZ,
    yaw: g.slabYaw + Math.PI,
    label: '碑后暗室里的秘藏木箱',
    requireFlag: bloodGateFlag(g.id),
    loot: solo
      ? { perm: 'edgeSand', weapon: 'storm', weaponXp: 12000, potions: { hpBig: 6, mpBig: 5 }, xp: 18000 }
      : i === 0
        ? { perm: 'edgeSand', potions: { hpBig: 4, mpBig: 4 }, xp: 15000 }
        : { weapon: 'storm', weaponXp: 12000, perm: 'guardPowder', potions: { hpBig: 4, mpBig: 4 }, xp: 12000 },
  };
});

export const ALL_HIDDEN_CHESTS = [...HIDDEN_CHESTS, ...MAZE_VAULT_CHESTS];
export const HIDDEN_CHEST_BY_ID = Object.fromEntries(ALL_HIDDEN_CHESTS.map((c) => [c.id, c]));

const HIDDEN_CHESTS_BY_MAP = new Map();
for (const c of ALL_HIDDEN_CHESTS) {
  if (!HIDDEN_CHESTS_BY_MAP.has(c.mapId)) HIDDEN_CHESTS_BY_MAP.set(c.mapId, []);
  HIDDEN_CHESTS_BY_MAP.get(c.mapId).push(c);
}
const NO_HIDDEN_CHESTS = Object.freeze([]);

export function hiddenChestsOnMap(mapId) {
  return HIDDEN_CHESTS_BY_MAP.get(mapId) || NO_HIDDEN_CHESTS;
}
