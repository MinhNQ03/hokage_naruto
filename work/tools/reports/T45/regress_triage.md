# T45 — phân loại regress đỏ (baseline = master sạch, chạy riêng từng test, mock + schema riêng)

| Mục | master | j122 trước sửa | Phân loại | Xử lý |
|---|---|---|---|---|
| t12i_arena_replay | xanh | 6 FAIL | do T45, loại (a) | test viết theo "client tự báo kết quả + biên bản"; chuyển sang đường mới: ArenaFight chốt (settled, fight_data) → lịch sử đổi ngay → GetChatFightData trả đúng biên bản → người nhận chia sẻ xem được; THÊM kiểm: ArenaFightReport giả không ghi đè kết quả/biên bản |
| t12j_arena_clear_cd | xanh | 3 FAIL | do T45, (a) | B2 kiểm settled+seed+biên bản; ArenaFightReport sau trận chốt = trả kết quả đã chốt hoặc 18006 (không áp lần hai). Phần CD/xoá CD giữ nguyên |
| t28b_arena_power | xanh | 1 FAIL (C10) | do T45, (a) | reply không còn def_heros/local_fight; C10a kiểm reply settled; C10b chặn `battle/pool.simulate` trong tiến trình và kiểm ĐẦU VÀO engine = đúng snapshot đội thủ (hp, mp_def, chiến lực tính lại = expect) — ý kiểm giữ nguyên |
| t15a_task_mail | xanh | 7 FAIL | do T45, (a) | dùng ArenaFight (tham số 6 "WIN", chỉ MOCK_TEST=1), bỏ ArenaFightReport; mọi kiểm thư KC/mốc giữ nguyên |
| t22_mail_hours | ĐỎ (2 FAIL: mốc kỳ đầu 0 thư; `dark_daily_<ngày+1>` lệch múi/giờ) | 1-2 FAIL | đỏ sẵn + phần T45 đã sửa | phần ArenaFightReport (18006) đã sửa như t15a; 2 FAIL theo giờ còn lại là của master, KHÔNG sửa |
| t7b_giftcode | xanh | 2 FAIL (chạy cả bộ) / xanh riêng | không tái hiện riêng | xem kết quả regress2 |
| t4b_reconnect | xanh riêng | 1 FAIL (cả bộ) / xanh riêng | lỗi chập chờn khi chạy song song (đã ghi ở CLAUDE.md "còn mở") | không sửa |
| t45_golden_gen | — | exit 1 | công cụ cần Chrome, không phải test | chuyển `tests/` → `work/tools/battle/` (cùng t45_bench), sửa require |
| check_guards | — | NEW: ArenaFight:local_fight | do T45 | reply ArenaFight không còn local_fight; guard chấp nhận cặp settled:true + fight_data (bắt reply lỗi/thiếu biên bản); chờ ArenaFight 15 s (server nạp engine) |
| delta_audit | — | 1 case FAIL (ArenaFightReport 18006) | do T45 | tách 2 case: biên nhận cũ (bỏ cờ server) vẫn áp được; biên nhận server-chốt ⇒ errorOnly 18006 |
