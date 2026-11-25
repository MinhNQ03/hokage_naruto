# Lễ Hội Tuyết Trắng v4b: 3 chặng để sự kiện sôi động đến hết mùa (J411, 25/11/2026)

## Hiện trạng (đo trên `server/data/xmas_2026.json` + `server/xmas.js`)
- Mùa kéo dài 23/11 → 03/01 (41 ngày), nhưng **lịch đăng nhập chỉ có 14 ô**.
  - Lịch đếm số ngày đăng nhập (`x.days`), nên người vào đều đặn dùng hết lịch khoảng 07/12.
  - Gần 4 tuần sau đó không còn quà đăng nhập.
- **6 nhiệm vụ giống hệt nhau mỗi ngày** suốt 41 ngày (login / đấu trường / ải / tháp / tranh bá / cứ điểm). Đến tuần 2 là nhàm.
- Không có hoạt động chung cả server, dù game ít người (~26). Không có gì kéo mọi người cùng chơi.
- Tham khảo Học Viện Ninja (com.fpx.ninja.pd): client không có đường cày skin nào; skin do server cấp tay hoặc qua nạp. Họ không làm hay hơn, nên ta tự thiết kế.

## Thiết kế: chỉ đổi SERVER + DATA, không đụng client
Phát bằng `update.sh`, người chơi không phải tải gì. Client đã vẽ lịch, nhiệm vụ và tiến độ theo dữ liệu `XmasInfo` trả về.

### 1. Ba chặng
| Chặng | Ngày | Tên | Điểm nhấn |
|---|---|---|---|
| 1 | 23/11–06/12 | Tuyết Đầu Mùa | như hiện tại |
| 2 | 07/12–20/12 | Băng Giá | nhiệm vụ boss / Huyết Nguyệt, ra Băng Tinh (J410) |
| 3 | 21/12–03/01 | Đêm Thánh | 24–25/12 x2 Tất từ nhiệm vụ, quà lịch to nhất |

- Chặng tính theo ngày server (`gameDay`, cùng mốc reset_hour).
- `XmasInfo` thêm `stage: {n, name, ends}`. Client cũ bỏ qua trường lạ.

### 2. Lịch đăng nhập theo vòng
- `calendar_rounds: [[14 ô vòng 1], [14 ô vòng 2], [14 ô vòng 3]]`. Giữ `calendar` cũ làm vòng 1, để dữ liệu người đang chơi không đổi.
- Nhận hết 14 ô thì sang vòng kế, ô đánh số lại 1..14. Tiến độ lưu `x.calRound`.
- Thưởng vòng 2–3 nặng hơn ở ô 7 và ô 14 (`big`).
  - Vòng 3 ô 14: Khung 760 hoặc Băng Tinh ×10. Nếu đã có khung 760 thì đổi sang Băng Tinh.
- Người vào trễ vẫn đi tiếp vòng của mình, không bị khoá theo chặng.

### 3. Nhiệm vụ xoay theo chặng
- `tasks` giữ 4 nhiệm vụ lõi: login, đấu trường, ải, tháp.
- Thêm `stage_tasks: {1:[…], 2:[…], 3:[…]}`, mỗi chặng 2–3 nhiệm vụ.
  - Chỉ dùng **loại bộ đếm đã có** trong `dailyProgress` / `TASK_GV`; agent phải kiểm từng loại.
  - Chặng 2: thắng Huyết Nguyệt 1 lần, Trợ giúp Huyết Nguyệt 2 lần.
  - Chặng 3: tranh bá, cứ điểm, boss guild.
- Id nhiệm vụ không được trùng giữa các chặng, vì `x.task.got` lưu theo id.
- Tổng Tất mỗi ngày giữ ~65 (±5), để không phá giá Tiệm Tất và mục tiêu J410.

### 4. Người Tuyết Khổng Lồ (mục tiêu chung cả server)
- Một dòng nhiệm vụ đặc biệt, `type: "community"`.
  - `progress` = tổng điểm cả server trong chặng.
  - `target` = mốc kế tiếp.
  - Mỗi ngày người chơi góp điểm bằng việc mình làm: 1 nhiệm vụ = 1 điểm, 1 trận Huyết Nguyệt thắng = 3 điểm.
  - Trần góp **15 điểm/người/ngày**, để 1 cá voi không gánh hết.
- Mốc mỗi chặng tính theo ~20 người hoạt động: 1.500 / 3.000 / 4.500 điểm.
  - Khi đạt mốc, người đã góp **≥ 10 điểm trong chặng** bấm nhận quà ngay ở dòng đó (state 1).
  - Quà: Tất 60 / Chocolate 3 / Băng Tinh 3.
- Lưu trữ: một bản ghi server-wide.
  - Mock: file `server/data/` ghi được, theo luật chạy song song, đặt tên theo PORT/schema.
  - Prod: bảng / kho chung đang dùng cho BXH (`xmas_race` / `lb_period` có sẵn). Agent theo đúng mẫu đó.
- Tên hiển thị kèm số, ví dụ "❄ Người Tuyết Khổng Lồ (cả server) — mốc 2/3". Client vẽ như một nhiệm vụ thường.

### 5. Đêm Thánh 24–25/12
- Tất từ nhiệm vụ x2. Nhãn hiển thị: "x2 Đêm Thánh" thêm vào tên nhiệm vụ.

## Kiểm
- Test `tests/t411_xmas_stages.js` (WS script):
  - chuyển chặng bằng giờ giả;
  - lịch vòng 2;
  - nhiệm vụ chặng không trùng id;
  - community: góp, trần ngày, nhận mốc, người chưa đủ 10 điểm bị từ chối, không nhận 2 lần;
  - x2 ngày 24/12.
- Hồi quy: các test xmas hiện có (t366*, t36x) phải xanh.
- `tools/xmas/sim_economy.py`: thêm vòng lịch 2–3 + quà community. Báo lại thời điểm có Toneri/Boruto của 4 hồ sơ. Lệch mục tiêu J410 quá ±4 ngày thì giảm quà.

## Nhật ký thực hiện
- 25/11: Opus viết thiết kế, giao J411 (sonnet). Phụ thuộc mềm: Băng Tinh id từ J410 (chưa có thì để hằng `ICE_ID` một chỗ, Opus nối khi gộp).
- 25/11 (J411, sonnet): SERVER + DATA xong, không đụng client. Test nằm ở `tools/tests/t411_xmas_stages.js` (thư mục test thật của repo là tools/tests, không phải work/tests), chạy trong tiến trình như t366.
  - `xmas.js`: `stageOf` + `info.stage {n,name,ends}`; lịch theo vòng (`calView/calSync`, `info.cal_round/cal_rounds/days_total`, `days` = số ngày trong vòng); nhiệm vụ = lõi 4 + `stage_tasks[chặng]`; x2 Đêm Thánh (`double_days`, nhãn "(x2 Đêm Thánh)", chỉ nhân Tất của nhiệm vụ, không nhân quà đủ nhiệm vụ); Người Tuyết Khổng Lồ (dòng `type:"community"` id 99 cuối danh sách `tasks`, nhận bằng `XmasClaimTask [99]`), `noteBossWin(misc, atSec)`.
  - Lịch vòng: ô d vòng r mở khi `x.days >= 14*(r-1)+d`; nhận hết 14 ô VÀ days > 14r mới sang vòng kế (nhận đủ đúng ngày 14 vẫn thấy vòng 1 đầy). Túi cũ (x.days/x.cal/x.task) giữ nguyên = vòng 1; XmasInfo vẫn là lệnh đọc (không ghi trường mới vào túi cũ). Ô 14 vòng 3: Khung 760, đã có khung ⇒ Băng Tinh ×10 (`swap`). Lưu ý: 3 vòng = 42 ngày ≥ 42 ngày mùa, nên ô 14 vòng 3 chỉ nhận được khi đăng nhập ĐỦ mọi ngày (ngày cuối 03/01).
  - Loại bộ đếm nhiệm vụ chặng đã kiểm: Tranh bá `11` + cứ điểm `16` (có sẵn, TASK_GV/daily_task); thắng Huyết Nguyệt = bộ đếm mới `x.bossWin` (coboss.js saveProgress gọi `noteBossWin`, 1 dòng); trợ giúp Huyết Nguyệt = `misc.dayCounts.coboss_help` (coboss ghi sẵn, chỉ tin khi `sideDaily.day` = hôm nay); Boss Guild = `misc.guildBoss.fights` (chỉ tin khi `day` = ngày game hiện tại; nhiệm vụ ẩn nếu chưa ở bang đủ cấp `guild_boss.open_guild_lv`, như nhiệm vụ ẩn theo cấp). Nhiệm vụ boss ẩn dưới cấp `coboss.open_lv`. Không có loại nào bị bỏ.
  - Id: lõi 1-4; chặng 1 = 5,6 (giữ id cũ ⇒ x.task.got cũ đúng); chặng 2 = 11,12; chặng 3 = 21,22,23; cộng đồng 99. Tất/ngày: chặng 1 = 65, chặng 2 = 65, chặng 3 = 65 (59 khi chưa có bang).
  - Community: kho `server/xmas_comm.js` = một dòng `server_state` tên `xmas_comm` (cùng kho xmas_race/lb_reward; mỗi worktree/mock một schema nên chạy song song không đụng, không file/cổng cố định; RAM + ghi xếp hàng; điểm cộng trước lúc nạp xong được gộp). Mốc mỗi chặng 1.500/3.000/4.500 = Tất 60 / Chocolate 3 / Băng Tinh 3 (hiểu là 3 mốc, dòng hiện mốc kế tiếp "mốc k/3"); điểm: 1 nhiệm vụ nhận = 1, thắng Huyết Nguyệt = 3, trần 15/ngày/người; nhận cần ≥10 điểm trong chặng.
  - `ICE_ID = 10191` một chỗ trong xmas.js (TODO J410; dùng `DATA.ice_id` nếu có). Dữ liệu viết "ICE" thay id. Khi gộp với J410: xmas.js/xmas_2026.json/coboss.js đều có sửa của J410 (J410 đã thêm `bossIceCells` ngay trong cùng vòng lặp chốt quà; dòng của J411 nằm trong `saveProgress`), sim_economy.py không đụng (J411 dùng sim riêng `tools/xmas/sim_v4b.py` để khỏi xung đột).
  - Test: t411 57 PASS / 0 FAIL; t366_xmas_core 146 PASS (đã sửa các kỳ vọng nhiệm vụ cũ theo chặng: ngày 29-31/12 là chặng 3 ⇒ id 21/22, 59 Tất, bỏ dòng community khi đếm); t366_race_payout_db 16 PASS; t318/t356c coboss PASS (t279 có 2 FAIL chập chờn ở "B bị trừ chìa"/thư BXH, đổi qua lại với/không có hook vẫn chập chờn ⇒ không do J411).
  - Sim (`python3 -I tools/xmas/sim_v4b.py`, ngày 1 = 26/11, bỏ qua Tất tiêu món tuần, cộng đồng chỉ mốc 1 Tất 60): Toneri cũ → v4b: chăm 13→12 (08→07/12), lười 22→20 (không nạp), gói ngày 7→7, cá voi 1→1. Boruto: chăm 27→26, lười không kịp, gói ngày 20, cá voi 13 (vòng 2/3 thêm Băng Tinh ô 7/14 nhưng người đó đã đủ). Lệch ≤2 ngày so J410 ⇒ không giảm quà. Boruto cá voi 13 vs mục tiêu 2-3 là chuyện gói của J410 (đã nêu ở nhật ký J410).
- 25/11 (Opus, gộp master):
  - **Lịch:** quà to của vòng 3 (khung 760 / Băng Tinh ×10) chuyển từ ô 14 sang **ô 7**. Ô 14 nằm ở ngày đăng nhập thứ 42, tức phải vào đủ 42/42 ngày mới tới; ô 7 ở ngày 35, cho phép nghỉ khoảng 6 ngày.
  - **Mốc Người Tuyết** hạ còn 800 / 1.600 / 2.400. Ước tính ~20 người × ~8 điểm × 14 ngày ≈ 2.240 điểm/chặng: mốc 3 cần cả server cùng chơi đều.
  - Gộp `xmas.js` có xung đột ở dòng `module.exports`; đã giữ cả `bossIceCells` lẫn `noteBossWin`/`stageOf`.
