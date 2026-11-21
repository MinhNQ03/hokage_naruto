# Chuỗi sự kiện Giáng Sinh 2026 "Mùa Tuyết Trắng" — kế hoạch J364 (21/11/2026)
Bổ sung cho `../season_xmas_2026.md` (khuôn gốc: Tất/Kẹo/Advent/boss chung). Khác biệt: lịch CHIA ĐỢT 12/12→05/01, tiền tệ tách khỏi Kẹo (đang sống ở `avatar_exchange`), con số cụ thể + so sánh quà BXH Nạp/7v7. Kiểm kê + dẫn nguồn: `INVENTORY.md`. Số ⚙ = chốt bằng sim ở P1. Các luật mới = đề xuất, chờ người dùng gật (CLAUDE.md: không tự chế luật).

## 1. Cơ chế rút từ game gốc (chỉ lấy cơ chế, biến tấu)
| Gốc | Cơ chế | Ta làm khác |
|---|---|---|
| `odyssey_xmas.js` (màn chọn 2 chế độ: Boss + Gacha) | Gacha: 1 vé XMAS = 1 lượt, x1/x10; 4 tab Quay / Tích Lũy (mốc theo số lượt) / Đổi Thưởng / BXH Lượt quay; kỳ 7 ngày, reset 0, hòa thì ai đạt trước xếp trên; top1-5 skin Rin + chìa vàng 250/200/150/100/50, top 6-50 mỗi người 50 chìa (odyssey_xmas.js:321, 307). Boss: phòng, kết quả xếp theo sát thương, rời phòng = mất thưởng, "Hồi lượt 5p" (:715, :1154) | Không BXH theo SỐ LƯỢT QUAY (ưu ái người nạp). Gacha có "mảnh bảo hiểm" chắc chắn. BXH theo Tất kiếm bằng chơi có trần/ngày. Boss có thanh mục tiêu CHUNG cả server |
| `odyssey_raid.js`/`shinobi_raid.js` | 2-5 người, 1 ninja/người, mã phòng 6 số, 4 độ khó thưởng 20/30/40/60 Kẹo-Bí ngô mỗi thành viên, 1 chìa sắt/người/trận (shinobi_raid.js:127) | Đã có Huyết Nguyệt (coboss.js, chìa sắt 10410) — ta CHỈ thêm boss chủ đề + thanh chung, không dựng raid mới |

## 2. Tiền tệ mùa (ưu tiên item sẵn có, đều "sạch": chưa sự kiện nào dùng)
| Đồ | id | Kiếm bằng | Tiêu vào |
|---|---|---|---|
| Tất Giáng Sinh | 10190 | CHƠI hằng ngày (nhiệm vụ mùa, Advent, boss mốc, nạp có trần) | Tiệm Tất, điểm Đua Tuyết |
| Chocolate (vé Hộp Quà) | 10160 | GẮN BÓ/cộng tác (Advent lẻ ngày, Đêm Thánh, boss chung, nạp, mua KC có trần) | Hộp Quà Chuông |
| Pháo | 10270 | Đăng nhập 31/12-05/01 | Tiệm Năm Mới |
| Mảnh Chuông (MỚI, 1 dòng `item` qua rows_add) | cấp mới | mỗi Hộp Quà 1 mảnh | 30 mảnh = khung "Chuông Đêm Thánh" (khung MỚI qua rows_add + ảnh) |
KHÔNG phát Kẹo 10210/Bí đỏ 10140 làm quà chính (đang là tiền của avatar_exchange/Đổi Bí đỏ ⇒ lạm phát đường tắt).

## 3. Lịch
Ngày VN; T7 12/12 → CN 03/01; tiệm tiêu nốt tới T3 05/01 05:00. Người chơi ~26 nên đợt nhỏ, ra rải để mỗi vài ngày có cái mới.
| Ngày | Đợt | Việc |
|---|---|---|
| T4 09/12 | Teaser | `season.theme=1` + thông báo chạy chữ; BXH ảnh banner |
| **T7 12/12** | **Đợt 1** | (1) Lịch Tuyết Rơi mở, (2) Nhiệm vụ mùa + Tiệm Tất mở |
| T2 14/12 | | (5) Đua Tuyết tuần 1 (14-20/12), tuần 2 (21-27), tuần 3 (28/12-03/01); chốt CN 23:59, thư quà T2 |
| **T6 18/12** | **Đợt 2** | (3) Hộp Quà Chuông + (6) Nạp Mùa Lễ |
| **T7 19/12** | **Đợt 3** | (4) Băng Vương Noel — boss chung (T7 = nhiều người online cuối tuần) |
| T5 24/12 - T6 25/12 | Đỉnh | Đêm Thánh: quà đăng nhập 2 ngày; Lịch Tuyết ô 14 (25/12) |
| **T5 31/12** | **Đợt 4** | (1b) Lịch Pháo Năm Mới 31/12-05/01 (6 ô) |
| CN 03/01 23:59 | Hết | boss, quay, đua đóng; Tất/Chocolate dư GIỮ trong túi |
| T3 05/01 05:00 | | Tiệm đóng; 06/01 tổng kết (mục 9 file gốc) |

## 4. Sáu sự kiện
### 4.1 Lịch Tuyết Rơi (+ Lịch Pháo) — CẤU HÌNH · S · 12/12-25/12 (+31/12-05/01)
Câu chuyện: "Mỗi đêm tuyết rơi, một ô cửa sổ làng Lá sáng đèn." Vòng: đăng nhập mở 1 ô/ngày. Kind 1080 (Phúc Lợi Ngày), `cycle forever` from/to riêng, 14 dòng (`conditions "1,<ngày>"`, mẫu id 108001). Pha 2 là 6 ô kind 1080 khác khung ngày (Luật 1 J164: một kind = một khung thời gian ⇒ pha 2 dùng kind 1070 hoặc 1060 chưa dùng cho loại khác — P0 xác minh).
| Ô | Quà |
|---|---|
| 1-13 | Tất ×10 mỗi ô; lẻ ngày (1,3,…,13) +Chocolate ×1 (7 tổng) |
| 3, 9 | + Chìa sắt ×3 |
| 5, 11 | + Chìa bạc ×2 |
| 4 / 8 / 12 | + KC 100 / 150 / 250 (tổng KC 500) |
| 14 (25/12) | **Khung Tuyết Hoa (100)** + Tất ×30 + Chìa vàng ×5 + Chocolate ×2 |
Pha 2 (31/12-05/01): ô1-5 Pháo ×3 + Tất ×10; ô6 (05/01) **Pháo ×10 + khung Christmas 550** ⚙ (hỏi người dùng khung nào).
Cân bằng: tổng 14 ô = Tất 160, Choc 9, KC 500. So 7D Login hiện có (ô1 = 200 KC + hồn Naruto): KC ít hơn nhiều vì cả 14 ô đã cho khung. Lỡ ngày = mất ô (không bù KC — đòi code, để phase sau). Chống farm: đếm theo ngày đăng nhập, không mua được.
Server: chỉ events.json (script mới `xmas_advent.json`, mẫu `3days_recharge.json`). Client: không. Rủi ro: client vẽ >7 ô kind 1080? (P0, đọc ActiveView.js).

### 4.2 Nhiệm Vụ Mùa Đông + Tiệm Tất — CẤU HÌNH (+hot-patch) · S-M · 12/12-03/01 (tiệm tới 05/01 05:00)
Câu chuyện: "Ông Già Tuyết thu tất bị rách — giúp ninja làng gom Tất để đổi quà."
- Nhiệm vụ: kind MỚI (đề xuất 1090, thẻ 99 "Sự Kiện Khác" vì ConfigData `ACTIVITI_TITLE` không hot-update được), mỗi dòng dùng `types` đếm có sẵn: 12 Đấu trường, 21 Luyện nhẫn thuật, 18 Lôi đài bóng tối, 6 tiêu vàng, 19 vòng quay, 16 mua thể lực (README.md dòng 13-16) — 6 dòng × Tất 8 = **48 Tất/ngày tối đa** + Advent 10 = 58. Reset ngày 05:00.
- Tiệm Tất: kind 110 (Đổi Thưởng, kind trống), mốc đổi `"99999;0;1,10190,<giá>"`:
| Mặt hàng | Giá Tất | Giới hạn | Lý do |
|---|---|---|---|
| Khung Christmas (540) ⚙ | 500 | 1/người | F2P chăm ngày ~9; F2P lười (≈25/ngày) vẫn đạt cuối mùa |
| Khung 2026 Christmas (760) ⚙ | 1.200 | 1/người | chỉ người chơi đều đủ (chăm ≈1.600 Tất/mùa) — **trần Tất từ nạp 700 (mục 4.6) < 1.200: nạp không mua đứt khung** |
| Mật Quyển Ngày Lễ 10040 ×1 | 200 | 5/người | BXH Nạp top8-10 nhận 4 ⇒ 5 = cỡ hạng 7 |
| Chìa khóa vàng ×1 | 120 | 1/ngày | BXH Nạp top1 150 chìa; đây ≤ 24 chìa/mùa |
| Chìa bạc ×1 / Chìa sắt ×1 | 40 / 15 | 2 / 3 mỗi ngày | |
| Haku (Hồn) 20190 ×10 | 150 | 5/người | ninja tộc Tuyết duy nhất (INVENTORY) |
| Vàng (số ⚙ theo thang vàng thật) | 10 | không giới hạn | HỐ XẢ Tất dư |
Tuyệt đối KHÔNG đổi Tất ra KC/avatar ⇒ không lạm phát KC.
Server: events.json + (tuỳ) `rows_add` nếu muốn tên hiển thị. Rủi ro: handler đổi có giới hạn "1/người" với id lạ (P0).

### 4.3 Hộp Quà Chuông (gacha có bảo hiểm) — rows_add + client icon · M · 18/12-03/01
Câu chuyện: "Chuông Đêm Thánh vỡ thành 30 mảnh, rơi vào các hộp quà." Vòng: Chocolate 10160 → đổi **Hộp Quà Noel** (item MỚI, rows_add `item` + `box` + `box_drop`) → mở bằng cơ chế mở rương có sẵn. Mỗi hộp: 1 Mảnh Chuông CHẮC CHẮN + 1 phần thưởng ngẫu nhiên:
| Phần ngẫu nhiên | Xác suất ⚙ |
|---|---|
| Tất ×10 | 45% |
| Chìa sắt ×2 | 20% |
| Chìa bạc ×1 | 15% |
| Mật thư xanh ×1 (10460) | 8% |
| Chìa vàng ×1 | 6% |
| Mật Quyển Ngày Lễ ×1 | 5% |
| KC 100 | 1% |
30 mảnh = 30 Chocolate. Nguồn Chocolate F2P chăm ≈ Advent 9 + Đêm Thánh 10 + boss 10 + Đua mốc ≈ 30+; F2P lười ≈ 12 ⇒ mua thêm bằng KC (50 KC/Chocolate, 3/ngày — chỗ tiêu KC có trần: 18 thiếu = 900 KC). EV thưởng ngẫu nhiên/hộp ≈ 7 Tất + 0,3 chìa — nhỏ cố ý: giá trị ở mảnh. Công khai tỉ lệ trên màn. Luật promised = received (test delta túi).
Khung "Chuông Đêm Thánh": item_type 10 MỚI + ảnh (Gemini). Bộ sưu tập Duyên "Giáng Sinh" (friendship type 2 mới): 100 + 540 + 760 + Chuông (đề xuất hp +300 ⚙; KHÔNG chứa 50 vì đã nằm bộ 2003) — kiểm % lực chiến trên power_top5 thật ≤1-2%.
Rủi ro: ConfigData không hot-update, `rows_add` qua Config.js+balance_patch.json (đường Kinshiki, J248). P0 xác minh rương mở ra item mới + hiển thị icon.

### 4.4 Băng Vương Noel — boss CHUNG cả server — SERVER + CLIENT · L · 19/12-03/01
Câu chuyện: "Haku bị băng nguyền, hoá Băng Vương Noel đòi tất cả quà của làng." Vòng: dùng Huyết Nguyệt (coboss.js, 1-5 người/bên, chìa sắt) xoay sang boss chủ đề ("mũ Noel" gắn như `decorateBoss` trong odyssey_raid.js:20-22; thân boss tái dùng Vĩ thú/Haku trong ConfigData — không bịa id). Tổng sát thương của MỌI trận cộng vào **thanh chung 3 mốc**; qua mốc = thư cho MỌI nhân vật cấp ≥ 20 ⚙ (kể cả chưa đánh ⇒ kéo người cũ quay lại):
| Mốc | Thư quà mọi người |
|---|---|
| 1 | Tất ×50 + Chìa sắt ×5 |
| 2 | Tất ×100 + Chocolate ×3 + Chìa vàng ×5 |
| 3 | Tất ×150 + Chocolate ×5 + KC 1.000 |
Cá nhân: ≥1 trận thắng/ngày = Chocolate ×1 (trần 5 mùa). Mốc đặt bằng mô phỏng trận thật × người hoạt động (mốc1 ≈ ngày 3-4, mốc3 ≈ 24/12). Trần chống farm: 3 chìa sắt free/ngày như cũ ⇒ không thêm cổng vô hạn. Số liệu chung chỉ ghi sau khi nạp DB (luật never-touch-player-db) + test "restart, chưa ai login".
Server: module `season_event.js` (bộ đếm chung + thư), hook coboss; admin trang xem tiến độ. Client: tab "Boss chung" + thanh. Rủi ro cao nhất (engine trần 5 ninja/bên; replay thật Waydroid như bài học Huyết Nguyệt 20/11).

### 4.5 Đua Tuyết — BXH tuần — SERVER NHỎ · M · 14/12-03/01 (3 tuần)
Điểm Tuyết = Tất NHẬN từ nhiệm vụ/boss trong tuần (không tính Tất từ nạp ⇒ đua bằng chăm, không bằng ví; trần Tất/ngày ⇒ hết "ai cày nhiều nhất"). Kỳ theo `lb_period.js` (T2→CN). Hòa: ai đạt trước. Quà (admin sửa được qua key mới `xmas_race` trong rank_rewards.js; hạng chuẩn so BXH Nạp top1 = 50k KC, Lực chiến top1 = 30k KC):
| Hạng/tuần | KC | Chìa vàng | Mật Quyển | Khác |
|---|---|---|---|---|
| 1 | 8.000 | 40 | 10 | khung động **904 ÔNG GIÀ TUYẾT** 14 ngày |
| 2 | 5.000 | 30 | 7 | 904 |
| 3 | 3.000 | 20 | 5 | 904 |
| 4-5 | 2.000 | 12 | 3 | |
| 6-10 | 1.000 | 8 | 2 | |
= 16% / 27% so Nạp top1 (KC) ⇒ thấp hơn mọi BXH chính, vì phát 3 lần. Mốc điểm cho MỌI người (không cần hạng): 200 điểm Chocolate ×1, 400 Tất ×50, 600 Chìa vàng ×3 ⚙ (cộng đồng 26 người: mốc là phần chính, hạng chỉ là phụ). Khung 904: KHÔNG chỉ số, KHÔNG trong bộ sưu tập.
Server: bộ đếm điểm tuần, `lb_ids.js` +904, `rank_rewards.js` +key, chốt quà thư (copy `lb_reward.js`). Client: khung động (`LbReward.CFG` Player.js:22-35) + tab BXH. Rủi ro: đếm trùng khi restart; test replay kỳ.

### 4.6 Nạp Mùa Lễ + Đêm Thánh — CẤU HÌNH · S · 18/12-03/01
Nạp tích luỹ trong khung (mẫu `3days_recharge.json`, 4 mốc) — KHÔNG skin (luật 17/11):
| Mốc | Quà |
|---|---|
| $5 | Tất ×80 + Chocolate ×3 |
| $20 | Tất ×200 + Chocolate ×6 + Chìa vàng ×10 |
| $50 | Tất ×400 + Chocolate ×10 + Mật Quyển ×5 |
| $100 | Tất ×700 + Chocolate ×15 + Chìa vàng ×30 + Mật Quyển ×10 |
Trần Tất nạp 700 < giá khung 760 (1.200) ⇒ nạp thúc đẩy nhưng phải chơi để lấy khung. Chocolate nạp ≤15 < 30 mảnh ⇒ nạp không mua đứt Chuông. Gói KC 1/ngày (J282) giữ nguyên, nên không cày được trong ngày. Đêm Thánh 24/12 và 25/12: dòng đăng nhập (kind 1090, from/to từng ngày) Chocolate ×5 + Tất ×50 + Chìa bạc ×5 — config thuần (khác kế hoạch gốc "Tất ×2 20-22h" cần code, để pha sau).

## 5. Ai làm được bằng cấu hình/cập nhật nóng
| SK | Chỉ cấu hình (events.json qua script/admin) | Cần rows_add (hot ConfigData-path, không build) | Cần code server | Cần client hot-update | Công |
|---|---|---|---|---|---|
| 4.1 Lịch | Có (P0: >7 ô) | — | — | — | S |
| 4.2 Nhiệm vụ + Tiệm | Có (P0: giới hạn 1/người) | tuỳ | — | — | S-M |
| 4.6 Nạp + Đêm Thánh | Có | — | — | — | S |
| 4.3 Hộp Quà | — | item Hộp/Mảnh/khung + box_drop + friendship | — | icon/ảnh | M |
| 4.5 Đua Tuyết | — | — | bộ đếm + key BXH + thư | khung 904 + tab | M |
| 4.4 Băng Vương | — | — | `season_event.js`, hook coboss | tab + thanh + mũ | L |
Bật hết bằng đường nhẹ nhất; server deploy trước (client cũ không thấy gì), client hotfix sau; cần máy đã cài ≥1.0.5.

## 6. Thứ tự làm
1. P0 (nửa ngày): xác minh 4 điểm (>7 ô kind 1080; đổi có giới hạn/id lạ; kind 1090 hiện ở thẻ 99; rows_add item mới + mở rương). 2. Sim kinh tế (công cụ dưới) trên backup VPS mới. 3. **4.1 + 4.2 + 4.6** (config, mở 12/12 và 18/12). 4. **4.3** assets song song với 3. 5. **4.5**. 6. **4.4** làm sau cùng, mở 19/12 chỉ khi qua cổng P3 (nếu trễ: mở 22/12, vẫn đủ 12 ngày). Cổng chất lượng và vận hành: mục 7 file gốc.

## 7. Công cụ phụ trợ (chỉ cái có ích thật)
| Công cụ | Vì sao |
|---|---|
| `work/tools/xmas/sim_economy.py` (Python): 3 hồ sơ (F2P chăm / lười / người nạp $50) × 24 ngày, in Tất & Chocolate vào/ra, ngày đạt khung, KC phát vs KC thu, và **assert quà BXH Đua Tuyết < NAP_DEFAULTS/REWARD_7V7** | Giá/mốc là trái tim kế hoạch, sai = lạm phát; rẻ (≈150 dòng); chạy lại mỗi lần đổi số |
| Spec JSON cho `set_recharge_tiers.py` (4.1/4.2/4.6) | Đường đã dùng, có dry-run + backup — không viết trang admin mới |
| `work/tools/xmas/slice_sheet.py` (PIL): sheet Gemini nền #FF00FF → tách thành phần liên thông → PNG trong suốt tên chuẩn + `plist`/atlas, despill viền hồng | Gemini trả sheet, game cần file rời; mở rộng `tools/season/make_xmas_assets.py` thay vì viết lại |
| Xem trước bảng quà: sinh HTML tĩnh từ cùng JSON | Chỉ nếu người dùng muốn duyệt số nhanh; không đổi engine |
Không làm: trang admin "Mùa lễ" riêng (Chu kỳ + rank_rewards đã sửa được số) — chỉ làm khi 4.4 xong và cần xem tiến độ boss.

## 8. Rủi ro chung
Số liệu 26 người nhỏ ⇒ BXH chỉ vui khi có mốc điểm (có); `ConfigData` không hot-update (dùng rows_add); kind lạ vào thẻ 99; chìa sắt/Chocolate nạp cạn tranh nhau trong 4.4; ảnh khung cũ có thể không có trong atlas client (kế hoạch gốc P0) ⇒ dự trù vẽ khung mới.

## 9. Cần người dùng chốt
1. Khung nào cho 4.2/4.1 pha 2: 540 / 550 / 760 (760 "2026 Christmas" hiện đã phát đâu chưa)?
2. Cho đổi KC → Chocolate (50 KC, 3/ngày) hay thuần chơi?
3. Chốt mở 12/12 (T7) — file gốc đặt T2 14/12.

## Quyết định 21/11 (Claude chốt theo phân tích, người dùng giao)
1. **Khung quà**: Tiệm Tất (quà đỉnh, 1.200 Tất) = **760 "2026 Christmas"** — khung đúng năm mùa này, giá trị sưu tầm cao nhất; 1.200 Tất ≈ 21 ngày × ~58 Tất/ngày ⇒ phải chơi gần như đủ cả mùa mới có (đúng vai "quà chăm chỉ", nạp không mua đứt vì Tất từ nạp trần 700). Ô cuối Lịch Pháo (31/12–05/01, ai đăng nhập cũng có) = **540 "Christmas"** (chung chung, không gắn năm). **Không dùng 550 "christmas 2025"** (ghi năm cũ ⇒ trông lỗi thời) và không dùng 50 (đã nằm trong bộ Duyên Kỷ niệm 1). 760: repo không có đường phát nào (events/giftcode/server không nhắc id 760) ⇒ coi như chưa phát; TRƯỚC khi mở chạy 1 câu SQL chỉ đọc đếm người đã sở hữu 760 trên VPS (nếu admin từng tặng tay ⇒ đổi quà đỉnh sang khung mới từ bộ ảnh người dùng).
2. **Chocolate mua bằng KC: CÓ, có trần** — 50 KC/cái, tối đa 3 cái/ngày. Lý do: (a) BXH Nạp/Lực chiến vừa tăng KC (top1 50k/30k) ⇒ cần chỗ tiêu KC chống lạm phát; (b) trần 3/ngày ⇒ người mua chỉ nhanh hơn người chơi thuần tối đa ~2 lần, mảnh khung vẫn cần thời gian (30 mảnh), không mua đứt; (c) cùng mô hình mua tiền sự kiện có trần ngày của game gốc. Tunable `xmas.choco_kc` / `xmas.choco_daily` để chỉnh nhanh.
3. **Mở 12/12 (thứ Bảy)**: Lịch 14 ô 12/12→25/12 kết thúc ĐÚNG ngày Giáng sinh (ô 14 = khung Tuyết Hoa, cao trào); mở 14/12 thì ô cuối rơi 27/12, lệch đỉnh lễ. Cuối tuần lượt online cao nhất ⇒ ngày mở có đà. Teaser thông báo 09/12, kiểm P0 trên bản test xong trước 08/12.

## v2 (22/11) — VÒNG LẶP LIÊN KẾT: một đồng Tất chảy qua mọi sự kiện
Phản hồi người dùng: 6 sự kiện v1 đứng RỜI nhau (mỗi cái 1 tiền riêng, quà riêng) ⇒ không có lý do "bung tài nguyên". Sự kiện lớn hay = mỗi hoạt động đổ vào 1–2 tiền mùa, tiền mùa đổ vào NHIỀU chỗ tiêu, và chỗ tiêu cao nhất là thứ VĨNH VIỄN (chỉ số Duyên, khung động, skin). Hệ thống sẵn có kiểm 22/11:
- Duyên "Sưu tập" type 2 (`state.js:128-170`, client FriendshipView): đủ bộ khung trong túi ⇒ cộng chỉ số MỌI ninja. Bộ cũ hp+200..300; Svip hp+2500. Thêm bộ = `rows_add` bảng `friendship` (đường J239, cập nhật nóng được). Khung ĐỘNG 901+ không phải item ⇒ `friendshipBonus` không thấy — cần sửa nhỏ server + client (coi id ≥ 900 là có khi nằm trong `misc.framesOwned`).
- Vòng quay (`zz_events.js:403-460`, LotteryView, `data/lucky_wheels.json`): tab 3 đã trừ ĐÚNG 1 vật phẩm (`cost.item_id`), x10 = giá 9. Nhưng mọi vòng quay dùng CHUNG một bể ô ⇒ cần sửa nhỏ: bể ô + giá riêng theo id vòng quay.
- Skin (`skin_store.js`, J268, SkinView): có hệ thống + chỉ số theo sở hữu + sao, NHƯNG `skin.enabled=0`, chỉ có ảnh thẻ, ngoại hình trong trận không đổi.
- Khung động top BXH: `lb_ids.js` + `LbReward.CFG` (J283/J360), `grant_frame` trong sự kiện.

### Sơ đồ
```
 NGUỒN                         TIỀN MÙA              CHỖ TIÊU (thấp → cao)
 Nhiệm vụ mùa, Tháp, boss  ─►  TẤT 10190  ─────────►  Tiệm Tất: đồ nuôi ninja (chìa vàng, mảnh hồn Haku, đá…)
 Lịch Tuyết (ô thường)     ─►     ▲                    → khung 760 "2026 Christmas" (1.200 Tất)
 Vòng quay (ô Tất)         ─►─────┘                    → sao skin Haku
 Lịch lẻ, boss chung,      ─►  CHOCOLATE 10160 ───►  VÒNG QUAY GIÁNG SINH (1 viên/lượt, x10 = 9)
 mua 50 KC (3/ngày), nạp                               → mốc tích luỹ lượt 10/30/60/100/150
 Lịch ô 14 (25/12)         ─►  khung 100 Tuyết Hoa ┐
 Tiệm Tất                  ─►  khung 760          ├─► DUYÊN "Bộ Giáng Sinh" (2 khung): hp+300, mp_def+150 MỌI ninja
 Top Đua Tuyết / BXH Nạp / ─►  khung ĐỘNG 904      ┘   DUYÊN "Bộ Băng Vương" (904 + 760): atk+150, def+150
   Lực chiến mùa lễ             "Băng Vương"
 Mốc 150 lượt quay         ─►  SKIN "Haku – Đêm Tuyết" (thẻ skin + chỉ số sở hữu)
```
Nguyên tắc: (1) người miễn phí chăm chỉ ĐỦ "Bộ Giáng Sinh" (ô 14 lịch + 1.200 Tất ≈ 20 ngày chơi) ⇒ ai cũng có mục tiêu chạm tới; (2) người nạp lấy nhanh hơn + skin, top lấy khung động và bộ Băng Vương — đẹp, hiếm, chỉ số vừa phải (không hơn Svip); (3) Tất/Chocolate dư sau 03/01 đổi nốt ra đồ nhỏ ở Tiệm đến 05/01 ⇒ không ai thấy phí; (4) không phát Kẹo/Bí đỏ (tiền sự kiện khác).

### Thay đổi so với v1
- 4.3 "Hộp Quà Chuông" (gacha MỚI, phải vẽ màn) ⇒ thay bằng **Vòng Quay Giáng Sinh** trên màn LotteryView sẵn có (rẻ hơn, đúng ý người dùng). Bỏ "Mảnh Chuông"; khung thưởng chuyển thành Duyên + skin.
- Thêm 2 bộ Duyên + khung động 904 + skin Haku. Đua Tuyết top 1–3 tuần cuối và top 1 BXH Nạp/Lực chiến kỳ 21/12–03/01 nhận 904.
- Số liệu ⚙ (Tất/ngày ≈ 60 cho người chơi miễn phí; Chocolate ≈ 2/ngày miễn phí, ≈ 8/ngày người nạp vừa) chốt bằng `sim_economy.py` trước 08/12.

### Việc code thêm (ngoài cấu hình)
| Việc | Nơi | Cỡ |
|---|---|---|
| Bể ô/giá vòng quay theo id | `zz_events.js` Lucky*, `lucky_wheels.json` | S |
| Duyên đọc khung động | `state.js friendshipBonus` + FriendshipView.js | S |
| 2 dòng friendship + item khung mới | `balance_patch.json rows_add` (sync_patch) | S |
| Khung động 904 + ảnh | `lb_ids.js`, Player.js `LbReward.CFG`, res | S-M |
| Skin Haku | `hero_skins.json` + ảnh thẻ. CHỈ bật nếu `skin.enabled` qua đo J268 (bật = cộng % mọi ninja toàn server); chưa qua ⇒ phát thẻ skin, chỉ số mở khi bật | S + quyết định |
Mọi thứ đi cập nhật nóng 1.0.7.9x, không bắt tải lại app.

### Công cụ: có nên dùng ngôn ngữ khác?
Trong game GIỮ cocos2d-js ES5: máy người chơi chạy engine JS của cocos, cập nhật nóng chỉ chở file JS/ảnh ⇒ React/Next không chạy được trong game, và viết lại là bắt tải app mới. Ngoài game có ích thật: Python `sim_economy.py` (mô phỏng 26 người × 23 ngày, chốt giá Tiệm/tỉ lệ vòng quay, chặn lạm phát); Node `xmas_build.js` sinh events.json + rows_add từ 1 file spec có kiểm lỗi (tránh sửa tay 40 dòng); Python PIL ghép icon/khung (như `gen_lb_reward_popup.py`). Admin web sẵn có đủ để chỉnh số — không cần dashboard Next.js mới.

## v3 (22/11) — LỚP KÍCH NẠP (người dùng: "cho user tiêu tiền để chơi, kích nạp, hợp lý hấp dẫn")
Nguyên tắc: (1) trả tiền = NHANH hơn + ĐẸP hơn, không phải "chỉ trả tiền mới có" (Bộ Giáng Sinh vẫn miễn phí); (2) mỗi mức chi có một đích rõ ràng nhìn thấy được; (3) mọi gói là quà CỐ ĐỊNH (thấy trước nhận đúng), ngẫu nhiên chỉ ở vòng quay và có bảo hiểm + công khai tỉ lệ; (4) dùng hạ tầng sẵn có: ví (CreateOrder), sổ nạp (VIP exp, BXH Nạp, sự kiện nạp tự cộng), không thêm đường tiền mới.
| Đòn bẩy | Cơ chế | Tâm lý |
|---|---|---|
| Túi Quà Tuần Lộc $4.99, 1/ngày | 3 Chocolate + 50 Tất + 300 KC | thói quen nhỏ mỗi ngày; giá thấp phá rào "lần nạp đầu" |
| ×2 Chocolate gói ĐẦU TIÊN trong mùa | hiện nhãn trên mọi gói tới khi mua | ưu đãi lần đầu, giảm do dự |
| Hộp Quà Ông Già Noel $24.99 ×3/mùa | 20 Chocolate + 300 Tất + 10 hồn Haku + 1.500 KC | "cú hích" khi gần chạm mốc |
| Gói Đêm Thánh $9.99 chỉ 24–25/12 | 15 Chocolate + khung 540 + 200 Tất | khan hiếm theo thời gian, đúng đỉnh lễ |
| Rương Băng Vương $99.99 ×1 | 60 Chocolate + 1.000 Tất + 100 đá skin + 10 Mật Quyển + 6.000 KC | neo giá trị cao cho cá voi |
| Tích Nạp Lễ Hội $25/100/250/500/1000/2500 | Chocolate + Tất + Mật Quyển; $500 và $2500 = skin/sao skin Haku | thanh tiến độ, mục tiêu kế tiếp luôn hiện |
| Bảo hiểm vòng quay 50 lượt | lượt 50/100/… chắc chắn ô lớn; hiện "còn N lượt" | giảm cảm giác "quay mất trắng" |
| Mua Chocolate 50 KC ×3/ngày | đã có | đường KC cho người nạp KC |
| Đua Tuyết (M6) | xếp hạng Tất KIẾM ĐƯỢC/tuần (gồm Tất trong gói), top ⇒ khung động 904 | địa vị, so kè xã hội |
Sim (500 lần): miễn phí chăm 32 lượt/0% skin; mua gói ngày ($109) 140 lượt — THIẾU 10 lượt ⇒ +1 Hộp là có skin (~$135); nạp vừa (+3 Chocolate KC/ngày) skin ngày ~18; cá voi ($290) skin ngày ~4, Tất dư ⇒ mua hết tiệm. Người miễn phí vẫn đủ Bộ Giáng Sinh ngày ~15.
Rào chắn: chỉ số Duyên giữ dưới Svip; Chocolate KC trần 3/ngày; mọi gói có trần; gói chỉ bán trong mùa (server từ chối + không trừ ví); tỉ lệ ô vòng quay hiện trong luật.

## v3.1 (22/11) — GIÁ THEO TỈ GIÁ SERVER 1.000đ = 4$ (người dùng nhắc)
Chuẩn game: gói KC 100 KC/$ (≈400 KC/1.000đ). Mỗi gói Lễ Hội = KC đúng giá + quà sự kiện ⇒ luôn lời hơn mua KC, không phá giá gói cũ.
| Gói | Giá | ≈ VND | Nội dung |
|---|---|---|---|
| Túi Quà Tuần Lộc (1/ngày) | 40$ | 10.000đ | 4 Chocolate + 60 Tất + 4.000 KC |
| Gói Đêm Thánh (24–25/12, 1 lần) | 80$ | 20.000đ | 15 Chocolate + khung 540 + 200 Tất + 8.000 KC |
| Hộp Quà Ông Già Noel (3/mùa) | 200$ | 50.000đ | 40 Chocolate + 500 Tất + 20 hồn Haku + 20.000 KC |
| Rương Băng Vương (1/mùa) | 800$ | 200.000đ | 120 Chocolate + 1.500 Tất + 100 đá skin + 10 Mật Quyển + 80.000 KC |
Gói đầu tiên trong mùa: ×2 Chocolate, phần tặng tối đa +20. Tích Nạp: 100/400/1.000/2.000/4.000/8.000$ = 25k/100k/250k/500k/1tr/2tr (skin Haku ở 2.000$, sao skin ở 8.000$).
Sim: 10k/ngày (≈218k cả mùa) có skin ~ngày 18; nạp vừa ≈284k ngày ~8; cá voi ≈600k ngay ngày đầu (trả ≈260k hôm đó). Soát kẽ hở: Tất→Chocolate→quay lỗ 46 Tất/vòng; không ô KC ⇒ không vòng KC.
Chống phàn nàn: ô lịch nhận được cả 2 ngày tiêu nốt; skin nợ là bộ đếm (nhiều mốc cùng nợ không mất); gói/mốc bị từ chối KHÔNG trừ ví; tỉ lệ ô quay công khai trong luật.
