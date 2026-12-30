import { afterEach, describe, expect, it } from 'vitest';

afterEach(async () => {
  const ss = await import('../story/storyStore');
  const ch1 = await import('../story/chapter1');
  const boss = await import('../story/ch7BossRuntime');
  ss.closeTalkForce();
  ss.resetStory();
  boss.abortHanshuBossRuntime();
  ch1.resetChapterForTests();
});

async function playUntilEnd(ss, max = 30) {
  const texts = [];
  const speakers = [];
  let g = 0;
  while (ss.story.talkId && g < max) {
    g += 1;
    texts.push(ss.story.text || '');
    speakers.push(ss.story.speaker || '');
    ss.advanceTalk();
  }
  return { steps: g, finished: !ss.story.talkId, text: texts.join('\n'), speakers };
}

describe('晚姝守门旧事：侧面描写与门底街 NPC 侧应（纯追加、不改动原主线与石六更灯链）', () => {
  it('剧本校验零错误；20 句新链无 set/choices、无 A1 禁词，speaker 全部已注册', async () => {
    const { checkScript, SPEAKERS } = await import('../story/script');
    expect(checkScript()).toEqual([]);
    const ch7 = (await import('../story/lines/ch7.json')).default;
    const fresh = ch7.lines.filter((l) => l.id.startsWith('ch7-wanshu-watch-years') || l.id.startsWith('ch7-watchbook-wanshu-page') || l.id.startsWith('ch7-laozao-wanshu-bowl'));
    expect(fresh.length).toBe(20);
    for (const l of fresh) {
      expect(l.set).toBeUndefined();
      expect(l.choices).toBeUndefined();
      expect(SPEAKERS[l.speaker]).toBeTruthy();
      for (const bad of ['方向感', '失向', '风是从哪边', '风不说了']) expect(l.text).not.toContain(bad);
    }
  });

  it('晚姝本人守门自述：姐妹说开后点晚姝播一次（不依赖 ch7FoodRested），讲清灯油记日、雾滩来魂与哄睡调子；再点恢复日常', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    ss.closeTalkForce(); ss.resetStory(); ch1.resetChapterForTests();
    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7MetWanshu = true;
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.ch7FoodRested = false; // 特意未去食肆歇脚也能触发

    ch1.interact('ch7Wanshu');
    const r = await playUntilEnd(ss);
    expect(r.finished).toBe(true);
    expect(r.steps).toBe(10);
    expect(r.text).toContain('一灯油熬到头算一宵');
    expect(r.text).toContain('漂到门外的雾滩上');
    expect(r.text).toContain('哄你睡的那支调子');
    expect(ch1.chapter.picked.ch7WanshuWatchYears).toBe(true);

    // 再点晚姝回到原 ch7-wanshu-again-1（when 分流日常句），不重复长篇自述且必须有非空对白（防 id 写错静默吞对话）
    ch1.interact('ch7Wanshu');
    expect(ss.story.talkId).toBeTruthy();
    expect(ss.story.text || '').not.toContain('一灯油熬到头');
    expect(ss.story.text || '').toContain('门楼附近冷');
    ss.closeTalkForce();
  });

  it('更簿夹层 + 石六侧应：不干扰首次点更簿点更灯；石六未交班时 4 句带石六立绘，已交班淡去时自动跳过石六开口句只播纸页', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    ss.closeTalkForce(); ss.resetStory(); ch1.resetChapterForTests();
    ch1.chapter.where = 'ch7-street';
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.ch7ShiliuOpen = true;

    // 首次点更簿：仍走原有点亮更灯链（不被新内容拦截）
    ch1.interact('ch7WatchLamp');
    await playUntilEnd(ss);
    expect(ch1.chapter.ch7ShiliuLamp).toBe(true);
    expect(ch1.chapter.picked.ch7WatchWanshuNote).toBeFalsy();

    // 更灯亮后第二次翻更簿：触发夹层纸页（石六还在，4 句齐全）
    ch1.chapter.ch7ShiliuLast = false;
    ch1.interact('ch7WatchLamp');
    const r1 = await playUntilEnd(ss);
    expect(r1.steps).toBe(4);
    expect(r1.speakers).toContain('石六');
    expect(r1.text).toContain('灯座底下刻一道');
    expect(r1.text).toContain('留灯即可');

    // 再点第三次：恢复普通提示，不重复播
    ch1.interact('ch7WatchLamp');
    expect(ss.story.talkId).toBe('');

    // 石六已交班淡去：重置已读标记后重读，when 自动滤掉石六两句，剩 2 句旁白依然完整通顺
    delete ch1.chapter.picked.ch7WatchWanshuNote;
    ch1.chapter.ch7ShiliuLast = true;
    ch1.interact('ch7WatchLamp');
    const r2 = await playUntilEnd(ss);
    expect(r2.steps).toBe(2);
    expect(r2.speakers).not.toContain('石六');
    expect(r2.text).toContain('留灯即可');
  });

  it('无名食肆老灶侧应：已歇过脚再坐下触发一次「怕把热汤碰凉了」，之后恢复原歇脚提示', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    ss.closeTalkForce(); ss.resetStory(); ch1.resetChapterForTests();
    ch1.chapter.where = 'ch7-street';
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.ch7FoodRested = true;

    ch1.interact('ch7FoodRest');
    const r = await playUntilEnd(ss);
    expect(r.steps).toBe(6);
    expect(r.speakers).toContain('老灶');
    expect(r.text).toContain('怕把热汤碰凉了');
    expect(r.text).toContain('烧短的灯芯草');

    ch1.interact('ch7FoodRest');
    expect(ss.story.talkId).toBe('');
  });
});
