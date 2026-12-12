#!/usr/bin/env bash
# systemd の ExecStopPost から呼ばれ、集計の結果を Discord に知らせる。
# ExecStopPost は時間切れや強制終了でも必ず呼ばれるので、失敗の通知が漏れない。
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/share/mise/installs/node/lts/bin:$PATH"
exec node --env-file=.env --import tsx scripts/notify-result.ts
