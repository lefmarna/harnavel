#!/usr/bin/env bash
set -euo pipefail

# 使い方: run-mutation-shard.sh <0 から始まる番号> <分割数>
classes=$(php scripts/ci/mutation-shard.php "$1" "$2")
if [ -z "$classes" ]; then
  echo "割り当てたクラスはありません。"
  exit 0
fi

exec scripts/run-mutation.sh "$classes"
