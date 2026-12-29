import { publicUrl } from '../../../lib/publicUrl';
import { placeOnRoute } from './kit/ch5Network';
import { localXZ } from './kit/ch5StoryDressing';
import { CH5_STORY_SPOTS } from './ch5UpgradeData';

/**
 * 第五章 NPC 立牌摆放数据（不含剧情逻辑，剧情由补剧情任务按 spotId 挂接）。
 * - 立牌 URL 指向 public/portraits/<id>/<id>-stand.png，对话头像 portrait 对应 <id>.jpg；
 * - trim 记录每张立牌 PNG 的实际像素边界（PIL 实测 alpha bbox），保证脚底贴地、身高精确；
 * - 每个立牌 yaw 都转向玩家交互站位（spot 或摊前点），不会背对/侧对玩家；
 * - 背景摊主站在柜台后（lx=-0.05, lz=-0.08，在摊位 OBB 碰撞盒内部安全区），不占路心。
 */

export const CH5_PORTRAIT_ASSETS = {
  suiChild: {
    name: '卖岁的孩子',
    stand: publicUrl('/portraits/suiChild/suiChild-stand.png'),
    portrait: publicUrl('/portraits/suiChild/suiChild.jpg'),
    charHfrac: 0.9633, botPad: 0.0211, aspect: 0.5625,
  },
  lampGranny: {
    name: '掌灯婆婆',
    stand: publicUrl('/portraits/lampGranny/lampGranny-stand.png'),
    portrait: publicUrl('/portraits/lampGranny/lampGranny.jpg'),
    charHfrac: 0.9633, botPad: 0.0211, aspect: 0.5625,
  },
  greedGuest: {
    name: '贪寿客',
    stand: publicUrl('/portraits/greedGuest/greedGuest-stand.png'),
    portrait: publicUrl('/portraits/greedGuest/greedGuest.jpg'),
    charHfrac: 0.9633, botPad: 0.0211, aspect: 0.5625,
    // 支线完成后可切换的清醒版立牌（供补剧情时按 flag 换）
    calmStand: publicUrl('/portraits/greedGuestCalm/greedGuestCalm-stand.png'),
    calmPortrait: publicUrl('/portraits/greedGuestCalm/greedGuestCalm.jpg'),
  },
  greedGuestCalm: {
    name: '贪寿客',
    stand: publicUrl('/portraits/greedGuestCalm/greedGuestCalm-stand.png'),
    portrait: publicUrl('/portraits/greedGuestCalm/greedGuestCalm.jpg'),
    charHfrac: 0.9633, botPad: 0.0211, aspect: 0.5625,
  },
  suiVendor: {
    name: '岁摊摊主',
    stand: publicUrl('/portraits/suiVendor/suiVendor-stand.png'),
    portrait: publicUrl('/portraits/suiVendor/suiVendor.jpg'),
    charHfrac: 0.9633, botPad: 0.0211, aspect: 0.5625,
  },
  soupVendor: {
    name: '热汤摊主',
    stand: publicUrl('/portraits/soupVendor/soupVendor-stand.png'),
    portrait: publicUrl('/portraits/soupVendor/soupVendor.jpg'),
    charHfrac: 0.9633, botPad: 0.0211, aspect: 0.5625,
  },
  paperVendor: {
    name: '纸摊摊主',
    stand: publicUrl('/portraits/paperVendor/paperVendor-stand.png'),
    portrait: publicUrl('/portraits/paperVendor/paperVendor.jpg'),
    charHfrac: 0.9633, botPad: 0.0211, aspect: 0.5625,
  },
  // 复用现有立牌做夜市背景摊主/夜客（路人NPC，不抢主线）
  zhou: {
    name: '夜行货郎',
    stand: publicUrl('/portraits/zhou/zhou-stand.png'),
    portrait: publicUrl('/portraits/zhou/zhou.jpg'),
    charHfrac: 0.9164, botPad: 0.0352, aspect: 0.5625,
  },
  elder: {
    name: '老茶客',
    stand: publicUrl('/portraits/villager/elder-stand.png'),
    portrait: publicUrl('/portraits/villager/elder.jpg'),
    charHfrac: 0.8898, botPad: 0.0594, aspect: 0.5625,
  },
  woman: {
    name: '夜摊妇人',
    stand: publicUrl('/portraits/villager/woman-stand.png'),
    portrait: publicUrl('/portraits/villager/villager.jpg'),
    charHfrac: 0.9133, botPad: 0.0375, aspect: 0.5625,
  },
  streetChild: {
    name: '看灯的小孩',
    stand: publicUrl('/portraits/villager/child-stand.png'),
    portrait: publicUrl('/portraits/villager/elder.jpg'),
    charHfrac: 0.8469, botPad: 0.0781, aspect: 0.5625,
  },
  // ---- 第五章深化新增市井 NPC（先用无身份冲突的外乡通用立牌占位；用户专属立绘到货后写入 CH5_CUSTOM_STAND_META 即自动切换，未到货绝不请求不存在的图片路径）----
  nightTeaKeeper: { name: '守茶秦伯', stand: publicUrl('/portraits/villager/elder-stand.png'), portrait: publicUrl('/portraits/villager/elder.jpg'), charHfrac: 0.8898, botPad: 0.0594, aspect: 0.5625 },
  lampMother: { name: '芸娘', stand: publicUrl('/portraits/villager/woman-stand.png'), portrait: publicUrl('/portraits/villager/villager.jpg'), charHfrac: 0.9133, botPad: 0.0375, aspect: 0.5625 },
  roadPorter: { name: '脚夫老邱', stand: publicUrl('/portraits/zhou/zhou-stand.png'), portrait: publicUrl('/portraits/zhou/zhou.jpg'), charHfrac: 0.9164, botPad: 0.0352, aspect: 0.5625 },
  pactScribe: { name: '贺先生', stand: publicUrl('/portraits/paperVendor/paperVendor-stand.png'), portrait: publicUrl('/portraits/paperVendor/paperVendor.jpg'), charHfrac: 0.9633, botPad: 0.0211, aspect: 0.5625 },
  teaGrannyA: { name: '卖茶三嫂', stand: publicUrl('/portraits/villager/woman-stand.png'), portrait: publicUrl('/portraits/villager/villager.jpg'), charHfrac: 0.9133, botPad: 0.0375, aspect: 0.5625 },
  suiWanderer: { name: '拾岁老蒲', stand: publicUrl('/portraits/villager/elder-stand.png'), portrait: publicUrl('/portraits/villager/elder.jpg'), charHfrac: 0.8898, botPad: 0.0594, aspect: 0.5625 },
  lanternWeaver: { name: '扎灯阿篾', stand: publicUrl('/portraits/villager/woman-stand.png'), portrait: publicUrl('/portraits/villager/villager.jpg'), charHfrac: 0.9133, botPad: 0.0375, aspect: 0.5625 },
  emptyStallLady: { name: '守摊阿葵', stand: publicUrl('/portraits/villager/woman-stand.png'), portrait: publicUrl('/portraits/villager/villager.jpg'), charHfrac: 0.9133, botPad: 0.0375, aspect: 0.5625 },
  lampMender: { name: '守火鲁伯', stand: publicUrl('/portraits/villager/elder-stand.png'), portrait: publicUrl('/portraits/villager/elder.jpg'), charHfrac: 0.8898, botPad: 0.0594, aspect: 0.5625 },
  paperKiteMan: { name: '文先生', stand: publicUrl('/portraits/paperVendor/paperVendor-stand.png'), portrait: publicUrl('/portraits/paperVendor/paperVendor.jpg'), charHfrac: 0.9633, botPad: 0.0211, aspect: 0.5625 },
  marketWatchman: { name: '执铃更伯', stand: publicUrl('/portraits/zhou/zhou-stand.png'), portrait: publicUrl('/portraits/zhou/zhou.jpg'), charHfrac: 0.9164, botPad: 0.0352, aspect: 0.5625 },
  roadSeller: { name: '卖路石伯', stand: publicUrl('/portraits/villager/elder-stand.png'), portrait: publicUrl('/portraits/villager/elder.jpg'), charHfrac: 0.8898, botPad: 0.0594, aspect: 0.5625 },
  foodElder: { name: '独食温伯', stand: publicUrl('/portraits/villager/elder-stand.png'), portrait: publicUrl('/portraits/villager/elder.jpg'), charHfrac: 0.8898, botPad: 0.0594, aspect: 0.5625 },
};

/** 用户生成的第五章专属立绘/头像落地后填入（含 PIL 实测 alpha 边界 charHfrac/botPad/aspect）；默认空表，立牌 100% 使用上面已存在的占位资源，零 404。 */
export const CH5_CUSTOM_STAND_META = {
  nightTeaKeeper: { stand: publicUrl('/portraits/nightTeaKeeper/nightTeaKeeper-stand.png'), portrait: publicUrl('/portraits/nightTeaKeeper/nightTeaKeeper.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
  lampMother: { stand: publicUrl('/portraits/lampMother/lampMother-stand.png'), portrait: publicUrl('/portraits/lampMother/lampMother.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
  roadPorter: { stand: publicUrl('/portraits/roadPorter/roadPorter-stand.png'), portrait: publicUrl('/portraits/roadPorter/roadPorter.jpg'), charHfrac: 0.9591, botPad: 0.0193, aspect: 0.5714 },
  pactScribe: { stand: publicUrl('/portraits/pactScribe/pactScribe-stand.png'), portrait: publicUrl('/portraits/pactScribe/pactScribe.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
  teaGrannyA: { stand: publicUrl('/portraits/teaGrannyA/teaGrannyA-stand.png'), portrait: publicUrl('/portraits/teaGrannyA/teaGrannyA.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
  suiWanderer: { stand: publicUrl('/portraits/suiWanderer/suiWanderer-stand.png'), portrait: publicUrl('/portraits/suiWanderer/suiWanderer.jpg'), charHfrac: 0.9583, botPad: 0.0201, aspect: 0.5714 },
  lanternWeaver: { stand: publicUrl('/portraits/lanternWeaver/lanternWeaver-stand.png'), portrait: publicUrl('/portraits/lanternWeaver/lanternWeaver.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
  emptyStallLady: { stand: publicUrl('/portraits/emptyStallLady/emptyStallLady-stand.png'), portrait: publicUrl('/portraits/emptyStallLady/emptyStallLady.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
  lampMender: { stand: publicUrl('/portraits/lampMender/lampMender-stand.png'), portrait: publicUrl('/portraits/lampMender/lampMender.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
  paperKiteMan: { stand: publicUrl('/portraits/paperKiteMan/paperKiteMan-stand.png'), portrait: publicUrl('/portraits/paperKiteMan/paperKiteMan.jpg'), charHfrac: 0.9583, botPad: 0.0201, aspect: 0.5714 },
  marketWatchman: { stand: publicUrl('/portraits/marketWatchman/marketWatchman-stand.png'), portrait: publicUrl('/portraits/marketWatchman/marketWatchman.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
  roadSeller: { stand: publicUrl('/portraits/roadSeller/roadSeller-stand.png'), portrait: publicUrl('/portraits/roadSeller/roadSeller.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
  foodElder: { stand: publicUrl('/portraits/foodElder/foodElder-stand.png'), portrait: publicUrl('/portraits/foodElder/foodElder.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
  daozhi: { stand: publicUrl('/portraits/daozhi/daozhi-stand.png'), portrait: publicUrl('/portraits/daozhi/daozhi.jpg'), charHfrac: 0.9598, botPad: 0.0193, aspect: 0.5714 },
};

function assetOf(key) {
  const base = CH5_PORTRAIT_ASSETS[key];
  const custom = CH5_CUSTOM_STAND_META[key];
  return custom ? { ...base, ...custom } : base;
}

/** 站在摊位柜台后、朝向摊前一点。 */
function behindCounter(L, plan, faceTarget, { lx = -0.05, lz = -0.08 } = {}) {
  const s = L.stallPlace(plan);
  const p = localXZ(s.x, s.z, s.yaw, lx, lz);
  const yaw = faceTarget
    ? Math.atan2(faceTarget.x - p.x, faceTarget.z - p.z)
    : s.yaw;
  return { x: +p.x.toFixed(3), z: +p.z.toFixed(3), yaw: +yaw.toFixed(3), behindCounter: true };
}

/** 摊前路面站位参考点（用于计算立牌朝向）。 */
function frontOf(L, plan, dist = 2.2) {
  const s = L.stallPlace(plan);
  return localXZ(s.x, s.z, s.yaw, 0, dist);
}

function makeStand(assetKey, pos, { height = 1.7, named = true, spotId = null, nameOverride = null, labelW = 0.78 } = {}) {
  const a = assetOf(assetKey);
  return {
    key: `${assetKey}:${pos.x.toFixed(2)}:${pos.z.toFixed(2)}`,
    assetKey,
    url: a.stand,
    portrait: a.portrait,
    charHfrac: a.charHfrac,
    botPad: a.botPad,
    aspect: a.aspect,
    name: nameOverride || a.name,
    labelW,
    x: pos.x,
    z: pos.z,
    yaw: pos.yaw || 0,
    height,
    named,
    spotId,
    behindCounter: Boolean(pos.behindCounter),
  };
}

function nearestStall(L, x, z, kind) {
  return L.STALL_PLANS.filter((p) => !kind || p.kind === kind)
    .map((p) => ({ p, s: L.stallPlace(p) }))
    .sort((a, b) => Math.hypot(a.s.x - x, a.s.z - z) - Math.hypot(b.s.x - x, b.s.z - z))[0]?.p;
}

/** 把新站位表里的 npcAnchor 立牌统一摆上（精确贴 npcAnchor，朝向与剧情热点一致）。 */
function anchoredStand(S, key, opts = {}) {
  const a = S[key].npcAnchor;
  return makeStand(opts.assetKey || key, a, {
    height: opts.height || 1.7,
    named: true,
    spotId: key,
    nameOverride: opts.nameOverride || S[key].label,
    labelW: opts.labelW || 0.92,
  });
}

function postProcessStands(mapId, stands, flags = {}) {
  let out = stands;
  // 道人御剑落地过场期间：专属道人立牌短暂立在玩家面前，对话一结束立牌随剑光消失（由 Ch5NpcStands 传 flags）
  if (mapId === 'ch5-nightroad' && flags.daozhiPresent && flags.daozhiPos) {
    out = out.concat([makeStand('daozhi', flags.daozhiPos, {
      height: 1.78, named: true, spotId: null, nameOverride: '执事道人', labelW: 0.92,
    })]);
  }
  // 贪寿客清醒后换用「灯下喝汤」温和立牌（站位与 spotId 保持不变，满足锚点契约）
  if (mapId === 'ch5-market-b' && flags.CH05_side_greed_done) {
    out = out.map((st) => (st.spotId === 'greedSeat'
      ? { ...st, assetKey: 'greedGuestCalm', url: assetOf('greedGuestCalm').stand, portrait: assetOf('greedGuestCalm').portrait, charHfrac: assetOf('greedGuestCalm').charHfrac, botPad: assetOf('greedGuestCalm').botPad, height: 1.7, name: '贪寿客' }
      : st));
  }
  // 护岁异动期间，街头闲逛的无名背景路人收起一半（表现路人吓得躲回摊后），摊后与有名角色不动
  if (mapId !== 'ch5-nightroad' && flags.CH05_unrest_started && !flags.CH05_unrest_cleared) {
    let idx = 0;
    out = out.filter((st) => {
      if (st.named || st.spotId || st.behindCounter || st.height < 1.5) return true;
      idx += 1;
      return idx % 2 === 1;
    });
  }
  return out;
}

export function getCh5NpcStands(mapId, L, flags = {}) {
  const S = CH5_STORY_SPOTS[mapId] || {};
  let baseList = null;
  if (mapId === 'ch5-nightroad') {
    // 夜路：茶寮门口茶客/夜归行人/入口引路牌旁老客（5 个背景 NPC，给山路一点人气）
    const teaElder = { x: 2.6, z: 53.4, yaw: Math.atan2(-2 - 2.6, 55 - 53.4) };
    const zhouP = placeOnRoute(L.ROUTES.east, { t: 0.3, side: 1, inset: 1.15 });
    const womanP = placeOnRoute(L.ROUTES.west, { t: 0.34, side: -1, inset: 1.1 });
    const northElder = placeOnRoute(L.ROUTES.north, { t: 0.52, side: 1, inset: 1.1 });
    const entZhou = { x: -5.4, z: -79.8, yaw: Math.atan2(0 - -5.4, -78 - -79.8) };
    baseList = [
      makeStand('elder', teaElder, { height: 1.62, named: false }),
      makeStand('zhou', { x: zhouP.x, z: zhouP.z, yaw: zhouP.yaw }, { height: 1.73, named: false }),
      makeStand('woman', { x: womanP.x, z: womanP.z, yaw: womanP.yaw }, { height: 1.63, named: false }),
      makeStand('elder', { x: northElder.x, z: northElder.z, yaw: northElder.yaw }, { height: 1.64, named: false }),
      makeStand('zhou', entZhou, { height: 1.72, named: false }),
    ];
    baseList.push(
      anchoredStand(S, 'nightTeaKeeper', { height: 1.64 }),
      anchoredStand(S, 'lampMother', { height: 1.63, labelW: 0.76 }),
      anchoredStand(S, 'roadPorter', { height: 1.74, labelW: 0.88 }),
    );
    return postProcessStands(mapId, baseList, flags);
  }

  if (mapId === 'ch5-market-a') {
    const suiMain = L.STALL_PLANS.find((p) => p.route === 'main' && p.z === 88 && p.kind === 'sui');
    const cloth1 = L.STALL_PLANS.filter((p) => p.kind === 'cloth')[0];
    const cloth2 = L.STALL_PLANS.filter((p) => p.kind === 'cloth')[2];
    const suiE1 = L.STALL_PLANS.filter((p) => p.route === 'east' && p.kind === 'sui')[1];
    const suiW1 = L.STALL_PLANS.filter((p) => p.route === 'west' && p.kind === 'sui')[0];
    const lanternE = L.STALL_PLANS.filter((p) => p.route === 'east' && p.kind === 'lantern')[0];
    const paperM = L.STALL_PLANS.find((p) => p.route === 'main' && p.kind === 'paper');
    const childStreet = placeOnRoute(L.ROUTES.main, { z: 70, side: -1, inset: 3.1 });
    const zhouStroll = placeOnRoute(L.ROUTES.east, { t: 0.5, side: -1, inset: 2.6 });

    baseList = [
      // 剧情 NPC：卖岁的孩子（在无名巷散岁堆边）+ 主线岁摊摊主
      makeStand('suiChild', S.childTalk.npcAnchor, {
        height: 1.33, named: true, spotId: 'childTalk', nameOverride: '卖岁的孩子', labelW: 0.92,
      }),
      makeStand('suiVendor', behindCounter(L, suiMain, S.suiVendor), {
        height: 1.7, named: true, spotId: 'suiVendor',
      }),
      // 背景摊主与逛市行人（10 个）
      makeStand('suiVendor', behindCounter(L, suiE1, frontOf(L, suiE1)), { height: 1.69, named: false }),
      makeStand('suiVendor', behindCounter(L, suiW1, frontOf(L, suiW1)), { height: 1.71, named: false }),
      makeStand('woman', behindCounter(L, cloth1, frontOf(L, cloth1)), { height: 1.62, named: false }),
      makeStand('woman', behindCounter(L, cloth2, frontOf(L, cloth2)), { height: 1.64, named: false }),
      makeStand('elder', behindCounter(L, lanternE, frontOf(L, lanternE)), { height: 1.63, named: false }),
      makeStand('paperVendor', behindCounter(L, paperM, frontOf(L, paperM)), { height: 1.7, named: false }),
      makeStand('streetChild', { x: childStreet.x, z: childStreet.z, yaw: childStreet.yaw + 0.6 }, { height: 1.24, named: false }),
      makeStand('zhou', { x: zhouStroll.x, z: zhouStroll.z, yaw: zhouStroll.yaw }, { height: 1.73, named: false }),
    ];
    // 补齐两个已有剧情锚点对应的岁摊摊主立牌（放在各自摊柜台后）
    baseList.push(
      makeStand('suiVendor', behindCounter(L, nearestStall(L, S.suiHalfYear.x, S.suiHalfYear.z, 'sui'), S.suiHalfYear), {
        height: 1.71, named: true, spotId: 'suiHalfYear', nameOverride: '半年岁摊', labelW: 0.88,
      }),
      makeStand('suiVendor', behindCounter(L, nearestStall(L, S.suiVendorAlt.x, S.suiVendorAlt.z, 'sui'), S.suiVendorAlt), {
        height: 1.69, named: true, spotId: 'suiVendorAlt', nameOverride: '一刻岁摊', labelW: 0.88,
      }),
      anchoredStand(S, 'pactScribe', { height: 1.72, labelW: 0.78 }),
      anchoredStand(S, 'teaGrannyA', { height: 1.62, labelW: 0.88 }),
      anchoredStand(S, 'suiWanderer', { height: 1.64, labelW: 0.88 }),
      anchoredStand(S, 'lanternWeaver', { height: 1.63, labelW: 0.88 }),
      anchoredStand(S, 'emptyStallLady', { height: 1.64, labelW: 0.88 }),
    );
    return postProcessStands(mapId, baseList, flags);
  }

  // ch5-market-b
  const soupMain = L.STALL_PLANS.find((p) => p.route === 'main' && p.z === -26 && p.kind === 'soup');
  const foodSoups = L.STALL_PLANS.filter((p) => p.route === 'food' && p.kind === 'soup');
  const letterPlan = L.STALL_PLANS.find((p) => p.route === 'main' && p.z === 56 && p.kind === 'paper');
  const paintPlan = L.STALL_PLANS.find((p) => p.route === 'main' && p.z === 28 && p.kind === 'paper');
  const lanternPlans = L.STALL_PLANS.filter((p) => p.route === 'main' && p.kind === 'lantern' && p.z > 60);
  const paperBg1 = L.STALL_PLANS.filter((p) => p.route === 'west' && p.kind === 'paper')[1];
  const paperBg2 = L.STALL_PLANS.filter((p) => p.route === 'west' && p.kind === 'paper')[3];
  const stroll1 = placeOnRoute(L.ROUTES.main, { z: 76, side: 1, inset: 2.8 });
  const stroll2 = placeOnRoute(L.ROUTES.main, { z: 34, side: 1, inset: 3.0 });
  const teaElderB = placeOnRoute(L.ROUTES.main, { z: -10, side: 1, inset: 3.2 });

  baseList = [
    // 剧情 NPC（与 STORY_SPOTS 对齐）
    makeStand('lampGranny', behindCounter(L, { x: L.VIEW_STALL.x, z: L.VIEW_STALL.z, yaw: L.VIEW_STALL.yaw }, S.lampGranny, { lx: 0.12, lz: -0.02 }), {
      height: 1.52, named: true, spotId: 'lampGranny',
    }),
    makeStand('greedGuest', S.greedSeat.npcAnchor, {
      height: 1.72, named: true, spotId: 'greedSeat', labelW: 0.72,
    }),
    makeStand('soupVendor', behindCounter(L, soupMain, S.hotSoup), {
      height: 1.64, named: true, spotId: 'hotSoup',
    }),
    makeStand('paperVendor', behindCounter(L, letterPlan, S.letterStall), {
      height: 1.7, named: true, spotId: 'letterStall',
    }),
    // 背景摊主与行人（12 个）
    makeStand('soupVendor', behindCounter(L, foodSoups[0], frontOf(L, foodSoups[0])), { height: 1.63, named: false, nameOverride: '汤摊主' }),
    makeStand('soupVendor', behindCounter(L, foodSoups[2], frontOf(L, foodSoups[2])), { height: 1.66, named: false, nameOverride: '汤摊主' }),
    makeStand('soupVendor', behindCounter(L, foodSoups[4], frontOf(L, foodSoups[4])), { height: 1.62, named: false, nameOverride: '汤摊主' }),
    makeStand('paperVendor', behindCounter(L, paintPlan, S.paintingStall), { height: 1.71, named: true, spotId: 'paintingStall', nameOverride: '旧画摊主', labelW: 0.78 }),
    makeStand('woman', behindCounter(L, lanternPlans[0], frontOf(L, lanternPlans[0])), { height: 1.63, named: false }),
    makeStand('elder', behindCounter(L, lanternPlans[2], frontOf(L, lanternPlans[2])), { height: 1.62, named: false }),
    makeStand('woman', behindCounter(L, lanternPlans[4], frontOf(L, lanternPlans[4])), { height: 1.64, named: false }),
    makeStand('paperVendor', behindCounter(L, paperBg1, frontOf(L, paperBg1)), { height: 1.69, named: false, nameOverride: '纸摊主' }),
    makeStand('paperVendor', behindCounter(L, paperBg2, frontOf(L, paperBg2)), { height: 1.7, named: false, nameOverride: '纸摊主' }),
    makeStand('zhou', { x: stroll1.x, z: stroll1.z, yaw: stroll1.yaw }, { height: 1.72, named: false, nameOverride: '逛市货郎' }),
    makeStand('streetChild', { x: stroll2.x, z: stroll2.z, yaw: stroll2.yaw }, { height: 1.22, named: false }),
    makeStand('elder', { x: teaElderB.x, z: teaElderB.z, yaw: teaElderB.yaw }, { height: 1.65, named: false }),
  ];
  const hotSoupAltPlan = nearestStall(L, S.hotSoupAlt.x, S.hotSoupAlt.z, 'soup');
  if (hotSoupAltPlan) {
    baseList.push(makeStand('soupVendor', behindCounter(L, hotSoupAltPlan, S.hotSoupAlt), {
      height: 1.66, named: true, spotId: 'hotSoupAlt', nameOverride: '食街汤摊', labelW: 0.88,
    }));
  }
  baseList.push(
    anchoredStand(S, 'lampMender', { height: 1.64, labelW: 0.88 }),
    anchoredStand(S, 'paperKiteMan', { height: 1.72, labelW: 0.78 }),
    anchoredStand(S, 'marketWatchman', { height: 1.75, labelW: 0.88 }),
    anchoredStand(S, 'roadSeller', { height: 1.63, labelW: 0.88 }),
    anchoredStand(S, 'foodElder', { height: 1.62, labelW: 0.88 }),
  );
  return postProcessStands(mapId, baseList, flags);
}
