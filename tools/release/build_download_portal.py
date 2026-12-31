#!/usr/bin/env python3
"""生成「武来 · 下载与在线入口汇总页」与可直接在浏览器阅读的 iOS 自签图文教程到 public/download/。

纯标准库（不需要 Pillow），供本地与 GitHub 网页发版工作流在 vite build 前调用：
  python3 tools/release/build_download_portal.py

产物（由 Vite 构建时随 public/ 拷入 dist/，发布在 https://arxun.github.io/wulai/download/）：
  public/download/index.html      -> https://arxun.github.io/wulai/download/
  public/download/ios-guide.html  -> https://arxun.github.io/wulai/download/ios-guide.html
"""
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_guide_builder():
    spec = importlib.util.spec_from_file_location('sideload_guide', ROOT / 'tools/ios/build_sideload_guide.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build_html


def build_portal(version: str) -> str:
    v = version
    base = f'https://github.com/Arxun/wulai/releases/download/v{v}'
    guide_url = f'./ios-guide.html?v={v}'

    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>武来 · 在线试玩与离线包下载</title>
<meta name="description" content="《武来》官方下载汇总：在线网页试玩、Windows / Mac 电脑离线包、Android 安卓 APK、iOS 安装包与自签教程。">
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  :root {{
    --bg: #10161e;
    --panel: rgba(25, 32, 42, 0.88);
    --gold: #d2b37a;
    --gold-bright: #f3d99e;
    --gold-dim: rgba(210, 179, 122, 0.3);
    --text: #efe7d6;
    --muted: rgba(239, 231, 214, 0.66);
    --ink-red: #a53626;
  }}
  html {{ background: var(--bg); -webkit-text-size-adjust: 100%; }}
  body {{
    min-height: 100vh;
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    line-height: 1.65;
    background:
      radial-gradient(ellipse 60% 42% at 15% 8%, rgba(72, 56, 30, 0.26), transparent 65%),
      radial-gradient(ellipse 55% 40% at 88% 20%, rgba(45, 70, 90, 0.25), transparent 70%),
      linear-gradient(180deg, #131a24 0%, #0e131a 100%);
    padding: 28px 16px 56px;
  }}
  .wrap {{ max-width: 980px; margin: 0 auto; }}

  /* 顶部标题 */
  .hero {{ text-align: center; padding: 18px 0 24px; position: relative; }}
  .hero .crest {{
    display: inline-flex; align-items: center; justify-content: center;
    width: 58px; height: 58px; border: 1.5px solid var(--gold); border-radius: 8px;
    color: var(--gold-bright); font-family: "Songti SC", "STSong", serif; font-size: 28px;
    background: rgba(165, 54, 38, 0.16); box-shadow: 0 0 28px rgba(210, 179, 122, 0.12);
    margin-bottom: 14px; letter-spacing: 0;
  }}
  .hero h1 {{
    font-family: "Songti SC", "STSong", "Noto Serif SC", serif;
    font-size: clamp(36px, 6vw, 54px); font-weight: 600; letter-spacing: 0.32em; text-indent: 0.32em;
    color: #f7efe0;
  }}
  .hero .creed {{ margin-top: 6px; color: var(--gold); letter-spacing: 0.32em; font-size: 13px; }}
  .hero .ver-pill {{
    display: inline-flex; align-items: center; gap: 8px; margin-top: 16px;
    padding: 4px 14px; border-radius: 999px; border: 1px solid var(--gold-dim);
    background: rgba(210, 179, 122, 0.09); color: var(--gold-bright); font-size: 13px;
  }}
  .hero .ver-pill .dot {{ width: 7px; height: 7px; border-radius: 50%; background: #7fd28b; box-shadow: 0 0 8px #7fd28b; }}

  /* 在线试玩大卡 */
  .play-card {{
    display: flex; align-items: center; justify-content: space-between; gap: 18px; flex-wrap: wrap;
    padding: 22px 24px; margin: 6px 0 22px; border-radius: 14px;
    border: 1px solid rgba(210, 179, 122, 0.5);
    background: linear-gradient(135deg, rgba(62, 47, 24, 0.5), rgba(24, 31, 41, 0.92));
    box-shadow: 0 14px 38px rgba(0, 0, 0, 0.3);
  }}
  .play-card h2 {{ font-family: "Songti SC", serif; font-size: 21px; color: var(--gold-bright); margin-bottom: 4px; letter-spacing: 0.1em; }}
  .play-card p {{ font-size: 13.5px; color: var(--muted); max-width: 580px; }}
  .btn {{
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    padding: 11px 22px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px;
    border: 1px solid transparent; cursor: pointer; transition: transform .12s ease, background .2s ease;
    -webkit-tap-highlight-color: transparent;
  }}
  .btn:active {{ transform: scale(0.98); }}
  .btn-gold {{ background: linear-gradient(180deg, #e7cb90, #cfa965); color: #22180a; box-shadow: 0 6px 18px rgba(210, 179, 122, 0.22); }}
  .btn-gold:hover {{ background: linear-gradient(180deg, #f2d8a3, #d9b574); }}
  .btn-ghost {{ background: rgba(210, 179, 122, 0.08); color: var(--gold-bright); border-color: rgba(210, 179, 122, 0.42); }}
  .btn-ghost:hover {{ background: rgba(210, 179, 122, 0.16); }}

  .section-title {{
    display: flex; align-items: baseline; justify-content: space-between; gap: 12px;
    margin: 8px 0 12px; padding-left: 12px; border-left: 3px solid var(--gold);
  }}
  .section-title h2 {{ font-family: "Songti SC", serif; font-size: 19px; color: #f4ead6; letter-spacing: 0.08em; }}
  .section-title span {{ font-size: 12px; color: var(--muted); }}

  /* 四平台网格 */
  .grid {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }}
  .pkg {{
    position: relative; border-radius: 13px; padding: 20px 20px 18px;
    background: var(--panel); border: 1px solid var(--gold-dim);
    display: flex; flex-direction: column; gap: 10px;
    backdrop-filter: blur(4px);
  }}
  .pkg.is-rec {{ border-color: var(--gold-bright); box-shadow: 0 0 0 1px rgba(243, 217, 158, 0.25), 0 12px 32px rgba(0, 0, 0, 0.28); }}
  .pkg-head {{ display: flex; align-items: center; justify-content: space-between; gap: 10px; }}
  .pkg-badge {{
    display: inline-flex; align-items: center; justify-content: center; min-width: 44px; height: 32px; padding: 0 10px;
    border-radius: 7px; font-weight: 700; font-size: 13px; letter-spacing: 0.04em;
    background: rgba(210, 179, 122, 0.14); color: var(--gold-bright); border: 1px solid rgba(210, 179, 122, 0.32);
  }}
  .pkg h3 {{ font-size: 19px; font-weight: 700; color: #f6efe1; margin: 2px 0 0; font-family: "Songti SC", serif; letter-spacing: 0.04em; }}
  .rec-tag {{
    font-size: 11.5px; color: #1d1408; background: var(--gold-bright); border-radius: 99px; padding: 2px 10px; font-weight: 700;
    white-space: nowrap;
  }}
  .rec-tag[hidden] {{ display: none; }}
  .meta {{ display: flex; flex-wrap: wrap; gap: 6px; }}
  .tag {{ font-size: 11.5px; color: var(--gold); background: rgba(210, 179, 122, 0.08); border: 1px solid rgba(210, 179, 122, 0.22); border-radius: 4px; padding: 1px 7px; }}
  .fname {{ font-size: 12.5px; color: var(--muted); word-break: break-all; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }}
  .desc {{ font-size: 13px; color: var(--muted); line-height: 1.65; flex: 1; }}
  .desc b {{ color: #f2dfb5; font-weight: 600; }}
  .btn-row {{ display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }}
  .btn-row .btn {{ flex: 1 1 auto; font-size: 14px; padding: 10px 14px; }}
  .ios-note {{ font-size: 12px; color: #ffd79a; background: rgba(165, 88, 26, 0.14); border: 1px solid rgba(255, 196, 100, 0.25); border-radius: 6px; padding: 8px 10px; }}

  /* 预览与页脚 */
  .preview {{ margin-top: 26px; border: 1px solid rgba(210, 179, 122, 0.22); border-radius: 12px; padding: 14px 16px; background: rgba(20, 26, 35, 0.7); }}
  .preview summary {{ cursor: pointer; font-size: 14px; color: var(--gold-bright); font-weight: 600; outline: none; }}
  .shots {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 12px; }}
  .shots figure {{ margin: 0; }}
  .shots img {{ width: 100%; border-radius: 6px; border: 1px solid rgba(210, 179, 122, 0.25); display: block; aspect-ratio: 16/10; object-fit: cover; background: #0c1016; }}
  .shots figcaption {{ font-size: 11.5px; color: var(--muted); text-align: center; margin-top: 5px; }}

  footer {{ margin-top: 28px; text-align: center; font-size: 12.5px; color: rgba(239, 231, 214, 0.5); line-height: 2; }}
  footer a {{ color: var(--gold); text-decoration: none; margin: 0 8px; }}
  footer a:hover {{ text-decoration: underline; }}
  .status {{ margin-top: 10px; font-size: 12px; color: rgba(210, 179, 122, 0.75); text-align: center; min-height: 20px; }}

  @media (max-width: 720px) {{
    body {{ padding: 16px 12px 40px; }}
    .grid {{ grid-template-columns: 1fr; }}
    .pkg.is-rec {{ order: -1; }}
    .play-card {{ padding: 18px; }}
    .play-card .btn {{ width: 100%; }}
    .shots {{ grid-template-columns: 1fr; }}
    .shots img {{ aspect-ratio: auto; }}
  }}
</style>
</head>
<body>
<div class="wrap">
  <header class="hero">
    <div class="crest">武</div>
    <h1>武来</h1>
    <p class="creed">不可令山，唯可请山</p>
    <div class="ver-pill"><span class="dot"></span><span id="verLabel">最新离线版 v{v}</span></div>
  </header>

  <section class="play-card" id="playCard">
    <div>
      <h2>在线试玩 · 免下载</h2>
      <p>电脑浏览器、安卓浏览器、微信或 iPhone Safari 打开即玩（网页版首次进入需联网加载模型；手机浏览器竖屏默认转横屏，也可点「↻ 旋转」调整）。</p>
    </div>
    <a class="btn btn-gold" id="playLink" href="/wulai/">进入游戏试玩 →</a>
  </section>

  <div class="section-title">
    <h2>离线安装包下载</h2>
    <span>全十章资源内嵌 · 安装后无需联网拉模型</span>
  </div>

  <main class="grid" id="pkgGrid">
    <!-- Windows -->
    <article class="pkg" id="card-win" data-platform="win">
      <div class="pkg-head">
        <div style="display:flex;align-items:center;gap:10px"><span class="pkg-badge">WIN</span><h3>Windows 电脑版</h3></div>
        <span class="rec-tag" hidden>正在用这台设备</span>
      </div>
      <div class="meta"><span class="tag">绿色免安装</span><span class="tag">支持窗口/全屏/拖拽缩放</span><span class="tag" id="size-win">约 270.8 MB</span></div>
      <div class="fname" data-fname="win">wulai-{v}-win.zip</div>
      <p class="desc">解压<b>整个 <code>Wulai</code> 文件夹</b>后双击 <code>Wulai.exe</code>。首次若弹蓝色「Windows 已保护你的电脑」，点 <b>「更多信息」→「仍要运行」</b>（个人内测包未购商业证书的正常提示）。</p>
      <div class="btn-row">
        <a class="btn btn-gold" data-href="win" href="{base}/wulai-{v}-win.zip">下载 Windows 离线包</a>
      </div>
    </article>

    <!-- macOS -->
    <article class="pkg" id="card-mac" data-platform="mac">
      <div class="pkg-head">
        <div style="display:flex;align-items:center;gap:10px"><span class="pkg-badge">Mac</span><h3>Mac 电脑版（Apple 芯片）</h3></div>
        <span class="rec-tag" hidden>正在用这台设备</span>
      </div>
      <div class="meta"><span class="tag">M 系列芯片</span><span class="tag">F11 / Ctrl+Cmd+F 全屏</span><span class="tag" id="size-mac">约 234.1 MB</span></div>
      <div class="fname" data-fname="mac">wulai-{v}-mac.zip</div>
      <p class="desc">解压出 <code>武来.app</code> 双击即可（本包已在 Mac 实机测试）。若提示无法验证开发者，<b>右键图标 →「打开」</b>即可进入。</p>
      <div class="btn-row">
        <a class="btn btn-gold" data-href="mac" href="{base}/wulai-{v}-mac.zip">下载 Mac 离线包</a>
      </div>
    </article>

    <!-- Android -->
    <article class="pkg" id="card-android" data-platform="android">
      <div class="pkg-head">
        <div style="display:flex;align-items:center;gap:10px"><span class="pkg-badge">APK</span><h3>Android 安卓版</h3></div>
        <span class="rec-tag" hidden>正在用这台设备</span>
      </div>
      <div class="meta"><span class="tag">手机直接安装</span><span class="tag">锁横屏</span><span class="tag" id="size-android">约 125.7 MB</span></div>
      <div class="fname" data-fname="android">wulai-{v}.apk</div>
      <p class="desc">下载后点击安装即可，适配红米 K50～K70 等机型（默认高清档，系统菜单可切「流畅/高清」）。<b>若之前装过其它电脑签名的旧包，先卸载旧版再装</b>。</p>
      <div class="btn-row">
        <a class="btn btn-gold" data-href="android" href="{base}/wulai-{v}.apk">下载安卓 APK</a>
      </div>
    </article>

    <!-- iOS -->
    <article class="pkg" id="card-ios" data-platform="ios">
      <div class="pkg-head">
        <div style="display:flex;align-items:center;gap:10px"><span class="pkg-badge">iOS</span><h3>iPhone 苹果版</h3></div>
        <span class="rec-tag" hidden>正在用这台设备</span>
      </div>
      <div class="meta"><span class="tag">真机架构</span><span class="tag">锁横屏</span><span class="tag" id="size-ios">约 120.9 MB</span></div>
      <div class="fname" data-fname="ios">wulai-{v}.ipa</div>
      <p class="desc">苹果限制未签名包不能直接安装：用电脑上的免费工具 <b>Sideloadly</b> 签上你自己的 Apple ID 装进 iPhone 即可横屏离线玩（7 天到期覆盖续签，不卸载就保留存档）。</p>
      <div class="ios-note">没有电脑或嫌麻烦？iPhone 可直接点上方「进入游戏试玩」用 Safari 在线玩。</div>
      <div class="btn-row">
        <a class="btn btn-ghost" data-href="ios" href="{base}/wulai-{v}.ipa">下载 iOS .ipa</a>
        <a class="btn btn-gold" id="guideBtn" href="{guide_url}">阅读图文安装教程</a>
      </div>
    </article>
  </main>

  <details class="preview">
    <summary>查看实跑画面预览（Mac / Windows / iPhone 横屏实机渲染）</summary>
    <div class="shots">
      <figure><img id="shot-pc" loading="lazy" alt="PC 实跑画面" src="{base}/pc-win-game-screenshot.png"><figcaption>Windows 电脑版实跑</figcaption></figure>
      <figure><img loading="lazy" alt="Mac 实跑画面" src="{base}/pc-mac-game-screenshot.png"><figcaption>Mac 电脑版实跑</figcaption></figure>
      <figure><img id="shot-ios" loading="lazy" alt="iOS 横屏实跑" src="{base}/sim-home-screenshot.png"><figcaption>iPhone 16 Pro 横屏实跑</figcaption></figure>
    </div>
  </details>

  <footer>
    <div>
      <a href="https://github.com/Arxun/wulai/releases" target="_blank" rel="noopener">历史版本 Release</a>·
      <a href="https://github.com/Arxun/wulai/releases/latest" target="_blank" rel="noopener">GitHub 最新发布页</a>·
      <a href="/wulai/">网页版首页</a>
    </div>
    <div>《武来》离线包版本信息由 GitHub Releases 自动同步；内测阶段版本迭代较快，建议收藏本页，朋友每次来这里拿最新包。</div>
  </footer>
  <div class="status" id="statusLine"></div>
</div>

<script>
(function () {{
  // 1. 自动识别访客设备并置顶/高亮推荐卡片
  var ua = (navigator.userAgent || '') + ' ' + (navigator.platform || '');
  var plat = '';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) plat = 'ios';
  else if (/Android/i.test(ua)) plat = 'android';
  else if (/Mac/i.test(ua)) plat = 'mac';
  else if (/Windows|Win32|Win64/i.test(ua)) plat = 'win';
  if (plat) {{
    var card = document.getElementById('card-' + plat);
    if (card) {{
      card.classList.add('is-rec');
      var tag = card.querySelector('.rec-tag');
      if (tag) tag.hidden = false;
    }}
    if (plat === 'ios') {{
      // iPhone 用户来到汇总页时，把「在线试玩」按钮强调提示
      var playLink = document.getElementById('playLink');
      if (playLink) playLink.textContent = 'iPhone 免签名 · 立即在线试玩 →';
    }}
  }}

  // 2. 自动获取最新正式 Release 的下载地址与精确文件大小（带 10 分钟 sessionStorage 缓存，防频繁刷新撞匿名限额）
  var API_URL = 'https://api.github.com/repos/Arxun/wulai/releases?per_page=10';
  var CACHE_KEY = 'wulai.portal.latestRelease.v1';
  var statusLine = document.getElementById('statusLine');

  function applyRelease(rel) {{
    if (!rel || !rel.assets || !rel.tag_name) return false;
    var assets = rel.assets || [];
    function findBy(pred) {{ return assets.find(pred) || null; }}
    var map = {{
      win: findBy(function (a) {{ return /-win\\.zip$/.test(a.name); }}),
      mac: findBy(function (a) {{ return /-mac\\.zip$/.test(a.name); }}),
      android: findBy(function (a) {{ return /\\.apk$/.test(a.name) && a.name.indexOf('wulai') !== -1; }}),
      ios: findBy(function (a) {{ return /\\.ipa$/.test(a.name) && a.name.indexOf('wulai') !== -1; }})
    }};
    var applied = 0;
    ['win', 'mac', 'android', 'ios'].forEach(function (k) {{
      var a = map[k];
      if (a && a.browser_download_url) {{
        var link = document.querySelector('[data-href="' + k + '"]');
        if (link) link.href = a.browser_download_url;
        var fn = document.querySelector('[data-fname="' + k + '"]');
        if (fn) fn.textContent = a.name;
        var sz = document.getElementById('size-' + k);
        if (sz) sz.textContent = (a.size / 1048576).toFixed(1) + ' MB';
        applied++;
      }}
    }});
    if (applied < 3) return false; // 不完整的旧 release 不覆盖页面默认完整版本

    var tag = rel.tag_name;
    var shortVer = tag.replace(/^v/, '');
    document.getElementById('verLabel').textContent = '最新离线版 ' + tag;
    var guideBtn = document.getElementById('guideBtn');
    if (guideBtn) guideBtn.href = './ios-guide.html?v=' + encodeURIComponent(shortVer);

    // 截图若该 Release 内有同名附件，同步换成对应版本截图
    var shotMap = {{ 'shot-pc': 'pc-win-game-screenshot.png', 'shot-ios': 'sim-home-screenshot.png' }};
    Object.keys(shotMap).forEach(function (id) {{
      var s = assets.find(function (x) {{ return x.name === shotMap[id]; }});
      var el = document.getElementById(id);
      if (s && el) el.src = s.browser_download_url;
    }});
    return true;
  }}

  function fetchLatest() {{
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () {{ ctrl.abort(); }}, 8000) : null;
    fetch(API_URL, ctrl ? {{ signal: ctrl.signal, headers: {{ 'Accept': 'application/vnd.github+json' }} }} : {{}})
      .then(function (r) {{ if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }})
      .then(function (list) {{
        if (timer) clearTimeout(timer);
        if (!Array.isArray(list)) return;
        for (var i = 0; i < list.length; i++) {{
          var rel = list[i];
          if (!rel || rel.draft || rel.prerelease || !/^v\\d/.test(rel.tag_name || '')) continue;
          if (applyRelease(rel)) {{
            try {{ sessionStorage.setItem(CACHE_KEY, JSON.stringify({{ at: Date.now(), rel: rel }})); }} catch (e) {{}}
            if (statusLine) statusLine.textContent = '已同步 GitHub 最新发布：' + rel.tag_name + '（本页链接始终指向最新正式包）';
            return;
          }}
        }}
      }})
      .catch(function () {{
        if (statusLine) statusLine.textContent = '（网络受限未实时拉取版本列表，当前页面默认链接已可直接下载最新离线包）';
      }});
  }}

  try {{
    var cached = sessionStorage.getItem(CACHE_KEY);
    if (cached) {{
      var c = JSON.parse(cached);
      if (c && c.rel && Date.now() - c.at < 10 * 60 * 1000 && applyRelease(c.rel)) return;
    }}
  }} catch (e) {{}}
  fetchLatest();
}})();
</script>
</body>
</html>
"""


def main():
    pkg = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))
    ver = str(pkg['version'])
    out_dir = ROOT / 'public/download'
    out_dir.mkdir(parents=True, exist_ok=True)

    portal = out_dir / 'index.html'
    portal.write_text(build_portal(ver), encoding='utf-8')

    build_html = load_guide_builder()
    guide = out_dir / 'ios-guide.html'
    guide.write_text(build_html(ver, f'wulai-{ver}.ipa'), encoding='utf-8')

    print(f'Download portal generated for v{ver} -> public/download/index.html & ios-guide.html')


if __name__ == '__main__':
    main()
