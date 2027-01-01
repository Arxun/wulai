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


def build_portal(version: str, shots=None) -> str:
    v = version
    shots = shots or []
    cards_html = "\n".join(
        f'<button type="button" class="shot-card" data-full="{sh["src"]}" data-caption="{sh.get("full") or sh["title"]}" aria-label="查看大图：{sh.get("full") or sh["title"]}">'
        f'<div class="shot-thumb"><img loading="lazy" src="{sh["src"]}" alt="{sh["title"]}"></div>'
        f'<div class="shot-meta"><span class="shot-kind kind-{sh["kind"]}">{sh["kind"]}</span><span class="shot-title">{sh["title"]}</span></div>'
        f'</button>'
        for sh in shots
    )
    base = f'https://github.com/Arxun/wulai/releases/download/v{v}'
    base_other = 'https://github.com/Arxun/wulai/releases/download/v1.0.12'
    v_other = '1.0.12'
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
  .alt-links {{ display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; }}
  .alt-links a {{ color: var(--gold); text-decoration: underline; text-underline-offset: 3px; }}
  .win-tip {{ font-size: 11.5px; color: rgba(239, 231, 214, 0.52); line-height: 1.55; }}
  .btn-row .btn {{ flex: 1 1 auto; font-size: 14px; padding: 10px 14px; }}
  .ios-note {{ font-size: 12px; color: #ffd79a; background: rgba(165, 88, 26, 0.14); border: 1px solid rgba(255, 196, 100, 0.25); border-radius: 6px; padding: 8px 10px; }}

  /* 实机画廊（默认展开）与全屏灯箱 */
  .gallery-section {{ margin-top: 30px; }}
  .gallery-grid {{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 13px; }}
  .shot-card {{
    display: flex; flex-direction: column; text-align: left; cursor: pointer;
    border: 1px solid rgba(210, 179, 122, 0.26); border-radius: 11px; overflow: hidden;
    background: rgba(22, 29, 39, 0.92); color: var(--text); padding: 0;
    transition: border-color .2s ease, transform .2s ease, box-shadow .2s ease;
  }}
  .shot-card:hover {{ border-color: var(--gold-bright); transform: translateY(-2px); box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35); }}
  .shot-thumb {{ width: 100%; aspect-ratio: 16 / 9; overflow: hidden; background: #0c1016; }}
  .shot-thumb img {{ width: 100%; height: 100%; display: block; object-fit: cover; transition: transform .35s ease; }}
  .shot-card:hover .shot-thumb img {{ transform: scale(1.04); }}
  .shot-meta {{ display: flex; align-items: center; gap: 7px; padding: 8px 10px; min-width: 0; }}
  .shot-kind {{ flex-shrink: 0; font-size: 10.5px; font-weight: 700; border-radius: 4px; padding: 1px 6px; border: 1px solid rgba(210, 179, 122, 0.35); color: var(--gold-bright); background: rgba(210, 179, 122, 0.1); }}
  .shot-kind.kind-风景 {{ color: #aee3d8; border-color: rgba(140, 220, 200, 0.35); background: rgba(80, 160, 140, 0.12); }}
  .shot-kind.kind-武功 {{ color: #ffe0a6; }}
  .shot-kind.kind-武器 {{ color: #f0d69b; border-color: rgba(210, 179, 122, 0.55); background: rgba(210, 179, 122, 0.16); }}
  .shot-kind.kind-Boss {{ color: #ff9e91; border-color: rgba(230, 100, 90, 0.45); background: rgba(180, 50, 40, 0.18); }}
  .shot-kind.kind-血海 {{ color: #ff7d7d; border-color: rgba(220, 80, 80, 0.5); background: rgba(140, 25, 30, 0.24); }}
  .shot-kind.kind-招式 {{ color: var(--gold-bright); }}
  .shot-title {{ font-size: 12.5px; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }}

  .lb-mask {{
    position: fixed; inset: 0; z-index: 9999; background: rgba(5, 8, 13, 0.93);
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 22px 70px; backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px);
    touch-action: pan-y;
  }}
  .lb-mask[hidden] {{ display: none !important; }}
  .lb-figure {{ margin: 0; max-width: min(1400px, 100%); text-align: center; }}
  .lb-figure img {{ max-width: 100%; max-height: 78vh; object-fit: contain; border-radius: 8px; border: 1px solid rgba(210, 179, 122, 0.35); box-shadow: 0 24px 80px rgba(0, 0, 0, 0.65); display: block; margin: 0 auto; background: #0a0e14; }}
  .lb-cap {{ margin-top: 12px; color: var(--text); font-size: 14.5px; }}
  .lb-counter {{ color: var(--gold); font-size: 12.5px; margin-top: 4px; }}
  .lb-close {{ position: absolute; top: 14px; right: 18px; width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(210, 179, 122, 0.4); background: rgba(20, 26, 35, 0.85); color: var(--gold-bright); font-size: 24px; cursor: pointer; line-height: 1; }}
  .lb-nav {{
    position: absolute; top: 50%; transform: translateY(-50%); width: 46px; height: 68px;
    border-radius: 10px; border: 1px solid rgba(210, 179, 122, 0.35); background: rgba(20, 26, 35, 0.82);
    color: var(--gold-bright); font-size: 32px; cursor: pointer;
  }}
  .lb-prev {{ left: 14px; }}
  .lb-next {{ right: 14px; }}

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
    .gallery-grid {{ grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }}
    .shot-meta {{ padding: 6px 7px; gap: 4px; }}
    .shot-title {{ font-size: 11px; }}
    .shot-kind {{ font-size: 9.5px; padding: 0 4px; }}
    .lb-mask {{ padding: 16px 44px; }}
    .lb-nav {{ width: 34px; height: 56px; font-size: 24px; }}
    .lb-prev {{ left: 5px; }}
    .lb-next {{ right: 5px; }}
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
      <div class="meta"><span class="tag">免解压安装版 / 压缩包任选</span><span class="tag">窗口/全屏自适应</span><span class="tag" id="size-win">自动安装</span></div>
      <div class="fname" data-fname="win">wulai-{v_other}-win-setup.exe</div>
      <p class="desc"><b>首选安装版</b>：双击 exe 自动安装启动，无需解压工具最省心。压缩包版请<b>解压整个 <code>Wulai</code> 文件夹</b>后双击 <code>Wulai.exe</code>。首次若弹蓝色提示点<b>「更多信息」→「仍要运行」</b>。</p>
      <div class="btn-row">
        <a class="btn btn-gold" data-href="win" href="{base_other}/wulai-{v_other}-win-setup.exe">下载 Windows 安装版（推荐）</a>
      </div>
      <div class="alt-links">
        <a data-href="win7z" href="{base_other}/wulai-{v_other}-win.7z">7z 压缩包（更小）</a>
        <a data-href="winzip" href="{base_other}/wulai-{v_other}-win.zip">ZIP 压缩包</a>
        <a data-href="sha" href="{base_other}/SHA256SUMS.txt">SHA-256 校验</a>
      </div>
      <div class="win-tip">提示：压缩包建议用<b>浏览器直接下载</b>（尽量不要用多线程下载器分段拼链接，容易解压报损坏）；下载慢或失败可换其他格式。</div>
    </article>

    <!-- macOS -->
    <article class="pkg" id="card-mac" data-platform="mac">
      <div class="pkg-head">
        <div style="display:flex;align-items:center;gap:10px"><span class="pkg-badge">Mac</span><h3>Mac 电脑版（Apple 芯片）</h3></div>
        <span class="rec-tag" hidden>正在用这台设备</span>
      </div>
      <div class="meta"><span class="tag">M 系列芯片</span><span class="tag">F11 / Ctrl+Cmd+F 全屏</span><span class="tag" id="size-mac">约 234.1 MB</span></div>
      <div class="fname" data-fname="mac">wulai-{v_other}-mac.zip</div>
      <p class="desc">解压出 <code>武来.app</code> 双击即可（本包已在 Mac 实机测试）。若提示无法验证开发者，<b>右键图标 →「打开」</b>即可进入。</p>
      <div class="btn-row">
        <a class="btn btn-gold" data-href="mac" href="{base_other}/wulai-{v_other}-mac.zip">下载 Mac 离线包</a>
      </div>
    </article>

    <!-- Android -->
    <article class="pkg" id="card-android" data-platform="android">
      <div class="pkg-head">
        <div style="display:flex;align-items:center;gap:10px"><span class="pkg-badge">APK</span><h3>Android 安卓版</h3></div>
        <span class="rec-tag" hidden>正在用这台设备</span>
      </div>
      <div class="meta"><span class="tag">手机直接安装</span><span class="tag">锁横屏</span><span class="tag" id="size-android">约 125.7 MB</span></div>
      <div class="fname" data-fname="android">wulai-{v_other}.apk</div>
      <p class="desc">下载后点击安装即可，适配红米 K50～K70 等机型（默认高清档，系统菜单可切「流畅/高清」）。<b>若之前装过其它电脑签名的旧包，先卸载旧版再装</b>。</p>
      <div class="btn-row">
        <a class="btn btn-gold" data-href="android" href="{base_other}/wulai-{v_other}.apk">下载安卓 APK</a>
      </div>
    </article>

    <!-- iOS -->
    <article class="pkg" id="card-ios" data-platform="ios">
      <div class="pkg-head">
        <div style="display:flex;align-items:center;gap:10px"><span class="pkg-badge">iOS</span><h3>iPhone 苹果版</h3></div>
        <span class="rec-tag" hidden>正在用这台设备</span>
      </div>
      <div class="meta"><span class="tag">真机架构</span><span class="tag">锁横屏</span><span class="tag" id="size-ios">约 120.9 MB</span></div>
      <div class="fname" data-fname="ios">wulai-{v_other}.ipa</div>
      <p class="desc">苹果限制未签名包不能直接安装：用电脑上的免费工具 <b>Sideloadly</b> 签上你自己的 Apple ID 装进 iPhone 即可横屏离线玩（7 天到期覆盖续签，不卸载就保留存档）。</p>
      <div class="ios-note">没有电脑或嫌麻烦？iPhone 可直接点上方「进入游戏试玩」用 Safari 在线玩。</div>
      <div class="btn-row">
        <a class="btn btn-ghost" data-href="ios" href="{base_other}/wulai-{v_other}.ipa">下载 iOS .ipa</a>
        <a class="btn btn-gold" id="guideBtn" href="{guide_url}">阅读图文安装教程</a>
      </div>
    </article>
  </main>

  <section class="gallery-section">
    <div class="section-title">
      <h2>实机画面 · 招式与风景</h2>
      <span>共 {len(shots)} 张 · 全部真实游戏画面（含玩家实机），点击放大左右翻页</span>
    </div>
    <div class="gallery-grid" id="galleryGrid">
      {cards_html}
    </div>
  </section>

  <div class="lb-mask" id="lightbox" hidden role="dialog" aria-modal="true" aria-label="游戏截图大图预览">
    <button type="button" class="lb-close" id="lbClose" aria-label="关闭预览">×</button>
    <button type="button" class="lb-nav lb-prev" id="lbPrev" aria-label="上一张">‹</button>
    <figure class="lb-figure">
      <img id="lbImg" src="" alt="">
      <figcaption class="lb-cap" id="lbCap"></figcaption>
      <div class="lb-counter" id="lbCounter"></div>
    </figure>
    <button type="button" class="lb-nav lb-next" id="lbNext" aria-label="下一张">›</button>
  </div>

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

  function applyRelease(rel, filled) {{
    if (!rel || !rel.assets || !rel.tag_name) return false;
    var assets = rel.assets || [];
    function findBy(pred) {{ return assets.find(function (a) {{ return a && a.state === 'uploaded' && pred(a); }}) || null; }}
    var shortVerMap = rel.tag_name.replace(/^v/, '');
    var map = {{
      win: findBy(function (a) {{ return a.name === 'wulai-' + shortVerMap + '-win-setup.exe'; }}) || findBy(function (a) {{ return /-win-setup\\.exe$/.test(a.name); }}) || findBy(function (a) {{ return /-win\\.7z$/.test(a.name); }}) || findBy(function (a) {{ return /-win\\.zip$/.test(a.name); }}),
      win7z: findBy(function (a) {{ return /-win\\.7z$/.test(a.name); }}),
      winzip: findBy(function (a) {{ return /-win\\.zip$/.test(a.name); }}),
      sha: findBy(function (a) {{ return a.name === 'SHA256SUMS.txt'; }}),
      mac: findBy(function (a) {{ return /-mac\\.zip$/.test(a.name); }}),
      android: findBy(function (a) {{ return /\\.apk$/.test(a.name) && a.name.indexOf('wulai') !== -1; }}),
      ios: findBy(function (a) {{ return /\\.ipa$/.test(a.name) && a.name.indexOf('wulai') !== -1; }})
    }};
    var applied = 0;
    ['win', 'mac', 'android', 'ios'].forEach(function (k) {{
      if (filled && filled[k]) return; // 该平台已从更新 Release 取得最新包，不被旧 Release 覆盖
      var a = map[k];
      if (a && a.browser_download_url) {{
        var link = document.querySelector('[data-href="' + k + '"]');
        if (link) link.href = a.browser_download_url;
        var fn = document.querySelector('[data-fname="' + k + '"]');
        if (fn) fn.textContent = a.name;
        var sz = document.getElementById('size-' + k);
        if (sz) sz.textContent = (a.size / 1048576).toFixed(1) + ' MB';
        if (filled) filled[k] = rel.tag_name;
        applied++;
        if (k === 'win') {{
          ['win7z', 'winzip', 'sha'].forEach(function (ak) {{
            var a2 = map[ak];
            var l2 = document.querySelector('[data-href="' + ak + '"]');
            if (l2) {{
              if (a2 && a2.browser_download_url) l2.href = a2.browser_download_url;
              else l2.style.display = 'none';
            }}
          }});
        }}
      }}
    }});
    return applied > 0;
  }}

  function fetchLatest() {{
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () {{ ctrl.abort(); }}, 8000) : null;
    fetch(API_URL, ctrl ? {{ signal: ctrl.signal, headers: {{ 'Accept': 'application/vnd.github+json' }} }} : {{}})
      .then(function (r) {{ if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }})
      .then(function (list) {{
        if (timer) clearTimeout(timer);
        if (!Array.isArray(list)) return;
        // GitHub /releases 默认按创建时间倒序，从新到旧逐平台补齐最新包
        var filled = {{}};
        var usedTags = [];
        var winVer = '';
        for (var i = 0; i < list.length; i++) {{
          var rel = list[i];
          if (!rel || rel.draft || rel.prerelease || !/^v\\d/.test(rel.tag_name || '')) continue;
          if (applyRelease(rel, filled)) {{
            if (usedTags.indexOf(rel.tag_name) < 0) usedTags.push(rel.tag_name);
            if (!winVer && filled.win) winVer = rel.tag_name;
          }}
          if (filled.win && filled.mac && filled.android && filled.ios) break;
        }}
        if (usedTags.length) {{
          document.getElementById('verLabel').textContent = '最新版 ' + (winVer || usedTags[0]) + '（各平台自动取最新可用包）';
          if (statusLine) statusLine.textContent = '已同步 GitHub 最新发布：' + usedTags.join(' / ') + '（各平台自动取最新包）';
          var guideBtn = document.getElementById('guideBtn');
          if (guideBtn && usedTags[usedTags.length - 1]) guideBtn.href = './ios-guide.html';
        }}
      }})
      .catch(function () {{
        if (statusLine) statusLine.textContent = '（网络受限未实时拉取版本列表，当前页面默认链接已可直接下载最新离线包）';
      }});
  }}

  fetchLatest();
}})();
</script>

<script>
(function () {{
  var cards = Array.prototype.slice.call(document.querySelectorAll('.shot-card'));
  if (!cards.length) return;
  var lb = document.getElementById('lightbox');
  var img = document.getElementById('lbImg');
  var cap = document.getElementById('lbCap');
  var counter = document.getElementById('lbCounter');
  var idx = 0, touchX = null;

  function render() {{
    var c = cards[idx];
    var thumb = c.querySelector('img');
    img.src = c.getAttribute('data-full');
    img.alt = c.getAttribute('data-caption') || (thumb ? thumb.alt : '');
    cap.textContent = c.getAttribute('data-caption') || '';
    counter.textContent = (idx + 1) + ' / ' + cards.length;
  }}
  function open(i) {{
    idx = (i + cards.length) % cards.length;
    render();
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
  }}
  function close() {{
    lb.hidden = true;
    document.body.style.overflow = '';
  }}
  function prev() {{ idx = (idx - 1 + cards.length) % cards.length; render(); }}
  function next() {{ idx = (idx + 1) % cards.length; render(); }}

  cards.forEach(function (c, i) {{
    c.addEventListener('click', function () {{ open(i); }});
  }});
  document.getElementById('lbClose').addEventListener('click', close);
  document.getElementById('lbPrev').addEventListener('click', function (e) {{ e.stopPropagation(); prev(); }});
  document.getElementById('lbNext').addEventListener('click', function (e) {{ e.stopPropagation(); next(); }});
  lb.addEventListener('click', function (e) {{ if (e.target === lb) close(); }});
  window.addEventListener('keydown', function (e) {{
    if (lb.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') prev();
    else if (e.key === 'ArrowRight') next();
  }});
  lb.addEventListener('touchstart', function (e) {{ if (e.touches.length === 1) touchX = e.touches[0].clientX; }}, {{ passive: true }});
  lb.addEventListener('touchend', function (e) {{
    if (touchX == null || !e.changedTouches.length) return;
    var dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 42) {{ if (dx < 0) next(); else prev(); }}
    touchX = null;
  }}, {{ passive: true }});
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
    manifest_path = out_dir / 'shots' / 'manifest.json'
    shots = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.exists() else []
    portal.write_text(build_portal(ver, shots), encoding='utf-8')

    build_html = load_guide_builder()
    guide = out_dir / 'ios-guide.html'
    guide.write_text(build_html(ver, f'wulai-{ver}.ipa'), encoding='utf-8')

    print(f'Download portal generated for v{ver} -> public/download/index.html & ios-guide.html')


if __name__ == '__main__':
    main()
