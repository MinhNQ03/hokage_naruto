# Battle Pass — TSb

**Tính năng này KHÔNG có trong game gốc.** Bằng chứng: không có bảng `battle_pass*` trong `ConfigData.json`; mã client nằm ở đoạn
`/* DEV-only Battle Pass overlay, appended to MainScene.js by the experimental APK builder. */` (`MainScene.js:2961-3360`, lớp `BattlePassDevView`);
icon `res/battlepass_dev/icon.png`. Mọi giá trị dưới đây do mock định nghĩa, không có "đáp án" từ config — spec chỉ chốt HỢP ĐỒNG client↔server.

## Lối vào và điều kiện mở
- Nút "Battle Pass" gắn vào dải menu `zhuangPanMenu` của làng (`MainScene.js:3338-3360`, hook `updateZhuanPanPos`). Không có điều kiện cấp.

## Lệnh client gửi + params + field client đọc
| Lệnh | Params | Reply (mọi lệnh đều trả TOÀN BỘ trạng thái, thay `_data`) | Nguồn |
|---|---|---|---|
| `BattlePassInfo` | `[]` | `level, xp, premium, now, season{xpPerLevel,end}, entitlements{xp_uses,xp_daily,xp_cost,xp_gain,premium_uses,gold_card_end}, tiers[i].{free,premium}.{type,item_id,amount}, claims[{tier,track}], missions[{id,name,description,xp,progress,target,completed}]` | `MainScene.js:3291-3305` (mỗi dòng đọc `m.name/m.description/m.xp/m.progress/m.target/m.completed`), `:3029-3042` (`purchase()` đọc `entitlements.xp_uses` / `entitlements.premium_uses`) |
| `BattlePassClaim` | `[tier, "free"\|"premium"]` hoặc `[1, "all"]` | như trên | `MainScene.js:3213`, `:3256` |
| `BattlePassRedeem` | `["xp"\|"premium"]` | như trên | `MainScene.js:3044` |
Lỗi ⇒ toast "Không thực hiện được. Vui lòng thử lại sau." (`MainScene.js:2985`).

## Dòng thưởng: số hiệu + tên/hình (bug #125)
- `tiers[i][track]` là MỘT dòng thưởng theo **số hiệu ActiveItem của client** (`modules/active/ActiveItem.js:184-196`):
  3 vàng, 4 kim cương, 5 thể lực, 10 exp đội — cùng bảng mà hàm trao thưởng chung `state.giveRewards(..., "active")` dùng.
- Gói tin **không** có trường tên/ảnh. Ô thưởng lấy chữ từ `Activity.getRewardName(row, "active")` (LANSTR.gold =
  "Vàng", LANSTR.sp = "Thể lực", `Config.item[id].name`) và ảnh từ `Activity.getItemIcon(row, "active")`
  (`ConfigGoods2.getTexture(PRICE_*)`, `#item_<icon_id>.jpg`). Trước đây màn đọc `reward.name` (server không gửi)
  ⇒ cả 10 ô in `undefined`, và dòng vàng không có hình vì tra `Config.item[0]`.

## Quy tắc (do mock đặt — không có nguồn config; T150 chốt lại toàn bộ)
| Giá trị | Mock | Nguồn |
|---|---|---|
| Số cấp / XP mỗi cấp | 30 cấp, 290 XP/cấp, trần 8.700 XP | `battlepass_state.js` `MAX_LEVEL/XP_PER_LEVEL/XP_MAX`; `MainScene.js:3037` in "Full cấp 30 cần 8.700 EXP" |
| Thưởng free cấp i | i%5==0: 500 kim cương; i lẻ: 100.000×i vàng; i chẵn: 3 Huân Chương (item 10050) | `z_seed_battlepass.js` `tiers` (bảng 30 dòng) |
| Thưởng premium cấp i | i%10==0: 2.000 kim cương; i lẻ: 300 kim cương; i chẵn: 10 Huân Chương | nt. |
| Trao thưởng | `state.grantActive(reward)` — cùng bảng số hiệu ActiveItem nên số trong túi = số hiện trên ô | `ActiveItem.js:184-196` |
| Mở Cao cấp | chỉ khi `misc.cards["12"]` (Thẻ tháng vàng, `goods 3103 → goods_drop type 12`) còn hạn: đặt `premium=1`, mở mùa mới 30 ngày, GIỮ tiến độ. Không có thẻ ⇒ lỗi "Cần kích hoạt Thẻ tháng vàng để mở Cao cấp Battle Pass" | `state.cards` (J151) |
| Nhận +500 EXP | `-300 kim cương` (`state.charge(2,300)`), tối đa **3 lượt/ngày** theo ngày `RESET_HOUR`; lượt thứ 4 ⇒ "hết lượt", thiếu KC ⇒ lỗi "Không đủ kim cương (cần 300)" | `battlepass_state.js` `XP_COST/XP_DAILY/XP_GAIN` |
| Hạn mùa | `season_end = mở lần đầu + 30 ngày`; `now >= season_end` ⇒ xoá XP/claim/premium/nhiệm vụ ngày và mở mùa mới 30 ngày | nt. `normalize()` |
| Nhiệm vụ ngày | 10 dòng, tổng **580 XP** (40/80/80/60/60/50/50/60/60/40), bộ đếm = `side_effects` (type 8/20/3/4/2/7/11/15, Học viện dùng bộ đếm riêng `school`, dòng 1 = mở BP hôm nay). XP cộng **LƯỜI** trong `BattlePassInfo/Claim/Redeem`, mỗi nhiệm vụ một lần/ngày (`mission_day`+`mission_done`) | `side_effects.js` `dailyProgress` |

## Hiệu ứng phụ
- Hành động chơi KHÔNG ghi gì vào `misc.battlepass`: chúng chỉ tăng bộ đếm ngày ở `side_effects.js` (thêm 3 dòng Học viện `extraDaily:{school:1}`); XP nhiệm vụ chỉ được cộng khi handler Battle Pass được gọi.
- Mọi lệnh trả toàn bộ trạng thái nên client vẽ lại ngay sau khi nhận/claim.

## Kỳ vọng cho tài khoản mới
Cấp 1, XP 40 (nhiệm vụ "mở Battle Pass hôm nay"), premium 0, `entitlements.xp_uses=3`, `premium_uses=0` (chưa có thẻ tháng vàng); nhận free cấp 1 ⇒ +100.000 vàng; claim premium khi `premium=0` ⇒ không trao gì.

## Hiện trạng mock
| Hạng mục | Handler | Đánh giá |
|---|---|---|
| 3 lệnh | `z_seed_battlepass.js` | Đúng hợp đồng client (30 cấp × 2 dòng, 10 nhiệm vụ có progress/target), premium phải có thẻ tháng vàng, EXP tốn 300 KC và giới hạn 3/ngày. Test `work/tools/tests/t150_battlepass.js`. |
| Còn lại | — | Cấp cao cấp cấp tay từ admin lúc nhân vật online chỉ xếp hàng `battlepass_premium` (`admin_notify.js`), nên KHÔNG kèm `season_end`; nhân vật đang ở mùa đã hết hạn sẽ bị `normalize` xoá premium đó ở lần mở màn kế tiếp (admin offline thì đúng). |
