#!/usr/bin/env bash
# SessionStart: phiên Claude khởi động lại thì thông báo của việc nền bị MẤT (sự cố 2/11: kịch bản xong
# từ 14:10 mà tới khi người dùng hỏi mới biết). Hook này in ra việc nền còn chạy và việc vừa xong trong
# 6 giờ qua, để phiên mới đọc được ngay. Chỉ đọc, không đổi gì.
W="$HOME/Downloads/ninja-worktrees"
now=$(date +%s)
out=""
add() { out="$out$1"$'\n'; }

running=$(ps -eo args= | grep -E '[h]eadless\.patch\.yml' | grep -oE 'worktrees/[^/]+' | sort -u | tr '\n' ' ')
[ -n "$running" ] && add "DeepSeek ĐANG CHẠY: $running"

for f in "$W"/*/work/tools/reports/dsh/*.out; do
  [ -f "$f" ] || continue
  m=$(stat -c %Y "$f"); [ $((now - m)) -gt 21600 ] && continue
  last=$(tail -1 "$f" | cut -c1-90)
  add "job $(basename "$f" .out) xong lúc $(date -d "@$m" +%H:%M): $last"
done

for f in "$W"/*/work/tools/reports/regress_*.log "$W"/hotfix_test/e2e_all.txt; do
  [ -f "$f" ] || continue
  m=$(stat -c %Y "$f"); [ $((now - m)) -gt 21600 ] && continue
  add "kết quả $(basename "$f") lúc $(date -d "@$m" +%H:%M): $(grep -aE 'KẾT QUẢ|ALLDONE' "$f" | tail -1 | cut -c1-60)"
done

# Luật token là MẶC ĐỊNH, không đợi ai gọi skill: in nguyên SKILL.md vào ngữ cảnh mỗi phiên/sau compact.
# Tự dọn mỗi phiên (người dùng phải nhắc "dọn mock" nhiều lần, máy đơ 2026-11-08): clone đã gộp, mock mồ côi,
# mock/Chrome bỏ quên > 90 phút. Chạy nền, giới hạn 60 s, không chặn phiên.
cl="$CLAUDE_PROJECT_DIR/work/tools/dsh/cleanup.sh"
[ -f "$cl" ] && (timeout 60 bash "$cl" --yes > /tmp/ninja_cleanup_last.log 2>&1 &)
sk="$CLAUDE_PROJECT_DIR/.claude/skills/token-lean/SKILL.md"
[ -f "$sk" ] && { echo "=== LUẬT CỨNG token-lean (tự nạp, áp dụng ngay) ==="; sed '1,/^---$/{/^---$/!d};1,/^---$/d' "$sk" | sed '/^---$/d'; echo; }
[ -n "$out" ] && printf 'VIỆC NỀN (phiên trước có thể đã mất thông báo, ĐỌC KẾT QUẢ NÀY TRƯỚC, báo người dùng ngay nếu đã xong):\n%s' "$out"
exit 0
