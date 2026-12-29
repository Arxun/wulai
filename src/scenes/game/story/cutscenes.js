import { PRESENT_CG_FILES } from './cgManifest';

/**
 * 第三、四章「PPT 式 CG 过场」分镜表（纯数据，无 React）。
 *
 * 图片放在 public/cg/ 下，file 即相对 public/cg 的路径；放好后执行：
 *   node tools/cg/sync-cg-manifest.mjs
 * 约定：某一场必须「全部槽位图片都在清单里」才自动启用；少一张都自动回退到 3D 技能特效+原对白，
 * 保证未生图前游戏流程与文字一字不少，生图后不用改代码自动升级成图卡演出。
 *
 * slots 的文案二选一：
 * - lineIds：绑定剧本句 id（从剧本取原文、说话人名字、头像与高亮，文字与台词永远一致）；
 * - texts：自带分镜字幕（用于替换单句旁白的多图过场）。
 * motion 可选：'zoomIn' | 'zoomOut' | 'panLeft' | 'panRight'。
 */
export const CUTSCENES = {
  'ch3-xie-flashback': {
    id: 'ch3-xie-flashback',
    title: '五十年前 · 天门与符阵',
    chapter: 3,
    startId: 'xie-after-12',
    slots: [
      {
        file: 'ch3/xie-flashback/01-fifty-years.jpg',
        motion: 'zoomOut',
        lineIds: ['xie-after-12', 'xie-after-13'],
        prompt: '雨雾山道界碑旁受伤的老剑客谢孤鸿（旧衣酒葫芦）侧影，望向峡谷中若隐若现的古老村庄与虚幻村人影，苍凉回忆色调',
      },
      {
        file: 'ch3/xie-flashback/02-gate-hell-tide.jpg',
        motion: 'panRight',
        lineIds: ['xie-after-14', 'xie-after-15'],
        prompt: '五十年前回忆画面：天空中裂开金色天门巨缝，青黑色阴潮如洪水从山底裂口灌出，一村古装村民扶老携幼往后山逃难，压抑宏大灾难场面',
      },
      {
        file: 'ch3/xie-flashback/03-seal-array-fall.jpg',
        motion: 'zoomIn',
        lineIds: ['xie-after-16', 'xie-after-16b'],
        prompt: '五十年轻装青年谢孤鸿（没有酒葫芦旧剑）独自逆人群冲向巨大金色符阵光网，被天降巨型金色法印轰飞震开，身后村民身影化作白色雾点消散，悲壮强烈',
      },
      {
        file: 'ch3/xie-flashback/04-return-to-vow.jpg',
        motion: 'zoomOut',
        lineIds: ['xie-after-17', 'xie-after-18'],
        prompt: '画面从五十年回忆叠化回现实：受伤老剑客坐在界碑外苔藓石上捂着胸口，红衣青年和素衣晚宁站在他面前，山道尽头云雾通向高山石台，晨光微亮',
      },
    ],
  },
  'ch4-memory-taken': {
    id: 'ch4-memory-taken',
    title: '第一次抵押 · 半魂',
    chapter: 4,
    startId: 'ch4-cost',
    slots: [
      {
        file: 'ch4/memory-taken/01-lost-sense.jpg',
        motion: 'zoomIn',
        lineIds: ['ch4-cost', 'ch4-cost-2'],
        prompt: '小武特写侧脸（黑色短发、红色连帽衫），剧痛初歇低头看摊开的掌心，掌心浮起一道极淡山纹（山应印记），山风吹拂松枝、四周有冷雾掠过',
      },
      {
        file: 'ch4/memory-taken/02-mist-taking.jpg',
        motion: 'panRight',
        lineIds: ['ch4-cost-3', 'ch4-cost-4', 'ch4-cost-5'],
        prompt: '具象化的抽魂画面：小武胸口数缕温暖金光与魂丝被山的力量硬生生抽离出身体，拉向远处山形，小武痛得弓身，晚宁死死抱住他手臂拉扯，光影凄美克制',
      },
      {
        file: 'ch4/memory-taken/03-lost-way-home.jpg',
        motion: 'zoomOut',
        lineIds: ['ch4-cost-6', 'ch4-cost-7'],
        prompt: '俯瞰绵延不绝的山脊岔路与无边云海，红衣背影立在岔路口扶着心口，寻找被抽走的半魂去向却只见群山路隐入白雾，苍茫孤绝、冷灰蓝与一点红衣对比',
      },
    ],
  },
  'ch4-first-outside': {
    id: 'ch4-first-outside',
    title: '山应传回 · 第一次迈出门槛',
    chapter: 4,
    startId: 'ch4-village',
    slots: [
      {
        file: 'ch4/first-outside/01-elder-steps-out.jpg',
        motion: 'zoomIn',
        lineIds: ['ch4-village'],
        prompt: '古老山村石门村口，须发花白的老村长周伯颤抖着一只脚第一次迈过门槛走到村外光里，他没有化作灰也没有崩解，只是脚下地面浮起极淡的红色纹路，门内村民捂嘴屏息看着，希望与心酸交织',
      },
      {
        file: 'ch4/first-outside/02-elder-looking-out.jpg',
        motion: 'zoomOut',
        lineIds: ['ch4-village-2'],
        prompt: '老村长周伯在村口外半步停住脚，脚下红纹微微发亮，他没有转身回屋，而是站在原处用手遮着阳光望向遥远的山外世界，金色阳光洒在他苍老的脸上，门内有人轻轻喊他，留白感人构图',
      },
    ],
  },
  // ── 第十章 CG（正式剧情由 chapter10 按 cp 区间切片原台词动态驱动；texts 供 ?cg=<id> 直接预览） ──
  'ch10-cg-e1-qingwu-taken': {
    id: 'ch10-cg-e1-qingwu-taken',
    title: '宿命续章 · 我想回不见村',
    chapter: 10,
    startId: '',
    slots: [
      {
        file: 'ch10/ch10_e1_qingwu_taken.jpg',
        motion: 'zoomOut',
        texts: ['她的手开始变淡。像被水慢慢泡开的墨。', '小武！你抓住我——你抓住我的手！', '小武……我不想补山。我想回不见村。'],
        prompt: '青芜金线缠腕半透明渐隐、小武抓空、石栏上半件补丁旧布衫',
      },
    ],
  },
  'ch10-cg-e2-cut-thread': {
    id: 'ch10-cg-e2-cut-thread',
    title: '武来归人 · 我叫青芜',
    chapter: 10,
    startId: '',
    slots: [
      {
        file: 'ch10/ch10_e2_cut_thread.jpg',
        motion: 'zoomIn',
        texts: ['我不是山妃。我叫青芜。', '金线从针尖那一处绷断，像烧断的蚕丝一寸寸崩成细碎金屑，落进晨风里。'],
        prompt: '青芜旧银针暖银微光挑断暗金接引符线、金屑崩散',
      },
    ],
  },
  'ch10-cg-e2-luchen-thunder': {
    id: 'ch10-cg-e2-luchen-thunder',
    title: '旧约断链 · 天都观今日不执行',
    chapter: 10,
    startId: '',
    slots: [
      {
        file: 'ch10/ch10_e2_luchen_thunder.jpg',
        motion: 'panLeft',
        texts: ['天都观今日，不执行。', '旧约……不是永远不能改。', '但雷没有落到青芜身上。维系五十年的旧约执行链，断了。'],
        prompt: '陆沉山门旧阵前双膝砸石阶、抬手按碎裂石碑硬挡白金色违约雷',
      },
    ],
  },
  'ch10-cg-e3-gate-breach': {
    id: 'ch10-cg-e3-gate-breach',
    title: '黄泉倾覆 · 门后等的是整座黄泉',
    chapter: 10,
    startId: '',
    slots: [
      {
        file: 'ch10/ch10_e3_gate_breach.jpg',
        motion: 'zoomOut',
        texts: ['细缝被扯成数丈宽的深渊巨口，黑红潮瀑轰然喷涌而出！', '他拼命把山应印记按回石框想关门。可那枚印记上的光只闪了两下，噗地黯了下去。', '门后等这口气的，是整座黄泉。'],
        prompt: '地府深渊裂隙被撕成巨口、金锁链崩断、阴潮喷涌来城灯火成片熄灭',
      },
    ],
  },
  'ch10-cg-e3-wanning-sword': {
    id: 'ch10-cg-e3-wanning-sword',
    title: '黄泉倾覆 · ……你是谁？',
    chapter: 10,
    startId: '',
    slots: [
      {
        file: 'ch10/ch10_e3_wanning_sword.jpg',
        motion: 'zoomIn',
        texts: ['那双眼睛清亮，却像刚从一场深梦里醒来——里面没有他。', '她像被陌生人抓住一样往后退了半步，把剑横在两人之间。', '……你是谁？'],
        prompt: '晚宁湿发横剑退半步眼神陌生茫然、小武满脸泪伸手僵在半空',
      },
    ],
  },
  'ch10-cg-e4-sisters-lamp': {
    id: 'ch10-cg-e4-sisters-lamp',
    title: '人间灯火 · 姐妹相认',
    chapter: 10,
    startId: '',
    slots: [
      {
        file: 'ch10/ch10_e4_sisters_lamp.jpg',
        motion: 'zoomIn',
        texts: ['那天夜里，半山居堂屋只点了一盏灯，一锅萝卜汤、两只旧碗。', '可我也会疼啊！', '晚宁的眼泪掉下来。她只是抱住姐姐的肩膀，把脸埋进她肩窝里。', '你下次再敢这样，我就不理你了。真的不理。——好。再不敢了。'],
        prompt: '半山居一盏油灯萝卜汤两只旧碗、晚宁抱肩窝哭晚姝拍背哭笑',
      },
    ],
  },
  'ch10-cg-e4-hands-home': {
    id: 'ch10-cg-e4-hands-home',
    title: '人间灯火 · 往后你的路，我陪你一起走',
    chapter: 10,
    startId: '',
    slots: [
      {
        file: 'ch10/ch10_e4_hands_home.jpg',
        motion: 'panRight',
        texts: ['小武把粗瓷碗放在门槛上，站起身。他在裤缝上擦了擦手上的木屑，才朝她伸出手——手停在半空。', '她把自己的手放进他掌心，翻过来，十指扣进他的指缝，扣得紧紧的。', '我不还账了。往后你的路，我陪你一起走。'],
        prompt: '雨停夜门槛热汤木刨花新窗、小武擦木屑伸手晚宁放进掌心十指相扣',
      },
    ],
  },
  'ch10-cg-e4-dinner-call': {
    id: 'ch10-cg-e4-dinner-call',
    title: '人间灯火 · 小武，吃饭了',
    chapter: 10,
    startId: '',
    slots: [
      {
        file: 'ch10/ch10_e4_dinner_call.jpg',
        motion: 'zoomOut',
        texts: ['半山居檐下，雨停了一会儿，灯还亮着。', '小武，吃饭了。', '小武放下刨子，站起身。灯影里，他的影子只有一个，安安稳稳落在他自己的脚边。', '他往那盏灯下走过去。晚宁给他留着门。'],
        prompt: '雨后清晨半山居檐下旧灯暖光、晚宁扶门框喊吃饭、小武放下木刨起身单一影子',
      },
    ],
  },
  // ── 第四→五程道人御剑与落地赠丹 / 第六程山门戒律问路 ──
  // 实机播放由 daozhiEscort / EscortCompareOverlay 用内存台词切片传入 slides；
  // 这里的 text 供 ?cg=<id> 无参数直接预览与槽位登记使用。
  'ch5-daozhi-flight': {
    id: 'ch5-daozhi-flight',
    title: '御剑穿云 · 偏航夜市',
    chapter: 5,
    startId: '',
    slots: [
      {
        file: 'ch5/daozhi-rescue/flight-keyframe.jpg',
        motion: 'zoomOut',
        text: '剑光破开厚云，百里山岭在脚下缩成细线。',
        prompt: '高空四人踏宽阔青白飞剑破云（左后剑柄、右上剑尖、风向向左后）',
      },
      {
        file: 'ch5/daozhi-rescue/00-flight-dive.jpg',
        motion: 'panRight',
        text: '道人偏转剑头，不去峰顶观门，朝山下暖灯海飞去。',
        prompt: '剑尖朝右下偏航俯冲灯海，左上峰顶殿阁后退',
      },
    ],
  },
  'ch5-daozhi-rescue': {
    id: 'ch5-daozhi-rescue',
    title: '栈道落地 · 赠固魂丹',
    chapter: 5,
    startId: '',
    slots: [
      {
        file: 'ch5/daozhi-rescue/01-sword-cloud-sea.jpg',
        motion: 'zoomOut',
        text: '青白剑光在湿木栈口一收。方才一路飞得太快，风刀子似的往领口里灌。',
        prompt: '落地剑光未散、三人相扶、道人收剑戒备',
      },
      {
        file: 'ch5/daozhi-rescue/02-soul-pill.jpg',
        motion: 'zoomIn',
        text: '他从袖里摸出个小瓷瓶，倒出三粒青白药丸，拈了一粒递到小武手心里。',
        prompt: '道人青瓷小瓶递固魂丹、小武接药、晚宁青芜关切',
      },
    ],
  },
  'ch6-gate-riddle': {
    id: 'ch6-gate-riddle',
    title: '观门 · 戒律问路',
    chapter: 6,
    startId: '',
    slots: [
      {
        file: 'ch6/gate-riddle/01-gate-riddle.jpg',
        motion: 'zoomIn',
        texts: ['一个道童模样的人站在阶前。他脚下没有影子。不是鬼，更像一段留下来的规矩。', '来者何人？'],
        prompt: '冷雾白石山门前道童影脚下无影、浮三行抽象白光纹、三人仰望',
      },
    ],
  },
};

/** 同名 GIF 在清单里时优先播动图，否则仍用槽位上的静帧。就绪判断仍只看 JPG 槽位。 */
export function cgPlaybackRel(file, presentFiles = PRESENT_CG_FILES) {
  const gif = String(file || '').replace(/\.(jpe?g|png|webp)$/i, '.gif');
  return presentFiles.includes(gif) ? gif : file;
}

/** 判断一场 CG 的整套槽位图片是否都已经在 public/cg 中落盘（清单已同步）。 */
export function cutsceneReady(cgId, presentFiles = PRESENT_CG_FILES) {
  const def = CUTSCENES[cgId];
  if (!def || !def.slots?.length) return false;
  const set = new Set(presentFiles);
  return def.slots.every((s) => set.has(s.file));
}

/** 列出当前所有 CG 场的就绪状态（给同步脚本与调试用）。 */
export function cutsceneReadiness(presentFiles = PRESENT_CG_FILES) {
  return Object.values(CUTSCENES).map((def) => ({
    id: def.id,
    title: def.title,
    enabled: def.enabled !== false,
    ready: cutsceneReady(def.id, presentFiles),
    total: def.slots.length,
    present: def.slots.filter((s) => presentFiles.includes(s.file)).length,
    missing: def.slots.filter((s) => !presentFiles.includes(s.file)).map((s) => s.file),
  }));
}
