# T4a — người chơi mới chơi được các tính năng CƠ BẢN đúng đặc tả

Nhánh: `task/T4a-basics` (dựa trên T5b: state theo nhân vật trong Postgres, persist sau mỗi lệnh)
Commits: `850fb22` (môi trường) · `7cebe2b` (#25) · `e748db3` (#27) · `5f0fc61` (#22/#28/#29) ·
`86fbd8c` (#42–#45) · `bb56ed3` (#63/#65/#66/#70) · `b41fe0b` (#69/#80/#32) · `c13d1a7` (baseline) · `6aa1926` (#36/#37) · `18f6e0c` (#40)
· `e58e03f` (kéo đặc tả TSa/TSb + oracle + playtest_log từ master)

## Môi trường (bắt buộc, riêng job này)
`MOCK_PORT=8902`, `PGDATABASE=ninja_test`, `PGOPTIONS="-c search_path=j5"`. Chi tiết + cách kiểm:
`work/tools/reports/T4a/env.md`. Có một sửa hạ tầng bắt buộc: `node-postgres` **không** đọc
`PGOPTIONS` (chỉ psql/libpq đọc) ⇒ mọi bảng vẫn rơi vào `public` của `ninja_test` (đụng job khác).
`work/server/db/config.js:22-36` nay truyền `PGOPTIONS` vào tham số `options` của `pg.Pool`, và
`db/migrate.js:8-13` in `schema: j5 (search_path=j5)` để kiểm trước mỗi lần chạy.

## Đã làm (theo thứ tự yêu cầu)

### 1. #25 — đổi thông tin nhân vật trả `ok()` mà không đổi gì
- Nguyên nhân: `work/server/handlers/g1.js:53` `CreateRole: () => ok()`; tên khởi đầu là `"Nhẫn Giả"`
  (`state.js:40`) nên client coi là **đã có tên** → đòi 100 kim cương cho lần đặt tên đầu.
- Sửa: `handlers/zzz_profile.js:29-49` — đổi `team_name` thật (client nhận qua push `PlayerAttr`,
  `index.js:236-240`), miễn phí khi tên rỗng / trừ `CHANGE_NAME_COST_STONE`=100 lần sau, chặn
  12000 (rỗng/ký tự cấm/>15 ký tự), 12001 (trùng — danh bạ tên theo server ở `db/characters.js:63-98`),
  12002 (thiếu KC). `state.js:40` đổi tên mặc định thành rỗng; `handlers/zz_arena.js:33` thôi tự hiện
  "Admin" khi chưa đặt tên.
- Quét cùng loại: `grep Change(Icon|Frame)|CreateRole` — 3 lệnh đổi thông tin nhân vật duy nhất;
  `ChangeIcon`/`ChangeFrame` đã đổi thật (`zzz_profile.js:50-62`), chuyển từ EXEMPT sang case có kiểm
  delta thật (`delta_audit.js`).

### 2. #27/#28 — exp ninja kẹt ở `upg_exp-1`, tài khoản mới không có sách EXP
- Nguyên nhân: `state.js` kẹp `exp = upg_exp - 1` ở trần cấp, trong khi client coi "đầy" khi
  `exp >= upg_exp` (`UpgradeView.js:382,418-424`) ⇒ mỗi lần dùng sách mất 1 sách mà không đổi gì.
- Sửa: `state.js:245-252` kẹp đúng `heroLevels[lv].upg_exp`, giữ vòng lặp nhiều cấp và trần
  `max(HERO_UPGRADE_LIMIT, team_lv)`. Kỳ vọng lấy từ `oracle.expectedHeroLevelAfterExp`.
- #28 (sách EXP khởi đầu) nằm ở mục 3 vì cùng nguồn state khởi đầu.

### 3. #22/#29 — trạng thái khởi đầu phải giống hệt nhau và khớp game thật
- Nguyên nhân: seed đọc thẳng `global_var.INIT_*` (`state.js` cũ): 1 ninja Rock Lee 10070, 6 nhẫn ×1,
  0 vật phẩm — khác ảnh game thật (`real_ninja_list.png`, `real_bag_all.png`); và không có chỗ nào ghi
  "đây là nguồn duy nhất".
- Sửa: một khối `STARTER_*` duy nhất trong `state.js:104-124` (ninja Naruto/Sasuke/Sakura Lv.1; 2 sách
  EXP `10010`+`10020`; 12 nhẫn thuật id thấp nhất ×30), dùng ở `state.js:152-166`. Tiền/cấp/thể lực/VIP
  vẫn theo `INIT_*` (KHÔNG lấy tiền của tài khoản thật trong ảnh). `oracle.js` `newAccountState()` +
  `STARTER_*` là kỳ vọng tương ứng; đặc tả `account.md`/`bag.md` cập nhật theo.
- #29 (phần túi khởi đầu): túi nay đủ nhẫn để mặc 6 ô của ninja bậc 1 (test kiểm `LearnEquip` 6 ô).

### 4. #42–#45 — Hoạt động (sự kiện)
- Nguyên nhân: `zz_events.js` tự bịa `kind` 1..4 (không có trong 54 kind của `ACTIVITI_TITLE`) ⇒ client
  dồn 5 sự kiện vào thẻ "Hoạt Động Khác", 4 thẻ chính rỗng; `process` gán sẵn `{9001:7,9002:7,9011:15,
  9021:150000}`; không handler nào tăng `process`; `GetFaceBookUrl` trả `{url:""}` trong khi client đọc
  `facebook_group_url`/`facebook_page_url`.
- Sửa: `server/activity_store.js` (mới) — danh sách 10 sự kiện với kind lấy từ `ACTIVITI_TITLE` (mỗi thẻ
  1–4 có ≥1), tiến độ bắt đầu 0 (types 7 = 1 sau lần đăng nhập đầu), và **một chỗ duy nhất**
  `advance()` (`activity_store.js:117-140`) được `index.js:219-227` gọi sau mỗi lệnh thành công
  (types 5/6 đọc chênh lệch vàng/kim cương, 12 đấu trường, 16/17 mua thể lực/vàng, 19 quay, 20 cướp mỏ,
  21 học viện) và `index.js:284` gọi khi Login. `zz_events.js` chỉ còn đọc/claim qua module này.
  `rpc_handlers.js:32` trả đủ 2 field fanpage.

### 5. #63/#65/#66/#70 — box rơi đồ tự tính bằng `chapterId − 40000`
- Nguyên nhân: `z_seed_fight.js:25` và `zz_modes.js` tự tính box ⇒ ải đặc biệt trỏ box không tồn tại
  (55041→15041 thay vì 40041; 60001→20001 thay vì 60011/60012) ⇒ Săn Bắt/Thí Luyện/Chinh Phục rơi
  0 món, rương Tranh Bá sai nội dung và rút 3 món thay vì 1.
- Sửa: `state.js:272-291` `chapterBoxes/chapterBoxId/drawChapterBox` đọc bảng `chapter_box` (mỗi ải có
  thể có 2–4 rương theo weight); dùng ở `z_seed_fight.js:26`, `zz_modes.js:59,206,251`. Rương Tranh Bá
  nay lấy ải `60000+(độ khó−1)*100+đợt` và số món theo `chapter.min/max_box_drop`.
- Quét cùng loại: `grep -rn "40000|15000|dropsByBox"` — còn đúng 0 công thức id box tự chế (test kiểm
  tĩnh cả thư mục `server/`).

### 6. #69/#80/#32 — màn mở đầu tính năng nhận reply sai DẠNG
- #69: `NinjaFightInfo.fightWaves` thiếu `npc/npc_lv/npc_name/npc_quality` ⇒ `EnemyInforView.js:27`
  `obj["npc"].split` TypeError ngay cú bấm đầu. Sửa: `zz_modes.js:88-108` `npcLineup()` (đội hình địch
  từ `S.NPC_IDS`, cấp theo đợt/độ khó).
- #80: `PlayerGroupInfo` trả `{group:{}, playerGroup:{}}`; client kiểm `if (this._data.playerGroup)`
  (`UnionView.js:46`) và object rỗng là truthy ⇒ vào màn "đã có bang". Sửa: `z_seed_rest.js:33-35` trả
  `null`; `GetGroupInfo` (bang hội chưa model) báo lỗi tiếng Việt thay vì `{group:{}}`
  (`zzz_unmodeled.js`).
- #32: `GoodsInfo` trả `{goods: []}` trong khi client `goodsId.split(";")`/`buyCount.split(",")`
  (`ShopStone.js:344-346`) ⇒ TypeError khi mở tab nạp. Sửa: `g3.js:16-28` ghép từ bảng `goods`.
- Quét cùng loại: `work/tools/shape_audit.js` (mới, bước `shape_audit` trong regress) — với mọi lệnh
  client đọc field, suy dạng cần có **từ chính file client chứa listener** (`.split(` → chuỗi, `.length`/
  `forEach` → mảng, `[khoá động]` → object) + luật "field client kiểm truthiness phải là `null` khi chưa
  có"; gọi 99 lệnh/184 đường dẫn. Chạy thử trên mã CŨ: FAIL 3 (đúng #80), trên mã mới: PASS.

### 7. #36/#37 — dùng/bán vật phẩm trong túi trả thiếu kết quả (làm thêm)
- Nguyên nhân: `z_seed_heroes.js useItem` rơi vào nhánh cuối "tiêu món, trả `items: []`" cho item_type
  9/12 (Quyển tặng sách, Rương nhẫn cụ) ⇒ dùng là mất đồ; ghép mảnh chỉ trừ 1 mảnh, không trừ vàng;
  `SellManyItems` (`zzz_shop.js:114`) bán 1 cái mỗi id trong khi popup bán hiện Σ amount×giá.
- Sửa: `z_seed_heroes.js` — nhánh ghép mảnh theo `equip.forge_amount` + `item.item_com_coin`
  (oracle.compoundNeed), nhánh item_type 9 trao sách mà `item.function` ghi (kèm "(N quyển)"), nhánh
  item_type 12 mở `box_drop[item.add_exp]` (`boxItemUseCount` = 10 cho rương); `zzz_shop.js
  SellManyItems` bán cả stack với tiền = Σ amount × `sell_price`.

### 8. #40 — thể lực không hồi (làm thêm)
- Nguyên nhân: `z_seed_shop.js:43` trả `spTime: NOW()` mỗi lần gọi; client lấy đó làm mốc chu kỳ
  (`MainScene.js:1480,1520`) nên đồng hồ reset liên tục và server không cộng điểm nào.
- Sửa: `state.js staminaNow()` — giữ mốc `spTime` theo nhân vật, mỗi `INTERVAL_SP` giây cộng
  `PER_SP_ADD` tới trần `level[team_lv].init_sp` (oracle.staminaAt), đầy thì `spTime` về hiện tại;
  `SpInfo` trả `{sp, spTime}`. `delta_audit`: `SpInfo` chuyển từ READ_ONLY sang case có delta.

## Loại lỗi
| Loại (hành vi người chơi thấy) | Thể hiện | Tầng đã kiểm | Đúng/sai | Bằng chứng |
|---|---|---|---|---|
| "Đổi thông tin nhân vật báo thành công mà không đổi gì" | CreateRole, ChangeIcon, ChangeFrame | server ghi state → push `PlayerAttr` → client đọc (`Player.js:300-330`) | 3/3 đúng | `tests/t4a_rename.js` (29 PASS), `delta_audit` case CreateRole |
| "Cấp/exp ninja không lên đúng, mất sách vô ích" | addHeroExp (trần cấp), UseItem count, tăng cấp nhanh | công thức exp/trần cấp vs `hero_level`+`HERO_UPGRADE_LIMIT` | đúng ở 1855 tổ hợp | `tests/t4a_hero_exp.js` |
| "Tài khoản mới khác nhau / khác game thật" | 2 tài khoản mới: ninja, túi, tiền, tên | seed 1 nguồn (`STARTER_*`) + ảnh game thật | đúng, 2 tài khoản trùng khít | `tests/t4a_new_account.js` |
| "Hoạt động thiếu sự kiện / tiến độ ảo" | 4 thẻ chính, process, claim, fanpage | config `ACTIVITI_TITLE` → danh sách → hook tiến độ → claim | đúng | `tests/t4a_activities.js` (22 PASS) |
| "Đánh xong không rơi đồ" | 4 chế độ + rương Tranh Bá | `chapter_box` → `box_drop`, số món theo `min/max_box_drop` | đúng với 3862 dòng chapter_box | `tests/t4a_chapter_box.js` |
| "Màn mở đầu văng / vào nhầm màn" | NinjaFightInfo, PlayerGroupInfo, GoodsInfo | dạng field client đọc (split/mảng/truthiness) | 99 lệnh, 184 đường dẫn | `shape_audit` (regress) + `tests/t4a_open_screens.js` |
| "Con số không hồi dù chờ đúng thời gian" | SpInfo (thể lực) | công thức INTERVAL_SP/PER_SP_ADD + trần theo `level` | đúng | `tests/t4a_stamina.js` + `delta_audit` case SpInfo |
| "Dùng/bán món trong túi mà mất đồ, hoặc nhận thiếu tiền" | UseItem (mảnh, type 9, type 12), SellManyItems | giá/thưởng theo `equip.forge_amount`, `item.item_com_coin`, `item.function`, `box_drop`, `sell_price` | đúng (oracle.compoundNeed/sellGold/boxItemUseCount) | `tests/t4a_bag_use.js` |

## Bằng chứng
- Regress (mỗi commit code đều chạy `MOCK_PORT=8902 … bash work/tools/regress.sh` PASS):
  `work/tools/reports/T4a/regress_F3.log` (bản sạch cuối: PASS 35 / FAIL 0), cùng các bản `regress_A..E.log` (chạy trước mỗi commit),
  `shape_audit_before.txt` (mã cũ FAIL 3) và `shape_audit_after.txt` (PASS).
- Test mới giữ lại: `work/tools/tests/t4a_rename.js`, `t4a_hero_exp.js`, `t4a_new_account.js`,
  `t4a_activities.js`, `t4a_chapter_box.js`, `t4a_open_screens.js`, `t4a_bag_use.js`, `t4a_stamina.js` (đều nằm trong regress bước `tests/`).
- Kỳ vọng không tự viết số: dùng `oracle.js` (`newAccountState`, `renameCost`, `expectedHeroLevelAfterExp`,
  `heroLevelCap`, `qualitySlots`, `itemType`), `oracle_modes.js` (`chapterBoxId`, `chapterBoxRewards`,
  `activityKindGroups`, `activityCardOf`, `newAccountProcess`) và lượt cấu hình lấy từ bảng config.
- Ảnh: không có — job này chạy model không đọc được ảnh (`deepseek-flash`); dữ liệu lấy từ ảnh tham
  chiếu qua mô tả bằng chữ đã có trong `playtest_log.md` #21/#22 và `TASKS_NEXT.md` mục "So với game thật".

## Chưa làm / nghi ngờ
- #22 còn **2 món trong ảnh chưa xác định được id** ("1 vật phẩm ×2", "1 vật phẩm tím ×31"): job này
  không đọc được ảnh và không bảng config nào khai báo, nên KHÔNG bịa id. Cần job có vision xác định id.
- #29 mới sửa phần "túi khởi đầu đủ nhẫn"; luật `LearnEquip` theo `hero_quality[hero,bậc].equip_N` và
  điều kiện hồn/vĩ thú/vật phẩm của `UpgradeQuality` vẫn chưa sửa (cần một nhóm "luật config bị bỏ qua").
- Các bug major còn lại trong `playtest_log.md` #26, #30, #31, #46–#49, #60–#62, #75–#78,
  #81–#87 chưa làm (ngoài 6 nhóm ưu tiên của task; #36/#37 và #40 làm thêm).
- `work/tools/tests/t3q2_account_id.js` phải nới `accA > 1` → `accA >= 1`: trên DB test sạch tài khoản
  đầu tiên có id 1 (lỗi env của test cũ, không phải lỗi game).
- Baseline `regress_baseline.json` phải cập nhật 3 mục `…:group/playerGroup`: `null` (dạng ĐÚNG theo
  client) bị `check_paths` coi là "missing" — `shape_audit` mới là bước canh dạng cho các field này.
- Chưa chơi thử bằng trình duyệt/click thật (job code-only, không có vision); mọi kiểm chứng là WS +
  in-process + quét tĩnh theo đúng bước tái hiện trong `playtest_log.md`.
