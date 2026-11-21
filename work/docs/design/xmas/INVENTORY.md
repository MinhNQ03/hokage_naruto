# Kiểm kê Giáng Sinh (J364, 21/11/2026)
Nguồn truy vấn: `decoded/res_vn/res/ConfigData.json` (python -I), `server/data/events.json` (bản repo, có thể cũ hơn VPS), code `work/server`. Kế hoạch nền đã có: `../season_xmas_2026.md` (20/11) — file này BỔ SUNG, không thay.

## 1. Item / khung / avatar (ConfigData `item`)
| id | Tên | Loại | Ghi chú dùng |
|---|---|---|---|
| 10190 | Tất Giáng Sinh | item_type 5 | KHÔNG sự kiện nào đang dùng (cost 0 / reward 0) ⇒ tiền tệ mùa chính, sạch |
| 10160 | Chocolate | 5 | chưa dùng ⇒ đề xuất "vé Hộp Quà" |
| 10270 | Pháo | 5 | chưa dùng ⇒ tiền tệ Năm Mới |
| 10200 Bánh Trôi, 10110 Cháo, 10130 Quyển Trục, 10240 B.Trung Thu, 10500 Steak, 10510 Bánh siêu ngọt | 5 | chưa dùng, dự phòng |
| 10210 | Kẹo | 5 | ĐANG SỐNG: thưởng của Đổi Kẹo (kind 180, 13 sự kiện trả Kẹo) và là tiền của `avatar_exchange` (avatar 100 Kẹo, khung 50 Kẹo) ⇒ KHÔNG phát thêm Kẹo lớn trong mùa (lạm phát đường tắt sang avatar) |
| 10140 | Bí đỏ | 5 | đang sống (18 sự kiện trả, Đổi Bí đỏ 190) — chỉ làm quà nhỏ |
| 10420 / 10430 / 10410 | Chìa bạc / Chìa khóa vàng / Chìa sắt | 5 | vàng = tiền tệ quà BXH (42 sự kiện trả); sắt = vé Huyết Nguyệt (J279d) |
| 10440 / 10450 / 10460 | Mật thư vàng/đỏ/xanh | 5 | vàng/đỏ chưa dùng; xanh có 9 chỗ trả |
| 10040 | Mật Quyển Ngày Lễ | 5, q4 | quà hạng BXH Nạp/Lực chiến (rank_rewards.js:221-290) |
| 10470/10480/10490 | Cuộn hoàng kim / xanh bí ẩn / lanh | 5 | 10490 trả ở VIP Pack |
| 50 | Khung mũ Xmas | item_type 10 | khung avatar |
| 100 | Tuyết Hoa | 10 | |
| 420 / 540 / 550 / 760 | Christmas 2024 / Christmas / christmas 2025 / 2026 Christmas | 10 | 760 = khung mùa này (ai nhận/ở đâu: hỏi người dùng, chưa xác định) |
| 730 | Lễ Vu Lan 2026 | 10 | mẫu "khung lễ" đã có trước |
| 20190 | Haku (Hồn) | item_type 2 | "Hậu duệ tộc Tuyết" — ninja duy nhất có chủ đề băng/tuyết trong ConfigData (grep haku/tuyết/băng/santa trong hero/box/goods2: không có skin/hero mùa đông khác) |
Khung ĐỘNG (không là item ConfigData): `server/lb_ids.js:13-16` 901 TOP NẠP SERVER, 902 TOP LỰC CHIẾN, 903 TOP NẠP; avatar động 9001-9004. Thêm khung mới = thêm dòng `LbReward.CFG` (client Player.js:22-35) + lb_ids.js + ảnh.
`goods` (19 dòng), `goods2` (742), `box` (2650), `shop` (54): KHÔNG có dòng nào tên Giáng Sinh/Noel/tuyết/tuần lộc/santa. `server_activity` ConfigData chỉ 1 dòng. ⇒ KHÔNG có hộp quà/gói/skin Noel sẵn; mọi hộp/gói mới = `rows_add` (đường Kinshiki).
Duyên (`friendship`): type 2 = bộ sưu tập khung: 2001 VIP (10/20, hp+200), 2002 Đấu Trường Danh Dự (30/40), 2003 Kỷ niệm 1 (50/60/310/320, hp+200), 2004 Kỷ niệm 2 (340/350/360/370, hp+300). Khung 50 đã nằm trong 2003 ⇒ bộ Giáng Sinh mới nên dùng 100 + 540 + 550/760 + khung mới, KHÔNG dùng 50 (tránh bị tính hai bộ) — cần kiểm.

## 2. Hệ thống sự kiện server (tái dùng)
| Thành phần | Nguồn | Tái dùng |
|---|---|---|
| Danh sách sự kiện/Chu kỳ | `server/events_schema.js` (MAX 500; kind→4 thẻ: Ưu Đãi Nạp / Đổi Thưởng 110-240 / Phúc Lợi Ngày 1000-1080,3035-3056 / Nạp Tích Lũy 1810-1840; kind lạ → thẻ 99 "Sự Kiện Khác", có cảnh báo) ; quà REWARD_TYPES: 1 vật phẩm,2 trang bị,3 vàng,4 KC,5 thể lực,6/7/8 điểm,12 nhẫn cụ (events_schema.js:71) | admin Chu kỳ, không build |
| Kho sự kiện | `activity_store.js` (nạp lại khi events.json đổi), `deploy/events/set_recharge_tiers.py` + 24 spec JSON (README.md) | mẫu: `3days_recharge`, `daily_recharge`, `single_recharge`, `free_stamina`, `daily_spin`, `arena_battle`, `ninjutsu_training`, `shadow_arena`, `gold_spent`, `diamond_spent`, `*_exchange` |
| Kind đang có (events.json) | 220×38 (đổi vòng quay), 2060×12 (VIP Pack), 1840×10 (Nạp Mỗi Ngày), 1080×7 (7D Login, cycle week), 1000×4 (Daily), 240/230×4, 1010-1070, 1810-1830, 4001-4005 (4003 = Vòng quay KC/vàng), 120-210 (đổi: Tem 140, Búp bê 150, Kẹo 180, Bí đỏ 190, Key 200…) | |
| Đổi thưởng tuỳ item | conditions `"99999;0;1,<id>,<giá>"`, rewards[]: README.md dòng 25-28; mốc 1 lần/ngày ghi bằng `cycle` | **Tiệm Tất = đúng kiểu này, đổi Tất 10190 ra quà, config thuần** (xác minh P0: handler có chặn id lạ không) |
| Đăng nhập nhiều ngày | kind 1080, `conditions "1,<ngày>"`, `cycle week` 7 ô (events.json id 108001) | 14 ô cần `cycle forever`/from-to dài — P0 kiểm client vẽ >7 ô |
| Rule vars / tunables | `server/rule_vars.js`, `server/tunables.js` (`season.theme/from/to/density/overlay` tunables.js:1435-1461; rule_vars.js:399) | số ⚙ + chữ luật theo config (t181 bắt buộc khoá mới) |
| Làng tuyết | `client/src/modules/season/SeasonFx.js`, `client/res/season/xmas/` (đã có mainbg_*, main_tree, biulding…), `tools/season/*.py` + README | làm xong 20/11; bật = tunable `season.theme=1` + from/to. Chưa có bộ ảnh Tết |
| BXH + quà kỳ | `lb_period.js` (kỳ = tunable `lb_reward.cycle` ngày, mốc 00:00 VN, tuần T2), `lb_reward.js`, `rank_rewards.js` (keys: arena, dark_arena, limited_arena, cross_1v1, cross_7v7(+mail), cs_boss, lb_nap, lb_power; admin sửa được), khung động lb_ids.js | thêm key BXH mới = code nhỏ |
| Huyết Nguyệt (raid 1-5 người) | `server/coboss.js` (boss Vĩ thú 16101-16501, hệ số độ khó tunables.js:947-965 mô theo Odyssey XMAS), chìa sắt 10410 | nền cho boss chung; cap 5 ninja/bên (engine) |
| Boss Guild / Boss LSV | `guild_boss.js`, `cs_boss.js` (hoa 10120) | nguồn điểm phụ |
| Tháp | `tower_rank.js`, `tower_refresh.js` | nguồn Tất |
| Battle Pass 30 cấp free/premium | `battlepass_state.js`, `bp_rewards.js` (admin sửa) | thêm Tất vào ô, config |
| Giftcode | `giftcode_store.js` | phát quà tay/event |
| Thư | `mail_store.js` | trao quà mốc chung (offline vẫn nhận) |

## 3. Quà BXH chuẩn để canh cân bằng (tính tới 18-21/11)
- BXH Nạp (NAP_DEFAULTS, rank_rewards.js:221-290) hạng 1/2/3/4/5/6-7/8-10: KC 50k/35k/25k/15k/10k/6k/3k; Chìa vàng 150/110/80/55/40/25/15; Mật Quyển 40/28/20/14/10/6/4; top1-2 thêm Bí kíp Băng đô huyền thoại 100201.
- BXH Lực chiến (rank_rewards.js:263-290) 1/2/3/4-5/6-10: KC 30k/20k/15k/10k/5k, Chìa vàng 80/60/45/30/20, Mật Quyển 15/10/7/5/3.
- LSV 7v7 (cross_arena.js:1120) top1 = 400 Chìa bạc + 6000 xu; top 101-200 = 40 + 400.
⇒ Thang: hạng 1 BXH tiền = 50k KC; BXH chơi = 30k; mùa lễ phải THẤP hơn cả hai (≤ 15k) vì phát mỗi tuần.

## 4. Ảnh có sẵn
- `~/Pictures/hinh_anh_bxh/`: 03a2c65e (bảng 5 hạng: khung băng xanh + viền vàng, chuông đỏ, cây thông, quà), 206110b8, e2a30c86, 4066c1e0 (biến thể), `hinh_goc_cua_game_ngta_tham_khao_not_copy.jpeg` (tham khảo, đừng chép).
- `client/res/leaderboard/`: bg, panel, frame_right, row_blue/gold/red, rw_frame (khung 560x560 băng + chuông + người tuyết + cây — mẫu khung avatar), rw_bar_{blue,gold,red}, rw_gift_{blue,green,red}, rw_medal_{blue,bronze,gold,purple,silver}, rw_close, medal_1-3, icon_diamond/sword, sparkle, tab_lc/nap, footer. Tái dùng thẳng cho mốc quà, huy hiệu, thanh.
- `client/res/season/xmas/`: ảnh làng tuyết (mainbg_*, main_tree, biulding, huo…) + `tools/season/frost_atlas.py` (phủ băng atlas).
- Thiếu: icon tiền tệ Tất/Chocolate/Pháo, ô lịch Advent, nút/khung tiệm, thanh boss chung, khung động mới, hiệu ứng mở hộp/pháo hoa, banner teaser (xem GEMINI_PROMPTS.md).
Chưa xác minh: ảnh khung 50/100/420/540/550/760 có trong atlas client không (kế hoạch 20/11 P0).
