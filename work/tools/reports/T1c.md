# T1c — HUD vàng/kim cương/cấp không đổi (+ crash TeamLevelUpView, mua/bán/nhận thưởng không trao)

Nhánh: `task/T1c-hud`. Commits: `cf26e20` (không đẩy PlayerAttr trước PlayerInfo), `615f227`
(BuyGoods2/BuyShopGoods/sell + trao thưởng chế độ), `bff425e` (delta_audit + regress chạy `tests/`),
`fc5823f` (báo cáo + ảnh + docs), `fe3d460` + `b1116dc` (mua lượt đấu trường giảm `fightCount` — theo
review), `a3e5559` (`ArenaFight` tính lượt đã đánh + `tests/t1c_arena_buy.js`).
Trước đó trên nhánh: `8ed55eb` (push PlayerAttr phẳng), `1537e9e` (/__shutdown + regress.sh),
`tests/t1c_player_attr.js`.

## Đã làm

### 1. Crash `TeamLevelUpView` khi client chưa khởi tạo (push sai thứ tự)
- Tái hiện được trên trình duyệt (mock cũ): `EXCEPTION TypeError: Cannot read properties of undefined
  (reading 'init_sp') at TeamLevelUpView.js:41 ← Player.js:100` — client nhận `PlayerAttr` khi
  `gamePlayer._last_lv = 0` còn `team_lv` mặc định 1 (`Player.js:22`), nên `1 > 0` → mở popup lên cấp
  với `last_lv = 0` → `Config.level[0]` không có (client build `Config.level[level]`, Config.js:218).
- Nguyên nhân gốc: mock đẩy `PlayerAttr` ngay sau mọi request làm đổi attr, kể cả khi client **chưa** nhận
  reply `PlayerInfo` (hàm `Player.rander` mới là chỗ set `_last_lv`). Server thật không đẩy trước khi
  client khởi tạo xong.
- Sửa: `work/server/index.js:104-110` cờ `ready`, `:131-140` — chưa trả lời `PlayerInfo` thì không đẩy
  `PlayerAttr` (giá trị mới đã nằm trong chính reply `PlayerInfo`, nên không mất dữ liệu). Không sửa client.

### 2. Loại lỗi "hành động phải đổi một con số nhưng con số không đổi/sai lượng"
- `BuyGoods2` (`z_seed_shop.js:20-24`): chỉ `charge()` kim cương, không trao vàng/thể lực/điểm kỹ năng,
  không tăng lượt mua → viết lại ở `work/server/handlers/zzz_shop.js` (nạp sau cùng): trao theo cột
  `value/type` của config, tăng `S.goods2Count`, `DailyGet("PLAYER_GOODS2_COUNT_ID_<id>")` trả số thật
  (giá + giới hạn lượt của client bám đúng cấp đang mua).
- `BuyShopGoods` (`z_seed_shop.js:25-29`): chỉ trừ tiền. `ShopInfo` lại trả key là **id dòng shop**, trong khi
  `ShopItem.ctor` tách key `"<rowId>_<boxDropId>"` và đọc `Config.box_drop[shop.box_id][boxDropId]`
  (`ShopItem.js:25-27`) → với key cũ ra `Config.box_drop[box][NaN]` → vật phẩm không có phần thưởng.
  Sửa ở `zzz_shop.js`: `ShopInfo` phát key `<rowId>_<dropId>` (mỗi dòng bán 1 dòng `box_drop` của pool
  `shop.box_id`, đổi khi làm mới), `BuyShopGoods` trao đúng dòng drop + đánh dấu đã bán.
- `SellItem` / `SellEquip` / `SellManyItems` (`g4.js:27-29` = stub `ok`): không mất vật phẩm, không cộng vàng.
  Sửa ở `zzz_shop.js`: vàng theo `item.sell_price` / `equip.offer_pc` (đúng giá client hiển thị,
  `BagSellPopup.js:61,85`, `Config.js:531`), trừ túi thật.
- Thưởng hiện ra nhưng không vào túi (`zzz_modes.js`): `completeSchool` (dùng cho `SchoolSweep`,
  `CompleteSchoolWithoutFight`, `AfterSchoolFight`), `OpenTowerBox`, `OpenNinjaFightBox`,
  `OpenNoEndTowerBox`, `FiveStar`, `ReviceTreasure`, `AfterPlunderTreasure` → thêm `grantAll()` để cộng
  thật vào túi/attr.
- `TaskSweep` (`g4.js:41`) trả `items:[drop(20001)]` không trao gì (và `TaskInfo` rỗng) → trả lỗi
  "Chưa có nhiệm vụ để quét" thay vì thưởng giả.
- `state.js`: bảng `currency` thêm 12/13/14/15/50 (điểm công hội/âm ảnh/cross, thể lực) để charge đúng
  tiền tệ; thêm `goods2Count` (lượt mua/ngày) và `arena.fight_count` (lượt đấu trường mua bằng KC).
- `zz_arena.js ArenaInfo.fightCount` đọc `S.arena.fight_count`; `zz_hero.js` xuất `addSkillPoints` để
  `BuyGoods2 9101` cộng điểm kỹ năng vào đúng pool `SkillUpgradeInfo.leftCount`.

## Loại lỗi
**Loại 1:** *Hành động người chơi lẽ ra phải đổi một con số (tiền, thể lực, cấp, exp, số vật phẩm, lượt mua)
nhưng con số trên UI không đổi hoặc đổi sai.*
Tầng có thể gây ra: server không đổi state / đổi sai lượng (không theo config) / không đẩy push / push sai
dạng / push sai thứ tự / listener client đọc sai field / UI không vẽ lại / bộ đếm (lượt, CD) không cập nhật.

**Loại 2 (phát sinh khi điều tra):** *Server đẩy một gói làm client chạy vào nhánh UI chưa khởi tạo →
popup lên cấp với `last_lv = 0` → exception, màn hình đứng.* Tầng: thứ tự push của server.

| Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|
| Push `PlayerAttr` dạng phẳng (gold/stone/team_lv ở top) | server push + client `Player.updatePlayer` | đúng | `tests/t1c_player_attr.js` PASS (`gamePlayer.gold 910000 = oldGold - 90000`) |
| Push `PlayerAttr` trước reply `PlayerInfo` | thứ tự push (index.js) | **sai → đã sửa** | `tests/t1c_push_order.js`: bỏ cờ `ready` → FAIL "push trước PlayerInfo: 1"; có cờ → PASS "push trước PlayerInfo: 0" |
| `BuyGoods2 2001` (mua vàng bằng KC) | charge + grant + bộ đếm + push | **sai (charge-only) → đã sửa** | delta_audit PASS `attr.gold +10000, attr.stone -10, _g2_2001 +1`; playtest: HUD vàng 991.500 → 1.001.500, KC 9.800 → 9.790, "Số lần hôm nay đã mua: 1/60", giá cấp sau 20 KC |
| `BuyGoods2 1001` (mua thể lực) | như trên | **sai → đã sửa** | delta_audit PASS `stone -75, sp +75`; playtest ShopSp: sp 129/60 → 219/60, KC 9.715 → 9.625; lượt 1/17, giá cấp sau 90 |
| `BuyGoods2 3001` (lượt đấu trường) | grant + ArenaInfo | **sai → đã sửa** (lần 1 cộng sai nghĩa) | delta_audit PASS `stone -50, _arena_fights -5`: `fightCount` là số lượt **đã đánh** (`PkVo.js:19` "剩余次数", `PkView.js:131` còn lại = `DAILY_FIGHTS − fightCount`) nên mua lượt phải GIẢM nó; case dùng `negativeGain: ["_arena_fights"]` |
| `BuyGoods2 9101` (điểm kỹ năng) | grant vào pool SkillUpgradeInfo | **sai → đã sửa** | delta_audit PASS `stone -20, _skill_points +20` |
| `BuyGoods2 4001..9051` (làm mới shop) | reset danh sách đã bán | đúng (không phải con số) | ngoại lệ trong delta_audit, có lý do |
| `BuyGoods2` type chưa model (9201, 10001, 11001, 12001, 14001, 15001, 17001, 18001, 19001-19004, 20001) | charge + grant | **sai (charge-only) → đã sửa thành lỗi rõ ràng** | delta_audit case `BuyGoods2 [12001]` PASS (lỗi, không đổi gì) — người chơi không mất KC oan |
| `ShopInfo` + `BuyShopGoods` (mua vật phẩm shop) | key `info` + grant + đánh dấu bán | **sai → đã sửa** | delta_audit PASS `attr.gold -50000, equip.20102 +20` (dòng shop 1 bán 20 trang bị theo `box_drop.amount`) |
| `SellItem` | bỏ vật phẩm + `item.sell_price` | **sai (no-op) → đã sửa** | delta_audit PASS `attr.gold +300, item.10010 -1` |
| `SellEquip` | bỏ trang bị + `equip.offer_pc` | **sai (no-op) → đã sửa** | delta_audit PASS `attr.gold +100, equip.20001 -1` |
| `SellManyItems` | bỏ từng vật phẩm + cộng vàng | **sai (no-op) → đã sửa** | delta_audit PASS `attr.gold +300, item.10010 -1` |
| `BuyBox` rương Thiên Đường/Động lực (free + trả phí) | charge + grant | đúng | playtest: rương free không đổi vàng; rương trả phí vàng 1.000.000 → 990.000; rương Động lực KC 10.000 → 9.800; delta_audit `BuyBox [1,1]`, `[2,1]` PASS |
| `UseItem` (sách exp / hồn / mảnh) | trừ vật phẩm + cộng exp/hero | đúng | delta_audit PASS `item.10010 -1, hero.10070.lv +3` |
| `UpgradeSkill` | trừ vàng + cấp kỹ năng + điểm | đúng | delta_audit PASS `attr.gold -500, hero.10070.skill_1 +1, _skill_points -1` |
| `LearnEquip`, `UpgradeQuality` | trang bị vào ô / nâng bậc | đúng | delta_audit PASS (quality +1, 6 ô bị tiêu) |
| `Sweep ải` | thể lực theo `cost_sp` + vàng/exp/drop | đúng | delta_audit PASS `attr.gold +500, attr.sp -6, attr.team_exp +6, equip.20001 +1` |
| `SchoolSweep` / `AfterSchoolFight` / `CompleteSchoolWithoutFight` | trừ tiền + thưởng vào túi | **sai (thưởng không vào túi) → đã sửa** | delta_audit PASS `SchoolSweep [1]` đổi attr/đồ |
| `OpenTowerBox` / `OpenNinjaFightBox` / `OpenNoEndTowerBox` | thưởng vào túi | **sai → đã sửa** (grant) | ngoại lệ có lý do trong delta_audit (cần vượt tầng/thắng wave); code `zz_modes.js` dùng `grantAll` |
| `FiveStar`, `ReviceTreasure`, `AfterPlunderTreasure` | thưởng vào túi | **sai → đã sửa** | delta_audit PASS `FiveStar []` → `equip.20001 +2` |
| `SignIn`, `ReceivedEventAward`, `ReadMessage`, `DailyTaskAward`, `Lucky` | charge (nếu có) + grant | đúng | delta_audit PASS: SignIn `stone +300`; 9001 `gold +200000, stone +300, item +5`; thư 1 `gold +1000000, stone +1000`; Lucky `gold +30000` |
| `TaskSweep` | thưởng giả | **sai → đã sửa thành lỗi** | delta_audit PASS (errorOnly) |
| `BuySoulShopItem` | shop trả rỗng | chưa model | ngoại lệ (lý do ghi trong delta_audit) |
| `UpgradeGem`/`UpgradeSecret`/`UpgradeBaMen`/`UpgradeBeastBy*`/`UpgradeNinjaTool`/`UpgradeTfSkill` | hệ thống chưa model | chưa model | ngoại lệ, có lý do |
| `ReceiveAchievement`/`ReceiveVipGiftBag`/`ReceiveFirstRecharge`/`Worship`/`ReceiveWorship`/`ClearArenaFightCD`/`ResetChapter`/`SendLatern`/`BuyWorldChatCount`/`UseGiftBagCode` | mock chưa có dữ liệu/bộ đếm | chưa model | ngoại lệ, có lý do |
| Cấp đội lên cấp | server `addTeamExp` → push `PlayerAttr` → `TeamLevelUpView` | đúng | playtest: level HUD 1 → 2, sp 320/62, popup "Cấp đội: 1 → 2", **không** exception |
| Push `Item`/`Equip`/`Hero`/`Hero2Soul` | client `updateItem/updateEquip/initUpdate` | đúng | test buybox + playtest (rương trả Tenten/Naruto, đồ vào túi) |

Bước kiểm tự động cho **cả loại**: `work/tools/delta_audit.js` (23 case PASS, 17 SKIP có lý do), chạy trong
`work/tools/regress.sh` (bước `delta_audit`) + `tests/*.js`.

## Bằng chứng
Lệnh chạy (mock 8899 vừa restart):

```
$ node work/tools/delta_audit.js            # exit 0
PASS  BuyGoods2 [2001]  attr.gold +10000, attr.stone -10, _g2_2001 +1
PASS  BuyGoods2 [3001]  attr.stone -50, _arena_fights -5   (fightCount = lượt đã đánh → mua lượt giảm)
PASS  BuyShopGoods "(auto)"  attr.gold -50000, equip.20102 +20
PASS  SellItem [10010,1]  attr.gold +300, item.10010 -1
PASS  Sweep [50011,1,1]  attr.gold +500, attr.sp -6, attr.team_exp +6, equip.20001 +1
delta_audit: 23 PASS, 0 FAIL, 17 SKIP (24 lý do ngoại lệ được ghi)

$ # chứng minh test bắt được lỗi: bỏ phần cộng vàng trong BuyGoods2
FAIL  BuyGoods2 [2001]  — sai lượng: attr.gold đổi 0, config kỳ vọng 10000
FAIL  BuyGoods2 [1001]  — charge-only: chỉ trừ, không cộng gì ({"attr.stone":-75})
# khôi phục → 23 PASS

$ node work/tools/tests/t1c_push_order.js  # exit 0
push sau init: gold = 1010000 | kỳ vọng 1010000 | push trước PlayerInfo: 0 (kỳ vọng 0)
PASS
$ # bỏ cờ ready trong index.js
push sau init: gold = 1030000 | kỳ vọng 1030000 | push trước PlayerInfo: 1 (kỳ vọng 0)
FAIL

$ node work/tools/tests/t1c_player_attr.js  # exit 0
oldGold = 1030000 | PRICE(10x Thiên Đường) = 90000 … gamePlayer.gold = 940000 | kỳ vọng = 940000
PASS

$ bash work/tools/regress.sh                # exit 0
PASS: 15   FAIL: 0   (mock_up, 4 scan, 3 baseline, delta_audit, err_test, buybox, robustness, assets, 2 test)
```

### Playtest bằng `/ui` (tài khoản mới: 1.000.000 vàng, 10.000 KC, Lv.1, 60/60 thể lực; intro + tutorial bằng click thật)

| # | Thao tác thật | Trước | Sau | Kỳ vọng | Kết quả |
|---|---|---|---|---|---|
| 1a | Bí Kíp → Thiên Đường → Mua 1 lần (lần đầu **miễn phí**, box 50013 `open_price 0`) | vàng 1.000.000 / KC 10.000 | vàng 1.000.000 / KC 10.000 | không đổi (free) | đúng |
| 1b | Bí Kíp → Thiên Đường → Mua 1 lần (box 50014, 10.000 vàng) | vàng 1.000.000 | vàng **990.000** | −10.000 (`Config.box[50014].open_price`) | đúng |
| 2 | Bí Kíp → Động lực → Mua 1 lần (box 50024, 200 KC) | KC 10.000 | KC **9.800** | −200 | đúng |
| 3 | Cốt Truyện → ải 1 (`50011`) → xếp đội → đánh, thắng 3 sao lần đầu | vàng 990.000, sp 60/60, exp 0 | vàng **991.500**, sp **54/60**, exp **6** | +500×3 (nhãn "Vàng x 3"), −6 thể lực, +6 exp | đúng (HUD đọc sau khi vào lại: `991,500`, `54/60`) |
| 4 | Lên cấp đội (quét thêm 1 lượt ải 50011 khi client đang mở) | Lv.1, sp 320/60, vàng 1.001.500 | Lv.**2**, sp 320/**62**, vàng **1.002.000**; popup "Cấp đội: 1 → 2" | +1 cấp, trần thể lực 62, +500 vàng, **không exception** | đúng (cách kích hoạt ghi ở "Chưa làm") |
| 5 | (bổ sung) HUD vàng "+" → ShopGold → Mua (10 KC → 10.000 vàng) | vàng 991.500 / KC 9.800 | vàng **1.001.500** / KC **9.790** | +10.000 vàng, −10 KC, lượt 0/60 → 1/60, giá cấp sau 20 | đúng — đây là lỗi người dùng báo |
| 6 | (bổ sung) HUD thể lực "+" → ShopSp → Mua | sp 54/60 / KC 9.790 | sp **129/60** / KC **9.715** | +75 thể lực, −75 KC, lượt 0/17 → 1/17 | đúng |

Ảnh (Claude xem khi review): `work/tools/playtest/t1c_01_hud_before.png` (sp 219/60, KC 9.625),
`work/tools/playtest/t1c_02_hud_after.png` (sp 314/60, KC 9.530 — mua thêm 1 cấp thể lực: +95/−95),
`work/tools/playtest/t1c_03_levelup.png` (popup "Cấp đội: 1 → 2", HUD Lv.2, sp 320/62).

`jq` đã dùng: `.goods2[] | select(.id==2001)`, `.box[] | select(.id==50011 or .id==50013 or .id==50014 or
.id==50021 or .id==50023 or .id==50024)`, `.box_drop[] | select(.box_id==70011)`, `.shop[0:3]`,
`.item[] | select((.sell_price//0) > 0)`, `.global_var[] | select(.k|test("BOX_ID|BRONZE|GOLD_ID|DISCOUNT"))`.

Cập nhật tài liệu: `playtest_log.md` (dòng #5), `QA_REPORT.md`, `CLAUDE.md` (Trạng thái hiện tại).

## Sửa theo review
Review giữa chừng (commit `615f227`) trong `work/tools/reports/T1c.review-pending.md`:

| # | Nhận xét | Đã sửa | Bằng chứng |
|---|---|---|---|
| 1 | `BuyGoods2` type 3 (mua lượt đấu trường) đang `fight_count += n`; client coi `fightCount` là số lượt **đã đánh** (`ArenaLimitedView.js:1124`, `:1141`, `PkFoeItemRender.js:50`) → mua lượt phải **giảm** | commit `fe3d460`: `zzz_shop.js` type 3 → `S.arena.fight_count = Math.max(0, fight_count - n)` (kèm comment giải thích nghĩa) | `tests/t1c_arena_buy.js` PASS: `remCount: 5 -> 4 -> 5 | KC 10000 -> 9950 (-50)`; delta_audit `BuyGoods2 [3001] attr.stone -50, _arena_fights -5` (case dùng `negativeGain`) |
| 1b | "Kiểm lại **tất cả** mục goods2 khác theo câu hỏi client hiểu con số này theo nghĩa nào" | đã kiểm từng mục đang trao: xem bảng dưới | đọc đúng chỗ client dùng (file:dòng ghi ở bảng) |
| 2 | Thêm ca vào test (mua lượt → remCount tăng) và vào delta_audit | `tests/t1c_arena_buy.js` (mới, chạy trong regress) + case `BuyGoods2 [3001]` trong `delta_audit.js` | regress `PASS: 16 FAIL: 0` (thêm bước `test:t1c_arena_buy.js`) |
| — | (kèm theo, để `fightCount` có nghĩa thật) `ArenaFight` trước đây không tăng lượt đã đánh nên mua lượt không đo được | commit `a3e5559`: `handlers_ext.js` `ArenaFight` → `S.arena.fight_count += 1` | test trên: `remCount 5 -> 4` sau 1 trận |

Bảng nghĩa từng con số `BuyGoods2` trao (client đọc ở đâu → tăng/giảm mới đúng):

| goods2 id | type | Con số | Client hiểu | Server làm | Đúng |
|---|---|---|---|---|---|
| 1001 | 1 | `attr.sp` | "thể lực hiện có", HUD `sp/Config.level[lv].init_sp` (`MainScene.js:913-921`); vượt trần vẫn hiển thị (đổi màu) | `sp += value` | ✔ (playtest: 54/60 → 129/60 khi mua 75) |
| 2001 | 2 | `attr.gold` | "vàng đang có" (`MainScene.js:915`) | `gold += value` | ✔ (playtest: 991.500 → 1.001.500) |
| 3001 | 3 | `arena.fight_count` | `ArenaInfo.fightCount` = số lượt **đã đánh**; còn lại = `DAILY_FIGHTS - fightCount`; nút mua hiện khi đã dùng hết (`PkView.js:124,131,193`) | `fight_count -= value` (sàn 0) | ✔ (sửa theo review) |
| 9101 | 10 | điểm kỹ năng | `SkillUpgradeInfo.leftCount` → `gamePlayer.skillPoint` = "số điểm hiện có" (`Player.js:36`, `SkillView.js:61`, `SkillItem.js:215`) | `SkillUpgradeInfo.leftCount += value` | ✔ (delta_audit `_skill_points +20`) |
| 4001..9051 | 4-9,15,18,27 | danh sách shop | `ShopInfo.playerShop.info` value = `onSell` (1 = đang bán, `ShopItemRender.js:12,20`); giá lần làm mới kế = `Config.goods2[shop_id][count+1]` | reset `sold` của shop đó | ✔ |
| — | mọi id | `goods2Count` | `DailyGet PLAYER_GOODS2_COUNT_ID_<id>` = "số lần đã mua hôm nay" (`ShopGold`: "Số lần hôm nay đã mua: x/60"); `Config.goods2[id][buy_count]` keyed 1-based (`Config.js:865`) nên `[count+1]` = cấp kế tiếp = `rows[count]` phía server (không lệch 1) | tăng sau mỗi lần mua | ✔ (playtest: 0/60 → 1/60, giá kế 20; ShopSp 0/17 → 1/17) |

Ghi chú: `SkillView.js:62-73` tự kẹp `skillPoint` vào `MAX_SKILL_POINT` khi cộng dồn tái sinh → điểm mua vượt trần bị kẹp **ở hiển thị client**, server vẫn cộng đủ vào `leftCount` (không sửa client theo luật).

## Chưa làm / nghi ngờ
- **Cấp đội (playtest #4)**: sau ải 1 chỉ có exp 6/10 nên chưa lên cấp bằng click; tôi kích hoạt thêm 1 lượt
  `Sweep [50011,1,1]` qua WS khi trình duyệt đang mở để có push thật → popup + HUD đã kiểm. Chưa đi được
  đường click "Quét ải" trong phiên này (màn bản đồ mở nhầm panel thư khi tôi click theo toạ độ).
- **Màn kết quả trận**: các toạ độ tôi thử (568,590 / 568,615 / 700,590 / 1050,330) không đóng được màn kết
  quả; tôi đọc số qua `/eval` + `PlayerInfo` rồi reload để xem HUD. Chưa xác định đây là lỗi client hay do
  toạ độ tôi đoán sai (màn này không có label/nút trong `/ui`) — cần người xem ảnh xác nhận.
- **Đợt sóng trận đấu**: trận 3 đợt cần tap giữa các đợt (không tự chạy); `BattleManager.isBattleInRunning`
  = false cho tới khi tap — hành vi có vẻ giống bản gốc nhưng đáng kiểm lại khi playtest kỹ (T3).
- **Loại lỗi chưa sửa (có lý do, đã ghi ở bảng + delta_audit)**: các hệ thống chưa được model trong mock
  (ngọc, bí kíp, bát môn, vĩ thú, ninja tool, kỹ năng chiến thuật, thành tựu, quà VIP, nạp đầu, thờ thần,
  CD đấu trường, lượt ải/ngày, loa thế giới, shop hồn). `BuyGoods2` cho các type đó giờ **trả lỗi trước khi
  trừ tiền** thay vì ăn kim cương mà không trao gì.
- **Nghi ngờ (ngoài phạm vi T1c)**: `zz_events.js:58` seed tiến độ hoạt động giả cho tài khoản mới
  (`progress = {9001: 7, 9002: 7, 9011: 15, 9021: 150000}`) — luật "cấm seed tiến độ giả"; nên xử lý ở T3/T4.
- **`ArenaLimitedView`** (đấu trường giới hạn) đọc `info.dailyFights` từ `LimitedArenaInfo` — mock chưa có bộ đếm này, nên màn đó (nếu mở được) vẫn có thể NaN; nằm ngoài phạm vi T1c, ghi để T3/T4 xử lý.
- `work/tools/regress_baseline.json` được cập nhật (`check_paths` known 111 → 112) vì `TaskSweep` giờ trả lỗi
  nên không còn field `items` — thay đổi có chủ ý, không phải baseline che lỗi mới.

## Review (Claude, 2026-10-31)
CHƯA ĐẠT về phạm vi; phần đã làm ĐÚNG và được merge để người dùng chơi thử. Claude chạy lại: regress 16/16 PASS, 3 test giữ lại PASS; ảnh `t1c_02_hud_after.png` khớp bảng (thể lực 314/60, KC 9.530, vàng 1.001.500).
Tốt: sửa đúng tầng (server), quét được thưởng chế độ chơi chỉ hiện popup, xử lý nhận xét giữa chừng đúng (fightCount), bảng nghĩa từng con số.
Sót (cùng loại "hành động lẽ ra đổi số mà không đổi" — Claude tìm thấy bằng cách liệt kê mọi handler): `BuySoulShopItem` (`g1.js:35`), `UseGiftBagCode` (`g4.js:57` trả drop mà không trao), `BuyWorldChatCount` (không trừ), `UpgradeBeastByStone`/`UpgradeBeastByEquip`, `UpgradeGem`, `UpgradeNinjaTool` (`g4.js:50-52`), `UpgradeTfSkill` (`g4.js:56` luôn Lv.1 — giống lỗi #4), `GetLvReward` (`g2.js:54`), `WearNinjaTool`/`UnWearNinjaTool`/`WearSecret`/`UnWearSecret`, `RefreshTask`, `ResetTower*`, `ResetNinjaFight`, `ClearDarkArenaFightCD`, `BattlePassClaim/Redeem`, `GuildDonate`, `GuildSkillUpgrade`, `OpenNoEndTowerBox`, `GetWorShipGold`, và các `After*Fight` (thưởng sau trận) — không nằm trong delta_audit.
Nguyên nhân gốc của sót: delta_audit chỉ kiểm danh sách tự chọn. → T1c-3.
Lỗi UI thấy trong ảnh (cho T3/T4): popup mua thể lực "Mua105 Stamina" (thiếu dấu cách, chữ Anh).
