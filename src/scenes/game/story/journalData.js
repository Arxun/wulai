/**
 * 「记事」日志纯数据模块。
 * - 零 React / Three / DOM / 单例依赖，不修改传入的 chapter / options 及其嵌套对象。
 * - 用法：buildJournal(chapter, options?)
 *   options.relics: 背包信物快照（{ id: count } / Set / 数组均可，UI 传 relicSnapshot()）；
 *   options.hasRelic: 可选的信物查询函数 (id) => boolean（优先于 options.relics）；
 *   options.ch8: 第八程模块快照（UI 传 ch8Bridge 的 ch8Snapshot()；若省略则读 chapter.ch8）；
 *   options.flags: 可选附加旗标（如 { hasSu7: true }）。
 */

/** 游戏全部 30 张注册地图 id（与 maps/registry.js 的 MAPS、maps/links.js 的 LINKS 完全一致）的官方中文名。 */
export const MAP_NAMES_CN = Object.freeze({
  banshan: '半山居',
  yudao: '门前山道',
  'yudao-east': '山道东',
  'yudao-west': '山道西',
  songjie: '松间石阶',
  bujian: '不见村',
  'bujian-edge': '村界外',
  huangshan: '黄山步道',
  'ch4-luanshi': '乱石坡',
  'ch4-tingfeng': '听风台',
  'ch4-qingshan': '请山台',
  'ch5-nightroad': '夜路·云海边缘',
  'ch5-market-a': '云海夜市·岁街',
  'ch5-market-b': '云海夜市·灯街',
  'ch6-cloudroad': '云海长路·天都峰山门',
  'ch6-outer': '天都观外院·观星台·祭器库',
  'ch6-inner': '天都观内院·戒律廊·茶寮',
  'ch6-well': '观后古井·祖井',
  'ch7-stair': '来城入口',
  'ch7-street': '门底街',
  'ch7-gate': '门楼·守门台',
  'ch8-bloodsea': '血海边缘·浅滩石脊',
  'ch8-fall': '门隙裂口·坠落石台',
  'ch8-stele-maze': '浅滩骨道·残碑滩',
  'ch8-steps': '旧门阶残台·退路',
  'ch9-well': '观后古井·夜井台',
  'ch9-night': '观外冷茶·抉择庭院',
  'ch9-pine': '山门外·老松石阶',
  'ch10-gate': '来城门楼·门隙前',
  'ch10-well': '观后祖井·旧碑阵（晨）',
});

const MAP_TO_CHAPTER = Object.freeze({
  banshan: 1, yudao: 1, 'yudao-east': 1, 'yudao-west': 1,
  songjie: 2,
  bujian: 3, 'bujian-edge': 3,
  huangshan: 4, 'ch4-luanshi': 4, 'ch4-tingfeng': 4, 'ch4-qingshan': 4,
  'ch5-nightroad': 5, 'ch5-market-a': 5, 'ch5-market-b': 5,
  'ch6-cloudroad': 6, 'ch6-outer': 6, 'ch6-inner': 6, 'ch6-well': 6,
  'ch7-stair': 7, 'ch7-street': 7, 'ch7-gate': 7,
  'ch8-fall': 8, 'ch8-bloodsea': 8, 'ch8-stele-maze': 8, 'ch8-steps': 8,
  'ch9-well': 9, 'ch9-night': 9, 'ch9-pine': 9,
  'ch10-gate': 10, 'ch10-well': 10,
});

const BLOOD_GATES = [
  { flag: 'mbgOpen:bloodGateZangmen', label: '葬门禁龛血门（藏终极魔剑剑冢）', vaultFlag: null },
  { flag: 'mbgOpen:bloodGateVault1', label: '秘库一号血门', vaultFlag: 'hcMazeVault1' },
  { flag: 'mbgOpen:bloodGateVault2', label: '秘库二号血门', vaultFlag: 'hcMazeVault2' },
];

/**
 * 江湖传闻与寻宝线索（常驻可查：背包配饰 hint 去攻略味后，出处、掉率与配方统一收在这里）。
 * 掉率与 itemDefs / monsters/kinds.js / accessoryChestsData.js / accessoryRewards.js / relics.RECIPES 实测一致。
 */
const BASE_RUMORS = Object.freeze([
  {
    title: '配饰线索 · 松纹护身坠',
    text: '第三程主线里程碑保底（结识青芜推进不见村主线，或自松间北上走出山坳时赠送）；苔缠、雨绊魂、松风残魂各有 3% 掉落。',
  },
  {
    title: '配饰线索 · 听风铁令',
    text: '第四程请山主线里程碑保底（请山台祈请推进至山应/代价/下山呼应任一阶段即赠）；石脊兽、风灵有 2% 掉落。',
  },
  {
    title: '配饰线索 · 夜市双铃',
    text: '第五程云海夜市后巷仓库货箱夹缝木箱保底——即「云海夜市·岁街」后巷货箱夹缝里的无名木箱；岁签小妖另有 3% 掉落。',
  },
  {
    title: '配饰线索 · 镇岳铜佩',
    text: '第六程天都观外院东墙根石笋旁（背阴处）木箱保底；云海夜市的岁签小妖另有 2% 掉落。',
  },
  {
    title: '配饰线索 · 镇门将令',
    text: '第七程门底街柴棚旁木箱夹缝里的铁扣木箱保底；第七程无野怪掉落，只能靠这只隐蔽木箱。',
  },
  {
    title: '配饰线索 · 血纹镇魂坠',
    text: '第八程血海西侧乱石台断柱间木箱保底（「血海边缘·浅滩石脊」西侧乱石台上的暗木箱）；赤潮魍魉有 2% 掉落。',
  },
  {
    title: '配方 · 驱雾散与清苔水',
    text: '在背包「材料」页合成：车前草（山道东采）+ 雨蘑菇（山道西采）→ 驱雾散 1 包；虱囊（雾虱掉落）+ 雨蘑菇 → 驱雾散 1 包；湿苔 + 清水 → 清苔水（回血并解苔缠迟滞）。驱雾散要在松间石阶深雾里撒用，撒开后约半分钟不迷向、不磨血。',
  },
  {
    title: '配方 · 干粮、清心露与陨星令',
    text: '旧布片 + 半片干粮 → 干粮（回血食用）；松针 + 清水 → 清心露（回 35 点法力）。陨星残铁 ×2 → 陨星令 ×1（「陨石天降」每次烧 1 枚；背包合成上限 10 枚，特殊赠礼最多到全局上限 15 枚）。',
  },
  {
    title: '车辙传闻 · 坠崖铁车与车契',
    text: '黄山步道西南林谷角落（西侧低洼林地）有一辆坠崖的青蓝色铁车支线，靠近查看可找回小武的 SU7（按 V 召到身边、F 上下车、Ctrl 氮气）。车机里随山缝落进这道印的车契符纹，只能借接着山缝的宽车辙牵引车身——故只在黄山步道与第八程旧门阶残台·退路（「车契石台（召 SU7）」兜底）唤得出、开得动；窄街、观内石阶与镇上木板街都展不开。',
  },
  {
    title: '天都观备忘 · 清和灯油与玄一拾叶',
    text: '清和侧门灯：接取后去内院灶边旧灯油架取灯油 → 去外院东侧旧侧门灯龛添油点灯 → 回外院找清和复命，得配饰「旧梦灯」（清和剪下灯芯做的灯结，原灯留在龛里）。玄一井边事：在观后古井拾净湿落叶、给井边旧石灯添油点灯，再找玄一复命（拾净落叶即赠「井边旧叶书签」）。下井去来城是单向路，下井前办妥。',
  },
  {
    title: '来城备忘 · 石六打更的次序',
    text: '先应下提灭灯老更夫石六的更差：在门底街旧更铺点亮更灯、看更簿 → 更点一·铺前 → 更点二·斜巷口 → 门楼边（旧城门内侧，门楼·守门台图）收最后一梆 → 回门底街旧更铺小柜领赏，得《裂天剑诀》（术法裂天斩）、厚土膏与旧铜钱。',
  },
  {
    title: '来城备忘 · 护魂灯芯与引魂',
    text: '门底街门檐下旧灯龛的干燥夹层里藏着一截护魂灯芯。带灯芯到门楼·守门台晚姝身旁点「引魂旧石灯」，可提前把押在聚魂雾滩的半魂引回来（晚姝会额外指点灯芯引魂稳魂火的门道，且此段护持到第八程血海吃记性时仍有回响）；不提前做也没关系，去旧城门打韩戍时晚姝会先为你引魂并赠雷纹刀。固魂丹余药留给引魂收束，沿路别乱服。另记时间尺度：封关「七日为期」按山里日晷计日，云海夜市昼夜不换灯、不度外头的日子，故不谈「过了几天」而论时辰。',
  },
  {
    title: '不见村备忘 · 门牌、针线与纸鸢',
    text: '三块门牌：「陈」在晒场石磨旁、「满」在村西篱笆院沟渠边落叶下、「周」在荒废祠堂后墙根；凑齐回村门槛找老村长周伯（赠武器「霜华杖」，若已持有则折算修为，无配饰，完成后周伯另有门牌答谢回访）。阿桑针线：粗针在巷口石阶缝里，木线轴在井台石缝里，两样齐了点村口木凳送小鞋，再回阿桑处领旧针线包信物与针线囊配饰。纸鸢：旧纸在晒场木架下，干竹在篱笆院后墙根，齐后找小满放飞得纸鸢线轴配饰。注意：若门牌与纸鸢同时接取，「晒场」先给「陈」门牌、第二次点才给纸鸢旧纸；「篱笆院」先给竹篾、第二次点才给「满」门牌。',
  },
  {
    title: '断碑与霜岚 · 旧物小记',
    text: '松间石阶老秦茶亭：答应帮他看断碑后，去南侧断碑/倒木旁拾「半截松风碑」交给他，可得驱雾散。血海秘境「浅滩骨道·残碑滩」里，开第二只秘库血门后的木箱藏有《霜岚双诀》薄绢（术法霜岚·双刃），四只石函找齐另有大收获。',
  },
]);

function isObj(v) {
  return Boolean(v) && typeof v === 'object';
}

function relicHeld(id, ch, options) {
  if (typeof options.hasRelic === 'function') {
    try { return Boolean(options.hasRelic(id)); } catch { return false; }
  }
  const r = options.relics;
  if (r instanceof Set) return r.has(id);
  if (Array.isArray(r)) return r.includes(id);
  if (isObj(r)) return Boolean(r[id]);
  // 未传背包快照时的保守兜底（避免把已经消耗掉的信物当成还在包里）
  if (id === 'rice') return Boolean(ch.coldRice && !ch.ch7RiceSentOff && ch.woke !== true);
  if (id === 'letter') return Boolean(ch.letter);
  if (id === 'dreamLamp') return Boolean(ch.CH05_lamp_borrowed);
  if (id === 'creed') return Boolean(ch.xieGone || ch.picked?.creedGiven);
  if (id === 'steleHalf') return Boolean(ch.qinStele && !ch.qinDone);
  if (id === 'page') return Boolean(ch.ch6FoundRegisterPage);
  return false;
}

function mapCn(id) {
  return MAP_NAMES_CN[id] || '';
}

function goal(title, detail, mapHint) {
  return { title, detail, mapHint };
}

function quest(id, title, stepText, whereText, urgent, progressText) {
  return {
    id,
    title,
    stepText,
    whereText,
    urgent: Boolean(urgent),
    progressText: progressText || '',
  };
}

function ch1MainGoal(ch, where, options) {
  if (where === 'banshan') {
    switch (ch.beat) {
      case 'start':
      case 'greet':
        return goal('向晚宁道谢，问清雨夜借宿', '在半山居堂屋找提灯的姑娘晚宁说话（也可点她身旁的道谢、问路选项），把这间店和山上路问明白。', '半山居');
      case 'look':
        return goal(
          '喝碗热汤，在堂屋查看线索',
          ch.soup
            ? '热汤已经喝过。再看看柜台上的素银耳环、木窗与堂屋，随后与晚宁说话聊到她上山找姐姐的打算。'
            : '先点灶边「热汤」喝一碗暖身，再看柜台银耳环、木窗与堂屋，之后找晚宁把话往下聊。',
          '半山居',
        );
      case 'sister':
        return goal('听晚宁说姐姐的事，定下同行与否', '晚宁十天未归的姐姐晚姝留下了心结。与晚宁把话谈完，在对话选项里决定「我陪你一起上山」还是劝她留下。', '半山居');
      case 'pack':
        return goal(
          '收拾行装，等到寅时',
          ch.letter
            ? '灶台缝的信已经看过。再检查一眼柜台银耳环与随身物件，准备好后点堂屋里的「等到寅时 / 在堂屋等她」进入寅时出门。'
            : '行装还没收妥：去灶台缝查看那封「宁字密信」（可收进包里或照旧掩回灰泥下），再点堂屋「等到寅时 / 在堂屋等她」。',
          '半山居',
        );
      default:
        return goal('出半山居往门前山道', '寅时已到、可以出门了。走门边「往门前山道」路牌离开半山居，沿石阶往上走。', '半山居 → 门前山道');
    }
  }
  if (!ch.cleared) {
    const backPrefix = where === 'yudao-east' ? '从山道东回主路后，' : where === 'yudao-west' ? '从山道西回主路后，' : '';
    return goal(
      '打过门前山道的拦路残影',
      `${backPrefix}${ch.bossPhase > 0 ? '旧客残影散而复聚（第二阶段）：在门前山道继续将它击败（第 2/2 阵），别被苔缠和雾拖住。' : '沿门前山道往上走，接近石阶上的动静会引来旧客残影（共两阵）；若采药支线需要，山道东有车前草、山道西有雨蘑菇可配驱雾散。'}`,
      '门前山道',
    );
  }
  return goal(
    '从门前山道北口进松间石阶',
    `山道残影已散。沿门前山道往北走到尽头路碑，点「往松间石阶」上山。${ch.riceOnGround && !relicHeld('rice', ch, options) ? '路中段那碗凉饭若还没拾，可以先拾了再走（或先放着直接走）。' : ''}`,
    '门前山道 → 松间石阶',
  );
}

function ch2MainGoal(ch, where, options) {
  const hasCreed = relicHeld('creed', ch, options);
  if (!hasCreed) {
    const sparNote = ch.xieSpar > 0 ? `（与谢孤鸿的切磋已拆到第 ${ch.xieSpar} 招，回古松旁继续拆招）` : '';
    const guestNote = ch.woke == null ? '另外出山前还得看一眼松间石阶中段站着的旧客，把他的事问清或明确绕开。' : '';
    return goal(
      '去松间古松下找谢孤鸿',
      `沿松间石阶往北走到深处古松（北段大石松）下找谢孤鸿说话，陪他拆三招接他的未名拳理，拿到口诀与手抄册才算传功。${sparNote}${guestNote}`,
      '松间石阶（深处古松下）',
    );
  }
  if (ch.woke == null) {
    return goal(
      '去松间石阶旧客那里给个了断',
      '谢孤鸿的口诀和手抄册已经到手，但石阶中段的旧客还站在雾里。回去找旧客说话：可帮他把凉饭/心里话递到了结执念，也可选择绕开——落定后才能离开松间。',
      '松间石阶（旧客）',
    );
  }
  return goal(
    '穿过松间深雾去不见村',
    '旧客之事与古松传功都已落定。沿松间石阶继续往北（看「雾里的村子」方向），从北口路牌「往不见村」走进山坳村子。',
    '松间石阶 → 不见村',
  );
}

function ch3MainGoal(ch, where) {
  const seals = Math.max(0, Math.round(Number(ch.seals) || 0));
  const beat = ch.beat || '';
  const climbed = Boolean(ch.climbed);
  const envoyDone = seals >= 3 && (climbed || ch.askHeard || beat === 'envoy' || beat === 'ask');

  if (seals < 3 && (beat === 'rite' || (where === 'bujian-edge' && (beat === 'envoy' || beat === 'hearth')))) {
    const nextSeal = [
      '第一处「村口符印」（进村界外沿路往上不远、西侧路口）',
      '第二处「村道符印」（继续深入，偏东侧路旁的符印）',
      '第三处「坡下符印」（村界外北段坡下深处最后一枚）',
    ][seals];
    return goal(
      `拆村外三处仙符（${seals}/3）`,
      `从不见村左口「村界外（仙符）」出去，到村界外按顺序拆符——当前已拆 ${seals}/3，下一处去拆${nextSeal}（须按村口→村道→坡下次序）。拆符时青芜光丝松动，专心拆完即可。`,
      where === 'bujian-edge' ? '村界外（仙符所在）' : '不见村 → 村界外',
    );
  }
  if (seals >= 3 && beat === 'rite' && !envoyDone) {
    return goal(
      '回不见村应对仙使',
      '三处仙符已拆尽（3/3）。从村界外南口走回不见村，顺着金色光点往南走到能看见仙使白岑与谢孤鸿的村口一带，靠近自动触发仙使冲突。',
      '不见村（村口仙使与谢孤鸿处）',
    );
  }
  if (seals >= 3 && envoyDone) {
    return goal(
      '往西麓黄山步道绕去请山台',
      '仙使已经退去、村口的局暂时解开（谢孤鸿让你带青芜去请山台向山问话）。从不见村右侧「往黄山步道」山口出村，经西麓黄山步道北口上乱石坡、听风台，绕去请山台。',
      '不见村 → 黄山步道',
    );
  }
  if (beat === 'rite' || seals > 0) {
    return goal(
      `拆村外三处仙符（${seals}/3）`,
      `仙使落符仪式未断。去不见村左口外的「村界外」拆仙符，当前进度 ${seals}/3。`,
      where === 'bujian-edge' ? '村界外' : '不见村 → 村界外',
    );
  }
  if (beat === 'hearth' || beat === 'village' || where === 'bujian' || where === 'bujian-edge') {
    if (!ch.metQing || !ch.metDoor) {
      const missing = [!ch.metQing ? '青芜' : '', !ch.metDoor ? '村门槛处的老村长周伯' : ''].filter(Boolean).join('与');
      return goal('在不见村查访青芜与村长', `先在不见村里找${missing}说话问清来历；顺路可与村民聊聊，门牌、针线、纸鸢支线也都在这时能接。`, '不见村');
    }
    const truthNote = ch.metTruth
      ? ''
      : '（想多知内情也可先找晚宁聊聊石脚真相，不影响去村口。）';
    return goal('去村口找仙使白岑应对', `青芜与周伯的话已问过，仙使白岑就在不见村村口「村口来人」处（悬浮金印处）。去村口点仙使搭话，把接引之事挑明。${truthNote}`, '不见村（村口仙使）');
  }
  return goal('往村外寻路去请山台', '若已在不见村办完事，从不见村右侧「往黄山步道」口出村上山；若路还封着，先回村口处理仙使之事。', '不见村 → 黄山步道');
}

function ch4MainGoal(ch, where) {
  if (ch.askDown) {
    return goal(
      '从听风台传送法阵去云海夜市',
      '请山已应、下山呼应也演完了。到「听风台」图上点「传送法阵 · 前往云海夜市」（若站在法阵旁按 F 亦可），随道人御剑接引去第五程云海夜市。',
      '听风台（传送法阵）',
    );
  }
  if (ch.askHeard) {
    if (!ch.askCost) {
      return goal('留在请山台把代价听完', '山已经应了一声「允」，但代价与村民出村的段落还没播完——在请山台原地稍候，不要急着走。', '请山台');
    }
    return goal(
      '走回听风台触发下山呼应',
      '山收走了半条魂作押。顺着地上的金色引路光点往南，从请山台南口「回听风台」回到听风台，走到观景台一带（靠近 DECK 7 米内）自动触发下山剧情。',
      '听风台（从请山台南口返回）',
    );
  }
  if (where === 'ch4-qingshan' || ch.askFront || ch.askVow) {
    if (!ch.askFront) {
      return goal('在请山台前看清山势与规矩', '走到请山台上方「请山台前」（FRONT 石阶前）触发前置剧情，看清请山台要人拿什么来换。', '请山台（请山台前）');
    }
    if (!ch.askVow) {
      return goal('到请山台台心起誓祈请', '在请山台点「台心」（或请山台前继续推进）起誓——这一步会悟得外功「武来」（默认 R 键）并开启向山开口的共鸣。', '请山台（台心）');
    }
    return goal('站在台心完成请山共鸣', '共鸣已经开始：留在请山台台心把三段话喊完（注意别被震下台心圈），等山给出回应。', '请山台台心');
  }
  if (where === 'huangshan') {
    return goal('沿黄山步道北上乱石坡', '沿西麓黄山步道往北走到北口，点「上乱石坡（往请山台）」。（西南林谷角落还能顺路看看那辆坠崖铁车。）', '黄山步道 → 乱石坡');
  }
  return goal('穿过乱石坡与听风台去请山台', '沿主路依次过乱石坡（断碑岭方向北口）、听风台（可在观景台稍停试风），再往北进「请山台」。', '乱石坡 → 听风台 → 请山台');
}

function ch5MainGoal(ch, where) {
  if (where === 'ch5-nightroad' || !ch.CH05_found_market) {
    return goal('穿过夜路栈道进入云海夜市', '沿「夜路·云海边缘」（云海栈道）往北走到云海夜市入口，点「进云海夜市」踏入岁街（入街自动触发初识夜市场景）。', '夜路·云海边缘 → 云海夜市·岁街');
  }
  if (!ch.CH05_learn_sui) {
    return goal('在岁街问清「岁」是什么', '去「云海夜市·岁街」找岁摊摊主交谈，弄明白这些木牌为什么叫「岁」、这里收什么钱。', '云海夜市·岁街（岁摊摊主）');
  }
  if (!ch.CH05_met_child) {
    return goal('去无名巷口找卖岁的孩子', '在岁街无名巷口一带找那个蹲着捡光点的小孩（点「无名巷口·捡岁的孩子」或走近巷口）与他搭话。', '云海夜市·岁街（无名巷口）');
  }
  if (!ch.CH05_saw_wan_tag) {
    return goal('找到雾里那块「晚」字木牌', '在岁街街巷里寻找写着「晚……」的旧木牌（也可再与卖岁的孩子对话，选问「晚」字木牌下落让他指路）。', '云海夜市·岁街（「晚」字木牌）');
  }
  if (!ch.CH05_unrest_started) {
    return goal('在岁街稍候护岁异动', '三处线索已齐：留在「云海夜市·岁街」街巷里稍走几步或稍站片刻，护岁异动会自动爆发。', '云海夜市·岁街');
  }
  if (!ch.CH05_unrest_cleared) {
    const killed = [0, 1, 2, 3, 4].filter((i) => Boolean(ch[`CH05_unrest_${i}`])).length;
    return goal(
      `平息岁街护岁异动（已驱散 ${killed}/5）`,
      `岁签小妖在岁街闹事！在「云海夜市·岁街」里找到并击败闹事的岁签小妖（右上计数随旗标持久保存），驱散干净护岁才算平息。`,
      '云海夜市·岁街',
    );
  }
  if (!ch.CH05_met_greed) {
    return goal('看岁街异动后的余波', '护岁小妖已驱散，在岁街或灯街稍候片刻，会自动触发贪寿客与卖岁孩子的后续对话。', '云海夜市·岁街 / 灯街');
  }
  if (!ch.CH05_child_last_words) {
    return goal('去岁街找卖岁的孩子道别收摊', '铜铃快响了，摊主在收摊。去「云海夜市·岁街」无名巷口找卖岁的孩子说话，选「夜市要散了，你上哪儿去？」问完最后的话。', '云海夜市·岁街（无名巷口）');
  }
  return goal('从灯街北上云海长路去天都峰', '夜市要收了。去「云海夜市·灯街」北端（页边旧石碑方向），点「上云海长路」前往天都峰山门。', '云海夜市·灯街 → 云海长路');
}

function ch6MainGoal(ch, where, sideQuests) {
  if (where === 'ch6-cloudroad' && !ch.ch6PassedGate) {
    if (!ch.CH05_leave_epilogue_played && ch.CH05_found_market) {
      return goal('沿云海长路走向天都峰山门', '往北上山，刚踏上云海长路时稍候片刻会自动回望夜市（落幕余话）；随后走到北端白石山门。', '云海长路·天都峰山门');
    }
    return goal('通过白石山门的戒律三问', '走到云海长路北端白石山门，点「观门道童影·戒律问路」回答三问（认真按自己心意选即可通过），答完自动放行进入天都观外院。', '云海长路·天都峰山门');
  }
  if (!ch.ch6PassedGate) {
    return goal('先过云海长路白石山门三问', '去「云海长路·天都峰山门」北端找观门道童影完成戒律问路，通过后才能进天都观外院。', '云海长路·天都峰山门');
  }
  if (!ch.ch6MetLuchen) {
    return goal('进内院茶寮找陆沉问名册真相', '穿过天都观外院进内院（北侧路牌「进内院」），在茶寮找陆沉问名册覆名之事。顺路可先在外院找清和问问侧门灯的事。', '天都观内院·茶寮');
  }
  if (!ch.ch6WellOpened) {
    return goal('去观后古井开井壁石门', '从内院北边去「观后古井·祖井」，点「开井壁石门（去山下的来城）」：若没听过井底歌声会先听井，再用山纹玉片开门。下去前可先办完玄一拾叶点灯。', '观后古井·祖井（井壁石门）');
  }
  const pendingNames = [];
  if (!ch.ch6SideLampDone && ['open', 'oil', 'lit'].includes(ch.ch6SideLamp)) pendingNames.push('清和侧门灯');
  if (ch.ch6SideWell !== 'done' && (ch.ch6SideWell === 'open' || ch.ch6WellLeavesDone || ch.ch6WellLampLit)) pendingNames.push('玄一井边事');
  const pendingNote = pendingNames.length
    ? `你还有「${pendingNames.join('、')}」未办完（见下方未了之事），下井后就不好回来办了，建议先办妥。`
    : '下井前确认该看的、该拿的都收好了。';
  return goal(
    '沿石阶下井去来城（单向）',
    `到观后古井点「沿石阶下井，去来城（单向）」下井（若提示先问名册，回内院茶寮找陆沉）。${pendingNote}`,
    '观后古井·祖井（下井口）',
  );
}

function ch7MainGoal(ch, where, picked) {
  if (where === 'ch7-stair' || (!ch.ch7SawStreet && where !== 'ch7-gate' && where !== 'ch7-street')) {
    return goal('从来城入口下井阶去门底街', '在「来城入口」看完来城门匾与石阶，往南/路牌处点「往门底街」进入门底街（入街自动播开场）。', '来城入口 → 门底街');
  }
  if (!ch.ch7SistersTalked) {
    return goal(
      ch.ch7MetWanshu ? '回晚姝身旁把话谈完' : '去门楼找灯下的白衣人',
      ch.ch7MetWanshu
        ? '姐妹与名册的话还没谈完：到「门楼·守门台」继续与晚姝把话谈开（若正在播放名册对话分支，选完选项即落定）。'
        : '穿过门底街往北走，点路牌「往门楼内侧」去「门楼·守门台」，找灯下哼着旧调子的白衣女人（晚姝）说话，一直谈到姐妹把话说开。',
      '门楼·守门台',
    );
  }
  if (picked.ch7HanshuDefeated && !picked.ch7HoldDone) {
    return goal('在旧城门看门隙崩裂后段', '韩戍已经倒下。到「门楼·守门台」旧城门（门隙）旁点「门隙崩裂·坠入血海」或「旧城门与门隙」，把后段实时过场看完会自动坠入血海。', '门楼·守门台（旧城门门隙）');
  }
  if (!picked.ch7HanshuDefeated) {
    const soulNote = ch.CH07_soul_restored
      ? '半魂已经归体。'
      : '半魂尚未归位不要紧：去旧城门找韩戍时晚姝会先为你引魂补全半魂（武器轻了还会先赠你「雷纹刀」）；想提前引魂也可去门底街旧灯龛摸护魂灯芯再点晚姝旁石灯。';
    return goal('去旧城门击败镇守玄将韩戍', `${soulNote}先去点「旧城门与门隙」可听晚姝说明门隙与韩戍的底细；准备好后去旧城门下点主线热点「旧城门镇守玄甲残将·韩戍」迎战，躲开长戈红圈亲手击败他。`, '门楼·守门台（旧城门韩戍）');
  }
  return goal('从门隙前往血海（第八程）', '门隙崩裂已完成。若你人仍在「门楼·守门台」（例如中途离开或读档回到门楼），到旧城门下点击主线按钮「门隙 · 前往血海」或「旧城门与门隙」，即可重新进入血海边缘继续剧情。', '门楼·守门台（旧城门门隙）');
}

function ch8MainGoal(ch, where, c8) {
  if (where === 'ch8-stele-maze') {
    return goal(
      '残碑滩秘境探索后回主血海',
      '这里是可选支线秘境（可拓三块古碑献碑、集潮核开血门、打残碑血魔开四只石函），不去也不卡主线。做完后从南门「回主血海浅滩」返回主血海继续推主线。',
      '浅滩骨道·残碑滩 → 血海边缘·浅滩石脊',
    );
  }
  if (where === 'ch8-fall' && !c8.CH08_bloodsea_boss_defeated) {
    return goal('走下坠落石台去血海浅滩', '刚坠入第八程。沿坠落石台旧石阶往北走，点北口石门「下往血海浅滩」下去找晚宁（两侧残碑可读可不读）。', '门隙裂口·坠落石台 → 血海边缘·浅滩石脊');
  }
  if (!c8.CH08_wanning_fight_done) {
    if (c8.CH08_wanning_fight_started) {
      const phase = Number(c8.CH08_wanning_phase) || 1;
      const tip = phase >= 3
        ? '阶段 3「她还会护人」：继续守剑避让、照提示护住身边人。'
        : phase === 2
          ? '阶段 2「剑锋迟疑」：按提示退半步、别抢攻，让她多看一步。'
          : '阶段 1「别还手」：收剑退开、闪开剑锋，用回返确认而不是伤害她。';
      return goal(`收剑应对晚宁的本能剑（阶段 ${phase}/3）`, `${tip}贴太近或还手会拖慢确认；失败也只退回当前阶段检查点。`, '血海边缘·浅滩石脊');
    }
    return goal('去浅滩找晚宁（不可拔刀伤她）', '下到「血海边缘·浅滩石脊」接近晚宁（走近约 4.5 米自动触发，或点「晚宁（叫她）」）。记住：这场不能拔刀砍她，收剑避让。', '血海边缘·浅滩石脊');
  }
  if (!c8.CH08_bloodsea_boss_defeated) {
    return goal('打退来袭的血海魔主', '晚宁停手了，血海魔主随即现身。这一场不用收剑：躲开地面红圈、红扇与红线，把血海魔主打回血海深处（未打退前退路石门是锁死的）。', '血海边缘·浅滩石脊');
  }
  if (!c8.CH08_retreated_to_well) {
    const onSteps = where === 'ch8-steps';
    return goal(
      '沿旧门阶逃向山顶古井',
      onSteps
        ? '血潮在后！沿旧门阶残台一路往山顶古井引魂石门冲（宽阶上可按 V 召出 SU7 加速、F 上下车），登顶到石门会自动结算撤回观后古井。'
        : '血海魔主已退。先确认血海旧物与暗箱拿齐，再从东北口点「沿东北旧石阶退回古井 / 退回古井」进旧门阶开始限时血潮逃亡。',
      '旧门阶残台·退路',
    );
  }
  return goal('回观后古井接第九程抉择', '已从血海撤回古井。若人还在古井旧图，点「上观外石阶（第九程 · 抉择）」回到夜井台；到了夜井台稍候自动播上岸开场。', '观后古井·夜井台');
}

function ch9MainGoal(ch, where) {
  if (ch.CH09_dawn) {
    if (ch.CH09_end_cliffhanger) {
      return goal('天亮后前往门隙前（进入终章）', '天已经亮了。在夜井台、冷茶庭院、老松石阶任意一张 ch9 图上，点「天亮了，前往门隙前」即可进入终章。', '来城门楼·门隙前（任一 ch9 图可点）');
    }
    return goal('静候天亮段落收尾', '天光已起，稍候片刻把天亮对白演完，「前往门隙前」入口就会开启。', '山门外·老松石阶');
  }
  if (ch.CH09_route_key) {
    return goal('在夜坐处迎来天亮', '昨夜的路已经选定。在「山门外·老松石阶」夜坐处点「迎来天亮」（或原地稍候自动连播葫芦归属与天亮对白）。', '山门外·老松石阶');
  }
  if (ch.CH09_xie_gave_gourd) {
    const base = '夜坐地点在「山门外·老松石阶」的夜坐空地（老松石坪青芜身旁）。';
    if (!ch.CH09_sovereign_repelled) {
      return goal('去夜坐点过第一局（魔界逼门）', `在「山门外·老松石阶」点夜坐热点开始表态：第一局可应下魔界使者，或选动手打退「幽都之主」。${base}开局前建议先在存档页存个手动档。`, '山门外·老松石阶（夜坐点）');
    }
    if (!ch.CH09_avatar_repelled) {
      return goal('去夜坐点过第二局（仙界逼门）', `第一局已过。继续在「山门外·老松石阶」夜坐点推进：第二局可应下陆沉，或打退「执律雷尊」（小心四雷钉阵）。${base}`, '山门外·老松石阶（夜坐点）');
    }
    return goal('在夜坐点做最后的人间二选一', `两局皆破。回到「山门外·老松石阶」夜坐点做最后抉择：替晚宁扛住这一夜，或让她自己开口去向山求。这一选直接决定结局路线，存好档再点。`, '山门外·老松石阶（夜坐点）');
  }
  if (ch.CH09_mojie_offer_heard) {
    return goal('去老松根下接谢孤鸿的酒葫芦', '回「山门外·老松石阶」老松根下找谢孤鸿（或走近自动触发），接下他解下来的陈酿酒葫芦。', '山门外·老松石阶（老松根下）');
  }
  if (ch.CH09_xian_warning_seen) {
    return goal('去夜井台听魔界使者第二重邀约', '回「观后古井·夜井台」南侧井口，找黑雾里站着的魔界使者说话（或走近触发），听「砸仙锁开门」的邀约。', '观后古井·夜井台');
  }
  if (ch.CH09_lu_chen_plan_heard) {
    return goal('在冷茶庭院听仙界冷钟', '留在「观外冷茶·抉择庭院」把仙界冷钟与陆沉「天亮前给准话」的收尾听完（若中途走开未播，回庭院非对话时稍候会自动补播）。', '观外冷茶·抉择庭院');
  }
  if (ch.CH09_xie_guard_seen) {
    return goal('去冷茶庭院听陆沉的方案', '去「观外冷茶·抉择庭院」石桌旁找陆沉（或走近触发），听第一重方案：让青芜归位补山、陆沉写名替她守门五十年。', '观外冷茶·抉择庭院');
  }
  if (ch.CH09_returned_to_guan) {
    return goal('去山门外老松找守夜的谢孤鸿', '从「观后古井·夜井台」穿月门（或沿路牌）去「山门外·老松石阶」，找老松根下守夜的谢孤鸿说话。', '山门外·老松石阶');
  }
  return goal('在夜井台栏边稍候上岸开场', '从血海暗阶爬回「观后古井·夜井台」后原地稍站片刻，上岸开场会自动触发；开场后按提示去山门外老松。', '观后古井·夜井台');
}

const CH10_CP_LABELS = {
  e1_1: ['看陆沉写名接任守门', '陆沉要把自己的名字写进天命名册、接任守门五十年，为晚姝松绑。'],
  e1_2: ['看青芜本源归位', '仙界法旨引青芜本源归位，陪她走完这段身形渐隐的段落。'],
  e1_3: ['铺引魂光桥接晚宁上岸', '把手掌按进石环，用山应印记铺引魂光桥接晚宁回来。'],
  e1_4: ['看五十年旧约尾声', '看旧约延续后的余生段落（青芜留下的未缝完衣裳）。'],
  e2_1: ['还银针给青芜断金线', '把青芜的旧银针还给她，让她亲手刺断心口通往仙界的金线。'],
  e2_2: ['祖井旧阵看陆沉断旧约', '舞台切到祖井旧阵：看陆沉以自身道基抗雷火、砸断旧约锁链。'],
  e2_2b: ['回门隙前看晚姝脱缚', '旧锚断后切回门隙前：晚姝束缚尽解，门隙却开始下坠。'],
  e2_3: ['唤晚宁回来（押半魂）', '小武押上半条魂唤晚宁回来：出现「晚宁，回来」轻交互时点它可加速，静候也可完成。'],
  e2_4: ['看终局后日谈', '看完来城沉降、与山的问答与数日后半山居灯下热汤的尾声。'],
  e3_1: ['用武来砸向仙锁', '走到门隙前，按昨夜魔界给的办法用武来与山应印记砸仙锁。'],
  e3_2: ['看仙锁断后水路显出', '仙锁断了一根、水路显出，看晚宁转身朝岸上迈步。'],
  e3_3: ['看魔使反口黄泉门开', '魔使撕毁承诺扯开大黄泉门，阴潮开始涌出。'],
  e3_5: ['看地缝崩裂众人力竭', '看青芜按不住地缝、晚姝被困门楼、仙界只封域不救人的连锁崩塌。'],
  e3_6: ['挡在晚宁与黑潮之间', '看完灯尽潮涌中最后的对峙与收束尾声。'],
  e4_1: ['陪青芜把本源还给山', '还针后陪青芜一丝丝把本源还给山：「稳住阵眼」轻交互可点可按节拍参与，静候也行。'],
  e4_2: ['在祖井送村民残魂归息', '舞台切到祖井旧阵：古约「凡约自息」亮起后，点「点亮引魂石灯」（最多 3 下）送村民残魂走向云海日出。'],
  e4_3: ['放下念想换她自己走来', '切回门隙前：小武放下回原来世界的念想换她自归；出现轻交互时点它喊她，迎她自己走上最后一级石阶。'],
  e4_4: ['看仙界金线退走', '看白岑收尺退走、青芜作为凡人留在人间的段落。'],
  e4_5: ['陪姐妹牵手走下门楼', '姐妹牵手走下石阶：听晚宁哼起旧调、听晚姝说出涂改名册的歉意与和解（有轻交互可点）。'],
  e4_6: ['看四季日常慢慢想起', '看四季流转里晚宁一点点想起小武、门槛前十指相扣的日常后日谈。'],
  e4_7: ['看终章留人吃饭尾声', '看谢孤鸿生出白发、半山居灯下留人吃饭的终章 CG 段落。'],
};

function ch10MapForCp(cp, where) {
  if (cp === 'e2_2') return 'ch10-well';
  if (cp.startsWith('e4_2')) return 'ch10-well';
  return where === 'ch10-well' ? 'ch10-well' : 'ch10-gate';
}

function ch10MainGoal(ch, where) {
  if (ch.CH10_ending_complete) {
    return goal('终章已落幕，四个结局各有归处', '这一路的故事已经写完。想体验别的选择，可以读档回第九程夜坐之前的手动存档；当前进度也可在「存档」页另存留念。', mapCn(where) || '来城门楼·门隙前');
  }
  const cp = ch.CH10_checkpoint_id || '';
  const prefix = cp.replace(/b$/, '');
  let title = '';
  let detail = '';
  if (!ch.CH10_common_opening && (!cp || cp === 'open_1')) {
    title = '看完终章开场：门隙前会合';
    detail = '从祖井下到来城门隙前，与晚姝、青芜会合的共通开场正在推进。演出会自动往下走，出现轻交互按钮时点一下即可。';
  } else if (CH10_CP_LABELS[cp] || CH10_CP_LABELS[prefix]) {
    const pair = CH10_CP_LABELS[cp] || CH10_CP_LABELS[prefix];
    title = pair[0];
    detail = `${pair[1]}终章演出按段落自动推进与切图（演出中门牌已锁，不用手动找出口），跟着屏幕字幕与按钮提示走即可。`;
  } else {
    const phase = ch.CH10_ending_phase || '';
    const phaseText = {
      route: '结局主线段落正在推进：跟着剧情演出与选项提示看完这一段。',
      mechanic: '当前是轻交互段落：点屏幕上出现的交互按钮（或稍候计时走完）即可推进。',
      epilogue: '后日谈尾声正在推进：安静看完这一段字幕与画面即可。',
      epilogue_sisters: '姐妹和解后日谈正在推进：安静看完即可。',
      epilogue_love: '人间日常后日谈正在推进：安静看完即可。',
      final: '最后一段收尾 CG 正在播放，看完即完成本结局。',
      complete: '本结局已收束。',
    }[phase] || '终章段落正在自动推进：跟着屏幕上的字幕、选项与轻交互提示走即可（演出期间门牌互切已锁）。';
    title = ch.CH09_route_key ? `终章演出中（${ch.CH09_route_key}）` : '终章段落推进中';
    detail = `${phaseText}若长时间无反应，可在对话/演出窗口点击或按 F 推进；读档会自动回到当前段落起点。`;
  }
  const mapId = ch10MapForCp(cp, where);
  return goal(title, detail, mapCn(mapId) || mapCn(where));
}

function inferChapterNum(ch, where, c8, options) {
  if (where && MAP_TO_CHAPTER[where]) return MAP_TO_CHAPTER[where];
  const f = isObj(options.flags) ? options.flags : {};
  if (ch.CH10_ending_complete || ch.CH10_checkpoint_id || ch.CH10_ending_phase || ch.CH10_common_opening || f.ch10) return 10;
  if (ch.CH09_returned_to_guan || ch.CH09_xie_guard_seen || ch.CH09_dawn) return 9;
  if (c8 && (c8.CH08_entered_bloodsea || c8.CH08_wanning_fight_started || c8.CH08_bloodsea_boss_defeated)) return 8;
  if (ch.picked?.ch7HoldDone) return 8;
  if (ch.ch7Entered || ch.ch7MetWanshu || ch.ch7SistersTalked) return 7;
  if (ch.ch6SawRoad || ch.ch6PassedGate || ch.CH05_leave_epilogue_played) return 6;
  if (ch.CH05_found_market || ch.CH05_escort_met) return 5;
  if (ch.askFront || ch.askHeard || ch.askDown || ch.climbed) return 4;
  if (['village', 'hearth', 'rite'].includes(ch.beat) || ch.metQing || ch.metDoor || ch.seals > 0) return 3;
  if (ch.beat === 'song' || ch.cleared || ch.songGuestMet) return 2;
  return 1;
}

function collectMainSideQuests(ch, where, options, picked, relicFn) {
  const out = [];

  // 1. 老周盐包与灯油（第一章；推辞后也可回头再找老周重接，未完成即持续追踪）
  if (ch.zhouMet && !ch.zhouDone) {
    const missing = [!ch.zhouSalt ? '盐包' : '', !ch.zhouOil ? '灯油壶' : ''].filter(Boolean);
    let step;
    if (missing.length) {
      const dirs = [];
      if (!ch.zhouSalt) dirs.push('盐包在门前山道主路东上方塌角青石下（石阶东北侧）');
      if (!ch.zhouOil) dirs.push('灯油壶在门前山道西侧老松树根缝里（主路西段）');
      step = `回「门前山道」找老周丢的两样东西：${dirs.join('；')}。`;
    } else {
      step = '盐包和灯油壶都找齐了，回「门前山道」老周货担旁找货郎老周交差，他会送你一包驱雾散并编平安结配饰。';
    }
    out.push(quest('zhou-salt-oil', '老周丢的盐和灯油', step, '门前山道（货郎老周处）', false, missing.length ? `还差 ${missing.join('、')}` : '2/2 已齐，待交还'));
  }

  // 2. 守松人老秦的半截松风碑（第二章，接取后未完成追踪）
  if (ch.qinMet && !ch.qinDone) {
    const hasHalf = relicFn('steleHalf') || ch.qinStele;
    out.push(quest(
      'qin-stele',
      '老秦的半截松风碑',
      hasHalf
        ? '半截松风碑已经到手，回「松间石阶」南侧茶亭找守松人老秦（点老秦）对字交差，他会给你驱雾散。'
        : '去「松间石阶」靠近南侧入口的断碑/倒木旁（老秦茶亭往南偏西）拾「半截松风碑」，再拿回茶亭给老秦。',
      '松间石阶（老秦茶亭与南侧断碑）',
      false,
      hasHalf ? '残碑已拾，待交还' : '尚未拾得残碑',
    ));
  }

  // 3. 松间旧客与跨章凉饭线（woke:false 为已绕开，松间旧客只会循环不能端饭；饭可留到第七章食肆空桌）
  const riceInBag = relicFn('rice');
  const inCh7 = where.startsWith('ch7-') || (ch.ch7Entered && !ch.picked.ch7HoldDone);
  if (riceInBag && !ch.ch7RiceSentOff) {
    if (ch.woke == null) {
      out.push(quest(
        'cold-rice',
        '凉饭与松间等归人的旧客',
        '背包里那碗「凉饭」还带着山下那顿饭的念想。去「松间石阶」中段找站着的旧客，选「唤醒他。」把凉饭带给他——饭会留在原地陪他散成暖光（也可选「不惊扰他，绕过去。」把饭留着，日后另有去处）。',
        '松间石阶（石阶中段旧客）',
        false,
        '凉饭在背包中，旧客待了断',
      ));
    } else if (inCh7 && ch.ch7SistersTalked) {
      out.push(quest(
        'cold-rice',
        '无名食肆空桌上的那碗饭',
        '背包里还留着当年那碗没送出去的凉饭。去「门底街」无名食肆点角落的「食肆角落的空桌」，在灶火边把它热了送走。',
        '门底街（无名食肆角落空桌）',
        false,
        '凉饭待送出',
      ));
    }
  }
  if (!riceInBag && ch.songGuestMet && ch.woke == null) {
    out.push(quest(
      'song-guest',
      '松间旧客还没了断',
      '你在「松间石阶」遇到过那个等回家的人，他还没走（也没被绕开）。回石阶中段再找他谈，把他的心事递到；没凉饭也能把话说到让他上路。',
      '松间石阶（旧客）',
      false,
      '执念未了',
    ));
  }

  // 4. 第三章三块门牌
  if (ch.sideDoors === 'open') {
    const missing = [];
    if (!picked.plateChen) missing.push('「陈」字牌（晒场石磨旁）');
    if (!picked.plateMan) missing.push('「满」字牌（村西篱笆院沟渠边落叶下）');
    if (!picked.plateZhou) missing.push('「周」字牌（荒废祠堂后墙根）');
    const got = 3 - missing.length;
    out.push(quest(
      'ch3-door-plates',
      '老村长的三块旧门牌',
      missing.length
        ? `回「不见村」找齐剩下 ${missing.length} 块门牌：${missing.join('、')}。${ch.sideKite === 'open' && (!picked.plateChen || !picked.plateMan) ? '（提示：纸鸢支线也开着时，晒场先给「陈」门牌再点才给旧纸，篱笆院先给竹篾再点才给「满」门牌，同一点多按一次。）' : ''}`
        : '三块门牌都找齐了，去「不见村」村门槛处找老村长周伯说话交差领「霜华杖」。',
      missing.length ? '不见村（晒场 / 篱笆院 / 祠堂）' : '不见村（村门槛周伯）',
      false,
      `门牌 ${got}/3`,
    ));
  }

  // 5. 第三章阿桑补鞋送小鞋
  if (ch.sideShoes === 'open') {
    const needle = Boolean(picked.sewingNeedle);
    const spool = Boolean(picked.spool);
    let step;
    let whereText = '不见村（巷口石阶 / 井台）';
    let progress = '';
    if (!needle || !spool) {
      const need = [];
      if (!needle) need.push('粗针在「巷口石阶」的砖缝里（点巷口石阶）');
      if (!spool) need.push('缠着粗线的木线轴在「井台」边石缝里（点井台）');
      step = `帮阿桑找针线材料：${need.join('；')}。两样找齐后去村口木凳送小鞋。`;
      progress = `针线材料 ${(needle ? 1 : 0) + (spool ? 1 : 0)}/2`;
    } else if (!picked.shoesDelivered) {
      step = '针和线轴都齐了！去「不见村」的「村口木凳」（点新出现的木凳热点），把补好的小鞋放到凳上。';
      whereText = '不见村（村口木凳）';
      progress = '针线已齐，待放到木凳';
    } else {
      step = '小鞋已经放在村口木凳上了。回「不见村」找阿桑本人说话交差领谢（会得配饰「阿桑的旧针线包」轻便针线囊）。';
      whereText = '不见村（阿桑缝补摊）';
      progress = '已送小鞋，待找阿桑复命';
    }
    out.push(quest('ch3-shoes', '阿桑的针线与小鞋', step, whereText, false, progress));
  }

  // 6. 第三章小满纸鸢
  if (ch.sideKite === 'open') {
    const paper = Boolean(picked.kitePaper);
    const bamboo = Boolean(picked.kiteBamboo);
    let step;
    let whereText;
    if (!paper || !bamboo) {
      const need = [];
      if (!paper) need.push(`旧纸在「晒场」边的木架下（点晒场）${ch.sideDoors === 'open' && !picked.plateChen ? '——晒场若还没拿「陈」门牌，会先给门牌，再点一次才拿到旧纸' : ''}`);
      if (!bamboo) need.push('做骨架的干竹在「村西篱笆院」后墙根下（点篱笆院）');
      step = `给小满备纸鸢材料：${need.join('；')}。${ch.sideDoors === 'open' && !picked.plateMan ? '篱笆院第一次点先给竹篾，再点一次才给「满」门牌。' : ''}`;
      whereText = '不见村（晒场 / 篱笆院）';
    } else {
      step = '纸和竹篾都齐了，回「不见村」找小满说话（点「小满」），陪他把纸鸢放上天——放完这条心愿就了了。';
      whereText = '不见村（小满身旁）';
    }
    out.push(quest('ch3-kite', '小满的纸鸢', step, whereText, false, `材料 ${(paper ? 1 : 0) + (bamboo ? 1 : 0)}/2`));
  }

  // 7. 第四章听风三风口（sideWind 为布尔旗标）
  if (!ch.sideWind && (ch.askWind1 || ch.askWind2 || ch.askWind3)) {
    const left = [];
    if (!ch.askWind1) left.push('乱石坡的「乱石坡高石」风口（ch4-luanshi）');
    if (!ch.askWind2) left.push('断碑岭/听风台图的「山脊风口」（听风台西侧）');
    if (!ch.askWind3) left.push('听风台的「听风台风口」（观景台侧）');
    const cnt = (ch.askWind1 ? 1 : 0) + (ch.askWind2 ? 1 : 0) + (ch.askWind3 ? 1 : 0);
    out.push(quest(
      'ch4-wind',
      '听风路上未听完的风口',
      `你已经在风口听过风声，还有 ${left.length} 处没去听：${left.join('；')}。三处都听过会记下这山的风（纯见闻记录，不卡主线）。`,
      left.length === 1 && ch.askWind2 && ch.askWind3 ? '乱石坡' : '乱石坡 / 听风台（含断碑岭片区）',
      false,
      `风口 ${cnt}/3`,
    ));
  }
  // 第四章断碑岭断碑与崖边断石（已读断碑 askStele 但还没去崖边断石 askStone 拓下残句）
  if (ch.askStele && !ch.askStone && !relicFn('rubbing')) {
    out.push(quest(
      'ch4-stone-rubbing',
      '断碑没读完的后半句',
      '你已经在「听风台」图南段断碑岭片区读过「断碑」（山不救人……），再去听风台风口西侧一带找「崖边断石」热点查看，即可把残句拓成「残碑拓片」。',
      '听风台（断碑岭崖边断石）',
      false,
      '断碑已读，断石未看',
    ));
  }

  // 8. 第五章掌灯婆婆丢的七岁与贪寿客
  const sevenOpen = ch.CH05_side_seven === 'open';
  const greedDone = Boolean(ch.CH05_side_greed_done) || ch.CH05_side_greed === 'done';
  if (sevenOpen) {
    let step;
    let whereText;
    let progress;
    if (ch.CH05_seven_jar_taken) {
      step = '「七岁」罐已经从贪寿客那儿拿回来了！回「云海夜市·灯街」最里头的旧梦灯摊，把罐子交还给掌灯婆婆——婆婆会把借出的旧梦灯添上耐烧灯芯送给你。';
      whereText = '云海夜市·灯街（掌灯婆婆的旧梦灯摊）';
      progress = '七岁罐已取回，待还婆婆';
    } else {
      const clueHints = [];
      if (!ch.CH05_clue_string) clueHints.push('婆婆摊脚灰里的断红绳');
      if (!ch.CH05_clue_soup) clueHints.push('食街热汤摊老板的话');
      if (!ch.CH05_clue_lid) clueHints.push('岁街无名巷口月洞门砖缝里的罐盖碎签');
      step = `${clueHints.length ? `可先顺手查线索（${clueHints.join('、')}），或直接` : '线索已看过，直接'}去「云海夜市·灯街」茶摊旁找抱木牌的贪寿客：对话选「把旧梦灯点亮，给他照照」（借出的旧梦灯已在包里）可温情取回陶罐；或选动手，斩断空影周围的「岁」字木牌锁链（先清 3 只小妖断链再斩空影，别伤贪寿客本人）拿回罐子。`;
      whereText = '云海夜市·灯街（茶摊旁贪寿客）';
      progress = clueHints.length ? `线索已查 ${3 - clueHints.length}/3` : '线索已齐';
    }
    out.push(quest('ch5-seven-jar', '掌灯婆婆丢失的「七岁」', step, whereText, false, progress));
  }
  if (ch.CH05_side_greed === 'open' && !greedDone && !sevenOpen) {
    out.push(quest(
      'ch5-greed',
      '贪寿客怀里的木牌与旧执',
      '你已经跟贪寿客照过面、他还没放下手里那些岁。回「云海夜市·灯街」茶摊旁找他，对话里把旧梦灯点亮照照他背后的影子（若包里已有旧梦灯），或斩断空影木牌锁链让他清醒过来。',
      '云海夜市·灯街（茶摊旁）',
      false,
      greedDone ? '已了结' : '执念未解',
    ));
  }
  // 赎岁契：ch5-child-hub 中换契菜单仅在 !CH05_unrest_cleared 时出现，平息即不可逆收起
  if (ch.CH05_met_child && ch.CH05_saw_wan_tag && !ch.CH05_pact && !ch.CH05_unrest_cleared && !ch.CH05_child_last_words) {
    out.push(quest(
      'ch5-pact',
      '赎岁契：换还是不换',
      '去「云海夜市·岁街」无名巷口找卖岁的孩子，在对话里选「说说那张赎岁契」做决断：拿晚宁的银耳环换一张温存一岁的赎岁契，或留着耳环不换。注意：一旦护岁异动平息，这个选项就会收起。',
      '云海夜市·岁街（无名巷口孩子）',
      true,
      '未决断（护岁平息前有效）',
    ));
  }

  // 9. 根生委托（跨组约定旗标：chapter.picked.genshengPromise / genshengDone）
  if (picked.genshengPromise && !picked.genshengDone) {
    out.push(quest(
      'gensheng',
      '替芸娘打听根生下落',
      '芸娘托付你打听根生的消息：去「天都观内院」找核档执事（戒律廊一带的核档执事热点）问问核档记录，把打听到的回执弄清楚。',
      '天都观内院（核档执事处）',
      false,
      '已受托，未核档',
    ));
  }

  // 10. 第六章清和侧门灯（单向离井前宜办）
  if (['open', 'oil', 'lit'].includes(ch.ch6SideLamp) && !ch.ch6SideLampDone) {
    let step;
    let whereText;
    if (ch.ch6SideLamp === 'open') {
      step = '去「天都观内院」的灶边旧灯油架（内院后方灶房一带）取下小灯油壶，清和托你点灯的事就有油了。';
      whereText = '天都观内院（灶边灯油架）';
    } else if (ch.ch6SideLamp === 'oil') {
      step = '灯油已取到！去「天都观外院」东侧旧侧门旁的灯龛（侧门灯座）添油点灯。';
      whereText = '天都观外院（东侧旧侧门灯龛）';
    } else {
      step = '侧门灯已经点亮了！回「天都观外院」找小道童清和说话，告诉他灯亮了——复命后他才剪灯芯送你「旧梦灯」配饰。';
      whereText = '天都观外院（清和身旁）';
    }
    out.push(quest('ch6-side-lamp', '清和托点的侧门灯', step, whereText, true, `灯事进度：${ch.ch6SideLamp === 'open' ? '待取油' : ch.ch6SideLamp === 'oil' ? '待点灯' : '待复命'}`));
  }

  // 11. 第六章玄一井边拾叶点灯（单向离井前宜办）
  if (ch.ch6SideWell !== 'done' && (ch.ch6SideWell === 'open' || ch.ch6WellLeavesDone || ch.ch6WellLampLit)) {
    const leaves = Boolean(ch.ch6WellLeavesDone);
    const lamp = Boolean(ch.ch6WellLampLit);
    let step;
    let progress;
    if (!leaves || !lamp) {
      const todo = [];
      if (!leaves) todo.push('点「井边湿落叶」把井边落叶拾干净（拾净即赠叶书签配饰）');
      if (!lamp) todo.push('点「井边旧石灯」给石灯添油点亮');
      step = `在「观后古井·祖井」把玄一交代的小事办完：${todo.join('；')}。`;
      progress = `井边小事 ${(leaves ? 1 : 0) + (lamp ? 1 : 0)}/2`;
    } else {
      step = '落叶拾净、石灯也亮了。在「观后古井·祖井」找守井道人玄一说话复命，把这段井边善缘收个尾。';
      progress = '事毕，待找玄一复命';
    }
    out.push(quest('ch6-side-well', '玄一的井边拾叶与石灯', step, '观后古井·祖井（玄一与井边）', true, progress));
  }

  // 12. 第七章石六打更、老灶、护魂灯芯、晚姝三札
  if (ch.ch7ShiliuOpen && (!ch.ch7ShiliuLast || !picked.ch7ShiliuReward)) {
    let step;
    let whereText = '门底街（旧更铺与街中）';
    let progress;
    if (!ch.ch7ShiliuLamp) {
      step = '先去「门底街」旧更铺点「旧更铺·更灯与更簿」把更灯点亮（更簿写着顺序：铺前 → 斜巷 → 门楼内侧）。';
      progress = '第 0 步 / 共 4 步：先点更灯';
    } else if (!ch.ch7ShiliuP1) {
      step = '更灯已亮。去「门底街」旧更铺门前的「更点一·铺前」敲第一处梆子。';
      progress = '第 1/4 步：铺前更点';
    } else if (!ch.ch7ShiliuP2) {
      step = '铺前敲过了。去「门底街」斜巷口找「更点二·斜巷口」敲第二处（顺序不能乱）。';
      progress = '第 2/4 步：斜巷口';
    } else if (!ch.ch7ShiliuLast) {
      step = '斜巷也敲过了。去「门楼·守门台」（从门底街点「往门楼内侧」）找「更点三·门楼边收梆」打最后一遍更。';
      whereText = '门楼·守门台（旧城门内侧更点三）';
      progress = '第 3/4 步：门楼收梆';
    } else {
      step = '最后一遍更打完了！回「门底街」旧更铺点「旧更铺小柜」开柜领赏——里面有《裂天剑诀》（学裂天斩）、厚土膏与铜钱。';
      progress = '更已打完，回小柜领赏';
    }
    out.push(quest('ch7-shiliu', '替石六打完最后一遍更', step, whereText, false, progress));
  }
  if (ch.ch7StoveOpen && !ch.ch7StoveDone) {
    let step;
    let progress;
    if (!ch.ch7StoveWood) {
      step = '去「门底街」无名食肆后门柴院「檐下干柴」（油布盖着的小柴堆）抱一捆干柴回来。';
      progress = '待拾干柴';
    } else if (!ch.ch7StoveFire) {
      step = '干柴抱回来了！回「门底街」无名食肆后厨点「后厨老灶」拨灰添柴，把灶火点起来。';
      progress = '柴已抱回，待生火';
    } else {
      step = '灶膛火已经起了。在「门底街」后厨老灶再点一次把热汤烧开，老灶会端给你回血丹和烈骨散（之后可用旧铜钱来换热汤药膏）。';
      progress = '火已起，待烧汤';
    }
    out.push(quest('ch7-stove', '无名食肆的老灶生火', step, '门底街（无名食肆后厨与檐下柴堆）', false, progress));
  }
  const ch7ActiveForSoul = ch.ch7Entered || where.startsWith('ch7-');
  if (ch7ActiveForSoul && !ch.CH07_soul_restored && !picked.ch7HanshuDefeated && !picked.ch7HoldDone) {
    out.push(quest(
      'ch7-soul-wick',
      picked.ch7Wick ? '护魂灯芯已得，可提前引魂' : '门檐下旧灯龛的护魂灯芯',
      picked.ch7Wick
        ? '护魂灯芯已经收在包里了。去「门楼·守门台」晚姝身旁点「引魂旧石灯」装上灯芯，提前把聚魂雾滩里的半魂引回来（引回后裂口痊愈、断固魂丹）。'
        : '想让半魂早点归位：去「门底街」门檐下旧灯龛旁找夹层里的「护魂灯芯」，拿到后再回门楼晚姝身旁的「引魂旧石灯」提前引魂（不提前做也会在韩戍战前自动引魂保底）。',
      picked.ch7Wick ? '门楼·守门台（引魂旧石灯）' : '门底街（门檐下旧灯龛）',
      false,
      picked.ch7Wick ? '灯芯已备' : '尚未寻得灯芯',
    ));
  }
  if (ch.ch7SistersTalked) {
    const notes = [
      { key: 'ch7WanshuWatchYears', tip: '在「门楼·守门台」再点晚姝本人说话，听她讲守门那些年的事' },
      { key: 'ch7LaozaoWanshuNote', tip: ch.ch7FoodRested ? '在「门底街」无名食肆再点一次「无名食肆·歇脚」坐下，看晚姝留下的那碗饭与话' : '在「门底街」无名食肆点「无名食肆·歇脚」：第一次先歇脚，歇过之后再点一次看晚姝留下的碗与话' },
      { key: 'ch7WatchWanshuNote', tip: `在「门底街」旧更铺点更簿看晚姝那一页${ch.ch7ShiliuLamp ? '' : '（更灯还没亮的话先点亮一次更灯再翻）'}` },
    ];
    const readCount = notes.filter((n) => Boolean(picked[n.key])).length;
    if (readCount > 0 && readCount < 3) {
      const remain = notes.filter((n) => !picked[n.key]).map((n) => n.tip);
      out.push(quest(
        'ch7-wanshu-notes',
        '晚姝留在街巷里的三桩旧事',
        `你已经读到其中 ${readCount} 桩，剩下的 ${3 - readCount} 桩这样找：${remain.join('；')}。`,
        '门楼·守门台与门底街',
        false,
        `旧事 ${readCount}/3`,
      ));
    }
  }

  return out;
}

function collectCh8SideQuests(ch, where, picked, c8) {
  const out = [];
  const inCh8Scope = where.startsWith('ch8-') || Boolean(c8.CH08_entered_bloodsea);
  if (!inCh8Scope) return out;

  // 残碑拓印（ch8 模块状态 c8.rubbings）
  const rub = isObj(c8.rubbings) ? c8.rubbings : {};
  const rubCount = [rub.rubEast, rub.rubWest, rub.rubNorth].filter(Boolean).length;
  if (rubCount > 0 && !c8.mazeSecretDone) {
    let step;
    if (rubCount < 3) {
      const left = [
        !rub.rubEast ? '东侧碑亭古碑' : '',
        !rub.rubWest ? '西侧碑亭古碑' : '',
        !rub.rubNorth ? '北巷残碑古刻' : '',
      ].filter(Boolean).join('、');
      step = `在「浅滩骨道·残碑滩」（血海西北残石窄缝进入的迷宫）继续拓剩下的古碑：${left}；集满 3 张后去中心广场点「无字镇魂碑（可献拓印）」换秘藏。`;
    } else {
      step = '三张古碑拓印已齐！去「浅滩骨道·残碑滩」中心广场找「无字镇魂碑」献拓印，领澄神露、赤焰矛（重复武器折经验）与经验秘藏。';
    }
    out.push(quest('ch8-rubbings', '残碑滩的三块古碑拓印', step, '浅滩骨道·残碑滩（残碑迷宫）', false, `拓印 ${rubCount}/3`));
  }

  // 血纹碑门与潮核（picked 中持久化）
  const openCount = BLOOD_GATES.filter((g) => Boolean(picked[g.flag])).length;
  const cores = Math.max(0, Math.round(Number(picked.mbgCores) || 0));
  const vaultLootPending = BLOOD_GATES.some((g) => g.vaultFlag && picked[g.flag] && !picked[g.vaultFlag]);
  if ((openCount > 0 || (cores > 0 && where === 'ch8-stele-maze')) && (openCount < 3 || vaultLootPending)) {
    const unopened = BLOOD_GATES.filter((g) => !picked[g.flag]).map((g) => g.label);
    const lootNote = BLOOD_GATES.filter((g) => g.vaultFlag && picked[g.flag] && !picked[g.vaultFlag]).map((g) => (g.vaultFlag === 'hcMazeVault1' ? '一号秘库里的木箱（内有霜岚双刃秘籍线索）' : '二号秘库里的木箱')).join('、');
    const stepParts = [];
    if (unopened.length) stepParts.push(`尚未开启的血门：${unopened.join('、')}（每开一扇耗 1 枚血纹潮核，当前你有 ${cores} 枚；杀迷宫鬼怪 +1、杀残碑血魔 +3）`);
    if (lootNote) stepParts.push(`已开门的秘库里还有箱子没拿：${lootNote}，回去点木箱开掉`);
    out.push(quest(
      'ch8-blood-gates',
      '残碑滩血纹碑门与秘库',
      `在「浅滩骨道·残碑滩」探索碑门秘库。${stepParts.join('；')}。`,
      '浅滩骨道·残碑滩（血门与秘库）',
      false,
      `血门已开 ${openCount}/3 · 潮核 ${cores}`,
    ));
  }

  // 葬门禁龛拔剑
  if (picked['mbgOpen:bloodGateZangmen'] && !picked.mazeZangmenTaken) {
    out.push(quest(
      'ch8-zangmen',
      '葬门禁龛里的终极魔剑',
      '葬门血纹碑门已经开了，门后葬门禁龛的剑冢可以进去拔剑了：在「浅滩骨道·残碑滩」找到「葬门剑冢」热点看剧情拔剑，得终极武器「血狱·葬门」。',
      '浅滩骨道·残碑滩（葬门禁龛剑冢）',
      false,
      '血门已开，剑冢未取',
    ));
  }

  // 血海旧物探索（血棘旧剑 + 旧护心）
  const touchedSword = Boolean(c8.CH08_got_blood_sword || c8.seenTakeSwordAgain);
  const touchedVest = Boolean(c8.CH08_got_blood_vest || c8.seenTakeVestAgain);
  if (!c8.CH08_optional_explore_done && (touchedSword || touchedVest)) {
    const missing = [!touchedSword ? '血棘旧剑（「取剑」旧物热点）' : '', !touchedVest ? '血海玄纹旧护心（「取护心」旧物热点）' : ''].filter(Boolean).join('、');
    out.push(quest(
      'ch8-optional-relics',
      '血海石脊上还没摸完的旧物',
      `你在「血海边缘·浅滩石脊」摸过一处旧物但还没摸全，剩下一处：${missing}。回到血海主图把剩余热点点了，完成旧物探索记录（顺带提升装备战力）。`,
      '血海边缘·浅滩石脊',
      false,
      `旧物 ${(touchedSword ? 1 : 0) + (touchedVest ? 1 : 0)}/2`,
    ));
  }

  return out;
}

function collectOneWayWarnings(ch, where, picked, c8) {
  const warnings = [];
  const lampPending = ['open', 'oil', 'lit'].includes(ch.ch6SideLamp) && !ch.ch6SideLampDone;
  const wellPending = ch.ch6SideWell !== 'done' && (ch.ch6SideWell === 'open' || ch.ch6WellLeavesDone || ch.ch6WellLampLit);
  const genshengPending = Boolean(picked.genshengPromise && !picked.genshengDone);

  if (where === 'ch6-well' && (lampPending || wellPending)) {
    warnings.push('从井口下井去来城为单向行程，下井前建议先回外院/井边办完下列未了之事：清和侧门灯要回外院复命才算数，玄一的拾叶与石灯也要在古井办妥。');
    if (genshengPending) warnings.push('你受托打听根生下落（芸娘之托），核档执事在天都观内院：下井去来城前记得先去内院问他，免得把托付带进井底。');
  } else if (where === 'ch6-well') {
    warnings.push(ch.ch6WellOpened
      ? '从井口下井去来城为单向行程：井壁旧石门通往山下来城，下去便进第七程；下井前确认外院侧门灯、内院旧纸槽名册与井边叶灯都已看过。'
      : '行前备忘：从观后古井开井下去往天都来城是单向行程。开井前若还想点清和的侧门灯、帮玄一拾叶点石灯或查内院名册，先把井边事办完。');
  } else if (where.startsWith('ch6-') && ch.ch6WellOpened && (lampPending || wellPending)) {
    warnings.push('天都观下井去来城是单向行程：你手上还有清和或玄一的井上未了之事，趁人还在天都观这几张图，先办完再回古井点下井。');
  }

  if (ch.CH05_saw_wan_tag && !ch.CH05_pact && !ch.CH05_unrest_cleared && (where.startsWith('ch5-') || ch.CH05_met_child)) {
    warnings.push('不可逆节点提醒：「赎岁契」换不换只能在护岁异动平息前与卖岁的孩子说定；岁街护岁一旦平息，换契选项就会收起。');
  }

  if (where === 'ch8-bloodsea' && c8.CH08_wanning_fight_done && c8.CH08_bloodsea_boss_defeated && !c8.CH08_retreated_to_well) {
    warnings.push('单向离章提醒：从血海东北旧石阶踏上逃亡后，就会一路冲向山顶古井并结算离开血海。血海西侧断柱间的「血纹镇魂坠」暗箱、石脊上的旧剑护心、以及残碑滩秘境里的拓印血门，都建议先收齐再逃。');
  }

  if (where.startsWith('ch9-') && ch.CH09_xie_gave_gourd && !ch.CH09_route_key) {
    warnings.push('夜坐抉择不可逆：双局与最终二选一一旦选定路线，就会直奔对应结局（中途无法回头改选）。在「山门外·老松石阶」点夜坐前，建议先在「存档」页手动存一档。');
  }

  return warnings;
}

/**
 * 构建当前「记事」页数据。
 * @param {object} chapter 剧情主状态（传 live chapter 或测试构造的普通对象均可）
 * @param {object} [options] 可选外部快照（relics / hasRelic / ch8 / flags）
 */
export function buildJournal(chapter, options = {}) {
  const ch = isObj(chapter) ? chapter : {};
  const opts = isObj(options) ? options : {};
  const picked = isObj(ch.picked) ? ch.picked : {};
  const where = typeof ch.where === 'string' ? ch.where : '';
  const c8 = (isObj(opts.ch8) && opts.ch8) || (isObj(ch.ch8) && ch.ch8) || {};
  const relicFn = (id) => relicHeld(id, ch, opts);

  // 支线汇总：主支线 + 第八章特有支线，urgent 排前、同优先级保持定义顺序
  const rawSide = [
    ...collectMainSideQuests(ch, where, opts, picked, relicFn),
    ...collectCh8SideQuests(ch, where, picked, c8),
  ];
  const sideQuests = rawSide
    .map((q, index) => ({ q, index }))
    .sort((a, b) => (Number(b.q.urgent) - Number(a.q.urgent)) || (a.index - b.index))
    .map(({ q }) => q);

  const chapterNum = inferChapterNum(ch, where, c8, opts);
  let mainGoal;
  switch (chapterNum) {
    case 1:
      mainGoal = ch1MainGoal(ch, where || 'banshan', opts);
      break;
    case 2:
      mainGoal = ch2MainGoal(ch, where || 'songjie', opts);
      break;
    case 3:
      mainGoal = ch3MainGoal(ch, where || 'bujian');
      break;
    case 4:
      mainGoal = ch4MainGoal(ch, where || 'ch4-luanshi');
      break;
    case 5:
      mainGoal = ch5MainGoal(ch, where || 'ch5-market-a');
      break;
    case 6:
      // 旧档第八程撤回后落在 ch6-well 古井图：直接给回第九程接续提示
      if (c8.CH08_retreated_to_well && !ch.CH09_returned_to_guan) {
        mainGoal = goal('回第九程：上观外石阶进抉择之夜', '你已从血海撤回古井。在当前古井图上点「上观外石阶（第九程 · 抉择）」回到第九程；切勿再点第六章下井。', '观后古井 → 观外冷茶·抉择之夜');
      } else {
        mainGoal = ch6MainGoal(ch, where || 'ch6-cloudroad', sideQuests);
      }
      break;
    case 7:
      mainGoal = ch7MainGoal(ch, where || 'ch7-stair', picked);
      break;
    case 8:
      mainGoal = ch8MainGoal(ch, where || 'ch8-bloodsea', c8);
      break;
    case 9:
      mainGoal = ch9MainGoal(ch, where || 'ch9-well');
      break;
    case 10:
      mainGoal = ch10MainGoal(ch, where || 'ch10-gate');
      break;
    default:
      mainGoal = goal('往前走，把没问完的话问完', '查看当前地图的路牌与 NPC 热点推进剧情。', mapCn(where) || '门前山道');
  }

  const oneWayWarnings = collectOneWayWarnings(ch, where, picked, c8);
  const hasCar = Boolean(opts.flags && opts.flags.hasSu7) || Boolean(opts.hasSu7);
  const rumors = BASE_RUMORS.map((r) => ({
    title: r.title,
    text: hasCar && r.title.includes('车辙传闻') ? `${r.text}（记：你身上已收着这辆车的车契。）` : r.text,
  }));

  return { mainGoal, sideQuests, oneWayWarnings, rumors };
}
