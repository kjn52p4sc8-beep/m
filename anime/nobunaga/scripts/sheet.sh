#!/usr/bin/env bash
# build/stills の静止画を横並びの確認用シートにまとめる
set -e
cd "$(dirname "$0")/.."
files=(build/stills/*.png)
n=${#files[@]}
ffmpeg -y -loglevel error $(for f in "${files[@]}"; do echo -i "$f"; done) -filter_complex "$(for i in $(seq 0 $((n-1))); do echo -n "[$i]scale=360:-1[v$i];"; done)$(for i in $(seq 0 $((n-1))); do echo -n "[v$i]"; done)hstack=inputs=$n" build/sheet.png
