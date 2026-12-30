import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  beginGameLoad,
  resetGameLoad,
  dismissGameLoadOverlay,
  markGameLoadCriticalReady,
  getGameLoadingState,
} from '../stores/gameLoadingStore';

describe('微信开局防黑屏与带宽释放契约', () => {
  afterEach(() => {
    resetGameLoad();
  });

  it('首帧未画出前点「跳过」不撤遮罩、只更新进度与提示；首帧就绪后局中点跳过可立即收', () => {
    resetGameLoad();
    beginGameLoad();
    expect(getGameLoadingState().phase).toBe('loading');
    expect(getGameLoadingState().show).toBe(true);

    // 首次进图背后还是空画布：点跳过绝不撤掉遮罩
    dismissGameLoadOverlay();
    let st = getGameLoadingState();
    expect(st.phase).toBe('loading');
    expect(st.show).toBe(true);
    expect(st.progress).toBeGreaterThanOrEqual(88);
    expect(st.statusHint).toContain('加急加载');

    // 首帧画出来后标记 criticalReady，再开局（局中换图）时点击跳过立即放行
    markGameLoadCriticalReady();
    beginGameLoad();
    dismissGameLoadOverlay();
    st = getGameLoadingState();
    expect(st.criticalReady).toBe(true);
    expect(st.progress).toBe(100);
  });

  it('加载遮罩与旋转/容器在 App 同步挂载（不包 lazy Suspense），GameModeUi 不再重复挂遮罩', () => {
    const app = fs.readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain("import GameLoadingOverlay from './scenes/game/GameLoadingOverlay';");
    expect(app).toContain("import MobileViewRotator from './scenes/game/mobile/MobileViewRotator';");
    expect(app).toContain("import MobileGameFrame from './scenes/game/mobile/MobileGameFrame';");
    expect(app).toContain('{isGame && <GameLoadingOverlay />}');
    expect(app).not.toContain("const MobileViewRotator = lazy(");

    const gm = fs.readFileSync('src/scenes/game/GameModeUi.jsx', 'utf8');
    expect(gm).not.toContain('GameLoadingOverlay');
    // 加载期底色不再是纯黑 #0a0c10，而是墨蓝渐变
    const css = fs.readFileSync('src/App.css', 'utf8');
    const idx = css.indexOf('.game-load {');
    expect(css.slice(idx, idx + 320)).toContain('radial-gradient');
  });

  it('序言 Opening 不再一次性并发预载 14 张图，含在途下载取消与「加载完再切上屏」保护', () => {
    const src = fs.readFileSync('src/scenes/home/Opening.jsx', 'utf8');
    expect(src).not.toContain('for (const item of OPENING_SLIDES)');
    expect(src).toContain('cancelAll');
    expect(src).toContain('abortImg');
    expect(src).toContain('BLANK_GIF');
    expect(src).toContain('im.onload = () =>');
    expect(src).toContain('setShownSrc(target)');
    // 新图就绪才启动当前张停留计时
    expect(src).toContain('if (!shownReady) return undefined;');
  });

  it('序言与章节图已本地压缩减重（总字节大幅低于原始 8.8MB）且文件齐全可读', () => {
    const dirs = ['public/home/opening', 'public/props/zhangjie'];
    let total = 0;
    let count = 0;
    for (const d of dirs) {
      for (const f of fs.readdirSync(d)) {
        if (f.endsWith('.jpg')) {
          total += fs.statSync(`${d}/${f}`).size;
          count += 1;
        }
      }
    }
    expect(count).toBe(28); // 18 张序言 + 10 张章节封面
    expect(total).toBeLessThan(4.5 * 1024 * 1024); // 优化后合计 ~3.86MB，原为 ~8.83MB
  });

  it('未学内功时不预载 1.8MB 内功特效包，避免开局抢带宽', () => {
    const src = fs.readFileSync('src/scenes/game/skills/buff/InnerBuffBridge.jsx', 'utf8');
    expect(src).toContain('INNER_BUFF_SKILLS.some');
    expect(src).toContain('anyInnerLearned ? setTimeout');
  });
});
