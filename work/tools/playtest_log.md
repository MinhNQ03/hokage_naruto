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
| 25 | Đổi tên / đặt tên (CreateRole) | Tài khoản mới → bấm avatar/tên → nhập tên mới → xác nhận | Tên trên HUD đổi ngay; lần đặt đầu miễn phí, các lần sau trừ 100 kim cương (`global_var.CHANGE_NAME_COST_STONE`); tên trùng/ký tự cấm báo mã 12001/12000 — spec `account.md` mục 2 | `CreateRole: () => ok()` (`server/handlers/g1.js:48`) không đổi `team_name`, không trừ kim cương, không đẩy `PlayerAttr`; tên mặc định "Nhẫn Giả <số>" (`state.js:59`) nên client coi như đã có tên và đòi 100 kim cương dù chưa đặt tên lần nào | major | spec account.md |
| 26 | Thư tân thủ (MessageInfo) | Tài khoản mới → Thư → mở thư "Chào mừng…" | Quà trong thư hiển thị đúng thứ nhận (client vẽ theo `BOXDROPTYPE_*`, `MailReward.js:249-283`) — spec `account.md` mục 4 | Mock khai `type 3 amount 1.000.000` + `type 4 amount 1.000` theo numbering ActiveItem (`zz_events.js:10,97-98`) → UI hiện "ninja id 0 ×1.000.000" và "1.000 vàng", nhưng bấm nhận lại cộng 1.000.000 vàng + 1.000 kim cương (không có bảng thư trong config nên số thật chưa xác định) | major | spec account.md |
| 27 | Ninja → Tăng cấp (đã tới trần) | Ninja Lv.10 ở cấp đội 1 → dùng sách EXP đến khi báo "EXP đã đầy" | Client coi đầy khi `exp >= hero_level[lv].upg_exp` (`UpgradeView.js:382`) → nút dùng sách bị chặn — spec `ninja_level.md` mục 3 | `state.js:168` kẹp `exp = upg_exp - 1` → exp đứng 179/180, client vẫn cho dùng sách; mỗi lần mất 1 sách mà không thay đổi gì | major | spec ninja_level.md |
| 28 | Ninja → Tăng cấp (tài khoản mới) | Tài khoản mới hết tutorial → Ninja → Tăng cấp | Game thật: túi có 2 sách EXP (đỏ + xanh lá), popup hiện số sách để dùng; `item.add_exp` 100/500/1000 — spec `ninja_level.md`, `real_bag_all.png` | `INIT_ITEMS` rỗng → 0 sách, người chơi mới không lên cấp ninja được cho tới khi đánh ải lấy sách; không bảng config nào khai sách khởi đầu nên đây là dữ liệu server thật chưa có (liên quan #22) | major | spec ninja_level.md, account.md |
| 29 | Ninja → Tiến giai (UpgradeQuality / LearnEquip) | Ninja bậc 1 → 6 ô nhẫn thuật → Tiến giai | 6 ô phải đúng `hero_quality[hero,bậc].equip_1..6` (Rock Lee bậc 1: 20001,20001,20002,20002,20005,20006); bậc 10+ cần `need_soul`/`need_fruit`/`need_item` (`hero_quality_up`) — spec `hero_growth.md` mục 3 | `LearnEquip` nhận nhẫn bất kỳ vào ô bất kỳ, `UpgradeQuality` chỉ đòi 6 ô có đồ, bỏ qua hồn/vĩ thú/vật phẩm (`zz_hero.js:36-61`); đồng thời túi khởi đầu chỉ có 20001..20005,20008 ×1 nên tài khoản mới không thể đủ ô | major | spec hero_growth.md, equip.md |
| 30 | Bí Kíp → rương (BuyBox) | Thiên Đường mở nhiều lần trong ngày | 5 lượt miễn phí/ngày (cách 600 s; thẻ vàng 7), Động Lực miễn phí mỗi 2 ngày (`global_var.BRONZE_FREE_COUNT`, `BRONE_FREE_TIME`, `GOLD_FREE_TIME`) — spec `box.md`; tab Chiến Thuật (3.000 kim cương, VIP 11) | Mock luôn trừ 10.000 vàng/200 kim cương; không gửi `BRONZE_BOX_TODAY_BUT_COUNT` (`zz_events.js:114-118`); `BuyBox [3,…]` báo "Rương không tồn tại" (`z_box.js:12-16`). (Client web đã vá để luôn hiện giá trả tiền — `TreasureBoxView.js:226`.) | minor | spec box.md |
| 31 | Quà nạp đầu / Quà VIP (icon libao) | Làng → icon quà → Nhận | Quà nạp đầu = 4 món (50 hồn 20540, 5.000.000 vàng, 500 thể lực, 5.000 kim cương, `box_drop[50041]`); quà VIP5/9/11/13 = hồn theo `box_drop[50051/50061/50071/50091]` — spec `vip_recharge.md` | `ReceiveFirstRecharge`/`ReceiveVipGiftBag` luôn báo "chưa có" (`zzz_unmodeled.js:28-29`) với lý do sai (config CÓ đủ box_drop) | major | spec vip_recharge.md |
| 32 | Shop nạp (ShopStone) | Nạp → tab gói 直购 | Danh sách gói đọc `goodsId` (chuỗi `;`) + `buyCount` (chuỗi `,`) từ `GoodsInfo` (`ShopStone.js:344-346`) | `GoodsInfo` trả `{goods: []}` (`g3.js:14`) → TypeError, danh sách gói trống | major | spec shop.md, vip_recharge.md |
| 33 | Ninja → Bát Môn | Ninja đã thức tỉnh → Bát Môn → Tu luyện | Mỗi cấp trừ Bí đỏ 10140 ×`item_count`, `gold`, `stone` (cấp 1 = 5 + 50.000 + 50) và cộng chỉ số — spec `ba_men.md` | `UpgradeBaMen` luôn lỗi "Chưa có dữ liệu bát môn" (`zzz_hero_growth.js:160`); hero mock không có `bagate_level`/`has_awake` thật nên nút khoá mãi | minor | spec ba_men.md |
| 34 | Học Viện → Bí kíp / khảm ngọc | Học viện (cấp 52) → tab khảm/hợp thành | `GetSecrets` trả kho bí kíp; `WearSecret/UpgradeSecret/UnWearSecret` đổi chỉ số — spec `secret.md`; ngọc mở cấp 80 | `GetSecrets` luôn `[]`, 3 lệnh trên luôn lỗi (`zzz_hero_growth.js:157-159`); `UpgradeGem` chạy trên kho nhẫn thay vì kho bí kíp mà client đọc | minor | spec secret.md, equip.md |
| 35 | Vĩ thú | Ninja (không phải Naruto) → Vĩ thú | Mở từng con khi đủ hồn `BEAST_UNLOCK_NEED_SOUL` (20…180) — spec `beast.md` | `BeastInfo` chỉ có Naruto 10020 mở sẵn (`beast_store.js:40`); không có đường mở cho ninja khác (client không gửi `UnlockBreast`) | minor | spec beast.md |
| 36 | Túi → Tiêu hao (UseItem rương đồ, mảnh) | Dùng rương item type 8/9/12; ghép mảnh nhẫn | Rương mở ra `items[]` phần thưởng; ghép mảnh cần `forge_amount` mảnh + `item_com_coin` vàng — spec `bag.md` mục 3 | Rương bị trừ nhưng `items: []` (mất đồ); ghép mảnh chỉ trừ 1 mảnh, không trừ vàng (`z_seed_heroes.js:37-43`) | major | spec bag.md |
| 37 | Túi → Bán nhiều món (SellManyItems) | Chọn nhiều vật phẩm → Bán | Nhận Σ `amount × sell_price` như client báo | Mock bán 1 cái mỗi id (`zzz_shop.js:114-125`) | major | spec bag.md, shop.md |
| 38 | Shop → Lục Đạo Thương Nhân / giảm giá | Làng → Lục Đạo; Shop Mộc Diệp có dòng giảm 0,9 | Lục Đạo mở shop_type 3 (kim cương 500/1000); 15 dòng có giảm giá `0.9` (`shop.discount_info`) — spec `shop.md` | `goLiudao` mở `SHOP_NINJA` shop_type 1 (`MainScene.js:2532-2537`); `ShopInfo` luôn `discount_info: ""` (`zzz_shop.js:67-78`) | minor | spec shop.md |
| 39 | Mua vàng/thể lực (goods2) | Mua vàng hết lượt hôm nay, qua ngày mới | `goods2Count` reset mỗi ngày; mua vàng có bạo kích x2 (`BUY_GOLD_CRIT = 20`, push `Goods2Crit`) — spec `shop.md` | Đếm lượt không bao giờ reset (`state.js:212`); `Goods2Crit` không bao giờ được gửi (`g3.js:13`) | minor | spec shop.md |
| 40 | Hồi thể lực (SpInfo) | Dùng thể lực → chờ 60 s | Hồi 1 điểm/`INTERVAL_SP`=60 s tới trần `level[lv].init_sp` — spec `team_level.md` mục 3 | `SpInfo` luôn trả `spTime: NOW()` (`z_seed_shop.js:43`) → đồng hồ hồi bị reset mỗi lần client hỏi, nghi ngờ thể lực không tăng (cần playtest xác nhận) | major (nghi) | spec team_level.md |
| 41 | Ninja trùng → hồn (Hero2Soul) | Mở rương trúng ninja đã có | Số hồn nhận: `HERO2SOUL`=10 hay `round(sum_soul×0.6)`=6 (client hiển thị `BoxShowHero.js:121`) | Hai nguồn lệch; mock cộng 10 (`state.js:138`). Chưa xác định số đúng của game thật — cần xác nhận với server thật | minor (chưa xác định) | spec hero_growth.md |
| 42 | Đổi tên nhân vật | Tài khoản mới (server hiện tại) → bấm avatar/tên trên HUD → nhập tên → xác nhận | Tên trên HUD đổi ngay; đặt lần đầu miễn phí (tên rỗng), lần sau −100 KC (`global_var.CHANGE_NAME_COST_STONE`) — spec `account.md` mục 2 | Lệnh `CreateRole` trả "thành công" nhưng **không đổi `team_name`, không trừ KC** (WS `journey.js` bước 3 FAIL: trước/sau đều `"Nhẫn Giả"`). Thêm: tên mặc định `"Nhẫn Giả"` **không rỗng** nên client coi như đã đặt tên → đòi 100 KC thay vì cho đặt miễn phí, và 3 tài khoản mới **trùng tên nhau**; bấm vào avatar ở HUD không mở được màn đổi tên | major | reports/TJ/tj2_24_rename.png, reports/TJ/account_start.txt |
| 43 | Túi lúc mới vào (Tiêu hao) | Tài khoản mới → Túi | Game thật: 2 sách EXP (đỏ + xanh lá), 1 vật phẩm ×2, 1 vật phẩm tím ×31, 12 ô nhẫn thuật ×30 (`work/tools/reference/real_bag_all.png`) | `BagInfo` trả `items: {}` (rỗng) → popup Tăng cấp ninja không có sách để dùng, người chơi mới **không lên cấp ninja được** (`journey.js` bước 4 FAIL "túi không có sách EXP"); `INIT_ITEMS` trong config cũng rỗng nên đây là dữ liệu server thật chưa có (trùng gốc #22/#28) | major | reports/TJ/account_start.txt, spec `account.md` mục 1 |
| 44 | Ninja (danh sách) lúc mới vào | Tài khoản mới → Ninja | Naruto, Sasuke, Sakura (Lv.1), Danzo sau rương đầu — `work/tools/reference/real_ninja_list.png` | Chỉ **Rock Lee** (`journey.js` bước 1: `heroes [10070]`); sau 2 rương tutorial thêm Tenten + Naruto. Không có Sasuke (10030) / Sakura (10040) / Danzo; mục "Ninja chưa triệu hồi" hiện Baryon Naruto/Jigen thay vì Hokage IV/Kakashi (trùng #21, vẫn còn) | major | reports/TJ/tj1_75_ninjalist.png (so với reference) |
| 45 | Điểm danh | Tài khoản mới nguyên → icon Điểm danh | "Tháng này đã điểm danh 0 lần", chỉ ô hôm nay nhận được | `SignInInfo` báo **30 ngày đã điểm danh** trên tài khoản mới nhưng `SignIn` **vẫn nhận thưởng hôm nay** (`journey.js` bước 6: FAIL "chưa điểm danh lần nào: kỳ vọng 0 / thực tế 30"; "điểm danh đổi tiền" PASS) → bộ đếm ngày/tháng vẫn sai (trùng #17, vẫn còn) | major | reports/TJ/ (WS output) |
| 46 | Tutorial | Tài khoản mới → hết chuỗi hướng dẫn | 19 bước nhỏ: rương → ải 1 → đội hình → ninja → trang bị → **Thành tựu → nhận thưởng → Kỹ năng → nâng kỹ năng** (`account.md` mục 3, `GameGuide.js:180-330`) | Tutorial **dừng ở bước "Nhấp trang bị"** (`GameGuideStep` = 8), các bước 13–18 (thành tựu, kỹ năng) không bao giờ chạy; đăng nhập lại cũng không tiếp tục. Người chơi mới không được dạy 2 tính năng cuối | minor | reports/TJ/tj1_73_equip.png |
| 47 | Bản đồ cốt truyện | Qua ải 1 với 3 sao → mở lại bản đồ | Huy hiệu tổng số sao có SỐ (3) + thanh tiến độ tới mốc 24/48/72 nhích lên | Sau khi thắng 3 sao: nút ải 1 có 3 sao nhưng **huy hiệu chỉ có icon sao, không số**; các mốc 24/48/72 vẫn trống, thanh tiến độ không nhích (trùng #19, vẫn còn) | minor | reports/TJ/tj2_18_map_stars.png |
| 48 | Intro (nút "Bỏ qua") | Tài khoản mới → intro phim → bấm "Bỏ qua" | Bỏ qua **phim**, vẫn vào trận tutorial dạy đánh | Bấm "Bỏ qua" nhảy **qua cả trận tutorial** → vào thẳng làng với guide ở bước sau; người chơi mất phần dạy chiến đấu (nghi vấn: game thật chỉ bỏ qua phim) | minor (nghi) | reports/TJ/tj2_03_intro.png, reports/TJ/tj2_04_after_skip.png |
| 49 | Intro / Naruto & Cửu Vĩ (người dùng báo) | Tài khoản mới → intro + trận tutorial | Người dùng: "đầu game Naruto cứ hiện/biến thành CỬU VĨ, rất khó chịu" | **Không phải lỗi hero id/lineup/skin**: đội hình tutorial cố định `NewChapter.js:176` = [Rock Lee 10070, Jiraiya 10100, Tenten 10250, Naruto 10020, Sakura 10040]; địch `chapter_npc[50001]` = Orochimaru/Kimimaro(boss)/Obito/Kakuzu/Madara — **không có unit Cửu Vĩ** (đã tra `ConfigData.json`). Con Cửu Vĩ khổng lồ là **ảnh nền trận**: `LoginLogic.js:208` đặt `isInGuildMode = true` cho intro nên `FightScene.changeBackground` dùng dragonbones `skeleton_fight_scene` (`FightScene.js:190-200`) = cảnh làng cháy + Cửu Vĩ. Cả 6 file liên quan (`LoginLogic`, `NewChapter`, `FightScene`, `NewbieGuide`, `MaskLayer`, `Cache`) **giống hệt src iOS trong `work/ipa`** (`diff -q`) ⇒ đây là hành vi của game gốc, không phải mock. Phần "**cứ** hiện" là do intro **chạy lại mỗi lần `GetLastGuide` = 0**: trên server trước refactor mọi tài khoản nhận guide 0 dù nhân vật đã có cấp → mỗi lần vào lại phải xem phim + trận Cửu Vĩ ~2 phút (nay guide lưu theo tài khoản: tài khoản mới = 0 một lần, sau đó = 8) | major (UX, hành vi gốc + điều kiện lặp) | reports/TJ/tj1_10_intro.png, tj1_14_fight.png, tj1_27_fight.png, tj2_02_intro.png |
| 50 | Nhiều màn (HUD, túi, ninja) | Nhìn nhãn chữ | Chữ nằm trong khung, không đè/không bẻ giữa từ | "Quà tặng Lễ hằng ngày" tràn khỏi icon; "LV90 Tiệm Boruto" đè "LV70 Đấu Trường LSV"; tên quà bẻ giữa từ "Thẻ-Senpuu(Mả nh)"; chữ tiếng Anh "equip" trên màn chi tiết ninja; nhãn hệ "Thủ" bị tên ninja che (trùng #13/#20, vẫn còn) | minor | reports/TJ/tj1_52_guide_shop.png, tj1_73_equip.png, tj2_11_reward2.png |
| 51 | Toàn màn hình | Có client thứ hai (WS script) hoặc mock restart giữa phiên | Kết nối thứ hai không làm hỏng phiên đang chơi | Client hiện hộp **"Mạng bất thường, xin hãy kiểm tra rồi thử lại"**; bấm "Thử lại" không hồi phục (phải reload trang). Ghi nhận khi tôi chạy script WS song song và khi mock được restart giữa phiên (server đang được nhánh T5 sửa) | minor (test/UX) | reports/TJ/tj1_82_rename1.png |
| 52 | Ninja → Vĩ thú | Tài khoản mới → Ninja (Naruto) → tab Vĩ Thú | Chỉ mở Vĩ thú khi đủ hồn (`BEAST_UNLOCK_NEED_SOUL`) — spec `beast.md` | Hiện "**Đã mở toàn bộ Vĩ Thú**" trên tài khoản mới chưa có hồn (thông tin sai; trùng #35) | minor | reports/TJ/tj2_21_ninja_beast.png |

## TJ — hành trình người chơi mới (2026-10-31, nhánh `task/TJ-journey`)

Công cụ: `work/tools/player.js` (Chrome mute, click thật + `/ui` + `/shot`), đối chiếu bằng
`work/tools/spec/oracle.js` (dựng từ `ConfigData.json`) và `work/docs/game_spec/*.md`.
Script WS chạy lại hành trình: `work/tools/journey/journey.js` (MOCK_PORT), so 3 tài khoản mới:
`work/tools/journey/account_start_compare.js`, ảnh bằng chứng trong `reports/TJ/`.

**Bối cảnh quan trọng**: server mock do nhánh T5 đang refactor đã **restart/đổi state giữa phiên test**.
Trước restart, mọi tài khoản dùng chung một nhân vật cũ ("Nhẫn Giả 938", cấp 5–7, vàng 940k, thể lực 0,
túi/nhẫn thuật tích luỹ) → mọi bước đều sai. Sau restart, mỗi tài khoản có nhân vật riêng và khớp đặc tả.
Bảng dưới đây chỉ giữ các lỗi **tái hiện được trên state mới** (đã kiểm lại sau restart).

### Đã chơi được trên state mới (tài khoản `tj_2_1753`, click thật)
- Đăng nhập tài khoản mới → chọn server → intro phim (Làng Lá, Kakuzu, "Dừng tay lại!") → trận tutorial
  (Sakura/Jiraiya/Naruto/Tenten/Rock Lee vs Orochimaru/Kimimaro/Obito/Kakuzu/Madara) → cutscene Lee tỉnh dậy → vào làng.
- 2 rương tutorial **miễn phí thật**: guide "Miễn phí 1 lần" → mở xong vàng 1.000.000 và KC 10.000 **không đổi**
  (rương Thiên Đường tặng Tenten 10250, khớp `box_drop[50013]`).
- Ải 1-1 bằng click thật: đội hình 3 ninja, guide bàn tay chỉ đúng thẻ, `Auto` + `x3`, thắng **3 sao**;
  kết quả: **vàng 1.000.000 → 1.001.500 (+500 ×3 "Lần đầu qua ải 3 sao")**, **thể lực 60 → 54 (−6 = `chapter.cost_sp`)**,
  exp đội +6, mỗi ninja +12 exp (`chapter.hero_exp`), ải 2 mở. Ảnh `reports/TJ/tj2_16_win1_3star.png`.
- HUD đọc đúng sau trận: `54/60`, `1.001.500`, `10.000` (`reports/TJ/tj2_18_map_stars.png`).
- Chi tiết ninja: học trang bị → Máu 1286 → 1336, Công 57 → 62, Chiến lực 210 → 178→210 (`reports/TJ/tj1_73_equip.png`).
- Mua thể lực (ramen): 0 → 75 thể lực, −75 KC đúng 1:1 (ảnh `tj1_63_sp_shop.png`, `tj1_64_sp_bought.png`).
- `journey.js` trên tài khoản mới: 30/34 bước PASS; các bước FAIL là bug thật (#42, #43, #45).

### Loại lỗi (NGUYÊN TẮC SỐ 1) — "hành động người chơi không có hiệu ứng / con số không đổi"
| Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|
| `CreateRole` (đổi tên) | server handler trả `{}` (thành công) nhưng không gán `team_name`, không trừ KC; client chỉ đẩy `updatePlayTeamName` và đọc lại `gamePlayer.team_name` | **sai** | `journey.js` bước 3: team_name trước = sau = "Nhẫn Giả"; KC không đổi |
| Điểm danh | `SignInInfo` đếm ngày (sai) nhưng `SignIn` trao thưởng (đúng) | **sai ở bộ đếm** | `journey.js` bước 6 |
| Dùng sách EXP | `UseItem` đúng (cấp/exp theo `hero_level.upg_exp`, sách −1) | đúng | `journey.js` bước 4 PASS ở state cũ (có sách) |
| Ải PvE | `BeforeFight`/`AfterFight`: thể lực −`cost_sp`, vàng +`chapter.coin` (×3 lần đầu 3 sao), exp đội/hero theo config | đúng | `journey.js` bước 7.1–7.5 PASS |
| Mua vàng/thể lực (`BuyGoods2`) | cộng đúng `goods2.value`, trừ đúng `goods2.price` theo lượt mua (`PLAYER_GOODS2_COUNT_ID_*`) | đúng | `journey.js` bước 5 PASS, 7.x ramen PASS |
| Đấu trường | `MatchFighters` có 5 đối thủ, `ArenaFight` trả kết quả | đúng | `journey.js` bước 8 PASS |
| Lên cấp đội | `team_lv`/`team_exp` theo `level.upg_exp`; nhưng cộng thêm **+10 thể lực không có nguồn config** (`state.js` `addTeamExp`) | sai (đã ghi ở `team_level.md`) | `journey.js` INFO bước 7.2: sp 54 → 60 |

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
