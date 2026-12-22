#!/bin/sh
set -u

# Docker Desktop では、ホストで足したファイルがコンテナから見たディレクトリの更新時刻に現れず、PHPStan は前回控えた
# ファイル一覧を使い続けて見落とす。控えの置き場所を毎回変え、結果のキャッシュだけを resultCachePath で引き継ぐ。
TMPDIR=$(mktemp -d) || exit 1
export TMPDIR
trap 'rm -rf "$TMPDIR"' EXIT
trap 'exit 130' INT TERM
# PHPStan は resultCachePath の親ディレクトリを作らず、無いと失敗する。
mkdir -p /tmp/phpstan

vendor/bin/phpstan analyse --memory-limit=2G "$@"
