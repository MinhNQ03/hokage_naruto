# Sự kiện nạp theo mốc — LUẬT DÙNG LẠI (người dùng chốt 2026-11-10)

Mọi sự kiện "nạp tích luỹ $X" (3 Days Recharge, các sự kiện nạp khác) làm CÙNG một cách, không viết code mới:
1. Admin → Chu kỳ: tạo khung sự kiện (kind, thời gian from/to, chu kỳ). Script giữ nguyên các trường này.
2. Viết `<tên>.json` theo mẫu `3days_recharge.json`: `kind`, `base_id` (id mốc 1), `menu`, `tiers[{usd, rewards[{item_id, amount}]}]`.
   Id vật phẩm tra ConfigData bảng `item` theo TÊN (python -I), không đoán; tên mơ hồ ⇒ hỏi người dùng.
3. Chạy thử rồi ghi trên VPS (người dùng chạy): `python3 -I set_recharge_tiers.py <tên>.json --dry-run`, rồi bỏ `--dry-run`.
   Game tự nạp lại events.json khi file đổi; script sao lưu `events.json.bak-<giờ>` trước khi ghi.
Quy ước: mỗi mốc = 1 dòng `types 1`, `conditions "1,<usd>"`, tiêu đề `<menu>;Accumulated $<usd>`.
Tiến độ = tổng $ nguyên đã nạp (admin cấp gói) trong [from,to] — job J134 (T82). Trước khi J134 lên VPS, mốc hiện nhưng chưa nhận được.
