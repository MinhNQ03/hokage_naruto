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
| `fixed` | 5 | 27 | 9 | **41** |
| `open` | 0 | 29 | 25 | **54**\* |
| `cần click` (chưa kết luận) | 0 | 0 | 7 | **7** |
| `trùng #x` | 0 | 2 | 1 | **3** |
| `chấp nhận` | 0 | 1 | 6 | **7** |
| **Tổng** | **5** | **59** | **48** | **112** |

\* `open` gồm cả 9 dòng **đã sửa một phần** (còn phần nhỏ): #22, #39, #48, #49, #55, #91, #97, #103, #29.
Chi tiết từng phần ghi ở cột Trạng thái/Bằng chứng.

## Lỗi còn open — xếp theo mức chặn người chơi MỚI (blocker/major trước, minor ảnh hưởng ngay sau)

| Ưu tiên | # | Vì sao chặn người chơi mới | Mức |
|---|---|---|---|
| 1 | #26 | Tài khoản mới **không có thư tân thủ** (hộp thư rỗng) ⇒ mất cả gói quà khởi đầu; cũng là quà hiển thị sai numbering (spec `account.md` mục 4) | major |
| 2 | #29 | `LearnEquip` nhận nhẫn **sai ô, sai loại** (không theo `hero_quality[hero,bậc].equip_N`) ⇒ mặc đồ/tiến giai sai ngay từ ải đầu | major |
| 3 | #30 | Rương Bí Kíp **không có 5 lượt miễn phí/ngày** (600 s) và thiếu hẳn rương Chiến Thuật (boxType 3) ⇒ người mới bị trừ vàng/KC ngay | minor |
| 4 | #35 | Vĩ thú của Naruto **seed sẵn cả 9 con** + `UnlockBreast` mở **miễn phí** cho mọi ninja ⇒ nhãn "Cửu" hiện sai từ đầu (người dùng báo "Naruto cứ thành Cửu Vĩ") | minor |
| 5 | #18 | Đánh ải xong **lượt/ngày vẫn 50/50** (không đếm) ⇒ không biết còn bao nhiêu lượt | major |
| 6 | #39 | Mua vàng **không bao giờ bạo kích** (`Goods2Crit` không được đẩy) | minor |
| 7 | #31 | **Quà nạp đầu / quà VIP5/9/11/13** báo "chưa hỗ trợ" dù config có đủ `box_drop[50041..50091]` | major |
| 8 | #90 | `BeforeFight`/`Sweep` **không kiểm** `lv_limit`/`open_weekday`/`per_day_count`/3 sao/vé ⇒ vào và càn quét ải chưa mở, chưa 3 sao | major |
| 9 | #91 | **Mua thêm lượt đánh ải** (`ResetChapter`) chưa có; rương sao 24/48/72 nhận qua thành tựu (phần thành tựu đã sửa) | major |
| 10 | #46 | **Đấu trường** (Lv10): `ArenaInfo.rank` là số thay vì PkVo (hạng của tôi hiện 0) và không có CD 10 phút | major |
| 11 | #47 | **Đấu trường**: `ArenaFight` luôn `isWin:1`, không đổi hạng/điểm/lịch sử | major |
| 12 | #54 | **Học viện** (Lv52): 5 khoá luôn cố định `expire_time = NOW+7200`, đồng hồ không chạy, không hết hạn | major |
| 13 | #57 | **Cứ Điểm** (Lv30): chiếm mỏ 0 phí, khai thác 5 phút thay vì 4 giờ, không giới hạn 3 mỏ/8 lượt/ninja bận | major |
| 14 | #60 | **Cứ Điểm**: cướp mỏ cho 20.000 vàng cố định, không trừ lượt, `tg_num`=0, không lấy gì của người bị cướp | major |
| 15 | #64 | **Săn Bắt/Thí Luyện**: thiếu `CHAPTER_DIFFICULT_5503/5504` ⇒ lượt vô hạn, không hồi 600 s | major |
| 16 | #67 | **Càn quét ải đặc biệt** không kiểm 3 sao/vé 40010/lượt | major |
| 17 | #71 | **Tranh Bá** (Lv30): bắt đầu lại vô hạn, chọn được cả độ khó cao nhất (`GetNinjaPassData {}`) | major |
| 18 | #75 | **Nhiệm vụ** (Lv40): "Làm mới" trừ 50.000 vàng/KC mà **nhiệm vụ không đổi**, bộ đếm luôn 0 | major |
| 19 | #76 | **Nhiệm vụ**: càn quét trả 1 món cố định (config `task` không có cột số món) | major |
| 20 | #78 | **Thức tỉnh**: `UpgradeQuality` bỏ qua `need_soul`/`need_fruit`/`need_item` (bậc ≥10) và nhiệm vụ S | major |
| 21 | #81–#87 | **Bang hội** (Lv30): danh sách bang rỗng, tạo/xin/rời bang, lễ bái, cấu hình bang, HUD tài nguyên (`[object Object]`), guild chiến — chưa model | major |
| 22 | #88/#89 | **Boss liên server/RAID**: `CrossBossInfo {}` → TypeError, không có thưởng hạng boss | minor |
| 23 | #101 | **Tutorial**: bước 13–18 (Thành tựu/Kỹ năng) — nguyên nhân đã sửa, chưa chơi lại bằng click | minor |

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
| 18 | Ải (khung thông tin) | Đánh ải xong **lượt vẫn 50/50** (bộ đếm lượt/ngày không giảm) | major | 10 | open | `ws_verify.txt [18]` sau trận ải 50011: `ChapterCountInfo={"resetCount":0,"todayCount":0}` |
| 19 | Bản đồ (badge sao) | Badge chỉ có icon sao **không có số**; thanh tiến độ tới mốc 24/48/72 sao không nhích | minor | 9 | cần click | `t2_79_map2.png`; WS: `ChapterInfo` trả đúng `star` (50011 star 3) |
| 20 | Nhiều màn (nhãn chữ) | "Tăng Cấp Nhanh" tràn nút; "Điểm kỹ năng: 53 (Số điểm đã dạy…" bị cắt; tên quà/skill bẻ giữa từ | minor | 9 | open (T2 xác nhận còn; cần click để chụp lại) | `t2_74_levelup.png`, `t2_55_skills2.png`, `t2_63_buy10.png` |
| 21 | Ninja (danh sách) | ~~Thiếu Sasuke/Sakura/Danzo~~ — KHÔNG phải bug: người dùng (đã chơi game thật) xác nhận 31/10 đầu game chỉ có Rock Lee (INIT_HEROS 10070) + Tenten/Naruto từ 2 rương hướng dẫn; ảnh real_ninja_list.png là tài khoản đã qua giai đoạn đầu | major | 10 | chấp nhận hành vi game gốc (bỏ sửa 5f0fc613: starter.json về Rock Lee) | `t4a_new_account.js`, `t10_verify.js [21]` ids=10070 |
| 22 | Túi (khởi đầu) | Thiếu 2 sách EXP, thiếu 12 ô nhẫn thuật ×30 | major | 10 | open — đã sửa phần lớn (5f0fc613: 2 sách + 12 nhẫn ×30); còn **ô tím ×31 chưa xác định id** | `ws_verify.txt [22]` items=10010×1,10020×1,30601×2 + 12 equip ×30; `work/server/data/starter.json` (khoá `unverified`); `starter_match.json` (T4a) |
| 23 | Ải (hết đợt) | Trận đứng im ~60 s, chỉ sang đợt 2 khi bấm vào màn; mũi tên vàng không chữ | minor | 2 | chấp nhận (hành vi gốc: auto tắt thì phải bấm; phần "mũi tên không chữ" → #20) | T3q2 mục #23 (`FightScene.js:965-1002`) |
| 24 | Làng → icon RAID BOSS | Ảnh vuông nền đen lọt trong khung tròn | minor | 9 | cần click | `t2_71.png` |
| 25 | Đổi tên / đặt tên | `CreateRole` trả "thành công" mà **không đổi tên, không trừ 100 KC**; tên mặc định "Nhẫn Giả" | major | 10 | fixed 7cebe2bf | `ws_verify.txt [100]` tên đổi thật, lần 1 miễn phí, lần 2 −100 KC; `t4a_rename.js` |
| 26 | Thư tân thủ (MessageInfo) | Hộp thư **rỗng**; mock khai quà lệch numbering ActiveItem ⇒ hiện "ninja id 0 ×1.000.000" | major | 10 | open | `ws_verify.txt [26]` `messages=[]`; spec `account.md` mục 4 |
| 27 | Ninja → Tăng cấp (trần) | Tới trần vẫn cho dùng sách, **mất sách mà không đổi gì** (exp kẹp `upg_exp-1`) | major | 10 | fixed e748db31 | `t4a_hero_exp.js` (1855 tổ hợp) |
| 28 | Ninja → Tăng cấp (tài khoản mới) | Tài khoản mới **0 sách EXP** ⇒ không lên cấp ninja được | major | 7 | fixed 5f0fc613 | `ws_verify.txt [22]`; `t4a_journey.js` |
| 29 | Ninja → Tiến giai / mặc nhẫn | `LearnEquip` nhận **nhẫn bất kỳ vào ô bất kỳ**; `UpgradeQuality` chỉ đòi 6 ô có đồ, bỏ qua hồn/vĩ thú/vật phẩm | major | 10 | open — túi khởi đầu đã đủ (5f0fc613), **luật config vẫn bị bỏ qua** | `ws_verify.txt [29]` LearnEquip[20002,10020,ô 1] = ok (phải là 20001); `zz_hero.js:37-60` |
| 30 | Bí Kíp → rương | Luôn trừ tiền, **không có 5 lượt miễn phí/ngày** (600 s); thiếu rương Chiến Thuật (boxType 3) | minor | 10 | open | `ws_verify.txt [30]` DailyGet `BRONZE_BOX_TODAY_BUT_COUNT`=0, `BuyBox[3,1]`="Rương này không tồn tại"; `z_box.js:12-21` |
| 31 | Quà nạp đầu / quà VIP | Nút Nhận báo "chưa hỗ trợ" dù config có `box_drop[50041/50051/50061/50071/50091]`; bảng `server_activity` (dòng 1001 "Nạp Lần Đầu;Quà Tân Thủ") cũng không được đọc | major | 12 | open | `ws_verify.txt [31]` error 42000; spec `vip_recharge.md` |
| 32 | Shop nạp (ShopStone) | Tab gói nạp trống + TypeError (`goodsId.split`) | major | 11 | fixed b41fe0b9 | `t4a_open_screens.js`; `shape_audit` |
| 33 | Ninja → Bát Môn | `UpgradeBaMen` luôn lỗi "chưa có dữ liệu Bát Môn"; nút khoá mãi | minor | 12 | open | `ws_verify.txt [33]` error 42000; spec `ba_men.md` |
| 34 | Học viện → Bí kíp / khảm ngọc | `GetSecrets` luôn `[]`, `WearSecret/UpgradeSecret/UnWearSecret` luôn lỗi; `UpgradeGem` chạy trên kho nhẫn | minor | 12 | open | `ws_verify.txt [34]`; spec `secret.md` |
| 35 | Vĩ thú | Naruto 10020 **seed sẵn 9 Vĩ thú**; `UnlockBreast` mở **miễn phí** cho mọi ninja (không cần hồn) | minor | 10 | open | `ws_verify.txt [35]` UnlockBreast(10030)=ok; `beast_store.js:18-26`, spec `beast.md` |
| 36 | Túi → dùng rương/mảnh | Rương bị trừ nhưng `items: []` (**mất đồ**); ghép mảnh chỉ trừ 1 mảnh, không trừ vàng | major | 7 | fixed 6aa19269 | `t4a_bag_use.js` |
| 37 | Túi → Bán nhiều món | `SellManyItems` bán **1 cái mỗi id** thay vì cả stack × giá | major | 10 | fixed 6aa19269 | `t4a_bag_use.js` |
| 38 | Shop Lục Đạo / giảm giá | `goLiudao` mở sai shop_type; `ShopInfo.discount_info` luôn `""` (config có 15 dòng 0.9) | minor | 10 | open | `ws_verify.txt [38]` `discount_info:""`; client `MainScene.js:2532` |
| 39 | Mua vàng/thể lực (goods2) | Bộ đếm lượt **không reset ngày**; mua vàng **không bạo kích** (`Goods2Crit` không bao giờ gửi) | minor | 10 | open — reset ngày đã sửa (020c15b3); bạo kích còn thiếu | `ws_verify.txt [39]` sau BuyGoods2: chỉ push `PlayerAttr`; `g3.js:13` |
| 40 | Hồi thể lực (SpInfo) | `spTime` luôn = NOW() ⇒ đồng hồ hồi reset liên tục, thể lực không tăng | major (nghi) | 10 | fixed 18f6e0c5 | `t4a_stamina.js` |
| 41 | Ninja trùng → hồn (Hero2Soul) | Số hồn nhận: `HERO2SOUL`=10 hay `round(sum_soul×0,6)`=6 — hai nguồn lệch | minor | 10 | chấp nhận (không xác định được số đúng — cần server thật) | spec `hero_growth.md`; `BoxShowHero.js:121` |
| 42 | Hoạt động (4 thẻ) | `kind` 1..4 ∉ 54 kind `ACTIVITI_TITLE` ⇒ 4 thẻ chính **rỗng**, 5 sự kiện dồn thẻ "Khác" | major | 10 | fixed 86fbd8cf | `t4a_activities.js` |
| 43 | Hoạt động (`process`) | `process` gán sẵn `{9001:7,9002:7,9011:15,9021:150000}` ⇒ tài khoản mới nhận ngay thưởng | major | 10 | fixed 86fbd8cf | `t4a_activities.js` |
| 44 | Hoạt động (tiến độ) | Không handler nào tăng `process` theo hành động (đấu trường/quay/cướp mỏ/học viện) | minor | 4 | fixed 86fbd8cf | `t4a_activities.js` |
| 45 | Hoạt động → fanpage | Thiếu `facebook_group_url`/`facebook_page_url` ⇒ nút fanpage không mở gì | minor | 11 | fixed 86fbd8cf | `t4a_activities.js`; `rpc_handlers.js:31` |
| 46 | Đấu trường | `ArenaInfo.rank` là **số** (client `new PkVo` cần object) ⇒ hạng của tôi = 0; không có CD 10 phút | major | 11 | open | `ws_verify.txt [46]` `{"fightCount":0,"lastFightTime":0,"rank":6}`; `zz_arena.js:50` |
| 47 | Đấu trường (khiêu chiến) | Luôn `{isWin:1, reward:{}}` ⇒ luôn thắng, **không đổi hạng/điểm/lịch sử** | major | 10 | open | `ws_verify.txt [47]` hạng 6→6, `ArenaFightHistory.history=[]`; `handlers_ext.js:32-38` |
| 48 | Đấu trường → thư thưởng hạng | Không có 3 loại thư (2/6/7); `ReadMessage` bỏ qua `box_id` | major | 4 | open — loại 2 đã sửa (a734e454); **loại 6/7 chờ luật đổi hạng** (config không có) | `t3q4_arena_mail.js` (29 PASS); spec `thu.md` |
| 49 | Đấu trường → mua lượt / xoá CD | Mua lượt đọc lệch dòng `goods2` (đòi VIP 2 ở lần đầu); `ClearArenaFightCD` luôn lỗi | minor | 10 | open — bộ đếm mua lượt đã đúng; **CD đấu trường chưa có** (#46) | `ws_verify.txt [49]` `PLAYER_GOODS2_COUNT_ID_3001`=1, ClearArenaFightCD = "không có thời gian chờ"; `zzz_shop.js:26-30` |
| 50 | Lôi Đài bóng tối (HUD) | Thiếu `hour_point`/`total_point` ⇒ "undefined/h" và số tổng rỗng | minor | 11 | open | `ws_verify.txt [50]` keys=rank,fightCount; `ShadowView.js:265` |
| 51 | Lôi Đài → nhận điểm mùa | `ReceiceDarkArenaRecordPoint` báo "chưa hỗ trợ" ⇒ nút Nhận không chạy | minor | 12 | open | `ws_verify.txt [51]` error 42000; `zzz_unmodeled.js:36` |
| 52 | Liên server (Lv70) | 5 lệnh fight trả err_code ⇒ toast **tiếng Anh** "needs a real battle replay" | minor | 5 | chấp nhận (cần server thật — TASKS_NEXT mục 2; lỗi nay là tiếng Việt mã 42000) | `ws_verify.txt [52]` CrossServerStatus all false + `CrossArenaFight` msg tiếng Việt |
| 53 | Học viện (biển ngoài làng) | Ổ khoá "LV52" **nằm mãi** dù đủ cấp (nhánh gỡ khoá bị comment) | minor | 8 | cần click | `MainScene.js:328-332`; T3q9 |
| 54 | Học viện → khoá huấn luyện | 5 khoá cố định `expire_time = NOW+7200`, đồng hồ **không chạy**, không hết hạn | major | 10 | open | `ws_verify.txt [54]` expire_time không đổi; `zz_modes.js:49-55` |
| 55 | Học viện → học xong khoá | Bốc sai box (fallback 10011) + chọn khoá kế bỏ `adv_weight` | major | 10 | open — box đã đúng `chapter_box[81101]`=96101; **adv_weight vẫn bị bỏ** (chọn đều) | `ws_verify.txt [55]` items thuộc box 96101; `zz_modes.js:63-65` |
| 56 | Học viện → "Tăng cấp ngay" | `quick_complete_stone`=0 mà vẫn hoàn thành **miễn phí**, trao 2 món | minor | 10 | open | `ws_verify.txt [56]` SchoolSweep[1] = ok, KC không đổi |
| 57 | Cứ Điểm (kho báu) | Chiếm mỏ **0 phí**, khai thác **300 s** (spec 4 giờ), không kiểm 3 mỏ/8 lượt/ninja bận | major | 10 | open | `ws_verify.txt [57]` `plunder_time-create_time=300`; `zz_modes.js:148,263-275` |
| 58 | Cứ Điểm (thu hoạch) | Trả **50.000 vàng + 2 món box 30011 cố định** cho mọi loại/cấp mỏ | major | 10 | open (bằng chứng tĩnh: mỏ phải chờ 4 giờ mới thu hoạch được nên không chạy được trong lượt test) | `ws_verify.txt [58]` ReviceTreasure = "Mỏ chưa khai thác xong"; `zz_modes.js:287-289` |
| 59 | Cứ Điểm → tìm cứ điểm | Không trừ vàng (`FIND_GOLD`), luôn trả **cùng một NPC** `player_id 900101` | minor | 10 | open | `ws_verify.txt [59]` 2 lần tìm: cùng player_id, vàng không đổi; `zz_modes.js:154-161` |
| 60 | Cứ Điểm → cướp mỏ | 20.000 vàng + 1 món cố định, `tg_num`=0, **không trừ lượt**, không lấy gì của người bị cướp | major | 10 | open | `ws_verify.txt [60]` `{"gold":20000,"tg_num":0}`; `zz_modes.js:292-298` |
| 61 | Cứ Điểm (bộ đếm) | Thiếu `DUG_COUNT`/`PLUNDER_COUNT` ⇒ luôn 0/8, lượt cướp luôn đầy, không reset ngày | major | 4 | open | `ws_verify.txt [61]` DailyGet cả 2 khoá = 0; `zz_events.js:100-108` |
| 62 | Cứ Điểm → mua lượt cướp | `goods2` 10001 (type 12) bị chặn "chưa hỗ trợ mua mục này" | minor | 12 | open | `ws_verify.txt [62]` error 42000; `zzz_shop.js:55` |
| 63 | Săn Bắt (rơi đồ) | Mọi trận Săn Bắt rơi **0 món** (box tính `chapterId-40000` = 15041) | major | 7 | fixed bb56ed35 | `t4a_chapter_box.js`; 55041 → box 40041, 8–15 món |
| 64 | Săn Bắt / Thí Luyện (lượt) | Lượt vô hạn, thời gian hồi không chạy (thiếu `CHAPTER_DIFFICULT_5503/5504`) | major | 4 | open | `ws_verify.txt [64]` DailyInfo thiếu 2 khoá; spec `san_bat_thi_luyen.md` A6 |
| 65 | Thí Luyện (rơi đồ) | Rơi 0 món (box 55001 → 15001 không tồn tại) | major | 7 | fixed bb56ed35 | `t4a_chapter_box.js` |
| 66 | Chinh Phục (rơi đồ) | Rơi 0 món (box 55051 → 15051) | major | 7 | fixed bb56ed35 | `t4a_chapter_box.js` |
| 67 | Ải đặc biệt → Càn quét | Không kiểm 3 sao / vé 40010 / KC / lượt; `allItems` rỗng vì lỗi box | major | 10 | open | `ws_verify.txt [67]` SweepSpecial ải 55041 vẫn trả thưởng; `z_seed_fight.js:144` |
| 68 | Ải đặc biệt (ô càn quét) | `chapters["4"/"5"/"8"] = []` ⇒ `star` undefined, nút càn quét ẩn | minor | 11 | open | `ws_verify.txt [68]` chapters 4:0 5:0 8:0; `z_seed_chapters.js:14-16` |
| 69 | Tranh Bá (mở ải) | Thiếu `npc/npc_lv/npc_name/npc_quality` ⇒ `obj["npc"].split` **TypeError**, chế độ không chơi được | major | 1 | fixed b41fe0b9 | `t4a_open_screens.js`; `shape_audit` |
| 70 | Tranh Bá (rương đợt) | Tự tính `60000+difficult*10+1` ⇒ sai nội dung, rút 3 món thay vì 1, không rơi điểm Tranh Bá | major | 7 | fixed bb56ed35 | `t4a_chapter_box.js` |
| 71 | Tranh Bá (bắt đầu lại / độ khó) | Bắt đầu lại **vô hạn**, chọn được cả độ khó cao nhất (`GetNinjaPassData {}`) | major | 10 | open | `ws_verify.txt [71]` ResetNinjaFight 2 lần OK, GetNinjaPassData={}; `zz_modes.js:89,189` |
| 72 | Tranh Bá (nút Càn quét) | `hasPass3` luôn 0; `SweepNinja` **không có handler** | minor | 8 | open | `ws_verify.txt [72]` hasPass3=0, SweepNinja={}; `zz_modes.js:114` |
| 73 | Tranh Bá → tab Lính | `GetGroupHires` luôn `{hires: []}` ⇒ tab trống, không thuê được | minor | 12 | open | `ws_verify.txt [73]`; `g2.js:47` |
| 74 | Tranh Bá → shop (thiếu điểm) | Báo "Không đủ kim cương" cho mọi `price_type` | minor | 5 | fixed 8bce32c0 (T3q5) | `ws_verify.txt [74]` "Không đủ điểm Tranh Bá" mã 12005 |
| 75 | Nhiệm vụ → Làm mới | Trừ 50.000 vàng/KC mà **nhiệm vụ không đổi**, `gold_refresh_count` hằng 0 | major | 10 | open | `ws_verify.txt [75]` task_id 11011→11011, refresh_count 0; `zzz_charges.js:58-74`, `zzz_tasks.js:53` |
| 76 | Nhiệm vụ → nhận/càn quét | `TaskSweep` không chặn gọi lặp; số món = 1 hằng số (config `task` không có cột số món) | major | 10 | open | `ws_verify.txt [76]` 1 món; config.task cols không có `min_box_drop` |
| 77 | Nhiệm vụ → vào trận | `BeforeTaskFight` = signOnly: **không kiểm `cost_sp`, `limit_heros`, chuỗi nhiệm vụ** | minor | 10 | open | `ws_verify.txt [77]` BeforeTaskFight[15011] (limit_heros=10020) vẫn cấp sign; `z_seed_fight.js:117,145` |
| 78 | Nhiệm vụ Thức Tỉnh | `UpgradeQuality` bỏ qua `need_soul`/`need_fruit`/`need_item` (bậc ≥10) + nhiệm vụ S | major | 10 | open (bằng chứng tĩnh: điều kiện chỉ áp ở bậc ≥10, tài khoản mới không tới được) | `ws_verify.txt [78]`; 11 dòng `hero_quality_up` có điều kiện; `zz_hero.js:49-60` |
| 79 | Nhiệm vụ Thức Tỉnh (tab) | Ninja không có chuỗi S ⇒ màn trống, không nói vì sao | minor | 11 | chấp nhận (không tái hiện: cả 193 ninja trong config đều có `awake_task_ids`; `GetHeroAwakeTasks` trả map 0/1 đúng dạng) | `ws_verify.txt [79]` |
| 80 | Bang hội (mở màn) | `{group:{}}` là truthy ⇒ vào nhầm màn "đã có bang": tên bang undefined, `GroupMembers[undefined]` | blocker | 11 | fixed b41fe0b9 (`null` + lỗi tiếng Việt) | `t4a_open_screens.js`; `shape_audit` |
| 81 | Bang hội → Gia nhập/Tìm bang | `{groups: [], logs: []}` ⇒ tab trống, tìm ID nào cũng "không tồn tại" | major | 12 | open | `ws_verify.txt [81]`; `g1.js:38`, `g4.js:24` |
| 82 | Bang hội → tạo/xin/rời/phân quyền | Cả 7 lệnh báo "chưa có trong bản test local" | major | 12 | open | `ws_verify.txt [82]` CreateGroup error 42000; `zzz_unmodeled.js:12-23` |
| 83 | Bang hội → Lễ bái | `Worship`/`ReceiveWorship`/`GetWorShipGold` báo "chưa có" | major | 12 | open | `ws_verify.txt [83]`; `zzz_unmodeled.js:28-30` |
| 84 | Bang hội → thiết lập/duyệt đơn/nhật ký | `GroupSetting` trả `{}` (báo thành công mà **không lưu**), nhật ký luôn rỗng | major | 12 | open | `ws_verify.txt [84]` GroupSetting={}; `g3.js:23` |
| 85 | Bang hội → HUD tài nguyên | `GetGroupResource.resource` là **object** ⇒ HUD hiện "[object Object]"; không handler nào cộng `group_point` | major | 11 | open | `ws_verify.txt [85]` `resource={}`; `g2.js:50` |
| 86 | Bang hội → Guild chiến | `GroupFightStatus.status = 0` (ngoài 1..5) ⇒ luôn "Đã bỏ mất thời gian tham chiến" | minor | 10 | open | `ws_verify.txt [86]`; `g3.js:34` |
| 87 | Bang hội → đội hình thủ | Bịa 5 hero 10010 lv100; `SetGroupFightLineupEx` báo lỗi ⇒ không sửa được | minor | 12 | open | `ws_verify.txt [87]`; `z_seed_rest.js:19` |
| 88 | Boss liên server | `CrossBossInfo` trả `{}` ⇒ `CrossBossMainView.js:290` **TypeError** | minor | 1 | open (chưa lộ vì cửa vào liên server đã đóng) | `ws_verify.txt [88]` `{}`; `g1.js:63` |
| 89 | Boss / RAID bang | Không đọc `cs_world_boss_rank_box`; RAID không bao giờ sang `replay` | minor | 12 | open (phần RAID replay: chấp nhận theo TASKS_NEXT mục 2) | `ws_verify.txt [89]` CrossBossRank=[], RaidStart="chưa vào phòng Raid"; `z_seed_raid.js:77-82` |
| 90 | Cốt truyện / ải (điều kiện) | `BeforeFight` chỉ kiểm thể lực; `Sweep` không kiểm 3 sao/vé/VIP/lượt (bỏ qua cả `chapter.cd_time` — ải Săn Bắt 55041 có CD 600 s) | major | 10 | open | `ws_verify.txt [90]` Sweep ải 50012 (chưa 3 sao) vẫn trả thưởng; BeforeFight[55041] (lv_limit 14) ok; `z_seed_fight.js:68-121` |
| 91 | Cốt truyện → mua lượt / rương sao | `ResetChapter` báo "chưa có"; rương sao 24/48/72 phụ thuộc thành tựu | major | 12 | open — `ReceiveAchievement` đã sửa (4d3e0293); **`ResetChapter` chưa có** | `ws_verify.txt [91]` error 42000; `ws_verify.txt [96]` PASS |
| 92 | Tháp Thất Lạc / Tháp vô hạn | Mở rương không trừ `TOWER_BOX_*_STONE`, chỉ 1 món (bỏ qua `tower.weight_1..4`/`end_start`); `NoEndSkipLayer` báo "chưa có"; `NoEndTowerRank` rỗng; `refreshTime` 3600 s | major | 10 | open | `ws_verify.txt [92]`; `zz_modes.js:227-233,251-257` |
| 93 | Điểm danh (trao thưởng) | Trao theo **ngày dương lịch**, không theo số lần, không nhân đôi VIP | major | 10 | fixed a734e454 | `t3q4_side_effects.txt`; `zz_events.js:140-151` |
| 94 | Nhiệm vụ ngày (tiến độ) | `PLAYER_DIALY_TASK_*` gán `max(1,amount)` cho mọi nhiệm vụ ⇒ nhận thưởng ngay | major | 4 | fixed a734e454 | `t3q4_side_effects.txt`, `side_effect_audit.txt` |
| 95 | Nhiệm vụ ngày (thưởng) | `TASK_AWARD` thiếu type 3/10 (mất 200 exp đội + 100 exp VIP); khung thể lực 12h không bao giờ đặt | major | 4 | fixed a734e454 | `ws_verify.txt [95]` sp 46→106, cờ `PLAYER_COMPLETE_DAILT_TASK_12_21`; 15 dòng daily_task có award_type 3/10 |
| 96 | Thành tựu | `ReceiveAchievement` báo "chưa có"; `ServerInfo` không nhớ `PLAYER_ACHIEVEMENT_*` | major | 12 | fixed 4d3e0293 | `ws_verify.txt [96]` KC +20, `PLAYER_ACHIEVEMENT_10001=1` |
| 97 | Battle pass | Chỉ cộng gold/sp, bỏ `kind` khác; `season.end` **trượt mỗi lần gọi**; state dùng chung | minor | 4 | open — state nay theo nhân vật + đủ 4 kind (grantActive); **`season.end` vẫn trượt** | `ws_verify.txt [97]` end 1796053048→1796053049; `z_seed_battlepass.js:23` |
| 98 | Đấu trường giới hạn | 8 lệnh `LimitedArena*` **không có handler**; `LimitedArenaInfo` trả `{}` không kèm lỗi (giả thành công) | minor | 12 | open | `ws_verify.txt [98]`; không có trong `rpc_handlers.loadHandlers()` |
| 99 | Đấu trường (xem lại trận) | `ArenaFightReport` **không có handler** ⇒ `ReplayScene` chờ 15 s rồi toast "Kết nối server thất bại!" | minor | 12 | open | `ws_verify.txt [99]`; `ReplayScene.js:709-757` |
| 100 | Đổi tên nhân vật (TJ) | Trùng #25: lệnh trả "thành công" mà không đổi tên/không trừ KC | major | 10 | trùng #25 (fixed 7cebe2bf) | `ws_verify.txt [100]` |
| 101 | Tutorial (bước 13–18) | Tutorial **dừng ở "Nhấp trang bị"** (bước 8); không dạy Thành tựu/Kỹ năng | minor | 2 | cần click (nguyên nhân — thành tựu chưa model — đã sửa 4d3e0293) | `reports/TJ/tj1_73_equip.png`; `journey.js` 35/35 |
| 102 | Intro (nút "Bỏ qua") | Bấm "Bỏ qua" nhảy **qua cả trận tutorial**, mất phần dạy chiến đấu | minor (nghi) | 8 | cần click | `reports/TJ/tj2_03_intro.png`, `tj2_04_after_skip.png` |
| 103 | Intro / Naruto & Cửu Vĩ | Người dùng: "đầu game Naruto cứ hiện Cửu Vĩ"; intro **chạy lại mỗi lần vào** | major | 9 | open — intro lặp đã hết (guide theo nhân vật); **phần Cửu Vĩ/Vĩ thú seed sẵn = #35** | `ws_verify.txt [103]` lastGuideId=8; `ws_verify.txt [35]`; kết luận nền trận = hành vi gốc (`FightScene.changeBackground`) |
| 104 | Toàn màn hình (mạng) | Hộp "Mạng bất thường…"; bấm "Thử lại" **không hồi phục** (phải reload) | minor | 2 | cần click (đường hồi phục đã sửa ở #107: a90f5d1e) | `reports/TJ/tj1_82_rename1.png` |
| 105 | Đội hình ải 1-1 (tutorial) | **Màn hình chết**: không chọn được ninja, nút bắt đầu không ăn, guide kẹt bước 5 | blocker | 2 | fixed 0774fc4e + bdf94e97 | `reports/T4b/t4b_32_lineup_fixed.png`; `t4b_guide_vars.js` |
| 106 | Ninja → Tăng cấp (ô sách EXP) | Bấm ô sách EXP **không phản hồi** (không gửi `UseItem`, không toast) | major | 8 | fixed 234c712e (+ cần click xác nhận — T4b chưa chơi lại) | `reports/T4b.md` mục "Chưa làm"; `UpgradeView.js` listener từng ô |
| 107 | HUD vàng/kim cương (nối lại) | Sau "Thử lại", HUD/model **đứng yên** trong khi DB+ledger đúng | major | 10 | fixed a90f5d1e (+ cần click) | `t4b_reconnect.js` 15/15; `index.js` `sendFullState` |
| 108 | Lên cấp đội (popup) | Không có popup "Lên cấp"/mở khoá tính năng khi về làng | major | 4 | fixed 579a910e (+ cần click) | `Player.pendingLevelUp`; `FightScene.onExit juggler.purge()` |
| 109 | Trận đánh (âm thanh) | Mỗi lần đơn vị chết: 5 request 404 + 2 EXCEPTION audio | minor | 6 | fixed e9bdf682 | `scan_audio_assets.js` (72/125 NPC thiếu file); bước regress `scan_audio_assets` |
| 110 | Đăng ký tài khoản | Nhãn **tiếng Trung "确认密码"** ở ô thứ 3 | minor | 9 | fixed fc4fb071 | `reports/T4b/t4b_40_signup_after.png`; `scan_chinese` |
| 111 | Điểm danh (tự nhận) | Mở màn là **tự nhận** thưởng, lịch ghi "đã điểm danh 31 lần" | major | 10 | trùng #17 (fixed 909f52c5) | `reports/TJ/tj4_06_signin.png`; `ws_verify.txt [17]` |
| 112 | Thành tựu (nhận thưởng) | Bấm nhận thành tựu **chưa đạt điều kiện** hoặc chưa nhận dòng trước (`pre_id`) vẫn nhận được thưởng (client tự ẩn nút, nhưng server không kiểm) | minor | 10 | open | `reports/T10/ws_verify.txt [112]` ReceiveAchievement[10002] (cần qua ải 50012 + đã nhận 10001) = ok, KC 10.000→10.020; `zzz_achievements.js:29-37` chỉ kiểm "đã nhận chưa"; phát hiện khi rà cột config bị bỏ qua |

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
