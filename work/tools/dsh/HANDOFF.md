# Bàn giao session (2026-11-01 ~10:20) — ĐỌC PHẦN NÀY TRƯỚC
Người dùng: DỪNG Claude tự làm, chuyển việc cho **DeepSeek** (người dùng nạp thêm tiền API). Claude chỉ giao việc + review.

## Đang có
- **VPS 192.206.117.29** (IP truyền qua `NINJA_VPS`, không ghi repo) chạy master `8b307d91`: chọn server thật (?sid=), admin sửa đồ/ninja trên trang Tài khoản, đổi tên Hokage Naruto. Admin: `NINJA_VPS=<ip> bash work/deploy/admin_tunnel.sh` → http://127.0.0.1:8891, tài khoản `hokage_gm` (mật khẩu: `ssh … cat /opt/ninja/.config/ninja-game/admin_owner.txt`).
- Gói `dist/hokage-naruto-1.0.1.apk` + `-unsigned.ipa` (repo chính, build từ `8b307d91`, `work/tools/pack/pack.sh`). Keystore `~/.config/ninja-game/release.jks|pass` — GIỮ.
- **Nhánh `task/T12-chat-arena-beast` (commit `f223c82b`, worktree `~/Downloads/ninja-worktrees/master`) — WIP, regress CHƯA xanh**:
  - chat theo kênh `server/chat_store.js` (test t11g_chat 20/20)
  - bảng hạng đấu trường chung `server/arena_ladder.js` (t11h_arena 18/18)
  - sửa nuôi/nâng sao Vĩ thú `handlers/zzz_beast.js` (t11i_beast 12/12)
  - Nhiều test/audit cũ còn khoá hành vi cũ → **J24**.
- Dữ liệu Hoạt động chép từ 39 ảnh game thật: `work/docs/game_spec/events_screens_20261101.md` → **J25**.

## Job DeepSeek đang chạy (khởi động ~10:40)
- **T12a** flash — clone `~/Downloads/ninja-worktrees/t12a`, nhánh `task/T12a-green`, MOCK_PORT 8972, schema j72, log `work/tools/reports/dsh/T12a.{out,err}` (trong clone).
- **T12b** flash — clone `~/Downloads/ninja-worktrees/t12b`, nhánh `task/T12b-events`, MOCK_PORT 8973, schema j73.
- **T12a** XONG, review đạt, đã merge vào `task/T12-chat-arena-beast` (regress 102/0).
- **T12b2** (làm tiếp T12b, label T12b2) — 4 commit; Claude để `work/tools/reports/T12b.review-pending.md` trong clone t12b: giữ vòng quay Gold/Diamond/Medal chạy như cũ, sửa E.noVip nhận số.
- **T12c** vision (`DSH_MODEL=deepseek-v4-flash-vision-exp`, prompt J26, clone t12c, 8974/j74) — UI đấu trường top 1 + vĩ thú. CHAT đã bỏ khỏi vùng T12c.
- **T12d** vision (prompt J27, clone t12d, 8975/j75) — CHAT trọn vẹn: lưu Postgres, bang/riêng offline/LSV/hô to/share trận/danh sách đen, UI chat.
- Vùng file mỗi job: `owners/T12a|T12b|T12c.allow` (hook chặn). Watchdog: `WATCH_REPO=<clone> bash work/tools/dsh/watch.sh <label> 15`.
- Gộp: fetch từng clone về repo chính (`git fetch <clone> <nhánh>:<nhánh>`) → merge vào `task/T12-chat-arena-beast` ở worktree master → regress → merge master.
- **Người dùng (2026-11-01): merge master xong thì CHƯA deploy VPS, CHƯA đóng gói.** Mở cổng web (bản chơi thử từ master, mock + client + tunnel theo deploy rule: staging trên bản sao DB, giữ tag rollback) để người dùng chơi thử → người dùng báo thêm bug → fix → merge master lần nữa → MỚI deploy VPS + đóng gói, và lần đóng gói đó **NÂNG VERSION** (PACK_VERSION + HOTFIX_VERSION của server cùng số mới, vd 1.0.2).

## Cập nhật ~15h
- T12a: regress 103/0; commit sau 77efd34c (DB guard 65ee5c1d, isolation_audit đếm ngược bbd021f4, báo cáo) CHƯA gộp — gộp khi harness dừng.
- T12b2: đã sửa review lần 1 (vòng quay giữ nguyên, E.noVip số). Claude merge T12 vào T12b (b2de92cc) + đổi owners/T12b.base = 220df026; review-pending lần 2: chạy lại regress, chỉ sửa phần Hoạt động.
- T12c: cce08c00 (bảng xếp hạng top1 trắng: rank = khoá mảng 0) + 8ba052a8 (3 lỗi UI chat — ngoại lệ vùng đã duyệt, T12d được báo).
- T12d: chat lưu Postgres + share trận + danh sách đen + GetChatFightData history "".
- Guard: chặn sửa owners/.claude kể cả bằng shell; kiểm vùng cả lệnh shell ghi file; chặn test thiếu PGDATABASE=*_test.

## Khi gộp T12c: thêm vào work/tools/bugs.md (sau #112) + bảng đếm tổng 114, fixed major 57 / minor 20 / tổng 82
| 113 | Đấu trường → Bảng XH | Bảng xếp hạng TRẮNG + toast "Có lỗi khi hiển thị dữ liệu" (top 1–3 bể): PkRankView lấy khoá mảng làm hạng ⇒ hạng 0 ⇒ thiếu ảnh `pvp_panel_0` | major | 11 | fixed cce08c00 | `reports/T12c/83_rankview.png` (trước), `85_rank_fixed.png` (sau); `tests/t12c_arena.js` |
| 114 | Chat (giao diện) | Tab Thế giới mở ra không nạp lịch sử; nhãn tab Riêng bị ô nhập đè; Hô to ghi "VIP1 trở lên" trong khi cần VIP 12 | minor | 9 | fixed 8ba052a8 | `reports/T12c/101_chat_private.png` → `103_private_final.png`; `tests/t12c_chat.js` |
(Kiểm tên ảnh thật trong reports/T12c/ trước khi ghi — bugs_audit kiểm file tồn tại. Việc hạ tầng: kênh NOTIFY `ninja_admin` dùng chung theo DATABASE ⇒ job song song cùng `ninja_test` nhận delta admin của nhau — đặt kênh theo schema.)

## Sự cố 1/11 12h: test t11i_beast chạm DB thật `ninja` (nhân vật 40, 41 — tài khoản thử không tên) → T12a đã khôi phục từ backup 00:39, Claude kiểm lại khớp. Sửa: ports.testDatabase + db_audit (commit 65ee5c1d nhánh T12a, CHƯA merge — gộp lại khi T12a dừng) + hook chặn test thiếu PGDATABASE=*_test (đã vào mọi clone).

## Giao DeepSeek (thứ tự)
1. `prompts/J24_green_t12.txt` — regress xanh nhánh T12 (không nới luật mới).
2. `prompts/J25_events_screens.txt` — Hoạt động đúng ảnh (types 15 đổi thưởng, nhóm 99, chu kỳ thời gian thật).
Mỗi job: `bash work/tools/dsh/newjob.sh <tên> task/T12-chat-arena-beast` rồi `run.sh` với `_fix_common.txt` + prompt (MOCK_PORT/schema riêng). Review bằng `review.sh` + regress + đọc báo cáo trước khi merge master → deploy VPS (`update.sh`) → `pack.sh all` → thử Waydroid.

## Còn chờ người dùng
- Chụp chi tiết các mục Hoạt động chưa chụp (file spec ghi "chưa chụp bên trong").
- Xác nhận dải NPC đấu trường (BANDS trong arena_ladder.js: top 50 Jounin+1, 51–500 Jounin, 501–2000 Chunin+1, >2000 Chunin; cấp 45 → 10 ở hạng 3000) — người dùng chỉ nói đầu/cuối dải.
- Chat chưa lưu qua restart server (RAM) — nói nếu cần lưu Postgres.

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
- 21:20 Người dùng chọn Onidel TP.HCM 2 GB (Ubuntu 24.04). Khoá SSH: `~/.ssh/ninja_vps_ed25519` (đã đưa public key). Chờ IP → chạy work/deploy (J15 `t9` đang viết).

## Cập nhật ~21:40
- master thêm: T4b, T3q17, T3q35, README (T6 phần chạy/tài khoản), Sound.js trả CRLF. journey 35/35 + multi 51/51 trên server người dùng (`work/tools/reports/TJ/*_user_latest.txt`).
- Đang chạy: J13 `t4c` (Cửu Vĩ = beast_store seed + new_account_audit, 26 commit, sắp xong), J14 `t3q89` (nút chết + chữ/phông; pending: trả CRLF Hero.js + eol_audit), J15 `t9` (work/deploy: install/activate/tls/update/backup + SIGTERM dừng êm).
- DeepSeek còn ~$3,4. Người dùng đang đăng ký Onidel, gặp lỗi form STATE_NOT_FOUND (phía Onidel) — phương án dự phòng SurferCloud HCMC.
- Sau khi có IP VPS: chạy work/deploy theo README của nó với `NINJA_VPS=<ip>` + khoá `~/.ssh/ninja_vps_ed25519`, rồi journey/multi trỏ VPS, rồi T8b đóng gói.
- 23:00 J15 `t9` DỪNG có chủ ý (cổng phát hành: VPS để sau + máy hết RAM, swap 4/4 GB). Clone còn thay đổi chưa commit (CLAUDE.md, TASKS_NEXT, regress.sh, T9.md) — làm tiếp T9 SAU khi qua cổng. Tiếp theo: J17 `work/tools/dsh/prompts/J17_click_verify.txt` (click thật tới cấp 30–40) khi regress master xong.

## Cập nhật ~23:40
- Master có: T4c (bỏ seed, Vĩ thú theo hồn), T3q89 (HUD/nhãn, Claude sửa lại khoá LV + bỏ tự thu nhỏ mọi nhãn), T10 bảng bug
  `work/tools/bugs.md` (112 bug, nguồn trạng thái duy nhất), guard regress (`MOCK_PORT` riêng + `PGDATABASE=ninja_test`,
  chặn 8899), `work/tools/tunnel_gateway.js`, bộ khởi đầu CHỈ Rock Lee (`1f3e529f`, người dùng xác nhận game thật).
- Sự cố 22:47: regress chạy thiếu MOCK_PORT ghi 280 tài khoản test vào DB thật → đã sao lưu
  `~/Downloads/ninja-backups/ninja_before_cleanup_2254.dump` rồi xoá.
- Đang chạy 3 job sửa major (flash, prompt `work/tools/dsh/prompts/_fix_common.txt` + J18/J19/J20):
  `t11a` (chế độ chơi, 8941/j41), `t11b` (ải + ninja, 8942/j42), `t11c` (kinh tế/đấu trường/nhiệm vụ, 8943/j43).
  Mỗi clone có `T11-*.review-pending.md` (kéo master: port_audit + bộ khởi đầu mới). Bang hội #81–#87 chưa giao (RAM).
- Tunnel cho người test ở mạng khác: `node work/tools/tunnel_gateway.js 8085 8899` (cwd work/tools, log
  `work/server/tunnel_gateway.log`) + `~/.local/bin/cloudflared tunnel --no-autoupdate --url http://127.0.0.1:8085`
  (log `work/server/cloudflared_user.log`, URL trycloudflare đổi mỗi lần chạy lại). Admin không đi qua tunnel.
- Cổng phát hành: còn 25 major mở (29 − 4 đã sửa ở t11a/t11c, chưa merge) + click-test tới cấp 30 (J17) chưa chạy.

## Cập nhật ~00:45 (1/11)
- ĐÃ ĐƯA LÊN 8080/8899/tunnel: master 8549141b (tag `deployed-ok-0102`; bản trước `deployed-ok-0101`). Sao lưu DB ngay trước
  khi đổi: `~/Downloads/ninja-backups/ninja_before_deploy_0039.dump`. Kiểm trước khi đưa: regress xanh, dựng thử trên bản sao
  DB thật (schema `stg` trong ninja_test, mock 8960) — tài khoản cũ vào thẳng làng, số khớp DB; tài khoản mới "Được Ninja mới
  — Rock Lee"; journey 36/36 + multi 51/51; sau khi đưa: tài khoản mới qua tunnel = 10070, 13 nhẫn, 0 vĩ thú, journey 36/36.
- bugs.md: **0 major open** (29/29 sửa ở T11a/b/c/d/e/f + Claude). Còn 17 minor + 7 "cần click".
- DeepSeek HẾT TIỀN (0,27 USD → Insufficient Balance lúc ~00:15). Việc tiếp do Claude làm (agent).
- Việc tiếp: cổng phát hành mục "click-test tới cấp 30" (prompt J17_click_verify.txt) → người dùng xác nhận → T9 VPS → T8b gói.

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
  (test `t9_deploy.sh` chạy cả pipeline này trên mock local). Test: **167 PASS**.

## Cập nhật 19:21 (1/11) — PHÁT HÀNH 1.0.2
- master 8c842fd1 (tag `deployed-1.0.2`) đã lên VPS 192.206.117.29 (HOTFIX_VERSION=1.0.2 trong /etc/ninja-game/deploy.env),
  sao lưu DB VPS trước đó: /var/backups/ninja-game/ninja-20261101-111629.dump. Regress song song 122/0.
- Gói: dist/hokage-naruto-1.0.2.apk + -unsigned.ipa (repo chính), SHA256SUMS-1.0.2.txt. Chưa cài thử trên Waydroid/máy thật.
- Gồm: T12 (chat kênh, Vĩ thú, sự kiện), #115 NPC ma Đấu trường, #116 nút Đổi, #117 vào trận thật (client chạy trận,
  bỏ qua giữa trận vẫn tính hết, biên bản xem lại/chia sẻ), #118 quà nạp đầu phải nạp thật (misc.recharge.count từ đơn 'paid').
- Regress song song: `PGDATABASE=ninja_test bash work/tools/regress_par.sh 3` (~6 phút). Kênh NOTIFY theo schema (admin_channel.js).
- Còn treo: J29 chưa click-test Đấu trường bằng mắt (người dùng test trên 8095); J30 prompt shared_resource_audit chưa chạy.
- Bản test web: http://127.0.0.1:8095/index.html (playtest_web.sh, mock 8995, schema playtest trong ninja_test).

## Cập nhật 22:58 (1/11) — PHÁT HÀNH 1.0.3
- master 04b900c4 (tag deployed-1.0.3) lên VPS, HOTFIX_VERSION=1.0.3, timer ninja-purge chạy; sao lưu trước đó ninja-20261101-154658.dump.
- Gói dist/hokage-naruto-1.0.3.apk + -unsigned.ipa, MÃ APP MỚI vn.hokagenaruto.game (cố định từ nay). Đã cài Waydroid.
- Gồm: #119 xem lại trận bỏ qua, #120 thời gian chờ Đấu trường, #121 làm mới shop, #122 ô chọn vật phẩm admin,
  #123 rương sao chương, #124 bạo kích mua vàng, xoá tài khoản (mềm 30 ngày + tự xoá vĩnh viễn), mã app mới.
- Click kiểm J40A/B/C PASS (#116 #117 #119 #120 #121 #118-chưa-nạp #122 xoá TK). Regress cuối: 125/5 khi máy quá tải
  (hết slot Postgres do 3 job chạy cùng) — 5 test chạy lại riêng đều PASS; trước đó bản gộp 127/0.
- ĐANG CHẠY cho 1.0.4: J44 #125 Battle Pass "undefined", J45 #126 thoát trận 2 lần + #127 quy tắc vòng quay,
  J46 #128 admin coi người chơi >5 phút là offline ⇒ mất thay đổi admin (server+admin, KHÔNG cần đóng gói lại).
- J42 còn 9 file chưa commit (dòng #124 trong bugs.md) — gom vào đợt sau.

## Cập nhật 23:47 (1/11) — master fd59dec1 = 1.0.4 CHƯA phát hành (người dùng sẽ giao thêm việc trước deploy/đóng gói)
- Gồm 1.0.3 + #125 Battle Pass undefined (J44), #126 thoát trận 1 lần + #127 khung quy tắc (J45, NỘI DUNG quy tắc
  vòng quay chưa có nguồn — chưa xác định), #128 admin online = có socket (J46). Click kiểm V1/V2 PASS (T13v_V1/V2.md);
  V1 thấy 1 lỗi chữ mới ở Nhiệm vụ ngày (T13v_V1.md §4.1) — chưa có số bug.
- Regress cuối 131/2: `multi` (oracle vàng chưa tính bạo kích #124) + `t3q5_error_text` (ask() khớp reply theo thứ tự,
  lệch khi máy tải) — đều là lỗi CÔNG CỤ TEST, chưa sửa (J48 dừng).
- 23:46 DeepSeek HẾT TIỀN (QUOTA): J47 (bộ công cụ click work/tools/click/) và J48 (regress xanh) dừng, chưa commit gì.
  Prompt: work/tools/dsh/prompts/J47_click_kit.txt, J48 ở scratchpad (nội dung: sửa oracle vàng multi/journey theo
  gold_crit + client WS dùng chung khớp theo func_name cho ~42 file + kiểm tĩnh chặn mẫu pending-theo-thứ-tự).
- Bản test web 8095 chạy master fd59dec1.

## Cập nhật 23:55 (1/11) — PHÁT HÀNH 1.0.4
- master 24fc04ab (tag deployed-1.0.4) lên VPS, HOTFIX_VERSION=1.0.4; sao lưu trước đó ninja-20261101-165040.dump.
- Gói dist/hokage-naruto-1.0.4.apk + -unsigned.ipa (vn.hokagenaruto.game), đã cài Waydroid (đè 1.0.3).
- Bug người dùng báo lúc 23:50, CHƯA làm: "đạt Cứ Điểm xong không nhận được nhiệm vụ Cứ Điểm" (nhiệm vụ ngày/thành tựu
  liên quan Cứ Điểm không được tính) — cần tái hiện + số bug #129. Còn: lỗi chữ Nhiệm vụ ngày (T13v_V1.md §4.1),
  nội dung luật vòng quay #127, regress 2 đỏ công cụ test (J48), bộ công cụ click (J47). DeepSeek HẾT TIỀN.

## Cập nhật 2026-11-07 ~13:00
- Luật token cứng: skill `.claude/skills/token-lean` + JOB_PREFIX luật 9–11; CLAUDE.md 5 KB, lịch sử ở `work/tools/STATUS_LOG.md`. Thư mục chính = detached master.
- Cứ Điểm #163–#166 đã gộp master và ĐÃ deploy VPS 2026-11-07 (9c34805a, migration 0 mới, game+admin OK). Lùi code: `tar xzf /var/backups/ninja-game/code-20261107-060821.tar.gz -C /opt/ninja && systemctl restart ninja-game ninja-admin`.
- Việc mở nhỏ: sửa test t22_mail_hours (ngày kỳ vọng sai theo giờ chạy); bp_no_undefined "+undefined EXP" (T12v) vẫn đỏ. DeepSeek ~$8.

## Cập nhật 2026-11-07 19:00 (người dùng vắng tới 22h, cho phép Claude tự deploy + dọn)
- Đợt 1 trên master (chưa deploy): Liên server phía server (#170), admin #176-#178, vòng quay 3 vòng #179 (36 ô, Hồn Jigen 21050, Mugen Tsukuyomi 21605, tỉ lệ chia đều = chưa xác định), đá/ngọc #181. Chờ J115 (clone j115, task/T36-green) sửa: eol, seed_notown LuckyInfo, t21_admin_secret (bí kíp/ngọc qua thư/giftcode), t3q4 (BuyBox daily 2 + Học viện vàng).
- Đợt 2: clone j109 task/T28d-cross-client = J109 client tự chạy trận + J116 mở CrossServerStatus + J117 màn trống tài khoản mới; gói hotfix work/hotfix-out/vn/1.0.5.10 (chép sang ../hotfix_out rồi work/deploy/hotfix.sh). J111 thuê lính (clone j111).
- Công cụ mới: dsh/supervise.sh (treo/xong không dừng/quá giờ/API), dsh/rerun_on_api_error.sh, dsh/cleanup.sh (chạy sau mỗi gộp), JOB_PREFIX luật 9-12 (DDS, ít lượt, không kill PID đoán).
- 19:45 ĐÃ DEPLOY thêm da7633c1 (thuê lính #180, tag deployed-server-20261107e). Master đã gộp nhánh Liên server client (J109/J116/J117) nhưng CHƯA deploy: regress đỏ t12j [B6] (CD Đấu trường mất sau đăng nhập lại — chỉ có trên master, VPS da7633c1 không bị), check_guards/seed_notown Cross*. J119 (clone j119) đang sửa. Gói hotfix 1.0.5.10 = tập cha của 1.0.5.9 (+2 file crossPK/crossShadow) ở j109/work/hotfix-out; sinh lại từ master trước khi phát (work/deploy/hotfix.sh --dir …). J118 (clone j118) quét loại lỗi handler thiếu trường.

## Cập nhật 2026-11-10 ~00:10 — CHỜ DEPLOY (người dùng chạy sáng 10/11)
master 552d113c = T59–T65 (đã phát hotfix 1.0.6.1 tháp giật). Regress cuối 195/6: còn đỏ sẵn check_persist, delta_audit (g3.js T58),
t58/t4b/t3q2 (chập chờn song song, chạy riêng xanh), seed_notown đã cập nhật baseline (T65b). Click kiểm 2 tài khoản: agent đang chạy,
kết quả xem STATUS_LOG T66 (nếu FAIL thì KHÔNG deploy).
Gồm: T60/T61 lịch sử PvP chốt theo trận client đã xem + người thủ offline/khác server xem lại được; T62 ngọc thủ (client, hotfix 1.0.6.2);
T63 Lôi Đài bảng hạng CHUNG (chuyển dữ liệu 1 lần lúc Login đầu: giữ hạng, trùng ⇒ lực chiến đội thủ cao giữ); T64 một đường online/offline
(admin giữ đường cũ); T65 dựng thẻ đội thủ lúc khởi động. Deploy đổi cấu trúc hạng Lôi Đài ⇒ BẢO TRÌ trước.
Các bước (máy dev, thư mục /home/minhnq03/Downloads/ninja-worktrees/master):
 1. Admin: Thông báo bảo trì ~10 phút + Đóng server.
 2. NINJA_VPS=192.206.117.29 bash work/deploy/update.sh            (tự sao lưu DB trước; xem log '[cards] dựng N thẻ')
 3. NINJA_VPS=192.206.117.29 bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.6.2
 4. Kiểm: ssh ... 'journalctl -u ninja-game --since "5 min ago" | grep -E "cards|dark|ERROR|lỗi" | tail'; vào game xem BXH Lôi Đài.
 5. Admin: Mở server. git tag deployed-server-20261110a + deployed-hotfix-1.0.6.2.
Lùi: hotfix.sh --rollback --to 1.0.6.1; code: tar xzf /var/backups/ninja-game/code-<mới nhất>.tar.gz -C /opt/ninja && systemctl restart ninja-game ninja-admin
(hạng Lôi Đài chung đã ghi DB — lùi code thì bảng chung bị bỏ qua, hạng riêng cũ trong misc vẫn còn).

## 13/11 — Gold Spent + Tranh Bá 2.0 (J167 server đã gộp, J168 client đang chạy)
- Gold Spent: `deploy/events/gold_spent.json` (8d5a1ef2) — VPS: `python3 -I set_recharge_tiers.py gold_spent.json --dry-run` rồi chạy thật.
- Tranh Bá 2.0 server (fed52af0, 0384ffba, 4c6bc39c): độ khó 4/5, tiền rơi **Quyển Trục 10130** (KHÔNG Táo 10150 — quà Đấu Trường Giới Hạn), tunables `ninja_hard.*`.
- Đổi: `deploy/events/apple_exchange.json` kind 130 chu kỳ TUẦN (set_recharge_tiers.py nay nhận cycle/from/to từ spec). Trên VPS dry-run trước, xem kind 130 đang là gì.
- Còn: gộp J168 (đổi chữ "Táo" → "Quyển Trục" ở RuleView), click kiểm, hotfix client + deploy server (người dùng chạy lệnh).
- 13/11 SẴN SÀNG PHÁT HÀNH Tranh Bá 2.0 (master ba9e7bf6): tiền = **Mật Quyển 10040** (Quyển Trục 10130 icon trùng Bí Kíp Ninja). Hotfix `work/hotfix-out/vn/1.0.7.17` = 1.0.7.16 + đúng 3 file expedition (md5 29 file còn lại khớp 1.0.7.16). Regress master 208/33 vs gốc 8d5a1ef2 207/33 — cùng tập đỏ có sẵn, không đỏ mới. Waydroid chưa kiểm được (bộ tải native không nhận phản hồi từ mock máy dev; ufw waydroid0 đã mở).

## 17/11 rạng sáng — DỪNG theo yêu cầu người dùng (đi ngủ). Làm tiếp từ đây.
Đã gộp master (chưa deploy hết — người dùng tự chạy lệnh):
- T277 hoán đổi Gem/Equip (hotfix 1.0.7.56 cho app + web). J280/J280b túi đồ danh sách ảo + kéo trên ô (CHỈ web: `hotfix.sh --web-only`; 1.0.7.57 BỎ, chưa phát app — muốn phát app phải build mới + thử Waydroid). T281 rương Chiến Thuật (BuyBox loại 3): VIP11, 3.000 KC = 6 món (1 rương theo thứ + 5 rương phụ 50038, tunable box.myster_extra_draws=5) — server ⇒ `update.sh`; nhãn "Mua 1 lần nữa" (client, đi cùng hotfix sau).
- J279a server boss đội "Huyết Nguyệt Thảo Phạt" (CoBoss*, t279 83/83) đã gộp master, CHƯA có client ⇒ chưa lộ cho người chơi.
DỞ DANG (clone + nhánh, đều đã commit WIP):
- ~/Downloads/ninja-worktrees/j279b task/J279b-coboss-client (WIP c001321f): 6 màn client (modules/coboss) + lối vào làng; click j279_coboss.js CHƯA chạy hết — kẹt: tab Boss chỉ vẽ thẻ "Mức 1" rồi exception ở vòng tạo thẻ thứ 2 (CoBossHub, quanh CoBossUtil.hit/card). Ảnh: work/tools/reports/T279/shots/ — xấu: chữ trắng trên nền kem, đè chữ BXH/ghế, popup mời nhỏ lệch.
- ~/Downloads/ninja-worktrees/j279d task/J279d-coboss-balance (WIP 32bc28aa): real_coboss.js + real_coboss.json (đội thật realcopy 14/11). Phát hiện: mức 4 đánh lẻ thắng 37,5% > phòng 3 người 12,5% ⇒ đang thêm min_members_diff3=2/diff4=3 + buff Hợp Kích (2 người +10%, 3 người +20%) rồi giải lại diff_hp/atk. Chưa xong.
- Đề sẵn: J279c (làm đẹp + bố cục, model vision) work/tools/dsh/prompts/J279c_coboss_ui_polish.txt; ảnh tham khảo Odyssey ~/Downloads/waydroid_games/ref_odyssey (boss-v2/boss-lobby.png — KHÔNG commit vào repo); phong cách ShinobiV2 (tông tối) trong T278/src/shinobi_raid.js. Đại đội 4–5 người = thiết kế §7 T279_coboss_design.md (làm SAU).
- Đã xin người dùng bộ ảnh "Huyết Nguyệt" (nền sảnh, tranh 5 boss, thẻ độ khó, ghế, nút, popup, tiêu đề) → ~/Downloads/huyet_nguyet_assets/ (chưa có).
BÀI HỌC phải sửa TRƯỚC khi chạy tiếp (người dùng: "dò lỗi lâu… test chưa tối ưu; UI làm nhiều lần không nhanh tốn time token"):
- Job UI dò lỗi bằng chạy cả kịch bản click (đăng nhập + bot + nhiều màn) mỗi lần sửa ⇒ chậm, tốn. Cần: (1) bắt exception client ra log ngay (ClientDiag/console) thay vì đoán; (2) vòng sửa UI dùng ui_live.js hot-eval vào trang đang mở (memory feedback-ui-live-iteration) — chỉ mở màn cần xem, không reload/đăng nhập lại; (3) kịch bản click tách nhỏ theo màn (--only), mock dữ liệu snapshot tĩnh cho màn hub/phòng/kết quả để chụp ảnh không cần chơi cả trận; (4) chỉ chạy trọn luồng 1 lần cuối.
- Job server tốn 37M do test 3 tài khoản chạy lại toàn bộ mỗi vòng ⇒ test nên có chế độ chạy 1 nhóm mục (--only).

## Cập nhật 2026-11-17 13:35 (J287 — master de0e333c, CHỜ `update.sh`)
- Người dùng 13:20: thêm quà "Khung động TOP NẠP #903" vào dòng 184010 ở trang Chu kỳ ⇒ lưu báo
  "sự kiện #409 (id 184010): phần thưởng #8: id 903 không có trong ConfigData.item". ĐÃ SỬA (chỉ server+admin):
  console tách dòng quà id động thành `grant_frame`/`grant_head` của dòng sự kiện khi lưu, đọc file thì hiện
  ngược lại thành dòng quà; nhận thưởng ⇒ `state.ownDynamic` (khung ⇒ misc.framesOwned, avatar ⇒ misc.headsOwned),
  không vào túi; `content` tự thêm "+ Khung động … (vĩnh viễn)". Thư/giftcode/BP vẫn chặn id động (J286).
- Deploy: `NINJA_VPS=192.206.117.29 bash work/deploy/update.sh` (chỉ server+admin, KHÔNG build/hotfix client).
  Sau deploy: admin → Chu kỳ → mở dòng $800 của "Nạp Mỗi Ngày" ⇒ dòng quà #903 hiện sẵn, thêm/bớt/xoá được,
  Lưu không lỗi; xoá dòng quà = bỏ khung ở mốc đó.
- Test: `t287_event_dyn_reward` 23 PASS (chạy `PGDATABASE=ninja_test MOCK_PORT=53931 node work/tools/tests/t287_event_dyn_reward.js`),
  t283 29 / t286 26 / t7b_cycle 26 xanh; t30 82/3 + t164 28/2 = tập đỏ có sẵn (đã so trên code HEAD). Lưu ý: KHÔNG click
  Chrome cho màn admin (t287 gọi đúng `/api/cycle/events` mà nút Lưu gọi) — nếu người dùng muốn ảnh thì chạy
  `CLICK_SLOT=11 node work/tools/click/scenarios/...` sau khi có kịch bản riêng.

## Cập nhật 2026-11-17 14:05 (J288 — master 29755c20, CHỜ update.sh + hotfix 1.0.7.60)
- Người dùng 13:47: "add thành công nhưng không add HÌNH cái khung động vào mốc 800$ ở mục quà sự kiện
  Nạp Mỗi Ngày (mốc 300 có khung Nar bayon thì có hình)". ĐÃ SỬA: id động nằm THẲNG trong `rewards`
  (server nhận, nhận thưởng ⇒ ownDynamic, không vào túi); `Activity.getImage` (hàm vẽ dải ô quà màn Hoạt
  động) trước đây `return null` khi thiếu Config.item[id] ⇒ ô khung mất; `ActiveItem` cũng vậy; web dòng
  >7 quà rơi vào ccui.ScrollView+SCISSOR (J204) ⇒ CẢ DẢI biến mất ⇒ nay thu nhỏ dải cho vừa khung.
- Chạy: `NINJA_VPS=192.206.117.29 bash work/deploy/update.sh` rồi
  `bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.7.60` (đã dựng sẵn, 144 khoá từ gói 1.0.7).
  Sau đó admin → Chu kỳ → Lưu lại chuỗi "Nạp Mỗi Ngày" MỘT lần (file VPS đang chỉ có grant_frame; admin
  nay tự thêm dòng quà 903 khi lưu). Web test build: refresh trang là thấy.
- Kiểm: `t287_event_dyn_reward` 33 PASS; click thật `CLICK_SLOT=12 node work/tools/click/scenarios/j288_event_frame_icon.js`
  6/6 (ảnh `reports/T288/shots/muc_qua_800_co_khung_903.png` — khung 903 chạy animation trong dải quà $800).
  CHƯA thử Waydroid/iPhone (máy thật) — hotfix cần người dùng kiểm 1 máy trước khi phát rộng.
- Còn tồn: icon 10460 (Mật thư xanh) + 60010 (Xương Thú Nhỏ) hiện ô trống trên web build (ảnh res web
  thiếu/khác gói) — lỗi có sẵn, không liên quan J288.

## Cập nhật 2026-11-17 15:35 (J289 giftcode chữ tự gõ — master d73bbb4e, CHỜ update.sh)
- Màn Giftcode: thêm ô "Mã tự nhập" (mỗi dòng / ngăn dấu phẩy hoặc `;`, KHÔNG ngăn bằng khoảng trắng để
  giữ mã có dấu cách); có mã tự nhập ⇒ số mã = số dòng (bỏ qua Số mã/Tiền tố/Độ dài), ô Số mã bị khoá.
  Chữ gì cũng được (kể cả dấu tiếng Việt) nhưng TỐI ĐA 19 KÝ TỰ = `ExchangeView.js:29 setMaxLength(19)`;
  lưu/so khớp không phân biệt hoa-thường. Chặn: lặp trong danh sách (400), đã tồn tại (409), emoji (400).
  Mã ngẫu nhiên hạ trần 24 → 19 (trước đây mã 20–24 người chơi không gõ nổi).
- Test: `t289_giftcode_custom` 13 PASS; `t7b_giftcode` 29 PASS; click thật slot 12
  `scenarios/j289_giftcode_custom.js` 5/5 + ảnh `reports/T289/shots/tao_ma_tu_go.png`.
- Deploy: CHỈ server+admin ⇒ `update.sh` (không cần hotfix client). Gói hotfix 1.0.7.60 (J288, client JS)
  vẫn chờ phát: `bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.7.60`.

## Cập nhật 2026-11-17 17:00 (J290 BXH Nạp theo kỳ + quà top 10 — CHỜ update.sh)
- Người dùng 16:27: "BXH nạp nên reset bao lâu hợp lí + phát quà top ngoài khung (mật quyển, bí kíp) giảm
  dần — top 1 khung + avatar, top 2–3 khung, top 10 mật quyển/bí kíp". CHỐT: chu kỳ **7 ngày** (thứ Hai
  00:00 VN, đổi được ở admin Thiết lập GM `lb_reward.cycle`), hạng 2–3 dùng lại khung **903**, quà hạng
  sửa trong **admin → Quà xếp hạng → tab "BXH Nạp (quà theo kỳ)"`**.
- Lỗi gốc đã sửa: BXH Nạp xếp theo `recharge_total` CẢ ĐỜI ⇒ top 1 giữ vĩnh viễn. Nay xếp theo $ nạp
  TRONG KỲ (`server/lb_period.js` + `leaderboard.topRanked`), chốt kỳ xếp hạng của **kỳ vừa hết**; chữ
  giải thích màn BXH do server gửi ("USD đã nạp trong kỳ (chốt mỗi 7 ngày)") ⇒ không cần hotfix client.
- Quà: hạng 1 = khung 901 + avatar 9004; hạng 2–3 = khung 903; hạng 1–10 = thư Mật Quyển 10040 / Chìa
  khóa vàng 10430 / Bí kíp 100201 giảm dần (mặc định `rank_rewards.NAP_DEFAULTS`, admin sửa được; thêm
  loại quà "Bí kíp" type 13 = ninja_tool). Khung/avatar giữ tới kỳ sau, rớt hạng thì thu hồi (trừ quyền
  vĩnh viễn từ sự kiện $800).
- Kiểm: `t290_lb_nap_ranks` 15 PASS, `t185_lb_reward` 34 PASS (đã viết lại theo luật kỳ), t165 19, t283 29,
  t286 26, t30 82/3 (đỏ có sẵn). Click thật admin 4/4 + ảnh `reports/T290/shots/tab_bxh_nap.png`.
- Deploy: `NINJA_VPS=192.206.117.29 bash work/deploy/update.sh` (server+admin). Client J288 vẫn chờ
  `bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.7.60`. CÒN: tip khung 903 trong client vẫn ghi
  "Nạp đủ $800" — nếu muốn sửa thành "top 1–3 BXH Nạp" thì là việc client (hotfix) riêng.

## Cập nhật 2026-11-17 17:15 (J291 làm tròn giá pack KC — chờ chạy script trên VPS)
- Người dùng: "2.500 KC 24.75$ = 6.188 VND → làm tròn 7k = 28$; 124.75$ = 31.188 → 32k = $128; các gói
  KC lẻ cũng vậy". Luật: LÀM TRÒN VND LÊN bậc 1.000 (1.000 VND = 4$ theo wallet.js) ⇒ giá tròn nghìn VND
  và tròn đô. Script `work/deploy/round_goods_prices.js` (mặc định chỉ category 114 = pack kim cương,
  `--all` cho mọi gói USD, `--ids`, `--mode usd`, `--vnd-step`): ghi `goods_override.price_cents` +
  `recharge_packages.price_cents`, quà CHÉP NGUYÊN từ ConfigData goods_drop (đừng để drops rỗng: mua gói
  sẽ KHÔNG nhận gì). Client hiện giá qua gói GoodsOverride lúc Login ⇒ KHÔNG cần hotfix/build.
- Chạy trên VPS (sau `update.sh`):
  `sudo -u ninja bash -lc 'cd /opt/ninja/work/server && node ../deploy/round_goods_prices.js --dry-run'`
  rồi `... --apply`. Người chơi đăng nhập lại mới thấy giá mới.
- Kết quả dự kiến (ConfigData hiện tại): 3001 24.75→28$ (6.188→7.000), 3002 →128$ (32.000),
  3003 →252$ (63.000), 3004 →500$, 3005 →1.252$, 3006 →2.500$, 3007 →3.752$.
- Kiểm: `t291_round_goods_prices` 16 PASS (dry-run không ghi, apply đúng, quà không đổi, priceOf = 28$ /
  7.000 VND, chạy lại không cộng dồn, "Siêu giảm giá" không đụng).

## Cập nhật 2026-11-17 17:40 (J279b2 — client CoBoss dựng lại: Hub + Phòng chạy được)
- WIP cũ MẤT: clone j279b/j279d bị cleanup xoá, commit c001321f/32bc28aa không còn (fsck+remote trống). ĐÃ
  dựng lại từ đầu hướng A (art sẵn có): `work/client/src/modules/coboss/CoBossHub.js` + nối Files.js +
  lối vào làng thay icon RAID BOSS (`CoBoss.installEntry`, thử lại 0,6/1,8 s). Có: Hub 4 tab, tab Boss
  (`CoBossInfo`, armature `character_<id>` chạy "wait", 4 thẻ độ khó, lượt, Công khai/Riêng, GHÉP NHANH),
  tab Phòng (mã + list), Lời mời, BXH; màn PHÒNG (mã + copy, 3 ghế, vương miện, viền sẵn sàng, chọn ninja
  theo quota, SẴN SÀNG/version, MỜI GUILD, chủ: ĐỔI MỨC/BẮT ĐẦU/MỜI RA, RỜI PHÒNG); popup kết quả gọn;
  nghe push CoBossRoom/CoBossBattle/CoBossInvited (bỏ version cũ), không poll.
- Click: `node work/tools/click/scenarios/j279_coboss.js --slot 12 --shots work/tools/reports/T279/shots`
  = 4/4 PASS (icon làng mở hub; Isobu + 4 mức + lượt 3/10; tạo phòng mã 6 số; log sạch).
- BÀI HỌC/BẪY: cc.Menu chỉ nhận MenuItem ⇒ nút phải bọc Node; `_pending` chặn lệnh mới (báo rõ); tab tự
  gọi list trong render gây kẹt; zhuangPanMenu có thể dựng SAU onEnter ⇒ gắn icon phải thử lại.
- VÒNG SAU: offset armature boss (đang lệch trái khung), skin nút nhỏ, popup mời toàn cục + đếm 60 s,
  màn Luật (RuleVars), replay trận (`CoBossBattle` playAt ⇒ ReplayScene) + bảng sát thương đầy đủ + MVP +
  thưởng từng người, BXH đủ mốc, test 2 người + bot WS như J279b. Brief asset ChatGPT:
  `work/tools/dsh/prompts/J279c_asset_brief_chatgpt.md` — khi có ảnh thì thay frame trong CoBossHub.

## Cập nhật 2026-11-17 17:55 (J279b3 — popup mời + Luật + replay/đếm ngược, click 6/6)
- `CoBoss.installInviteWatcher` gắn ở MainScene.onEnter: hàng đợi CoBossInvited, popup trượt xuống, đếm
  ngược theo expireAt, VÀO (mở hub + CoBossJoin) / TỪ CHỐI (CoBossDecline). Màn Luật `?` dùng RuleVars
  (`cb_*`). Phát trận: `CoBoss.playBattle` (ReplayScene như RaidTeam: countdown playAt, chạy theo frame,
  nút BỎ QUA, hết trận ⇒ finishBattle ⇒ CoBossResult ⇒ bàn kết quả).
- BẪY: `new cc.LabelTTF('')` trả undefined ⇒ dùng ' '; `pct()` bọc 4 tunable coboss vốn đã là % ⇒ in
  2000% (đã sửa rule_vars.js thành 20%/50%/10%/10%). `cc.Menu` chỉ nhận MenuItem.
- Click slot 12: `scenarios/j279_coboss.js` 6/6 PASS + ảnh `reports/T279/shots/` (hub, phòng, luật, popup).
- VÒNG SAU: offset armature boss; test 2 người + bot (tạo phòng → chọn ninja 2 bên → ready → start → replay
  → kết quả khớp CoBossResult + chênh túi); BXH dải thưởng; kết quả đầy đủ (thanh máu chạy, dòng sát thương
  mọc dần, MVP, thưởng từng người); skin nút khi có ảnh Huyết Nguyệt (brief J279c_asset_brief_chatgpt.md).

## Cập nhật 2026-11-17 18:30 (J279b4 — bộ ảnh Huyết Nguyệt + luồng 2 người 8/8)
- Người dùng gửi `~/Downloads/huyet_nguyet_asset_pack_v1` (16 ảnh đúng brief) ⇒ đã chép vào
  `work/client/res/huyet_nguyet/` + thêm `huyet_nguyet` vào `UI_RES_DIRS` (hotfix phát kèm ảnh).
  Hub/Phòng/Luật/Popup/Kết quả dùng ảnh thật (khung 900×475 9-slice cho ghế/popup, banner + chữ đè, tab
  on/off, thẻ độ khó 1..4 + khoá (BẤM THẺ = tạo phòng), nút 3 màu, thanh máu boss co theo %, icon làng).
- BẪY MỚI (ghi LESSONS): `cc.Sprite.create` mới tạo width=0 (texture async) ⇒ scale vô cực; dùng bảng
  SIZES. `cc.Scale9Sprite` capInsets lúc contentSize=0 cũng hỏng ⇒ nút dùng sprite tỉ lệ gốc. ClippingNode
  + DrawNode stencil tô TRẮNG trên web ⇒ không clip, thu nhỏ art. `new cc.LabelTTF('')` = undefined.
- LUỒNG 2 NGƯỜI: `scenarios/j279_coboss_flow.js` 8/8 PASS (bot WS phải CÙNG server_id với A; nâng
  `attr.team_lv`=70 trong DB rồi Login lại; A chọn ninja KHÁC bot để không trùng). Ảnh result/hub/phòng/luật/
  popup trong `reports/T279/shots/`. t279 83/83.
- CÒN: BXH dải thưởng đầy đủ + màn popup mời dùng khung ảnh + chỉnh khoảng cách nhỏ; chưa test 3 người.

## Cập nhật 2026-11-17 18:40 (J279b5 — hoàn thiện client Huyết Nguyệt)
- BXH đủ: danh sách hạng + dòng của mình, khung thưởng dải hạng (đọc cb_rank_*), nút TUẦN NÀY/TRƯỚC.
- Kết quả: thưởng TỪNG NGƯỜI dưới mỗi dòng + tổng sát thương. ĐỔI MỨC chỉ nhảy giữa mức đã mở.
- MỜI BẠN = sao chép mã phòng (server J279a từ chối kind 'friend'; chỉ 'guild') — đừng coi là thiếu.
- Bug server thứ 2 cùng loại pct(): coboss.rank_band2_pct/3_pct đã là % ⇒ sửa 50%/20% (rule_vars.js).
- CHỐT: j279_coboss 7/7, j279_coboss_flow 8/8 (2 người + bot WS), t181 PASS, t279 83/83, es5 OK; ảnh đủ
  trong reports/T279/shots/. 3 người: phần chia ô/size do t279 phủ; nếu cần click 3 người thì thêm bot thứ 2
  (mỗi bot phải có ninja khác nhau — chèn character_heroes).
- J293 (17/11): mua gói/thẻ cộng **exp VIP** = 1$ giá đơn × 25 (`server/vip_exp.js`; ví + admin cấp tay online/offline). Nạp tiền vào ví KHÔNG cộng. Test `tools/tests/t293_vip_exp_recharge.js` 21 PASS; click màn Nạp thấy thanh VIP đổi ngay không reload. Mốc tiền: VIP11 ~50.000đ, VIP13 ~650.000đ, VIP15 ~6,65tr. Deploy: chỉ server/admin ⇒ `update.sh`, không build/hotfix client.

## Cập nhật 2026-11-17 19:25 (J279c — bộ ảnh đợt 2 + kiểm bố cục nút)
- Nhận 2 ảnh tổng hợp (5 boss + 2 ghế + popup + MVP): cắt alpha, chọn boss từ ảnh 2, ghế/popup/MVP từ
  ảnh 1; lưu `res/huyet_nguyet/{boss_1..5,ghe_trong,ghe_sang,popup_moi,huy_chuong_mvp}.png`; SIZES đã cập nhật.
- Hub: boss ảnh thật (fallback armature), phòng: ghế ảnh + đầu ninja trong vòm + ghế xanh khi sẵn sàng;
  popup mời khung ảnh + dim chặn chạm (blockTouch); kết quả: huy chương MVP + thưởng từng người.
- KIỂM BỐ CỤC: `node work/tools/click/scenarios/j279_coboss_layout.js --slot 12` — 6/6 PASS, 0 cặp nút
  giao nhau (đã sửa tab BXH đè ?/X, SẴN SÀNG đè CHỌN NINJA/MỜI BẠN, BẮT ĐẦU sau ghế, nhãn bị ghế che).
- Thêm `CoBoss.preload()` (25 ảnh) 1 lần khi gắn icon/mở hub. Click 7/7 + flow 8/8 + t181 PASS + t279 83/83.
- Art xem nhanh: `work/tools/reports/T279/art_ref/final_assets_v2.png`; ảnh màn: `reports/T279/shots/`.

## Cập nhật 2026-11-17 20:20 (J279d — Chìa sắt: vé vào trận + nguồn kiếm)
- Mô hình lai học Odyssey/Shinobi ("Chìa khóa sắt: N · không giới hạn lượt/ngày") + nét riêng của mình:
  1 Chìa sắt (item 10410 có sẵn) = 1 trận NHẬN THƯỞNG (`coboss.key_cost`); 3 chìa FREE/ngày đếm theo ngày
  (KHÔNG ghi túi, tránh phức tạp persist) + chìa trong túi; KHÔNG có chìa vẫn vào TRỢ GIÚP 10 lượt/ngày
  (`help_daily`) để phòng không trống.
- Nguồn chìa: daily 3 · cứ `key_help_every`=3 lượt trợ giúp +1 · thắng lần đầu mỗi độ khó +`key_first_clear`=1 ·
  BXH tuần top 1–3/4–10/11–50 nhận 5/3/1 (không nhân pct) · giftcode/admin (item 10410).
- Trừ chìa khi BẮT ĐẦU trận (mỗi người; hoàn nếu sim lỗi); create/join chặn khi `chìa<giá && help=0`;
  mode reward/help quyết định ở `prepare()` (không phải lúc trả kết quả).
- Server: `coboss.js` (KEY_SAT_ITEM=10410, tách `plan.pay` free/bag), tunables +`key_cost/key_help_every/
  key_first_clear`, rule_vars `cb_key_*` + sửa `cb_daily_reward` (đơn vị chìa). Client: Hub hiện "Chìa sắt: N
  (túi X + Y free)", Luật điều 2/11, dòng kết quả "trợ giúp (không tốn chìa)", BXH "kèm chìa 5/3/1".
- TEST: `t294_coboss_keys` 11/11 (daily 1 lần, trừ 1 chìa, hết chìa ⇒ help, mốc 3 help +1 chìa, RuleVars);
  `t279` 83/83 (cập nhật ngữ nghĩa lượt→chìa); click 7/7 + flow 8/8 + layout 6/6; t181 PASS.
- Chưa làm: bán chìa trong shop (cần ConfigData ⇒ build mới) — nếu muốn thì mở job riêng.

## Cập nhật 2026-11-17 21:30 (J279h — 3 người + đóng gói hotfix)
- `t295_coboss_three` 18/18: phòng 3 người ô 2+2+1, cùng battleId, mỗi người -1 chìa, túi vàng/KC tăng
  ĐÚNG bằng quà (A 270k/27 · B 346.5k/35 · C 315k/32); chìa không tăng khi thua (không first-win).
- Hotfix thật `1.0.5.61` (base 1.0.5 APK) build OK: 202 khoá gồm CoBossHub + Files/MainScene + 17 ảnh
  `res/huyet_nguyet/*`; CẢNH BÁO sửa `src/Files.js` (tệp khởi động) ⇒ bắt buộc test máy thật trước khi phát.
- Đã thử "bản giống máy" trên web: 1.0.5 src + hotfix + dev res; res trong APK đóng gói cho native nên web
  không tái hiện được (kẹt load 59/526) ⇒ KHÔNG dùng làm bằng chứng máy thật.
- Việc còn lại trước golive: cài 1.0.5 lên Waydroid + trỏ hotfix server (hoặc phát nội bộ 1 người), test
  Hub/Phòng/đánh boss/avatar động/khung động, rồi mới phát.

## Cập nhật 2026-11-17 22:55 (J279i — popup mô tả kỹ năng chữ dài)
- `modules/ninjas/SkillItem.js`: tách `showTips()`; popup rộng ≤430, tự giảm font 20→13, nền ĐỤC
  (LayerColor 255), kẹp trong màn hình (chừa 50px trên cho HUD), z=999999, chữ dài hơn màn hình ⇒
  `ccui.ScrollView` dọc + gợi ý "chạm ra ngoài để đóng"; chạm ngoài popup để đóng.
- Test mới `work/tools/click/scenarios/skill_tips.js` 5/5 (kỹ năng dài thật 141 ký tự + ca siêu dài
  60 câu ⇒ scroll 1.224px); ảnh `reports/T279/shots/skill_tips{,_long}.png`.
- Chỉ client JS ⇒ đi hotfix; nhớ hotfix build lại thì file này nằm trong lớp đè.

## Cập nhật 2026-11-17 23:05 (J279j — build hotfix 1.0.7.61)
- Base `hokage-naruto-1.0.7.apk` (đúng bản đang cài; 1.0.5.61 build trước là SAI base, bỏ).
- Ra `work/hotfix-out/vn/1.0.7.61`: 171 khoá / 13,2 MB; có CoBossHub, SkillItem (popup kỹ năng), 26 ảnh
  huyet_nguyet, 92 file src, Files.js (CẢNH BÁO tệp khởi động).
- Đẩy: `NINJA_VPS=... bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.7.61`.
- Là lớp đè LUỸ KẾ so với APK 1.0.7 ⇒ kèm thay đổi chưa phát của job khác (12 file character Kinshiki,
  các sửa J288/J289/J290…). Muốn gói tối thiểu chỉ Huyết Nguyệt: cherry-pick commit Huyết Nguyệt lên
  tag deployed-1.0.7 rồi build lại.

## Cập nhật 2026-11-17 23:20 (J279k — Waydroid: nhận hotfix nhưng treo hộp thoại)
- Waydroid session bật được; adb connect 192.168.240.112:5555; app test `vn.hokagenaruto.hf2` có sẵn.
- Mock local đúng địa chỉ app: `SLOT=39` → 33900; publish hotfix 1.0.7.2259 (172 khoá) từ /tmp/j209-native/hotfix.
- App mở lên hiện đúng "Đang tải bản cập nhật – bản 1.0.7.2259 (7.3 MB)" ⇒ server hotfix/manifest OK.
- NHƯNG app treo ở hộp thoại: tap/motionevent được dispatch (result OK) mà ảnh không đổi; không bấm được
  Xác nhận ⇒ CHƯA test được UI trên máy. Nghi bản test hf2/AssetsManager trên Waydroid headless.
- Ảnh: reports/T279/waydroid_0*.png (01 logo, 10 cảnh báo cập nhật, 16 treo).
- TRƯỚC KHI PHÁT: test Waydroid GUI/máy thật bấm được Xác nhận, rồi mới hotfix.sh 1.0.7.61.

## DỪNG 2026-11-18 00:15 (J279l — chưa xong, mai làm tiếp)
- Trạng thái: bản test `1.0.7.2265` ĐÃ cài trên Waydroid (log `Hotfix: đã cài 1.0.7.2265`, 107 khoá; ảnh version 2265).
- Trong code đã có: `CoBoss.open` chặn lv<40 (flash + return), nút/tab Hub dùng LayerColor+listener (bỏ cc.Menu),
  lỗi server hiện message thay vì "Đang tải…", bỏ icon RAID trùng; Chrome test: openedAtLv1=false, t279 7/7.
- NHƯNG người dùng vẫn báo: lv1 bấm icon vẫn mở được vào trong và kẹt. CẦN KIỂM ĐẦU TIÊN (mai):
  1) Log `gamePlayer.level` ngay lúc bấm icon trên máy (có thể level=0/undefined ⇒ guard `gamePlayer.level &&` bị bỏ qua).
  2) Xác nhận app thực sự chạy 2265 (đọc `files/hf_vn/version.manifest` nếu có quyền) — pm clear/label có thể đánh lừa.
  3) Nếu vẫn kẹt: kiểm tra `_pending`/`CoBossInfo` error path, và nút X (LayerColor) có nhận touch trong board scale không.
  4) Đường chắc chắn: build lại app test (không hotfix) từ client hiện tại rồi cài sạch.
- Môi trường đang chạy: mock 33900 schema n39 (HOTFIX_DIR=/tmp/j209-native/hotfix), Waydroid session RUNNING,
  tài khoản test character id 1 đã set level 60 (nếu cần test lv1 thì tạo acc mới).

## 18/11 chiều — hotfix 1.0.7.70 (J304 client) ĐÃ BUILD từ ~/Downloads/ninja-worktrees/rel70 (nhánh release/1.0.7.70 = .69 + 2 tệp J304); make.js đã sửa host trần. PHÁT NÓNG: chạy hotfix.sh TỪ rel70 (web dựng từ clone đang chạy). Bản sau: lấy rel70 làm gốc + chép tệp đã sửa, KHÔNG build từ master (Huyết Nguyệt + text skill chưa phát)
- master chứa Huyết Nguyệt CHƯA phát (J279b2…J279l: Files.js, MainScene, CoBossHub, res/huyet_nguyet) ⇒ build từ master = phát nhầm (lặp lại J301).
- Bản tối giản đã dựng: worktree /tmp/claude-1001/rel70 nhánh `release/1.0.7.70` = 29755c20 + toàn bộ tệp của hotfix-out/vn/1.0.7.69 + 2 tệp J304 (CrossPKSetHeroItem.js, RuleText.js) — so manifest với .69: đúng 2 tệp khác.
- KẸT ở địa chỉ: make.js (bản master, J297) với base APK ⇒ packageUrl `http://192.206.117.29:8899` (.69 là `https://hokage-naruto.duckdns.org`) và Cache.js bị ghi `Cache.defaultHotfix = "http://http://192.206.117.29:8899/"` (thừa scheme — LỖI công cụ, mọi bản build từ máy này đều dính); `--server https://…` ⇒ `"http://https://…"`. Chưa rõ .69 được build bằng lệnh nào (STATUS_LOG không ghi). Cần: tìm chỗ make.js chèn defaultHotfix (không thấy chuỗi `defaultHotfix` trong work/tools — tìm "http://\" +" ở bước brand/effectiveTree) rồi sửa để không nhân đôi scheme + dùng https domain; test t14_hotfix.
- J304 server (xu 7v7 + 1v1 cấm) đi riêng bằng update.sh, KHÔNG phụ thuộc hotfix (client gốc đã có biểu tượng 禁 BAN + chữ đỏ ninja bị cấm).

## 18/11 tối — CHỜ DEPLOY: J304 (LSV xu 7v7 + 1v1 cấm) + J310 (gói $800 3008, mốc $799.99) — master c285ba7a
1. `NINJA_VPS=192.206.117.29 bash work/deploy/update.sh` từ worktree master (migration 020 tạo goods_override 3008).
2. VPS: `cd /opt/ninja/work/deploy/events && python3 -I set_recharge_tiers.py single_recharge.json --dry-run` rồi bỏ --dry-run (11 mốc). Dịch id packBuys chỉ chạy khi file đã 11 mốc (thứ tự 1↔2 an toàn).
3. Hotfix 1.0.7.73 TỪ rel70 (chỉ Config.js + ShopStone.js khác .72): `bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.7.73`.
Chưa gộp: J309 (engine nhanh 24-27%, golden 168/168, chưa review), J305 (bậc 8 Tam Vĩ lì đòn), J306, J308b (bỏ WIP).

## 20/11 — ĐÃ PHÁT (người dùng chạy xong): hotfix 1.0.7.83 (J338b + J340 client) + update.sh (J338 tháp + J340 thư LSV) — master 92651ffa
- Hotfix ĐÃ DỰNG ở rel70 nhánh release/1.0.7.83 (= .82 + 3 tệp: RuleText [bỏ dòng SeasonFx J341], NOEndTowerView, NOEndTowerRefreshDlg; so manifest .82 đúng 3 khoá khác).
1. TRƯỚC: `cd ~/Downloads/ninja-worktrees/rel70 && bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.7.83` (server cũ + client mới = nút làm mới Mở Rộng chỉ báo lỗi như cũ, vô hại).
2. SAU: `cd ~/Downloads/ninja-worktrees/master && NINJA_VPS=192.206.117.29 bash work/deploy/update.sh` (ngược thứ tự ⇒ client cũ hiện hộp miễn phí mà server trừ 5.000 KC).
- Bù Hoa Hồng top 1v1 19/11: người dùng ĐÃ chạy send_cs1_rose_comp.js (scp lên VPS) 20/11.
- Rương chưa nhận khi làm mới: giữ như client gốc (onRefresh gốc không kiểm rương) — người dùng chốt 20/11.

## 20/11 09:55 — CHỜ PHÁT 1.0.7.84 (tuyết + Huyết Nguyệt sửa native J347)
1. `cd ~/Downloads/ninja-worktrees/master && NINJA_VPS=192.206.117.29 bash work/deploy/update.sh` (server: season tunables, closeAt, RuleVars)
2. `cd ~/Downloads/ninja-worktrees/rel70 && bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.7.84`
3. Admin Thông số: season.theme=1, season.overlay=1, season.from=20261120, season.to=20261231. coboss.enabled GIỮ 0 tới khi người dùng chơi thử.
- 20/11 11:10: 1.0.7.84 ĐÃ PHÁT (người dùng). CHỜ PHÁT 1.0.7.85: `cd ~/Downloads/ninja-worktrees/rel70 && bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.7.85` (chỉ client; server không đổi). Sau đó người dùng chơi thử boss rồi mới bật coboss.enabled=1.

## 20/11 chiều — CHỜ PHÁT 1.0.7.86 (Huyết Nguyệt bảng chọn ninja/ghế J347n–v) + server master 2255d448 (J347m chuyển chủ, heroInfo.q, J350 nạp đơn cộng dồn)
1. `cd ~/Downloads/ninja-worktrees/master && NINJA_VPS=192.206.117.29 bash work/deploy/update.sh`
2. `cd ~/Downloads/ninja-worktrees/rel70 && bash work/deploy/hotfix.sh --no-web --dir work/hotfix-out/vn/1.0.7.86`
3. Web từ master (54d9f85a: tuyết web DrawNode, lớp tối Sprite không texture): `cd ~/Downloads/ninja-worktrees/master && NINJA_VPS=192.206.117.29 bash work/deploy/hotfix.sh --web-only`
- Web: thanh máu rời người khi bị hút/đẩy — CHƯA tái hiện (MoveTo trên nút nhân vật, thanh máu là con) ⇒ chờ ảnh/clip người dùng. (= .85 + đúng 1 tệp CoBossHub.js; base = dist/hokage-naruto-1.0.7.apk sha 83fcfc49…)

## 20/11 23:00 — J356 Huyết Nguyệt sửa boss (DeepSeek ĐANG CHẠY, mai kiểm tiếp)
- Gốc (đọc DB/log VPS chỉ đọc): KHÔNG có ghi đè máu boss ⇒ mặc định 2k/20k/30k/50k; id38 lv74 solo cả 4 độ khó (best d4 63.614); id42/43 lv40 mỗi người mất 6 lượt reward, 0 thư (<min_share 5%); chủ phòng Start lại sau 24 s ⇒ trận mới đè trận người khác đang xem. Mọi máy đã .86, server coboss.js = 6df1bb64.
- Job: clone ~/Downloads/ninja-worktrees/j356, nhánh task/J356-coboss-fix, đề work/tools/dsh/prompts/J356_coboss_fix.txt (boss kiểu Odyssey nhân hp+atk+def theo độ khó; hiệu chỉnh bằng đội thật work/tools/sim/prod/prod_teams.json — DỮ LIỆU NGƯỜI CHƠI, đã exclude, KHÔNG commit; người yếu = quà trợ giúp + hoàn lượt/chìa (người dùng chốt); nextReadyAt kiểu Shinobi). Nguồn gốc: work/tools/reports/T278/src/ trong clone (= ~/Downloads/waydroid_games/extract).
- Log giám sát: /tmp/claude-1001/-home-minhnq03/6646ecfc-2d32-490f-b2c9-077d52fe9531/scratchpad/J356_sup.log (có thể mất khi reboot) — log thật: j356/work/tools/reports/dsh/J356.{out,err}.
- MAI: 1) `git -C ~/Downloads/ninja-worktrees/j356 log --oneline -8`, đọc reports/J356.md. 2) Nếu dở/ngưng: chạy lại `cd j356 && DSH_EFFORT=high DSH_BUDGET_M=15 DSH_CLICK_SLOT=21 bash work/tools/dsh/supervise.sh $PWD J356 work/tools/dsh/prompts/J356_coboss_fix.txt` (trần 15M cộng dồn theo label — hết trần thì đổi label J356b + đề "làm tiếp"). 3) Claude tự kiểm: bảng số đo máu/thời lượng/ninja chết từng độ khó, chạy t356 + t279/t295/t318/t347, click 2 trình duyệt. 4) Báo người dùng số máu mới TRƯỚC khi phát. 5) Phát: server update.sh (master sau khi gộp) + client CoBossHub qua hotfix TỪ rel70 (không build từ master).
- J355 (điều tra, adc35f2a trong j356) đã gộp sẵn vào nhánh J356.
- 21/11: J356 dừng sau 2 commit (3f507048 máu/nextReadyAt/người yếu, 0de30e4f test), chưa báo cáo. Claude chốt theo Raid gốc Odyssey/Shinobi: MỖI NGƯỜI 1 NINJA (bỏ chia chung 5 ô), cần ≥2 người, hiệu chỉnh d1..d4 = 2/3/4/5 người mạnh. Đang chạy J356b (đề prompts/J356b_coboss_raid_slots.txt, cùng clone j356, label J356b trần 15M). Mai: đọc j356/work/tools/reports/J356.md; nếu dở chạy lại supervise.sh với label J356b (hết trần ⇒ J356c "làm tiếp").
- 21/11 10:40: Claude soát J356/J356b ra 3 lỗi (người góp ít farm quà trợ giúp vô hạn; auto-start bỏ qua nextReadyAt; diff_hp d3<d2) + cột dead sai ⇒ đề prompts/J356c_coboss_logic.txt, chạy SAU khi J356b xong (label J356c).
- 21/11 10:50: tách J356c (lỗi 1 farm trợ giúp + lỗi 2 auto-start) chạy SONG SONG ở clone j356c nhánh task/J356c-coboss-logic (gốc 0de30e4f, cổng 53957, test riêng t356c) ⇒ xong thì cherry-pick vào task/J356-coboss-fix. Lỗi 3 (đơn điệu) + cột dead = prompts/J356d_coboss_monotonic.txt, chạy ở j356 SAU J356b.
- 21/11 11:30: J356b xong (báo cáo J356.md), J356c gộp vào task/J356-coboss-fix + 28f5e081 (Claude sửa thứ tự báo lỗi nextReadyAt); 9 test coboss xanh (t279 83/0, t356 31/0, t356c 16/0…). Đang chạy J356d (đơn điệu + boss đánh đau), label J356d trần 10M.
- 21/11 11:45: J356d xong 23acb8d7 (dãy đơn điệu, diff_atk 1/3/40/60; 9 test xanh) — phát hiện d4 đội 5 mạnh boss 0 đòn (nghi bị khoá khống chế, engine không có miễn khống chế). Đang chạy J356e: boss 2 đơn vị Vĩ thú + Kaguya theo Raid gốc (odyssey_raid.js:6-9), label J356e trần 12M. Khi gộp về master: DỌN commit rác 0f856700 (work/tools/.t*.out, run_t*.log, reports/J356/shots/acc*.json).
- 21/11 12:15: J356e bị supervise giết oan (Claude commit run_par vào clone đang chạy + báo cáo cũ) — đã sửa supervise/stop_job (061f56ac). Gốc xác nhận: d4 5 mạnh boss bị khoá 79%. WIP boss 2 đơn vị lưu de974ae8. Đang chạy J356f (calib song song + hiệu chỉnh d2–d4 + test run_par + click). BÀI HỌC: KHÔNG commit vào clone của job đang chạy.

## 21/11 12:15 — ĐÃ PHÁT J357 (Nhẫn cụ lên sao): server update.sh (061f56ac) + hotfix 1.0.7.87 (rel70 release/1.0.7.87, --no-web)
- J357: Shuriken quỷ tím +1..+5 Công Chakra kẹt 15% (ConfigData) → vá balance_patch 18..30%. J357b: UpgradeNinjaTool trả type 13 (popup thưởng hết văng lỗi; prod 7 lần lerr/10 ngày). Waydroid: tools/reports/native/1.0.7.87.md (Công Chakra 66→68).
- CHƯA: bản WEB chưa dựng lại (web hiện từ master 54d9f85a; dựng từ rel70 sẽ mất bản sửa tuyết web; từ master sẽ kéo theo client T351/T351b) ⇒ người dùng chọn rồi `hotfix.sh --web-only` từ master.
- J357c regress: regress.sh không còn giết mock mảnh khác (chỉ pid nghe đúng cổng), log mock server_<port>.log, test làm chết mock ⇒ FAIL `mock_killed_by:<test>` + bật lại. Thủ phạm đã thấy: t282, t284, t318, t324, t339 (Harness trên MOCK_PORT chung) — cần sửa dùng PORTS.mockPort. probe_j279_steps.js chuyển ra tools/probes/.
- Đỏ có sẵn (cả bản trước J357): t45_engine_node (7), t15e_hero_persist (DB lệch RAM mọi lệnh + SwapHeroGear chưa phân loại), t163, t5b, t_stat_paths (leaderboard/pending_edits/zz_modes/swap_gear chưa vào stat_pipeline).
- 12:40: WEB ĐÃ PHÁT từ master cce43ff0 (`hotfix.sh --web-only`; so trước bằng rsync -n: chỉ Config.js J357 + CoBossHub T351/T351b + dấu cache). Cả 3 nền tảng đã có bản sửa nhẫn cụ. Nhánh rel70 release/1.0.7.88 (= .87 + T351/J350b/web-fix) KHÔNG phát theo yêu cầu người dùng — bản điện thoại sau dựng từ đó, giữ Game.js địa chỉ thật.

## 21/11 13:00 — J356 Huyết Nguyệt XONG, ĐÃ GỘP master 3685ff6b, CHỜ PHÁT
- Gồm: boss 2 đơn vị Vĩ thú + Kaguya (Raid gốc; công tắc coboss.kaguya_enabled), mỗi người 1 ninja + d1 cần ≥2 người (J356b), máu/công/thủ tăng dần theo độ khó (diff_hp 10/11/13/30 × base 100.000; diff_atk 1/3/5/5.5; diff_def 1/1/1.2/1.5), người góp <5% = lượt trợ giúp + hoàn lượt (J356c), khoá trận mới tới khi trận cũ chiếu xong (nextReadyAt, cả tự bắt đầu). 9 test coboss xanh (run_par 51 s).
- PHÁT: 1) server `cd ~/Downloads/ninja-worktrees/master && NINJA_VPS=192.206.117.29 bash work/deploy/update.sh` (DB VPS chỉ ghi đè enabled/team_bonus/full_room/contrib_min ⇒ số mới có hiệu lực ngay). Client cũ .87 chạy được với server mới (đủ 40 biến luật), chỉ chữ luật 1 còn "chơi một mình cũng được".
  2) client: CoBossHub.js master (J356 đếm ngược + chữ luật mới; kèm T351 đã có trên web) — dựng gói nóng từ rel70 (release/1.0.7.87 + CoBossHub.js, hoặc gộp vào release/1.0.7.88 nếu người dùng cho phát .88), Waydroid kiểm, rồi hotfix.sh --no-web.
- Sau phát: đọc log `[coboss]` + misc.coboss.best vài người để so bảng đo J356.md.
- 21/11 13:40: thêm log server Huyết Nguyệt (f02d5315 + commit sau): `[coboss] tran` (mỗi trận: battleMs, nextReadyAt, boss, từng người ninja/sát thương/%/lý do/as_help/quà), `[coboss] tu_choi` (lệnh bị từ chối + câu lỗi, cả autostart), `[coboss] sim loi`, `[coboss] hoan_khoi_dong`. Nhờ log phát hiện + sửa: khoá nextReadyAt dùng nhầm res.ms (CPU) ⇒ chỉ khoá 6 s. Tra trên VPS: `journalctl -u ninja-game --since today -o cat | grep -F '[coboss] tran' | tail`.
- 21/11 13:22: ĐÃ DEPLOY server d2bda481 (Claude chạy update.sh theo lệnh người dùng): J356 đủ + log [coboss] + khoá nextReadyAt theo độ dài trận + Thể lệ bỏ 'đánh 1 mình'. CÒN: gói nóng 1.0.7.89 (rel70 release/1.0.7.89 d9f9fd56) — đang kiểm Waydroid.
- 21/11 ~15:30: ĐÃ PHÁT hotfix 1.0.7.89 cho iOS/Android (rel70 release/1.0.7.89 = .88 + CoBossHub J356; Waydroid PASS overlay 1517 — báo cáo reports/native/1.0.7.89.md; so .87: đúng 4 tệp khác CoBossHub/SeasonFx/ShopStone/NumUnit(web-only), packageUrl https như .87). Bản điện thoại sau dựng từ release/1.0.7.89.
- CHƯA: WEB — Claude bị chặn quyền chạy `hotfix.sh --web-only`; người dùng chạy: `cd ~/Downloads/ninja-worktrees/master && NINJA_VPS=192.206.117.29 bash work/deploy/hotfix.sh --web-only` (client master khác web hiện tại đúng CoBossHub.js J356).
- Bài học Waydroid: dùng waydroid.sh của MASTER (SLOT=39/33900); bản trong rel70 mặc định SLOT=21 ⇒ overlay trỏ cổng 32100 ⇒ app báo "tải lỗi network" và chạy overlay cũ — LUÔN đọc "Phiên bản" ở màn đăng nhập/logcat "Hotfix: bản trong máy X" trước khi kiểm. Máy ngủ ⇒ Waydroid FROZEN ⇒ session stop/start.

## 21/11 tối — J358/J359/J360 ĐÃ GỘP master (f078c9bb), CHỜ PHÁT
- Server+admin: `cd ~/Downloads/ninja-worktrees/master && NINJA_VPS=192.206.117.29 bash work/deploy/update.sh` (LSV 7v7 quà thư, BXH Nạp/Lực chiến, GetLbRewardTable, Bí Vô Cực, balance_patch Oonoki). Trước khi phát: admin → Quà xếp hạng kiểm `cross_7v7_mail`/`lb_nap` KHÔNG có ghi đè cũ (có thì số mới không hiệu lực) — Claude bị chặn đọc DB VPS.
- Client gói nóng (dựng từ rel70 release/1.0.7.89 + đúng các tệp): src/MainScene.js, src/mainCtrl/RuleText.js, src/mainCtrl/Config.js (balance patch), src/modules/losttower/NoEndRewardBoxItem.js, NOEndTowerView.js, res/leaderboard/rw_*.png (13). Kiểm Waydroid (waydroid.sh của MASTER) rồi hotfix.sh --no-web; web --web-only từ master.
- Chưa kiểm: popup quà ở tỉ lệ màn thứ 2; Oonoki buff chưa đo bằng mô phỏng (đọc code: cộng dồn theo instance, giới hạn bởi cd 3 + 10 s).
- Worktree job mới: `bash work/tools/dsh/wt.sh new J### ten` (thưa ~1 GB); dọn: `wt.sh clean --yes`.

## 21/11 tối — ĐÃ PHÁT HẾT (Claude, theo lệnh người dùng)
- Server: update.sh master 6bacf0b9 (J358 LSV 7v7, J359 Bí Vô Cực, J360 BXH Nạp/Lực chiến + GetLbRewardTable, J362 đổi Gem/Equip không chặn bận, balance_patch Oonoki). verify.sh: game chạy, tunnel OK, journey 36/36 (multi FAIL [DB] = guard công cụ chặn DB thật, không phải lỗi).
- Web: hotfix.sh --web-only từ master (có J363 ActiveItem chỉ số bí kíp).
- iOS/Android: hotfix 1.0.7.90 (rel70 release/1.0.7.90 = .89 + 6 src + 13 ảnh rw_*; Waydroid PASS 5/5, reports/native/1.0.7.90.md; J363 chưa bấm được trên Waydroid do mock thiếu quà bí kíp — đã click trên Chrome 8/8). Bản điện thoại sau dựng từ release/1.0.7.90. Lùi: hotfix.sh --rollback --lang vn.
- Regress: 93 đỏ = đỏ có sẵn/chỉ-song-song (so bản cd67aa39, chạy tuần tự từng test: 0 hồi quy). Thông báo đăng nhập: `ADMIN_PASS=… node work/deploy/announce_create.js --spec work/deploy/announces/2026-11-21.json` (cần tunnel admin_tunnel.sh) — CHƯA tạo (thiếu mật khẩu).
- Giáng sinh: work/docs/design/xmas/PLAN.md (+ quyết định 21/11), bước kế: P0 kiểm + sim_economy.py trước 08/12.

## 21/11 khuya — J365/J365b ĐÃ PHÁT server + web, CHỜ gói nóng iOS/Android 1.0.7.91
- Gộp master 36314a78. Server update.sh xong (mua lượt bỏ CD 10p: Đấu trường/Lôi Đài/LSV/ĐT giới hạn; Lục Đạo goods2 6001 100 dòng). Web hotfix.sh --web-only từ master.
- Click kiểm Chrome slot 22: 5/5 PASS (scenarios/j365_*.js, logs ở j365/work/tools/click/logs/22). Regress liên quan 7/8 xanh, t12k C5.10 ngẫu nhiên (đỏ cả master).
- Gói nóng: rel70 nhánh release/1.0.7.91 (ad4f0764 = .90 + 7 tệp J365). make.js chặn vì thiếu reports/native/1.0.7.91.md ⇒ đang chạy kiểm Waydroid. Xong: `cd rel70 && node work/tools/hotfix/make.js --base "/home/minhnq03/Downloads/game ninja tự làm/dist/hokage-naruto-1.0.7.apk" --version 1.0.7.91 --server https://hokage-naruto.duckdns.org && NINJA_VPS=192.206.117.29 bash work/deploy/hotfix.sh --no-web --dir work/hotfix-out/vn/1.0.7.91`.
- Trước khi gói nóng lên: điện thoại vẫn bị chặn ở lượt 51 Lục Đạo (client cũ chỉ có 50 dòng), Tranh Bá/talent/LSV replay chưa đổi; web đã có hết.
- Phụ: res/soundeffect/20963.mp3 404 trong trận 7v7 (chưa xử lý).
- 21/11 ~22:30: ĐÃ PHÁT hotfix 1.0.7.91 iOS/Android (rel70 release/1.0.7.91 ad4f0764; 250 tệp, khác .90 đúng 7 tệp J365). Vượt cổng Waydroid THEO LỜI NGƯỜI DÙNG ("Bỏ qua Waydroid, phát luôn") vì Waydroid kẹt "Loading 0%" sau res/hero_head_kinshiki.plist cả với overlay .90 (1.0.7.1738) đã PASS trước đó ⇒ lỗi môi trường, cần sửa Waydroid (thử khởi động lại máy) trước bản sau. Lùi: hotfix.sh --rollback --lang vn. Bản điện thoại sau dựng từ release/1.0.7.91.
- 21/11 ~23:40: ĐÃ PHÁT WEB J367 (ẩn tab không đứng trận/AFK, không bị out) — gộp master, hotfix.sh --web-only; web có Game.js J367. Chỉ web (code chặn cc.sys.isNative), gói điện thoại không cần. Chưa kiểm Safari.

## 22/11 ~11:00 — J368 ĐÃ PHÁT (server + iOS/Android 1.0.7.92 + web)
- Server update.sh master b03c8370: quà BXH Lực chiến = quà BXH Nạp (7 mốc). Kỳ chốt đầu tiên với quà mới: 00:00 23/11 VN — sáng 23/11 đọc mail `lb_reward_pow_items_2969`/`nap_items_2969` trên prod để xác nhận. "DG NPC" (id 16) là NGƯỜI CHƠI THẬT — giữ nguyên. Kiểm sáng 23/11: CHỈ ĐỌC (BEGIN READ ONLY), không ghi gì DB VPS nếu không có lệnh.
- Gói nóng 1.0.7.92 (rel70 release/1.0.7.92 e04a777a = .91 + Cross3v3View J368b; khác .91 đúng 1 tệp). Waydroid PASS: reports/native/1.0.7.92.md (trận 3v3 thắng trên native). Web --web-only từ master.
- Waydroid kẹt "Loading 0%" ĐÃ TÌM RA GỐC: số bản lớp đè local = HHMM ⇒ bản dựng muộn hôm trước "mới hơn" ⇒ app không tải lớp đè mới. Sửa: waydroid.sh số bản = phút từ epoch; wd_login.sh force-stop trước + exit 3 khi máy > server; wd_remock.sh theo NATIVE_OUT. Lưu ý db.js --slot 39 trỏ schema c39 — mock Waydroid dùng n39, phải ghi rõ `n39.` trong SQL.

## 22/11 chiều — J369 + J370 ĐÃ PHÁT (server 31b32264 + iOS/Android 1.0.7.93 + web)
- J369 Đổi nhanh (types 15): server ReceivedEventAward [15,id,N]; client popup ExchangeQuick (ActiveView.js). J370 popup mời Huyết Nguyệt: cc.Menu setPosition(0,0) + VÀO qua joinByCode.
- Gói nóng 1.0.7.93 (rel70 release/1.0.7.93 25a48865 = .92 + ActiveView + CoBossHub). BỎ cổng Waydroid THEO LỜI NGƯỜI DÙNG (SKIPS.log): app test sinh tài khoản khách mới mỗi lần mở (sau khi phiên j366 xoá dữ liệu app) ⇒ không dựng được nhân vật cấp 40 trong bang. Lần sau: thêm WD_USER/WD_PASS cho wd_login.sh (đăng nhập bằng mật khẩu) — nhân vật n39 id 1 (acc 7) cấp 70, 15 ninja thức tỉnh, trong bang 2 với bot acc 2.
- Waydroid + mock :33900 dùng CHUNG giữa các phiên (j366 từng chiếm) — kiểm `readlink /proc/<pid>/cwd` của tiến trình nghe 33900 trước khi kiểm.

## 22/11 tối — J371 ĐÃ PHÁT (server 834c0900 + iOS/Android 1.0.7.94 + web) — theo lệnh người dùng
- Huyết Nguyệt: mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya — chưa có model Lục Vĩ; bảng `DIFF_LINEUP` coboss.js, mức 7–9 thêm dòng khi có art). Thắng = quà cố định NHƯ NHAU mọi người; thua theo sát thương; BXH theo sát thương. Chìa vàng 0/0/2/3/4/5 (`coboss.reward_gold_key_1..6`, không nhân hệ số). Số mức 5/6 hiệu chỉnh bằng sim đội thật prod (calib371 trong tools/sim/prod, KHÔNG commit).
- Client: thẻ 2×2 cỡ gốc lật trang ◀ ▶/vuốt; Byakugo Sakura 10870 vào cả Tháp mở rộng 4 (ghim Hero.heroLimit7 ở Config.js); replay Huyết Nguyệt nạp model Thông Linh Thú (cuộn Thông Linh Thuật 1401xx → 18003–18005) — hết lỗi setPosition null có từ trước, thú hiện hình.
- Test: coboss 10 bộ 0 FAIL, t371 27/27, t371e (trận thật mức 1→6, 5 người) 81/0, click layout 6/6, Chrome replay mức 6 loi=0. Waydroid PASS (reports/native/1.0.7.94.md, wd_check.sh của J366 chép tạm vào rel70 — chưa merge wd_check.sh vào master).
- Gói nóng 1.0.7.94 = rel70 release/1.0.7.94 738723fa (.93 + 4 tệp). Lùi: hotfix.sh --rollback --lang vn. Web hotfix.sh --web-only từ master.

## 22/11 tối — J372 ĐÃ PHÁT (server cd073e59 + web + iOS/Android 1.0.7.95)
- Tên bang 8→15 ký tự (server). Lượt ĐÃ MUA không CD ở Đấu trường/Lôi Đài/LSV 1v1-7v7-3v3/ĐT giới hạn (live_state.chargeFightCd, misc.dayCounts.bought_*).
- Gói nóng 1.0.7.95 = rel70 release/1.0.7.95 (2c428e94 = .94 + ArenaLimitedView). Waydroid PASS: rel70 reports/native/1.0.7.95.md (để chưa commit — commit báo cáo đổi HEAD ⇒ native-gate chặn).
- wd_check.sh nay ở master, tự đồng bộ công cụ native từ master + dừng nếu thiếu J368 (rel70 từng dùng waydroid.sh cũ ⇒ kẹt Loading 0%).

## 22/11 tối — J373 ĐÃ PHÁT (web + iOS/Android 1.0.7.96) — chat Liên server hiện [S<số>]
- Client ChatContentItemRender: kênh Liên SV hiện nhãn xanh "[S<source_server>]" trước tên (server vốn đã gửi source_server; trước chỉ hiện khi bấm tên). Không đổi server ⇒ không update.sh.
- Test: click t373_lsv_chat_server 6/6 (Chrome slot 43), t12d_chat_channels 40/0, t11g_chat 20/0; t12d_chat_static 1 đỏ có sẵn (trường coboss_* J370). Waydroid PASS: rel70 reports/native/1.0.7.96.md (để chưa commit).
- Gói nóng 1.0.7.96 = rel70 release/1.0.7.96 34cc59c7 (.95 + 1 tệp, 251 khoá). Web --web-only từ master a9add86d. Lùi: hotfix.sh --rollback --lang vn.
- wd_check.sh: ngưỡng màu nút hộp "dữ liệu di động" nới b<130 (trước kẹt 6 phút không bấm Xác nhận).

## 22/11 khuya — J376 ĐÃ PHÁT (web + iOS/Android 1.0.7.97)
- Web lệch màn (Windows: vào game rồi cửa sổ phóng to ⇒ hở đen phải / mất nửa phải): main.js web chốt khung theo tỉ lệ lúc vào (960..1386×640) + SHOW_ALL ⇒ đổi cỡ chỉ co giãn nguyên khung. Probe CDP 7 cỡ: winSize == WINSIZE, click trúng nút, EditBox DOM hết lệch. Web --web-only từ master 94abf930.
- Hướng dẫn kẹt step 11 (user 155, Hagoromo có kỹ năng thiên phú ⇒ ô "+" bước 18 rơi vào icon Susanoo): chạm ô hướng dẫn chốt step 12. Gói nóng 1.0.7.97 = rel70 release/1.0.7.97 bb028e6d (.96 + GameGuide.js, 252 khoá). Waydroid PASS reports/native/1.0.7.97.md (chưa commit). Lùi: hotfix.sh --rollback --lang vn.

## 22/11 khuya — J377 ĐÃ PHÁT (server 26b11042 + web + iOS/Android 1.0.7.98) — theo lệnh người dùng
- Tháp Vô Cực: Bí đỏ ×2 từ tầng 30 (tower_vc.pumpkin_mul_from/pumpkin_mul); vàng + vật phẩm +25%/10 tầng tối đa ×3, KC giữ (tower_vc.reward_*); Chìa bạc từ tầng 30: 1, +1/20 tầng, tối đa 5 (tower_vc.key_*); tầng 201+ lặp chu kỳ 200 (trước rương rỗng). Luật dòng 6-8. t359 74/74, t176 16/16.
- Prod lúc phát: max tầng VC = 26 (2 người). Gói nóng 1.0.7.98 = rel70 release/1.0.7.98 (.97 + RuleText + NoEndRewardBoxItem). Waydroid PASS reports/native/1.0.7.98.md (chưa commit).

## 23/11 ~01:00 — J366 (Lễ Hội Tuyết Trắng + skin Haku) + J374 (Haku làm lại): SẴN SÀNG, CHƯA PHÁT — dừng theo lời người dùng, mai làm tiếp
- Người dùng chốt: **MỞ SỰ KIỆN NGAY** (không chờ 12/12) + **bật skin.enabled cùng lúc**. Mô phỏng kinh tế 41 ngày (tools/xmas/sim_economy.py, DAYS=41): người không nạp vẫn 0% skin (46 lượt/150); người tiêu ít KC (3 Chocolate/ngày) 98% có skin vào ~ngày 37; không có vòng lặp cày lời. Lịch 14 ô tính theo NGÀY ĐĂNG NHẬP nên mở sớm vẫn đúng.
- Nhánh task/J366-xmas-core 86e6f454 (đã gộp master tới J378) + commit trước đó: Đua Tuyết 6 tuần 23/11→03/01 (`race.weeks` thêm 23/11, 30/11, 07/12 — đều thứ Hai); t366_xmas_core ALL PASS (test đọc số tuần từ dữ liệu, chốt bù 4 tuần một lần); t366_race_payout_db 16/16; t374 23/23; sync_patch --check OK.
- Gói nóng: rel70 nhánh **release/1.0.7.99 903a80f4** = .98 + đúng 75 tệp client J366/J374 (11 JS + ảnh xmas/skin/hiệu ứng s1 + atlas skill_ex_kinshiki). Client rel70 .99 khác j366 đúng 4 tệp: main.js (web J378, gói nóng không mang) + InitScene/Game.js/ShopStoneItemRender (master có, điện thoại chưa phát — giữ như .98).
- **Hồi quy CHƯA XONG** (dừng giữa chừng): 159 test đã chạy, 39 đỏ. So lần hồi quy master 21/11 (172 đỏ, mốc kém): 9 test đỏ ở j366 mà master khi đó không đỏ — t12k_shop_refresh, t14b_username_trim, t164_event_group_time, t165_leaderboard, t170_new_gems, t181_rule_vars, t232_kabuto_kimimaro, t356_coboss_fix, t371e_coboss_ladder. CHƯA biết do J366 hay có sẵn trên master (t371e sinh 22/11). Việc đầu tiên mai: chạy RIÊNG 9 test này trên master rồi trên j366 (cùng MOCK_PORT riêng), chỉ sửa cái đỏ ở j366 mà xanh ở master. Log: j366/work/tools/reports/regress_latest_*.txt.
- Còn lại theo thứ tự: (1) 9 test trên; (2) gộp j366 → master; (3) cổng Waydroid 1.0.7.99: chạy wd_check TRONG j366 (mock dùng server của worktree gọi — rel70 server không có J366) sau khi TẠM chép 3 tệp InitScene/Game.js/ShopStoneItemRender từ release/1.0.7.99 vào j366 (bản gốc lưu sẵn ở scratchpad/j366_keep, chép trả sau khi chạy), `--hotfix --preset xmas` + `--preset arena`; ghi rel70 reports/native/1.0.7.99.md (HEAD 903a80f4 + ảnh + PASS, không commit); (4) server update.sh master; (5) gói nóng 1.0.7.99 từ rel70; (6) web --web-only từ master; (7) bật trên prod (người dùng đã cho): server_tunables server_id 0: xmas.enabled=1, xmas.from=20261123 (hoặc ngày phát thực tế), skin.enabled=1 + pg_notify kênh tunables — prod hiện CHƯA có dòng xmas.*/skin.* nào (đọc 23/11 00:22 VN).
- wd_check.sh đã sửa điểm dò hộp "dữ liệu di động" y=622 (master de69b116).

## 23/11 ~09:00 — J366/J366d/J374 GỘP master 1c461eef — CHỜ người dùng cho phép deploy (4)→(7)
- Hồi quy: 9 test nghi vấn — 2 lỗi do J366 đã sửa (t14b miễn fixture t366_race_payout_db; t181 nối skin.limited_aura_*), 7 đỏ sẵn trên master. t12k chỉ đỏ khi 2 lượt chạy chung schema.
- J366d (người dùng 23/11): `xmas.min_lv` mặc định 10 — dưới cấp: XmasInfo phase off (ẩn biểu tượng), từ chối mọi lệnh ghi/vòng quay/gói nạp (trước trừ ví), chưa đếm ngày lịch. Nhiệm vụ ẩn theo cấp mở (Đấu trường 10, Tranh Bá/Cứ điểm 30, Tháp vô tận 60); quà "xong đủ" tính trên nhiệm vụ đang hiện. CHỈ server ⇒ gói nóng .99 không đổi. t366 +20 kiểm ALL PASS; 49 test liên quan j366 == master.
- Waydroid 1.0.7.99 PASS (xmas 6 tab + arena vào trận + khoá cấp min_lv=200 ẩn biểu tượng + cấp 40 thấy 5 nhiệm vụ). Báo cáo rel70 reports/native/1.0.7.99.md (chưa commit). Gói nóng ĐÃ DỰNG: rel70/work/hotfix-out/vn/1.0.7.99 (259 khoá, .98 + 21 khoá đổi/mới).
- Máy reboot xoá /tmp/j209-native: dựng lại APK gốc bằng pack.sh repo chính (NINJA_SERVER=192.168.240.1:33900 PACK_APP_ID=vn.hokagenaruto.hf2) + adb install -r -d.
- Còn: (4) update.sh master 1c461eef; (5) `cd rel70 && NINJA_VPS=192.206.117.29 bash work/deploy/hotfix.sh --no-web --dir work/hotfix-out/vn/1.0.7.99`; (6) web --web-only từ master; (7) prod server_tunables server_id 0: xmas.enabled=1, xmas.from=<ngày phát>, skin.enabled=1 (xmas.min_lv để mặc định 10) + pg_notify tunables.

## 23/11 — J379 BẢO MẬT ĐÃ PHÁT (server = nhánh deploy/j379-only 49a8a896 = J377 + J379) — ★ ĐỌC TRƯỚC KHI DEPLOY
- Code: server/security.js + index.js — chặn lệnh trước Login (trừ Time), chỉ gọi handler thật, WS maxPayload 1MB + 300 gói/10s/socket, /auth body 16KB + 60 lần/phút/IP + tạo TK 20/giờ/IP + khoá 15' khi sai mật khẩu 10 lần, phiên /auth 7 ngày. Bật khi NODE_ENV=production (hoặc SEC_FORCE=1). t379 12/12; tools/exploit_audit.js (332 lệnh × tham số âm/khổng lồ/lẻ/chuỗi: 0 cờ đỏ).
- VPS: SSH chỉ còn khoá (/etc/ssh/sshd_config.d/00-ninja-keyonly.conf — file 99 cũ KHÔNG có tác dụng vì sshd lấy giá trị ĐẦU TIÊN, 50-cloud-init bật mật khẩu); fail2ban jail sshd (5 lần/10' ⇒ cấm 1h); Caddy thêm header nosniff/SAMEORIGIN/Referrer/HSTS 1 ngày, bỏ Server (backup Caddyfile.bak_j379).
- SỰ CỐ: deploy đầu chạy từ master ⇒ kéo J366/J374 (CHƯA PHÁT) lên prod ~20 phút; đã lùi bằng --ref deploy/j379-only + dời 4 tệp xmas sang /root/j366_rollback_*. Không có migration nên không đổi DB.
- CHẶN BẰNG CODE: update.sh nay so với /etc/ninja-game/deployed_rev, liệt kê commit server/admin MỚI và DỪNG nếu thiếu `--ack <số commit>`; dời .js thừa trên VPS sang /root/deploy_orphans_*. Thử bằng SSH_BIN giả: dừng đúng với 16 commit J366/J374.
- Còn: cổng 8899 vẫn mở công khai (3 IP app cũ nối thẳng http) — đóng khi mọi máy đã dùng https domain.

## 23/11 ~09:10 VN — J366 + J366d + J374 ĐÃ PHÁT (theo lệnh người dùng)
- Server: update.sh master b9ef227d (--ack 16; prod trước = deploy/j379-only 49a8a896, J379 có sẵn trong master). Lần 1 HỎNG: kiểm file thừa (J379b) sort theo locale khác VPS ⇒ dời NHẦM 8 file có trong commit (handlers_ext.js…) ⇒ activate dừng ở bước 2, CHƯA restart (game vẫn chạy bản cũ). Đã sửa update.sh (LC_ALL=C + dừng nếu lệch thứ tự) và chạy lại: 7/7 OK, không dời file nào. Thư mục /root/deploy_orphans_1123090657 trên VPS chỉ là bản sao thừa của 8 file đó — xoá được.
- Gói nóng vn 1.0.7.99 (rel70 903a80f4, 259 tệp) đang phát; lùi: `NINJA_VPS=… bash work/deploy/hotfix.sh --rollback --lang vn`. Web --web-only từ master.
- Prod tunables (server_id 0, audit 850–852, actor claude-deploy, pg_notify ninja_tunables): xmas.from 20261212→20261123, skin.enabled 0→1, xmas.enabled 0→1. xmas.min_lv mặc định 10, xmas.to 20270103, shop_end 20270105. Tắt khẩn: xmas.enabled=0.

## 23/11 ~10:10 VN — SỰ CỐ gói 1.0.7.99 thiếu ảnh Lễ Hội trên iOS/Android ⇒ ĐÃ PHÁT 1.0.7.100
- Người dùng báo: biểu tượng Lễ Hội trên điện thoại là chấm tròn xanh (web vẫn đúng). Gốc: rel70 dựng gói bằng make.js CŨ (UI_RES_DIRS thiếu "xmas", "skin_art"; KINSHIKI_FILES thiếu mô hình 10190s1/10191s1 + effect_*s1) ⇒ .99 phát thiếu toàn bộ res/xmas + mô hình skin. Cổng Waydroid PASS vì wd_check dựng lớp đè bằng make.js master.
- Sửa: rel70 release/1.0.7.100 cb76c31e = .99 + make.js master; manifest .100: đủ 50/50 tệp cần (md5 khớp), so .99 chỉ THÊM 53 tệp ảnh/mô hình, không đổi code. Waydroid: biểu tượng đúng ảnh. Đang phát vn 1.0.7.100 (icon_lang.png tải công khai 200). HotfixVersion.compare số ⇒ 100 > 99.
- Chặn bằng code (master 18dc9a02): make.js quét MỌI client/src tìm 'res/<dir>/' (trước chỉ resource.js). Thử với danh sách cũ ⇒ dừng "xmas".
- ★ LUẬT: gói nóng dựng trong worktree phát hành PHẢI dùng tools/hotfix/make.js bản master; cổng Waydroid phải đối chiếu manifest GÓI THẬT, không chỉ lớp đè của Waydroid.
- J380/J380b (master 69b7d1f2): 8 test đỏ có sẵn + 6 test mới đỏ so 21/11 đã xanh (t30,t164,t155,t170,t181,t232,t356,t371e,t45_engine_node golden mới,t239,t287,t325,t23/t233 ports.js k%100). Còn đỏ do môi trường: t233_tb_click (cần Chrome slot 1). J380 có đổi SERVER (rule_vars chữ Huyết Nguyệt mức 5–6 + vendor_sync hiển thị) — CHƯA update.sh, gộp vào lần deploy tới.
- Đã đăng thông báo id 16 (Lễ Hội, tới 03/01). Đã xoá /root/deploy_orphans_1123090657 (8 bản sao giống hệt). /root/j366_rollback_11230156 để nguyên (bản cũ, có trong git).
- Prod 10:00: người chơi đã dùng Lễ Hội (XmasInfo/ClaimDay/ClaimTask/Race), 0 lỗi server, 0 lỗi diag máy khách.
- Hẹn: sáng 30/11 kiểm thư Đua Tuyết tuần 1 (chốt 00:00 T2 30/11). Bảo mật 24/11: cổng 8899 + lb_reward S3 chờ người dùng quyết.

## 23/11 ~14:30 VN — J390 Duyên ra trận v2 + J382 ĐÃ PHÁT (theo lệnh người dùng)
- Server: update.sh master 333d764c (--ack 3: J382 WS 8MB + J390/J390b) rồi 4717218e (--ack 1: J390c chữ ngắn). journalctl 15' sau: 0 lỗi.
- Gói nóng vn 1.0.7.103 = rel70 release/1.0.7.103 (.102 + đúng 4 tệp: Config.js battle_bonds + 3 tệp engine). ★ Config.js lấy từ MASTER (khớp patch server prod) — balance_patch.json trong rel70 CŨ, sync_patch trong rel70 sẽ làm MẤT patch Haku/J374. Web --web-only từ master.
- Cổng Waydroid: reports/native/1.0.7.103.md. wd_check --preset arena chạy lần 2 trên cùng tài khoản bấm trúng BXH (giao diện đấu trường đổi sau trận đầu) ⇒ rc=2 giả.
- Lùi: `NINJA_VPS=… bash work/deploy/hotfix.sh --rollback --lang vn` + update.sh --ref 826979584 (bản trước J382/J390).
- Đo cân bằng: work/tools/sim/j390_duyen.js (trận gương, Δ máu). Còn theo dõi: 1036 Jinchuuriki hoàn hảo dao động (−7 / +22), 1031 Senju ở phẩm 7 sát mốc trên.
- 23/11 ~14:50 J390d ĐÃ PHÁT: server 5c57e00a + gói nóng vn 1.0.7.104 (rel70 release/1.0.7.104, 3 tệp: Config.js, BAG, BM) + web. Kiểm phủ trận thật `work/tools/sim/j390_cover.js --mirror 1`: 47/47 duyên có tác động. Sửa: ulti chính đi qua BAG:321 (trước chỉ móc BU ⇒ duyên ulti không nổ); 1012 ai tung ulti cũng tiếp nộ người kia; 1018 ai ngã trước người kia nhận buff; 1047 mỗi 4s +nộ khi cả 2 sống. wd_check: OK đặt tên đội chỉ chạm khi hộp hiện (nền tối). Waydroid PASS reports/native/1.0.7.104.md.

## 24/11 ~12:30 VN — J401 Duyên (phẩm thấp nhất + trigger "đòn trúng") ĐÃ PHÁT (theo lệnh người dùng)
- Server: update.sh master f4d6cdc0 (--ack 1; prod trước 478d646d = J400). journalctl 30': 0 lỗi.
- Gói nóng vn 1.0.7.112 = rel70 release/1.0.7.112 (.111 + đúng 4 tệp: Config.js battle_bonds, BattleManager, BAG, FriendshipLookPopup; md5 công khai khớp). Web --web-only từ master.
- Cổng Waydroid: reports/native/1.0.7.112.md — trận Đấu trường chạy trọn, 0 crash/JSERR. wd_check --preset arena ra rc=2 GIẢ khi thắng trước giây 9 (tài khoản wdtest mạnh hơn đối thủ).
- Lùi: `NINJA_VPS=… bash work/deploy/hotfix.sh --rollback --lang vn` + update.sh --ref 478d646d.
- Theo dõi: 7 nhóm "hit" (1004/1023/1025/1033/1034/1040/1042) — sim gương margin thấp vì thành viên chết sớm ít đòn; chờ phản hồi người chơi để chỉnh số trong balance_patch.json.

## 24/11 ~15:30 VN — J402 tuyết chạm hết lag + Huyết Nguyệt 7/8 khó lại: ĐÃ PHÁT (theo lệnh người dùng)
- Server: update.sh master 8fb5e59e (--ack 1; prod trước f4d6cdc0 = J401). Tunables coboss.diff_hp_7=300 atk_7=16, diff_hp_8=330 atk_8=17 (mặc định code; prod không ghi đè). Trần diff_hp 300→1000.
- Gói nóng vn 1.0.7.113 = rel70 release/1.0.7.113 (.112 + XmasHub.js, SeasonFx.js, Player.js, res/xmas/tap_{burst,spark,trail}.plist). Web --web-only từ master. Cổng Waydroid reports/native/1.0.7.113.md.
- Sim Huyết Nguyệt: tools/sim/j402_cob.js (phòng thật theo log [coboss] tran; --replay playAt:diff:cid-hid,... chạy lại đúng seed; --boost). Dữ liệu tools/sim/prod/prod_teams_1124.json (chép chỉ đọc, KHÔNG commit). Sim từ bảng DB YẾU hơn prod ~×1.3 (chạy lại đúng seed vẫn lệch: pid 25 prod 3.6–4.5 tr, sim 1.5) ⇒ luôn hiệu chỉnh --boost cho khớp kết quả prod trước khi cân.
- Lùi: `NINJA_VPS=… bash work/deploy/hotfix.sh --rollback --lang vn` + update.sh --ref f4d6cdc0.
- Theo dõi: log [coboss] tran mức 7/8 sau phát (tỉ lệ thắng, thời gian). Chưa đổi luật thưởng: thắng ⇒ ai sát thương > 0 cũng đủ chìa vàng (J371) — người dùng quyết có đặt sàn % sát thương cho mức ≥7 không.

## 24/11 ~21:15 VN — J403 + J405 + J406: ĐÃ PHÁT (theo lệnh người dùng)
- J403 web đen màn (vòng khung ném lỗi ⇒ rAF chết): CCBoot._recoverLoop + CCEventManager try/finally + Game.onLoopError (ClientDiag ferr, lỗi kéo dài tự tải lại). Test t403.
- J405 web sập "Out of Memory" (người chơi Brave pid 21: 188 ảnh ≈ 919 MB sau 18 phút): DragonBonesNode.texGC (LRU 256 MB) + WebMem (âm thanh LRU 48 MB, van heap, ClientDiag k:"mem" mỗi 10 phút). Test t405 13/13 + click j405_web_mem_fight (trận thật, ải 2 hết giờ cả khi tắt dọn ⇒ không do J405).
- J406 Thiền Chakra (quà online): server online_gift.js + data/online_chakra.json + tunables online.enabled/min_lv; client OnlineGift.js, nút DƯỚI nút Nạp (người dùng chọn). Test t406 49/49, Waydroid nhận Ấn/Bí Ấn PASS.
- Phát: server update.sh master a09ce4b3 (--ack 3) · gói nóng vn 1.0.7.114 rồi 1.0.7.115 (rel70 release/1.0.7.115, cổng reports/native/1.0.7.115.md) · web --web-only từ master.
- Theo dõi: `journalctl -u ninja-game | grep -E '"k":"(mem|ferr)"'` (bảng bộ nhớ web + lỗi vòng khung), lệnh OnlineTick/OnlineClaim.
- Lùi: hotfix.sh --rollback --lang vn (về .113) + update.sh --ref cfa237f0.

## 25/11 — J408–J414 CHỜ DUYỆT PHÁT
- Gói nóng 1.0.7.116 đã dựng: `rel70` nhánh release/1.0.7.116, `work/hotfix-out/vn/1.0.7.116` (428 tệp), cổng `reports/native/1.0.7.116.md` PASS.
- Server: `update.sh` từ master, `--ack` = số commit server/admin kể từ deployed_rev 5eae92c9 (đều là J408–J414).
- Thứ tự phát: gói nóng TRƯỚC, server SAU. Sau đó đăng thông báo trong game (trần 5 trận thắng, mức 7+ miễn khống chế).
- Sau khi phát, đọc log `[coboss] tran` mức 7–9 (sim dốc theo máu: ±8 máu đổi 70%→35%). Chỉnh bằng admin tunables, không cần phát lại.
- ✅ ĐÃ PHÁT 25/11 (người dùng duyệt): gói nóng vn 1.0.7.116 (434 tệp, rel70 release/1.0.7.116) · server update.sh d9b87126 (--ack 15) · web --web-only từ master · thông báo game #17 (notice tới 02/12) + #18 (marquee tới 28/11). Discord: bài update-2511 + build-ninja (J416) chờ người dùng chạy post_content.py bằng token.
- Theo dõi: log [coboss] tran mức 6–9 (mục tiêu phòng top 67/45/27/10%) + `coboss_rwin` trần 5; lệch ⇒ chỉnh tunables bằng admin.
- ✅ J417 25/11 (người dùng duyệt): WEB --web-only từ master 2c1825f2 (gom refresh ghép bí kíp + hộp đen ClientDiag k:"bb"). Gói nóng native CHƯA phát (CompoundView/Player/Netty có lợi cho máy, cần cổng Waydroid). Kiểm: journalctl -u ninja-game | grep "\"k\":\"bb\"" ; trace UpgradeSecret push=N rồi không [login] lại ngay = hết lỗi.
- ✅ 25/11 (người dùng duyệt): server update.sh bb32cc71 (--ack 1) = J419 CD Liên server 1v1/7v7 ngăn riêng cross1v1/crossDark (trước dùng chung arena/dark từ J114) · web --web-only J418 (chữ chạy hẹn giờ mồ côi ⇒ ferr mỗi khung ⇒ tự tải lại; lerr lúc chưa nối gửi bù). Gói nóng native cho J417/J418 CHƯA phát. Lùi server: update.sh --ref 103da48b.

## 25/11 ~15:45 VN — J420 (port Shinobi/Odyssey) ✅ ĐÃ PHÁT (người dùng duyệt)
- Nội dung: Young Tsunade 10790 / Young Orochimaru 10800 mở skill_id_10 (30795 1.41/1.41, 30805 var_2 0.81) · Kamui Shuriken+ 30755 1.41 nhốt 8s · Susanoo Sasuke: sát thương thật = đòn thường thức tỉnh 10031 (installAwakenSkill) 0.91→1.39 (Lv40 178%), 20036/30036 hiển thị 1.39 · vòng quay medal nút Skip (port Shinobi r0009).
- Gói nóng vn 1.0.7.117 = rel70 release/1.0.7.117 (.116 + Config.js + LotteryView.js; manifest chỉ 2 khoá đổi md5). Cổng reports/native/1.0.7.117.md. ★ hotfix.sh tự đẩy web từ rel70 ⇒ đã phát lại web --web-only từ master (giữ J417/J418).
- Server update.sh f62de763 (--ack 2; prod trước 1e516612). journalctl: 0 lỗi.
- Thông báo game #19 (notice tới 02/12) + #20 (marquee tới 30/11). Discord: bài `update-2511b` trong ~/discord_setup/post_content.py — người dùng chạy `python3 post_content.py --ping update-2511b`.
- Kiểm: tools/sim/j420_check.js (đếm chiêu + đọc hệ số trận thật), click scenarios/j420_lottery_skip.js 9/9.
- Lùi: hotfix.sh --rollback --lang vn (về .116) + update.sh --ref 1e516612.

## 25/11 ~16:35 VN — J421 + J422 ✅ ĐÃ PHÁT (người dùng duyệt)
- J421 Tháp mở rộng 11–14 lên 250 tầng (port Shinobi): rows_add chapter/chapter_npc 201–250 (tools/balance/j421_tower250.py), phẩm 15→17, cấp ×(339150/56525)^(1/50) ≈ +3,65%/tầng. BattleAI (client+server): chiêu khoá vùng khi phe kia chết hết ⇒ target null (trước: undefined.getCurPosition chết vòng khung, web tải lại — có cả ở tầng 200 cũ).
- J422 Đấu trường cấm chọn: quà ngày chốt theo tunable `arena.mail_hour` (prod 21) thay 00:00, bỏ điều kiện ≥3 trận; ảnh chụp bảng hạng lúc chốt lưu trong server_state limitedArenaBoard.snap (offline nhận đúng hạng 21:00; sang kỳ thứ Hai không chụp nhầm bảng mới); nhân vật kiểu cũ (không mailVer) phát nốt quà 00:00 rồi chuyển v2. Lượt đấu vẫn reset 00:00. Chữ Thể lệ mục 5 + chân màn đổi theo.
- Gói nóng vn 1.0.7.118 (rel70 release/1.0.7.118: Config.js, BattleAI.js, ArenaLimitedView.js) · web --web-only từ master · server update.sh 2c683c8b (--ack 2). journalctl 0 lỗi.
- Kiểm: click j421_tower250 15/15, j422_limited_rule 4/4, t422 16/16, t68/t179/t265 xanh; cổng reports/native/1.0.7.118.md. Đỏ có sẵn (cũng đỏ ở master): t15e, t29b, t3q2, t3q4, t159, t18_hide, t_stat_paths.
- Theo dõi: 21:00 tối nay — thư "Quà ngày Đấu Trường Cấm Chọn (chốt 21:00)" (mail source limited_arena_rank); server_state limitedArenaBoard có snap.day = hôm nay.
- Lùi: hotfix.sh --rollback --lang vn (về .117) + update.sh --ref f62de763.
- Discord: bài `update-2511c` (Tháp 250 + Đấu trường cấm chọn 21:00, 1.0.7.119) trong ~/discord_setup/post_content.py — người dùng chạy `python3 post_content.py --ping update-2511c`.

## 25/11 ~19:00 VN — J421b (CHƯA PHÁT, chờ người dùng)
- Tầng 201–250 Tháp mở rộng rương rỗng (J421 thiếu box_drop). Commit 9092929c: rows_add.box_drop +800 (Shinobi), bù 1 lần lúc Login (zz_modes.compensateTowerEx, thư "Bù thưởng Tháp Mở Rộng tầng 201+", cờ misc.j421bComp). t421b 14/14.
- Phát: server update.sh 9092929c + gói nóng vn 1.0.7.120 (rel70 release/1.0.7.120, chỉ Config.js). Theo dõi journalctl "[j421b]".
- t265 đỏ: test còn kiểm luật cũ (00:00, <3 trận) — cập nhật test theo J422 (việc riêng).
