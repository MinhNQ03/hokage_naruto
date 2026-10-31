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
- **Cách canh cả loại**: HAI bước regress, cùng một loại lỗi:
  - `new_account_audit` (`work/tools/new_account_audit.js`): mọi lệnh đọc, tự liệt kê, mỗi lệnh phải thuộc
    đúng một nhóm `RULES` (có kỳ vọng riêng) hoặc `NOT_OWN`/`UNMODELED` (kèm lý do) → lệnh đọc mới thêm vào mà
    không khai báo sẽ FAIL; kỳ vọng lấy từ `account.md` + `oracle.newAccountState()`, không chép số.
  - `seed_groups_audit` (`work/tools/seed_groups_audit.js`, thêm sau đợt kiểm toán 6 nhóm): 22 lệnh mà
    `new_account_audit` chỉ xếp `NOT_OWN` nay được kiểm LUẬT cụ thể (vd `GoodsInfo.buyCount` phải bằng cột
    config `goods.buy_count`; đội thủ tháp phải là `hero_id` có trong `Config.hero`; `has_pass = 0`;
    `buyedHeroIds` rỗng; `GetNinjaPassData` phải có 2 khoá số). Lỗi đã ghi đặc tả mà chưa sửa nằm trong
    `KNOWN_BUGS` kèm lý do (hiện: `GetNinjaPassData = {}`, `tranh_ba.md:190`) và in nhắc xoá khi đã sửa.
  - `seed_notown` (`work/tools/seed_notown_scan.js --check` + `work/tools/seed_notown_baseline.json`): canh
    **chính chỗ bị miễn kiểm** — gọi 73 lệnh `NOT_OWN` trên tài khoản mới, lọc field "có mùi tiến độ"
    (`is_win|has_pass|star|exp|count|left|rank|lv|wave|layer|status|amount`…), fingerprint `LỆNH:đường.dẫn`
    **không kèm giá trị** (nên không phụ thuộc giờ/id) — mục MỚI = FAIL, mục hết = in `FIXED`. Baseline 68 mục,
    sinh lại 2 lần cho cùng md5; đã đối chứng âm: cắt baseline còn 5 mục → FAIL "63 mục mới".
  - Bản sửa của tôi cho `seed_groups_audit`: luật `LsvChatHistory` đòi "rỗng" là **dương tính giả** — chat thế
    giới là state CHUNG của `social_store` (người khác nói thì tài khoản mới vẫn thấy); nay chỉ đòi không có
    dòng nào `player_id` = chính mình (`seed_groups/10_seed_groups_audit_after_fix.txt` PASS 21/22 + 1 KNOWN-BUG).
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
- **Regress** `bash work/tools/regress.sh` (MOCK_PORT=8910): **PASS 70 / FAIL 0** (bước `seed_groups_audit` mới
  thêm 1 dòng; lần chạy trên cây code y hệt trước đó PASS 69/0) sau khi kéo `master` mới
  (master thêm `fuzz_audit`, `reward_audit`, `listener_guard` — đều PASS), gồm `delta_audit 115/115`,
  `new_account_audit 137/137`, `side_effect_audit 22/22 dòng qua WS`, `reward_audit 4448 ca`,
  `fuzz_audit 4726 ca`, `isolation_audit 5072 lệnh`, `journey 36/36`, `multi 51/51`, `tests/t1c3_beast`,
  `t1c3_review`, `t3q4_side_effects`, `t5a_isolation 45 PASS`, `load_smoke` 0 lỗi / 0 lệch ledger.
  **Nhiễu môi trường (ghi trung thực)**: (a) ba lần tôi **tự chạy 2 regress song song trên cùng cổng 8910** →
  mock bị restart lẫn nhau, `new_account_audit`/`seed_*`/`side_effect_audit`/`reward_audit` báo "fetch failed"/
  "server đóng socket"; chạy MỘT mình: **PASS 72/0** (`/tmp/regress_t4c_clean.txt`). (b) Lần chạy cuối (sau khi
  sửa tên "Admin"/VIP ở chat) có đúng **1 FAIL**: `tests/t7b_giftcode.js` → "remaining connection slots are
  reserved for roles with the SUPERUSER attribute" = **Postgres của máy bị cạn kết nối** do các job khác đang
  chạy song song; chạy lại test đó một mình: **29/29 PASS**, và mọi bước khác của lần chạy đó đều PASS
  (`PASS: 71 / FAIL: 1`). (c) Một lần (máy chạy song song job khác) có `test:t7b_mail.js` FAIL ("nhận thư toàn server: kim cương +500 — 10000 -> 10000")
  khi máy đang chạy song song job khác + agent kiểm toán; chạy lại **2 lần liền đều 29/29 PASS** và lần regress
  ngay sau đó PASS 70/0 — không liên quan diff này (test thư/admin, không chạm file tôi sửa).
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
`## Sửa thêm trong lúc chờ test nền: `GetNinjaPassData` (việc agent kiểm toán phát hiện)

- **Nguyên nhân**: `handlers/g2.js:55` trả `{}`. Client `ExpeditionAgainView.js:74-84` chặn độ khó 2 khi
  `data["1"] == 0` và độ khó 3 khi `data["2"] == 0`; `undefined == 0` là **false** ⇒ tài khoản MỚI chọn được
  cả độ khó 3 "Tra tấn" dù chưa qua độ khó nào (đã ghi `tranh_ba.md:190`, chưa ai sửa).
- **Sửa** (`handlers/zz_modes.js`, nơi đang giữ state của chế độ): `GetNinjaPassData` trả `{"1":0/1,"2":0/1}`
  theo tiến trình thật — `AfterNinjaFight` ghi `cleared[difficulty] = 1` khi thắng **đợt cuối** (`MAX_WAVE` = 15),
  và `cleared` được giữ khi `resetNinja` (đổi độ khó không xoá tiến trình đã qua). Tài khoản mới = `{0,0}`;
  thắng 15 đợt độ khó 1 → `{1,0}`.
- **Test giữ lại**: `work/tools/tests/t4c_ninja_pass.js` (WS, tài khoản mới → 8 kiểm tra: reply đủ 2 khoá số,
  mới = `{0,0}`, thắng 15 đợt → `{"1":1,"2":0}`, sang độ khó 2 vẫn `{"1":1,"2":0}`) — **PASS**.
  Bước `seed_groups_audit` nay **27/27 sạch, 0 KNOWN-BUG** (đã xoá `GetNinjaPassData` khỏi `KNOWN_BUGS` theo
  đúng cơ chế "sửa xong thì in nhắc xoá"); `delta_audit` 115/115 + 132/132 + 38/38 PASS.

## Sửa thêm: quyền sở hữu ảnh đại diện / khung (việc agent kiểm toán phát hiện)

- **Nguyên nhân**: `handlers/zzz_profile.js` `ChangeIcon` chỉ kiểm `id > 0`; `ChangeFrame` chỉ kiểm id có trong
  config (`item_type 10`). Gọi thẳng: `ChangeIcon [99999]` (không có trong `player_head`) vẫn đặt được,
  `ChangeFrame [21]` (khung SVIP cần VIP 16) và `ChangeFrame [801]` (khung Discord) vẫn nhận với tài khoản
  mới (VIP 8, túi không có khung) ⇒ tài khoản "có" ảnh/khung mà game thật không cho.
- **Luật lấy từ client, không tự đặt**:
  - `ChangeIcon` → `Config.player_head[icon_id]` (`Config.js:1041`): `type1` = sở hữu ninja `hero_id`,
    `type2` = ninja đó ≥ bậc thức tỉnh (`Hero.QUALITY_JUEXING` = 12), `type3` = có vật phẩm `itme_id`
    (`Config.js:1036`); client kiểm đúng 3 điều này ở `MainScene.checkPlayerHead:1354-1398`.
  - `ChangeFrame` → `SelectFrameView.js:26-64`: `quality 1` = theo cấp VIP (`sell_price` là mức VIP cần; khung
    SVIP 21..25 = VIP 16..20), `quality 2` = phải CÓ vật phẩm khung trong túi (sự kiện/Đấu trường/Discord).
- **Sửa** (`zzz_profile.js`): dựng `headCfg` (theo `icon_id`) + `frameCfg`; `ChangeIcon` từ chối ảnh lạ và ảnh
  chưa mở (cho phép gửi lại đúng ảnh đang dùng); `ChangeFrame` từ chối khung chưa đủ VIP / chưa có vật phẩm
  (khung 0 = bỏ khung vẫn được). Tài khoản mới: dùng được ảnh của 3 ninja khởi đầu + khung `10`/`20`
  (`sell_price` 0), không dùng được khung SVIP/sự kiện/Discord.
- **Test**: `tests/t4a_rename.js` (đổi sang ảnh của ninja mình có + thêm 3 kiểm tra: ảnh lạ, ảnh của ninja
  chưa có → bị từ chối, icon giữ nguyên) và `tests/t1c3_review.js` (thêm: khung SVIP khi chưa đủ VIP, khung sự
  kiện chưa có trong túi → bị từ chối). `delta_audit` 115/115+132/132+38/38 vẫn PASS (case `ChangeIcon`
  dùng `10020` là ninja khởi đầu nên hợp lệ).

## Sửa thêm: cứ điểm của CHÍNH mình cũng là dữ liệu mồi (`DugTreasure`)

Quét tĩnh lần cuối các hằng số "cấp/VIP/chiến lực" trong reply handler còn lại đúng một chỗ:
`handlers/zz_modes.js` `DugTreasure` (đặt mỏ Cứ Điểm) trả bản ghi mỏ **của chính người chơi** với
`player_name: p.team_name || "Admin"` (tài khoản chưa đặt tên hiện "Admin"), `player_lv: p.team_lv || 50`,
`fight_value: 200000` và đội thủ `heros: lv 100, quality 7` — tức là màn Cứ Điểm hiện ninja của mình ở
Lv.100 bậc 7. Nay lấy dữ liệu thật: tên rỗng nếu chưa đặt, cấp đội thật, `fight_value` = Σ chiến lực ninja
thủ theo công thức client (`zz_arena.heroPower`, xuất ra để dùng chung) và `heros` = record thật của
`S.heroes`. `new_account_audit` thêm phần 2b kiểm đúng điều này qua WS (`DugTreasure [1, heroIds]`), và
bước `seed_notown`/baseline vẫn canh nhóm reply NPC. Kết quả trên tài khoản mới: tên `""`, lv 1,
chiến lực **428** (= Σ công thức client), đội thủ Lv.1 — không còn 200000/Lv.100.
Ghi chú: lần đầu tôi `module.exports.heroPower` từ `zz_arena.js` để dùng chung — **`fuzz_audit` bắt ngay**
(`FAIL heroPower [{"id":-1,…}] → reply thiếu data`): mọi thứ export từ `handlers/*.js` đều thành **lệnh** trong
bảng `rpc_handlers`. Đã chuyển công thức sang `state.js` (`S.heroPower`) và `fuzz_audit` trở lại 278 lệnh / 0 lỗi.

## Sửa thêm: tên "Admin"/VIP 15 bịa ở các dòng của CHÍNH mình (chat · RAID · vòng quay)

Quét tĩnh vòng 2 (fallback `|| 50`/`|| 15`, chuỗi `"Admin"`, record `lv/quality` bịa) tìm thêm 4 chỗ cùng
loại "tài khoản chưa đặt tên bị mock gọi là Admin":

| Chỗ | Trước | Sau |
|---|---|---|
| `server/social_store.js:21` (`chatRow` — chat thế giới của mình) | `player_name: p.team_name || "Admin"`, `player_lv: … \|\| 50`, `vip_lv: … \|\| 15` | tên rỗng nếu chưa đặt, lv thật, VIP thật |
| `server/handlers_ext.js` `Chat` (bản bị ghi đè, sửa cho khỏi lệ) | `sender_name: "Admin"`, `sender_id: 1`, `vip: 15` | tên/VIP của chính mình, `sender_id` = id nhân vật |
| `server/handlers/z_seed_raid.js:41` (thành viên phòng RAID) | `name: S.attr.team_name \|\| "Admin"` | tên thật (rỗng nếu chưa đặt) |
| `server/handlers/zz_events.js:189` (nhật ký vòng quay) | `player_name: "Admin"` | tên thật |
| `server/handlers/zz_arena.js:42` (hàng của mình) | `player_lv: p.team_lv \|\| 50` | `\|\| 1` |

`new_account_audit` thêm phần **2c**: gửi `LsvChatSend` rồi kiểm dòng chat của chính mình (tên không phải
"Admin", lv 1, VIP đúng của tài khoản) — kết quả: "tên thật, lv 1, VIP 8".

## Chưa làm / nghi ngờ` của báo cáo này (học viện 5 khoá, RAID 10 chìa, hạng đấu trường 6, quỹ bang 5000).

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
- **Canh tự động cho đúng 6 nhóm này** (phần `new_account_audit` chưa phủ): `work/tools/seed_groups_audit.js`
  — 22 lệnh đọc (bang hội mẫu, `GetTowerLayer`, `GetNinjaPassData`, `TreasureInfo`, `BattleInfo`,
  `NoEndTowerRank`, `GetChapterPerDayCountMulti`, `GoodsInfo`, `Goods2Crit`, `GetSoulShopInfo`, `LuckyInfo`,
  `ChatMessage`, `LsvChatHistory`), mỗi lệnh một luật bám đặc tả: `buyCount` phải bằng cột config
  `goods.buy_count`, đội thủ tháp phải là `hero_id` có trong config, `GuildGrowthInfo` không được có cống
  hiến/lượt góp, `GetNinjaPassData` phải có 2 khoá số (client so `== 0`). Đã thêm bước
  `seed_groups_audit` vào `work/tools/regress.sh` (sau `new_account_audit`). Chạy thật trên mock riêng:
  **PASS — 21/22 lệnh sạch, 1 KNOWN-BUG** (`seed_groups/10_seed_groups_audit_8912.txt`). `GetNinjaPassData`
  = `{}` (`handlers/g2.js:55`) nằm trong `KNOWN_BUGS` của script vì đã ghi `tranh_ba.md:190`; khi ai sửa nó
  trả `{"1":0,"2":0}` thì script in "nay đã trả đúng — xoá khỏi KNOWN_BUGS" và luật vẫn canh tiếp.
### Lỗ hổng của chính bộ canh: 74 lệnh `NOT_OWN` bị MIỄN KIỂM

`new_account_audit.js` chia 137 lệnh đọc thành 61 `RULES` (có kỳ vọng) + 74 `NOT_OWN` (**miễn kiểm**, lý do
"NPC/đối thủ/bảng xếp hạng/lịch sử/cấu hình server"). Đợt kiểm toán này soi đúng chỗ miễn kiểm đó:
`work/tools/seed_notown_scan.js` gọi **cả 74 lệnh** trên tài khoản mới rồi lọc field "có mùi tiến độ"
(`is_win/has_pass/star/exp/count/times/left/point/rank/lv/skill/layer/status...`) khác 0/rỗng.

Kết quả (`seed_groups/11_notown_scan_8912.txt`): **12 lệnh có field như vậy**, soi tay từng lệnh:

| lệnh | field khác rỗng | kết luận |
|---|---|---|
| `PlayerDarkArenaInfo` | `def_heros_1..3` = ninja **lv 50, quality 17, skill_1..10_lv 1** | **KHÔNG phải seed**: đây là đội hình **đối thủ NPC** (client gọi `[fighter_id]` khi bấm 1 dòng ở `ShadowRankItemRender.js:45-58`); `DarkArenaRank` = `[]` nên không có dòng nào của chính mình để bấm. Nhưng `handlers/zzz_record_fixes.js:24-27` dùng `Number(params[0]) - 800001 \|\| 0` ⇒ **id lạ rơi về đối thủ #1** thay vì báo lỗi (cùng loại với `GetPlayerInfo` đã sửa) — nên sửa cho id ngoài 800001..800005 |
| `MatchFighters`, `MatcDarkhFighters` | `rank 1..5`, `win_count 10..50` | NPC bảng đấu trường/bóng tối — đúng đặc tả (`dau_truong.md`), không có dòng nào là chính mình |
| `OpponentInfo`, `CsOpponentInfo` | `group.level 5`, `member_count 20` | bang **đối thủ NPC** của bang chiến; tài khoản mới chưa có bang nên chỉ được thấy đối thủ |
| `SearchTreasure`, `TreasureInfo` | `treasure.player_id 900101`, `heros.*.lv 45` | mỏ **NPC** (`kho_bau.md`: đối thủ), màn Cứ Điểm khoá ở Lv30 |
| `GetTowerLayer` | `layer.layer`, `heros.*.lv 22` | đội thủ NPC của tầng tháp; `has_pass = 0` |
| `LuckyInfo` | `items.9101.*` | định nghĩa vòng quay do mock tự chế (`lucky_wheel.md:34`) |
| `GoodsInfo` | `goods.*.buy_count` | **cột config**, không phải số lần đã mua |
| `GuildGrowthInfo` | `level 1`, `donations.*.left` | `left` = `limit` (chưa góp); quỹ 5.000 là quỹ server (`bang_hoi.md:160`) |
| `ServerInfo` | `playerInfo.ARENA_BEAST_RANK 6` | hạng đấu trường hiện tại của mock (đã có RULES riêng) |

⇒ **Không có seed mới nào ẩn trong danh sách miễn kiểm.** 5 lệnh có dữ liệu gắn với người chơi/NPC trong
bảng trên nay được canh bằng luật riêng trong `seed_groups_audit.js` (`PlayerDarkArenaInfo`,
`MatcDarkhFighters`, `MatchFighters`, `OpponentInfo`, `ServerInfo`) — chạy lại: **PASS 26/27 lệnh sạch,
1 KNOWN-BUG** (`seed_groups/12_seed_groups_audit_v2_8912.txt`).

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
- **Đã sửa luôn (cùng họ với `GetPlayerInfo`):** `handlers/zzz_record_fixes.js` `PlayerDarkArenaInfo` tính
  `Number(params[0]) - 800001 || 0` nên id lạ (`[1]`, `[999999]`, `[]`) rơi về **đối thủ #1** — trả dữ liệu bịa
  cho id không tồn tại. Nay id ngoài 800001..800005 → lỗi "Không tìm thấy đối thủ này". Kéo theo: `delta_audit`
  gọi lệnh này trong `READ_ONLY` dạng `{cmd, params:[800001]}` (như `Hero`), `new_account_audit` chuyển nó từ
  `NOT_OWN` sang `RULES` (kiểm đội hình đối thủ là `hero_id` có trong config), `seed_groups_audit` cập nhật ghi chú.
- Chrome/static client của job đã dừng; mock của job (8910) và mock của agent kiểm toán (8912) đã dừng;
  không đụng 8899/8890/8080.
