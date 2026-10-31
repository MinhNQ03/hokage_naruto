# T7a — Nền web admin GM + Tổng quan, Tài khoản, Tiền & Thể lực, Lịch sử

Nhánh: `task/T7a-admin` (đã kéo `main/master` = T5a+T5b+T3q2/T3q6 vào).
Commits: `2b73218`, `2cebbc1`, `fbaa6ae`, `d24b4b7`, `4d07a3f`, `0aec0fb`, `f5ca103` (vòng 1: nền, giao diện, test, ảnh),
`0cbe05f`, `26e2d6d`, `8a83d02`, `61b624f`, `e5c93a3` (vòng 1 sửa review: hợp đồng delta, ảnh so ảnh mẫu, log trong repo),
`6eabd7a` (merge master), **`e4eef55`** (phía game LISTEN + `persist.editOther` + `PlayerAttr` + khoá → ngắt socket + `online_at`),
**`29f6e26`** (migration đổi số 003/004 + kind ledger theo T5b), **`226c5da`** (kiểm migration + test online thật),
**`199b2a0`** (ảnh + log bằng chứng), + commit báo cáo này. Không push/merge vào master.

Chạy thử:

```bash
node work/server/db/migrate.js                            # 001..004 (003_admin + 004_admin_pending của T7a)
node work/admin/create_admin.js gm_ten owner              # tạo owner đầu tiên (hỏi mật khẩu, không echo)
node work/admin/server.js                                 # http://127.0.0.1:8890 (chỉ bind loopback)
PGDATABASE=ninja_test node work/admin/test/run.js         # 7 file test API/CLI -> 160 PASS
PGDATABASE=ninja_test node work/admin/test/migrate_check.js   # migration: schema sạch + đã có 001+002 -> 9 PASS
PGDATABASE=ninja_test node work/tools/tests/t7a_online.js     # admin ↔ người chơi online thật -> 17 PASS
PGDATABASE=ninja_test node work/admin/test/shots.js       # ảnh 7 màn -> work/tools/reports/T7a/
node work/admin/test/compare.js                           # ảnh ghép cạnh ảnh mẫu (so-sanh_*.png)
PGDATABASE=ninja_test node work/admin/test/evidence.js    # in bằng chứng DB (direct/queued/blocked)
MOCK_PORT=8895 PGDATABASE=ninja_test bash work/tools/regress.sh   # 31/31 PASS (có t7a_online)
```

Mọi script/ảnh/log bằng chứng nằm trong repo (`work/admin/test/*.js`, `work/tools/tests/t7a_online.js`,
`work/tools/reports/T7a/`); `/tmp` chỉ dùng cho hồ sơ Chrome tạm (`--user-data-dir`).

## Đã làm

**Nền (service + DB)**
- `work/admin/server.js` — HTTP thuần, bind `127.0.0.1:8890` (`ADMIN_PORT`/`ADMIN_HOST` đổi được), 18 route,
  file tĩnh whitelist, header CSP + `X-Frame-Options: DENY`, JSON body ≤ 256 kB.
- `work/admin/lib/db.js` — dùng lại `work/server/db/config.js` (đọc `~/.config/ninja-game/db.env`, override
  `PG*`, **không in mật khẩu**) + `tx(fn)` (BEGIN/COMMIT/ROLLBACK). Không có `node_modules` riêng: `pg` lấy từ
  `work/server/node_modules` để chỉ có một nguồn cấu hình.
- `work/admin/lib/auth.js` — `admin_users`, mật khẩu `crypto.scrypt` + salt (`"salt:hash"`, dùng chung hàm với
  tài khoản game), `timingSafeEqual`, hash giả để không lộ "user không tồn tại", chặn 8 lần sai/5 phút theo IP.
  Session: token 32 byte trong cookie `ninja_admin_session` (**HttpOnly, SameSite=Strict, Path=/, 12h**), DB chỉ
  lưu **sha256** token (`admin_sessions`). Vai trò `viewer` < `gm` < `owner`.
- `work/admin/create_admin.js` — CLI tạo owner: hỏi mật khẩu 2 lần (một `readline` + hàng đợi dòng nên pipe
  nhiều dòng vẫn đúng), không echo, không nhận mật khẩu qua argv; từ chối mật khẩu < 4 ký tự / tên trùng /
  vai trò lạ. Hỗ trợ `ADMIN_PASSWORD`/`ADMIN_ROLE` cho script.
- Migration: `003_admin.sql` (bảng `admin_sessions` + index) và `004_admin_pending.sql` (cột
  `characters.online_at`, bảng hàng đợi `admin_pending_changes`) — đánh số tiếp sau `002` của master
  (vòng 1 đặt là 002/003 nên bị trùng số với `002_character_name_not_unique.sql`; đã đổi tên, không sửa
  nội dung migration cũ). Không tạo bảng ledger thứ hai: dùng bảng `ledger` của T5b với kind = tên attr
  (`gold/stone/sp/vip_lv/team_lv/...`) để một trang Lịch sử đọc được cả dòng của người chơi lẫn của GM.

**Trang + API**
- Tổng quan (`/api/overview`, `/api/bootstrap`): 3 thẻ số + lưới 2×3 lối tắt như ảnh mẫu.
- Tài khoản (`/api/accounts…`): tìm theo username / tên nhân vật / id + lọc server; chi tiết từng server (cấp,
  VIP, tiền, thể lực, tướng/túi **tên tiếng Việt lấy từ `ConfigData.json`**, tiến độ ải, bước hướng dẫn, lần
  hoạt động cuối, IP); ban/bỏ ban bắt buộc lý do + số ngày (1–36500); đặt lại mật khẩu (audit chỉ ghi
  `password_reset:true`).
- Tiền & Thể lực (`/api/characters…`): cộng/trừ vàng, kim cương, thể lực, VIP, cấp bằng delta; bắt buộc lý do;
  chặn âm/vượt mốc; một transaction cho audit + ledger/hàng đợi; `/api/pending` xem thay đổi đang chờ.
- Lịch sử (`/api/ledger`, `/api/audit`, `/api/errors`, `/api/facets`): đủ bộ lọc + phân trang (limit ≤ 200).
- Giao diện tĩnh `work/admin/public/` (HTML + CSS + JS thuần, không CDN/build), tiếng Việt, theo
  `work/tools/reference/admin_ui_ref.png` (đã mở ảnh, xem mục "So ảnh mẫu").
- Trang Tiền & Thể lực hiển thị rõ **trạng thái online của nhân vật**: offline → "ghi trực tiếp", online →
  "thay đổi sẽ xếp hàng", kèm bảng "Thay đổi xếp hàng cho nhân vật đang online" (`/api/pending`).

**Phía game (`work/server`, làm ở vòng 2 vì review đã cho phép sau khi T5b vào master)**
- `work/server/admin_notify.js` (mới): LISTEN `ninja_admin`; nhân vật **đang online** → `persist.editOther`
  áp delta vào state RAM (T5b ghi DB + ledger `source='admin'`, `admin_id`, `params.audit_id`), đẩy
  `PlayerAttr` phẳng cho **mọi socket** của nhân vật, đánh dấu `admin_pending_changes` = `applied`
  (hoặc `rejected` khi delta không hợp lệ); tài khoản bị khoá → gửi `Login{error.code:4}` rồi đóng socket;
  giữ `characters.online_at` (set lúc Login, NULL khi socket cuối đóng); **xử lý hàng đợi còn sót lúc Login**.
- `work/server/db/persist.js`: `editOther/markDirty/after/write` nhận thêm `opts {source, adminId}` (mặc
  định `source='player'`) để ledger do game ghi vẫn đúng nguồn GM.
- `work/server/index.js`: thêm 11 dòng (require, `adminNotify.onLogin` sau Login, `untrack` + `onLastSocketGone`
  khi đóng socket, `adminNotify.start()` sau khi nối Postgres).

## Hợp đồng với game server

**Vấn đề phải tránh (review vòng 1, điểm 1):** T5b giữ state nhân vật trong RAM và ghi DB sau **mỗi** lệnh
của người chơi. Nếu admin `UPDATE characters` khi nhân vật còn phiên chơi thì lệnh kế tiếp của người chơi ghi
đè mất thay đổi của admin. Vì vậy admin chỉ ghi DB khi chắc chắn không có phiên nào, còn lại phát **delta**
để game tự áp. Vòng 2 đã làm luôn phía game (`work/server/admin_notify.js`), nên hợp đồng giờ chạy thật.

**Ai ghi gì**

| Tình huống | web admin (`work/admin`) | game server (`work/server`) |
|---|---|---|
| nhân vật **offline** (`characters.online_at` NULL) | `characters` (UPDATE) + `ledger` (1 dòng/1 chỉ số, `source='admin'`, `admin_id`, `params.audit_id`, `params.mode='direct'`) + `admin_audit_log`, 1 transaction | không cần làm gì (delta `mode=direct` được bỏ qua) |
| nhân vật **đang online** | `admin_pending_changes` (1 dòng/1 chỉ số: `kind, ref_id, delta, reason, audit_id, admin_id`, `status='pending'`) + `admin_audit_log`; **không** UPDATE `characters`, **không** ghi `ledger` | LISTEN → `persist.editOther` áp delta vào state RAM → T5b ghi `characters` + `ledger` (`source='admin'`, `admin_id`, `params.audit_id`, `params.mode`) → `admin_pending_changes.status='applied'`/`'rejected'` → đẩy `PlayerAttr` |
| hàng đợi còn sót (admin tưởng online — ví dụ game bị kill ngang) | im lặng, chờ | lúc **Login**: `applyPending()` áp các dòng `pending` của nhân vật rồi đánh dấu `applied` |
| tài khoản bị khoá | `accounts.banned_until/ban_reason` + `admin_audit_log` | `account_ban` → gửi `Login{code:4,"Tài khoản đã bị khóa"}` + đóng mọi socket của tài khoản đó |

**Payload NOTIFY** (kênh `ninja_admin`, phát trong cùng transaction nên chỉ tới khi COMMIT) — bản thật in ở
`work/tools/reports/T7a/evidence_db.txt`:

```json
{"type":"character_delta","character_id":18,"account_id":13,"server_id":2,"mode":"queued",
 "audit_id":122,"admin_id":126,"reason":"Quà bù sự kiện cho nhân vật đang chơi",
 "changes":[{"kind":"stone","ref_id":null,"delta":500,"pending_id":5},
            {"kind":"sp","ref_id":null,"delta":-10,"pending_id":6}]}
```

- `kind` ∈ `gold|stone|sp|vip_lv|team_lv` (T7b thêm `item|hero` + `ref_id`).
- `delta` là **số lượng cần áp**, không phải giá trị tuyệt đối → game cộng vào state đang chạy, không ghi đè.
- `audit_id` trỏ `admin_audit_log` (ai làm, lý do, trước/sau) nên ledger do game ghi vẫn lần vết được.
- `pending_id` để game đánh dấu `applied/rejected`; dòng `direct` có `pending_id: null`.
- Game kiểm lại "không âm" trên giá trị **thật trong RAM** (admin chỉ kiểm được trên ảnh chụp dòng đã khoá).

**Cách biết "đang online"** (`work/admin/lib/online.js`): `characters.online_at` là nguồn đúng (game set lúc
Login, NULL khi socket cuối đóng) → NULL = offline, ghi trực tiếp. Ngoại lệ: ngay sau Login, `online_at` có
thể chưa kịp ghi, nên nếu NULL mà `last_seen_at` mới trong 60 giây (`ADMIN_LOGIN_RACE_SEC`) thì coi là online
(đoán nhầm theo hướng an toàn: chỉ xếp hàng). Cửa sổ coi `online_at` là còn phiên: 5 phút
(`ADMIN_ONLINE_WINDOW_MIN`) để chịu được lệch giờ/treo máy.

**Ai gọi ai**: `index.js` (Login/close) → `adminNotify` → `S.onlineState`/`persist.editOther` (T5b) → Postgres
`ledger`; admin console chỉ ghi DB + NOTIFY, không giữ state của người chơi.

## Loại lỗi

**Loại 1 (chính, theo review):** *"Một thao tác của GM không có hiệu lực bền vững: hoặc bị lệnh kế tiếp của
người chơi ghi đè, hoặc không để lại dấu vết kiểm toán, hoặc ghi dở dang giữa hai bảng."*
Tầng: (a) ghi DB khi nhân vật đang online → bị state RAM ghi đè; (b) ghi một nửa (không transaction); (c) thiếu
`admin_audit_log`; (d) thiếu/sai `ledger` (`before/after`, `source`, `admin_id`); (e) route quên kiểm đăng nhập
/vai trò; (f) ghi mật khẩu ở đâu đó.

| Thể hiện (mọi thao tác ghi) | Tầng đã kiểm | Kết quả | Bằng chứng |
|---|---|---|---|
| `POST /api/characters/:id/adjust` offline | a,b,c,d,e,f | đúng (mode `direct`) | `t7a_adjust` (26 PASS), `t7a_contract`, `evidence_db.txt` §1 |
| `POST /api/characters/:id/adjust` **online** | a,b,c,e | đúng (mode `queued`, không đụng `characters`); game áp delta + đẩy `PlayerAttr`, lệnh kế tiếp của người chơi KHÔNG ghi đè | `t7a_contract` 29 PASS, `test_online.log` 17 PASS, `evidence_db.txt` §2 |
| `POST /api/accounts/:id/ban` / `unban` | b,c,e | đúng | `t7a_accounts`, `t7a_contract` (audit trước/sau) |
| `POST /api/accounts/:id/password` | b,c,f | đúng (audit chỉ `password_reset:true`) | `t7a_accounts` |
| Mọi route (18 route đọc trực tiếp từ `server.js`) | e | đúng (401 khi chưa đăng nhập; 403 với `viewer`) | `t7a_pages` |

**Loại 1 (vòng 2, sau merge):** *"Thay đổi của GM bị lệnh kế tiếp của người chơi ghi đè, hoặc admin ↔ game
lệch nhau vì mỗi bên giữ một bản state."* Ba tầng đã kiểm và sửa: (a) admin ghi DB khi nhân vật online → đổi
sang hàng đợi + delta; (b) game không nghe delta → thêm LISTEN + `persist.editOther` + `PlayerAttr`; (c) hai bên
không biết ai đang online → `characters.online_at` do game giữ, admin đọc, còn hàng đợt sót thì xử lý lúc Login.
Bằng chứng: `test_online.log` (17 PASS, có bước "DB giữ +1.000 vàng sau khi người chơi chạy lệnh khác" và
"sau restart mock: DB vẫn gold + 1.000").

**Loại 2:** *"Màn hình quản trị hiển thị sai/không đọc được dù API trả đúng."* Đã sửa: cột "Lý do"/JSON bị bóp
1 từ/dòng (thêm `min-width`), ô lọc thời gian hiện `mm/dd/yyyy` tiếng Anh (chụp ảnh bằng Chrome locale `vi-VN`),
tên/id vật phẩm mẫu sai (dùng id thật trong `ConfigData.json`: `10=Khung VIP`, `140=Thẻ Tháng`). Thêm chỉ báo
trạng thái online/xếp hàng ở trang Tiền & Thể lực.

**Lỗi tự tìm thấy trong lúc test (đã sửa):**
- `POST /api/accounts/:id/password` → 500 `validatePassword is not a function` (import sai): dùng
  `lib/auth.validatePassword`.
- `GET /api/accounts?server_id=…` dựng SQL có `$4` nhưng truyền 3 tham số → 500 khi lọc server
  (`api/accounts.js` WHERE mới: có server thì tài khoản phải có nhân vật ở server đó).
- `create_admin.js` treo im lặng (exit 0, không tạo gì) khi pipe 2 dòng mật khẩu: hai `readline` nối tiếp, cái
  đầu nuốt cả hai dòng → một interface + hàng đợi dòng.
- `/api/pending` 500 vì `rows.rows.map` sau khi đã destructure `{ rows }` → sửa `rows.map`.
- `test/run.js` có thể ghi vào DB chính `ninja` nếu quên `PGDATABASE` → mặc định `ninja_test` và **từ chối
  chạy** khi `PGDATABASE=ninja`.

## Bằng chứng

**Test API/CLI của console** — log đầy đủ: `work/tools/reports/T7a/test_api.log`
(`cd work/admin && PGDATABASE=ninja_test node test/run.js`):

```
PASS  t7a_auth           20 PASS / 0 FAIL
PASS  t7a_create_admin    9 PASS / 0 FAIL
PASS  t7a_pages          19 PASS / 0 FAIL
PASS  t7a_accounts       32 PASS / 0 FAIL
PASS  t7a_adjust         26 PASS / 0 FAIL
PASS  t7a_contract       29 PASS / 0 FAIL
PASS  t7a_history        25 PASS / 0 FAIL
-----------------------------------------
TỔNG: 160 PASS / 0 FAIL        (exit 0)
```

**Test thật admin ↔ người chơi đang online** — log: `work/tools/reports/T7a/test_online.log`
(`PGDATABASE=ninja_test node work/tools/tests/t7a_online.js`, mock 8903 + console 8892, schema riêng `j7`):

```
PASS  game đánh dấu characters.online_at khi Login — {"online_at":"2026-10-31T10:58:23.091Z"}
PASS  admin thấy nhân vật đang online — online=true
PASS  admin cộng 1.000 vàng -> mode=queued (nhân vật online) — status=200 mode=queued
PASS  client nhận PlayerAttr gold + 1.000 (HUD đổi ngay, không cần đăng nhập lại) — 1000000 -> 1001000
PASS  hàng đợi admin_pending được đánh dấu applied — {"id":"1","status":"applied","delta":"1000"}
PASS  ledger do game ghi: source='admin', đúng delta/before/after, có admin_id + audit_id — {"kind":"gold",
      "delta":"1000","before":"1000000","after":"1001000","source":"admin","admin_id":"1",
      "params":{"mode":"queued","reason":"Đền bù sự cố cho người chơi đang online","source":"web_admin","audit_id":1}}
PASS  DB giữ +1.000 vàng sau khi người chơi chạy lệnh khác (không bị ghi đè) — {"gold":"1001000","guide":"13"}
PASS  sau restart mock: DB vẫn gold + 1.000 — gold=1001000
PASS  state nạp lại từ DB có gold + 1.000 — gold=1001000
PASS  người chơi đang online nhận lỗi code 4 khi bị khoá — Tài khoản đã bị khóa
TỔNG: 17 PASS / 0 FAIL
```

**Migration (review vòng 2, điểm b)** — log: `work/tools/reports/T7a/migrate_check.log`
(`PGDATABASE=ninja_test node work/admin/test/migrate_check.js`):

```
PASS  A: chạy đủ 4 migration trên schema sạch — migrations up to date (4 file(s), 4 applied)
PASS  A: schema_migrations ghi đủ 4 file — 001_init.sql, 002_character_name_not_unique.sql,
      003_admin.sql, 004_admin_pending.sql
PASS  A: characters có cột online_at
PASS  A: dùng bảng ledger của T5b (có source + admin_id), không tạo bảng thứ hai — ledger
PASS  B: chỉ áp 2 migration admin (003+004) — applied 003_admin.sql | applied 004_admin_pending.sql
PASS  C: chạy lại không lỗi — migrations up to date (4 file(s), 2 applied)
TỔNG: 9 PASS / 0 FAIL
```
(schema kiểm tra dùng `search_path=<schema>,public` để lấy type `citext` của T5a; DROP sau khi kiểm)

**Bằng chứng DB** — `work/tools/reports/T7a/evidence_db.txt`
(`PGDATABASE=ninja_test node work/admin/test/evidence.js`), trích:

```
### 1. adjust trên nhân vật OFFLINE (id 6)       HTTP 200 mode=direct audit_id=160
changes: [{"kind":"gold","delta":1000,"before":1000000,"after":1001000,...},
          {"kind":"vip_lv",...},{"kind":"team_lv","delta":2,"before":1,"after":3,...}]
characters: {"gold":"1001000","stone":"9500","sp":50,"level":3,"vip_lv":9}
ledger: {"kind":"gold","delta":"1000","before":"1000000","after":"1001000","source":"admin","admin_id":"158",
         "cmd":"admin_adjust","params":{"mode":"direct","field":"gold","reason":"Đền bù lỗi mất vật phẩm…","audit_id":160}}

### 2. adjust trên nhân vật ONLINE (id 18)       HTTP 200 mode=queued audit_id=122
characters: {"gold":"250000","stone":"4200","sp":45,…}      <- KHÔNG đổi
ledger: (rỗng — game ghi khi áp dụng)
admin_pending_changes: {"id":"5","kind":"stone","delta":"500","status":"pending",
                        "reason":"Quà bù sự kiện cho nhân vật đang chơi","audit_id":"122","admin_id":"126"}
NOTIFY: {"type":"character_delta","character_id":18,"mode":"queued","audit_id":122,…,
         "changes":[{"kind":"stone","ref_id":null,"delta":500,"pending_id":5},…]}

### 3. trừ quá số dư trên nhân vật online        HTTP 400 Vàng sau khi trừ không được nhỏ hơn 0 (hiện 250000)
admin_pending_changes: {"n":2}      <- không thêm dòng nào
```

**Hồi quy server** — log đầy đủ: `work/tools/reports/T7a/regress.log`
(`cd work/tools && MOCK_PORT=8895 PGDATABASE=ninja_test bash regress.sh`; không đụng 8899/8080/8901/8902):

```
PASS   delta_audit        101/101 case PASS, 267 handler phủ đủ
PASS   isolation_audit    5044 lệnh trên A, 672 probe: B/S1, C/S2, D độc lập
PASS   check_persist      0 handler tự ghi DB
PASS   robustness         0 handler throws
PASS   test:t5b_persist.js PASS
PASS   test:t7a_online.js TỔNG: 17 PASS / 0 FAIL
PASS: 31   FAIL: 0        KẾT QUẢ: PASS
```

## So ảnh mẫu (ảnh chụp + ảnh mẫu cạnh nhau)

Mỗi ảnh dưới đây có **trái = ảnh mẫu của người dùng** (`work/tools/reference/admin_ui_ref.png`, 1024×513),
**phải = bản T7a** (Chrome headless 1440×900, cùng dữ liệu mẫu), ghép tự động bằng
`node work/admin/test/compare.js`:

| Màn | Ảnh so sánh | Khác biệt còn lại |
|---|---|---|
| Tổng quan | `work/tools/reports/T7a/so-sanh_tong-quan.png` (ảnh riêng: `02_tong-quan.png`) | Bố cục giống: thanh trên (tên + phụ đề + chọn server + ngôn ngữ + nút xanh), menu trái 5 nhóm có nhãn IN HOA, mục chọn màu cam, 3 thẻ số (số cam lớn), lưới 3×2 lối tắt. Khác: nền art game mờ phía trên của ảnh mẫu → gradient tối; chữ trong thẻ to hơn một chút; ô server ghi "Tất cả server" (ảnh mẫu: "Server 1"); thêm tên quản trị viên nhỏ cạnh nút Đăng xuất |
| Tài khoản | `…/so-sanh_tai-khoan.png` (ảnh riêng: `03_tai-khoan.png`) | Ảnh mẫu không có màn này → so khung/bảng màu: cùng thanh trên + menu trái + thẻ bo góc. Khác: có thêm bảng kết quả và thẻ chi tiết theo server (nội dung đặc thù); ảnh chụp lúc tài khoản đang bị khoá (nhãn đỏ + hạn + lý do, nút "Mở khoá tài khoản") |
| Tiền & Thể lực | `…/so-sanh_tien-va-the-luc.png` (ảnh riêng: `04_tien-va-the-luc.png`) | Cùng khung/màu. Khác: thêm chỉ báo "Đang online — thay đổi sẽ xếp hàng" + bảng hàng đợi (thuộc hợp đồng ở trên, ảnh mẫu không có) |
| Lịch sử (ledger) | `…/so-sanh_lich-su-ledger.png` (ảnh riêng: `05_lich-su-ledger.png`) | Cùng khung/màu. Khác: bảng nhiều cột hơn ảnh mẫu (ảnh mẫu chỉ có màn Tổng quan): Δ/before/after/nguồn/lý do |
| Lịch sử (Nhật ký GM) | `…/so-sanh_lich-su-nhat-ky-gm.png` (ảnh riêng: `06_lich-su-nhat-ky-gm.png`) | Cùng khung/màu. Khác: cột JSON trước/sau do đặc thù nhật ký; hiện 4 loại hành động thật (adjust/ban/unban/reset mật khẩu) |
| Đăng nhập, Lỗi hệ thống | `01_dang-nhap.png`, `07_lich-su-loi.png` (ảnh mẫu không có màn tương ứng) | Cùng bảng màu/thẻ bo góc |

Khác biệt có chủ ý được ghi ngay trên ảnh ghép: (1) ô chọn server "Tất cả server" thay vì "Server 1" (lọc mặc
định sẽ giấu tài khoản không có nhân vật ở server đó); (2) thêm tên quản trị viên cạnh nút Đăng xuất; (3) 4 mục
menu T7b hiện mờ + nhãn "T7b" thay vì ẩn; (4) không có asset art nền nên dùng gradient.

## Sửa theo review

### Vòng 1 (nhận xét `T7a.review-pending.md` 17:40)

| Điểm | Đã làm | Bằng chứng |
|---|---|---|
| 1. Loại lỗi "ghi đè mất dữ liệu": hợp đồng delta đầy đủ, admin chỉ UPDATE DB khi nhân vật offline | `004_admin_pending.sql` (`admin_pending_changes` + `characters.online_at`), `lib/online.js`, `api/adjust.js` rẽ 2 nhánh `direct`/`queued`; NOTIFY mang `character_id, kind, ref_id, delta, reason, audit_id, admin_id, mode, pending_id`. Hợp đồng ghi ở mục "Hợp đồng với game server" + UI hiện trạng thái online/xếp hàng + `/api/pending` | `t7a_contract` 29 PASS; `evidence_db.txt` §1/§2; ảnh `04_tien-va-the-luc.png` |
| 2. Trừ tiền không được âm, kiểm trong cùng transaction với `SELECT … FOR UPDATE` | `api/adjust.js`: khoá dòng **trước** khi đọc số dư, mọi delta kiểm `min/max` trên giá trị đã khoá, rồi mới UPDATE/ledger/hàng đợi + audit trong cùng transaction; sai → 400 + ROLLBACK. Game kiểm lại trên giá trị RAM khi áp delta | `t7a_adjust` "trừ quá số dư vàng -> 400", `t7a_contract` "online: trừ quá số dư -> 400"; `evidence_db.txt` §3 |
| 3. Ảnh chụp từng trang + ảnh mẫu cạnh nhau, ghi khác biệt còn lại | `work/admin/test/compare.js` ghép ảnh mẫu + ảnh chụp thành 5 ảnh `so-sanh_*.png` (chú thích khác biệt ngay trên ảnh) + bảng "So ảnh mẫu" phía trên | `work/tools/reports/T7a/so-sanh_*.png` |
| 4. Không để bằng chứng/ảnh/log/script ở `/tmp`; chuyển vào repo | Log: `work/tools/reports/T7a/{test_api.log, test_online.log, migrate_check.log, regress.log, evidence_db.txt}`; ảnh: `work/tools/reports/T7a/*.png`; script: `work/admin/test/*.js`, `work/tools/tests/t7a_online.js`. Đã xoá các file rời ở `/tmp` và thư mục npm tạm; `/tmp` chỉ còn hồ sơ Chrome (`--user-data-dir`) | `git ls-files work/tools/reports/T7a` |

### Vòng 2 (nhận xét `T7a.review-pending.md` 17:51 — sau khi T5b vào master)

| Điểm | Đã làm | Bằng chứng |
|---|---|---|
| a. Kéo master vào nhánh, giải xung đột | `git fetch main` rồi `git pull --no-rebase main master` → commit `6eabd7a`. Xung đột duy nhất ở `CLAUDE.md`: giữ **cả hai phía** (các mục T3q2/T3q6/T5b/TSa/TSb của master + mục T7a của nhánh), bỏ 2 dòng "Việc tiếp theo"/"Giới hạn chấp nhận" cũ của nhánh vì master đã có bản mới hơn. Không file code nào xung đột (nhánh này chưa sửa `work/server` trước đó) | `git log --oneline -1 6eabd7a`; `grep -c "Việc tiếp theo" CLAUDE.md` = 1 |
| b. Migration trùng số 002 → đổi số; bảng ledger dùng của T5b; kiểm trên schema sạch | `git mv 002_admin.sql → 003_admin.sql`, `003_admin_pending.sql → 004_admin_pending.sql` (nội dung không đổi, vẫn idempotent). Không tạo bảng ledger thứ hai: dùng `ledger` của T5b; admin đổi kind sang tên attr (`vip_lv`, `team_lv`) để cùng một bảng đọc được cả dòng người chơi lẫn GM (UI hiện nhãn tiếng Việt). Kiểm tự động `work/admin/test/migrate_check.js`: (A) schema **sạch** chạy đủ 4 migration, (B) schema chỉ có `001`+`002` của master → chỉ áp `003`+`004`, (C) DB hiện tại chạy lại không lỗi; dùng `search_path=<schema>,public` (type `citext` nằm ở public) rồi DROP schema | `work/tools/reports/T7a/migrate_check.log` — **9 PASS / 0 FAIL** |
| c. Phía game: LISTEN, `persist.editOther`, `PlayerAttr` phẳng, khoá → ngắt socket, hàng đợi xử lý lúc Login | `work/server/admin_notify.js` (mới): LISTEN `ninja_admin`; online → `persist.editOther(charId, 'admin_adjust', {reason, audit_id}, fn, {source:'admin', adminId})` để T5b ghi DB + ledger `source='admin'` + `admin_id`, rồi đẩy `PlayerAttr` cho **mọi socket** của nhân vật, đánh dấu `admin_pending_changes` applied/rejected; `account_ban` → `Login{code:4}` + đóng socket; giữ `characters.online_at` (set khi Login, NULL khi socket cuối đóng); `applyPending()` chạy lúc Login cho hàng đợi còn sót. `persist.js` thêm `opts {source, adminId}` (mặc định `player`, hành vi T5b không đổi); `index.js` thêm 11 dòng hook | `work/server/admin_notify.js`; `test_online.log` 17 PASS; `regress.log` có `test:t5b_persist.js PASS` + `test:t7a_online.js 17 PASS` |
| d. Test thật: online → cộng 1.000 vàng → `PlayerAttr` → lệnh khác không ghi đè → restart vẫn +1.000; đưa vào regress; dùng MOCK_PORT=8903 + schema `j7` | `work/tools/tests/t7a_online.js` (regress tự chạy mọi file trong `work/tools/tests/`): mock 8903, console 8892, schema `j7` (tạo + DROP trong test, `MOCK_RESET=0` để reset.sh của regress không xoá dữ liệu giữa chừng), restart thật bằng `/__shutdown` rồi khởi động lại và đăng nhập lại bằng WS mới. Không đụng 8899/8901/8902 | `work/tools/reports/T7a/test_online.log` — **17 PASS / 0 FAIL**; `regress.log` — **31/31 PASS** |

## Chưa làm / nghi ngờ

- **Trang T7b chưa làm** (Hộp thư & Vật phẩm, Giftcode, Thông báo, Đóng/mở server, Chu kỳ, Nạp, Quà Battle
  Pass, Thiết lập GM): menu có nhãn `T7b`, bấm vào báo "thuộc T7b". Khi làm chỉ cần thêm `kind='item'/'hero'`
  + `ref_id` vào `ATTR_FIELD` của `admin_notify.js` và hàng đợi là dùng lại được hợp đồng này.
- **"Đang online" ở trang Tổng quan** vẫn là số xấp xỉ từ `characters.last_seen_at` (≤ 5 phút), chưa phải số
  phiên WS thật; `online_at` đã có (game giữ) nhưng chỉ dùng để quyết định ghi trực tiếp hay xếp hàng. Muốn con
  số chính xác thì đếm `characters.online_at IS NOT NULL` — chỉ cần đổi một câu query ở `/api/overview`.
- **`online_at` của tiến trình bị kill ngang** vẫn còn giá trị → admin sẽ xếp hàng thay vì ghi trực tiếp, và
  hàng đợi chỉ được áp khi nhân vật Login lại (đúng hợp đồng). Nếu người chơi không bao giờ vào lại thì thay đổi
  nằm chờ; muốn tự hết hạn thì cần job dọn `admin_pending_changes` cũ (đề xuất T7b/T5c).
- **`persist.js` của T5b có sửa thêm** `opts {source, adminId}` (mặc định giữ nguyên `source='player'`) — cần
  thiết để ledger do game ghi khi áp delta của GM vẫn đúng nguồn; `test:t5b_persist.js` vẫn PASS trong regress.
- **Migration đã đổi tên**: DB nào từng áp bản cũ (`002_admin.sql`, `003_admin_pending.sql` — chỉ có ở máy này
  khi thử vòng 1) sẽ còn 2 dòng cũ trong `schema_migrations` và áp lại `003`/`004` (idempotent, không lỗi). DB
  sạch thì không có chuyện đó.
- **Chống CSRF** dựa vào `SameSite=Strict` + API JSON-only + bind loopback, chưa có token riêng (thêm khi mở
  TLS ở T8b). **Chặn brute-force đăng nhập admin** (8 lần sai/5 phút) có code nhưng không có test tự động vì
  test sẽ khoá IP 5 phút và làm đỏ các lần chạy sau.
- **Chưa chụp ảnh HUD trong game thật**: `t7a_online` kiểm ở tầng WS (`PlayerAttr` mang vàng mới) — đúng thứ
  client dùng để vẽ HUD, nhưng chưa có ảnh `/shot` của màn hình game (cần Chrome + client game ở 8080/8899 của
  job khác); nên làm ở bước playtest T7b/T2.
- **Môi trường (quan trọng khi review)**: `work/server/node_modules` được commit nhưng `.gitignore` có `dist/`,
  nên bản clone mới **thiếu `node_modules/pg-protocol/dist/`** → `require("pg")` lỗi `Cannot find module …
  pg-protocol/dist/index.js`. Tôi đã cài `pg` vào thư mục tạm rồi `rsync` phần `dist` còn thiếu vào
  `work/server/node_modules` (file `dist/` bị gitignore nên không vào commit). Nên sửa `.gitignore`/bỏ
  `node_modules` khỏi git ở một task riêng.

## Review (Claude, 2026-10-31)
ĐẠT. Kéo master mới vào nhánh; regress 31/31 PASS (`work/tools/reports/T7a/regress_claude_review.log`, MOCK_PORT=8903, schema j7), admin test 160/160. Đã kiểm: bind 127.0.0.1, cookie HttpOnly+SameSite=Strict, SQL tham số hoá, hợp đồng một chủ ghi (online → game áp delta qua persist.editOther), ảnh Tổng quan khớp mẫu. Còn cho T7b: Hộp thư, Giftcode, Thông báo, Đóng/mở server, Chu kỳ (sửa events.json), Nạp, Battle Pass.
