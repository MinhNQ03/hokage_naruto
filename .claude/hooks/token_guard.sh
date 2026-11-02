#!/usr/bin/env bash
# PreToolUse cho job DeepSeek: chặn đọc NGUYÊN file lớn (ngốn token). Thông báo KHÔNG dùng tiền tố
# "BLOCKED by dsh_guard" để watch.sh không coi đây là vi phạm luật (mã 4).
input=$(cat)
msg=$(printf '%s' "$input" | python3 -c '
import json,os,re,shlex,sys
LIMIT=30000
try: d=json.load(sys.stdin)
except Exception: sys.exit(0)
tool=str(d.get("tool_name","")); ti=d.get("tool_input") or {}
big=lambda p: os.path.isfile(p) and os.path.getsize(p)>LIMIT
hint="dùng codebase-memory (search_code, get_code_snippet, get_file_outline) hoặc grep -n rồi sed -n đúng đoạn"
if re.search(r"ash|shell|pwsh|exec",tool,re.I):
    cmd=str(ti.get("command",""))
    for seg in re.split(r"[;&|\n]+",cmd):
        try: w=shlex.split(seg)
        except Exception: continue
        if w and w[0] in ("cat","less","more"):
            for a in w[1:]:
                if not a.startswith("-") and big(a): print("%s lớn hơn 30 KB, %s"%(a,hint)); sys.exit(0)
elif re.search(r"read|view|open",tool,re.I):
    p=str(ti.get("file_path") or ti.get("path") or "")
    ranged=any(k in ti for k in ("limit","offset","end_line","start_line","line_range","lines"))
    if p and not ranged and big(p): print("%s lớn hơn 30 KB, %s"%(p,hint))
' 2>/dev/null)
[ -n "$msg" ] && { echo "BLOCKED by token_guard: $msg" >&2; exit 2; }
exit 0
