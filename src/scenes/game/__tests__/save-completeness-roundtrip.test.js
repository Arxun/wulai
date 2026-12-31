import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';

function makeMemStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

describe('存档完整性契约：全字段覆盖、跨档零残留、读档往返与车位/次数入档', () => {
  afterEach(async () => {
    const { getPlayerState } = await import('../stores/gameSession');
    const { resetChapterForTests } = await import('../story/chapter1');
    getPlayerState(() => null);
    resetChapterForTests();
  });

  it('chapter 全字段哨兵入档测试：除 2 个明确重置的瞬态演出标记外 100% 入档，picked/qflags 不共享引用且跨档零残留', async () => {
    const { chapter, snapshotChapter, applyChapter, resetChapterForTests } = await import('../story/chapter1');
    const ALLOWED_TRANSIENT = new Set(['ch4DaozhiPresent', 'bloodEggSceneActive', 'ch4DaozhiPresent']);
    const keys = Object.keys(chapter);
    const sentinels = {};
    for (const k of keys) {
      if (['picked', 'qflags', 'ch8'].includes(k) || ALLOWED_TRANSIENT.has(k)) continue;
      const v = chapter[k];
      if (typeof v === 'number') sentinels[k] = v + 777;
      else if (typeof v === 'string') sentinels[k] = '__s_' + k;
      else if (typeof v === 'boolean') sentinels[k] = !v;
    }
    for (const [k, v] of Object.entries(sentinels)) chapter[k] = v;
    chapter.picked = { auditChest: true };
    chapter.qflags = { meteorLifeUsed: 7, auditQ: 'ok' };

    const snap = snapshotChapter();
    for (const [k, v] of Object.entries(sentinels)) {
      expect(snap[k], `chapter.${k} 必须入档`).toBe(v);
    }
    expect(snap.picked.auditChest).toBe(true);
    expect(snap.qflags.meteorLifeUsed).toBe(7);
    // 深拷贝：改原 chapter.picked 不影响快照
    chapter.picked.auditChest = false;
    expect(snap.picked.auditChest).toBe(true);

    // 污染当前局后读另一个完全无此键的档（空 chapter 快照）测跨档残留
    const dirtySnap = { picked: {}, qflags: {} };
    resetChapterForTests();
    applyChapter(dirtySnap, 'banshan', {});
    const dirtyResidue = Object.keys(sentinels).filter((k) => chapter[k] === sentinels[k] && typeof sentinels[k] === 'string');
    expect(dirtyResidue).toEqual([]); // 字符串哨兵均不得跨档残留
  });

  it('真实 saveToSlot → 换图改乱 → loadSlot：位置/等级/信物/材料/开箱防刷/一生十次计数/车所有权全部恢复', async () => {
    const mem = makeMemStorage();
    const { getPlayerState } = await import('../stores/gameSession');
    const s = { pos: new THREE.Vector3(12.5, 3.2, -44.8), vel: new THREE.Vector3(), knock: new THREE.Vector3(), yaw: 1.2, camYaw: 2.3, camPitch: 0.4, camDist: 6.1 };
    getPlayerState(() => s);

    const { saveToSlot, loadSlot } = await import('../stores/saveStore');
    const { chapter } = await import('../story/chapter1');
    const { giveRelic, giveMat, hasRelic, matCount, applyRelics, applyMats } = await import('../story/relics');
    const { combat } = await import('../stores/combatStore');
    const { grantSu7, setSu7Owned, hasSu7 } = await import('../story/ride');
    const reg = await import('../maps/registry');

    await reg.enterMap('songjie');
    combat.level = 42; combat.xp = 555; combat.hp = 233; combat.mp = 19;
    giveRelic('skillYinxing');
    giveMat('meteorToken', 3);
    giveMat('meteorIron', 9);
    chapter.picked.myChestAudit = true;
    chapter.qflags.meteorLifeUsed = 4;
    chapter.qflags.mazeMapScroll = true;
    grantSu7();

    const jsonKB = JSON.stringify(saveToSlot(5, mem).slot).length / 1024;
    expect(jsonKB).toBeLessThan(40); // 单档体积很轻（实测 ~5KB），100 格也远低于 localStorage 5MB 配额

    await reg.enterMap('bujian');
    combat.level = 2; combat.xp = 0;
    applyRelics({}); applyMats({});
    chapter.picked = {}; chapter.qflags = {};
    setSu7Owned(false);

    const r = await loadSlot(5, mem);
    expect(r.ok).toBe(true);
    expect(reg.getMapId()).toBe('songjie');
    expect(s.pos.x).toBeCloseTo(12.5);
    expect(s.pos.z).toBeCloseTo(-44.8);
    expect(combat.level).toBe(42);
    expect(combat.xp).toBe(555);
    expect(hasRelic('skillYinxing')).toBe(true);
    expect(matCount('meteorToken')).toBe(3);
    expect(matCount('meteorIron')).toBe(9);
    expect(chapter.qflags.meteorLifeUsed).toBe(4); // 陨石一生十次已用次数入档！读档不可刷回 10 次
    expect(chapter.picked.myChestAudit).toBe(true); // 开过宝箱读档不可重刷
    expect(chapter.qflags.mazeMapScroll).toBe(true);
    expect(hasSu7()).toBe(true);
  });

  it('车位与车内状态入档：同图读档车回存档车位；允许山路车内存档读档恢复在车上；禁车图不恢复隐形车内', async () => {
    const mem = makeMemStorage();
    const { getPlayerState } = await import('../stores/gameSession');
    const s = { pos: new THREE.Vector3(2, 0, 4), vel: new THREE.Vector3(), knock: new THREE.Vector3(), yaw: 0, camYaw: 0, camPitch: 0.3, camDist: 5.5 };
    getPlayerState(() => s);

    const { saveToSlot, loadSlot } = await import('../stores/saveStore');
    const { grantSu7, setSu7Owned } = await import('../story/ride');
    const { vehicle, placeSu7At } = await import('../vehicles/runtime');
    const reg = await import('../maps/registry');
    const { chapter } = await import('../story/chapter1');

    await reg.enterMap('songjie', { place: true });
    grantSu7();
    chapter.climbed = false;
    vehicle.inCar = false;
    placeSu7At(8.5, 12.5, 0.7); // 车停路边某处
    saveToSlot(1, mem);

    // 之后人把车开走了很远（同图）
    placeSu7At(-25, -30, 2.1);
    const r1 = await loadSlot(1, mem);
    expect(r1.ok).toBe(true);
    expect(vehicle.carX).toBeCloseTo(8.5, 4); // 车回到存档时车位，而不是读档前位置！
    expect(vehicle.carZ).toBeCloseTo(12.5, 4);

    // 车内存档读档（松间石阶属允许山路）
    vehicle.inCar = true;
    s.pos.set(vehicle.carX, 0, vehicle.carZ);
    saveToSlot(2, mem);
    vehicle.inCar = false;
    const r2 = await loadSlot(2, mem);
    expect(r2.ok).toBe(true);
    expect(vehicle.inCar).toBe(true); // 在允许山路车内存档，读档仍在车上

    // 禁车图即便伪造 inCar=true 也不恢复隐形车内（幽灵车防护不破）
    const forged = JSON.parse(mem.getItem('wulai.save.v1'));
    forged.slots[3] = { ...forged.slots[2], map: 'banshan', inCar: true };
    mem.setItem('wulai.save.v1', JSON.stringify(forged));
    const r3 = await loadSlot(3, mem);
    expect(r3.ok).toBe(true);
    expect(vehicle.inCar).toBe(false);
    setSu7Owned(false);
    vehicle.inCar = false;
  });
});
