import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('手机 1-4/5-8 切页轮盘、弱网立绘/图片加载与直达首图优化契约', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('SkillDock 切页数学与按钮契约：第 1 页槽 0–3 角标 1–4，切到第 2 页槽 4–7 角标 5–8，切换键在弧顶 switchPos', () => {
    const src = fs.readFileSync('src/scenes/game/mobile/MobileSkillDock.jsx', 'utf8');
    expect(src).toContain('const globalIdx = page * 4 + i;');
    expect(src).toContain('setPage((p) => (p === 0 ? 1 : 0))');
    expect(src).toContain("page === 0 ? '1-4' : '5-8'");
    expect(src).toContain('pos: layout.orbit[i]');
    expect(src).toContain('style={{ left: layout.switchPos.left, top: layout.switchPos.top');
    // 未习得点击静默，不弹「尚未习得」toast 刷屏
    expect(src).not.toContain('尚未习得`');
  });

  it('Stand.jsx 立牌贴图带 WebP 重试与原 PNG 回退，不进无限 Suspense；Dialogue 头像 onError 回退原图', () => {
    const standSrc = fs.readFileSync('src/scenes/game/story/Stand.jsx', 'utf8');
    expect(standSrc).toContain('standTextureUrl');
    expect(standSrc).toContain('tryPng');
    expect(standSrc).toContain('tryWebpRetry');
    expect(standSrc).toContain('Math.atan2(camera.position.x - _v.x, camera.position.z - _v.z)');
    expect(standSrc).not.toContain('useTexture(');

    const dlg = fs.readFileSync('src/scenes/game/story/Dialogue.jsx', 'utf8');
    expect(dlg).toContain('avatarThumb(view.talk.portrait)');
    expect(dlg).toContain('onError=');
  });

  it('纸娃娃 CharacterPaperDoll 用共享 useGLTF 缓存（不另起 loader 重复下 5.8MB）且有透明 WebP 2D 即时立绘，文件已存在', () => {
    const src = fs.readFileSync('src/scenes/game/ui/ItemPreview3D.jsx', 'utf8');
    expect(src).toContain('useGLTF(HERO_RIG_MODEL, false, true)');
    expect(src).toContain('char-paper-stand-instant');
    expect(src).not.toContain('new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(HERO_RIG_MODEL)');
    const webp = fs.statSync('public/portrait-stands/xiaowu/stand.webp');
    expect(webp.size).toBeGreaterThan(5000);
    expect(webp.size).toBeLessThan(100000); // 控制在百 KB 内（实测 ~39KB），秒开
  });

  it('SU7 跑车不再每张图开局无条件预取：只在黄山/领车后退图且延时让当前图优先下载；preloadImage 带 CORS 且暖 webp', () => {
    const idle = fs.readFileSync('src/scenes/game/IdleDeferredLoad.jsx', 'utf8');
    expect(idle).toContain("curMapId === 'huangshan'");
    expect(idle).toContain('if (!needCar) return undefined;');
    expect(idle).toContain('}, 2200);');
    // 不再一挂载立刻同步 prefetchSu7 两次
    const mountIdx = idle.indexOf('const timer = setTimeout');
    const firstPrefetch = idle.indexOf('prefetchSu7()');
    expect(firstPrefetch).toBeGreaterThan(mountIdx);

    const pre = fs.readFileSync('src/scenes/home/preloadGame.js', 'utf8');
    expect(pre).toContain("link.crossOrigin = 'anonymous'");
    expect(pre).toContain('standTextureUrl(path)');
  });

  it('手机横屏菜单矮容器优化规则存在：顶部单行、分类标签单行、隐藏键盘提示、立绘即时兜底、切换键圆形样式', () => {
    const css = fs.readFileSync('src/scenes/game/ui/gameUi.css', 'utf8');
    expect(css).toContain('@container (max-height: 480px)');
    expect(css).toContain('.skill-switch-btn');
    expect(css).toContain('.skill-switch-range');
    expect(css).toMatch(/\.sysmenu \.paper-tabs\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(css).toMatch(/\.sysmenu \.paper-bag-mid > \.paper-tip\s*\{[^}]*display:\s*none/);
    expect(css).toMatch(/\.sysmenu \.paper-head\s*\{[^}]*flex-wrap:\s*nowrap/);

    // 存档卡地名行禁止纵向压缩（曾带 overflow:hidden 被压成 8px 高只露半截字）
    expect(css).toContain('.paper-save-card > * { flex-shrink: 0;');
    expect(css).toMatch(/\.sysmenu \.paper-save-card__place\s*\{[^}]*line-height:\s*16px/);
  });

  it('URL 直达（story=starplate / drill+map）initialBootMapId 指向目标图，GameScene 直接 enterMap 该图不再先挂半山居', async () => {
    vi.stubGlobal('window', { location: { search: '?mode=game&story=starplate' } });
    vi.resetModules();
    let mod = await import('../story/chapter1');
    expect(mod.initialBootMapId()).toBe('ch6-outer');

    vi.stubGlobal('window', { location: { search: '?mode=game&drill=1&map=ch5-market-a' } });
    vi.resetModules();
    mod = await import('../story/chapter1');
    expect(mod.initialBootMapId()).toBe('ch5-market-a');

    const gs = fs.readFileSync('src/scenes/game/GameScene.jsx', 'utf8');
    expect(gs).toContain('const bootMap = initialBootMapId()');
    expect(gs).toContain('enterMap(bootMap)');
  });


  it('微信生存加固：全局不开启 THREE.Cache（防跨图内存无限驻留），主角与怪物模型接贴图尺寸封顶', () => {
    const mainSrc = fs.readFileSync('src/main.jsx', 'utf8');
    expect(mainSrc).not.toContain('THREE.Cache.enabled = true');
    expect(fs.readFileSync('src/scenes/game/hero/RiggedXiaowu.jsx', 'utf8')).toContain('capGltfTextures(gltf.scene');
    expect(fs.readFileSync('src/scenes/game/monsters/monsterRig.js', 'utf8')).toContain('capGltfTextures(gltf.scene');
    const previewSrc = fs.readFileSync('src/scenes/game/ui/ItemPreview3D.jsx', 'utf8');
    expect(previewSrc).toContain('preferFlat2DPreview()');
    expect(previewSrc).toContain('webglcontextlost');
  });

  it('capGltfTextures 把 4096×4096 贴图重采样到 1024×1024（显存 ~89MB→~5MB）且幂等只压一次', async () => {
    const THREE = await import('three');
    const { capGltfTextures, preferFlat2DPreview } = await import('../../../lib/three/capGltfTextures');
    const origDoc = globalThis.document;
    let drawCalls = 0;
    globalThis.document = {
      createElement: () => ({
        width: 0, height: 0,
        getContext: () => ({ drawImage: () => { drawCalls += 1; } }),
      }),
    };
    try {
      const tex = new THREE.Texture({ width: 4096, height: 4096 });
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      const root = new THREE.Group();
      root.add(mesh);

      const n1 = capGltfTextures(root, 1024);
      expect(n1).toBe(1);
      expect(tex.image.width).toBe(1024);
      expect(tex.image.height).toBe(1024);
      // 第二次跑不再重复压同一张纹理
      const n2 = capGltfTextures(root, 1024);
      expect(n2).toBe(0);
      expect(drawCalls).toBe(1);
      tex.dispose();
      mat.dispose();
    } finally {
      if (origDoc === undefined) delete globalThis.document;
      else globalThis.document = origDoc;
    }
  });

  it('手机微信（iPhone/Android UA）走 2D 立绘与 1024 贴图封顶；电脑微信窗口与桌面走 PC 逻辑', async () => {
    const { preferFlat2DPreview, textureMaxSizeForDevice } = await import('../../../lib/three/capGltfTextures');
    const cases = [
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.49', true, 1024],
      ['Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 MicroMessenger/8.0.49 Mobile Safari/537.36', true, 1024],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) MicroMessenger/3.9.5 WindowsWechat', false, 2048],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36', false, 2048],
    ];
    for (const [ua, flat, maxT] of cases) {
      vi.stubGlobal('navigator', { userAgent: ua, platform: ua.includes('iPhone') ? 'iPhone' : 'other', maxTouchPoints: flat ? 5 : 0 });
      vi.stubGlobal('window', { location: { search: '' }, innerWidth: flat ? 390 : 1440, matchMedia: () => ({ matches: flat }) });
      expect(preferFlat2DPreview()).toBe(flat);
      expect(textureMaxSizeForDevice()).toBe(maxT);
      vi.unstubAllGlobals();
    }
  });



  it('普攻永远只属于右下大按钮：localStorage 旧配置带 attack 也自动清洗，指定接口拒绝 attack 入槽', async () => {
    const map = new Map();
    globalThis.localStorage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
    try {
      map.set('wulai.mobile-skill-slots.v1', JSON.stringify(['heavy', 'whirl', 'attack', 'wulai']));
      const mod = await import('../mobile/mobileSkillSlots.js');
      mod.resetMobileSkillSlots();
      // reset 后重设含 attack 的旧配置
      map.set('wulai.mobile-skill-slots.v1', JSON.stringify(['heavy', 'whirl', 'attack', 'wulai']));
      // 重新加载模块以读取新 localStorage
      const { vi: _v } = await import('vitest');
      void _v;
      const fresh = await import('../mobile/mobileSkillSlots.js?fresh=1');
      expect(fresh.getMobileSkillSlots()).not.toContain('attack');
      expect(fresh.getMobileSkillSlots()).toHaveLength(8);
      expect(fresh.getMobileSkillSlots()[3]).toBe('wulai'); // 原第 4 格合法配置保留，被污染的 attack 换成非普攻技能

      expect(fresh.assignSkillToSlot(0, 'attack').ok).toBe(false);
      expect(fresh.setMobileSkillSlot(2, 'attack').ok).toBe(false);
      expect(fresh.getMobileSkillSlots()).not.toContain('attack');

      const pickerHtml = (await import('react-dom/server')).renderToString(
        (await import('react')).default.createElement(mod.default || (await import('../ui/MobileSlotPicker.jsx')).default, { kind: 'skill', poolId: 'attack' })
      );
      expect(pickerHtml).toContain('普攻固定位置');
      expect(pickerHtml).not.toContain('paper-place-btn');
    } finally {
      delete globalThis.localStorage;
    }
  });

  it('切换键 CSS 具备 pointer-events: auto（不被父容器 none 穿透到画布）', () => {
    const css = fs.readFileSync('src/scenes/game/ui/gameUi.css', 'utf8');
    expect(css).toMatch(/\.skill-switch-btn\s*\{[^}]*pointer-events:\s*auto/);
    expect(css).toContain('.mobile-combat-cluster--dock .skill-switch-btn { pointer-events: auto; }');
  });

});
