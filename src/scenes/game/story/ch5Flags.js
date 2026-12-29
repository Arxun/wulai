/**
 * 第五程（云海夜市）剧情旗标集中登记表。
 * - script.js 的 FLAG_KEYS 自动包含这里的键，可在 ch5.json 的 set / when 里直接使用；
 * - chapter1.js 把 CH5_FLAG_DEFAULTS 合入 chapter 初始值、重置与 CHAPTER_SAVE_KEYS（自动存档/读档）；
 * - 布尔旗标只能 set true/false、用 when.flag / flagNot 判断；
 * - 字符串旗标（CH05_side_seven / CH05_side_greed）只能 set 允许枚举值，用 when.flagEq / flagNe 判等，
 *   checkScript 会直接拦截「对字符串旗标用 flag 真值判断」或写错枚举值。
 */

export const CH5_BOOL_FLAGS = [
  // 大纲主线旗标
  'CH05_found_market',
  'CH05_learn_sui',
  'CH05_qingwu_wish',
  'CH05_met_child',
  'CH05_saw_wan_tag',
  'CH05_met_greed',
  'CH05_pact',
  'CH05_earring_held',
  'CH05_refused_return',
  'CH05_side_greed_done',
  'CH05_touched_orphan_sui',
  'CH05_blackfog_seen',
  'CH05_child_last_words',
  'CH05_market_closed',
  // 支线「丢失的七岁」辅助布尔旗标（便于在 ch5.json 里直接写条件与分支）
  'CH05_escort_met',      // 已播放天都观执事道人御剑接引过场（防往返重播）
  'CH05_road_open_seen',  // 已播过落地后栈道余话 roadStart（防落地重复误触重播）
  'CH05_soul_pill_taken',  // 已服道人给的固魂丹：暂时压住半魂裂口剧痛、稳固残魂（只固不补，第七程补魂后清除）
  'CH05_lamp_borrowed',     // 掌灯婆婆已借出旧梦灯
  'CH05_clue_string',       // 线索 A：灯街摊前被扯断的旧红绳
  'CH05_clue_soup',         // 线索 B：热汤摊主/茶摊旁的贪寿客座位
  'CH05_clue_lid',          // 线索 C：无名巷罐盖与碎岁签
  'CH05_seven_jar_taken',   // 已从贪寿客处取回「七岁」罐（待交还婆婆）
  // 第五章深化新增：夜路见闻与主线流程持久旗标
  'CH05_nightroad_vista',     // 观云台初望云海夜市与天都峰尖顶
  'CH05_road_board_read',     // 细读入口旧木牌（第四条「收……」被刮去）
  'CH05_heard_lamp_mother',   // 听灯户芸娘讲红漆喜帖接人、火引回执未发与灯苗发青
  'CH05_heard_tea_keeper',    // 听守茶秦伯讲五十年前十二灯曾灭十一的传闻
  'CH05_heard_porter',        // 听脚夫老邱讲云边夜市五条街与规矩
  'CH05_unrest_started',      // 岁签小妖护岁异动已开始
  'CH05_unrest_cleared',      // 岁签小妖护岁异动已平息（随后进入收摊阶段）
  'CH05_unrest_0',            // 异动岁签小妖 #0 已驱散（持久记录，切图/读档不掉进度）
  'CH05_unrest_1',
  'CH05_unrest_2',
  'CH05_unrest_3',
  'CH05_unrest_4',
  'CH05_greed_fight_active',  // 贪寿客·空影机制战进行中（切图/战败自动复位，可重打）
  'CH05_soup_shared',         // 已分享收摊前的半碗热汤（细纲 17.1）
  'CH05_leave_epilogue_played', // 离夜市上云海长路后的黑雾回望与第五程完字幕已播
  // 市井人物与探索小记录（用于对话差分，不占背包）
  'CH05_scribe_read',         // 听识契账房贺先生讲过木牌背面小字
  'CH05_tea_granny_a_talk',   // 与卖茶三嫂聊过夜市闲话
  'CH05_wanderer_done',       // 听过拾岁老蒲换跌打药的故事
  'CH05_lantern_woman_met',   // 与扎灯阿篾聊过掌灯婆婆与灯罩手艺来历
  'CH05_empty_stall_story',   // 听过守摊阿葵「等」字空摊的故事
  'CH05_mender_told_greed',   // 听守火鲁伯讲过贪寿客雨夜前史
  'CH05_kite_talk',           // 与纸街抄愿文先生聊过纸鸢与字句
  'CH05_watchman_rules',      // 听执铃更伯讲过夜市三条铁规
  'CH05_road_seller_talk',    // 与卖旧路石伯聊过
  'CH05_food_elder_talk',     // 与食街独食温伯聊过
  'CH05_unsent_read',         // 替纸街未寄出的信念过一句没说出口的话
  'CH05_painting_gift',       // 旧画摊主把那幅未画完的画送给了青芜（青芜随身收着，不占玩家背包）
  'CH05_child_door_talked',   // 已追问过孩子门底与守门轮换旧事
  // 市井 NPC 一次性聊天赠礼（收下才写 true；推辞不写可再领，收过后引擎级幂等防重）
  'CH05_gift_tea_keeper',
  'CH05_gift_porter',
  'CH05_gift_wanderer',
  'CH05_gift_tea_a',
  'CH05_gift_lantern_weaver',
  'CH05_gift_lamp_mender',
];

export const CH5_STR_FLAGS = [
  'CH05_side_seven', // '' | 'open' | 'done'
  'CH05_side_greed', // '' | 'open' | 'done'
];

/** 字符串旗标允许的取值（checkScript 强制校验，防止拼错枚举）。 */
export const CH5_STR_FLAG_VALUES = {
  CH05_side_seven: ['', 'open', 'done'],
  CH05_side_greed: ['', 'open', 'done'],
};

/** 全部 CH05 旗标默认值（CH05_earring_held 默认 true：晚宁保管的那只银耳环仍在她身上）。 */
export const CH5_FLAG_DEFAULTS = (() => {
  const out = {};
  for (const k of CH5_BOOL_FLAGS) out[k] = k === 'CH05_earring_held';
  for (const k of CH5_STR_FLAGS) out[k] = '';
  return out;
})();

export const CH5_SCRIPT_FLAG_KEYS = [...CH5_BOOL_FLAGS, ...CH5_STR_FLAGS];
