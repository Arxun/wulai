#!/usr/bin/env bash
# 把指定版本（默认读 package.json version）的云端 iOS 真机自签包与匹配教程同步到桌面「武来」文件夹，
# 保证桌面同时有：武来-<版本>.apk（本地 npm run apk:local 产出）、wulai-<版本>.ipa、给朋友-iOS安装教程.html。
# 注：线上 Release 附件名固定用 ASCII wulai-<版本>.ipa（GitHub 会吞中文文件名），教程内引用名也与此保持一致。
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

VER="${1:-$(python3 -c "import json; print(json.load(open('package.json'))['version'])")}"
DEST_DIR="${WULAI_OUTPUT_DIR:-$HOME/Desktop/武来}"
mkdir -p "$DEST_DIR"

find "$DEST_DIR" -maxdepth 1 -type f -name 'wulai-*.ipa' ! -name "wulai-${VER}.ipa" -delete 2>/dev/null || true
find "$DEST_DIR" -maxdepth 1 -type f -name '给朋友-iOS安装教程*.html' -delete 2>/dev/null || true

URL="https://github.com/Arxun/wulai/releases/download/v${VER}/wulai-${VER}.ipa"
curl -f -L --retry 3 --max-time 600 -o "$DEST_DIR/wulai-${VER}.ipa" "$URL"
python3 tools/ios/build_sideload_guide.py --version "$VER" --out "$DEST_DIR/给朋友-iOS安装教程.html" --ipa-name "wulai-${VER}.ipa"

echo "桌面武来文件夹已同步："
ls -lh "$DEST_DIR"
