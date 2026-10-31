# T7a — Nền web admin GM + Tổng quan, Tài khoản, Tiền & Thể lực, Lịch sử

Nhánh: `task/T7a-admin` (tách từ `task/T5a-db`)   Commits: `2b73218` (migration 002), `2cebbc1` (service + API), `fbaa6ae` (giao diện), `d24b4b7` (test), + commit cuối (kênh notify, sửa UI theo ảnh, báo cáo này).

Chạy thử:

```bash
PGDATABASE=ninja_test node work/server/db/migrate.js      # áp dụng 002_admin.sql (DB test)
node work/admin/create_admin.js gm_ten owner              # tạo owner đầu tiên (hỏi mật khẩu, không echo)
node work/admin/server.js                                 # http://127.0.0.1:8890 (chỉ bind loopback)
PGDATABASE=ninja_test node work/admin/test/run.js         # 7 file test API/CLI/WS -> 142 PASS
PGDATABASE=ninja_test node work/admin/test/shots.js       # chụp ảnh 7 màn vào work/tools/reports/T7a/
```

## Đã làm

**Nền (service + DB)**
- `work/admin/server.js` — HTTP thuần, bind `127.0.0.1:8890` (`ADMIN_PORT`/`ADMIN_HOST` đổi được), router 17 route, file tĩnh whitelist (`/`, `/index.html`, `/app.js`, `/style.css`, `/favicon.svg`), header CSP + `X-Frame-Options: DENY`, JSON body ≤ 256 kB.
- `work/admin/lib/db.js` — dùng lại `work/server/db/config.js` (đọc `~/.config/ninja-game/db.env`, override `PG*`, **không in mật khẩu**) + `tx(fn)` chạy BEGIN/COMMIT/ROLLBACK. `work/admin` không có `node_modules` riêng: `pg` lấy từ `work/server/node_modules` (một nguồn cấu hình, một bản `pg`).
- `work/admin/lib/auth.js` — `admin_users`, mật khẩu `crypto.scrypt` + salt `"salt:hash"` (dùng chung `hashPassword/verifyPassword` với tài khoản game), so sánh `timingSafeEqual`, hash giả để không lộ "user không tồn tại", chặn 8 lần sai/5 phút theo IP. Session: token 32 byte ngẫu nhiên trong cookie `ninja_admin_session` (**HttpOnly, SameSite=Strict, Path=/, Max-Age=12h**), DB chỉ lưu **sha256** của token (`admin_sessions`). Vai trò `viewer` < `gm` < `owner` (`can()`), mọi route khai báo vai trò tối thiểu.
- `work/admin/create_admin.js` — CLI tạo owner: hỏi mật khẩu 2 lần, không echo, không nhận mật khẩu qua argv; hỗ trợ `ADMIN_PASSWORD`/`ADMIN_ROLE` cho script (test dùng đường này); từ chối mật khẩu < 4 ký tự, tên trùng, vai trò lạ; lỗi thiếu bảng → nhắc chạy migration.
- `work/server/db/migrations/002_admin.sql` — bảng mới `admin_sessions` (token_hash, admin_id, ip, user_agent, created/last_seen/expires) + index `admin_audit_log(created_at DESC)`, `admin_audit_log(target_type,target_id)`, `ledger(source, ts DESC)`. Không sửa `001_init.sql`.

**Trang + API**
- Tổng quan (`GET /api/overview`, `/api/bootstrap`): 3 thẻ số (đang online / tài khoản / server) + lưới 2×3 lối tắt như ảnh mẫu (4 mục gắn nhãn `T7b` chưa làm).
- Tài khoản (`GET /api/accounts`, `/api/accounts/:id`, `POST …/ban`, `…/unban`, `…/password`): tìm theo username / tên nhân vật / id + lọc theo server; chi tiết từng server (cấp, VIP, vàng, kim cương, thể lực, tưới/túi có **tên tiếng Việt lấy từ `ConfigData.json`**, tiến độ ải từ `characters.data.misc.fightProgress`, bước hướng dẫn, lần hoạt động cuối); ban/bỏ ban bắt buộc lý do + số ngày (1–36500); đặt lại mật khẩu (audit chỉ ghi `password_reset:true`, **không ghi mật khẩu**).
- Tiền & Thể lực (`GET /api/characters`, `/api/characters/:id`, `POST /api/characters/:id/adjust`): cộng/trừ vàng, kim cương, thể lực, VIP, cấp bằng delta; bắt buộc lý do; chặn âm/vượt mốc (cấp ≤ 270 và VIP ≤ 19 lấy từ bảng `level`/`vip_level` của config; thể lực ≤ 99999 vì config không có mốc); **một transaction**: `characters` + mỗi chỉ số đổi 1 dòng `ledger` (`cmd='admin_adjust'`, `source='admin'`, `admin_id`, `before/after`, `params.reason`) + 1 dòng `admin_audit_log` (`action='character_adjust'`, before/after chỉ gồm chỉ số đã đổi).
- Lịch sử (`GET /api/ledger`, `/api/audit`, `/api/errors`, `/api/facets`): lọc theo nhân vật/tài khoản/server, lệnh, loại, nguồn, khoảng thời gian; `admin_audit_log` lọc theo quản trị viên/hành động/đối tượng; `error_log` lọc theo lệnh/nội dung/nhân vật, xem được params + stack. Phân trang limit ≤ 200, trả `total`.
- Giao diện tĩnh `work/admin/public/` (HTML + CSS + JS thuần, không CDN, không build): nền xanh đen, thẻ bo góc, chữ trắng, mục menu đang chọn màu cam, nút chính xanh dương, toàn bộ tiếng Việt — theo `work/tools/reference/admin_ui_ref.png` (đã mở ảnh và so, xem mục Bằng chứng).

**Kênh nội bộ admin → game (T7 mục "báo cho game server")**
- Mỗi thao tác ghi gọi `pg_notify('ninja_admin', …)` **trong cùng transaction** (chỉ phát khi COMMIT).
- `work/server/admin_notify.js` (mới) LISTEN kênh đó: nhân vật **đang online** được cộng/trừ thì cập nhật `state.attr` trong RAM và đẩy `PlayerAttr` (HUD đổi ngay, không cần đăng nhập lại); tài khoản bị khoá thì gửi `Login {error.code:4}` rồi đóng kết nối. `work/server/index.js` chỉ thêm 6 dòng (`require`, `track` khi Login, `untrack` khi close, `start()` sau khi nối DB).

## Loại lỗi

Loại 1 (chính): **"Thao tác ghi của GM báo thành công nhưng không để lại dấu vết kiểm toán, hoặc không tới người chơi đang online, hoặc ghi dở dang."**
Tầng có thể gây ra: (a) không transaction → ghi một nửa; (b) quên `admin_audit_log`; (c) quên `ledger`/sai `before/after`; (d) không đẩy cho người chơi online → HUD đứng; (e) route quên kiểm đăng nhập/vai trò; (f) lưu mật khẩu rõ ở đâu đó.

| Thể hiện (mọi thao tác ghi) | Tầng đã kiểm | Kết quả | Bằng chứng |
|---|---|---|---|
| `POST /api/characters/:id/adjust` (vàng/đá/thể lực/VIP/cấp) | a,b,c,d,e,f | đúng | test `t7a_adjust` (25 PASS) + `t7a_notify` (12 PASS), output ở dưới |
| `POST /api/accounts/:id/ban` | a,b,d (ledger không áp dụng),e | đúng | `t7a_accounts` + `t7a_notify` (kick khi bị khoá) |
| `POST /api/accounts/:id/unban` | a,b,e | đúng | `t7a_accounts` (audit before/after), `t7a_history` |
| `POST /api/accounts/:id/password` | a,b,f (không ghi mật khẩu) | đúng | `t7a_accounts`: signin mật khẩu mới OK, mật khẩu cũ bị từ chối, audit không chứa mật khẩu |
| Mọi route (17 route, đọc trực tiếp từ `server.js`) | e | đúng | `t7a_pages`: mọi route cần đăng nhập trả 401 khi không cookie; mọi route `POST` trả 403 với `viewer` |

Loại 2: **"Màn hình quản trị hiển thị sai/không đọc được dù API trả đúng"** (đúng bài học T1c: server đúng chưa đủ). Ba thể hiện tìm thấy khi tự soi ảnh chụp, đã sửa:
- Cột "Lý do"/JSON trong bảng Nhật ký GM bị bóp còn 1 từ/dòng → thêm `td.reason{min-width:150px}`, `td.json{min-width:130px;max-width:250px}`, `nowrap` cho cột đối tượng (`public/style.css`, `public/app.js`).
- Ô lọc thời gian hiện placeholder tiếng Anh `mm/dd/yyyy, --:--` (lẫn ngôn ngữ) → chụp ảnh bằng Chrome locale `vi-VN` (người dùng máy Việt thấy `dd/mm/yyyy`); ảnh mới đã đúng.
- Tên nhân vật/vật phẩm mẫu lẫn hậu tố test và id lạ (`Vật phẩm #10001`) → dùng item id thật từ config (`10=Khung VIP`, `140=Thẻ Tháng`) và tên sạch trong ảnh.

Lỗi tự tìm thấy trong lúc test (đã sửa, ghi lại để Claude soi lại):
- `POST /api/accounts/:id/password` trả 500 `validatePassword is not a function` (import từ `server/db/accounts` không export hàm đó) → dùng `lib/auth.validatePassword` (`api/accounts.js:10`).
- `GET /api/accounts?server_id=…` dựng SQL dùng `$4` nhưng chỉ truyền 3 tham số → 500, màn Tài khoản trống khi lọc server → sửa WHERE: có server thì tài khoản phải có nhân vật ở server đó (`api/accounts.js:29-40`). Test `lọc server=2 vẫn thấy tài khoản` bắt được lỗi này.
- `create_admin.js` treo im lặng (exit 0, không tạo gì) khi mật khẩu được pipe vào (`printf 'a\na\n' | node …`): hai `readline` interface nối tiếp nhau, cái đầu nuốt cả hai dòng. → dùng MỘT interface + hàng đợi dòng (`create_admin.js:makePrompt`), đã test cả 3 đường: tạo thành công, hai lần nhập lệch, mật khẩu ngắn.
- `test/run.js` có thể ghi vào DB chính `ninja` nếu quên `PGDATABASE` → test tự đặt mặc định `ninja_test` và **từ chối chạy** khi `PGDATABASE=ninja` (`test/_util.js:startService`, đã thử: in "Từ chối chạy test trên DB chính").

## Bằng chứng

**Test API/WS** (`cd work/admin && PGDATABASE=ninja_test node test/run.js`):

```
PASS  t7a_auth           20 PASS / 0 FAIL
PASS  t7a_create_admin    9 PASS / 0 FAIL
PASS  t7a_pages          19 PASS / 0 FAIL
PASS  t7a_accounts       32 PASS / 0 FAIL
PASS  t7a_adjust         25 PASS / 0 FAIL
PASS  t7a_history        25 PASS / 0 FAIL
PASS  t7a_notify         12 PASS / 0 FAIL
-----------------------------------------
TỔNG: 142 PASS / 0 FAIL      (exit 0)
```

`t7a_create_admin` (CLI, chạy thật bằng `execFile`):

```
PASS  CLI tạo owner -> exit 0
PASS  CLI in ra tên + vai trò, KHÔNG in mật khẩu
PASS  DB có tài khoản quản trị với vai trò owner
PASS  mật khẩu lưu dạng 'salt:hash' scrypt (không rõ)
PASS  đăng nhập console bằng tài khoản CLI tạo -> 200
PASS  CLI trùng tên -> exit 1 + báo đã tồn tại
PASS  CLI mật khẩu quá ngắn -> exit 1
```

`t7a_notify` (mock game riêng ở `MOCK_PORT=8895`, DB `ninja_test`, **không đụng 8899/8901/8080**):

```
PASS  admin cộng 1.000 vàng -> 200 — status=200
PASS  người chơi online nhận PlayerAttr với vàng mới (HUD đổi ngay) — 1000000 -> 1001000
PASS  DB và RAM khớp nhau sau khi admin cộng — db=1001000 ram=1001000
PASS  admin trừ thể lực -> PlayerAttr mang thể lực mới — 60 -> 55
PASS  admin đổi cấp -> PlayerAttr mang cấp mới — team_lv=3
PASS  tài khoản bị khoá: game báo lỗi code 4 cho người chơi — Tài khoản đã bị khóa
PASS  tài khoản bị khoá: kết nối bị đóng
```

**Transaction + ledger + audit (chạy thật, rồi xoá dữ liệu mẫu)** — `POST /api/characters/17/adjust {gold:1000, stone:-500, sp:-10, vip:1, level:2, reason:"Đền bù lỗi mất vật phẩm ngày 12/11"}`:

```
characters: {"gold":"1001000","stone":"9500","sp":50,"level":3,"vip_lv":9}
ledger:
  {"kind":"gold","delta":"1000","before":"1000000","after":"1001000","source":"admin","cmd":"admin_adjust",...}
  {"kind":"stone","delta":"-500","before":"10000","after":"9500","source":"admin","cmd":"admin_adjust",...}
  {"kind":"sp","delta":"-10","before":"60","after":"50","source":"admin","cmd":"admin_adjust",...}
  {"kind":"vip","delta":"1","before":"8","after":"9","source":"admin","cmd":"admin_adjust",...}
  {"kind":"level","delta":"2","before":"1","after":"3","source":"admin","cmd":"admin_adjust",...}
audit: {"action":"character_adjust","target_type":"character","target_id":"17","before":{...},"after":{...},"reason":"Đền bù lỗi mất vật phẩm ngày 12/11","ip":"127.0.0.1"}
thiếu lý do -> {"ok":false,"error":"Bắt buộc nhập lý do (ít nhất 3 ký tự)"}  (DB không đổi)
```

**Hồi quy server** (bắt buộc sau khi sửa `work/server`): `cd work/tools && MOCK_PORT=8895 PGDATABASE=ninja_test bash regress.sh`:

```
PASS   migrate            schema up to date on ninja_test
PASS   delta_audit        101/101 case PASS, 267 handler phủ đủ
PASS   isolation_audit    5044 lệnh trên A, 672 probe: B/S1, C/S2, D độc lập
PASS   robustness         0 handler throws
PASS: 23   FAIL: 0        KẾT QUẢ: PASS
```

**Ảnh** (`PGDATABASE=ninja_test node work/admin/test/shots.js`) — 1440×900, so với ảnh mẫu 1024×513:

| Ảnh | Màn | So ảnh mẫu `admin_ui_ref.png` |
|---|---|---|
| `work/tools/reports/T7a/01_dang-nhap.png` | Đăng nhập | thẻ tối giữa nền, cùng bảng màu |
| `…/02_tong-quan.png` | Tổng quan | đúng: thanh trên (tên + phụ đề + chọn server + ngôn ngữ + Đăng xuất), menu trái 5 nhóm có nhãn nhóm IN HOA, mục đang chọn cam, 3 thẻ số (số cam lớn), khối "Thao tác thường dùng" lưới 3×2 |
| `…/03_tai-khoan.png` | Tài khoản | bảng tìm + chi tiết 2 server (S1/S2) với tướng/túi/tiến độ ải; ảnh chụp lúc tài khoản **đang bị khoá** (nhãn đỏ, "đến 03/11/2026 17:44 — Gian lận nạp thẻ", nút đổi thành "Mở khoá tài khoản") |
| `…/04_tien-va-the-luc.png` | Tiền & Thể lực | chọn nhân vật + form 5 chỉ số + lý do + nút chính xanh |
| `…/05_lich-su-ledger.png` | Lịch sử → ledger | bảng có Δ/before/after/nguồn admin, lọc theo loại/lệnh/nguồn/thời gian |
| `…/06_lich-su-nhat-ky-gm.png` | Lịch sử → Nhật ký GM | 4 loại hành động thật (character_adjust, account_ban, account_unban, account_reset_password) với before/after, lý do, IP, quản trị viên; dòng đặt lại mật khẩu chỉ có `{"password_reset":true}`, không có mật khẩu |
| `…/07_lich-su-loi.png` | Lịch sử → Lỗi | lệnh, nhân vật, thông điệp, params + stack |

Khác ảnh mẫu có chủ ý: (1) ô chọn server ghi "Tất cả server" và mặc định không lọc (ảnh mẫu ghi "Server 1") — lọc mặc định sẽ giấu tài khoản không có nhân vật ở server đó; (2) thêm tên quản trị viên nhỏ cạnh nút Đăng xuất; (3) 4 mục menu của T7b hiện mờ + nhãn `T7b` thay vì ẩn. Ảnh mẫu có lớp nền art game mờ phía trên, bản này dùng gradient tối (không có asset art).

## Chưa làm / nghi ngờ

- **Chưa làm các trang T7b** (Hộp thư & Vật phẩm, Giftcode, Thông báo, Đóng/mở server, Chu kỳ, Nạp, Quà Battle Pass, Thiết lập GM): menu có nhưng gắn nhãn `T7b`; bấm vào hiện thông báo "thuộc T7b". Kênh `pg_notify` đã sẵn cho thư mới (chỉ cần thêm nhánh `type`).
- **"Đang online" là số xấp xỉ từ DB** (`characters.last_seen_at` trong 5 phút), không phải số phiên WS thật, vì tiến trình game chưa công bố session. Muốn chính xác: game server ghi/session đếm theo `LISTEN/NOTIFY` hoặc một bảng `online_sessions` (đề xuất cho T5b/T7b).
- **Ledger**: bảng `ledger` đã có sẵn trong `001_init.sql` (T5a) nên nhánh này **không tạo migration ledger riêng**; tôi dùng đúng cột của bản T5a với `cmd='admin_adjust'`, kind `gold|stone|sp|vip|level`, `source='admin'`, `admin_id`, `params.reason`. Nếu nhánh T5b đổi cấu trúc ledger (thêm cột `item`/`ref`...) thì chỉ cần map lại 5 kind này.
- **Đánh số migration trùng**: khi test, `ninja_test` đã có thêm `002_character_name_not_unique.sql` do nhánh khác tạo — tức nhánh khác cũng dùng số 002. File của tôi là `002_admin.sql`, khác tên nên `schema_migrations` không đụng nhau, nhưng Claude nên đánh số lại khi merge (ví dụ 003) để thứ tự đọc không lẫn.
- **`work/server/admin_notify.js` + 6 dòng trong `work/server/index.js`**: đây là chỗ dễ xung đột với T5b (T5b cũng sửa `index.js`). Logic: DB là nguồn đúng (admin đã ghi), module chỉ đồng bộ RAM của kết nối đang mở; khi T5b thêm lưu state sau mỗi lệnh thì không cần đổi gì thêm ở đây.
- **Chống CSRF**: dựa vào `SameSite=Strict` + API chỉ nhận JSON + bind loopback, chưa có token CSRF riêng. Khi mở TLS/ra ngoài (T8b) nên thêm.
- **Chặn brute-force đăng nhập admin** (8 lần sai/5 phút theo IP) có code nhưng **không có test tự động**, vì test sẽ khoá IP 5 phút và làm đỏ các lần chạy sau.
- **Chưa kiểm HUD trong game thật**: cần Chrome + client game (8080/8899 của job khác) nên tôi kiểm ở tầng WS (`PlayerAttr` mang vàng/thể lực/cấp mới). Bước "cộng vàng → HUD đổi" bằng ảnh `/shot` nên làm khi T5b xong.
- **Ghi chú vận hành**: trong lúc làm, tôi lỡ dùng `pgrep -f "node server.js"` để dọn tiến trình — lệnh này khớp cả shell đang chạy và có thể khớp tiến trình của job khác; đã đổi sang khớp đúng `/proc/PID/cmdline`. Cổng 8080/8899 của job khác vẫn nghe bình thường sau khi kiểm lại; các cổng tôi dùng (8890/8893/8894/8895) đã tắt và dữ liệu test đã xoá (`admin_users` trong `ninja_test` = 0).
