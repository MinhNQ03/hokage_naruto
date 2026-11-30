# Bảng bug chuẩn — Shinobi Saga local build (nguồn trạng thái DUY NHẤT)

Thay cho các bảng rời trong `work/tools/playtest_log.md` (T2 #1–#24, TSa #25–#41, TSb #42–#99,
TJ #100–#111, T10 #112). `playtest_log.md` giữ làm **nhật ký** (cách tái hiện, ảnh, lịch sử điều tra);
**trạng thái** của mọi bug chỉ đọc ở file này.

- Số hiệu giữ nguyên như lịch sử. Bug trùng nội dung ghi `trùng #x`; bug TJ cũ #42–#52 đã đánh lại
  #100+ (bảng đổi số ở `playtest_log.md` mục "Đánh lại số bug TJ").
- Trạng thái:
  - `fixed <hash>` = đã sửa, có commit (nhiều hash = nhiều lần sửa).
  - `open` = **kiểm lại thật và còn lỗi** (bằng chứng ở `reports/T10/ws_verify.txt` trừ khi ghi khác).
  - `cần click` = chỉ kiểm được bằng trình duyệt/ảnh (job này không mở trình duyệt).
  - `trùng #x` = cùng một lỗi với bug khác đang theo dõi ở `#x`.
  - `chấp nhận <lý do>` = không sửa (hành vi game gốc / cần server thật / không tái hiện được).
- Mức: `blocker` (chặn tiến trình người chơi mới) / `major` (tính năng sai rõ) / `minor`.
- Loại lỗi dùng bộ 12 loại ở mục "Từ điển loại lỗi" cuối file.
- Bảng này được **canh tự động**: `node work/tools/bugs_audit.js` (bước `bugs_ledger` trong
  `work/tools/regress.sh`) FAIL khi: số hiệu/bảng đếm lệch, dòng `open` không có phép kiểm
  (`run(#N)`/`skip(#N, lý do)`) trong `t10_verify.js`, `fixed <hash>` không phải commit thật,
  **tên file bằng chứng được trích không có thật** (bắt cả sai hoa-thường), **số bug nhắc trong
  `playtest_log.md` mà không có dòng ở bảng này** (bỏ quên khi gộp), hoặc
  `playtest_log.md`/`CLAUDE.md` thôi trỏ về đây.

## Bảng đếm theo trạng thái × mức

| Trạng thái | blocker | major | minor | Tổng |
|---|---|---|---|---|
| `fixed` | 10 | 97 | 33 | **140** |
| `open` | 0 | 0 | 14 | **14**\* |
| `cần click` (chưa kết luận) | 0 | 0 | 8 | **8** |
| `trùng #x` | 0 | 2 | 1 | **3** |
| `chấp nhận` | 0 | 1 | 6 | **7** |
| **Tổng** | **10** | **100** | **62** | **172** |

\*\* `#121` được đánh số theo yêu cầu của job (job J34/#119 và J35/#120 chạy SONG SONG trên nhánh riêng):
trong nhánh này bảng còn thiếu dòng #119/#120 nên `bugs_audit` báo "thiếu số hiệu bug: 119,120" cho tới
khi ba nhánh được gộp — xem `reports/T12k.md` mục "## Chưa làm".
\#125 cùng tình huống: J41 giữ #123, J42 giữ #124 (nhánh riêng, gộp sau vào `integ/1.0.3`) nên trên nhánh
`task/T12s-bp-undefined` `bugs_audit` báo "thiếu số hiệu bug: 123,124" — **mọi phép kiểm khác của
`bugs_audit` PASS**, xem `reports/T12s.md` mục "Kiểm hồi quy".
\#131 cùng tình huống (J51, nhánh `task/T14c-mine-tasks`): #130 thuộc J50 (`task/T14b-username-trim`),
#129 chưa job nào nhận ⇒ nhánh này thêm #131 nên `bugs_audit` báo "thiếu số hiệu bug: 129,130" và
**mọi phép kiểm khác PASS**; gộp J50 vào thì còn thiếu #129. Xem `reports/T14c.md` mục "Kiểm hồi quy".

\* `open` gồm cả các dòng **đã sửa một phần** (còn phần nhỏ): #22, #39, #48, #97, #103; và ba bug
#119/#120/#121 đang do job song song (J34/J35/J36) sửa — nhánh T12l chưa có bản sửa nên vẫn ghi `open`
(giữ số hiệu liên tục; xem `work/tools/t10_verify.js` mục "bug của job song song").
Chi tiết từng phần ghi ở cột Trạng thái/Bằng chứng.

\* `open` gồm các dòng **đã sửa một phần** (#22, #48, #97, #103) và dòng **giữ số** `#123` của job
SONG SONG J41 (sửa `zzz_achievements`) — nhánh T12q chưa có bản sửa nên ghi `open` để giữ số hiệu liên
tục; xem `reports/T12q.md` mục "## Chưa làm". Riêng `#39` (bạo kích mua vàng) đã `fixed fc220f58` cùng
`#124`, nên không còn trong danh sách `open`.

\* `open` gồm cả các dòng **đã sửa một phần** (còn phần nhỏ): #22, #39, #48, #97, #103; và bốn dòng
**giữ số hiệu** cho bug của job chạy SONG SONG trên nhánh riêng: #124 (J42/T12q — bạo kích mua vàng),
#125 (J44/T12s), #126/#127 (J45/T12t). Nhánh này chưa có bản sửa nên vẫn ghi `open` (giữ số hiệu liên
tục; xem `work/tools/t10_verify.js` mục "bug của job song song"). Còn #128 là bug của chính nhánh này
(T12u) — đã sửa, xem dòng cuối bảng bug.

## Lỗi còn open — xếp theo mức chặn người chơi MỚI (blocker/major trước, minor ảnh hưởng ngay sau)

| Ưu tiên | # | Vì sao chặn người chơi mới | Mức |
|---|---|---|---|
| 3 | #30 | Rương Bí Kíp **không có 5 lượt miễn phí/ngày** (600 s) và thiếu hẳn rương Chiến Thuật (boxType 3) ⇒ người mới bị trừ vàng/KC ngay | minor |
| 6 | #39/#124 | Mua vàng **không bao giờ bạo kích** — đã sửa ở `fc220f58` (20%/lượt, ×2, ledger đúng 1 dòng/lượt) | minor |
| — | #81–#86 | **Bang hội** (Lv30) đã sửa ở T11d: danh sách/tạo/xin/duyệt/rời bang, lễ bái, cấu hình + nhật ký, HUD tài nguyên là số, trạng thái bang chiến 1..5 (`tests/t11d_guild.js`) | major |
| 17 | #88/#89 | **Boss liên server/RAID**: `CrossBossInfo {}` → TypeError, không có thưởng hạng boss | minor |
| 18 | #101 | **Tutorial**: bước 13–18 (Thành tựu/Kỹ năng) — nguyên nhân đã sửa, chưa chơi lại bằng click | minor |

## Bảng bug

| # | Tính năng | Hiện tượng người chơi thấy | Mức | Loại lỗi | Trạng thái | Bằng chứng/test |
|---|---|---|---|---|---|---|
| 1 | Ải PvE (trận) | Vào ải 1 là "Thất bại" ngay đợt 1/3, ninja ta không xuất hiện, toast "Illegal data" | blocker | 1 | fixed 34f07b0f (bản gốc đã có `refreshStats`; T2 verify 888ba5a) | `playtest/t2_40_fight.png`, `t2_47.png`; T2 mục #1 |
| 2 | Điểm danh (popup) | Lưới trống, "Đang load......" mãi, nút X không đóng (soft-lock, phải reload) | blocker | 2 | fixed 34f07b0f (T2 verify 888ba5a) | `t2_76_signin.png`, `t2_77_signin2.png`; T2 #2 |
| 3 | Ninja → Kỹ năng | "Điểm kỹ năng: NaN (NaN:NaN)", "Chiến lực: NaN" | major | 11 | fixed 34f07b0f | `t2_55_skills2.png`; T2 #3 |
| 4 | Ninja → Kỹ năng (+1 cấp) | Bấm + trên kỹ năng Lv.10 → kỹ năng **tụt về Lv.1**, giá hiện 500 | major | 10 | fixed 34f07b0f | `t2_56_skillup.png`; T2 #4 |
| 5 | Shop Bí Kíp (mua) | Mua rương xong **vàng trên HUD đứng yên** (server đã trừ) | major | 10 | fixed 8ed55eb0 (push `PlayerAttr`) + 615f2272 (trao đúng config) | `t1c_player_attr.js`; `t2_61_buy5.png` |
| 6 | Shop Bí Kíp → Động lực | Mua Động lực 1x trừ **10.000 vàng** thay vì 200 kim cương | major | 10 | fixed 615f2272 | `t2_62_buy6.png`; T2 #6 |
| 7 | Túi → Tiêu hao | Tab rỗng, không dùng được sách EXP (popup lên cấp hiện 0 mọi sách) | major | 7 | fixed 34f07b0f (T2 verify; sách khởi đầu 5f0fc613) | `t2_67_consumable.png`, `t2_70_useexp.png` |
| 8 | Shop Bí Kíp (mở 10x) | 11 phần thưởng **cùng một món** "Biến Thân" (2 rương dùng chung pool) | minor | 10 | fixed 34f07b0f | `t2_63_buy10.png`; T2 #8 |
| 9 | Bản đồ cốt truyện | Ải chưa mở trông **giống ải đã mở** (chỉ khác toast khi bấm) | minor | 9 | cần click (T2 "cannot confirm": ải kế tiếp phân biệt nhờ mũi tên xanh) | `t2_79_map2.png` |
| 10 | Chọn server | Chữ "Local Test Server" đè "Đổi server" | minor | 9 | fixed 34f07b0f | `t2_01_afterserver.png`; T2 #10 |
| 11 | HUD (số dài) | Vàng/kim cương hiện "999,999,99" (cắt số cuối) | minor | 9 | chấp nhận (game thật cũng cắt — T2 xác nhận) | `t2_58_cur.png` |
| 12 | Làng → icon RAID BOSS | Icon là vòng nâu trơn, **thiếu ảnh** | minor | 6 | fixed 34f07b0f (canvas vẽ chân dung); còn nền đen → #24 | `t2_71.png`; T2 #12 |
| 13 | Ninja → chi tiết | Chữ tiếng Anh "equip" trên nút mũi tên trái | minor | 9 | chấp nhận (là art của `tool_page.png`, giống iOS) | `t2_51_hero.png` |
| 14 | Ninja → Kỹ năng (header) | "NaN:NaN" đè lên "Được 1 điểm kỹ năng" | minor | 9 | fixed 34f07b0f (phần cắt trong ngoặc → #20) | `t2_55_skills2.png` |
| 15 | Ninja → Tăng cấp (nút) | "Tăng Cấp Nhanh" **tràn khỏi nút** | minor | 9 | trùng #20 | `t2_74_levelup.png` |
| 16 | Đội hình ải (guide) | 3 ninja **được điền sẵn**; bấm đúng thẻ thì bỏ chọn, guide không tiến, nút xuất chiến không ăn | blocker→major | 3 | fixed 796dbc15 (player id theo tài khoản — localStorage đội hình dùng chung) | `playtest/T3q2_16_lineup_empty.png`; T3q2 mục #16 |
| 17 | Điểm danh | Tài khoản mới hiện "đã điểm danh **31 lần**", mọi ô đã nhận, bấm nhận vẫn được ×300 | major | 10 | fixed 909f52c5 (theo SỐ LẦN) + a734e454 (dòng `count+1`, VIP ×2) | `ws_verify.txt [17]` days 0→1, KC 10.000→10.100 (dòng 1 = 100, VIP8 < mức nhân đôi); `t4b_signin.js` |
| 18 | Ải (khung thông tin) | Đánh ải xong **lượt vẫn 50/50** (bộ đếm lượt/ngày không giảm) | major | 10 | fixed 41b5537a | `tests/t11_fight_rules.js` [#18] todayCount 0→1, thua cũng tính, reset 05:00; `t10_verify.js [18]` |
| 19 | Bản đồ (badge sao) | Badge chỉ có icon sao **không có số**; thanh tiến độ tới mốc 24/48/72 sao không nhích | minor | 9 | cần click | `t2_79_map2.png`; WS: `ChapterInfo` trả đúng `star` (50011 star 3) |
| 20 | Nhiều màn (nhãn chữ) | "Tăng Cấp Nhanh" tràn nút; "Điểm kỹ năng: 53 (Số điểm đã dạy…" bị cắt; tên quà/skill bẻ giữa từ | minor | 9 | open (T2 xác nhận còn; cần click để chụp lại) | `t2_74_levelup.png`, `t2_55_skills2.png`, `t2_63_buy10.png` |
| 21 | Ninja (danh sách) | ~~Thiếu Sasuke/Sakura/Danzo~~ — KHÔNG phải bug: người dùng (đã chơi game thật) xác nhận 31/10 đầu game chỉ có Rock Lee (INIT_HEROS 10070) + Tenten/Naruto từ 2 rương hướng dẫn; ảnh real_ninja_list.png là tài khoản đã qua giai đoạn đầu | major | 10 | chấp nhận hành vi game gốc (bỏ sửa 5f0fc613: starter.json về Rock Lee) | `t4a_new_account.js`, `t10_verify.js [21]` ids=10070 |
| 22 | Túi (khởi đầu) | Thiếu 2 sách EXP, thiếu 13 ô nhẫn thuật ×30 | major | 10 | fixed 5f0fc613 + (này) — ô tím là nhẫn 20001 Biến Thân ×30 (ảnh túi người dùng gửi 1/11, so với equip_20001.jpg) | `t10_verify.js [22]`; `work/server/data/starter.json` (13 nhẫn, 0 ô chưa xác định); `tools/spec/starter_build.py` CONFIRMED |
| 23 | Ải (hết đợt) | Trận đứng im ~60 s, chỉ sang đợt 2 khi bấm vào màn; mũi tên vàng không chữ | minor | 2 | chấp nhận (hành vi gốc: auto tắt thì phải bấm; phần "mũi tên không chữ" → #20) | T3q2 mục #23 (`FightScene.js:965-1002`) |
| 24 | Làng → icon RAID BOSS | Ảnh vuông nền đen lọt trong khung tròn | minor | 9 | cần click | `t2_71.png` |
| 25 | Đổi tên / đặt tên | `CreateRole` trả "thành công" mà **không đổi tên, không trừ 100 KC**; tên mặc định "Nhẫn Giả" | major | 10 | fixed 7cebe2bf | `ws_verify.txt [100]` tên đổi thật, lần 1 miễn phí, lần 2 −100 KC; `t4a_rename.js` |
| 26 | Thư tân thủ (MessageInfo) | Tài khoản mới có **đúng 1 thư tân thủ** (loại 3, không quà) ghi vào bảng `mail` lúc Login — không gửi trùng khi đăng nhập lại (unique index `mail_kind_uniq`); thư có quà phải theo numbering BOXDROPTYPE | major | 10 | fixed cda21ca4 | `reports/T11C/t11c_mail.txt` (12 PASS); spec `account.md` mục 4, `thu.md` |
| 27 | Ninja → Tăng cấp (trần) | Tới trần vẫn cho dùng sách, **mất sách mà không đổi gì** (exp kẹp `upg_exp-1`) | major | 10 | fixed e748db31 | `t4a_hero_exp.js` (1855 tổ hợp) |
| 28 | Ninja → Tăng cấp (tài khoản mới) | Tài khoản mới **0 sách EXP** ⇒ không lên cấp ninja được | major | 7 | fixed 5f0fc613 | `ws_verify.txt [22]`; `t4a_journey.js` |
| 29 | Ninja → Tiến giai / mặc nhẫn | `LearnEquip` nhận **nhẫn bất kỳ vào ô bất kỳ**; `UpgradeQuality` chỉ đòi 6 ô có đồ, bỏ qua hồn/vĩ thú/vật phẩm | major | 10 | fixed 3035e02f | `tests/t11_fight_rules.js` [#29] ô theo `hero_quality`, cấp nhẫn, ô đã có đồ; `t10_verify.js [29]` |
| 30 | Bí Kíp → rương | Luôn trừ tiền, **không có 5 lượt miễn phí/ngày** (600 s); thiếu rương Chiến Thuật (boxType 3) | minor | 10 | open | `ws_verify.txt [30]` DailyGet `BRONZE_BOX_TODAY_BUT_COUNT`=0, `BuyBox[3,1]`="Rương này không tồn tại"; `z_box.js:12-21` |
| 31 | Quà nạp đầu / quà VIP | Trao cả rương `box_drop[50041/50051/50061/50071/50091]`, mỗi quà 1 lần, VIP theo thứ tự 5→9→11→13 và `vip_lv >= N`; `DailyGet FIRST_RECHARGE/VIP_GIFTBAG_*` trả cờ thật | major | 12 | fixed 14374fc4 bc3f9304 | `reports/T11C/t11c_gifts.txt` (12 PASS); spec `vip_recharge.md` |
| 32 | Shop nạp (ShopStone) | Tab gói nạp trống + TypeError (`goodsId.split`) | major | 11 | fixed b41fe0b9 | `t4a_open_screens.js`; `shape_audit` |
| 33 | Ninja → Bát Môn | `UpgradeBaMen` luôn lỗi "chưa có dữ liệu Bát Môn"; nút khoá mãi | minor | 12 | open | `ws_verify.txt [33]` error 42000; spec `ba_men.md` |
| 34 | Học viện → Bí kíp / khảm ngọc | `GetSecrets` luôn `[]`, `WearSecret/UpgradeSecret/UnWearSecret` luôn lỗi; `UpgradeGem` chạy trên kho nhẫn | minor | 12 | open | `ws_verify.txt [34]`; spec `secret.md` |
| 35 | Vĩ thú | Naruto 10020 **seed sẵn 9 Vĩ thú**; `UnlockBreast` mở **miễn phí** cho mọi ninja (không cần hồn) | minor | 10 | fixed 44a67426 — tài khoản mới 0 Vĩ thú, UnlockBreast cần 20/40/…/180 hồn | `reports/T4c/pt05_vi_thu_naruto_chua_mo.png`; `tests/t1c3_beast.js` |
| 36 | Túi → dùng rương/mảnh | Rương bị trừ nhưng `items: []` (**mất đồ**); ghép mảnh chỉ trừ 1 mảnh, không trừ vàng | major | 7 | fixed 6aa19269 | `t4a_bag_use.js` |
| 37 | Túi → Bán nhiều món | `SellManyItems` bán **1 cái mỗi id** thay vì cả stack × giá | major | 10 | fixed 6aa19269 | `t4a_bag_use.js` |
| 38 | Shop Lục Đạo / giảm giá | `goLiudao` mở sai shop_type; `ShopInfo.discount_info` luôn `""` (config có 15 dòng 0.9) | minor | 10 | open | `ws_verify.txt [38]` `discount_info:""`; client `MainScene.js:2532` |
| 39 | Mua vàng/thể lực (goods2) | Bộ đếm lượt **không reset ngày**; mua vàng **không bạo kích** (`Goods2Crit` không bao giờ gửi) | minor | 10 | fixed 020c15b3 fc220f58 — reset ngày + bạo kích mua vàng (xem #124) | `reports/T12q/21_crit_tier2_anim.png`; `reports/T12q/t10_39.out` (`[39] PASS`); `tests/t12q_gold_crit.js` |
| 40 | Hồi thể lực (SpInfo) | `spTime` luôn = NOW() ⇒ đồng hồ hồi reset liên tục, thể lực không tăng | major (nghi) | 10 | fixed 18f6e0c5 | `t4a_stamina.js` |
| 41 | Ninja trùng → hồn (Hero2Soul) | Số hồn nhận: `HERO2SOUL`=10 hay `round(sum_soul×0,6)`=6 — hai nguồn lệch | minor | 10 | chấp nhận (không xác định được số đúng — cần server thật) | spec `hero_growth.md`; `BoxShowHero.js:121` |
| 42 | Hoạt động (4 thẻ) | `kind` 1..4 ∉ 54 kind `ACTIVITI_TITLE` ⇒ 4 thẻ chính **rỗng**, 5 sự kiện dồn thẻ "Khác" | major | 10 | fixed 86fbd8cf | `t4a_activities.js` |
| 43 | Hoạt động (`process`) | `process` gán sẵn `{9001:7,9002:7,9011:15,9021:150000}` ⇒ tài khoản mới nhận ngay thưởng | major | 10 | fixed 86fbd8cf | `t4a_activities.js` |
| 44 | Hoạt động (tiến độ) | Không handler nào tăng `process` theo hành động (đấu trường/quay/cướp mỏ/học viện) | minor | 4 | fixed 86fbd8cf | `t4a_activities.js` |
| 45 | Hoạt động → fanpage | Thiếu `facebook_group_url`/`facebook_page_url` ⇒ nút fanpage không mở gì | minor | 11 | fixed 86fbd8cf | `t4a_activities.js`; `rpc_handlers.js:31` |
| 46 | Đấu trường | `ArenaInfo.rank` nay là **object PkVo** của chính người chơi + thời gian chờ 600 s (`lastFightTime`, mã 20005, xoá bằng 50 KC) | major | 11 | fixed bc3f9304 | `reports/T11C/t11c_arena.txt` (21 PASS); `zz_arena.js`; `live_state.js` cdLeft |
| 47 | Đấu trường (khiêu chiến) | Thắng/thua theo chiến lực hai đội và theo kết quả client báo (`ArenaFightReport` là chuẩn); đổi hạng (cả người thật qua `persist.editOther`), ghi `ArenaFightHistory`; vàng/điểm mỗi trận để rỗng vì config không có (dau_truong.md §9) | major | 10 | fixed bc3f9304 | `reports/T11C/t11c_arena.txt` (21 PASS); `zz_arena.js` |
| 48 | Đấu trường → thư thưởng hạng | Không có 3 loại thư (2/6/7); `ReadMessage` bỏ qua `box_id` | major | 4 | fixed 6e31be4a — đủ thư loại 2/6/7, ReadMessage trao rương qua giveRewards | `tests/t11e_arena_mail.js` |
| 49 | Đấu trường → mua lượt / xoá CD | Mua lượt đọc lệch dòng `goods2` (đòi VIP 2 ở lần đầu); `ClearArenaFightCD` luôn lỗi | minor | 10 | fixed bc3f9304 — CD 600 s có thật (#46); mua lượt đếm theo dòng `goods2` của bộ đếm, `ClearArenaFightCD` trừ 50 KC và đưa `lastFightTime` về 0 (chỉ báo lỗi khi KHÔNG chờ) | `tests/t11c_arena.js`; `t10_verify.js [49]` |
| 50 | Lôi Đài bóng tối (HUD) | Thiếu `hour_point`/`total_point` ⇒ "undefined/h" và số tổng rỗng | minor | 11 | open | `ws_verify.txt [50]` keys=rank,fightCount; `ShadowView.js:265` |
| 51 | Lôi Đài → nhận điểm mùa | `ReceiceDarkArenaRecordPoint` báo "chưa hỗ trợ" ⇒ nút Nhận không chạy | minor | 12 | open | `ws_verify.txt [51]` error 42000; `zzz_unmodeled.js:25` |
| 52 | Liên server (Lv70) | 5 lệnh fight trả err_code ⇒ toast **tiếng Anh** "needs a real battle replay" | minor | 5 | chấp nhận (cần server thật — TASKS_NEXT mục 2; lỗi nay là tiếng Việt mã 42000) | `ws_verify.txt [52]` CrossServerStatus all false + `CrossArenaFight` msg tiếng Việt |
| 53 | Học viện (biển ngoài làng) | Ổ khoá "LV52" **nằm mãi** dù đủ cấp (nhánh gỡ khoá bị comment) | minor | 8 | cần click | `MainScene.js:328-332`; T3q9 |
| 54 | Học viện → khoá huấn luyện | 5 khoá cố định `expire_time = NOW+7200`, đồng hồ **không chạy**, không hết hạn | major | 10 | fixed 0217890e | `t11_school.js`; `reports/T11/ws_verify.txt [54]`; `zz_modes.js:47-108` |
| 55 | Học viện → học xong khoá | Bốc sai box (fallback 10011) + chọn khoá kế bỏ `adv_weight` | major | 10 | fixed 4eec63f5 | `t11_school.js`; `reports/T11/ws_verify.txt [55]`; `zz_modes.js:65-77` |
| 56 | Học viện → "Tăng cấp ngay" | `quick_complete_stone`=0 mà vẫn hoàn thành **miễn phí**, trao 2 món | minor | 10 | fixed 48ed5f86 | `t11_school.js`; `reports/T11/ws_verify.txt [56]`; `zz_modes.js:110-124` |
| 57 | Cứ Điểm (kho báu) | Chiếm mỏ **0 phí**, khai thác **300 s** (spec 4 giờ), không kiểm 3 mỏ/8 lượt/ninja bận | major | 10 | fixed 467607ae | `t11_mineral.js`; `reports/T11/ws_verify.txt [57]`; `mineral_state.js`, `zz_modes.js:410-452` |
| 58 | Cứ Điểm (thu hoạch) | Trả **50.000 vàng + 2 món box 30011 cố định** cho mọi loại/cấp mỏ | major | 10 | fixed a133afaf | `t11_mineral.js`; `reports/T11/ws_verify.txt [58]`; `zz_modes.js:454-470` |
| 59 | Cứ Điểm → tìm cứ điểm | Không trừ vàng (`FIND_GOLD`), luôn trả **cùng một NPC** `player_id 900101` | minor | 10 | fixed 13db26fa | `t11_plunder.js`; `reports/T11/ws_verify.txt [59]`; `zz_modes.js:472-484` |
| 60 | Cứ Điểm → cướp mỏ | 20.000 vàng + 1 món cố định, `tg_num`=0, **không trừ lượt**, không lấy gì của người bị cướp | major | 10 | fixed 03fe5f72 | `t11_plunder.js`; `reports/T11/ws_verify.txt [60]`; `zz_modes.js:486-522` |
| 61 | Cứ Điểm (bộ đếm) | Thiếu `DUG_COUNT`/`PLUNDER_COUNT` ⇒ luôn 0/8, lượt cướp luôn đầy, không reset ngày | major | 4 | fixed 467607ae + 03fe5f72 | `t11_mineral.js`, `t11_plunder.js`; `reports/T11/ws_verify.txt [61]`; `zz_events.js:130-142` |
| 62 | Cứ Điểm → mua lượt cướp | `goods2` 10001 (type 12) bị chặn "chưa hỗ trợ mua mục này" | minor | 12 | open | `ws_verify.txt [62]` error 42000; `zzz_shop.js:55` |
| 63 | Săn Bắt (rơi đồ) | Mọi trận Săn Bắt rơi **0 món** (box tính `chapterId-40000` = 15041) | major | 7 | fixed bb56ed35 | `t4a_chapter_box.js`; 55041 → box 40041, 8–15 món |
| 64 | Săn Bắt / Thí Luyện (lượt) | Lượt vô hạn, thời gian hồi không chạy (thiếu `CHAPTER_DIFFICULT_5503/5504`) | major | 4 | fixed 947fe36d | `t11_special.js`; `reports/T11/ws_verify.txt [64]`; `special_fight.js` |
| 65 | Thí Luyện (rơi đồ) | Rơi 0 món (box 55001 → 15001 không tồn tại) | major | 7 | fixed bb56ed35 | `t4a_chapter_box.js` |
| 66 | Chinh Phục (rơi đồ) | Rơi 0 món (box 55051 → 15051) | major | 7 | fixed bb56ed35 | `t4a_chapter_box.js` |
| 67 | Ải đặc biệt → Càn quét | Không kiểm 3 sao / vé 40010 / KC / lượt; `allItems` rỗng vì lỗi box | major | 10 | fixed af8fb0e9 | `tests/t11_fight_rules.js` [#67] 10 vé 40010 (hoặc 100 KC khi VIP≥5), 3 sao, lượt; `t10_verify.js [67]` |
| 68 | Ải đặc biệt (ô càn quét) | `chapters["4"/"5"/"8"] = []` ⇒ `star` undefined, nút càn quét ẩn | minor | 11 | open | `ws_verify.txt [68]` chapters 4:0 5:0 8:0; `z_seed_chapters.js:14-16` |
| 69 | Tranh Bá (mở ải) | Thiếu `npc/npc_lv/npc_name/npc_quality` ⇒ `obj["npc"].split` **TypeError**, chế độ không chơi được | major | 1 | fixed b41fe0b9 | `t4a_open_screens.js`; `shape_audit` |
| 70 | Tranh Bá (rương đợt) | Tự tính `60000+difficult*10+1` ⇒ sai nội dung, rút 3 món thay vì 1, không rơi điểm Tranh Bá | major | 7 | fixed bb56ed35 | `t4a_chapter_box.js` |
| 71 | Tranh Bá (bắt đầu lại / độ khó) | Bắt đầu lại **vô hạn**, chọn được cả độ khó cao nhất (`GetNinjaPassData {}`) | major | 10 | fixed e51d1687 | `t11_ninja.js`; `reports/T11/ws_verify.txt [71]`; `zz_modes.js:275-296` |
| 72 | Tranh Bá (nút Càn quét) | `hasPass3` luôn 0; `SweepNinja` **không có handler** | minor | 8 | fixed e51d1687 | `t11_ninja.js`; `reports/T11/ws_verify.txt [72]`; `zz_modes.js:190-345` |
| 73 | Tranh Bá → tab Lính | `GetGroupHires` luôn `{hires: []}` ⇒ tab trống, không thuê được | minor | 12 | open | `ws_verify.txt [73]`; `g2.js:47` |
| 74 | Tranh Bá → shop (thiếu điểm) | Báo "Không đủ kim cương" cho mọi `price_type` | minor | 5 | fixed 8bce32c0 (T3q5) | `ws_verify.txt [74]` "Không đủ điểm Tranh Bá" mã 12005 |
| 75 | Nhiệm vụ → Làm mới | Đổi sang chuỗi khác thật, trả state TaskInfo, `gold_refresh_count` đọc bộ đếm ngày thật (20 lượt vàng/ngày, 30 KC cần VIP 5) | major | 10 | fixed bf9d4bf1 | `reports/T11C/t11c_tasks.txt` (14 PASS); `zzz_tasks.js` RefreshTask; `day_counters.js` |
| 76 | Nhiệm vụ → nhận/càn quét | Rơi ĐỦ mọi dòng `box_drop[task.box_id]`, trừ 50 KC + `cost_sp`, cần VIP 7, chặn quét lại khi chuỗi đã xong | major | 10 | fixed bf9d4bf1 | `reports/T11C/t11c_tasks.txt` (14 PASS); `zzz_tasks.js` TaskSweep/complete |
| 77 | Nhiệm vụ → vào trận | `BeforeTaskFight` = signOnly: **không kiểm `cost_sp`, `limit_heros`, chuỗi nhiệm vụ** | minor | 10 | fixed 32e17495 | `tests/t11_fight_rules.js` [#77] limit_heros 15011 + cost_sp 8; `t10_verify.js [77]` |
| 78 | Nhiệm vụ Thức Tỉnh | `UpgradeQuality` bỏ qua `need_soul`/`need_fruit`/`need_item` (bậc ≥10) + nhiệm vụ S | major | 10 | fixed 9306ac1d | `tests/t11_fight_rules.js` [#78] 22 phép kiểm bậc 10-14 (hồn/vĩ thú/nhẫn, trừ đúng lượng); `t10_verify.js [78]` |
| 79 | Nhiệm vụ Thức Tỉnh (tab) | Ninja không có chuỗi S ⇒ màn trống, không nói vì sao | minor | 11 | chấp nhận (không tái hiện: cả 193 ninja trong config đều có `awake_task_ids`; `GetHeroAwakeTasks` trả map 0/1 đúng dạng) | `ws_verify.txt [79]` |
| 80 | Bang hội (mở màn) | `{group:{}}` là truthy ⇒ vào nhầm màn "đã có bang": tên bang undefined, `GroupMembers[undefined]` | blocker | 11 | fixed b41fe0b9 (`null` + lỗi tiếng Việt) | `t4a_open_screens.js`; `shape_audit` |
| 81 | Bang hội → Gia nhập/Tìm bang | `{groups: [], logs: []}` ⇒ tab trống, tìm ID nào cũng "không tồn tại" | major | 12 | fixed 3c9d98c7 | `tests/t11d_guild.js` (A tạo bang → B thấy trong BestMatchGroups/SearchGroup, `logs[].group_id` cho nút Hủy mời, GroupRank có bang thật); `reports/T11/t11d_guild.txt` |
| 82 | Bang hội → tạo/xin/rời/phân quyền | Cả 7 lệnh báo "chưa có trong bản test local" | major | 12 | fixed c2e51a0f | `tests/t11d_guild.js` (Lv.1 bị chặn 18003; tạo bang −1000 KC; B xin vào; A duyệt → role 4; B rời; đá thành viên; join_type 2 vào ngay; bang sống qua restart); `reports/T11/t11d_guild.txt` |
| 83 | Bang hội → Lễ bái | `Worship`/`ReceiveWorship`/`GetWorShipGold` báo "chưa có" | major | 12 | fixed 0aa5c7e7 | `tests/t11d_guild.js` (Worship kiểu 2: −3000 vàng, +30 thể lực; B chờ nhận 3000, ReceiveWorship +3000; DailyGet WORSHIP_COUNT 1, lần 2 bị từ chối); `reports/T11/t11d_guild.txt` |
| 84 | Bang hội → thiết lập/duyệt đơn/nhật ký | `GroupSetting` trả `{}` (báo thành công mà **không lưu**), nhật ký luôn rỗng | major | 12 | fixed 3e34fbac | `tests/t11d_guild.js` (thành viên thường bị từ chối; Chủ Bang lưu icon/join_type/min_lv + tuyên ngôn; GroupEventLogs 6 dòng với msg_type 1..10); `reports/T11/t11d_guild.txt` |
| 85 | Bang hội → HUD tài nguyên | `GetGroupResource.resource` là **object** ⇒ HUD hiện "[object Object]"; không handler nào cộng `group_point` | major | 11 | fixed 29f00935 | `tests/t11d_guild.js` (resource là số + tăng đúng bằng thể lực tiêu; GuildDonate −100 KC/+500 exp/+500 quỹ/+50 cống hiến; GuildSkillUpgrade −500 quỹ); `reports/T11/t11d_guild.txt` |
| 86 | Bang hội → Guild chiến | `GroupFightStatus.status = 0` (ngoài 1..5) ⇒ luôn "Đã bỏ mất thời gian tham chiến" | minor | 10 | fixed 95d5166e | `tests/t11d_guild.js` (status ∈ 1..5 + change_time; GroupStatus 0; Registration từ chối đúng luật giờ/10 thành viên/5000 tài nguyên); `reports/T11/t11d_guild.txt` |
| 87 | Bang hội → đội hình thủ | `SetGroupFightLineup*` lưu thật đội hình của nhân vật; `GetGroupLinuUp`/`GetHeroLineup`/`CsGetHeroLineup` trả đúng dữ liệu đã lưu (không bịa ninja) | minor | 12 | fixed 3692be2f | `reports/T11C/t11c_minors.txt`; `z_seed_guild.js` |
| 88 | Boss liên server | `CrossBossInfo` trả `{}` ⇒ `CrossBossMainView.js:290` **TypeError** | minor | 1 | open (chưa lộ vì cửa vào liên server đã đóng) | `ws_verify.txt [88]` `{}`; `g1.js:58` |
| 89 | Boss / RAID bang | Không đọc `cs_world_boss_rank_box`; RAID không bao giờ sang `replay` | minor | 12 | open (phần RAID replay: chấp nhận theo TASKS_NEXT mục 2) | `ws_verify.txt [89]` CrossBossRank=[], RaidStart="chưa vào phòng Raid"; `z_seed_raid.js:77-82` |
| 90 | Cốt truyện / ải (điều kiện) | `BeforeFight` chỉ kiểm thể lực; `Sweep` không kiểm 3 sao/vé/VIP/lượt (bỏ qua cả `chapter.cd_time` — ải Săn Bắt 55041 có CD 600 s) | major | 10 | fixed af8fb0e9 | `tests/t11_fight_rules.js` [#90] lv_limit/open_weekday/per_day_count/cd_time/3 sao/vé-KC; `t10_verify.js [90]` |
| 91 | Cốt truyện → mua lượt / rương sao | `ResetChapter` báo "chưa có"; rương sao 24/48/72 phụ thuộc thành tựu | major | 12 | fixed 41b5537a (ResetChapter theo goods2 9201; rương sao đã sửa ở 4d3e0293) | `tests/t11_fight_rules.js` [#91] giá dòng 1/3/21 + VIP + trả lượt; `t10_verify.js [91]` |
| 92 | Tháp Thất Lạc / Tháp vô hạn | Mở rương không trừ `TOWER_BOX_*_STONE`, chỉ 1 món (bỏ qua `tower.weight_1..4`/`end_start`); `NoEndSkipLayer` báo "chưa có"; `NoEndTowerRank` rỗng; `refreshTime` 3600 s | major | 10 | fixed b05a18ee — mở rương trừ TOWER_BOX_*_STONE, rơi đủ box_drop, không mở lặp | `tests/t11e_tower.js` |
| 93 | Điểm danh (trao thưởng) | Trao theo **ngày dương lịch**, không theo số lần, không nhân đôi VIP | major | 10 | fixed a734e454 | `t3q4_side_effects.txt`; `zz_events.js:140-151` |
| 94 | Nhiệm vụ ngày (tiến độ) | `PLAYER_DIALY_TASK_*` gán `max(1,amount)` cho mọi nhiệm vụ ⇒ nhận thưởng ngay | major | 4 | fixed a734e454 | `t3q4_side_effects.txt`, `side_effect_audit.txt` |
| 95 | Nhiệm vụ ngày (thưởng) | `TASK_AWARD` thiếu type 3/10 (mất 200 exp đội + 100 exp VIP); khung thể lực 12h không bao giờ đặt | major | 4 | fixed a734e454 | `ws_verify.txt [95]` sp 46→106, cờ `PLAYER_COMPLETE_DAILT_TASK_12_21`; 15 dòng daily_task có award_type 3/10 |
| 96 | Thành tựu | `ReceiveAchievement` báo "chưa có"; `ServerInfo` không nhớ `PLAYER_ACHIEVEMENT_*` | major | 12 | fixed 4d3e0293 | `ws_verify.txt [96]` KC +20, `PLAYER_ACHIEVEMENT_10001=1` |
| 97 | Battle pass | Chỉ cộng gold/sp, bỏ `kind` khác; `season.end` **trượt mỗi lần gọi**; state dùng chung | minor | 4 | open — state nay theo nhân vật + đủ 4 kind (grantActive); **`season.end` vẫn trượt** | `ws_verify.txt [97]` end 1796053048→1796053049; `z_seed_battlepass.js:23` |
| 98 | Đấu trường giới hạn | 8 lệnh `LimitedArena*` **không có handler**; `LimitedArenaInfo` trả `{}` không kèm lỗi (giả thành công) | minor | 12 | open | `ws_verify.txt [98]`; không có trong `rpc_handlers.loadHandlers()` |
| 99 | Đấu trường (xem lại trận) | `ArenaFightReport` **không có handler** ⇒ `ReplayScene` chờ 15 s rồi toast "Kết nối server thất bại!" | minor | 12 | fixed bc3f9304 — có handler `ArenaFightReport` (kết quả client báo là chuẩn; trận hết hiệu lực → mã 18006) | `tests/t11c_arena.js`; `t10_verify.js [99]` |
| 100 | Đổi tên nhân vật (TJ) | Trùng #25: lệnh trả "thành công" mà không đổi tên/không trừ KC | major | 10 | trùng #25 (fixed 7cebe2bf) | `ws_verify.txt [100]` |
| 101 | Tutorial (bước 13–18) | Tutorial **dừng ở "Nhấp trang bị"** (bước 8); không dạy Thành tựu/Kỹ năng | minor | 2 | cần click (nguyên nhân — thành tựu chưa model — đã sửa 4d3e0293) | `reports/TJ/tj1_73_equip.png`; `journey.js` 35/35 |
| 102 | Intro (nút "Bỏ qua") | Bấm "Bỏ qua" nhảy **qua cả trận tutorial**, mất phần dạy chiến đấu | minor (nghi) | 8 | cần click | `reports/TJ/tj2_03_intro.png`, `tj2_04_after_skip.png` |
| 103 | Intro / Naruto & Cửu Vĩ | Người dùng: "đầu game Naruto cứ hiện Cửu Vĩ"; intro **chạy lại mỗi lần vào** | major | 9 | fixed 44a67426 — intro không lặp (guide theo nhân vật) + Naruto không còn Vĩ thú gán sẵn | `reports/T4c/pt03_doi_hinh_ai1_1_naruto_khong_nhan_Cuu.png`; BeastInfo tài khoản mới = {} trên 8899 |
| 104 | Toàn màn hình (mạng) | Hộp "Mạng bất thường…"; bấm "Thử lại" **không hồi phục** (phải reload) | minor | 2 | cần click (đường hồi phục đã sửa ở #107: a90f5d1e) | `reports/TJ/tj1_82_rename1.png` |
| 105 | Đội hình ải 1-1 (tutorial) | **Màn hình chết**: không chọn được ninja, nút bắt đầu không ăn, guide kẹt bước 5 | blocker | 2 | fixed 0774fc4e + bdf94e97 | `reports/T4b/t4b_32_lineup_fixed.png`; `t4b_guide_vars.js` |
| 106 | Ninja → Tăng cấp (ô sách EXP) | Bấm ô sách EXP **không phản hồi** (không gửi `UseItem`, không toast) | major | 8 | fixed 234c712e (+ cần click xác nhận — T4b chưa chơi lại) | `reports/T4b.md` mục "Chưa làm"; `UpgradeView.js` listener từng ô |
| 107 | HUD vàng/kim cương (nối lại) | Sau "Thử lại", HUD/model **đứng yên** trong khi DB+ledger đúng | major | 10 | fixed a90f5d1e (+ cần click) | `t4b_reconnect.js` 15/15; `index.js` `sendFullState` |
| 108 | Lên cấp đội (popup) | Không có popup "Lên cấp"/mở khoá tính năng khi về làng | major | 4 | fixed 579a910e (+ cần click) | `Player.pendingLevelUp`; `FightScene.onExit juggler.purge()` |
| 109 | Trận đánh (âm thanh) | Mỗi lần đơn vị chết: 5 request 404 + 2 EXCEPTION audio | minor | 6 | fixed e9bdf682 | `scan_audio_assets.js` (72/125 NPC thiếu file); bước regress `scan_audio_assets` |
| 110 | Đăng ký tài khoản | Nhãn **tiếng Trung "确认密码"** ở ô thứ 3 | minor | 9 | fixed fc4fb071 | `reports/T4b/t4b_40_signup_after.png`; `scan_chinese` |
| 111 | Điểm danh (tự nhận) | Mở màn là **tự nhận** thưởng, lịch ghi "đã điểm danh 31 lần" | major | 10 | trùng #17 (fixed 909f52c5) | `reports/TJ/tj4_06_signin.png`; `ws_verify.txt [17]` |
| 112 | Thành tựu (nhận thưởng) | Server kiểm `pre_id` + `target_type` (1/3/4/5/6/7/8) trước khi trao thưởng; chưa đạt ⇒ lỗi 24002 | minor | 10 | fixed 3692be2f | `reports/T11C/t11c_minors.txt`; `zzz_achievements.js` reached() |
| 113 | Đấu trường → Bảng XH | Bảng xếp hạng TRẮNG + toast "Có lỗi khi hiển thị dữ liệu" (top 1–3 bể): PkRankView lấy khoá mảng làm hạng ⇒ hạng 0 ⇒ thiếu ảnh `pvp_panel_0` | major | 11 | fixed cce08c00 | `reports/T12c/83_rankview.png` (trước), `reports/T12c/85_rank_fixed.png` (sau); `tests/t12c_arena.js` |
| 114 | Chat (giao diện) | Tab Thế giới mở ra không nạp lịch sử; nhãn tab Riêng bị ô nhập đè; Hô to ghi "VIP1 trở lên" trong khi cần VIP 12 | minor | 9 | fixed 8ba052a8 | `reports/T12c/101_chat_private.png` → `reports/T12c/103_private_final.png`; `tests/t12c_chat.js` |
| 115 | Đấu trường → danh sách đối thủ | Đối thủ **hiện trong danh sách** nhưng bấm đánh báo "Chưa tìm thấy đối thủ" (20003): hạng đang do một người thật giữ mà người đó chưa có thẻ đội thủ (chỉ được cấp hạng qua `MatchFighters`/`ArenaRank`, chưa từng gọi `ArenaInfo`, rồi offline) ⇒ danh sách vẽ NPC `900000+hạng` còn `ArenaFight` lại từ chối chính NPC đó | major | 13 | fixed eb41ce94 4ceda6d7 | `tests/t12e_arena_foe_fightable.js` (18 kiểm tra); đối chứng âm trên code cũ 7 FAIL: `reports/T12e/negctl_arena_old_code.txt` |
| 116 | Đấu trường → nút Đổi | Bấm "Đổi" KHÔNG đổi danh sách đối thủ (server trả cùng 5 hạng cố định theo hạng của mình) | major | 10 | fixed 3d01b80e | `reports/T12f/10_arena_before.png`; `tests/t12f_arena_ux.js` (mục 2 + đối chứng âm công thức cũ) |
| 117 | Đấu trường → vào trận | Bấm "Đánh" KHÔNG vào cảnh đánh, hiện thẳng bảng kết quả và gần như luôn "thất bại" (`skipReply` + isWin do server đoán) | major | 11 | fixed 3d01b80e | `reports/T12f/11_arena_after_reload.png`; `tests/t12f_arena_ux.js` |
| 118 | Quà (quà nạp đầu) | Tài khoản nào cũng nhận được quà nạp đầu **dù CHƯA nạp** (claimFirst chỉ kiểm "đã nhận", không kiểm "đã nạp") | major | 10 | fixed 42226593 | `reports/T12h/negctl_rule_removed.log` (đối chứng âm), `reports/T12h/t12h_first_recharge.log`; `tests/t12h_first_recharge.js` |
| 119 | Đấu trường → Lịch sử → XEM LẠI | Trận **bỏ qua/thoát NHANH giữa trận** sinh dòng "Bại" nhưng **không có biên bản replay**, bấm nút camera ⇒ toast "Có lỗi khi hiển thị dữ liệu, vui lòng thử lại" (listener `GetChatFightData` ném TypeError). Gốc 3 tầng: (a) nút thoát gọi `BattleManager.quit()` trước khi mô phỏng nốt ⇒ không có `bm.replaydata`, kết quả vẫn là false; (b) `runOutBattle` đặt `_runningout = 1` ⇒ đồng hồ trận quay về 16 ms, frame chạy nốt ghi đè frame đã ghi (phát lại ra trận khác) và dịch thời gian hiệu lực buff/kỹ năng; (c) `GetChatFightData` trả `history: ""` (chuỗi) nên `history.fight_data` = undefined ⇒ `getVideoBattleRecData(undefined).charAt` | major | 11 | fixed 50d46a39 2b46f8ff | `reports/T12i/before_after.log` (trước/sau + Postgres), `reports/T12i/s19_replay_after_fix.png` (xem lại được), `reports/T12i/s20_no_replay_msg.png` (câu tiếng Việt rõ khi không có biên bản), `reports/T12i/s26_share_open_world.png` (chia sẻ rồi mở từ chat); `tests/t12i_arena_replay.js` (27 PASS, fixture biên bản THẬT của engine + đối chứng âm); `reports/T12i/negative_controls.log` |
| 120 | Đấu trường → nút "Làm mới" (xoá thời gian chờ) | PkView còn đếm ngược ("4/5 · 04:35 Sau · Chiến lần nữa · 💎50 Làm mới") nhưng bấm "Làm mới" ⇒ "Yêu cầu không hợp lệ: bạn không có thời gian chờ nào để xoá": nhịp phút của server (`LIVE.sweepAll`) đọc **mốc BẮT ĐẦU** của CD như hạn (`mốc*1000 < now`) nên xoá mất chờ trong ≤60 s; cùng lỗi ở đường thoát (`clearFor` xoá thẳng `misc.chargesCd` khi rớt mạng) ⇒ còn **lách luật chờ 600 s** bằng cách mở lại màn/ngắt mạng | major | 13 | fixed 50108889 | `reports/T12j/click_27c_toast_BEFOREFIX.png` (trước: đúng toast người dùng), `reports/T12j/click_28b_clear_ok_AFTERFIX.png` (sau: "Làm mới thành công", 12 100→12 050 KC); `reports/T12j/t12j_negctl_old_code.txt` (đối chứng âm 12 FAIL trên code cũ); `tests/t12j_arena_clear_cd.js` |
| 121 | Shop (làm mới) | Bấm "Làm mới" ở một shop ra hàng của shop KHÁC (Shop Ninja → đồ Lục Đạo) và trừ tiền/lượt của shop đang xem: tab bị khoá cấp vẫn đổi `shop_type` (giữ `shop_id` cũ) | major | 13 | fixed 42795f2d | `reports/T12k/repro_3_sau-lam-moi-ra-do-LucDao.png` (trước), `reports/T12k/fix_3_sau-lam-moi-dung-shop.png` (sau); `tests/t12k_shop_refresh.js` |
| 122 | Admin → ô chọn vật phẩm | Ô chọn (Tài khoản "thêm vật phẩm", Hộp thư, Giftcode, Chu kỳ) chỉ trả 30 dòng ĐẦU của bảng `item` (588 dòng, toàn khung/danh hiệu) và tìm theo chuỗi CÓ DẤU ⇒ gõ "keo"/"bup be"/"chia" ra 0, không bao giờ chọn được Kẹo 10210 / Búp bê 10220 / Bí đỏ 10140 / Tem 10230 / Chìa 10410-10420-10430 | major | 10 | fixed 2773723d | `reports/T12l/after_02_tim-keo.png` (sau), `reports/T12l/before_02_tim-keo.png` (trước); `reports/T12l/t12l_admin_picker.txt` (40 PASS; đối chứng âm code cũ ở `reports/T12l/negctl_old_code.txt`); `reports/T12l/admin_t12l_catalog.txt` (30 PASS) |
| 123 | Bản đồ ải → rương mốc sao của chương | Bấm rương mốc sao (vd Chương 4 "Chung Kết Chunin", 72 ★) ⇒ toast "Chưa đáp ứng đủ điều kiện của thành tựu này" dù chương đã FULL sao — ải/chương NÀO cũng bị: server hiểu `target_quality` của dòng thành tựu `target_type 8` là ĐỘ KHÓ nên lấy `fightProgress[<số chương>]` rồi cộng sao của MỌI chương trong độ khó đó (chưa đánh độ khó trùng số chương ⇒ 0 sao), và ngược lại TRAO được rương của chương KHÁC; quà ô thứ ba đọc sai khoá `item3_count` (thật là `item_3_count`) | major | 5, 10 | fixed a13c7a6c | `reports/T12p/click_before_4_sau_nhan.png` (trước: đúng toast người dùng, KC 10 000), `reports/T12p/click_after_4_sau_nhan.png` (sau: KC 10 000 → 10 200, +750 exp đội), `reports/T12p/neg_control.txt` (đối chứng âm code cũ: 2 FAIL, có ca trao rương của chương khác), `reports/T12p/t12p_chapter_box.txt` (11 PASS); `tests/t12p_chapter_box.js` |
| 124 | Shop vàng ("bàn tay vàng") | Mua vàng bằng kim cương **KHÔNG BAO GIỜ bạo kích**: `BuyGoods2` cộng đúng `goods2.value` (hệ số 1) và `g3.js` chỉ có hàm giả `Goods2Crit: () => ({crit: 1})` ⇒ không bao giờ có push `Goods2Crit`, client không vẽ "Bạo kích … ×2". Nay mỗi lượt gieo theo `global_var.BUY_GOLD_CRIT=20` (20%), bạo kích ×2 (client `ShopGold.js` vẽ đúng "x2"), push tới TRƯỚC reply, vàng cộng qua `grantActive`/ledger đúng một lần | major | 10 | fixed fc220f58 | `reports/T12q/21_crit_tier2_anim.png` (bạo kích: "Bạo kích 20000 Vàng × 2", HUD 1.010.000→1.050.000), `reports/T12q/24_nocrit_tier4_anim.png` (không bạo kích: +40.000 đúng gốc), `reports/T12q/10_before_buy.png`; `reports/T12q/test_run2.out` (24 PASS), `reports/T12q/t10_39.out`, `reports/T12q/delta_audit.out`; `tests/t12q_gold_crit.js` |
| 125 | Battle Pass → tab PHẦN THƯỞNG | Cả 10 ô thưởng in chữ "undefined" và dòng TIỀN TỆ (vàng ×10000…×250000) KHÔNG có hình: server trả dòng thưởng bằng từ vựng riêng `{kind:"gold"/"sp", itemId:0}` — không thuộc bộ số hiệu nào của client — còn màn đọc `reward.name` (gói tin KHÔNG có trường tên/ảnh) và tra `Config.item[reward.itemId]` với `itemId = 0` ⇒ `cfg` undefined ⇒ `try/catch` nuốt mất phần ảnh. Cùng lớp: ô thưởng danh sách rơi (cuối trận / càn quét / nhiệm vụ / học viện) chỉ vẽ 5/13 loại `BOXDROPTYPE` ⇒ KC, thể lực, điểm, ninja, exp VIP, nhẫn cụ làm `dropImg` undefined ⇒ ném TypeError, cả danh sách thưởng trắng | major | 9 | fixed 42df8c02 (server 772c5d83) | `reports/T12s/28_pass_BEFORE_rebuilt.png` (trước: 10/10 ô "undefined", không hình), `reports/T12s/29_pass_AFTER_committed.png` (sau: "Vàng"/"Thể lực" + hình), `reports/T12s/27_pass_claim_all.png` (nhận tất cả: HUD vàng 1.000.000 → 1.010.000), `reports/T12s/run_final.out` (20 PASS), `reports/T12s/part1_server.txt` (7 PASS); `tests/t12s_reward_names.js` |
| 126 | Đấu trường (trong trận) → nút "Thoát chiến đấu" | ⏸ → "Thoát chiến đấu" lần 1 **KHÔNG thoát**: popup "Thăng cấp đội" hiện **đè lên panel tạm dừng** (phủ kín màn + nuốt cú bấm) ⇒ đóng popup thì vẫn đứng ở panel, phải bấm "Thoát chiến đấu" lần 2 mới ra màn kết thúc. Gốc: `baseModel/Player.js` chỉ hoãn popup lên cấp khi cờ `isFighting`, mà cờ đó chỉ được bật trong `FightScene.communicateToSvr` (đường PvE) — trận Đấu trường báo kết quả bằng `ArenaFightReport` nên cờ = false ⇒ popup dựng ngay giữa trận | minor | 2 | fixed 3c57aae3 | `reports/T12t/126_before_1_popup_thang_cap_de_panel.png` (trước: popup đè panel), `reports/T12t/126_before_2_bam_thoat_bi_nuot.png` (bấm Thoát bị nuốt), `reports/T12t/126_before_3_dong_popup_van_o_panel.png`, `reports/T12t/126_before_4_bam_lan_2_moi_thoat.png` (lần 2 mới ra "Thất bại"); `reports/T12t/126_after_1_popup_khong_de_fight.png` (sau: không còn popup trên trận), `reports/T12t/126_after_2_bam_1_lan_la_thoat_popup_o_lang.png` (sau: một lần bấm là thoát, popup hiện ở làng); `tests/t12t_ux_minor.js` |
| 127 | Vòng quay may mắn (màn "Số rút thưởng") | Mục **"Quy tắc:" TRỐNG** — chỉ có tiêu đề + khung: nội dung CHỈ lấy từ server (`LuckyInfo.basic.descble`, phần sau dấu `$`/`%`, `;` = xuống dòng) mà mock gửi một câu không có dấu phân cách, client vẫn vẽ khung rỗng. Cùng họ trong CÙNG màn: băng tiêu đề cũng trống vì `basic.name.split(";")[1]` không có vế sau (`name` mock không có `;`) | minor | 9 | fixed 3c57aae3 | `reports/T12t/127_before_quytac_trong.png` (trước: khung "Quy tắc" rỗng, băng tiêu đề trống), `reports/T12t/127_after_khong_con_khoi_rong.png` (sau: không còn khối rỗng, băng tiêu đề có chữ); `tests/t12t_ux_minor.js` |
| 128 | Admin → mọi thao tác đổi nhân vật (nạp gói, tiền, đồ, ninja, Battle Pass, thư) | Người chơi **đang chơi lâu hơn 5 phút** bị admin coi là **offline** (cột `characters.online_at` chỉ đặt lúc Login, admin đoán "online" theo cửa sổ 5 phút — `work/admin/lib/online.js`) ⇒ console GHI THẲNG `characters.data` + KHÔNG `NOTIFY`; lệnh kế tiếp của người chơi ghi lại **toàn bộ** `characters.data` (`work/server/db/persist.js`) ⇒ **MẤT** thay đổi của GM: nạp gói không vào bộ đếm nạp (#118) nên quà nạp đầu bị từ chối "Bạn cần nạp lần đầu…", thư GM không hiện tới khi Login lại, cộng vàng/thêm đồ/Battle Pass có thể mất. Đã sửa theo gốc: "online" = nhân vật **đang có socket** = `online_at` khác NULL (game đặt lúc Login trong transaction `FOR UPDATE` dòng characters, xoá khi socket cuối đóng + persist ghi xong, quét xoá online_at mồ côi lúc khởi động), mọi route admin dùng chung `decide()` của `work/admin/lib/online.js:33` — online ⇒ chỉ xếp hàng `admin_pending_changes` + NOTIFY (áp lúc Login nếu thật ra đã offline) | major | 4, 7, 10 | fixed 213fb0df | `reports/T12u/t12u_admin_online.txt` (56 PASS: phiên 37 phút vẫn xếp hàng, quà nạp đầu nhận NGAY, vàng/KC/thể lực không mất sau Login lại, offline áp lúc Login, game chết để lại online_at vẫn không mất); `reports/T12u/negctl_old_code.txt` (đối chứng âm: luật cũ = offline + đường ghi thẳng cũ bị lệnh sau ghi đè, quà nạp đầu bị từ chối); `reports/T12u/admin_console.txt` (214 PASS); `reports/T12u/t7a_online.txt` (22 PASS); `tests/t12u_admin_online.js` |
| 129 | Đăng nhập tự động (LogoScene) | Mật khẩu lưu trong máy đã cũ (admin vừa đặt lại) ⇒ tự đăng nhập thất bại mà câu báo không rõ phải gõ lại mật khẩu; `client/src/modules/login/LogoScene.js` `onAutoLogin` | minor | 5 | cần click | Tái hiện: đặt lại mật khẩu ở admin rồi mở app đã lưu mật khẩu cũ, xem câu báo. Chưa có phép kiểm tự động, sửa client sau khi có cập nhật nóng |
| 130 | Đăng nhập tài khoản (tên lưu kèm khoảng trắng/xuống dòng) | Bản ghi `accounts.username = "apk01test\n"` (độ dài 10, psql in `apk01test+`, tạo trước bước chuẩn hoá tên) **không đăng nhập được** dù mật khẩu ĐÚNG — kể cả sau khi admin đặt lại mật khẩu: `/auth` trả err_code 3 "Sai tên đăng nhập hoặc mật khẩu". Gốc: `normUsername` cắt khoảng trắng hai đầu còn `signin` khớp "tên đã cắt" HOẶC "nguyên văn" (`work/server/db/accounts.js:55`, `:61`, `:95`) nên tên sạch người chơi gõ không bao giờ khớp bản ghi dính `\n`. Nay migration `011_t14b_username_trim.sql` dọn khoảng trắng hai đầu bằng ĐÚNG tập `String.prototype.trim()` (25 code point); tên sạch đã thuộc tài khoản khác thì GIỮ NGUYÊN (không gộp/không xoá) + NOTICE liệt kê id; admin hiện tên còn ký tự lạ dạng đọc được (`clash01\r\n`) + cờ `username_odd`, tìm theo tên sạch vẫn ra bản ghi | major | 5 | fixed aad451f2 | `reports/T14b/t14b_username_trim.txt` (36 PASS: đối chứng âm TRƯỚC migration đăng nhập thất bại err_code 3, SAU migration đăng nhập bằng tên sạch được, admin đặt lại mật khẩu rồi đăng nhập bằng mật khẩu mới được, ca trùng tên giữ nguyên cả hai + NOTICE id, chạy migration 2 lần không đổi gì, cột citext THẬT (extension) như DB sản phẩm, quét theo loại mọi file ghi `accounts.username`); `tests/t14b_username_trim.js` |
| 131 | Cứ Điểm (màn 据点) → nhiệm vụ ngày / Hoạt động / thu hoạch | (1) **Chiếm cứ điểm** (nút "占领" → `DugTreasure`) KHÔNG cộng nhiệm vụ ngày `daily_task` #16 "Chiếm cứ điểm" (mục tiêu 2): server chỉ cộng type 16 khi **cướp mỏ THẮNG** (`AfterPlunderTreasure`, `win:true` trong `side_effects.TABLE`) nên chiếm 2 cứ điểm xong màn nhiệm vụ vẫn 0/2, bấm dòng "Nhận" ⇒ "Nhiệm vụ này chưa hoàn thành nên chưa nhận được thưởng" (`DailyTaskAward` mã 23001); (2) **cướp cứ điểm THUA** không cộng Hoạt động types 20 "Cướp mỏ 1 lần" (`ActiveView.TYPE_PLUNDER_COUNT` = 掠夺次数 = SỐ LẦN cướp; lượt cướp mất cả khi thua — `LANSTR.MineralExplain_4`) ⇒ hoạt động đứng im dù đã cướp; (3) **mỏ đang khai thác bị XOÁ khi đóng game/đăng nhập lại**: `live_state.FLAGS.treasure_mine.clear` được `clearFor()` gọi ở MỌI đường thoát ⇒ đào 4 giờ xong vào lại thì mất mỏ, không thu hoạch được (bảng cờ `reports/T3q35.md` đã ghi đúng luật "giữ (là tiến độ)") | major | 4, 10 | fixed 4751f52e | `reports/T14c/01_nhiem_vu_truoc_khi_bam_nhan.png` (màn nhiệm vụ: dòng "Chiếm cứ điểm" đạt 2/2, cả dòng là nút nhận), `reports/T14c/02_sau_khi_bam_nhan.png` (bấm thật: KC HUD 10 000 → 10 500), `reports/T14c/03_man_nhiem_vu_sau_khi_nhan.png` (dòng biến khỏi màn, bấm lại không nhận thêm); `reports/T14c/click_check.out` (10 PASS), `reports/T14c/t14c_mine_tasks.txt` (53 PASS: tự liệt kê dòng config từ client, chiếm/thu hoạch/cướp thắng-thua, offline rồi Login lại, mốc 05:00, đối chứng âm code cũ), `reports/T14c/side_effect_audit.txt`, `reports/T14c/state_audit.txt`; `tests/t14c_mine_tasks.js` |
| 132 | Nhiệm vụ nhận thẻ càn quét: VIP 8 không nhận đủ 90 thẻ | Người chơi báo 2/11. Nhiệm vụ VIP (type 13) chỉ trao `award_amount` trần, client hiện `amount+(vip-1)*10`. Nay trao đúng, VIP 8 = 90 thẻ | major | 4 | fixed 22a35c7d | `tests/t15a_task_mail.js`; `reports/T15a.md` |
| 133 | Thư thưởng hạng Đấu trường không có kim cương | Người chơi báo 2/11. Thư mốc hạng box_id 0. Luật chủ game 2/11: mỗi bậc hạng cao nhất mới 1 KC, lần đầu top 2000/1000/100 mỗi mốc 1000 KC, theo từng nhân vật/server, không bù tài khoản cũ | major | 4 | fixed fb59bd57 | `tests/t15a_task_mail.js`; `tests/t11e_arena_mail.js`; `reports/T15a.md` |
| 134 | Giải ấn Vĩ thú không trừ hồn | Người chơi báo 2/11. `UnlockBreast` chỉ kiểm không trừ. Luật chủ game + `TailsUpgrade_beastnone` zh.json: Giải ấn tiêu hồn. Không thu hồi lần mở cũ | major | 4 | fixed 334d1558 | `tests/t15b_beast_secret.js`; `reports/T15b.md` |
| 135 | Không thuê lính được trong bang | Người chơi báo 2/11. Lệnh thuê lính bang chưa model. Nay `handlers/zzz_guild_hires.js` + `guild_store.js` | major | 4 | fixed 80196b9a | `tests/t15c_hire_busy.js`; `reports/T15c.md` |
| 136 | Ninja giữ cứ điểm vẫn chọn được | Người chơi báo 2/11. Thiếu cờ `status` bận (`baseModel/Hero.js:1093-1099`). Nay `server/hero_busy.js`, DugTreasure từ chối ninja đang bận | major | 4 | fixed 80196b9a | `tests/t15c_hire_busy.js`; `reports/T15c.md` |
| 137 | Lôi Đài: hạng 0, undefined/h, đối thủ cùng mặt, toast lỗi | Người chơi báo 2/11. Server thiếu trường, đối thủ seed cùng mặt. Nay `server/dark_arena.js` trả đủ. Dải hạng khởi đầu + tốc độ/giờ chưa xác định nguồn | major | 4 | fixed ddd1a2d4 | `tests/t15d_loi_dai.js`; `reports/T15d.md` |
| 138 | Ghép Bí Kíp trống 0/0 | Người chơi báo 2/11. Mock không có kho bí kíp. Nay `misc.secrets` + `secrets_store.js` | major | 4 | fixed 334d1558 | `tests/t15b_beast_secret.js`; `reports/T15b.md` |
| 139 | Trận 3 ván Lôi Đài báo 42000 | Người chơi báo 2/11. Trận 3 ván báo 42000. Nay client tự chạy 3 FightScene rồi báo kết quả, theo cách #117 | major | 4 | fixed 1e08d8b0 | `tests/t15d_loi_dai_fight.js`; `reports/T15d.md` |
| 140 | Mọi lệnh nâng ninja: UpgradeQuality, UpgradeSkill, UpgradeTfSkill, SelectTfSkill, LearnEquip, WearNinjaTool, UnWearNinjaTool | Nâng xong thoát vào lại thì ninja về như cũ, vật liệu vẫn mất. `db/persist.js` chỉ ghi `character_heroes` cho ninja có dòng ledger lv/exp; nâng bậc/kỹ năng/trang bị không đổi lv/exp nên không xuống DB. Nay so sánh từng bản ghi JSON | blocker | 3 | fixed 3801ce0d | `tests/t15e_hero_persist.js`; `reports/T15e.md` |
| 141 | Hồ sơ → đổi avatar | Đổi khung rồi đổi avatar thì khung về thường: `ChangeIcon` ghi đè cả phần khung | minor | 3 | fixed 6315e71b | `tests/t16_final.js` |
| 142 | Mọi mốc giờ server (ramen, reset 05:00, thư 21:00, tháp, bang chiến) | VPS chạy UTC nên server lệch 7 giờ so với client: 18:09 VN nhận ramen báo chưa tới giờ. Nay server ghim giờ VN (`server/vn_time.js`) | major | 3 | fixed bdc327d9 | `tests/t17_tz_hire_block.js` |
| 143 | Bang → Trại lính | Phái lính bị giãn cách 30 phút giữa hai lần; nay phái đủ slot một lúc, vẫn chỉ gọi về sau 30 phút | minor | 3 | fixed bdc327d9 | `tests/t17_tz_hire_block.js` |
| 144 | Chat thế giới, bang, Liên SV | Chặn người chơi nhưng vẫn thấy tin của họ; nay lọc cả lịch sử và push theo danh sách đen người đọc | major | 3 | fixed bdc327d9 | `tests/t17_tz_hire_block.js` |
| 145 | Lôi Đài → Đổi | Bấm Đổi không đổi đối thủ (cùng loại #116) và có thể trùng mặt. Chế độ liên server/giới hạn chưa model nên chưa kiểm | major | 3 | fixed cbd3f4f9 | `tests/t18_hide_ledger_refresh.js` |
| 146 | Admin → Server | Thiếu chức năng ẩn server hàng loạt khỏi màn chọn server | minor | 3 | fixed cbd3f4f9 | `tests/t18_hide_ledger_refresh.js` |
| 147 | Admin → Lịch sử (ledger) | Ledger phình không giới hạn; nay tự dọn theo lô: exp 14 ngày, tiền/đồ 90 ngày, error_log 30 ngày, giữ mãi thao tác GM | minor | 3 | fixed cbd3f4f9 | `tests/t18_hide_ledger_refresh.js` |
| 148 | Ninja → nâng kỹ năng | Kỹ năng vượt trần `skill.max_level` (80/80/60/40/40, có ngoại lệ) khi ninja cấp cao; nay trần theo config, tài khoản đã vượt giữ nguyên | major | 3 | fixed e4c3d72a | `tests/t19_skillcap_admin.js` |
| 149 | Admin → Thêm/bớt đồ | Chỉ chọn được một mục; nay chọn nhiều, số lượng riêng, một transaction | minor | 3 | fixed e4c3d72a | `tests/t19_skillcap_admin.js` |
| 150 | Nhiệm vụ Ninja → số lượt | `0/2` là độ dài chuỗi; nay là lượt ngày theo chủ game: V8 14, mỗi VIP thêm 2, reset 05:00 | major | 3 | fixed e0a54626 | `tests/t20_ninja_task.js` |
| 151 | Nhiệm vụ Ninja → L.Mới KC | Làm mới bằng KC không chỉ ra A/S như chữ trên màn | major | 3 | fixed e0a54626 | `tests/t20_ninja_task.js` |
| 152 | Nhiệm vụ Ninja → H.T nhanh | Chủ game: nhiệm vụ S không được hoàn thành nhanh, kể cả S thức tỉnh | major | 3 | fixed bd28229e | `tests/t20_ninja_task.js` |
| 153 | Shop Ninja → Bán Da Thú | Popup bán với 5 món số lượng 0: client tạo dòng khi push amount 0 cho món chưa có | minor | 3 | fixed e74e1c1f | `tests/t20_ninja_task.js` |
| 154 | Admin → Thêm/bớt đồ | Không buff được bí kíp Học viện (equip type 2): admin ghi vào túi trang bị nên Ghép Bí Kíp không thấy. Nay có loại "Bí kíp Học viện" qua misc.secrets | major | 3 | fixed 645a54af | `tests/t21_admin_secret.js` |
| 155 | Lôi Đài, Đấu trường → Đổi | Hạng cao (dưới ~40) bấm Đổi chỉ đổi 1 đối thủ hoặc ra y nguyên vì dải bốc quá hẹp | major | 3 | fixed 1d0f5003 | `tests/t18_hide_ledger_refresh.js` |
| 156 | Thư thưởng hạng | Chủ game: Đấu trường phát 20:00, Lôi Đài 21:00 giờ VN. Thêm thư Lôi Đài hằng ngày, chống trùng ở DB, bỏ chữ GMT + 8. Đấu trường giới hạn chưa model | major | 3 | fixed 5ea31c37 | `tests/t22_mail_hours.js` |
| 157 | Tháp mở rộng + kỹ năng thức tỉnh | Server không bao giờ bật has_awake nên tháp mở rộng không hiện ninja; nay quality >= 12 (Lục Đạo +1) | major | 3 | fixed 0da60e2c | `tests/t23_has_awake.js` |
| 158 | Học viện → Ghép Bí Kíp | Có Bí Kíp Ninja 30105 trong lựa chọn thì cả lần ghép bị từ chối: J61 đọc sai CompoundView.js:652 (chỉ cấm làm đích, không cấm làm liệu) | major | 3 | fixed 80fb7893 | `tests/t24_talent_scroll.js` |
| 159 | Ninja → kỹ năng talent | Chủ game: talent mặc định Lv 1, tối đa Lv 6; bản ghi cũ Lv 0 tự thành Lv 1 lúc nạp | major | 3 | fixed 80fb7893 | `tests/t24_talent_scroll.js` |
| 160 | Admin → Tiền & Thể lực | Chủ game: thêm/bớt điểm nâng kỹ năng ninja; client không kẹp điểm GM cấp vượt trần | minor | 3 | fixed dc927533 | `tests/t25_admin_skillpoint.js` |
| 161 | Admin → Tài khoản | Hai loại ID (game = nhân vật, admin = tài khoản) làm tìm nhầm người; chốt một loại ID nhân vật | minor | 3 | fixed f4b0c766 | `tests/t26_one_id.js` |
| 162 | Hồ sơ → Thiết lập | Nhãn ghi cứng (GMT+8) trong khi giờ theo offset 25200; nhãn lấy từ Cache.timezoneOffset | minor | 3 | fixed f4b0c766 | `tests/t26_one_id.js` |
| 163 | Duyên (Sưu tập) | Màn Duyên hiện thưởng "Sưu tập" (vd Đội 7 LV12: Máu +2880) nhưng KHÔNG chỗ nào cộng vào chỉ số ninja (client chỉ vẽ ở FriendshipView.js:80-170; server 0 chỗ dùng bảng friendship). Game gốc: server gửi chỉ số đã cộng ⇒ sửa ở server | major | 3 | fixed 3e093170 — duyên cộng vào BẢN SAO theo đúng chủ (withFriendship), NPC không cộng | `tests/t163_friendship.js` |
| 164 | Ninja → thức tỉnh (kế thừa kỹ năng) | Ô kỹ năng thức tỉnh nhận nguyên cấp ô cũ (dữ liệu 83) dù trần config 80; nay kẹp theo max_level | major | 3 | fixed 9785001e | `tests/t140_skill_cap.js` |
| 165 | Thẻ tháng (ví $ ảo) | Mua thẻ xong Shop hiện "Đã hết hạn" (hạn 1970, mọi thẻ chung card_time); người chơi thường không thấy dòng thẻ ở Nhiệm vụ ngày; ai cũng nhận free quà 5 dòng thẻ (47.000 KC + 10tr vàng/ngày); mua thẻ được 0 KC dù Shop hiện 15.000; gói KC thường không có bonus lần đầu | blocker | 3 | fixed (T151, 80ca0f16) | t151_wallet_cards 27/0 (đỏ 9bac1d01); click t150_bp_cards B4–B5 |
| 166 | Battle Pass | Nhiệm vụ tĩnh 2 dòng; Cao cấp mở không cần thẻ; +500 EXP miễn phí theo lượt cũ; màn hiện "CÒN 1 NGÀY" (server gửi giây, client tính mili-giây) | major | 3 | fixed (T150, 80ca0f16) | t150_battlepass 45/0; click t150_bp_cards 32/6 (6 FAIL do kịch bản: nhãn NHẬN hàng Cao cấp, cuộn dòng 9-10 — màn đúng theo ảnh logs/31/t150_6_tab_thuong.png) |
| 167 | Tranh Bá 2.0 | `SetNinjaFightDifficult [0]` được nhận thành độ khó 1 (zz_modes.js `Number(p) hoặc 1` → `Math.floor(Number(p))`); vô hại nhưng lệch luật chỉ giảm | minor | 3 | fixed (27950375, 13/11 người dùng cho phép) | t_tb2_hard 0 FAIL, t4c, t11 xanh |
| 168 | Nạp/mua gói → exp VIP | Mua thẻ tháng hoặc gói kim cương (kể cả GM cấp tay) KHÔNG cộng exp VIP: thanh VIP trong màn Nạp đứng im `8/0`, chỉ lên được nhờ nhiệm vụ ngày/box dù spec ghi "Nạp tăng vip_exp". Luật người dùng chốt 17/11: **1$ giá đơn = 25 exp VIP** (≈ 1 KC = ¼ exp), cộng lúc MUA (nạp tiền vào ví thì không) | major | 3 | fixed (J293, c59ee7fc, 28c37d08) | `tests/t293_vip_exp_recharge.js` 21 PASS: thẻ 3101 +3.000 → VIP 10/1.000, gói 3001 +619, gói 3002 vượt mốc 11; admin cấp tay 3004 +12.494 → VIP 12 (online delta `vip_exp` + offline ghi thẳng DB cùng số); mua hụt/bị từ chối/nạp ví không đổi exp |
| 169 | Hoạt động → Single Recharge | Console **Chu kỳ → Lưu lịch sự kiện** xoá `pack_usd`/`pack_days` của 7 dòng kind 1830 (`cycNormalize` bản cũ chỉ giữ khoá UI biết) ⇒ mốc Single Recharge thành sự kiện types 14 thường, mua gói KC xong tiến độ vẫn **0/1** (17/11: account Eiji id 19 mua 25.000 KC $252 vẫn 0/1 dù 16/11 còn đúng). Dữ liệu VPS đã khôi phục bằng spec deploy; sửa console + lưới an toàn server để không tái diễn | major | 3 | fixed (J294, 03b95c91) | `tests/t295_cycle_keeps_pack.js` 9 PASS: GET /api/cycle có pack_usd, payload console cũ (thiếu khoá) vẫn giữ đủ 7 dòng, payload có giá trị thì tôn trọng; processOf: đơn 3003 $252 mở mốc $19.99/$149.99, không mở $299, thẻ 3101 KHÔNG tính |
| 170 | Android không vào game (iOS/web vẫn vào) | Bản nóng 1.0.7.60 đóng bằng `--server 192.206.117.29:8899` ⇒ `version.manifest` phát ra `packageUrl`/`remoteManifestUrl` = **http://IP:8899** (cổng không mở ra Internet) ⇒ máy Android (chưa có bản nóng) tải asset thất bại, kẹt "Đang load..." + toast "Có lỗi khi hiển thị dữ liệu"; iOS đã có bản nóng nên vào bình thường | blocker | 3 | fixed (J297, 68413cf5) | Manifest đang phát đã vá sang https://hokage-naruto.duckdns.org (backup `*.bak-j297`), curl `version.manifest` + 1 asset = 200; `tools/hotfix/manifest.js` tự chọn https cho host công khai + giữ scheme ở make/rollback; t14_hotfix 242 PASS (server test cục bộ vẫn http) |
| 171 | PK (Lôi Đài / Liên server nhiều ván) | Xem hết các ván THẮNG rồi bấm thoát ⇒ kết quả thành **THUA** và "xem lại" ra trận khác: client gặp cờ `server_settle` (hybrid) khi thoát liền gửi `ArenaFightQuit` ⇒ server chốt NGAY bằng mô phỏng nền của nó, `ArenaFightReport` (kết quả + biên bản trận vừa xem) không được gửi. Ảnh: 3 trạm đều "Bài" dù đã xem thắng | blocker | 3 | fixed (J298, d0a3d7c3) | `tests/t298_client_exit_report.js` 18 PASS (không còn nhánh Quit sớm; Lôi Đài/Liên server/1v1 đều báo kết quả trước, Quit chỉ khi không có biên bản; ES5 OK) + t45g_dark 13, t45g_cross 13, t45g_hybrid 17, t61 7, t45f 5 PASS; gói nóng 1.0.7.62 (174 tệp) |
| 172 | Lôi Đài (hồi quy của #171) | Bản 1.0.7.62: ván 1 xong bấm "next" xem ván 2 ⇒ **đứng hình** (đồng hồ chạy, ninja không đánh). Nguyên nhân: `FightScene.onExit` gọi `finishArenaFight()` cả khi HỦY CẢNH để mở ván kế (darkLeft/crossLeft) ⇒ J298 mô phỏng nốt + report + destroy engine ngay giữa lúc dựng cảnh ván mới | blocker | 3 | fixed (J299, 39fccf70) | `finishArenaFight(sceneExit)`: sceneExit + darkLeft/crossLeft ⇒ KHÔNG chốt; `onExit` truyền true; t298 20 PASS (thêm 2 kiểm tra guard), ES5 OK; gói nóng 1.0.7.63 đã phát (174 tệp) + web cập nhật |

## Quy ước cột "Trạng thái" (đã kiểm chéo 48 hash, 2026-11-01)

- `fixed <hash>` = commit **chứa bản sửa**, đối chiếu với mục "Đã làm"/"Sửa theo review" của báo cáo
  tương ứng. Message commit **không nhất thiết** nhắc đúng số bug: 20/48 hash không có `#<số>` của bug đó —
  - 9 hash `34f07b0f` (#1,#2,#3,#4,#7,#8,#10,#12,#14): bản sửa có từ commit gốc, không có commit riêng;
  - 11 hash còn lại nằm trong commit sửa **cả nhóm** hoặc nhánh T3q4/T3q5 (message ghi `#5`, `#22/#28/#29`,
    `#42–#45`, `(T3q4)`, `(T3q5)`) mà báo cáo ghi rõ nó sửa bug nào — ví dụ `a734e454` sửa #93/#94/#95/#48,
    `8bce32c0` sửa #74, `4d3e0293` đưa `zzz_achievements.js` vào (#96).
- `#16` có hash `796dbc15`; ảnh bằng chứng là `playtest/T3q2_16_lineup_empty.png` (hoa-thường, đã sửa
  trích dẫn).
- Dòng nào **chưa có** bằng chứng chạy lại được thì ghi rõ `cần click` hoặc nêu trong cột Bằng chứng.

## Từ điển loại lỗi

| Mã | Loại | Hành vi người chơi thấy |
|---|---|---|
| 1 | Văng / crash | Màn hình đứng hoặc văng vì exception khi reply sai dạng/thiếu field |
| 2 | Kẹt / đứng im | Loading không tắt, nút không ăn, trận/guide không tiến |
| 3 | Không vào được màn (khoá trạng thái) | Cờ trạng thái không reset ⇒ màn khác bị chặn |
| 4 | Thiếu hiệu ứng phụ | Hành động đúng mà nhiệm vụ/ngày/thành tựu/battle pass/thư/bộ đếm không tăng |
| 5 | Báo lỗi sai | Câu lỗi không đúng lý do/không đúng tiền tệ |
| 6 | Lỗi riêng nền tảng (web/iOS) | Khác biệt canvas/DOM/asset/âm thanh |
| 7 | Vật phẩm không về túi | Phần thưởng hiện nhưng không vào túi (hoặc mất đồ) |
| 8 | Nút chết | Bấm không có phản hồi/lệnh không được gửi |
| 9 | Chữ / phông / màu | Tràn, cắt, chồng, NaN, chữ Trung/Anh |
| 10 | Lệch đặc tả config | Số/giá/lượt/điều kiện không theo `ConfigData.json` (gồm "con số không đổi") |
| 11 | Reply sai dạng | Field sai kiểu/tên ⇒ client đọc ra undefined/`[object Object]`/TypeError |
| 12 | Thiếu model | Lệnh chưa có handler hoặc trả "chưa hỗ trợ" ⇒ tính năng không chơi được |
| 13 | State lệch giữa danh sách và lệnh | Danh sách trả ra một mục (đối thủ/hạng/thành viên) mà lệnh thao tác trên chính mục đó lại từ chối "không tìm thấy"/"không hợp lệ" |

## Ghi chú T11d — Bang hội (#81–#86), 2026-11-01

- Bang hội là state CHUNG của server ⇒ nằm ở `work/server/guild_store.js` (kho theo `server_id` trong
  `server_store`) và LƯU Postgres bảng `server_state` (migration `008_t11d_guild.sql`); state theo NHÂN
  VẬT (cống hiến, lượt quyên góp/lễ bái trong ngày) ở `S.misc.guild`, lượt/ngày reset ở
  `side_effects.resetDayCounters` (05:00).
- Số **không có trong config** (đã ghi vào `docs/game_spec/bang_hoi.md`): sức chứa bang = 50, số lần
  lễ bái/ngày = 1 (đúng ngưỡng client tự chặn ở `UnionMemberItemRender.js:61-72`), bộ số "Phát triển
  bang" (cấp 10, 1000×lv exp, quỹ đầu 5000, 100.000 vàng/KC donations, 500×(lv+1) mỗi cấp kỹ năng).
- Bang chiến: trạng thái tính theo đồng hồ server (trước 18h = 1 rảnh / 2 chờ ghép nếu đã khiêu chiến,
  18–19h = 3, 19–21h = 4, sau 21h = 5). `Registration` kiểm đủ 4 điều kiện của `DeclareWarRuleView`.
  Trận đấu nhóm vẫn KHÔNG giả replay (`AfterGroupFight` trả bản ghi rỗng → client tự báo
  ERROR_REPLAYDATA, TASKS_NEXT mục 2).
- Kiểm chứng: `tests/t11d_guild.js` (2 tài khoản cùng server A/B + 1 tài khoản server khác, cấp đội
  dựng bằng đường GM của console quản trị `work/admin/api/adjust.js`, restart mock thật; 35 PASS).
  Bằng chứng: `reports/T11/t11d_guild.txt`.
- Môi trường: `MOCK_PORT=8944 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j44,public"`.

## Ghi chú khi kiểm lại (2026-11-01, job T10)

- Môi trường: `MOCK_PORT=8917` (cổng 8913 đã bị tiến trình khác chiếm — pid bắt đầu 22:25:38, trước khi
  job này chạy), `PGDATABASE=ninja_test`, `PGOPTIONS="-c search_path=j17,public"`, `MOCK_TEST=1`,
  schema `j17` tạo mới + `node db/migrate.js` (7 migration). Script: `work/tools/t10_verify.js`,
  bằng chứng: `work/tools/reports/T10/ws_verify.txt` (3 tài khoản mới, WS thật).
- Kết quả kiểm lại: **10 PASS (bug đã hết)**, **49 FAIL (còn lỗi)**, 8 SKIP (cần click/không tái hiện).
- Quan sát thêm (chưa thành dòng bug, cần người quyết):
  - `ChapterInfo` trả ải 50001 **star 3** cho MỌI tài khoản mới (`z_seed_chapters.js:10`, hard-code) ⇒
    tổng sao bản đồ của tài khoản mới khác 0 dù chưa đánh ải nào (liên quan #19).
  - Lên cấp đội cộng thêm **+10 thể lực không có nguồn config** (`state.addTeamExp`) — đã ghi ở
    `game_spec/team_level.md`, chưa thành bug riêng.
  - 193 ninja trong config (không phải 287) đều có `awake_task_ids` ⇒ nhánh lỗi #79 không tái hiện.

- [ĐỂ SAU 18/11] LSV 7v7 luật điều 1 (CS_ShadowExplain_rule, vn.json gốc): "người đứng đầu mỗi chiến trường + tất cả thành viên bang nhận thưởng đấu tay đôi bổ sung qua thư" — server CHƯA làm; chữ luật vẫn còn câu này. Người dùng: note lại làm sau (cần chốt quà).

- [OPEN] Túi đồ: dùng đồ (vd hộp 10090) xong nhãn số lượng trên ô đôi khi không cập nhật (it.amount đổi, label cũ) — có cả ở rel70 TRƯỚC J317 (j317_bag_side.js bước C). Chưa tìm gốc.
- [ĐÃ PHÁT 20/11: hotfix 1.0.7.83 + update.sh] [J338/J338b] Làm mới Tháp Vô Cực/Mở Rộng: server từ chối BuyGoods2 17001/19001-19004 (type 19/21-24 ngoài GOODS_SUPPORTED) + reset goods2Count mỗi ngày 05:00 ⇒ luật 1 lượt/tháng/tháp (về 1 khi hết, không cộng dồn), Vô Cực free, Mở Rộng 5.000 KC. Rương chưa nhận khi làm mới: giữ như client gốc (không chặn, rương mất) — người dùng chốt 20/11.

- [FIXED J347 20/11 09:55 — Waydroid native, chờ bật coboss.enabled sau khi người dùng chơi thử] 20/11 00:5x — (LỊCH: +20p Waydroid, +1h danh sách lỗi, +2.5h sửa, +3h build 1.0.7.84; chỉ làm việc này; tuyết chưa qua Waydroid ⇒ gỡ khỏi 1.0.7.84) Huyết Nguyệt (coboss) bật trên LIVE (1.0.7.83): người dùng bấm thử thấy RẤT NHIỀU lỗi, UI/chữ/hình màn boss không nhìn được. Đã khuyên TẮT coboss.enabled=0. Việc ngày 20/11: chạy toàn bộ luồng Huyết Nguyệt trên WAYDROID (native JSB, gói 1.0.7 + hotfix rel70), chụp từng màn, liệt kê lỗi (Invalid Native Object, layout/chữ, ảnh res/huyet_nguyet, nút), sửa theo lớp lỗi, test lại trên Waydroid trước khi bật lại. Web/Chrome xanh KHÔNG đủ (memory feedback-native-bug-waydroid).
- [NOTE — người dùng quyết sau, 30/11] Boss Guild chờ server 3–5,7 s/trận (id152 s2 30/11 10:00 VN: 3,1/5,7/3,2 s; id176 8,7 s): pool trận 1 worker FIFO trên VPS 1 vCPU, sim Boss Guild ~3 s ⇒ 2 người bấm cùng lúc là xếp hàng. Ổn định từ 22/11 (TB 2,4–3 s), CoBossStart TB 2,6 s 29/11. Hướng: hiện màn chờ/phát lại trong lúc sim, hoặc VPS 2 vCPU + 2 worker. CHƯA làm.
