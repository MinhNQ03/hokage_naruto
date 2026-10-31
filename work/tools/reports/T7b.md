# T7b — Hộp thư & Vật phẩm, Giftcode, Thông báo, Đóng/mở server, Chu kỳ, Nạp & các gói, Quà Battle Pass, Thiết lập GM

Nhánh: `task/T7b-admin` (tách từ `master` đã có T7a).
Commits: `048ee0d` (phía game: migration 005, thư GM đọc bảng `mail`, giftcode, thông báo, chặn Login khi
server đóng), `d330015` (8 trang + 30 route admin + frontend, bỏ nhãn T7b), `1d8efe2` (4 test đầu-cuối + log),
`b6ff300` (báo cáo + 10 ảnh trang + 8 ảnh so ảnh mẫu + CLAUDE.md), `9a54f0c` (ghi rõ giới hạn + log regress
tại HEAD), `997ef1b` (merge master T4a — giải 2 file UU), `c30296d` (fix tìm kiếm citext sau merge),
`c1bfbbd` (trang Chu kỳ nối thật `data/events.json` + reload không restart). Không đẩy lên remote, không
merge vào `master`.

Chạy thử (môi trường riêng của job: mock 8904, console 8894, `PGDATABASE=ninja_test`, schema `j9`):

```bash
node work/server/db/migrate.js                                             # 001..005 (005 là của T7b)
node work/admin/create_admin.js gm_ten owner                               # owner đầu tiên (hỏi mật khẩu, không echo)
ADMIN_PORT=8894 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j9,public" node work/admin/server.js
PGDATABASE=ninja_test node work/tools/tests/t7b_mail.js                     # 29 PASS — thư GM đầu-cuối
PGDATABASE=ninja_test node work/tools/tests/t7b_giftcode.js                 # 29 PASS — mã quà tặng đầu-cuối
PGDATABASE=ninja_test node work/tools/tests/t7b_server.js                   # 23 PASS — đóng/mở server đầu-cuối
PGDATABASE=ninja_test node work/tools/tests/t7b_cycle.js                    # 27 PASS — sửa thưởng qua console -> người chơi nhận đúng
PGDATABASE=ninja_test node work/tools/tests/t7b_ops.js                      # 35 PASS — thông báo, nạp, battle pass, thiết lập GM
PGDATABASE=ninja_test node work/tools/tests/t7a_online.js                    # 22 PASS — admin đổi đồ online + tìm kiếm trên cột citext
PGDATABASE=ninja_test node work/admin/test/run.js                           # 160 PASS — bộ test T7a vẫn xanh
PGDATABASE=ninja_test node work/admin/test/shots_t7b.js                     # 10 ảnh -> work/tools/reports/T7b/ (+ kiểm DOM trang Chu kỳ)
node work/admin/test/compare_t7b.js                                        # 8 ảnh ghép cạnh ảnh mẫu (so-sanh_*.png)
MOCK_PORT=8904 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j9,public" bash work/tools/regress.sh   # 47/47 PASS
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
| Chu kỳ | `GET /api/cycle`, `POST /api/cycle/events` | đọc/ghi **file lịch sự kiện** của game (nguyên tử: tmp + rename, kiểm luật trước khi ghi, NOTIFY cho game nạp lại ngay), sửa tên/kind/types/mốc/thưởng/chu kỳ từng sự kiện, sự kiện trong `ConfigData.server_activity` (chỉ đọc), mốc reset ngày/tuần/tháng — xem mục 'Sửa theo review' |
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
test_ops.log       TỔNG: 35 PASS / 0 FAIL     (thông báo, nạp, battle pass, thiết lập GM — Chu kỳ tách sang test_cycle.log)
test_cycle.log     TỔNG: 27 PASS / 0 FAIL     (sửa thưởng/mốc qua console -> người chơi thấy + nhận đúng, không restart)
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

**Hồi quy** — `work/tools/reports/T7b/regress_final.log` (`MOCK_PORT=8904 bash work/tools/regress.sh`,
chạy sau merge T4a + trang Chu kỳ nối thật; bản trước review: `regress.log` 35/35):

```
PASS   delta_audit        112/112 case PASS, 267 handler phủ đủ   (9 case sinh theo từng sự kiện)
PASS   isolation_audit    5042 lệnh trên A, 672 probe: B/S1, C/S2, D độc lập
PASS   check_persist      handler đổi state của nhân vật khác: 0 file
PASS   robustness         0 handler throws
PASS   stuck_audit        reply đúng 1 lần: 247/247 lệnh
PASS   test:t7b_mail.js   TỔNG: 29 PASS / 0 FAIL
PASS   test:t7b_giftcode.js TỔNG: 29 PASS / 0 FAIL
PASS   test:t7b_server.js TỔNG: 23 PASS / 0 FAIL
PASS   test:t7b_ops.js    TỔNG: 35 PASS / 0 FAIL
PASS   test:t7b_cycle.js  TỔNG: 27 PASS / 0 FAIL
PASS   test:t7a_online.js TỔNG: 22 PASS / 0 FAIL            (thêm 5 kiểm tra tìm kiếm citext)
PASS: 47   FAIL: 0        KẾT QUẢ: PASS
```

Bộ test console: `work/tools/reports/T7b/test_admin_run.log` → **160 PASS / 0 FAIL** (bộ T7a vẫn xanh,
`t7a_contract 29 PASS`, `t7a_history 25 PASS`); ảnh: `shots_t7b.log` (10 ảnh + kiểm DOM trang Chu kỳ),
`compare_t7b.log` (8 ảnh ghép).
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

Đã đọc ảnh để tự kiểm lỗi hiển thị (lượt chạy vision đầu tiên): chữ không tràn nút, không còn "type 15"
trong bảng gói nạp (đã đổi sang nhãn tiếng Việt "hộp quà nạp / kim cương / thẻ tháng"), ô ngày giờ hiện
`dd/mm/yyyy` (Chrome locale `vi-VN`), không có vùng đen hay chữ Trung/Anh lẫn. Lượt sửa theo review này
model không đọc được ảnh → ảnh được dựng lại + kiểm bằng DOM (xem "Sửa theo review" mục 1).

## Việc 1 (merge master T4a) — đã làm trên nhánh này

Commit `997ef1b` (merge `main/master` @ `b31690a` vào `task/T7b-admin`): giải tay **2 file xung đột**
bằng cách đọc cả hai phía (`git show :2:file` / `:3:file`), giữ ĐỦ cả hai.

| File | Phía T7b (giữ) | Phía T4a (giữ) | Cách giải |
|---|---|---|---|
| `work/server/state.js` | `ACTIVE_TO_DROP` (quy đổi ActiveItem → BoxDrop) + `grantActive(rewards)` — đường trao quà của thư GM, mã quà tặng, quà sự kiện | `chapterBoxes` / `chapterBoxId` / `drawChapterBox` (bảng `chapter_box`, bỏ công thức `chapterId - 40000`), `boxItemUseCount`, `staminaNow` | hai khối nằm cạnh nhau, mỗi hàm đóng đủ ngoặc; `module.exports` gộp: `grant, grantActive, drawFrom, charge, chapterBoxes, chapterBoxId, drawChapterBox, boxItemUseCount, staminaNow` |
| `work/tools/delta_audit.js` | case `ReadMessage` dựng đúng dạng bảng `mail` (params là chuỗi JSON, numbering ActiveItem) | case Thành tựu (`ReceiveAchievement` theo `achievement.item1..3`) + case Hoạt động (`ReceivedEventAward` theo `activity_store`, tiến độ đặt qua `ACT.progress()`) | giữ cả hai; case `ReceivedEventAward [0, 9001]` cũ (`types` 0 là hard-code của mock `zz_events` đã bỏ) được **thay bằng case sinh tự động cho MỌI sự kiện trong `data/events.json`** — xem mục "Sửa theo review" số 2 |

Kiểm sau khi giải: `node --check` cả 2 file; `db/migrate.js` trên schema `j9` áp 6 migration (có cả
`005_character_name_unique.sql` của T4a lẫn `005_t7b.sql`); `delta_audit` **105/105 case PASS**
(`work/tools/reports/T7b/delta_audit_merge.out`); `t7b_mail.js` **29 PASS**
(`work/tools/reports/T7b/test_mail_after_merge.log`); regress **47/47 PASS**
(`work/tools/reports/T7b/regress_final.log`).

**Thư tân thủ của T4a (kiểm theo yêu cầu — có trùng/ có mất không?)**

Master giữ 3 thư **giả trong RAM** (`state.misc.evMails`, `zz_events.js`), trong đó thư id 1 "quà tân thủ"
(1.000.000 vàng + 1.000 kim cương). T7b thay hòm thư bằng bảng `mail` (console ghi, game chỉ đọc rồi đánh
dấu), nên 3 thư giả đó **không được ghép lại** — và đúng là không nên:

- `work/docs/game_spec/thu.md:49`: config KHÔNG có bảng thư ⇒ tài khoản mới **0 thư**; thư tân thủ của mock
  cũ còn vẽ sai quà (bug #26: hiện "ninja id 0 ×1.000.000" trong khi thật chất cộng vàng).
- Không trùng: chỉ console `INSERT` vào `mail` (`work/admin/api/mail.js:141`, `work/admin/api/recharge.js:124`);
  game chỉ `SELECT` + `UPDATE read_at/claimed_at` (`work/server/mail_store.js:51,72,84`) ⇒ một thư GM chỉ
  sinh đúng 1 dòng/nhân vật (gom một lần gửi bằng `batch_id`).
- Không mất: `t7b_mail.js` PASS "tài khoản mới: hòm thư rỗng (không còn thư giả trong RAM)", "nhận thư:
  vàng +50.000 đúng như thư", "vật phẩm vào túi (+2)", "nhận lần hai bị từ chối", "gửi cả server tạo 1 dòng
  `mail`/1 nhân vật" (`work/tools/reports/T7b/test_mail_after_merge.log`).

## Sửa theo review

### 1. Trang Chu kỳ nối THẬT vào `work/server/data/events.json` (yêu cầu 2)

Trước bản này trang chỉ đọc/ghi file khi nó tồn tại và trả `409` khi chưa có (vì master chưa có file). Nay
file đã có trên master nên nối thật, **không dựng hệ sự kiện thứ hai**:

| Việc | Trước | Sau (file:dòng) |
|---|---|---|
| Luật dữ liệu | mỗi nơi tự đoán: `activity_store` ném lỗi lúc nạp, admin chỉ kiểm id/tên | `work/server/events_schema.js` (mới): kind ∈ `global_var.ACTIVITI_TITLE` (4 thẻ), types ∈ 24 giá trị của client, `conditions` là các số, quà theo numbering **ActiveItem** và chỉ loại `state.grantActive` trao được, `cycle` ∈ 4 giá trị, mỗi thẻ 1–4 phải có ≥1 sự kiện, id không trùng, id vật phẩm/trang bị/ninja tool phải có trong `ConfigData` |
| Xem | danh sách `{id,name,from,to}` (hình dạng bịa) | đúng trường người chơi thấy: `title` (tên;dòng phụ), `kind` (chọn theo 4 thẻ), `types` (nhãn VN + cờ "chưa có đường tăng"), `conditions` (mốc), `rewards` (bộ sửa quà dùng chung), `cycle`, `content`, `why`; kèm lỗi luật/cảnh báo của file (`work/admin/api/cycle.js:80-118`, `work/admin/public/t7b.js` mục 5) |
| Ghi | `tmp` + `rename`, giữ `_doc/_sources`, kiểm id/tên | vẫn `tmp` + `rename` (`cycle.js:186-196`), **kiểm luật TRƯỚC khi ghi** (400 kèm danh sách lỗi, file không đổi), giữ `_doc/_sources/reset_hour`, xoá file tạm khi lỗi |
| Nhật ký GM | `{count, ids}` | `admin_audit_log` ghi **từng sự kiện đã đổi**: `changes[{id, action: add/edit/remove, fields, before, after}]` + lý do (`cycle.js:139-162`) |
| Game áp dụng | phải restart (module `require` JSON một lần) | `activity_store.js`: `reload()` + `reloadIfChanged()` so `mtime+size` ở **mỗi lệnh người chơi hỏi** (`eventsForClient`, `processList`, `activityById`, `advance`); nạp lại GHI vào chính mảng đang export; `admin_notify.js:244` nhận `NOTIFY {type:'events'}` (kênh `ninja_admin`) nạp ngay; tiến độ của sự kiện bị xoá thì bỏ; file hỏng thì **giữ lịch cũ + log**, không sập |

Kiểm đầu-cuối `work/tools/tests/t7b_cycle.js` — **27 PASS / 0 FAIL**
(`work/tools/reports/T7b/test_cycle.log`), chạy đúng luồng của yêu cầu:

```
PASS  Người chơi: GetAllEvents thấy sự kiện 9301 với quà hiện tại (điểm đấu trường 20 + sách EXP ×2) — 6,0,20-1,10010,2
PASS  GM lưu lịch sự kiện -> 200, nhật ký ghi đúng sự kiện bị sửa (title, rewards)
PASS  Người chơi (KHÔNG đăng nhập lại): GetAllEvents thấy thưởng mới của mốc vừa sửa — 3,0,12345-1,10020,3
PASS  Kênh ninja_admin: game nạp lại lịch sự kiện ngay khi console lưu (NOTIFY {type:'events'})
PASS  Nhận ĐÚNG thưởng mới: vàng +12.345 (không phải thưởng cũ 50.000) — 1000000 -> 1012345
PASS  Mua thể lực trừ đúng 75 kim cương (tiến độ sự kiện đến từ một lệnh thật) — 10000 -> 9925
PASS  Nhận ĐÚNG vật phẩm mới: sách EXP 10020 ×3 vào túi
PASS  Sửa file trực tiếp trên đĩa (không qua console) -> game tự nạp lại theo mtime, không restart
PASS  Ghi nguyên tử: không còn file tạm .tmp-* sau khi lưu
PASS  kind ngoài ACTIVITI_TITLE -> 400 và KHÔNG ghi file
PASS  quà là vật phẩm có id không có trong ConfigData -> 400 (không bịa id)
PASS  bỏ hết sự kiện của một thẻ -> 400 (client ẩn cả thẻ)
PASS  File hỏng trên đĩa: game giữ lịch đang chạy (không sập, người chơi vẫn thấy sự kiện)
```

Ảnh trang: `work/tools/reports/T7b/15_chu-ky.png` (dựng lại từ **bản sao lịch thật**). Lượt chạy này model
không đọc được ảnh, nên `shots_t7b.js` kiểm bằng DOM thay: `{"events":10,"boxes":107,"overflow":0,
"kinds":54,"types":24}` — 10 sự kiện, 107 ô nhập, **0 ô tràn thẻ**, ô `kind` có đủ 54 lựa chọn
(`work/tools/reports/T7b/shots_t7b.log`).

### 2. Kiểm tự động cho CẢ LOẠI "trao quà khác cái người chơi thấy"

`delta_audit.js` sinh **một case cho MỌI sự kiện có quà** trong lịch đang chạy (`activity_store.ALL`), kỳ
vọng tính **độc lập** theo numbering ActiveItem mà client vẽ quà (`Activity.js:92-106`, `ActiveItem.js:184-195`)
chứ không dùng lại bảng của `state.grantActive` — nên lỗi mapping sẽ lộ ra, và khi GM sửa thưởng trong file
thì bước canh này kiểm luôn nội dung mới. Kết quả `delta_audit`: **112/112 case PASS** (9 case sự kiện, ví dụ
`sự kiện 9001: attr.gold +200000, attr.stone +300` / `sự kiện 9301: attr.arena_point +20, item.10010 +2`);
`work/tools/reports/T7b/delta_audit_events.out`.

### 3. Lỗi hoà nhập tìm thấy khi merge: tìm kiếm console trả 500 trên schema có shim `citext` (commit `c30296d`)

Triệu chứng: `shots_t7b.js` chết ở trang Hộp thư — `[admin] GET /api/characters -> error: nondeterministic
collations are not supported for ILIKE`. Nguyên nhân gốc: T4a tạo **shim `citext`** cho schema riêng bằng
`CREATE DOMAIN citext AS text COLLATE citext_ci` với `deterministic = false`
(`work/server/db/migrate.js:23-24`, mô phỏng citext của PostgreSQL 17+), nên `ILIKE` trên `accounts.username`
/ `admin_users.username` bị Postgres từ chối. Bản sửa: so trên `username::text COLLATE "default" ILIKE` ở
**cả 5 chỗ** (Tài khoản, Tiền & Thể lực, Hộp thư, Quà Battle Pass, Lịch sử) — `::text` một mình KHÔNG đủ vì
cast giữ nguyên collation của domain (đã thử: vẫn lỗi). Thêm 5 kiểm tra vào `work/tools/tests/t7a_online.js`
chạy trên schema `j7` (có shim): trước khi sửa **4/5 FAIL 500**, sau khi sửa **22 PASS / 0 FAIL**
(`work/tools/reports/T7b/test_t7a_online_after_merge.log`).

### 4. Fixture test "nhân vật offline" của `t7b_ops.js`

Sau merge, 4 kiểm tra Quà Battle Pass (nhánh offline) đỏ: nhân vật vừa tạo + đóng WS vẫn bị coi là **online**
nên console xếp hàng đợi thay vì ghi thẳng DB. Đo thật (`work/tools/reports/T7b/_probe_online.out`):
sau Login `online_at` + `last_seen_at` đều = now; đóng WS 600 ms → `online_at = NULL`, `last_seen_at` mới
0,9 s ⇒ `isOnline` = **true** vì T7a cố ý coi "online_at NULL + last_seen vừa xong" là đang online (login
race 60 s, có test hợp đồng riêng ở `work/admin/test/t7a_contract.js:139-142`). Test cũ chỉ xanh nhờ chi
tiết ngẫu nhiên (trước T4a, tài khoản mới có `last_seen_at` NULL). Sửa fixture cho đúng định nghĩa offline:
`UPDATE characters SET last_seen_at = now() - interval '3 minutes'` trước khi cấp quà → `t7b_ops` **35 PASS**
(`test_ops_after_merge.log`, `test_ops.log`).

## Chưa làm / nghi ngờ

- **Chu kỳ**: đã nối thật sau merge (xem "Sửa theo review" mục 1). Còn lại: (a) đường dẫn trỏ vào file
  KHÔNG tồn tại → `POST` trả **409 và không tạo file** (cố ý: lịch sự kiện là file của game, không dựng hệ
  thứ hai); muốn sửa file khác thì đặt `GAME_EVENTS_FILE` cho CẢ console và game. (b) Sự kiện có `types` mà
  mock chưa có đường cộng tiến độ (nạp, quay hộp, tiêu vật phẩm…) vẫn ghi được nhưng trang hiện **cảnh báo**
  "sẽ đứng ở 0" — muốn chạy thật thì phải model thêm nguồn tiến độ đó (ngoài T7).
- **File lịch sự kiện sai luật NGAY LÚC KHỞI ĐỘNG** thì `activity_store` dừng server (fail fast — chạy với
  lịch rỗng còn tệ hơn). Đang chạy mà file hỏng thì giữ lịch cũ; đã kiểm bằng test (ghi file rác trên đĩa).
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
- **Hoà nhập phía game sau merge T4a**: T7b sửa `work/server` (index.js, admin_notify.js, activity_store.js,
  events_schema.js, 3 handler, state.js) — `delta_audit` (**112 case**, gồm 1 case/sự kiện), `isolation_audit`,
  `check_persist`, `stuck_audit`, `robustness`, `starter_data`, `shape_audit` đều PASS; regress **47/47**
  (`work/tools/reports/T7b/regress_final.log`), console **160 PASS** (`test_admin_run.log`).
- **Ảnh trang Chu kỳ của lượt này**: model của lượt chạy không đọc được ảnh, nên chỉ kiểm bằng DOM (10 sự kiện,
  0 ô tràn thẻ, 54 kind/24 types trong ô chọn). Ảnh `15_chu-ky.png` + `so-sanh_*.png` đã dựng lại; Claude nên
  mở ảnh để soi bố cục thay cho bước đọc ảnh của model.

## Review (Claude, 2026-10-31)
ĐẠT. Kéo master mới; regress 47/47 (`work/tools/reports/T7b/regress_claude_review.log`), admin 160/160. Đã kiểm: thư/giftcode/thông báo/đóng-mở server đi qua đường ghi của game (một chủ ghi), events.json ghi tmp+rename + kiểm schema, game nạp lại không cần restart, merge master có đủ 2 cha.
