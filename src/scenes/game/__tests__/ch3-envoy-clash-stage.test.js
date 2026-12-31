import { afterEach, describe, expect, it } from 'vitest';

describe('不见村拆三符回村仙使对峙：白岑在场演到 envoy-13 退走、镜头正对戏台中点', () => {
  afterEach(async () => {
    const ss = await import('../story/storyStore');
    const { getPlayerState } = await import('../stores/gameSession');
    const { world } = await import('../stores/combatStore');
    ss.closeTalkForce();
    ss.resetStory();
    getPlayerState(() => null);
    world.storyCamFocus = null;
    const { resetChapterForTests } = await import('../story/chapter1');
    resetChapterForTests();
  });

  it('从触发到播完：envoy-7 到 fix1-ch3-envoy-retreat-4 白岑始终在场；envoy-13 才退走；播完谢带伤在村口、仙使不再站立', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const { VILLAGE } = await import('../maps/bujian/layout');
    const { world } = await import('../stores/combatStore');

    await reg.enterMap('bujian', { place: 'south' });
    ch1.chapter.where = 'bujian';
    ch1.chapter.beat = 'rite';
    ch1.chapter.seals = 3;
    ch1.chapter.climbed = false;

    expect(ch1.noteEnvoyReturnWatch(-2, -20)).toBe(false);
    expect(ch1.noteEnvoyReturnWatch(0, 2.5)).toBe(true);
    expect(ss.story.scriptId).toBe('envoy-7');
    expect(world.storyCamFocus && Number.isFinite(world.storyCamFocus.x)).toBe(true);

    const seenEnvoySpeakingPresent = [];
    const guardIds = [];
    let guard = 0;
    while (ss.story.talkId && guard++ < 100) {
      const id = ss.story.scriptId;
      guardIds.push(id);
      const onStage = ch1.chapterView().envoy;
      if (['envoy-7', 'envoy-8', 'envoy-8b', 'envoy-8c', 'envoy-9', 'envoy-10', 'envoy-12', 'envoy-seal-road-1', 'fix1-ch3-envoy-retreat-1', 'fix1-ch3-envoy-retreat-4'].includes(id)) {
        expect(onStage, `台词 ${id} 期间仙使白岑必须在场，不能空气说话`).toBe(true);
      }
      if (id === 'envoy-13') {
        expect(onStage, '白岑在 envoy-13 化作金线退走句当场退场').toBe(false);
        seenEnvoySpeakingPresent.push(id);
      }
      ss.advanceTalk();
    }
    expect(guardIds).toContain('envoy-8b'); // 真实链确实含白岑互怼与封路口
    expect(guardIds).toContain('fix1-ch3-envoy-retreat-4');
    expect(seenEnvoySpeakingPresent).toEqual(['envoy-13']);

    // 对话结束：beat='envoy'，仙使退场不再站着；谢带伤在界碑旁（xieDown）
    expect(ss.story.talkId).toBe('');
    expect(ch1.chapter.beat).toBe('envoy');
    const vAfter = ch1.chapterView();
    expect(vAfter.envoy).toBe(false);
    expect(vAfter.xiePose).toBeTruthy();
    expect(vAfter.xiePose.key).toBe('hurt');
    expect(vAfter.xiePose.x).toBeCloseTo(VILLAGE.xieDown.x);
    expect(vAfter.xiePose.z).toBeCloseTo(VILLAGE.xieDown.z);
    expect(world.storyCamFocus == null).toBe(true); // 对话结束焦点字段可被清（Player 帧循环中清，非帧测试里手动校验不残留绑定）
  });
});
