# T12o/J40B — Click kiểm bản gộp `integ/1.0.3` (phần B): #120 Đấu trường "Làm mới" + #121 Làm mới shop

Nhánh: `integ-click-B` (bản gộp integ/1.0.3). **KHÔNG sửa code game** — job này chỉ chơi, chụp ảnh, ghi PASS/FAIL.
Ngày: 2026-11-01 (khoảng 21:50–22:12). Kịch bản: mục **B** của phiếu kiểm 1.0.3 (3) #120, (4) #121; #123 bỏ qua (không áp dụng).

## Môi trường riêng của job (không chạm 8899/8080/8095/8995/8890/8891, không nối DB `ninja`, không ssh VPS)

| Thành phần | Giá trị |
|---|---|
| Mock backend | `cd work/server && MOCK_PORT=24701 MOCK_RESET=0 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j87,public" node index.js` |
| Schema | `j87` (tạo + `node work/server/db/migrate.js` → 11 migration, "schema check: 19 bảng của migration đều nằm trong j87") |
| Client tĩnh | `node work/tools/static_client.js 8087 24701` |
| Chrome (player.js) | `node work/tools/player.js 9348 http://127.0.0.1:8087/index.html` (headless, viewport 1136x657) |
| Console GM | `ADMIN_PORT=24790 … node work/admin/create_admin.js j40b_owner owner` (owner id 1) — dùng lõi `work/admin/api/adjust.js` |
| Tài khoản | `j40b` / `j40b123`, nhân vật id 1, server 1 "S1 Làng Lá" |

Dựng tài khoản bằng **SCRIPT WS** (không click) đúng như yêu cầu tăng tốc:

```
node work/tools/reports/T12o/setup_ws.js j40b j40b123 999     # /auth signup (đã có ⇒ signin) → Login → SetLastGuide 999
#   signup: {"err_code":2,"err_msg":"Tên đăng nhập đã tồn tại"} → signin: [1,"e3b2…"]
#   Login: {"player_id":1} · guide: {"lastGuideId":999} → {"lastGuideId":999}
PGDATABASE=ninja_test PGOPTIONS="-c search_path=j87,public" node work/tools/reports/T12o/gm.js j40b 20 6000000 5000 6
#   nhân vật 1 mode=queued (nhân vật vừa online) → hàng đợi được áp LÚC LOGIN:
#   "[admin-notify] áp 4 thay đổi chờ của admin cho nhân vật 1 lúc Login"
#   HUD sau khi vào làng: Lv 20 · VIP 14 · 7.000.000 vàng · 15.000 KC (ledger 4 dòng admin_adjust)
```

Vì `SetLastGuide = 999` nên vào làng **không còn mask hướng dẫn tân thủ**; mở Chrome → đăng nhập bằng click
(2 ô tài khoản/mật khẩu đã nhớ sẵn) → chọn `S1 Làng Lá` → "Vào game" → làng (HUD hiện Lv 20 / VIP 14 /
7.000.000 vàng / 15.000 KC, không còn mask hướng dẫn).

## Kết luận nhanh

| # | Kịch bản | Kết quả |
|---|---|---|
| 3 | **#120** Đấu trường: 1 trận → PkView đếm ngược → chờ > 65 s → "Làm mới" 50 KC → đánh tiếp được; bấm lần 2 báo "không có chờ", KC không đổi | **PASS** (3 vòng độc lập; xem mục 1) |
| 4 | **#121** Shop → bấm tab đang KHOÁ (Lục Đạo) → về tab Ninja → "Làm mới" ⇒ vẫn hàng shop Ninja; lặp ở shop khác (Đấu Trường + tab Guild khoá) | **PASS** (2 shop; xem mục 2) |
| — | **#123** | **Bỏ qua** — nhánh này không có thay đổi của #123 (không áp dụng), theo đúng phiếu. |

Không tìm thấy lỗi nào thuộc phạm vi #120/#121 trên bản gộp. Có 1 hiện tượng **ngoài phạm vi** chưa kết luận
ở mục "Quan sát thêm".

---

## 1) #120 — Đấu trường: "Làm mới" (xoá 50 KC) sau khi chờ > 65 s

Đường điều khiển bằng click (Chrome 9348): làng → toà **Đấu Trường** (bấm thân toà nhà, toạ độ `1043,245`)
→ "VÀO ĐẤU TRƯỜNG" → PkView → "Khiêu chiến" → màn đội hình → nút bắt đầu chiến đấu (góc dưới-phải)
→ hộp thoại "Đội không đủ 5 người, tiếp tục?" → OK → xem trận → về làng.

Số liệu THẬT lấy từ log mock + `ledger` Postgres (schema j87), không phải từ cảm nhận màn hình:

| Mốc | Thời điểm | Bằng chứng |
|---|---|---|
| Trận Đấu trường #1 | epoch `1793544887` (log: `ArenaFight [903633,"FIGHT_SCENE","10070",2,"1793544887100_…"]`) | `logs/cmd_trace.txt` |
| Mở PkView sau **503 s** vẫn còn đếm ngược `01:39 Sau` + nút "Làm mới 💎50" | ảnh `B_120a_pkview_countdown.png` | sweep 60 s đã chạy nhiều lần mà mốc chờ KHÔNG bị xoá |
| Bấm "Làm mới" ⇒ toast **"Làm mới thành công"**, KC `15.000 → 14.950` | ảnh `B_120b_lam_moi_ok.png`; ledger `#14 ClearArenaFightCD stone −50 15000→14950` | |
| Đánh tiếp được ngay (không bị chặn chờ): trận #2 vào lúc `1793545440`; "Hôm nay còn 4/5 → 3/5" | `logs/cmd_trace.txt`, ảnh `B_120d_countdown_sau_85s.png` (3/5) | |
| Trận #2 xong, sau **85 s** PkView vẫn đếm ngược `08:30 Sau` (KC 14.900) | ảnh `B_120d_countdown_sau_85s.png` | |
| Bấm "Làm mới" lần nữa ⇒ thành công, KC `14.900 → 14.850` | ledger `#18`, ảnh `B_120e_lam_moi_lan2.png` | |
| Trận #3 (`1793545572`) → sau **80 s** vẫn đếm ngược `08:40`; **bấm 2 lần liên tiếp** (cách 0,08 s) ⇒ CHỈ 1 lệnh `ClearArenaFightCD` tới server, CHỈ trừ 1 lần 50 KC: `14.900 → 14.850` | ảnh `B_120g_lam_moi_lan2_baoloi.png`; log mock: `ClearArenaFightCD` = 3 lệnh cho 3 vòng; ledger chỉ 3 dòng −50 | |
| Bấm "Làm mới" khi KHÔNG còn chờ ⇒ server báo không có chờ, KC không đổi | `logs/ws_clear_twice.txt`: `{"code":43003,"msg":"Yêu cầu không hợp lệ: bạn không có thời gian chờ nào để xoá"}` ×2, `KC trước: 14850 → KC sau: 14850` | |

**Vì sao phần "bấm lần 2" phải kiểm bằng WS (trung thực):** sau khi "Làm mới" thành công, client gọi lại
`getPlayerInfo()` và **ẩn ngay** nút "Làm mới" + đồng hồ đếm ngược (đúng UX), nên click lần hai trên màn
không tới được lệnh nào — log mock chỉ nhận **1** lệnh cho 2 click (đó cũng là bằng chứng "KC không đổi").
Câu "không có thời gian chờ nào để xoá" + "KC không đổi" được kiểm bằng đúng lệnh `ClearArenaFightCD` qua WS
trên CÙNG mock/schema (`ws_clear_twice.js`) — mã `43003`, KC `14.850 → 14.850`.

Luật game không đổi: chờ `PkView.TIME_COLD = 600 s` (`work/client/src/modules/pk/PkView.js:605`), xoá chờ
`ARENA_CD_COST_STONE = 50` (`ConfigData.json` → `global_var`). Kết quả trên khớp cả hai.

## 2) #121 — Làm mới shop sau khi bấm tab ĐANG KHOÁ

Vào shop: PkView → "Đổi thưởng" → màn `ShopNinja` (danh sách tab: Shop Ninja / Thần Bí / Lục Đạo / Đấu Trường /
Tranh Bá / Guild). Cấp đội = 20 nên theo `ConfigGlobalVar`: `LIUDAO_SHOP_OPEN_LV = 30` (KHOÁ),
`GROUP_OPEN_LV = 30` (KHOÁ), `ARENA_OPEN_LV = 10` (mở), `MYSTERY_SHOP_OPEN_LV = 15` (mở).

**Shop 1 — Shop Ninja (type 1), tab khoá = "Shop Lục Đạo":**

| Bước | Kết quả | Bằng chứng |
|---|---|---|
| Chọn tab Shop Ninja | Hàng shop Ninja (sách kỹ năng): Thể-Biểu Liên Hoa×20, Hỏa-Phụng Tiên Hỏa×20, Thủy Thế Thân×20, Phân Thân×10, Chuyên Hỏa Độn×2, Chuyên Phong Độn×2 | `B_121a_shop_ninja_truoc.png` |
| Bấm tab **Shop Lục Đạo** (đang khoá) | Toast **"Đội đạt cấp 30 mở"**; banner/tab vẫn **Shop Ninja**; danh sách hàng KHÔNG đổi | `B_121b_tab_khoa_giu_nguyen.png` |
| Bấm "Làm mới" → hộp thoại "Làm mới cần 10 Kim cương" → OK | Danh sách ĐỔI trong CHÍNH pool shop Ninja (Hỏa-Phụng Tiên Hỏa×20, Thổ Thế Thân×20, Chuyên Phong Độn×2, Thủy Thế Thân×20, Chuyên Hỏa Độn×2, Chuyên Thủy Độn×2) — **không có món Lục Đạo**; KC `14.850 → 14.840` (−10 đúng giá shop Ninja) | `B_121c_sau_lam_moi_van_hang_ninja.png`; ledger `#24 BuyGoods2 stone −10` |

**Shop 2 — Shop Đấu Trường (type 4), tab khoá = "Shop Guild":**

| Bước | Kết quả | Bằng chứng |
|---|---|---|
| Chọn tab Shop Đấu Trường | Chiến Thuật×15, Xương Thú Lớn×15, Thẻ Càn Quét×30, Killer Bee (Hồn)×16, Iruka (Hồn)×16, Kisame (Hồn)×16 | `B_121d_shop_dautruong_truoc.png` |
| Bấm tab **Shop Guild** (khoá, cần cấp 30) | Toast "Đội đạt cấp 30 mở", danh sách hàng KHÔNG đổi | `B_121e_shop2_tab_khoa.png` |
| Bấm "Làm mới" → xác nhận | Danh sách ĐỔI trong pool shop Đấu Trường (Xương Thú Lớn×15, Thẻ Càn Quét×30, Killer Bee (Hồn)×8, Iruka (Hồn)×16, Kisame (Hồn)×16, Suigetsu (Hồn)×16) — **không có món Guild**; KC `14.840 → 14.830` | `B_121f_shop2_sau_lam_moi.png`; ledger `#25 BuyGoods2 stone −10` |

**Đối chiếu server (chỉ đọc)** — `ws_shop_check.js` gọi `ShopInfo` cho 4 shop, rồi giải mã `box_drop` → tên món
bằng `ConfigData.json` (`logs/ws_shop_check.txt`):

```
shop_type 1 (Ninja)        : rows 1..6   → sách kỹ năng (Chuyên * Độn / Thế Thân / Phân Thân …)
shop_type 4 (Đấu Trường)   : rows 19..24 → Xương Thú Lớn×15, Thẻ Càn Quét×30, Killer Bee (Hồn)×8,
                                          Iruka (Hồn)×16, Kisame (Hồn)×16, Suigetsu (Hồn)×16   ← KHỚP 6/6 với màn hình
shop_type 3 (Lục Đạo)      : rows 13..18 → Lục Đạo Thiên Tinh (Mảnh)×40, Huy Hiệu Kage-Hỏa/Thủy/Lôi/Thổ/Phong (Mảnh)  ← KHÔNG xuất hiện
shop_type 6 (Guild)        : rows 31..36 → Xương Thú Lớn, Thẻ Càn Quét, Kakashi/Zabuza/Kimimaro/Haku (Hồn)          ← KHÔNG xuất hiện
```

Và log mock xác nhận lệnh làm mới mang **đúng** id shop đang xem (đây chính là gốc #121 cũ: `shop_id` lệch `shop_type`):

```
[WS] <- BuyGoods2 [4001]   # làm mới Shop Ninja (type 1) sau khi bấm tab Lục Đạo bị khoá
[WS] <- BuyGoods2 [7001]   # làm mới Shop Đấu Trường (type 4) sau khi bấm tab Guild bị khoá
```

## Quan sát thêm (ngoài phạm vi #120/#121, CHƯA kết luận)

- **Màn kết quả trận Đấu trường ("Thất bại"):** bấm nút mũi tên thoát ở góc dưới-phải (2 lần, toạ độ ước lượng
  `877,549` và `938,544`) không thấy phản ứng; job phải **tải lại trang** để về làng và đi tiếp. Chưa kết luận
  là lỗi vì có thể trượt toạ độ (`/ui` không đọc được nút chỉ có ảnh, còn `MenuItem` không lộ nhãn) — cần một
  lần kiểm riêng bằng ảnh + `screen_nav.press()` để phân loại `dead/ui`. Không nằm trong #120/#121.
- Ở màn làng, bấm theo NHÃN toà nhà (nhãn nằm dưới toà nhà) dễ trượt; bấm vào **thân toà nhà** mới mở
  (`Đấu Trường` ≈ `1043,245`). Hai lần bấm theo nhãn đã mở nhầm hộp thư/nạp — không phải lỗi game.

## Chưa làm / giới hạn

- #123: bỏ qua theo phiếu (nhánh gộp không có thay đổi #123).
- Chưa kiểm Lôi Đài (`ShadowView`) và LSV 1v1/7v7 (`CrossPkView`/`CrossShadowView`) — ngoài 2 kịch bản B;
  chúng dùng CÙNG `misc.chargesCd` + `Clear*ArenaFightCD` nên rủi ro thấp, nhưng chưa có ảnh cho bản gộp này.
- Chưa thử bấm "Làm mới" khi **thiếu KC** (client chặn trước bằng `PkView.onClear`), và chưa thử shop Lục Đạo
  sau khi lên cấp 30 (mở thật) — ngoài phạm vi.
- Job không sửa dòng code game nào; `git status` chỉ có file mới trong `work/tools/reports/T12o*`.

## Dọn dẹp

Khi xong: `/__shutdown` mock 24701 → kill đúng PID Chrome/player.js 9348, static client 8087 (không kill
tiến trình khác) → `DROP SCHEMA j87 CASCADE` (chỉ schema của job trong `ninja_test`). Không đụng 8899/8080,
không đụng DB `ninja`.

## File trong thư mục này

| File | Nội dung |
|---|---|
| `setup_ws.js` | `/auth signup|signin` → `Login` → `SetLastGuide` (tăng tốc, không click) |
| `gm.js` | cấp cấp/vàng/KC/VIP qua lõi GM `work/admin/api/adjust.js` (chờ nhân vật offline) |
| `drive.js`, `ui.py` | điều khiển Chrome 9348 bằng click/`/ui`/`/shot`/`/log` thật |
| `ws_clear_twice.js` | `ClearArenaFightCD` 2 lần khi không còn chờ (câu lỗi + KC) |
| `ws_shop_check.js` | đọc `ShopInfo` 4 shop (chỉ đọc) để đối chiếu hàng trên màn |
| `logs/cmd_trace.txt` | trích log mock: `ArenaFight`, `ClearArenaFightCD`, `BuyGoods2` |
| `logs/ledger.txt` | ledger Postgres: 4 dòng `admin_adjust` + 3×`ClearArenaFightCD −50` + 2×`BuyGoods2 −10` |
| `logs/ws_clear_twice.txt`, `logs/ws_shop_check.txt` | output 2 script WS ở trên |
| `B_*.png` | 11 ảnh bằng chứng (đã nén 256 màu cho nhẹ) |
