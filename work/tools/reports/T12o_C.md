# J40C — CLICK KIỂM phần C của bản gộp `integ/1.0.3` (trước phát hành 1.0.3)

Người thực hiện: agent DeepSeek (vision). Nhánh `integ-click-C`, commit đầu `ee438f2d`.
**KHÔNG sửa code game** (0 dòng trong `work/server`, `work/client`, `work/admin` bị sửa). Chỉ thêm
script dựng fixture + ảnh + báo cáo trong `work/tools/reports/T12o/`.

## 1. Môi trường (riêng, không đụng bản người dùng)

| Thành phần | Giá trị |
|---|---|
| Postgres | `PGDATABASE=ninja_test`, `PGOPTIONS="-c search_path=j86,public"`, schema `j86` (tạo mới + `work/server/db/migrate.js` → 11 migration, 19 bảng nằm trong `j86`) |
| Mock backend | `MOCK_PORT=25701`, cwd `work/server`, `MOCK_RESET=0`, `MOCK_TEST=1`; log `work/tools/reports/dsh/J40C_mock.log` |
| Client tĩnh | `node work/tools/static_client.js 8086 25701` → http://127.0.0.1:8086 |
| Chrome chơi game | `work/tools/player.js` cổng điều khiển **9349** (viewport 1136×661) |
| Chrome admin | `work/tools/player.js` cổng **9350** → http://127.0.0.1:25790 |
| Admin console | `ADMIN_PORT=25790`, owner `j40c_owner` (`create_admin.js`), đăng nhập **bằng Chrome** |

Không dùng 8899/8080/8095/8995/8890/8891, không nối DB `ninja`, không ssh VPS.

## 2. Tăng tốc: dựng tài khoản bằng SCRIPT (không click)

`work/tools/reports/T12o/bootstrap.js` — `/auth?api=signup` → WS `Login` → `PlayerInfo` (để socket
nhận push, như client thật) → `CreateRole` → GM console `work/admin/api/adjust.js` (cấp 30, vàng
500.000, KC 5.000; chờ đúng `PlayerAttr` mang số mới) → `SetLastGuide 12` (hướng dẫn xong) → đóng
socket. Sau đó Chrome đăng nhập **thẳng vào làng** (ảnh `C_03_village.png`: vàng 1.500.000, KC
15.000, cấp 31, VIP 8 — khớp số GM cấp).

Tài khoản: `A=j40c_a_831924` (kịch bản 5), `B=j40c_b_831924` (dự phòng), `C=j40c_c_831924` (kịch
bản 7), `E=j40c_e_9001` (người đặt lại tên, đăng ký bằng form "Đăng ký" trong game).

## 3. Kết quả

| # | Kịch bản | Kết quả | Ảnh |
|---|---|---|---|
| 5a | Tài khoản **chưa nạp** bấm "Nhận quà" ở panel "Nạp lần đầu X2 Kim Cương" | **PASS** | `C_10_first_recharge_before.png`, `C_11_first_recharge_no_pay.png` |
| 5b | Nạp 1 gói qua admin "Nạp & các gói" ⇒ nhận quà **đúng 1 lần** | **FAIL** (đường thường gặp) / PASS ở đường "online thật" | `C_12_admin_grant_package.png`, `C_16_gift_refused_after_relogin.png`, `C_15_mail_after_relogin.png`, `C_17_gift_claimed_ok.png` |
| 6 | #122 ô chọn vật phẩm gõ `keo`/`bup be`/`chia`; thêm Kẹo ⇒ túi trong game có Kẹo | **PASS** | `C_21_picker_keo.png`, `C_22_picker_bupbe.png`, `C_23_picker_chia.png`, `C_24_admin_grant_keo.png`, `C_26_bag_keo_popup.png` |
| 7 | Xoá mềm tài khoản **đang online** → ngắt; login bị từ chối câu chung; tên được người khác đặt lại; khôi phục → vào lại; trang admin hiện ngày tự xoá vĩnh viễn | **PASS** (5/5 mục) | `C_30_C_online.png`, `C_31_admin_deleted.png`, `C_33_game_after_delete2.png`, `C_35_login_refused.png`, `C_36_admin_restored.png`, `C_37_login_after_restore.png` |

## 4. Kịch bản 5 — #118 (quà nạp đầu) — FAIL ở đường hay gặp

### 5a. Chưa nạp bấm nhận quà — PASS
1. Vào làng (A), bấm icon hộp quà ở hàng icon trên (ô thứ 5, ~(559,118)) → mở panel "Nạp lần đầu
   X2 Kim Cương" (`C_10`): quà ×50 hồn Senju Hashirama, ×5.000.000 vàng, ×500 thể lực, ×5.000 KC.
2. Bấm "Nhận quà" → toast **"Bạn cần nạp lần đầu để nhận quà nạp đầu"** (`C_11`).
3. Túi/tiền **không đổi**: HUD vẫn vàng 1.500.000 / KC 15.000; server `characters` id 4 vẫn
   `gold=1500000`, `stone=15000`, `misc` **không có** `recharge` (`evidence_db.txt`). → Đúng yêu cầu.

### 5b. Nạp 1 gói qua admin ⇒ nhận đúng 1 lần — FAIL (khi phiên chơi đã chạy > 5 phút)
Cách tái hiện (đúng như đã làm, phiên chơi bắt đầu 21:56):
1. Admin → "Nạp & các gói" → gói `3002 · 12.500 Kim cương` → "Cấp tay" → tìm `J40CA924` → "Chọn" →
   lý do → "Cấp gói". Toast: *"Đã cấp 12500 kim cương cho J40CA924"* (`C_12`); DB: `recharge_orders`
   id 1 `paid` (`evidence_db.txt`).
2. Trong game bấm "Nhận quà" ngay sau khi nạp → **vẫn báo "Bạn cần nạp lần đầu để nhận quà nạp
   đầu"** (panel `C_13` trước khi bấm; câu toast lấy từ `/log`).
3. Thư GM kèm 12.500 KC **không xuất hiện** trong hòm thư (chỉ có thư tân thủ). Tải lại trang thì
   thư mới hiện (`C_15`), nhận được 12.500 KC (HUD 15.000 → 27.500) — tức mail mới chỉ tới lúc Login.
4. Sau khi tải lại trang (Login) bấm "Nhận quà" **vẫn bị từ chối** (`C_16`), và trong DB
   `characters.data.misc.recharge` đã **mất sạch** (mất bộ đếm) dù lúc cấp gói đã ghi `{"count": 1}`.

Nguyên nhân (đọc code, không sửa):
- `work/admin/lib/online.js:11` `ONLINE_WINDOW_MIN = 5` và `isOnline()` (`:22`) coi "đang online" =
  `characters.online_at` trong vòng 5 phút. Nhưng `online_at` chỉ được ghi **một lần lúc Login**
  (`work/server/index.js:320` xoá khi đóng socket; `work/server/admin_notify.js:443` đặt lúc Login) —
  không có nhịp làm mới trong lúc chơi. `last_seen_at` thì vẫn được cập nhật (22:09 trong khi
  `online_at` = 21:56), nên màn hình admin ngay sau đó hiện nhân vật **"Offline"** dù người chơi
  đang ở trong làng (thấy rõ ở thẻ nhân vật `C_24`: "S1 Làng Lá · J40CA924 **Offline**").
- Vì tưởng offline, `work/admin/api/recharge.js:151` đi nhánh **ghi thẳng** `characters.data`
  (`misc.recharge.count`) và **không** gửi `pg_notify` (`mail_new` + delta `recharge` chỉ gửi khi
  `online`) → phiên đang chơi không thấy gì; lần ghi state kế tiếp của game (Login/persist) ghi đè
  mất bộ đếm ⇒ "đã nạp mà quà nạp đầu vẫn từ chối".

Đối chứng (chứng minh luật đúng, chỉ cửa sổ 5 phút sai): cùng tài khoản, sau khi Login lại (23 giây
trước đó) cấp gói `3001` → console báo `online:true, mode:queued`, mock áp delta (`[admin-notify] áp 1
delta của admin cho nhân vật 4 (audit 9)`) → bấm "Nhận quà" **thành công** (`C_17`): vàng
1.500.007 → 6.500.007, KC 32.500, thể lực +500, túi +50 hồn Senju Hashirama; ledger ghi
`gold +5000000`, `stone +5000`, `sp +500`, `item 20540 +50` (`evidence_db.txt`). Bấm "Nhận quà" lần
2 → toast **"Bạn đã nhận quà nạp đầu này rồi"**, vàng/KC **không đổi** (6.500.007 / 32.500) ⇒ đúng
"chỉ 1 lần".

Lỗi phụ cùng gốc (minor): sau khi đã nhận, mở lại panel quà vẫn thấy khung "Nạp lần đầu" + nút "Nhận
quà" còn bấm được, vì `work/server/handlers/zz_events.js:117` chỉ trả `FIRST_RECHARGE` cho hồ sơ
`S.ADMIN`; client đọc lại cờ này khi nhận `dailyCount` (`work/client/src/utils/DropMenu.js:459-462`)
nên `gamePlayer.had_recharge_gift` quay về 0 (server vẫn chặn nhận lần 2 — nên chỉ sai hiển thị).

## 5. Kịch bản 6 — #122 (ô chọn vật phẩm) — PASS

Đường dùng: **Tài khoản → j40c_a_831924 → "Thêm / bớt đồ & ninja"** → ô "Tìm theo tên hoặc id (gõ
không dấu cũng được: keo, bụp be, chia)".
- Gõ `keo` → **"Kẹo #10210 · Đồ bán lấy tiền"**, "đã hiển thị 1 dòng" (`C_21`).
- Gõ `bup be` → **"Bụp bê #10220 · Đồ bán lấy tiền"**, 1 dòng (`C_22`).
- Gõ `chia` → **3 dòng**: Chìa sắt #10410, Chìa bạc #10420, Chìa khóa vàng #10430 (`C_23`).
  (Đối chiếu config: `jq '.item|to_entries[]|select(.value.name|test("Kẹo|Búp bê|Chìa"))'` →
  Kẹo/Búp bê/Chìa sắt/Chìa bạc/Chìa khóa vàng.)
- Bấm dòng "Kẹo" → "Đã chọn: Kẹo #10210" → lý do → "Áp dụng" → toast *"Đã thêm Kẹo ×1 cho J40CA924
  …"* (`C_24`); `admin_pending_changes` id 19 `item 10210 +1` → `applied`.
- Trong game mở **Túi** → ô đầu hàng 2 là viên kẹo; bấm vào → popup **"Kẹo — Có 1 cái — Đạo cụ ngày
  lễ"** (`C_26`). ⇒ Vật phẩm vào túi thật.

Lỗi phụ (minor, cùng gốc 5-phút): console báo "người chơi đang **offline** — sẽ nhận khi đăng nhập lần
tới" trong khi thực tế mock áp ngay và túi đổi ngay trong phiên đang chơi (thông điệp sai, hành vi
đúng).

## 6. Kịch bản 7 — admin xoá tài khoản — PASS (5/5)

1. **Xoá mềm khi đang online ⇒ game ngắt.** C đang ở làng (`C_30`). Admin → Tài khoản → tìm
   `j40c_c_831924` → "Xoá tài khoản" → lý do + gõ lại tên → "Xoá". Toast *"Đã xoá tài khoản
   j40c_c_831924 (khôi phục được trong 30 ngày)"* (`C_31`); mock log
   *"`[admin-notify] ngắt 1 kết nối của tài khoản bị xoá 6`"*; trong game hiện hộp thoại **"Mạng bất
   thường, xin hãy kiểm tra rồi thử lại"** (`C_33`) — phiên bị đóng.
2. **Đăng nhập lại bị từ chối bằng câu chung, không lộ lý do.** Tải lại trang, đăng nhập C → toast
   **"Tài khoản đã bị xoá. Liên hệ hỗ trợ nếu cần khôi phục."** (`C_35`) — đúng câu chung, không có
   `delete_reason` ("J40C kiem thu xoa mem tai khoan dang online") ở đâu trong câu lỗi.
3. **Tên nhân vật được người khác đặt lại.** DB sau xoá: `characters` id 6 `name=''` (tên được trả);
   trang admin hiện "S1 · · Lv31" (mất tên) và cột "tự xoá 01/12/2026" (`C_31`). Tài khoản mới
   `j40c_e_9001` (đăng ký bằng form "Đăng ký" trong game) đặt tên **`J40CC924`** thành công qua lệnh
   `CreateRole` của chính game (`name_free.js` → `team_name hiện tại: J40CC924`; `characters` id 8 =
   `J40CC924`). Admin cũng xác nhận khi khôi phục: *"tên cũ đã bị người khác dùng, người chơi phải
   đặt tên mới"* (`C_36`).
4. **Khôi phục ⇒ đăng nhập lại được.** Admin → "Khôi phục tài khoản" → lý do → "Khôi phục" → toast
   "Đã khôi phục tài khoản j40c_c_831924 — …" (`C_36`). Đăng nhập lại bằng Chrome → **vào làng**
   (`C_37`), tên hiển thị "Đội vô danh" (tên cũ đã bị E dùng — đúng như thông báo).
5. **Trang admin hiện ngày tự xoá vĩnh viễn.** Danh sách: badge "Đã xoá" + "tự xoá 01/12/2026";
   chi tiết: *"Đã xoá · Khôi phục được đến 01/12/2026 22:31 · **Sẽ tự xoá vĩnh viễn ngày
   01/12/2026** · Lý do: …"* (`C_31`). Nút "Xoá vĩnh viễn" (owner) chỉ hiện với tài khoản đã xoá mềm.

Lỗi phụ (minor, giao diện): sau khi bị ngắt vì xoá, client chỉ hiện "Mạng bất thường…" và nút "Thử
lại"; bấm "Thử lại" không đưa về màn đăng nhập (hộp thoại đứng yên, `C_34`), người chơi phải tự tải
lại trang mới thấy câu "Tài khoản đã bị xoá…".

## 7. Loại lỗi (theo LESSONS mục "NGUYÊN TẮC SỐ 1")

Loại: **"Thay đổi của GM không tới người chơi đang chơi, dù màn hình admin nói đã làm xong"**.
Các tầng đã kiểm:

| Thể hiện | Tầng | Kết quả | Bằng chứng |
|---|---|---|---|
| Cấp tiền/cấp/VIP khi phiên > 5 phút | `isOnline` → ghi DB thẳng | Sai (nhưng mock vẫn áp delta vì vẫn còn state RAM) | `C_24` "Offline" trong khi đang chơi; `characters.online_at` 21:56 vs `now` 22:09 |
| Cấp **bộ đếm nạp** khi phiên > 5 phút | `recharge.js:151` nhánh offline, không notify | **Sai, mất dữ liệu**: bộ đếm bị phiên ghi đè | `C_16` từ chối dù đơn `paid`; DB `misc.recharge` rỗng sau Login |
| Gửi **thư GM** khi phiên > 5 phút | `mail.js` chỉ notify khi `online` | Sai: thư chỉ hiện sau khi Login lại | `C_15` (2 thư sau khi tải lại) so với lúc đang chơi (1 thư) |
| Cấp tiền/cấp/VIP khi phiên ≤ 5 phút | như trên, nhánh online | Đúng | `C_17` `PlayerAttr` + ledger `source='admin'` |
| Xoá mềm tài khoản đang online | `account_delete` + ngắt socket | Đúng (phiên ≤ 5 phút) | `C_33`, mock log "ngắt 1 kết nối" |

Đề xuất (KHÔNG sửa trong job này): cho `online_at` được làm mới theo nhịp (hoặc dùng
`last_seen_at`/kênh `pg_notify` "đang có socket" làm nguồn), để `isOnline()` không coi người đang
chơi là offline sau 5 phút. Cùng một nguồn đó cũng sửa luôn thông điệp "đang offline — sẽ nhận khi
đăng nhập lần tới" ở kịch bản 6.

## 8. Chưa làm / hạn chế

- **Không sửa gì** trong code game (đúng yêu cầu); các lỗi trên chỉ ghi lại + cách tái hiện + ảnh.
- Ảnh "panel quà vẫn hiện nút Nhận quà sau khi đã nhận" **không chụp được** (đã đóng panel trước khi
  lưu); chỉ có câu toast lần 2 "Bạn đã nhận quà nạp đầu này rồi" + số liệu không đổi ghi ở mục 5b.
- "Tên nhân vật được người khác đặt lại" kiểm bằng lệnh `CreateRole` của game qua WS
  (`work/tools/reports/T12o/name_free.js`) chứ không bấm trong màn đặt tên: màn `CreateRoleView` chỉ
  mở từ mục "đổi tên" trong bảng nhân vật/chat, và tài khoản mới trong Chrome bị hướng dẫn tân thủ
  giữ màn hình. Bằng chứng phía UI: trang admin hiện tên nhân vật của tài khoản bị xoá là rỗng và
  toast khôi phục báo "tên cũ đã bị người khác dùng".
- Ô `<select>` của trình duyệt không nhận sự kiện chuột tổng hợp qua CDP (menu native), nên các lần
  đổi "Loại phần thưởng" trong trang Hộp thư phải dùng phím ↓/↑ thật; các ô **tìm chữ** (`keo`, `bup
  be`, `chia`) thì gõ thật như người dùng.
- File sinh ra khi chạy: `work/tools/reports/dsh/J40C_{mock,static,admin,player,adminchrome}.log`,
  `work/tools/reports/T12o/{bootstrap.js,name_free.js,accounts.json,evidence_db.txt,tmp_*.png}`.
