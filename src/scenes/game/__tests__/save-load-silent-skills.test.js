import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

describe('读档不弹「已学/习得 xxx 技能」横幅与假升级提示', () => {
  afterEach(async () => {
    vi.useRealTimers();
    const { getPlayerState } = await import('../stores/gameSession');
    const { resetChapterForTests, chapter } = await import('../story/chapter1');
    const { resetSkillLearnToast } = await import('../ui/skillLearnToastStore');
    const { resetSkillProgressionRuntime } = await import('../skills/skillProgression');
    const { resetRelics } = await import('../story/relics');
    const { combat } = await import('../stores/combatStore');
    getPlayerState(() => null);
    resetChapterForTests();
    resetSkillLearnToast();
    resetSkillProgressionRuntime();
    resetRelics();
    combat.level = 1;
    combat.toast = '';
    combat.toastAge = 0;
    // 清掉本次测试留下的静默期（把时钟拨到很远的未来再触发一次关闭）
    chapter.picked = chapter.picked || {};
  });

  it('suppressSkillLearnToasts：立即清空在播与队列，静默期内丢弃新横幅，静默结束后真实习得仍正常弹', async () => {
    vi.useFakeTimers();
    const m = await import('../ui/skillLearnToastStore');
    m.resetSkillLearnToast();
    m.showSkillLearnToast({ skillName: '旧横幅' });
    expect(m.skillLearnState.current).not.toBeNull();
    m.suppressSkillLearnToasts(5000);
    expect(m.skillLearnState.current).toBeNull();
    expect(m.skillLearnState.queue).toHaveLength(0);
    m.showSkillLearnToast({ skillName: '静默期内的横幅' });
    expect(m.skillLearnState.current).toBeNull();
    vi.advanceTimersByTime(5100);
    m.showSkillLearnToast({ skillName: '新学的武功' });
    expect(m.skillLearnState.current?.skillName).toBe('新学的武功');
  });

  it('真实 applySave 从 1 级局面读 30 级档：后台轮询不触发升级领悟横幅，读档期间入队横幅被清空，只显示读档提示', async () => {
    vi.useFakeTimers();
    const { getPlayerState } = await import('../stores/gameSession');
    const s = {
      pos: new THREE.Vector3(2, 0, -10), vel: new THREE.Vector3(), knock: new THREE.Vector3(),
      yaw: 0, camYaw: 0, camPitch: 0.2, camDist: 6,
    };
    getPlayerState(() => s);

    const reg = await import('../maps/registry');
    await reg.enterMap('songjie');
    const { combat } = await import('../stores/combatStore');
    const { giveRelic, relicSnapshot, applyRelics } = await import('../story/relics');
    const { chapter } = await import('../story/chapter1');
    const { captureSave, applySave } = await import('../stores/saveStore');
    const toastStore = await import('../ui/skillLearnToastStore');
    const prog = await import('../skills/skillProgression');

    // 造一个 30 级、持有多个秘籍的存档
    combat.level = 30;
    giveRelic('skillBeng');
    giveRelic('skillWhirl');
    giveRelic('skillJuqi');
    chapter.picked.chestA = true;
    const slot = captureSave();
    expect(slot).toBeTruthy();
    expect(slot.level).toBe(30);

    // 模拟当前局还是 1 级、技能领悟调度器记录的是 1 级、且有一条旧横幅在播
    toastStore.resetSkillLearnToast();
    combat.level = 1;
    applyRelics({});
    prog.resetSkillProgressionRuntime();
    prog.tickSkillProgression(0.2, { chapter, mapId: slot.map, drill: true }); // lastLevel = 1
    toastStore.showSkillLearnToast({ skillName: '上一局的横幅' });

    const okP = applySave(slot);
    // 读档 await 换图/动态 import 期间，后台轮询也在跑
    await vi.advanceTimersByTimeAsync(50);
    prog.tickSkillProgression(0.2, { chapter, mapId: slot.map, drill: true });
    expect(await okP).toBe(true);

    expect(combat.level).toBe(30);
    expect(relicSnapshot().skillWhirl).toBe(1);
    expect(toastStore.skillLearnState.current).toBeNull();
    expect(toastStore.skillLearnState.queue).toHaveLength(0);
    expect(combat.toast).toContain('读档');
    expect(combat.toast).not.toContain('升级');

    // 读档落地后再多轮 tick：不能冒出任何历史等级领悟横幅
    for (let i = 0; i < 20; i++) {
      prog.tickSkillProgression(0.2, { chapter, mapId: slot.map, drill: true });
    }
    expect(toastStore.skillLearnState.current).toBeNull();
    expect(toastStore.skillLearnState.queue).toHaveLength(0);

    // 真正实战升级（读档静默期后）仍然能弹新领悟横幅
    vi.advanceTimersByTime(9500);
    const { listLevelUnlockSkills } = await import('../skills/skillUnlocks');
    const maxUnlockLv = Math.max(...listLevelUnlockSkills().map((x) => x.level));
    combat.level = 1;
    prog.syncSkillProgressionAfterLoad(1);
    vi.advanceTimersByTime(200);
    combat.level = maxUnlockLv;
    prog.tickSkillProgression(0.2, { chapter, mapId: slot.map, drill: true });
    expect(toastStore.skillLearnState.current || toastStore.skillLearnState.queue.length).not.toBeFalsy();
  });
});
