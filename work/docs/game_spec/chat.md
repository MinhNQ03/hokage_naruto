# Chat — TSb

Nguồn: client `modules/chat/*`, `MainScene.js`; `ConfigData.global_var`, `goods2`.

## Lối vào và điều kiện mở
| Việc | Nút / màn | Điều kiện | Nguồn |
|---|---|---|---|
| Mở khung chat | nút chat bên trái làng (`btn_chat`) → `ChatView` (5 thẻ: Thế giới 0, Bang 1, Riêng 2, Loa 3, LSV 4) | `global_var.CHAT_OPEN_LV = 20` **nhưng kiểm tra cấp đã bị comment** (`ChatSocietyView.js:134-135`) ⇒ client không chặn theo cấp | `MainScene.js:2020-2060`, `ChatConst.js` |

## Lệnh client gửi + params + field client đọc
| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `ChatMessage` | `[type]` (0 thế giới, −1 bang, −2 riêng) | `chats[]` (thẻ thế giới) / `chat` | `ChatWorldView.js:91`, `ChatSocietyView.js:66`, `ChatView.js:119` |
| `Chat` | `[type, tên_nhận, id_nhận, nội_dung, 0]` | `chat`; lỗi nếu nội dung rỗng | `ChatWorldView.js:237`, `ChatPrivateView.js:245`, `ChatSocietyView.js:188` |
| `LsvChatHistory` / `LsvChatSend [text, 0]` | — | `chats[]` / `chat` (kênh LSV) | `ChatWorldView.js:275-283` |
| `DailyGet ["WORLD_CHAT_COUNT"]` | key | `value` (số tin đã gửi hôm nay) | `ChatWorldView.js:41` |
| `BuyWorldChatCount` | `[]` | `{}` — mua thêm 10 lượt (chú thích: 100 KC) | `ChatWorldView.js:202`, `Command.js` |
| `GetPlayerId` `[tên]` / `GetPlayerInfo [id]` | — | thông tin người gửi (bấm tên) | `ChatPrivateView.js:249`, `ChatContentItemRender.js:134` |
| `SendLatern` `[nội dung]` | — | `{}` — loa; mua lượt bằng `BuyGoods2 [11001]` | `ChatShoutView.js:66-124` |
| `GetChatFightData`, `GroupFightHistoryInfo`, `LsvChatReplay` | `[fight_record_id]` | video chia sẻ | `ChatContentItemRender.js:157-209` |
| `AddBlack`/`BlackList`/`RemoveFromBlack` | `[player_id, icon, lv, name]` | `blacks[]` | `ChatHeroPopup.js:92`, `MainScene.js:2007-2020` |

## Quy tắc
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Lượt chat thế giới miễn phí/ngày | `WORLD_CHAT_FREE_COUNT = 0` ⇒ **không giới hạn, không đếm** (khối đếm/mua chỉ chạy khi `> 0`) | `global_var`; `ChatWorldView.js:75,185-232` |
| Độ dài tin | tối đa 46 ký tự | `ChatWorldView.js:~63` (`setMaxLength(46)`) |
| Loa | tốn 1 lượt `goods2` 11001 (xem bảng giá trong `goods2`) | `ConfigGoods.js:108` |
| Chat bang | cần ở trong bang (`PlayerGroupInfo.playerGroup`) | `ChatSocietyView.js` |
| Chat riêng | gửi theo tên ⇒ `GetPlayerId` | `ChatPrivateView.js:249` |
| Chặn người | `AddBlack` từ popup người chat | `ChatHeroPopup.js:92` |

## Hiệu ứng phụ
Không có (không tính nhiệm vụ/thành tựu/sự kiện). Chấm đỏ chat khi có tin riêng/bang mới (`mark_chat`).

## Kỳ vọng cho tài khoản mới
- Mở chat được ở cấp 1 (client không chặn). Tin gửi hiện ngay ở thẻ Thế giới; gửi rỗng ⇒ lỗi; không có bộ đếm lượt.
- Thẻ Bang trống nếu chưa vào bang. Danh sách đen rỗng.

## Hiện trạng mock
| Hạng mục | Handler | Đánh giá |
|---|---|---|
| `Chat` / `ChatMessage` / `LsvChat*` | `z_seed_social.js:34`, `z_seed_chapters.js:20` (thắng `g1.js:40`, `handlers_ext.js:14`) | ĐÚNG: lưu tin, chặn rỗng; lịch sử 30 tin cuối |
| `BuyWorldChatCount` | `zzz_charges.js:~44-56` | ĐÚNG khi có giá (`goods2` 11001); với `WORLD_CHAT_FREE_COUNT=0` client không bao giờ gọi |
| `AddBlack`/`BlackList`/`RemoveFromBlack` | `z_seed_social.js:55-66` | ĐÚNG |
| Chat bang | — | Phụ thuộc bang (chưa có bang ⇒ xem `bang_hoi.md`) |
