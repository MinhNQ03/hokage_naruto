#!/usr/bin/env bash
# Chạy job DeepSeek và TỰ CHẠY LẠI khi API lỗi tạm thời (500 / STREAM_CLOSED / timeout), tối đa 3 lần,
# chờ API sống lại (ping 2 phút/lần) trước mỗi lần chạy lại. Lỗi khác hoặc job xong ⇒ dừng.
#   rerun_on_api_error.sh <clone> <label> <prompt-file> [env VAR=... truyền qua môi trường]
clone=$1; label=$2; pf=$3
# Chặn job chạy không đề (J127 2026-11-11: đường dẫn tương đối, cd vào clone ⇒ cat lỗi, DeepSeek chạy trống).
pf=$(realpath -e "$pf" 2>/dev/null) || { echo "rerun: không thấy file prompt $3" >&2; exit 2; }
[ -s "$pf" ] || { echo "rerun: prompt rỗng $pf" >&2; exit 2; }
set -a; . ~/.dsh/deepseek.env; set +a
# 2026-11-11 người dùng (còn $5,8 tới cuối tháng): KHÔNG mở job khi chưa có bước tái hiện rõ ràng;
# số dư < $1 ⇒ không mở job (Claude báo người dùng).
grep -qE '^ *(TÁI HIỆN|TAI HIEN|REPRO):' "$pf" || { echo "rerun: đề thiếu dòng 'TÁI HIỆN: <bước tái hiện / lệnh test đỏ>' — không mở job" >&2; exit 2; }
# J152 (12/11): đề click đòi màn 1884x827 cho việc kiểm LOGIC ⇒ job mất ~6M token mò chỉnh Chrome.
# Kích thước khác mặc định (1136x800) chỉ được khi đề có dòng 'LỖI BỐ CỤC: <mô tả lỗi lệch/tràn theo tỉ lệ>'.
if grep -qiE '[0-9]{3,4} ?[x×] ?[0-9]{3,4}|window-size|PLAYER_CHROME_FLAGS' "$pf" && ! grep -qE '^ *LỖI BỐ CỤC:' "$pf"; then
  echo "rerun: đề đòi kích thước màn riêng nhưng thiếu dòng 'LỖI BỐ CỤC: …' — kiểm logic dùng mặc định 1136x800 (click/README.md mục Kích thước màn). Không mở job" >&2; exit 2
fi
# T226 (người dùng 15/11): ưu tiên GPT qua xingchi (key ~/.dsh/xingchi.env) tới khi quota còn < $1, rồi mới
# về DeepSeek. DSH_PROVIDER=deepseek|xingchi ép tay. run.sh của clone đọc DSH_PROVIDER.
xbal() { curl -s -m 20 https://api.xingchiapi.com/v1/usage -H "Authorization: Bearer $(tr -d ' \r\n' < ~/.dsh/xingchi.env)" \
  | python3 -I -c 'import json,sys
try: print(json.load(sys.stdin)["quota"]["remaining"])
except Exception: print("0")'; }
if [ -z "${DSH_PROVIDER:-}" ]; then
  DSH_PROVIDER=deepseek
  if [ -s ~/.dsh/xingchi.env ]; then xb=$(xbal); awk -v b="$xb" 'BEGIN{exit !(b+0 >= 1)}' && DSH_PROVIDER=xingchi; echo "rerun: quota xingchi \$$xb"; fi
fi
export DSH_PROVIDER
if [ "$DSH_PROVIDER" = xingchi ]; then
  echo "rerun: nhà cung cấp xingchi model ${DSH_MODEL:-gpt-6.1-sol}"
  # 15/11: nhà cung cấp trả 403 client_not_allowed cho curl chat thô (chỉ cho client lập trình) ⇒ bước kiểm
  # trước kia chờ vô hạn dù job chạy được. Kiểm bằng GET /v1/models (không sinh token, không gọi chat).
  ping_ok() { [ "$(curl -s -m 60 -o /dev/null -w '%{http_code}' https://api.xingchiapi.com/v1/models -H "Authorization: Bearer $(tr -d ' \r\n' < ~/.dsh/xingchi.env)")" = 200 ]; }
else
bal=$(bash "$(dirname "$0")/balance.sh" 2>/dev/null | tail -1)
echo "rerun: số dư DeepSeek \$$bal"
awk -v b="$bal" 'BEGIN{exit !(b+0 < 1)}' && { echo "rerun: số dư \$$bal < \$1 — không mở job, báo người dùng" >&2; exit 2; }
ping_ok() { [ "$(curl -s -m 60 -o /dev/null -w '%{http_code}' https://api.deepseek.com/chat/completions -H "Authorization: Bearer $DEEPSEEK_API_KEY" -H 'Content-Type: application/json' -d '{"model":"deepseek-flash","max_tokens":5,"messages":[{"role":"user","content":"ping"}]}')" = 200 ]; }
fi
rm -f "$clone/.dsh_stop"   # dấu dừng của stop_job.sh (lần trước)
for try in 1 2 3 4; do
  until ping_ok; do echo "$(date +%T) API lỗi, chờ"; sleep 120; done
  extra=""; [ $try -gt 1 ] && extra=" (Lần chạy lại $try do API lỗi: chạy git log/diff trước, giữ phần đã commit, làm tiếp phần còn lại.)"
  [ -e "$clone/.dsh_stop" ] && { echo "$label: stop_job đã dừng — không chạy lại"; exit 8; }
  ( cd "$clone" && bash "$clone/work/tools/dsh/run.sh" "$label" "$(cat "$pf")$extra" )
  [ -e "$clone/.dsh_stop" ] && { echo "$label: stop_job đã dừng — không chạy lại"; exit 8; }
  err=$(tail -c 400 "$clone/work/tools/reports/dsh/$label.err" 2>/dev/null)
  grep -qE "VƯỢT NGÂN SÁCH|KHÔNG TIẾN TRIỂN|KHÔNG DÙNG MCP" "$clone/work/tools/reports/dsh/$label.err" 2>/dev/null && { echo "$label DỪNG: vượt ngân sách token (không chạy lại)"; exit 9; }
  echo "$err" | grep -qE "Internal Server Error|STREAM_CLOSED|ETIMEDOUT|ECONNRESET|503|502|stream disconnected|PI_AI_ERROR|stream error" || { echo "$label xong (lần $try)"; exit 0; }
  echo "$(date +%T) $label chết vì lỗi API, chạy lại"
done
echo "$label: API lỗi quá 4 lần"; exit 1
