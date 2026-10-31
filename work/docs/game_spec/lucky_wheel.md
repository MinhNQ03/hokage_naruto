# Vòng quay may mắn (Lucky / 转盘) — đặc tả

Nguồn: client `modules/lottery/{LotteryView,LotteryRewardView,LotteryRewardViewX10}.js`, `modules/active/ActivityDataManager.js`, `MainScene.js:2797-2873`.
**Cấu hình vòng quay KHÔNG nằm trong `ConfigData.json`**: bảng `server_activity` chỉ có 1 dòng (không phải vòng quay) và không có bảng `lucky`. Phần thưởng, giá, giới hạn do server thật gửi
qua `LuckyInfo` → mọi con số thật của game gốc **chưa xác định** từ repo. Ghi rõ những gì client yêu cầu.

## Lối vào và điều kiện mở
- Icon vòng quay trên làng (`MainScene.updateZhuanPanPos`, `:2797`) xuất hiện khi `GetAllEvents` có hoạt động `types === 101` đang trong khoảng `from_time..to_time` (`ActivityDataManager.js:36-40`).
- Không có điều kiện cấp đội/VIP trong client; tab theo `gold_enable / item_enable / stone_enable` (`ActivityDataManager.js:84-96`).

## Lệnh
| Lệnh | params | reply client đọc |
|---|---|---|
| `LuckyInfo` | `[]` (`ActivityDataManager.js:79`) | `luckys[activityId]` (= `basic`) và `items[activityId][]` — cả hai bắt buộc, thiếu → không vẽ |
| `PlayerLuckyInfo` | `[activityId]` | `consume.gold`, `consume.item`, `consume.stone` = số lượt đã quay (`LotteryView.js:549,555,567`) |
| `Lucky` | `[activityId, tab, count]`, tab 1 vàng / 2 kim cương / 3 vật phẩm; count 1 hoặc 10 (`LotteryView.js:652,732`) | `logs[]` |
| `LuckyLogs` | `[activityId]` | `logs[]` |
| `Lantern` (push) | — | `lantern.params[1]` = id vật phẩm hiển thị đèn lồng |
`basic` client đọc: `id, name, descble, gold_enable/stone_enable/item_enable, gold_cost/stone_cost, item_id/item_amount, gold_limit/stone_limit/item_limit` (`LotteryView.js:66-88,550-570`).

## Quy tắc
- Mỗi lượt tốn `*_cost` của tab; mười lượt = 10× (không có chiết khấu trong client); giới hạn lượt `*_limit`; client chỉ HIỂN THỊ `đã quay` = `consume.*` và `drawMax` (`LotteryView.js:545-573`), việc chặn do server.
- Phần thưởng lấy từ `items[]` với `seq`, `lucky_type`, `item_type`, `item_id`, `item_amount`. Xác suất do server quyết (không có `weight` trong client).

## Hiệu ứng phụ
- Sau khi quay: client gọi lại `PlayerLuckyInfo` (`:648,:729`), thêm log. Chưa kiểm hiệu ứng nhiệm vụ.

## Kỳ vọng cho tài khoản mới
- Không xác định được từ config. Tài khoản mới không thấy vòng quay nếu server không có hoạt động `types=101` đang mở.

## Hiện trạng mock
| Lệnh | handler | đúng/sai/thiếu | ghi chú |
|---|---|---|---|
| `GetAllEvents` (có `types:101`) | `handlers/zz_events.js:42-...` | **tự chế** | hoạt động 9101 "Vòng quay may mắn" là dữ liệu bịa của mock (50.000 vàng / 100 kim cương, 12 ô mỗi tab, `luckyBasic` `:78-83`) |
| `LuckyInfo/PlayerLuckyInfo/LuckyLogs/Lucky` | `zz_events.js:157-178` | gần đúng hợp đồng | trừ vàng/kim cương theo `luckyBasic`; không kiểm `*_limit`; thưởng chọn ngẫu nhiên đều (không có `weight`) |
