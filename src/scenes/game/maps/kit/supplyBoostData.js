// 中后期各章地图补给补强纯数据（自动生成后经真实碰撞/门牌/主线热点距离校验）。
// 目标：第 4~9 章路边增加显眼可开的普通补给木箱（药+增益药，部分带永久奇物），路肩散落可直接走近拾取的药瓶/药包。
// 所有新增宝箱与散落药品均一次性拾取（写 chapter.picked[flag] 持久防刷，不会无限刷药）。

export const MAP_SUPPLY_CHESTS = Object.freeze([
  {
    "id": "msChest_ch4-luanshi_1",
    "flag": "msChest_ch4-luanshi_1",
    "mapId": "ch4-luanshi",
    "label": "道旁遗落的行军药箱",
    "x": -1.45,
    "z": 89.66,
    "yaw": -2.945,
    "perm": null,
    "loot": {
      "potions": {
        "hp": 3,
        "hpMid": 2,
        "mp": 2
      },
      "buffs": {
        "atkPowder": 1
      },
      "xp": 400
    }
  },
  {
    "id": "msChest_ch4-luanshi_2",
    "flag": "msChest_ch4-luanshi_2",
    "mapId": "ch4-luanshi",
    "label": "路边石根下的旧补给箱",
    "x": 8.56,
    "z": 67.66,
    "yaw": -0.393,
    "perm": null,
    "loot": {
      "potions": {
        "hp": 3,
        "hpMid": 2,
        "mp": 2
      },
      "buffs": {
        "defOintment": 1
      },
      "xp": 400
    }
  },
  {
    "id": "msChest_ch4-qingshan_1",
    "flag": "msChest_ch4-qingshan_1",
    "mapId": "ch4-qingshan",
    "label": "道旁遗落的行军药箱",
    "x": -13.28,
    "z": 102.48,
    "yaw": -2.945,
    "perm": null,
    "loot": {
      "potions": {
        "hp": 3,
        "hpMid": 2,
        "mp": 2
      },
      "buffs": {
        "swiftPowder": 1
      },
      "xp": 400
    }
  },
  {
    "id": "msChest_ch4-qingshan_2",
    "flag": "msChest_ch4-qingshan_2",
    "mapId": "ch4-qingshan",
    "label": "路边石根下的旧补给箱",
    "x": 17.57,
    "z": 73.37,
    "yaw": -0.589,
    "perm": null,
    "loot": {
      "potions": {
        "hp": 3,
        "hpMid": 2,
        "mp": 2
      },
      "buffs": {
        "cleansePowder": 1
      },
      "xp": 400
    }
  },
  {
    "id": "msChest_ch4-tingfeng_1",
    "flag": "msChest_ch4-tingfeng_1",
    "mapId": "ch4-tingfeng",
    "label": "道旁遗落的行军药箱",
    "x": -2.69,
    "z": 70.3,
    "yaw": 1.767,
    "perm": "bodyDew",
    "loot": {
      "potions": {
        "hp": 3,
        "hpMid": 2,
        "mp": 2
      },
      "buffs": {
        "atkPowder": 1
      },
      "perm": "bodyDew",
      "xp": 1000
    }
  },
  {
    "id": "msChest_ch4-tingfeng_2",
    "flag": "msChest_ch4-tingfeng_2",
    "mapId": "ch4-tingfeng",
    "label": "路边石根下的旧补给箱",
    "x": -3.1,
    "z": 46.03,
    "yaw": 1.571,
    "perm": null,
    "loot": {
      "potions": {
        "hp": 3,
        "hpMid": 2,
        "mp": 2
      },
      "buffs": {
        "defOintment": 1
      },
      "xp": 400
    }
  },
  {
    "id": "msChest_ch5-market-a_1",
    "flag": "msChest_ch5-market-a_1",
    "mapId": "ch5-market-a",
    "label": "道旁遗落的行军药箱",
    "x": 6.96,
    "z": 111.04,
    "yaw": -2.356,
    "perm": "spiritDew",
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "cleansePowder": 1,
        "defOintment": 1
      },
      "perm": "spiritDew",
      "xp": 1400
    }
  },
  {
    "id": "msChest_ch5-market-a_2",
    "flag": "msChest_ch5-market-a_2",
    "mapId": "ch5-market-a",
    "label": "路边石根下的旧补给箱",
    "x": -2.01,
    "z": 82.84,
    "yaw": 1.767,
    "perm": null,
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "atkPowder": 1,
        "defOintment": 1
      },
      "xp": 800
    }
  },
  {
    "id": "msChest_ch5-market-b_1",
    "flag": "msChest_ch5-market-b_1",
    "mapId": "ch5-market-b",
    "label": "道旁遗落的行军药箱",
    "x": 6.96,
    "z": 111.04,
    "yaw": -1.374,
    "perm": null,
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "cleansePowder": 1,
        "defOintment": 1
      },
      "xp": 800
    }
  },
  {
    "id": "msChest_ch5-market-b_2",
    "flag": "msChest_ch5-market-b_2",
    "mapId": "ch5-market-b",
    "label": "路边石根下的旧补给箱",
    "x": -4.9,
    "z": 86.63,
    "yaw": 2.356,
    "perm": null,
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "atkPowder": 1,
        "defOintment": 1
      },
      "xp": 800
    }
  },
  {
    "id": "msChest_ch5-nightroad_1",
    "flag": "msChest_ch5-nightroad_1",
    "mapId": "ch5-nightroad",
    "label": "道旁遗落的行军药箱",
    "x": 9.56,
    "z": 97.39,
    "yaw": 1.963,
    "perm": null,
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "cleansePowder": 1,
        "defOintment": 1
      },
      "xp": 800
    }
  },
  {
    "id": "msChest_ch5-nightroad_2",
    "flag": "msChest_ch5-nightroad_2",
    "mapId": "ch5-nightroad",
    "label": "路边石根下的旧补给箱",
    "x": 12.8,
    "z": 76.08,
    "yaw": -2.749,
    "perm": null,
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "atkPowder": 1,
        "defOintment": 1
      },
      "xp": 800
    }
  },
  {
    "id": "msChest_ch6-cloudroad_1",
    "flag": "msChest_ch6-cloudroad_1",
    "mapId": "ch6-cloudroad",
    "label": "道旁遗落的行军药箱",
    "x": -2.69,
    "z": 80.23,
    "yaw": -2.16,
    "perm": null,
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "atkPowder": 1,
        "defOintment": 1
      },
      "xp": 800
    }
  },
  {
    "id": "msChest_ch6-cloudroad_2",
    "flag": "msChest_ch6-cloudroad_2",
    "mapId": "ch6-cloudroad",
    "label": "路边石根下的旧补给箱",
    "x": -3.33,
    "z": 58.85,
    "yaw": 2.553,
    "perm": null,
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "defOintment": 1
      },
      "xp": 800
    }
  },
  {
    "id": "msChest_ch6-inner_1",
    "flag": "msChest_ch6-inner_1",
    "mapId": "ch6-inner",
    "label": "道旁遗落的行军药箱",
    "x": -10.57,
    "z": 74.34,
    "yaw": -2.945,
    "perm": "edgeSand",
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "atkPowder": 1,
        "defOintment": 1
      },
      "perm": "edgeSand",
      "xp": 1400
    }
  },
  {
    "id": "msChest_ch6-inner_2",
    "flag": "msChest_ch6-inner_2",
    "mapId": "ch6-inner",
    "label": "路边石根下的旧补给箱",
    "x": -13.16,
    "z": 25.8,
    "yaw": 2.945,
    "perm": "guardPowder",
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "defOintment": 1
      },
      "xp": 800,
      "perm": "guardPowder"
    }
  },
  {
    "id": "msChest_ch6-outer_1",
    "flag": "msChest_ch6-outer_1",
    "mapId": "ch6-outer",
    "label": "道旁遗落的行军药箱",
    "x": -8.92,
    "z": 73.83,
    "yaw": -2.945,
    "perm": "guardPowder",
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "atkPowder": 1,
        "defOintment": 1
      },
      "perm": "guardPowder",
      "xp": 1400
    }
  },
  {
    "id": "msChest_ch6-outer_2",
    "flag": "msChest_ch6-outer_2",
    "mapId": "ch6-outer",
    "label": "路边石根下的旧补给箱",
    "x": -12.77,
    "z": 46.2,
    "yaw": -1.178,
    "perm": null,
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "defOintment": 1
      },
      "xp": 800
    }
  },
  {
    "id": "msChest_ch6-well_1",
    "flag": "msChest_ch6-well_1",
    "mapId": "ch6-well",
    "label": "道旁遗落的行军药箱",
    "x": 19.36,
    "z": 25.58,
    "yaw": -1.374,
    "perm": null,
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "atkPowder": 1,
        "defOintment": 1
      },
      "xp": 800
    }
  },
  {
    "id": "msChest_ch6-well_2",
    "flag": "msChest_ch6-well_2",
    "mapId": "ch6-well",
    "label": "路边石根下的旧补给箱",
    "x": 19.67,
    "z": -0.87,
    "yaw": -1.374,
    "perm": null,
    "loot": {
      "potions": {
        "hpMid": 2,
        "hpBig": 1,
        "mp": 2
      },
      "buffs": {
        "defOintment": 1
      },
      "xp": 800
    }
  },
  {
    "id": "msChest_ch7-gate_1",
    "flag": "msChest_ch7-gate_1",
    "mapId": "ch7-gate",
    "label": "道旁遗落的行军药箱",
    "x": 4.81,
    "z": 59.44,
    "yaw": -1.374,
    "perm": "guardPowder",
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "defOintment": 2
      },
      "perm": "guardPowder",
      "xp": 1800
    }
  },
  {
    "id": "msChest_ch7-gate_2",
    "flag": "msChest_ch7-gate_2",
    "mapId": "ch7-gate",
    "label": "路边石根下的旧补给箱",
    "x": -16.89,
    "z": 53.87,
    "yaw": 2.945,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "giantSoup": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch7-stair_1",
    "flag": "msChest_ch7-stair_1",
    "mapId": "ch7-stair",
    "label": "道旁遗落的行军药箱",
    "x": 2.46,
    "z": 38.88,
    "yaw": -1.571,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "defOintment": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch7-stair_2",
    "flag": "msChest_ch7-stair_2",
    "mapId": "ch7-stair",
    "label": "路边石根下的旧补给箱",
    "x": 5.42,
    "z": -0.34,
    "yaw": -1.571,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "giantSoup": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch7-street_1",
    "flag": "msChest_ch7-street_1",
    "mapId": "ch7-street",
    "label": "道旁遗落的行军药箱",
    "x": 3.95,
    "z": 69.9,
    "yaw": -1.178,
    "perm": "bodyDew",
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "defOintment": 2
      },
      "perm": "bodyDew",
      "xp": 1800
    }
  },
  {
    "id": "msChest_ch7-street_2",
    "flag": "msChest_ch7-street_2",
    "mapId": "ch7-street",
    "label": "路边石根下的旧补给箱",
    "x": 7.46,
    "z": 39.04,
    "yaw": -2.16,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "giantSoup": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch8-bloodsea_1",
    "flag": "msChest_ch8-bloodsea_1",
    "mapId": "ch8-bloodsea",
    "label": "道旁遗落的行军药箱",
    "x": -40.9,
    "z": -36.56,
    "yaw": -1.963,
    "perm": "spiritDew",
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "giantSoup": 2
      },
      "perm": "spiritDew",
      "xp": 1800
    }
  },
  {
    "id": "msChest_ch8-bloodsea_2",
    "flag": "msChest_ch8-bloodsea_2",
    "mapId": "ch8-bloodsea",
    "label": "路边石根下的旧补给箱",
    "x": -24.81,
    "z": -3.73,
    "yaw": -0.196,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "focusIncense": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch8-fall_1",
    "flag": "msChest_ch8-fall_1",
    "mapId": "ch8-fall",
    "label": "道旁遗落的行军药箱",
    "x": -22.7,
    "z": -18.08,
    "yaw": -2.945,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "giantSoup": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch8-fall_2",
    "flag": "msChest_ch8-fall_2",
    "mapId": "ch8-fall",
    "label": "路边石根下的旧补给箱",
    "x": 0.07,
    "z": -19.27,
    "yaw": -2.945,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "focusIncense": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch8-stele-maze_1",
    "flag": "msChest_ch8-stele-maze_1",
    "mapId": "ch8-stele-maze",
    "label": "道旁遗落的行军药箱",
    "x": -47.02,
    "z": -52.7,
    "yaw": -0.196,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "giantSoup": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch8-stele-maze_2",
    "flag": "msChest_ch8-stele-maze_2",
    "mapId": "ch8-stele-maze",
    "label": "路边石根下的旧补给箱",
    "x": -53.25,
    "z": -33.13,
    "yaw": 1.767,
    "perm": "guardPowder",
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "focusIncense": 2
      },
      "xp": 1200,
      "perm": "guardPowder"
    }
  },
  {
    "id": "msChest_ch8-steps_1",
    "flag": "msChest_ch8-steps_1",
    "mapId": "ch8-steps",
    "label": "道旁遗落的行军药箱",
    "x": -51.07,
    "z": 7.97,
    "yaw": 2.356,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "giantSoup": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch8-steps_2",
    "flag": "msChest_ch8-steps_2",
    "mapId": "ch8-steps",
    "label": "路边石根下的旧补给箱",
    "x": -51.46,
    "z": 48.21,
    "yaw": 1.767,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "focusIncense": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch9-night_1",
    "flag": "msChest_ch9-night_1",
    "mapId": "ch9-night",
    "label": "道旁遗落的行军药箱",
    "x": -3.63,
    "z": -12.5,
    "yaw": -0.196,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "focusIncense": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch9-night_2",
    "flag": "msChest_ch9-night_2",
    "mapId": "ch9-night",
    "label": "路边石根下的旧补给箱",
    "x": 2.38,
    "z": 14.27,
    "yaw": -2.945,
    "perm": "guardPowder",
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "swiftPowder": 2
      },
      "xp": 1200,
      "perm": "guardPowder"
    }
  },
  {
    "id": "msChest_ch9-pine_1",
    "flag": "msChest_ch9-pine_1",
    "mapId": "ch9-pine",
    "label": "道旁遗落的行军药箱",
    "x": -15.85,
    "z": -16.24,
    "yaw": 2.16,
    "perm": "edgeSand",
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "focusIncense": 2
      },
      "perm": "edgeSand",
      "xp": 1800
    }
  },
  {
    "id": "msChest_ch9-pine_2",
    "flag": "msChest_ch9-pine_2",
    "mapId": "ch9-pine",
    "label": "路边石根下的旧补给箱",
    "x": -8.03,
    "z": 7.3,
    "yaw": 1.767,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "swiftPowder": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch9-well_1",
    "flag": "msChest_ch9-well_1",
    "mapId": "ch9-well",
    "label": "道旁遗落的行军药箱",
    "x": -16.26,
    "z": -6.79,
    "yaw": 1.767,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "focusIncense": 2
      },
      "xp": 1200
    }
  },
  {
    "id": "msChest_ch9-well_2",
    "flag": "msChest_ch9-well_2",
    "mapId": "ch9-well",
    "label": "路边石根下的旧补给箱",
    "x": 0.18,
    "z": -18.22,
    "yaw": 0.196,
    "perm": null,
    "loot": {
      "potions": {
        "hpBig": 2,
        "hpMid": 1,
        "mpBig": 1
      },
      "buffs": {
        "swiftPowder": 2
      },
      "xp": 1200
    }
  }
]);

export const MAP_GROUND_SUPPLIES = Object.freeze([
  {
    "id": "gsup_ch4-luanshi_1",
    "flag": "gsup_ch4-luanshi_1",
    "mapId": "ch4-luanshi",
    "kind": "pot",
    "item": "hpMid",
    "n": 2,
    "x": -2.21,
    "z": 107.55
  },
  {
    "id": "gsup_ch4-luanshi_2",
    "flag": "gsup_ch4-luanshi_2",
    "mapId": "ch4-luanshi",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": 0.87,
    "z": 87.54
  },
  {
    "id": "gsup_ch4-luanshi_3",
    "flag": "gsup_ch4-luanshi_3",
    "mapId": "ch4-luanshi",
    "kind": "pot",
    "item": "mp",
    "n": 2,
    "x": -2.8,
    "z": 97.27
  },
  {
    "id": "gsup_ch4-luanshi_4",
    "flag": "gsup_ch4-luanshi_4",
    "mapId": "ch4-luanshi",
    "kind": "buff",
    "item": "giantSoup",
    "n": 1,
    "x": 6.25,
    "z": 75.36
  },
  {
    "id": "gsup_ch4-qingshan_1",
    "flag": "gsup_ch4-qingshan_1",
    "mapId": "ch4-qingshan",
    "kind": "pot",
    "item": "hpMid",
    "n": 2,
    "x": -20.57,
    "z": 85.94
  },
  {
    "id": "gsup_ch4-qingshan_2",
    "flag": "gsup_ch4-qingshan_2",
    "mapId": "ch4-qingshan",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": 14.66,
    "z": 69.2
  },
  {
    "id": "gsup_ch4-qingshan_3",
    "flag": "gsup_ch4-qingshan_3",
    "mapId": "ch4-qingshan",
    "kind": "pot",
    "item": "mp",
    "n": 2,
    "x": -18.98,
    "z": 67.93
  },
  {
    "id": "gsup_ch4-qingshan_4",
    "flag": "gsup_ch4-qingshan_4",
    "mapId": "ch4-qingshan",
    "kind": "buff",
    "item": "atkPowder",
    "n": 1,
    "x": 16.02,
    "z": 54.28
  },
  {
    "id": "gsup_ch4-tingfeng_1",
    "flag": "gsup_ch4-tingfeng_1",
    "mapId": "ch4-tingfeng",
    "kind": "pot",
    "item": "hpMid",
    "n": 2,
    "x": -4.63,
    "z": 75.03
  },
  {
    "id": "gsup_ch4-tingfeng_2",
    "flag": "gsup_ch4-tingfeng_2",
    "mapId": "ch4-tingfeng",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -3.62,
    "z": 86.93
  },
  {
    "id": "gsup_ch4-tingfeng_3",
    "flag": "gsup_ch4-tingfeng_3",
    "mapId": "ch4-tingfeng",
    "kind": "pot",
    "item": "mp",
    "n": 2,
    "x": 2.06,
    "z": 81.46
  },
  {
    "id": "gsup_ch4-tingfeng_4",
    "flag": "gsup_ch4-tingfeng_4",
    "mapId": "ch4-tingfeng",
    "kind": "buff",
    "item": "giantSoup",
    "n": 1,
    "x": 2.38,
    "z": 65.35
  },
  {
    "id": "gsup_ch5-market-a_1",
    "flag": "gsup_ch5-market-a_1",
    "mapId": "ch5-market-a",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": -4.56,
    "z": 90.11
  },
  {
    "id": "gsup_ch5-market-a_2",
    "flag": "gsup_ch5-market-a_2",
    "mapId": "ch5-market-a",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -9.77,
    "z": 96.27
  },
  {
    "id": "gsup_ch5-market-a_3",
    "flag": "gsup_ch5-market-a_3",
    "mapId": "ch5-market-a",
    "kind": "pot",
    "item": "mp",
    "n": 2,
    "x": -10.2,
    "z": 69.95
  },
  {
    "id": "gsup_ch5-market-a_4",
    "flag": "gsup_ch5-market-a_4",
    "mapId": "ch5-market-a",
    "kind": "buff",
    "item": "defOintment",
    "n": 1,
    "x": -5.37,
    "z": 72.8
  },
  {
    "id": "gsup_ch5-market-b_1",
    "flag": "gsup_ch5-market-b_1",
    "mapId": "ch5-market-b",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": 7.27,
    "z": 101.81
  },
  {
    "id": "gsup_ch5-market-b_2",
    "flag": "gsup_ch5-market-b_2",
    "mapId": "ch5-market-b",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -6.16,
    "z": 96.05
  },
  {
    "id": "gsup_ch5-market-b_3",
    "flag": "gsup_ch5-market-b_3",
    "mapId": "ch5-market-b",
    "kind": "pot",
    "item": "mp",
    "n": 2,
    "x": 5.4,
    "z": 95.7
  },
  {
    "id": "gsup_ch5-market-b_4",
    "flag": "gsup_ch5-market-b_4",
    "mapId": "ch5-market-b",
    "kind": "buff",
    "item": "defOintment",
    "n": 1,
    "x": 6.65,
    "z": 65.02
  },
  {
    "id": "gsup_ch5-nightroad_1",
    "flag": "gsup_ch5-nightroad_1",
    "mapId": "ch5-nightroad",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": 14.54,
    "z": 89.64
  },
  {
    "id": "gsup_ch5-nightroad_2",
    "flag": "gsup_ch5-nightroad_2",
    "mapId": "ch5-nightroad",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -2.26,
    "z": 80.36
  },
  {
    "id": "gsup_ch5-nightroad_3",
    "flag": "gsup_ch5-nightroad_3",
    "mapId": "ch5-nightroad",
    "kind": "pot",
    "item": "mp",
    "n": 2,
    "x": -7.09,
    "z": 76.8
  },
  {
    "id": "gsup_ch5-nightroad_4",
    "flag": "gsup_ch5-nightroad_4",
    "mapId": "ch5-nightroad",
    "kind": "buff",
    "item": "defOintment",
    "n": 1,
    "x": 21.12,
    "z": 73.23
  },
  {
    "id": "gsup_ch6-cloudroad_1",
    "flag": "gsup_ch6-cloudroad_1",
    "mapId": "ch6-cloudroad",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": -2.82,
    "z": 83.28
  },
  {
    "id": "gsup_ch6-cloudroad_2",
    "flag": "gsup_ch6-cloudroad_2",
    "mapId": "ch6-cloudroad",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": 3.8,
    "z": 92.83
  },
  {
    "id": "gsup_ch6-cloudroad_3",
    "flag": "gsup_ch6-cloudroad_3",
    "mapId": "ch6-cloudroad",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": 2.89,
    "z": 69.35
  },
  {
    "id": "gsup_ch6-cloudroad_4",
    "flag": "gsup_ch6-cloudroad_4",
    "mapId": "ch6-cloudroad",
    "kind": "buff",
    "item": "giantSoup",
    "n": 1,
    "x": -2.04,
    "z": 60.25
  },
  {
    "id": "gsup_ch6-inner_1",
    "flag": "gsup_ch6-inner_1",
    "mapId": "ch6-inner",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": -7.98,
    "z": 57.49
  },
  {
    "id": "gsup_ch6-inner_2",
    "flag": "gsup_ch6-inner_2",
    "mapId": "ch6-inner",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -2.89,
    "z": 57.52
  },
  {
    "id": "gsup_ch6-inner_3",
    "flag": "gsup_ch6-inner_3",
    "mapId": "ch6-inner",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -9.29,
    "z": 37.55
  },
  {
    "id": "gsup_ch6-inner_4",
    "flag": "gsup_ch6-inner_4",
    "mapId": "ch6-inner",
    "kind": "buff",
    "item": "giantSoup",
    "n": 1,
    "x": -10.5,
    "z": 32.23
  },
  {
    "id": "gsup_ch6-outer_1",
    "flag": "gsup_ch6-outer_1",
    "mapId": "ch6-outer",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": 8.98,
    "z": 74.08
  },
  {
    "id": "gsup_ch6-outer_2",
    "flag": "gsup_ch6-outer_2",
    "mapId": "ch6-outer",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -9.09,
    "z": 45.42
  },
  {
    "id": "gsup_ch6-outer_3",
    "flag": "gsup_ch6-outer_3",
    "mapId": "ch6-outer",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -6.45,
    "z": 74.9
  },
  {
    "id": "gsup_ch6-outer_4",
    "flag": "gsup_ch6-outer_4",
    "mapId": "ch6-outer",
    "kind": "buff",
    "item": "giantSoup",
    "n": 1,
    "x": 22.7,
    "z": 24.18
  },
  {
    "id": "gsup_ch6-well_1",
    "flag": "gsup_ch6-well_1",
    "mapId": "ch6-well",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": 20.19,
    "z": 9.07
  },
  {
    "id": "gsup_ch6-well_2",
    "flag": "gsup_ch6-well_2",
    "mapId": "ch6-well",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": 20.01,
    "z": -2.55
  },
  {
    "id": "gsup_ch6-well_3",
    "flag": "gsup_ch6-well_3",
    "mapId": "ch6-well",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -8.47,
    "z": -6.38
  },
  {
    "id": "gsup_ch6-well_4",
    "flag": "gsup_ch6-well_4",
    "mapId": "ch6-well",
    "kind": "buff",
    "item": "giantSoup",
    "n": 1,
    "x": -19.33,
    "z": -7.64
  },
  {
    "id": "gsup_ch7-gate_1",
    "flag": "gsup_ch7-gate_1",
    "mapId": "ch7-gate",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": 6.98,
    "z": 58.5
  },
  {
    "id": "gsup_ch7-gate_2",
    "flag": "gsup_ch7-gate_2",
    "mapId": "ch7-gate",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": 13.21,
    "z": 58
  },
  {
    "id": "gsup_ch7-gate_3",
    "flag": "gsup_ch7-gate_3",
    "mapId": "ch7-gate",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -14.74,
    "z": 56.54
  },
  {
    "id": "gsup_ch7-gate_4",
    "flag": "gsup_ch7-gate_4",
    "mapId": "ch7-gate",
    "kind": "buff",
    "item": "focusIncense",
    "n": 1,
    "x": 10.53,
    "z": 13.58
  },
  {
    "id": "gsup_ch7-stair_1",
    "flag": "gsup_ch7-stair_1",
    "mapId": "ch7-stair",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": -6.6,
    "z": 14.8
  },
  {
    "id": "gsup_ch7-stair_2",
    "flag": "gsup_ch7-stair_2",
    "mapId": "ch7-stair",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -4.67,
    "z": 21.8
  },
  {
    "id": "gsup_ch7-stair_3",
    "flag": "gsup_ch7-stair_3",
    "mapId": "ch7-stair",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -9.73,
    "z": 4.05
  },
  {
    "id": "gsup_ch7-stair_4",
    "flag": "gsup_ch7-stair_4",
    "mapId": "ch7-stair",
    "kind": "buff",
    "item": "focusIncense",
    "n": 1,
    "x": -4.25,
    "z": 4.03
  },
  {
    "id": "gsup_ch7-street_1",
    "flag": "gsup_ch7-street_1",
    "mapId": "ch7-street",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": 2.77,
    "z": 81.22
  },
  {
    "id": "gsup_ch7-street_2",
    "flag": "gsup_ch7-street_2",
    "mapId": "ch7-street",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -5.79,
    "z": 57.35
  },
  {
    "id": "gsup_ch7-street_3",
    "flag": "gsup_ch7-street_3",
    "mapId": "ch7-street",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": 11.83,
    "z": 36.78
  },
  {
    "id": "gsup_ch7-street_4",
    "flag": "gsup_ch7-street_4",
    "mapId": "ch7-street",
    "kind": "buff",
    "item": "focusIncense",
    "n": 1,
    "x": -3.86,
    "z": 26.33
  },
  {
    "id": "gsup_ch8-bloodsea_1",
    "flag": "gsup_ch8-bloodsea_1",
    "mapId": "ch8-bloodsea",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": 6.51,
    "z": 28.62
  },
  {
    "id": "gsup_ch8-bloodsea_2",
    "flag": "gsup_ch8-bloodsea_2",
    "mapId": "ch8-bloodsea",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -33.71,
    "z": -11.58
  },
  {
    "id": "gsup_ch8-bloodsea_3",
    "flag": "gsup_ch8-bloodsea_3",
    "mapId": "ch8-bloodsea",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -26.71,
    "z": -24.06
  },
  {
    "id": "gsup_ch8-bloodsea_4",
    "flag": "gsup_ch8-bloodsea_4",
    "mapId": "ch8-bloodsea",
    "kind": "buff",
    "item": "swiftPowder",
    "n": 1,
    "x": -30.8,
    "z": -19.1
  },
  {
    "id": "gsup_ch8-fall_1",
    "flag": "gsup_ch8-fall_1",
    "mapId": "ch8-fall",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": -20.2,
    "z": -3.3
  },
  {
    "id": "gsup_ch8-fall_2",
    "flag": "gsup_ch8-fall_2",
    "mapId": "ch8-fall",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -24,
    "z": -6.7
  },
  {
    "id": "gsup_ch8-fall_3",
    "flag": "gsup_ch8-fall_3",
    "mapId": "ch8-fall",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -15.43,
    "z": 3.74
  },
  {
    "id": "gsup_ch8-fall_4",
    "flag": "gsup_ch8-fall_4",
    "mapId": "ch8-fall",
    "kind": "buff",
    "item": "swiftPowder",
    "n": 1,
    "x": -24.58,
    "z": -18.89
  },
  {
    "id": "gsup_ch8-stele-maze_1",
    "flag": "gsup_ch8-stele-maze_1",
    "mapId": "ch8-stele-maze",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": -53.34,
    "z": -51.52
  },
  {
    "id": "gsup_ch8-stele-maze_2",
    "flag": "gsup_ch8-stele-maze_2",
    "mapId": "ch8-stele-maze",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -53.72,
    "z": -45.51
  },
  {
    "id": "gsup_ch8-stele-maze_3",
    "flag": "gsup_ch8-stele-maze_3",
    "mapId": "ch8-stele-maze",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -53.72,
    "z": -23.29
  },
  {
    "id": "gsup_ch8-stele-maze_4",
    "flag": "gsup_ch8-stele-maze_4",
    "mapId": "ch8-stele-maze",
    "kind": "buff",
    "item": "swiftPowder",
    "n": 1,
    "x": -48.03,
    "z": -22.87
  },
  {
    "id": "gsup_ch8-steps_1",
    "flag": "gsup_ch8-steps_1",
    "mapId": "ch8-steps",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": -49.02,
    "z": -9.49
  },
  {
    "id": "gsup_ch8-steps_2",
    "flag": "gsup_ch8-steps_2",
    "mapId": "ch8-steps",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -48.31,
    "z": 31.34
  },
  {
    "id": "gsup_ch8-steps_3",
    "flag": "gsup_ch8-steps_3",
    "mapId": "ch8-steps",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -53.51,
    "z": -0.01
  },
  {
    "id": "gsup_ch8-steps_4",
    "flag": "gsup_ch8-steps_4",
    "mapId": "ch8-steps",
    "kind": "buff",
    "item": "swiftPowder",
    "n": 1,
    "x": -53.89,
    "z": 41.62
  },
  {
    "id": "gsup_ch9-night_1",
    "flag": "gsup_ch9-night_1",
    "mapId": "ch9-night",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": -15.92,
    "z": -7.63
  },
  {
    "id": "gsup_ch9-night_2",
    "flag": "gsup_ch9-night_2",
    "mapId": "ch9-night",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": 0.84,
    "z": 13.79
  },
  {
    "id": "gsup_ch9-night_3",
    "flag": "gsup_ch9-night_3",
    "mapId": "ch9-night",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": 14.26,
    "z": 13.16
  },
  {
    "id": "gsup_ch9-night_4",
    "flag": "gsup_ch9-night_4",
    "mapId": "ch9-night",
    "kind": "buff",
    "item": "cleansePowder",
    "n": 1,
    "x": -15.7,
    "z": 0.4
  },
  {
    "id": "gsup_ch9-pine_1",
    "flag": "gsup_ch9-pine_1",
    "mapId": "ch9-pine",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": -17.09,
    "z": -4.48
  },
  {
    "id": "gsup_ch9-pine_2",
    "flag": "gsup_ch9-pine_2",
    "mapId": "ch9-pine",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -14.26,
    "z": -14.76
  },
  {
    "id": "gsup_ch9-pine_3",
    "flag": "gsup_ch9-pine_3",
    "mapId": "ch9-pine",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -12.89,
    "z": -23.46
  },
  {
    "id": "gsup_ch9-pine_4",
    "flag": "gsup_ch9-pine_4",
    "mapId": "ch9-pine",
    "kind": "buff",
    "item": "cleansePowder",
    "n": 1,
    "x": -20.87,
    "z": 1.87
  },
  {
    "id": "gsup_ch9-well_1",
    "flag": "gsup_ch9-well_1",
    "mapId": "ch9-well",
    "kind": "pot",
    "item": "hpBig",
    "n": 1,
    "x": -19.4,
    "z": 9.9
  },
  {
    "id": "gsup_ch9-well_2",
    "flag": "gsup_ch9-well_2",
    "mapId": "ch9-well",
    "kind": "pot",
    "item": "hp",
    "n": 2,
    "x": -18.1,
    "z": 17.4
  },
  {
    "id": "gsup_ch9-well_3",
    "flag": "gsup_ch9-well_3",
    "mapId": "ch9-well",
    "kind": "pot",
    "item": "mpBig",
    "n": 1,
    "x": -10.87,
    "z": -18.22
  },
  {
    "id": "gsup_ch9-well_4",
    "flag": "gsup_ch9-well_4",
    "mapId": "ch9-well",
    "kind": "buff",
    "item": "cleansePowder",
    "n": 1,
    "x": -5.3,
    "z": 18
  }
]);

const CHEST_BY_ID = new Map(MAP_SUPPLY_CHESTS.map((c) => [c.id, c]));

export function getMapSupplyChest(id) {
  return CHEST_BY_ID.get(id) || null;
}

const _chestsByMap = new Map();
for (const c of MAP_SUPPLY_CHESTS) {
  let arr = _chestsByMap.get(c.mapId);
  if (!arr) { arr = []; _chestsByMap.set(c.mapId, arr); }
  arr.push(c);
}

export function mapSupplyChestsForMap(mapId) {
  const arr = _chestsByMap.get(mapId);
  return arr ? arr.slice() : []; // 预索引 O(1) 查询，返回浅拷贝防调用方修改顺序污染缓存
}

export function mapGroundSuppliesForMap(mapId) {
  return MAP_GROUND_SUPPLIES.filter((s) => s.mapId === mapId);
}
