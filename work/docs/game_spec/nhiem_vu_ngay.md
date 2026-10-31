# Nhiệm vụ ngày (Daily task / "Nhiệm vụ") — TSb

Nguồn: `ConfigData.daily_task` (22 dòng), `global_var`; client `modules/honor/MissionMain.js`, `HonorItemRender.js`, `baseModel/Mission.js`, `Command.js`.

## Lối vào và điều kiện mở
| Việc | Nút / màn | Điều kiện | Nguồn |
|---|---|---|---|
| Mở danh sách | menu thả xuống (V) → "Nhiệm vụ" → `MissionMain` | không điều kiện cấp | `MissionMain.js:30-130` |
| Chấm đỏ nhiệm vụ | sự kiện `redMarkMission` | có nhiệm vụ `reach == REACH` | `HonorItemRender.js:133-139` |
Lưu ý khác: "Nhiệm vụ ninja" (`TaskInfo`, mở ở cấp 40) là tính năng riêng — xem `chien_dich_ninja.md`.

## Lệnh client gửi + params + field client đọc
| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `DailyInfo` | `[]` | `dailyCount{}`: `PLAYER_DIALY_TASK_<type>` (tiến độ hôm nay), `PLAYER_COMPLETE_DAILT_TASK_<type>` (đã nhận), `PLAYER_COMPLETE_DAILT_TASK_12_12/_18/_21` (3 khung thể lực), `PLAYER_CARD_EXPIRE_TIME`, `MONTH_CARD_FOREVER`, các `*_EXPIRE_TIME` của thẻ | `MissionMain.js:43-125` |
| `DailyTaskAward` | `[task_type]` | `{}`; sau đó client gửi `SpInfo` | `HonorItemRender.js:150`, `:146` |
Reset: `DailyGet` đếm lại lúc 05:00; `MidnightGet` lúc 00:00 (`Command.js` chú thích `DailyGet 5点刷新`, `MidnightGet 0点刷新`). Giờ khung thể lực dùng `getServerTimeByZone()` (`MissionMain.js:202`).

## Quy tắc — bảng `daily_task` (task_type: tên | mục tiêu | thưởng)
Kiểu thưởng `award_type` theo TaskReward (`RewardPopup.js:45-56`): 3 = exp đội, 5 = kim cương, 10 = exp VIP, 8 = thể lực, 4 = vàng, 1 = vật phẩm.
| type | Tên | `amount` mục tiêu | Thưởng (award_type, id, số lượng) |
|---|---|---|---|
| 0 | Thẻ tháng | — | 5 KC ×2.000; vật phẩm 10140 ×15 (Bí đỏ) |
| 1 | Thẻ tháng vàng | — | 5 KC ×6.000; 10140 ×50; vàng ×10.000.000 |
| 19 | Thẻ trọn đời | — | KC ×6.000; 10140 ×5; 10210 ×25 |
| 21 | Thẻ tuần vàng | — | KC ×8.000; 10430 ×5 |
| 23 | Thẻ tuần bạch kim | — | KC ×25.000; 10430 ×15 |
| 2 | Mua bí kíp (5 bí kíp ở cửa hàng bí kíp) | 5 | KC ×500; exp đội ×200; exp VIP ×100 |
| 3 | Vượt ải thường | 7 | như dòng 2 |
| 4 | Vượt ải tinh anh | 3 | như dòng 2 |
| 5 | Vượt ải anh hùng | 1 | như dòng 2 |
| 6 | Thí luyện ninja | 2 | như dòng 2 |
| 7 | Nâng kỹ năng | 3 | như dòng 2 |
| 8 | Đấu trường (khiêu chiến) | 2 | như dòng 2 |
| 9 | Rừng săn bắt | 2 | như dòng 2 |
| 10 | Sức mạnh Vĩ thú (mở khoá/nâng cấp Vĩ thú) | 1 | như dòng 2 |
| 11 | Tranh bá | 1 | như dòng 2 |
| 14 | Mua vàng | 1 | như dòng 2 |
| 15 | Cử lính đánh thuê (bang hội) | 1 | như dòng 2 |
| 16 | Chiếm cứ điểm (kho báu) | 2 | như dòng 2 |
| 18 | Chinh phục Vĩ thú | 1 | như dòng 2 |
| 20 | Tháp vô tận | 1 | KC ×300; exp đội ×160; exp VIP ×80 |
| 12 | Nhận thể lực | — | thể lực ×60 (xem khung giờ) |
| 13 | Nhận thẻ càn quét (VIP) | — | vật phẩm 40010 ×20 |
(`type 17` — thẻ bạch kim — được client hỗ trợ nhưng không có dòng config.)
Khung giờ nhận thể lực (`type 12`): 12:00–14:00 ⇒ **120** thể lực, 18:00–20:00 ⇒ **60**, 21:00–24:00 ⇒ **60** (giờ server theo múi giờ; cờ nhận từng khung riêng: `…_12_12`, `…_12_18`, `…_12_21`) — `MissionMain.js:201-247`.
Hiển thị: nhiệm vụ đạt mục tiêu (`PLAYER_DIALY_TASK_x >= amount`) lên đầu, nút "Nhận"; chưa đạt ⇒ nút "Đi tới"; đã nhận (`PLAYER_COMPLETE_DAILT_TASK_x`) ⇒ ẩn. Thẻ tháng/tuần chỉ hiện khi còn hạn (`card_time` …); `type 13` chỉ khi `vip_lv > 0`; iOS/yunding ẩn type 0, 1, 17 (`MissionMain.js:~170`).

## Hiệu ứng phụ
- Mỗi hành động ở cột "Tên" phải tăng `PLAYER_DIALY_TASK_<type>` (+1): ải thường/tinh anh/anh hùng thắng, Thí luyện, nâng kỹ năng, `ArenaFight`, Săn bắt, mở khoá/nâng Vĩ thú (type 10: `UnlockBreast`, `UpgradeBeastByEquip`, `UpgradeBeastByStone`; người chơi #4), Tranh bá, `BuyGoods2` 2001 (mua vàng), mua bí kíp (type 2 — mọi lần mở rương ở Shop Bí Kíp, gồm cả "Động Lực" (`item` 'Động Lực', `TreasurePopup_dongli`) và "Thiên đường"; người chơi #5), thuê lính, chiếm mỏ, Chinh phục, Tháp vô tận.
- Nhận thưởng cộng KC/exp đội/exp VIP/thể lực/vật phẩm; đẩy `SpInfo`; tắt chấm đỏ.

## Kỳ vọng cho tài khoản mới
- Không có thẻ nào (không hiện type 0, 1, 19, 21, 23); không hiện type 13 (VIP 0).
- Hiện 12 nhiệm vụ đếm với tiến độ **0/mục tiêu** (type 2–11, 14–16, 18, 20: tổng 16 dòng, nút "Đi tới") + 1 dòng nhận thể lực (chưa tới khung giờ ⇒ chưa nhận được).
- Làm 1 lần hành động ⇒ tiến độ +1 (vd Vượt ải thường 1/7). Đủ 7/7 mới nhận: 500 KC + 200 exp đội + 100 exp VIP.

## Hiện trạng mock
| Hạng mục | Handler | Đánh giá |
|---|---|---|
| `DailyInfo` | `zz_events.js:197`, `dailyCount()` :111-125 | **SAI**: `PLAYER_DIALY_TASK_<t> = max(1, amount)` cho MỌI nhiệm vụ ⇒ tất cả đã đủ mục tiêu ngay (nhận được không cần chơi). Không có hook tăng tiến độ nào (grep `PLAYER_DIALY_TASK` chỉ có ở file này) ⇒ lỗi "hành động không tính nhiệm vụ" (người chơi #4, #5) |
| `DailyTaskAward` | `zz_events.js:198-210` | **SAI**: `TASK_AWARD = {1,2,4,5,8}` (`zz_events.js:127`) bỏ qua `award_type` 3 (exp đội) và 10 (exp VIP) ⇒ chỉ cộng 500 KC, mất 200 exp đội + 100 exp VIP; thể lực luôn 60 (đúng khung tối), thiếu 120 khung 12h; không kiểm khung giờ; cờ `…_12_12/18/21` không bao giờ được đặt ⇒ nhiệm vụ thể lực không biến mất sau khi nhận |
| Reset hằng ngày | — | **THIẾU**: `dailyDone` không bao giờ reset |
| Thẻ | `dailyCount` | ĐÚNG: tài khoản mới không có thẻ (chỉ MOCK_ADMIN) |
