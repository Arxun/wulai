import { describe, expect, it, vi } from 'vitest';
import {
  buildEscortAllLines, buildLandingSlideData, flightTimelineAt, ESCORT_FLIGHT_TOTAL, FLIGHT_SHOT_DUR, FLIGHT_CROSSFADE,
} from '../story/escortMontageCore';
import { buildLandingSlidesFromLines, startDaozhiEscortSequence, resolveEscortMode, ESCORT_DEFAULT_MODE } from '../story/daozhiEscortSequence';
import { startCutscene, advanceCutscene, finishCutscene, cutscene } from '../story/cutsceneStore';
import { resetStory, story, advanceTalk } from '../story/storyStore';

describe('道人御剑过场：蒙太奇时间轴与 CG 切片契约', () => {
  it('原 22 句镜像完整、保留封关原词与 sword-ward 特效句', () => {
    const lines = buildEscortAllLines();
    expect(lines).toHaveLength(22);
    const joined = lines.map((l) => l.text).join('\n');
    for (const kw of ['固魂丹', '只固不补', '封关', '定局仙印', '坐实不可更易', '灯市']) expect(joined).toContain(kw);
    expect(joined).not.toContain('下山');
    expect(lines[17].fx).toMatchObject({ id: 'sword-ward' });
  });

  it('K01 切索引 0–3、K02 切索引 4–9，K02 onEnter 精确触发发药且不多触发', () => {
    const lines = buildEscortAllLines();
    const grant = vi.fn();
    const slides = buildLandingSlidesFromLines(lines, grant);
    expect(slides).toHaveLength(2);
    expect(slides[0].lines.map((l) => l.text)).toEqual(lines.slice(0, 4).map((l) => l.text));
    expect(slides[1].lines.map((l) => l.text)).toEqual(lines.slice(4, 10).map((l) => l.text));
    expect(grant).not.toHaveBeenCalled();
    slides[1].onEnter();
    expect(grant).toHaveBeenCalledTimes(1);

    const d = buildLandingSlideData(lines);
    expect(d.k01.lines).toHaveLength(4);
    expect(d.k02.lines).toHaveLength(6);
    expect(d.k01.file).toBe('ch5/daozhi-rescue/01-sword-cloud-sea.jpg');
    expect(d.k02.file).toBe('ch5/daozhi-rescue/02-soul-pill.jpg');
  });

  it('模式解析：正式默认 MP4(video)，显式参数 > localStorage > 常量，非法值回退默认', () => {
    const oldLs = globalThis.localStorage;
    const store = {};
    globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
    try {
      expect(ESCORT_DEFAULT_MODE).toBe('video');
      expect(resolveEscortMode(undefined)).toBe('video');
      expect(resolveEscortMode('bad-value')).toBe('video');
      store['wulai:escortMode'] = 'montage';
      expect(resolveEscortMode(undefined)).toBe('montage');
      expect(resolveEscortMode('video')).toBe('video'); // 显式参数优先于 localStorage
    } finally {
      if (oldLs === undefined) delete globalThis.localStorage;
      else globalThis.localStorage = oldLs;
    }
  });

  it('蒙太奇时间轴纯函数确定性：交叉淡化窗口双层且透明度互补，镜头单调推进，8s 后结束', () => {
    const shot1Start = FLIGHT_SHOT_DUR - FLIGHT_CROSSFADE;
    const a = flightTimelineAt(0);
    expect(a.layers).toHaveLength(1);
    expect(a.layers[0].shotIndex).toBe(0);
    expect(a.done).toBe(false);

    const mid = flightTimelineAt(shot1Start + FLIGHT_CROSSFADE / 2);
    expect(mid.layers).toHaveLength(2);
    const alphaSum = mid.layers.reduce((s, l) => s + l.alpha, 0);
    expect(alphaSum).toBeCloseTo(1, 3);

    const late = flightTimelineAt(ESCORT_FLIGHT_TOTAL - 0.1);
    expect(late.done).toBe(false);
    expect(late.layers[late.layers.length - 1].shotIndex).toBe(1);
    expect(late.layers[late.layers.length - 1].alpha).toBeCloseTo(1, 3);
    expect(flightTimelineAt(ESCORT_FLIGHT_TOTAL + 0.01).done).toBe(true);

    // 两次采样同一 t 完全一致（录制成片/随机抽帧不跳帧）
    expect(flightTimelineAt(2.345)).toEqual(flightTimelineAt(2.345));
    expect(flightTimelineAt(6.0).layers[0].cam.zoom).toBeGreaterThan(1.05);
  });

  it('cutsceneStore onSlideEnter 只在进入该槽位时触发一次，同图翻句不重复触发', () => {
    resetStory();
    if (cutscene.active) finishCutscene();
    const enter0 = vi.fn();
    const enter1 = vi.fn();
    const done = vi.fn();
    const ok = startCutscene({
      id: 'test-on-enter', title: 't', force: true,
      slides: [
        { file: 'ch5/daozhi-rescue/01-sword-cloud-sea.jpg', src: '/x.jpg', lines: [{ text: 'a' }, { text: 'b' }] },
        { file: 'ch5/daozhi-rescue/02-soul-pill.jpg', src: '/y.jpg', onEnter: enter1, lines: [{ text: 'c' }] },
      ],
      onDone: done,
    });
    expect(ok).toBe(true);
    expect(enter1).not.toHaveBeenCalled();
    advanceCutscene(); // 同图翻第 2 句
    expect(enter1).not.toHaveBeenCalled();
    advanceCutscene(); // 切到第 2 张图 → 触发 onEnter
    expect(enter1).toHaveBeenCalledTimes(1);
    advanceCutscene(); // 播完结束
    expect(done).toHaveBeenCalledTimes(1);
    expect(cutscene.active).toBe(false);
    resetStory();
  });

  it('无 DOM 环境 startDaozhiEscortSequence 原样回退：立即发药、22 句全播、立牌结束撤下', () => {
    const grant = vi.fn();
    const stands = [];
    resetStory();
    startDaozhiEscortSequence({
      mode: 'montage',
      lines: buildEscortAllLines(),
      grantPill: grant,
      setDaozhiStand: (on) => stands.push(on),
    });
    expect(grant).toHaveBeenCalledTimes(1); // 非 DOM 原行为立即发药
    expect(stands[0]).toBe(true);
    expect(story.talkId).toBeTruthy();
    let guard = 0;
    while (story.talkId && guard++ < 40) advanceTalk();
    expect(story.talkId).toBe('');
    expect(stands[stands.length - 1]).toBe(false);
    resetStory();
  });

  it('地图未加载完就跳过整场：DOM 剧情立即进 3D 尾段不被地图 Promise 阻塞，地图晚到也绝不补开图卡或重复尾段', async () => {
    const grant = vi.fn();
    const stands = [];
    const done = vi.fn();
    let resolveMap;
    const mapPromise = new Promise((r) => { resolveMap = r; });
    resetStory();
    if (cutscene.active) finishCutscene();

    startDaozhiEscortSequence({
      forceReady: true,
      mode: 'montage',
      lines: buildEscortAllLines(),
      mapPromise,
      grantPill: grant,
      setDaozhiStand: (on) => stands.push(on),
      onDone: done,
    });
    const { finishFlightOverlay } = await import('../story/escortFlightOverlayStore');
    // 地图还没好时立刻跳过整场
    finishFlightOverlay({ action: 'skipAll' });
    // 不等地图 resolve 就已经进入 3D 尾段对话（DOM 不卡地图加载）
    expect(cutscene.active).toBe(false);
    expect(story.talkId).toBeTruthy();
    expect(story.talkId).not.toBe('__cutscene__');
    expect(story.text).toContain('姑奶奶');
    resolveMap('map');
    await mapPromise;
    await new Promise((r) => setTimeout(r, 0));

    expect(cutscene.active).toBe(false); // 地图晚到后也绝不补开 K01 图卡
    expect(story.talkId).toBeTruthy();
    expect(story.talkId).not.toBe('__cutscene__');
    expect(story.text).toContain('姑奶奶');
    expect(grant).toHaveBeenCalledTimes(1);

    while (story.talkId && grant.mock.calls.length >= 1) {
      // 播完全部尾段句（advanceTalk 在 inputGuard 清空后可用）
      const before = story.talkId + story.text;
      advanceTalk();
      if (story.talkId === before) break;
      if (done.mock.calls.length > 0) break;
    }
    expect(done).toHaveBeenCalledTimes(1);
    expect(stands[stands.length - 1]).toBe(false);
    resetStory();
  });
});
