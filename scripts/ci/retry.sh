#!/usr/bin/env bash
# 一時的な失敗で配備を止めないよう、間隔を空けて3回まで試す。
for attempt in 1 2 3; do
  "$@" && exit 0
  [ "$attempt" = 3 ] || sleep "$((attempt * 30))"
done
exit 1
