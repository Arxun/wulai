#!/usr/bin/env bash
# 雕一个角色：tools/cast/build.sh <角色> [输出.glb] [只建哪几个部件...]
# 例：tools/cast/build.sh qingwu
#     tools/cast/build.sh xiaohe /tmp/x.glb hair head
set -euo pipefail
cd "$(dirname "$0")"
NAME="${1:?用法：build.sh <角色> [输出.glb] [部件...]}"
shift
PY="${PYTHON:-python3.11}"
# 依赖：numpy scikit-image scipy Pillow fast-simplification
#   $PY -m pip install --target pydeps numpy scikit-image scipy Pillow fast-simplification
export PYTHONPATH="$PWD:$PWD/pydeps:$PWD/../image-to-3d/pylib:${PYTHONPATH:-}"
exec "$PY" "$NAME.py" "$@"
