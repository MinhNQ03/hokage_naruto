# Mùa lễ Giáng Sinh 2026 — "Mùa Tất Đỏ" (kế hoạch đầy đủ, khuôn mẫu cho Tết 2027)

Trạng thái: KẾ HOẠCH (20/11/2026). Mọi con số đánh dấu ⚙ là tunable, chốt ở bước P1 bằng dữ liệu thật.
Mọi luật đánh dấu 🆕 là luật MỚI (không có trong game gốc) — đã được người dùng giao toàn quyền thiết kế 20/11.
Còn lại dẫn nguồn: ConfigData / code / tài liệu dự án.

## 0. Bối cảnh rút từ dữ liệu thật (realcopy 15/11/2026)
| Số liệu | Giá trị | Hệ quả thiết kế |
|---|---|---|
| Nhân vật | 26, cả 26 hoạt động trong 3 ngày | Cộng đồng NHỎ, thân ⇒ BXH thuần theo hạng thì đa số "trượt" ngay; thưởng theo **mốc điểm** + hạng chỉ là phần phụ |
| Cấp | trung vị 29, p90 55; 12 nhân vật cấp ≤8 (acc phụ/mới) | Mọi sự kiện cốt lõi mở từ cấp thấp (≤20); Huyết Nguyệt mở cấp 40 ⇒ chỉ là nguồn phụ |
| KC | trung vị ~12 nghìn, p90 ~1,1 triệu | Chênh lệch cực lớn ⇒ chỗ tiêu KC phải có TRẦN/ngày, quà KC-mua không được là chỉ số lớn (giữ công bằng) |
| Người nạp | 8/26 | Gói nạp lễ nhắm 8 người này, nhưng F2P vẫn phải gom được bộ sưu tập |
⚠ Bản sao 5 ngày tuổi, người chơi tăng nhanh (memory TB calibration) ⇒ P1 lấy backup VPS MỚI rồi mới chốt số.

## 1. Nguyên liệu có sẵn (đã kiểm)
- Vật phẩm lễ gốc: **Tất Giáng Sinh 10190**, **Kẹo 10210** (item_type 5; mô tả gốc "Trong ngày lễ, tham gia thu thập, rút thưởng, đổi" ⇒ đúng vòng thu thập → quay → đổi của game gốc).
- Khung (item_type 10): **Khung mũ Xmas 50**, **Tuyết Hoa 100**, Christmas 2024 **420**, Christmas **540**, christmas 2025 **550**, 2026 Christmas **760**.
- **Duyên "Sưu tập" loại 2 = bộ sưu tập KHUNG** (ConfigData `friendship` type 2, vd 2003 "Bộ sưu tập kỷ niệm 1" = 50/60/310/320, hp+200). Đạt khi mọi khung trong bộ có trong túi (`server/state.js friendshipBonus`); cộng chỉ số cho MỌI ninja (T163). ⇒ "Gom khung Giáng Sinh kích hoạt lực chiến" = **một dòng Duyên mới**, đúng cơ chế gốc.
- Thêm dòng bảng không cần build gói: `rows_add` (Config.js + server/balance_patch.json, cùng nguồn — đường đã dùng cho Kinshiki).
- Loại sự kiện có sẵn (`server/data/events.json`): Đổi Kẹo 180, Vòng quay 220 / 4003, Đăng nhập nhiều ngày 1080, Tiêu KC 1060, Nạp Mỗi Ngày 1840, Nạp đơn 1830.
- Hệ thống: làng phủ tuyết `season.theme=1` (work/tools/season), khung động top tuần (LbReward.CFG, T185), Huyết Nguyệt boss xoay tuần (coboss.js), Boss Guild, bạn bè (ban_be), thư, giftcode, Thông báo (+ Sửa, T352).

## 2. Vòng chơi
```
 chơi hằng ngày ──► 🧦 TẤT (tiền chính, kiếm bằng CHƠI)  ──► TIỆM QUÀ GIÁNG SINH ──► khung Mũ Xmas, quà
 đăng nhập/bạn bè ─► 🍬 KẸO (tiền phụ, kiếm bằng GẮN BÓ) ──► VÒNG QUAY NOEL ─(bảo hiểm)─► khung Chuông Đêm Thánh
 Lịch Advent ─────────────────────────────────────────────────────────────────────────► khung Tuyết Hoa
 3 khung ───► BỘ SƯU TẬP GIÁNG SINH (Duyên) ──► +chỉ số MỌI ninja (vĩnh viễn)
 Boss Ông Già Tuyết (cả server) ──► mốc chung ──► quà cho TẤT CẢ   |  Đua top Noel ──► khung động (danh giá, KHÔNG chỉ số)
```
Mục tiêu cảm xúc: mỗi ngày có 1 việc "phải vào" (Advent), 1 việc "muốn cày" (Tất), 1 việc "hồi hộp" (Vòng quay), 1 việc "cùng nhau" (Boss chung, tặng Kẹo), 1 thứ "khoe" (khung).

## 3. Thời gian
- **Ngày mở = khi qua hết cổng P3** (mục 7), mục tiêu Thứ Hai 14/12 (Advent 12 ngày kết thúc đúng 25/12). Mở muộn hơn ⇒ Advent tự rút ngắn: số ô = số ngày từ ngày mở tới 25/12 ⚙ (ô cuối luôn là ngày 25 = khung).
- **Kết thúc: Chủ nhật 03/01/2027 23:59** (thu Tất/Kẹo, quay, boss), **Tiệm Quà mở tới Thứ Tư 06/01 05:00** để tiêu nốt; sau đó Tất/Kẹo còn lại GIỮ trong túi (không xoá — Tết có thể cho đổi phần nhỏ, tránh cảm giác mất trắng).
  Lý do: gói trọn Giáng Sinh (T5 24 – T6 25/12) + Tết Dương lịch (T6 1/1) + 3 cuối tuần (19–20, 26–27/12, 2–3/1) ≈ 21 ngày; cộng đồng nhỏ dễ chán nếu dài hơn; Tết Đinh Mùi 06/02/2027 ⇒ còn ~3 tuần nghỉ + chuẩn bị Tết (mở Tết ~25/01).
- Teaser: Thông báo chữ chạy + bảng đăng nhập 3 ngày trước ngày mở; làng phủ tuyết bật cùng teaser.

## 4. Thiết kế từng phần
### A. Cấu hình là chính
**A1. Làng Tuyết** — `season.theme=1`, from = ngày teaser, to = 06/01. Thông báo đếm ngược tới 24/12.

**A2. Lịch Advent "12 ngày tới Noel"** (dựa kind 1080) 🆕
- Mỗi ngày đăng nhập mở 1 ô: Kẹo + Tất + quà nhỏ (vàng/Hoa Hồng/Chìa sắt). Ô 6: quà vừa. **Ô 12 (25/12): khung Tuyết Hoa (100)**.
- Lỡ ngày: bù bằng KC (cơ chế đăng nhập bù đã có, t_signin_makeup) — giá tăng dần ⚙ (vd 50/100/200 KC) ⇒ chỗ tiêu KC có trần, F2P bận vẫn gom được.
- Ô đếm theo NGÀY ĐĂNG NHẬP của game (mốc 05:00), không theo lịch thật ⇒ không ai mất ô vì múi giờ.

**A3. Tiệm Quà Giáng Sinh** (dựa kind 180, tiền = Tất) 🆕
- Ô 1 (ô đầu — luật new-items-first): **Khung mũ Xmas (50)**, 1 lần/người.
- Hàng giữa giới hạn/ngày ⚙: Chìa sắt, Chìa bạc, Hoa Hồng, mảnh ninja (chọn ở P1: ninja mà đa số roster thật CHƯA có và nằm ở bậc tiến hoá kế tiếp của họ — truy vấn character_heroes), đá/nguyên liệu nâng.
- Hàng đáy không giới hạn: vàng, để Tất dư luôn có chỗ tiêu.
- Giá chốt để: người chơi F2P chăm (Tất trần/ngày × số ngày + Advent) đổi được Khung mũ Xmas ở khoảng NGÀY 8–10 ⚙ (đủ lâu để gắn bó, đủ sớm để thấy đích trước 25/12).

**A4. Vòng quay Noel** (dựa 220/4003, tốn Kẹo) 🆕
- 1 lượt = N Kẹo ⚙; mua thêm Kẹo bằng KC, **trần/ngày** ⚙.
- Bảng quà công khai tỉ lệ; **bảo hiểm hiện trên màn**: "còn X lượt chắc chắn ra khung Chuông Đêm Thánh" (khung động mới, id mới qua rows_add + LbReward.CFG).
- Quà quay = đúng số vào túi (luật promised = received), test bằng delta túi.

**A5. Đua top Noel** (BXH tuần có sẵn: Tiêu KC + Huyết Nguyệt điểm tuần) 🆕
- Thưởng **mốc điểm** cho mọi người đạt (Tất/Kẹo) + **top 1–3 mỗi tuần: khung động "Ông Già Tuyết"** (khung động T185, có hạn 14 ngày ⚙, danh giá, KHÔNG nằm trong bộ sưu tập, KHÔNG cộng chỉ số ⇒ không làm người nạp mạnh vượt hẳn).

**A6. Nạp Mùa Lễ** (1840/1830) — mốc nạp thêm Tất/Kẹo; giữ luật kinh tế 17/11: KHÔNG skin trong mốc nạp, gói KC 1/ngày như cũ.

### B. Code ít, là điểm nhấn
**B1. Săn Tất** 🆕 — Tất rơi khi: qua ải (thường/tinh anh), Đấu trường, Huyết Nguyệt (cả trợ giúp), Boss Guild, Tháp. **Trần Tất/ngày** ⚙ (chặn treo máy); màn sự kiện hiện "Hôm nay: x/trần".
Làm: 1 hàm server `seasonDrop(kind)` gắn vào phần quà các hoạt động (cùng một đường cho online/offline — luật no-online-offline-branch), đếm qua dayCounts (reset 05:00).

**B2. Đêm Thánh 24/12** 🆕 — ai đăng nhập ngày 24/12 (game-day) nhận **thư "Quà Đêm Thánh"** (gửi khi đăng nhập, kind chống trùng). 20:00–22:00: Tất rơi ×2 (giờ vàng áp cho MỌI người đang chơi giờ đó, không theo trạng thái online) + chữ chạy "Ông Già Tuyết đang tới".

**B3. Tặng Kẹo** 🆕 — mỗi ngày tặng tối đa 5 bạn bè **hoặc** thành viên bang (cộng đồng nhỏ, ít bạn) ⚙; người tặng +1 Kẹo, người nhận +2 Kẹo; nhận tối đa ⚙/ngày. Gửi qua thư (offline vẫn nhận).

### C. Lớn nhất — "Ông Già Tuyết" boss cả server 🆕
- Tuần lễ: Huyết Nguyệt xoay sang boss Noel (boss_rotation) + danh sách ninja cường hoá theo chủ đề.
- **Thanh mục tiêu chung**: tổng sát thương cả server (mọi trận Huyết Nguyệt + Boss Guild ⚙) qua mốc 1/2/3 ⇒ **thư quà cho MỌI nhân vật cấp ≥ ⚙** (kể cả chưa đánh — kéo người cũ quay lại) + mốc 3 thêm Kẹo lớn.
- Mốc ĐẶT THEO DỮ LIỆU: mô phỏng trận thật trên đội hình thật (realcopy) × số người hoạt động ⇒ mốc 1 đạt khoảng ngày 3–4, mốc 3 cần cả server cố gắng tới ~24/12 ⚙.
- Thanh tiến độ hiện ở màn sự kiện + chữ chạy khi qua mốc. Bộ đếm là dữ liệu DÙNG CHUNG ⇒ chỉ ghi sau khi đã nạp DB; test "khởi động lại, chưa ai đăng nhập" (luật never-touch-player-db).

### Bộ Sưu Tập Giáng Sinh (Duyên loại 2) 🆕
- Dòng friendship mới qua rows_add: **Khung mũ Xmas (50) + Tuyết Hoa (100) + Chuông Đêm Thánh (mới)**.
- Chỉ số: cùng thang "Bộ sưu tập kỷ niệm 2/3" (hp+300) ± ⚙, kiểm % lực chiến tăng trên power_top5 thật (mục tiêu: thấy rõ nhưng không lật thứ hạng, ~1–2% ⚙).
- Cả 3 khung F2P gom được: Advent (Tuyết Hoa) + Tiệm (Mũ Xmas) + Vòng quay bảo hiểm (Chuông — F2P đủ Kẹo nếu chăm + tặng Kẹo ⚙). Khung top tuần KHÔNG thuộc bộ.
- Khung giữ vĩnh viễn ⇒ Duyên vĩnh viễn; chỉ kiếm được trong mùa ⇒ hiếm dần về sau.

## 5. Kinh tế (khung tính, chốt số ở P1)
Đơn vị/ngày cho 3 hồ sơ thật: F2P chăm (trung vị), F2P lười (đăng nhập 1 lần), người nạp (p90):
- Nguồn Tất: Săn Tất (trần) + Advent + mốc điểm top + mốc nạp. Nguồn Kẹo: đăng nhập/Advent + tặng/nhận + Đêm Thánh + mốc boss + mua KC (trần).
- Chỗ tiêu: Tiệm (Tất), Vòng quay (Kẹo), Advent bù (KC), mua Kẹo (KC).
- Ràng buộc: F2P chăm gom đủ 3 khung trước 31/12; F2P lười gom ≥2 khung; KC phát ra ≤ KC thu vào qua Advent bù + mua Kẹo (không lạm phát); quà mỗi hồ sơ ≤ ⚙ % so với tuần thường (không phá Tranh Bá/Đấu trường).
- Công cụ: script mô phỏng 21 ngày × 3 hồ sơ (như sim TB) ⇒ bảng nguồn/tiêu in ra trước khi chốt.

## 6. Kỹ thuật & phát hành
| Hạng mục | Nơi | Đường phát |
|---|---|---|
| Tunables `xmas.*` + RuleVars `xm_*` (chữ luật theo config) | server/tunables.js, rule_vars.js | deploy server |
| Sự kiện A2–A6 | events.json qua admin Chu kỳ | admin, không build |
| Săn Tất, Đêm Thánh, Tặng Kẹo, bộ đếm boss | server (module `season_event.js`) | deploy server |
| Khung mới (item + LbReward.CFG + ảnh), Duyên mới | rows_add (Config.js + balance_patch.json), res/avatar_frames | cập nhật nóng client |
| Màn "Mùa Tất Đỏ" (tab: Advent / Tiệm / Quay / Boss chung / Tặng Kẹo) | client module mới, dùng lại UI gốc (khung+cuộn+thẻ) | cập nhật nóng client |
| Admin: trang "Mùa lễ" — bật/tắt từng phần, xem tiến độ boss, thống kê nguồn/tiêu | work/admin | deploy |
Thứ tự: server TRƯỚC (client cũ không vỡ: chưa có màn mới thì không thấy), rồi hotfix client. Có migration ⇒ báo bảo trì.
**Thiết kế để dùng lại cho Tết**: mọi id tiền tệ/khung/boss/ngày/chữ nằm trong config `season_event` theo `season.theme` ⇒ Tết = đổi bộ số (Lì xì thay Tất, Khung Tết 60/370, boss Tết), không viết lại code.

## 7. Quy trình làm (job) + cổng chất lượng
- **P0 — Xác minh (trước mọi code)**: (1) ảnh khung 50/100/420/540/550/760 có trong atlas client không (hỏi `cc.spriteFrameCache` lúc chạy — grep tên trong res KHÔNG thấy kể cả khung đối chứng 330, tên đã nén); thiếu ⇒ vẽ khung mới qua bộ season (Gemini → fit IoU≥0.8). (2) Đổi 180 / Quay 220 / Advent 1080 nhận tiền tệ tuỳ ý và 12 ô? (đọc handler + client). (3) Khung động 9xx có là item trong túi (cho Duyên) hay chỉ LbReward.
- **P1 — Spec số**: backup VPS mới → realcopy; sim kinh tế; chọn mảnh ninja; mốc boss bằng mô phỏng trận thật. Ra bảng ⚙ cuối.
- **P2 — Làm**: server+admin → client; chữ luật = RuleVars (t181 bắt buộc có khoá mới).
- **P3 — Cổng mở** (mọi mục xanh mới mở): regress không thêm đỏ mới; test từng phần (delta túi = quà hứa); test bản ghi CŨ (nhân vật chưa có dữ liệu mùa); test "restart, chưa ai login" cho bộ đếm chung; click thật bản RELEASE clone + **Waydroid native** mỗi màn (bài học Huyết Nguyệt 20/11); người dùng chơi thử web.
- **P4 — Teaser** (3 ngày trước): thông báo + làng tuyết.
- **P5 — Vận hành**: mỗi ngày đọc nhanh: số người nhận Advent, Tất vào/ra, lượt quay, tiến độ boss, lỗi client (ClientDiag). Lệch kinh tế ⇒ chỉnh tunable trong admin (chữ luật tự theo).
- **P6 — Tổng kết (07/01)**: số liệu so tuần thường (người hoạt động/ngày, số lượt quay lại, % gom đủ bộ, KC tiêu) + bài học ⇒ file này mục 9, làm đầu vào cho Tết.

## 8. Chỉ số thành công
- Người hoạt động/ngày trong mùa ≥ mức tuần trước mùa (cộng đồng nhỏ: mục tiêu là KHÔNG rơi, kéo lại người bỏ).
- ≥70% người hoạt động mở ≥10/12 ô Advent; ≥50% gom đủ Bộ Sưu Tập; ≥1 mốc boss chung đạt trước 24/12.
- Không lỗi "quà hứa ≠ quà nhận"; không lỗi chặn trên máy thật.

## 9. Tổng kết sau mùa (điền 07/01/2027)
(trống)
