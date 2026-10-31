#!/usr/bin/env bash
# Watchdog for a running DeepSeek job: work/tools/dsh/watch.sh <label> [stall_minutes=15]
# Exits 0 when the job is gone (finished), 2 when its stream has not grown for stall_minutes.
label=$1; stall=${2:-15}
cd "$(dirname "$0")/../../.." || exit 1
err="work/tools/reports/dsh/$label.err"
while true; do
  pgrep -f "dsh/headless.patch.yml" > /dev/null || { echo "DONE $label"; exit 0; }
  age=$(( ( $(date +%s) - $(stat -c %Y "$err" 2>/dev/null || date +%s) ) / 60 ))
  if [ "$age" -ge "$stall" ]; then
    echo "STALLED $label: no output for ${age} min; last lines:"; tail -c 800 "$err"; exit 2
  fi
  sleep 60
done
