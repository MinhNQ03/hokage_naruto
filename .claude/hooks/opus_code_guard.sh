#!/usr/bin/env bash
# PreToolUse(Edit|Write|NotebookEdit) — LUẬT người dùng 2026-11-07: Claude chính (Opus) KHÔNG viết code game/test.
# Code + test do DeepSeek (run.sh); DeepSeek hết tiền ⇒ agent model rẻ nhất phù hợp (haiku → sonnet).
# Agent con có `agent_id` trong input hook ⇒ được sửa. Opus chỉ sửa tài liệu/prompt/skill/hook/công cụ dsh.
python3 -I -c '
import json,sys,re
try: d=json.load(sys.stdin)
except Exception: sys.exit(0)
if d.get("agent_id"): sys.exit(0)
ti=d.get("tool_input") or {}
p=str(ti.get("file_path") or ti.get("notebook_path") or "")
if re.search(r"/work/(server|client/src|admin|tools/tests|tools/click)/", p) and not p.endswith(".md"):
    sys.stderr.write("BLOCKED by opus_code_guard: Opus không viết code game/test (%s). Giao DeepSeek (work/tools/dsh/rerun_on_api_error.sh); DeepSeek hết tiền (work/tools/dsh/balance.sh = 0) ⇒ Agent model \"haiku\" (việc nhỏ/test/tìm) hoặc \"sonnet\" (logic nhiều file), prompt theo skill token-lean mục 3b.\n" % p)
    sys.exit(2)
'
