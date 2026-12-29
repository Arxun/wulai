import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createRigActor, tickRigActor } from '../monsters/monsterRig';
import { cameraSegmentSafeT, segmentObbEntryT } from '../hero/cameraBlockers';
import {
  getEteruKeyCodes, setEteruKeyCode, resetEteruKeyCodes,
  getInnerBuffKeyCodes, resetInnerBuffKeyCodes,
  getExtraKeys, resetExtraKeys,
} from '../skills/keybinds';
import {
  getMobileSkillSlots, setMobileSkillSlot, resetMobileSkillSlots,
  getMobilePotionSlots, resetMobilePotionSlots,
} from '../mobile/mobileSkillSlots';

function makeCountingStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  const calls = { get: 0, set: 0 };
  return {
    calls,
    getItem: (k) => { calls.get++; return map.has(k) ? map.get(k) : null; },
    setItem: (k, v) => { calls.set++; map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

afterEach(() => {
  delete globalThis.localStorage;
  resetExtraKeys();
  resetEteruKeyCodes();
  resetInnerBuffKeyCodes();
  resetMobileSkillSlots();
  resetMobilePotionSlots();
});

describe('性能批次 ②：骨骼怪材质状态机与相机防穿墙标量化等价性', () => {
  function makeTestActor() {
    const scene = new THREE.Group();
    const m1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#a04030' }));
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#3050a0', transparent: true }));
    scene.add(m1, m2);
    return createRigActor({ scene, animations: [] });
  }

  it('骨骼怪存活材质缓存命中不丢帧；死亡淡出与复活恢复 baseColor/transparent/opacity/depthWrite', () => {
    const actor = makeTestActor();
    expect(actor.matList.length).toBe(2);
    const liveColor0 = actor.matList[0].mat.color.clone();

    // 连续两帧存活：第二帧 lastMatKey 不变，材质保持常亮参数
    tickRigActor(actor, { dead: false, swing: 0, moving: false }, 0.016);
    expect(actor.lastMatKey).toBe(-1);
    tickRigActor(actor, { dead: false, swing: 0, moving: true }, 0.016);
    for (const e of actor.matList) expect(e.mat.opacity).toBe(1);

    // 死亡淡出中途 fade=0.45/3=0.15 -> max(0.15, 0.15)=0.15；fade=1.5 -> 0.5
    tickRigActor(actor, { dead: true, fade: 1.5 }, 0.016);
    for (const e of actor.matList) {
      expect(e.mat.transparent).toBe(true);
      expect(e.mat.opacity).toBeCloseTo(0.5, 6);
      expect(e.mat.depthWrite).toBe(false);
    }

    // 恢复存活：精确还原原 baseColor、baseTransparent、baseDepthWrite、opacity=1
    tickRigActor(actor, { dead: false, swing: 0, moving: false }, 0.016);
    expect(actor.matList[0].mat.color.r).toBeCloseTo(liveColor0.r, 6);
    expect(actor.matList[0].mat.transparent).toBe(false);
    expect(actor.matList[1].mat.transparent).toBe(true);
    for (const e of actor.matList) {
      expect(e.mat.opacity).toBe(1);
      expect(e.mat.depthWrite).toBe(true);
    }
  });

  it('相机防穿墙保留自定义 pad 参数，并与标量化前的数值预期一致', () => {
    const box = { x: 0, z: 0, y0: 0, y1: 4, hw: 2, hd: 2, yaw: 0 };
    // 前表面在 z=-2，从 z=-10 走到 z=0 的进入参数 t = 8/10 = 0.8；走到 z=10 时 t = 8/20 = 0.4
    expect(segmentObbEntryT(0, 1.5, -10, 0, 1.5, 0, box)).toBeCloseTo(0.8, 6);
    expect(segmentObbEntryT(0, 1.5, -10, 0, 1.5, 10, box)).toBeCloseTo(0.4, 6);
    const origin = { x: 0, y: 1.5, z: -10 };
    const target = { x: 0, y: 1.5, z: 5 };
    const safeDef = cameraSegmentSafeT(origin, target, [box]);
    const safePad2 = cameraSegmentSafeT(origin, target, [box], { pad: 2 });
    // safeT 对应离墙更远（pad 越大相机停得越靠前）
    expect(safePad2).toBeLessThan(safeDef);
    expect(cameraSegmentSafeT(origin, target, [])).toBe(1);
  });
});

describe('性能批次 ③：键位/移动槽位内存缓存优先的正确性与隔离', () => {
  it('缓存命中后不再调用 localStorage.getItem；调用方篡改返回数组不污染缓存；切换存储对象立即回源', () => {
    const st1 = makeCountingStorage();
    globalThis.localStorage = st1;
    // 先让 5 组缓存各自在新存储对象上回源预热一次，再记录零 IO 基线
    getEteruKeyCodes(); getInnerBuffKeyCodes(); getExtraKeys(); getMobileSkillSlots(); getMobilePotionSlots();
    const g0 = st1.calls.get;

    // 连续读 20 次：零 getItem
    for (let i = 0; i < 20; i++) {
      expect(getEteruKeyCodes()[0]).toBe('Digit1');
      expect(getInnerBuffKeyCodes()[0]).toBe('KeyT');
      expect(getExtraKeys().attack).toContain('MouseLeft');
      expect(getMobileSkillSlots().length).toBe(8);
      expect(getMobilePotionSlots()).toEqual(['hp', 'mp']);
    }
    expect(st1.calls.get).toBe(g0);

    // 外部篡改 getter 返回的数组不应污染缓存
    const arr = getEteruKeyCodes();
    arr[0] = 'Digit9';
    expect(getEteruKeyCodes()[0]).toBe('Digit1');
    const ex = getExtraKeys();
    ex.attack.length = 0;
    expect(getExtraKeys().attack).toContain('MouseLeft');

    // setter 生效后缓存立即同步
    expect(setEteruKeyCode(0, 'Digit7').ok).toBe(true);
    expect(getEteruKeyCodes()[0]).toBe('Digit7');
    expect(setMobileSkillSlot(0, 'whirl').ok).toBe(true);
    expect(getMobileSkillSlots()[0]).toBe('whirl');

    // 换成全新的 localStorage 对象（如测试 mock / 跨上下文），自动回源读取新存储内容
    const st2 = makeCountingStorage({ 'wulai.eteru-skill-keys.v1': JSON.stringify(['Digit3', 'Digit2', 'Digit4', 'Digit5', 'Digit6', 'Digit8']) });
    globalThis.localStorage = st2;
    expect(getEteruKeyCodes()[0]).toBe('Digit3');
    expect(getMobileSkillSlots()[0]).not.toBe('whirl'); // st2 里没存移动槽位，回默认值而非跨上下文串缓存
    expect(st2.calls.get).toBeGreaterThan(0);
  });
});
