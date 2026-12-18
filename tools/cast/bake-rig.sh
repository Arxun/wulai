#!/bin/bash
# 重新烘焙小武的骨骼和动作：tools/cast/bake-rig.sh
# 贴图沿用上一份 xiaowu-rig.glb 里的，所以只改动作时不需要 jpeglib。
set -euo pipefail
cd "$(dirname "$0")/../.."
work="node_modules/.cache/xiaowu"
mkdir -p "$work"
cp public/models/hero/xiaowu-rig.glb "$work/prev-rig.glb"
TMPDIR="$PWD/$work" node tools/cast/rig-xiaowu.mjs --reuse-atlas "$PWD/$work/prev-rig.glb"
