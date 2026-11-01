# Battle Pass — TSb

**Tính năng này KHÔNG có trong game gốc.** Bằng chứng: không có bảng `battle_pass*` trong `ConfigData.json`; mã client nằm ở đoạn
`/* DEV-only Battle Pass overlay, appended to MainScene.js by the experimental APK builder. */` (`MainScene.js:2961-3360`, lớp `BattlePassDevView`);
icon `res/battlepass_dev/icon.png`. Mọi giá trị dưới đây do mock định nghĩa, không có "đáp án" từ config — spec chỉ chốt HỢP ĐỒNG client↔server.

## Lối vào và điều kiện mở
- Nút "Battle Pass" gắn vào dải menu `zhuangPanMenu` của làng (`MainScene.js:3338-3360`, hook `updateZhuanPanPos`). Không có điều kiện cấp.

## Lệnh client gửi + params + field client đọc
| Lệnh | Params | Reply (mọi lệnh đều trả TOÀN BỘ trạng thái, thay `_data`) | Nguồn |
|---|---|---|---|
| `BattlePassInfo` | `[]` | `level, xp, premium, now, season{xpPerLevel,end}, entitlements{xp_uses,premium_uses}, tiers[i].{free,premium}.{type,item_id,amount}, claims[{tier,track}], missions[{name,description,completed}]` | `MainScene.js:2962-3060` |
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

## Quy tắc (do mock đặt — không có nguồn config)
| Giá trị | Mock | Nguồn |
|---|---|---|
| Số cấp | 30 | `z_seed_battlepass.js:6` |
| XP/cấp | 290 | `z_seed_battlepass.js:5` |
| Thưởng free cấp i | lẻ: 50 thể lực (`type 5`); chẵn: 10.000×(i+1) vàng (`type 3`) | `:8-10` |
| Thưởng premium | 50.000×(i+1) vàng | `:11` |
| Quyền ban đầu | `xp_uses=5` (mỗi lần +500 XP), `premium_uses=1` | `:14,56-60` |
| Hạn mùa | now + 30 ngày (mỗi lần gọi tính lại) | `:24` |

## Hiệu ứng phụ
Không có liên kết nhiệm vụ/thành tựu/thư: XP chỉ tăng bằng `Redeem xp`; `missions` là 2 dòng tĩnh.

## Kỳ vọng cho tài khoản mới
Cấp 1, XP 0, premium 0, chưa nhận gì; nhận free cấp 1 ⇒ +10.000 vàng; premium bị chặn khi `premium=0`.

## Hiện trạng mock
| Hạng mục | Handler | Đánh giá |
|---|---|---|
| 3 lệnh | `z_seed_battlepass.js:51-80` | Dòng thưởng theo số hiệu ActiveItem nên VẼ (tên+hình) và PHÁT dùng chung một bảng (#125 đã sửa). **Sai nhỏ còn lại**: `season.end` trượt mỗi lần gọi (#97), trạng thái theo nhân vật từ T3q4 |
