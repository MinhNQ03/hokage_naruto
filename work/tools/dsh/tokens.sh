#!/usr/bin/env bash
# Tổng token một job DeepSeek đã tiêu (đọc log phiên trong DSH_HOME, lọc bản ghi trùng).
#   tokens.sh <label>  → in: "<tổng> <số lần gọi> <ngữ cảnh lớn nhất>" (tổng = đọc vào + cache + viết ra)
h="$HOME/.dsh-worker/jobs/$1/sessions"; [ -d "$h" ] || { echo "0 0 0"; exit 0; }
find "$h" -name 'session.jsonl.zstd' -print0 | xargs -0 -r -n1 zstd -dcq 2>/dev/null | python3 -I -c '
import sys,re,json
seen=set();t=n=mx=0
for line in sys.stdin:
    for m in re.finditer(r"\{[^{}]*\"inputTokens\"[^{}]*\}",line):
        s=m.group(0)
        if s in seen: continue
        seen.add(s)
        try: d=json.loads(s)
        except Exception: continue
        c=d.get("inputTokens",0)+d.get("cacheReadTokens",0); n+=1; mx=max(mx,c); t+=c+d.get("outputTokens",0)
print(t,n,mx)'
