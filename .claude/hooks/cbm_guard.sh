#!/usr/bin/env bash
# Ép "codebase-memory TRƯỚC" bằng code (người dùng 10/11: đã dặn mọi tình huống mà J128 gọi 0 lần).
#   cbm_guard.sh mark  — PostToolUse: công cụ codebase-memory vừa chạy ⇒ ghi dấu cho phiên/job.
#   cbm_guard.sh check — PreToolUse: grep/sed/cat/head/tail/awk/rg/find hoặc Read vào code game
#                        (work/server, work/client/src, work/admin) khi phiên CHƯA gọi codebase-memory ⇒ chặn.
# Dùng cho cả Claude (.claude/settings.json) lẫn DeepSeek (dsh_hooks.json). Sau lần gọi đầu, grep đúng
# đoạn vẫn được (codebase-memory không có chuỗi / thiếu file mới).
mode=${1:-check}
input=$(cat)
printf '%s' "$input" | MODE="$mode" python3 -c '
import json,os,re,shlex,sys,hashlib
try: d=json.load(sys.stdin)
except Exception: sys.exit(0)
tool=str(d.get("tool_name","")); ti=d.get("tool_input") or {}
key=str(d.get("session_id") or d.get("transcript_path") or os.getcwd())
mark="/tmp/cbm_used_"+hashlib.md5(key.encode()).hexdigest()[:16]
CBM=re.compile(r"codebase.memory|search_code|search_graph|get_code_snippet|get_file_outline|trace_path|query_graph",re.I)
if os.environ["MODE"]=="mark":
    if CBM.search(tool): open(mark,"w").write(tool)
    sys.exit(0)
if CBM.search(tool) or os.path.exists(mark): sys.exit(0)
GAME=re.compile(r"work/(server|client/src|admin)(/|\b)")
hit=None
if re.search(r"ash|shell|pwsh|exec",tool,re.I):
    cmd=str(ti.get("command",""))
    for seg in re.split(r"[;&|\n]+",cmd):
        try: w=shlex.split(seg)
        except Exception: continue
        if w and w[0] in ("grep","rg","sed","cat","head","tail","awk","find","less") and GAME.search(seg): hit=seg.strip()[:80]; break
elif re.search(r"read|view|open",tool,re.I):
    p=str(ti.get("file_path") or ti.get("path") or "")
    if GAME.search(p): hit=p
if hit:
    sys.stderr.write("BLOCKED by cbm_guard: tra code game phải gọi codebase-memory TRƯỚC (search_code → get_code_snippet, project home-minhnq03-Downloads-game-ninja-te1bbb1-lc3a0m hoặc project của clone job). Lệnh bị chặn: %s\n"%hit)
    sys.exit(2)
'
