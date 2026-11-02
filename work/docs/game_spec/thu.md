# Thư (Mailbox) + thư thưởng hạng — TSb

Nguồn: client `modules/mailbox/*`, `baseModel/Mail.js`, `MainScene.js`; `ConfigData.arena_rank_box`, `war_rank_box`, `cs_*_rank_box`, `tower`, `box_drop`; `language/vn.json`.

## Lối vào và điều kiện mở
| Việc | Nút / màn | Điều kiện | Nguồn |
|---|---|---|---|
| Mở hòm thư | icon thư trên làng → `MailView` | không điều kiện cấp | `MailView.js:46-70` |
| Chấm đỏ thư | khi vào làng gửi `MessageInfo`, đỏ nếu còn thư chưa đọc | — | `MainScene.js:1166-1200` |

## Lệnh client gửi + params + field client đọc
| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `MessageInfo` | `[]` | `messages[]`: `id, box_id, has_read (0/1), message_type, params (JSON), send_name, create_time` | `MailView.js:47-62`, `Mail.js` |
| `ReadMessage` | `[mail_id]` | `{}` — server phải cộng thưởng + đánh dấu đã đọc; client hiện "Nhận thành công" rồi xoá khỏi danh sách | `MailReward.js:605-624` |
Thư đã đọc bị ẩn nếu (không phải `TYPE_SYS`) hoặc (có `params.items`) (`MailView.js:59`); thư hệ thống đã đọc không có quà vẫn hiện "đã đọc". Sắp xếp: mới nhất trước (`create_time`).

## Quy tắc — loại thư (`Mail.js:27-47`) và nguồn thưởng
| message_type | Ý nghĩa | Nội dung / thưởng đọc từ | Nguồn |
|---|---|---|---|
| 1 | Bạn tặng thể lực | `params` (số) | `MailReward.js:545-561` |
| 2 | **Thưởng hạng Đấu Trường hằng ngày** (21:00) | `params.rank` + `box_id` ⇒ `box_drop[box_id]` | `MailReward.js:44`, `:321-345` |
| 3 | Hệ thống / GM | `params.intro`, `params.items[]` | `MailReward.js:47`, `:424-428` |
| 4 / 5 | Bang giải tán / bị kick | `params.group_name` | `MailReward.js:50-53` |
| 6 | **Lần đầu vào top 2000 Đấu Trường** | tiêu đề cố định "Lần đầu vào top 2000 Đấu Trường." | `MailReward.js:~84` (`MailReward_pkfirst2k`) |
| 7 | **Thưởng xếp hạng đấu trường vượt cấp** (đạt hạng cao nhất mới) | tiêu đề "Thưởng xếp hạng đấu trường vượt cấp." | `MailReward.js:~86` (`MailReward_pkbestrankchange`) |
| 8 | Vật tư bang để lại | `beWorshipGold + campGold + hireGold` | `MailReward.js:132-134` |
| 9, 12, 20, 21, 22 | Đấu nhóm / liên server / mùa | `gold`, `group_point`, `rank`, `isWin` | `MailReward.js:168-215` |
| 10 | Thưởng hoạt động | `Config.activity[params].name` | `MailReward.js:72` |
| 14, 15, 16, 18, 19 | Bóng tối / liên server / Boss thế giới hằng ngày | `bonus_point`, `rank`, `box_id` | `MailReward.js:218-250` |
| 17 | Thưởng Tháp Vô Hạn | `params.player_name`, `params.layer` (+ `box_id`) | `MailReward.js:104` |
- Cách tính thưởng thư có `box_id` (hoặc `params.boxId`): mọi dòng `box_drop[box_id]` hiển thị (bội `params.multi+1`) cộng với `params.items` loại 1 (`MailReward.js:321-345`). Thư có `box_id <= 0` và chưa đọc ⇒ chỉ đánh dấu đã đọc (`:569`).

### Thưởng hạng Đấu Trường (bảng `arena_rank_box`, 17 dòng)
`rank_start..rank_end → box_id (80xxx), box_id2 (81xxx), box_id_3 (81101…)`:
hạng 1 → 80001 / 81001 / 81101; 2 → 80002 / 81002 / 81102; 3 → 80003 / 81003 / 81103; 4 → 80004 / 81004 / 81104; 5 → 80005 / 81005 / 81104;
6–10 → 80006…80010 / 81006…81010 / 81105; 11–20 → 80011 / 81011 / 81106; 21–30 → 80012 / 81012 / 81107; 31–40 → 80013 / 81013 / 0; 41–50 → 80014 / 81014; 51–70 → 80015 / 81015; 71–100 → 80016 / 81016; 101–200 → 80017 / 81017.
- Client chỉ nạp `box_id` cột 1 (`Config.js:886-896`, `Config.pkReward`). Nội dung `80001` = vàng ×100.000 + KC ×1.000 + điểm đấu trường ×1.000; `80017` (101–200) = vàng ×19.000 + KC ×100 + điểm ×100; `81001` = 200 xu bóng tối + KC ×1.000; `81101` = vật phẩm 10420 ×89 + KC ×890 + vàng ×890.000 (`box_drop`).
- Hạng > 200 không có dòng ⇒ không có thư thưởng hạng.
- Thư thưởng hạng hằng ngày gửi lúc 21:00 (chú thích `GMSendArenaReward` "九点发送竞技场奖励" ở `Command.js`; chuỗi vn "8 giờ tối hôm nay (GMT+8)" — hai nguồn lệch giờ, mốc chính xác do server gốc).
- Thư loại 6 và 7 là thư **THƯỞNG** (tên gốc zh của loại 7: "竞技场历史最高排名奖励") nên phải mang rương. Nguồn số duy nhất trong config: MỘT dòng `arena_rank_box` = MỘT mốc hạng, quà = `box_drop[box_id]` cột 1 — đúng bảng client hiện ở màn Quy tắc (`PkExplain.js:23-26`, `Config.js:886-896`). Vì vậy (J60, bug #133): loại 7 phát **một thư cho mỗi mốc hạng vượt qua trong trận** (leo nhiều mốc ⇒ đủ từng mốc; `params.kind = arena_best_rank_tier_<rank_start>` chống trùng), loại 6 phát **một lần** khi vào top 2000 với rương của mốc hạng mới. Hạng 201–2000 không có dòng nào trong `arena_rank_box` ⇒ **chưa xác định** số KC cho khoảng này; thư loại 6 vẫn phát nhưng `box_id` = 0 (không bịa số). Cột `box_id2`/`box_id_3` là rương Lôi Đài (81001…) và rương liên server (81101…) nên KHÔNG dùng.
- Bảng liên quan: `war_rank_box` (29 dòng, `box_id` 80001…), `cs_arena_rank_box` (81 dòng, theo `level` 70…230), `cs_world_boss_rank_box` (81 dòng), `arenateam_rank_box`/`cs_arenateam_rank_box` (17), `cs_group_fight_season_rank_box` (20), `tower` (35, thưởng tháp vô hạn).

## Hiệu ứng phụ
- Nhận thư ⇒ cộng vật phẩm/vàng/KC/điểm; `updateMail` cập nhật danh sách; chấm đỏ thư giảm.
- Nhiệm vụ/thành tựu: không có.

## Kỳ vọng cho tài khoản mới
- Hòm thư rỗng ngay sau tạo nhân vật nếu quà tân thủ đã trao qua `INIT_*` (config: `INIT_GOLD` 1.000.000, `INIT_STONE` 10.000, `INIT_VIP` 8 theo `global_var`; xem TSa). Không có thư tân thủ nào trong config ⇒ **0 thư**.
- Đấu Trường: thắng làm tăng hạng ⇒ sinh thư loại 7 (hạng cao nhất mới) và thư loại 6 khi lần đầu vào top 2000; thư loại 2 vào 21:00 mỗi ngày nếu hạng ≤ 200 (`arena_rank_box`).

## Hiện trạng mock
| Hạng mục | Handler | Đánh giá |
|---|---|---|
| `MessageInfo` | `zz_events.js:187` (thắng `z_seed_shop.js:44`) | Đúng dạng. **SAI nội dung**: gieo sẵn 3 thư "Hệ thống" (`zz_events.js:97-107`) gồm 1.000.000 vàng + 1.000 KC, 10 vật phẩm + 100 thể lực — không có trong config; tài khoản mới nhận thêm tiền ngoài `INIT_*` |
| `ReadMessage` | `zz_events.js:188-196` (thắng `g3.js:59`) | Cộng `params.items`; **THIẾU** xử lý `box_id`/`params.boxId` ⇒ thư thưởng hạng không trao gì |
| Sinh thư thưởng hạng Đấu Trường (loại 2, 6, 7) | — | **THIẾU hoàn toàn** (người chơi #6) — `ArenaFight` mock không đổi hạng, không sinh thư |
| Thư Tháp Vô Hạn (17), Boss (19), Bóng tối… | — | **THIẾU** |
| Tạo thư từ hệ thống khác (kicked khỏi bang, đấu nhóm) | — | **THIẾU** (tính năng liên quan cũng chưa mô hình hoá) |
Chi tiết: `work/tools/playtest_log.md` #48 (thư thưởng hạng đấu trường + `ReadMessage` không trao `box_id`), #26 (thư mock gieo sẵn).
