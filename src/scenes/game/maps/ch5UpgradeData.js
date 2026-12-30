import { placeOnRoute, routeFrameAt } from './kit/ch5Network';

/**
 * 第五章建模升级：新增落地道具、石月亮门、自定义结构碰撞盒与「剧情站位锚点」纯数据。
 * - 不含任何剧情文案逻辑（剧情由后续任务挂载到 CH5_STORY_SPOTS）；
 * - 所有落地大件都有 1:1 碰撞（PROPS 的 block 圆 / EXTRA_CIRCLES 圆 / EXTRA_OBBS 方盒 / 月门双柱盒）；
 * - 柜面摆件 TABLE_PROPS 摆在摊位 OBB footprint 内的柜台面上（柜面高 0.863m），不占地面、不另加碰撞。
 */

/** 石月亮门跨路框：局部 X 沿路线法线（横跨路），局部 Z 沿路切向。 */
export function moonGateOnRoute(route, t, scale = 1.2, tint = '#b3a892') {
  const f = routeFrameAt(route, t);
  const yaw = Math.atan2(-f.nz, f.nx);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const pillars = [-1, 1].map((sgn) => {
    const lx = sgn * 1.25 * scale;
    return {
      x: f.x + c * lx,
      z: f.z - s * lx,
      yaw,
      hw: 0.25 * scale,
      hd: 0.25 * scale,
    };
  });
  return {
    id: 'stoneMoonGate',
    x: f.x,
    z: f.z,
    yaw,
    scale,
    tint,
    pillars,
  };
}

export function moonGateBoxes(gates = []) {
  return gates.flatMap((g) => g.pillars || []);
}

/** 夜路（ch5-nightroad）新增落地 GLB 道具 */
export function nightroadExtra(ROUTES) {
  const props = [
    // 落地火盆（带火苗模型 + 场景另配暖光/蒸汽）
    { id: 'standingBrazier', x: -7.8, z: 75.5, yaw: 0.3, scale: 0.66, block: 0.36 },
    { id: 'standingBrazier', x: 9.0, z: 77.0, yaw: 1.1, scale: 0.66, block: 0.36 },
    { id: 'standingBrazier', x: -7.6, z: 40.5, yaw: 0.7, scale: 0.64, block: 0.35 },
    { id: 'standingBrazier', x: -8.5, z: -20.5, yaw: 0.2, scale: 0.64, block: 0.35 },
    { id: 'standingBrazier', x: -8.8, z: -75.5, yaw: 0.4, scale: 0.68, block: 0.36 },
    { id: 'standingBrazier', x: 4.8, z: -77.5, yaw: -0.4, scale: 0.68, block: 0.36 },
    { id: 'standingBrazier', x: -9.42, z: 3.94, yaw: 0.8, scale: 0.62, block: 0.34 },
    // 麻袋与货箱
    { id: 'hempSack', x: 10.8, z: 70.5, yaw: 0.5, scale: 0.86, block: 0.32 },
    { id: 'hempSack', x: 11.5, z: 71.25, yaw: 1.4, scale: 0.8, block: 0.3 },
    { id: 'marketCrate', x: 11.8, z: 69.35, yaw: 0.2, scale: 0.95, block: 0.42 },
    { id: 'marketCrate', x: -8.5, z: -34.0, yaw: 0.7, scale: 0.95, block: 0.42 },
    { id: 'hempSack', x: -9.35, z: -33.4, yaw: 0.3, scale: 0.84, block: 0.3 },
    // 伞与杂货
    { id: 'paperUmbrella', x: 17.5, z: 53.0, yaw: 0.6, scale: 1.45, block: 0.22 },
    { id: 'paperUmbrella', x: -12.5, z: -15.0, yaw: -0.4, scale: 1.4, block: 0.22 },
  ];
  return {
    props,
    moonGates: [],
    extraCircles: [
      // 南端来路被夜雾与落石封住的塌石墩（在 t=0 采样点 (16,108) 以南 3m 外，不碰路线）
      { x: 12.7, z: 111.15, r: 0.72 },
      { x: 15.1, z: 111.25, r: 0.8 },
      { x: 17.5, z: 111.15, r: 0.72 },
    ],
    extraObbs: [],
  };
}

/** 岁街（ch5-market-a）新增落地 GLB 道具与月洞门 */
export function marketAExtra(ROUTES) {
  const props = [
    { id: 'standingBrazier', x: 7.0, z: 48.0, yaw: 0.4, scale: 0.64, block: 0.35 },
    { id: 'standingBrazier', x: -7.4, z: 22.0, yaw: 1.2, scale: 0.64, block: 0.35 },
    { id: 'standingBrazier', x: 7.2, z: -38.0, yaw: 0.8, scale: 0.64, block: 0.35 },
    { id: 'standingBrazier', x: -6.8, z: -72.0, yaw: 0.2, scale: 0.64, block: 0.35 },
    // 院子里的粮袋木箱
    { id: 'hempSack', x: 12.4, z: 27.0, yaw: 0.3, scale: 0.86, block: 0.32 },
    { id: 'hempSack', x: 13.25, z: 27.9, yaw: 1.2, scale: 0.82, block: 0.3 },
    { id: 'marketCrate', x: 14.5, z: 26.2, yaw: 0.15, scale: 0.95, block: 0.42 },
    { id: 'hempSack', x: -36.5, z: 28.5, yaw: 0.8, scale: 0.86, block: 0.32 },
    { id: 'hempSack', x: -35.6, z: 29.65, yaw: 0.1, scale: 0.82, block: 0.3 },
    { id: 'marketCrate', x: -35.5, z: 27.35, yaw: 0.4, scale: 0.92, block: 0.42 },
    { id: 'marketCrate', x: 19.5, z: -41.5, yaw: 0.5, scale: 0.95, block: 0.42 },
    { id: 'marketCrate', x: 20.55, z: -42.2, yaw: 1.1, scale: 0.88, block: 0.4 },
    // 纸货/杂货卷轴架
    { id: 'scrollRack', x: 14.5, z: -40.0, yaw: 0.6, scale: 0.82, block: 0.58 },
    { id: 'scrollRack', x: -28.5, z: 30.5, yaw: -0.4, scale: 0.82, block: 0.58 },
  ];
  // 无名巷口月洞门（实测 5 条横向车道全部畅通）
  const moonGates = [moonGateOnRoute(ROUTES.dark, 0.04, 1.2, '#b3a892')];
  // 木牌堆碰撞圆（位置与 ch5StoryDressing 无名巷木牌堆一致）
  const extraCircles = [
    { x: 8.5, z: -43.5, r: 0.85 },
    { x: 21.0, z: -17.0, r: 0.8 },
  ];
  return {
    props,
    moonGates,
    extraCircles,
    extraObbs: [],
  };
}

/** 灯街 / 纸街 / 食街（ch5-market-b）新增落地 GLB 道具 */
export function marketBExtra(ROUTES) {
  // 灯街宫灯柱（贴路缘 inset 0.28，避开摊面与路心，交替左右）
  const lanternPostSpots = [];
  const zs = [98, 88, 80, 71, 64];
  zs.forEach((z, i) => {
    const p = placeOnRoute(ROUTES.main, { z, side: i % 2 === 0 ? -1 : 1, inset: 0.28 });
    lanternPostSpots.push({ x: p.x, z: p.z, yaw: p.yaw, z0: z, side: i % 2 === 0 ? -1 : 1 });
  });

  const props = [
    // 食街大炭火汤锅（每两座一组，配大蒸汽）
    { id: 'soupCauldron', x: 12.0, z: -24.0, yaw: 0.3, scale: 0.9, block: 0.68 },
    { id: 'soupCauldron', x: 13.85, z: -24.6, yaw: 1.1, scale: 0.88, block: 0.66 },
    { id: 'soupCauldron', x: 30.0, z: -14.0, yaw: 2.0, scale: 0.9, block: 0.68 },
    { id: 'soupCauldron', x: 31.3, z: -15.15, yaw: 0.5, scale: 0.88, block: 0.66 },
    // 米面麻袋
    { id: 'hempSack', x: 10.4, z: -24.9, yaw: 0.4, scale: 0.88, block: 0.3 },
    { id: 'hempSack', x: 14.8, z: -23.3, yaw: 1.5, scale: 0.84, block: 0.3 },
    { id: 'hempSack', x: 29.1, z: -13.0, yaw: 0.9, scale: 0.88, block: 0.3 },
    { id: 'marketCrate', x: 14.85, z: -25.2, yaw: 0.3, scale: 0.92, block: 0.4 },
    { id: 'marketCrate', x: 31.9, z: -13.8, yaw: 0.6, scale: 0.92, block: 0.4 },
    // 纸街旧信卷轴架（西侧纸坊院边）
    { id: 'scrollRack', x: -8.8, z: 12.5, yaw: 1.3, scale: 0.82, block: 0.58 },
    { id: 'scrollRack', x: -8.5, z: 36.5, yaw: 1.4, scale: 0.82, block: 0.58 },
    { id: 'scrollRack', x: -8.49, z: 51.44, yaw: 1.5, scale: 0.82, block: 0.58 },
    { id: 'scrollRack', x: -11.67, z: 42.42, yaw: 0.3, scale: 0.78, block: 0.55 },
  ];

  // 贪寿客独桌（茶摊旁线索 B：一碗没喝的热汤 + 散落木牌）走自定义合批几何 + OBB 碰撞
  const greedTables = [
    { x: 17.5, z: -30.5, yaw: 0.45 },
  ];
  const extraObbs = greedTables.map((t) => ({ x: t.x, z: t.z, yaw: t.yaw, hw: 0.62, hd: 0.46 }));

  const extraCircles = [
    ...lanternPostSpots.map((p) => ({ x: p.x, z: p.z, r: 0.2 })),
  ];

  return {
    props,
    moonGates: [],
    extraCircles,
    extraObbs,
    lanternPostSpots,
    greedTables,
  };
}

/**
 * 剧情站位锚点（供补剧情时直接 import 用作热点坐标 / NPC 立牌锚点）。
 * 每个坐标均已验证：在可走面（edgeOver < -0.5）、resolve 不推人、不压 leave 触发盒、不靠 land 落点太近。
 */
export const CH5_STORY_SPOTS = {
  'ch5-nightroad': {
    roadStart: { id: 'roadStart', label: '夜路栈道起点', x: 14.5, z: 96.2, reach: 3.2, note: '道人御剑送抵后的夜路同行开场（服丹药力护持）' },
    lostRoad: { id: 'lostRoad', label: '山道岔口', x: 6, z: 84, reach: 3.2, note: '云雾岔口晚宁多照应小武、并肩往灯市走' },
    viewCloud: { id: 'viewCloud', label: '观云台·望云海夜市', x: -65, z: 60, reach: 3.4, note: '第一次望见夜市暖灯带 / 远望天都峰尖顶' },
    entranceBoard: { id: 'entranceBoard', label: '读入口旧木牌', x: -6.5, z: -73.5, reach: 3.0, note: '读「不问来处/不问归处/只问价/收……」木牌' },
    marketApproach: { id: 'marketApproach', label: '云海夜市入口', x: -2, z: -82.5, reach: 3.4, note: 'CH05_found_market 节点' },
    nightTeaKeeper: { id: 'nightTeaKeeper', label: '守茶秦伯', x: 13.19, z: 103.83, reach: 2.8, npcAnchor: { x: 11.62, z: 104.12, yaw: 1.749 }, note: '新增市井 NPC：讲五十年前十二灯传闻' },
    lampMother: { id: 'lampMother', label: '芸娘', x: 9.68, z: 92.18, reach: 2.8, npcAnchor: { x: 8.21, z: 92.8, yaw: 1.969 }, note: '新增市井 NPC：守灯户家眷讲红漆喜帖与火引未回' },
    roadPorter: { id: 'roadPorter', label: '脚夫老邱', x: 8.68, z: 81.03, reach: 2.8, npcAnchor: { x: 10.03, z: 80.17, yaw: -1.005 }, note: '新增市井 NPC：挑炭脚夫讲五条街走法' },
  },
  'ch5-market-a': {
    suiVendor: { id: 'suiVendor', label: '岁摊摊主', x: -1.2, z: 87.71, reach: 2.8, note: '「岁」是什么对话（CH05_learn_sui）', npcAnchor: { x: -3.44, z: 87.35, yaw: 1.41 } },
    suiVendorAlt: { id: 'suiVendorAlt', label: '卖「一刻」的摊主', x: 0.65, z: 6.18, reach: 2.8, note: '摊主群像：一刻岁' },
    suiHalfYear: { id: 'suiHalfYear', label: '卖「半年」的摊主', x: 2.54, z: 86.17, reach: 2.8, note: '摊主群像：半年岁' },
    wanTag: { id: 'wanTag', label: '「晚……」木牌', x: 2.4, z: -54, reach: 3.2, note: 'CH05_saw_wan_tag 晚宁停步看木牌' },
    childIntro: { id: 'childIntro', label: '无名巷口·捡岁的孩子', x: 9.07, z: -4.96, reach: 3.0, note: 'CH05_met_child 孩子捡岁登场过场触发位（月洞门内）' },
    childTalk: { id: 'childTalk', label: '与卖岁的孩子对话', x: 10.0, z: -11.0, reach: 2.8, note: '名字/饿的人/魂饥镜像/赎岁契/归途问价', npcAnchor: { x: 11.5, z: -12.5, yaw: -2.35 } },
    tagPile: { id: 'tagPile', label: '无名木牌堆', x: 7.2, z: -42.5, reach: 2.8, note: '5.3 无名巷旧木牌堆环境旁白' },
    redStringJarLid: { id: 'jarLidClue', label: '巷口碎罐耳与碎岁签', x: -2.2, z: -4.2, reach: 2.2, note: '支线线索 C：沾红绳碎罐耳断茬与婆婆陶罐缺口对应' },
    emptyStall: { id: 'emptyStall', label: '空摊「等」字木牌', x: 7.4, z: -32.0, reach: 2.8, note: '4.4 无名巷空摊「等」字牌与旧铜钱' },
    orphanSui: { id: 'orphanSui', label: '无主之岁', x: -32.0, z: 56.0, reach: 2.4, note: '环境偶遇：触碰无主之岁（鞋/木门/热汤/回来就好）' },
    viewCloud: { id: 'viewCloud', label: '街尾看云·青芜望云', x: 4.8, z: -88.5, reach: 3.0, note: 'CH05_qingwu_wish 青芜的愿望：云海边' },
    pactScribe: { id: 'pactScribe', label: '贺先生', x: 3.74, z: 89.61, reach: 2.8, npcAnchor: { x: 5.32, z: 89.86, yaw: -1.727 }, note: '新增市井 NPC：识契账房讲木牌背面小字' },
    teaGrannyA: { id: 'teaGrannyA', label: '卖茶三嫂', x: -2.95, z: 48.35, reach: 2.8, npcAnchor: { x: -4.54, z: 48.19, yaw: 1.473 }, note: '新增市井 NPC：卖茶妇人讲夜市闲话与断红绳' },
    suiWanderer: { id: 'suiWanderer', label: '拾岁老蒲', x: 3.04, z: -3.97, reach: 2.8, npcAnchor: { x: 4.62, z: -4.23, yaw: -1.413 }, note: '新增市井 NPC：拿记忆换跌打药的拾荒人' },
    lanternWeaver: { id: 'lanternWeaver', label: '扎灯阿篾', x: 22.16, z: 60.5, reach: 2.8, npcAnchor: { x: 21.84, z: 58.94, yaw: 0.204 }, note: '新增市井 NPC：编灯妇人指灯街方向与婆婆来历' },
    emptyStallLady: { id: 'emptyStallLady', label: '守摊阿葵', x: 13.4, z: -32.5, reach: 2.8, npcAnchor: { x: 14.9, z: -32.5, yaw: -1.571 }, note: '新增市井 NPC：空摊「等」字牌旁苦等送帖丈夫' },
    streetCryA: { id: 'streetCryA', label: '街角换岁的人', x: 52.05, z: 24.29, reach: 2.8, note: '街景旁白：拿记忆换岁后街角哭笑的人' },
    streetTagShadow: { id: 'streetTagShadow', label: '替人看摊的淡影', x: -20.46, z: 63.49, reach: 2.8, note: '街景旁白：跟在岁牌后面的淡影' },
  },
  'ch5-market-b': {
    lampGranny: { id: 'lampGranny', label: '掌灯婆婆·旧梦灯摊', x: -65.8, z: 9.0, reach: 2.8, note: '支线一「丢失的七岁」接取与交付', npcAnchor: { x: -69.6, z: 7.53, yaw: 2.0 } },
    redString: { id: 'redString', label: '被扯断的旧红绳', x: -67.8, z: 6.2, reach: 2.2, note: '支线线索 A：婆婆摊前地面断红绳' },
    hotSoup: { id: 'hotSoup', label: '食街热汤摊', x: -2.23, z: -26.11, reach: 2.8, note: '5.1 看热汤（想不起来的事不换）' },
    hotSoupAlt: { id: 'hotSoupAlt', label: '食街环圈汤摊', x: 26.65, z: -4.01, reach: 2.8, note: '食街热汤摊主询问支线线索 B' },
    greedSeat: { id: 'greedSeat', label: '茶摊旁贪寿客座位与对话', x: 15.8, z: -29.2, reach: 2.8, note: '支线线索 B 与支线二：贪寿客独桌、没喝的热汤与散落木牌', npcAnchor: { x: 16.64, z: -29.86, yaw: -1.2 } },
    letterStall: { id: 'letterStall', label: '纸街未寄出的信摊', x: -2.8, z: 56.0, reach: 2.8, note: '5.2 看信摊（拿一句没说出口的话换）' },
    paintingStall: { id: 'paintingStall', label: '纸街旧画摊', x: -2.2, z: 28.0, reach: 2.8, note: '4.3 未画完的画：青芜「后面还能自己添」' },
    viewCloud: { id: 'viewCloud', label: '云海边看云', x: -62.5, z: 4.5, reach: 3.2, note: '5.4 街尾看云海与远山尖顶' },
    lookBack: { id: 'lookBack', label: '回望夜市处', x: -3.5, z: -100.0, reach: 3.2, note: '第 18 节隐藏黑雾：夜市被云海吞回、余光一缕黑雾' },
    exitStele: { id: 'exitStele', label: '「天都峰」旧石碑', x: 1.8, z: -105.0, reach: 3.0, note: '第 19 节离开夜市向天都峰（CH05_child_last_words / 章节字幕）' },
    lampMender: { id: 'lampMender', label: '守火鲁伯', x: -5.91, z: 107.18, reach: 2.8, npcAnchor: { x: -7.51, z: 107.18, yaw: 1.571 }, note: '新增市井 NPC：守火老人讲贪寿客雨夜前史' },
    paperKiteMan: { id: 'paperKiteMan', label: '文先生', x: -4.45, z: 53.19, reach: 2.8, npcAnchor: { x: -6.02, z: 53.5, yaw: 1.764 }, note: '新增市井 NPC：抄愿先生谈纸鸢与字句' },
    marketWatchman: { id: 'marketWatchman', label: '执铃更伯', x: -3.98, z: -20.73, reach: 2.8, npcAnchor: { x: -5.58, z: -20.8, yaw: 1.53 }, note: '新增市井 NPC：讲夜市三条铁规（强夺反噬来源）' },
    roadSeller: { id: 'roadSeller', label: '卖路石伯', x: -26.42, z: 45.88, reach: 2.8, npcAnchor: { x: -27.17, z: 47.3, yaw: 2.654 }, note: '新增市井 NPC：卖「没走完的路」的摊主' },
    foodElder: { id: 'foodElder', label: '独食温伯', x: 19.54, z: -3.32, reach: 2.8, npcAnchor: { x: 21.04, z: -3.32, yaw: -1.571 }, note: '新增市井 NPC：食街独喝白汤的老人' },
    emptyLantern: { id: 'emptyLantern', label: '一排空灯壳', x: -50.41, z: -19.6, reach: 2.8, note: '街景旁白：留给未归人的空灯壳' },
    soupPrice: { id: 'soupPrice', label: '只卖一口热汤的摊子', x: 37.77, z: -17.15, reach: 2.8, note: '街景旁白：吃饱了就不想家了' },
  },
};
