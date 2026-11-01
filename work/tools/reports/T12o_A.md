# J40A — CLICK KIỂM bản gộp `integ/1.0.3` (phần A: kịch bản 1, 2, 8)

Người dùng: kiểm trước phát hành 1.0.3, **KHÔNG sửa code game**, chỉ chơi + chụp ảnh + ghi PASS/FAIL.
Buổi chơi: 2026-11-01 **21:50 → 23:45** (giờ máy), Chrome headless 9345, ảnh trong `work/tools/reports/T12o/A_*.png`.

## 0. Môi trường (dùng lại của J40) và sự cố giữa buổi

| Thành phần | Trạng thái | Ghi chú |
|---|---|---|
| mock | `MOCK_PORT=21701`, `PGDATABASE=ninja_test` | **bị khởi động lại lúc 22:02:50** (xem mục 0.1) |
| schema | **j90j40** (sau 22:02) — trước đó là **j90** | mock đổi schema sau khi restart; xác nhận bằng `admin-notify ... ninja_admin@j90j40` và `j90j40.accounts` |
| client tĩnh | `node work/tools/static_client.js 8090 21701` | dùng lại |
| Chrome debug + player | `node work/tools/player.js 9345 http://127.0.0.1:8090/index.html` | dùng lại |
| admin console | có sẵn `21790` nhưng **trỏ schema `j90j40`** (không phải `j90` như prompt) | vì không biết mật khẩu owner cũ, tôi dựng console **riêng** `21791` (schema `j90`) và `21792` (schema `j90j40`) bằng `work/admin/create_admin.js`, đăng nhập owner `j40a_owner` / `j40a_owner2` |

### 0.1 Sự cố: mock tự restart 22:02:50 ⇒ client mất phiên
- `/tmp/j40_mock.out` bị **ghi lại từ đầu** (chỉ còn 7 dòng khởi động) lúc 22:02; log mới có `[HTTP] api=signin` ×3, `api=signup` ×1.
- Ngay sau đó client hiện popup **"Mạng bất thường, xin …" + nút "Thử lại"** rồi tự đăng nhập lại. KHÔNG phải lỗi do click của tôi (không có thao tác nào của tôi giữa `ArenaFightReport` và chuỗi login).
- Hệ quả: (a) tài khoản cũ (`t12b_ev_…`, nhân vật SarutobiKasumi cấp 30) không còn mật khẩu đã biết ⇒ tôi **đặt lại mật khẩu qua GM console** (có audit) để đăng nhập lại; (b) sang schema `j90j40` nên tài khoản/nhân vật là **mới** (`j40b1`, rồi `j40c1`) — xem 0.2.
- Đây là lỗi **môi trường/giám sát**, không kết luận được là lỗi game; nhưng người chơi thật sẽ thấy đúng hiện tượng "đang chơi thì mạng bất thường, màn kết quả trận biến mất".

### 0.2 Tăng tốc dựng tài khoản (đúng yêu cầu: script, không click)
1. `curl POST /auth?api=signup` + `node work/tools/reports/T12f/ws_set_guide.js 21701 <user> <pass> 12` (đặt bước hướng dẫn = 12 = xong).
2. GM console: `POST /api/characters/<id>/adjust` (schema `j90j40`, port 21792) — cấp 30, vàng +5.000.000, KC +30.000, thể lực 118, VIP 8. Kết quả: `mode:"queued"` → áp dụng đúng khi client đăng nhập lại (HUD hiện `30 / 5.990.000 / 40.000`, ảnh `A_30`, `A_32`).
3. Đăng nhập Chrome: `/reload` → vào thẳng làng.
- Lưu ý: `SetLastGuide 12` **chỉ đổi state server**, client vẫn phát lại intro (guide của client nằm ở local) ⇒ vẫn phải bấm "Bỏ qua" ở cutscene. Đây là hành vi của client, không phải lỗi mới.
- Tai nạn của tôi (ghi cho minh bạch): một cú click lạc vào "Đổi tên" đã **đổi tên nhân vật** của tài khoản `j40c1` (toast "Tên nhân vật tối đa 15 ký tự", sau đó tên rỗng) — ảnh hưởng dữ liệu test, không phải lỗi game.

## 1. Kết quả từng kịch bản

| # | Kịch bản | Kết quả | Ảnh |
|---|---|---|---|
| 1a | **#116** Đấu trường → "Đổi" 3 lần, danh sách phải khác nhau | **PASS** | `A_06_pkview.png` (lần 0), `A_07_doi_1..3.png` |
| 1b | **#117** "Khiêu chiến" → phải vào **cảnh trận chạy** (không nhảy thẳng bảng kết quả) | **PASS** | `A_10_vao_tran.png` (màn đội hình), `A_11_tran_bat_dau.png`, `A_12_tran_chay.png` |
| 1c | Xem hết trận → bảng kết quả → hạng/lịch sử đúng | **PASS** | `A_14_ket_qua.png`, `A_15_pkview_sau_tran.png`, `A_17_lich_su_share.png` |
| 2a | **#119** Khiêu chiến → "Thoát chiến đấu" giữa trận → Lịch sử có dòng | **PASS** (kèm 1 lỗi UX, xem 2.2) | `A_22_119_tran_chay.png`, `A_24_119_sau_thoat.png`, `A_26_119_thoat_lan2.png`, `A_40_119_lich_su_1row.png` |
| 2b | **#119** Lịch sử → camera XEM LẠI phát **đúng trận, cùng kết quả** | **PASS** | `A_41_119_xem_lai.png` (đang phát), `A_42_119_ket_qua_xem_lai.png` (Bại, đúng đối thủ) |
| 2c | **#119** Chia sẻ trận → mở từ chat | **MỘT NỬA**: chia sẻ thành công (toast "Chia sẻ thành công"), **chưa mở lại được từ chat** | `A_43_119_chia_se.png` |
| 8 | 10 phút chơi tự do (ải, túi, ninja, nhiệm vụ, hoạt động, chat, shop bí kíp) + kiểm `09_tut_stuck` | **LÀM MỘT PHẦN** — 2 lỗi mới, xem mục 3 | `A_19`, `A_20`, `A_21`, `A_30`, `A_32`, `A_33` |

### 1.1 Bằng chứng số cho kịch bản 1 (#116/#117)
Danh sách đối thủ theo từng lần bấm "Đổi" (đọc từ UI: `tên|hạng|chiến lực`), hạng bản thân **2835**:

- Lần 0 (mở màn): `Miyazato Konoha|2319|1909 ; Hirano Nakano|2461|1873 ; Tokuda Sanshouo|2644|1868`
- Đổi 1: `Nishimoto Takahashi|2283|2001 ; Matsumoto Yubi|2353|2051 ; Oohara Nishimura|2681|1795`
- Đổi 2: `Sakai Sendai|2302|1849 ; Katou Inuzu|2432|2039 ; Haraguchi Kudou|2519|1865`
- Đổi 3: `Ikeda Yamamoto|2274|1874 ; Motegi Nakagawa|2402|2004 ; Otsuka Taniguchi|2546|1849`
  ⇒ **3/3 lần khác nhau hoàn toàn** (bug #116 không tái hiện).

Trận đánh (chọn Ikeda Yamamoto): bấm "Khiêu chiến" → màn đội hình "Chiến lực 513" → popup "Đội không đủ 5 người, tiếp tục?" → OK → **cảnh trận chạy** (đồng hồ 01:23, 2 ninja ta còn sống) → hết trận → client gửi `ArenaFightReport` → bảng kết quả "Bại" (đội 513 chiến lực vs 2001 nên thua là hợp lý) → "Thoát" về làng.
Lịch sử: dòng mới **"Bại · Ikeda Yamamoto · 2p trước"**; hạng bản thân **vẫn 2835** (thua không đổi hạng), lượt `3/5 → 2/5`, sau trận có CD `07:32 Sau` ⇒ nhất quán.

### 1.2 Bằng chứng số cho kịch bản 2 (#119), tài khoản `j40c1` (sạch, chưa có lịch sử)
- PkView: hạng 3062, chiến lực 456, còn 5/5 lượt, **không** CD.
- "Khiêu chiến" → đội hình → "OK" → **trận chạy** (ảnh `A_35_119_tran_dang_chay.png`, đồng hồ 01:27).
- Bấm ⏸ rồi **"Thoát chiến đấu"** sau ~4 s trận ⇒ về màn chọn chế độ; PkView còn **4/5** lượt + CD `09:24 Sau` ⇒ server vẫn tính trận (đúng luật T12i: bỏ qua giữa trận ≠ huỷ trận).
- Lịch sử: **1 dòng `Bại · LV 10 Muranaka Takagi · 18s trước`** (`A_40_119_lich_su_1row.png`).
- Bấm camera của dòng đó ⇒ **phát lại đúng trận** (ảnh `A_41_119_xem_lai.png`), **không** có toast "Có lỗi khi hiển thị dữ liệu"; hết trận ra bảng kết quả **`Bại · LV 30 vs Thắng · LV 10 Muranaka Takagi`** (`A_42_119_ket_qua_xem_lai.png`) — **trùng khớp lịch sử** ⇒ #119 (phần xem lại) PASS.
- Chia sẻ: nút chia sẻ → "Chat Thế Giới" → hộp "Chia sẻ:" điền sẵn `[Đội vô danh VS Muranaka Takagi]` → OK ⇒ toast **"Chia sẻ thành công"**, server nhận lệnh `Chat` (`A_43_119_chia_se.png`).
- **Chưa kiểm được** bước "mở lại từ chat": hết thời gian, và lần bấm mở khung chat đã mở nhầm màn "Nạp" (toạ độ icon chat trên làng thay đổi theo vị trí cuộn bản đồ). Đây là phần **còn trống** của kịch bản 2.

## 2. Lỗi mới phát hiện (ghi cách tái hiện + ảnh, KHÔNG tự sửa)

### 2.1 [minor → major về hiển thị] Hành trình Nhẫn Giả: **mọi ô thưởng hiện chữ "undefined"**
- Tái hiện: ở làng → bấm **icon cuộn giấy góc trên-trái** (mở "HÀNH TRÌNH NHẪN GIẢ") → tab "PHẦN THƯỞNG".
- Hiện tượng: dưới **cả 10 ô thưởng** (CẤP 1 … CẤP 5 hàng trên, hàng "CAO CẤP" bên dưới) chỗ tên vật phẩm in ra **`undefined`**; chỉ có số lượng (`×10000`, `×50`, `×30000`…) là đúng.
- Kiểm bằng số: `/ui` trả **10 label text = "undefined"** tại (456/591/726/861/996, y=267) và (…, y=387); bấm mở lại lần 2 vẫn đúng 10 label.
- Ảnh: `A_03_pass_undefined.png`, `A_04_pass_repro.png`.
- Nghi vấn nguyên nhân (chỉ ghi, không sửa): dòng thưởng Battle Pass trả thiếu trường tên vật phẩm (client đọc `item_name`/tương đương) — cùng họ với #112/#122 (thiếu model dữ liệu), cần job khác khoanh.

### 2.2 [minor, UX] "Thoát chiến đấu" giữa trận phải bấm **2 lần** khi có popup "Thăng cấp đội"
- Tái hiện: vào trận Đấu trường → ⏸ → **"Thoát chiến đấu"** (trận còn ~1:14).
- Hiện tượng: lần 1 ⇒ hiện popup **"Thăng cấp đội"** (Cấp đội 25 → 30, thể lực 108 → 118, cấp giới hạn Ninja 25 → 30). Đóng popup ⇒ **quay lại đúng panel tạm dừng**, vẫn chưa ra màn kết thúc. Phải bấm **"Thoát chiến đấu" lần 2** mới ra màn "Thất bại" (`A_26`) rồi mới tới được bảng kết quả.
- Ảnh: `A_23_119_pause.png` → `A_24_119_sau_thoat.png` (popup thăng cấp) → `A_25_119_ket_qua.png` (lại là panel tạm dừng) → `A_26_119_thoat_lan2.png` ("Thất bại") → `A_27_119_bang_ket_qua.png`.
- Người chơi thấy: "bấm Thoát mà không thoát".

### 2.3 [minor] Vòng quay may mắn: mục **"Quy tắc:" trống**
- Tái hiện: bấm icon **Rút thưởng/Vòng quay** (mở màn "Số rút thưởng") → khung phải có tiêu đề "Quy tắc:" nhưng **không có nội dung** (ô "Lịch sử nhận thưởng" cũng rỗng vì chưa quay lần nào — cái này hợp lý).
- Ảnh: `A_19_lottery.png`.

## 3. Kịch bản 8 — chơi tự do: đã chơi gì, thấy gì

Đã mở/đi qua: làng (3 lần), **Đấu trường** (chọn chế độ, PkView, đổi danh sách, đội hình, trận, lịch sử, chia sẻ), **Hành trình Nhẫn Giả** (BATTLE PASS), **Vòng quay/Rút thưởng**, **Vĩ Thú**, **Shop** (Thiên đường/Động lực/Chiến thuật + mua hộp 1 lần: vàng 6.000.000 → 5.990.000, đúng giá 10.000), **Nạp/Mua gói**, **hướng dẫn tân thủ** (intro cutscene → trận tân thủ → mua hộp), **chat khung TG** (thấy tin chia sẻ `[SarutobiKasumi VS Sasaki Tanaka]`).

Ghi nhận thêm (chưa đủ bằng chứng để gọi là lỗi):
- Toast lạ khi mở PkView: **"Đội đạt cấp 52 mở"** trong khi cấp đội là 30 (ảnh `A_09_lam_moi.png` chụp toast "Làm mới thành công" cùng lúc). Có thể là thông báo mở khoá của màn khác bị treo lại — cần kiểm riêng.
- Màn **Vĩ Thú**: không thấy nút đóng; phải bấm icon góc trên-trái mới ra (`A_20_beast.png`). Chữ gợi ý "Nhấn avatar đổi nhân vật" đè lên mép panel.
- **`09_tut_stuck` (ảnh cũ của J40)**: tôi KHÔNG tái hiện được cảnh "kẹt hướng dẫn" trong phần tutorial đã chơi — intro có nút "Bỏ qua", trận tân thủ chạy hết, bước mua hộp bấm được và trừ tiền đúng. **Chưa kiểm** bước 8 (màn không vẽ guide) vì thời gian; cần job khác làm nốt.
- Đấu trường "Làm mới" (💎50) hoạt động: toast "Làm mới thành công", KC 29.950 → 29.900 (#120 không tái hiện trong buổi này, dù chỉ kiểm 1 lần).

## 4. Chưa làm / còn trống
1. Kịch bản 2c: **mở lại trận chia sẻ từ khung chat** (chưa kiểm) — cần mở đúng icon chat ở làng (toạ độ thay đổi theo vị trí cuộn bản đồ) rồi bấm tin `[Đội vô danh VS Muranaka Takagi]`.
2. Kịch bản 8: kiểm nốt **bước 8 của hướng dẫn tân thủ** (có kẹt/không có mask không).
3. Môi trường: mock restart 22:02 + đổi schema `j90 → j90j40` làm mất phiên giữa buổi. Prompt ghi schema `j90`; thực tế mock chạy `j90j40` ⇒ **job sau phải dùng `PGOPTIONS=-c search_path=j90j40,public`** nếu tiếp tục trên cùng mock này.
4. Chưa chụp ảnh cho: túi, ninja (nâng cấp), nhiệm vụ, hoạt động (mở từ icon), shop bí kíp — các màn này chỉ mở được khi đi qua bản đồ làng đang cuộn; hết thời gian.

## 5. Kết luận nhanh
- **Không có blocker**. Hai bug #116/#117 **không tái hiện** — Đấu trường chạy đúng: đổi danh sách thật, vào cảnh trận thật, kết quả/lịch sử/hạng nhất quán.
- **#119 phần xem lại PASS**: trận thoát giữa chừng vẫn có biên bản, camera phát đúng trận, cùng kết quả, không có toast lỗi.
- 3 lỗi mới (mục 2), nặng nhất là **Battle Pass hiện `undefined` ở cả 10 ô thưởng**.
