# Bạn bè / Hữu nghị (Friendship) — TSb

## Kết luận: client này KHÔNG có danh sách bạn bè
Không có lệnh `AddFriend`/`FriendList`/`SendSp` nào trong `mainCtrl/Command.js`. Mọi thứ liên quan "bạn bè":

| Mục | Thực chất | Nguồn |
|---|---|---|
| Nút "Hữu nghị" (`clickFriendship`, `FriendshipView`) | **Đội hình duyên (bond) của ninja**, không phải người chơi khác. Bảng `friendship` 58 dòng: tên đội ("Đội 7 Làng Lá"), `heros` "10020/10030/10040", cộng chỉ số `hp/atk/def/mp_def/cri…` (+`_inc`) | `MainScene.js:2725-2745`; `ConfigData.friendship` |
| Điều kiện mở | cấp đội ≥ `FRIEND_OPEN_LV = 1` (mở ngay) | `global_var`; `MainScene.js:2734` |
| Thư "bạn tặng thể lực" | `Mail.TYPE_SP = 1` tồn tại nhưng không có UI/lệnh tặng ⇒ không bao giờ phát sinh | `Mail.js:27` |
| Danh sách đen | `AddBlack`/`BlackList`/`RemoveFromBlack` — xem `chat.md` | `MainScene.js:2007` |
| Thêm bạn qua chat | popup `ChatHeroPopup` chỉ có xem thông tin + chặn | `ChatHeroPopup.js` |

## Lệnh client gửi + params + field client đọc
`FriendshipView` đọc `Config.friendship` (config client) và hero sở hữu của người chơi — không gửi lệnh riêng.

## Quy tắc
- Mỗi đội duyên tăng chỉ số khi đủ cả nhóm ninja trong `heros` (ví dụ 1001: `hp` 120, `hp_inc` 120) — chi tiết thuộc TSa (ninja).

## Hiệu ứng phụ / Kỳ vọng tài khoản mới
Không có hiệu ứng phụ. Tài khoản mới: có thể mở "Hữu nghị" ngay; đội nào chưa đủ ninja thì hiển thị chưa kích hoạt.

## Hiện trạng mock
Không có lệnh server cho tính năng này (không cần). Tính năng "bạn bè theo người chơi" **không tồn tại** ⇒ không phải lỗi thiếu.
