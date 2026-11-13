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
- Đầu session: `work/tools/dsh/HANDOFF.md` (phần CUỐI file) + skill `token-lean`. Lịch sử từng việc (T1…T27, J1…J9x): `work/tools/STATUS_LOG.md`, chỉ grep theo mã việc.
- Bug: `work/tools/bugs.md` là nguồn trạng thái DUY NHẤT. Phát hành gần nhất 1.0.5 (+ cập nhật nóng); xem HANDOFF.
- Đang làm: J167 Tranh Bá 2.0 phần SERVER XONG (task/J167-tb2-server) — độ khó 4 Địa Ngục/5 Ác Mộng (mở dần, SetNinjaFightDifficult chỉ giảm), địch d3+tunable, rương d3 ×1,4/×2 vàng+điểm trước VIP, Táo 10150 đợt 5/10/15 (box_id 990001), càn quét mọi độ khó đã thông quan, VIP10 +1 lượt (resetTotal), hasPassCur, 10 tunable ninja_hard.*, apple_exchange.json (kind 130); t_tb2_hard 60/0 + t4c/t11/t70/t20 xanh; CHỜ deploy VPS. Song song: J168 (client nút độ khó 4/5 + ô Táo). Trước đó: J147/T147 XONG CHỜ deploy.
- Giới hạn chấp nhận: trận cần replay thật (đấu nhóm, liên server, RAID start) báo `ERROR_REPLAYDATA`.

## Phát hành — LUẬT CỨNG (người dùng 2/11): sửa lỗi KHÔNG bắt người chơi tải lại
Chọn đường theo nơi đã sửa, đường nhẹ nhất đủ dùng:
1. **Chỉ server/admin** (`work/server`, `work/admin`) → deploy VPS (`work/deploy/update.sh`), server khởi động lại. Không build, không tải.
2. **Client JS/ảnh** (`work/client/src`, ảnh) → CẬP NHẬT NÓNG (`work/tools/hotfix/make.js` + `work/deploy/hotfix.sh`), chỉ áp dụng cho máy đã cài từ **1.0.5** trở lên; 1.0.1–1.0.4 không có cơ chế. Chưa đi qua cập nhật nóng được: `ConfigData.json`, file ngôn ngữ (gói mã hoá), 32 `res_vn/src/Config*.js`.
3. **BUỘC build gói mới, chỉ khi:** đổi engine/native, mã app, tên app, icon, quyền, file không đi qua cập nhật nóng được — hoặc cập nhật nóng chưa dùng được. Lệnh `pack.sh` phải ghi `PACK_BUILD_REASON="lý do"`, hook `.claude/hooks/release_guard.sh` chặn nếu thiếu.
Thay đổi lớn / đổi cấu trúc DB: báo bảo trì trước (admin Thông báo + Đóng/mở server). Mọi đường đều qua regress + click kiểm như cũ, vì lỗi lọt qua tới mọi máy ngay; luôn có cách quay lại bản trước.

## Quy trình
- ★ LAG/CHẬM chỉ trên điện thoại: KHÔNG đoán, KHÔNG tin Chrome — đọc `[trace]`/`[slow]` server từ máy thật trước (khoảng trống giữa 2 lệnh = client bận reply lệnh trước), rồi tìm vòng O(N²) theo dữ liệu người chơi. Quy trình đủ: `work/tools/dsh/LESSONS.md` mục ★ LAG.
- ★ LỖI CHỈ TRÊN ĐIỆN THOẠI / trước mỗi cập nhật nóng: test trên bản GIỐNG MÁY = src gói đã cài (1.0.5) + đè file gói nóng, KHÔNG chỉ cây dev `work/client/src` ; và luôn click ĐÚNG hành động bị báo tới hết trận (T96: tưởng chỉ máy, thật ra server gửi đội thủ thiếu hp ⇒ dev cũng đơ, J130 chưa từng click trận tháp thường).
- KHÔNG tự chế luật game (kể cả khi viết prompt cho DeepSeek): mỗi luật phải dẫn nguồn client/ConfigData/`docs/game_spec`; không có nguồn ⇒ ghi "chưa xác định" và hỏi người dùng. Ví dụ sai đã gặp: "thoát giữa trận = thua" — thật ra thoát chỉ bỏ qua phần xem, trận vẫn tính và được lưu để xem lại.
- Chạy song song (regress_par, nhiều job): KHÔNG có tài nguyên dùng chung theo tên cố định — cổng, schema, kênh NOTIFY (theo DATABASE, không theo schema!), file ghi được (`server/data/events.json`), lock. Lỗi "chỉ đỏ khi song song" = tìm tài nguyên chung trước, không tăng timeout. Chi tiết: `work/tools/dsh/LESSONS.md`.
- Thêm tính năng / đổi chỉ số: đọc `work/docs/design/change_playbook.md` + `stat_pipeline.md` trước.
- Bug kiểu "thất bại"/danh sách trống: skill `ninja-bug-scan`. Chơi thử như người dùng: skill `ninja-playtest`.
- Restart mock: chỉ kill node có cwd `work/server` (`readlink /proc/PID/cwd`). Không `pkill -x node` / `pkill -f`.
- Test qua WebSocket script trước, trình duyệt sau.

## Tìm code: MCP `codebase-memory` (ưu tiên trước grep/Read)
Project: `home-minhnq03-Downloads-game-ninja-te1bbb1-lc3a0m` (repo chính, có thể cũ); code master MỚI NHẤT: `home-minhnq03-Downloads-ninja-worktrees-master`. Index server + `client/src` + tools (phạm vi trong `.cbmignore`), tự cập nhật khi file đổi.
- Tìm lệnh/handler/listener: `search_code` (pattern = tên lệnh, vd `BuyBox`) → ra file + dòng.
- Ai gọi ai / luồng: `trace_path`; xem khung file: `get_file_outline`; đọc đúng hàm: `get_code_snippet`.
- Nếu kết quả lạ hoặc thiếu file mới: `index_repository` với `repo_path` = thư mục gốc dự án (mất ~3 giây).

## Tiết kiệm token
- Dùng bản đồ trên, không `ls -R`/`find` toàn dự án, không đọc file lớn nguyên văn.
- Output test dài: ghi ra file rồi `grep`/`tail`, đừng in hết.
- LUẬT CỨNG: skill `.claude/skills/token-lean` (Claude) + `work/tools/dsh/JOB_PREFIX.txt` (DeepSeek, tự chèn).
- Cuối mỗi việc: thêm 1–3 dòng vào `work/tools/STATUS_LOG.md`, sửa dòng "Đang làm" ở trên. KHÔNG để CLAUDE.md phình lại (> 12 KB là sai).
