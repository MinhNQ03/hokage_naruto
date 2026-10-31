# T7a — Nền web admin GM + Tổng quan, Tài khoản, Tiền & Thể lực, Lịch sử

Nhánh: `task/T7a-admin` (tách từ `task/T5a-db`).
Commits: `2b73218` (migration 002), `2cebbc1` (service + API), `fbaa6ae` (giao diện), `d24b4b7` (test),
`4d07a3f` (báo cáo), `0aec0fb` (create_admin + chặn test ghi DB chính), `f5ca103` (ảnh có thao tác GM thật),
**`0cbe05f` (bỏ sửa game server + hợp đồng delta)**, **`26e2d6d` (test hợp đồng)**, **`8a83d02` (ảnh so sánh + log)**,
**`61b624f` (báo cáo này)**. Không push/merge.

Chạy thử:

```bash
node work/server/db/migrate.js                            # áp dụng 002_admin + 003_admin_pending
node work/admin/create_admin.js gm_ten owner              # tạo owner đầu tiên (hỏi mật khẩu, không echo)
node work/admin/server.js                                 # http://127.0.0.1:8890 (chỉ bind loopback)
PGDATABASE=ninja_test node work/admin/test/run.js         # 7 file test API/CLI -> 158 PASS
PGDATABASE=ninja_test node work/admin/test/shots.js       # ảnh 7 màn -> work/tools/reports/T7a/
node work/admin/test/compare.js                           # ảnh ghép cạnh ảnh mẫu (so-sanh_*.png)
PGDATABASE=ninja_test node work/admin/test/evidence.js    # in bằng chứng DB (direct/queued/blocked)
```

Mọi script/ảnh/log bằng chứng nằm trong repo (`work/admin/test/*.js`, `work/tools/reports/T7a/`); `/tmp` chỉ
dùng cho hồ sơ Chrome tạm (`--user-data-dir`).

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
- Migration: `002_admin.sql` (bảng `admin_sessions` + index) và `003_admin_pending.sql` (cột
  `characters.online_at`, bảng hàng đợi `admin_pending_changes`). Không sửa migration cũ.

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
  "thay đổi sẽ xếp hàng", kèm bảng "Thay đổi đang chờ game áp dụng" (`/api/pending`).

## Hợp đồng với game server

**Vấn đề phải tránh (review điểm 1):** T5b giữ state nhân vật trong RAM và ghi DB sau **mỗi** lệnh của người
chơi. Nếu admin `UPDATE characters` khi nhân vật còn phiên chơi thì lệnh kế tiếp của người chơi ghi đè mất
thay đổi của admin. Vì vậy nhánh T7a **không sửa `work/server/index.js`** và không tự áp state; nó chỉ ghi DB
khi chắc chắn không có phiên nào, còn lại thì phát **delta** cho game tự áp.

**Ai ghi gì**

| Tình huống | admin ghi | game server ghi (ở bước hoà nhập sau T5b) |
|---|---|---|
| nhân vật **offline** | `characters` (UPDATE) + `ledger` (1 dòng/1 chỉ số, `source='admin'`, `admin_id`, `params.audit_id`, `params.mode='direct'`) + `admin_audit_log` | không cần làm gì (chỉ đẩy `PlayerAttr` nếu có kết nối lạ) |
| nhân vật **đang online** | `admin_pending_changes` (1 dòng/1 chỉ số: `kind, ref_id, delta, reason, audit_id, admin_id`, `status='pending'`) + `admin_audit_log`; **không** UPDATE `characters`, **không** ghi `ledger` | LISTEN `ninja_admin` → áp delta vào state RAM → ghi `characters` + `ledger` (`source='admin'`, `admin_id`, `params.audit_id`) → `UPDATE admin_pending_changes SET status='applied', applied_at=now()` (hoặc `'rejected'` + `error` nếu không áp được) → đẩy `PlayerAttr` |

**Payload NOTIFY** (kênh `ninja_admin`, phát trong cùng transaction nên chỉ tới khi COMMIT) — bản thật in ở
`work/tools/reports/T7a/evidence_db.txt`:

```json
{"type":"character_delta","character_id":18,"account_id":13,"server_id":2,"mode":"queued",
 "audit_id":122,"admin_id":126,"reason":"Quà bù sự kiện cho nhân vật đang chơi",
 "changes":[{"kind":"stone","ref_id":null,"delta":500,"pending_id":5},
            {"kind":"sp","ref_id":null,"delta":-10,"pending_id":6}]}
```

- `kind` ∈ `gold|stone|sp|vip|level` (T7b sẽ thêm `item|hero` cùng `ref_id`).
- `delta` là **số lượng cần áp**, không phải giá trị tuyệt đối → game cộng vào state đang chạy, không ghi đè.
- `audit_id` trỏ `admin_audit_log` (ai làm, lý do, trước/sau) để ledger do game ghi vẫn lần vết được.
- `pending_id` để game đánh dấu `applied/rejected`; dòng `direct` có `pending_id: null`.

**Cách biết "đang online"** (`work/admin/lib/online.js`): đọc `characters.online_at` (game set lúc Login, `NULL`
khi ngắt) và `characters.last_seen_at` (T5a ghi mỗi lần đăng nhập); coi là online nếu một trong hai trong cửa
sổ 5 phút (`ADMIN_ONLINE_WINDOW_MIN` đổi được). Đoán nhầm theo hướng an toàn: coi là online thì chỉ xếp hàng,
không ghi đè. Trong nhánh này `online_at` chưa được set (phần game làm sau), nên thực tế dùng `last_seen_at`.

**Việc của game server khi hoà nhập (checklist, KHÔNG làm trong nhánh này):** 1) `LISTEN ninja_admin` (một
kết nối riêng của `pg.Pool`); 2) map `character_id` → kết nối đang mở, áp `delta` vào `state.attr`
(`gold/stone/sp/vip_lv/team_lv`); 3) ghi DB + ledger trong transaction, kèm `params.audit_id`; 4) đánh dấu
`applied`/`rejected`; 5) đẩy `PlayerAttr`; 6) set/xoá `characters.online_at`; 7) kiểm lại "không âm" trên giá
trị thật (admin đã kiểm trên ảnh chụp dòng đã khoá, nhưng state RAM có thể mới hơn).

Hệ quả trong nhánh T7a (chưa có phần game): với nhân vật **đang online**, thay đổi của GM nằm ở hàng đợi và
**chưa** vào `characters`/`ledger` cho tới khi bước hoà nhập chạy — cố ý, để không mất dữ liệu. Với nhân vật
offline (đa số thao tác hỗ trợ) mọi thứ có hiệu lực ngay.

## Loại lỗi

**Loại 1 (chính, theo review):** *"Một thao tác của GM không có hiệu lực bền vững: hoặc bị lệnh kế tiếp của
người chơi ghi đè, hoặc không để lại dấu vết kiểm toán, hoặc ghi dở dang giữa hai bảng."*
Tầng: (a) ghi DB khi nhân vật đang online → bị state RAM ghi đè; (b) ghi một nửa (không transaction); (c) thiếu
`admin_audit_log`; (d) thiếu/sai `ledger` (`before/after`, `source`, `admin_id`); (e) route quên kiểm đăng nhập
/vai trò; (f) ghi mật khẩu ở đâu đó.

| Thể hiện (mọi thao tác ghi) | Tầng đã kiểm | Kết quả | Bằng chứng |
|---|---|---|---|
| `POST /api/characters/:id/adjust` offline | a,b,c,d,e,f | đúng (mode `direct`) | `t7a_adjust` (26 PASS), `t7a_contract`, `evidence_db.txt` §1 |
| `POST /api/characters/:id/adjust` **online** | a,b,c,e | đúng (mode `queued`, không đụng `characters`) | `t7a_contract` 27 PASS, `evidence_db.txt` §2 |
| `POST /api/accounts/:id/ban` / `unban` | b,c,e | đúng | `t7a_accounts`, `t7a_contract` (audit trước/sau) |
| `POST /api/accounts/:id/password` | b,c,f | đúng (audit chỉ `password_reset:true`) | `t7a_accounts` |
| Mọi route (18 route đọc trực tiếp từ `server.js`) | e | đúng (401 khi chưa đăng nhập; 403 với `viewer`) | `t7a_pages` |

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

**Test API/CLI** — log đầy đủ: `work/tools/reports/T7a/test_api.log`
(`cd work/admin && PGDATABASE=ninja_test node test/run.js`):

```
PASS  t7a_auth           20 PASS / 0 FAIL
PASS  t7a_create_admin    9 PASS / 0 FAIL
PASS  t7a_pages          19 PASS / 0 FAIL
PASS  t7a_accounts       32 PASS / 0 FAIL
PASS  t7a_adjust         26 PASS / 0 FAIL
PASS  t7a_contract       27 PASS / 0 FAIL
PASS  t7a_history        25 PASS / 0 FAIL
-----------------------------------------
TỔNG: 158 PASS / 0 FAIL        (exit 0)
```

`t7a_contract` (bằng chứng hợp đồng, đọc kết quả trong log):
`offline: cộng vàng -> 200 mode=direct`, `online: KHÔNG ghi vào bảng characters (tránh bị ghi đè)`,
`online: tạo 2 dòng hàng đợi (gold 500, sp -10)`, `online: notify có kind + ref_id + delta + pending_id cho
TỪNG thay đổi`, `GET /api/pending?status=applied: 2 dòng đã áp dụng, có applied_at`,
`online: trừ quá số dư -> 400`, `characters.online_at vừa cập nhật -> coi là online, xếp hàng`.

**Bằng chứng DB** — `work/tools/reports/T7a/evidence_db.txt`
(`PGDATABASE=ninja_test node work/admin/test/evidence.js`), trích:

```
### 1. adjust trên nhân vật OFFLINE (id 17)      HTTP 200 mode=direct audit_id=121
characters: {"id":"17","gold":"1001000","stone":"9500","sp":50,"level":3,"vip_lv":9}
ledger: {"kind":"gold","delta":"1000","before":"1000000","after":"1001000","source":"admin","admin_id":"126",
         "cmd":"admin_adjust","params":{"mode":"direct","field":"gold","reason":"Đền bù lỗi mất vật phẩm…","audit_id":121}}
audit: {"action":"character_adjust","target_id":"17","before":{…},"after":{…},"reason":"Đền bù lỗi mất vật phẩm…","ip":"127.0.0.1"}
admin_pending_changes: (rỗng)

### 2. adjust trên nhân vật ONLINE (id 18)       HTTP 200 mode=queued audit_id=122
characters: {"id":"18","gold":"250000","stone":"4200","sp":45,…}      <- KHÔNG đổi
ledger: (rỗng, game ghi khi áp dụng)
admin_pending_changes: {"id":"5","kind":"stone","delta":"500","status":"pending",
                        "reason":"Quà bù sự kiện cho nhân vật đang chơi","audit_id":"122","admin_id":"126"}
NOTIFY: {"type":"character_delta","character_id":18,"mode":"queued","audit_id":122,…,
         "changes":[{"kind":"stone","ref_id":null,"delta":500,"pending_id":5},…]}

### 3. trừ quá số dư trên nhân vật online        HTTP 400 Vàng sau khi trừ không được nhỏ hơn 0 (hiện 250000)
admin_pending_changes: {"n":2}      <- không thêm dòng nào
```

**Hồi quy server** — log đầy đủ: `work/tools/reports/T7a/regress.log`
(`cd work/tools && MOCK_PORT=8895 PGDATABASE=ninja_test bash regress.sh`; không đụng 8899/8080/8901):

```
PASS   delta_audit        101/101 case PASS, 267 handler phủ đủ
PASS   isolation_audit    5044 lệnh trên A, 672 probe: B/S1, C/S2, D độc lập
PASS   robustness         0 handler throws
PASS   test:t5a_isolation.js KẾT QUẢ: 43 PASS, 0 FAIL
PASS: 23   FAIL: 0        KẾT QUẢ: PASS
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

| Điểm review | Đã làm | Bằng chứng |
|---|---|---|
| 1. Loại lỗi "ghi đè mất dữ liệu": hợp đồng delta đầy đủ, admin chỉ UPDATE DB khi nhân vật offline, không sửa `work/server/index.js` | `git revert` commit sửa game server (`0cbe05f` xoá `work/server/admin_notify.js`; `index.js` trở lại nguyên bản T5a). Thêm `003_admin_pending.sql` (`admin_pending_changes` + `characters.online_at`), `lib/online.js`, `api/adjust.js` rẽ 2 nhánh `direct`/`queued`; NOTIFY mang `character_id, kind, ref_id, delta, reason, audit_id, admin_id, mode, pending_id`. Hợp đồng ghi ở mục "Hợp đồng với game server" + UI hiện trạng thái online/xếp hàng + `/api/pending` | `t7a_contract` 27 PASS; `evidence_db.txt` §1/§2; ảnh `04_tien-va-the-luc.png` (nhân vật online + dòng chờ `stone +500`) |
| 2. Trừ tiền không được âm, kiểm trong cùng transaction với `SELECT … FOR UPDATE` | `api/adjust.js`: `SELECT … FROM characters WHERE id=$1 FOR UPDATE` **trước** khi đọc số dư, mọi delta kiểm `min/max` trên giá trị đã khoá, rồi mới UPDATE/ledger/hàng đợi + audit trong cùng transaction; sai → `httpError(400)` và ROLLBACK | `t7a_adjust` "trừ quá số dư vàng -> 400", `t7a_contract` "online: trừ quá số dư -> 400" + "không tạo dòng hàng đợi khi bị chặn"; `evidence_db.txt` §3 |
| 3. Ảnh chụp từng trang + ảnh mẫu cạnh nhau, ghi khác biệt còn lại | `work/admin/test/compare.js` ghép ảnh mẫu + ảnh chụp thành 5 ảnh `so-sanh_*.png` (có chú thích khác biệt ngay trên ảnh) + bảng "So ảnh mẫu" ở trên | `work/tools/reports/T7a/so-sanh_*.png` |
| 4. Không để bằng chứng/ảnh/log/script ở `/tmp`; chuyển vào repo | Log bằng chứng: `work/tools/reports/T7a/{test_api.log, regress.log, evidence_db.txt}`; ảnh: `work/tools/reports/T7a/*.png`; script: `work/admin/test/{shots.js, compare.js, evidence.js, _chrome.js}`. `evidence.js` in bằng chứng DB trực tiếp vào file trong repo. Đã xoá các file rời ở `/tmp` (`admin8890.log`, `admin_ev.log`, `admin_test*.out`, `regress_t7a.out`, `cli.out/err`, `ev.txt`, `ev_ids.json`) và thư mục npm tạm `/tmp/pgtest`; `/tmp` chỉ còn hồ sơ Chrome (`--user-data-dir`) | `git ls-files work/tools/reports/T7a` |

## Chưa làm / nghi ngờ

- **Phần game của hợp đồng chưa làm** (đúng yêu cầu review): LISTEN + áp delta vào state RAM + ghi DB/ledger +
  đánh dấu `applied`/`rejected` + đẩy `PlayerAttr` + set `characters.online_at` sẽ làm ở bước hoà nhập sau khi
  T5b merge. Vì thế trong nhánh này, thay đổi cho nhân vật đang online **nằm chờ** (thấy ở `/api/pending` và
  trang Tiền & Thể lực), chưa vào `characters`/`ledger`. `characters.last_seen_at` trong cửa sổ 5 phút
  (`ADMIN_ONLINE_WINDOW_MIN`) là dấu hiệu online duy nhất hiện có → nhân vật vừa đăng nhập rồi thoát vẫn bị coi
  là online trong 5 phút (hướng an toàn: chỉ xếp hàng, không ghi đè).
- **Trang T7b chưa làm** (Hộp thư & Vật phẩm, Giftcode, Thông báo, Đóng/mở server, Chu kỳ, Nạp, Quà Battle
  Pass, Thiết lập GM): menu có nhãn `T7b`, bấm vào báo "thuộc T7b". Khi làm, thêm `kind='item'/'hero'` +
  `ref_id` vào hàng đợi là dùng lại được hợp đồng này.
- **"Đang online" ở trang Tổng quan** vẫn là số xấp xỉ từ `last_seen_at` (≤ 5 phút), chưa phải số phiên WS thật;
  muốn chính xác cần game công bố session (đề xuất bảng/`online_at` như trên).
- **Ledger**: bảng `ledger` đã có từ `001_init.sql` (T5a) nên nhánh này không tạo migration ledger riêng; admin
  dùng `cmd='admin_adjust'`, kind `gold|stone|sp|vip|level`, `source='admin'`, `params.audit_id`. Nếu T5b đổi
  cấu trúc ledger thì chỉ cần map lại 5 kind này (nhánh queued đã để game tự ghi ledger).
- **Đánh số migration**: nhánh khác đang có `002_character_name_not_unique.sql` (cùng số 002) và `ninja_test`
  đã áp cả hai; file của tôi là `002_admin.sql` + `003_admin_pending.sql`. Đề nghị Claude đánh số lại khi merge.
- **Môi trường (quan trọng khi review)**: `work/server/node_modules` được commit nhưng `.gitignore` có `dist/`,
  nên bản clone mới **thiếu `node_modules/pg-protocol/dist/`** → `require("pg")` lỗi `Cannot find module …
  pg-protocol/dist/index.js`. Tôi đã cài `pg` vào thư mục tạm rồi `rsync` phần `dist` còn thiếu vào
  `work/server/node_modules` (file `dist/` bị gitignore nên không vào commit). Nên sửa `.gitignore`/bỏ
  `node_modules` khỏi git ở một task riêng.
- **Chống CSRF** dựa vào `SameSite=Strict` + API JSON-only + bind loopback, chưa có token riêng (thêm khi mở
  TLS ở T8b). **Chặn brute-force** (8 lần sai/5 phút) có code nhưng không có test tự động vì test sẽ khoá IP 5
  phút và làm đỏ các lần chạy sau.
- **Chưa kiểm HUD trong game thật**: cần Chrome + client game (8080/8899 của job khác) nên mới kiểm ở tầng
  DB/API; bước "cộng vàng → HUD đổi" bằng `/shot` nên làm sau khi phần game của hợp đồng hoàn tất.
