#!/usr/bin/env bash
# 《武来》本地一键发布脚本：绕过 GitHub Actions 的 PAT 云端令牌，直接用本机 git 登录凭据发布到
# https://arxun.github.io/wulai/ （底层仓库 Arxun/arxun.github.io 的 wulai/ 子目录）。
#
# 用法：
#   bash tools/deploy-pages.sh                 # 跑全量测试 → build → 推 Pages 仓库 → 实测线上指纹
#   bash tools/deploy-pages.sh --skip-tests    # 跳过测试直接构建发布（着急时可用）
#   bash tools/deploy-pages.sh -y              # 非交互模式：工作区有未提交改动也不询问、直接基于当前工作区发
#   bash tools/deploy-pages.sh --help          # 查看帮助
#
# 注意：本机 git 凭据必须对 https://github.com/Arxun/arxun.github.io 有 push 写权限。

set -euo pipefail

PAGES_REPO="https://github.com/Arxun/arxun.github.io.git"
SITE_URL="https://arxun.github.io/wulai"
SUBDIR="wulai"

SKIP_TESTS=0
SKIP_VERIFY=0
ASSUME_YES=0

for arg in "$@"; do
  case "$arg" in
    --skip-tests) SKIP_TESTS=1 ;;
    --skip-verify) SKIP_VERIFY=1 ;;
    -y|--yes) ASSUME_YES=1 ;;
    -h|--help)
      sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "未知参数: $arg（用 --help 查看用法）" >&2
      exit 1
      ;;
  esac
done

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "============================================================"
echo " 《武来》本地一键发布 → ${SITE_URL}/"
echo "============================================================"

# 1. 确保 Node >= 20（本机默认 shell 可能是 nvm 的 Node 16，且 nvm.sh 与 set -u 不兼容，需临时放开 -u）
node_major() { node -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/'; }
CUR_MAJOR="$(node_major || echo 0)"
if [ -z "$CUR_MAJOR" ] || [ "$CUR_MAJOR" -lt 20 ]; then
  echo "当前 node=$(node -v 2>/dev/null || echo 未安装)，版本 <20，尝试切换 nvm Node 22..."
  set +u
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [ -s "$NVM_DIR/nvm.sh" ]; then
    # shellcheck disable=SC1091
    . "$NVM_DIR/nvm.sh"
    nvm use 22 >/dev/null 2>&1 || nvm use --lts >/dev/null 2>&1 || true
  fi
  set -u
  CUR_MAJOR="$(node_major || echo 0)"
fi
if [ -z "$CUR_MAJOR" ] || [ "$CUR_MAJOR" -lt 20 ]; then
  echo "错误：需要 Node >= 20 才能构建，当前 node=$(node -v 2>/dev/null || echo 未找到)。请先 nvm use 22 后重跑。" >&2
  exit 1
fi
echo "Node 版本 OK: $(node -v) | npm $(npm -v)"

# 2. 检查工作区与临时目录清理钩子
if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "错误：当前目录不在 git 仓库内。" >&2
  exit 1
fi
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
SHA="$(git rev-parse --short HEAD)"
DIRTY_COUNT="$(git status --porcelain | wc -l | tr -d ' ')"
if [ "$DIRTY_COUNT" != "0" ]; then
  echo "提示：工作区有 ${DIRTY_COUNT} 处未提交改动（分支 ${BRANCH}），脚本将基于当前工作区构建发布。未提交文件包括："
  git status --porcelain | head -n 20 | sed 's/^/    /'
  if [ "$ASSUME_YES" -eq 0 ]; then
    if [ -t 0 ]; then
      read -r -p "确认继续？[y/N] " ans
      case "$ans" in y|Y|yes|YES) ;; *) echo "已取消。"; exit 1 ;; esac
    else
      echo "非交互环境请加 -y/--yes 确认基于未提交改动发布。" >&2
      exit 1
    fi
  fi
else
  echo "工作区干净：分支 ${BRANCH} @ ${SHA}"
fi

TMP_DIR=""
cleanup() {
  if [ -n "$TMP_DIR" ] && [ -d "$TMP_DIR" ]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT INT TERM

# 3. 跑测试（显式 run 避免进入 watch 模式卡死）
if [ "$SKIP_TESTS" -eq 0 ]; then
  echo ""
  echo "[1/4] 运行全量测试（npx vitest run）..."
  npx vitest run
  echo "测试全部通过 ✓"
else
  echo "[1/4] 已跳过测试（--skip-tests）"
fi

# 4. 构建
echo ""
echo "[2/4] 运行生产构建（npm run build）..."
npm run build
if [ ! -f "dist/index.html" ]; then
  echo "错误：构建完成但未找到 dist/index.html" >&2
  exit 1
fi
EXPECTED_JS="$(grep -oE 'assets/index-[^"'"'"' >]+\.js' dist/index.html | head -n 1 || true)"
echo "构建完成 ✓ 入口资源: ${EXPECTED_JS:-未知}"

# 5. 推到 Pages 仓库（只替换 wulai/ 子目录，不动 arxun.github.io 其它任何文件）
echo ""
echo "[3/4] 发布到 Arxun/arxun.github.io 的 ${SUBDIR}/ 目录..."
export GIT_TERMINAL_PROMPT=0
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/wulai-pages-deploy.XXXXXX")"
git clone --depth=1 "$PAGES_REPO" "$TMP_DIR/pages"

rm -rf "${TMP_DIR}/pages/${SUBDIR}"
mkdir -p "${TMP_DIR}/pages/${SUBDIR}"
cp -R dist/. "${TMP_DIR}/pages/${SUBDIR}/"
touch "${TMP_DIR}/pages/${SUBDIR}/.nojekyll"

cd "$TMP_DIR/pages"
git config user.name "dongxun"
git config user.email "dongxun@quicktron.com"
git add -A "$SUBDIR"

if git diff --staged --quiet; then
  echo "线上 ${SUBDIR}/ 文件内容与本次构建完全一致，无需重复推送 ✓"
else
  git commit -q -m "deploy wulai from Arxun/wulai@${SHA} (local deploy-pages.sh)"
  echo "正在上传产物到 GitHub（包较大时取决于本机上行带宽，请稍候）..."
  git push origin HEAD:main
  echo "推送成功 ✓ commit=$(git rev-parse --short HEAD)"
fi

# 6. 实测线上资源指纹（CDN 刷新一般 30~90 秒）
echo ""
if [ "$SKIP_VERIFY" -eq 1 ]; then
  echo "[4/4] 已跳过线上验证（--skip-verify）。发布流程结束。"
  exit 0
fi
echo "[4/4] 检查线上 ${SITE_URL}/ 是否已切到新资源..."
if [ -z "$EXPECTED_JS" ]; then
  echo "未能从 dist/index.html 解析入口 JS 名，请手动强刷 ${SITE_URL}/ 确认。"
  exit 0
fi

for i in $(seq 1 20); do
  LIVE_HTML="$(curl -sL --max-time 15 "${SITE_URL}/index.html?t=$(date +%s)" || true)"
  if printf '%s' "$LIVE_HTML" | grep -qF "$EXPECTED_JS"; then
    CODE="$(curl -sL -o /dev/null -w '%{http_code}' --max-time 20 "${SITE_URL}/${EXPECTED_JS}")"
    if [ "$CODE" = "200" ]; then
      echo "线上已更新并验证通过 ✓ ${EXPECTED_JS} 返回 HTTP 200"
      echo "请访问 ${SITE_URL}/ 查看（若浏览器仍显示旧页面，按 Cmd+Shift+R / Ctrl+F5 强刷）。"
      exit 0
    fi
    echo "[$i] HTML 已更新但 JS 尚未就绪（HTTP $CODE），继续等待..."
  fi
  sleep 6
done

echo "注意：产物已推送到 Pages 仓库，但 2 分钟内线上 CDN 仍未返回新资源指纹。"
echo "请稍等 1~2 分钟后强刷 ${SITE_URL}/ 查看，或检查 GitHub 仓库 Settings → Pages 构建状态。" >&2
exit 2
