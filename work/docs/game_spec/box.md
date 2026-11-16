# Rương Bí Kíp (Thiên Đường / Động Lực / Chiến Thuật) và rương đầu — đặc tả

Nguồn: bảng `box` (2.650 dòng), `box_drop` (cột `box_id, type, item_id, amount, weight, drop_limit, day_limit, next_id`), `global_var`;
client `modules/treasureBox/{TreasureBoxView,TreasurePopup,BoxShowHero}.js`, `baseConfig/ConfigBox.js`. Rương trong túi (mở bằng `UseItem`): `bag.md`.

## Lối vào và điều kiện mở
- Làng → Bí Kíp (`TreasureBoxView`), 3 tab theo `BoxType` (`ConfigBox.js:13-16`): 1 = Thiên Đường (đồng, trả **vàng**), 2 = Động Lực (vàng, trả **kim cương**), 3 = Chiến Thuật (thần bí).
- Không có khoá cấp cho tab 1 và 2 (mở từ đầu, hướng dẫn bước 2→4 dùng đúng màn này, `TreasureBoxView.js:596-600`).
- Tab Chiến Thuật: nút mua chỉ nhận khi `vip_lv >= 11` (`TreasureBoxView.js:559-563`).

## Lệnh
| Lệnh | params | reply / push client đọc |
|---|---|---|
| `BuyBox` | `[boxType, count]`, count = 1 hoặc 10 (`TreasureBoxView.js:608,615`, `TreasurePopup.js:247`) | `data.items[]` = `{type,item_id,amount}`; thiếu → lỗi (`TreasureBoxView.js:178-195`) |
| `DailyGet` | `["BRONZE_BOX_TODAY_BUT_COUNT"…]` | `dailyCount` (`TreasureBoxView.js:40-44`) |
| `ServerInfo` | `[]` | `playerInfo.GOLD_BOX_COUNT`, `GOLD_BOX_LAST_BUY_TIME`, `FIRST_BUY_NONE_FREE_BRONZE_BOX`, `FIRST_BUY_NONE_FREE_GOLD_BOX` (`:57-66`) |
| `Hero2Soul` (push) | — | `data.heroId` (trúng ninja trùng) — `hero_growth.md` mục 4 |

## Quy tắc
- Giá (`box.price_type`: 1 = vàng, 2 = kim cương): Thiên Đường 1 lượt = `box[NORMAL_BRONZE_ID=50011].open_price` = **10.000 vàng**; Động Lực = `box[NORMAL_GOLD_ID=50021]` = **200 kim cương**.
  Mười lượt = `open_price × 10 × TEN_DISCOUNT` (0,9 cho cả hai): **90.000 vàng** / **1.800 kim cương** (`TreasureBoxView.js:284,409`).
  Chiến Thuật = 3.000 kim cương/lượt (`TreasureBoxView.js:475`; `box` 50031..50037).
- Lượt đầu tiên (hướng dẫn): lượt 1 Thiên Đường dùng `FIRST_BRONZE_BOX_ID=50013` (miễn phí, `open_price=0`) → **Tenten (hero 10250)**; lượt 1 Động Lực dùng `FIRST_GOLD_BOX_ID=50023` (miễn phí) → **Naruto (hero 10020)**.
  Lượt có phí đầu tiên: `FIRST_NONE_FREE_BRONZE_BOX_ID=50014` (10.000 vàng) / `FIRST_NONE_FREE_GOLD_BOX_ID=50024` (200 kim cương).
  Mười lượt Động Lực đầu: 9 lần `50025` + 1 lần `50026` (`FIRST_TEN_GOLD_BOX_IDS`). Mười lượt thường: 9 lần `NORMAL_*` + 1 lần `ADNV_*` (50012 / 50022).
- Lượt miễn phí hằng ngày (bản iOS gốc): đồng `BRONZE_FREE_COUNT = 5`/ngày (7 nếu thẻ vàng, `GOLD_CARD_USER_BRONZE_FREE_COUNT`), cách nhau `BRONE_FREE_TIME = 600` s; vàng miễn phí mỗi
  `GOLD_FREE_TIME = 172.800` s (2 ngày; thẻ bạch kim `WHITE_GOLD_CAED_GOLD_BOX_FREE_CD = 129.600`).
  **Bản web này đã vá**: `refreshPaidDraw` luôn hiện giá trả tiền (`TreasureBoxView.js:226-233`, comment "Paid draws only") nên UI web không có nút miễn phí; số `free_time_up` vẫn đếm `5 - BRONZE_BOX_TODAY_BUT_COUNT`.
- Xác suất: mỗi lượt chọn 1 dòng của `box_drop[box_id]` với tỉ lệ `weight / Σ weight`. Thiên Đường 50011: 69 dòng, Σ weight = 122 (types: 7 = mảnh nhẫn ×39, 6 = hồn ×16, 2 = nhẫn ×8, 1 = vật phẩm ×6);
  Động Lực 50021: 83 dòng, Σ weight = 133 (7 ×40, 6 ×33, 1 ×10). `ADNV_*` (50012/50022) cùng bảng `box_drop` hiện tại. `drop_limit`, `day_limit`, `next_id` dùng để giới hạn lặp/mở chuỗi (chưa thấy client đọc).
- Trúng ninja trùng → hồn (xem `hero_growth.md` mục 4); trúng ninja mới → vào danh sách ninja.
- Mọi phần thưởng vào túi (`type`: 1 vật phẩm, 2 nhẫn, 3 ninja, 4 vàng, 5 kim cương, 6 hồn, 7 mảnh, 10 thể lực, 13 ninja tool, `ConfigBoxDrop.js:7-19`).

## Hiệu ứng phụ
- `BuyBox` xong client gửi `DailyInfo` (`TreasureBoxView.js:192`) để cập nhật bộ đếm; sau đó cập nhật túi (`updateBag`).
- Hướng dẫn: bước 2/3→4 chuyển khi mua (`buyOne` `:596-600`).
- Nhiệm vụ ngày có loại mở rương? (`daily_task` — thuộc TSb; chưa kiểm ở đây.)

## Kỳ vọng cho tài khoản mới
- Tutorial: lượt Thiên Đường đầu miễn phí → Tenten; lượt Động Lực đầu miễn phí → Naruto; vàng 1.000.000 và kim cương 10.000 **không đổi** sau hai lượt này.
- Sau đó Thiên Đường 1x −10.000 vàng (1.000.000 → 990.000), 10x −90.000; Động Lực 1x −200 kim cương, 10x −1.800.
- Số ninja sau tutorial: 10070 (INIT) + 10250 + 10020 = 3 (`account.md`). Game thật hiện Naruto/Sasuke/Sakura (+ Danzo) — khác (bug #21).

## Công thức cho oracle.js
`boxPrice(boxType, count)`, `boxPools(boxType)`, `boxDropProbability(boxId)` (weight/Σweight).

## Hiện trạng mock
| Lệnh | handler | đúng/sai/thiếu | ghi chú |
|---|---|---|---|
| `BuyBox` | `handlers/z_box.js:17-40` | đúng phần giá/pool | lượt 1 miễn phí, lượt 2 `firstPaid`, 10x theo `discount`; mỗi phần thưởng `S.grant` vào túi/ninja |
| lượt miễn phí/ngày | `z_box.js` + `zz_events.js:114-118` | **thiếu** | `BRONZE_BOX_TODAY_BUT_COUNT`/`BRONZE_BOX_LAST_BUT_TIME` không bao giờ gửi; mock luôn trừ 10.000 vàng (không có 5 lượt miễn phí/ngày, không CD 600 s / 2 ngày) |
| Chiến Thuật (boxType 3) | `z_box.js` buyMyster (T281) | **đã có** | VIP ≥ 11, rương theo thứ MYSTER_BOX_IDS[getDay()], 3.000 KC, tỉ lệ box_drop gốc |
| `Hero2Soul` push | `state.js:135-141` | chưa xác định | xem `hero_growth.md` |
| `drop_limit/day_limit/next_id` | `state.js` `drawFrom` | chưa kiểm | mock bốc theo weight đơn thuần |
