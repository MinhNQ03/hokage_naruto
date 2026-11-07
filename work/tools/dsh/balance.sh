#!/usr/bin/env bash
# In số dư DeepSeek (USD). 0 hoặc lỗi ⇒ dùng agent Claude rẻ (skill token-lean mục 3b).
set -a; . ~/.dsh/deepseek.env 2>/dev/null; set +a
curl -s -m 20 https://api.deepseek.com/user/balance -H "Authorization: Bearer $DEEPSEEK_API_KEY" \
  | python3 -I -c 'import json,sys
try: print(json.load(sys.stdin)["balance_infos"][0]["total_balance"])
except Exception: print("0")'
