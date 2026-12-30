/**
 * 第十程《四结局》剧本数据（严格对齐 docs/story/《武来·请山》第十章·四结局.md V10.3 定稿）。
 * - 所有对白在此纯数据定义，chapter10.js 只负责状态机推进/旗标写入/10 秒轻交互/跳过补旗标；
 * - 内部 stage 状态只驱动 3D 演出（立绘移动、青芜渐隐、门隙崩裂、石灯、雷罚闪光、古碑古字等），不产生战斗 Boss。
 */

import { CUTSCENES } from './cutscenes';
import { combat } from '../stores/combatStore';

const NAME = { narr: '', xiaowu: '小武', qingwu: '青芜', luchen: '陆沉', xie: '谢孤鸿', mojie: '魔界使者', wanning: '晚宁', wanshu: '晚姝', baien: '仙使 · 白岑', envoy: '仙界', zhou: '老村长周伯', xiaoman: '小满', shan: '山' };

function hasZangmen() {
  return Boolean(combat?.owned?.zangmen);
}

export const ENDING_META = {
  ending1: { title: '结局一 · 宿命续章', theme: '门隙合上了，石栏上那件只缝了一半的衣裳，再没人来缝完。' },
  ending2: { title: '结局二 · 武来 · 归人', theme: '人是回来了，只是有些话，还得在以后的饭桌上慢慢说。' },
  ending3: { title: '结局三 · 黄泉倾覆', theme: '来城的灯一盏盏灭下去。没有一个人走过来跟他说话。' },
  ending4: { title: '结局四 · 人间灯火', theme: '半山居的灯还亮着。晚宁在堂屋里摆碗筷，给他留着门。' },
};

function L(who, text, aside = '', face = '') {
  const w = NAME[who] !== undefined ? who : 'narr';
  return { who: w, name: NAME[w], text, aside, face: face || '' };
}

// 统一把 lines 数组转成 storyStore playLines 需要的格式（带 id/portrait 由 chapter10 的 FACES 映射）
export function buildCh10Lines(rawList, faces) {
  return rawList.map((l, idx) => {
    const f = faces[l.face] || faces[l.who] || faces.narr;
    return {
      id: f.id || `ch10_${idx}`,
      name: f.name,
      portrait: f.portrait,
      text: l.text,
      aside: l.aside || '',
      marks: l.marks || null,
      choices: null,
    };
  });
}

/**
 * 为带 `cg` 配置的段落组生成 PPT 图卡分镜字幕：
 * - 取 st.lines 的 [cg.from, cg.to) 区间作为图卡字幕（闭开区间，to 省略则到末尾），原台词一字不改；
 * - 区间外的 before/after 仍由 chapter10 在 3D 里按原对白播，保证 3D 站位演出与 CG 画面内容精确对位。
 */
export function buildCh10CgSlides(st, faces) {
  if (!st || !st.cg || !st.cg.cgId) return [];
  const def = CUTSCENES[st.cg.cgId];
  if (!def || !Array.isArray(def.slots) || !def.slots.length) return [];
  const all = st.lines || [];
  const from = Math.max(0, Math.min(all.length, st.cg.from ?? 0));
  const to = Math.max(from, Math.min(all.length, st.cg.to ?? all.length));
  const slice = all.slice(from, to);
  const mapped = buildCh10Lines(slice, faces).map((l) => ({
    name: l.name || '',
    text: l.text,
    portrait: l.portrait || '',
    marks: l.marks || null,
  }));
  if (!mapped.length) return [];
  const n = def.slots.length;
  const out = [];
  if (n === 1) {
    out.push({ file: def.slots[0].file, motion: def.slots[0].motion || 'zoomIn', lines: mapped });
  } else {
    let cursor = 0;
    for (let i = 0; i < n; i++) {
      const remainSlots = n - i;
      const take = i === n - 1 ? mapped.length - cursor : Math.floor((mapped.length - cursor) / remainSlots);
      const bucket = mapped.slice(cursor, cursor + Math.max(0, take));
      cursor += bucket.length;
      if (bucket.length) out.push({ file: def.slots[i].file, motion: def.slots[i].motion || 'zoomIn', lines: bucket });
    }
  }
  return out;
}

/** 共通开场（天亮从古井下到来城门隙前；按 CH09_choice_via 插 0–2 句承接旁白） */
export function buildOpeningGroups(ctx) {
  const routeKey = ctx?.routeKey || '';
  const viaLines = [];
  if (ctx?.choiceVia === 'lost1') {
    viaLines.push(L('narr', '虎口被魔爪震裂的口子还在渗血。昨夜他挣过一次，没挣开；如今站在门隙前，只能接着往下走。'));
  } else if (ctx?.choiceVia === 'lost2') {
    viaLines.push(L('narr', '肩背上叫雷光燎过的麻意还没散。他低头看了眼握剑的右手，慢慢把它攥紧。'));
  }
  if (routeKey === 'ending3') {
    // 结局三专属进场：小武从后山暗径先奔门隙，晚宁仍在底下（隐藏立牌），陆沉/青芜随后追来由 e3_1 落位
    return [
      {
        cp: 'open_1', phase: 'opening', map: 'ch10-gate', place: 'opening',
        fx: { pos: { qingwu: null, luchen: null, wanshu: [-15.5, -20.5, 'ch10-gate'], wanning: null, xie: null }, darkness: 0, dawnWarmth: 0.12 },
        lines: [
          L('narr', '天亮了。云海上面看不见日头，只铺开一条灰白的天光。门隙深处的潮声一阵一阵，比昨夜沉得厉害。'),
          L('narr', '小武没走主井石阶，提着剑从后山暗径一路急行。魔界使者退在不远处的暗处，只低声催他快些动手，再不肯多说一个字。'),
          L('narr', '翻过最后一道山脊，门隙前的冷光迎面压下来。百步外门楼上，晚姝还被旧光痕缚在石栏边；更深处的血海里，只剩一点将熄未熄的光。'),
          ...viaLines,
        ],
        doneFlags: { CH10_common_opening: true },
      },
    ];
  }
  return [
    {
      cp: 'open_1', phase: 'opening', map: 'ch10-gate', place: 'opening',
      fx: { pos: { qingwu: [-2.2, -8.5, 'ch10-gate'], luchen: [4.0, -11, 'ch10-gate'], wanshu: [-15.5, -20.5, 'ch10-gate'], wanning: null, xie: [-21.5, 5, 'ch10-gate'] }, darkness: 0, dawnWarmth: 0.12 },
      lines: [
        L('narr', '天亮了。云海上面看不见日头，只铺开一条灰白的天光。'),
        L('narr', '小武和青芜顺着祖井的石阶下到来城。门隙深处的潮声一阵一阵，比昨夜沉得厉害。'),
        L('wanshu', '你们来了。'),
        L('xiaowu', '嗯。'),
        L('wanshu', '宁宁还在底下。没走，也不肯说话。'),
        L('qingwu', '她还在。'),
        L('wanshu', '在。像一盏还没灭的灯。'),
        ...viaLines,
        L('narr', '石桌上昨夜那壶茶，陆沉已经泼了。他只留了一句：天一亮，各走各的。'),
      ],
      doneFlags: { CH10_common_opening: true },
    },
  ];
}

/** 四结局步骤组（每组带 cp，读档可从该组 cp 切片恢复） */
export function buildRouteGroups(routeKey, ctx) {
  if (routeKey === 'ending1') return ending1Groups(ctx);
  if (routeKey === 'ending2') return ending2Groups(ctx);
  if (routeKey === 'ending3') return ending3Groups(ctx);
  return ending4Groups(ctx);
}

function ending1Groups(ctx) {
  const regretLines = (ctx?.choiceVia === 'lost2' || ctx?.choiceVia === 'lost1') ? [
    L('narr', '昨夜那一局，他输了。如今握剑的虎口还在发麻，连抬剑的力气都是硬撑出来的。'),
    L('xiaowu', '青芜，这一局我输了。我没能替你挣来别的路，也没能替你拦住他们……'),
    L('xiaowu', '让你走到这一步，不是你欠我的，是我没本事。你要怨我，我认。'),
    L('narr', '青芜看了他一眼，没有说话，只把袖口往手腕上拢了拢。'),
  ] : [];
  return [
    {
      cp: 'e1_1', phase: 'route',
      fx: { pos: { luchen: [3.5, -16, 'ch10-gate'], wanshu: [-15.5, -20.5, 'ch10-gate'] } },
      lines: [
        L('luchen', '我自己来写。'),
        L('narr', '陆沉取出天命名册，提笔蘸了旧墨，把自己的名字端端正正写进守门那一栏。'),
        L('luchen', '天都观陆沉，愿入此门，守此隙五十年。'),
        L('narr', '他搁下笔，走到门隙前的石纹圈里站定。名册上的旧金线浮起来，慢慢缠向他的脚踝。'),
        L('narr', '金线缠到一半停住了，悬在半空，像在等山自己点头。'),
        L('narr', '门楼上，晚姝攥紧了栏杆。'),
        L('wanshu', '他以前没进过名册……山能认他的名字么？'),
        L('luchen', '名字是给门看的。真站进来、不肯退的人，山自己会认。'),
        L('narr', '过了片刻，陆沉脚边的石纹亮起一圈淡光。金门旧刻上属于天都观的那道古纹，也跟着亮了一下。'),
        L('luchen', '它认了。五十年，从今天算。'),
        L('wanshu', '你把自己填进来了……五十年，你守得住么？'),
        L('luchen', '守得了就守。守不了，五十年后再说。'),
        L('narr', '晚姝脚边那道看不见的束缚松开了。她低头看了很久自己的手，慢慢迈离了那道石栏。'),
        L('wanshu', '……松了。'),
        L('luchen', '下山去吧。走之前把那支哄孩子的调子教给观里的小道童。往后门底下，不用再唱它了。'),
      ],
      doneFlags: { CH10_ending1_luchen_guard: true },
      fxAfter: { wanshuBound: 0, pos: { wanshu: [-11.5, -12, 'ch10-gate'] } },
    },
    {
      cp: 'e1_2', phase: 'route',
      fx: { baienPillar: 1, flash: '#f5e7bd', pos: { qingwu: [-1.5, -10, 'ch10-gate'] } },
      lines: [
        ...regretLines,
        L('narr', '门隙上方落下一道极冷的金色光柱。光柱里有人宣读法旨，嗓音清越，听不出一点起伏。'),
        L('baien', '仙界法旨：补山本源归位，遗厄消解。青芜，归位吧。'),
        L('xiaowu', '白岑……怎么又是你。'),
        L('baien', '法旨颁下，没有收回的道理。她身上那件东西，本就不属于她。'),
        L('qingwu', '小武……'),
        ...(hasZangmen() ? [L('narr', '看见金线缠上青芜，小武背上那柄葬门魔剑猛地一震，凶气顺剑柄往掌心撞——他死死按住剑柄，山印的暖意护住心口才没让凶气炸开，可手背青筋已根根暴起。')] : []),
        L('narr', '金线从她手腕和心口缠上来。石栏上搭着她照阿桑教的针法补的一件旧布衫——领口那块补丁只缝了一半，针还别在针脚上。'),
        L('qingwu', '别让他们……把我当成一件东西。'),
        L('xiaowu', '青芜——！'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e1_2b', phase: 'route',
      cg: { cgId: 'ch10-cg-e1-qingwu-taken', from: 0, to: 6 },
      fx: { qingwuOpacity: 0.65, darkness: 0.12 },
      lines: [
        L('narr', '她的手开始变淡。指尖的轮廓一寸寸透明下去，像墨滴进了清水里。'),
        L('qingwu', '我好像……有点冷了。'),
        L('narr', '小武扑上去抓她的手腕，五指从她腕间穿了过去，只攥住一把冷风。'),
        L('xiaowu', '青芜！抓住我的手！'),
        L('qingwu', '小武……我不想补山。'),
        L('qingwu', '我想回不见村。'),
        L('narr', '她低头看了一眼自己半透明的手。那点残光闪了一下，灭了。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e1_2c', phase: 'route',
      fx: { qingwuOpacity: 0, baienPillar: 0, leftCloth: true },
      lines: [
        L('narr', '门隙边只剩一团极淡的冷光，顺着石缝沉回山腹。山体深处传来一声极轻的石缝合拢声。'),
        L('narr', '风掀起石栏上那件旧布衫的一角。领口那半根线悬在半空，晃了晃，再没有人把它收针。'),
        L('luchen', '……裂口合上了。'),
      ],
      doneFlags: { CH10_ending1_qingwu_gone: true },
    },
    {
      cp: 'e1_3', phase: 'route',
      fx: { sealChains: 0.8, lamps: [1, 1, 1, 0], pos: { wanning: [2.0, -18, 'ch10-gate'] } },
      lines: [
        L('luchen', '小武，到阵眼来。把山应印记按进石环。'),
        L('xiaowu', '……嗯。'),
        L('luchen', '它认你。按住别松手，旧径就能通到她那边。'),
        L('narr', '小武把手掌按进石环中央。印记浮起一线淡纹，一道窄窄的光桥从门前一直铺到血海浅滩。'),
        L('narr', '晚宁低头看着脚下那道光，握剑的手松了些。她站了很久，终于试探着朝这边迈了一步。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e1_3b', phase: 'route',
      fx: { pos: { wanning: [0.8, -12, 'ch10-gate'] }, lamps: [1, 1, 1, 1] },
      lines: [
        L('xiaowu', '晚宁。'),
        L('narr', '她顺着光桥慢慢走过来，一直走到桥这头。抬头看他的时候，那双眼里只有戒备，没有认出人来。'),
        L('wanning', '……你是……', '', 'wanningLost'),
        L('narr', '她没叫他的名字。握剑的手指反而收紧了一分。'),
        L('wanshu', '宁宁！'),
        L('narr', '晚宁听见声音转过头。晚姝跑过来一把抱住她，她身子僵了僵，才慢慢垂下手。'),
        L('luchen', '带她回去。这里交给我。'),
        L('luchen', '我守着这道约守了半辈子，轮也该轮到我自己站一回。五十年满的那天，再看吧。'),
      ],
      doneFlags: { CH10_ending1_wanning_back: true },
    },
    {
      cp: 'e1_4', phase: 'epilogue',
      fx: { baienPillar: 0, dawnWarmth: 0.05, darkness: 0.05 },
      lines: [
        L('narr', '五十年就这么过去了。旧约没废。天都观的香火一年比一年冷清，剩下的几个弟子勉强撑着山门。'),
        L('narr', '来城的门隙稳住了，血潮再没漫上来。山下人照常过日子，没人知道门底下坐着谁。'),
        L('narr', '不见村还困在夹缝里。阿桑的针线筐还在老地方，摊子上时常搭着一件没缝完的衣裳，没人来取，也没人收走。'),
        L('narr', '周伯问过一回「那个爱收针线的姑娘怎么不来了」，阿桑低着头穿针，穿了两回才穿上，半天只说了两个字：「走了」。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e1_5', phase: 'epilogue',
      fx: { leftCloth: false },
      lines: [
        L('narr', '山门外，谢孤鸿还是五十年前那张年轻的脸。他还卡在当年的夹缝里，岁月到了他身上就停了步。'),
        L('narr', '门里的陆沉一年年熬老了，山下的晚宁和晚姝鬓角也添了白霜。只有他的头发一根没白。'),
        L('narr', '他靠在老松根下，脚边没放酒壶。'),
        L('xie', '小武，过来坐会儿。'),
        L('xie', '别总皱着眉。五十年前的规矩不是你定的，悔也悔不回来。'),
        L('xiaowu', '谢前辈，青芜她……'),
        L('xie', '我知道。好端端一个姑娘，说没就没了。'),
        L('xie', '记着她罢。记着她，比忘了她强。'),
        L('xie', '回去罢。把自己的日子过好，别老回头看。'),
        L('narr', '半山居的灯还亮着。只是门楣下那盏灯，往后还得替旧约一直守下去，亮到下一个五十年。'),
        L('narr', '五十年里，又一轮灯帖照旧送进了天都观。小武鬓角也添了霜色，仍守着半山居的灯，逢年过节替门里的陆沉递一回灯油。'),
        L('narr', '晚宁眼里的戒备一年年淡了，见了他会停下来叫一声名字，可血海以前的事，始终像隔在雾那头，再也想不起来。'),
      ],
      doneFlags: { CH10_ending1_old_pact_continues: true, CH10_ending1_complete: true },
    },
  ];
}

function ending2Groups(ctx) {
  const regretLines = (ctx?.choiceVia === 'lost2' || ctx?.choiceVia === 'lost1') ? [
    L('narr', '昨夜剑锋几乎脱手的震麻还留在指骨里。这一局他没能打赢，没能给她挣来一条不用冒险的路。'),
    L('xiaowu', '青芜，昨夜是我输了。我没能替你挡住雷，也没能替你争来别的法子。'),
    L('xiaowu', '现在让你自己拿针去试，不是我替你安排好了，是我实在没办法了……你要怨我，我认。'),
    L('narr', '他说完把头低下去，不敢看她的眼睛。'),
  ] : [];
  return [
    {
      cp: 'e2_1', phase: 'route',
      fx: { pos: { qingwu: [-1.2, -11, 'ch10-gate'], luchen: [6, -14, 'ch10-gate'] } },
      lines: [
        ...regretLines,
        L('qingwu', '把针给我。'),
        L('xiaowu', '青芜……'),
        L('qingwu', '给我。我自己来。'),
        L('narr', '小武从怀里摸出那根旧银针。针很轻，针尾磨得发亮，半点儿宝光也没有。'),
        L('narr', '针刚落进青芜掌心，忽然轻轻震了一下，泛起一层极细的暖银光。'),
        L('narr', '借着这点光，一截平日看不见的细金线显了出来：一头从她心口牵到腕间，另一头绷得笔直，伸进门隙外的天际。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e2_1b', phase: 'route',
      cg: { cgId: 'ch10-cg-e2-cut-thread', from: 0, to: 5 },
      fx: { flash: '#fff4cf', pulseT: 1, sealChains: 0.85 },
      lines: [
        L('qingwu', '我叫青芜，不是你们要收回去的山妃。'),
        L('narr', '银针抵上那截金线，她只轻轻往前一送。'),
        L('narr', '金线断了。没有冲天的金光，只有一声琴弦崩断似的轻鸣，震得空气微微一荡。'),
        L('narr', '断口像烧断的蚕丝，一寸寸碎成细金屑，让晨风一吹就散了。'),
        L('narr', '一缕暖白雾气从她心口逸出来，慢慢沉回山下。'),
        L('narr', '她晃了一下，小武一把扶住她的手臂。'),
        L('qingwu', '我还在……'),
        L('xiaowu', '嗯。还在。'),
        L('narr', '她腕间那股撑住山石的气息散了，风一吹，衣袖瘪下去半截。她从此只是个会饿会冷的凡人姑娘。'),
      ],
      doneFlags: { CH10_ending2_qingwu_refused: true, CH10_ending2_qingwu_mortal: true },
    },
    {
      cp: 'e2_2', phase: 'route', map: 'ch10-well', place: 'well',
      cg: { cgId: 'ch10-cg-e2-luchen-thunder', from: 0 },
      fx: { darkness: 0.3, ancientSteleGlow: 0, pos: { luchen: [2.8, -8.5, 'ch10-well'], qingwu: [-3, 1, 'ch10-well'], wanshu: [-9, -6, 'ch10-well'] } },
      lines: [
        L('narr', '同一时刻，天都观山门旧阵上空，云层里浮出一页焦金色的古字——立约时写下的罚则。'),
        L('narr', '执律雷尊昨夜已退，仙部没有再派人来。可那页纸上的雷火，是旧约自己要落的。'),
        L('luchen', '天都观今日，不执行。'),
        L('narr', '第一道白雷裹着暗金古纹劈下来。陆沉抬手按在旧阵碑上，硬把雷火往自己脚边引。'),
        L('narr', '石碑上的阵纹亮了一瞬便寸寸裂开。他双膝砸在石阶上，后排的年轻弟子被震翻在地。'),
        L('luchen', '旧约……是人写的。人写的，就能改。'),
        L('narr', '第二道雷紧接着落下来。旧阵塌了。陆沉撑了一下没撑住，这一身道基像口被砸穿的枯井，彻底见了底。'),
        L('narr', '雷光止在观门之前，没有一道落到青芜身上。维系了五十年的那根锁链，到这里断了。'),
      ],
      doneFlags: { CH10_ending2_luchen_broken: true, CH10_ending2_oldpact_broken: true },
    },
    {
      cp: 'e2_2b', phase: 'route', map: 'ch10-gate', place: 'fromWell',
      fx: { darkness: 0.12, wanshuBound: 0, sealChains: 0.2, pos: { wanshu: [-12, -13, 'ch10-gate'], qingwu: [-2.2, -8.5, 'ch10-gate'], luchen: [4.0, -11, 'ch10-gate'] } },
      lines: [
        L('wanshu', '……松了。'),
        L('narr', '来城猛地一震。晚姝脚边的束缚散了，她踉跄半步扶住石栏，抬头就往石阶下跑。'),
        L('wanshu', '宁宁还在下面！'),
        L('narr', '远处山门的石阶上，陆沉撑着半块碎碑抬起头来。'),
        L('luchen', '……天都观的旧约，到今天为止了。'),
        L('narr', '门隙下的水声却越来越响。旧锚断了，门隙正在往下坠。'),
      ],
      doneFlags: { CH10_ending2_wanshu_free: true },
    },
    {
      cp: 'e2_3', phase: 'mechanic',
      fx: { bloodTideY: -1.8, gateRift: 0.55 },
      lines: [
        ...(hasZangmen() ? [L('narr', '剑冢里拔出来的那柄葬门凶剑在他背上低鸣不止，五十年前封门的煞气与门隙深处的潮声遥遥相碰，被他咬紧牙关稳稳压了回去。')] : []),
        L('xiaowu', '山，听着。'),
        L('xiaowu', '让她回来。'),
        L('xiaowu', '我押半条魂魄。'),
        L('narr', '半条魂魄离体的滋味，像被人从心口生生抽走一根筋。他指尖霎时凉透，眼前发黑，却仍扶着石栏站直了。'),
        L('narr', '山没有应声。门隙边那枚淡得快看不见的山应印记，重新亮了一点。'),
      ],
      doneFlags: { CH10_ending2_return_started: true },
    },
    {
      cp: 'e2_3l', phase: 'mechanic', kind: 'light', lightKey: 'return',
      light: { label: '晚宁，回来', autoLabel: '静观这段', dur: 10, maxClicks: 2, tip: '点一下喊一声晚宁的名字，替她把眼前的潮气拨开一分；不点，光也会一直替她照着路。' },
      lines: [
        L('narr', '青芜扶着石栏，指尖抖得厉害，声音却一声比一声清楚。'),
        L('qingwu', '晚宁，岸在这里！顺着光往岸上走！'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e2_3b', phase: 'route',
      fx: { pos: { wanning: [1.2, -13, 'ch10-gate'] }, bloodTideY: -2.4, gateRift: 0.3 },
      lines: [
        L('narr', '暗红的潮水退下去一线。晚宁握着剑站在石阶下，抬起头，一步一步自己走上了岸。'),
        L('xiaowu', '晚宁……'),
        L('narr', '她抬眼看他，像看一个认得却记不起名字的人。看了半晌，她先挪开了目光。'),
        L('wanning', '……姐？', '', 'wanningLost'),
        L('wanshu', '在！宁宁，姐在这儿！'),
        L('narr', '她认得姐姐。转头再看小武时，却只客气地往后退了半步。'),
      ],
      doneFlags: { CH10_ending2_wanning_back: true, CH10_ending2_soul_half_lost: true },
    },
    {
      cp: 'e2_4', phase: 'epilogue',
      fx: { darkness: 0.45, dawnWarmth: 0.2, gateRift: 0.15 },
      lines: [
        L('narr', '来城在脚下轻轻一震。旧街没有塌，只是整条街连同街两边的灯、还没散尽的亡魂，都顺着山腹的裂隙慢慢沉了下去。'),
        L('narr', '像整座山伸出双手，把它们捧进自己怀里收好。'),
        L('narr', '她那一针砸断了锁，本源却只回来了一半，山腹的旧伤没能全合拢。门隙的锁没了，山只好自己沉下来压住它。'),
        L('narr', '那一针断得太快，另一半本源随断契散进了山隙深处，再也收不回来。回来的这一半够她做个会饿会冷的凡人，却补不回仙家认定的补山根骨。'),
        L('narr', '从那天起，来城旧街的灯亮得少了。老灶的石火有时还冒着一星。山收住了城，也把自己的伤一并关在了山里。'),
        L('narr', '陆沉道基尽毁，再执不起剑。他留在空下来的天都观里种茶扫阶，替山下人守着不再落雷罚的山门。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e2_5', phase: 'epilogue',
      fx: { darkness: 0.08, dawnWarmth: 0.35 },
      lines: [
        L('narr', '山门外，谢孤鸿坐在石阶上。他脚边没摆酒壶，睡得倒比昨夜安稳些。见小武来，他拍了拍身边的石头。'),
        L('xie', '晚宁回来了没？'),
        L('xiaowu', '回来了。'),
        L('xie', '那就好。人回来，就比什么都强。'),
        L('narr', '说完他沉默了一会儿，抬手摸了摸眼角，笑了笑。眉间那点绷了五十年的纹路，松开了。'),
        L('narr', '风从松林里过。小武对着山腹的方向站了许久，终于开口。'),
        L('xiaowu', '山。你到底是个什么东西？'),
        L('narr', '很久以后，像有一阵风穿过整座山的石缝，落进他心里。'),
        L('shan', '你们叫我山。石头是我。风经过的地方，也是我。你们走过的路，在我身上。'),
        L('shan', '我听见了。但我不知道，怎样才能让每个人都回家。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e2_6', phase: 'epilogue', map: 'ch10-gate', place: 'fromWell',
      fx: { darkness: 0, dawnWarmth: 0.85, seasonK: -1, pos: { wanning: [1.2, -10.5, 'ch10-gate'], xiaowu: [1.5, -8, 'ch10-gate'], xie: null } },
      lines: [
        L('narr', '数日后的傍晚，半山居檐下。雨刚停，檐外石阶被洗得发亮，桌上两碗热汤冒着白汽。小武坐在门槛边，灯光把他的影子拉得很长，旁边还叠着一道极淡的暗红影子。'),
        L('wanning', '小武。', '', 'wanningLost'),
        L('narr', '晚宁端着一件补好的旧外衫过来，放到他膝上，没有马上走，在他旁边坐下了。'),
        L('wanning', '我脑子里总像隔着一层水。', '', 'wanningLost'),
        L('wanning', '……我们以前，是不是很熟？', '', 'wanningLost'),
        L('narr', '小武的手停了一下。他没提血海，也没提那半条魂。'),
        L('xiaowu', '嗯，认识很久了。'),
        L('xiaowu', '我来山里第一天，是你把我领进门的。'),
        L('xiaowu', '想不起来就先不想。咱们住在一块儿，日子长着呢。'),
        L('narr', '晚宁看着他点了点头，把桌上那碗还热着的汤往他手边推了推。'),
        L('wanning', '……那你慢慢跟我说。', '', 'wanningLost'),
        L('narr', '小武笑着应了一声，笑意却比从前慢半拍才漫上来，指尖也总是凉的。他没提那些冷，只把碗往热汤边上挪了挪。'),
        L('narr', '门楣下的旧灯在风里晃了晃。桌上那碗汤还冒着热气，晚宁伸手替他把灯芯拨亮了一点。'),
      ],
      doneFlags: { CH10_ending2_complete: true },
    },
  ];
}

function ending3Groups(ctx) {
  const lost1 = ctx.choiceVia === 'lost1';
  const preLines = lost1 ? [
    L('narr', '手腕被残余的魔雾震得发麻，剑几乎握不住。他认了输，也认了丢脸；只有昨夜井边那句「门开多大没人逼你」，他还想赌最后一回。'),
    L('narr', '只要门开一道缝，只要她能回来……往后要天都观问罪，他也认了。'),
    L('xiaowu', '……晚宁，回来。', '嗓音哑得厉害'),
  ] : [
    L('narr', '他脑子里翻来覆去，只剩井边使者那句保证：「只是借你的劲开一道缝让你接她，门开多大没人逼你」。'),
    L('narr', '他不想青芜没了，不想陆沉去填门，也不想让晚宁在底下把自己忘干净。就喊这一声，把人抢回来，门他自己来顶。'),
    L('xiaowu', '晚宁——！回来——！'),
  ];
  return [
    {
      cp: 'e3_1', phase: 'route',
      fx: { pos: { wanning: null, qingwu: [-2, -10, 'ch10-gate'], luchen: [3.5, -16, 'ch10-gate'], wanshu: [-15.5, -20.5, 'ch10-gate'], xie: null } },
      lines: [
        L('narr', '门隙前的冷风迎面扑来。脚还没站稳，陆沉已带着弟子从另一侧山道追下来，青芜跟在后面；门楼上，晚姝还绑在百步外的石栏边。'),
        L('narr', '晚姝一见他停在锁前，扑到石栏边，喊得嗓子都劈了。'),
        L('wanshu', '别开口！你听见没有——别在那里开口！'),
        L('luchen', '小武，停下！', '山道方向传来'),
        L('qingwu', '小武，你别喊——'),
        ...preLines,
        ...(hasZangmen() ? [L('narr', '小武背上那柄葬门魔剑忽然低低嗡鸣起来，剑脊里的血气顺着他的手腕往上窜，却被掌心山应印记的暖光稳稳压住。')] : []),
        L('narr', '他没求山，也没拿东西去押。这一下的劲气全是他自己的，混着山应印记的光，结结实实砸在门隙的仙锁上！'),
        L('narr', '缠在门隙上的仙锁嗡嗡急响，绷得笔直。第一根锁链「咔啦」一声，断了！'),
      ],
      doneFlags: { CH10_ending3_gate_opened: true },
    },
    {
      cp: 'e3_2', phase: 'route',
      fx: { gateRift: 0.5, sealChains: 0.5, bloodTideY: -2.1, pos: { wanning: [2.2, -22, 'ch10-gate'] } },
      lines: [
        L('narr', '黑雾里传来使者一声极轻的笑。'),
        L('mojie', '锁松了。'),
        L('narr', '门隙深处，暗红的水雾往两边一退，让出一条窄窄的水路。'),
        L('narr', '浅滩上站了许久的晚宁，睫毛忽然动了一下。她扶着剑慢慢抬头，朝亮起来的石阶转过身，真的迈出了一步。'),
        L('xiaowu', '晚宁！你能走……你能走回来！'),
        L('xiaowu', '她动了！晚宁她真的动了！'),
        L('narr', '他往前抢了一步，朝她伸出手。这一刻他是真信的。'),
      ],
      doneFlags: { CH10_ending3_mojie_used: true },
    },
    {
      cp: 'e3_3', phase: 'route',
      cg: { cgId: 'ch10-cg-e3-gate-breach', from: 0, to: 8 },
      fx: { gateRift: 1.0, sealChains: 0, bloodTideY: 0.6, darkness: 0.72, flash: '#ff5a4e', lamps: [0, 0, 1, 1] },
      lines: [
        L('narr', '晚宁的脚刚要踏上第二级台阶，门隙上松开的锁，忽然齐齐一响。'),
        L('mojie', '地府的门既然开了，开多宽、放什么进来，可就轮不到你说了算了。'),
        L('narr', '一团黑雾像巨手抠进门缝，狠狠往两边一撕！细缝裂成数丈宽的巨口，黑红的潮水轰然喷了出来！'),
        L('narr', '脚下猛地一晃。石栏断了，门楼的石灯接连炸开，远处来城旧街的灯一片接一片地灭。'),
        L('xiaowu', '停下！她已经出来了——关上门！我让你关门！'),
        L('narr', '他拼命把山应印记按回门框。印记上的光只闪了两下，噗地一下，灭了。'),
        L('mojie', '我只说过，她能顺着水爬回岸上。几时答应过你，只放她一个从黄泉里出来？'),
        L('mojie', '娃娃，你真当天下有白捡的便宜？喊一嗓子，黄泉就把人还你，喊完了门还替你乖乖关上？'),
        L('mojie', '门后等这一口气的，是整座黄泉。'),
        L('narr', '他伸手去抓那团黑雾，手掌直直穿了过去。井边那句「没人逼你」还在耳朵边上，这扇门却再也不听他的了。'),
        L('narr', '小武跌坐在湿冷的石阶上，手里的剑撑着地，撑不住。'),
        L('xiaowu', '它拿她当饵……'),
        L('xiaowu', '门是我亲手打开的。'),
      ],
      doneFlags: { CH10_ending3_chaos: true, CH10_ending3_deceived: true },
    },
    {
      cp: 'e3_4', phase: 'route',
      cg: { cgId: 'ch10-cg-e3-wanning-sword', from: 0 },
      fx: { pos: { wanning: [1.6, -14, 'ch10-gate'] }, lamps: [0, 1, 0, 0] },
      lines: [
        L('narr', '晚宁从血海边的浅滩跨上了窄石阶。湿发贴在脸侧，剑尖往下滴着暗红的水。'),
        L('narr', '小武连滚带爬扑过去，一把攥住她的手臂，眼泪糊了一脸。'),
        L('xiaowu', '晚宁！别怕，是我，小武！跟我走，我们离开这儿！'),
        L('narr', '她低头看了一眼他抓着的手，慢慢抬起头。那双眼睛很亮，干干净净的，只是不认得他。'),
        L('narr', '她猛地一挣，往后退了半步，剑横在两人中间。'),
        L('wanning', '……你是谁？', '', 'wanningLost'),
        L('narr', '小武的手僵在半空。远处的灯还在一盏一盏往下灭。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e3_5', phase: 'route',
      fx: { darkness: 0.85, lamps: [0, 0, 0, 1], pos: { qingwu: [-5, -8, 'ch10-gate'], luchen: [5, -16, 'ch10-gate'], xie: [-7, -2, 'ch10-gate'] } },
      lines: [
        L('narr', '晚姝在门楼上拼命哼那支调子，调音刚起就被潮声冲散。她想冲下去，可脚腕上的旧光痕把她死死钉在原地。'),
        L('wanshu', '宁宁——别看水！姐在这儿……'),
        L('narr', '青芜推开小武跪扑到裂缝边，双手死死按进泥水里，指缝里也往外渗光。'),
        L('qingwu', '你让开！我得先把这地缝按住！'),
        L('qingwu', '不行……缝太大了，我按不住！'),
        L('narr', '那点亮光一碰到黑潮就散了。她终于松了手，爬起来转头去拽那几个吓呆了的村民残魂。'),
        L('luchen', '结阵，封住门隙！', '陆沉带弟子在山道急喝'),
        L('narr', '黑潮正面撞上来，旧阵的阵纹一层压一层地暗下去。弟子们被掀翻在地，陆沉撞在断碑上，扶着碑才没倒下，嘴角流下一道血。'),
        L('luchen', '我不杀你。杀了你，这扇门也关不上。'),
        L('luchen', '从今天起，别再跟我说你是为了救人。'),
        L('luchen', '天都观的弟子都听着！下山去村道口结残阵，能护住一个是一个，门里的事别管了！'),
      ],
      doneFlags: { CH10_ending3_wanshu_trapped: true, CH10_ending3_wanning_temporary: true },
    },
    {
      cp: 'e3_5b', phase: 'route',
      fx: { darkness: 0.88, baienPillar: 0.8, pos: { xie: [-10, 1, 'ch10-gate'] } },
      lines: [
        L('narr', '谢孤鸿脸上的笑早没了。他酒都没碰，抄起石阶上一柄旧剑就往门隙冲。'),
        L('narr', '还没冲到门前，第一股气浪迎面把他掀飞出去，重重摔在石阶下，铁剑脱手滑出老远。'),
        L('narr', '他撑着石板想再爬起来，第二批黑潮已经漫过他身边，朝山下村子涌去。'),
        L('narr', '他扶着剑慢慢站起来，回头看了小武一眼。那一眼里什么都没有。'),
        L('narr', '他没过来，也没骂一句，转过身一瘸一拐地朝山下的哭喊声走去。'),
        L('baien', '仙部封域令：天都观小武，私毁旧约、强启幽冥地府门隙，仙界记名，永不宽赦。', '云端宣读封令'),
        L('narr', '金色的封域巨网在远空张开。仙界派来的不是救兵，是一张只罩住灾口、不让它烧上天的网。'),
        L('mojie', '她就在那儿站着呢。'),
        L('mojie', '别处淹成什么样，不归我管。门开了，我的差事就完了。'),
        L('narr', '黑雾顺着裂口往里退，转眼就不见了。连一句多余的话都没留给他。'),
      ],
      doneFlags: { CH10_ending3_qingwu_fails: true },
      phaseAfter: { fx: { pos: { xie: null } } },
    },
    {
      cp: 'e3_6', phase: 'epilogue',
      fx: { darkness: 0.95, lamps: [0, 0, 0, 0], gateRift: 1.0, bloodTideY: 0.9, pos: { xie: null } },
      lines: [
        L('narr', '来城的旧街一片接一片黑下去。夹缝那边也在震，走不动的残魂被潮气吞了进去。连半山居门楣下那点暖光，也在雾里晃了晃，灭了。'),
        L('narr', '小武一个人站在越裂越宽的地缝边上。青芜、陆沉、谢孤鸿各自往山下救人去了，晚姝还被钉在门楼的石栏边，哼到一半的调子断在潮声里——没有一个人往他这边看一眼。'),
        L('narr', '风卷着黑灰扑在脸上，他站了很久，慢慢把剑拔了出来。'),
        L('narr', '他往前挪了两步，站到晚宁和那片黑潮中间。剑在抖，他没再退。'),
      ],
      doneFlags: { CH10_ending3_complete: true, CH10_ending3_wanning_memory: false },
    },
  ];
}

function ending4Groups(ctx) {
  const earringLines = ctx.earringHeld
    ? [
        L('narr', '她说着，指尖碰了碰耳侧的素银耳环。'),
        L('wanning', '先前在云海的夜市，我差点拿这只耳环去换那张赎岁契。', '', 'wanningWarm'),
        L('wanning', '那时候我舍不得。姐留给我的东西，换一张连那孩子都说不准灵不灵的纸，换了我也睡不着。这会儿摸着它，倒觉得幸好没换出去。', '', 'wanningWarm'),
        L('xiaowu', '那时候换不换，都不是你的错。'),
        L('wanning', '嗯。戴着它，好歹还能摸着一点从前。', '', 'wanningWarm'),
      ]
    : [
        L('wanning', '这只耳朵上空着。在夜市那会儿，我把那只递出去了。', '', 'wanningWarm'),
        L('xiaowu', '我记得。那张赎岁契换回来，好歹替你挡过一回风。'),
        L('wanning', '一只耳环算什么。当时只想着多换一点指望回来，盼着真到了忘事那天，还能留得住一点从前。', '', 'wanningWarm'),
        L('xiaowu', '剩下这一只，好好留着，别再弄丢了。'),
        L('wanning', '我自己会看着。你管好你自己罢。', '', 'wanningWarm'),
      ];

  const epilogueDetails = [];
  if (ctx.riceSent) epilogueDetails.push(L('narr', '来城那间无名食肆再没开门。门口却多了一张干净矮桌，桌上日日摆着一碗热饭，没人收走。'));
  if (ctx.score) epilogueDetails.push(L('narr', '旧调谱被晚宁收进了木匣最上层。闲下来的时候，晚姝哼前两句，晚宁能轻轻接第三句。'));
  if (ctx.letter) epilogueDetails.push(L('narr', '姐姐临走前塞进灶缝的那封密信，晚宁一直收在木匣里，纸角都被摸得发软了。'));

  return [
    {
      cp: 'e4_1', phase: 'route',
      fx: { pos: { qingwu: [-1.2, -10, 'ch10-gate'] } },
      lines: [
        L('qingwu', '把针给我。'),
        L('narr', '小武把旧银针递还给她。青芜走到门隙前，抬头看了一眼云端停着的金线，又低头看了看脚下的大山。'),
        ...(hasZangmen() ? [L('narr', '小武背上那柄葬门魔剑忽然轻轻震了一下，像是不甘就这么收锋；他伸手按住剑柄，山应的暖意顺着掌心渡过去，剑身的血气慢慢沉了下去。')] : []),
        L('qingwu', '这一回，不用谁抽我。我自己还给山。'),
        L('qingwu', '本源可以还给山。但青芜这个人，不归你们收。'),
        L('narr', '她没有刺断那根线。她把旧银针抵在心口前，像拆一道缝错的旧线，把连着山的本源一寸一寸往外引。'),
        ...(ctx.mazeSecret ? [
          L('narr', '小武望着那根没有断的线，忽然想起残碑滩无字碑底刻着的那行小字——别拆门，替她留一条自己回来的路。原来那座碑要等的，就是今夜这一步。'),
          L('xiaowu', '不拆门。这条让她回来的路，我替她守着。'),
        ] : []),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_1l', phase: 'mechanic', kind: 'light', lightKey: 'guisource',
      light: { label: '稳住阵眼，陪她慢慢来', autoLabel: '静观这段', dur: 10, maxClicks: 1, tip: '点一下替她稳住气息，或者不点，静静看完就好。' },
      lines: [],
      doneFlags: { CH10_ending4_qingwu_returned: true, CH10_ending4_qingwu_mortal: true, CH10_ending4_no_thunder: true },
      phaseAfter: { end4Phase: 1, fx: { gateRift: 0.22, darkness: -0.02, dawnWarmth: 0.2, lamps: [1, 1, 1, 1] } },
    },
    {
      cp: 'e4_1b', phase: 'route',
      fx: { dawnWarmth: 0.25 },
      lines: [
        L('narr', '最后一缕本源离体时，青芜的膝盖软了一下。她扶住石栏站稳，脚下裂开的那道山缝，正一寸一寸合拢。'),
        L('narr', '山收下了那份本源，把旧伤补好。至于青芜这个人，连同她记得的一切，山一点也没碰，全留给了她。'),
        L('narr', '她脸色发白，喘了口气，倒笑了一下。'),
        L('qingwu', '还完了。'),
        L('xiaowu', '嗯。'),
        L('qingwu', '我还是青芜。'),
        L('xiaowu', '是。你还是青芜。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_2', phase: 'route', map: 'ch10-well', place: 'well',
      fx: { ancientSteleGlow: 1, dawnWarmth: 0.3, pos: { luchen: [3, -8.5, 'ch10-well'], wanshu: [-8, -5, 'ch10-well'], qingwu: [-3, 0, 'ch10-well'] } },
      lines: [
        L('narr', '祖井边，陆沉看着脚边合拢的山纹，手停在旧阵碑上。'),
        L('luchen', '旧话……没有人试成过。'),
        L('narr', '他话音还没落，身后最老的那块祖碑上，一行几百年没亮过的古字，一个一个亮了。'),
        L('narr', '「山不自持，借人相持；山伤既合，凡约自息。」'),
        L('luchen', '五十年了。我总当这行字是前人写来哄自己宽心的……原来山一直没忘。'),
        L('luchen', '我守着这条旧约，不是舍不得观主这个位置。我是怕一撤了守门的人，山下那些人连个躲处都没有。'),
        L('luchen', '用活人填门隙，是错的。这件事我今日认下。天都观从今日起，再不执行下一轮。'),
        L('luchen', '旧约，到这里为止。'),
        L('narr', '晚姝身上最后一道旧光纹静静散了。没有落雷，也没有人宣判。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_2l', phase: 'mechanic', kind: 'light', lightKey: 'soulguide',
      light: { label: '点亮引魂石灯', autoLabel: '静观这段', dur: 12, maxClicks: 3, tip: '点一下点亮一盏石灯，送几个村民往前走；不点他们也会慢慢走到云海边。' },
      fx: { souls: 6, dawnWarmth: 0.45 },
      lines: [
        L('narr', '陆沉在旧阵前坐下，双掌按上旧碑。晚姝走到门楼石栏边，低声哼起那支哄孩子的旧调子。'),
        L('wanshu', '宁宁，你看灯。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_2b', phase: 'route',
      fx: { souls: 0, soulsRise: 1, dawnWarmth: 0.8, lamps: [1, 1, 1, 1] },
      lines: [
        L('narr', '不见村的残魂第一次走出了很远。他们迈过当年那道红裂纹，一直走到云海边缘。'),
        L('narr', '小武站在石栏边，忽然想起先前在请山台上，他曾求山让这些村民出去看看天。那时候山只肯让他们走到村口外几步，停在红裂纹前。'),
        L('narr', '今天山没有拦他们。红裂纹安安静静留在身后，没有一个人被挡回来。'),
        L('narr', '云海尽头亮起浅金色的日头。周伯站在光里，整了整衣襟，朝天都观的方向深深拱了拱手。'),
        L('zhou', '后生……这回，真看到了。'),
        L('xiaoman', '你们没骗我。小武哥，云海真像海。'),
        L('narr', '有人站在光里，化成细小的暖星子散开了；有人又多站了一会儿，直到云海上的雾散开，才跟着走。'),
      ],
      doneFlags: { CH10_ending4_souls_peace: true, CH10_ending4_old_pact_ended: true },
    },
    {
      cp: 'e4_3', phase: 'route', map: 'ch10-gate', place: 'fromWell',
      fx: { dawnWarmth: 0.5, gateRift: 0.2, bloodTideY: -2.3, ancientSteleGlow: 0.4, pos: { wanning: [2.5, -25, 'ch10-gate'], wanshu: [-6, -12, 'ch10-gate'], xie: null } },
      lines: [
        L('narr', '门隙下，晚宁还站在血海边上。水退了半截，她却像认不得这条上岸的路，久久没有迈步。'),
        L('xiaowu', '山。我不求你把她推回来。我只求你，给她一条能自己走回来的路。'),
        L('xiaowu', '我那边最后一点回家的念想，换给她。往后我就留在山里了。'),
        L('narr', '他心里其实早看不清回原来那个有铁车、有电灯世界的路了，可那条路他一直舍不得掐断。今天，他把这最后一点舍不得也放下了。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_3l', phase: 'mechanic', kind: 'light', lightKey: 'gutu',
      light: { label: '晚宁，慢慢走，我在', autoLabel: '静观这段', dur: 10, maxClicks: 2, tip: '点一下喊她一声，给她照个方向；不点，她也会循着光走回来。' },
      lines: [],
      doneFlags: { CH10_ending4_wanning_back: true, CH10_ending4_xiaowu_stays: true, CH10_ending4_price_paid: true },
      phaseAfter: { end4Phase: 3, fx: { pos: { wanning: [1.0, -12, 'ch10-gate'] }, dawnWarmth: 0.7 } },
    },
    {
      cp: 'e4_3b', phase: 'route',
      fx: { dawnWarmth: 0.75 },
      lines: [
        L('narr', '晚宁看了他很久，血海的水在她脚边退下去，她眼里慢慢聚起一点光。'),
        L('wanning', '……小武？', '', 'wanningLost'),
        L('narr', '小武眼眶一下红了。他没扑过去，只用力点了点头。'),
        L('xiaowu', '嗯。'),
        L('narr', '晚宁抬起脚，自己走上了最后一级石阶。步子还不太稳，可她没让人扶。'),
        L('wanning', '姐……', '', 'wanningLost'),
        L('narr', '晚姝在门楼下捂住了嘴，眼泪直往下掉，却没哭出声。'),
        L('wanning', '我是不是……忘了好多事。', '', 'wanningLost'),
        L('xiaowu', '慢慢想，不着急。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_4', phase: 'epilogue',
      fx: { baienPillar: 0, dawnWarmth: 0.85 },
      lines: [
        L('narr', '云端那道金线在山外停了很久，没有落雷，也没有人道贺。'),
        L('envoy', '旧约可废。今日山门做的事，仙界记下了。', '云端'),
        L('narr', '云层深处，白岑把请来的新令尺举了几回，终究没落下。古约总纲的字还在碑上亮着，仙部找不着一条能落尺的罪名。'),
        L('narr', '仙部记下了小武的名字。远处石缝里，那缕一直没走的黑雾也悄悄缩回了山里——今晚他们都没占到便宜，但谁也没说就此罢手。'),
        L('narr', '门隙还在，往后由山和天都观一同看着。只是再不用每五十年，拿一条人命去填。'),
        L('narr', '青芜成了凡人，爬坡会喘，冬日怕冷。她坐在石栏边晒了会儿太阳，第一次觉得日头暖得烫人。'),
        L('narr', '陆沉还是天都观的观主，道基未损。回观第一天，他提了把铁凿去旧碑前，把碑上「不得私改祭名」六个字，一笔一笔亲手凿平了。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_5', phase: 'epilogue_sisters', map: 'ch10-gate', place: 'fromWell',
      fx: { dawnWarmth: 0.85, wanshuBound: 0, pos: { wanshu: [-8, -14, 'ch10-gate'], wanning: [-6.5, -13, 'ch10-gate'], xie: null } },
      lines: [
        L('narr', '第二天清晨，晚姝在门楼门槛前站了很久。脚边的光痕早散了，她扶着门框，半步也没迈出去。'),
        L('wanning', '姐姐，山自己撑住了。不用你守了。'),
        L('wanning', '我昨晚……是不是叫你姐了？', '', 'wanningLost'),
        L('wanshu', '叫了。我还当你不想认我。'),
        L('narr', '晚姝眼圈一下红了。她抬手想替晚宁拨开鬓角的头发，指尖快碰到又缩了回来；晚宁先抓住她的手腕，把她的手拉到耳边。'),
        L('wanning', '姐，你手好凉。', '', 'wanningLost'),
        L('narr', '晚姝的眼泪落在门槛石上。她没擦，只把妹妹的手握紧了。'),
        L('wanshu', '宁宁，今天山路滑。换我牵你下去，行不行？'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_5b', phase: 'epilogue_sisters', map: 'ch10-gate', place: 'fromWell', kind: 'light', lightKey: 'holdhand',
      light: { label: '回握姐姐的手', autoLabel: '就这样慢慢走', dur: 6, maxClicks: 1, tip: '点一下让晚宁回握姐姐晚姝的手；不点也无妨，晚姝牵着妹妹，两个人就这么慢慢走。' },
      lines: [],
      doneFlags: {},
    },
    {
      cp: 'e4_5c', phase: 'epilogue_sisters', map: 'ch10-gate', place: 'fromWell',
      cg: { cgId: 'ch10-cg-e4-sisters-lamp', from: 5 },
      fx: { pos: { wanshu: [-3, -8, 'ch10-gate'], wanning: [-1.5, -7, 'ch10-gate'], xie: null } },
      lines: [
        L('narr', '晚宁的手指在她掌心里收拢了些。晚姝牵着妹妹往下走，两个人都走得很慢。'),
        L('narr', '走到第七级台阶，晚宁忽然哼了两个音，像是不知不觉带出来的。晚姝的脚步停住了。'),
        L('narr', '晚姝接着往下哼。她哼得很轻，哼到第三句的时候，晚宁也轻声接上了。'),
        L('wanning', '这支调子……我记得有人哼着它，背我走过雨路。'),
        L('wanshu', '你还记得这支曲子。'),
        L('narr', '那天夜里，半山居堂屋点了一盏灯，一锅萝卜汤，两只旧碗。青芜喝完半碗先去歇了，屋里只剩姐妹两个。'),
        L('wanning', '姐，门楼里你说「姐跟你认错」，我一直记着。'),
        L('wanning', '可记着，不代表那些夜就不疼了。'),
        L('narr', '晚姝端着碗的手停在半空。她没有插话，只把碗轻轻放下。'),
        L('wanning', '你走以后，我每晚都点着灶膛的火不敢睡死。信我看了几十遍，看到后来，连你的字都像我猜出来的。'),
        L('wanning', '真走到门隙边，看着你守的那个位置，我才知道你一个人有多怕。可我也会疼啊！我在山下慌了那么多天，不是一句「为我好」就能抹平的。'),
        L('wanshu', '我知道。门楼里那句认错，是我欠你的第一句；今日这句，我接着。'),
        L('wanshu', '我不求你今夜就全忘了。那些你一个人熬过来的夜，往后换我陪你一夜一夜补回来。你疼的时候，冲我发火也行，不理我也行，别再一个人憋着。'),
        L('narr', '晚宁看着她，看了很久。重逢前想过无数遍要问的话，真到了灯下，反倒只剩一句。'),
        L('wanning', '那你以后去哪儿，先跟我说一声。别又只留一封信。'),
        L('wanshu', '好。不写信了。我去哪儿，都先来跟你说，你点头了我再走。'),
        L('narr', '晚宁没再说话。眼泪顺着脸下来，她倾身过去抱住姐姐的肩，把脸埋进她肩窝里——这一回，不是因为忽然得知什么真相，是那些没说透的委屈，终于能一句一句说透。'),
        L('wanshu', '汤要凉了。哭完把汤喝了，姐再给你盛一碗。'),
        L('narr', '这一夜，姐妹俩说到灯油下去了一半。外头更鼓响过一回，谁也没先吹灯。'),
      ],
      doneFlags: { CH10_ending4_sisters_reunited: true },
      phaseAfter: { end4Phase: 4 },
    },
    {
      cp: 'e4_6', phase: 'epilogue_love', map: 'ch10-gate', place: 'fromWell',
      fx: { seasonK: 0, dawnWarmth: 0.7, pos: { wanning: [0.5, 4, 'ch10-gate'], xiaowu: [0, 6.5, 'ch10-gate'], xie: null } },
      lines: [
        L('narr', '日子就这么一天一天往下过。她心里那些蒙着雾的旧事，也在这日常烟火里，一点点松开了。'),
        L('narr', '春天，半山居檐后的蕨菜冒了尖。她跟山下邻村相熟的婶子学认山菜，晒着日头打盹，迷迷糊糊想起松间山道上，自己刚给那人缠好手背上的伤，那人便把她的干粮袋提去挂在了臂弯里。'),
      ],
      doneFlags: {},
    },
    {
      phase: 'epilogue_love', map: 'ch10-gate', place: 'fromWell',
      fx: { seasonK: 1, dawnWarmth: 0.8, pos: { xie: null } },
      lines: [
        L('narr', '夏天雨多，山里的潮气漫上来。小武收拾着被潮气泡胀的窗扇，晚宁在旁替他拢住袖口，两人同时伸手，指尖碰在一起，又都装作去看檐外的雨。'),
      ],
      doneFlags: {},
    },
    {
      phase: 'epilogue_love', map: 'ch10-gate', place: 'fromWell',
      fx: { seasonK: 2, dawnWarmth: 0.85, pos: { xie: null } },
      lines: [
        L('narr', '秋天院里晒满松针。她翻着竹匾里的松针，忽然想起那个下大雨的夜里，有个人浑身湿透站在门口，把一碗热汤喝得干干净净。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_6b', phase: 'epilogue_love', map: 'ch10-gate', place: 'fromWell',
      fx: { seasonK: 3, dawnWarmth: 0.55, pos: { wanning: [0.5, 4, 'ch10-gate'], xiaowu: [0, 6.5, 'ch10-gate'], xie: null } },
      lines: [
        L('narr', '入冬后的一个雨停夜，屋檐还在滴水。风卷不进廊下，只余檐角一声一声的水滴。'),
        L('narr', '小武蹲在门槛边收拾白天没弄完的活计，袖口沾了一道木粉。晚宁端了碗热汤过来，搁在他手边，白汽直往上冒。'),
        L('wanning', '先喝口热的。没特意给你熬，锅里剩的。'),
        L('xiaowu', '跟第一天来半山居那晚，一个味道。'),
        L('narr', '晚宁替他拍袖口木粉的手停住了。她看着他被热气熏红的耳朵，看了很久。'),
        L('wanning', '那晚雨下得真大。你站在门口，衣裳全贴在身上。我喊你借宿进来，你搓着手跟我道谢，一碗热汤端上去半天才缓过来。', '', 'wanningWarm'),
        L('wanning', '那时候嫌你瘦，像根竹竿立在风口里晃。', '', 'wanningWarm'),
        L('wanning', '嘴上说着本店不接待过路客，还是把你叫进了屋——不让你进屋，怕你在外头冻坏了。现在想想，跟只没人要的野猫似的。', '', 'wanningWarm'),
        L('xiaowu', '你想起来了？'),
        L('wanning', '想起来了。松间山道上我给你缠过手背上的伤，你转头就把我的干粮袋提过去背了，嘴上说「不重，搭把手」。', '', 'wanningWarm'),
        ...earringLines,
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_6c', phase: 'epilogue_love', map: 'ch10-gate', place: 'fromWell',
      cg: { cgId: 'ch10-cg-e4-hands-home', from: 0 },
      fx: { seasonK: -1, dawnWarmth: 0.95, pos: { wanning: [1.5, 4.5, 'ch10-gate'], xiaowu: [1.0, 7.0, 'ch10-gate'], xie: null } },
      lines: [
        L('narr', '小武把粗瓷碗搁在门槛上，站起身。他在裤缝上蹭了蹭手上的木屑，朝她伸出手——手停在半空，没有急着碰她。'),
        L('xiaowu', '晚宁，我回不去了。那边那条路，换你回来的。'),
        L('xiaowu', '我也不打算再找了。往后就在半山居，修窗也行，劈柴也行。'),
        L('wanning', '你话怎么还是这么多。', '', 'wanningWarm'),
        L('narr', '她低头看了看他停在那里的手，把自己的手放进他掌心，十指扣进他的指缝里。'),
        L('wanning', '你拿回去的路换我，问过我愿不愿意了么？', '', 'wanningWarm'),
        L('wanning', '罢了。窗坏了你修，汤凉了你自己盛。只一条——往后去哪儿，得叫上我。', '', 'wanningWarm'),
        L('xiaowu', '……好。都依你。'),
        L('narr', '晚宁往前靠了半步，把头轻轻搁在他肩上。檐角最后一滴水落进石洼里，嗒的一声。'),
      ],
      doneFlags: { CH10_ending4_wanning_xiaowu_love: true },
      phaseAfter: { end4Phase: 5 },
    },
    {
      cp: 'e4_6d', phase: 'epilogue_love', map: 'ch10-gate', place: 'fromWell',
      fx: { dawnWarmth: 0.9, pos: { xie: [-6.5, -4, 'ch10-gate'], wanshu: [-8, -5.5, 'ch10-gate'], qingwu: [-3, -1, 'ch10-gate'] } },
      lines: [
        L('narr', '院门外忽然「咚」的一声轻响，像酒葫芦磕在了门框上。'),
        L('narr', '柴门缝里露出半个脑袋、一头乱蓬蓬的黑发，还有那只眼熟的酒葫芦。'),
        L('xie', '……我就是路过。看看你们家水缸满没满。你们忙你们的，只当我没来。'),
        L('narr', '他脑袋刚要缩回去，后衣领叫晚姝从后面一把拎住了。'),
        L('wanshu', '谢前辈，灶上的火快灭了，劳您过去看一眼。'),
        L('xie', '哎哎——我就是来讨碗热汤喝……'),
        L('wanshu', '热汤在灶上。人，别往前凑。'),
        L('narr', '晚姝拎着他往灶房走，头也不回。院里青芜直起腰，看着他们抿嘴一笑，把手里的竹匾往那边挪了挪。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_7', phase: 'epilogue', map: 'ch10-gate', place: 'fromWell',
      fx: { dawnWarmth: 1.0, seasonK: 0, pos: { xie: [-4.8, -8.5, 'ch10-gate'], wanshu: [-7, -10, 'ch10-gate'], qingwu: [-2.5, -7, 'ch10-gate'], wanning: [-3.5, -6, 'ch10-gate'] } },
      lines: [
        L('narr', '没过几日，又是个大晴的早上。谢孤鸿拎着酒葫芦来串门，俯身就着石栏边一洼昨夜的雨水洗手，忽然不动了。'),
        L('narr', '雨洼里映出满头的银白。他拈了拈鬓角的一缕白头发，愣了半天，忽然仰天大笑，惊得檐角下的麻雀扑棱棱全飞了。'),
        L('xie', '哈哈——白头发！老头子长白头发了！', '', 'xieWhite'),
        L('xie', '夹缝关了我五十年，死活不让我老。今儿松了缝，它总算肯让我老喽！', '', 'xieWhite'),
        L('wanshu', '大清早的嚷什么，石阶边那点积水全叫你拍浑了。', '晚姝带笑的声音从门里传来'),
        L('narr', '晚宁靠在门框上，笑得直不起腰。谢孤鸿把葫芦往腰上一挂，眼角的皱纹全笑开了。他在石栏边坐下，拔开塞子，先痛痛快快灌了一大口。'),
      ],
      doneFlags: {},
    },
    {
      cp: 'e4_7b', phase: 'epilogue', map: 'ch10-gate', place: 'fromWell',
      fx: { dawnWarmth: 1.0 },
      lines: [
        L('narr', '山里的日子又有了热乎气。不见村的人送完了最后一程；来城旧街的灯不再替旧约亮，却还有人家里点着烟火。'),
        L('narr', '不见村陈家、满家、周家留下的那三块旧门牌，村里的人家都还记得各自的名字。门前有了姓氏，走散的人回来时就不怕认不得路。'),
        L('narr', '晚宁把阿桑留下的针线样子翻出来，在半山居门口摆一张小小的针线凳，闲时替山里人家缝补衣裳。'),
        L('narr', '早先在山道摆摊的货郎老周，也托出山的人捎来一包盐和一句话，说买卖又能做到山外去了。'),
        ...epilogueDetails,
        L('narr', '有回清早推窗，小武望着山门外铺开的一大片云海，忽然轻声笑了笑。'),
        L('xiaowu', '那边有公路，有按得亮的灯……可我要等的灯，在这边。我不回去了。'),
        L('narr', '青芜在院外晒松针，翻累了就搬把竹椅坐下喝水看云。竹匾里的松针晒得沙沙响，她也不急着收了。'),
      ],
      doneFlags: { CH10_ending4_epilogue_done: true },
      phaseAfter: { end4Phase: 6 },
    },
    {
      cp: 'e4_8', phase: 'final', map: 'ch10-gate', place: 'fromWell',
      cg: { cgId: 'ch10-cg-e4-dinner-call', from: 0 },
      fx: { dawnWarmth: 1.0 },
      lines: [
        L('narr', '半山居檐下，雨刚停，门楣下的灯还亮着。'),
        L('narr', '这盏灯在半山居传了好多代。从前点它是替旧约守夜，如今点它，只因为屋里有人，在等人回来吃饭。'),
        L('narr', '晚宁和晚姝在堂屋里摆碗筷，说着从前的小事。青芜在院外晒松针。小武坐在门槛边修那扇旧木窗，手边放着木刨和刨花。'),
        L('narr', '远处山脊上的天慢慢亮起来。他没再问自己是打哪儿来的，也不再找回去的路。'),
        L('wanning', '小武，吃饭了。', '', 'wanningWarm'),
        L('narr', '小武放下刨子，站起身。灯影里，他的影子只有一个，安安稳稳落在他自己的脚边。'),
        L('narr', '他往那盏灯下走过去。晚宁给他留着门。'),
      ],
      doneFlags: { CH10_ending4_complete: true },
    },
  ];
}
