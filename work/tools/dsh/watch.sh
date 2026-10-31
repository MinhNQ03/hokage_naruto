#!/usr/bin/env bash
# Watchdog for a running DeepSeek job: watch.sh <label> [stall_minutes=15]
# Exit 0 = job finished; 2 = stalled; 3 = new commit on the job's branch (review it now);
# 5 = DeepSeek balance ran out (QUOTA) -> Claude takes over; 4 = guard hook blocked rule violations repeatedly. WATCH_REPO = worktree the job runs in.
label=$1; stall=${2:-15}
cd "${WATCH_REPO:-$(dirname "$0")/../../..}" || exit 1
err="work/tools/reports/dsh/$label.err"
head0=$(git rev-parse HEAD); blocked0=$(grep -c "BLOCKED by dsh_guard" "$err" 2>/dev/null; true)
while true; do
  grep -qE "QUOTA|Insufficient Balance" "$err" 2>/dev/null && { echo "QUOTA $label: DeepSeek hết tiền — Claude làm thay"; tail -c 300 "$err"; exit 5; }
  pgrep -f "$(pwd)/work/tools/dsh/headless.patch.yml" > /dev/null || { echo "DONE $label"; exit 0; }
  head=$(git rev-parse HEAD)
  # Only code commits wake Claude (docs/tests/report commits are reviewed at the end).
  if [ "$head" != "$head0" ]; then
    if git diff --name-only "$head0" "$head" | grep -qE '^work/(server|client)/'; then echo "COMMIT $label:"; git log --oneline "$head0..$head"; exit 3; fi
    head0=$head
  fi
  blocked=$(grep -c "BLOCKED by dsh_guard" "$err" 2>/dev/null; true)
  if [ $(( ${blocked:-0} - ${blocked0:-0} )) -ge 2 ]; then echo "VIOLATIONS $label:"; grep -o "BLOCKED by dsh_guard: [^(]*" "$err" | tail -3; exit 4; fi
  age=$(( ( $(date +%s) - $(stat -c %Y "$err" 2>/dev/null || date +%s) ) / 60 ))
  if [ "$age" -ge "$stall" ]; then echo "STALLED $label: no output for ${age} min"; tail -c 800 "$err"; exit 2; fi
  sleep 30
done
