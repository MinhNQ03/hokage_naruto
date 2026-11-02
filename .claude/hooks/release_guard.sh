#!/usr/bin/env bash
# PreToolUse (Bash): LUẬT CỨNG phát hành (người dùng 2/11) — sửa lỗi thì deploy server / cập nhật nóng, người chơi
# KHÔNG phải tải lại. Chỉ build gói mới khi BẮT BUỘC, nên lệnh chạy pack.sh phải ghi rõ lý do:
#   PACK_BUILD_REASON="đổi mã app / engine / icon..." bash work/tools/pack/pack.sh all
# Lý do hợp lệ: xem CLAUDE.md mục "Phát hành". Exit 2 + stderr = chặn lệnh.
input=$(cat)
cmd=$(printf '%s' "$input" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("tool_input",{}).get("command",""))' 2>/dev/null)
if printf '%s' "$cmd" | grep -qE '(bash|sh|\./)[^;|&]*pack/pack\.sh'; then
  if ! printf '%s' "$cmd" | grep -qE 'PACK_BUILD_REASON="?[^" ]+'; then
    echo "BLOCKED by release_guard: LUẬT CỨNG — sửa lỗi phải deploy server hoặc cập nhật nóng, KHÔNG build gói mới. Chỉ build khi bắt buộc (engine/native, mã app, tên, icon, quyền, hoặc cập nhật nóng chưa dùng được) và ghi PACK_BUILD_REASON=\"lý do\" ngay trong lệnh. Xem CLAUDE.md mục Phát hành." >&2
    exit 2
  fi
fi
exit 0
