import { afterEach, describe, expect, it } from 'vitest';

describe('第四程回听风台剧情完毕自动触发道人御剑接引（无需踩门牌）', () => {
  afterEach(async () => {
    const ss = await import('../story/storyStore');
    ss.closeTalkForce();
    ss.resetStory();
  });

  it('下山 ch4-down → 道人现身引子（12句，提来历与夜市路线、不抢封关爆料）→ 自动御剑切到夜路并发固魂丹；期间露头像立绘全部在场', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const { scriptChainIds, checkScript } = await import('../story/script');
    const { hasRelic, resetRelics } = await import('../story/relics');
    const { resetCh5EventSession } = await import('../story/ch5Events');

    expect(checkScript()).toEqual([]);
    const chain = scriptChainIds('ch4-daozhi-arrive-1');
    expect(chain.length).toBe(12);

    ss.resetStory(); ss.closeTalkForce(); resetRelics(); resetCh5EventSession();
    const c = ch1.chapter;
    Object.assign(c, {
      where: 'ch4-tingfeng', askHeard: true, askCost: true, askDown: false, askFront: true, askVow: true,
      CH05_escort_met: false, CH05_soul_pill_taken: false, ch5DaozhiPresent: false, ch4DaozhiPresent: false,
    });
    await reg.loadMap('ch4-tingfeng');
    reg.setMapId('ch4-tingfeng');
    c.ch4DaozhiPresent = false;

    // 1) 走近听风台观景台触发圈：开始播 ch4-down，此时绝不提前切图
    expect(ch1.noteTingfengStoryWatch(-9.5, -34)).toBe(true);
    expect(ss.story.scriptId).toBe('ch4-down');
    expect(c.askDown).toBe(true);
    expect(reg.getMapId()).toBe('ch4-tingfeng');

    // 2) 翻完 ch4-down：必须无缝接进 ch4-daozhi-arrive-1，且仍在听风台没切图
    let guard = 0;
    while (ss.story.talkId && (ss.story.scriptId || '').startsWith('ch4-down') && guard++ < 60) ss.advanceTalk();
    expect(ss.story.talkId).toBeTruthy();
    expect(ss.story.scriptId).toBe('ch4-daozhi-arrive-1');
    expect(c.ch4DaozhiPresent).toBe(true);
    expect(reg.getMapId()).toBe('ch4-tingfeng');

    // 3) 引子每一句露头像的说话人，立绘都在场上且距玩家（触发点 -9.5,-34）≤9m（对应用户“有人说话必有立绘在场”硬规矩）
    const simMod = await import('../stores/combatStore');
    simMod.world.x = -9.5; simMod.world.z = -34;
    const introTexts = [];
    guard = 0;
    while (ss.story.talkId && (ss.story.scriptId || '').startsWith('ch4-daozhi-arrive') && guard++ < 40) {
      introTexts.push(ss.story.text);
      const cur = ss.currentLine();
      const v = ch1.chapterView();
      const stands = [];
      if (v.wanPose) stands.push({ name: '晚宁', ...v.wanPose });
      if (v.qingPose) stands.push({ name: '青芜', ...v.qingPose });
      if (v.daozhiPose) stands.push({ name: '天都观执事道人', ...v.daozhiPose });
      if (cur?.portrait) {
        const m = stands.filter((s) => s.name === cur.name);
        expect(m.length, `${cur.name} 开口但场上无立牌`).toBeGreaterThan(0);
        expect(Math.min(...m.map((s) => Math.hypot(s.x - (-9.5), s.z - (-34))))).toBeLessThanOrEqual(9);
      }
      ss.advanceTalk();
      await new Promise((r) => setTimeout(r, 5));
    }
    const introAll = introTexts.join('\n');
    expect(introAll).toContain('云海夜市');
    expect(introAll).not.toContain('封关');
    expect(introAll).not.toContain('定局仙印');
    for (const w of ['方向感', '失向', '风是从哪边', '风不说了']) expect(introAll).not.toContain(w);
    expect(c.ch4DaozhiPresent).toBe(false); // 引子结束立牌标志已撤

    // 4) 等异步 enterMap('ch5-nightroad') 完成并翻完原 22 句落地段（全程未手动碰任何门牌）
    for (let g = 0; g < 120 && (reg.getMapId() !== 'ch5-nightroad' || ss.story.talkId); g++) {
      if (ss.story.talkId && !ss.story.choices) ss.advanceTalk();
      await new Promise((r) => setTimeout(r, 15));
    }
    expect(reg.getMapId()).toBe('ch5-nightroad');
    expect(c.where).toBe('ch5-nightroad');
    expect(c.CH05_escort_met).toBe(true);
    expect(c.CH05_soul_pill_taken).toBe(true);
    expect(hasRelic('soulPill')).toBe(true);
    expect(c.ch5DaozhiPresent).toBe(false);
    ss.closeTalkForce();
  }, 30000);

  it('兜底后路：若引子被异常打断未起飞（askDown 已 true），门牌 leaveTingfengToNightroad 依然可用', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');

    ss.resetStory(); ss.closeTalkForce();
    const c = ch1.chapter;
    Object.assign(c, { where: 'ch4-tingfeng', askHeard: true, askCost: true, askDown: false, CH05_escort_met: true });
    await reg.loadMap('ch4-tingfeng');
    reg.setMapId('ch4-tingfeng');

    ch1.noteTingfengStoryWatch(-9.5, -34);
    // 模拟异常打断对话（after 未跑）：askDown 仍为 true
    ss.closeTalkForce();
    c.ch4DaozhiPresent = false;
    expect(c.askDown).toBe(true);
    expect(reg.getMapId()).toBe('ch4-tingfeng');

    // 玩家走门牌 leaveTingfengToNightroad 仍可正常切去夜路，且不重复播首乘长对话（CH05_escort_met 已为 true）
    await ch1.leaveTingfengToNightroad();
    expect(reg.getMapId()).toBe('ch5-nightroad');
    expect(ss.story.talkId).toBe('');
  });
});
