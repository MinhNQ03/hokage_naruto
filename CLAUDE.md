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
- Đã xong: 239/239 lệnh client có handler; sweep main scene + popup 0 lỗi JS; luồng PvE, đấu trường, shop, túi, sự kiện chạy được. Lịch sử sửa: `work/QA_REPORT.md`.
- Lỗi đang mở (từ playtest thật): `work/tools/playtest_log.md` — T2 đã kiểm lại toàn bộ (#1–#14 verified, trừ #9 cannot confirm; #15/#16 still broken) và thêm #17–#24 (bộ đếm lượt ải/điểm danh, tổng sao bản đồ, chữ tràn nhãn, ninja+vật phẩm khởi đầu thiếu so với game thật).
- Bảo vệ loại lỗi "con số không đổi": `work/tools/delta_audit.js` (T1c-3) tự liệt kê **mọi** handler hiệu lực qua `work/server/rpc_handlers.js` và bắt mỗi handler đúng 1 nhóm (case delta / READ_ONLY tự kiểm / EXEMPT có lý do) — 268 handler: 95/136/37. Nhóm EXEMPT bị **gọi thật**: trả thành công mà không đổi gì chỉ được phép khi có lý do trong `NOOP_OK`, lý do "chưa model" bị chặn (phải là case errorOnly) → 31 lệnh chưa model nay trả lỗi tiếng Việt, chat/danh sách đen/đội hình lưu thật (`work/server/social_store.js`). Sửa server xong phải `bash work/tools/regress.sh` trước khi commit (báo cáo: `work/tools/reports/T1c3.md`).
- T5a (nhánh `task/T5a-db`): Postgres + tài khoản thật + nhân vật theo (account × server). State handler theo nhân vật nằm trong `S.misc` (`S.miscGet`); state chung theo server nằm trong `work/server/server_store.js`. KHÔNG thêm biến module thay đổi được vào handler: `work/tools/isolation_audit.js` (trong regress) sẽ bắt. Báo cáo: `work/tools/reports/T5a.md`.
- Bảo vệ loại lỗi "kẹt / đứng im" (T3q2): `work/tools/stuck_audit.js` (bước `stuck_audit` trong regress) tự liệt kê mọi lệnh client gửi (thiếu handler = FAIL), mọi cặp `Before*`/`After*`, mọi file `Loading.add` mà không ai xoá, và qua WS bắt **đúng 1 reply** cho từng lệnh (247/247). Phiên trận nằm ở một chỗ: `work/server/fight_session.js` — mọi `After*Fight` phải tiêu phiên của `Before*Fight`, phiên khoá theo player id, rớt kết nối chỉ xoá phiên của người đó (báo cáo: `work/tools/reports/T3q2.md`). Player id là MỘT nguồn duy nhất: id nhân vật trong DB (T5a), `index.js` gắn id đó vào socket khi Login và mọi state theo người chơi (`state.js` `S.misc`, `fight_session.js`, `social_store.js`) khoá theo nó. Cờ `gamePlayer.isFighting` còn treo ở 3 đường kết thúc trận (cướp kho / tháp vô hạn / chiến dịch) — để T4.
- T3q6 (lỗi riêng nền tảng, quét TĨNH): `work/tools/scan_platform.py` + bước `scan_platform` trong `regress.sh` (FAIL khi có mục mới so với `platform_baseline.json`, 225 fingerprint). Đã sửa 3 nhóm: comparator sort trả boolean trong dragonBones (`688b6c0`), parse ngày bằng tách số `NumUnit.toDate` (`19bcba7`), guard `jsb.reflection` ở SettingsView (`3925791`). Giả thuyết `dgb.Cocos2dxFactory` thiếu trên iOS đã bị BÁC BỎ bằng strings của binary app (2 commit đã revert) — bản `src` trong `work/ipa` là chuẩn cho hành vi native, xem `work/tools/reports/T3q6.md` mục "Sửa theo review".
- Việc tiếp theo: T4 sửa #9/#15/#17–#25+ (báo cáo: `work/tools/reports/T2.md`, danh sách mới trong `playtest_log.md`) và T5b (lưu state + ledger) → T3a–T3d chơi phần còn lại; bảng 31 tính năng "chưa model" (nay trả lỗi rõ) nằm trong `work/tools/reports/T1c3.md` mục "Sửa theo review" điểm 3, gộp vào T4. README mục "Tài khoản test" đã cũ (xem T6).
- T4a (nhánh `task/T4a-basics`, báo cáo `work/tools/reports/T4a.md`): sửa 6 nhóm lỗi "người chơi mới" — #25 đổi tên/avatar, #27 exp ninja ở trần cấp, #22/#28/#29 một nguồn state khởi đầu (Naruto/Sasuke/Sakura Lv.1, 2 sách EXP, 12 nhẫn ×30), #42–#45 Hoạt động (`server/activity_store.js`: kind theo `ACTIVITI_TITLE`, tiến độ 0 → `advance()` gọi một chỗ từ `index.js`), #63/#65/#66/#70 box rơi đồ theo bảng `chapter_box`, #69/#80/#32 dạng reply ở màn mở đầu. Bước canh mới trong regress: `shape_audit` (dạng field client đọc) + 6 test `tests/t4a_*.js`. Môi trường riêng: `MOCK_PORT=8902`, `PGDATABASE=ninja_test`, `PGOPTIONS="-c search_path=j5"` — từ T4a `db/config.js` truyền `PGOPTIONS` vào `pg.Pool` (node-postgres không tự đọc).
- Giới hạn chấp nhận: trận cần replay thật (đấu nhóm, liên server, RAID start) báo `ERROR_REPLAYDATA`; dữ liệu mất khi restart server.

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
