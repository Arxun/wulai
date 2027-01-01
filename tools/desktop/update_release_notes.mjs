// 幂等地把 PC 下载与窗口/全屏说明写入 Release body（两个任务并行跑完各自写入相同的完整 PC 区块，互不冲突）。
// 用法（CI 环境需 GH_TOKEN，或自动回退 git credential）：node tools/desktop/update_release_notes.mjs v1.0.10 1.0.10
import { execSync } from 'node:child_process';

const relTag = process.argv[2];
const ver = process.argv[3];
if (!relTag || !ver) throw new Error('Usage: node update_release_notes.mjs <relTag> <version>');

let token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
if (!token) {
  const out = execSync('git credential fill', { input: 'protocol=https\nhost=github.com\n\n' }).toString();
  token = (out.split('\n').find((l) => l.startsWith('password=')) || '').slice(9).trim();
}

const api = async (url, opts = {}) => {
  const r = await fetch(url, {
    ...opts,
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`GitHub API ${r.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
};

const rel = await api(`https://api.github.com/repos/Arxun/wulai/releases/tags/${relTag}`);
let body = rel.body || '';
const START = '<!-- PC-DOWNLOAD-START -->';
const END = '<!-- PC-DOWNLOAD-END -->';
const block = `${START}

### 电脑离线版（Windows / Mac · 支持窗口、全屏与任意拉伸）

| 平台 | 安装包 | 使用方式 |
|---|---|---|
| **Windows 10/11（推荐安装版）** | [wulai-${ver}-win-setup.exe](https://github.com/Arxun/wulai/releases/download/v${ver}/wulai-${ver}-win-setup.exe) | **双击 exe 自动安装并启动**（无需解压工具，最省心）。首次若弹蓝色「Windows 已保护你的电脑」，点 **「更多信息」→「仍要运行」**。 |
| **Windows 压缩包备选** | [wulai-${ver}-win.7z](https://github.com/Arxun/wulai/releases/download/v${ver}/wulai-${ver}-win.7z)（7z 更小） / [wulai-${ver}-win.zip](https://github.com/Arxun/wulai/releases/download/v${ver}/wulai-${ver}-win.zip) | 用 Bandizip / 7-Zip 解压整个 \`Wulai\` 文件夹后双击 \`Wulai.exe\`。**建议浏览器直接下载**（勿用多线程下载器拼临时链接），可用 [SHA256SUMS.txt](https://github.com/Arxun/wulai/releases/download/v${ver}/SHA256SUMS.txt) 核对。 |
| **macOS（Apple 芯片）** | \`wulai-${ver}-mac.zip\` | 解压出 \`武来.app\` 直接双击（本包为 ad-hoc 自签未公证，若提示无法验证开发者，右键图标 →「打开」即可）。 |

**窗口与全屏（本版已实机自动化验证）**
- 支持原生窗口标题栏拖拽移动、最大化/最小化按钮、拖动任意边框自由拉伸窗口，3D 画面与 HUD 实时铺满适配（不留黑边、不拉伸变形）；
- **三种方式切换全屏**：键盘按 **F11**（MacBook 部分机型需 \`Fn+F11\` 或按 \`Ctrl+Cmd+F\`）；或游戏内按 **Esc** 打开「系统」菜单点右上角 **「全屏 / 窗口」** 按钮；或顶部菜单栏「视图 → 切换全屏」。

${END}`;

if (body.includes(START) && body.includes(END)) {
  const re = new RegExp(`${START}[\\s\\S]*?${END}`);
  body = body.replace(re, block);
} else {
  body = `${body.trim()}\n\n${block}\n`;
}
await api(`https://api.github.com/repos/Arxun/wulai/releases/${rel.id}`, {
  method: 'PATCH',
  body: JSON.stringify({ body }),
});
console.log(`Updated PC section in Release ${relTag} (${rel.html_url})`);
