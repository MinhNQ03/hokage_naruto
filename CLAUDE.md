# Shinobi Saga (Ninja Rebirth) — bản test local trên trình duyệt

Client game iOS (cocos2d-html5 3.12) chạy trên Chrome + mock backend Node. Mọi thứ trong `work/`.
Chi tiết chạy game: `work/README.md`. Không sửa `bản_test.ipa`, `work/ipa/`.

## Bản đồ nhanh (đọc cái này thay vì quét thư mục)
- `work/server/index.js` (150 dòng): HTTP `/auth` + WebSocket :8899, `{func_name, params}` → `{func_name, data}`, lỗi đưa lên `pkg.error`.
- `work/server/handlers/*.js`: handler theo mảng, nạp theo thứ tự tên file (`z_seed_*`, `zz_*`, `zzz_*` ghi đè sau cùng). Sửa handler → tìm bằng `grep -l "TênLệnh" work/server/handlers`.
- `work/client/src/` (505 file JS, 6 MB): source game. Đừng đọc cả file; `grep -n` tên lệnh/listener rồi `sed -n` đúng đoạn.
- `work/decoded/res_vn/res/ConfigData.json`: config thật (id vật phẩm, hero, shop, drop). Rất lớn — chỉ truy vấn bằng `jq`/python, không cat.
- `work/tools/`: công cụ test (`cdp_run.js`, `sweep*.js`, `scan_*.py`, `check_*.js`). Ảnh/log `flow*`, `scn_*`, `*.out` là output cũ, bỏ qua.
- Không bao giờ quét `work/decoded/`, `work/ipa/`, `work/venv/`, `work/client/frameworks/`, `work/client/res*` (hàng GB).

## Trạng thái hiện tại (cập nhật khi xong mỗi việc)
- **ĐỌC TRƯỚC: `work/tools/dsh/HANDOFF.md`** (bàn giao session: nhánh đang chạy, việc tiếp theo).
- Đã xong: 239/239 lệnh client có handler; sweep main scene + popup 0 lỗi JS; luồng PvE, đấu trường, shop, túi, sự kiện chạy được. Lịch sử sửa: `work/QA_REPORT.md`.
- Lỗi đang mở (từ playtest thật): `work/tools/playtest_log.md` — T2 đã kiểm lại toàn bộ (#1–#14 verified, trừ #9 cannot confirm; #15/#16 still broken) và thêm #17–#24 (bộ đếm lượt ải/điểm danh, tổng sao bản đồ, chữ tràn nhãn, ninja+vật phẩm khởi đầu thiếu so với game thật).
- Bảo vệ loại lỗi "con số không đổi": `work/tools/delta_audit.js` (T1c-3) tự liệt kê **mọi** handler hiệu lực qua `work/server/rpc_handlers.js` và bắt mỗi handler đúng 1 nhóm (case delta / READ_ONLY tự kiểm / EXEMPT có lý do) — 268 handler: 95/136/37. Nhóm EXEMPT bị **gọi thật**: trả thành công mà không đổi gì chỉ được phép khi có lý do trong `NOOP_OK`, lý do "chưa model" bị chặn (phải là case errorOnly) → 31 lệnh chưa model nay trả lỗi tiếng Việt, chat/danh sách đen/đội hình lưu thật (`work/server/social_store.js`). Sửa server xong phải `bash work/tools/regress.sh` trước khi commit (báo cáo: `work/tools/reports/T1c3.md`).
- T5a (nhánh `task/T5a-db`): Postgres + tài khoản thật + nhân vật theo (account × server). State handler theo nhân vật nằm trong `S.misc` (`S.miscGet`); state chung theo server nằm trong `work/server/server_store.js`. KHÔNG thêm biến module thay đổi được vào handler: `work/tools/isolation_audit.js` (trong regress) sẽ bắt. Báo cáo: `work/tools/reports/T5a.md`.
- T7a (nhánh `task/T7a-admin`): GM console `work/admin/` — `node work/admin/server.js` → http://127.0.0.1:8890 (bind loopback), đăng nhập `admin_users` (scrypt + cookie HttpOnly, vai trò viewer/gm/owner, tạo owner bằng `node work/admin/create_admin.js`). Trang: Tổng quan, Tài khoản (tìm/chi tiết theo server/ban/đặt lại mật khẩu), Tiền & Thể lực (delta vàng/đá/thể lực/VIP/cấp, bắt buộc lý do), Lịch sử (ledger/audit/error_log). Hợp đồng với game: nhân vật **offline** → 1 transaction ghi `characters` + `ledger source='admin'` + `admin_audit_log`; nhân vật **đang online** → KHÔNG ghi `characters`, chỉ ghi hàng đợi `admin_pending_changes` + `pg_notify('ninja_admin')` mang đủ delta (kind/ref_id/delta/reason/audit_id) để game tự áp vào state RAM rồi ghi DB+ledger (phần game làm ở bước hoà nhập sau T5b; nhánh này KHÔNG sửa `work/server/index.js`). Migration `002_admin.sql` + `003_admin_pending.sql`. Test: `PGDATABASE=ninja_test node work/admin/test/run.js` (158 PASS) + `test/shots.js` + `test/compare.js` → `work/tools/reports/T7a/` (ảnh + ảnh so ảnh mẫu + log). T7b chưa làm (menu gắn nhãn T7b). Báo cáo: `work/tools/reports/T7a.md`.
- Bảo vệ loại lỗi "kẹt / đứng im" (T3q2): `work/tools/stuck_audit.js` (bước `stuck_audit` trong regress) tự liệt kê mọi lệnh client gửi (thiếu handler = FAIL), mọi cặp `Before*`/`After*`, mọi file `Loading.add` mà không ai xoá, và qua WS bắt **đúng 1 reply** cho từng lệnh (247/247). Phiên trận nằm ở một chỗ: `work/server/fight_session.js` — mọi `After*Fight` phải tiêu phiên của `Before*Fight`, phiên khoá theo player id, rớt kết nối chỉ xoá phiên của người đó (báo cáo: `work/tools/reports/T3q2.md`). Player id là MỘT nguồn duy nhất: id nhân vật trong DB (T5a), `index.js` gắn id đó vào socket khi Login và mọi state theo người chơi (`state.js` `S.misc`, `fight_session.js`, `social_store.js`) khoá theo nó. Cờ `gamePlayer.isFighting` còn treo ở 3 đường kết thúc trận (cướp kho / tháp vô hạn / chiến dịch) — để T4.
- T3q6 (lỗi riêng nền tảng, quét TĨNH): `work/tools/scan_platform.py` + bước `scan_platform` trong `regress.sh` (FAIL khi có mục mới so với `platform_baseline.json`, 225 fingerprint). Đã sửa 3 nhóm: comparator sort trả boolean trong dragonBones (`688b6c0`), parse ngày bằng tách số `NumUnit.toDate` (`19bcba7`), guard `jsb.reflection` ở SettingsView (`3925791`). Giả thuyết `dgb.Cocos2dxFactory` thiếu trên iOS đã bị BÁC BỎ bằng strings của binary app (2 commit đã revert) — bản `src` trong `work/ipa` là chuẩn cho hành vi native, xem `work/tools/reports/T3q6.md` mục "Sửa theo review".
- T5b (nhánh `task/T5b-persist`, trên nền merge `9b912ed`): sau MỖI lệnh đổi state, `work/server/db/persist.js` ghi MỘT transaction (characters + items/equips/heroes đã đổi + ledger) theo hàng đợi riêng từng nhân vật, **sau khi đã trả lời**; lệnh `{error}` không ghi; `/__shutdown` chờ ghi xong. Ledger ghi mọi thay đổi gold/stone/sp/điểm/cấp/exp/item/equip/tool/hero/guide với before/after. Nhân vật bị **người khác** đổi (thư/quà/đấu trường/bang hội) ghi qua `persist.editOther`/`markDirty` + registry `S.onlineState`; bước `check_persist` (regress) liệt kê mọi handler chạm nhân vật khác (hiện 0 file) và chặn handler tự viết DB; bước `persist_bench` giữ `capture()` < 2 ms/lệnh (túi đầy 0,92 ms). Tài khoản mới giống nhau tuyệt đối (`DEFAULT_NAME`, migration `002` bỏ `UNIQUE(server_id,name)`), `MOCK_RESET=1` xoá dữ liệu DB `*_test`. Test `work/tools/tests/t5b_persist.js` (54 kiểm tra, có restart thật), bằng chứng trong `work/tools/reports/T5b/`. Báo cáo: `work/tools/reports/T5b.md` (kèm "Sửa theo review").
- Việc tiếp theo: T4 sửa #9/#15/#17–#25+ (báo cáo: `work/tools/reports/T2.md`, danh sách mới trong `playtest_log.md`) → T5c (tải/ổn định) → T3a–T3d chơi phần còn lại; bảng 31 tính năng "chưa model" (nay trả lỗi rõ) nằm trong `work/tools/reports/T1c3.md` mục "Sửa theo review" điểm 3, gộp vào T4. README mục "Tài khoản test" đã cũ (xem T6).
- Giới hạn chấp nhận: trận cần replay thật (đấu nhóm, liên server, RAID start) báo `ERROR_REPLAYDATA`; trạng thái chung của server (chat thế giới, cấp bang, bộ đếm phòng raid) vẫn mất khi restart (state nhân vật thì đã lưu Postgres).
- Đặc tả TSa (nhân vật và kinh tế) xong: `work/docs/game_spec/INDEX.md`, oracle `work/tools/spec/oracle.js` (79 case PASS), lệch mock = bug #25-#41 ở `work/tools/playtest_log.md`; báo cáo `work/tools/reports/TSa.md`.
- Đặc tả TSb (chế độ/hằng ngày/sự kiện) xong: 9 file mới (đấu trường+bóng tối, boss/RAID, học viện, cứ điểm/kho báu, tranh bá, săn bắt+thí luyện, chinh phục, nhiệm vụ/thức tỉnh, bang hội) + `hoat_dong.md` mục 6; mục TSb trong `INDEX.md`; oracle `work/tools/spec/oracle_modes.js` (42 case PASS); lệch mock = bug **#42-#99** ở `playtest_log.md`; báo cáo `work/tools/reports/TSb.md`. Không sửa code game.
- Hoạt động thiếu sự kiện (người dùng báo): mock dùng `kind` 1-4 ∉ 54 kind của `ACTIVITI_TITLE` (`zz_events.js:44-54`) ⇒ 4 thẻ chính rỗng; `process` còn gán sẵn (#42, #43).

## Quy trình
- Bug kiểu "thất bại"/danh sách trống: skill `ninja-bug-scan`. Chơi thử như người dùng: skill `ninja-playtest`.
- Restart mock: chỉ kill node có cwd `work/server` (`readlink /proc/PID/cwd`). Không `pkill -x node` / `pkill -f`.
- Test qua WebSocket script trước, trình duyệt sau.

## Tìm code: MCP `codebase-memory` (ưu tiên trước grep/Read)
Project: `home-minhnq03-Downloads-game-ninja-te1bbb1-lc3a0m`. Index server + `client/src` + tools (phạm vi trong `.cbmignore`), tự cập nhật khi file đổi.
- Tìm lệnh/handler/listener: `search_code` (pattern = tên lệnh, vd `BuyBox`) → ra file + dòng.
- Ai gọi ai / luồng: `trace_path`; xem khung file: `get_file_outline`; đọc đúng hàm: `get_code_snippet`.
- Nếu kết quả lạ hoặc thiếu file mới: `index_repository` với `repo_path` = thư mục gốc dự án (mất ~3 giây).

## Tiết kiệm token
- Dùng bản đồ trên, không `ls -R`/`find` toàn dự án, không đọc file lớn nguyên văn.
- Output test dài: ghi ra file rồi `grep`/`tail`, đừng in hết.
- Cuối mỗi việc: cập nhật mục "Trạng thái hiện tại" ở trên (1–3 dòng), để session sau không phải dò lại.
