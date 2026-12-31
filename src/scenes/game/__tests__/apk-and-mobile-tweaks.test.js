import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getQualityMode, setQualityMode, subscribeQualityMode, getGamePerf, setGamePerfMobile } from '../config/perf';
import { moveAxis } from '../../../lib/hooks/useKeyboard';
import { setAnalogMove, clearAnalogMove, mobileKeys } from '../mobile/mobileInputStore';
import { summonVehicleToPlayer, isSu7AllowedMap, placeSu7At, vehicle } from '../vehicles/runtime';
import { grantSu7, hasSu7, resetRide } from '../story/ride';
import { resetCombat, combat } from '../stores/combatStore';
import { enterMap, setMapId } from '../maps/registry';

describe('APK 图标/画质/章节封面/漂移/召唤车/教程防误关契约', () => {
  afterEach(() => {
    clearAnalogMove();
    mobileKeys.clear();
    resetCombat();
    resetRide();
    try { globalThis.localStorage?.removeItem('wulai.quality-mode.v1'); } catch { /* 忽略 */ }
    vi.unstubAllGlobals();
    setGamePerfMobile(false);
    setMapId('banshan');
    vehicle.inCar = false;
  });

  it('App 图标：自绘「武+来」徽章已生成到安卓全密度 mipmap，背景为墨蓝非默认白', () => {
    for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
      for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
        const p = `android/app/src/main/res/mipmap-${d}/${name}`;
        expect(fs.existsSync(p)).toBe(true);
        expect(fs.statSync(p).size).toBeGreaterThan(500);
      }
    }
    const bg = fs.readFileSync('android/app/src/main/res/values/ic_launcher_background.xml', 'utf8');
    expect(bg).toContain('#16202b');
    // 启动图也已替换为自绘徽章而非 Capacitor 默认图
    expect(fs.statSync('android/app/src/main/res/drawable/splash.png').size).toBeGreaterThan(2000);
    // 原生工程配置横屏与中文名
    const manifest = fs.readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
    expect(manifest).toContain('android:screenOrientation="sensorLandscape"');
    expect(manifest).toContain('configChanges');
  });

  it('画质档：原生离线壳（?nativeapp=1 / Capacitor）默认高清（dpr[1,1.85] 对标 K50~K70、阴影1024、贴图2048）；手机浏览器默认流畅', async () => {
    // 模拟原生离线壳
    const store = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
    vi.stubGlobal('window', { location: { search: '?nativeapp=1' } });
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Mobile', maxTouchPoints: 5 });
    setGamePerfMobile(true);
    expect(getQualityMode()).toBe('high');
    let p = getGamePerf();
    expect(p.dpr).toEqual([1, 1.85]);
    expect(p.shadowMapSize).toBe(1024);
    expect(p.textureMaxSize).toBe(2048);

    // 切到流畅并通知订阅
    let notified = null;
    const unsub = subscribeQualityMode((m) => { notified = m; });
    setQualityMode('low');
    expect(notified).toBe('low');
    expect(getQualityMode()).toBe('low');
    p = getGamePerf();
    expect(p.dpr).toEqual([1, 1]);
    expect(p.shadowMapSize).toBe(512);
    expect(p.textureMaxSize).toBe(1024);
    unsub();

    // 手机浏览器（非原生壳、无历史手动设置）默认流畅；已手动存过档位时读取存储一致
    expect(store.get('wulai.quality-mode.v1')).toBe('low');
    vi.stubGlobal('window', { location: { search: '' } });
    const freshPerf = await import('../config/perf.js?fresh-mobile-default=1');
    store.clear();
    freshPerf.setGamePerfMobile(true);
    expect(freshPerf.getQualityMode()).toBe('low');
    setGamePerfMobile(false);
  });

  it('章节过场图最短展示时长 1.8 秒（避免本地秒加载一闪而过像删了过场图）', () => {
    const src = fs.readFileSync('src/scenes/game/stores/gameLoadingStore.js', 'utf8');
    expect(src).toContain('const PLATE_MIN_MS = 1800;');
    expect(src).toContain('state.plateSrc ? PLATE_MIN_MS : MIN_VISIBLE_MS');
    // 10 张章节图仍在 public/props/zhangjie
    const imgs = fs.readdirSync('public/props/zhangjie').filter((f) => f.endsWith('.jpg'));
    expect(imgs.length).toBe(10);
  });

  it('开车漂移仅在按住 Shift / 手机漂移键时发生：单推模拟摇杆方向 drift 为 false，按住 ShiftRight 才 true', () => {
    const playerSrc = fs.readFileSync('src/scenes/game/hero/Player.jsx', 'utf8');
    // 车内自动漂移特判必须已删除
    expect(playerSrc).not.toContain('inCar && iy > 0 && ix !== 0 && prevSpeed > DRIFT_MIN_SPEED');
    expect(playerSrc).toContain('let driftKey = kbAxis.drift');

    // 模拟摇杆轻推斜方向（模拟手指一滑）：drift=false，但方向分量正常给出
    setAnalogMove(0.2, 0.98);
    const axisAnalog = moveAxis(new Set());
    expect(axisAnalog.drift).toBe(false);
    expect(Math.hypot(axisAnalog.x, axisAnalog.y)).toBeCloseTo(1, 5);

    // 手机「漂」键按住（写入 mobileKeys ShiftRight）：drift=true
    mobileKeys.add('ShiftRight');
    expect(moveAxis(new Set()).drift).toBe(true);
    mobileKeys.delete('ShiftRight');
    expect(moveAxis(new Set()).drift).toBe(false);
    // PC 键盘 ShiftLeft 也 true
    expect(moveAxis(new Set(['KeyW', 'ShiftLeft'])).drift).toBe(true);
    expect(moveAxis(new Set(['KeyW', 'KeyD'])).drift).toBe(false);
  });

  it('召唤车辆到新地图身边空地：户外山路（松间石阶）可跨图召唤到 5m 内立即可上车；禁车图（半山居）明确拒绝', async () => {
    resetCombat();
    resetRide();
    expect(hasSu7()).toBe(false);
    expect(summonVehicleToPlayer(0, 0, 0)).toBe(false); // 未拥有车拒绝

    grantSu7();
    expect(hasSu7()).toBe(true);
    // 松间石阶允许开车（跨图召唤场景）
    await enterMap('songjie', { place: true });
    expect(isSu7AllowedMap('songjie')).toBe(true);
    // 故意把车先留在别的坐标（模拟留在上一张图原地），且 vehicle.ready=false 也能召唤落位
    placeSu7At(120, 120, 0);
    vehicle.ready = false;
    vehicle.inCar = false;
    const px = 0, pz = 0;
    // 用玩家出生点附近安全坐标
    const mapMod = await (await import('../maps/registry')).MAPS.songjie.load();
    const sx = (mapMod.default || mapMod).SPAWN[0];
    const sz = (mapMod.default || mapMod).SPAWN[1];
    const ok = summonVehicleToPlayer(sx, sz, 0.3);
    expect(ok).toBe(true);
    expect(Number.isFinite(vehicle.carX) && Number.isFinite(vehicle.carZ)).toBe(true);
    const dist = Math.hypot(vehicle.carX - sx, vehicle.carZ - sz);
    expect(dist).toBeLessThanOrEqual(5.0); // 在上车交互距离内
    expect(dist).toBeGreaterThanOrEqual(2.0); // 不压玩家身上
    expect(vehicle.near).toBe(true); // near 立即为 true，关菜单即可上车
    expect(Number.isFinite(vehicle.carGroundY)).toBe(true); // 贴地高度已算出

    // 禁车图（半山居屋内）保留禁车，返回 false 并给提示
    setMapId('banshan');
    expect(isSu7AllowedMap('banshan')).toBe(false);
    expect(summonVehicleToPlayer(0, 0, 0)).toBe(false);
    expect(combat.toast).toContain('户外山路');
  });

  it('操作介绍弹窗（TutorialModal）带 3 秒墙钟倒计时锁，倒计时内按钮禁用且 Esc/F/Enter 被吞掉防漏给系统菜单', () => {
    const src = fs.readFileSync('src/scenes/game/ui/TutorialModal.jsx', 'utf8');
    expect(src).toContain('remainRef');
    expect(src).toContain('unlockAt = Date.now() + 3000');
    expect(src).toContain('disabled={remain > 0}');
    expect(src).toContain('if (remainRef.current <= 0 && !e.repeat) closeTutorial();');
    // portal 挂回旋转容器而不是 document.body 脱离旋转
    expect(src).toContain(".mobile-view-rotator");
    expect(src).toContain('onClick={(e) => e.stopPropagation()}');
  });

  it('系统菜单 SystemMenu 提供画质切换与召唤车辆入口', () => {
    const src = fs.readFileSync('src/scenes/game/SystemMenu.jsx', 'utf8');
    expect(src).toContain('召唤车辆');
    expect(src).toContain('summonVehicleToPlayer');
    expect(src).toContain('sys-quality-btn');
    expect(src).toContain("setQualityMode('high')");
    expect(src).toContain("setQualityMode('low')");
  });


  it('原生全屏沉浸去白边（挖孔铺满+隐藏状态/导航栏+深色窗底）、左栏属性可上下滚、地图名牌不换行、手机捡药不提Q', () => {
    const mainJava = fs.readFileSync('android/app/src/main/java/com/arxun/wulai/MainActivity.java', 'utf8');
    expect(mainJava).toContain('WindowCompat.setDecorFitsSystemWindows(w, false)');
    expect(mainJava).toContain('LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS');
    expect(mainJava).toContain('controller.hide(WindowInsetsCompat.Type.systemBars())');
    expect(mainJava).toContain('getBridge().getWebView().setBackgroundColor');
    const styles = fs.readFileSync('android/app/src/main/res/values/styles.xml', 'utf8');
    expect(styles).toContain('<item name="android:windowBackground">#141c26</item>');
    expect(styles).not.toContain('Theme.AppCompat.Light');

    const css = fs.readFileSync('src/scenes/game/ui/gameUi.css', 'utf8');
    expect(css).toMatch(/\.sysmenu \.paper-doll-card\s*\{[^}]*overflow-y:\s*auto/);
    const hudCss = fs.readFileSync('src/scenes/game/ui/heroHud.css', 'utf8');
    expect(hudCss).toMatch(/\.hud-left \.hud-map\s*\{[^}]*white-space:\s*nowrap/);
    expect(hudCss).toMatch(/\.hud-left \.hud-map__name\s*\{[^}]*white-space:\s*nowrap/);
    const store = fs.readFileSync('src/scenes/game/stores/combatStore.js', 'utf8');
    expect(store).toContain("combat.quickPot === pot.id && !isGamePerfMobile()");
  });

});
