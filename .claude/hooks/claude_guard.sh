#!/usr/bin/env bash
# PreToolUse(Bash) cho Claude: chặn các lỗi đã lặp lại nhiều lần.
#  - pkill -f / pgrep -f: khớp luôn lệnh shell của chính Claude ⇒ tự giết (exit 144, 2026-11-07 ×3).
#  - chạy job DeepSeek không qua run.sh (bỏ qua ngân sách token + rút gọn ngữ cảnh).
#  - DSH_BUDGET_M > 60 mà không có DSH_BUDGET_WHY (job tốn: J117 ~500M, J118 ~330M token, 2026-11-07).
raw=$(cat)
cmd=$(printf '%s' "$raw" | python3 -I -c 'import json,sys
try: print(json.load(sys.stdin).get("tool_input",{}).get("command",""))
except Exception: pass')
agent=$(printf '%s' "$raw" | python3 -I -c 'import json,sys
try: print(json.load(sys.stdin).get("agent_id") or "")
except Exception: pass')
block(){ echo "BLOCKED by claude_guard: $1" >&2; exit 2; }
printf '%s' "$cmd" | grep -qE '(^|[;&|(]\s*)(sudo\s+)?p(kill|grep)\s+(-\w+\s+)*-\w*f' && block "không dùng pkill/pgrep -f; theo dõi bằng PID (\$!) hoặc stop_job.sh <clone>"
printf '%s' "$cmd" | grep -q 'DeepSeek-Harness/resources/harness/lib/bin.js' && ! printf '%s' "$cmd" | grep -q 'dshtest' && block "chạy job qua work/tools/dsh/rerun_on_api_error.sh hoặc supervise.sh (run.sh giữ ngân sách token)"
b=$(printf '%s' "$cmd" | grep -oE 'DSH_BUDGET_M=[0-9]+' | head -1 | cut -d= -f2)
[ -n "$b" ] && [ "$b" -gt 60 ] && ! printf '%s' "$cmd" | grep -q 'DSH_BUDGET_WHY=' && block "DSH_BUDGET_M=$b > 60 cần DSH_BUDGET_WHY=\"lý do\"; việc lớn thì chia nhiều job nhỏ"
# Tìm code bằng grep -r/rg/find trên cả thư mục code ⇒ chặn, bắt dùng MCP codebase-memory (search_code/search_graph).
# grep -n trên MỘT file cụ thể vẫn được (đọc đúng đoạn sau khi index đã chỉ ra file).
if printf '%s' "$cmd" | grep -qE '(^|[;&|(] *)(grep +(-[a-zA-Z]*[rR]|--recursive)|rg |find +[^|]*work/|git +(-C +[^ ]+ +)?grep )' \
   && printf '%s' "$cmd" | grep -qE 'work/(client/src|server|admin)|client/src|modules/|handlers|baseModel|(^|[ /])src( |/|$)|(^|[ /])server( |/|$)|(^|[ /])admin( |/|$)| \. |\.$'; then
  block "tìm code dùng MCP codebase-memory trước (search_code pattern / search_graph / get_code_snippet, project home-minhnq03-Downloads-game-ninja-te1bbb1-lc3a0m); grep -n chỉ trên 1 file đã biết"
fi
# Opus (không phải agent con) ghi file code game/test qua Bash (sed -i, python open(...,"w"), > file) ⇒ chặn.
if [ -z "$agent" ] && printf '%s' "$cmd" | grep -qE 'work/(server|client/src|admin|tools/tests)/|handlers/|tests/t[0-9]' \
   && printf '%s' "$cmd" | grep -qE "sed +-i|open\([^)]*['\"]w['\"]|(^|[^>2])> *[^ &]*work/(server|client/src|admin|tools/tests)/|cat +> |tee "; then
  block "Opus không sửa code game/test (kể cả qua Bash). Giao DeepSeek; hết tiền ⇒ Agent model haiku/sonnet (skill token-lean 3b)"
fi
exit 0
