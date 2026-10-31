# T4c — "dữ liệu mồi/seed của mock cũ còn sót" (đầu game Naruto được Cửu Vĩ)

Nhánh: `task/T4c-seed-leftovers` (tách từ `master` `37c8fc3`; đã `git pull --no-rebase main master` →
merge `b459a20`, master có thêm T3q1/T3q7: `fuzz_audit`, `reward_audit`, `listener_guard`)
Môi trường: `MOCK_PORT=8910`, `PGDATABASE=ninja_test`, `PGOPTIONS="-c search_path=j14,public"`, client riêng
`work/tools/static_client.js` cổng 8090 → mock 8910, Chrome `player.js` cổng 9337.

## Đã làm

### 1. Lỗi người chơi báo: "đầu game Naruto cứ được Cửu Vĩ"

- **Nguyên nhân gốc**: `work/server/beast_store.js:18-20` — `S.miscGet("beasts", () => ({10020: 9 vĩ thú}))`
  mở sẵn **cả 9 vĩ thú** cho Naruto (10020) trên MỌI tài khoản mới (dữ liệu mồi của mock cũ, bug #35/#52).
  Hệ quả trên UI: thẻ ninja ở màn đội hình vẽ `Tails.TAILS_NUM[số vĩ thú]` = `TAILS_NUM[9]` = **"Cửu"**
  (`modules/map/FightArmyHeroItem.js:30-46`), màn Vĩ thú in `LANSTR.PartnerMain_openall` = "Đã mở toàn bộ"
  (`modules/ninjas/PartnerMain.js:386-395`).
- **Sửa**:
  - `work/server/beast_store.js:22` — tài khoản mới: `beasts = {}` (không ninja nào có vĩ thú).
  - `work/server/beast_store.js:24-38` — `soulNeeded(n)` đọc `global_var.BEAST_UNLOCK_NEED_SOUL`
    (20,40,…,180) và `unlockBeasts(heroId)` chỉ mở **con kế tiếp** (lv 1, exp 0), trả `null` khi đủ 9.
  - `work/server/handlers/zz_fix_lists.js:63-76` — `UnlockBreast [heroId]` theo đúng luật `beast.md`:
    ninja phải thuộc tài khoản, đã đủ 9 → "Đã mở toàn bộ Vĩ thú", thiếu hồn → lỗi tiếng Việt
    "Cần N hồn của ninja…", đủ hồn → mở 1 con + push `Beast`. Hồn = vật phẩm `item_type = 2`,
    `merge_id = hero id` (cùng nguồn client `gamePlayer.findSoulNum`); **không trừ hồn** (client đọc lại
    cùng số hồn và so với mốc kế tiếp — `TailsUpgrade.js:509-511`, không có config nào nói trừ).
  - `work/server/handlers/zz_fix_lists.js:78` — `Beast` (tên lệnh trùng push) nay **chỉ đọc**; trước đây
    gửi lệnh này là mở khoá sạch 9 con (một đường "xin" vĩ thú miễn phí).
- **Test/audit cập nhật theo luật mới**: `tests/t1c3_beast.js`, `tests/t1c3_review.js`,
  `tests/t3q4_side_effects.js`, `tests/t5a_isolation.js`, `tools/delta_audit.js` (case `UnlockBreast` cấp
  20 hồn trước), `tools/side_effect_audit.js` (`ensureBeast()` mua hồn rồi mở), `docs/game_spec/beast.md`.

### 2. Quét CẢ LOẠI "seed còn sót" — mọi chỗ handler/store dựng giá trị mặc định

Công cụ mới `work/tools/new_account_audit.js` (bước regress `new_account_audit`): tạo tài khoản mới rồi gọi
**mọi lệnh đọc trạng thái** (tự liệt kê = `READ_ONLY` của `delta_audit` + mọi handler `Get*`/`*Info`/`*List`
trong `server/rpc_handlers.js` — **137 lệnh**), so với `account.md`/`beast.md`/`oracle.newAccountState()`;
lệnh chưa phân loại = FAIL. Thêm **21 lệnh đọc CẦN THAM SỐ** (gọi `Hero` cho từng ninja khởi đầu, `Item`/`Equip`
cho từng vật phẩm/nhẫn trong túi và cho 1 id KHÔNG có trong túi, `NinjaTool` cho 1 id bất kỳ, `ShopInfo` cho
**cả 9 loại shop** và `DailyGet` cho 4 bộ đếm lượt mua goods2) vì gọi với `[]` thì các handler đó trả 0 (hoặc chỉ
shop loại 1) nên seed "thừa vật phẩm / đã mua lượt" sẽ lọt; đã chứng minh bắt được bằng cách cố tình cho
`Item` trả `amount+1` → audit FAIL 4 dòng (`Item [10010]`, `[10020]`, `[30601]`, `[10]`), rồi hoàn tác.
Riêng phần Vĩ thú nó chạy luật mở khoá qua WS (0 hồn → từ chối; 20 hồn → đúng
1 con; con thứ 2 cần 40 → từ chối).

Kết quả quét (bằng chứng: `reports/T4c/new_account_audit_before.txt` = **16 FAIL** trên code cũ):

| Thể hiện (seed còn sót) | Tầng | Đúng/Sai | Sửa ở |
|---|---|---|---|
| `BeastInfo`/`Beast`: Naruto có 9 vĩ thú ngay | server state (`beast_store`) | **sai** | `beast_store.js:22,24-38` |
| `UnlockBreast`: mở 9 con không cần hồn, không cần sở hữu ninja | server handler | **sai** | `zz_fix_lists.js:63-78` |
| `ChapterInfo`: ải tutorial 50001 ghi `star: 3` ("đã 3 sao") | server handler | **sai** | `z_seed_chapters.js:12`, `zzz_record_fixes.js:40` |
| `DarkArenaInfo`/`CrossArenaInfo`/`CrossDarkArenaInfo`: `rank.def_heros_1..3` = 5 ninja 10010 cấp 100 — đây là **đội hình thủ của CHÍNH người chơi** (`ShadowView.js:107-183`) | server handler | **sai** | `z_seed_rest.js:6-13,25-27` |
| `SetArenaLineup`/`SetDarkArenaLineup` bỏ 2/3 cột client gửi (đội hình lưu sai) | server handler | **sai** | `z_seed_social.js:10-15,67-68` |
| `GetHeroLineup`/`GetGroupLinuUp`: bịa 5 ninja cấp 100 không có trong tài khoản (bug #8x, `bang_hoi.md`) | server handler | **sai** | `z_seed_rest.js:23-24` |
| `GetPlayerInfo`: trả hồ sơ "admin" cấp 50 / VIP 15 cho MỌI id | server handler | **sai** | `g3.js:8-20` |
| `ArenaRank` hàng của chính mình: `fight_value: 120000` cứng (chiến lực ảo) | server handler | **sai** | `zz_arena.js:33-50` |
| `Get`/`MidnightGet` `LAST_RECHARGE_TIME` = "hôm qua" (coi như vừa nạp) | server state | **sai** | `zz_events.js:160` |
| `GetPlayerId` = 1 cho mọi nhân vật (chat/danh sách đen) | server handler | **sai** | `z_seed_chapters.js:25`, `g3.js:7` |
| Vĩ thú / Bát Môn / bí kíp / ninja tool / VIP / thẻ tháng / đã nạp / avatar / túi / ninja / vài chục bộ đếm | đọc qua WS | **đúng** (không đổi) | xem bảng dưới |

Đã kiểm và **đúng** (không sửa, audit canh tiếp): `PlayerInfo.player_attr` (team_lv 1, exp 0, VIP 8,
vàng 1.000.000, KC 10.000, thể lực 60/60, `had_recharge_gift 0`, `card_time 0`, `is_card_forever 0`,
icon = ninja đầu), `BagInfo` (= `starter.json`: 2 sách EXP, `30601`×2, 12 nhẫn thuật ×30, `ninja_tools {}`),
`GetHeros` (đúng 3 ninja lv 1, quality thấp nhất, không trang bị/tool/kỹ năng 2-12), `GetSecrets`/`Secret` {},
`MessageInfo` [], `BlackList` [], `PlayerGroupInfo` `{null,null}`, `GroupMembers` [], `GetPlayerHires` [],
`PlayerTowerInfo` tầng 1, `NoEndTowerInfo` 0, `PlayerLuckyInfo` 0, `SignInInfo` [], `SkillUpgradeInfo` ≤ trần
VIP, `DailyInfo` mọi bộ đếm 0, `ShopInfo` chưa mua ô nào, `BattlePassInfo` cấp 1/xp 0, `RaidInfo` không phòng.

Cố ý **giữ nguyên** (có ghi chú trong code, không phải seed của tài khoản mới):
- Học viện `school_1..5` (`zz_modes.js:46-52`): `hoc_vien.md` ghi ô 1 luôn có khoá (mock 1101) và ô 2..5 "phụ
  thuộc server"; mock **chưa có lệnh mở khoá mới** nên bỏ 4 ô làm màn Học viện chỉ còn 1 thẻ. Audit chỉ kiểm
  mọi id khoá đều có trong `config.school`.
- `RaidInfo.keyCount = 10` (`boss.md`: tài khoản mới thấy 10 chìa khoá RAID), hạng đấu trường 6
  (`state.js`: bảng có 5 NPC + người chơi), `GuildGrowthInfo` fund 5000 (`bang_hoi.md`: số mock tự đặt, màn
  khoá cấp 30), dữ liệu **đối thủ/NPC** (`MatchFighters`, `ArenaRank` NPC, `PlayerDarkArenaInfo`,
  `SearchTreasure`, `GetTowerLayer`).

## Loại lỗi

- **Loại**: "Dữ liệu mồi/seed của mock cũ còn sót làm tài khoản MỚI có sẵn thứ mà game thật không cho" —
  hành vi người chơi thấy: mở game lần đầu đã có vĩ thú/ải đã qua/đội hình ninja cấp 100/đã nạp/chiến lực
  cao, tức là trạng thái khởi đầu không còn là trạng thái của người mới.
- **Các tầng có thể gây ra**: (1) state khởi đầu `state.js makeState()`; (2) giá trị mặc định lazily trong
  store/`S.miscGet(key, () => …)`; (3) handler trả hằng số/canned list thay vì đọc state nhân vật;
  (4) handler đọc-trạng-thái lại **ghi** state (side effect khi xem); (5) handler trả state của người
  khác/admin; (6) hằng số id người chơi; (7) giá trị "đã làm rồi" (đã nạp/đã điểm danh/đã mở).
- **Cách canh cả loại**: bước regress `new_account_audit` (mọi lệnh đọc, tự liệt kê, mỗi lệnh phải thuộc
  đúng một nhóm `RULES` (có kỳ vọng riêng) hoặc `NOT_OWN`/`UNMODELED` (kèm lý do)) → lệnh đọc mới thêm vào
  mà không khai báo sẽ FAIL, và mọi kỳ vọng lấy từ `account.md` + `oracle.newAccountState()`, không chép số.
- **Bảng thể hiện**: xem mục "Đã làm" số 2 (11 dòng sai / 10 nhóm đúng / 5 nhóm cố ý giữ).

## Bằng chứng

- **Audit trước khi sửa** (`reports/T4c/new_account_audit_before.txt`): `new_account_audit: 16 FAIL`
  (`FAIL BeastInfo — Beasts={"10020":[…9 con…]}`, `FAIL ChapterInfo — 50001 star=3`,
  `FAIL DarkArenaInfo — rank.def_heros_1 có sẵn đội hình thủ…`, `FAIL mở Vĩ thú khi chưa có hồn — …thành công`…).
- **Audit sau khi sửa** (`reports/T4c/new_account_audit_after.txt`):
  ```
  đã gọi 137/137 lệnh đọc trạng thái (61 lệnh có kỳ vọng riêng, 74 lệnh dữ liệu NPC/cấu hình)
  đã gọi 34/34 lệnh đọc CẦN THAM SỐ (từng ninja, từng vật phẩm/nhẫn trong túi, cả 9 loại shop)
  ok   mở Vĩ thú khi chưa có hồn — "Cần 20 hồn của ninja để mở Vĩ thú này (đang có 0)"
  ok   mở Vĩ thú với 20 hồn — mở 1 vĩ thú
  ok   mở Vĩ thú thứ 2 khi chỉ còn 20 hồn (cần 40) — "Cần 40 hồn … (đang có 20)"
  new_account_audit: PASS — tài khoản mới không có seed nào
  ```
- **Regress** `bash work/tools/regress.sh` (MOCK_PORT=8910): **PASS 69 / FAIL 0** sau khi kéo `master` mới
  (master thêm `fuzz_audit`, `reward_audit`, `listener_guard` — đều PASS), gồm `delta_audit 115/115`,
  `new_account_audit 137/137`, `side_effect_audit 22/22 dòng qua WS`, `reward_audit 4448 ca`,
  `fuzz_audit 4726 ca`, `isolation_audit 5072 lệnh`, `journey 36/36`, `multi 51/51`, `tests/t1c3_beast`,
  `t1c3_review`, `t3q4_side_effects`, `t5a_isolation 45 PASS`, `load_smoke` 0 lỗi / 0 lệch ledger.
- **CLICK THẬT** (`player.js` 9337 + client riêng 8090 → mock 8910), tài khoản mới `t4c_play_1981`:
  đăng ký → intro → trận tutorial → mở rương đồng (Tenten) → lượt miễn phí (Naruto) → bản đồ → ải 1-1 →
  **màn đội hình**, rồi màn **Vĩ thú** của Naruto:
  - `reports/T4c/pt03_doi_hinh_ai1_1_naruto_khong_nhan_Cuu.png` — màn "Chọn Ninja xuất chiến" ải 1-1
    (4 thẻ Naruto/Sasuke/Sakura/Tenten, mỗi thẻ chỉ có nhãn cấp "1", **không còn nhãn "Cửu"**).
  - `reports/T4c/pt03_crop_the_ninja.png` — phóng to 4 thẻ: góc dưới-phải thẻ trống (trước đây là "Cửu").
  - `reports/T4c/pt05_vi_thu_naruto_chua_mo.png` + `pt05_crop_9_o_vi_thu.png` — màn Vĩ thú của Naruto:
    9 ô đều **khoá**, "Hồn 10/20", "Nhất Vĩ — Chưa mở — Dùng Hồn mở khóa Vĩ Thú" (**không còn "Đã mở toàn bộ"**).
  - `reports/T4c/pt04_vi_thu_sakura_chua_mo.png` — màn Vĩ thú của Sakura: cũng 9 ô khoá, "Hồn 0/20".
  - Bấm "Giải ấn" khi mới có 10/20 hồn → toast **"Không đủ hồn"** (client chặn trước khi gửi; server cũng
    từ chối — xem `new_account_audit`).
  - HUD lúc đó: vàng 1.000.000 → 1.001.500 (thắng ải 1-1: 500×3 cho 3 sao lần đầu), KC 10.000, thể lực 60/60,
    cấp đội 1 — không có gì "cho sẵn".
- Ảnh/log của lần chạy regress: `work/tools/reports/regress_latest.txt`.

## Quét thêm 6 nhóm (agent kiểm toán độc lập, mock riêng 8912/schema j16 — không đụng 8910/8899/8890/8080)

Để không bỏ sót cùng loại lỗi, một agent thứ hai quét các nhóm chưa nằm trong `new_account_audit`:
Bát Môn + bí kíp · ninja tool + kỹ năng + điểm kỹ năng · avatar/khung/danh hiệu · thư/bạn bè/bang hội ·
tháp/ải/chiến dịch/học viện/RAID · lượt mua/bộ đếm/điểm danh/vòng quay. Kết quả (reply thật trên tài khoản mới):

| Nhóm | Reply thật | Kết luận |
|---|---|---|
| Bát Môn + bí kíp | hero `10020`: `lv 1, quality 1, has_awake 0, skill_1_lv 1, skill_2..12_lv 0`, **không có field `bagate_level`** (client `baseModel/Hero.js:50` mặc định 0); `{"secrets":[]}`, `{"secret":{}}`, `{"heroId":0}` | **sạch** |
| Ninja tool + kỹ năng | `ninja_tools:{}`, `NinjaTool[10070] = {"amount":0}`, `SkillUpgradeInfo {"leftCount":53}` = đúng trần VIP 8 | **sạch** (khớp `hero_growth.md:69`) |
| Avatar / khung / danh hiệu | `icon: 10020`; **không có field `frame`/`title`** (client `Player.js:658` tự tính `floor(icon/100000)`) | **sạch về seed**; xem lỗ hổng ở "Chưa làm" |
| Thư / bạn bè / bang hội | `messages:[]`, `ReadMessage` → lỗi "Thư không tồn tại", `groups/logs:[]`, `{group:null,playerGroup:null}`, `members:[]`, `hires:[]`, `GetGroupLinuUp {"heros":"[]"}`, `GuildGrowthInfo {level 1, fund 5000, contribution 0}` | **sạch** (fund 5.000 đã ghi `bang_hoi.md:160`, màn bang khoá < Lv30) |
| Tháp / ải / chiến dịch / học viện | `PlayerTowerInfo cur_layer 1`, `GetTowerLayer[1] has_pass 0`, `NoEndTowerInfo layer 0`, `ChapterInfo 50001 star 0`, `todayCount 0`, `NinjaFightInfo wave 1/is_win 0`; **`school_1..5 = 1101..1501` + `school_2..5_expire_time = now+7200`**; **`RaidInfo keyCount 10`** | 2 preset **đã ghi đặc tả** (`hoc_vien.md`, `boss.md`) — giữ, xem bảng "cố ý giữ nguyên" ở trên |
| Lượt mua / bộ đếm / điểm danh / vòng quay | `DailyGet value 0`; `DailyInfo` 29 khoá, chỉ `ARENA_BEAST_RANK:6`; `ShopInfo[1,2,3,9]` mọi ô = 1 (còn bán); `GoodsInfo.buyCount` = cột config `goods.buy_count`; `PlayerLuckyInfo` toàn 0; `LuckyLogs logs:[]`; `SignInInfo days:[]`; `TaskInfo today_count 0, total_count 2` (độ dài chuỗi nhiệm vụ) | **sạch** (3 nhóm này nay được `new_account_audit` kiểm định kỳ: cả 9 loại shop + 4 bộ đếm goods2) |

## Kiểm toán bổ sung (agent con): 6 NHÓM "seed còn sót" chưa ai kiểm kỹ

Môi trường riêng của đợt kiểm này: `MOCK_PORT=8912`, `PGDATABASE=ninja_test`,
`PGOPTIONS="-c search_path=j16,public"`, `MOCK_TEST=1` (cổng 8911 đã bị job khác chiếm — **không** đụng
8911/8910/8899/8890/8080). Tài khoản mới tạo thật (`audit_j16_*`), gọi ~55 lệnh đọc, reply lưu nguyên văn
trong `work/tools/reports/T4c/seed_groups/`. Script: `work/tools/seed_groups_probe.js`
(`MOCK_PORT=8912 node work/tools/seed_groups_probe.js GetHeros "Secret:[10020]" > out.json`).

### Đã làm — kết quả từng nhóm

| nhóm | lệnh đã gọi | reply thật (rút gọn) | kết luận |
|---|---|---|---|
| 1. Bát Môn + bí kíp | `GetHeros`, `GetSecrets`, `Secret`, `Hero2Soul` | hero 10020: `lv:1, quality:1, has_awake:0, ninja_tool_1..6:0, skill_1_lv:1, skill_2..12_lv:0`, **không có field `bagate_level`** (client `baseModel/Hero.js:50` default 0); `{"secrets":[]}`; `{"secret":{}}`; `{"heroId":0}` | **SẠCH** |
| 2. Ninja tool + kỹ năng | `BagInfo`, `NinjaTool`, `SkillUpgradeInfo` | `ninja_tools:{}`; `{"ninja_tool":{"ninja_tool_id":10070,"amount":0}}`; `{"leftCount":53,"lastTime":…}` = đúng trần VIP8 `50+8−5` (`hero_growth.md` mục 1) | **SẠCH** (điểm kỹ năng khởi đầu = trần; config không có giá trị đầu → xem "Chưa làm") |
| 3. Avatar / khung / danh hiệu | `PlayerInfo`, `ChangeFrame`, `ChangeIcon` | `icon:10020`, **không có field `frame`/`title`**; `Player.js:658` `getFrame = floor(icon/100000) = 0`; chat/aboard không đọc `title` | **SẠCH** (kèm lỗ hổng kiểm tra ở dưới) |
| 4. Thư / bạn / bang hội | `MessageInfo`, `ReadMessage`, `BestMatchGroups`, `SearchGroup`, `PlayerGroupInfo`, `GroupMembers`, `GetPlayerHires`, `GetGroupHires`, `GetGroupLinuUp`, `GetHeroLineup`, `GuildGrowthInfo` | `{"messages":[]}`; ReadMessage → "Thư không tồn tại"; `{"groups":[],"logs":[]}`; `{"group":null,"playerGroup":null}`; `{"members":[]}`; `hires:[]`; `{"lineup":{"heros":"[]"}}`; `{"lineup":{"def_heros":[]}}`; guild `{level:1, fund:5000, contribution:0}` | **SẠCH** (fund 5.000 đã ghi `bang_hoi.md:160`, màn bang khoá < Lv30) |
| 5. Tháp / ải / chiến dịch / học viện | `PlayerTowerInfo`, `GetTowerLayer`, `NoEndTowerInfo`, `ChapterInfo`, `ChapterCountInfo`, `NinjaFightInfo`, `PlayerSchoolInfo`, `RaidInfo`, `TreasureInfo`, `BattleInfo` | `cur_layer:1, layer.has_pass:0`; `has_pass:0`; `layer:0`; `50001 star:0`; `todayCount:0`; `wave:1, is_win:0`; `school_1..5 = 1101..1501` + `school_2..5_expire_time = now+7200`; `keyCount:10` | **2 SEED đã biết**: đồng hồ học viện (`hoc_vien.md:189/193`), RAID 10 chìa (`boss.md:107`) |
| 6. Lượt mua / bộ đếm / điểm danh / vòng quay | `DailyGet`, `DailyInfo`, `ShopInfo` (4 loại), `GoodsInfo`, `PlayerLuckyInfo`, `LuckyInfo`, `LuckyLogs`, `SignInInfo`, `TaskInfo` | `{"key":"","value":0}`; 29 khoá, chỉ `ARENA_BEAST_RANK:6` (hạng đấu trường, hợp lệ); ShopInfo mọi shop `vals={1}` = "còn bán" (`zzz_shop.js:74`), **không** phải đã mua; `buyCount` = cột config `goods.buy_count` (`g3.js:37`); `{"gold":0,"stone":0,"item":0}`; `{"logs":[]}`; `{"days":[]}`; `{task_id:11011, today_count:0, total_count:2}` (độ dài chuỗi NV) | **SẠCH** |

Kết luận: **không có seed MỚI chưa ai biết** trong 6 nhóm này. Các giá trị "trông như seed" đều rơi vào
(a) config/NPC (khung avatar VIP, `buy_count`, dữ liệu thủ tháp/đối thủ), hoặc (b) 5 mục đã ghi trong
`## Chưa làm / nghi ngờ` của báo cáo này (học viện 5 khoá, RAID 10 chìa, hạng đấu trường 6, quỹ bang 5000).

### Loại lỗi

- **Loại**: tài khoản mới nhận được giá trị mà game thật không cho (seed) — đợt này kiểm 6 nhóm còn lại.
  Bảng thể hiện:

| thể hiện | tầng đã kiểm | đúng/sai | bằng chứng |
|---|---|---|---|
| `bagate_level` (Bát Môn) | handler + reply `GetHeros` + client `Hero.js:50,889` | đúng (0, field vắng mặt) | `seed_groups/01_*.json` |
| `skill_pts` (điểm kỹ năng) | trần `zz_hero.js:14` vs `SkillView.js:10,37` | đúng (53 = trần VIP8) | `seed_groups/01_*.json` |
| ninja tool 6 ô | reply `GetHeros` + `BagInfo.ninja_tools` | đúng (rỗng) | `seed_groups/01_*.json` |
| bí kíp (`secret`/`GetSecrets`) | 3 reply + `secret.md` | đúng (rỗng) | `seed_groups/01_*.json` |
| avatar/khung | `PlayerInfo` + `Player.js:647-670` | đúng (icon=10020, frame 0) | `seed_groups/02_*.json` |
| thư/bạn/bang | 11 reply + `thu.md`, `bang_hoi.md` | đúng (rỗng/null) | `seed_groups/04_*.json`, `05_*.json` |
| tháp/ải/học viện/RAID | 10 reply + `thap.md`, `hoc_vien.md`, `boss.md` | 2 preset đã biết là sai/thiếu | `seed_groups/06_*.json` |
| bộ đếm ngày/điểm danh/vòng quay | 9 reply + `shop.md`, `diem_danh.md`, `lucky_wheel.md` | đúng (0/rỗng, trừ `ARENA_BEAST_RANK`) | `seed_groups/07_*.json` |

- **Lỗ hổng phát hiện thêm (không phải seed, server không tự trả sẵn)**: `handlers/zzz_profile.js:50-64`
  — `ChangeFrame` chỉ kiểm id **có trong config** (item_type 10), không kiểm người chơi **sở hữu** khung;
  `ChangeIcon` chỉ kiểm `id > 0`. Gọi thẳng: `ChangeFrame:[801]` → `{}` rồi `PlayerInfo.icon = 80110020`
  (khung 801-811 là khung **bán qua Discord**, client chỉ hiện khi `gamePlayer.avatar_frame_ids` chứa id đó —
  `SelectFrameView.js:26`), `ChangeFrame:[21]` (khung SVIP, cần VIP 16-20 — client hiện ổ khoá ở
  `SelectFrameView.js:64-70`) cũng nhận, `ChangeIcon:[99999]` (không có trong `player_head`) nhận luôn.
  Bằng chứng `seed_groups/03_*.json`. Sửa: đối chiếu `S.attr.icon`(khung hiện tại)/túi item_type 10/
  `vip_lv` trước khi nhận; hoặc trả lỗi khi id không thuộc `Config.player_head`/khung chưa mở.
- **Thiếu dữ liệu (loại "reply rỗng làm guard `== 0` của client luôn false")**: `GetNinjaPassData` trả `{}`
  (`handlers/g2.js:55`) trong khi client đọc `this._data["1"] == 0` (`ExpeditionAgainView.js:71-84`) ⇒
  `undefined == 0` là **false** ⇒ màn "chiến dịch đánh lại" **cho chọn độ khó 3 "Tra tấn" dù chưa qua độ khó
  nào**. Đã ghi ở `tranh_ba.md:190`, **chưa sửa** (thuộc T4/T3, không phải seed). Trong 6 nhóm đã kiểm,
  các reply rỗng khác đều vô hại: `BattleInfo` `{}` (client chỉ `_battleData = data.data` rồi xin
  `GetGroupFighter` — `JoinWarView.js:77-90`), `GroupSetting` là lệnh **ghi**; `PlayerBagInfo` không tồn tại
  trong cả client và server.

### Bằng chứng

- Reply thật: `work/tools/reports/T4c/seed_groups/01..08_*.json` (mỗi file có `account`, `replies`, `pushes`).
- Lệnh chạy lại (WS, tài khoản mới):
  ```
  cd work/server && export MOCK_PORT=8912 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j16,public" MOCK_TEST=1
  node db/migrate.js && setsid nohup node index.js > server.log 2>&1 < /dev/null &
  cd ../.. && MOCK_PORT=8912 node work/tools/seed_groups_probe.js GetHeros GetSecrets "Secret:[10020]" \
      "NinjaTool:[10070]" BagInfo SkillUpgradeInfo PlayerInfo
  ```
  3–5 dòng kết quả cuối:
  ```
  GetSecrets          => {"secrets":[]}
  Secret:[10020]      => {"secret":{}}
  NinjaTool:[10070]   => {"ninja_tool":{"ninja_tool_id":10070,"amount":0}}
  SkillUpgradeInfo    => {"leftCount":53,"lastTime":1793456036}
  PlayerInfo          => player_attr{icon:10020, vip_lv:8, gold:1000000, stone:10000, sp:60, had_recharge_gift:0}
  ```
- **Đối chiếu bằng canh của repo**, cũng trên mock riêng 8912 + schema `j16`: `MOCK_PORT=8912 node
  work/tools/new_account_audit.js` → **PASS**, "đã gọi 137/137 lệnh đọc trạng thái (61 lệnh có kỳ vọng
  riêng, 74 lệnh dữ liệu NPC/cấu hình)" + "34/34 lệnh đọc CẦN THAM SỐ", 0 FAIL
  (`seed_groups/09_new_account_audit_8912.txt`); `node work/tools/port_audit.js` → PASS (tool mới
  `seed_groups_probe.js` lấy cổng qua `MOCK_PORT`, không cổng cứng).
- Mock riêng đã **dừng** (`curl -s http://127.0.0.1:8912/__shutdown` → `ok`), schema `j16` không dùng chung
  với ai; không ảnh hưởng 8910/8899/8890/8080.

## Chưa làm / nghi ngờ

- `GetPlayerInfo` (bấm tên người nói trong chat) nay **chỉ** trả hồ sơ của chính mình; hỏi id người chơi khác
  trả lỗi "Không tìm thấy người chơi này" vì mock không có state người chơi khác. Muốn đủ thì phải đọc
  `characters` của người khác (T5a) — chưa làm, ghi ở đây để T4/T6 quyết.
- Chưa sửa (đã ghi lý do ở trên, không phải seed của tài khoản mới): học viện 5 khoá mặc định, RAID 10 chìa
  khoá, hạng đấu trường 6, quỹ bang 5000, dữ liệu NPC đối thủ. Nếu Claude muốn "tài khoản mới trắng tuyệt
  đối" cả các mục này thì phải model thêm lệnh mở khoá học viện / mua chìa khoá RAID — việc của task khác.
- `SetArenaLineup` giờ lưu đúng 3 cột như client gửi; riêng đội hình đấu trường thường client chỉ gửi 1 cột
  nên không đổi hành vi. Chưa chơi lại màn Đấu trường bóng tối bằng click để xem đội hình thủ tự điền
  (`SetDarkArenaLineup`) — mới kiểm ở tầng WS/audit (đấu trường bóng tối khoá ở cấp thấp).
- **Lỗ hổng kiểm tra (agent kiểm toán tìm, CHƯA sửa — không phải seed nên không làm trong task này):**
  `handlers/zzz_profile.js:49-64` `ChangeIcon`/`ChangeFrame` không kiểm **quyền sở hữu**: `ChangeIcon [99999]`
  (id không có trong `player_head`) vẫn đặt được avatar (agent kiểm thật); `ChangeFrame [801]`/`[21]` (khung bán
  ngoài game/SVIP) đặt được dù túi không có. Client tự kiểm (`MainScene.checkPlayerHead:1354-1398` theo
  `player_head.type1/2/3`), nên chỉ lộ khi client bị sửa — nhưng server nên là nguồn sự thật. Luật đề xuất:
  `ChangeIcon` chỉ nhận `player_head` có `type1` + sở hữu `hero_id`, hoặc `type2` + quality ≥ `QUALITY_JUEXING`,
  hoặc `type3` + có vật phẩm; `ChangeFrame` chỉ nhận khung đang sở hữu. Khi sửa phải cập nhật
  `tests/t4a_rename.js` (đang dùng avatar của ninja KHÔNG sở hữu) và `delta_audit` case `ChangeIcon`.
- Chrome/static client của job đã dừng; mock của job (8910) và mock của agent kiểm toán (8912) đã dừng;
  không đụng 8899/8890/8080.
