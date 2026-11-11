# Túi (bag) — loại vật phẩm, tab, dùng, bán — đặc tả

Nguồn: bảng `item` trong `ConfigData.json`; client `modules/bag/*`, `baseConfig/ConfigItem.js`,
`baseConfig/ConfigBoxDrop.js`, `baseModel/Player.js`, `baseModel/Item.js`.

## Lối vào
- Menu V → **Túi** (`modules/bag/BagMain.js`). Không có điều kiện cấp đội (mở ngay từ cấp 1, guide bước 9-10
  đi qua Ninja chứ không qua Túi).
- 6 tab cố định (`BagConst.js:8-18`): `0` Toàn bộ, `1` Hồn, `2` Nhẫn thuật, `3` Vĩ thú, `4` Tiêu hao,
  `5` Mảnh.

## Lệnh & listener
| Lệnh | params | client gửi (file:dòng) | field reply client đọc (file:dòng) |
|---|---|---|---|
| `BagInfo` | [] | LoginLogic.js:268 | `items[]` (`item_id`,`amount`), `equip[]` (`equip_id`,`amount`), `ninja_tools[]` (`ninja_tool_id`,`amount`) — `LoginLogic.js:279-293` |
| `UseItem` (sách EXP) | [itemId, heroId, count] | `BagUseHeroItem.js:133`, `UpgradeView.js:212/277/490/496` | `data.use_item_id` (`UpgradeView.js:246-248`) + push `Item` |
| `UseItem` (mở rương đồ) | [itemId, 0, 1 hoặc 10] | `BagItemPopup.js:292` (dùng 1), `:244` (dùng 10) | `data.items[]` để vẽ popup phần thưởng (`BagItemPopup.js:269-272`) |
| `UseItem` (ghép mảnh) | [chipId, 0, 0] | `BagCompoundPopup.js:77` | `data.items` (không bắt buộc), push `Equip` |
| `SellItem` | [itemId, count] | `BagSellPopup.js:135` | chỉ cần không lỗi; push `PlayerAttr` |
| `SellEquip` | [equipId, count] | `BagSellPopup.js:116` | chỉ cần không lỗi |
| `SellManyItems` | [“id1,id2,...”] | `modules/shop/ShopSellView.js:62` | chỉ cần không lỗi |
| push `Item` | — | server đẩy | `{item:{item_id, amount}}` → `Player.updateItem` (`Player.js:535-549`) |
| push `Equip` | — | server đẩy | `{equip:{equip_id, amount}}` → `Player.updateEquip` (`Player.js:519-528`) |
| push `NinjaTool` | — | server đẩy | `{ninja_tool:{ninja_tool_id, amount}}` (`Player.js:552-556`) |

## Quy tắc
### 1. Loại vật phẩm (`item.item_type` ↔ `ITEMTYPE_*` trong `ConfigItem.js:8-20`)
| `item_type` | Hằng số | Nghĩa | Tab túi | Số dòng trong `item` |
|---|---|---|---|---|
| 1 | `ITEMTYPE_EXP` | sách tăng exp ninja (`add_exp`) | Tiêu hao | 3 |
| 2 | `ITEMTYPE_SOUL` | hồn ninja (`merge_id` = hero id) | Hồn | 105 |
| 3 | `ITEMTYPE_CHIP` | mảnh nhẫn thuật (`merge_id` = equip id) | Mảnh | 100 (có `merge_id`) |
| 4 | `ITEMTYPE_MOPUP` | vé càn quét | Tiêu hao | 1 |
| 5 | `ITEMTYPE_SELLMONEY` | vật phẩm bán lấy vàng | Tiêu hao | 46 |
| 6 | `ITEMTYPE_ANIMAL` | Vĩ thú | Vĩ thú | 4 |
| 8 | `ITEMTYPE_BOX_ALl` | hộp mở ra **tất cả** | Tiêu hao | 0 |
| 9 | `ITEMTYPE_TREASURE` | dùng để **nhận vật phẩm** | Tiêu hao | 4 |
| 10 | `ITEMTYPE_HEADFRAME` | khung avatar | (không lên tab) | 99 |
| 11 | `ITEMTYPE_HEROHEAD` | avatar ninja | (không lên tab) | 223 |
| 12 | `ITEMTYPE_BOX_SINGLE` | hộp mở ra **một trong** các món | Tiêu hao | 3 |

Nhẫn thuật trong túi (`Config.table equip`) được gán `bag_type = ITEMTYPE_EQUIP` (=7) khi nạp
(`BagMain.js:391`), item thường lấy `bag_type = item_type` (`BagMain.js:426`).
Tab “Tiêu hao” gom `EXP|MOPUP|SELLMONEY|TREASURE|BOX_ALL|BOX_SINGLE` (`BagMain.js:203-205`).

### 2. Ba sách EXP và giá trị (`item.add_exp`)
| id | Tên | `add_exp` | `sell_price` |
|---|---|---|---|
| 10010 | Thiên Đường | 100 | 300 |
| 10020 | Động Lực | 500 | 1000 |
| 10030 | Chiến Thuật | 1000 | 2000 |

Ngoài ra 28 item loại 5 và 4 item loại 9 có `add_exp = 100` (quà/thức ăn), ví dụ 10140 “Bí đỏ” (cũng là
liệu liệu Bát Môn — `ba_men.item_id`). Vé càn quét là item 40010 “Thẻ Càn Quét” (type 4). Client xếp thứ tự
dùng theo `Config.expItem` (`UpgradeView.js:478-497`).

### 3. Dùng vật phẩm
- **Sách EXP**: chọn ninja rồi gửi `UseItem [sách, heroId, số sách]`; mỗi sách cộng `add_exp`; hết sách thì
  client chặn (`UpgradeView.js:388-390`); tới trần cấp thì báo “EXP đã đầy” (`UpgradeView.js:380-386`).
  Chi tiết lên cấp ở `ninja_level.md`.
- **Hồn (type 2)**: hồn của ninja **chưa sở hữu** dùng để triệu hồi: cần `hero.sum_soul` hồn
  (`HeroItemRender.js:35-63` gửi `UseItem [hồn, heroId, sum_soul]`; bảng `hero`, cột `sum_soul`, ví dụ
  hero 10010 có `sum_soul=10`). Hồn của ninja đã có dùng cho **thức tỉnh** (AwakenView, 200 hồn —
  `AwakenView.js:182`) và Bát Môn (`ba_men.soul`).
- **Mảnh nhẫn thuật (type 3)**: `BagCompoundPopup` yêu cầu `amount >= equip.forge_amount` mảnh và
  `item.item_com_coin` vàng, rồi gửi `UseItem [mảnh, 0, 0]` (`BagCompoundPopup.js:52-77`).
  Ví dụ: mảnh 30101 “Thể-Hưu Môn (Mảnh)” → `merge_id=20101`, `item_com_coin=1000`; equip 20101 có
  `forge_amount=3` → cần 3 mảnh + 1.000 vàng → 1 nhẫn thuật 20101.
- **Rương đồ (type 8/9/12)**: bấm “Dùng” → `UseItem [id, 0, 1]` (hoặc 10 cho type 12) → server trả
  `data.items[]` để popup vẽ phần thưởng (`BagItemPopup.js:269-289`). Type 9 phân biệt nguồn rương theo id
  trong client: `10090` → BRONZE, `10100` → MYSTER, còn lại → GOLD (`BagItemPopup.js:277-283`).
  **Chưa xác định** box id tương ứng cho từng item type 9 (không có cột box id trong bảng `item`).
  Type 12 (rương Nhẫn cụ, T94 — người dùng xác nhận 11/11): mỗi rương = **1 lượt bốc**. Bể CHÍNH = cột
  `merge_id` (11010 → 52001, 11020 → 52002 xanh nhiều/tím ít, 11030 → 52003 toàn tím); bể BẢO ĐẢM = cột
  `add_exp` (11010 → 52004, 11020 → 52005; 11030 = 0 ⇒ không có), chỉ dùng cho lượt thứ 10 của mỗi 10 rương
  (mô tả item: "chiêu mộ 10 lần liên tiếp chắc chắn nhận ít nhất một vật phẩm phẩm chất cao"). Bể 52003
  thêm 130201 Giày + 160201 Dây chuyền truyền thuyết weight 100 (ConfigData thiếu, thêm ở server state.js).
- **Khung/avatar (type 10/11)**: không “dùng” trong túi; đổi qua `ChangeIcon` (`SelectHeadView.js:143`)
  và `ChangeFrame` (`SelectFrameView.js:143`).

### 4. Bán vật phẩm
- `SellItem [id, n]` → +`item.sell_price × n` vàng; `SellEquip [id, n]` → +`equip.offer_pc × n` vàng
  (giá client hiện trên popup bán: `BagItemPopup.js:155-165`).
- `SellManyItems` từ màn shop bán: client tính tiền hiển thị = `∑ amount[i] × sell_price[i]`
  (`ShopSellView.js:22-27`) nhưng chỉ gửi danh sách **id**, không gửi số lượng (`ShopSellView.js:57-62`).

## Hiệu ứng phụ
- Nhận/mất vật phẩm → push `Item`; đổi số lượng nhẫn thuật → push `Equip`; hồn mới (hero trùng) → push
  `Hero2Soul` (`BuyBox`) + `Item`.
- Không thấy nhiệm vụ/thành tựu/chấm đỏ nào tăng khi dùng/bán vật phẩm trong client (đã tìm `UseItem`,
  `SellItem` trong `work/client/src`); chỉ màn Ninja nhận `EventConst.redMarkNinja` khi túi đổi
  (`Player.js:126`).

## Kỳ vọng cho tài khoản mới
- Tab Toàn bộ (T4a, một nguồn `work/server/data/starter.json` = kết quả so ảnh
  `starter_match.json`): 12 ô nhẫn thuật ×30 (`20002..20008`, `20101..20105`), 2 sách EXP `10010` +
  `10020` ×1, mảnh `30601` ×2.
- Ô 4 hàng 1 trong ảnh ("×31", tím) chưa xác định được id ⇒ nằm trong `starter.json.unverified`,
  không đưa vào túi (xem `playtest_log.md` #22).

## Công thức cho oracle.js
- `itemType(id)` = `item[id].item_type`; `sellGold(id, n)` = `item[id].sell_price * n`;
  `sellEquipGold(id, n)` = `equip[id].offer_pc * n`.
- `compoundNeed(chipId)` = `{ chips: equip[item[chipId].merge_id].forge_amount, gold: item[chipId].item_com_coin,
  out: item[chipId].merge_id }`.
- `boxItemUseCount(itemId)` = 10 nếu `item_type === 12` (nút “dùng 10”) ngược lại 1.

Lệnh đã dùng:
```bash
cd work/decoded/res_vn/res && python3 -c "
import json;d=json.load(open('ConfigData.json'))
from collections import Counter
print(sorted(Counter(r['item_type'] for r in d['item']).items()))
print([(r['id'],r['name'],r['add_exp'],r['sell_price']) for r in d['item'] if r['add_exp'] and r['item_type']==1])
print([(r['id'],r['name'],r['merge_id'],r['item_com_coin']) for r in d['item'] if r['item_type']==3 and r['merge_id']][:3])
print([(r['id'],r['name'],r['add_exp']) for r in d['item'] if r['item_type']==12])"
```

## Hiện trạng mock
| Lệnh | handler (file:dòng) | đúng/sai | ghi chú |
|---|---|---|---|
| `BagInfo` | `handlers/z_seed_heroes.js:53` | đúng | 3 danh sách đúng tên field |
| `UseItem` sách EXP (type 1) | `handlers/z_seed_heroes.js:22-27` | đúng | trừ sách, cộng exp qua `state.js:159` |
| `UseItem` hồn (type 2) | `handlers/z_seed_heroes.js:28-36` | đúng | cần `sum_soul` hồn; hero đã có → lỗi |
| `UseItem` mảnh (type 3) | `handlers/z_seed_heroes.js:37-41` | **sai** | trừ 1 mảnh, **không trừ vàng `item_com_coin`**, **không cần `forge_amount` mảnh** (client hiện “x/forge_amount” + giá vàng) |
| `UseItem` rương đồ (type 8/9/12) | `handlers/z_seed_heroes.js:42-43` | **sai** | rơi vào nhánh mặc định: trừ vật phẩm, trả `items: []` → popup phần thưởng rỗng, người chơi mất đồ mà không nhận gì |
| `SellItem` | `handlers/zzz_shop.js:94-103` | đúng | `sell_price × n` |
| `SellEquip` | `handlers/zzz_shop.js:104-113` | đúng | `offer_pc × n` |
| `SellManyItems` | `handlers/zzz_shop.js:114-125` | **sai** | bán 1 mỗi id trong khi client báo nhận `amount × sell_price` cho từng món |
| push `Item`/`Equip`/`NinjaTool` | `state.js:120-131` | đúng | đúng tên field client đọc |
