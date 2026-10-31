# T5c — Tải và ổn định (450 người chơi, 3 server, Postgres)

Nhánh: `task/T5c-load` (tách từ `master`: T5a/T5b — state theo nhân vật trong Postgres, persist sau
mỗi lệnh; T7a — admin).
Commits: `ee5ebbf` đo đạc (/__metrics, độ trễ persist, PGAPPNAME, MOCK_LOG_CMDS) · `27b9b11` sửa túi
trộn bộ đồ khởi đầu khi đăng nhập lại · `299de36` sửa treo khi đăng nhập đồng thời (cạn pool) ·
`270de44` băm mật khẩu bất đồng bộ · `7885fd7` load_test + 3 công cụ đo + 2 test hồi quy ·
`c14e67c` regress: auth_latency + load_smoke · (commit báo cáo: xem `git log`).

## Môi trường (riêng job này — không đụng 8899/8890/8080/8904, không đụng DB `ninja`)

```
MOCK_PORT=8905  PGDATABASE=ninja_test  PGOPTIONS="-c search_path=j8,public"  MOCK_TEST=1
```
Lưu ý khi clone mới: repo có commit `work/server/node_modules` nhưng `.gitignore` có luật `dist/` nên
THIẾU `node_modules/pg-protocol/dist` (27 file, 204 KB) → `pg` không nạp được, mock không khởi động.
Job này đã chép thư mục `dist` từ worktree khác; trên máy mới chạy `cd work/server && npm install`
(hoặc khôi phục `pg-protocol/dist`) trước khi start mock. Task này không commit `dist` (dependency).

`node db/migrate.js` dựng 18 bảng của 5 migration trong schema `j8` (kiểm: `schema check: 18 bảng
của migration đều nằm trong j8`). DB test dùng chung với job khác nên số `pg_stat_activity` toàn DB
có cả kết nối của họ (báo cáo ghi rõ hai con số: pool CỦA mock và toàn DB).

## Đã làm

### 1. `work/tools/load_test.js` — người chơi thật, không phải ping rỗng

Mỗi bot là một NGƯỜI CHƠI: đăng ký tài khoản thật qua `POST /auth?api=signup`, mở WS, `Login`
(server 1/2/3), đọc `PlayerInfo`/`BagInfo`/`ArenaInfo` như client, rồi lặp các lệnh thường gặp với
nhịp 0,5–2 s ngẫu nhiên:

| Nhóm | Lệnh | Ghi chú |
|---|---|---|
| Ải | `ChapterInfo`, `BeforeFight`, `AfterFight` | ải lấy từ `chapter` trong ConfigData; chỉ đánh khi đủ thể lực |
| Túi | `UseItem` (sách EXP), `BagInfo` | bot tự học số sách từ reply, không bắn bừa để tạo lỗi giả |
| Shop | `BuyBox` (vàng/KC), `BuyGoods2` (KC→vàng, KC→thể lực) | mua thể lực khi hết, như người chơi thật |
| Hằng ngày | `SignIn`, `MessageInfo` | điểm danh 1 lần/bot |
| Xã hội | `Chat`, `LsvChatSend` | nội dung tiếng Việt |
| Đấu trường | `MatchFighters`, `ArenaFight`, `ArenaInfo` | đối thủ NPC 900001–900005 |

Số đo (ghi `work/tools/reports/T5c/`): p50/p95/p99 theo TỪNG lệnh; lỗi tách **bất thường** / **hợp lệ**
("Không đủ thể lực", "Hôm nay đã điểm danh rồi"…); RAM tiến trình mock; pool Postgres của mock +
`pg_stat_activity`; độ trễ hàng đợi persist (chờ trong hàng đợi / chờ client pool / transaction);
thời gian `capture()` và handler theo lệnh (từ `/__metrics`).

Chạy đầy đủ (150 bot/server × 3 × 5 phút, ngắt 10 % bot + restart mock giữa tải):

```
cd work/tools
MOCK_PORT=8905 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j8,public" \
  LOAD_BOTS=150 LOAD_SERVERS=3 LOAD_DURATION_MS=300000 LOAD_RAMP_MS=40000 \
  LOAD_KILL_PCT=10 LOAD_RESTART=1 LOAD_TAG=full node load_test.js
```

### 2. Kết quả tải đầy đủ (450 bot, 5 phút) — ĐẠT

Nguồn: `reports/T5c/full_2026-10-31T12-25-56-188Z.md` (+ `.json`).

- 111.025 lệnh hoàn tất trong 300 s (≈ 370 lệnh/s): **p50 0,4 ms · p95 1,2 ms · p99 3,4 ms**
  (mục tiêu p95 < 200 ms).
- **0 lỗi bất thường**, 0 timeout, 0 lệnh "báo lỗi mà vẫn đổi state"; 0 lỗi hợp lệ (bot không bắn
  lệnh vô nghĩa).
- Pool Postgres của mock: max **20/20**, cuối bài `total 8, idle 7, waiting 0` → không rò kết nối.
- Persist: chờ trong hàng đợi p95 **0,033 ms**, chờ client pool p95 **4,98 ms**, transaction p95
  **18,2 ms** (gần 12.000 lượt ghi/5 phút, 0 lượt lỗi).
- RAM: heap ổn định 38–52 MB trong suốt 10 phút chạy liên tục; RSS phình chủ yếu lúc nạp 450 nhân
  vật rồi chững lại (bảng ở mục "RAM").

Độ trễ theo từng lệnh (ms):

| Lệnh | n | p50 | p95 | p99 | max |
|---|---|---|---|---|---|
| BeforeFight | 26585 | 0,4 | 1,2 | 3,4 | 17,5 |
| AfterFight | 26585 | 0,5 | 1,4 | 3,7 | 15,0 |
| BuyBox | 9643 | 0,4 | 1,3 | 3,2 | 13,8 |
| ChapterInfo | 6748 | 0,4 | 1,2 | 3,3 | 16,0 |
| MessageInfo | 5779 | 0,4 | 1,1 | 3,4 | 9,5 |
| MatchFighters | 5761 | 0,4 | 1,2 | 3,4 | 9,4 |
| ArenaFight | 5761 | 0,4 | 1,2 | 3,5 | 10,0 |
| BuyGoods2 | 5255 | 0,4 | 1,1 | 3,4 | 8,8 |
| BagInfo | 4268 | 0,4 | 1,1 | 3,3 | 10,5 |
| UseItem | 4214 | 0,4 | 1,3 | 3,5 | 12,8 |
| Chat | 3394 | 0,4 | 1,1 | 3,0 | 11,4 |
| LsvChatSend | 3291 | 0,4 | 1,3 | 3,4 | 11,5 |
| ArenaInfo | 2388 | 0,3 | 1,1 | 3,2 | 8,8 |
| PlayerInfo | 945 | 0,3 | 0,8 | 2,3 | 4,3 |
| SignIn | 408 | 0,4 | 1,2 | 4,5 | 9,7 |

### 3. Kiểm toàn vẹn sau tải — 100 % khớp

1. **State cuối == starter + tổng ledger**: 450 nhân vật, **21.629 phép so** (vàng, kim cương, thể
   lực, từng id vật phẩm, nhẫn cụ, sự tồn tại + cấp + exp của từng ninja) → **0 lệch**, **0 chuỗi
   ledger đứt** (`before[i] == after[i-1]`, `after == before + delta`), **0** dòng ledger đầu tiên
   không bắt đầu từ `starter.json`.
2. **Ngắt đột ngột 10 % bot** (45 bot, `ws.terminate()`, không close frame) rồi đăng nhập lại:
   **45/45 vào lại được, 0 mất dữ liệu** (so vàng/KC/thể lực đã trả lời trước khi đóng với lần đăng
   nhập lại).
3. **Restart mock giữa tải** (`/__shutdown` với `MOCK_TEST=1`, chờ `persist.idle()`, tiến trình mới):
   **450/450 bot đăng nhập lại, 0 mất dữ liệu, 495 lần đối chiếu**.

### 4. Regress: `load_smoke` + `auth_latency`

- `load_smoke` = bản rút gọn 30 bot/server × 3 server × 45 s, chạy cuối `regress.sh`, FAIL nếu: p95
  lệnh ≥ 200 ms · có lỗi bất thường · pool mock > 20 hoặc còn kết nối chờ · RAM phình > 60 % · state
  cuối lệch starter + ledger · đăng nhập lại sau ngắt/restart thiếu.
- `auth_latency` = `bench_auth.js` (100 lượt /auth dồn cùng lúc), FAIL nếu p95 RTT lệnh trong game
  ≥ 50 ms — chặn đúng lỗi "băm mật khẩu đồng bộ chặn event loop" tìm ra ở mục 5.3.
- Đầu ra mỗi lần chạy: `work/tools/reports/T5c/smoke/` (gitignore, không làm bẩn cây git).

Bản rút gọn trong regress (số đo thật, `reports/T5c/smoke/`): 3.258 lệnh, p50 0,5 / p95 **1,1** / p99
2,8 ms, 0 lỗi, 0 lệch ledger; ngắt đột ngột 9 bot → vào lại 9/9, restart mock giữa tải → vào lại
90/90, 0 mất dữ liệu.

## Loại lỗi

Bài tải tìm ra 3 lỗi mà chạy tay không thấy. Mỗi lỗi sửa ở tầng gốc + có test giữ lại.

| # | Loại lỗi (hành vi người chơi thấy) | Nguyên nhân gốc | Thể hiện đã kiểm | Sửa | Bằng chứng |
|---|---|---|---|---|---|
| 1 | "Vật phẩm đã dùng lại mọc ra sau khi đăng nhập lại; ví/túi lệch với lịch sử giao dịch" | `db/characters.js:37` `applyData()` gán dữ liệu túi từ DB **đè lên** túi khởi đầu mà `makeState()` vừa dựng từ `starter.json` → món đã tiêu vẫn còn trong state RAM | vật phẩm, nhẫn cụ, ninja tool của **mọi** nhân vật đã có; kèm hiệu ứng lên ledger (mỗi lần vào lại, RAM có thêm món mà ledger không có) | `characters.js:54-60`: nhân vật đã có thì túi/nhẫn cụ/tool lấy DUY NHẤT từ Postgres; bộ đồ khởi đầu chỉ cho nhân vật mới | trước: `probe3_*.json` 23 chuỗi ledger đứt / 23 chỗ lệch; `t5c_login_race.js` 31 lệch/12 đợt → sau: **0** (full run 21.629 phép so, 0 lệch; test 0 lệch) |
| 2 | "Server im lặng: người chơi bấm gì cũng không trả lời, phải restart" | `db/characters.js` `getOrCreate()` giữ MỘT client pool trong lúc chờ `NAME_INDEX.ensureLoaded()` (cũng cần client) → 20 lượt Login đồng thời là cạn pool, yêu cầu của `ensureLoaded` xếp sau các Login đang chờ | mọi lệnh của mọi người khi đông người đăng nhập (ramp 150/server): 2.508 lượt ghi xếp hàng, chỉ 204 lượt chạy, Postgres rảnh, **không** exception trong `error_log` | `characters.js:75`: nạp danh bạ tên TRƯỚC khi giữ client; thêm `persist.idleFor()` để Login chờ ghi xong; `/__metrics` trả `pool.{total,idle,waiting}`; `load_test.js` báo FAIL khi hàng đợi đứng | trước: `stall_before_fix.md` (mock kẹt, /auth treo) → sau: cùng kịch bản ramp nhanh `fastramp_*.json` chạy xong 15.309 lệnh, 0 lỗi, 0 lệch; full run 450 bot không kẹt |
| 3 | "Đang chơi bình thường, lúc đông người đăng nhập thì mọi lệnh bị khựng" | `db/accounts.js` băm mật khẩu bằng `crypto.scryptSync` (~14 ms CPU) **trên event loop** | mọi lệnh trong game trong lúc có người đăng ký/đăng nhập; profile CPU: `scryptSync` = 12 % mẫu (cao nhất trong các hàm của mình) | `accounts.js`: `hashPasswordAsync`/`verifyPasswordAsync` dùng `crypto.scrypt` (libuv threadpool) cho đường đăng nhập của game; bản sync giữ cho `work/admin` | `auth_before.txt` → `auth_after.txt`: RTT lệnh p50 15,07→0,65 ms, p95 25,29→1,59 ms; 100 lượt /auth 3.358→1.038 ms; tải đầy p95 17,1→1,2 ms |

Ngoài 3 lỗi trên, phần "điểm nghẽn" đo được **không** phải chỗ thường bị nghi:

| Nghi ngờ | Số đo | Kết luận |
|---|---|---|
| `capture()`/serialize state mỗi lệnh (T5b từng lo) | `capture` p95 0,13 ms để chụp + serialize state; `ledgerSnap` 0,8 % và `serialize` 0,6 % mẫu CPU | Không phải điểm nghẽn ở 450 người; giữ nguyên (T5b đã tối ưu) |
| Ghi ledger nhiều dòng/lệnh (N+1) | 1 transaction/lệnh: 1 `UPDATE characters` + các dòng túi/hero **chỉ** cho mục đổi + 1 `INSERT ledger` nhiều dòng | Không có N+1; transaction p95 18 ms khi pool cạnh tranh |
| Log từng lệnh (`console.log`) | Bật/tắt ở cùng tải 300 bot/60 s: p95 4,8 vs 4,3 ms, p99 92,9 vs 131,1 ms (khác biệt trong nhiễu); log sinh 4,6 MB/133k dòng cho 5 phút × 450 người | Không phải điểm nghẽn; vẫn thêm `MOCK_LOG_CMDS=0` cho vận hành |
| Postgres chậm/khoá | `pg_stat_activity` lúc kẹt: 20 kết nối **idle**, không transaction/khoá | Không phải DB; là pool bị giữ ở phía Node (lỗi #2) |

## Bằng chứng

### Bảng số đo TRƯỚC / SAU

| Phép đo | Trước | Sau | Nguồn |
|---|---|---|---|
| p95 lệnh trong game khi 100 lượt /auth dồn (băm đồng bộ) | p50 15,07 ms · p95 25,29 ms | p50 0,65 ms · p95 1,59 ms | `auth_before.txt` / `auth_after.txt` |
| 100 lượt /auth dồn cùng lúc | 3.358 ms | 1.038 ms | như trên |
| Tải đầy 450 bot: p95 / p99 toàn bộ lệnh | 17,1 / 30,4 ms (`full_2026-10-31T12-20-32-262Z.md`) | 1,2 / 3,4 ms (`full_2026-10-31T12-25-56-188Z.md`) | 2 bài chạy cùng tham số, khác duy nhất bản `accounts.js` |
| Ledger đứt / state lệch ledger (90 bot, có ngắt + restart) | 23 / 23 (`probe3_*.json`) | 0 / 0 (`fastramp_*.json`, và 0/0 ở full 450 bot) | |
| Mock kẹt khi ramp 300 bot/10 s | treo: 2.508 lượt chờ, /auth không trả lời | xong 15.309 lệnh, 0 lỗi (`fastramp_*.json`) | `stall_before_fix.md` |
| Số kết nối pool của mock | cạn 20/20 + `waiting` (không thấy được vì chưa có chỉ số) | max 20/20, cuối bài `waiting 0` | `full_2026-10-31T12-25-56-188Z.md` |

### Profile CPU (`node --cpu-prof`, 450 bot × 60 s, bỏ 20 s đầu nạp module)

```
$ node work/tools/prof_top.js work/tools/reports/T5c/prof/CPU.*.cpuprofile 18 20000
  37807.9 ms   70.0%  (idle)
   6505.0 ms   12.0%  scryptSync @ crypto/scrypt:65
   1766.1 ms    3.3%  writev
    804.2 ms    1.5%  capture @ db/persist.js:48
    589.6 ms    1.1%  consoleCall
    578.3 ms    1.1%  writeBuffer
    516.7 ms    1.0%  enqueue @ db/persist.js:188
    474.0 ms    0.9%  (anon) @ server/index.js:204
    421.7 ms    0.8%  ledgerSnap @ db/persist.js:35
    297.4 ms    0.6%  serialize @ db/characters.js:23
```
→ 12 % CPU là băm mật khẩu ĐỒNG BỘ (lỗi #3); snapshot/serialize/ledger của mỗi lệnh cộng lại ~4 %.

### Regress (`PGOPTIONS="-c search_path=j8,public" MOCK_PORT=8905 bash work/tools/regress.sh`)

```
PASS   test:t5c_login_pool.js T5C LOGIN POOL: PASS
PASS   test:t5c_login_race.js T5C LOGIN RACE: PASS
PASS   auth_latency       RTT trong lúc /auth dồn: n=31 p50 0.61 p95 1.95 max 4.02 ms
PASS   load_smoke         p95 1.1 ms, 0 lỗi, 10 kết nối PG, 0 lệch ledger
-----
PASS: 46   FAIL: 0
KẾT QUẢ: PASS
```

### Test hồi quy (chạy lại được, in PASS/FAIL, exit code)

```
$ MOCK_PORT=8905 node work/tools/tests/t5c_login_race.js
PASS  không mất dữ liệu đã trả lời thành công sau 12 đợt rớt mạng/đăng nhập lại (0 lệch)

$ MOCK_PORT=8905 node work/tools/tests/t5c_login_pool.js
PASS  40 Login song song xong trong 1034 ms (40/40)

$ MOCK_PORT=8905 node work/tools/bench_auth.js 100
RTT trong lúc /auth dồn: n=26 p50 0.65 p95 1.59 max 7.49 ms
PASS  p95 RTT khi có 100 lượt /auth dồn < 50 ms
```

### RAM — bài riêng 10 phút, 450 bot (`rss_curve.txt`, `rss10_*.md`)

`LOAD_BOTS=150 LOAD_SERVERS=3 LOAD_DURATION_MS=600000 LOAD_RAMP_MS=45000` (không ngắt/restart, để đo
đúng một tiến trình): 248.842 lệnh, p50 0,4 / p95 1,1 / p99 3,2 ms, 0 lỗi bất thường, 1 lỗi hợp lệ
(hết kim cương), 118.325 lượt ghi, 0 lượt ghi lỗi.

| Thời điểm | online | RSS (MB) | heapUsed (MB) | heapTotal (MB) |
|---|---|---|---|---|
| đang ramp (~30 s) | 29 | 160,6 | 27,9 | 53,8 |
| ~60 s | 389 | 224,6 | 38,8 | 69,6 |
| ~90 s (đủ 450) | 450 | 238,4 | 41,7 | 78,1 |
| ~3 phút | 450 | 244,8 | 36,7 | 82,6 |
| ~5 phút | 450 | 248,9 | 39,0 | 85,6 |
| ~7 phút | 449 | 251,8 | 52,8 | 85,3 |
| ~9 phút | 449 | 254,6 | 38,3 | 88,8 |
| 10 phút (mẫu cuối) | 449 | 260,6 | 38,3 | 88,1 |

- `heapUsed` dao động 28–53 MB, KHÔNG tăng dần → không có object bị giữ lại (không rò theo nghĩa JS).
- RSS tăng chủ yếu ở đoạn nạp 450 nhân vật (161 → 238 MB), sau đó chỉ +22 MB trong 7 phút cuối
  (≈ 3 MB/phút, chững lại ở 249–254 MB) — V8 giữ trang đã cấp cho heap, không trả lại OS.
- Kết luận: RAM ổn định trong 10 phút. Đây mới là 10 phút; nếu chạy nhiều giờ, nên đặt
  `--max-old-space-size` cố định và restart theo lịch bảo trì (chưa đủ dữ liệu để khẳng định chạy
  24/7 mà không phình).

## Chưa làm / nghi ngờ

- **RAM mới đo 10 phút.** Heap ổn định (38–52 MB, không tăng dần) nhưng RSS vẫn +≈3 MB/phút trong
  nửa sau bài 10 phút (V8 giữ trang). Chưa đủ dữ liệu để khẳng định chạy 24/7 không phình — nên đo
  thêm 30–60 phút trước khi mở công khai, và đặt `--max-old-space-size` + restart theo lịch.
- **Kẹt pool (lỗi #2): bằng chứng là quan sát dưới tải, không phải test đơn lẻ.** `t5c_login_pool.js`
  (40 Login song song, có khoá bảng) KHÔNG tái hiện được cú kẹt: sau khi thả khoá, các kết nối nhả
  dần nên hệ vẫn tiến. Vì vậy chốt chặn thật là bài tải + `GET /__metrics` (thấy `pool.waiting`) +
  bộ phát hiện "hàng đợi đứng" trong `load_test.js`, chứ không phải unit test.
- **DB test dùng chung với job khác** (`ninja_test`, mỗi job một schema): `pg_notify('ninja_admin')`
  là toàn DATABASE, nên admin của job khác ban tài khoản #N (id trùng giữa các schema) từng làm mock
  này gửi gói "Tài khoản đã bị khóa" cho đúng tài khoản #N của job này. Một lần chạy full trước khi
  sửa đã bị tính 1 lỗi bất thường vì việc này. `load_test.js` nay chỉ nhận gói trả lời khớp
  `func_name` của lệnh đang chờ và tự đăng nhập lại nếu bị ngắt, nhưng gốc là môi trường test dùng
  chung DB — khi chạy thật thì admin và game cùng một schema nên không có chuyện này.
- **Số `pg_stat_activity` toàn DB** trong báo cáo còn tính psql/mock của job khác (max 42 ở bài full).
  Con số dùng để kết luận "không rò kết nối" là `pool` CỦA mock (`totalCount/idle/waiting`), không
  phải con số toàn DB.
- **Đấu trường chưa có giới hạn lượt/ngày** trong mock: `ArenaFight` chỉ tăng `arena.fight_count`,
  không chặn theo `DAILY_FIGHTS` của game thật. Bot tải đánh được vô hạn — đây là lỗi thuộc phạm vi
  T4 (đặc tả TSb), T5c không sửa.
- **Bài tải chạy chung máy với mock**: 450 socket trong MỘT tiến trình load test; p99 có thể gồm cả
  độ trễ phía client đo. Vì vậy báo cáo thêm thời gian `capture()`/handler đo TRONG mock (p95
  0,13 ms / 0,05 ms) để tách nguyên nhân phía server.
- **Ngưỡng "kẹt" là heuristic** (hàng đợi > 50 và `written` không tăng trong 6 s). Đủ để biến một cú
  treo thành FAIL rõ ràng, nhưng chưa phải chẩn đoán nguyên nhân.
- Log từng lệnh (mặc định bật) sinh 4,6 MB / 133k dòng cho 5 phút × 450 người; đo bật/tắt không thấy
  khác biệt độ trễ, nên để mặc định bật cho tiện debug — khi chạy thật nên đặt `MOCK_LOG_CMDS=0`.
