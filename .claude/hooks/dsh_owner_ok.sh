#!/usr/bin/env bash
# dsh_owner_ok.sh <file allow> <đường dẫn tương đối>: exit 0 nếu job được sửa file đó.
# Dòng "!regex" = CẤM (kiểm trước), dòng "regex" = cho phép, "#" = chú thích. ERE (grep -E).
allow=$1; f=$2
while IFS= read -r re; do
  case "$re" in '!'*) printf '%s' "$f" | grep -qE -- "${re#!}" && exit 1 ;; esac
done < "$allow"
while IFS= read -r re; do
  case "$re" in ''|'#'*|'!'*) continue ;; esac
  printf '%s' "$f" | grep -qE -- "$re" && exit 0
done < "$allow"
exit 1
