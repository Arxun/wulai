#!/usr/bin/env bash
# 本地一键打安卓离线 APK 并输出到桌面「武来」文件夹（后续所有打包应用统一放入该目录）。
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

# Node 22（若默认 shell 是旧 node，自动切 nvm node22 目录）
if [ -d "$HOME/.nvm/versions/node" ]; then
  NVM22_BIN="$(ls -d "$HOME/.nvm/versions/node"/v22.* 2>/dev/null | sort -V | tail -n 1)/bin"
  if [ -x "$NVM22_BIN/node" ]; then
    export PATH="$NVM22_BIN:$PATH"
  fi
fi

# JDK 17 与 Android SDK（默认本机 Zulu17 + ~/Library/Android/sdk）
if [ -z "${JAVA_HOME:-}" ] && [ -d "/Library/Java/JavaVirtualMachines/zulu-17.jdk/Contents/Home" ]; then
  export JAVA_HOME="/Library/Java/JavaVirtualMachines/zulu-17.jdk/Contents/Home"
fi
if [ -z "${ANDROID_HOME:-}" ] && [ -d "$HOME/Library/Android/sdk" ]; then
  export ANDROID_HOME="$HOME/Library/Android/sdk"
fi
export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$ANDROID_HOME}"
echo "sdk.dir=$ANDROID_HOME" > android/local.properties

DEST_DIR="${WULAI_OUTPUT_DIR:-$HOME/Desktop/武来}"
mkdir -p "$DEST_DIR"
VERSION=$(python3 -c "import json; print(json.load(open('package.json'))['version'])")

echo "[本地打包] 1/3 构建离线 web 包与精简资源…"
python3 tools/apk/prepare_offline_dist.py

echo "[本地打包] 2/3 同步 Capacitor 资源到安卓工程…"
./node_modules/.bin/cap copy android

echo "[本地打包] 3/3 Gradle 编译 APK…"
(cd android && ./gradlew assembleDebug)

SRC_APK="android/app/build/outputs/apk/debug/app-debug.apk"
find "$DEST_DIR" -maxdepth 1 -type f -name '武来-*.apk' ! -name "武来-${VERSION}.apk" -delete 2>/dev/null || true
OUT_APK="$DEST_DIR/武来-${VERSION}.apk"
cp "$SRC_APK" "$OUT_APK"
echo "已输出到桌面武来文件夹："
ls -lh "$OUT_APK"
