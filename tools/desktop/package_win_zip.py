#!/usr/bin/env python3
"""把 electron-builder 产出的 win-unpacked 整理为纯 ASCII 内部路径的绿色免安装压缩包（避免中文 Windows 自带解压乱码）。

zip 内部结构：Wulai/Wulai.exe、Wulai/README.txt（UTF-8 BOM 使用说明）、Wulai/resources/...
"""
import argparse
from pathlib import Path
import zipfile


README = """《武来》电脑离线版（Windows 绿色免安装）
====================================================

一、怎么开始玩（三种安装包任选其一即可，游戏内容完全相同）
  - 安装版 wulai-<版本>-win-setup.exe：双击 exe 自动安装并启动，无需解压工具，最省心！
  - 7z 压缩包 wulai-<版本>-win.7z：体积最小，用 Bandizip 或 7-Zip 解压出 Wulai 文件夹后双击 Wulai.exe。
  - ZIP 压缩包 wulai-<版本>-win.zip：Windows 自带解压或 Bandizip 解压出 Wulai 文件夹后双击 Wulai.exe。
  注意：无论哪种解压包，都要「解压整个 Wulai 文件夹」，不要只拖出 Wulai.exe 单独运行。

  【下载完整性自检（防多线程下载器拼坏文件）】
  浏览器直接下载最稳（尽量不要用迅雷等多线程下载器分段拼 GitHub 临时链接）。
  在 PowerShell 里运行（路径换成你下载的文件位置）：
      certutil -hashfile "文件路径" SHA256
  对比 Release 说明里的 SHA256SUMS.txt 一致再解压；不一致说明下载过程损坏，重新下载一次即可。

二、第一次打开遇到蓝色提示？
  若弹出「Windows 已保护你的电脑」（SmartScreen）：
  点击「更多信息」 -> 再点击「仍要运行」即可进入游戏。
  这是因为这是个人独立游戏内测包、未购买商业代码签名证书，属于正常提示。

三、窗口 / 全屏 / 拖拽缩放（本版重点支持）
  - 窗口模式：默认 1366×820 窗口，带标题栏，可用鼠标拖标题栏移动窗口位置。
  - 自由拉伸：拖动窗口任意边缘或右下角，游戏画面和界面会实时跟随窗口大小自适应铺满，不拉伸变形、不留黑边。
  - 最大化：点标题栏右上角方块图标，或双击标题栏。
  - 全屏切换（三种方式任选）：
      1) 键盘按 F11（再按一次退出全屏恢复窗口）；
      2) 游戏内按 Esc 打开「系统」菜单，在右上角点「全屏 / 窗口」按钮；
      3) 顶部菜单栏「视图 -> 切换全屏」（窗口模式下按 Alt 键可唤出菜单栏）。

四、基本键鼠操作
  WASD 移动 | 鼠标移动控制视角 | 左键普攻 | K / E / R 等技能键 | 数字键 1-4 或自定义键放术法
  Q 使用回血丹 | 空格跳跃 | Shift 加速 / 开车漂移 | Esc 打开系统菜单（背包、技能、分页存档、系统设置）

五、存档说明
  存档保存在这台电脑当前 Windows 用户下（Electron 本地存储），换电脑或卸载不会自动同步云端，请知悉。
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--unpacked', required=True, help='dist-electron/win-unpacked 目录')
    ap.add_argument('--version', required=True)
    ap.add_argument('--out', required=True)
    args = ap.parse_args()

    unpacked = Path(args.unpacked)
    exes = list(unpacked.glob('*.exe'))
    assert exes, f'No exe found in {unpacked}'
    src_exe = exes[0]
    target_exe = unpacked / 'Wulai.exe'
    if src_exe != target_exe:
        if target_exe.exists():
            target_exe.unlink()
        src_exe.rename(target_exe)
    assert target_exe.exists(), f'Missing {target_exe}'

    (unpacked / 'README.txt').write_bytes(b'\xef\xbb\xbf' + README.encode('utf-8'))

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p in sorted(unpacked.rglob('*')):
            if p.is_file():
                rel = p.relative_to(unpacked).as_posix()
                arc = f'Wulai/{rel}'
                # 确保 zip 内所有路径纯 ASCII，杜绝中文 Windows 资源管理器解压乱码
                arc.encode('ascii')
                z.write(p, arc)

    with zipfile.ZipFile(out) as z:
        assert z.testzip() is None, 'zip integrity failed'
        names = z.namelist()
        assert 'Wulai/Wulai.exe' in names, 'Wulai.exe not at expected path in zip'
        assert 'Wulai/README.txt' in names, 'README.txt missing in zip'
        all(zp.encode('ascii') for zp in names)
    print(f'Windows green zip ready: {out} ({out.stat().st_size / 1048576:.2f} MB), files={len(names)}')


if __name__ == '__main__':
    main()
