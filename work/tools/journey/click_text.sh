#!/bin/bash
# Bấm CHUỘT THẬT vào nút/nhãn có chữ cho trước — lấy toạ độ từ /ui (chính xác hơn ước lượng từ ảnh).
#   bash work/tools/journey/click_text.sh "OK" [port] [index]
TXT=$1; P=${2:-9333}; IDX=${3:-0}
R=$(curl -s -G "http://127.0.0.1:$P/ui" --data-urlencode "q=$TXT")
COORD=$(echo "$R" | python3 -c "
import json,sys
d=json.load(sys.stdin)
idx=int('$IDX')
hits=[n for n in d['nodes'] if ('$TXT' in (n.get('text') or ''))]
if len(hits)<=idx: print(''); raise SystemExit
print(hits[idx]['x'], hits[idx]['y'])
")
[ -z "$COORD" ] && { echo "not-found: $TXT"; exit 1; }
set -- $COORD
curl -s "http://127.0.0.1:$P/click?x=$1&y=$2" > /dev/null
echo "clicked '$TXT' at $1,$2"
