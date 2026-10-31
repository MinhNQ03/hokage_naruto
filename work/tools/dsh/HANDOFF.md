# Bàn giao session (2026-10-31 ~16:15) — đọc file này đầu session mới
DeepSeek HẾT TIỀN (QUOTA) → Claude tự làm bằng agent song song (memory: feedback-takeover-on-quota). Nếu người dùng nạp lại thì quay về `work/tools/dsh/run.sh`.

## Trạng thái nhánh (merge vào master bằng worktree `~/Downloads/ninja-worktrees/master`)
- master đã có: T0, T1, T1b, T1c, T1c3, T2, T8a, T3q6, T3q2 (+ docs). Thư mục chính đang detached ở master; mock 8899 + static 8080 chạy code master.
- `~/Downloads/ninja-worktrees/t5` nhánh `task/T5a-db`: T5a XONG + đạt (cô lập dữ liệu 43/43, regress 23/23). Agent đang: merge master vào (hoà id FNV của T3q2 với id nhân vật DB) rồi làm **T5b** (lưu DB sau mỗi lệnh + ledger + test "restart xong không gặp lại tutorial"). Kiểm: `git -C ~/Downloads/ninja-worktrees/t5 log --oneline main/master..HEAD`, báo cáo `work/tools/reports/T5b.md`. Chưa merge vào master.
- `~/Downloads/ninja-worktrees/tsa` nhánh `task/TSa-spec-economy`: đặc tả nhân vật/kinh tế + `work/tools/spec/oracle.js` (agent Claude đang làm). Báo cáo `work/tools/reports/TSa.md`.
- `~/Downloads/ninja-worktrees/tsb` nhánh `task/TSb-spec-modes`: đặc tả chế độ/hằng ngày/SỰ KIỆN + `oracle_modes.js` (agent đang làm). Bug riêng `work/tools/reports/TSb_bugs.md`, index `INDEX_TSb.md` — gộp vào playtest_log.md / INDEX.md khi merge.
- Agent bị dừng giữa chừng (hết hạn mức) → vào clone, xem `git status`/log, giao agent mới làm tiếp từ đó.
- Review mỗi nhánh: `bash work/tools/dsh/review.sh <branch>` + chạy regress (MOCK_PORT riêng) + đọc báo cáo; ghi `## Review` vào báo cáo; fetch từ clone: `git -C "<main>" fetch <clone> <branch>:<branch>` rồi merge ở worktree master.

## Cập nhật 16:20 (hết hạn mức Claude 5h)
- TSa: XONG (8 commit, oracle.test 79/79, bug #25–#41 trong playtest_log.md) — CHƯA review/merge. Gốc 3 lỗi người dùng: không EXP book (#28), exp kẹt ở upg_exp-1 (#27, state.js:168), đổi tên = CreateRole ok() (#25, g1.js:48), đồ khởi đầu theo config khác game thật (#22/#29).
- T5a: XONG + đạt; agent đang merge master + làm T5b thì bị DỪNG do hạn mức → vào `t5`, xem `git status`/log, giao agent mới làm tiếp (merge master, T5b).
- TSb: bị DỪNG giữa chừng (đang làm đấu trường) → giao agent mới làm tiếp từ commit cuối + file chưa commit.
- DeepSeek: hết tiền. Model mới DeepSeek "V4.1-Flash-1017" — khi người dùng nạp tiền, probe bằng `DSH_MODEL=<id> bash work/tools/dsh/run.sh probe "..."` (harness cho id lạ đi qua dạng text-only).

## Việc tiếp theo (thứ tự)
1. Review/merge TSa, TSb, T5a+T5b.
2. Dựng **server ổn định cho người dùng** từ master (cổng + DB riêng, agent không restart) — người dùng mất tiến trình vì agent restart mock 8899.
3. **TJ** — hành trình người chơi mới (ưu tiên cao nhất, xem TASKS_NEXT.md), dùng đặc tả TS làm đáp án. Lỗi người dùng báo: ninja không lên cấp, không đổi tên, vật phẩm khởi đầu sai, Hoạt động thiếu sự kiện, vào lại gặp lại tutorial (do RAM + restart; T5b sửa).
4. T3q1/T3q4/T3q7/... (9 loại lỗi người chơi, skill ninja-bug-scan), T4, T5c, T7 admin, T8 đóng gói `hokage-naruto-1.0.1-unsigned.ipa` + `.apk` (Waydroid test).

## Cập nhật ~17:30 (session mới, DeepSeek đã nạp $10)
- Model: API chỉ còn `deepseek-flash` (= V4.1-Flash, chữ+ảnh) và `deepseek-v4-pro`; id cũ `deepseek-v4-flash` / `-vision-exp` đều chạy vào deepseek-flash. Job chơi thử dùng id `deepseek-v4-flash-vision-exp` để harness cho gửi ảnh. run.sh: mỗi job một DSH_HOME (`~/.dsh-worker/jobs/<label>`).
- TSa đã merge vào master; nhánh đã merge bị xoá.
- Đang chạy: J1 (`t5`: hoàn tất merge master + T5b, MOCK_PORT 8901), J2 (`tsb`: TSb phần còn lại), J3 (`tj`, vision: hành trình người chơi mới trên 8899 chỉ ghi bug + journey.js, tìm gốc lỗi "Naruto hiện Cửu Vĩ đầu game"). Prompt: `<clone>/.dsh_prompt_J*.txt`.
- Guard chặn `git merge` kể cả merge master vào nhánh task → Claude tự `git merge main/master` trong clone khi review (Claude không được sửa hook).
- Sau J1: merge T5 vào master → server người dùng chạy với DB thật → giao T4a sửa cơ bản (#25 đổi tên, #27/#28 exp, #22/#29 đồ khởi đầu, Hoạt động thiếu sự kiện, Cửu Vĩ) theo bug J3 ghi.

## Cập nhật ~18:45
- master có TSa, TSb, T5a+T5b (regress 30/30). Server người dùng (thư mục chính, detached master bb709d3) chạy với DB thật `ninja`, log `work/server/mock_user.log`. Restart: `/__shutdown` rồi `cd work/server && nohup node index.js > mock_user.log 2>&1 &`.
- Đang chạy: J3 `tj` (vision, hành trình người mới trên 8899), J4 `t7` (admin + hoà nhập phía game, cổng 8903, schema j7), J5 `t4a` (sửa lỗi cơ bản #25/#27/#28/#22/#29/#42-45/#63-66/#69/#80, cổng 8902, schema j5).
- Cách cô lập DB cho job song song: không tạo được DB mới (role ninja không có CREATEDB) → mỗi job một schema trong `ninja_test`: `PGDATABASE=ninja_test PGOPTIONS="-c search_path=jN"`.

## Cập nhật ~19:10
- master có thêm T7a (admin). Server người dùng: mock 8899 (pid trong `ss -ltnp`), admin http://127.0.0.1:8890 (tài khoản owner ở `~/.config/ninja-game/admin_owner.txt`, chmod 600, không in ra). Server người dùng KHÔNG có `/__shutdown` (chỉ MOCK_TEST=1) → restart: kill đúng PID có cwd `work/server`, rồi `nohup node index.js > mock_user.log 2>&1 &`; admin: `cd work/admin && nohup node server.js > ../server/admin_user.log 2>&1 &`.
- Schema riêng cho job: `PGOPTIONS="-c search_path=jN,public"` (citext ở public).
- Chạy job: LUÔN gọi `run.sh` của chính clone (`<clone>/work/tools/dsh/run.sh`) — run.sh lấy repo theo vị trí file, gọi bản của master là job chạy trong master.
- Cửu Vĩ (người dùng báo): GỐC THẬT là `beast_store.js` mở sẵn mọi Vĩ thú cho Naruto 10020 ở tài khoản mới (thẻ Naruto có nhãn "Cửu", #35) — J13 `t4c` đang sửa. (Kết luận cũ của J3 "nền intro" chỉ là phần phụ: nền dragonbones ở trận intro là của game gốc.)
- Đang chạy: J5 `t4a` (sửa lỗi cơ bản), J6 `tj` (TJ giai đoạn 2: click thật phần còn lại, 5 tài khoản song song, cày lên mở tính năng).

## Cập nhật ~20:15
- master đã có: TSa, TSb, T5a+T5b, T7a, T4a, T7b, TJ (journey/multi/grind), T3q4, T5c. Server người dùng (thư mục chính detached master) 8899 + admin 8890 chạy bản mới nhất, DB `ninja` có 3 server S1/S2/S3.
- Đang chạy: J9 `t3q17` (T3q1 văng game + T3q7 vật phẩm về túi; có nhận xét pending: công cụ trình duyệt phải đọc `EventDispatcher._listenerErrorCount`), J11 `t4b` (vision: #105 tutorial kẹt, #106/#107/#108/#17/#109/#110 + journey/multi vào regress + cổng test suy từ MOCK_PORT), J12 `t3q35` (T3q3 kẹt trạng thái + T3q5 báo lỗi sai, chỉ WS).
- Lỗi môi trường đã biết: `t7b_server.js` trên master dựng mock ở 8908 cố định → FAIL khi J11 chạy; J11 đang sửa (suy cổng từ MOCK_PORT). Chạy riêng: `T7B_MOCK_PORT=8941 T7B_ADMIN_PORT=8942 PGDATABASE=ninja_test node work/tools/tests/t7b_server.js`.
- RAM máy ~2 GB trống: tối đa 2 job dùng trình duyệt cùng lúc.
- Còn lại sau các job trên: T3q8 nút chết, T3q9 chữ/phông/màu (cần trình duyệt), T6 docs/README, rồi T8 đóng gói `hokage-naruto-1.0.1-unsigned.ipa` + `.apk` (Waydroid). Chờ người dùng quyết: giữ nền Cửu Vĩ ở trận intro (game gốc) hay đổi sang `bg_1002`.
- 21:10 Người dùng chọn thuê VPS VN 12–32 USD/tháng (khuyên 2 vCPU/4 GB, 123HOST/SurferCloud). Chờ IP + SSH key → T9 (TASKS_NEXT) rồi T8b đóng gói trỏ VPS.

## Cập nhật ~22:30 (J15 `t9` — nhánh `task/T9-deploy`)
- **T9 XONG phần viết sẵn, chờ IP VPS**: `work/deploy/` (install.sh, activate.sh, update.sh, backup.sh,
  restore.sh, tls.sh, common.sh, systemd/*, README.md). Báo cáo `work/tools/reports/T9.md`, bằng chứng
  `work/tools/reports/T9/`. Test: `bash work/tools/tests/t9_deploy.sh` (131 PASS/0 FAIL/1 SKIP shellcheck)
  + `work/tools/tests/t9_sigterm.js` (trong regress). Đã sửa thêm: game server bắt SIGTERM/SIGINT →
  `persist.flush()` (chờ cả lần ghi phát sinh khi dừng) rồi thoát; `admin_notify.stop()` trả kết nối
  LISTEN (trước đó `pool.end()` treo, tiến trình không thoát); `MOCK_HOST` (mặc định 127.0.0.1).
- Dọn luôn flaky của `t5b_persist.js` (đọc Postgres trước khi lần ghi Login của B/C xong): thêm
  `waitPersistIdle()` qua `/__metrics`.
- Việc tiếp theo: có IP VPS → `bash work/deploy/update.sh --host root@<IP> --admin-user gm1`, kiểm theo
  README mục 3 (journey/multi/load_test trỏ IP, đo ping), rồi T8b đóng gói trỏ địa chỉ VPS/tên miền.
- Lưu ý môi trường: `work/server/node_modules` đang bị git theo dõi nhưng `.gitignore` có `dist/` nên
  thiếu `pg-protocol/dist`, `pg-cloudflare/dist` → worktree mới `require("pg")` lỗi; phải chép bù từ
  worktree khác (2 thư mục bị gitignore nên `git status` vẫn sạch). VPS không ảnh hưởng (update.sh không
  giải nén node_modules, activate.sh chạy `npm ci --omit=dev`).
- **Sửa theo review T9 (NINJA_VPS + khoá triển khai)**: VPS đã thuê Onidel TP.HCM 2 GB Ubuntu 24.04;
  `update.sh` nhận địa chỉ qua biến `NINJA_VPS` (không có IP nào trong repo) và tự dùng khoá
  `~/.ssh/ninja_vps_ed25519` (`IdentitiesOnly=yes`); `install.sh` bước 10/12 tắt đăng nhập SSH bằng mật
  khẩu (`PermitRootLogin prohibit-password`, `PasswordAuthentication no`), giữ khoá cho root để
  update.sh chạy, có chốt `sshd -t` + chỉ bật khi `/root/.ssh/authorized_keys` đã có khoá; README đổi
  sang `NINJA_VPS=<ip>` + `-i $SSH_KEY`. Test `t9_deploy.sh` nay 130 PASS (có ca chạy THẬT nhánh đẩy code bằng ssh giả + kiểm cấu hình bằng systemd-analyze/pg_settings). Khi có IP:
  `NINJA_VPS=<ip> bash work/deploy/update.sh --admin-user gm1`.
- **Review T9 điểm 2**: VPS thật là Onidel **Singapore** 1 vCPU / 2 GB / 20 GB, Ubuntu 24.04 **hoặc 26.04**
  (install.sh đọc `/etc/os-release`, có đường lùi Node/Postgres), mục tiêu 3 server × 100 người → Postgres
  chỉnh lại cho 1 vCPU (`max_connections 40`, `shared_buffers 256MB`, `work_mem 2MB`, tắt parallel, jit off).
  Thêm `work/deploy/verify.sh`: từ máy dev mở SSH tunnel tới cổng game + Postgres của VPS rồi chạy
  journey.js → multi.js → load_test.js (`LOAD_BOTS=100 LOAD_SERVERS=3`, 3 phút, không restart/không ngắt
  socket), lấy RSS/CPU/load của VPS qua ssh, **FAIL nếu p95 ≥ 200 ms**; `--dry-run`, `--quick`, `--self-test`
  (test `t9_deploy.sh` chạy cả pipeline này trên mock local). Test: **158 PASS**.
