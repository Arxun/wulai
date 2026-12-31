import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('原生 App 默认锁横屏且无旋转按钮，手机网页保留默认横屏与旋转按钮', () => {
  it('App.jsx：isNativeAppShell 原生壳强制 viewRotation=0 且不渲染 MobileRotateFab；网页版仍默认 90° 横屏并保留旋转按钮', () => {
    const app = fs.readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('isNativeAppShell');
    expect(app).toContain('!nativeApp && initialMode === \'game\' && gameMobile.active && isPortraitViewport() ? 90 : 0');
    expect(app).toContain('{!nativeApp && <MobileRotateFab');
    // 网页版竖屏自动摆正为横屏逻辑仍在
    expect(app).toContain('setViewRotation(portrait ? 90 : 0);');
  });

  it('安卓原生清单锁横屏 sensorLandscape', () => {
    const manifest = fs.readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
    expect(manifest).toContain('android:screenOrientation="sensorLandscape"');
  });

  it('iOS Info.plist 与 ViewController 只允许横屏，启动即横屏并隐藏状态栏与 Home 条', () => {
    const plist = fs.readFileSync('ios/App/App/Info.plist', 'utf8');
    expect(plist).not.toContain('<string>UIInterfaceOrientationPortrait</string>');
    expect(plist).toContain('<string>UIInterfaceOrientationLandscapeLeft</string>');
    expect(plist).toContain('<string>UIInterfaceOrientationLandscapeRight</string>');
    const ad = fs.readFileSync('ios/App/App/AppDelegate.swift', 'utf8');
    expect(ad).toContain('override var supportedInterfaceOrientations: UIInterfaceOrientationMask');
    expect(ad).toContain('return .landscape');
    expect(ad).toContain('override var prefersHomeIndicatorAutoHidden: Bool');
  });

  it('iOS 云端工作流产出真机 iphoneos 包（非模拟器）并附 Sideloadly 图文教程', () => {
    const wf = fs.readFileSync('.github/workflows/build-ios.yml', 'utf8');
    expect(wf).toContain('-sdk iphoneos');
    expect(wf).toContain('-destination \'generic/platform=iOS\'');
    expect(wf).toContain('0x32'); // LC_BUILD_VERSION 平台校验，防止混入模拟器架构
    expect(wf).toContain('tools/ios/build_sideload_guide.py');
    expect(wf).toContain('iOS-Install-Guide.html');
    expect(wf).toContain('keystroke Right using command down'); // 模拟器截图转横屏
  });

  it('Sideloadly 图文教程生成器可生成独立中文 HTML 并包含存档保护提醒', async () => {
    const { execFileSync } = await import('node:child_process');
    const out = '/tmp/wulai-test-sideload-guide.html';
    execFileSync('python3', ['tools/ios/build_sideload_guide.py', '--version', '1.0.8', '--out', out]);
    const html = fs.readFileSync(out, 'utf8');
    expect(html).toContain('wulai-1.0.8.ipa');
    expect(html).toContain('Sideloadly');
    expect(html).toContain('VPN与设备管理');
    expect(html).toContain('开发者模式');
    expect(html).toContain('不要卸载');
    expect(html).toContain('<style>');
  });
});
