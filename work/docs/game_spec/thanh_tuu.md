# Thành tựu (Achievement) — TSb

Nguồn: `ConfigData.achievement` (322 dòng); client `modules/honor/HonorMain.js`, `HonorItemRender.js`, `RewardPopup.js`, `baseModel/Honor.js`.

## Lối vào và điều kiện mở
| Việc | Nút / màn | Điều kiện | Nguồn |
|---|---|---|---|
| Mở thành tựu | menu thả xuống → "Thành tựu" → `HonorMain` (4 thẻ: Tất cả / Mạo hiểm / Đồng đội / Đội) | không điều kiện cấp | `HonorMain.js:90-112` |
| Rương sao bản đồ (id > 90000) | màn bản đồ cốt truyện (`MapMain`), không hiện trong `HonorMain` | xem `cot_truyen.md` | `HonorMain.js:~132` (`id > 90000` bị bỏ qua) |

## Lệnh client gửi + params + field client đọc
| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `ServerInfo` | `[]` | `playerInfo{}`; khoá `PLAYER_ACHIEVEMENT_<id>` = đã nhận thành tựu `<id>` | `HonorMain.js:44-77` |
| `ReceiveAchievement` | `[achievement_id]` | `{}`; sau đó popup `RewardPopup` (thưởng lấy từ config, không từ reply) rồi `SpInfo` | `HonorItemRender.js:100-150` |
Đạt điều kiện được client TỰ tính từ trạng thái người chơi (`HonorMain.updateHonorReach`, `HonorMain.js:215-260`) — server không báo "đạt".

## Quy tắc (theo `target_type`)
| target_type | Số dòng | Điều kiện đạt | Mẫu thưởng (TaskReward: 5 = KC, 8 = thể lực) | Nguồn |
|---|---|---|---|---|
| 1 | 183 | qua ải `target_id` (id 10xxx thường 61, 11xxx tinh anh 61, 12xxx anh hùng 61) | vd 10001: qua 50011 ⇒ **20 KC**; dòng cuối 12061 ⇒ 80 KC | `updateHonorReach` :216-236 |
| 3 | 41 | cấp đội ≥ `target_count` (5, 10, … 110) | 30001: cấp 5 ⇒ 20 KC; 80015: cấp 110 ⇒ 40 KC + 250 thể lực | :237-239 |
| 4 | 26 | số ninja sở hữu ≥ `target_count` (5 … 70) | 40001: 5 ninja ⇒ 20 KC; 40026: 70 ⇒ 100 KC + 500 thể lực | :240-242 |
| 5 | 2 | sở hữu ninja `target_id` (10030 Sasuke, 10040 Sakura) | 20 KC mỗi cái | `Honor.js:Get_HERO` |
| 6 | 18 | tiến giai ninja đến bậc `target_id` (2 = Chunin … 7 = Kage), `target_count` ninja | 60001: 1 ninja Chunin ⇒ 20 KC; 60018: 5 ninja Kage ⇒ 80 KC | `Honor.js:UPGRADE_HERO` |
| 7 | 4 | lần đầu lọt top 10000 / 1000 / … / 100 BXH Đấu Trường | 70001 ⇒ 40 KC … 70004 (top 100) ⇒ 320 KC | `Honor.js:PK_RANK` |
| 8 | 48 | rương sao: tổng sao trang `target_quality` ≥ `target_count` (24/48/72 …) | 90001: 50 KC + exp đội ×100 + vật phẩm 10030 ×1; 90002: 100 KC + 200 exp + 50050 ×1; 90003: 200 KC + 300 exp + 60030 ×1 | `MapMain.js:825-835` |
Chuỗi: dòng có `pre_id ≠ 0` chỉ hiện sau khi dòng `pre_id` đã nhận (`HonorMain.js:~132`). Mỗi thành tựu nhận **1 lần** vĩnh viễn.

## Hiệu ứng phụ
- Cộng KC/thể lực/vật phẩm/exp; `redMarkHonor` cập nhật chấm đỏ; bước hướng dẫn `GuideSmallSteps == 14` (`HonorItemRender.js:~128`).
- Nhận ninja mới/tiến giai/lên cấp sẽ làm các thành tựu tương ứng chuyển sang "nhận được" (client tự tính) — không cần server đẩy.

## Kỳ vọng cho tài khoản mới
- Chưa qua ải ⇒ chưa có thành tựu nhận được; thành tựu 10001 (qua ải 50011) nhận được ngay sau khi thắng ải đầu: +20 KC.
- Thành tựu cấp đội 30001 (cấp 5) ẩn cho tới khi đủ cấp. Cấp đội 1 ⇒ 0 thành tựu loại 3 nhận được.
- `ServerInfo.playerInfo` không có khoá `PLAYER_ACHIEVEMENT_*` nào.

## Hiện trạng mock
| Hạng mục | Handler | Đánh giá |
|---|---|---|
| `ReceiveAchievement` | `zzz_unmodeled.js:27` → lỗi "thành tựu" (thắng `g4.js:8` `ok`) | **SAI/THIẾU**: không nhận được thành tựu nào, cũng không nhận được rương sao bản đồ; `PLAYER_ACHIEVEMENT_<id>` không bao giờ được ghi |
| `ServerInfo` | `rpc_handlers.js:26` / `z_seed_shop.js:49` | không trả khoá `PLAYER_ACHIEVEMENT_*` (nhận xong cũng không nhớ) |
Chi tiết: `work/tools/reports/TSb_bugs.md` mục Thành tựu.
