import { urlParam } from '../../../lib/hooks/useUrlParams';
import { getMonsterPack } from '../monsters/pack';
import { MONSTER_KINDS } from '../monsters/kinds';
import { combat, takeHit, world } from '../stores/combatStore';
import { battleSay, clearBattleSay } from '../stores/battleSayStore';
import { canGroundAoeDodge } from '../stores/dodgeStore';
import { getMapId } from '../maps/registry';
import { playStoryFx } from '../fx/storyFxStore';
import { playStoryFade } from './storyFade';
import { playScript } from './script';
import { story } from './storyStore';
import { CH5_STORY_SPOTS } from '../maps/ch5UpgradeData';

/**
 * 第五章（云海夜市）剧情与机制战状态驱动器。
 * 设计要点：
 * 1) 全部自动触发与机制战进度都由「已持久化的 CH05 旗标」驱动，不依赖对话 after 回调（引擎 playChoice 会覆盖 after）；
 *    玩家跳过对话、点选项分支、中途切图或读档回来，状态机都能自动对齐继续。
 * 2) 常态夜市零游荡怪物：spawns.js 里的岁签怪在不在战斗阶段一律 dead=true/fade=0/hold=true 隐藏蛰伏，
 *    保证「正常夜市不要一进来就像鬼市」，同时满足 monsterRig 测试对怪表数量的契约。
 * 3) 护岁异动：唤醒 ch5-market-a 的 5 只岁签小妖，各自驱散进度由 CH05_unrest_0..4 持久保存；
 *    散岁流失只影响摊位抱怨/数字反馈，不 Game Over，可用「收拢散岁」热点抢回。
 * 4) 贪寿客·空影机制战：用场上 1 只大岁签作空影显形载体、3 只岁签小妖作岁签锁链；
 *    锁链未断时通过 m.hpLock 锁住空影血段，不可强打贪寿客本体（靠近本体挥刀触发夜市铁规反噬），
 *    附「岁钱暴雨」前摇圈可走位/翻滚躲避；战败或切图自动撤场，无永久惩罚、可反复重试。
 */

export const CH5_UNREST_SPAWNS = [
  { x: 2.0, z: 70, area: '岁街南段' },
  { x: -2.1, z: 38, area: '岁街中段' },
  { x: 2.0, z: 10, area: '岁街与无名巷口一带' },
  { x: -1.9, z: -24, area: '岁街北段' },
  { x: 2.1, z: -50, area: '岁街北段近灯街牌处' },
];

export const CH5_UNREST_ORBS = [
  { x: 0, z: 56, label: '收拢散岁（南段光团）' },
  { x: 0, z: 24, label: '收拢散岁（中段光团）' },
  { x: 7, z: -9, label: '收拢散岁（巷口光团）' },
];

export const CH5_GREED_ARENA = { x: 10, z: -30 };
export const CH5_GREED_CHAIN_POS = [
  { x: 12.95, z: -28.75 },
  { x: 7.44, z: -28.08 },
  { x: 9.33, z: -33.13 },
];
export const CH5_GREED_BODY_POS = { x: 15.8, z: -29.2 };
const CHAIN_FLOOR_RATIO = [0, 0.10, 0.35, 0.68];

export const ch5Evt = {
  autoCd: 0,
  pendingChapterTitle: false,
  titleTimer: 0,
  unrest: {
    spilled: 0,
    spillTimer: 22,
  },
  greed: {
    on: false,
    shadowId: null,
    chainIds: [],
    chainsBrokenNotified: 0,
    quake: null,
    quakeWait: 5.0,
    callout: '',
    calloutAge: 0,
    lockedHintCd: 0,
    bodyRebukeCd: 0,
    idleLineIdx: 0,
    idleLineTimer: 10,
  },
};

let getChapter = () => null;
let lastStriking = false;
let pendingGreedWin = false;

export function bindCh5EventState(getter) {
  getChapter = getter || (() => null);
}

/** 切档/重置章节时清理内存战斗会话（未打完的空影战回退为可重新挑战状态，不卡档）。 */
export function resetCh5EventSession({ keepChapterFightFlag = false } = {}) {
  clearBattleSay();
  ch5Evt.autoCd = 0;
  ch5Evt.pendingChapterTitle = false;
  ch5Evt.titleTimer = 0;
  ch5Evt.unrest.spilled = 0;
  ch5Evt.unrest.spillTimer = 22;
  ch5Evt.greed.on = false;
  ch5Evt.greed.quake = null;
  ch5Evt.greed.shadowId = null;
  ch5Evt.greed.chainIds = [];
  pendingGreedWin = false;
  lastStriking = false;
  const ch = getChapter();
  if (ch && !keepChapterFightFlag && ch.CH05_greed_fight_active) ch.CH05_greed_fight_active = false;
  const onNightMarketMap = getMapId() === 'ch5-market-a' || getMapId() === 'ch5-market-b';
  for (const m of safePack()) {
    m.hpLock = null;
    // 夜市两张图的怪全归 ch5 剧情机制管理，读档/切档统一收回蛰伏；夜路及其它地图的普通野怪保持原 hold，避免同图读档后变木桩
    if (onNightMarketMap) m.hold = true;
    m.ch5GreedRole = null;
    m.ch5UnrestActive = false;
  }
}

function safePack() {
  try {
    return getMonsterPack() || [];
  } catch {
    return [];
  }
}

function toast(text, dur = 3.4) {
  if (story.talkId) return;
  combat.toast = text;
  combat.toastAge = dur;
}

/** 非阻塞角色战斗喊话：只在该当下播（对话/菜单/阵亡时直接丢弃），并显式告知状态机此刻非对话以防轮询缓存延迟 */
function saySpeaker(speaker, text, opts = {}) {
  if (story.talkId || world.paused || combat.dead) return;
  battleSay(speaker, text, { ...opts, blocked: false });
}

/** 让某只怪物显形并满状态出现在指定位置（仅在非显形状态时执行一次，不每帧瞬移）。 */
function awakenAt(m, x, z, halfSpan = 18) {
  const spec = MONSTER_KINDS[m.kind];
  m.dead = false;
  m.hp = spec.hp;
  m.fade = 0;
  m.respawn = 99999;
  m.noRespawn = true;
  m.barPrev = null;
  m.x = x;
  m.z = z;
  m.homeX = x;
  m.homeZ = z;
  m.y = m.y || 0;
  m.zone = { x0: x - halfSpan, x1: x + halfSpan, z0: z - halfSpan, z1: z + halfSpan };
  m.cd = 1.3;
}

/** 让某只怪物隐回纸灰蛰伏（不可见、不追人、不占经验刷点）。 */
function hideDormant(m) {
  m.hold = true;
  m.hpLock = null;
  m.dead = true;
  m.hp = 0;
  m.fade = 0;
  m.noRespawn = true;
  m.ch5UnrestActive = false;
  m.ch5GreedRole = null;
}

function resetGreedMobsToDormant() {
  for (const m of safePack()) {
    hideDormant(m);
    m.hpLock = null;
  }
}

function abortGreedFight(message) {
  clearBattleSay();
  const ch = getChapter();
  if (ch) ch.CH05_greed_fight_active = false;
  ch5Evt.greed.on = false;
  ch5Evt.greed.quake = null;
  resetGreedMobsToDormant();
  if (message) toast(message, 4.2);
}

/** 护岁异动同步（平时蛰伏；异动期按 CH05_unrest_0..4 维护 5 只小妖）。 */
function syncUnrest(dt) {
  const ch = getChapter();
  if (!ch) return;
  const mapId = getMapId();
  if (mapId !== 'ch5-market-a' && mapId !== 'ch5-market-b') return;
  if (mapId === 'ch5-market-b' && ch.CH05_greed_fight_active && !ch.CH05_side_greed_done) return; // 空影战接管

  const pack = safePack();
  const tals = pack.filter((m) => m.kind === 'talisman');
  const activeUnrest = Boolean(ch.CH05_unrest_started && !ch.CH05_unrest_cleared);

  if (!activeUnrest) {
    ch5Evt.unrestBarkDone = false;
    // 非异动期：所有常态岁签怪隐回纸堆蛰伏，夜市干干净净做生意
    for (const m of pack) hideDormant(m);
    return;
  }

  // 异动进行中：小妖只在 ch5-market-a 活动（玩家去灯街食街暂避时那边依旧安全）
  if (mapId === 'ch5-market-a') {
    const talking = Boolean(story.talkId) || world.paused || combat.dead;
    if (!talking && !ch5Evt.unrestBarkDone) {
      ch5Evt.unrestBarkDone = true;
      saySpeaker('晚宁', '岁签活了！砍那几串小妖，护住散岁！', { priority: 2 });
    }
    for (let i = 0; i < 5; i++) {
      const m = tals[i];
      if (!m) continue;
      const f = `CH05_unrest_${i}`;
      if (ch[f]) {
        if (!m.dead || m.ch5UnrestActive) hideDormant(m);
        m.hold = true;
        continue;
      }
      if (!m.ch5UnrestActive) {
        const sp = CH5_UNREST_SPAWNS[i];
        awakenAt(m, sp.x, sp.z, 20);
        m.ch5UnrestActive = true;
        m.ch5UnrestIdx = i;
      }
      m.hold = talking;
    }

    // 判定驱散
    if (!story.talkId && !world.paused && !combat.dead) {
      for (let i = 0; i < 5; i++) {
        const m = tals[i];
        const f = `CH05_unrest_${i}`;
        if (m && !ch[f] && (m.dead || m.hp <= 0)) {
          ch[f] = true;
          const mx = m.x;
          const my = m.y;
          const mz = m.z;
          hideDormant(m);
          playStoryFx('seal-shatter', { x: mx, y: my + 0.8, z: mz, duration: 1.4 });
        }
      }
      // 散岁流失：不打断主线、不失败，玩家可点「收拢散岁」光团抢回
      ch5Evt.unrest.spillTimer -= dt;
      if (ch5Evt.unrest.spillTimer <= 0) {
        ch5Evt.unrest.spillTimer = 22;
        if (ch5Evt.unrest.spilled < 5) {
          ch5Evt.unrest.spilled += 1;
          toast('小妖卷走了一缕散岁！靠近街心的金色散岁光团点「收拢散岁」可以抢回来。', 4.5);
        }
      }
    }

    // 5 只全驱散 → 进入平息与贪寿客救场
    const allDone = [0, 1, 2, 3, 4].every((i) => Boolean(ch[`CH05_unrest_${i}`]));
    if (allDone) {
      ch.CH05_unrest_cleared = true;
      for (const m of pack) hideDormant(m);
      ch5Evt.autoCd = Math.min(ch5Evt.autoCd, 0.15);
      toast('岁街的岁签小妖被打散了！', 3.2);
    }
  }
}

/** 贪寿客·空影机制战同步。 */
function syncGreedFight(dt) {
  const ch = getChapter();
  if (!ch) return;
  const mapId = getMapId();
  const wantFight = Boolean(ch.CH05_greed_fight_active && !ch.CH05_side_greed_done);

  if (!wantFight || mapId !== 'ch5-market-b') {
    if (ch5Evt.greed.on) {
      const leftMap = mapId !== 'ch5-market-b';
      abortGreedFight(leftMap && wantFight ? '你暂离了食街战场，空影又缩回了灯影里——回贪寿客处可再次挑战。' : '');
    }
    return;
  }

  const pack = safePack();
  const shadow = pack.find((m) => m.kind === 'talismanElder');
  const chains = pack.filter((m) => m.kind === 'talisman').slice(0, 3);
  if (!shadow || chains.length < 3) return;

  // 非本场怪全部隐去，场地清爽
  const selectedIds = new Set([shadow.id, ...chains.map((c) => c.id)]);
  for (const m of pack) {
    if (!selectedIds.has(m.id)) hideDormant(m);
  }

  if (!ch5Evt.greed.on) {
    awakenAt(shadow, CH5_GREED_ARENA.x, CH5_GREED_ARENA.z, 12);
    shadow.ch5GreedRole = 'shadow';
    shadow.hpLock = Math.ceil(MONSTER_KINDS.talismanElder.hp * CHAIN_FLOOR_RATIO[3]);
    chains.forEach((c, i) => {
      const p = CH5_GREED_CHAIN_POS[i];
      awakenAt(c, p.x, p.z, 13);
      c.ch5GreedRole = 'chain';
      c.ch5ChainIdx = i;
    });
    ch5Evt.greed.on = true;
    ch5Evt.greed.shadowId = shadow.id;
    ch5Evt.greed.chainIds = chains.map((c) => c.id);
    ch5Evt.greed.chainsBrokenNotified = 0;
    ch5Evt.greed.quake = null;
    ch5Evt.greed.quakeWait = 5.5;
    ch5Evt.greed.callout = '先砍碎空影周围的 3 只岁签小妖（锁链）——锁链断尽才能斩倒空影！';
    ch5Evt.greed.calloutAge = 0;
    ch5Evt.greed.lockedHintCd = 0;
    ch5Evt.greed.bodyRebukeCd = 0;
    ch5Evt.greed.openBarkDone = false;
  }

  const g = ch5Evt.greed;
  const talking = Boolean(story.talkId) || world.paused || combat.dead;
  if (!talking && !g.openBarkDone) {
    g.openBarkDone = true;
    saySpeaker('晚宁', '先砍写「岁」的小妖！链子不断，影子倒不了！', { priority: 2 });
  }
  const chainsAlive = chains.filter((c) => !c.dead && c.hp > 0).length;
  const floorR = CHAIN_FLOOR_RATIO[Math.max(0, Math.min(3, chainsAlive))];
  shadow.hpLock = chainsAlive > 0 ? Math.ceil(MONSTER_KINDS.talismanElder.hp * floorR) : null;
  shadow.hold = talking;
  if (chainsAlive > 0 && shadow.hp < shadow.hpLock) shadow.hp = shadow.hpLock;
  for (const c of chains) {
    if (!c.dead && c.hp > 0) c.hold = talking;
  }

  if (talking) {
    lastStriking = Boolean(world.striking);
    return;
  }

  // 战斗计时推进
  g.lockedHintCd = Math.max(0, g.lockedHintCd - dt);
  g.bodyRebukeCd = Math.max(0, g.bodyRebukeCd - dt);
  g.calloutAge += dt;
  g.idleLineTimer -= dt;

  // 若玩家只砍空影，锁住时给明确提示
  if (chainsAlive > 0 && shadow.hp <= shadow.hpLock + 0.5 && g.lockedHintCd <= 0) {
    // 玩家离空影近说明刚在砍它
    if (Math.hypot(world.x - shadow.x, world.z - shadow.z) < 4.5) {
      g.callout = `岁签锁链还缠着空影（剩 ${chainsAlive} 道）！先砍周围写「岁」字的小妖锁链！`;
      g.calloutAge = 0;
      g.lockedHintCd = 5.0;
      saySpeaker('晚宁', `锁链还剩 ${chainsAlive} 道，硬砍影子不掉血！先砍小妖！`, { priority: 1 });
    }
  }

  // 锁链断开反馈
  const broken = 3 - chainsAlive;
  if (broken > g.chainsBrokenNotified) {
    g.chainsBrokenNotified = broken;
    playStoryFx('seal-shatter', { x: shadow.x, y: shadow.y + 1.2, z: shadow.z, duration: 2.2 });
    g.callout = chainsAlive > 0
      ? `「啪！」一道岁签锁链断了！还剩 ${chainsAlive} 道！`
      : '三道岁签锁链全断了！现在全力斩空影——别去碰贪寿客本人！';
    g.calloutAge = 0;
    if (chainsAlive > 0) saySpeaker('晚宁', `断了一道！还剩 ${chainsAlive} 道！`, { priority: 1 });
    else saySpeaker('晚宁', '链子全断了！斩影子，别碰贪寿客！', { priority: 2 });
  }

  // 靠近贪寿客本体乱挥刀 → 夜市铁规反噬（不杀贪寿客，只惩玩家）
  const striking = Boolean(world.striking);
  if (striking && !lastStriking && g.bodyRebukeCd <= 0) {
    const dBody = Math.hypot(world.x - CH5_GREED_BODY_POS.x, world.z - CH5_GREED_BODY_POS.z);
    if (dBody < 2.8) {
      takeHit(24);
      g.bodyRebukeCd = 3.5;
      g.callout = '夜市铁规反噬：当街不可强夺活人性命！退开三步，去斩空影和锁链小妖！';
      g.calloutAge = 0;
      saySpeaker('晚宁', '别碰他本人，市规反噬！退开！', { priority: 2 });
      playStoryFx('sword-ward', { x: world.x, y: world.y, z: world.z, duration: 1.5 });
    }
  }
  lastStriking = striking;

  // 岁钱暴雨前摇圈（可走位/翻滚躲开）
  if (!g.quake) {
    g.quakeWait -= dt;
    if (g.quakeWait <= 0) {
      g.quakeWait = 7.5;
      g.quake = { x: world.x, z: world.z, r: 3.0, warn: 1.25, life: 1.6, hit: false };
      g.callout = '空影甩起「岁钱暴雨」——离开脚下暗金预警圈！';
      g.calloutAge = 0;
      saySpeaker('晚宁', '暴雨要砸了！快出圈！', { priority: 3, duration: 2.4, key: 'ch5-quake-bark' });
    }
  } else {
    const q = g.quake;
    q.life -= dt;
    q.warn -= dt;
    if (q.warn <= 0 && !q.hit) {
      q.hit = true;
      playStoryFx('golden-tethers', { x: q.x, y: world.y, z: q.z, duration: 1.4 });
      if (Math.hypot(world.x - q.x, world.z - q.z) < q.r && !canGroundAoeDodge()) {
        takeHit(30);
      }
    }
    if (q.life <= 0) g.quake = null;
  }

  if (g.idleLineTimer <= 0) {
    g.idleLineTimer = 11;
    const lines = ['再活十年……再十年……不能停……', '别打我的岁！我买了六十年！', '停下来……把哪一年停下来……'];
    const line = lines[g.idleLineIdx % lines.length];
    g.callout = line;
    g.idleLineIdx += 1;
    g.calloutAge = 0;
    saySpeaker('贪寿客', line, { priority: 1, duration: 3.8 });
  }

  // 失败无惩罚撤场
  if (combat.dead) {
    abortGreedFight('空影的力道太猛，你退到巷口稳住气息——它还在那儿，随时可以再试。');
    return;
  }

  // 胜利：3 锁链全断且空影被打倒
  if (chainsAlive === 0 && (shadow.dead || shadow.hp <= 0)) {
    const sx = shadow.x;
    const sy = shadow.y;
    const sz = shadow.z;
    ch.CH05_greed_fight_active = false;
    ch.CH05_side_greed_done = true;
    ch.CH05_side_greed = 'done';
    ch.CH05_seven_jar_taken = true;
    for (const m of pack) hideDormant(m);
    g.on = false;
    g.quake = null;
    playStoryFx('seal-shatter', { x: sx, y: sy + 1.2, z: sz, duration: 3.0 });
    pendingGreedWin = true;
  }
}

/** 收拢散岁光团交互（机制战进行中的轻交互，不弹长对话框）。 */
export function handleCh5EventInteract(id) {
  const m = /^ch5SuiGather([0-2])$/.exec(String(id || ''));
  if (!m) return false;
  const ch = getChapter();
  const idx = Number(m[1]);
  const orb = CH5_UNREST_ORBS[idx];
  if (!ch || !orb) return true;
  if (ch.CH05_unrest_started && !ch.CH05_unrest_cleared) {
    if (ch5Evt.unrest.spilled > 0) {
      ch5Evt.unrest.spilled -= 1;
      playStoryFx('sword-ward', { x: orb.x, y: world.y, z: orb.z, duration: 1.8 });
      toast(`护住了一缕散岁！（当前被卷散剩 ${ch5Evt.unrest.spilled} 缕；小妖不打完还会继续来抢）`, 3.6);
    } else {
      toast('这团散岁还安稳亮着——继续把剩下的岁签小妖驱散就能护住它们。', 3.2);
    }
  } else {
    toast('风把地上的纸屑吹得打旋，夜市现在安静得很。', 3.0);
  }
  return true;
}

/** 战斗期间注入 spots() 的临时交互热点（带高优先级，方便路过顺手点）。 */
export function ch5EventSpots(mapId) {
  const ch = getChapter();
  if (!ch) return [];
  if (mapId === 'ch5-market-a' && ch.CH05_unrest_started && !ch.CH05_unrest_cleared) {
    return CH5_UNREST_ORBS.map((o, i) => ({
      id: `ch5SuiGather${i}`,
      label: `收拢散岁（被卷走 ${ch5Evt.unrest.spilled} 缕）`,
      x: o.x,
      z: o.z,
      reach: 2.6,
      priority: 2,
      focusReach: 1.1,
    }));
  }
  return [];
}

export function ch5UnrestWavePositions() {
  const pack = safePack();
  return pack
    .filter((m) => m.kind === 'talisman' && m.ch5UnrestActive && !m.dead && m.hp > 0)
    .map((m) => ({ x: m.x, z: m.z, id: m.id }));
}

/** 供 HUD 读取的快照。 */
// 轻量布尔查询：与 ch5EventView 的 unrest.on / greed.on 完全同条件（含地图门控），零对象/数组分配
export function isCh5UnrestActiveFlag() {
  const ch = getChapter();
  return Boolean(ch && getMapId() === 'ch5-market-a' && ch.CH05_unrest_started && !ch.CH05_unrest_cleared);
}

export function isCh5GreedActiveFlag() {
  const ch = getChapter();
  return Boolean(ch && ch5Evt.greed.on && getMapId() === 'ch5-market-b' && ch.CH05_greed_fight_active && !ch.CH05_side_greed_done);
}

export function isCh5EventActiveFlag() {
  return isCh5UnrestActiveFlag() || isCh5GreedActiveFlag();
}

export function ch5EventView() {
  const ch = getChapter() || {};
  const mapId = getMapId();
  const unrestOn = Boolean(ch.CH05_unrest_started && !ch.CH05_unrest_cleared);
  const greedOn = Boolean(ch5Evt.greed.on && mapId === 'ch5-market-b' && ch.CH05_greed_fight_active && !ch.CH05_side_greed_done);
  const pack = greedOn ? safePack() : [];
  const shadow = greedOn ? pack.find((m) => m.id === ch5Evt.greed.shadowId) : null;
  const maxHp = MONSTER_KINDS.talismanElder.hp;
  const hp = shadow ? Math.max(0, Math.min(maxHp, shadow.hp)) : maxHp;
  const floorHp = shadow?.hpLock || 0;
  const chainsLeft = greedOn ? pack.filter((m) => m.ch5GreedRole === 'chain' && !m.dead && m.hp > 0).length : 0;

  // 最近一只小妖的区域提示，防玩家迷路找不到最后一只
  let nearestHint = '';
  if (unrestOn && mapId === 'ch5-market-a') {
    const alive = [];
    for (let i = 0; i < 5; i++) if (!ch[`CH05_unrest_${i}`]) alive.push(i);
    if (alive.length) {
      let bestI = alive[0];
      let bestD = Infinity;
      for (const i of alive) {
        const sp = CH5_UNREST_SPAWNS[i];
        const d = Math.hypot(world.x - sp.x, world.z - sp.z);
        if (d < bestD) { bestD = d; bestI = i; }
      }
      nearestHint = `最近小妖方向：${CH5_UNREST_SPAWNS[bestI].area}（约 ${Math.round(bestD)}m，小妖也会循散岁追来）`;
    }
  }

  return {
    mapId,
    unrest: {
      on: unrestOn && mapId === 'ch5-market-a',
      left: [0, 1, 2, 3, 4].filter((i) => !ch[`CH05_unrest_${i}`]).length,
      total: 5,
      spilled: ch5Evt.unrest.spilled,
      hint: nearestHint,
    },
    greed: {
      on: greedOn,
      hp,
      maxHp,
      floorHp,
      chainsLeft,
      callout: ch5Evt.greed.callout,
      quakeOn: Boolean(greedOn && ch5Evt.greed.quake && ch5Evt.greed.quake.warn > 0),
    },
  };
}

function canAutoStory(forceAuto) {
  return !story.talkId && !combat.dead && !world.paused && (forceAuto || !urlParam.bool('drill'));
}

/** 主 tick：由 Ch5EventStage 的 useFrame 每帧调用；测试可直接驱动。 */
export function tickCh5Events(rawDt = 0.016, { forceAuto = false } = {}) {
  const dt = Math.min(Math.max(Number(rawDt) || 0.016, 0), 0.1);
  ch5Evt.autoCd = Math.max(0, ch5Evt.autoCd - dt);

  // 先跑怪物与机制同步（即使开着对话框也要同步 hold，只是时间轴暂停）
  syncUnrest(dt);
  syncGreedFight(dt);

  if (!canAutoStory(forceAuto)) return;

  // 空影胜利对白（优先级最高）
  if (pendingGreedWin) {
    pendingGreedWin = false;
    ch5Evt.autoCd = 2.0;
    playScript('ch5-greed-battle-win');
    return;
  }

  // 章节完字幕兜底（玩家跳过了结尾对话也照样出字幕）
  if (ch5Evt.pendingChapterTitle) {
    ch5Evt.titleTimer -= dt;
    if (ch5Evt.titleTimer <= 0) {
      ch5Evt.pendingChapterTitle = false;
      playStoryFade('night', '第五程 · 云海夜市 完', 3.8);
    }
  }

  if (ch5Evt.autoCd > 0) return;
  const ch = getChapter();
  if (!ch) return;
  const mapId = getMapId();

  if (mapId === 'ch5-nightroad' || mapId === 'ch5-market-a' || mapId === 'ch5-market-b') {
    if (ch.where !== mapId) ch.where = mapId;
  }

  if (mapId === 'ch5-market-a') {
    const S = CH5_STORY_SPOTS['ch5-market-a'];
    if (!ch.CH05_found_market) {
      ch5Evt.autoCd = 2.0;
      playScript('ch5-market-first');
      return;
    }
    if (!ch.CH05_met_child) {
      const d1 = Math.hypot(world.x - S.childTalk.x, world.z - S.childTalk.z);
      const d2 = Math.hypot(world.x - S.childIntro.x, world.z - S.childIntro.z);
      if (Math.min(d1, d2) < 5.5) {
        ch5Evt.autoCd = 2.0;
        playScript('ch5-child-intro');
        return;
      }
    }
    if (!ch.CH05_unrest_started && ch.CH05_learn_sui && ch.CH05_saw_wan_tag && ch.CH05_met_child) {
      ch5Evt.autoCd = 2.5;
      playScript('ch5-unrest-start');
      return;
    }
    if (ch.CH05_unrest_cleared && !ch.CH05_met_greed) {
      ch5Evt.autoCd = 2.5;
      playScript('ch5-unrest-resolve');
      return;
    }
  }

  if (mapId === 'ch5-market-b' && ch.CH05_unrest_cleared && !ch.CH05_met_greed) {
    ch5Evt.autoCd = 2.5;
    playScript('ch5-unrest-resolve');
    return;
  }

  // 第五程正式落幕：踏上云海长路后回望夜市被云海吞回 + 黑雾一瞥 + 天都峰石碑与完字幕
  if (mapId === 'ch6-cloudroad' && (ch.CH05_found_market || ch.CH05_met_child) && !ch.CH05_leave_epilogue_played) {
    ch5Evt.autoCd = 3.0;
    playScript('ch5-leave-epilogue');
    ch5Evt.pendingChapterTitle = true;
    ch5Evt.titleTimer = 0.6;
  }
}
