/**
 * 菜单选项 ≤3 归一化纯函数模块（零 React / 零 store / 零引擎依赖，可直接单测与 Node 穷举验证）。
 *
 * 设计口径（与用户拍板一致）：
 * - 源 JSON 的 choices 与原问答台词一句不删、不改；
 * - 过滤 when 后可见原选项 ≤3 时完全走原逻辑（id/label/next 一字不变）；
 * - 可见原选项 >3 时归一为 1–3 个桶按钮：
 *   · 离开项（「不问了 / 没什么 / 不买了 / 先聊到…」等）合并成最后 1 个桶，保留退出通道；
 *   · 关键分支 / 战斗 / 道具奖励 / 带剧情决策 set / 内嵌子菜单的选项独占保护桶，绝不跟闲聊混串；
 *   · 其余纯问答项（短问答、无奖励、除末尾回到聊天菜单句外无子 choices）合并进剩余桶：
 *     桶内只有 1 项时保留原 label、原 id、原行为；≥2 项时用自然口语合并标签，点击后把这几段问答串进固定聊天框连着播；
 *   · 若保护桶 + 离开桶已满 3 槽，剩余放不下的纯问答项放进 overflow，由引擎作为普通聊天对白接在菜单前播（与菜单同一次 playLines，绝不死循环）。
 */

// 离开 / 告辞类 label（合并成末尾桶）
const LEAVE_LABEL_RE = /^(不问了|不买了|不换了|还是不用啦|先不逼|没什么|我先走|先走|行，先聊|好，先聊|先聊到|回头再来)/;

// 决策 / 交易 / 战斗 / 内嵌分支动作类 label（绝不合并）
const DECISION_LABEL_RE = /(动手|开打|不跟他磨|收下|请赐教|砍断|认命|签下|赎岁契|换还是不换|和解|交易|比试|切磋)/;

// 链上 set 只允许「已问过」标记（键名含 ask，如 innAskAlone / songWanAskFog），或完全无 set；其余一律不合并、不自动溢出播
const ASK_FLAG_KEY_RE = /ask/i;

export const MERGED_CHAT_MAX_LINES = 14; // 单段超过 14 句的长剧情链（如初见长谈）不塞进合并桶，独占按钮保留

// 合并桶自然口语标签（键：`${menuId}|${sortedChoiceIds.join('+')}`；覆盖全状态穷举出的全部合并组合）
export const MERGED_CHAT_LABELS = Object.freeze({
  'ch5-child-hub|b1+misc': '问问“晚”字牌在哪，再问他怕不怕山',
  'ch5-child-hub|b1+who2': '问问“岁”的味道和那块牌子',
  'ch5-child-hub|b10+misc': '问问“晚”字牌在哪，再问他怕不怕山',
  'ch5-child-hub|b10+who2': '问问“岁”的味道和那块牌子',
  'ch5-child-hub|b5+misc': '再问半条魂的去处，顺便聊两句',
  'ch5-child-hub|b5+who2': '问问“岁”的味儿和半条魂下落',
  'ch5-child-hub|b7+misc': '问上峰的路，再跟他聊两句',
  'ch5-child-hub|b7+who2': '问问“岁”的味儿和上峰的路',
  'ch5-child-hub|b8+misc': '问问“晚”字牌在哪，再问他怕不怕山',
  'ch5-child-hub|b8+who2': '问问“岁”的味道和那块牌子',
  'ch5-child-hub|b9+misc': '再问半条魂的去处，顺便聊两句',
  'ch5-child-hub|b9+who2': '问问“岁”的味儿和半条魂下落',
  'ch5-child-hub|misc+who2': '聊聊“岁”的味道，问他怕不怕山',
  'ch5-letter-hub|ask+look': '看看这些信，问没人要的寄哪儿',
  'ch5-sui-vendor-hub|name+shadow': '问问带影子的和刻名字的讲究',
  'ch5-view-menu|qwWant+wnHold': '跟晚宁聊聊耳环，也问问青芜',
  'ch5-view-menu|qwWant+wnPact': '跟晚宁聊聊耳环，也问问青芜',
  'ch5-view-menu|qwWant+wnPre': '跟晚宁聊聊耳环，也问问青芜',
  'ch5-view-menu|qwOne+qwSui': '问青芜“岁”是什么，再问只能带走一样的话',
  'ch5-view-menu|qwLamp+qwSui': '看看青芜的灯，再问青芜“岁”是什么',
  'inn-sister-hub|ask_change+ask_temple': '问观里来人没有，也问她临走的话',
  'inn-wan-look-again|ask_alone+ask_window': '问问店里就她一人不，在修什么',
  'inn-wan-look|ask_alone+ask_window': '问问店里就她一人不，在修什么',
  'qin-hub|ask_drink+ask_xie': '打听古松下那个喝酒的大叔',
  'qin-hub|ask_oldguest+ask_years': '问他守了几年，也问问那道影子',
  'song-wan-hub-alone|alone+fog': '问她怕不怕前面的东西、雾几时散',
  'song-wan-hub|fog+tog': '问她以前走过这条路吗、雾几时散',
  'song-wan-more|guest+qin': '问守棚老人和以前店里的旧客',
  'song-wan-more|guest+wraith': '问残魂来历，也问那位旧客',
  'song-wan-more|guest+xie': '问旧客和谢孤鸿的来路',
  'song-wan-more|qin+wraith': '问残魂来历和木棚里的老人',
  'song-xie-after-hub|ask_leave+ask_wulai': '问向山的代价，问他去观里吗',
  'song-xie-chat|chat_fog+chat_live': '问残魂的事，也问他怎么住这儿',
  'song-xie-chat|chat_fog+chat_gourd+chat_live': '问问雾里的残魂、他的住处与酒葫芦',
});

export function mergedChatLabel(menuId, sortedIds) {
  const key = `${menuId}|${sortedIds.join('+')}`;
  return MERGED_CHAT_LABELS[key] || '这几件事一起问问';
}

export function isLeaveLabel(label = '') {
  return LEAVE_LABEL_RE.test(String(label).trim());
}

export function isSafeChatSet(setObj) {
  if (!setObj) return true;
  const keys = Object.keys(setObj);
  if (!keys.length) return true;
  return keys.every((k) => ASK_FLAG_KEY_RE.test(k) && setObj[k] === true);
}

/**
 * 分析单个原选项的合并属性。
 * @param {string} menuId 所属菜单句 id
 * @param {object} choice 原选项 { id, label, next, when }
 * @param {Array} chainLines collect(choice.next) 得到的句数组（末尾若遇 choices 句则停在那句）
 */
export function analyzeChoiceForMerge(menuId, choice, chainLines) {
  const label = choice?.label || '';
  const isLeave = isLeaveLabel(label);
  const lines = Array.isArray(chainLines) ? chainLines : [];
  const nonMenu = lines.filter((l) => !l.choices);
  const choiceLines = lines.filter((l) => l.choices);
  const returnMenuId = choiceLines.length && choiceLines[choiceLines.length - 1] === lines[lines.length - 1]
    ? choiceLines[choiceLines.length - 1].id
    : '';
  const hasReward = nonMenu.some((l) => l.give || l.take || l.pots || l.permPots || l.buffPots);
  const setUnsafe = nonMenu.some((l) => !isSafeChatSet(l.set));
  const isPureQa = Boolean(choice?.next)
    && !isLeave
    && !DECISION_LABEL_RE.test(label)
    && !hasReward
    && !setUnsafe
    && nonMenu.length >= 1
    && nonMenu.length <= MERGED_CHAT_MAX_LINES;

  return {
    id: choice.id,
    isLeave,
    isPureQa,
    canMerge: isPureQa,
    next: choice.next || '',
    returnMenuId,
  };
}

/** 把数组按顺序尽量均分成 k 段（k 受 list.length 限制；空或 k<=0 返回 []）。 */
function splitEvenly(list, k) {
  if (!list.length || k <= 0) return [];
  const count = Math.min(k, list.length);
  const out = [];
  const base = Math.floor(list.length / count);
  const rem = list.length % count;
  let idx = 0;
  for (let b = 0; b < count; b++) {
    const size = base + (b < rem ? 1 : 0);
    out.push(list.slice(idx, idx + size));
    idx += size;
  }
  return out;
}

/**
 * 对当前可见原选项分桶（纯函数）。
 * 返回 buckets 中每项：{ id, label, items, isMerged, nextStarts }；overflow 为 { choice, meta } 列表（纯问答、可安全接进固定聊天）。
 */
export function partitionVisibleChoices(menuId, visibleChoices, metaById, labelForGroup = null) {
  const vis = Array.isArray(visibleChoices) ? visibleChoices : [];
  if (vis.length <= 3) {
    return {
      buckets: vis.map((c) => ({ id: c.id, label: c.label, items: [c], isMerged: false, nextStarts: c.next ? [c.next] : [] })),
      overflow: [],
    };
  }
  const getMeta = (c) => (metaById instanceof Map ? metaById.get(c.id) : metaById?.[c.id]) || { isLeave: isLeaveLabel(c.label), canMerge: false };
  const leaves = vis.filter((c) => getMeta(c).isLeave);
  const others = vis.filter((c) => !getMeta(c).isLeave);
  const protOnes = others.filter((c) => !getMeta(c).canMerge);
  const mergeables = others.filter((c) => getMeta(c).canMerge);

  const makeBucket = (items) => {
    const isMerged = items.length > 1;
    const sortedIds = items.map((i) => i.id).slice().sort();
    const customLabel = isMerged ? (labelForGroup ? labelForGroup(menuId, sortedIds, items) : mergedChatLabel(menuId, sortedIds)) : null;
    return {
      id: items[0].id, // 桶代表 id：各桶首项不同，保证桶间 id 唯一
      label: isMerged ? (customLabel || mergedChatLabel(menuId, sortedIds) || '这几件事一起问问') : items[0].label,
      items,
      isMerged,
      nextStarts: items.map((i) => i.next).filter(Boolean),
    };
  };

  const leaveBucket = leaves.length ? [makeBucket(leaves)] : [];
  const protBuckets = protOnes.map((c) => makeBucket([c]));
  const fixedCount = protBuckets.length + leaveBucket.length;

  if (fixedCount <= 3) {
    const freeSlots = 3 - fixedCount;
    const chatBuckets = splitEvenly(mergeables, freeSlots).map(makeBucket);
    const buckets = [...protBuckets, ...chatBuckets, ...leaveBucket].slice(0, 3);
    const placedIds = new Set(buckets.flatMap((b) => b.items.map((i) => i.id)));
    const overflow = [];
    for (const c of vis) {
      if (placedIds.has(c.id)) continue;
      const meta = getMeta(c);
      // 兜底只让纯问答进 overflow 自动播；真出现超密保护分支时，宁可把保护项保留并靠桶合并（上面已保证 ≤3）
      if (meta.canMerge) overflow.push({ choice: c, meta });
    }
    return { buckets, overflow };
  }

  // 极端兜底：保护项本身已超过 3 个。优先保留离开桶 + 前 2 个保护项，剩余非离开保护项若属纯问答走 overflow；非纯问答则并到最后一个保护桶连播，绝不静默丢分支。
  const keepCount = leaveBucket.length ? 2 : 3;
  const keepProt = protBuckets.slice(0, keepCount);
  const restProt = protOnes.slice(keepProt.length);
  const overflow = mergeables.map((c) => ({ choice: c, meta: getMeta(c) }));
  if (restProt.length) {
    const tailItems = [...keepProt[keepProt.length - 1].items, ...restProt];
    keepProt[keepProt.length - 1] = {
      id: tailItems[0].id,
      label: keepProt[keepProt.length - 1].label,
      items: tailItems,
      isMerged: tailItems.length > 1,
      nextStarts: tailItems.map((i) => i.next).filter(Boolean),
    };
  }
  return { buckets: [...keepProt, ...leaveBucket].slice(0, 3), overflow };
}
