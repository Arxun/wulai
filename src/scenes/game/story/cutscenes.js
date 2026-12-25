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
    title: '第一次抵押 · 归途',
    chapter: 4,
    startId: 'ch4-cost',
    slots: [
      {
        file: 'ch4/memory-taken/01-lost-sense.jpg',
        motion: 'zoomIn',
        lineIds: ['ch4-cost', 'ch4-cost-2'],
        prompt: '小武特写侧脸（黑色短发、红色连帽衫），眼神茫然望着手心与四周山路，周围山风吹拂松枝但他身边却有一圈死寂静止的雾气，山取走感知的诡异安静氛围',
      },
      {
        file: 'ch4/memory-taken/02-mist-taking.jpg',
        motion: 'panRight',
        lineIds: ['ch4-cost-3', 'ch4-cost-4', 'ch4-cost-5'],
        prompt: '具象化的抵押画面：小武周身几缕温暖的金色风线与山形光丝正被无形的力量抽离出身体、化作流光飘向深不可测的云海远方，晚宁伸手拉住他的衣袖，光影凄美',
      },
      {
        file: 'ch4/memory-taken/03-lost-way-home.jpg',
        motion: 'zoomOut',
        lineIds: ['ch4-cost-6', 'ch4-cost-7'],
        prompt: '俯瞰绵延不绝的山脊分叉路与无边云海，其中一条下山小路上的红衣背影站立茫然四顾，所有来路在薄雾里长得一模一样，孤独迷失感，冷灰蓝与一点红衣对比',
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
