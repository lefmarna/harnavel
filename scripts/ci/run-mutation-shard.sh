#!/usr/bin/env bash
set -euo pipefail

# 使い方: run-mutation-shard.sh <0 から始まる番号> <分割数>
shard=$(php scripts/ci/mutation-shard.php "$1" "$2")
if [ -z "$shard" ]; then
  echo "割り当てたクラスはありません。"
  exit 0
fi
mapfile -t shard <<< "$shard"

# 分けると割り当てたクラスの変異が 0 件になりうるので、0 件を失敗にしない。
exec vendor/bin/pest --mutate --covered-only --no-progress --min=100 \
  --ignore-min-score-on-zero-mutations "${shard[@]}"
