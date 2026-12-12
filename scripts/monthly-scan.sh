#!/usr/bin/env bash
# em105 の systemd タイマーから呼ばれる月イチ集計。前月分を集計する。
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/share/mise/installs/node/lts/bin:$PATH"

period=$(node --import tsx scripts/target-period.ts)
echo "集計期間: $period"
exec node --env-file=.env --import tsx src/scan.ts "$period"
