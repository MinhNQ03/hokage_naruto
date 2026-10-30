#!/usr/bin/env bash
# Stop hook: if a background game test is still running, block ending the turn once so
# Claude starts independent work instead of idling. stop_hook_active prevents a loop.
input=$(cat)
if printf '%s' "$input" | grep -q '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  exit 0
fi
running=$(pgrep -fa 'sweep\.js|cdp_run\.js|check_paths\.js' | grep -v pgrep | head -3)
if [ -n "$running" ]; then
  printf '%s\n' '{"decision":"block","reason":"A background game test is still running. Before ending the turn, start the independent work that does not depend on it (read partial results, fix handlers in another domain, scan, update docs, or spawn agents). See .claude/skills/ninja-bug-scan Rules."}'
  exit 0
fi
printf '%s\n' '{"systemMessage":"Nhắc: nếu còn test nền hoặc agent đang chạy, làm song song công việc độc lập trước khi chờ (xem .claude/skills/ninja-bug-scan)."}'
