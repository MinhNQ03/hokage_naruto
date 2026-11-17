# VIP, quà nạp đầu, quà VIP, nạp kim cương / thẻ tháng — đặc tả

Nguồn: bảng `vip_level` (20 dòng), `goods` (19), `goods_drop` (19), `box`/`box_drop` (50041, 50051, 50061, 50071, 50091), `global_var`;
client `modules/gift/GiftView.js`, `modules/shop/ShopStone.js`, `utils/DropMenu.js:455-480`, `MainScene.js:1062-1082,2234`, `modules/guide/AbnormalRewardView.js`.
Bảng giá gói nạp (goods 1001-3105): xem `shop.md` mục 2. File này nói phần VIP và quà.

## Lối vào và điều kiện mở
- Icon quà (libao) ở làng: `btn_gift` (`MainScene.js:1035`) → `GiftView` (`:2234`). Hiện icon theo thứ tự: chưa nhận quà nạp đầu (`had_recharge_gift == 0`) → quà VIP5 → VIP9 → VIP11 → VIP13 (`MainScene.js:1066-1082`).
- Nạp kim cương: `ShopStone` (nút "Nạp" ở HUD). Thanh VIP: `vip_exp / vip_level[vip_lv].upg_vip_exp` (`ShopStone.js:701-709`).
- Không có khoá cấp đội; VIP là điều kiện riêng của từng thứ (bảng `goods2.need_vip_lv`, tab Chiến Thuật VIP 11, ...).

## Lệnh
| Lệnh | params | client đọc |
|---|---|---|
| `ReceiveFirstRecharge` | `[]` (`GiftView.js:134`) | chỉ lỗi/không lỗi; đặt `had_recharge_gift = 1` |
| `ReceiveVipGiftBag` | `[5|9|11|13]` (`GiftView.js:183`); `[0]` ở `AbnormalRewardView.js:63` (bản "biến thái", ẩn) | lỗi/không lỗi; đặt `had_vipN_gift = 1` |
| `DailyGet`/`DailyInfo` | key `FIRST_RECHARGE`, `VIP_GIFTBAG_5/9/11/13` (`DropMenu.js:459-478`) | cờ đã nhận |
| `GoodsInfo` | `["1001;1002;…;1007"]` (`ShopStone.js:363`) | `goodsId` (chuỗi `;`), `buyCount` (chuỗi `,`) (`:344-346`) |
| `CreateOrder` / `RechargeSuccess` | `[goodsId, channel]` (`ShopStone.js:484-487`) | SDK thanh toán thật, ngoài phạm vi test local |

## Quy tắc
- **Quà nạp đầu** (`FIRST_RECHARGE_ID = 50041`, `box_drop`): 50 hồn `20540` (type 6), **5.000.000 vàng** (type 4), **500 thể lực** (type 10), **5.000 kim cương** (type 5).
- **Quà VIP**: VIP5 = box `50051` (30× hồn `20130`); VIP9 = `50061` (50× hồn `20260`); VIP11 = `50071` (50× hồn `20370`); VIP13 = `50091` (100× hồn `20450`). Client chặn nếu `vip_lv < N` (toast `error_16001`, `GiftView.js:178-180`).
  Thứ tự cố định 5 → 9 → 11 → 13, mỗi quà nhận 1 lần (`had_vip*_gift`). (Hồn type 6 → vào túi như vật phẩm `item_type=2`.)
- **Cấp VIP**: `vip_level[vip].upg_vip_exp`: 0 cho VIP0-7, **500** (VIP8), 1.500 (9), 3.000 (10), 10.000 (11), 50.000 (12), 100.000 (13), 500.000 (14), 1.000.000 (15-19).
  Client dùng hàng `vip_lv` hiện tại làm exp CẦN để lên cấp kế (`ShopStone.js:701-709`). Nguồn VIP exp: **MUA gói/thẻ** (`+25 exp mỗi 1$ giá đơn` — luật người dùng chốt 17/11 sau khi so giá, J293: `server/vip_exp.js`, áp cho cả mua bằng ví và GM cấp tay; chuyển tiền vào VÍ thì KHÔNG cộng, chỉ cộng lúc mua), thưởng nhiệm vụ ngày type 10 (`daily_task` 100/80 exp mỗi việc), box type 12 (`BOXDROPTYPE_Vip`) cộng thẳng.
- **Tài khoản test**: `INIT_VIP = 8` → mọi quyền VIP ≤ 8 mở ngay (trần điểm kỹ năng 53, mua thể lực 17 lượt/ngày, mua vàng 60 lượt/ngày: `shop.md`, `hero_growth.md`).
- **Nạp kim cương** (goods 3001-3007): +`amount` kim cương, lần đầu tặng thêm đúng bằng `first_buy_extra_stone` (`goods_drop`); thẻ tháng/tuần 3101-3105 (`shop.md`). Giá hiển thị `"$" + price/100`.
  `GoodsInfo` trả `buyCount` để biết đã mua lần đầu chưa (tặng thêm chỉ lần đầu).

## Hiệu ứng phụ
- Nhận quà: đẩy `PlayerAttr` (vàng/kim cương/thể lực) + `Item` (hồn); `had_*` cập nhật qua `DailyGet` sau reload.
- Mua gói/thẻ tăng `vip_exp` → có thể tăng `vip_lv` → mở tiếp quà VIP và trần mua. Màn Nạp nhận `PlayerAttr` (số VIP mới) ngay TRƯỚC gói `RechargeSuccess` nên thanh VIP đổi liền sau khi mua, không phải mở lại (J293).

## Kỳ vọng cho tài khoản mới
- `vip_lv = 8`, `vip_exp = 0`, thanh VIP hiện `0/500` tới VIP9. Icon quà hiện (chưa nhận quà nạp đầu).
- Quà VIP5 không bấm được trước khi nhận quà nạp đầu (client luôn mở quà nạp đầu trước, `GiftView.js:62-66`); sau đó VIP5 (đủ vì VIP 8 ≥ 5), VIP9 cần nạp thêm 1.000 vip_exp.
- Nhận quà nạp đầu khi chưa nạp thật: **KHÔNG được nhận** — người dùng chốt 2026-11-01 (bug #118). Client không
  kiểm (`GiftView.js:117-134` luôn cho bấm "Nhận" rồi để server quyết), nên server phải từ chối bằng câu tiếng
  Việt "Bạn cần nạp lần đầu để nhận quà nạp đầu" và không trao gì.
- Nguồn "đã nạp" là **bản ghi nạp thật**, không phải VIP: bảng `recharge_orders` (`db/migrations/001_init.sql`)
  có đơn `status='paid'`; server ghi nhận lúc cấp gói (`work/admin/api/recharge.js` — trang "Nạp & các gói") vào
  bộ đếm của nhân vật `misc.recharge.count` (`recharge_gifts.js`), online hay offline đều ghi được. KHÔNG dùng
  `vip_exp`/`vip_lv` vì VIP exp còn đến từ nhiệm vụ ngày, quà, box.

## Công thức cho oracle.js
`vipUpgradeExp(vip)`, `firstRechargeReward()`, `vipGiftReward(n)`, `rechargeGoods(id)`.

## Hiện trạng mock
| Lệnh | handler | đúng/sai/thiếu | ghi chú |
|---|---|---|---|
| `ReceiveFirstRecharge` | `handlers/zzz_gifts.js` → `server/recharge_gifts.js` `claimFirst` | đúng | trao CẢ rương `box_drop[FIRST_RECHARGE_ID]`, 1 lần/nhân vật, và chỉ khi đã nạp (#118: `misc.recharge.count > 0`) |
| `ReceiveVipGiftBag` | `handlers/zzz_gifts.js` → `claimVip` | đúng | thứ tự 5 → 9 → 11 → 13, cần `vip_lv >= N`, cần quà nạp đầu trước |
| `dailyCount` cờ nhận | `zz_events.js:111-119` | thiếu | không trả `FIRST_RECHARGE`, `VIP_GIFTBAG_*` cho tài khoản mới (admin có `FIRST_RECHARGE:1`) |
| `vip_exp` | `server/vip_exp.js` + `state.addVipExp`; cộng khi mua ở `wallet.createOrder` và admin cấp tay (`admin_notify` delta `vip_exp` / ghi thẳng DB khi offline) | đúng (J293) | trước J293 luôn 0 vì không đường nào cộng; test `tests/t293_vip_exp_recharge.js` (21 PASS; vd thẻ tháng 120$ ⇒ +3.000, gói 2.500 KC 24,75$ ⇒ +619). Mốc tiền tương ứng (1.000đ = 4$ ví): VIP9 ~5.000đ · VIP10 ~20.000đ · VIP11 ~50.000đ · VIP12 ~150.000đ · VIP13 ~650.000đ · VIP14 ~1,65tr · VIP15 ~6,65tr |
| `GoodsInfo` | `handlers/g3.js:14` | **sai** | `{goods: []}` thay vì `{goodsId, buyCount}` → TypeError ở `ShopStone.js:344` |
| `CreateOrder`/`RechargeSuccess` | `zzz_unmodeled.js:30-31` | thiếu hợp lệ | cổng thanh toán, giữ lỗi |
| `GetLvReward`/`GetLvRewardInfo` | `zzz_charges.js:74`, `rpc_handlers.js:18` | thiếu hợp lệ | bảng `lv_reward` rỗng trong config (0 dòng) → không có quà theo cấp để đối chiếu |
