import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';

describe('第3章 envoy-9 仙法印撞胸：镜头与小武正对仙使和谢孤鸿方向（不斜对房子）', () => {
  afterEach(async () => {
    const ss = await import('../story/storyStore');
    const { getPlayerState } = await import('../stores/gameSession');
    ss.closeTalkForce();
    ss.resetStory();
    getPlayerState(() => null);
    const { resetChapterForTests } = await import('../story/chapter1');
    resetChapterForTests();
  });

  it('真实剧本播到 envoy-9 触发 fx 时，镜头朝向和身体朝向都对准仙使(3.2,13.2)与谢(xieDown -3.4,12.4)中点，两人都在正前方视野内', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const { getPlayerState } = await import('../stores/gameSession');
    const { VILLAGE } = await import('../maps/bujian/layout');

    ch1.chapter.where = 'bujian';
    ch1.chapter.beat = 'rite';
    ch1.chapter.seals = 3;
    await reg.enterMap('bujian', { place: 'south' });
    ch1.chapter.where = 'bujian';
    ch1.chapter.beat = 'rite';
    ch1.chapter.seals = 3;

    // 构造一个带 pos/yaw/camYaw 的假玩家状态，模拟玩家从斜侧站位触发
    const px = 2.2, pz = 3.4;
    const s = {
      pos: new THREE.Vector3(px, 0, pz), vel: new THREE.Vector3(), yaw: 0.7, camYaw: 1.3, camPitch: 0.4, camDist: 5.5,
    };
    getPlayerState(() => s);

    ss.closeTalkForce();
    // 从自然入口播 envoy-7 链（含真实 fx 钩子）
    ch1.noteEnvoyReturnWatch(px, pz);
    expect(ss.story.talkId).toBeTruthy();

    // 推进入链直到 envoy-9 出现
    let guard = 0;
    while (ss.story.talkId && ss.story.scriptId !== 'envoy-9' && guard++ < 200) ss.advanceTalk();
    expect(ss.story.scriptId).toBe('envoy-9');

    // 期望目标：仙使与谢孤鸿 xieDown 的中点
    const tx = (VILLAGE.envoy.x + VILLAGE.xieDown.x) / 2;
    const tz = (VILLAGE.envoy.z + VILLAGE.xieDown.z) / 2;
    expect(Math.abs(tx - (-0.1))).toBeLessThan(0.01);

    // 镜头前向 fwd = (-sin(camYaw), -cos(camYaw)) 必须指向中点 (tx, tz)
    const fx = -Math.sin(s.camYaw), fz = -Math.cos(s.camYaw);
    const dx = tx - px, dz = tz - pz, d = Math.hypot(dx, dz);
    const dot = fx * (dx / d) + fz * (dz / d);
    expect(dot).toBeGreaterThan(0.999); // 几乎完全正对中点（与正中视线夹角 < 2.5°）

    // 小武身体朝向 (sin(yaw), cos(yaw)) 也必须朝向中点
    const bx = Math.sin(s.yaw), bz = Math.cos(s.yaw);
    expect(bx * (dx / d) + bz * (dz / d)).toBeGreaterThan(0.999);

    // 仙使与谢孤鸿各自相对镜头前向的水平偏角都要小于 20°（两人不会有一人被切到屏幕边缘）
    for (const [ax, az] of [[VILLAGE.envoy.x, VILLAGE.envoy.z], [VILLAGE.xieDown.x, VILLAGE.xieDown.z]]) {
      const adx = ax - px, adz = az - pz, ad = Math.hypot(adx, adz);
      const cosA = (fx * adx + fz * adz) / ad;
      expect(Math.acos(Math.min(1, Math.max(-1, cosA))) * 180 / Math.PI).toBeLessThan(20);
    }
    expect(s.camDist).toBeCloseTo(7.4, 3);
  });
});
