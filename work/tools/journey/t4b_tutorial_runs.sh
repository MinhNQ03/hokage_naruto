#!/bin/bash
# Chạy lại ĐÚNG đoạn tutorial bị #105 (đội hình ải 1-1) trên N tài khoản MỚI bằng click thật.
# Mỗi vòng: tạo tài khoản (HTTP /auth signup) -> gõ tài khoản vào form đăng nhập (click + /type) ->
# Vào game -> bỏ qua intro -> tutorial_click.js chạy tới khi guide >= 8.
#   bash work/tools/journey/t4b_tutorial_runs.sh [N=5] [playerPort=9336] [mockPort=8908]
set -u
N=${1:-5}
P=${2:-9336}
MOCK=${3:-8908}
OUT="$(cd "$(dirname "$0")/.." && pwd)/reports/T4b"
mkdir -p "$OUT"
fails=0
for i in $(seq 1 "$N"); do
  ACC="t4b_run${i}_$(date +%H%M%S)"
  curl -s -X POST -d "[\"$ACC\",\"123456\"]" "http://127.0.0.1:${MOCK}/auth?api=signup" > /dev/null
  # Đăng nhập bằng click thật: xoá ô tài khoản rồi gõ tài khoản mới.
  curl -s "http://127.0.0.1:${P}/click?x=589&y=261" > /dev/null
  curl -s "http://127.0.0.1:${P}/key?seq=ctrl+a,Backspace" > /dev/null
  curl -s --get --data-urlencode "text=$ACC" "http://127.0.0.1:${P}/type" > /dev/null
  sleep 1
  curl -s "http://127.0.0.1:${P}/click?x=630&y=334" > /dev/null
  curl -s "http://127.0.0.1:${P}/key?seq=ctrl+a,Backspace" > /dev/null
  curl -s "http://127.0.0.1:${P}/type?text=123456" > /dev/null
  sleep 1
  curl -s "http://127.0.0.1:${P}/click?x=671&y=444" > /dev/null      # Lập tức đăng nhập
  sleep 8
  curl -s "http://127.0.0.1:${P}/click?x=568&y=599" > /dev/null      # Vào game
  sleep 18
  curl -s "http://127.0.0.1:${P}/click?x=1053&y=41" > /dev/null      # bỏ qua intro
  sleep 5
  curl -s "http://127.0.0.1:${P}/shot?path=${OUT}/t4b_run${i}_lineup_before.png" > /dev/null
  echo "=== vòng $i: $ACC ==="
  node "$(dirname "$0")/tutorial_click.js" --player="$P" --stop-guide=8 --shots="${OUT}/run${i}" 2>&1 | tail -12
  rc=$?
  curl -s "http://127.0.0.1:${P}/shot?path=${OUT}/t4b_run${i}_after.png" > /dev/null
  if [ "$rc" != "0" ]; then fails=$((fails + 1)); echo "VÒNG $i: FAIL (exit $rc)"; fi
  echo "vòng $i: $ACC" >> "$OUT/runs_accounts.txt"
  # về màn đăng nhập cho vòng sau: đăng xuất bằng nút Cài đặt -> Thoát, hoặc nạp lại trang
  curl -s "http://127.0.0.1:${P}/reload" > /dev/null
  sleep 35
done
echo "# $N vòng, $fails vòng FAIL"
exit $([ "$fails" = "0" ] && echo 0 || echo 1)
