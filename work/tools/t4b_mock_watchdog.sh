#!/bin/bash
# Giữ mock riêng của job T4b sống trên MOCK_PORT=8908 (schema j12 của ninja_test).
# Máy đang thiếu RAM (nhiều job song song) nên tiến trình node bị OOM kill giữa phiên; vòng lặp này
# khởi động lại sau 2 giây. Chỉ dùng cho job T4b — KHÔNG chạm 8899/8890/8080.
cd "$(dirname "$0")/../server" || exit 1
# Tạm dừng khi chạy regress.sh (regress tự restart mock và reset DB): touch work/server/.watchdog_pause
while true; do
  if [ -e "$(dirname "$0")/../server/.watchdog_pause" ]; then sleep 3; continue; fi
  MOCK_PORT=${MOCK_PORT:-8908} MOCK_TEST=1 PGDATABASE=${PGDATABASE:-ninja_test} \
    PGOPTIONS=${PGOPTIONS:-"-c search_path=j12,public"} \
    node --max-old-space-size=384 index.js >> server_8908.log 2>&1
  echo "[watchdog] mock thoát, khởi động lại sau 2s" >> server_8908.log
  sleep 2
done
