# Battle Pass — TSb

**Tính năng này KHÔNG có trong game gốc.** Bằng chứng: không có bảng `battle_pass*` trong `ConfigData.json`; mã client nằm ở đoạn
`/* DEV-only Battle Pass overlay, appended to MainScene.js by the experimental APK builder. */` (`MainScene.js:2961-3360`, lớp `BattlePassDevView`);
icon `res/battlepass_dev/icon.png`. Mọi giá trị dưới đây do mock định nghĩa, không có "đáp án" từ config — spec chỉ chốt HỢP ĐỒNG client↔server.

## Lối vào và điều kiện mở
- Nút "Battle Pass" gắn vào dải menu `zhuangPanMenu` của làng (`MainScene.js:3338-3360`, hook `updateZhuanPanPos`). Không có điều kiện cấp.

## Lệnh client gửi + params + field client đọc
| Lệnh | Params | Reply (mọi lệnh đều trả TOÀN BỘ trạng thái, thay `_data`) | Nguồn |
|---|---|---|---|
| `BattlePassInfo` | `[]` | `level, xp, premium, now, season{xpPerLevel,end}, entitlements{xp_uses,premium_uses}, tiers[i].{free,premium}.{kind,amount,itemId}, claims[{tier,track}], missions[{name,description,completed}]` | `MainScene.js:2962-3060` |
| `BattlePassClaim` | `[tier, "free"\|"premium"]` hoặc `[1, "all"]` | như trên | `MainScene.js:3213`, `:3256` |
| `BattlePassRedeem` | `["xp"\|"premium"]` | như trên | `MainScene.js:3044` |
Lỗi ⇒ toast "Không thực hiện được. Vui lòng thử lại sau." (`MainScene.js:2985`).

## Quy tắc (do mock đặt — không có nguồn config)
| Giá trị | Mock | Nguồn |
|---|---|---|
| Số cấp | 30 | `z_seed_battlepass.js:6` |
| XP/cấp | 290 | `z_seed_battlepass.js:5` |
| Thưởng free cấp i | lẻ: 50 thể lực; chẵn: 10.000×(i+1) vàng | `:8-10` |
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
| 3 lệnh | `z_seed_battlepass.js:47-76` | Chạy đúng hợp đồng client. **Sai nhỏ**: `grant` chỉ cộng `gold`/`sp` (`kind` khác bị bỏ), `season.end` trượt mỗi lần gọi, trạng thái dùng chung mọi tài khoản. Không phải lỗi người chơi vì tính năng thuộc bản dev |
