import { afterEach, describe, expect, it } from 'vitest';

const clean = async () => {
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.setCustomChoose(null);
  ss.resetStory();
  const m9 = await import('../story/chapter9');
  m9.resetCh9Session?.();
  const ch1 = await import('../story/chapter1');
  ch1.resetChapterForTests();
};

afterEach(clean);

async function enterFinalMenu() {
  const ch1 = await import('../story/chapter1');
  const ss = await import('../story/storyStore');
  const reg = await import('../maps/registry');
  const bridge = await import('../story/ch9Bridge');
  const m9 = await import('../story/chapter9');

  // 通过真实 enterCh9Scene 注册桥与 customChoose（drill=false 正式模式）
  await reg.enterMap('ch9-pine', { place: 'land' });
  ch1.chapter.where = 'ch9-pine';
  m9.enterCh9Scene({ drill: false });
  void bridge;

  // 夜坐抉择前置已完成的存档状态
  ch1.chapter.CH09_xie_gave_gourd = true;
  ch1.chapter.CH09_sovereign_repelled = true;
  ch1.chapter.CH09_avatar_repelled = true;
  ch1.chapter.CH09_night_choice = '';
  ch1.chapter.CH09_qingwu_answer = '';
  ch1.chapter.CH09_route_key = '';
  ch1.chapter.CH09_dawn = false;
  ch1.chapter.CH09_end_cliffhanger = false;

  ch1.interact('ch9NightChoice');
  // 前两句推进到带选项的第三句菜单
  ss.advanceTalk();
  ss.advanceTalk();
  expect(ss.story.choices?.map((c) => c.id)).toEqual(['ch9FinalHold', 'ch9FinalLetHer']);
}

describe('第九章两局全赢二选一 · 已拍板台词正式流程接入验证', () => {
  it('选项①「我替你选一次」：菜单明写替她选，正文含新台词并通往结局二', async () => {
    await enterFinalMenu();
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const m9 = await import('../story/chapter9');

    const labels = ss.story.choices.map((c) => c.label);
    expect(labels[0]).toContain('我替你选一次');
    expect(labels[0]).toContain('躲到我身后，这一次换我来护着你');

    ss.choose('ch9FinalHold');
    const texts = [];
    for (let g = 0; ss.story.talkId && g++ < 80;) { texts.push(ss.currentLine()?.text || ''); ss.advanceTalk(); }
    for (let i = 0; i < 80; i++) m9.tickCh9(0.1, { drill: false });
    const all = texts.join('\n');
    expect(all).toContain('我替你选一次。你只管好好活着，剩下的骂名和雷，全算我的。');
    expect(all).toContain('我会拦。你不用拿自己去换任何人');
    expect(ch1.chapter.CH09_route_key).toBe('ending2');
    expect(ch1.chapter.CH09_gourd_branch).toBe('taken');
  });

  it('选项②「把腰挺直了」：并肩对话无说教，最终青芜亲口说出自己的选择并通往结局四', async () => {
    await enterFinalMenu();
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const m9 = await import('../story/chapter9');

    const labels = ss.story.choices.map((c) => c.label);
    expect(labels[1]).toContain('跟我往山跟前去');

    ss.choose('ch9FinalLetHer');
    const texts = [];
    // 中途会路过「没人问我」后的自动问答，所有普通句一路推进
    for (let g = 0; ss.story.talkId && g++ < 120;) {
      if (ss.story.choices) break;
      texts.push(ss.currentLine()?.text || '');
      ss.advanceTalk();
    }
    for (let i = 0; i < 80; i++) m9.tickCh9(0.1, { drill: false });
    const all = texts.join('\n');
    expect(all).toContain('把腰挺直了，跟我往山跟前去');
    expect(all).toContain('护不住，我就替你接着');
    expect(all).toContain('我想把本源还给山，可我还想作为青芜活着。这一次，是我自己要这么选的。');
    expect(ch1.chapter.CH09_route_key).toBe('ending4');
    expect(ch1.chapter.CH09_gourd_branch).toBe('returned');
  });
});
