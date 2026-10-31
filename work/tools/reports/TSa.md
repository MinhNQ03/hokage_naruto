# TSa — Đặc tả gameplay: nhân vật và kinh tế (chỉ đọc)
Nhánh: task/TSa-spec-economy   Commits: xem `git log task/TSa-spec-economy` (docs(TSa): ... — 6 commit)
Không sửa code game, không chạy mock/static server/player.js.

## Đã làm
- 14 file đặc tả `work/docs/game_spec/*.md` (account, team_level, ninja_level, hero_growth, equip, ninja_tool, ba_men, beast, secret, bag, shop, box, lucky_wheel, vip_recharge) + `INDEX.md` (các dòng TSa). Mỗi file có Lối vào / Lệnh / Quy tắc / Hiệu ứng phụ / Kỳ vọng tài khoản mới / Hiện trạng mock kèm `file:dòng`.
- Sáu bản nháp của job trước (account, bag, ninja_level, secret, shop, team_level) đã được rà: giữ nguyên phần số liệu (khớp `ConfigData.json`); sửa 3 chỗ sai: (1) thư tân thủ — nguyên nhân thật là lệch numbering ActiveItem (mock) và `BOXDROPTYPE_*` (client vẽ, `MailReward.js:249-283`) chứ không phải "trao ninja id 0"; (2) trần mua thể lực: `vip_lv*2+1` (17 ở VIP 8), tooltip HUD `vip_lv+1` là mâu thuẫn của client; (3) tham chiếu file không tồn tại (`equip_gem.md`, `ninja_growth.md`, `exchange_vip.md`).
- `work/tools/spec/oracle.js` thêm: `shopPrice, shopCurrency, goods2Row, goods2MaxCount, boxPrice, boxDropProbability, vipUpgradeExp, firstRechargeReward, vipGiftReward, rechargeGoods, skillUpgradeCost, skillPointCap, skillLevelCap, qualityUpNeed, qualitySlots, tfUpgradeCost, baMenCost, baMenTotal, beastExpToMax, beastFeed, ninjaToolForge` (cộng các hàm đã có: `newAccountState, renameCost, teamLevelUnlocks, expectedHeroLevelAfterExp, ...`).
- `work/tools/spec/oracle.test.js`: 79/79 PASS (`node work/tools/spec/oracle.test.js`).
- Bug #25-#41 vào bảng `work/tools/playtest_log.md`, mỗi dòng ghi nguồn đặc tả.

## Trả lời 3 lỗi người dùng báo
- **Ninja không lên cấp được**: (a) tài khoản mới không có sách EXP (`INIT_ITEMS` rỗng; game thật 2 sách — #28), (b) đã tới trần thì exp bị kẹp `upg_exp-1` nên client không coi là đầy và nuốt sách (#27, `state.js:168` vs `UpgradeView.js:382`). Đường dùng sách (`UseItem` → `addHeroExp`) và trần `max(10, team_lv)` đúng.
- **Đổi tên lỗi**: `CreateRole` là `ok()` (`handlers/g1.js:48`) — không đổi tên, không trừ 100 kim cương; tên mặc định "Nhẫn Giả N" khiến client đòi phí ngay lần đầu (#25).
- **Số vật phẩm khởi đầu sai**: config chỉ cho `INIT_EQUIPS` (6 nhẫn ×1), `INIT_ITEMS` rỗng, `INIT_HEROS=10070`; mock đúng config, nhưng KHÁC game thật (12 ô nhẫn ×30, 2 sách EXP, vật phẩm ×2, vật phẩm tím ×31, Naruto/Sasuke/Sakura — `real_bag_all.png`, `real_ninja_list.png`). Phần dư do server thật phát, không suy được từ config (#22, #28). Hệ quả đo được: Rock Lee bậc 1 cần ô `20001,20001,20002,20002,20005,20006` nên tài khoản mới không thể tiến giai (#29).
- Sự kiện thiếu: thuộc TSb (không làm ở job này).

## Loại lỗi
Quét 4 hành vi, liệt kê mọi thể hiện thấy trong phạm vi TSa (tầng kiểm: server handler / client listener / config):
| Loại (hành vi người chơi thấy) | Thể hiện | Tầng | Kết quả | Bằng chứng |
|---|---|---|---|---|
| A. Hành động thành công mà không kiểm/không trừ điều kiện theo config | UpgradeQuality bỏ qua hồn/vĩ thú/vật phẩm | server | sai (#29) | `zz_hero.js:48-61` vs `hero_quality_up` |
| | LearnEquip không kiểm ô đúng loại | server | sai (#29) | `zz_hero.js:36-47` vs `Hero.js:641` |
| | Ghép mảnh không trừ vàng/đủ mảnh | server | sai (#36) | `z_seed_heroes.js:37-41` |
| | SellManyItems bán 1 mỗi id | server | sai (#37) | `zzz_shop.js:114-125` |
| | WearNinjaTool/UpgradeNinjaTool/UpgradeTfSkill/UpgradeSkill/UpgradeBeast*/BuyBox/BuyGoods2/BuyShopGoods/SellItem/SellEquip | server | đúng | spec các file tương ứng |
| B. Có config đủ nhưng mock báo "chưa có"/trả rỗng | ReceiveFirstRecharge, ReceiveVipGiftBag | server | sai (#31) | `zzz_unmodeled.js:28-29` vs `box_drop[50041..50091]` |
| | UpgradeBaMen | server | thiếu (#33) | `zzz_hero_growth.js:160` vs `ba_men` |
| | GetSecrets/Wear/Upgrade/UnWearSecret | server | thiếu (#34) | `zzz_hero_growth.js:157-159` |
| | GoodsInfo trả sai dạng | server+client | sai (#32) | `g3.js:14` vs `ShopStone.js:344` |
| | BuyBox boxType 3, mở vĩ thú theo hồn | server | thiếu (#30, #35) | `z_box.js:12-16`, `beast_store.js` |
| | UseItem rương đồ type 8/9/12 trả rỗng | server | sai (#36) | `z_seed_heroes.js:42-43` |
| C. Hành động lẽ ra đổi một con số nhưng số không đổi/đổi sai | CreateRole không đổi tên/không trừ | server | sai (#25) | `g1.js:48` |
| | Exp ninja kẹp ở trần | server | sai (#27) | `state.js:168` |
| | Lượt mua goods2 không reset ngày; không bạo kích | server | sai (#39) | `state.js:212`, `g3.js:13` |
| | Lượt miễn phí rương/ngày | server | thiếu (#30) | `zz_events.js:114-118` |
| | SpInfo `spTime` luôn NOW | server | nghi (#40) | `z_seed_shop.js:43` |
| | Thư tân thủ: quà hiển thị ≠ quà cộng | server+client | sai (#26) | `zz_events.js:97`, `MailReward.js:249` |
| | ShopInfo bỏ giảm giá; nút Lục Đạo mở sai shop | server / client | sai (#38) | `zzz_shop.js:67-78`, `MainScene.js:2532` |
| D. Dữ liệu khởi đầu/ngẫu nhiên khác game thật hoặc không xác định được | túi, danh sách ninja, sách EXP khởi đầu | server thật | khác (#22, #28) | `real_bag_all.png` |
| | Hero2Soul 10 vs 6 | config vs client | chưa xác định (#41) | `global_var.HERO2SOUL`, `BoxShowHero.js:121` |
| | Vòng quay may mắn: config không có | — | mock tự bịa | `zz_events.js:78-92` |
- Bước kiểm tự động cho cả loại: TSa chỉ đọc; thay vào đó oracle.js + test là "đáp án" để delta_audit/TJ so sánh. Chưa thêm vào `regress.sh` (ngoài phạm vi, không sửa code).

## Bằng chứng
- `node work/tools/spec/oracle.test.js` → `PASS 79/79 case — oracle TSa`.
- Truy vấn config: python3 đọc `ConfigData.json` (không cat), ví dụ `hero_quality` (10070, bậc 1) → equip 20001,20001,20002,20002,20005,20006; `vip_level`, `box_drop[50041]`, `ba_men` (tổng 200 cấp 45.000.000 vàng/45.000 kim cương/4.500 Bí đỏ), `beast` (Nhất Vĩ 9.000 exp, Cửu Vĩ 81.000).
- Ảnh tham chiếu đã dùng làm so sánh: `work/tools/reference/real_ninja_list.png`, `real_bag_all.png` (qua mô tả trong `account.md`).

## Chưa làm / nghi ngờ
- Vòng quay: số thật chưa xác định (do server thật). Hero2Soul 6 hay 10, quà nạp đầu có kiểm đã nạp thật hay không: cần server thật.
- Chấm đỏ, nhiệm vụ ngày/thành tựu/battle pass nối với các hành động TSa: chưa có bảng config nối trực tiếp, ghi "không kiểm được" ở từng file.
- Bí kíp (`secret.md`) và `shop.md` là bản nháp của job trước đã được rà số liệu nhưng chưa đối chiếu lại từng dòng `file:dòng` thứ cấp.
- #40 (thể lực không hồi) cần playtest xác nhận; không chạy mock ở job này.
- Chưa cập nhật `CLAUDE.md` mục trạng thái (xem bước kế).
