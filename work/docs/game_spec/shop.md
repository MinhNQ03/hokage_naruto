# Cửa hàng (shop / goods2 / bán đồ) — đặc tả

Nguồn: `work/decoded/res_vn/res/ConfigData.json` (bảng `shop`, `goods`, `goods_drop`, `box_drop`, `item`,
`equip`, `goods2`, `global_var`), client `work/client/src`, mock `work/server`. Mọi con số ghi kèm
`bảng.cột` hoặc `file:dòng`; chỗ không xác định ghi rõ lý do.

## Lối vào
- **HUD nút “+” cạnh vàng** → `ShopGold` (`MainScene.js:903` → `MainScene.js:2309`): mua vàng bằng kim cương.
- **HUD nút “+” cạnh thể lực** → `ShopSp` (`MainScene.js:906` → `MainScene.js:2319`): mua thể lực bằng kim cương.
- **HUD nút “+” cạnh kim cương + icon túi tiền** (`MainScene.js:909`, `MainScene.js:1009`) → `ShopStone`
  (`MainScene.js:2329`): shop nạp/RMB (thẻ tháng, gói kim cương, gói 直购).
- **Bản đồ “六道商人 / Lục Đạo Thương Nhân”** (vùng `shop_liudao`, khoá `global_var.LIUDAO_SHOP_OPEN_LV=30`,
  `MainScene.js:601-609`) → `goLiudao` (`MainScene.js:2532-2537`) — **nhưng mở `ShopNinja(ShopType.SHOP_NINJA, …)`,
  tức shop_type 1**, không phải shop_type 3 (xem “Hiện trạng mock” dòng cuối).
- **Tab trong `ShopNinja`** (`initTab` `ShopNinja.js:265-312`, chọn tab `ShopNinja.js:329-410`) phủ shop_type
  `1,2,3,4,5,6,7,9` (mảng `shopList:[0,1,2,3,4,5,6,8,9]` cộng 1, `ShopNinja.js:29`). Khoá cấp khi bấm tab:
  shop_type 2 ≥ `MYSTERY_SHOP_OPEN_LV=15`, 3 ≥ `LIUDAO_SHOP_OPEN_LV=30`, 4 ≥ `ARENA_OPEN_LV=10`,
  5 ≥ `NINJA_FIGHT_OPEN_LV=30`, 6 ≥ `GROUP_OPEN_LV=30`, 7 ≥ `DARK_ARENA_OPEN_LV=52`,
  9 ≥ `CS_DARK_ARENA_OPEN_LV=70` (`ShopNinja.js:340-405`, giá trị `global_var`).
- **Bản đồ “博人商店”** (`goBoRen`, `MainScene.js:2495-2502`): chặn cứng `team_lv < 90`; màn này dùng
  `GetSoulShopInfo`/`BuySoulShopItem`, **không** dùng bảng `shop`.
- **Bán đồ trong túi**: `BagSellPopup` (`modules/bag/BagSellPopup.js:116,135`) → `SellEquip`/`SellItem`.
- **Bán nhanh**: `ShopSellView` chỉ mở từ `ShopNinja.checkoutSellItem` (`ShopNinja.js:538-556`), và bộ lọc
  `id >= 10040 && id <= 19999` (`ShopNinja.js:547`) loại 46/52 vật phẩm `item_type=5`; chỉ 6 id
  `50010,50020,50030,50040,50050,50060` lọt → popup gần như không bao giờ hiện.

## Lệnh & listener
| Lệnh | params | client gửi (file:dòng) | field reply client đọc (file:dòng) |
|---|---|---|---|
| `ShopInfo` | `[shop_type]` | `ShopNinja.js:69`, `:411`, `ShopBuyView.js:131` | `playerShop.info` = chuỗi JSON `{"<rowId>_<dropId>": 0/1}`, `playerShop.discount_info` = chuỗi JSON hoặc `""` (`ShopNinja.js:81-92`) |
| `BuyShopGoods` | `[rowId, shop_type, dropId]` | `ShopBuyView.js:136` | không đọc field, chỉ cần không lỗi rồi xin lại `ShopInfo` (`ShopBuyView.js:121-132`) |
| `GetSoulShopInfo` | `[playerId]` | `ShopBoRen.js:37` | `heroIds[]`, `buyedHeroIds[]`, `boxIds` (map slot→box_drop id) (`ShopBoRen.js:70-79`) |
| `BuySoulShopItem` | `[heroId, slotIndex, playerId]` | `ShopBoRen.js:215` | `extraItems[]` cộng vào popup (`ShopBoRen.js:202`) |
| `SellItem` | `[itemId, count]` | `BagSellPopup.js:135` | không đọc field (`BagSellPopup.js:120-133`) |
| `SellEquip` | `[equipId, count]` | `BagSellPopup.js:116` | không đọc field (`BagSellPopup.js:101-114`) |
| `SellManyItems` | `["id,id,…"]` | `ShopSellView.js:62` | không đọc field (chỉ đóng popup, `ShopSellView.js:44-54`) |
| `BuyGoods2` | `[goods2Id]` | `ShopGold.js:122`, `ShopSp.js:78`, `ShopNinja.js:478` | không đọc field; sau đó tự xin `DailyGet` |
| `DailyGet` | `[key]` | `ShopGold.js:78`, `ShopSp.js:51`, `ShopNinja.js:122`, `ShopNinja.js:411` | `key`, `value` (`ShopGold.js:33`, `ShopSp.js:30`, `ShopNinja.js:66`) |
| `Goods2Crit` (push) | — | listener `ShopGold.js:80-87` | `crit` (chỉ cần có để bật animation bạo kích) |

## Quy tắc
### 1. Bảng `shop` — 54 dòng, `shop_type` quyết định màn nào
| shop_type | Tên (cột `name`) | id | `price_type` | `price` | Ghi chú |
|---|---|---|---|---|---|
| 1 | 忍者商店 (shop Mộc Diệp) | 1–3 | 1 (vàng) | 50000 | |
| 1 | 忍者商店 | 4–6 | 2 (kim cương) | 100 | |
| 2 | 神秘商人 | 7–12 | 2 | 300,300,200,400,400,400 | khoá LV15 |
| 3 | 六道商人 | 13–18 | 2 | 500×3, 1000×3 | id 16–18 `discount_info="0.9,1,1"` |
| 4 | 竞技商人 | 19–24 | 10 | 400×3, 800×3 | id 22–24 `0.9,1,1` |
| 5 | 忍界商人 | 25–30 | 11 | 1000×3, 2000×3 | id 28–30 `0.9,1,1` |
| 6 | 公会商人 | 31–36 | 12 | 500×3, 1000×3 | id 34–36 `0.9,1,1` |
| 7 | 影之商人 | 37–42 | 13 | 200×3, 400×3 | id 40–42 `0.9,1,1` |
| 9 | 跨服商城 | 43–48 | 14 | 12000,500,1000,1000,2000,2000 | |
| 10 | 跨服工会战商店 | 49–54 | 15 | 650,650,2000,2000,2400,2400 | |

- `price_type` → tiền tệ: `ShopPriceType` (`baseConfig/ConfigGoods.js:131-140`) và `ConfigGoods2`
  (`ConfigGoods.js:117-127`) trùng nhau: `1=PRICE_GOLD` (vàng), `2=PRICE_STONE` (kim cương),
  `3=PRICE_RMB` (tệ), `10=PRICE_PK` → `arena_point`, `11=PRICE_WAR` → `ninja_point`,
  `12=PRICE_UNION` → `group_point`, `13=PRICE_SHADOW` → `dark_arena_point`,
  `14=PRICE_CS_SHADOW` → `cs_dark_arena_point`, `15=PRICE_CS_UNION` → `cs_group_point`, `50=PRICE_SP` (thể lực).
  Ánh xạ túi đồ: `ShopItemRender.getMoney` (`ShopItemRender.js:79-96`).
- Mỗi dòng `shop` bán **một dòng `box_drop` thuộc `shop.box_id`**: client ghép khoá `"<rowId>_<dropId>"`,
  tra `Config.shop[rowId]` và `Config.box_drop[shop.box_id][dropId]` (`baseModel/ShopItem.js:22-34`).
  `shop.box_id` 70011–70096; ví dụ pool 70011 = 26 dòng `type=2` (equip 20101…), pool 70034 = 24 dòng
  `type=7` (mảnh nhẫn thuật 31101…), pool 70091 = 1 dòng `type=1 item_id=10210 amount=5`.
- Giá hiển thị = `parseInt(shop.price * discount)` với `discount` = `playerShop.discount_info[key]` hoặc 1
  (`ShopItemRender.js:69`, `ShopBuyView.js:111`); client chặn mua nếu thiếu tiền (`ShopBuyView.js:116`).
  **Cột `shop.discount_info` (15 dòng id 16–18,22–24,28–30,34–36,40–42 = `"0.9,1,1"`) chỉ có tác dụng nếu
  server gửi `discount_info`; mock gửi `""`** → hiện không giảm giá.
- `box_drop.day_limit` / `drop_limit`: 48/11950 dòng có `day_limit>0`, 513 dòng có `drop_limit>0`; **client
  không đọc 2 cột này** (không có trong `ConfigBoxDrop`, `baseConfig/ConfigBoxDrop.js:21-31`) → giới hạn
  phải do server áp.
- Lượt mua/ngày của shop: server thật giới hạn **mỗi dòng 1 lượt cho mỗi lần refresh** (client vẽ “đã bán” khi
  `playerShop.info[key] === 0`, `ShopItemRender.js:20-24`), và **làm mới theo giờ**: shop Mộc Diệp 9h/12h/18h/21h
  (`ShopNinja.js:167-176`), các shop còn lại 21h (`LANSTR.ShopNinja_h21shuaixin`, `ShopNinja.js:185-258`).
  **Không có mốc 0h/5h nào trong code shop** (đã grep `ShopNinja|ShopBuyView|ShopItemRender|ShopGold|ShopSp`).
- Mua lượt làm mới shop bằng `goods2`: 4001 (shop 1), 5001 (shop 2), 6001 (shop 3), 7001 (shop 4), 8001 (shop 5),
  9001 (shop 6), 13001 (shop 7), 16001 (shop 9), 9051 (shop 10) — `ConfigGoods2.ID_SHOP_*`
  (`ConfigGoods.js:99-112`). Giá theo bậc: `goods2[4001]` 50 dòng, bậc 1 = 10 kim cương, bậc 2 = 20, bậc 3 = 30…

### 2. Bảng `goods` + `goods_drop` — gói mua trực tiếp bằng tệ (shop nạp)
- `goods`: 19 dòng. `price_type=3` (RMB), giá đơn vị **cent**: 1001=`495`, 1002=`2495`, …, 3001–3007 =
  2475…374975, 3101 thẻ tháng 5990, 3102 trọn đời 29990, 3103 thẻ tháng vàng 14990,
  3104 thẻ tuần vàng 9990, 3105 thẻ tuần bạch kim 29990. Cột `buy_count` = số lần mua được (1001 = 2, còn lại
  0/1). Client lọc `id >= 3001` để hiện tab nạp (`ShopStone.js:35,553`).
- `goods_drop` (19 dòng) nối `goods_id` → phần thưởng: `type` theo `BOXDROPTYPE_*`
  (`ConfigBoxDrop.js:7-19`): 1001–1007 → `type=15` (`target_id` 101001–101007, box 直购礼包 5 món);
  3001–3007 → `type=5` (kim cương) `amount` 2500…375000, `first_buy_extra_stone` = **tặng thêm đúng bằng
  `amount`** ở lần mua đầu; 3101–3105 → `type=11/14/12/16/17` (thẻ tháng/tuần) `amount` 30/0/30/7/7 ngày,
  `first_buy_extra_stone` 6000/30000/15000/10000/30000.
- Client đọc gói 直购 bằng `Config.goodsDrop[goodsId].target_id` rồi mở `Config.box_drop[target_id]`
  (`ShopStone.js:430-434`); giá hiển thị `"$" + price/100` (`ShopStone.js:456`).

### 3. Bảng `goods2` — 742 dòng, 26 id, `id` = "mua cái gì", `buy_count` = bậc giá
| id | nghĩa (`ConfigGoods2.*`) | type | `price_type` | bậc 1 (giá → giá trị) | `need_vip_lv` cao nhất |
|---|---|---|---|---|---|
| 1001 | `ID_SP` thể lực | 1 | 2 (kim cương) | 75 → 75 thể lực | 20 (41 bậc) |
| 2001 | `ID_GOLD` vàng | 2 | 2 | 10 → 10.000 vàng | 20 (250 bậc) |
| 3001 | `ID_PK_BUY` lượt đấu trường | 3 | 2 | 50 → 5 lượt | 20 (21 bậc) |
| 9101 | `ID_SKILL_BUY` điểm kỹ năng | 10 | 2 | 20 → 20 điểm | 20 (21 bậc) |
| 4001… | `ID_SHOP_*` refresh shop | 4… | 2 | 10 → 1 lượt | 0 |

- **Chỉ số bậc**: client luôn lấy `Config.goods2[id][count + 1]` với `count` = `DailyGet
  PLAYER_GOODS2_COUNT_ID_<id>` (`Config.js:858-862` nạp mảng 1-based theo `buy_count`; dùng ở
  `ShopGold.js:56-59`, `ShopSp.js:32-34`, `ShopNinja.js:67`), tức **bậc kế tiếp chưa mua**, không phải bậc
  `count`.
- **Trần lượt mua/ngày**: thể lực = `vip_lv*2 + 1` (`ShopSp.js:41,46` → VIP 8 = **17**); vàng = `buy_count`
  lớn nhất trong `goods2[2001]` có `need_vip_lv <= vip_lv` (`ShopGold.js:42-53` → VIP 8 = **60**; VIP 0 = 5);
  điểm kỹ năng: bậc có `need_vip_lv<=8` → tối đa **9**; lượt đấu trường tối đa **7** ở VIP 8.
- `goods2.reset_type` toàn bảng = 0, riêng 17001/19001–19004 = 1; **client không đọc cột này** → chưa xác
  định nghĩa (lý do: không có cột remark và không có chỗ dùng trong client).
- **Bạo kích khi mua vàng**: `global_var.BUY_GOLD_CRIT = 20` (remark “购买金币暴击几率 100以内数值” = xác suất
  trên 100 → **20%**). Client chỉ phản ứng với push `Goods2Crit` (`ShopGold.js:80-87`, hiện “x2”), và
  đoạn cộng vàng thật nằm ở server. Client hiển thị `goldAmount = good.price * 1000`
  (`ShopGold.js:65`), khớp `MONEY_2_GOLD = 1000` và cột `goods2.value` (= `price*1000`).
- Bậc giá đã tiêu: ví dụ `goods2[2001]` bậc 1 = 10 kim cương → 10.000 vàng; bậc 60 = 600 kim cương → 600.000
  vàng; `goods2[1001]` bậc 17 = 200 kim cương → 200 thể lực.

### 4. Giá bán vật phẩm / trang bị
- Vật phẩm: `item.sell_price` (bảng `item`, 588 dòng, 332 dòng = 0). Màn bán đọc `config.sell_price`
  (`BagSellPopup.js:61,85`).
- Trang bị: client gán `Config.equip.sell_price = equip.offer_pc` (`Config.js:531`), server cũng dùng
  `offer_pc` (`zzz_shop.js:111`). 186 dòng `equip`, 30 dòng `offer_pc = 0`.
- `ShopSellView` tính tổng `Σ amount × sell_price` (`ShopSellView.js:25`) nhưng **chỉ gửi danh sách id**
  (`ShopSellView.js:56-62`).

Lệnh đã dùng:
```bash
cd work/decoded/res_vn/res && python3 -c "
import json,collections;d=json.load(open('ConfigData.json'))
g=collections.defaultdict(list)
for r in d['shop']: g[r['shop_type']].append(r)
for t in sorted(g): print(t,len(g[t]),sorted(set(r['price_type'] for r in g[t])),sorted(set(r['price'] for r in g[t])))
print([(r['id'],r['shop_type'],r['price'],r['discount_info']) for r in d['shop'] if str(r['discount_info'])!='0'])
print([(r['id'],r['name'],r['price_type'],r['price']) for r in d['goods']])
print([(r['goods_id'],r['type'],r['target_id'],r['amount'],r['first_buy_extra_stone']) for r in d['goods_drop']])
gd=collections.defaultdict(list)
for r in d['goods2']: gd[r['id']].append(r)
for i in sorted(gd): print(i,len(gd[i]),gd[i][0]['type'],gd[i][0]['price'],gd[i][0]['value'],max(r['need_vip_lv'] for r in gd[i]))
print(max(r['buy_count'] for r in gd[2001] if r['need_vip_lv']<=8), max(r['buy_count'] for r in gd[1001] if r['need_vip_lv']<=8))
print(sum(1 for r in d['item'] if r['sell_price']), sum(1 for r in d['equip'] if not r['offer_pc']))"
```

## Hiệu ứng phụ
- `BuyShopGoods` xong → client gửi lại `ShopInfo` + toast “mua thành công” (`ShopBuyView.js:129-132`);
  `BuyGoods2` xong → `DailyGet` (giá bậc kế) + `SpInfo` nếu là thể lực (`ShopSp.js:72-74`).
- **Nhiệm vụ ngày**: `daily_task` có type `14` = “Mua vàng”, `2` = “Mua bí kíp”
  (`ConfigData.daily_task.task_type`) → mua ở `ShopGold`/shop là tiến độ nhiệm vụ; mock đặt sẵn tiến độ
  `PLAYER_DIALY_TASK_<type> = max(1, amount)` (`handlers/zz_events.js:126-129`) chứ không theo lần mua.
- **Chấm đỏ**: không thấy chấm đỏ riêng cho shop trong client (đã tìm `redMark*` trong
  `modules/shop/*`, `MainScene.js:830-834`); chỉ có `redMarkBox`/`redMarkHonor` của 秘宝/quà.
- **Thư**: không có thư nào được gửi khi mua hàng (`MessageInfo` chỉ đọc hộp thư tĩnh,
  `handlers/zz_events.js:96-105`).
- **Battle pass / thành tựu**: không thấy trong client (đã tìm `BattlePass`, `Achievement` trong
  `modules/shop/`).

## Kỳ vọng cho tài khoản mới
- `team_lv=1`, `vip_lv=8` (`INIT_VIP`), `gold=1000000` (`INIT_GOLD`), `stone=10000` (`INIT_STONE`),
  `sp=60` (`level[1].init_sp`), túi: 6 nhẫn thuật `INIT_EQUIPS=20001,20002,20003,20004,20005,20008`,
  không có vật phẩm tiêu hao (`INIT_ITEMS` rỗng).
- Shop mở được ngay: **chỉ shop_type 1** (6 dòng) vì tab 2/3/4/5/6/7/9 khoá cấp 15/30/10/30/30/52/70.
  Mua được: dòng 1–3 giá **50.000 vàng** (→ 20 lượt với 1.000.000 vàng), dòng 4–6 giá **100 kim cương**
  (→ 100 lượt với 10.000 kim cương).
- `ShopGold`: mua được **60 lượt/ngày** ở VIP 8, tổng chi tối đa `Σ price` bậc 1..60 = 10+20+…+600 = **18.300
  kim cương** (vượt 10.000 kim cương khởi đầu → thực tế mua được ~44 bậc đầu).
- `ShopSp`: **17 lượt** (bậc 1..17, giá 75,90,95,105,110,120,125,135,140,150,155,165,170,180,185,195,200 =
  **2.395 kim cương** cho 2.395 thể lực).

## Công thức cho oracle.js
- `shopPrice(rowId, discount)` = `Math.floor(shop[rowId].price * (discount||1))` (`ShopItem.js:30`,
  `ShopItemRender.js:69`) → mặc định mock = `shop[rowId].price`.
- `shopCurrency(rowId)` = `{1:'gold',2:'stone',10:'arena_point',11:'ninja_point',12:'group_point',
  13:'dark_arena_point',14:'cs_dark_arena_point',15:'cs_group_point',50:'sp'}[shop[rowId].price_type]`.
- `shopDrop(rowId, dropId)` = `box_drop` có `id===dropId && box_id===shop[rowId].box_id` (nếu lệch box → lỗi).
- `goods2Tier(id, count)` = dòng `goods2` có `id===id && buy_count===count+1` (`Config.js:861`) → `{price,
  price_type, value, need_vip_lv}`; `goods2MaxCount(id, vipLv)` = `max(buy_count)` với
  `need_vip_lv<=vipLv`, riêng 1001 dùng `vipLv*2+1`.
- `sellGoldItem(itemId, n)` = `item[itemId].sell_price * n`; `sellGoldEquip(equipId, n)` =
  `equip[equipId].offer_pc * n`.
- `goodsGrant(goodsId)` = `goods_drop[goods_id]` → `{type, target_id, amount, first_buy_extra_stone}`
  (lần mua đầu cộng thêm `first_buy_extra_stone`).

## Hiện trạng mock
| Lệnh | handler (file:dòng hiệu lực) | đúng/sai/thiếu so với đặc tả | ghi chú |
|---|---|---|---|
| `ShopInfo` | `handlers/zzz_shop.js:67-78` | gần đúng | trả `info` với **1 drop/lần refresh** (`offeredDrop` chọn tất định `zzz_shop.js:41-45`); `discount_info` luôn `""` → **bỏ mất giảm giá 0.9 của 15 dòng shop** |
| `BuyShopGoods` | `handlers/zzz_shop.js:79-92` | đúng | trừ đúng `price_type/price`, cấp đúng drop, đánh dấu đã bán theo `shop_type` |
| `GetSoulShopInfo` | `handlers/zz_fix_lists.js:34-41` | đúng | `heroIds` = 12 hero có hồn, `boxIds={1:4204,2:4205,3:4206}` |
| `BuySoulShopItem` | `handlers/zz_fix_lists.js:44-56` | đúng (miễn phí) | cấp hồn ×20 + drop 3 Kẹo; mỗi hero 1 lần |
| `SellItem` | `handlers/zzz_shop.js:94-103` | đúng | `sell_price × n` |
| `SellEquip` | `handlers/zzz_shop.js:104-113` | đúng | `offer_pc × n` |
| `SellManyItems` | `handlers/zzz_shop.js:114-125` | sai (đã ghi ở `bag.md`) | bán 1 mỗi id trong khi client báo `Σ amount×sell_price` |
| `BuyGoods2` | `handlers/zzz_shop.js:48-66` | đúng phần giá/trần | giá theo `goods2Count` khớp bậc client vẽ; nhưng **`goods2Count` không bao giờ reset theo ngày** (`state.js:212`, chỉ tăng `zzz_shop.js:64`) → hôm sau hết lượt vẫn hết |
| `Goods2Crit` + bạo kích mua vàng | `server/gold_crit.js` (gọi từ `handlers/zzz_shop.js` `BuyGoods2`) | **đúng** (T12q, bug #124) | mỗi lượt mua vàng (goods2 2001) gieo `BUY_GOLD_CRIT=20` % ⇒ bạo kích ×2 (client `ShopGold.js:162` vẽ "x2"); vàng cộng qua `grantActive` (ledger MỘT dòng/lượt) và push `Goods2Crit` tới **trước** reply `BuyGoods2` (client đặt `_isCrit` ở listener rồi mới đọc). Client KHÔNG gửi lệnh `Goods2Crit` (chỉ nghe) nên mock không còn handler giả cho tên đó |
| `DailyGet` | `handlers/zzz_shop.js:128-132` | thiếu | chỉ hiểu `PLAYER_GOODS2_COUNT_ID_<n>`; mọi key khác (`WORLD_CHAT_COUNT`, `PLUNDER_COUNT`,
  `PLAYER_GOODS_COUNT_ID_3001`) trả 0 |
| `GoodsInfo` (push? không) | `handlers/g3.js:14` | **sai** | trả `{goods: []}` nhưng client đọc `info.goodsId.split(";")` và `info.buyCount` (`ShopStone.js:344-346`) → **TypeError, danh sách gói nạp 直购 trống** |
| `goLiudao` (client) | `MainScene.js:2532-2537` | **sai** | nút Lục Đạo Thương Nhân mở `SHOP_NINJA` (shop_type 1) → người chơi thấy shop Mộc Diệp (giá vàng/kim cương) thay vì shop 六道 (kim cương 500/1000); shop_type 3 chỉ vào được bằng tab |
| push `PlayerAttr` sau khi mua | `state.js:173-199` | thiếu | không đẩy → HUD vàng/kim cương không đổi ngay (lỗi đã biết #5) |
