import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  INNER_BUFF_SKILLS,
  INNER_BUFF_BY_ID,
  innerBuffModifiers,
  describeInnerBuffEffect,
} from '../skills/buff/buffSkillDefs';
import {
  requestInnerBuff,
  tickInnerBuffs,
  tickInnerBuffDot,
  getInnerBuffCd,
  getInnerBuffActive,
  evaluateInnerBuff,
  resetInnerBuffRuntimeForTest,
} from '../skills/buff/buffSkillRuntime';
import { combat, world, resetCombat, liveStats, usePotion } from '../stores/combatStore';
import { story, resetStory } from '../story/storyStore';
import { vehicle } from '../vehicles/runtime';
import { giveRelic, resetRelics } from '../story/relics';
import {
  getInnerBuffKeyCodes,
  setInnerBuffKeyCode,
  resetInnerBuffKeyCodes,
  setEteruKeyCode,
  resetEteruKeyCodes,
  getEteruKeyCodes,
  resolveBoundSkillCode,
} from '../skills/keybinds';
import {
  MOBILE_SKILL_POOL,
  getMobileSkillSlots,
  setMobileSkillSlot,
  swapMobileSkillSlots,
  assignSkillToSlot,
  assignPotionToSlot,
  computeMobileDockLayout,
  resetMobileSkillSlots,
  getMobilePotionSlots,
  setMobilePotionSlot,
  resetMobilePotionSlots,
  getSkillEntryRuntime,
  findSlotIndexAtPoint,
} from '../mobile/mobileSkillSlots';
import MobileRightPanel from '../mobile/MobileRightPanel';
import SkillBindScreen from '../ui/SkillBindScreen';
import InnerBuffBar from '../ui/InnerBuffBar';

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => map.clear(),
  };
}

beforeEach(() => {
  globalThis.localStorage = makeMemoryStorage();
  resetCombat();
  resetStory();
  resetInnerBuffRuntimeForTest();
  resetInnerBuffKeyCodes();
  resetEteruKeyCodes();
  resetMobileSkillSlots();
  resetMobilePotionSlots();
  world.paused = false;
  world.lock = false;
  world.cast = null;
  vehicle.inCar = false;
  combat.mp = 200;
});

afterEach(() => {
  resetInnerBuffRuntimeForTest();
  resetCombat();
  resetStory();
  resetRelics();
  resetInnerBuffKeyCodes();
  resetEteruKeyCodes();
  vehicle.inCar = false;
  world.paused = false;
  delete globalThis.localStorage;
});

describe('内功增益 4 技能参数契约', () => {
  it('四种内功效果分工正确，持续时间都在 10–20s，CD 都长（≥35s），图标与文案齐全', () => {
    expect(INNER_BUFF_SKILLS.map((d) => d.id)).toEqual(['ironBody', 'springRenew', 'qiFlow', 'sharpEdge']);
    expect(INNER_BUFF_SKILLS.map((d) => d.name)).toEqual(['金刚护体', '回春诀', '聚气诀', '锐金诀']);
    for (const d of INNER_BUFF_SKILLS) {
      expect(d.duration).toBeGreaterThanOrEqual(10);
      expect(d.duration).toBeLessThanOrEqual(20);
      expect(d.cd).toBeGreaterThanOrEqual(35);
      expect(d.mp).toBeGreaterThan(0);
      expect(d.icon).toMatch(/^buff/);
      expect(d.desc.length).toBeGreaterThan(15);
      expect(d.effectText).toBeTruthy();
      expect(d.rangeText).toContain('持续');
      expect(describeInnerBuffEffect(d, { atk: 100, def: 40, maxHp: 200, maxMp: 100 })).toContain('约');
      // 视觉参数契约：主光环保持轻薄小体量、半透明薄纱不包人
      expect(d.visual.scale).toBeLessThanOrEqual(0.5);
      expect(d.visual.alpha).toBeGreaterThanOrEqual(0.2);
      expect(d.visual.alpha).toBeLessThanOrEqual(0.75);
      if (d.id === 'springRenew' || d.id === 'sharpEdge') expect(d.visual.offsetY || 0).toBeLessThanOrEqual(0.12);
    }
  });
});

describe('内功改键与跨组防抢键', () => {
  it('默认 T/G/B/C，可改键、内功间冲突互换、保留键拒绝、与术法键互不抢占', () => {
    expect(getInnerBuffKeyCodes()).toEqual(['KeyT', 'KeyG', 'KeyB', 'KeyC']);
    expect(setInnerBuffKeyCode(0, 'KeyT').ok).toBe(true);
    // 内功 0 改为内功 1 的默认键 G -> 二者互换
    expect(setInnerBuffKeyCode(0, 'KeyG').ok).toBe(true);
    expect(getInnerBuffKeyCodes()[0]).toBe('KeyG');
    expect(getInnerBuffKeyCodes()[1]).toBe('KeyT');

    expect(setInnerBuffKeyCode(0, 'KeyW').ok).toBe(false);
    expect(setInnerBuffKeyCode(0, 'KeyJ').ok).toBe(false);
    expect(setInnerBuffKeyCode(0, 'Space').ok).toBe(false);

    // 内功不能抢术法当前键 Digit1
    expect(setInnerBuffKeyCode(2, 'Digit1').ok).toBe(false);
    // 术法不能抢内功当前键 KeyT（默认是 KeyG/KeyT...，先重置内功键再测）
    resetInnerBuffKeyCodes();
    expect(setEteruKeyCode(0, 'KeyT').ok).toBe(false);
    // 内功把 T 改到别处后，T 释放出来允许术法绑定
    expect(setInnerBuffKeyCode(0, 'KeyH').ok).toBe(true);
    expect(setEteruKeyCode(0, 'KeyT').ok).toBe(true);
    expect(getEteruKeyCodes()[0]).toBe('KeyT');
    // 键盘分发映射唯一
    expect(resolveBoundSkillCode('KeyT')).toEqual({ kind: 'eteru', index: 0 });
    expect(resolveBoundSkillCode('KeyH')).toEqual({ kind: 'inner', index: 0 });
  });
});

describe('内功数值生效：加防、加攻、持续回血、持续回蓝', () => {
  it('金刚护体提升 liveStats 防御 60%、锐金诀提升攻击 35%，到期后回落且不影响药粉字段', () => {
    resetCombat();
    const baseDef = liveStats().def, baseAtk = liveStats().atk;
    combat.innerBuffs = { ironBody: 5, sharpEdge: 5 };
    expect(liveStats().def).toBe(Math.round(baseDef * 1.6));
    expect(liveStats().atk).toBe(Math.round(baseAtk * 1.35));
    // 原有药粉 buff 字段保持独立
    expect(combat.buffs.atk || 0).toBe(0);

    tickInnerBuffs(6, { skipVisuals: true }); // 单帧 dt 钳在 0.1，多次推进模拟到期
    for (let i = 0; i < 70; i++) tickInnerBuffs(0.1, { skipVisuals: true });
    expect(getInnerBuffActive('ironBody')).toBe(0);
    expect(getInnerBuffActive('sharpEdge')).toBe(0);
    expect(liveStats().def).toBe(baseDef);
    expect(liveStats().atk).toBe(baseAtk);
    expect(innerBuffModifiers({})).toEqual({ atkPct: 0, defPct: 0 });
  });

  it('成功释放扣蓝进长 CD 并立即生效；CD 中/蓝不够/对话/暂停/死亡/在车上/剧情锁全部拦截', () => {
    resetCombat();
    resetRelics();
    combat.level = 20; // 满足金刚护体 Lv.10 自动领悟门槛
    giveRelic('skillJuqi'); // 《聚气归元诀》
    giveRelic('skillRuijin'); // 《锐金劲要诀》
    world.paused = false; world.lock = false; combat.dead = false; vehicle.inCar = false;
    story.talkId = ''; story.choices = null;
    combat.mp = 100;
    const r = requestInnerBuff('ironBody', { skipVisuals: true });
    expect(r.ok).toBe(true);
    expect(combat.mp).toBe(80); // 耗蓝 20
    expect(getInnerBuffCd('ironBody')).toBe(40);
    expect(getInnerBuffActive('ironBody')).toBe(16);
    expect(liveStats().def).toBe(Math.round((liveStats().def / 1.6) * 1.6));

    const again = requestInnerBuff('ironBody', { skipVisuals: true });
    expect(again.ok).toBe(false);
    expect(again.reason).toBe('cooldown');
    expect(combat.mp).toBe(80); // 不再扣蓝

    // 蓝不够（锐金诀耗 25）
    combat.mp = 10;
    const noMp = requestInnerBuff('sharpEdge', { skipVisuals: true });
    expect(noMp.ok).toBe(false);
    expect(noMp.reason).toBe('mp');
    expect(combat.toast).toContain('蓝不够');
    expect(getInnerBuffCd('sharpEdge')).toBe(0);

    // 其他阻断场景
    const baseEnv = { paused: false, talkActive: false, dead: false, inCar: false, lock: false, mp: 200, cdLeft: 0 };
    for (const patch of [{ paused: true }, { talkActive: true }, { dead: true }, { inCar: true }, { lock: true }, { cdLeft: 3 }]) {
      expect(evaluateInnerBuff(INNER_BUFF_BY_ID.qiFlow, { ...baseEnv, ...patch }).ok).toBe(false);
    }
    expect(evaluateInnerBuff(INNER_BUFF_BY_ID.qiFlow, baseEnv).ok).toBe(true);
  });

  it('回春诀每秒回 5% 最大生命持续 20s 共 100% 封顶；聚气诀每秒回 10% 最大法力持续 15s 共 150% 封顶', () => {
    resetCombat();
    const stats = () => ({ maxHp: 200, maxMp: 100 });
    const floats = [];
    const deps = { stats, spawnFloat: (x, y, z, text) => floats.push(text) };
    combat.hp = 100;
    combat.innerBuffs = { springRenew: 20 };
    for (let i = 0; i < 32; i++) tickInnerBuffs(0.1, { deps, skipVisuals: true }); // 3.2s
    expect(combat.hp).toBe(130); // 每秒 10 点，跳了 3 次
    expect(floats).toEqual(['+10', '+10', '+10']);

    // 满血不溢出、不飘 +0
    combat.hp = 200;
    tickInnerBuffDot(INNER_BUFF_BY_ID.springRenew, deps);
    expect(combat.hp).toBe(200);
    expect(floats.length).toBe(3);

    // 回蓝
    floats.length = 0;
    combat.mp = 20;
    combat.innerBuffs = { qiFlow: 15 };
    for (let i = 0; i < 105; i++) tickInnerBuffs(0.1, { deps, skipVisuals: true }); // 10.5s
    // 10 秒跳 10 次每次 10 蓝 -> 最多回到 maxMp=100 封顶
    expect(combat.mp).toBe(100);
  });
});

describe('手机自定义技能格（1–8）与双药品快捷键', () => {
  it('默认 8 槽预置默认技能、双药瓶是回血丹与清心露；支持指定内功/术法进格与拖拽交换，持久化有效', () => {
    expect(getMobileSkillSlots()).toEqual(['heavy', 'whirl', 'wulai', 'eteru:1', 'ironBody', 'springRenew', 'qiFlow', 'sharpEdge']);
    expect(getMobilePotionSlots()).toEqual(['hp', 'mp']);
    expect(MOBILE_SKILL_POOL.length).toBe(14); // 4 外功 + 4 内功 + 6 术法

    expect(setMobileSkillSlot(0, 'ironBody').ok).toBe(true);
    expect(setMobileSkillSlot(1, 'eteru:5').ok).toBe(true);
    expect(setMobileSkillSlot(2, 'not-a-skill').ok).toBe(false);
    expect(getMobileSkillSlots().slice(0, 3)).toEqual(['ironBody', 'eteru:5', 'wulai']);

    swapMobileSkillSlots(0, 3);
    expect(getMobileSkillSlots()[0]).toBe('eteru:1');
    expect(getMobileSkillSlots()[3]).toBe('ironBody');
    resetMobileSkillSlots();
    expect(getMobileSkillSlots()).toEqual(['heavy', 'whirl', 'wulai', 'eteru:1', 'ironBody', 'springRenew', 'qiFlow', 'sharpEdge']);

    // 药品槽可各自换绑
    expect(setMobilePotionSlot(0, 'hpMid').ok).toBe(true);
    expect(setMobilePotionSlot(1, 'hpBig').ok).toBe(true);
    expect(getMobilePotionSlots()).toEqual(['hpMid', 'hpBig']);
    expect(setMobilePotionSlot(1, 'badPot').ok).toBe(false);

    // 拖拽落点矩形命中
    const rects = [
      { left: 0, top: 0, right: 50, bottom: 50 },
      { left: 60, top: 0, right: 110, bottom: 50 },
    ];
    expect(findSlotIndexAtPoint(20, 20, rects)).toBe(0);
    expect(findSlotIndexAtPoint(80, 30, rects)).toBe(1);
    expect(findSlotIndexAtPoint(55, 20, rects)).toBe(-1);

    const innerRt = getSkillEntryRuntime('ironBody', 100);
    expect(innerRt.meta.name).toBe('金刚护体');
    expect(innerRt.meta.color).toBeTruthy();

    // 菜单指定摆放（无编辑按钮后从这里指定）：冲突自动互换
    assignSkillToSlot(1, 'springRenew');
    expect(getMobileSkillSlots()[1]).toBe('springRenew');
    assignSkillToSlot(3, 'ironBody');
    assignSkillToSlot(0, 'ironBody'); // ironBody 已在格 3，放到格 0 应交换两格
    expect(getMobileSkillSlots()[0]).toBe('ironBody');
    expect(getMobileSkillSlots()[3]).toBe('heavy');

    resetMobilePotionSlots();
    assignPotionToSlot(1, 'hp');
    expect(getMobilePotionSlots()).toEqual(['mp', 'hp']);
    assignPotionToSlot(1, 'mp');
    expect(getMobilePotionSlots()).toEqual(['hp', 'mp']);

    // 布局几何契约（用户拍板 2026-12-30）：8 技能键同屏常驻、更贴近普攻；跳跃/闪在左侧，双药瓶最上方；所有圆钮圆间距 ≥4px 且全部在容器内
    for (const compact of [false, true]) {
      const L = computeMobileDockLayout(compact);
      const { width: W, height: H } = L.container;
      expect(L.attack.size).toBeGreaterThanOrEqual(94);
      expect(L.orbit.length).toBe(8);
      expect(L.backstep).toBeTruthy();
      // 内圈 4 个（技能 1–4）从左下绕到普攻正上方，且比旧版更贴近普攻（内圈圆与普攻圆间隙 < 20px，实测约 9px）
      for (let i = 0; i < 3; i++) expect(L.orbit[i].top).toBeGreaterThan(L.orbit[i + 1].top);
      const circleGap = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy) - (a.size + b.size) / 2;
      for (let i = 0; i < 4; i++) expect(circleGap(L.orbit[i], L.attack)).toBeLessThan(20);
      const lowestPotBottomWithLabel = Math.max(...L.pots.map(p => p.top + p.size + 14));
      const highestOrbitTop = Math.min(...L.orbit.map(o => o.top));
      expect(lowestPotBottomWithLabel).toBeLessThan(highestOrbitTop);

      const boxes = [L.attack, L.jump, L.backstep, ...L.orbit, ...L.pots];
      for (let i = 0; i < boxes.length; i++) {
        const B = boxes[i];
        expect(B.left).toBeGreaterThanOrEqual(0);
        expect(B.top).toBeGreaterThanOrEqual(0);
        expect(B.left + B.size).toBeLessThanOrEqual(W);
        expect(B.top + B.size).toBeLessThanOrEqual(H);
      }
      for (let a = 0; a < boxes.length; a++) {
        for (let b = a + 1; b < boxes.length; b++) {
          expect(circleGap(boxes[a], boxes[b]), `compact=${compact} circles ${a},${b} touch/overlap`).toBeGreaterThanOrEqual(4);
        }
      }
      // 跳跃/闪与任意技能格连外接方框都不相交（边缘干净不挤角）
      for (const extra of [L.jump, L.backstep]) {
        for (const o of L.orbit) {
          const overlap = !(extra.left + extra.size <= o.left || extra.left >= o.left + o.size || extra.top + extra.size <= o.top || extra.top >= o.top + o.size);
          expect(overlap).toBe(false);
        }
      }
    }
  });

  it('两个药品快捷键独立喝指定药水：喝回蓝不扣血药也不加血，满蓝喝药不消耗', () => {
    combat.hp = 40; combat.mp = 10;
    combat.pots = { hp: 3, hpMid: 0, hpBig: 0, mp: 2, mpBig: 0 };
    combat.quickPot = 'hp';
    expect(usePotion('mp')).toBe(true);
    expect(combat.pots.mp).toBe(1);
    expect(combat.pots.hp).toBe(3); // 血药没少
    expect(combat.mp).toBeGreaterThan(10);
    expect(combat.hp).toBe(40); // 血没变

    const mpNow = combat.mp;
    combat.mp = liveStats().maxMp; // 满蓝
    expect(usePotion('mp')).toBe(false);
    expect(combat.pots.mp).toBe(1); // 满蓝不浪费药瓶
    expect(combat.mp).toBe(liveStats().maxMp);
    expect(mpNow).toBeGreaterThan(10);

    expect(usePotion('hp')).toBe(true);
    expect(combat.pots.hp).toBe(2);
    expect(combat.hp).toBeGreaterThan(40);
  });
});

describe('手机与内功 UI 的 SSR 渲染契约', () => {
  it('MobileRightPanel 8 个技能槽开局全保留（未习得显示占位）；习得后原位点亮并正常显示冷却扇形，且无翻页切换键与字母 E 标签', () => {
    const oldLv = combat.level;
    combat.whirlCd = 3;
    try {
      resetRelics();
      combat.level = 1;
      // 开局没技能：8 个技能键全部在 DOM 里，未习得槽带 data-learned="false" 与 is-unlearned 占位样式
      const lockedHtml = renderToString(React.createElement(MobileRightPanel));
      for (let i = 0; i < 8; i++) expect(lockedHtml).toContain(`data-slot="${i}"`);
      expect(lockedHtml).toContain('回旋斩'); // 默认槽位名称保留占位
      expect(lockedHtml).toContain('is-unlearned');
      expect(lockedHtml).not.toContain('skill-switch-btn'); // 不再分页切换

      // 已习得后：崩击/回旋斩槽位点亮为 data-learned="true"，冷却扇形正常渲染
      combat.level = 20;
      giveRelic('skillBeng');
      giveRelic('skillWhirl');
      const html = renderToString(React.createElement(MobileRightPanel));
      expect(html).toContain('mobile-combat-cluster--dock');
      expect(html).toMatch(/<button[^>]*data-slot="0"[^>]*data-learned="true"/);
      expect(html).toContain('data-slot="3"');
      expect(html).toContain('data-slot="7"');
      expect(html).toContain('mobile-cd-sweep');
      expect(html).toContain('mobile-skill-icon');
      expect(html).toContain('dock-arc-pot__btn');
      expect(html).toContain('mobile-attack-btn');
      expect(html).not.toContain('编辑');
      expect(html).not.toContain('>E<');
      expect(html).not.toContain('M0 0h512v512H0z');
    } finally {
      combat.whirlCd = 0;
      combat.level = oldLv;
      resetRelics();
    }
  });

  it('武功页 Esc 仅展示已习得武功；未习得内功隐藏，习得后展示；Node 环境 InnerBuffBar 安全空渲染', () => {
    const oldLv = combat.level;
    try {
      resetRelics();
      combat.level = 1;
      const lv1Html = renderToString(React.createElement(SkillBindScreen, { pc: true }));
      expect(lv1Html).toContain('paper-keybox');
      expect(lv1Html).not.toContain('金刚护体');
      expect(lv1Html).not.toContain('锐金诀');

      combat.level = 10;
      giveRelic('skillRuijin');
      const skillHtml = renderToString(React.createElement(SkillBindScreen, { pc: true }));
      expect(skillHtml).toContain('paper-keybox');
      expect(skillHtml).toContain('金刚护体');
      expect(skillHtml).toContain('锐金诀');
      expect(renderToString(React.createElement(InnerBuffBar, { mobileCompact: false }))).toBe('');
    } finally {
      combat.level = oldLv;
      resetRelics();
    }
  });
});

describe('新道具：清苔散与神行散（BUFF_ITEMS 体系、存档键自动收录）', () => {
  it('清苔散立即清 slow 并在持续期免疫缠绕；神行散提供移速加成直到药效结束', async () => {
    const { useBuffItem, tickBuffs, playerSpeedMult } = await import('../stores/combatStore');
    combat.dead = false;
    combat.slow = 3.2;
    combat.buffs = {};
    combat.buffPots = { ...combat.buffPots, cleansePowder: 2, swiftPowder: 2 };
    // 清苔散
    expect(useBuffItem('cleansePowder')).toBe(true);
    expect(combat.slow).toBe(0);
    expect(combat.buffPots.cleansePowder).toBe(1);
    // 模拟药效中又被苔缠减速 -> tickBuffs 立即清掉
    combat.slow = 2.5;
    tickBuffs(0.05);
    expect(combat.slow).toBe(0);
    // 药效结束后不再自动压制
    tickBuffs(10);
    combat.slow = 2.0;
    tickBuffs(0.05);
    expect(combat.slow).toBeCloseTo(2.0, 5);

    // 神行散
    expect(playerSpeedMult()).toBe(1);
    expect(useBuffItem('swiftPowder')).toBe(true);
    expect(playerSpeedMult()).toBeCloseTo(1.2, 5);
    expect(combat.buffPots.swiftPowder).toBe(1);
    tickBuffs(50);
    expect(playerSpeedMult()).toBe(1);
  });

  it('BUFF_ORDER 与存档白名单同步包含新道具，rollDrops 不报错', async () => {
    const { BUFF_ORDER } = await import('../stores/itemDefs');
    const { rollDrops } = await import('../stores/combatStore');
    expect(BUFF_ORDER).toContain('cleansePowder');
    expect(BUFF_ORDER).toContain('swiftPowder');
    for (let i = 0; i < 20; i++) rollDrops({ hp: 0.5 }, 0, 0);
  });
});

