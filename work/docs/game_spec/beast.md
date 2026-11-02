# Vĩ thú (尾兽, Tails) — đặc tả

Nguồn: bảng `beast` (90 dòng = 9 vĩ thú × 10 cấp), `global_var` (`BEAST_*`); client `modules/tails/TailsUpgrade.js`, `baseModel/Tails.js`, `modules/ninjas/PartnerMain.js`.

## Lối vào và điều kiện mở
- Màn ninja → nút Vĩ thú (`PartnerMain.js:1187-1193`): `team_lv >= BEAST_OPEN_LV = 1` → mở từ đầu. Đánh Vĩ thú (`HonorItemRender.js:261`): `BEAST_OPEN_LV`; thảo phạt `BEAST_FIGHT_OPEN_LV = 45`.
- Mở khoá từng con: **tiêu** hồn của ninja `BEAST_UNLOCK_NEED_SOUL` = 20,40,60,80,100,120,140,160,180 (`PartnerMain.js:72,386`; giá = mốc của con kế tiếp). Nguồn "tiêu" chứ không phải ngưỡng: LANSTR `TailsUpgrade_beastnone` bản gốc `res/language/zh.json` = "请先消耗伙伴魂魄来解锁尾兽" (tiêu hao hồn để mở khoá), và màn Vĩ thú đọc lại `findSoulNum()` ngay sau khi mở (`TailsUpgrade.js:509-511`).

## Lệnh
| Lệnh | params | reply |
|---|---|---|
| `BeastInfo` | `[]` (`LoginLogic.js:478`, `NinjaMainView.js:76`) | `Beasts` = `{heroId: [{beast_id, hero_id, lv, exp}]}` |
| `Beast` (push) | — | `beast = {hero_id, beast_id, lv, exp}` — **MỘT bản ghi** (`Player.updateTails`; đẩy cả mảng thì client báo "không khớp" và sao/thanh exp đứng im — T12) |
| `UpgradeBeastByStone` | `[heroId, beastId]` (`TailsUpgrade.js:971`) | `{}` + push `Beast` |
| `UpgradeBeastByEquip` | `[heroId, beastId, equips, items]` (`:912`) | `{}` + push |
| `UnlockBreast` | `[heroId]` (`TailsUpgrade.js:475`, nút mở khoá Vĩ thú; `Command.js:51`) | `{Beasts: {heroId: [...]}}` và **KHÔNG push `Beast`** (client dựng lại danh sách từ reply — T12; push ở đây bị listener đọc như một bản ghi) |

## Quy tắc
- Cấp tối đa 10 (`Tails.MAX_LEVEL`, `Tails.js:40`); `beast[id][level].upg_exp` = exp rời cấp (`TailsUpgrade.js:290`). Nhất Vĩ (30001): 200, 400, … 1800 (= `200 × cấp`); tổng tới cấp 10 = **9.000**. Cửu Vĩ (30009): `1.800 × cấp` → **81.000**.
- Nuôi bằng kim cương: `BEAST_PER_STONE = 500` kim cương → `BEAST_PER_STONE_EXP = 5000` exp mỗi lần.
- Nuôi bằng vật phẩm/nhẫn: exp của nhẫn = `equip.forge_coin`, của vật phẩm = `item.add_weishou_exp` (`TailsEquipPopup.js:39-42`); phí `BEAST_EQUIP_PER_GOLD = 100` vàng mỗi điểm exp (`TailsUpgrade.js:889`).
- Chỉ số: `beast[id][lv].hp/atk/def/mp/mp_def/cri/mp_cri` (Nhất Vĩ Lv1 hp 25 atk 2; Cửu Vĩ Lv1 hp 600 atk 84).
- Điều kiện tiến giai bậc 10+: Cửu Vĩ (`need_fruit=9`) ≥ cấp `fruit_level=10` (`hero_growth.md`).

## Hiệu ứng phụ
- Cộng chỉ số/chiến lực cho ninja. Không task/achievement trong config.

## Kỳ vọng cho tài khoản mới
- **Không ninja nào có vĩ thú** (T4c): Naruto (10020), Sasuke, Sakura đều chưa mở con nào — mở bằng 20 hồn
  của chính ninja (bảng `item` có `item_type = 2`, `merge_id = hero id`); tài khoản mới 0 hồn nên nút mở
  báo thiếu hồn, thẻ ninja ở màn đội hình không có nhãn "Nhất/Cửu", màn Vĩ thú hiện trạng thái chưa mở.
- Mở con 1 tiêu 20 hồn (HUD "Hồn" giảm 20, con 2 đòi 40), mở đủ 9 con tiêu tổng 900 hồn; đã mở hết 9 thì
  dòng hồn hiện "Hồn <có>/-" (`TailsUpgrade.js:173,511` — đúng client, "-" = không còn mốc kế tiếp).
- Kim cương 10.000 đủ nuôi 20 lần (10.000 / `BEAST_PER_STONE` 500) sau khi đã mở được 1 con.

## Hiện trạng mock
| Lệnh | handler | đúng/sai/thiếu | ghi chú |
|---|---|---|---|
| `BeastInfo` | `handlers/zz_fix_lists.js:58`, `beast_store.js` | **đúng** (T4c) | tài khoản mới trả `Beasts = {}`: KHÔNG còn seed "Naruto mở sẵn 9 vĩ thú" (bug người dùng báo "đầu game Naruto cứ được Cửu Vĩ") |
| `UnlockBreast` | `handlers/zz_fix_lists.js:64` | **đúng** (T4c + J61 #134) | mở ĐÚNG 1 con kế tiếp, đòi `BEAST_UNLOCK_NEED_SOUL[đã mở]` hồn của chính ninja (20,40,…,180) và **TRỪ** đúng số đó qua `S.addItem` (push `Item` → HUD/màn Vĩ thú cập nhật, ledger ghi `kind='item'`); thiếu hồn → lỗi tiếng Việt, không trừ; đủ 9 → "Đã mở toàn bộ". Trước J61 không trừ ⇒ hồn đứng im (bug #134) |
| `Beast` (tên lệnh trùng push) | `handlers/zz_fix_lists.js:84` | **đúng** (T4c) | chỉ ĐỌC vĩ thú của ninja; trước đây gọi lệnh này là mở khoá sạch 9 con |
| `UpgradeBeastByStone` | `handlers/zzz_beast.js` | **đúng (T12)** | cần **VIP 7** (mã 16001), 500 KC → +5000 exp, đếm `DailyInfo.dailyCount.BEAST_STONE_EXP`, lượt/ngày theo dòng `goods2` **14001** của VIP hiện tại; đầy cấp → lỗi; push `Beast` MỘT bản ghi |
| `UpgradeBeastByEquip` | `handlers/zzz_beast.js` | **đúng (T12)** | exp = `equip.forge_coin` / `item.add_weishou_exp`; vàng = `min(exp, expToMax) × BEAST_EQUIP_PER_GOLD` (phần tràn quá cấp 10 KHÔNG mất vàng); đầy cấp → lỗi; push một bản ghi |


## Luật từ chủ game (2026-11-02)
Hồn bị tiêu khi Giải ấn: có 40 hồn, Nhị Vĩ cần 40 thì mở xong còn 0 hồn. Thiếu hồn thì từ chối, không trừ.
