# Chat (kênh chat) — đặc tả luật & hợp đồng dữ liệu

Nguồn: source client `work/client/src/modules/chat/*`, `modules/pk/Chat*`, `modules/war/Chat*`;
server `work/server/chat_store.js` (một chỗ DUY NHẤT giữ luật), handler `handlers/z_seed_social.js`
(`Chat`, `ChatMessage`, `LsvChat*`, `SendLatern`, danh sách đen), `handlers/zzz_chat_info.js`
(`GetPlayerInfo.group_name`), `handlers/zzz_charges.js` (`BuyWorldChatCount`),
`handlers/zzz_shop.js` (`DailyGet`). Test: `tools/tests/t12d_chat_persist.js`,
`tools/tests/t12d_chat_channels.js`, `tools/tests/t12d_chat_static.js`, `tools/tests/t11g_chat.js`.

## 1. Năm tab của khung chat (`ChatConst.js`)
`TAB_WORLD 0` (Thế giới), `TAB_SOCIETY 1` (Bang hội), `TAB_PRIVATE 2` (Mật Thoại / nhắn riêng),
`TAB_SHOUT 3` (Nói lớn / hô to), `TAB_LSV 4` (Liên SV — tab thêm của bản này, dùng
`LsvChatHistory`/`LsvChatSend`). `TAB_NUM = 5`.
`type` của tin: `TYPE_WORLD 0`, `TYPE_SOCIETY -1`, `TYPE_PRIVATE -2`; `TYPE_LSV -4` chỉ là hằng
của tab, **không gửi lên server** (grep `TYPE_LSV` toàn client = 1 chỗ khai báo trong `ChatConst.js`).
Server chỉ nhận ĐÚNG 3 giá trị này; `type` khác trả lỗi "kênh chat không hợp lệ" — trước đây rơi
xuống nhánh cuối nên tin bị đăng vào kênh **Thế giới** (lẫn kênh im lặng cho cả server đọc).
Mọi câu lỗi của chat hiện thành toast cho người chơi vì `pkgReader.getPkgError` in thẳng `msg` tiếng
Việt của server (`mainCtrl/Macro.js:42-51`).

## 2. Kênh và phạm vi nhìn thấy

| Kênh | Ai thấy | `send_to` của dòng | Kho state | Lưu Postgres |
|---|---|---|---|---|
| Thế giới | mọi người **cùng server** | `0` | `server_state(server_id = <server>, name='chat').world` | có |
| Bang hội | **thành viên bang** (kể cả offline, thấy khi mở tab) | `-1` (+ `guild_id`) | `…guild[<group_id>]` | có |
| Nhắn riêng | **người gửi + người nhận**, kể cả khi người nhận ở **server khác** (bấm tên một người nói trong tab Liên SV → "Nhắn tin") và khi họ offline | `id người nhận` | bản của người gửi: `…private[<me>]` của server mình; bản của người nhận: `…private[<to>]` của **server người nhận** | có |
| Liên SV | **mọi server** (kênh chung) | `0` (+ `lsv: 1`, `source_server`) | `server_state(server_id = 0, name='chat')` | có |

Luật bắt buộc:
- Danh sách chat trả về **MỚI NHẤT ĐỨNG ĐẦU** (`unshift` phía server; client vẽ phần tử 0 ở trên,
  chỉ vẽ 30 dòng). Giữ tối đa **50 dòng/kênh** (`chat_store.KEEP`), `ChatMessage`/`LsvChatHistory`
  trả 30 dòng (`SHOW`).
- Tin tới người khác bằng push `Chat` (cùng dạng reply) gửi tới socket của họ — tab đang mở
  `unshift` ngay; tab khác chỉ hiện **chấm đỏ** (`ChatView`/`MainScene`, so `send_to`:
  `0` = thế giới, `-1` = bang, `= gamePlayer.id` = tin riêng cho mình).
- Người gửi KHÔNG nhận push (đã có reply); client tự `unshift` dòng trả về.
- Kênh Liên SV là state CHUNG: lưu ở dòng `server_id = 0` để mọi server đọc cùng một lịch sử.

## 3. Hợp đồng dữ liệu (trường client đọc)

Một dòng chat (`chat_store.row()`):
`id` (số tăng theo server), `player_id`, `player_name`, `player_icon`, `player_lv`, `player_vip`,
`vip_lv`, `msg` = `content` = `value`, `send_to`, `send_to_name`, `type`, `create_time` (GIÂY,
client nhân 1000 để vẽ HH:MM), `lsv` (0/1), `source_server`, `fight_record_id`, `guild_id` (kênh bang).

| Lệnh client gửi | Tham số | Reply / push | Ghi chú |
|---|---|---|---|
| `Chat` | `[type, tên người nhận, id người nhận, nội dung, fight_record_id]` | `{chat: <dòng>, value: 0}` + push `Chat` | cả tin thường lẫn chia sẻ trận |
| `ChatMessage` | `[type]` | `{chats: [...]}` | `0` thế giới, `-1` bang, `-2` tất cả tin riêng của mình |
| `LsvChatHistory` | — | `{chats: [...]}` | tab Liên SV tự hỏi lại mỗi 2 s khi mở |
| `LsvChatSend` | `[nội dung, fight_record_id]` | `{chat: <dòng>}` | **nội dung được phép RỖNG** khi có `fight_record_id` (share trận, xem §5) |
| `LsvChatReplay` | `[fight_record_id]` | **không có handler** (allowlist `stuck_audit.js:29`), reply `{}` | client hiện "Không thể mở replay này" — không giả replay |
| `SendLatern` | `[nội dung]` | `{}` + push `Lantern` `{type: 8, msg, params: [tên], from, to, interval}` | chữ chạy cho cả server; client đã trả phí bằng `BuyGoods2 [11001]` trước |
| `GetPlayerId` | `[tên]` | `{playerId, chat: tên}` | tra **danh bạ tên của server** (`name_index.js`); tên lạ → lỗi tiếng Việt |
| `GetPlayerInfo` | `[id]` | `{player, player_attr, group_name}` | popup mở từ tên người nói; `group_name` = tên bang (rỗng nếu không ở bang) |
| `AddBlack` | `[id, icon, lv, tên]` | `{}` | dòng lưu có **`target_id` + `player_id` + `name`/`icon`/`lv`** (xem §6) |
| `BlackList` | — | `{blacks: [...]}` | theo TỪNG nhân vật (`S.misc.blacks`) |
| `RemoveFromBlack` | `[target_id]` | `{}` | nhận cả `target_id` và `player_id` |
| `GetChatFightData` | `[fight_record_id]` | `{history: <biên bản>}` hoặc `history` **rỗng** (falsy) | client hiện "Không tìm thấy dữ liệu trận đấu" khi rỗng |
| `DailyGet` | `["WORLD_CHAT_COUNT"]` | `{key, value}` | `value` = số lượt chat thế giới ĐÃ dùng hôm nay |
| `BuyWorldChatCount` | — | `{count: 10}` | mua 10 lượt; giá theo `goods2[11001]` |

## 4. Lượt chat thế giới / hô to (theo config HIỆN TẠI)
- `global_var.WORLD_CHAT_FREE_COUNT = "0"` ⇒ client **không** hiện số lượt, **không** chặn, **không**
  gọi `BuyWorldChatCount`; chat thế giới không giới hạn. (`ChatWorldView.js:33,58,185`: mọi nhánh
  đều `if (WORLD_CHAT_FREE_COUNT > 0)`.)
- Hô to: `goods2[11001]` — `price_type 2` (kim cương), 5 lượt đầu **50 KC**, từ lượt 6 **100 KC**,
  `need_vip_lv = 12` — server CÓ kiểm (`handlers/zzz_shop.js:57` `BuyGoods2` trả `E.noVip` khi VIP
  thấp hơn), nên không phải chỉ client chặn; mỗi dòng = 1 lần hô (client `ChatShoutView.js`: `BuyGoods2 [11001]` rồi
  `SendLatern`). Nhãn "VIPn trở lên" trên tab Nói lớn lấy từ `need_vip_lv` (T12c).
- Nội dung tin: tối đa **200 ký tự** phía server (`MSG_MAX`); ô nhập của client giới hạn 46 (thế
  giới) / 120 (Liên SV). Cắt chuỗi **không được đứt đôi cặp surrogate** (emoji).

## 5. Chia sẻ trận (`fight_record_id`)
- Client dựng nội dung share ở popup (`pk/ChatShareDescribePopup.js:92`, `war/ChatShareWarPopup.js:85`):
  `msg = JSON.stringify({titl, msg, type})`, `type 0 = PK, 1 = bang chiến`, rồi gửi
  `Chat [0|-1, "", 0, json, <id biên bản>]`.
- Riêng Liên SV client gửi **nội dung rỗng**: `LsvChatSend ["", <id>]` (`pk/PkSharePopup.js:76`) ⇒
  server phải tự dựng `{titl, msg, type}` từ biên bản thật.
- Server chụp biên bản THẬT (lịch sử Đấu trường của chính người gửi) vào kho chat lúc chia sẻ, giữ
  50 biên bản, để người nhận mở lại bằng `GetChatFightData`. **Không có biên bản thì KHÔNG giả
  replay** (trận đấu nhóm/bang chiến/liên server chưa model) — `history` rỗng ⇒ client báo lỗi rõ.
- `history` rỗng cố ý là **chuỗi rỗng**, không phải `null`: client chỉ cần giá trị falsy
  (`ChatContentItemRender.js:173-177`), còn `work/tools/check_paths.js` xếp `null`/vắng mặt vào mục
  "missing" MỚI so với baseline.

## 6. Danh sách đen (ai lọc tin?)
- Theo client gốc: **client chặn GỬI**, không lọc tin đến. `ChatPrivateView.js:202-205` chỉ chặn khi
  người nhận đang chọn nằm trong danh sách đen; không file nào trong `modules/chat` lọc dòng tin đến.
  Vì vậy server **không** lọc tin (giữ nguyên hành vi gốc), chỉ lưu/đọc danh sách.
- Một dòng danh sách đen phải mang ĐỦ hai cách gọi id vì hai màn đọc hai tên khác nhau: `target_id`
  (`aboard/BlacklistView.js:26,55`, `BlacklistItemRedener`), `player_id`
  (`chat/ChatPrivateView.js:203`), kèm `name`/`icon`/`lv` (`BlacklistItemRedener.js:18-29`).
- State theo NHÂN VẬT: `S.misc.blacks` (không phải state chung của server).

## 7. Bền qua restart
`server_state(name = 'chat')`, cùng mẫu `guild_store.js`/`arena_ladder.js`: `ensureLoaded(serverId)`
nạp MỘT lần lúc Login (`index.js` cạnh `GUILD/ARENA.ensureLoaded`), `save()` ghi SAU khi trả lời
(hàng đợi), `/__shutdown` + SIGTERM chờ `CHAT.idle()`. Kênh Liên SV ở dòng `server_id = 0`.

## 8. KHÔNG model / giới hạn đã biết
- `LsvChatReplay` (replay động) — mock không có; allowlist `stuck_audit.js:29`.
- Replay của trận không phải của chính người chia sẻ (đấu nhóm, bang chiến, liên server).
- `DailyGet ["WORLD_CHAT_COUNT"]` hiện trả `0` từ `handlers/zzz_shop.js` (đúng khi
  `WORLD_CHAT_FREE_COUNT = 0`); nếu config đặt > 0 thì phải chuyển lệnh này sang vùng chat.
- Spam/nội dung cấm (lọc từ ngữ), mute/khoá chat, chat riêng nhiều người: không có trong client.
- Nhắn riêng cho người ở server khác: server tìm server của người nhận qua `S.onlineState(id)` (đang
  online) hoặc danh bạ tên của các server đã nạp (`name_index.servers()`; client gửi kèm
  `send_to_name`). Không xác định được (người nhận offline ở server chưa từng có ai đăng nhập trong
  tiến trình này) thì tin nằm ở kho Riêng của server NGƯỜI GỬI — người nhận sẽ không thấy.
