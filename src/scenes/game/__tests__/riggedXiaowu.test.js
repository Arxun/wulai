import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MOVES } from '../../../lib/animation/combatMoves';
import {
  advanceGaitPhase, attackClipPhase, CONTACT, gaitCycleMeters, RUN_CLIP_DURATION, playbackFor, weaponFxPhase,
} from '../hero/rigPlayback';

describe('主线小武蒙皮', () => {
  it('每招都有对应的骨骼动作，判定时间仍由招式表决定', () => {
    const clips = new Set();
    for (const id of Object.keys(MOVES)) {
      const play = playbackFor({ speed: 0, air: false, weapon: 'wood', move: id, swinging: true });
      expect(play.mode, id).toBe('sync');
      expect(play.clip, id).toMatch(/^(Combo|Air|Skill)[A-Za-z]+$/);
      expect(play.anchor, id).toBe('twoHand');
      clips.add(play.clip);
      // 动作进度就是招式进度：刃落到位的那一刻必须在出伤窗口里。
      const hit = CONTACT[id];
      if (hit) {
        expect(hit, id).toBeGreaterThanOrEqual(MOVES[id].strike[0]);
        expect(hit, id).toBeLessThanOrEqual(MOVES[id].strike[1]);
        expect(weaponFxPhase(id, hit), id).toBeCloseTo(0.46, 5);
      }
      expect(attackClipPhase(id, 0.37)).toBe(0.37);
      expect(attackClipPhase(id, 1)).toBeLessThan(1);
    }
    // 每一招都必须映射到模型里真实存在的可播动作片段（防招式映射缺失导致卡动作；允许破势新招在专属片段烘焙前复用已有片段，不锁死片段数量恒等于招式数）
    expect(clips.size).toBeGreaterThanOrEqual(8);
    expect(clips.size).toBeLessThanOrEqual(Object.keys(MOVES).length);
    const baked = readFileSync(new URL('../../../../public/models/hero/xiaowu-rig.glb', import.meta.url));
    const json = JSON.parse(baked.toString('utf8', 20, 20 + baked.readUInt32LE(12)));
    const names = new Set(json.animations.map((clip) => clip.name));
    for (const clip of clips) expect(names.has(clip), clip).toBe(true);
    expect(playbackFor({ weapon: 'wood' })).toMatchObject({ clip: 'IdleArmed', anchor: 'carry' });
    expect(playbackFor({ moving: true, pace: .1, weapon: 'wood' })).toMatchObject({ clip: 'WalkArmed', anchor: 'carry' });
    expect(playbackFor({ moving: true, pace: 1, weapon: 'wood' }).clip).toBe('RunArmed');
    expect(playbackFor({ moving: true, pace: .2, gait: 'RunArmed', weapon: 'wood' }).clip).toBe('WalkArmed');
    expect(playbackFor({ moving: true, pace: .5, gait: 'WalkArmed', weapon: '' }).clip).toBe('Walk');
    expect(playbackFor({ moving: true, pace: .9, weapon: '' }).clip).toBe('Run');
    const walkCycle = gaitCycleMeters('WalkArmed', 1.06);
    expect(advanceGaitPhase(0, 2.8 / 60, walkCycle)).toBeGreaterThan(0);
    expect(advanceGaitPhase(0, 2.8 / 60, walkCycle)).toBeLessThan(.05);
    expect(advanceGaitPhase(.2, 8, walkCycle)).toBe(.2);
    expect(gaitCycleMeters('RunArmed', 2.33)).toBeCloseTo(2.33 * RUN_CLIP_DURATION, 4);
    expect(playbackFor({ air: true, weapon: 'iron' }).clip).toBe('Jump');
  });

  it('奔跑播放倍速与烘焙支撑脚速一致（零滑步恒等式）', () => {
    const baked = readFileSync(new URL('../../../../public/models/hero/xiaowu-rig.glb', import.meta.url));
    const json = JSON.parse(baked.toString('utf8', 20, 20 + baked.readUInt32LE(12)));
    const runClip = json.animations.find((c) => c.name === 'Run');
    const runAcc = json.accessors[runClip.samplers[runClip.channels.find((ch) => ch.target.path === 'translation').sampler].input];
    expect(runAcc.max[0]).toBeCloseTo(RUN_CLIP_DURATION, 4);
    const runSpeed = json.nodes.find((n) => n.extras?.runSpeed)?.extras?.runSpeed;
    expect(runSpeed).toBeGreaterThan(2.5);
    expect(runSpeed).toBeLessThan(6);
    // clipSpeed = gaitCycleMeters / duration = runSpeed -> timeScale = speed / runSpeed at any movement speed.
    expect(gaitCycleMeters('Run', runSpeed) / runAcc.max[0]).toBeCloseTo(runSpeed, 4);
  });

  it('Eteru 1~8 测试技能接上小武的施法动作', () => {
    const baked = readFileSync(new URL('../../../../public/models/hero/xiaowu-rig.glb', import.meta.url));
    const names = new Set(JSON.parse(baked.toString('utf8', 20, 20 + baked.readUInt32LE(12))).animations.map((clip) => clip.name));
    // 施法优先于挥砍，整段动作按技能时长同步
    const play = playbackFor({ weapon: 'wood', move: 'stab', swinging: true, cast: { clip: 'SealCast', t: 0.5, duration: 1.2 } });
    expect(play).toMatchObject({ clip: 'SealCast', mode: 'sync', anchor: 'carry', cast: true });
    expect(play.progress).toBeCloseTo(0.5 / 1.2, 5);
    const tail = playbackFor({ cast: { clip: 'MountainCast', t: 2, duration: 1 } });
    expect(tail.progress).toBe(1);
    expect(tail.anchor).toBeNull();
    const src = readFileSync(new URL('../skills/eteru/EteruSkillFx.jsx', import.meta.url), 'utf8');
    const casts = [...src.matchAll(/cast: '(SealCast|MountainCast)'/g)].map((m) => m[1]);
    expect(casts.length).toBe(6);
    for (const clip of casts) expect(names.has(clip), clip).toBe(true);
    expect(src).toContain('world.cast = run.cast');
  });

  it('场上的身体换成蒙皮模型，旧低模不再被主角和大招法相引用', () => {
    const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
    expect(read('../hero/Player.jsx')).toContain('<RiggedXiaowu />');
    expect(read('../hero/Player.jsx')).not.toContain('lowpoly/person');
    expect(read('../skills/fx/WulaiUlt.jsx')).toContain('<RiggedXiaowu ghost />');
    expect(read('../skills/fx/WulaiUlt.jsx')).not.toContain('lowpoly/person');
  });
});
