# Vĩ thú (尾兽, Tails) — đặc tả

Nguồn: bảng `beast` (90 dòng = 9 vĩ thú × 10 cấp), `global_var` (`BEAST_*`); client `modules/tails/TailsUpgrade.js`, `baseModel/Tails.js`, `modules/ninjas/PartnerMain.js`.

## Lối vào và điều kiện mở
- Màn ninja → nút Vĩ thú (`PartnerMain.js:1187-1193`): `team_lv >= BEAST_OPEN_LV = 1` → mở từ đầu. Đánh Vĩ thú (`HonorItemRender.js:261`): `BEAST_OPEN_LV`; thảo phạt `BEAST_FIGHT_OPEN_LV = 45`.
- Mở khoá từng con: cần hồn của ninja `BEAST_UNLOCK_NEED_SOUL` = 20,40,60,80,100,120,140,160,180 (`PartnerMain.js:72,386`).

## Lệnh
| Lệnh | params | reply |
|---|---|---|
| `BeastInfo` | `[]` (`LoginLogic.js:478`, `NinjaMainView.js:76`) | `Beasts` = `{heroId: [{beast_id, hero_id, lv, exp}]}` |
| `Beast` (push) | — | `beast = [...]` (`Player.updateTails`) |
| `UpgradeBeastByStone` | `[heroId, beastId]` (`TailsUpgrade.js:971`) | `{}` + push `Beast` |
| `UpgradeBeastByEquip` | `[heroId, beastId, equips, items]` (`:912`) | `{}` + push |
| `UnlockBreast` | `[heroId]` (`TailsUpgrade.js:475`, nút mở khoá Vĩ thú; `Command.js:51`) | `{}` + push `Beast` |

## Quy tắc
- Cấp tối đa 10 (`Tails.MAX_LEVEL`, `Tails.js:40`); `beast[id][level].upg_exp` = exp rời cấp (`TailsUpgrade.js:290`). Nhất Vĩ (30001): 200, 400, … 1800 (= `200 × cấp`); tổng tới cấp 10 = **9.000**. Cửu Vĩ (30009): `1.800 × cấp` → **81.000**.
- Nuôi bằng kim cương: `BEAST_PER_STONE = 500` kim cương → `BEAST_PER_STONE_EXP = 5000` exp mỗi lần.
- Nuôi bằng vật phẩm/nhẫn: exp của nhẫn = `equip.forge_coin`, của vật phẩm = `item.add_weishou_exp` (`TailsEquipPopup.js:39-42`); phí `BEAST_EQUIP_PER_GOLD = 100` vàng mỗi điểm exp (`TailsUpgrade.js:889`).
- Chỉ số: `beast[id][lv].hp/atk/def/mp/mp_def/cri/mp_cri` (Nhất Vĩ Lv1 hp 25 atk 2; Cửu Vĩ Lv1 hp 600 atk 84).
- Điều kiện tiến giai bậc 10+: Cửu Vĩ (`need_fruit=9`) ≥ cấp `fruit_level=10` (`hero_growth.md`).

## Hiệu ứng phụ
- Cộng chỉ số/chiến lực cho ninja. Không task/achievement trong config.

## Kỳ vọng cho tài khoản mới
- Rock Lee (10070) chưa mở vĩ thú nào (cần ≥20 hồn của chính ninja); kim cương 10.000 đủ nuôi 20 lần (10.000 / 500).

## Hiện trạng mock
| Lệnh | handler | đúng/sai/thiếu | ghi chú |
|---|---|---|---|
| `BeastInfo` | `handlers/zz_fix_lists.js:58`, `beast_store.js` | gần đúng | chỉ Naruto (10020) mở sẵn; không có luồng mở theo hồn → ninja khác không có vĩ thú |
| `UpgradeBeastByStone` | `handlers/zzz_beast.js:22-32` | đúng | 500 kim cương, +5000 exp, push `Beast` |
| `UpgradeBeastByEquip` | `zzz_beast.js:34-` | đúng công thức | |
| mở khoá bằng hồn | — | **thiếu** | không có handler tự mở (`UnlockBreast` không dùng) |
