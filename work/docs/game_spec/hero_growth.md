# Ninja — kỹ năng, thiên phú, tiến giai, linh hồn, triệu hồi — đặc tả

Nguồn: bảng `skill_level`, `hero_quality`, `hero_quality_up`, `hero`, `item`, `global_var` trong `ConfigData.json`;
client `modules/ninjas/{SkillView,SkillItem,SkillItemTF,PartnerMain,UpgradeNeedView,AwakenView,HeroItemRender}.js`,
`baseModel/Hero.js`. Lên cấp bằng sách EXP: xem `ninja_level.md`. Sao (star) không có khái niệm riêng trong config
hero (cột `hero.beast_star` = 0 mọi dòng đã kiểm); "bậc" của ninja = `hero_quality.quality` (1..16, tên ở `Hero.js:1087`).

## Lối vào và điều kiện mở
- Menu V → Ninja → thẻ ninja → tab Kỹ năng (`SkillView`), Thiên phú (`SkillItemTF`), nút Tiến giai (`PartnerMain.js:805-935`).
- Không có khoá cấp đội riêng cho kỹ năng/tiến giai: mở từ đầu game (hướng dẫn bước 11-12 bấm nút `+` kỹ năng,
  `SkillItem.js:159-163`). Thiên phú: tab chỉ hiện khi `hero.quality.quality >= Hero.QUALITY_JUEXING` = 12 (`SkillView.js:157,186`; `Hero.js:1077`).
- Vĩ thú, Bát Môn, nhẫn thuật: xem `beast.md`, `ba_men.md`, `equip.md`.

## Lệnh client gửi + field client đọc
| Lệnh | params | reply client đọc |
|---|---|---|
| `SkillUpgradeInfo` | `[]` | `leftCount`, `lastTime` (`SkillView.js:61-64`) |
| `UpgradeSkill` | `[heroId, skillId]` (`SkillItem.js:224`) | `skillLv`, `leftCount` (`:206,:215`) |
| `UpgradeTfSkill` | `[heroId, skillId]` (`SkillItemTF.js:150`) | `skillLv` (`:145`) |
| `SelectTfSkill` | `[heroId, skillId]` (`SkillItemTF.js:109`) | `selTfSkill` |
| `UpgradeQuality` | `[heroId]` (`PartnerMain.js:1074`) | lỗi hay không; rồi đọc lại `Hero` push |
| `UseItem` (hồn) | `[hồn, heroId, sum_soul]` (`HeroItemRender.js`) | push `Hero` mới |
| `Hero2Soul` (push) | — | `data.heroId` (`TreasureBoxView.js:167`) |

## Quy tắc
### 1. Kỹ năng thường (`skill_level`: `level, quality, price`)
- Giá nâng 1 cấp = `skill_level[level][skill.quality].price`, `Skill.js:62-64`. Quality 1: `500 × level` (Lv1→2 = 500 … Lv10→11 = 5.000);
  `level` tối đa 99; `quality` 1..5 (`skill_level`).
- Mỗi lần nâng tốn **1 điểm kỹ năng** + vàng (không tốn kim cương). Điểm hết → client gọi `buySkill` (goods2 9101,
  xem `shop.md`). Trần điểm: `10`, nếu `vip_lv >= 5` thì `50 + vip_lv - 5` (`SkillView.js:10,37-38`) → VIP 8 = **53**.
  Hồi 1 điểm/60 giây (`SkillView.js:9,67`).
- Trần cấp kỹ năng (client chặn trước khi gửi, `SkillItem.js:174-182`): quality 1,2: `lv < hero.level`; quality 3: `lv + 20 < hero.level`;
  quality 4: `lv + 40 < hero.level`; quality 5: không chặn ở client.
- Kỹ năng mở theo bậc: `hero_quality_up[q].new_skill` khi lên **khỏi** bậc q: bậc1→2 mở skill 2; 3→4 mở skill 3; 6→7 mở skill 4;
  bậc 11→12 mở skill 5 ... 16→ skill 10 (bảng `hero_quality_up`). Hero mới ở bậc 1 chỉ có skill 1 (cột `new_skill` bậc 1 = 2 là skill mở KHI lên bậc 2).
- Chiến lực mỗi kỹ năng cộng vào `getPower` (`Hero.js:668-700`).

### 2. Thiên phú (TF, skill 11-12)
- `TF_SKILL_UPGRADE_COST_GOLD` = 10M, 20M, 30M, 40M, 50M cho 1→2, 2→3, 3→4, 4→5; `..._COST_SOUL` = 100, 200, 300, 400, 500 hồn;
  `..._NEED_LEVEL` = ninja cấp 30, 40, 50, 60, 70 (`global_var`). Tối đa 5 bước (lv 6).
- **LUẬT CHỦ GAME 2/11 (#159)**: kỹ năng thiên phú của ninja (ô 11/12 — `hero.skill_id_11`/`skill_id_12` khác 0, 48 ninja có) **mặc định Lv 1**, KHÔNG phải Lv 0; **tối đa Lv 6**; nâng từ Lv 1 theo `TF_SKILL_UPGRADE_*` như trên. Ninja không có thiên phú ở ô đó giữ Lv 0. Ninja đã có đang Lv 0 được nâng thành Lv 1 ngay khi đăng nhập (chuẩn hoá MỘT chỗ lúc nạp nhân vật: `db/characters.js` `normalizeTfSkill` trong `applyData`, ghi lại bền ở `getOrCreate`), không cần migration, không trừ/hoàn tiền. "Chưa mở" (mã 13006) chỉ còn khi ninja không có ô thiên phú đó.
- `SelectTfSkill` chọn 1 trong 2 thiên phú (`hero.skill_id_11/12`). Tab Thiên phú chỉ hiện từ bậc 12 (`SkillView.js:157`); kỹ năng quality 5 bị ẩn khi bậc < 12 (`SkillView.js:182`).

### 3. Tiến giai (`UpgradeQuality`) — bảng `hero_quality_up` (khoá `quality` = bậc hiện tại)
| Từ bậc | `need_soul` | `need_fruit` | `need_item` | ghi chú |
|---|---|---|---|---|
| 1-9 | 0 | 0 | — | chỉ cần **đủ 6 ô nhẫn thuật** đúng loại |
| 10 | 100 | 9 (Cửu Vĩ ≥ Lv `fruit_level`=10) | — | |
| 11 | 200 | 9 | — | `type`=1 (Lục Đạo) |
| 12 | 300 | 9 | `awake2_equip_ids` | `type`=2 (thức tỉnh +1) |
| 13..16 | 400..800 | 9 | `21401..21405` (16: ×2) | `del_skill` 2..5 |
| 17+ | `is_open`=0 | — | — | chưa mở |
- Điều kiện client (`PartnerMain.js:805-935`): 6 ô không rỗng ("ô" j cần đúng `hero_quality[hero,quality].equip_j`, `Hero.js:641-646`),
  hồn `findSoulNum(heroId) >= need_soul`, vĩ thú đủ, `need_item` đủ trong túi.
- Hồn hero = vật phẩm `item_type=2` có `merge_id = hero_id`, id = `hero_id + 10000` (vd 20010 ↔ hero 10010).
- Tiến giai xong: bậc +1, **xoá 6 ô** (phải nạp lại), chỉ số theo dòng `hero_quality` bậc mới (vd Rock Lee 10070: hp 1072 → 1705, atk 47 → 71, bảng `hero_quality`).

### 4. Hồn / mảnh / triệu hồi
- Ninja chưa có: hồn cần `hero.sum_soul` (=10 với 105 hero; 88 hero id 15xxx = 0 và không có hồn) → `UseItem [hồn, heroId, 10]` triệu hồi (`bag.md` mục 3).
- Trúng ninja đã có (rương/thưởng) → đổi hồn, push `Hero2Soul`. Số hồn: `global_var.HERO2SOUL = 10`, nhưng client hiển thị
  `round(sum_soul × 0.6)` = **6** (`BoxShowHero.js:121`). **Hai nguồn lệch nhau; chưa xác định số thật** (server thật không có trong repo).
- Nhận hồn khác: shop hồn (`GetSoulShopInfo/BuySoulShopItem`, `shop.md`), rương hồn 50101.

## Hiệu ứng phụ
- Nâng kỹ năng/tiến giai tăng chiến lực → bảng xếp hạng; nhiệm vụ ngày/thành tựu liên quan: chưa có bảng nào trong config nối tới `UpgradeSkill`
  (`daily_task.task_type` không có loại kỹ năng) → không có hiệu ứng nhiệm vụ đã kiểm được.
- Guide bước 11→12 hoàn tất khi bấm `+` kỹ năng lần đầu (`SkillItem.js:159-162`).

## Kỳ vọng cho tài khoản mới
- Rock Lee (10070) bậc 1, Lv.1; 1 kỹ năng (skill 1, Lv.1); điểm kỹ năng **53** (VIP 8), vàng 1.000.000.
- Nâng skill 1 lần đầu: giá **500** vàng, điểm 53→52; trần: Lv.1 < hero.level (1)? → **bị chặn** tới khi ninja Lv.2 (`SkillItem.js:174`).
  (T2 đã ghi nâng được Lv.1→2 với Naruto cấp 10: giá 500 → 1000, điểm 53→52.)
- Tiến giai bậc 1→2: cần 6 ô = `20001, 20001, 20002, 20002, 20005, 20006` (`hero_quality`, hero 10070 bậc 1). Túi khởi đầu chỉ có
  `20001..20005, 20008` ×1 (`INIT_EQUIPS`) → **không thể tiến giai** nếu không nhận thêm nhẫn (game thật có 12 ô ×30, `real_bag_all.png`).

## Công thức cho oracle.js
`skillUpgradeCost(level, quality)`, `skillPointCap(vip)`, `skillLevelCap(skillQuality, heroLv)`, `qualityUpNeed(quality)`,
`tfUpgradeCost(lv)`, `qualitySlots(heroId, quality)` — trong `work/tools/spec/oracle.js`.

## Hiện trạng mock
| Lệnh | handler (file:dòng) | đúng/sai/thiếu | ghi chú |
|---|---|---|---|
| `SkillUpgradeInfo` | `handlers/zz_hero.js:60` | đúng | điểm khởi đầu = 53 (VIP 8) |
| `UpgradeSkill` | `zz_hero.js:63-80` | đúng | giá, điểm, trần khớp; quality 5 bị chặn ở `lv >= hero.lv` (client không chặn) |
| `UpgradeQuality` | `zz_hero.js:48-61` | **sai** | chỉ kiểm 6 ô *bất kỳ* nhưng `LearnEquip` đã không kiểm đúng loại; **bỏ qua** `need_soul`, `need_fruit`, `need_item` → tiến giai bậc 10+ miễn phí; không tính `del_skill` |
| `LearnEquip` | `zz_hero.js:36-47` | **sai** | cho nhét nhẫn bất kỳ vào ô bất kỳ (client chỉ gửi nhẫn khớp `hero_quality.equip_j`, nhưng server không chặn) |
| `UpgradeTfSkill` | `zzz_hero_growth.js:51-73` | đúng | giá vàng + hồn + cấp theo `global_var` |
| `SelectTfSkill` | `zzz_hero_growth.js:135-144` | đúng | |
| `Hero2Soul` | `state.js:135-141` | chưa xác định | cộng `sum_soul` (=10) hồn; client hiển thị 6 |
| triệu hồi bằng hồn | `z_seed_heroes.js:29-36` | đúng | trừ `sum_soul` hồn, thêm ninja; ninja đã có → lỗi "Đã có ninja này" |
