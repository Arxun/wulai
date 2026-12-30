import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { giveRelic, takeRelic } from '../story/relics';
import { resetSkillLearnToast } from '../ui/skillLearnToastStore';
import { renderToString } from 'react-dom/server';
import React from 'react';
import {
  bindExtraKey,
  formatKeyLabel,
  getExtraKeys,
  isExtraActionKey,
  normalizeKeyCode,
  resetExtraKeys,
  unbindExtraKey,
} from '../skills/keybinds';
import { moveAxis } from '../../../lib/hooks/useKeyboard';
import { analogMove, clearAnalogMove, setAnalogMove } from '../mobile/mobileInputStore';
import {
  ARMORS,
  combat,
  equipArmor,
  equipWeapon,
  grantArmor,
  grantBuffItem,
  liveStats,
  previewGearStats,
  resetCombat,
  useBuffItem,
} from '../stores/combatStore';
import * as THREE from 'three';
import MobileMovePad from '../mobile/MobileMovePad';
import MobileRightPanel from '../mobile/MobileRightPanel';
import { toggleSu7Entry, vehicle } from '../vehicles/runtime';
import { hasSu7, setSu7Owned } from '../story/ride';
import { loadMap } from '../maps/registry';
import GearBagScreen from '../ui/GearBagScreen';
import SkillBindScreen from '../ui/SkillBindScreen';
import SaveBookScreen from '../ui/SaveBookScreen';

describe('技能键位绑定（额外键+常驻默认键）', () => {
  beforeEach(() => {
    resetExtraKeys();
  });
  afterEach(() => {
    resetExtraKeys();
  });

  it('默认鼠标左键普攻、右键崩击；常驻 J/K/E/R/Q 永不失效', () => {
    expect(normalizeKeyCode('MouseLeft')).toBe('KeyJ');
    expect(normalizeKeyCode('MouseRight')).toBe('KeyK');
    expect(normalizeKeyCode('KeyJ')).toBe('KeyJ');
    expect(normalizeKeyCode('KeyK')).toBe('KeyK');
    expect(normalizeKeyCode('KeyE')).toBe('KeyE');
    expect(normalizeKeyCode('KeyR')).toBe('KeyR');
    expect(normalizeKeyCode('KeyQ')).toBe('KeyQ');
  });

  it('自定义额外键映射到技能常驻码，解绑后不再触发；保留键与默认键拒绝绑定', () => {
    expect(bindExtraKey('attack', 'KeyU')).toEqual({ ok: true, movedFrom: '' });
    expect(normalizeKeyCode('KeyU')).toBe('KeyJ');
    expect(isExtraActionKey('KeyU')).toBe(true);
    expect(unbindExtraKey('attack', 'KeyU')).toBe(true);
    expect(normalizeKeyCode('KeyU')).toBe('KeyU');

    expect(bindExtraKey('attack', 'KeyW').ok).toBe(false);
    expect(bindExtraKey('attack', 'Space').ok).toBe(false);
    expect(bindExtraKey('attack', 'KeyK').ok).toBe(false); // 崩击常驻键不能抢走
    expect(bindExtraKey('potion', 'KeyE').ok).toBe(false); // 回旋斩常驻键不能抢走
  });

  it('同一个额外键被分给新技能时从旧技能移走', () => {
    bindExtraKey('attack', 'KeyU');
    const res = bindExtraKey('whirl', 'KeyU');
    expect(res.ok).toBe(true);
    expect(res.movedFrom).toBe('普攻');
    expect(normalizeKeyCode('KeyU')).toBe('KeyE');
    expect(getExtraKeys().attack).not.toContain('KeyU');
    expect(formatKeyLabel('MouseLeft')).toBe('鼠标左键');
  });
});

describe('换装属性预览（与实际 liveStats 完全一致）', () => {
  beforeEach(() => {
    resetCombat();
  });
  afterEach(() => {
    resetCombat();
  });

  it('武器/衣甲/配饰预览对比与实际穿上后的属性一致（含增益药乘算状态）', () => {
    grantBuffItem('defOintment', 1);
    expect(useBuffItem('defOintment')).toBe(true); // 防御乘算期间预览也要准

    const pvArmor = previewGearStats('armor', 'bloodVest');
    expect(pvArmor.deltas.def).toBeGreaterThan(0);
    expect(pvArmor.deltas.maxHp).toBe(ARMORS.bloodVest.maxHp - ARMORS.cloth.maxHp);
    // 先给玩家这件甲再试，或者直接内部验证：
    grantArmor('bloodVest');
    expect(equipArmor('bloodVest')).toBe(true);
    expect(liveStats().def).toBe(pvArmor.after.def);
    expect(liveStats().maxHp).toBe(pvArmor.after.maxHp);
    expect(liveStats().atk).toBe(pvArmor.after.atk);

    const pvWeapon = previewGearStats('weapon', 'iron');
    combat.owned.iron = true;
    equipWeapon('iron');
    expect(liveStats().atk).toBe(pvWeapon.after.atk);
    expect(liveStats().maxHp).toBe(pvWeapon.after.maxHp);
  });
});

describe('移动端模拟摇杆输入与 UI 组件', () => {
  afterEach(() => {
    clearAnalogMove();
  });

  it('模拟摇杆给 360° 方向向量，键盘按住时键盘优先', () => {
    setAnalogMove(1, 1); // 右前方（屏幕右下拖 = 右+后，所以这里用正 y 表示前）
    let m = moveAxis(new Set());
    expect(m.x).toBeCloseTo(Math.SQRT1_2, 5);
    expect(m.y).toBeCloseTo(Math.SQRT1_2, 5);
    expect(analogMove.active).toBe(true);

    // 键盘按住 W 时优先键盘：
    m = moveAxis(new Set(['KeyW']));
    expect(m).toEqual({ x: 0, y: 1, drift: false });

    clearAnalogMove();
    expect(moveAxis(new Set())).toEqual({ x: 0, y: 0, drift: false });
  });

  it('摇杆零死区内不触发移动', () => {
    setAnalogMove(0.02, 0.03);
    expect(analogMove.active).toBe(false);
  });

  it('移动端组件正常渲染：8 技能槽常驻未习得显示占位，习得后原位点亮且冷却扇形工作，不再用字母 E 当技能名', () => {
    const moveHtml = renderToString(React.createElement(MobileMovePad));
    expect(moveHtml).toContain('mobile-joy');
    combat.whirlCd = 3;
    const hadWhirl = Boolean(takeRelic('skillWhirl'));
    try {
      // 用户拍板 2026-12-30：8 技能键保留；未习得回旋斩在默认槽（index 1）显示占位
      const lockedHtml = renderToString(React.createElement(MobileRightPanel));
      expect(lockedHtml).toContain('data-slot="1"');
      expect(lockedHtml).toMatch(/<button[^>]*data-slot="1"[^>]*data-learned="false"/);
      // 赋予秘籍习得后：回旋斩在原槽点亮并带冷却扇形
      giveRelic('skillWhirl');
      const rightHtml = renderToString(React.createElement(MobileRightPanel));
      expect(rightHtml).toMatch(/<button[^>]*data-slot="1"[^>]*data-learned="true"/);
      expect(rightHtml).toContain('mobile-cd-sweep');
      expect(rightHtml).toContain('mobile-skill-icon');
      expect(rightHtml).not.toContain('>E<');
      expect(rightHtml).not.toContain('M0 0h512v512H0z');
    } finally {
      takeRelic('skillWhirl');
      if (hadWhirl) giveRelic('skillWhirl');
      combat.whirlCd = 0;
      resetSkillLearnToast();
    }
  });

  it('系统菜单背包/技能/存档子页 SSR 冒烟渲染通过', () => {
    const bagHtml = renderToString(React.createElement(GearBagScreen));
    expect(bagHtml).toContain('paper-doll-stage');
    expect(bagHtml).toContain('木质登山杖');
    const skillHtml = renderToString(React.createElement(SkillBindScreen, { pc: true }));
    expect(skillHtml).toContain('paper-keybox');
    expect(skillHtml).toContain('鼠标左键');
    const saveHtml = renderToString(React.createElement(SaveBookScreen, { onClose: () => {} }));
    expect(saveHtml).toContain('paper-save__grid');
  });

  it('未拥有 SU7 时即使路过停车位坐标也不弹「上车」且不能上幽灵车；拥有且靠近才出现', async () => {
    const old = { near: vehicle.near, inCar: vehicle.inCar, carX: vehicle.carX, carZ: vehicle.carZ, su7: hasSu7() };
    const ps = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), knock: new THREE.Vector3(), yaw: 0 };
    try {
      await loadMap('huangshan');
      setSu7Owned(false);
      vehicle.inCar = false;
      vehicle.carX = 20;
      vehicle.carZ = 20;
      vehicle.near = true; // 模拟走到车坐标，距离检测为 true
      expect(toggleSu7Entry(20.2, 20.2, ps)).toBe(false);
      expect(vehicle.inCar).toBe(false);
      expect(renderToString(React.createElement(MobileRightPanel))).not.toContain('mobile-enter-btn');

      // 拥有车且靠近：按钮出现，且能正常上下车：
      setSu7Owned(true);
      expect(toggleSu7Entry(20.2, 20.2, ps)).toBe(true);
      expect(vehicle.inCar).toBe(true);
      expect(toggleSu7Entry(0.2, 0.2, ps)).toBe(true); // 在车上再按一次是下车（不受距离限制）
      expect(vehicle.inCar).toBe(false);
    } finally {
      setSu7Owned(old.su7);
      vehicle.inCar = old.inCar;
      vehicle.near = old.near;
      vehicle.carX = old.carX;
      vehicle.carZ = old.carZ;
    }
  });
});
