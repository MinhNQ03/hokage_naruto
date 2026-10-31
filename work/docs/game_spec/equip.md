# Nhẫn thuật (equip type 1) và ngọc (equip type 3) — đặc tả

Nguồn: bảng `equip` (186 dòng: type 1 = 108, type 2 = 48 bí kíp, type 3 = 30 ngọc; cột `type` ghi chú ở `ConfigEquip.js:14` "1忍术 2秘籍"),
`hero_quality`, `global_var`; client `modules/ninjas/{EquipView,PartnerGem,PartnerGemCompound,PartnerMain}.js`.
Bí kíp (type 2): xem `secret.md`.

## Lối vào và điều kiện mở
- Nhẫn thuật: màn ninja → 6 ô trang bị (`PartnerMain.js:1028`), mở từ đầu game. Mỗi ô j đòi đúng `hero_quality[hero_id, quality].equip_j` (`Hero.js:641-646`).
- Ngọc: nút "gem" ở màn ninja chỉ hiện khi `team_lv >= GEM_OPEN_LV = 80` (`PartnerMain.js:163`; `global_var.GEM_OPEN_LV`).

## Lệnh client gửi + field đọc
| Lệnh | params | reply / push |
|---|---|---|
| `LearnEquip` | `[equipId, heroId, slot]` (`EquipView.js:137`) | `{}`, rồi push `Hero` + `Equip` |
| `SellEquip` | `[equipId, n]` | xem `shop.md` |
| `UpgradeGem` | `[equipId, type]`, type 0 = 1 lần, 1 = tất cả (`PartnerGemCompound.js:89`) | `{}` rồi push `Equip` |
| `Equip` (push) | — | `equip.equip_id`, `equip.amount` |

## Quy tắc
- Nhẫn thuật nhét vào ô: trừ 1 trong túi, ô đầy thì không nhét (client: nút "học" chỉ khi `findEquipNum > 0`, `EquipView.js:88`).
- Chỉ số của nhẫn nằm ở cột `equip.hp/atk/def/mp/mp_def/cri/mp_cri`; `equip_level.fight_value` là bảng chiến lực của bí kíp (`secret.md`).
- Tiến giai xoá 6 ô (`hero_growth.md` mục 3) — nhẫn đã nạp **mất** (không về túi).
- Bán: `equip.offer_pc` vàng/cái (ví dụ 20001 = 10, 30101 = 1000) — `shop.md`.
- Mảnh → nhẫn: `item.item_com_coin` vàng + `equip.forge_amount` mảnh (ví dụ 20101 cần 3 mảnh + 1.000 vàng, xem `bag.md` mục 3).
- **Ngọc** (type 3, ví dụ 40101 "Lục ngọc lv1"): ghép `forge_amount` = 4 viên cùng id + `forge_coin` vàng (10.000 → 20.000 → 30.000 → 50.000 …) → 1 viên `forge_id`
  (40101→40102…). Client chặn nếu thiếu viên (`PartnerGemCompound.js:67`, lỗi `error_44008`). Ngọc đã khảm nằm trong "kho bí kíp" (`GetSecrets`), xem `secret.md`.

## Hiệu ứng phụ
- Không có nhiệm vụ/thành tựu trong config nối với `LearnEquip`/`UpgradeGem` (`daily_task`, `achievement` không có loại tương ứng).
- Chấm đỏ "có thể tiến giai" tính ở client khi đủ 6 ô (`PartnerMain`/`NinjaMainView`), không do server.

## Kỳ vọng cho tài khoản mới
- Túi có đúng 6 nhẫn thuật ×1: `20001 Biến Thân, 20002 Thể Thuật cơ bản, 20003 Thể-Liệt Phong, 20004 Tập hợp Chakra, 20005 Thuật Thế Thân, 20008 Tuyệt-Thiên Sát` (`INIT_EQUIPS`).
- Rock Lee bậc 1 cần ô: `20001, 20001, 20002, 20002, 20005, 20006` → thiếu 1× 20001, 1× 20002, 1× 20006 (và 20003/20004/20008 dư) → chưa thể tiến giai.
- Game thật hiển thị 12 ô nhẫn ×30 (`work/tools/reference/real_bag_all.png`), khác config `INIT_EQUIPS`; số "30" không suy ra từ bảng nào.
- Ngọc: chưa có (mở ở team_lv 80).

## Hiện trạng mock
| Lệnh | handler | đúng/sai/thiếu | ghi chú |
|---|---|---|---|
| `LearnEquip` | `handlers/zz_hero.js:36-47` | **sai** | không kiểm nhẫn khớp ô `hero_quality.equip_j` |
| `UpgradeGem` | `handlers/zzz_hero_growth.js:146-155` | đúng phần trừ vật liệu/vàng | client lấy ngọc từ `Tactic` (kho bí kíp) mà mock không có kho đó → nhánh `UpgradeGem` chạy trên `S.equips`, lệch client (chờ `secret.md`) |
| `SellEquip` | `handlers/zzz_shop.js:104-113` | đúng | |
| túi khởi đầu | `state.js:103-104` | đúng theo `INIT_EQUIPS` | khác game thật (12 ô ×30) — bug #22 |
