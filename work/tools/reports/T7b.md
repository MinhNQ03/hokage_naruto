# T7b — Hộp thư & Vật phẩm, Giftcode, Thông báo, Đóng/mở server, Chu kỳ, Nạp & các gói, Quà Battle Pass, Thiết lập GM

Nhánh: `task/T7b-admin` (tách từ `master` đã có T7a).
Commits: `048ee0d` (phía game: migration 005, thư GM đọc bảng `mail`, giftcode, thông báo, chặn Login khi
server đóng), `d330015` (8 trang + 30 route admin + frontend, bỏ nhãn T7b), `1d8efe2` (4 test đầu-cuối + log),
`b6ff300` (báo cáo + 10 ảnh trang + 8 ảnh so ảnh mẫu + CLAUDE.md), `9a54f0c` (ghi rõ giới hạn + log regress
tại HEAD). Không đẩy lên remote, không merge vào `master`.

Chạy thử (môi trường riêng của job: mock 8904, console 8894, `PGDATABASE=ninja_test`, schema `j9`):

```bash
node work/server/db/migrate.js                                             # 001..005 (005 là của T7b)
node work/admin/create_admin.js gm_ten owner                               # owner đầu tiên (hỏi mật khẩu, không echo)
ADMIN_PORT=8894 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j9,public" node work/admin/server.js
PGDATABASE=ninja_test node work/tools/tests/t7b_mail.js                     # 29 PASS — thư GM đầu-cuối
PGDATABASE=ninja_test node work/tools/tests/t7b_giftcode.js                 # 29 PASS — mã quà tặng đầu-cuối
PGDATABASE=ninja_test node work/tools/tests/t7b_server.js                   # 23 PASS — đóng/mở server đầu-cuối
PGDATABASE=ninja_test node work/tools/tests/t7b_ops.js                      # 45 PASS — thông báo, chu kỳ, nạp, battle pass, thiết lập GM
PGDATABASE=ninja_test node work/admin/test/run.js                           # 160 PASS — bộ test T7a vẫn xanh
PGDATABASE=ninja_test node work/admin/test/shots_t7b.js                     # 10 ảnh -> work/tools/reports/T7b/
node work/admin/test/compare_t7b.js                                        # 8 ảnh ghép cạnh ảnh mẫu (so-sanh_*.png)
MOCK_PORT=8904 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j9,public" bash work/tools/regress.sh   # 35/35 PASS
```

Bằng chứng trong repo: log `work/tools/reports/T7b/test_{mail,giftcode,server,ops}.log`,
`work/tools/reports/T7b/regress.log`, `work/tools/reports/T7b/test_api_t7a.log`, ảnh `work/tools/reports/T7b/*.png`.
`/tmp` chỉ dùng cho hồ sơ Chrome tạm (`--user-data-dir`) và file cookie thử bằng curl.

## Đã làm

**Migration `005_t7b.sql`** (đánh số tiếp sau `004_admin_pending.sql` của T7a, không sửa file cũ):

| Bảng | Thêm | Vì sao |
|---|---|---|
| `mail` | `message_type`, `send_name`, `admin_id`, `batch_id` + 2 index | thư GM cần kiểu thư/sender cho client (`baseModel/Mail.js`), người gửi để lần vết, `batch_id` gom một lần gửi cả server |
| `gift_codes` | `note`, `enabled`, `admin_id` | ghi chú nội bộ, khoá mã không xoá lịch sử, ai tạo |
| `gift_code_uses` | `uses`, `last_used_at` + index | `per_account > 1` phải đếm số lần của một nhân vật (khoá chính vẫn `(code, character_id)`) |
| `announcements` | `title`, `kind` (+CHECK `marquee`/`notice`), `interval_sec`, `enabled`, `admin_id` | hai chỗ client hiển thị là hai loại khác nhau |
| `servers` | `notice`, `status_at`, `status_by` | lý do bảo trì/đóng hiện kèm mã lỗi Login; ai đổi, khi nào |
| `recharge_packages` / `recharge_orders` | `note`, `sort` / `admin_id`, `reason` | cấp tay phải có người cấp + lý do |

Seed 19 gói nạp lấy nguyên từ config, không gõ tay: `node work/admin/test/_gen_recharge_sql.js`
(đọc `goods` + `goods_drop` của `work/decoded/res_vn/res/ConfigData.json`; `price_cents` = cột `goods.price`).

**Phía game (`work/server`) — người chơi thấy thật, đồ vào túi qua đường ghi của game**

| Tính năng | Trước | Sau (file:dòng) |
|---|---|---|
| Hòm thư | `zz_events.js` tự sinh 3 thư giả trong RAM (`evMails`), không liên quan bảng `mail`; TSb "thư" lại chốt tài khoản mới có **0 thư** | `MessageInfo` trả **bảng `mail`** (nạp lúc Login: `mail_store.js:63` + `index.js:297`), `ReadMessage` trao quà qua `S.grantActive` rồi đánh dấu `read_at/claimed_at` (`zz_events.js:202-228`) |
| Giftcode | `UseGiftBagCode` luôn trả "Máy chủ test chưa có mã quà tặng" (`zzz_charges.js`) | đổi mã thật: kiểm hạn/server/tổng lượt/lượt mỗi tài khoản trên snapshot (`giftcode_store.js:70-108`), trao quà, ghi `gift_code_uses` (`zzz_charges.js:76-95`) |
| Thông báo | `Lantern`/`LanternInfo` trả chuỗi cứng; `get_notifications` trả `[]` | đọc bảng `announcements`: chữ chạy (`zz_events.js:193-198`, `announce_store.js:60`), bảng màn đăng nhập (`index.js:68-78`) |
| Đóng/mở server | `Login` **không** kiểm `servers.status` → đóng server vẫn vào được | `handleLogin` từ chối với **đúng mã 5/7** (mã danh sách server dùng) + `servers.notice` (`index.js:279-288`); người đang chơi nhận chữ chạy thông báo (`admin_notify.js:onServerStatus`) |
| Battle Pass | state nằm rải trong handler | `battlepass_state.js` dùng chung cho handler và cầu admin (một chỗ định nghĩa) |
| Ledger nguồn GM | — | `connState.ledgerOpts` để T5b ghi `ledger.source='admin'` + `admin_id` khi người chơi nhận quà **do GM phát** (`index.js:254-258`, đặt ở `zz_events.js:216`, `zzz_charges.js:90`) |

**Web admin (`work/admin`) — 8 trang, 30 route mới**

| Trang | API | Nội dung |
|---|---|---|
| Hộp thư & Vật phẩm | `GET /api/mail`, `GET /api/mail/catalog`, `POST /api/mail/send` | gửi 1 nhân vật / cả server (1 dòng `mail`/nhân vật, cùng `batch_id`), tới 10 phần thưởng chọn **từ danh sách config** (tên tiếng Việt), hạn dùng, lý do bắt buộc; bảng thư đã gửi + trạng thái nhận |
| Giftcode | `GET/POST /api/giftcodes`, `POST …/:code/{enable,disable}`, `GET …/:code/uses` | tạo 1..200 mã (tiền tố + phần ngẫu nhiên, hoặc mã viết tay), tổng lượt, lượt/tài khoản, server, hạn; danh sách + "ai đã dùng" |
| Thông báo | `GET/POST /api/announcements`, `POST …/:id/{enable,disable}` | chữ chạy trong làng / bảng màn đăng nhập, theo server, thời gian, chu kỳ lặp |
| Đóng / mở server | `GET /api/servers`, `POST /api/servers/:id/status` | trạng thái + mã client + số nhân vật/đang online, bắt buộc thông báo khi đóng/bảo trì |
| Chu kỳ | `GET /api/cycle`, `POST /api/cycle/events` | đọc/ghi **file lịch sự kiện** của game (nguyên tử: tmp + rename), sự kiện trong `ConfigData.server_activity` (chỉ đọc), mốc reset ngày/tuần/tháng |
| Nạp & các gói | `GET /api/recharge`, `POST /api/recharge/grant` | 19 gói (seed từ config) + đơn nạp; cấp tay = 1 đơn `paid` + 1 thư quà (quà vào túi qua ReadMessage của game) |
| Quà Battle Pass | `GET /api/battlepass`, `POST /api/battlepass/grant` | xem cấp/XP/premium/số quà đã nhận; cấp tay premium/XP có lý do |
| Thiết lập GM | `GET /api/settings`, `POST /api/settings/password`, `POST /api/settings/admins`, `POST /api/settings/admins/:id/{role,password}` | đổi mật khẩu của mình (phải nhập mật khẩu cũ), owner tạo/đổi vai trò/đặt lại mật khẩu; thông tin môi trường |

Frontend: `work/admin/public/t7b.js` (8 trang, DOM thuần, không CDN) + `style.css` (bộ sửa phần thưởng),
`app.js` nạp qua `window.T7B_PAGES`; **bỏ hết nhãn/mờ "T7b"** trong menu và lối tắt Tổng quan.

## Hợp đồng với game server (mở rộng hợp đồng T7a)

Nguyên tắc "một chủ ghi state" của T7a giữ nguyên; T7b thêm 4 luồng, **không** luồng nào để admin ghi state
của nhân vật đang chơi:

| Việc | Ai ghi | Game làm gì | Bằng chứng |
|---|---|---|---|
| Gửi thư (vật phẩm) | console `INSERT mail` (1 transaction: mail rows + `admin_audit_log`) — **không** đụng `characters` | không cần: `mail` là bảng riêng, không bị T5b ghi đè. Nhân vật **online** → NOTIFY `{type:'mail_new'}` → game nạp lại hòm thư + đẩy `MessageInfo` (chấm đỏ ngay) | `test_mail.log` PASS "người chơi đang online nhận push MessageInfo ngay", "gửi cả server tạo 1 dòng `mail`/1 nhân vật" |
| Nhận thư | **game** (`ReadMessage`): trao quà vào state + `UPDATE mail SET read_at/claimed_at` | T5b ghi túi/tiền + ledger `source='admin'` + `admin_id`, `cmd='ReadMessage'` | `test_mail.log` PASS "ledger: vàng +50.000 do GM phát (source='admin' + admin_id)", "nhận lần hai bị từ chối" |
| Giftcode | console ghi `gift_codes`; **game** ghi `gift_code_uses` | snapshot mã trong RAM (nạp lúc khởi động, mỗi 60 s, và ngay khi NOTIFY `{type:'gift_codes'}`); quyết định lượt dùng trên RAM nên bấm hai lần liên tiếp không lọt | `test_giftcode.log` PASS "dùng lần hai bị từ chối", "ghi gift_code_uses: uses = 1", "ledger source='admin'" |
| Thông báo | console ghi `announcements` | game nạp lại + đẩy `Lantern` (chữ chạy) cho người đang chơi của server đó; `get_notifications` đọc cùng bảng cho màn đăng nhập | `test_ops.log` PASS "người chơi đang online nhận chữ chạy mới ngay", "get_notifications trả thông báo" |
| Đóng/mở server | console ghi `servers.status/notice` | `Login` từ chối mã 5/7 + notice; đẩy chữ chạy cho người đang chơi; **không** ngắt người đang chơi (không mất tiến trình) | `test_server.log` PASS "Login bị từ chối với mã 7/5", "nhận thông báo bảo trì" |
| Quà Battle Pass | offline: console ghi `characters.data` jsonb; online: console ghi `admin_pending_changes` (kind `battlepass_premium`/`battlepass_xp`) + NOTIFY `character_delta` | `persist.editOther` áp vào state đang chạy → T5b ghi DB; hàng đợi `applied` | `test_ops.log` PASS "mode=queued", "game áp vào state đang chạy -> premium=1, XP=600", "hàng đợi … applied" |

Payload NOTIFY mới (kênh `ninja_admin`, phát trong transaction nên chỉ tới khi COMMIT):
`{type:'mail_new', character_id, audit_id}`, `{type:'gift_codes', audit_id}`,
`{type:'announcement', server_id, announcement:{id,kind,text,enabled}, audit_id}`,
`{type:'server_status', server_id, status, notice, audit_id}`, và `character_delta` thêm kind `battlepass_*`.

## Loại lỗi

**Loại 1 (chính):** *"Tính năng quản trị có trên màn hình nhưng người chơi không thấy/không nhận được, hoặc
nhận được thứ khác với cái GM gửi."* Tầng: (a) dữ liệu GM ghi vào chỗ game không đọc; (b) game đọc bảng nhưng
định dạng khác field client dùng; (c) phần thưởng trao ở tầng admin (ghi thẳng DB) thay vì qua đường ghi của
game → mất khi người chơi chạy lệnh kế tiếp; (d) người chơi đang online không được báo; (e) nhận hai lần.

| Thể hiện | Tầng đã kiểm | Kết quả | Bằng chứng |
|---|---|---|---|
| Hòm thư (trước: 3 thư giả trong RAM) | a,b | đúng — `MessageInfo` đọc bảng `mail`, `params` là chuỗi JSON đúng `Mail.ctor`, tiêu đề GM nằm trong `intro` (client vẽ tiêu đề cố định theo `message_type`) | `test_mail.log` 29 PASS |
| Nhận thư → túi tăng | c,e | đúng — quà vào state RAM, T5b ghi `character_items`/`characters` + ledger; lần hai bị từ chối | `test_mail.log` "vật phẩm vào túi (+2)", "trang bị vào túi (+1)", "nhận lần hai bị từ chối" |
| Gửi cả server | a,d | đúng — 1 dòng/nhân vật cùng `batch_id`, push cho từng nhân vật online, offline nhận khi Login | `test_mail.log` "sent=2 = số nhân vật", "sau khi đăng nhập lại … vẫn còn" |
| Giftcode (trước: luôn lỗi) | a,b,c,e | đúng — kiểm mã/hạn/server/lượt, `gift_code_uses` + ledger, lần hai bị từ chối | `test_giftcode.log` 29 PASS |
| Thông báo / marquee (trước: chuỗi cứng) | a,b,d | đúng — `LanternInfo`+push `Lantern`, `get_notifications` tách theo `kind` | `test_ops.log` |
| Đóng/mở server (trước: vẫn vào được) | a,b | đúng — `Login` từ chối đúng mã 5/7, danh sách server cùng mã, người đang chơi thấy chữ chạy | `test_server.log` 23 PASS |
| Nạp cấp tay | c | đúng — đơn `paid` + thư quà; quà chỉ vào túi khi người chơi nhận thư (đường ghi của game) | `test_ops.log` "kim cương +2.500 vào túi" |
| Quà Battle Pass | c,d | đúng — online xếp hàng + game áp (`BattlePassInfo` thấy ngay), offline ghi thẳng | `test_ops.log` |
| Mọi route mới (30 route) | e (đăng nhập/vai trò), dữ liệu vào | đúng — 401 khi chưa đăng nhập, 403 với viewer, lý do bắt buộc, id phải có trong config | `test_ops.log` "viewer KHÔNG được gửi thư (403)", `test_mail.log` "vật phẩm không có trong ConfigData -> 400" |

**Loại 2:** *"GM ghi dữ liệu rác vào lịch sử vì thao tác không có hiệu lực"* — `servers` đặt lại đúng trạng
thái đang có → 400; giftcode tạo mã trùng → 409 (không ghi đè); cycle ghi lịch khi file chưa có → 409
(không tạo file); battlepass cấp lại thứ đã có → 400. Bằng chứng trong 4 log test.

**Lỗi tự tìm thấy trong lúc test (đã sửa):** `rows.rows.map` sau khi đã destructure `{rows}` ở 4 file mới
(`servers/announcements/giftcodes/cycle/battlepass` — 500 ngay lần gọi đầu); `mail` tính hạn bằng
`days*86400` (ms) → thư hết hạn sau 43 phút; `rewards` của gói nạp hiện "type 15" → thêm nhãn tiếng Việt;
nhãn "Tiêu đề" của thư GM không hiện trong game (client vẽ tiêu đề cố định) → ghép tiêu đề vào `intro`;
`MessageInfo` trả cả thư đã nhận → lọc `claimed_at IS NULL` + hết hạn tại thời điểm gọi.

## Bằng chứng

**Test đầu-cuối bằng WebSocket (đúng lệnh client gửi)** — log `work/tools/reports/T7b/`:

```
test_mail.log      TỔNG: 29 PASS / 0 FAIL     (gửi thư -> push -> nhận -> túi tăng -> lần 2 từ chối -> cả server -> hết hạn)
test_giftcode.log  TỔNG: 29 PASS / 0 FAIL     (tạo hàng loạt -> đổi mã -> lần 2 từ chối -> hết lượt / sai server / hết hạn / bị khoá)
test_server.log    TỔNG: 23 PASS / 0 FAIL     (bảo trì -> Login mã 7 + notice -> đóng -> mã 5 -> mở lại -> vào được)
test_ops.log       TỔNG: 45 PASS / 0 FAIL     (thông báo, chu kỳ, nạp, battle pass, thiết lập GM)
```

Trích `test_mail.log` (5 dòng cuối của luồng chính):

```
PASS  admin gửi thư cho 1 nhân vật -> 200, 1 người nhận, nhân vật online — status=200 sent=1 online=1
PASS  người chơi đang online nhận push MessageInfo ngay (không cần đăng nhập lại) — thư id 1
PASS  nhận thư: vàng +50.000 đúng như thư — 1000000 -> 1050000
PASS  nhận thư: vật phẩm vào túi (+2) — 0 -> 2
PASS  nhận thư lần hai bị từ chối (đúng thông báo) — {"code":1,"msg":"Đã nhận quà trong thư này"}
```

Trích `test_giftcode.log`:

```
PASS  đổi mã thành công, trả danh sách quà cho popup (ActiveItem numbering) — [{"type":4,...},{"type":1,...}]
PASS  ghi gift_code_uses: 1 dòng (mã, nhân vật), uses = 1 — {"code":"SAGA8Q6GB4","character_id":"1","uses":1}
PASS  ledger: kim cương +1.000 do GM phát (source='admin' + admin_id) — {"kind":"stone","delta":"1000",...}
PASS  dùng mã lần hai bị từ chối (mỗi tài khoản 1 lần) — {"code":1,"msg":"Bạn đã dùng mã quà tặng này rồi"}
PASS  mã đã hết tổng lượt -> người sau bị từ chối — {"code":1,"msg":"Mã quà tặng đã hết lượt sử dụng"}
```

Trích `test_server.log`:

```
PASS  đóng/bảo trì: Login bị từ chối với mã 7 (bảo trì) — {"code":7,"msg":"Máy chủ đang bảo trì — Bảo trì tới 23:00 để nâng cấp máy chủ"}
PASS  danh sách server trả status 7 (client hiện "Server đang bảo trì" và chặn bấm vào) — ["1:7","2:1","3:1"]
PASS  server đóng: Login bị từ chối với mã 5 — {"code":5,"msg":"Máy chủ đã đóng — Server đã đóng để bảo dưỡng dài hạn"}
PASS  mở lại: Login thành công như trước — {"player_id":1}
```

**Hồi quy** — `work/tools/reports/T7b/regress.log` (`MOCK_PORT=8904 bash work/tools/regress.sh`):

```
PASS   delta_audit        100/100 case PASS, 267 handler phủ đủ
PASS   isolation_audit    5042 lệnh trên A, 672 probe: B/S1, C/S2, D độc lập
PASS   check_persist      handler đổi state của nhân vật khác: 0 file
PASS   robustness         0 handler throws
PASS   stuck_audit        reply đúng 1 lần: 247/247 lệnh
PASS   test:t7b_mail.js   TỔNG: 29 PASS / 0 FAIL
PASS   test:t7b_giftcode.js TỔNG: 29 PASS / 0 FAIL
PASS   test:t7b_server.js TỔNG: 23 PASS / 0 FAIL
PASS   test:t7b_ops.js    TỔNG: 45 PASS / 0 FAIL
PASS: 35   FAIL: 0        KẾT QUẢ: PASS
```

Bộ test console của T7a vẫn xanh: `work/tools/reports/T7b/test_api_t7a.log` → **160 PASS / 0 FAIL**
(trang Lịch sử của T7a đã thấy các hành động mới: `mail_send`, `giftcode_create`, `announcement_create`,
`server_status`, `recharge_grant`, `battlepass_grant`).

**Ảnh** (Chrome headless 1440×900, dữ liệu mẫu riêng trong schema `j9b_shots`):
`10_tong-quan.png`, `11_hop-thu.png`, `12_giftcode.png`, `13_thong-bao.png`, `14_dong-mo-server.png`,
`15_chu-ky.png`, `16_nap-va-cac-goi.png`, `17_qua-battle-pass.png`, `18_thiet-lap-gm.png`,
`19_hop-thu-vat-pham.png` (ô chọn vật phẩm) + 8 ảnh ghép cạnh ảnh mẫu `so-sanh_*.png`.

## So ảnh mẫu (trái = `work/tools/reference/admin_ui_ref.png`, phải = bản T7b)

| Ảnh so sánh | Khác biệt còn lại |
|---|---|
| `so-sanh_tong-quan.png` | Menu trái đủ 4 nhóm / 12 mục, **không còn mục mờ + nhãn "T7b"**; ô server ghi "Tất cả server" (mẫu: "Server 1"); thêm tên quản trị viên cạnh nút Đăng xuất; nền art game của mẫu thay bằng gradient tối (không có asset art) |
| `so-sanh_hop-thu.png`, `so-sanh_giftcode.png`, `so-sanh_thong-bao.png`, `so-sanh_dong-mo-server.png`, `so-sanh_nap-va-cac-goi.png`, `so-sanh_qua-battle-pass.png`, `so-sanh_thiet-lap-gm.png` | Ảnh mẫu chỉ có màn Tổng quan → so khung: cùng thanh trên (tên + phụ đề + chọn server + ngôn ngữ + nút xanh), cùng menu trái nhóm IN HOA, cùng thẻ bo góc nền tối, chữ Việt; nội dung đặc thù từng nghiệp vụ |

Đã đọc ảnh để tự kiểm lỗi hiển thị: chữ không tràn nút, không còn "type 15" trong bảng gói nạp (đã đổi sang
nhãn tiếng Việt "hộp quà nạp / kim cương / thẻ tháng"), ô ngày giờ hiện `dd/mm/yyyy` (Chrome locale `vi-VN`),
không có vùng đen hay chữ Trung/Anh lẫn.

## Chưa làm / nghi ngờ

- **Chu kỳ — file `work/server/data/events.json` CHƯA CÓ trên master** (nhánh T4a mới đưa vào). Vì vậy trang
  Chu kỳ: đọc/ghi **đúng file đó** khi file tồn tại (`GAME_EVENTS_FILE` đổi được), còn khi chưa có thì trả
  `present:false` + `POST` bị **409 và KHÔNG tạo file** — không dựng hệ sự kiện thứ hai. Test chứng minh cả
  hai nhánh bằng file demo trong `work/tools/reports/T7b/` (xoá sau khi chạy). Khi T4a merge, chỉ cần file
  xuất hiện là trang hoạt động, không phải sửa code.
- **Chế độ lịch sự kiện của game**: `zz_events.js` vẫn trả 4 sự kiện hard-code (bug #42/#43 của T4a). T7b
  **không** sửa dữ liệu sự kiện (ngoài phạm vi T7, và sửa ở đây sẽ chồng lên T4a).
- **Gói nạp cấp tay chỉ cho gói kim cương** (`goods_drop type 5`): 7 gói box/thẻ tháng/tuần trao thứ chưa
  model trong mock (đã ghi ở `work/docs/game_spec/vip_recharge.md`) → server trả 400 rõ ràng thay vì trao sai.
  Đơn nạp chỉ ghi nhận, chưa có cổng thanh toán thật (đúng TASKS_NEXT).
- **Không ngắt người chơi khi đóng/bảo trì server** (chỉ chặn Login mới + đẩy thông báo). Ngắt giữa trận sẽ
  làm mất tiến trình người chơi; nếu người dùng muốn "đá hết ra" thì thêm kiểu NOTIFY `server_kick` (đã có
  sẵn đường `onServerStatus` để mở rộng).
- **Mã quà tặng mới tạo có hiệu lực sau khi game nạp lại snapshot** (NOTIFY, thường < 1 s; vòng làm mới 60 s
  là lưới an toàn). Trong khoảng đó người chơi gõ mã sẽ thấy "Mã quà tặng không tồn tại" — chấp nhận được vì
  người chơi phải gõ tay; test chờ 0,6 s sau khi tạo mã. Muốn tuyệt đối thì phải cho handler đọc DB đồng bộ
  (đổi kiến trúc lệnh của mock, không làm trong T7b).
- **Số "đang online" của trang Đóng/mở server** đếm `characters.online_at IS NOT NULL` (game giữ) — chính xác
  hơn con số xấp xỉ ở trang Tổng quan (T7a để `last_seen_at` 5 phút; nên sửa cùng lúc ở một task sau).
- **Battle Pass không sinh dòng `ledger`**: trạng thái BP nằm trong `characters.data.misc.battlepass`, không
  phải tiền/vật phẩm; bản ghi kiểm toán là `admin_audit_log` (trước/sau + lý do). Đã ghi rõ trong
  `work/admin/api/battlepass.js` đầu file.
- **Mật khẩu quản trị**: không bao giờ vào audit/log (chỉ `password_reset:true`); test kiểm điều này. Chống
  CSRF vẫn dựa `SameSite=Strict` + bind loopback như T7a (thêm token khi mở TLS ở T8b).
- **Chưa có ảnh HUD/hòm thư TRONG GAME**: 4 test đầu-cuối kiểm ở tầng WS — đúng gói dữ liệu client
  dùng để vẽ (`MessageInfo`/`Lantern`/`LanternInfo`/`Login{code}`), nhưng chưa chụp `/shot` màn hình game
  thật vì client game chạy trên server 8899 của người dùng (job này không được đụng). Cùng giới hạn T7a
  đã ghi; nên chụp ở bước playtest T2/T7b lần sau.
- **Hoà nhập phía game khi review**: T7b sửa `work/server` (index.js, admin_notify.js, 3 handler, state.js) —
  `delta_audit` (100 case), `isolation_audit`, `check_persist`, `stuck_audit`, `robustness` đều PASS sau khi sửa.
