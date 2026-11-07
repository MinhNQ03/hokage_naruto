# T47 — nguồn sự kiện màn Hoạt động (game) so với admin Chu kỳ

Client dựng màn từ 2 nguồn (ActiveView.js:548-554 `_getGroupsByLabel`): sự kiện server (lệnh `GetAllEvents`) và `Config.activity` (gắn cứng vào thẻ 99).

| Nguồn | Game hiện? | Admin trước T47 | Sau T47 |
|---|---|---|---|
| `server/data/events.json` qua `activity_store.eventsForClient` (handler `GetAllEvents` ở `handlers/zz_events.js:278`) | Có, mọi thẻ | Sửa được | Sửa được (cây Thẻ > Nhóm > Sự kiện; nhóm types 15 thành bảng dòng đổi) |
| `Config.activity` = bảng `server_activity` của ConfigData.json (hiện 1 dòng: id 1001 "Nạp Lần Đầu;Quà Tân Thủ"), luôn nằm thẻ 99 "Sự Kiện Khác" | Có (trừ khi đã qua) | Chỉ ở bảng riêng cuối trang, không có trong cây | Có trong cây, thẻ 99, chỉ đọc, ghi "nguồn: ConfigData.json bảng server_activity; sửa ở file config" |
| Vòng quay (events types 101: Gold/Diamond/Medal Roulette, id 4002-4004) | Có nút quay | Sự kiện sửa được ở cây; NỘI DUNG vòng quay (ô, giá, trọng số) không thấy | Sự kiện vẫn sửa ở cây; ô/giá/trọng số nằm ở `server/data/lucky_wheels.json` (handler `LuckyInfo`, `zz_events.js:67-71,312`), không sửa ở trang này |
| Nạp lần đầu / thẻ tháng (`FIRST_RECHARGE`, `MONTH_CARD_FOREVER`, `side_effects`/`zz_events.js:157`) | Chỉ là cờ trạng thái nhân vật, không phải mục trong danh sách | Không liên quan | Không liên quan (sửa ở trang Nạp & các gói) |
| `handlers/z_seed_shop.js:50`, `rpc_handlers.js:18,25` (`GetAllEvents` rỗng) | Không: bị `zz_events.js` ghi đè (nạp sau cùng) | — | — |

Kết luận: nguồn game hiện mà cây admin thiếu = đúng 1 (`Config.activity`/server_activity); đã đưa vào cây dạng chỉ đọc. Không còn nguồn thứ ba gửi sự kiện cho màn Hoạt động.
Ghi chú dữ liệu: bản `events.json` trong repo có Scroll Exchange (id 120001) là types 100 (chỉ hiển thị), không phải types 15; bảng dòng đổi chỉ hiện khi MỌI dòng của nhóm là types 15 (đổi types của sự kiện rồi nhóm sẽ thành bảng).
