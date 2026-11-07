#!/usr/bin/env bash
# Chạy job DeepSeek và TỰ CHẠY LẠI khi API lỗi tạm thời (500 / STREAM_CLOSED / timeout), tối đa 3 lần,
# chờ API sống lại (ping 2 phút/lần) trước mỗi lần chạy lại. Lỗi khác hoặc job xong ⇒ dừng.
#   rerun_on_api_error.sh <clone> <label> <prompt-file> [env VAR=... truyền qua môi trường]
clone=$1; label=$2; pf=$3
set -a; . ~/.dsh/deepseek.env; set +a
ping_ok() { [ "$(curl -s -m 60 -o /dev/null -w '%{http_code}' https://api.deepseek.com/chat/completions -H "Authorization: Bearer $DEEPSEEK_API_KEY" -H 'Content-Type: application/json' -d '{"model":"deepseek-flash","max_tokens":5,"messages":[{"role":"user","content":"ping"}]}')" = 200 ]; }
for try in 1 2 3 4; do
  until ping_ok; do echo "$(date +%T) API lỗi, chờ"; sleep 120; done
  extra=""; [ $try -gt 1 ] && extra=" (Lần chạy lại $try do API lỗi: chạy git log/diff trước, giữ phần đã commit, làm tiếp phần còn lại.)"
  ( cd "$clone" && bash "$clone/work/tools/dsh/run.sh" "$label" "$(cat "$pf")$extra" )
  err=$(tail -c 400 "$clone/work/tools/reports/dsh/$label.err" 2>/dev/null)
  grep -q "VƯỢT NGÂN SÁCH" "$clone/work/tools/reports/dsh/$label.err" 2>/dev/null && { echo "$label DỪNG: vượt ngân sách token (không chạy lại)"; exit 9; }
  echo "$err" | grep -qE "Internal Server Error|STREAM_CLOSED|ETIMEDOUT|ECONNRESET|503|502" || { echo "$label xong (lần $try)"; exit 0; }
  echo "$(date +%T) $label chết vì lỗi API, chạy lại"
done
echo "$label: API lỗi quá 4 lần"; exit 1
