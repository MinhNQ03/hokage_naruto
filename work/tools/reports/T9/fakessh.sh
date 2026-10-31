#!/usr/bin/env bash
# ssh giả: ghi lại tham số rồi chạy lệnh "remote" ngay trên máy này (chỉ dùng cho test T9).
echo "FAKESSH: $*" >> "$FAKESSH_LOG"
while [ $# -gt 0 ]; do case "$1" in -o|-p|-i) shift 2 ;; -*) shift ;; *) break ;; esac; done
host=$1; shift
echo "HOST: $host" >> "$FAKESSH_LOG"
exec bash -c "$*"
