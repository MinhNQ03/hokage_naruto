# Playtest log — Shinobi Saga local build

Session: fresh account (mock restarted), real clicks via `tools/player.js`. Screenshots in `tools/playtest/`.

| # | Screen | Steps to reproduce | Expected | Actual | Severity | Screenshot |
|---|---|---|---|---|---|---|
| 1 | Battle (map 1 stage 1) | Map → stage 1 "Muốn Làm Hokage" → start → pick 5 lv100 ninjas → fight | Our ninjas appear and fight; easy win | Instant "Thất bại" at wave 1/3, our ninjas never appear, toast "Illegal data" (anti-cheat `checkCheat()` in `battle/BattleManager.js:652` rejects our units; likely NaN stats, see #3) | blocker | playtest/10_fight_start.png |
| 2 | Daily sign-in popup | Main → "Điểm danh" | Calendar of rewards, sign today | Grid empty, "Đang load......" forever; the X close button does nothing (loading layer swallows touches) → soft-lock, only a page reload escapes | blocker | playtest/30_signin_wait.png, playtest/32_close_retry.png |
| 3 | Ninja detail → Kỹ năng | Main → menu V → Ninja → Sai → Kỹ năng | Skill points number, combat power number | "Điểm kỹ năng: NaN (NaN:NaN)", "Chiến lực: NaN" | major | playtest/18_skills.png |
| 4 | Ninja detail → Kỹ năng | Click + on a Lv.10 skill | Skill goes to Lv.11 and costs gold | Skill drops to Lv.1 (cost shows 500) | major | playtest/19_skill_up.png |
| 5 | Shop Bí Kíp (boxes) | Buy Thiên đường 1x and 10x | Gold display decreases by 10,000 / 90,000 | Client gold stays 999,999,999 (server did deduct: 999,889,999). Currency HUD never updates after purchases | major | playtest/27_dongluc.png |
| 6 | Shop Bí Kíp → Động lực | Buy Động lực 1x (price 200 diamonds) | 200 diamonds spent | Server charged 10,000 gold instead; diamonds untouched | major | playtest/28_dongluc_buy1.png |
| 7 | Bag → Tiêu hao | Main → menu V → Túi → Tiêu hao | Consumables (EXP books, stamina) to use | Tab empty; level-up popup also shows 0 of every EXP book, so item use and hero leveling by books cannot be played | major | playtest/22_bag_consumable.png, playtest/17_levelup.png |
| 8 | Shop Bí Kíp | Buy 10x Thiên đường; Động lực 1x | Varied rewards | All 11 rewards are the same item "Biến Thân" (both boxes share one drop pool) | minor | playtest/26_buy10.png |
| 9 | Story map | Open map 1 | Locked stages grayed | Locked stages look identical to the open one (only a toast "Ải trước chưa vượt qua" on click) | minor | playtest/05_map.png |
| 10 | Server select | After login | Server name readable | "Local Test Server" overlaps "Đổi server" | minor | playtest/03_login_click.png |
| 11 | Main HUD | Any screen | Full numbers | Gold/diamond show "999,999,99" (last digit cut off) | minor | playtest/04_enter.png |
| 12 | Main village | Top icons | RAID BOSS icon | Plain brown circle, icon image missing | minor | playtest/04_enter.png |
| 13 | Ninja detail | Open any ninja | Clean UI | Raw English text "equip" over the left arrow button | minor | playtest/16_hero_detail.png |
| 14 | Ninja → Kỹ năng | Skill tab header | Readable | "NaN:NaN" overlaps "Được 1 điểm kỹ năng" | minor | playtest/19_skill_up.png |
| 15 | Ninja → Tăng cấp | Level-up popup | Button label fits | "Tăng Cấp Nhanh" overflows its button | minor | playtest/17_levelup.png |
| 16 | Story map → map 1 → Ải 1 (lineup) | New account (mock restarted) → play the intro tutorial battle → village → Cốt Truyện → Ải 1 → Nhấp bắt đầu | Choose ninja then the crossed-swords button starts the fight | Account has only 3 ninja and the lineup shows 2 empty slots; the crossed-swords button does not react (8 clicks at 5 positions around x≈992,y≈571, `server.log` shows no `BeforeFight`). While the guide bubble is up, taps outside the guided target (Điểm danh, chat, gold "+") do nothing, so the fresh account cannot leave the tutorial — blocks T1c3's 3-command playtest | blocker | playtest/t1c3r_33_lineup2.png, playtest/t1c3r_34_lineup3.png |
| 17 | Điểm danh | Tài khoản mới (mock restart) → vào làng → icon "Điểm danh" | "Tháng này đã điểm danh 0 lần" (1 sau khi nhận hôm nay), chỉ ô hôm nay được nhận | Hiện "Tháng này đã điểm danh 31 lần"; toàn bộ ô trong tháng đã có dấu đã nhận; bấm nhận vẫn được thưởng ×300 kim cương | major | playtest/t2_77_signin2.png |
| 18 | Ải 1 (khung thông tin ải) | Qua ải 1 rồi mở lại khung thông tin ải 1 | "Số lần còn lại hôm nay: 49 / 50" | Vẫn "50 / 50" (bộ đếm lượt/ngày không giảm; `ChapterInfo`/`AfterFight` của mock không lưu lượt đã đánh) | major | playtest/t2_82_stageinfo.png |
| 19 | Bản đồ cốt truyện | Qua ải 1 với 3 sao → mở lại bản đồ | Badge sao hiện tổng số sao hiện có (3) và thanh tiến độ tới mốc 24 sao nhích lên | Badge chỉ có icon sao, không có số; thanh tiến độ vẫn trống (không thấy tiến độ) | minor | playtest/t2_79_map2.png |
| 20 | Nhiều màn (Ninja, Túi, popup quà) | Nhìn các nhãn chữ dài | Chữ nằm trong nút, không cắt giữa từ | "Tăng Cấp Nhanh" tràn khỏi nút; "Điểm kỹ năng: 53 (Số điểm đã dạy…" bị cắt ở mép panel; tên quà 10x bẻ giữa từ ("Dương Lực (Má nh)", "Huyết Cảnh (Mả nh)", "Thổ-Iwagukure (Mảnh)"); tên skill bẻ giữa từ ("Trạng Thái Cử" / "u Vĩ") | minor | playtest/t2_74_levelup.png, playtest/t2_55_skills2.png, playtest/t2_63_buy10.png |
| 21 | Ninja (danh sách) | Tài khoản mới → hết tutorial → menu → Ninja | Như game thật: Naruto (Phong), Sasuke (Hỏa), Sakura (Thủy) Lv.1; Danzo (Phong) sau khi mở rương đầu | Chỉ có Naruto, Rock Lee, Tenten (thiếu Sasuke id 10030, Sakura 10040, Danzo); "Ninja chưa triệu hồi" hiện Baryon Naruto/Jigen thay vì Hokage IV/Kakashi | major | playtest/t2_58_cur.png (so với tools/reference/real_ninja_list.png) |
| 22 | Túi → Toàn bộ / Thuật | Tài khoản mới → hết tutorial → Túi | 2 sách EXP (đỏ + xanh lá), 1 vật phẩm số lượng 2, 1 vật phẩm tím số lượng 31, 12 ô nhẫn thuật mỗi ô 30 | Chỉ 6 ô thuật (đúng `INIT_EQUIPS` 20001..20008), mỗi ô số lượng 1; thiếu 4 vật phẩm trên | major | playtest/t2_66_bag.png, playtest/t2_80_thuat.png (so với tools/reference/real_bag_all.png) |
| 23 | Ải PvE (trận đánh) | Vào ải 1, hết đợt 1/3 | Sang đợt 2 tự động | Trận đứng im ~60 s (đồng hồ đứng ở 01:16), chỉ sang đợt 2 khi bấm vào màn; chỉ có mũi tên vàng không chữ làm gợi ý → người chơi dễ tưởng treo | minor | playtest/t2_42.png |
| 24 | Làng → icon RAID BOSS | Nhìn hàng icon trên cùng | Ảnh chân dung tràn kín khung tròn | Ảnh vuông có nền đen lọt trong khung tròn (đã có ảnh, không còn là vòng nâu trơn) | minor | playtest/t2_71.png |

## Played OK
- Login: empty account shows "Nhập tài khoản 4-12 ký tự"; typed account/password and logged in; server list → "Vào game".
- Main village loads with labels in Vietnamese; function menu (V) opens Ninja/Túi/Bạn/Thành tựu/Nhiệm vụ.
- Story map opens on map 1 "Làng Lá" with an empty star bar and the pointer on stage 1 (fresh start correct).
- Stage info panel: name, story text, stamina cost x6, 50/50 tries, enemy lineup, drops.
- Lineup screen: pick 5 ninjas, auto arrangement into slots.
- Clicking a locked stage shows "Ải trước chưa vượt qua".
- Defeat costs no stamina (999 unchanged).
- Ninja list and detail (story, attributes radar), level-up popup with stats.
- Bag "Toàn bộ" lists items.
- Shop Bí Kíp: Thiên đường 1x and 10x reward popups; Động lực 1x popup.
- T2 (2026-10-31, tài khoản mới `t2fresh`, click thật): intro phim + trận tutorial (đánh tay theo bàn tay chỉ) chạy hết; guide 1→8 (`SetLastGuide` 1..8 trong `server.log`); 2 lượt mở rương miễn phí (Tenten, Naruto); qua ải 1 **thắng 3 sao**, vàng 1.000.000 → 1.001.500 (+500×3 như thông báo), thể lực 60 → 54 (−6), mỗi ninja +12 EXP, ải 2 mở (mũi tên xanh trên bản đồ); học trang bị (Máu 765 → 815, chiến lực 166 → 178); nâng skill (Lv.1 → Lv.2, vàng −500, điểm kỹ năng 53 → 52); mua rương (vàng −10.000; kim cương −200/−1.800); dùng sách EXP (10 → 9, EXP vào hero); điểm danh nhận ×300 kim cương; 6 tab Túi đều có dữ liệu; đóng popup bằng nút X.

## Fix status (kiểm lại bằng playtest thật 2026-10-31, nhánh `task/T2-verify`)
Root causes were mostly in the mock server; `client/src` differs from the IPA source only in 4 files
(local server IP, web-only shader guard, locked-stage tint, RAID/Battle Pass icons below).
Fresh accounts now start like the real game (config `INIT_*`: Lv.1, VIP 8, 1,000,000 gold, 10,000 diamonds,
60 stamina, Rock Lee + 6 starter jutsu) and the story intro + tutorial (guide steps 0→12) run again.
`MOCK_ADMIN=1 node index.js` keeps the old seeded admin profile.

Cột Status mới: `verified` = đã chơi lại đúng bước tái hiện và thấy đúng; `still broken` = còn lỗi;
`cannot confirm` = không kết luận được bằng mắt/không tới được. Ảnh bằng chứng ở `tools/playtest/t2_*.png`.

| # | Status | Fix / bằng chứng T2 |
|---|---|---|
| 1 | **verified** (2026-10-31) | Hero records had no computed stats → units NaN → anti-cheat. `state.js refreshStats`. T2: trận ải 1 chạy 3 đợt, ninja ta xuất hiện, thắng 3 sao (t2_40, t2_47) |
| 2 | **verified** (2026-10-31) | `Time` returned a bare number; client reads `data.time`. T2: lịch điểm danh vẽ đủ ô + nhận ×300 kim cương, nút X đóng được (t2_76, t2_77). Lỗi mới về bộ đếm ngày → #17 |
| 3 | **verified** (2026-10-31) | same `Time` root cause; `zz_hero.js SkillUpgradeInfo`. T2: "Điểm kỹ năng: 53", không NaN (t2_55) |
| 4 | **verified** (2026-10-31) | `UpgradeSkill` stub → +1 level, giá theo `skill_level`. T2: Lv.1→Lv.2, giá 500 → 1000, vàng 1.001.500 → 1.001.000, điểm kỹ năng 53 → 52, chiến lực 178 → 182 (t2_56) |
| 5 | **verified** (2026-10-31) | `index.js` chờ `PlayerInfo` mới đẩy `PlayerAttr`; `zzz_shop.js` trao đúng config. T2: mua Thiên đường 1x → HUD vàng 1.001.000 → 991.000 (t2_61); mua Động lực 1x → kim cương 10.000 → 9.800, vàng không đổi (t2_62) |
| 6 | **verified** (2026-10-31) | `BuyBox` theo config từng rương. T2: Động lực 1x = 200 kim cương (10.000 → 9.800), 10x = 1.800 (9.800 → 8.000) (t2_62, t2_63) |
| 7 | **verified** (2026-10-31) | bag rewards land in the bag. T2: tab Tiêu hao có sách EXP ×10; popup Tăng cấp hiện đúng số sách (0/0/9, không phải 0 hết); dùng 1 sách → 10 → 9 (t2_67, t2_74, t2_70) |
| 8 | **verified** (2026-10-31) | mỗi rương dùng `box_drop` riêng. T2: mở 10x ra 10 phần thưởng khác nhau (Thổ Chí, Gengetsu, Dương Lực, Huyết Cảnh, Jugo, Xương Thú Lớn, Chiến Thuật, Thổ Lưu Bích, Hokage III, Thiên Trảo Kiếm) (t2_63) |
| 9 | **cannot confirm** | web overlay ảnh ải bị tối. T2: bấm ải chưa mở vẫn chỉ ra toast "Ải trước chưa vượt qua"; nhìn ảnh **không thấy ải bị tối/khoá khác ải mở** (ải kế tiếp phân biệt được nhờ mũi tên xanh) (t2_79) |
| 10 | **verified** (2026-10-31) | "S1 Làng Lá" + "Đổi server" không còn chồng chữ (t2_01) |
| 11 | **original** (xác nhận lại) | real game cũng cắt số dài; T2: số dư đầu game 1.001.000 / 10.000 / 8.300 hiện đủ, không cắt (t2_58) |
| 12 | **verified** (2026-10-31) | canvas vẽ thẳng chân dung RAID BOSS. T2: icon có ảnh chân dung (t2_71); còn nền đen hình vuông trong khung tròn → #24 |
| 13 | **original** (xác nhận lại) | "equip" là art của `tool_page.png`. T2: vẫn thấy chữ "equip" trên màn chi tiết hero (t2_51) |
| 14 | **verified** (2026-10-31) | NaN từ `Time`. T2: header "Điểm kỹ năng: 53 (…", không còn "NaN:NaN"; phần trong ngoặc bị cắt → gộp vào #20 |
| 15 | **still broken** | nhãn dịch dài; T2: "Tăng Cấp Nhanh" vẫn tràn khỏi nút trong popup Tăng cấp (t2_74) → gộp vào #20 |
| 16 | **still broken** (đổi dạng) | T2: màn đội hình đã vào được, nhưng 3 ninja **được server/client điền sẵn** trong khi guide "Chọn Ninja xuất chiến" chỉ vào từng thẻ đã chọn → bấm đúng thẻ thì **bỏ chọn** và guide **không tiến**; phải bấm 2 lần mỗi thẻ (bỏ rồi chọn lại) mới qua bước, sau đó nút xuất chiến mới ăn. Không còn chặn tiến trình (blocker → major) (t2_33, t2_38, t2_39) |
| 16 | **verified** (2026-10-31, T3q2 review) | Nguyên nhân: mock trả player id 1 cho mọi tài khoản, client lưu đội hình ở localStorage `<id>common_army` ⇒ tài khoản mới thừa hưởng đội hình cũ. Server nay cấp id theo tài khoản (`index.js` `accountId`). Click thật tài khoản mới: 5 ô trống, bàn tay chỉ lần lượt Naruto → Rock Lee → Tenten → "Nhấp xuất chiến", `BeforeFight` đi (playtest/T3q2_16_lineup_empty.png, T3q2_16_guide_next_step.png) |
| new | fixed | Battle Pass badge scaled to Infinity when its PNG was not loaded yet → giant "BATTLE PASS" over the village (T2: không còn thấy) |
| new | fixed | hero level cap: max(HERO_UPGRADE_LIMIT=10, team level). T2: Naruto dừng đúng Lv.10 ("EXP đã đầy") (t2_73) |
| new | fixed | first 3-star clear pays gold x3 (client already announced it). T2: +500 vàng ×3 = 1.500, HUD đúng (t2_47) |
| new | original | `res/deadSound/dead_15201/15212.*` missing in the IPA too (T2: `/log` vẫn 404 + EncodingError, đúng như ghi chú) |
