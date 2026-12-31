#!/usr/bin/env python3
"""生成给 iPhone 试玩用户看的《武来 Sideloadly 自签安装教程》独立 HTML（内嵌样式，双击即可用浏览器打开）。

用法：
  python3 tools/ios/build_sideload_guide.py --version 1.0.8 --out out-ios/iOS-Install-Guide.html
"""
import argparse
from pathlib import Path
import html


def build_html(version: str, ipa_filename: str) -> str:
    v = html.escape(version)
    ipa = html.escape(ipa_filename)
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>《武来》iPhone 安装教程（v{v} · Sideloadly 自签版）</title>
<style>
  :root {{ color-scheme: light; }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; padding: 24px 14px 60px;
    background: #f4efe6; color: #24211c;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    line-height: 1.75; font-size: 15px;
  }}
  .wrap {{ max-width: 780px; margin: 0 auto; background: #fffdf9; border: 1px solid #dfd3bf; border-radius: 14px; padding: 26px 22px; box-shadow: 0 8px 30px rgba(60,45,20,.06); }}
  h1 {{ font-size: 24px; margin: 0 0 8px; color: #5c2318; letter-spacing: 1px; }}
  .sub {{ color: #7a6f5c; margin: 0 0 20px; font-size: 13px; }}
  h2 {{ font-size: 18px; margin: 28px 0 10px; padding-left: 10px; border-left: 4px solid #a53626; color: #3c2718; }}
  h3 {{ font-size: 15.5px; margin: 14px 0 6px; color: #3c2718; }}
  p {{ margin: 8px 0; }}
  ul, ol {{ margin: 8px 0; padding-left: 22px; }}
  li {{ margin: 6px 0; }}
  code {{ background: #f3ede2; color: #7a2318; padding: 1px 6px; border-radius: 5px; font-size: 13.5px; word-break: break-all; }}
  .card {{ border-radius: 10px; padding: 12px 14px; margin: 14px 0; }}
  .ok {{ background: #eef7ef; border: 1px solid #bfe0c4; color: #1f4d2b; }}
  .warn {{ background: #fff6e6; border: 1px solid #ecd39a; color: #6d4b10; }}
  .danger {{ background: #fdeeee; border: 1px solid #f0bcbc; color: #8b1f1f; }}
  .step {{ background: #f8f5ee; border: 1px solid #e6dcc8; border-radius: 10px; padding: 12px 14px; margin: 12px 0; }}
  .step b.t {{ display: block; color: #7a2318; margin-bottom: 4px; font-size: 15.5px; }}
  .kbd {{ display: inline-block; background: #efe8da; border: 1px solid #cbbd9f; border-bottom-width: 2px; border-radius: 5px; padding: 0 7px; font-size: 13px; font-weight: 600; color: #3d3020; }}
  table {{ width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 13.5px; }}
  th, td {{ border: 1px solid #e2d8c5; padding: 8px 10px; text-align: left; vertical-align: top; }}
  th {{ background: #efe7d7; color: #3c2718; }}
  a {{ color: #1d5fa8; word-break: break-all; }}
  .footer {{ margin-top: 28px; padding-top: 14px; border-top: 1px dashed #d8ccb6; font-size: 12.5px; color: #8b7e68; }}
</style>
</head>
<body>
<div class="wrap">
  <h1>《武来》iPhone 安装教程</h1>
  <p class="sub">适用版本：v{v}（离线内嵌资源包） · 工具：Sideloadly（免费） · 无需越狱、无需付费开发者账号</p>

  <div class="card ok">
    <b>先说结论：游戏最后是装在你的 iPhone 手机里玩的！</b><br>
    电脑只负责「盖章」这一步（给安装包签上你自己的 Apple ID）。装完<b>拔掉数据线、关掉电脑都能直接横屏玩</b>，跟普通手游一样。
  </div>

  <div class="card warn">
    <b>免费签名有「7 天有效期」</b>：苹果规定免费 Apple ID 签的 App 7 天后会打不开（点图标闪退）。<br>
    到期后再连电脑用 Sideloadly <b>重新点一次 Start 覆盖安装</b>就能接着玩（存档保留）。<b>千万别先卸载手机上的武来再装</b>，卸载会删掉本地游戏存档！
  </div>

  <h2>一、开始前准备（4 样东西）</h2>
  <ul>
    <li><b>iPhone 一台</b>：系统 iOS 15 或以上（在「设置 → 通用 → 关于本机」可查看版本），剩余存储空间至少留 <b>1.5GB</b>。</li>
    <li><b>数据线一根</b>：能传数据的线（部分廉价充电线只能充电不能传数据，连不上时请换原装线）。</li>
    <li><b>电脑一台</b>：Windows 或 Mac 都行（<b>安卓手机/平板上操作不了，必须用电脑</b>）。</li>
    <li><b>你自己的 Apple ID</b>：平时在 App Store 下载软件用的那个苹果账号邮箱即可，<b>不需要花钱开开发者</b>。</li>
  </ul>
  <div class="card danger">
    <b>关于收到的安装包 <code>{ipa}</code>：</b><br>
    1）它虽然图标可能显示成「压缩包」，<b>但千万不要解压它！</b>Sideloadly 直接认这个 <code>.ipa</code> 文件。<br>
    2）如果用 Safari/浏览器下载后名字变成了 <code>.ipa.zip</code> 或 <code>.ipa.1</code>，先把文件名<b>改回 <code>{ipa}</code></b> 再拖进工具。
  </div>

  <h2>二、电脑安装软件</h2>
  <div class="step">
    <b class="t">1. 下载安装 Sideloadly（必装）</b>
    打开官网 <a href="https://sideloadly.io" target="_blank">https://sideloadly.io</a>，点页面上的 <b>Windows</b> 或 <b>macOS</b> 按钮下载并安装。
    Mac 如提示「无法打开来自身份不明的开发者」，到「系统设置 → 隐私与安全性」点「仍要打开」。
  </div>
  <div class="step">
    <b class="t">2. Windows 电脑额外注意（iTunes 驱动）</b>
    Windows 识别 iPhone 需要苹果驱动。请按 Sideloadly 官网提示安装<b>普通安装包版 iTunes</b>（官网首页有专门链接）。<br>
    如果你电脑上的 iTunes 是从<b>微软商店（Microsoft Store）</b>下载的版本，Sideloadly 常常读不到手机——先卸载商店版 iTunes，改装官网普通版，装完打开 iTunes 一次确认能识别手机后再关掉。
    Mac 自带驱动，无需这一步。
  </div>

  <h2>三、正式安装（照着点，约 5～10 分钟）</h2>
  <div class="step">
    <b class="t">第 1 步：连接手机并信任电脑</b>
    用数据线把 iPhone 连上电脑，解锁手机，屏幕弹出「要信任此电脑吗？」→ 点 <span class="kbd">信任</span> 并输入手机锁屏密码。<br>
    打开 Sideloadly，左上角设备下拉框里应该能看到你的 iPhone 名字（看不到就拔插一次数据线，或换电脑 USB 口）。
  </div>
  <div class="step">
    <b class="t">第 2 步：拖入 ipa 并填 Apple ID</b>
    1）把 <code>{ipa}</code> 文件直接<b>拖进 Sideloadly 左侧写着「Drag an IPA file here...」的虚线框</b>（或点一下框去选中文件）。<br>
    2）在上方 <b>Apple ID</b> 输入框里填你的苹果账号邮箱。<br>
    3）<b>包名（Bundle ID）保持默认不要乱改</b>（默认 <code>com.arxun.wulai</code>；如果提示这个包名被占用，用工具自动生成的带后缀包名也行，但<b>以后每次续签都要用同一个包名</b>，别换电脑换号乱签，否则会变两个独立 App）。
  </div>
  <div class="step">
    <b class="t">第 3 步：点 Start 并输入密码</b>
    点右下角 <span class="kbd">Start</span>。第一次会弹窗让你输入 <b>Apple ID 密码</b>。<br>
    <b>安全说明</b>：Sideloadly 是国外老牌开源工具，密码只用来直接连苹果官方服务器换签名证书。若你开了「双重认证」后它提示密码无效 / 需要 App 专用密码，按下面做：
    <ul>
      <li>浏览器打开 <a href="https://appleid.apple.com" target="_blank">appleid.apple.com</a> 登录你的账号；</li>
      <li>找到「登录与安全 / Sign-In and Security」→ <b>「App 专用密码 / App-Specific Passwords」</b>→ 生成一个密码（名字随便填，比如写 wulai）；</li>
      <li>把生成的那串带横杠的 16 位密码复制，粘贴回 Sideloadly 的密码框即可。</li>
    </ul>
  </div>
  <div class="step">
    <b class="t">第 4 步：等待进度条走完 Done</b>
    安装包约 120MB，传输到手机需要 1～5 分钟。看到底部日志显示绿色 <b>Done</b>（或 <b>Installation succeeded</b>）就装好了！<br>
    此时手机桌面会出现「武来」图标，<b>先别急着点开</b>，还要做下面第四步信任证书，否则点开会报错。
  </div>

  <h2>四、手机上「信任证书 + 开发者模式」（不做必打不开）</h2>
  <div class="step">
    <b class="t">1. 信任开发者证书（所有 iOS 都要做）</b>
    手机打开 <b>设置</b> → <b>通用</b> → <b>VPN与设备管理</b>（部分旧版叫「设备管理」或「描述文件与设备管理」）→ 在「开发者 App」下面点<b>你自己的 Apple ID 邮箱</b>那一项 → 点蓝色按钮 <b>「信任 Apple Development: ...」</b> → 弹窗再点 <b>信任</b>。
  </div>
  <div class="step">
    <b class="t">2. 开启「开发者模式」（iOS 16 及以上系统必做）</b>
    如果你的系统是 iOS 16、17、18 或更新版本：<br>
    回 <b>设置</b> → <b>隐私与安全性</b> → <b>拉到最底部</b> → 点 <b>「开发者模式」</b> → 打开开关 → 按提示<b>重启手机</b> → 重启解锁后屏幕弹窗点 <span class="kbd">打开</span>。<br>
    <span style="color:#7a2318">找不到「开发者模式」？先把上面自签包装进手机，重启一次手机后再回「隐私与安全性」最底下看，就会出现。</span>
  </div>

  <div class="card ok">
    <b>🎉 现在回桌面点「武来」图标，就能直接横屏开玩了！</b><br>
    原生包默认锁定横屏全屏（自动隐藏状态栏和底部 Home 横条），全十章模型与立绘都已内置在手机里，<b>玩剧情和地图不耗流量、不依赖外网</b>。
  </div>

  <h2>五、7 天后到期闪退？这样续签（保住存档！）</h2>
  <div class="card danger">
    <b>最重要的一条：不要卸载手机上的「武来」！</b><br>
    游戏存档保存在 App 自己的本地沙盒里。<b>直接覆盖重签存档还在；卸载重装存档全部清零。</b>
  </div>
  <ol>
    <li>第 7 天左右点图标闪退，或弹出「不再可用」时，把 iPhone 连上原来那台电脑（Sideloadly 里勾选了 WiFi 的话，同一 WiFi 下也可以不插线）。</li>
    <li>打开 Sideloadly，确认 Apple ID 还是同一个，把同一个 <code>.ipa</code> 包再拖进去（如果第一次提示占用改过包名后缀，这里也用同一个包名）。</li>
    <li>直接点 <b>Start</b> 再跑一遍 → 手机上<b>不用再重复「信任证书」</b>（证书没变），装完点开就能继续玩，进度都在。</li>
  </ol>
  <p><b>懒人进阶（可选）</b>：如果嫌每 7 天连电脑麻烦，电脑装 <a href="https://altstore.io" target="_blank">AltStore</a>（同样原理），让电脑和手机连同一个 WiFi 并保持电脑 AltServer 在后台运行，它可以到期前自动在 WiFi 下帮你续签，不用插线。</p>

  <h2>六、常见问题速查</h2>
  <table>
    <tr><th style="width:42%">遇到的提示 / 现象</th><th>解决办法</th></tr>
    <tr><td>打开游戏提示「不受信任的开发者」</td><td>去「设置 → 通用 → VPN与设备管理」点你的邮箱 → 点「信任」。</td></tr>
    <tr><td>打开游戏提示「需要开启开发者模式」</td><td>去「设置 → 隐私与安全性」最底部打开「开发者模式」并重启手机。</td></tr>
    <tr><td>Sideloadly 读不到 iPhone</td><td>换能传数据的线 / 换 USB 口 / 手机上点「信任此电脑」；Windows 把微软商店版 iTunes 卸载，改装 Sideloadly 官网给的普通版 iTunes。</td></tr>
    <tr><td>提示 <code>app limit</code> / 只能装 3 个</td><td>苹果限制每个免费 Apple ID 在一台手机上最多同时装 <b>3 个</b>自签 App。长按删掉手机上其它不用的自签 App（别删武来），再重试。</td></tr>
    <tr><td>提示 <code>app id limit</code>（一周 10 个）</td><td>免费账号每 7 天最多注册 10 个包名。若一直反复让 Sideloadly 随机换包名会吃满额度——保持包名不变，或等几天额度刷新。</td></tr>
    <tr><td>换了 Apple ID 或换电脑签后变成两个武来 / 存档空了</td><td>不同包名或不同签名环境会生成新的独立 App，旧 App 还在手机里、旧存档也还在旧 App 里。想接着旧档玩，用回<b>第一次签的那个 Apple ID 和包名</b>覆盖安装即可。</td></tr>
    <tr><td>能不能直接双击 ipa 发到 iPhone 装？</td><td>不能。苹果不允许未签名安装包直接在手机上安装，Sideloadly 的电脑签名这一步省不掉。</td></tr>
  </table>

  <div class="footer">
    《武来》v{v} 离线版 · 本教程随安装包自动生成，可自由转发给一起试玩的朋友。<br>
    工具官方站点：Sideloadly（https://sideloadly.io） · AltStore（https://altstore.io）
  </div>
</div>
</body>
</html>
"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--version', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--ipa-name', default=None)
    args = parser.parse_args()
    ipa_name = args.ipa_name or f'wulai-{args.version}.ipa'
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(build_html(args.version, ipa_name), encoding='utf-8')
    print(f'Wrote Sideloadly guide ({len(out.read_bytes())} bytes) -> {out}')


if __name__ == '__main__':
    main()
