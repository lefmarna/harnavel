#!/usr/bin/env bash
set -euo pipefail

# 使い方: run-mutation.sh [クラス,...]
# クラスを省くと、mutates() か covers() で宣言したクラスをすべて試す。分割した CI でも手元でも同じ結果になるよう、
# 宣言のあるテストファイルはいつもすべて読み込む。
root=$(cd "$(dirname "$0")/.." && pwd)
# shellcheck disable=SC2016 # PHP の変数なので、シェルには展開させない
declared=$(php -r '
  require $argv[1]."/vendor/autoload.php";
  require $argv[1]."/scripts/mutation-declarations.php";
  $declarations = declaredMutations();
  $classes = array_unique(array_merge(...array_values($declarations)));
  sort($classes);
  echo implode(",", $classes), "\n", implode("\n", array_keys($declarations));
' "$root")
mapfile -t lines <<< "$declared"
classes=${1:-${lines[0]}}

mkdir -p vendor/pestphp/pest-plugin-mutate/.temp/mutations
output=$(mktemp)
trap 'rm -f "$output"' EXIT
vendor/bin/pest --mutate --covered-only --no-progress --min=100 \
  --ignore-min-score-on-zero-mutations "--class=$classes" "${lines[@]:1}" | tee "$output"

# pest は変異のあるファイルだけを出力し、変異が無いクラスは守られていないのに合格とする。
IFS=, read -ra targets <<< "$classes"
unprotected=()
for class in "${targets[@]}"; do
  file=${class#App\\}
  grep -qF "app/${file//\\//}.php" "$output" || unprotected+=("$class")
done

if [ "${#unprotected[@]}" -gt 0 ]; then
  {
    echo "変異が1件も作られず、mutates() の宣言が何も守っていないクラスがあります。"
    printf '  %s\n' "${unprotected[@]}"
    echo "宣言したテストからそのクラスの処理へ届くようにしてください。enum や、変異できる処理のないクラスは宣言できません。"
  } >&2
  exit 1
fi
