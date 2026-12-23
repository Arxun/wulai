import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';

describe('存档 stores/saveStore', () => {
  const mem = () => {
    const box = new Map();
    return {
      getItem: (k) => (box.has(k) ? box.get(k) : null),
      setItem: (k, v) => box.set(k, String(v)),
    };
  };

  afterEach(async () => {
    const { resetGameSession } = await import('../stores/gameSession');
    const { resetStory } = await import('../story/storyStore');
    resetGameSession();
    resetStory();
  });

  it('保存、覆盖、读取会带回位置、等级、道具、装备和技能', async () => {
    const { getPlayerState } = await import('../stores/gameSession');
    const { saveToSlot, loadSlot, readBook } = await import('../stores/saveStore');
    const { combat } = await import('../stores/combatStore');
    const { vehicle } = await import('../vehicles/runtime');
    const storage = mem();
    const player = getPlayerState(() => ({
      pos: new THREE.Vector3(12, 3, -8),
      vel: new THREE.Vector3(),
      knock: new THREE.Vector3(),
      yaw: 0.4,
      camYaw: 1.2,
      camPitch: 0.3,
      camDist: 6,
    }));
    combat.level = 6;
    combat.xp = 15;
    combat.hp = 40;
    combat.mp = 11;
    combat.weapon = 'iron';
    combat.owned = { wood: true, iron: true };
    combat.pots = { hp: 2, hpMid: 1, hpBig: 0 };
    combat.quickPot = 'hpMid';
    combat.skills = ['attack', 'whirl'];
    vehicle.inCar = false;
    expect(saveToSlot(1, storage).ok).toBe(true);
    expect(readBook(storage).slots[1].level).toBe(6);
    expect(readBook(storage).slots[1].x).toBeCloseTo(12);
    combat.level = 9;
    player.pos.set(20, 2, -3);
    expect(saveToSlot(1, storage).overwrite).toBe(true);
    expect(readBook(storage).slots[1].level).toBe(9);
    combat.level = 1;
    combat.weapon = 'wood';
    combat.skills = ['attack'];
    player.pos.set(0, 0, 0);
    expect((await loadSlot(1, storage)).ok).toBe(true);
    expect(combat.level).toBe(9);
    expect(combat.xp).toBe(15);
    expect(combat.weapon).toBe('iron');
    expect(combat.pots.hpMid).toBe(1);
    expect(combat.quickPot).toBe('hpMid');
    expect(combat.skills).toEqual(['attack', 'whirl']);
    expect(player.pos.x).toBeCloseTo(20);
    expect(player.pos.z).toBeCloseTo(-3);
    expect(player.yaw).toBeCloseTo(0.4);
    expect(player.camSnap).toBe(true);
    expect((await loadSlot(0, storage)).ok).toBe(false);
  });

  it('旧档里超过 9 米的镜头距离读回来会收到 9', async () => {
    const { getPlayerState } = await import('../stores/gameSession');
    const { loadSlot, SAVE_KEY } = await import('../stores/saveStore');
    const player = getPlayerState(() => ({
      pos: new THREE.Vector3(1, 0, 2),
      vel: new THREE.Vector3(),
      knock: new THREE.Vector3(),
      yaw: 0,
      camYaw: 0,
      camPitch: 0.3,
      camDist: 5.2,
    }));
    const storage = mem();
    storage.setItem(SAVE_KEY, JSON.stringify({
      version: 1,
      slots: [{
        level: 1,
        x: 1,
        y: 0,
        z: 2,
        camDist: 15,
        savedAt: 1,
      }],
    }));
    expect((await loadSlot(0, storage)).ok).toBe(true);
    expect(player.camDist).toBe(9);
  });

  it('模块里的人物记录被清掉后，仍保存画面上这个人', async () => {
    const { resetGameSession } = await import('../stores/gameSession');
    const { saveToSlot } = await import('../stores/saveStore');
    const { world } = await import('../stores/combatStore');
    resetGameSession();
    world.player = {
      pos: new THREE.Vector3(8, 2, -5),
      vel: new THREE.Vector3(),
      knock: new THREE.Vector3(),
      yaw: 0.2,
      camYaw: 0.2,
      camPitch: 0.3,
      camDist: 5.2,
    };
    const storage = mem();
    const res = saveToSlot(0, storage);
    expect(res.ok).toBe(true);
    expect(res.slot.x).toBeCloseTo(8);
    expect(res.slot.z).toBeCloseTo(-5);
    world.player = null;
  });

  it('坏掉的本地存档当成空档', async () => {
    const { readBook } = await import('../stores/saveStore');
    const storage = { getItem: () => '{', setItem() {} };
    expect(readBook(storage).slots.every((s) => s == null)).toBe(true);
  });

  it('一共一百格，旧的四格仍留在前面，最后一格也能存', async () => {
    const { SAVE_SLOTS, SAVE_PAGES, SAVE_PAGE_SIZE, readBook, saveToSlot } = await import('../stores/saveStore');
    const { getPlayerState } = await import('../stores/gameSession');
    expect(SAVE_PAGES).toBe(10);
    expect(SAVE_PAGE_SIZE).toBe(10);
    expect(SAVE_SLOTS).toBe(100);
    const old = {
      version: 1,
      slots: [null, { level: 4, x: 6, z: -2, savedAt: 1 }, null, null],
    };
    const storage = { getItem: () => JSON.stringify(old), setItem() {} };
    const book = readBook(storage);
    expect(book.slots).toHaveLength(100);
    expect(book.slots[1].level).toBe(4);
    expect(book.slots[1].x).toBeCloseTo(6);
    expect(book.slots[4]).toBeNull();
    getPlayerState(() => ({
      pos: new THREE.Vector3(3, 1, 9),
      vel: new THREE.Vector3(),
      knock: new THREE.Vector3(),
      yaw: 0,
      camYaw: 0,
      camPitch: 0.3,
      camDist: 5.2,
    }));
    const writable = mem();
    expect(saveToSlot(99, writable).ok).toBe(true);
    expect(readBook(writable).slots[99].x).toBeCloseTo(3);
    expect(saveToSlot(100, writable).ok).toBe(false);
  });
});

describe('游戏会话 stores/gameSession', () => {
  it('Canvas remount 沿用同一份人物状态与战斗数据，只有 resetGameSession 才重置', async () => {
    const { getPlayerState, resetGameSession } = await import('../stores/gameSession');
    const { combat } = await import('../stores/combatStore');
    let created = 0;
    const make = () => {
      created += 1;
      return { pos: { x: -4, z: 12 } };
    };
    const a = getPlayerState(make);
    a.pos.x = 30;
    combat.level = 7;
    combat.weapon = 'iron';
    const b = getPlayerState(make);
    expect(b).toBe(a);
    expect(created).toBe(1);
    expect(combat.level).toBe(7);

    resetGameSession();
    expect(combat.level).toBe(1);
    expect(combat.weapon).toBe('wood');
    const c = getPlayerState(make);
    expect(c).not.toBe(a);
    expect(c.pos.x).toBe(-4);
  });
});
