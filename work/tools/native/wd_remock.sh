#!/bin/bash
# Khởi động lại mock :33900 (server master, schema n39) KHÔNG xoá dữ liệu (waydroid.sh up thì xoá schema).
R=$HOME/Downloads/ninja-worktrees/master; OUT=${NATIVE_OUT:-/tmp/j209-native}; mkdir -p $OUT/hotfix
P=$(cat $OUT/mock.pid 2>/dev/null); [ -n "$P" ] && [[ "$(readlink /proc/$P/cwd)" == */work/server ]] && kill $P
for i in $(seq 1 20); do curl -sf -o /dev/null -X POST http://127.0.0.1:33900/auth?api=get_server_list || break; sleep 0.5; done
( cd $R/work/server && exec setsid env MOCK_PORT=33900 MOCK_HOST=0.0.0.0 MOCK_TEST=1 MOCK_RESET=0 PUBLIC_HOST=192.168.240.1:33900 \
  PGDATABASE=ninja_test PGOPTIONS="-c search_path=n39,public" HOTFIX_DIR=$OUT/hotfix node index.js ) >$OUT/mock.log 2>&1 &
echo $! > $OUT/mock.pid
for i in $(seq 1 40); do curl -sf -o /dev/null -X POST http://127.0.0.1:33900/auth?api=get_server_list && { echo up; break; }; sleep 0.5; done
