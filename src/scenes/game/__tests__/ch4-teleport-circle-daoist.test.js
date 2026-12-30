import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { daozhiRevealState, DAOZHI_REVEAL_DUR } from '../story/DaozhiTeleportStand';
import { teleportPulse, triggerTeleportPulse, clearTeleportPulse, teleportPulseStrength } from '../fx/teleportFxStore';

afterEach(async () => {
  const ss = await import('../story/storyStore');
  const ch1 = await import('../story/chapter1');
  ss.closeTalkForce();
  ss.resetStory();
  clearTeleportPulse();
  ch1.resetChapterForTests();
});

describe('第四章尾声：木路与夜市门牌撤除改传送法阵 + 道人立绘传送显形与偶遇剧情细化', () => {
  it('道人偶遇引子仍为 12 句且 checkScript 零错误：改法阵传送显形开场，青芜/晚宁/小武/道人四人都有戏，无禁词', async () => {
    const { checkScript, scriptChainIds } = await import('../story/script');
    expect(checkScript()).toEqual([]);
    expect(scriptChainIds('ch4-daozhi-arrive-1').length).toBe(12);

    const ch4 = (await import('../story/lines/ch4.json')).default;
    const chain = ch4.lines.filter((l) => l.id.startsWith('ch4-daozhi-arrive-'));
    const all = chain.map((l) => l.text).join('\n');
    const speakers = new Set(chain.map((l) => l.speaker));
    expect(speakers).toEqual(new Set(['narr', 'wanning', 'qingwu', 'daozhi', 'xiaowu']));
    expect(all).toContain('传送法阵');
    expect(all).toContain('云海夜市');
    expect(all).not.toContain('栈道外沿的空处'); // 旧的「剑停在栈道外沿跳下」已改成法阵传送显形
    for (const bad of ['封关', '定局仙印', '方向感', '失向', '风是从哪边', '风不说了']) expect(all).not.toContain(bad);
  });

  it('道人立绘传送显形包络：先亮法阵不见人 → 青白剪影渐凝实上浮落地 → 1.8s 后完全实体原色，终态干净', () => {
    const t0 = daozhiRevealState(0.2);
    expect(t0.bodyOpacity).toBe(0); // 0.4s 前人完全未显形，先看见脚下法阵
    expect(t0.circleOpacity).toBeGreaterThan(0.3);
    expect(t0.circleScale).toBeGreaterThan(0.5);

    const tMid = daozhiRevealState(1.0);
    expect(tMid.bodyOpacity).toBeGreaterThan(0.05);
    expect(tMid.bodyOpacity).toBeLessThan(0.95);
    expect(tMid.lift).toBeGreaterThan(0);
    expect(tMid.tintK).toBeGreaterThan(0); // 青白染色未褪尽

    const end = daozhiRevealState(DAOZHI_REVEAL_DUR + 1);
    expect(end.bodyOpacity).toBe(1);
    expect(end.lift).toBe(0);
    expect(end.tintK).toBe(0); // 完全恢复立牌原色，不留青影
  });

  it('传送余辉脉冲纯函数：触发瞬间强度 1、中点线性衰减、到期归零', () => {
    const p = { seq: 1, kind: 'toMarket', startMs: 1000, untilMs: 3000 };
    expect(teleportPulseStrength(p, 1000)).toBe(1);
    expect(teleportPulseStrength(p, 2000)).toBeCloseTo(0.5, 5);
    expect(teleportPulseStrength(p, 3500)).toBe(0);
    triggerTeleportPulse('toTingfeng');
    expect(teleportPulse.kind).toBe('toTingfeng');
    expect(teleportPulseStrength(teleportPulse)).toBeGreaterThan(0.8);
  });

  it('听风台木路场景模型与路牌门牌、夜路回听风台石碑门牌均已撤；改挂传送法阵；剧情前无法阵热点、剧情后有法阵往返', async () => {
    const tfScene = fs.readFileSync('src/scenes/game/maps/ch4-tingfeng/Scene.jsx', 'utf8');
    expect(tfScene).not.toContain('<MapGate {...TO_NIGHTROAD}');
    expect(tfScene).not.toContain("leaveTingfengToNightroad,");
    expect(tfScene).toContain('<TeleportMagicCircle');
    expect(tfScene).toContain('chapter.askDown');

    const tfPlace = fs.readFileSync('src/scenes/game/maps/ch4-tingfeng/placements.js', 'utf8');
    expect(tfPlace).not.toContain("bridgeKey: 'night'"); // 木栈道板已撤
    expect(tfPlace).not.toContain('const px = -18.4'); // 栈道尽头风幡柱已撤

    const nrScene = fs.readFileSync('src/scenes/game/maps/ch5-nightroad/Scene.jsx', 'utf8');
    expect(nrScene).not.toContain('GATE_TO_TINGFENG');
    expect(nrScene).toContain('<TeleportMagicCircle');

    const ch4Cast = fs.readFileSync('src/scenes/game/maps/kit/Ch4Cast.jsx', 'utf8');
    expect(ch4Cast).toContain('<DaozhiTeleportStand');

    const ch1 = await import('../story/chapter1');
    ch1.resetChapterForTests();
    ch1.chapter.where = 'ch4-tingfeng';
    ch1.chapter.askDown = false;
    expect(ch1.spots().some((s) => s.id === 'toNightroadDown')).toBe(false); // 剧情触发前没有传送点

    ch1.chapter.askDown = true;
    const sp = ch1.spots().find((s) => s.id === 'toNightroadDown');
    expect(sp).toBeTruthy();
    expect(sp.label).toBe('传送法阵 · 前往云海夜市');

    // 夜路回程法阵热点常在与法阵实体同坐标
    ch1.chapter.where = 'ch5-nightroad';
    const backSp = ch1.spots().find((s) => s.id === 'backTingfengFromRoad');
    expect(backSp).toBeTruthy();
    expect(backSp.label).toBe('传送法阵 · 回听风台');
    expect(Math.hypot(backSp.x - 15.2, backSp.z - 102.6)).toBeLessThan(0.01);
  });

  it('传送法阵真实往返：听风台点法阵 → 夜路（触发脉冲）→ 点回程法阵 → 落回听风台法阵旁且不立即重播剧情', async () => {
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const { combat } = await import('../stores/combatStore');
    ch1.resetChapterForTests();
    ch1.chapter.where = 'ch4-tingfeng';
    ch1.chapter.ch7Entered = false;
    ch1.chapter.askHeard = true;
    ch1.chapter.askDown = true;
    ch1.chapter.CH05_escort_met = true; // 非首乘，直接切图不播长对话
    await reg.loadMap('ch4-tingfeng');
    reg.setMapId('ch4-tingfeng');
    ch1.chapter.where = 'ch4-tingfeng';

    const seq0 = teleportPulse.seq;
    ch1.interact('toNightroadDown');
    await reg.enterMap('ch5-nightroad', { place: 'south' });
    expect(reg.getMapId()).toBe('ch5-nightroad');
    expect(ch1.chapter.where).toBe('ch5-nightroad');
    expect(teleportPulse.seq).toBeGreaterThan(seq0);

    ch1.interact('backTingfengFromRoad');
    await vi.waitFor(() => expect(reg.getMapId()).toBe('ch4-tingfeng'), { timeout: 5000 });
    expect(ch1.chapter.where).toBe('ch4-tingfeng');
    void combat;
  }, 20000);

  it('剧情直达档 ?story=ch4-tele：落地听风台传送法阵旁、askDown 已完成、热点即传送法阵，可点传去夜路再点法阵传回', async () => {
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const ss = await import('../story/storyStore');
    ss.resetStory(); ss.closeTalkForce();
    ch1.resetChapterForTests();

    await ch1.startStoryEntry('ch4-tele');
    expect(reg.getMapId()).toBe('ch4-tingfeng');
    expect(ch1.chapter.where).toBe('ch4-tingfeng');
    expect(ch1.chapter.askDown).toBe(true);
    expect(ch1.chapter.CH05_escort_met).toBe(true);

    const spot = ch1.spots().find((s) => s.id === 'toNightroadDown');
    expect(spot?.label).toBe('传送法阵 · 前往云海夜市');
    ch1.interact('toNightroadDown');
    await vi.waitFor(() => expect(reg.getMapId()).toBe('ch5-nightroad'), { timeout: 8000 });
    expect(ss.story.talkId).toBe(''); // 已乘过首乘，传送直达不弹长对白
    ss.closeTalkForce();
  }, 20000);
});
