# Tranh Bá (Ninja Tranh Bá / 忍界争霸) — TSb

Nguồn: `work/decoded/res_vn/res/ConfigData.json` (bảng `chapter` difficult 6, `chapter_box`, `box_drop`,
`shop`, `goods2`, `global_var`); client `work/client/src/modules/expedition/*`,
`modules/shop/ShopNinja.js`, `modules/shop/ShopBuyView.js`, `modules/battle/FightScene.js`,
`baseModel/{Chapter,Player,Hero}.js`, `MainScene.js`; server `work/server/handlers/{zz_modes,z_seed_fight,g1,g2,g3,g4,zzz_shop,zzz_unmodeled}.js`.

Chế độ này **không** dùng chung màn ải với cốt truyện (`tranh_ba.md` ≠ `cot_truyen.md`): 15 "đợt" (wave)
liên tiếp trên một bản đồ riêng, mỗi đợt có một rương, hết 15 đợt thì "Bắt đầu lại".

## Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở Tranh Bá | nút "Tranh Bá" trên làng (`LANSTR.menucrusade`) → `goWorld` → `ExpeditionMainLayer` | cấp đội ≥ `NINJA_FIGHT_OPEN_LV` = **30** | `MainScene.js:2679-2685`, `global_var.NINJA_FIGHT_OPEN_LV=30`; nhãn nút: `MainScene.js:365-369` |
| Ổ khoá trên bản đồ làng | nhãn "LV30" trên bảng tên nút | cấp đội < 30 | `MainScene.js:674-678` |
| Mở ải (đợt) | bấm icon ải trên bản đồ → `EnemyInforView` | ải trước phải thắng **và** rương của đợt trước phải đã mở | `ExpeditionMain.js:489-527` |
| Bấm rương | icon rương cạnh ải → `OpenNinjaFightBox` → `ExpeditionBoxView` | đợt đó đã thắng, rương chưa mở | `ExpeditionMain.js:528-598` |
| Vào trận | `EnemyInforView` → "Bố trận" → `ExpeditionEmbattleView` → `BeforeNinjaFight` | đợt chưa thắng | `EnemyInforView.js:55-57`, `:71-75` |
| Giảm độ khó | nút "Giảm độ khó" → `SetNinjaFightDifficult [diff−1]` | đang ở độ khó ≥ 2; **không phục hồi được** | `ExpeditionMain.js:665-688` |
| Đổi thưởng | nút "Đổi thưởng" → `ShopNinja(SHOP_WAR, 8001)` | cấp đội ≥ 30 (shop kiểm lại) | `ExpeditionMain.js:696-700`, `ShopNinja.js:363-370` |
| Bắt đầu lại | nút "[f22]Bắt đầu lại[/f]" → `ExpeditionAgainView` → `ResetNinjaFight` | còn lượt làm mới trong ngày | `ExpeditionMain.js:702-720`, `:751-765` |
| Càn quét | nút "Càn quét" → `MopupView(0,0,1,2)` → `SweepNinja` | độ khó 3 **và** đã qua độ khó 3 (`hasPass3=1`) | `ExpeditionMain.js:334-356`, `:722-750` |
| Xem quy tắc | nút "Quy tắc" → `RuleView` | — | `ExpeditionMain.js:690-694`, `RuleView.js:20-26` |

Bản đồ có 30 điểm bấm = **15 ải** (`type:1`) + **15 rương** (`type:2`) — `ExpeditionMapContent.js:4-190`,
`EXPEDITIONCONST.CHAPTER_TOTAL_NUM = 15` (`ExpeditionConst.js:8`).

## Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `NinjaFightInfo` | `[]` | `ninjaFight{difficult, current_wave, hero_info, hire_info}`, `fightWaves[{wave, is_win, has_pick, npc, npc_lv, npc_name, npc_quality, npc_info}]`, `hasPass3` | gửi: `ExpeditionMain.js:120`, `:164`, `:661`, `:761`; đọc: `ExpeditionMain.js:188-256`, `EnemyInforView.js:27`, `:42-45` |
| `DailyGet` | `["NINJA_FIGHT_RESET_COUNT"]` | `key`, `value` (số lần đã bắt đầu lại hôm nay) | `ExpeditionMain.js:168`, `:852`; đọc `:149-163` |
| `BeforeNinjaFight` | `[obj, hire_key]` — `obj = {heroId: {id, hp, power}}`, `hire_key = "playerId_configId"` | `sign` | `ExpeditionEmbattleView.js:724-730` |
| `AfterNinjaFight` | `[sign, isWin, hero_obj, npc_obj, hire_obj]` | không đọc field thưởng (vàng/exp/drop đặt 0) | `FightScene.js:1232-1268` (`setGold(0)`, `setDrop([])` tại `:1253-1256`) |
| `OpenNinjaFightBox` | `[wave]` | `items[]` (`{type, item_id, amount, box_id}`) | `ExpeditionMain.js:598`, đọc `:546-585`, `ExpeditionBoxView.js:43-75` |
| `SetNinjaFightDifficult` | `[difficult−1]` (0..2) | state mới (`ninjaFight.difficult`) | `ExpeditionMain.js:685` |
| `ResetNinjaFight` | `[difficult]` (1..3) | state mới (`ninjaFight.difficult`, `fightWaves`) | `ExpeditionMain.js:765` |
| `GetNinjaPassData` | `[]` | `{"1":0/1, "2":0/1}` (đã qua độ khó 1 / 2) | `ExpeditionAgainView.js:29`, đọc `:71-84` |
| `GetGroupHires` | `[]` | `hires[]` (`player_id, player_name, hero_id, cost_gold, …`) | `ExpeditionEmbattleView.js:385`, `ExpeditionEmbattleHireItem.js:27-33` |
| `SweepNinja` | `[]` | `allItems`, `gold`, `exp` | `MopupView.js:39-44`, `:75-79` |
| `ShopInfo` | `[5]` (`ShopType.SHOP_WAR`) | `playerShop.info` = JSON `{"<rowId>_<dropId>": 1/0}` | `ShopNinja.js:69`, `ShopBuyView.js:131` |
| `BuyShopGoods` | `[rowId, 5, dropId]` | `items[]` | `ShopBuyView.js:136` |
| `BuyGoods2` | `[8001]` (làm mới shop Tranh Bá) | `value`, `count` | `ShopNinja.js:459-481` |
| `DailyGet` | `["PLAYER_GOODS2_COUNT_ID_8001"]` | `value` = số lần đã làm mới | `ShopNinja.js:118`, `:122`, `:411` |

## Quy tắc (config)

### 1. Chuỗi ải và 3 mức độ khó
`chapter` difficult **6** có **45 dòng** = 3 độ khó × 15 ải:

| Độ khó (client) | id ải | Tên trong `chapter.name` | Ảnh tiêu đề | Nguồn |
|---|---|---|---|---|
| 1 = Dễ | 60001–60015 | "Dễ ải 1..15" | `crusade_difficult_1.png` | `LANSTR.ExpeditionMain_nandu01` = "Độ Khó: Dể"; `ExpeditionAgainView.js:66-68` |
| 2 = Bình thường | 60101–60115 | "Trung Đẳng ải 1..15" | `crusade_difficult_2.png` | `LANSTR.ExpeditionMain_nandu02` |
| 3 = Tra tấn | 60201–60215 | "Cao Cấp ải 1..15" | `crusade_difficult_3.png` | `LANSTR.ExpeditionMain_nandu03` = "Độ khó: Tra tấn" |

Cột `chapter` cho **mọi** ải difficult 6 (không có ngoại lệ): `cost_sp = 0`, `team_exp = 0`,
`hero_exp = 0`, `coin = 0`, `per_day_count = 0`, `lv_limit = 0`, `open_weekday = 0`,
`min_box_drop = 1`, `max_box_drop = 1`, `cd_time = 0`, `hero_limit = 0`, `intro = ""`,
`icon_id = 1001`. `scene_id` khác nhau từng đợt: 60001→`1002`, 60002→`1007`, 60003→`1008`,
60004→`1001`, … 60015→`1015` (giống nhau cho cả 3 độ khó) — dùng làm nền trận
(`ExpeditionEmbattleView.js:774-781`).

→ Tranh Bá **không tốn thể lực, không cộng vàng/exp khi thắng**; toàn bộ thu nhập nằm ở rương.

Đội hình địch **không** nằm trong config: `chapter_npc` không có dòng nào cho 60001–60215 (kiểm bằng
python), client lấy `npc`, `npc_lv`, `npc_name`, `npc_quality` từ `fightWaves` của server
(`EnemyInforView.js:27`, `:42-44`).

### 2. Rương của từng đợt — `chapter_box` + `box_drop`
`chapter_box` lọc theo `chapter_id`: 30 ải đầu mỗi độ khó có **2 rương**, 15 ải chia hết cho 3
(60003, 60006, 60009, 60012, 60015 và tương ứng 601xx/602xx) có **4 rương**; mọi dòng `weight = 100`
nên chọn rương là ngẫu nhiên đều. Số món mỗi lần mở theo `chapter.min_box_drop`/`max_box_drop`
= **1/1**; client chỉ hiện danh sách "có thể nhận" (tối đa 5 dòng `box_drop` sau khi sắp theo `item_id`
— `FightGoView.js:641-680`), còn món thực nhận do server chọn trong pool đó.

Quy luật id: `box_id = 60000 + 1000×(độ khó−1) + 10×đợt + k` (k = 1..2 hoặc 1..4).

| Đợt | Dễ (60001…) | Trung Đẳng (60101…) | Cao Cấp (60201…) |
|---|---|---|---|
| 1 | vàng 5.000 / 1 trang bị (20001–20008) | vàng 7.500 / mảnh thuật ×4 | vàng 10.000 / mảnh thuật ×5 |
| 2 | vàng 5.000 / 1 trang bị | vàng 7.500 / mảnh thuật ×4 | vàng 10.000 / mảnh thuật ×5 |
| 3 | + hồn ninja ×1 + **50 điểm Tranh Bá** | + hồn ×2 + **75 điểm** | + hồn ×3 + **100 điểm** |
| 6 / 9 / 12 | như đợt 3, điểm: 75 / 100 / 150 | 125 / 150 / 200 | 150 / 200 / 250 |
| 15 (cuối) | Hoa Hồng ×2, mảnh thuật ×3, hồn ×1, **200 điểm** | Hoa Hồng ×3, mảnh thuật ×4, hồn ×2, **250 điểm** | Hoa Hồng ×4, mảnh thuật ×3–5, hồn ×3, **300 điểm** |

Tổng điểm Tranh Bá nhận được khi qua **hết** một độ khó: **Dễ 575, Trung Đẳng 800, Cao Cấp 1.000**
(cộng cả 3 = 2.375). Không có điểm nào khác: thắng trận không cộng điểm (`FightScene.js:1253-1256`).

Mã `type` trong `box_drop` đọc theo `ConfigBoxDrop.js:7-19`: 1 item, 2 trang bị, 3 hero, 4 vàng,
5 kim cương, 6 hồn ninja, 7 mảnh nhẫn thuật, **8 điểm Tranh Bá**, 9 điểm Đấu Trường, 10 thể lực,
11 tiền Lôi Đài, 12 vip exp, 13 ninja tool.

### 3. Điểm Tranh Bá (warcoin) — nhận và tiêu
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Field | `player_attr.ninja_point` | `Player.js:32`, `:319` |
| Nhận | chỉ từ rương `type = 8` (bảng trên) | `box_drop` |
| Shop đổi thưởng | `shop_type = 5` ("忍界商人"), 6 ô: id 25–27 box `70051–70053` giá **1.000** điểm, id 28–30 box `70054–70056` giá **2.000** điểm (`discount_info 0.9,1,1`) | `ConfigData.shop` |
| Nội dung 1 ô | 1 dòng `box_drop` của box đó: hồn ninja ×4 (×8 với box 70054+), "Chiến Thuật" 10030 ×15/30, "Xương Thú Lớn" 60030 ×15/30, "Thẻ Càn Quét" 40010 ×30/60 (weight bằng nhau = 1) | `box_drop` box 70051…70056 |
| Giá quy đổi | `price_type = 11` = `ConfigGoods2.PRICE_WAR` → trả bằng điểm Tranh Bá | `ConfigGoods.js:88`, `ShopItemRender.js:85` |
| Làm mới shop | `goods2` id **8001**: 10 mức, `buy_count` 1→10, giá **10, 20, … 100 kim cương** (`price_type = 2`), `need_vip_lv = 0` | `goods2` id 8001; `ShopNinja.js:459-481` |

Không có bảng nào trong config dùng cho **xếp hạng** Tranh Bá; `war_rank_box` (29 dòng) là thưởng hạng
**bang chiến** (`WarRankView`, `UnionWarView.js:609`), không liên quan.

### 4. Lượt mỗi ngày và "Bắt đầu lại"
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Số lượt/ngày | **1** lượt = 1 chuỗi 15 đợt (client hard-code `totalCount = 1`, phần VIP bị comment) | `ExpeditionMain.js:152-163`, `:867-878` |
| Giá "Bắt đầu lại" | **miễn phí**, chỉ đếm số lần (`NINJA_FIGHT_RESET_COUNT`); **không** có `goods2` nào bán thêm lượt Tranh Bá | `ExpeditionMain.js:751-765`; `goods2` chỉ có 8001 (làm mới shop) |
| Hết lượt | nút "Bắt đầu lại" đổi sang ảnh xám, bấm không làm gì | `ExpeditionMain.js:301-306`, `:702-706` |
| VIP thêm lượt | chỉ còn **chữ** trong luật: "Mỗi ngày tham gia 1 lượt, VIP10 trở lên sẽ được thêm lượt" + hằng `EXPEDITIONCONST.VIP_RESET = 8` (không dùng) | `LANSTR.RuleView_05`; `ExpeditionConst.js:6` |
| Giới hạn độ khó khi bắt đầu lại | Dễ luôn được; Bình thường cần đã qua Dễ; Tra tấn cần đã qua Dễ + Bình thường | `ExpeditionAgainView.js:71-84` |

Ghi chú: `ShopStone_zhengba` **không tồn tại** trong `language/vn.json` (chỉ có
`ShopStone_zhengbareward` = "Phần thưởng thử thách ngực tăng", dùng làm chữ đặc quyền VIP9/11
"tăng thưởng Tranh Bá 100%/200%" tại `ShopStone.js:867`, `:907` — không có code nào áp dụng bội số này).
`ShopStone_buypk` = "Mỗi ngày mua vé Đấu Trường n lần" — thuộc **Đấu Trường** (`goods2` 3001), không
phải Tranh Bá.

### 5. Thuê ninja (lính cho thuê) trong một lượt
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Danh sách | tab "Lính" (`Hero.TROOP_HIRE`) gửi `GetGroupHires`; mỗi dòng lấy từ bang: `player_id`, `player_name`, `hero_id`, `cost_gold` | `ExpeditionEmbattleView.js:351-408`, `ExpeditionEmbattleHireItem.js:26-33` |
| Id lính thuê | `player_id × Hero.Hire_ID_BASE + hero_id`, `Hire_ID_BASE = 100000` | `Hero.js:1100`, `ExpeditionEmbattleHireItem.js:27` |
| Giá | `cost_gold` của người cho thuê, trả bằng **vàng**; thiếu vàng → "Không đủ Vàng！" | `ExpeditionEmbattleHireItem.js:40-43` |
| Số lượng | **1 lính/lượt** — chọn lính thứ 2 bị chặn ("1 trận chiến chỉ có thể thuê 1 lính") | `ExpeditionEmbattleView.js:485-492`; `LANSTR.FightEmbattleView_zhinengonly`, tip `ExpeditionEmbattleView_onlyhire` |
| Gửi lên server | `BeforeNinjaFight [heroOwn, hire_key]`, `hire_key = "playerId_heroConfigId"`; lính thuê không nằm trong `heroOwn` | `ExpeditionEmbattleView.js:679-724` |
| Giới hạn cả lượt | `hire_info`/`hire_key` server trả về: đã dùng lính thì cả lượt chỉ dùng lính đó (reset mới xoá) | `ExpeditionMain.js:207-224`, `:237-247` |
| `SetHire`/`RemoveHire` | **không** dùng trong Tranh Bá — hai lệnh này thuộc trại lính cho thuê (`DispatchHiresView.js:144` gửi `SetHire [tag]`, `MercenaryCampViewItem.js:103` gửi `RemoveHire [hero_id]`) | `Command.js:203-204` |

### 6. Máu/Chakra giữ nguyên giữa các đợt và thời gian mở
- `hero_info` (JSON `{id, hp, power}`) server trả trong `NinjaFightInfo` là máu/chakra còn lại của đội;
  client ghi đè vào `gameHegemony.hero_info` trước khi vào trận, chỉ reset khi "Bắt đầu lại"
  (`ExpeditionMain.js:207-224`, `:237-247`). Luật hiển thị: "Lượng Máu và Chakra sẽ không được phục hồi
  đến khi thử lại / Ninja tử trận không thể hồi sinh đến khi thử lại" (`LANSTR.RuleView_02`, `:03`).
- Mọi ải có `open_weekday = 0` → Tranh Bá **mở mọi ngày**, không có lịch tuần như
  `san_bat_thi_luyen.md` / `chinh_phuc.md`. Lượt làm mới theo **ngày** (`NINJA_FIGHT_RESET_COUNT`).
- Cờ sự kiện `HasSepcialChapterOpenInEvent` và `GetChapterPerDayCountMulti` **không** được Tranh Bá
  dùng (không có lệnh nào trong `modules/expedition/*`) — xem `hoat_dong.md` mục 4.

Số liệu: `python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));r=[x for x in d['chapter'] if x['difficult']==6];print(len(r),min(x['id'] for x in r),max(x['id'] for x in r))"`
→ `45 60001 60215`; cùng script với `chapter_box`/`box_drop` để đếm rương mỗi ải
(`Counter({2: 30, 4: 15})`), cộng điểm `type==8` theo ải (575/800/1000) và liệt kê `goods2` id 8001
(10 dòng) / `shop` `shop_type==5` (6 dòng).

## Hiệu ứng phụ
- Thắng đợt: mở rương cùng đợt → vàng / trang bị / mảnh thuật / hồn ninja / **điểm Tranh Bá**
  (điểm vào `player_attr.ninja_point`, đẩy `PlayerAttr` xuống client).
- Điểm Tranh Bá tiêu ở shop 8001 (đổi hồn ninja, Chiến Thuật, Xương Thú, Thẻ Càn Quét); làm mới shop
  tốn kim cương (10→100).
- Không tăng `team_exp`/`hero_exp`, không trừ thể lực, không tăng sao bản đồ cốt truyện.
- `hasPass3 = 1` (đã qua độ khó 3) mở nút "Càn quét" (`SweepNinja`, 5 Thẻ Càn Quét 40010 hoặc 50 kim
  cương) — `ExpeditionMain.js:334-356`, `:722-750`, `global_var.SWEEP_NINJA_COST_*`.
- Đổi độ khó: client cảnh báo "Không thể phục hồi sau khi giảm độ khó" rồi mới gửi
  `SetNinjaFightDifficult`, sau đó dựng lại bản đồ từ `fightWaves` server trả
  (`ExpeditionMain.js:665-688`) — việc mất tiến độ 15 đợt do server quyết định, config không nói.
- "Bắt đầu lại": `ResetNinjaFight` → `NinjaFightInfo` mới ⇒ máu/chakra đội trở lại đầy
  (`ExpeditionMain.js:751-765`, `:770-860`).

## Kỳ vọng cho tài khoản mới
- Cấp đội 1 < `NINJA_FIGHT_OPEN_LV = 30` → nút "Tranh Bá" còn ổ khoá "LV30" và bấm vào chỉ hiện
  "Đội đạt cấp 30 mở" (`MainScene.js:2679-2684`, `:674-678`). **Chưa mở được.**
- **Hai nguồn lệch số cấp**: chữ trong game ghi cấp **20** —
  `LANSTR.ExpeditionEmbattleView_tixing` = "Cấp 20 trở lên mới có thể tham gia Tranh Bá"
  (hiện ở đầu danh sách chọn đội, `ExpeditionEmbattleView.js:289`) và `LANSTR.RuleView_01` =
  "1. Ninja đạt cấp 20 trở lên mới được tham gia." (`RuleView.js:20`) — trong khi cổng thật là
  `global_var.NINJA_FIGHT_OPEN_LV = 30`. Tài liệu lấy **30** làm chuẩn, 20 chỉ là chữ sai trong client.
- Khi đủ cấp 30: chỉ mở được **Dễ** (`difficult 1`, 60001–60015); Bình thường/Tra tấn bị chặn ở
  `ExpeditionAgainView` cho tới khi qua độ khó thấp hơn.
- Lượt: 1 lượt/ngày, tối đa 15 đợt; thể lực không bị trừ (cost_sp 0) nên thể lực 60 của cấp 1 không cản.
- Điểm Tranh Bá ban đầu = **0** → chưa mua được ô nào ở shop (giá thấp nhất 1.000 điểm); muốn có điểm
  phải qua tới đợt 3 của một độ khó.
- Lính cho thuê: phụ thuộc bang hội; tài khoản mới chưa có bang → tab "Lính" trống (không chặn đánh).

## Hiện trạng mock (đối chiếu)

| Hạng mục | Handler | Đúng/sai so với đặc tả | Bằng chứng |
|---|---|---|---|
| `NinjaFightInfo` | `zz_modes.js:170` → `ninjaInfo()` `:89-97` | **Sai/thiếu**: `fightWaves` chỉ có `{wave, is_win, has_pick, npc_info}`, **thiếu `npc`, `npc_lv`, `npc_name`, `npc_quality`** → bấm ải đầu tiên là `TypeError` (`obj["npc"].split`), chế độ không chơi được | `zz_modes.js:89-97` vs `EnemyInforView.js:27`, `:42-45` |
| `hasPass3` | `zz_modes.js:96` | **Sai**: `ninja.difficult > 3 ? 1 : 0` → luôn 0 (difficult tối đa 3) ⇒ nút "Càn quét" của Tranh Bá **không bao giờ hiện** dù đã qua độ khó 3 | `zz_modes.js:96`, `ExpeditionMain.js:335` |
| `OpenNinjaFightBox` | `zz_modes.js:183-190` | **Sai**: mock tự tính box `60000 + difficult*10 + 1` (60011/60021/60031) trong khi box của ải lấy từ bảng `chapter_box` (60001→60012, 60002→60022, 60003→60034, 60004→60042, 60005→60052; ải 60011→60112) ⇒ mở rương ra **sai nội dung**; rương `type=8` (điểm Tranh Bá) không bao giờ rơi ⇒ `ninja_point` luôn 0. Lại rút **3 món** (`drops([box,60011],3)`) thay vì 1 món/rương. Không kiểm `wave` thuộc đúng ải, không kiểm lượt | `zz_modes.js:188-189`; `python3` đọc `chapter_box`/`box_drop` (60012 = 4 dòng equip 20001..20004) |
| `AfterNinjaFight` | `zz_modes.js:173-182` | **Gần đúng**: tiêu phiên, thắng thì mở đợt kế, tối đa 15 đợt; **thiếu** `hasPass3` khi qua độ khó 3, không lưu `hero_info` (máu/chakra không giảm giữa các đợt) | `zz_modes.js:175-181` |
| `BeforeNinjaFight` | `z_seed_fight.js:145` (`signOnly("ninja")`) | **Đúng dạng** (trả `sign`); **thiếu** kiểm cấp 30, đợt hiện tại, lính thuê (`hire_key`), phiên bị thay khi mở trận mới | `z_seed_fight.js:145`, `:44-49` |
| `ResetNinjaFight` / `SetNinjaFightDifficult` | `zz_modes.js:171-172` | **Sai một phần**: reset đúng, nhưng **không** đọc/ghi `NINJA_FIGHT_RESET_COUNT` ⇒ "Bắt đầu lại" **vô hạn lượt**; không kiểm điều kiện "đã qua độ khó thấp hơn" | `zz_modes.js:171-172` |
| `DailyGet ["NINJA_FIGHT_RESET_COUNT"]` | `zzz_shop.js:128-132` (thắng `z_seed_chapters.js:27`) | **Sai**: chỉ khớp `PLAYER_GOODS2_COUNT_ID_*`, key khác trả `value: 0` ⇒ `_remainCount` luôn = 1 | `zzz_shop.js:128-132` |
| `GetNinjaPassData` | `zz_modes.js` (T4c; trước là `g2.js:55` trả `{}`) | **đúng** (T4c): trả `{"1":0/1,"2":0/1}` theo tiến trình thật — mới = `{0,0}` (client chặn độ khó 2/3), thắng đủ `MAX_WAVE`=15 đợt của độ khó 1 → `{"1":1,"2":0}`. Trước đây `{}` làm `undefined == 0` = false ⇒ **chọn được cả "Tra tấn"** dù chưa qua độ khó nào | `zz_modes.js` `GetNinjaPassData` + `AfterNinjaFight` (ghi `cleared`), test `work/tools/tests/t4c_ninja_pass.js`, bước regress `seed_groups_audit` |
| `GetGroupHires` | `g2.js:47` trả `{hires: []}` | **Thiếu**: tab "Lính" luôn trống, không thuê được lính (không có nguồn dữ liệu bang trong mock) | `g2.js:47` |
| `SetHire` / `RemoveHire` | `zzz_unmodeled.js:37-38` → lỗi "chưa có" | **Thiếu** (thuộc trại lính cho thuê, không phải luồng Tranh Bá) | `zzz_unmodeled.js:37-38` |
| `SweepNinja` | **không có handler** trong `work/server` | **Thiếu hẳn**: nếu nút hiện, server trả `{}` ⇒ `init_content` đọc `data.allItems.length` → `TypeError` | `index.js:108-114` (lệnh không có handler trả `{}`), `MopupView.js:75-79` |
| `ShopInfo [5]` / `BuyShopGoods` | `zzz_shop.js:67-97` | **Đúng dạng**: 6 ô của shop_type 5, trừ `price_type 11` = `ninja_point`, trao đúng `box_drop`; **sai 1 chỗ**: thiếu điểm thì báo "Không đủ kim cương" (`state.js:232`) | `zzz_shop.js:67-97`, `state.js:228-235` |
| `BuyGoods2 [8001]` | `zzz_shop.js:48-65` + `REFRESH_SHOP[8001] = 5` (`:33`) | **Đúng**: trừ 10…100 kim cương theo mức đã mua, tăng `goods2Count` | `zzz_shop.js:33`, `:48-65` |
| Ghi chú giới hạn chấp nhận | `ERROR_REPLAYDATA` | Không dùng cho Tranh Bá (không có lệnh nào của chế độ này trả `ERROR_REPLAYDATA`) | — |

Chi tiết lỗi: `work/tools/playtest_log.md` #69–#74.

## Tranh Bá 2.0 (J167 — phần server, người dùng chốt 13/11)

Thêm 2 độ khó sau "Tra tấn" (3): **4 = Địa Ngục**, **5 = Ác Mộng**. Tên 2 độ khó theo quyết định
13/11 của người dùng — client chưa có chữ nào cho chúng: `ExpeditionAgainView.js:55-66` chỉ vẽ 3 nút
(và 3 ảnh `crusade_difficult_1..3`) ⇒ nút độ khó 4/5 là phần client (J168). Server đã sẵn sàng nhận
1..5 và trả `GetNinjaPassData["3"]`/`["4"]`.

### Mở khoá, đổi độ khó, lượt
- `ResetNinjaFight [d]` nhận **1..5**; d4 chỉ khi đã thông quan 3, d5 chỉ khi đã thông quan 4 — cùng
  luật "mở dần" mà client đang áp cho d2/d3 (`ExpeditionAgainView.js:71-84` đọc `_data["1"]`,
  `_data["2"]`). Thiếu điều kiện ⇒ 43003, KHÔNG đổi độ khó.
- `SetNinjaFightDifficult [d]` chỉ được **giảm**: `1 ≤ d < độ khó đang chơi`, tăng ⇒ 43003
  (nút này là "giảm độ khó": `ExpeditionMain.js:665-688`; tăng độ khó phải đi qua "Bắt đầu lại"
  để tốn lượt và kiểm điều kiện thông quan).
- `GetNinjaPassData` trả thêm khoá `"3"`, `"4"`; `ninjaInfo` thêm `hasPassCur` (đã thông quan độ khó
  ĐANG chơi) bên cạnh `hasPass3` (giữ nguyên cho client hiện tại — `ExpeditionMain.js:334-356`).
- Lượt "Bắt đầu lại"/ngày: **1** (VIP0-9), **2** (VIP ≥ 10) — nguồn: `LANSTR.RuleView_05`
  "VIP10 trở lên sẽ được thêm lượt" (`RuleView.js:24`); tunable `ninja_hard.vip10_extra` (mặc định 1).
  `NinjaFightInfo.ninjaFight.resetTotal` nói cho client biết trần ngày; hết lượt ⇒ 45012.

### Địch
- d4/d5 dùng **đúng dòng `ninja_npc` của độ khó 3 cùng đợt** rồi cộng biến thiên: cấp +5 / +10
  (`ninja_hard.d4_lv`/`d5_lv`), phẩm +1 / +2 (`d4_q`/`d5_q`); phẩm bị kẹp vào dải phẩm hợp lệ của đội
  hình (client in `npc_quality` cho từng ninja — `EnemyInforItem.js:18,27`).
- **J199**: hai dòng trên chỉ còn là **MỨC SÀN** (không bao giờ thấp hơn cách cũ). Từ J199, d4/d5 chọn
  cấp + phẩm địch theo **lực chiến thật của người chơi** — xem §Độ khó theo lực chiến (J199).
- Đợt 15 d5 có boss Boruto 11000, Isshiki 11040, Baryon Naruto 11060 (`ninja_hard.d5_boss=1`) **chỉ
  khi** `hero_quality` của 3 id đó có dữ liệu (client dựng hình bằng `MonsterUnitGenerater.gen(id,
  quality, lv)`); thiếu dữ liệu ⇒ server bỏ boss thay vì gửi id không vẽ được.

### Rương
- d4/d5 dùng **chương của d3 cùng đợt** (60201-60215): `chapter` chỉ khai `difficult = 6` cho cả 3 độ
  khó gốc, không có dòng nào cho 4/5.
- Vàng (type 4) và điểm Tranh Bá (type 8) nhân **1,4** (d4) / **2** (d5), làm tròn xuống, áp **trước**
- 13/11: tiền rơi = **Mật Quyển 10040** (không dùng Táo 10150 — Táo là quà Đấu Trường Giới Hạn, `limited_arena.js:659`, hạng 1 nhận 1000/ngày ⇒ đổi hồn sẽ lạm phát).
- 13/11 (2): KHÔNG dùng Quyển Trục 10130 — icon item_1013 trùng hệt Bí Kíp Ninja (equip_30105); Mật Quyển Ngày Lễ 10040 loại 5 (không nút Dùng), icon không trùng.
  bội số VIP (VIP ≥ 9 ×2 / VIP ≥ 11 ×3 — `ShopStone.js:867`, `:907`).
- **Mật Quyển** (item 10040, type 1) rơi ở đợt **5/10/15**: **1 quả/đợt ở d3** (J199 hạ 3 → 1: d3 chỉ
  nếm thử, d4/d5 mới là nguồn chính), **5 quả/đợt ở d4**, **7 quả/đợt ở d5** (tunable
  `ninja_hard.d3_apple`/`d4_apple`/`d5_apple`, mặc định 1/5/7; `d3_apple = 0` = tắt rơi ở d3).
  3 đợt/lượt ⇒ **3/15/21 Mật Quyển/ngày** ở VIP0. Mật Quyển cũng nhân
  bội số VIP và Giờ Vàng như mọi món rương.
  Mỗi quả mang `box_id` riêng **990001** để `ExpeditionBoxView.js:43-75` vẽ thành MỘT ô riêng (view gộp
  `items[]` theo `box_id`).
- Rơi cùng đường `ninjaWaveDrops()` (VIP + Giờ Vàng + càn quét chung). Điều kiện độ khó: Mật Quyển
  `difficult >= 3` (J197), gems Tranh Bá vẫn `>= 4` (`gems.new_enabled`).

### Càn quét
- `SweepNinja` cho **mọi độ khó** đã thông quan ≥1 lần (`ninja.cleared[difficult]`); chưa thông quan
  độ khó đang chơi ⇒ 43003. Trước J167 chỉ càn quét được ở độ khó 3.
- Quà càn quét dùng **chung** `ninjaWaveDrops()` với mở rương tay ⇒ có Mật Quyển + hệ số độ khó + VIP
  (`MopupView.js:75-79` in đúng `allItems` server trả).

### Đổi Mật Quyển
- `work/deploy/events/apple_exchange.json` (kind 130, types 15 — kind 130 là dòng placeholder
  `Soul Exchange;Đang cập nhật` trong `events.json`): Hồn Boruto 21000 / Hồn Isshiki 21040 = **10 Mật Quyển
  → 10 hồn** (**25 lượt**/chu kỳ); Hồn Baryon Naruto 21060 = **15 Mật Quyển → 10 hồn** (**20 lượt**);
  Rương Nhẫn cụ huyền thoại 11030 = 15 Mật Quyển ×1 (**4 lượt**). Giá J198 (người dùng 14/11): mỗi lượt
  trao 10 hồn. **14/11 (người dùng xác nhận): TT1 = phẩm 13** (client `Hero.js:1078` `QUALITY_AWAKENONE = 13`),
  tổng **1500 hồn** tới TT1 = 900 tới Kage+3/Cửu Vĩ + 100 Lục Đạo + 200 LĐ1 + 300 TT1 (không phải 610, không phải 1010).
  Trần tuần: Boruto/Isshiki 25 lượt = 250 hồn/tuần; Baryon 20 lượt = 200 hồn/tuần.
- Chữ luật: `server/rule_vars.js` `build()` trả `ninja_apple_d3/d4/d5` (đọc đúng tunable) để chữ luật
  thay `{ninja_apple_d3}`… nếu cần. Luật Tranh Bá hiện KHÔNG nêu con số Mật Quyển (chữ `RuleView_09`
  chỉ nói "ải 5/10/15 có Mật Quyển") nên chưa cần OVERRIDE ở `client/src/mainCtrl/RuleText.js`.

**Số ngày tới Thức Tỉnh 1** (14/11, người dùng xác nhận: TT1 = phẩm 13 ⇒ **1500 hồn** tổng; 1 lượt đổi = 10 hồn).
Mật Quyển/ngày = 3 đợt (5/10/15) × số MQ mỗi đợt (d3 1, d4 11, d5 14 — `ninja_hard.d*_apple`); VIP9 ×2.
Hồn cần: **1500** Boruto/Isshiki = 150 lượt × 10 MQ = 1500 MQ; **1500** Baryon Naruto = 150 lượt × 15 MQ = 2250 MQ.
Số ngày = max(theo MQ/ngày, sàn trần tuần). Sàn: Boruto/Isshiki 1500/250 hồn/tuần × 7 ≈ **42 ngày**; Baryon
1500/200 hồn/tuần × 7 ≈ **53 ngày**. Chưa tính Giờ Vàng Chủ nhật và +1 lượt của VIP ≥ 10:

| Độ khó | MQ/ngày VIP0 | VIP9 | Boruto/Isshiki 1500 hồn VIP0 | VIP9 | Baryon 1500 hồn (2250 MQ) VIP0 | VIP9 |
|---|---|---|---|---|---|---|
| d3 Tra tấn (J199: 1/đợt) | 3 | 6 | 500 ngày | 250 ngày | 750 ngày | 375 ngày |
| d4 Địa Ngục (11/đợt) | 33 | 66 | **45 ngày** | 42 ngày (sàn) | 68 ngày | 53 ngày (sàn) |
| d5 Ác Mộng (14/đợt) | 42 | 84 | 42 ngày (sàn; 36 theo MQ) | 42 ngày (sàn) | 54 ngày | 53 ngày (sàn) |

Trần tuần là **sàn**: Boruto/Isshiki 25 lượt = 250 hồn/tuần ⇒ 1500/250 = 6 tuần = **42 ngày**; Baryon 20 lượt =
200 hồn/tuần ⇒ 1500/200 = 7,5 tuần ≈ **53 ngày**. d4 VIP0 Boruto ≈ 45 ngày là mốc giữ của người chơi thường (Tranh Bá d4).

### Tunable mới (`work/server/tunables.js`)
`ninja_hard.d4_lv=40`, `d4_q=2` (J201; J199 là 5/1), `d5_lv=10`, `d5_q=2`, `d5_boss=1`, `d4_mul=1.4`, `d5_mul=2`,
`d3_apple=1` (J199; 0 = tắt rơi ở d3), `d4_apple=11`, `d5_apple=14` (14/11; trước 5/7 J198 23/11, 8/10 cùng ngày), `vip10_extra=1`,
`d4_ratio_start=0.30`/`d4_ratio_end=0.58` (J200/J201 — §Độ khó theo lực chiến) và
`d5_power_start=52000`/`d5_power_end=88000` (J201 — mốc CỐ ĐỊNH, `d5_ratio_*` đã XOÁ). Danh sách đợt rơi Mật Quyển (5/10/15) là hằng số code
`NINJA_APPLE_WAVES`, không phải tunable, vì `server_tunables.value` là `numeric`
(`work/server/db/migrations/013_t31_tunables.sql`).

### Độ khó theo lực chiến thật (J199 — người dùng báo d4/d5 quá dễ)

Trước J199 địch d4/d5 chỉ là "cấp người chơi + `d4_lv`/`d5_lv`" và "phẩm người chơi + `d4_q`/`d5_q`", mà
địch **không có ngọc/trang bị/bí kíp** ⇒ người chơi có đồ đánh d4/d5 dễ như d3, đợt 15 dễ như đợt 1 ⇒ Mật
Quyển (J197/J198) bị lạm phát.

**Cách chọn địch** (`work/server/handlers/zz_modes.js`, khối J199 ngay trên `npcLineup`):
- `P` = lực chiến thật = tổng `heroPower` của **5 ninja mạnh nhất** (`work/server/hero_snapshot.js`, cùng
  công thức client `Hero.getPower`: đã gồm cấp, phẩm, trang bị, ngọc, bí kíp).
- Đợt `w` (1..15): d4 nhắm `P × r4(w)`, `r4` nội suy TUYẾN TÍNH từ `ninja_hard.d4_ratio_start` (đợt 1) tới
  `d4_ratio_end` (đợt 15) = **0,30 → 0,58** (J200/J201). **J201: d5 KHÔNG còn theo P** — đợt 1 nhắm đúng
  `d5_power_start` = **52.000**, đợt 15 nhắm `d5_power_end` = **88.000**, các đợt giữa nội suy HÌNH HỌC
  `a·(b/a)^((w−1)/14)`; xem §J201 ở cuối file.
- Quét phẩm trong dải hợp lệ của đội hình (kẹp `lowQ..topQ` như cũ), tìm **cấp nhỏ nhất** đạt mục tiêu
  (nhị phân, trần **270** — trần cấp config), chọn cặp (cấp, phẩm) có lực chiến **gần mục tiêu nhất mà
  không thấp hơn**; không cặp nào đạt ⇒ lấy trần 270 + phẩm cao nhất dựng được.
- **Sàn**: cấp/phẩm KHÔNG BAO GIỜ thấp hơn công thức cũ ⇒ người chơi yếu/thường không bị địch yếu đi
  (đúng ca "đừng làm d4/d5 dễ hơn trước").
- `d1..d3` giữ nguyên công thức cũ. Chỉ đổi **cấp + phẩm**: engine/client chỉ nhận
  `MonsterUnitGenerater.gen(id, quality, lv)` (`client/src/modules/map/EnemyInforItem.js:18`) và không có
  hệ số nhân chỉ số địch ⇒ `d4_mul`/`d5_mul` không dùng được cho Tranh Bá.
- `ninja_hard.d3_apple` mặc định **3 → 1** (d3 chỉ nếm thử, d4/d5 mới là nguồn Mật Quyển chính).
  Chữ luật: `server/rule_vars.js` thêm `ninja_ratio_d4_start/end`, `ninja_ratio_d5_start/end` (câu luật
  Tranh Bá không nêu con số nên chưa cần OVERRIDE ở `client/src/mainCtrl/RuleText.js`).

**Bảng đo** — `work/tools/sim/tb_hard_calib.js` (3 hồ sơ × d4/d5 × đợt 1/5/10/15; 8 hạt giống/ô; engine
`work/server/battle/engine_node.js` — cùng engine đấu trường). Trận Tranh Bá THẬT do client mô phỏng nên
cột thắng chỉ là **tham chiếu**; cột "CŨ" = đúng đội địch đó nhưng cấp/phẩm theo công thức cũ (chính là
mức sàn) ⇒ so hai cột thắng là thấy độ khó đã tăng. Hồ sơ dựng tay dùng trang bị cơ bản 20001–20006 +
ngọc 40101–40103 lv5 + bí kíp 30101–30104; `heroPower` vẫn cộng điểm trang bị nên P của hồ sơ có đồ cao
hơn sức thật ⇒ tỉ lệ thắng tuyệt đối thấp hơn người chơi thật (đo lại bằng `T199_NOGEAR=1` khi đó P =
chỉ số thật, và mức sàn chi phối vì địch theo công thức cũ vốn đã 1,1–1,4×P).

| Hồ sơ | Độ khó | Đợt | P người chơi | Địch MỚI (cấp/phẩm) | Địch/P | Thắng MỚI | Địch CŨ (cấp/phẩm) | Thắng CŨ |
| thường | d4 | 1 | 26537 | 29449 (95/12) | ×1.11 | 0% | 29449 (95/12) | 0% |
| thường | d4 | 5 | 26537 | 30891 (99/12) | ×1.16 | 13% | 30891 (99/12) | 13% |
| thường | d4 | 10 | 26537 | 29454 (112/12) | ×1.11 | 0% | 29126 (108/12) | 13% |
| thường | d4 | 15 | 26537 | 35879 (115/12) | ×1.35 | 0% | 35879 (115/12) | 0% |
| thường | d5 | 1 | 26537 | 33100 (100/13) | ×1.25 | 0% | 33100 (100/13) | 0% |
| thường | d5 | 5 | 26537 | 34628 (104/13) | ×1.30 | 0% | 34628 (104/13) | 0% |
| thường | d5 | 10 | 26537 | 35127 (144/13) | ×1.32 | 0% | 32588 (113/13) | 0% |
| thường | d5 | 15 | 26537 | 41773 (120/13) | ×1.57 | 0% | 41773 (120/13) | 0% |
| khá | d4 | 1 | 47193 | 40099 (181/13) | ×0.85 | 75% | 36125 (135/13) | 75% |
| khá | d4 | 5 | 47193 | 45474 (181/14) | ×0.96 | 75% | 37855 (139/13) | 100% |
| khá | d4 | 10 | 47193 | 52249 (183/15) | ×1.11 | 0% | 35454 (148/13) | 63% |
| khá | d4 | 15 | 47193 | 59016 (269/14) | ×1.25 | 0% | 43520 (155/13) | 25% |
| khá | d5 | 1 | 47193 | 47210 (221/14) | ×1.00 | 38% | 40212 (140/14) | 63% |
| khá | d5 | 5 | 47193 | 53938 (161/15) | ×1.14 | 0% | 42062 (144/14) | 100% |
| khá | d5 | 10 | 47193 | 62273 (203/17) | ×1.32 | 0% | 39354 (153/14) | 50% |
| khá | d5 | 15 | 47193 | 70793 (211/15) | ×1.50 | 0% | 50260 (160/14) | 0% |
| mạnh | d4 | 1 | 60067 | 56190 (195/15) | ×0.94 | 75% | 56190 (195/15) | 75% |
| mạnh | d4 | 5 | 60067 | 58867 (199/15) | ×0.98 | 13% | 58867 (199/15) | 13% |
| mạnh | d4 | 10 | 60067 | 66492 (239/17) | ×1.11 | 0% | 55179 (208/15) | 38% |
| mạnh | d4 | 15 | 60067 | 75021 (248/16) | ×1.25 | 0% | 66147 (215/15) | 0% |
| mạnh | d5 | 1 | 60067 | 60588 (200/16) | ×1.01 | 0% | 60588 (200/16) | 0% |
| mạnh | d5 | 5 | 60067 | 68541 (209/17) | ×1.14 | 0% | 63461 (204/16) | 0% |
| mạnh | d5 | 10 | 60067 | 70126 (270/17) | ×1.17 | 0% | 59385 (213/16) | 0% |
| mạnh | d5 | 15 | 60067 | 89396 (270/17) | ×1.49 | 0% | 76721 (220/16) | 0% |

14/11 (Claude): hạ hệ số vì đo thắng 0% từ đợt 10 kể cả hồ sơ mạnh; người dùng muốn khó hơn cũ 'xíu xiu'.

Đọc bảng: người chơi THƯỜNG (không đồ) chạm **sàn** ⇒ địch y như trước (d4 đợt 15: 115/phẩm 12 = 35.879,
đúng bằng cách cũ). Người chơi KHÁ/MẠNH có đồ: địch tăng theo đợt (d4 0,8→0,95×P; d5 0,9→1,1×P) và
tuyệt đối mạnh hơn hẳn cách cũ (khá d4 đợt 10: 35.454 → 52.249; mạnh d5 đợt 15: 76.721 → 89.396). Tỉ lệ
thắng trên engine **không đơn điệu** theo tỉ lệ lực chiến (cùng tỉ lệ nhưng đội hình địch khác nhau cho
0–100%: quét `d4_ratio_end` cho hồ sơ khá ở d4 đợt 15 được ×0,92 → 25%, ×1,0 → 0%, ×1,25 → 0%), nên chỉ
số đáng tin là **tỉ lệ lực chiến**; muốn nới/tight thì sửa 4 tunable ratio ở trên (không cần deploy code,
không cần build client).

## J201 — Ác Mộng (d5) dùng MỐC CỐ ĐỊNH, Địa Ngục (d4) vẫn theo lực chiến (người dùng 14/11)

Người dùng chốt: **"độ khó cao nhất Tranh Bá phải BẮT BUỘC người chơi đủ lực chiến, đá, trang bị, bậc
phẩm tới đâu mới đi full được"** và làm rõ **"mốc cứng chỉ áp cho độ khó cao nhất của Tranh Bá thôi"** ⇒
d5 (Ác Mộng) KHÔNG được co giãn theo P người chơi; d4 (Địa Ngục) giữ nguyên đường J199 "địch mạnh dần
theo lực chiến của bạn".

### Công thức (`work/server/handlers/zz_modes.js`)
- d5 đợt `w` (1..15): mốc **cố định** `a = ninja_hard.d5_power_start` (đợt 1), `b = ninja_hard.d5_power_end`
  (đợt 15), nội suy **hình học** `mốc(w) = a·(b/a)^((w−1)/14)` ⇒ đợt 1 = 52.000, đợt 5 ≈ 60.435,
  đợt 10 ≈ 70.226, đợt 15 = 88.000. KHÔNG đọc P người chơi (không còn `d5_ratio_start/end` — đã XOÁ khỏi
  `tunables.js` để không còn tunable chết).
- Cấp/phẩm địch d5 vẫn do `pickNpcLevel` dựng (cấp nhỏ nhất đạt mốc, trần cấp 270, phẩm hợp lệ của 5 id),
  **giữ nguyên SÀN** `d5_lv`/`d5_q` như J199 ⇒ người chơi yếu không bị hạ khó.
- d4: giữ `P × r4(w)` (tuyến tính `d4_ratio_start`→`d4_ratio_end`, J201 = 0,30→0,58) + sàn `d4_lv=40`,
  `d4_q=2`. Sàn d4 được NÂNG so với J199 (5/1) vì đo trên người chơi thật thấy nhóm GIỮA thắng 83% đợt
  15 — địch của nhóm này đã chạm sàn nên hệ số không còn tác dụng, phải nâng sàn mới khó lên được.

### Trần engine ⇒ vì sao mốc d5 sống ở thang ~50–90k, không phải thang P hiển thị
`MonsterUnitGenerater.gen(id, quality, lv)` chỉ nhận cấp/phẩm (client không có hệ số nhân chỉ số địch), nên
lực chiến địch tối đa = **cấp 270 + phẩm 17** của đúng 5 id địch: đo được **73.531–89.516** tuỳ đội hình
(d4 đợt 15 = 83.057; d5 đợt 15 có boss 11000/11040/11060 = 89.516). Trong khi đó **P hiển thị** của người
chơi mạnh nhất thật là 150.969 và của đội CHIẾU full đồ là 766.325 ⇒ **không thể** đặt mốc theo P hiển thị
(địch sẽ luôn ở trần). Vì vậy mốc d5 nằm ở thang **lực chiến ĐỊCH** 52.000 → 88.000 (88.000 = 98,3% trần
của đội boss), và P hiển thị chỉ dùng để GIẢI THÍCH vì sao người chơi thấy mình "khỏe" mà vẫn thua.

### Mốc ↔ P: đo bằng đội THẬT rồi nâng bằng hệ thống thật (`work/tools/sim/real_milestones.js`)
P = `playerNinjaPower` (đúng công thức client `Hero.getPower`, đã gồm trang bị/ngọc/bí kíp); "chỉ số thật"
= `state.heroPower` (chỉ số engine dùng khi đánh). Đội CHIẾU = đội mạnh nhất thật (34 ninja, phẩm 7) nâng
lên cấp 270 rồi mở các mốc tiến hoá thật (Lục Đạo 1 = phẩm 11, Thức Tỉnh 1 = phẩm 13 — 14/11; bảng đo bên dưới chạy ở phẩm 12, CHƯA đo lại) + đá/trang bị
21701–21705 + bí kíp đỏ 30601–30606 lv20 + ngọc 40110/40210/40310 lv10:

| Mốc | cấp | phẩm | P (hiển thị) | chỉ số thật |
|---|---|---|---|---|
| Đội mạnh nhất THẬT hiện tại (P1) | 150.969 | — | 150.969 | 18.535 |
| Lục Đạo 1 (phẩm 11) | 270 | 11 | 49.845 | 49.757 |
| Thức Tỉnh 1 (phẩm 12, đo cũ) | 270 | 12 | 54.295 | 54.207 |
| Thức Tỉnh 1 + đá + trang bị + bí kíp đỏ (phẩm 12, đo cũ) | 270 | 12 | 766.325 | 56.647 |

Đọc bảng: **P hiển thị bị bí kíp/ngọc/trang bị thổi phồng** (766.325 so với 56.647 chỉ số thật). Mốc d5
đợt 1 = **52.000** tương đương "phẩm 12 (Thức Tỉnh 1 cũ) + đồ cơ bản"; đợt 15 = **88.000** nằm TRÊN chỉ số
thật của mọi đội CHIẾU ⇒ đợt 15 chỉ thắng được nhờ đúng bộ đá + trang bị + bí kíp đỏ + ngọc (đo thực tế ở
§Bảng đo J201 bên dưới: đội CHIẾU full thắng d5 đợt 15, đội phẩm 11/12 không đồ thắng 0%).

### Chữ luật
`server/rule_vars.js` xuất `ninja_d5_power_start/end` (định dạng `thousands()` = "52.000"/"88.000") và
`ninja_ratio_d4_start/end`; `client/src/mainCtrl/RuleText.js` (OVERRIDE `RuleView_05`) in
"**Ác Mộng: đợt 1 cần khoảng {ninja_d5_power_start} lực chiến, đợt 15 cần khoảng {ninja_d5_power_end} lực
chiến**" + "**Địa Ngục: địch mạnh dần theo lực chiến của bạn**" ⇒ admin đổi tunable là chữ luật đổi theo.

## §J234a — đo CẢ LƯỢT trên realcopy

`work/tools/sim/real_tb_run.js`: 26 nhân vật có power_top5>0, nhãn theo thứ hạng cột DB (không xếp lại theo snapshot), 3 seed 1000+s×7919; mỗi trận cộng (wave−1)×104729+(attempt−1)×15485863. Trung vị số đợt qua, không thuê lính. Mỗi trận chọn tối đa 5 ninja sống theo snapshot heroPower×hp/maxhp. Giữ HP/nộ nhà cả lượt và HP/nộ địch sau thua; tối đa 40 trận/đợt. Không có ca chạm giới hạn 40 trong các bảng toàn dân dưới đây.

Nguồn giữ trạng thái: `AfterNinjaFight`, `work/server/handlers/zz_modes.js:745-766`; `FightLayer.expeditionEndHandler` (khối gửi kết quả), `FightScene.js:1280-1307`. Khối dựng địch trong `ExpeditionEmbattleView.js:697-707` dùng:
```js
if (gameHegemony.npc_data[this._npc_arr[i]])
{
    mu.setHp(gameHegemony.npc_data[this._npc_arr[i]].hp);
    mu.setPower(gameHegemony.npc_data[this._npc_arr[i]].power);
}
```
Đoạn này áp cho địch đã đánh nhưng chưa thắng. Đây là luật có sẵn, không thêm điều kiện từ chối.

### Hiện trạng và ba ứng viên — đủ toàn bộ nhân vật

Mỗi ô = trung vị số đợt **qua được d4/d5**. D=display ratio 0,15→0,30; R=real 2→4; R+=real 3→6. P=hiển thị/chỉ số thật của top5; P thật cộng state.heroPower của ninja gốc, P hiển thị cộng hero_snapshot.heroPower. Cả d4 và d5 ứng viên dùng P từng người. `fixed fail` = trung vị số đợt qua của lượt chỉ 5 ninja ban đầu +1 (ứng viên D), không phải cùng seed trạng thái với lượt tự đổi đội; dấu — là qua hết. `swap` trong log chỉ là lần đội chọn khác top5 ban đầu, không chứng minh bắt buộc đổi.

| Nhân vật | Nhóm | P display/real | Hiện trạng | D | R | R+ | fixed fail d4/d5 |
|---|---|---|---|---|---|---|---|
| P1 | TOP | 374115/20982 | 15/14 | 15/14 | 15/14 | 15/14 | 10/14 |
| P2 | TOP | 305939/19004 | 1/8 | 13/14 | 15/14 | 7/7 | 10/11 |
| P3 | TOP | 163055/20590 | 13/14 | 15/14 | 15/14 | 5/5 | —/15 |
| P4 | TOP | 146155/18649 | 8/10 | 15/14 | 13/13 | 7/7 | —/15 |
| P5 | TOP | 150594/19227 | 8/3 | 15/14 | 12/12 | 6/6 | —/15 |
| P6 | GIUA | 66678/16544 | 15/2 | 15/15 | 11/11 | 4/4 | —/— |
| P7 | GIUA | 47935/18072 | 15/0 | 15/14 | 2/2 | 0/0 | —/15 |
| P8 | GIUA | 35087/13423 | 15/0 | 15/15 | 5/6 | 0/0 | —/— |
| P9 | GIUA | 21454/11257 | 1/0 | 1/10 | 0/0 | 0/0 | 1/6 |
| P10 | GIUA | 18075/3325 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P11 | GIUA | 16832/16602 | 15/0 | 15/14 | 2/2 | 0/0 | 6/8 |
| P12 | GIUA | 13319/13239 | 0/0 | 0/1 | 0/0 | 0/0 | 1/2 |
| P13 | GIUA | 12722/12614 | 0/0 | 0/1 | 0/0 | 0/0 | 1/2 |
| P14 | MOI | 9318/9049 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P15 | MOI | 1334/1250 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P16 | MOI | 976/884 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P17 | MOI | 670/610 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P18 | MOI | 600/540 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P19 | MOI | 573/513 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P20 | MOI | 589/529 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P21 | MOI | 516/456 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P22 | MOI | 516/456 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P23 | MOI | 185/165 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P24 | MOI | 185/165 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P25 | MOI | 185/165 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| P26 | MOI | 185/165 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |

Hiện trạng P1 d4 mỗi đợt 1 trận; d5 đợt 1–14 mỗi đợt 1 trận, đợt 15 thua sau 8 trận. P2 d4: `1,6`; d5: `1,1,1,1,1,1,1,4,6`. P3 d4: `1,1,1,1,2,2,1,2,2,1,2,7,2,20`. Log lưu số trận từng đợt của seed đại diện có số đợt qua bằng trung vị; đây không phải trung vị độc lập số trận từng đợt.

### Công thức thử và đánh giá

`--mul "1:1,15:2"` nội suy tuyến tính; `--mulfn "..."` là biểu thức JS nhận w,d,P,base,target. Áp sau dựng lên Hero và các trường BattleUnit đã sao chép: maxhp/hp, physicDmg, magicDmg, physicDef, magicDef. HP còn giữ bằng giá trị tuyệt đối sau trận, không nhân lại mỗi lần tái chiến. Nộ giữ nguyên.

Với `--ratio start,end`: target=P×[start+(end−start)×(w−1)/14]. Chọn cấp/phẩm thấp nhất đủ target như pickNpcLevel, giữ sàn hiện tại lấy từ NinjaFightInfo khi tắt tỷ lệ; không đủ thì lấy cấp270/phẩm tối đa chung đội. Gọi B là tổng state.heroPower đội vừa dựng: **mul=max(1,target/B)**. Trần B phụ thuộc đội từng đợt, không cố định 89k. Nội suy target rồi chia B, không nội suy mul ở hai đầu.

Lưới mẫu P1/P6/P14: display 0,025→0,05; 0,05→0,10; 0,075→0,15; 0,10→0,20; 0,15→0,30; 0,20→0,40; 0,30→0,60; real 0,5→1; 0,75→1,5; 1→2; 1,5→3; 2→4; 3→6; 4→8. Bảng toàn dân phía trên đo thêm 3 ứng viên (mỗi ứng viên 52 ô, 3 seed).

| ratio start→end | pmode | P1 d4/d5 | P6 d4/d5 | P14 d4/d5 |
|---|---|---|---|---|
| 0.025→0.05 | display | 15/15 | 15/15 | 0/0 |
| 0.05→0.10 | display | 15/15 | 15/15 | 0/0 |
| 0.075→0.15 | display | 15/15 | 15/15 | 0/0 |
| 0.10→0.20 | display | 15/14 | 15/15 | 0/0 |
| 0.15→0.30 | display | 15/14 | 15/15 | 0/0 |
| 0.20→0.40 | display | 13/13 | 15/15 | 0/0 |
| 0.30→0.60 | display | 2/2 | 15/14 | 0/0 |
| 0.5→1 | real | 15/15 | 15/15 | 0/0 |
| 0.75→1.5 | real | 15/15 | 15/15 | 0/0 |
| 1→2 | real | 15/15 | 15/15 | 0/0 |
| 1.5→3 | real | 15/14 | 14/14 | 0/0 |
| 2→4 | real | 15/14 | 11/11 | 0/0 |
| 3→6 | real | 15/14 | 4/4 | 0/0 |
| 4→8 | real | 8/8 | 0/0 | 0/0 |

| Ứng viên | TOP d4 / d5 min–max | GIỮA d4 / d5 min–max | Đánh giá |
|---|---|---|---|
| Hiện trạng | 1–15 / 3–14 | 0–15 / 0–2 | khác lớn so với chỉ đo một trận |
| D | 13–15 / 14–14 | 0–15 / 0–15 | TOP d5 đều, GIỮA chưa đều |
| R | 12–15 / 12–14 | 0–11 / 0–11 | TOP đều hơn về d4, GIỮA quá khó |
| R+ | 5–15 / 5–14 | 0–4 / 0–4 | quá khó |

**Chưa tìm được bộ đạt đồng thời mục tiêu d4 hết15 + đổi đội khoảng10, d5 thường dừng10–12 cho cả TOP/GIỮA.** Không có bằng chứng chọn real tốt hơn display trên toàn dân; display giữ tiến độ GIỮA tốt hơn, real thu hẹp một số dải TOP. Dàn ninja, kỹ năng và sàn cấp/phẩm vẫn gây chênh lệch. Đề xuất tunable để J234b tiếp tục dò: `pmode=display`, `d4_ratio_start=0.15`, `d4_ratio_end=0.30` là mốc thử chưa đạt; d5 `ratio_start/end=chưa xác định`, công thức mul như trên. Không khuyến nghị phát hành các hệ số này. Nhóm MỚI không dễ hơn theo trung vị số đợt; chưa chứng minh theo toàn bộ phân phối seed.

## §J234c — hiệu chỉnh cả lượt (15/11)

Tạm chọn để tiếp tục đo: `depth_n=12`, `depth_pmode=0` (display), d4 `0.075→0.15`, d5 `0.15→0.30`, `k_up=0.08`, `k_down=0.08`, `mul_max=6`. Chưa đạt mục tiêu cân bằng và không phát hành cấu hình này như kết quả tối ưu. Sàn legacy vẫn áp dụng qua `max(legacy, depth target)`.

| Nhóm/đại diện | Ngày 1 d4/d5 | Ngày 7 d4/d5 | Grow 1.5 | Grow 2 |
|---|---:|---:|---:|---:|
| TOP P1 | 1/2 | 1/2 | 4/7 | chưa đo xong |
| TOP P2 | chưa đo | chưa đo | chưa đo | chưa đo |
| GIỮA P6 | chưa đo | chưa đo | chưa đo | chưa đo |
| GIỮA P7 | chưa đo | chưa đo | chưa đo | chưa đo |

Đo thăm dò bộ cũ `d4=0.10→0.20`, `depth_n=15` cho P6: d4 ngày 7 và grow 1.5 vẫn qua 15 liên tục, chưa có lần đổi đội; không đạt d4. P1 tại `d4=0.05→0.10` và `0.075→0.15`, n=12, đã hội tụ k=0.7 nhưng chỉ qua 1–7 đợt. Chưa có lưới đầy đủ để kết luận bộ điểm tốt nhất hoặc xác nhận d5/growth trên toàn nhóm.

`SweepNinja` d4/d5 đánh dấu `depth_run.swept`; `nextK` bỏ qua lượt đã sweep. Kiểm regression có ca đánh tay rồi sweep giữ k và đối chứng âm lượt đánh dở không sweep vẫn giảm k.

### Bằng chứng chạy

- `MOCK_PORT=62830 PGDATABASE=ninja_test node work/tools/sim/real_tb_run.js --calibrate-grid --top 1 --days 7 --seeds 3 --grow 1.5,2` → `/tmp/j234c_gridtop.log`; dừng sớm sau cấu hình đầu do chi phí, không dùng kết quả làm lưới.
- `MOCK_PORT=62833 PGDATABASE=ninja_test node work/tools/sim/real_tb_run.js --only 6,7 --depthn 15 --d4ratio 0.1,0.2 --d5ratio 0.15,0.3 --kup 0.08 --kdown 0.08 --days 7 --seeds 3 --grow 1.5,2` → `/tmp/j234c_validation.log`; P6 d4 ngày 7=15, grow 1.5 ngày 7 median 15, không phù hợp mục tiêu.
- `MOCK_PORT=62835 PGDATABASE=ninja_test node work/tools/sim/real_tb_run.js --only 1,6,7 --depthn 12 --d4ratio 0.075,0.15 --d5ratio 0.15,0.3 --kup 0.08 --kdown 0.08 --days 7 --seeds 3 --grow 1.5,2` → `/tmp/j234c_ratio075.log`; P1 d4 ngày 7 median=1, k=0.7.
- `node work/tools/tests/t234b_tb_depth.js` và các regression còn lại: chưa chạy.

Chưa làm / nghi ngờ: lưới đủ nhóm, kiểm sàn master toàn bộ nhóm MỚI, regression danh sách yêu cầu, và chọn bộ thỏa mục tiêu. Click UI không áp dụng cho simulator CLI.

## §J238 — trần phẩm và cấp địch d4/d5 (người dùng 15/11)

Địa Ngục và Ác Mộng dùng `qCap = max(lowQ, min(topQ, myQ + ninja_hard.q_over_max))` và `lvCap = max(1, min(270, teamLv + ninja_hard.lv_over_max))`. `myQ` là phẩm cao nhất trong toàn bộ ninja sở hữu; `teamLv` là cấp đội. Hai tunable mới mặc định **2 bậc phẩm / 10 cấp**, miền chỉnh lần lượt **0–10 / 0–300**. Ví dụ phẩm 7, cấp đội 54 ⇒ địch tối đa phẩm 9, cấp 64 (trong dải phẩm hợp lệ).

Sàn cấp/phẩm cũ được kẹp xuống hai trần trước khi tìm phương án vượt mục tiêu ít nhất. Không đạt mục tiêu thì dùng `{lvCap, qCap}`; hệ số `npc_mul = TB.mulFor(newTarget, npcTeamPower(heroes, lvCap, qCap), cfg)` chỉ bù mục tiêu độ sâu mới, không bù legacy (J234d), dùng `mul_max=24` (đo J238, xem bảng cuối §J238). Boss đợt 15 d5 dùng cùng trần và dải phẩm chung của cả năm con (J167). d1–d3 giữ nguyên.

`real_tb_run.js` dùng cùng sàn/trần và đối chiếu toàn bộ 15 đợt với handler qua `--self-check`. Log SEED ghi `myQ/teamLv`, `npcQMax/npcLvMax/npcMulMax` và `capShort` (đợt đã nhân tối đa nhưng lực chiến còn dưới mục tiêu); không tự nâng `mul_max`. Kết quả một lượt đo bộ A và các kỳ vọng test cũ xung đột trần mới được ghi tại `work/tools/reports/T238.md`.

### Đo mul_max 6 / 12 / 24 (J238, 15/11; log /tmp/j244_mm{6,12,24}.log)
Số đợt qua /15 (ngày1 / ngày7 / grow1.5 ngày1→ngày7). Phẩm/cấp địch lớn nhất so với ta: P1 q9/lv70 so myQ7/teamLv60; P2 q9/lv65 so 7/55; P3 q9/lv64 so 7/54. `npcMulMax` = hệ số nhân lớn nhất. `short` = có đợt hụt mục tiêu (capShort).

| NV | d | mul_max 6 | mul_max 12 | mul_max 24 (npcMulMax) |
|---|---|---|---|---|
| P1 | d4 | 15/15/15→15, hụt nhiều đợt | 15/15/15→15, hụt 6–8 đợt ở grow | 15/15/15→15, không hụt (mul 5.7/9.0/14.6) |
| P1 | d5 | 14/14/15→15, hụt 8–15 đợt | 14/12/14→14, hụt 6–15 | 14/12/10→11, không hụt (mul 8.5/13.5/20.3) |
| P2 | d4 | 15/15/15→15, hụt từ grow | 15/15/13→15 | 15/15/13→15 (mul 3.7/5.5/8.2) |
| P2 | d5 | 13/12/14→12, hụt grow | 13/12/12→12, không hụt | 13/12/12→12 (mul 5.6/6.1/9.1) |
| P3 | d4 | 15/15/15 | 15 (ngày1) | 15/15/15 (mul 2.2/3.4/5.6) |
| P3 | d5 | chưa có trong 3 log mm; lượt đo trước: 14 ngày7, grow 14–15 | - | - |
| P6,P7,P8,P11 và còn lại | | chưa đo | chưa đo | chưa đo |

Kết luận: mul_max 6 làm địch hụt mục tiêu (kết quả "qua nhiều" là do địch yếu hơn mục tiêu, không đáng tin); 12 vẫn hụt ở người mạnh nhất; 24 không hụt, người mạnh nhất cần ~9–20×. Chọn `ninja_hard.mul_max = 24` (trần phẩm q_over_max=2, cấp lv_over_max=10, k_max=3 giữ nguyên). P1 d5 grow1.5 còn 10–11 đợt = chênh lực chiến thật, không phải do trần. Việc theo dõi sau deploy: đo ngày 7 cho P6/P7/P8/P11 bằng bản sao VPS mới.

## 15/11 — Phẩm + cấp địch d4/d5 leo theo đợt (người dùng giao, `ninja_hard.tier_mode`=1)
Lực chiến mục tiêu GIỮ như cũ (d4 P×r(w), d5 mốc 52k→88k; hệ số ẩn `mul` bù khi cấp/phẩm chưa đủ mốc). Đổi phần phẩm/cấp:
- Phẩm cao nhất của người chơi < `q_stage2_from` (15 = VQ1): phẩm địch = phẩm đó +1 (đợt 1–5), +2 (6–10), +3 (11–15), cả d4 và d5.
- ≥ VQ1: phẩm CỐ ĐỊNH — d4 đợt 1–`d4_vq2_waves`(10) VQ2 (q16), còn lại VQ3 (q17); d5 đợt 1–`d5_vq2_waves`(5) VQ2, còn lại VQ3. 17 = trần game.
- Cấp địch = cấp đội + `lv_over_max` + bước×(w−1), bước d4 `d4_lv_step`=5, d5 `d5_lv_step`=10, tối đa 270.
- Phẩm luôn kẹp trong dải phẩm hợp lệ của 5 ninja địch (boss d5 đợt 15 như cũ). `tier_mode`=0 quay về cách J238 (trần cố định). Test: t199 mục F.
