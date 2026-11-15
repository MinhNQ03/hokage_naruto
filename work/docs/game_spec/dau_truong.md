# Đấu Trường (+ Lôi Đài/Bóng Tối, liên server) — TSb

Nguồn: `work/decoded/res_vn/res/ConfigData.json` (bảng `global_var`, `goods2`, `shop`, `box_drop`,
`arena_rank_box`, `arenateam_rank_box`, `cs_arena_rank_box`, `cs_arenateam_rank_box`, `daily_task`,
`achievement`), client `work/client/src/modules/pk/*`, `modules/Shadow/*`, `modules/crossPK/*`,
`modules/crossShadow/*`, `baseModel/PkVo.js`, `baseModel/Player.js`, `baseModel/Army.js`,
`MainScene.js`, chuỗi `work/client/res_vn/language/vn.json` (khoá `PkExplain_*`, `ShadowExplain_*`,
`CS_PkExplain_*`, `CS_ShadowExplain_*`, `error_*`, `MailReward_*`).
Thưởng hạng đấu trường + thư thưởng hạng: **xem `thu.md` mục "Thưởng hạng Đấu Trường (bảng
`arena_rank_box`, 17 dòng)"** — file này không chép lại.

## Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở màn chọn chế độ | icon "Đấu Trường" ở làng (`LANSTR.menuarena`) → `ArenaModeView` | cấp đội ≥ `ARENA_OPEN_LV` = **10** | `MainScene.js:2363-2371` (`goPkArea`), khoá hiện ở `MainScene.js:554-557`, mở khoá màu vàng `MainScene.js:318-323` |
| Chế độ 1: Đấu Trường xếp hạng | thẻ "ĐẤU TRƯỜNG XẾP HẠNG" → `PkView` | như trên | `pk/ArenaLimitedView.js:52-67` (thẻ 1) + `:166-175` (bấm thẻ ⇒ `new PkView`), `pk/PkView.js:5` |
| Chế độ 2: Đấu Trường giới hạn (Arena Limited) | thẻ "ĐẤU TRƯỜNG GIỚI HẠN" → khung limited trong cùng file | không check cấp | `pk/ArenaLimitedView.js:69-83` (thẻ 2) + `:167-169` (⇒ `new ArenaLimitedView`), `:1063` (`LimitedArenaInfo`) |
| Lôi Đài Kage (影之竞技场 = "bóng tối") | icon "Lôi Đài Kage" (`LANSTR.menushadowpk`) → `ShadowView` | cấp đội ≥ `DARK_ARENA_OPEN_LV` = **52** **và** ≥ **15** ninja | `MainScene.js:2374-2387` (`goShadowPkArea`), khoá `MainScene.js:562-566` |
| Màn chọn liên server | icon "Đấu Trường LSV" (`LANSTR.cs_shadow`) | không check cấp ở icon (check nằm trong từng chế độ) | `MainScene.js:2389-2405` (`goCossShadow`), khoá hiện `MainScene.js:519-523` |
| LSV 1v1 | `CrossBattleChoose` → nút 1v1 → `CrossPKMainView` | cấp đội ≥ `CS_ARENA_OPEN_LV` = **70** | `crossPK/CrossBattleChoose.js:68-86` (check cấp `:71-75`) |
| LSV 7v7 (Lôi Đài LSV) | nút 7v7 → `CrossShadowMainView` | `CS_DARK_ARENA_OPEN_LV` = **70** + ≥ **15** ninja | `crossPK/CrossBattleChoose.js:92-111` (check cấp `:94-98`, check 15 ninja `:101-105`) |
| Xếp hạng | nút "Xếp hạng" trong từng màn | — | `PkView.js:486-490`, `ShadowView.js:526-541`, `CrossPkView.js:629` |
| Nhật ký trận | nút "Nhật ký" | — | `PkView.js:492-496` (`PkFightNotes` → `ArenaFightHistory`), `ShadowFightNotes.js:51` |
| Shop đấu trường | nút "Đổi" trong `PkView` | — | `PkView.js:474-478` (`ShopNinja(ShopType.SHOP_PK, 7001)`) |
| Shop Lôi Đài | nút "Đổi" trong `ShadowView` | — | `ShadowView.js:548-551` (`ShopNinja(ShopType.SHOP_SHADOW, 13001)`) |
| Mua thêm lượt | nút "Mua" trong `PkView`/`ShadowView` | VIP ≥ `need_vip_lv` của dòng giá tương ứng | `PkView.js:532-556`, `ShadowView.js:398-421` |
| Xoá thời gian chờ | nút "Trọng trí"/"Chờ" khi đang CD | đủ kim cương = `ARENA_CD_COST_STONE` = **50** | `PkView.js:509-530`, `ShadowView.js:373-394` |
| Điểm bóng tối theo mùa | nút "Nhận" trong `ShadowView` | có `total_point` > 0 | `ShadowView.js:549-579` (`ReceiceDarkArenaRecordPoint`) |

Ghi chú: `ArenaModeView` (màn chọn 2 chế độ) là **màn tự viết trong bản test**, không có trong game
gốc — chuỗi tiếng Việt hard-code, có shim `ccui` giả ở đầu file (`pk/ArenaLimitedView.js:1-6`,
`:29-99`). Chế độ "giới hạn" (`LimitedArena*`) cũng là tính năng tự thêm.

## Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `ArenaInfo` | `[]` | `rank` (client dựng `new PkVo(rank)` nên phải là **object** PkVo: `rank, def_heros, atk_heros, fight_value, win_count, player_name, player_lv, icon, fighter_id, server_id`), `lastFightTime` (giây), `fightCount` (số trận **đã** dùng) | `PkView.js:60-90`, `:164`; `PkVo.js:5-77` |
| `MatchFighters` | `[]` | object khoá theo hạng: `{rank: PkVo…}`; client tự gán `pkVo.rank = index` | `PkView.js:93-163`, `:464` |
| `PlayerArenaInfo` | `[fighter_id]` | `def_heros` (JSON string mảng hero record đầy đủ), `fight_value`, `win_count` | `PkFoeItemRender.js:61-83`, `PkRankItemRender.js:64` |
| `SetArenaLineup` | `[1\|2, "id,id,…"]` (1 = đội công, 2 = đội thủ) | `{}` | `PkTeamSet.js:487`, `Army.js:174-178`; `PkVo.TEAM_ATK=1`, `TEAM_DEF=2` (`PkVo.js:92-93`) |
| `ArenaFight` | `[fighter_id, "FIGHT_SCENE", "id,id,…", 2, requestId]` | `arena_request_id` (khớp requestId), `skipReply`, `isWin` (1/0), `fight_data` (replay), `seed`, `settled`, `reward{gold, items[{id,count}]}` | `PkTeamSet.js:519-563` |
| `ArenaFightReport` | `[fighter_id, isWin, seed]` | `isWin`, `reward` — client đối chiếu `isWin` với kết quả replay, lệch ⇒ `ERROR_REPLAYDATA` | `battle/ReplayScene.js:709-757` |
| `ArenaRank` | `[]` | `ranks[]` (mỗi phần tử = PkVo) | `PkRankView.js:44-66` |
| `ArenaFightHistory` | `[]` | `history[]` → `PkNoteVo` | `PkFightNotes.js:31-49` |
| `DailyGet` | `["PLAYER_GOODS2_COUNT_ID_3001"]` | `key`, `value` = số lần đã mua | `PkView.js:168-202` |
| `BuyGoods2` | `[3001]` | `{}` | `PkView.js:551` |
| `ClearArenaFightCD` | `[]` | `{}` | `PkView.js:528` |
| `DarkArenaInfo` | `[]` | `rank` (object: `rank, def_heros_1, def_heros_2, def_heros_3`), `fightCount`, `lastFightTime`, `hour_point`, `total_point` | `ShadowView.js:56-190`, `:194`; `ShadowView.js:265-270` |
| `MatcDarkhFighters` | `[]` | object khoá 1..5 (mỗi giá trị `fighter_id, player_name, player_lv, icon, fight_value, rank`) | `ShadowView.js:582-605` |
| `PlayerDarkArenaInfo` | `[fighter_id]` | `def_heros_1..3` (JSON string hero record), `win_count` | `Shadow/ChallengeItemRender.js:53-66`, `zzz_record_fixes.js:8-11` (chú thích shape) |
| `SetDarkArenaLineup` | `[1\|2, ids1, ids2, ids3]` | `{}` | `ShadowView.js:167`, `ShadowSetView.js:333`, `ShadowEmbattleView.js:367` |
| `DarkArenaFight` | `[player_id]` | `local_fight=1`, `seeds[3]`, `def_heros_1..3` (bản ghi `newHero` đầy đủ chỉ số), `def_name/def_lv/def_icon`, `foe_id` — client TỰ CHẠY 3 ván (mock không có engine sinh replay; J64 #139 theo cách `ArenaFight` #117). Kết quả báo `ArenaFightReport [foe_id, thắng_chung, "ván1,ván2,ván3", "seed1,seed2,seed3", replay1..3]` | `ShadowEmbattleView.js:363-420` (nhánh `local_fight`), `ShadowEmbattleView.js` `ShadowArenaLocal` |
| `DarkArenaRank` | `[]` | `ranks[]` | `ShadowView.js:527-540` |
| `DarkArenaFightHistory` / `DarkArenaFightHistoryInfo` | `[]` / `[id, ván]` | `history[]` / `history` | `ShadowFightNotes.js:38-51`, `NotesViewItemRender.js:91-144` |
| `ReceiceDarkArenaRecordPoint` | `[]` | `point` (>0 ⇒ hiện `RewardView`; ≤0 ⇒ "Hiện không có thưởng để nhận") | `ShadowView.js:549-579` |
| `LimitedArenaInfo` | `[]` | `day, revision, rank, lastFightTime, buyCount, attack[], defense[]` | `ArenaLimitedView.js:1063-1075` |
| `LimitedArenaOpponents` / `LimitedArenaRank` / `LimitedArenaHistory` | `[]` | danh sách hiển thị theo tab | `ArenaLimitedView.js:1246`, `:787`, `:844` |
| `LimitedArenaLineup` | `["attack"\|"defense", ids, day, revision]` | state mới | `ArenaLimitedView.js:560`, `:1321` |
| `LimitedArenaFight` | `[fighter_id, day, revision]` | `reward`, replay như arena | `ArenaLimitedView.js:632-635`, `:1347` |
| `LimitedArenaBuyFights` / `LimitedArenaClearCD` | `[day, revision, buyCount]` / `[day, revision, lastFightTime]` | state mới | `ArenaLimitedView.js:1186`, `:1178` |
| `CrossServerStatus` | `[]` | `features[{feature, enabled, message}]` — **cửa vào liên server**; `enabled !== true` ⇒ toast `message` | `netWork/Netty.js:363-397` (`withCrossAccess`) |
| `CrossArenaInfo` | `[]` | `rank`, `fightCount`, `lastFightTime`, `arena_lv` | `crossPK/CrossPkView.js:250`, `:606` |
| `CrossMatchArenaFighters` / `CrossArenaRank` / `CrossArenaAllRankInfo` | `[]` / `[level]` / `[]` | danh sách đối thủ / `ranks[]` / `{my_info{lv,cur_rank,min_lv,max_lv}, "<lv>"{lv,min_lv,max_lv,data{icon,player_name,server_id,ranks[]},ranks[]}}` — **mỗi mốc cấp BẮT BUỘC có `data`** (J117: thiếu ⇒ listener ném `reading 'icon'` ⇒ bảng mốc cấp trống + toast lỗi) | `crossPK/CrossPKChallengeView.js:80`, `CrossPkRankView.js:206`, `CrossPKMainView.js:84`, `CrossPKMainViewItem.js:30-31` |
| `CrossArenaFight` | `[server_id, player_id]` | replay | `crossPK/CrossPKEmbattleView.js:463` |
| `CrossPlayerArenaInfo` | `[lv, server_id, fighter_id]` | thông tin đối thủ | `CrossPkRankItemRender.js:64` |
| `CrossSetArenaLineup` | `[1\|2, ids, idsBan1, idsBan2]` | `{}` | `crossPK/CrossPKEmbattleView.js:465`, `CrossPKSetView.js:362` |
| `CrossDarkArenaInfo` / `CrossDarkArenaRank` / `CrossMatcDarkhFighters` | `[]` / `[level]` / `[]` | như Lôi Đài nhưng liên server | `crossShadow/CrossShadowView.js:232`, `:627`, `:693` |
| `CrossDarkArenaAllRankInfo` | `[]` | **đúng dạng như `CrossArenaAllRankInfo`** (mỗi mốc cấp có `data{icon,player_name,server_id,ranks[]}` — J117) | `crossShadow/CrossShadowMainView.js:67-170`, `CrossShadowMainViewItem.js:30` |
| `CrossDarkArenaFight` | `[server_id, player_id]` | replay 3 ván | `crossShadow/CrossShadowEmbattleView.js:389` |
| `CrossSetDarkArenaLineup` | `[1\|2, ids1…ids7]` (**7 đội**) | `{}` | `crossShadow/CrossShadowView.js:205` |
| `CrossReceiceDarkArenaRecordPoint` | `[]` | `point`, `left_point` | `crossShadow/CrossShadowView.js:665` |
| `CrossClearArenaFightCD` / `CrossClearDarkArenaFightCD` | `[]` | `{}` | `CrossPkView.js:495`, `CrossShadowView.js:479` |

## Quy tắc (config)

### 1. Mở khoá
| Việc | `global_var` | Giá trị | Nguồn |
|---|---|---|---|
| Đấu trường | `ARENA_OPEN_LV` | **10** | `global_var`; `MainScene.js:552`, `:2364` |
| Lôi Đài Kage (bóng tối) | `DARK_ARENA_OPEN_LV` | **52** | `global_var`; `MainScene.js:562`, `:2375` |
| Lôi Đài Kage — số ninja | (hằng client) | **≥ 15** (`gamePlayer.getHeros.length < 15`) | `MainScene.js:2379-2383` |
| LSV 1v1 | `CS_ARENA_OPEN_LV` | **70** | `global_var`; `CrossBattleChoose.js:71-75` |
| LSV 7v7 | `CS_DARK_ARENA_OPEN_LV` | **70** + ≥15 ninja | `global_var`; `CrossBattleChoose.js:94-98` |
| Điểm bóng tối LSV tối đa | `CS_DARK_ARENA_MAX_POINT` | **1 000 000** | `global_var`; `error_65014`; `CS_ShadowExplain_rule` điều 10 |

Ngoài ra liên server còn phụ thuộc `CrossServerStatus`: mọi màn LSV phải qua `Netty.withCrossAccess`
(`Netty.js:363-397`) và chỉ mở khi `features[feature].enabled === true`.

### 2. Lượt khiêu chiến / ngày và hồi giữa 2 trận
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Đấu trường: lượt miễn phí/ngày | **5** (`PkView.DAILY_FIGHTS`) | `pk/PkView.js:604` |
| Lôi Đài: lượt miễn phí/ngày | **5** (hằng số viết trong view, không đọc config) | `Shadow/ShadowView.js:173`, `:280` (`(5-fightCount)` / `"/5"`) |
| LSV 1v1 / 7v7 | **5 lượt miễn phí/ngày**, reset 05:00, CD 10 phút (cùng khung với đấu trường, dùng chung biến `fightCount`) | `CS_ShadowExplain_rule` điều 6; `CrossPkView.js:250-288`, `CrossShadowView.js:232-270` |
| Làm mới lượt | **5h sáng** mỗi ngày | `PkExplain_pkintro3` điều 4; `ShadowExplain_rule` điều 9 |
| Hồi giữa 2 trận | **600 giây = 10 phút** (`PkView.TIME_COLD`) | `pk/PkView.js:605`; dùng lại cho Lôi Đài `ShadowView.js:175`, `:500` |
| Xoá CD bằng kim cương | Đấu trường `ARENA_CD_COST_STONE` = **50**; Lôi Đài `DARK_ARENA_CD_COST_STONE` = **50**; LSV 1v1 `CS_ARENA_CD_COST_STONE` = **50**; LSV 7v7 `CS_DARK_ARENA_CD_COST_STONE` = **100** | `global_var`; `PkView.js:224,510`, `ShadowView.js:285,374` |
| Điều kiện hiện CD | `fightCount < 5` **và** `lastFightTime > 0` và `now − lastFightTime < 600` | `PkView.js:124-131`, `ShadowView.js:173-177` |

### 3. Giá mua thêm lượt (bảng `goods2`)
| Việc | `goods2.id` | Số dòng | `price` | `price_type` | `need_vip_lv` | `value` (lượt/lần) |
|---|---|---|---|---|---|---|
| Đấu trường ("竞技场挑战次数5次") | **3001** | 21 (`buy_count` 1…21) | 50 | 2 = kim cương | 2…20 (`buy_count`+1) | **+5** |
| Lôi Đài Kage | **12001** | 10 | 100 | 2 | 1…10 | **+3** |
| LSV 1v1 (`ID_CS_Arena_BUY`) | **18001** | 2 | 300 / 500 | 2 | 1 | **+3** |
| LSV 7v7 (`ID_CS_SHADOW_BUY`) | **15001** | 50 | 300 / 400 / 500 | 2 | 1…10 | **+3** |
| Refresh shop đấu trường (`ID_SHOP_PK`) | **7001** | 10 | 10…100 (bước 10) | 2 | 0 | 1 lần |
| Refresh shop Lôi Đài (`ID_SHOP_SHADOW`) | **13001** | 10 | 10…100 (bước 10) | 2 | 0 | 1 lần |

`price_type` đọc theo `ConfigGoods2.PRICE_*`: 1 vàng, 2 kim cương, 10 Điểm Đấu Trường (ninjacoin),
11 Điểm Tranh Bá, 12 Điểm Cống Hiến, 13 Xu Kage, 14 điểm LSV (`baseConfig/ConfigGoods.js:85-95`).
Client hiện dòng giá `Config.goods2[id][count+1]` và ẩn nút mua khi `vip_lv + 1 <= count`
(`PkView.js:180-198`, `ShadowView.js:217-228`).

### 4. Đổi hạng khi thắng
- Đấu trường: "Khiêu chiến thắng, nếu hạng bên công **thấp hơn** (số lớn hơn) sẽ đổi hạng với bên
  thủ" — `PkExplain_pkintro3` điều 2.
- Lôi Đài: "Khi bên công chiến thắng, nếu bên thủ có hạng cao hơn, hai bên sẽ đổi hạng cho nhau" —
  `ShadowExplain_rule` điều 7.
- LSV 1v1/7v7: cùng quy tắc đổi hạng, thêm luật cấm ninja và "4 trận thắng trước" cho 7v7
  (`CS_PkExplain_rule` điều 2-4 cho 1v1; `CS_ShadowExplain_rule` điều 3-5 cho 7v7).

### 4b. Dải hạng ĐỐI THỦ bốc được — MỘT NỬA hạng (#167, J97) + TOP 4 (J99)
Luật do người dùng quan sát game gốc 2026-11-07, nguyên văn: "hạng 130 thấy cao nhất 65, 65→32, 49→24,
25→12, 21→11, hạng 10 thấy được hạng 1". Dải đối thủ (luôn hạng CAO hơn mình = số hạng nhỏ hơn):
- `r > 10` ⇒ `[floor(r/2), r-1]`; `r ≤ 10` ⇒ `[1, r-1]`.
- **Top 4 (J99)** — luật người dùng chốt từ game gốc 2026-11-07, nguyên văn: "hạng 1 thấy 2,3,4; hạng 2
  thấy 1,3,4; hạng 3 thấy 1,2,4; hạng 4 thấy 1,2,3 (= {1,2,3,4} trừ chính mình, 3 ô, cả Đấu trường lẫn
  Lôi Đài, 'Đổi' vẫn trả đúng 3 ô này)". ⇒ `r ≤ 4` ⇒ dải = `{1,2,3,4} \ {r}` (KHÔNG liền mạch: hạng 2
  thấy cả hạng 1 cao hơn lẫn 3,4 thấp hơn); màn nào hỏi bao nhiêu ô cũng chỉ ra đúng 3 hạng này.
- **Đánh người hạng THẤP hơn mình** (số hạng LỚN hơn, chỉ xảy ra ở top 4): thắng hay thua đều KHÔNG đổi
  hạng ai, lịch sử hai bên vẫn ghi dòng với `rank_change` = 0 — đúng `PkExplain_pkintro3` điều 2 ("chỉ
  đổi khi bên công hạng thấp hơn và thắng", xem §4a).
- Số ô theo màn (Đấu trường 5, Lôi Đài 3, liên server theo client); bốc NGẪU NHIÊN trong dải, nút
  "Đổi" phải khác danh sách lần trước, bỏ đối thủ đang trong trận nếu đã có.
- Nguồn code: `work/server/arena_ladder.js` (`rankBand`/`matchRanks`); Lôi Đài
  (`work/server/dark_arena.js` `rankBand`/`foeRanks`) gọi CHUNG — không tự tính dải. Công thức cũ
  `step = round(r/25)` (commit f223c82b) KHÔNG có nguồn nên đã bỏ.
- Quan sát "21→11" không khớp `floor(21/2) = 10` (lệch 1 hạng); code theo công thức người dùng chốt.

### 5. Chốt bảng + gửi thưởng qua thư (hai nguồn lệch nhau — ghi cả hai)
| Chế độ | Mốc chốt | Nguồn |
|---|---|---|
| Đấu trường (thường) | **20:00** — **LUẬT CHỦ GAME 2/11 (giờ Việt Nam)**: chốt hạng và phát thư lúc 20:00 | chủ game 2/11; `PkExplain_pkintro3` điều 7; `MailReward_21hourpaiming` ("8 giờ tối hôm nay (GMT+8)") |
| Đấu trường (thường) | ~~21:00~~ — chú thích GM `GMSendArenaReward` "九点发送竞技场奖励" **không còn dùng**: chủ game 2/11 chốt 20:00 | `mainCtrl/Command.js:320` (xem thêm `thu.md` mục thưởng hạng) |
| Lôi Đài Kage (bóng tối) | **21:00** — **LUẬT CHỦ GAME 2/11 (giờ Việt Nam)**: phát thư hạng loại 15 lúc 21:00 (rương `box_id2`) | chủ game 2/11; `ShadowExplain_rule` điều 1; `MailReward_Shadow` ("9PM hôm nay") |
| Đấu trường giới hạn | **20:00** — chốt hạng + phát thư (LUẬT CHỦ GAME 2/11); chế độ **chưa model** | chủ game 2/11; `side_effects.js` `ARENA_LIMITED_MAIL_HOUR` |
| LSV 1v1 | **20:00** chốt hạng; thư ghi "tính đến 21:30" | `CS_PkExplain_rule` điều 5; `MailReward_x_arena_info` |
| LSV 7v7 | **22:00** — "Mỗi ngày vào 22:00 … giải quyết xếp hạng"; thư ghi "10PM hôm nay" | `CS_ShadowExplain_rule` điều 1; `MailReward_x_shadow` |
| Loại thư | Đấu trường: 2 (thưởng hạng ngày), 6 (lần đầu top 2000), 7 (hạng cao nhất mới); Bóng tối: **15**; LSV 7v7: **16**; LSV 1v1: **18** | `baseModel/Mail.js:28,32,33,40,41,43`; bảng nội dung xem `thu.md` mục "Quy tắc — loại thư" |
| Nội dung thưởng hạng HẰNG NGÀY (loại 2) | `arena_rank_box` (17 dòng, box 80001…80017) — **xem `thu.md` mục "Thưởng hạng Đấu Trường (bảng `arena_rank_box`, 17 dòng)"** | `arena_rank_box`; client `mainCtrl/Config.js:886-896` |
| Luật thư loại 6/7 (KC leo hạng + mốc lần đầu) | **luật chủ game 2/11**: loại 7 = `best_cũ - hạng_mới`; top 2000 (loại 6) / top 1000 / top 100 (loại 3 + `params.intro`) mỗi mốc 1000 KC đúng MỘT lần, CHỈ khi trận này vượt mốc (`best_cũ > mốc >= hạng_mới`), không trao bù, không dùng `arena_rank_box`, mỗi nhân vật theo từng server — **xem `thu.md` mục "Thư loại 6 và 7"** | chủ game 2/11; `side_effects.js`; `tests/t15a_task_mail.js`, `tests/t11e_arena_mail.js` |

### 6. Bảng xếp hạng theo config
| Bảng | Số dòng | Cột | Dùng ở đâu |
|---|---|---|---|
| `arena_rank_box` | **17** | `rank_start, rank_end, box_id, box_id2, box_id_3` | thưởng hạng đấu trường thường — **`thu.md`** |
| `arenateam_rank_box` | **17** | `rank_start, rank_end, point` (điểm, **không** phải box) | client **không** đọc bảng này (không thấy tham chiếu trong `work/client/src`) ⇒ không xác định được công dụng từ client |
| `cs_arena_rank_box` | **81** = 9 mức `level` (70, 90, 110, 130, 150, 170, 190, 210, 230) × 9 khoảng hạng (1 / 2 / 3 / 4-5 / 6-10 / 11-20 / 21-50 / 51-100 / 101-200) | `level, rank_start, rank_end, box_id` — box **81951…81959** | thưởng hạng LSV 1v1 |
| `cs_arenateam_rank_box` | **17** | `rank_start, rank_end, point, bonus_rate` | client không đọc ⇒ không xác định |
| Nội dung box LSV | `81951` = vật phẩm 10120 ×89 + KC ×890 + vàng ×890 000; `81959` (hạng 101-200) = 10120 ×2 + KC ×20 + vàng ×20 000 | | `box_drop` box 81951…81959 |
| Hạng > 200 | không có dòng ⇒ không có thưởng | | cả 3 bảng |

### 7. Shop đấu trường — KHÔNG phải shop id 8001
| Việc | Giá trị thật | Nguồn |
|---|---|---|
| Shop đấu trường = `shop.shop_type` **4** ("竞技商人"), dòng id **19…24** | giá 400 (id 19-21) / 800 (id 22-24), `price_type` **10 = Điểm Đấu Trường (ninjacoin)**, `box_id` 70041…70046 | bảng `shop`; `ShopNinja.js:572` (`ShopType.SHOP_PK = 4`) |
| Pool box 70041 | hồn ×8 (type 6: 20170, 20180, 20290, 20340, 20350, 20360, 20420, 20520) + "Chiến Thuật" ×15 + item 60030 ×15 + vé 40010 ×30 | `box_drop` box 70041; box 70044 (800 điểm) nhân đôi số lượng |
| `goods2` **7001** = phí làm mới shop đấu trường (không phải id shop) | 10…100 KC | `ConfigGoods.js:102`; bảng `goods2` |
| `goods2` **8001** = làm mới shop **Tranh Bá** (忍界争霸), không liên quan đấu trường | 10…100 KC | `ConfigGoods.js:103`; `shop.shop_type` 5 = "忍界商人" id 25…30 |

### 8. Khung giờ không khiêu chiến được
| Nguồn | Nội dung | Ghi chú |
|---|---|---|
| chuỗi `error_20008` | "00:00 đến 08:00 không thể khiêu chiến" | mã lỗi server trả về; client **không** có check giờ (grep `getHours`/`new Date()` trong `modules/pk`, `modules/Shadow` = 0 kết quả) |
| chuỗi `error_70000` | "Đấu trường đóng cửa từ 22:00 đến 08:00 hàng ngày" | lệch với `error_20008` — hai mã khác nhau, không xác định mã nào đang dùng |
| chuỗi `error_20012` | "Không thể khiêu chiến từ 22:00 đến 24:00 hàng ngày" | mã thứ ba, cũng lệch |
| `ShadowExplain_rule` điều 12 | "0h~8h không thể khiêu chiến" (Lôi Đài) | khớp `error_20008` |
| `CS_ShadowExplain_rule` điều 8 (LSV 7v7) | "X-Server không khả dụng trong 00:00 – 08:00" | khớp `error_20008` |
| Lôi Đài: ẩn đội hình | top 500 ẩn đội 3, top 50 ẩn thêm đội 2, hạng 1 ẩn tất cả | `ShadowExplain_rule` điều 11 |

### 9. Điểm đấu trường (ninjacoin) và Xu Kage
| Việc | Giá trị | Nguồn |
|---|---|---|
| Trường dữ liệu | `Player.arena_point` (Điểm Đấu Trường), `dark_arena_point` (Xu Kage), `cs_dark_arena_point` | `baseModel/Player.js:29,33,34`, đọc từ `PlayerInfo.player_attr` `:315,320,321` |
| Nhận từ box thưởng | `box_drop` `type` **9** = điểm đấu trường; `type` **11** = Xu Kage | `baseConfig/ConfigBoxDrop.js` (xem `cot_truyen.md` mục 2); mock: `work/server/state.js:209,211` |
| Trừ khi mua shop đấu trường | `price_type` **10** → trừ `arena_point` | `Player.js:667-668`; mock `state.js:228` |
| Điểm mỗi trận thắng | **không xác định được từ config/client** (server tính; client chỉ hiện `reward{gold, items}` của trận) | `PkTeamSet.js:547-548`, `ReplayScene.js:821-825` |
| Bóng tối theo mùa | `hour_point` (tích luỹ/giờ), `total_point` (đã tích), nhận bằng `ReceiceDarkArenaRecordPoint` → `point`; trần 1 000 000 | `ShadowView.js:265-270,549-579`; `CS_DARK_ARENA_MAX_POINT`; `error_65014` |
| Tốc độ tích luỹ/giờ theo hạng | Bảng `arenateam_rank_box` (17 dải phủ **1..200**, `point` 50/47/44/41/38/35/32/29/26/25/23/21/19/17/15/13/11) — **suy đoán có căn cứ**: đúng 17 dải tới 200 khớp điều 13, bản LSV là `cs_arenateam_rank_box` (500..50 + `bonus_rate`); config **không nối trực tiếp** bảng này với `hour_point` ⇒ nếu sai thì sửa MỘT chỗ `dark_arena.hourRate` |
| Dải hạng KHỞI ĐẦU của Lôi Đài | **chưa xác định** (config không có bảng hạng, client không nói): mock cấp hạng trống ngẫu nhiên trong **101–200** | `server/dark_arena.js` `START_MIN/START_MAX` |
| Điều kiện tích luỹ | 12h–23h, top 200, hạng càng cao tốc độ càng nhanh | `ShadowExplain_rule` điều 13 (Lôi Đài); `CS_ShadowExplain_rule` điều 9 (LSV) |

### 10. Đội hình phòng thủ
| Chế độ | Số đội | Ghi chú | Nguồn |
|---|---|---|---|
| Đấu trường | 1 đội, **tối đa 5** ninja | chọn >5 ⇒ chặn (`PkView_teammore`) | `PkTeamSet.js:472-476` (chặn `army_arr.length > 5` khi vào trận) |
| Lôi Đài Kage | **3 đội** × 5 ninja (mỗi đội ≥1) | client tự chia 15 ninja đầu tiên nếu chưa có đội thủ | `ShadowView.js:73-107`, `ShadowExplain_rule` điều 3, `ShadowSetView.js:333` |
| LSV 1v1 | 1 đội + **2 đội cấm** (mỗi đội ≤5 ninja, ninja phải thức tỉnh) | 3 cột `CS_PK_SetView_team1/2/3` | `CrossPKSetView.js:362`, `CS_PkExplain_rule` điều 2-4 |
| LSV 7v7 | **7 đội** (mỗi đội ≥1 ninja), thắng **4** đội trước | `CrossSetDarkArenaLineup` gửi 7 nhóm; luật ở `CS_ShadowExplain_rule` điều 3-4 | `CrossShadowView.js:205`, `CrossShadowEmbattleView.js:393` |
| Lưu đội thủ đấu trường | đổi trong `PkTeamSet` ⇒ `Army.updatePkDef` ⇒ gửi `SetArenaLineup [2, str]` + lưu localStorage | | `PkTeamSet.js:427`, `Army.js:174-178` |

### 11. Trận đấu
- Tự động, người chơi không can thiệp; quá thời gian = thua (`PkExplain_pkintro3` điều 1, 3).
- Lôi Đài: thể thức **3 ván thắng 2**, tiêu diệt hết ninja đối phương là thắng (`ShadowExplain_rule`
  điều 4, 5).
- Không chọn được đối thủ đang trong trận (`PkExplain_pkintro3` điều 6).
- Client chặn khi hết lượt (`PkFoeItemRender_cishuyongwan`) hoặc đang CD (`PkFoeItemRender_lengque`)
  — `ShadowView.js:583-590`.
- Replay: client kiểm `bm`, `result`, `seed`, `arena_protocol === 2`, `maxframetime > 0`, sai ⇒
  toast `ERROR_REPLAYDATA` (`PkTeamSet.js:533-541`).
- Lôi Đài (J64): server KHÔNG sinh replay. `DarkArenaFight` trả `local_fight` + 3 seed + 3 đội thủ; mỗi
  ván client chạy một `FightScene` thật (auto), ván 3 xong báo `ArenaFightReport` — server áp hạng và
  lưu biên bản từng ván (`arena_replay.round*`) cho Lịch sử. Thoát giữa trận = chỉ bỏ phần XEM: client
  mô phỏng nốt ván đang chạy + các ván còn lại bằng chính engine với cùng seed rồi báo kết quả THẬT.
- Lưu replay (J242, hạn kỹ thuật do người dùng chốt 15/11): `replay.keep_days=14`,
  `replay.keep_mb=150` MiB dữ liệu nén, `replay.keep_max=6000` biên bản mỗi server, chỉnh qua tunables.
  Mỗi biên bản một dòng `server_state` (`arenaReplay:<fightId>`); nạp được khối cũ `arenaReplay`.
  Bỏ theo tuổi rồi dung lượng/số lượng, cũ nhất trước; Lôi Đài bỏ nguyên trận (3 ván × 2 phía),
  tuổi tính theo biên bản mới nhất của trận. Đây là hạn vận hành, không thêm câu từ chối hay luật game.

Số liệu: các lệnh đã dùng (python3 vì `ConfigData.json` rất lớn):
`python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print([ (r['k'],r['v_string']) for r in d['global_var'] if 'ARENA' in r['k']])"`;
`...print([r for r in d['goods2'] if r['id']==3001])` (và 12001, 15001, 18001, 7001, 13001);
`...print([r for r in d['shop'] if r['shop_type']==4])`;
`...print(len(d['arena_rank_box']), len(d['arenateam_rank_box']), len(d['cs_arena_rank_box']), len(d['cs_arenateam_rank_box']))`.

## Hiệu ứng phụ
- **Nhiệm vụ ngày**: `daily_task` `task_type` **8** = "Đấu trường — Khiêu chiến đấu trường 2 lần"
  (`daily_task` dòng task_type 8, cột `amount` = 2); danh sách nhiệm vụ dựng từ `Config.daily_task`
  (`modules/honor/MissionMain.js:26-27`, bảng mã loại ở `baseModel/Mission.js:111-112`). Lôi Đài /
  LSV **không** có nhiệm vụ ngày riêng.
- **Thành tựu**: `achievement` `target_type` **7** = lần đầu lọt top BXH Đấu Trường —
  id 70001 top 10000 (KC ×40), 70002 top 1000 (KC ×80), 70003 top 500 (KC ×160), 70004 top 100
  (KC ×320), nối nhau bằng `pre_id`; khi vào `PkView` lần đầu client bắn
  `EventConst.redMarkHonor` (`pk/PkView.js:86`) → `DropMenu.updateHonorGet` (`utils/DropMenu.js:137-139`).
- **Chấm đỏ**: chỉ có chấm đỏ **thành tựu** nói trên; trong `modules/pk`, `modules/Shadow`,
  `modules/crossPK`, `modules/crossShadow`, `MainScene.js` không có `redPoint`/`RedPoint`/`hongdian`
  (grep 0 kết quả) ⇒ **không** có chấm đỏ riêng cho Đấu trường.
- **Battle pass**: không liên quan — overlay dev-only, nhiệm vụ mock là "Đăng nhập"/"Chiến đấu"
  (`work/server/handlers/z_seed_battlepass.js:24-28`), không có mục đấu trường.
- **Sự kiện**: bảng `server_activity` chỉ có 1 dòng (nạp lần đầu/quà tân thủ) ⇒ không có sự kiện đấu
  trường.
- **Thư**: thắng/đổi hạng ⇒ thư loại 7 (KC leo hạng = `best_cũ - hạng_mới`) + thư mốc lần đầu 6/3
  (top 2000/1000/100, mỗi mốc 1000 KC một lần); chốt bảng ⇒ thư loại 2 (đấu trường), 15 (bóng tối),
  16/18 (LSV) — nội dung từng loại **xem `thu.md` mục "Quy tắc — loại thư" và "Thư loại 6 và 7"**.
- Nhận thư ⇒ cộng vàng/KC/Điểm Đấu Trường/Xu Kage (`box_drop` type 4/5/9/11).

## Kỳ vọng cho tài khoản mới
- Tài khoản mới: cấp đội **1** (`work/server/state.js:86`; config `level` cấp 1) ⇒ icon **Đấu Trường
  bị khoá** (cần `ARENA_OPEN_LV` = **10**), hiện ổ khoá có nhãn "LV10" (`MainScene.js:552-557`).
  Bấm vào vẫn chỉ hiện "Đội đạt cấp 10 mở" (`MainScene.js:2364-2368`).
- **Lôi Đài Kage khoá 2 lớp**: cần cấp **52** (`DARK_ARENA_OPEN_LV`) **và** ≥ **15** ninja; tài khoản
  mới chỉ có `INIT_HEROS` = **10070** (1 ninja) ⇒ chắc chắn bị chặn
  (`MainScene.js:2375-2383`, `global_var.INIT_HEROS`).
- **Đấu Trường LSV khoá**: 1v1/7v7 cần cấp **70** (`CS_ARENA_OPEN_LV` / `CS_DARK_ARENA_OPEN_LV`).
  Tài khoản test admin (`MOCK_ADMIN=1`, cấp 50 — `state.js:83`) mở được Đấu trường nhưng **vẫn khoá**
  Lôi Đài (50 < 52) và LSV (50 < 70).
- Ngay khi mở được Đấu trường: **5/5 lượt**, chưa có CD (`lastFightTime = 0`), hạng = hạng server trả,
  Điểm Đấu Trường = **0** (`state.js:91`) ⇒ **chưa mua được gì** trong shop đấu trường (giá thấp nhất
  400 điểm).
- Mua lượt: mọi dòng `goods2` 3001 đều **50 kim cương / +5 lượt**, `need_vip_lv` = `buy_count` + 1
  (1→2, 2→3, … 21→20). Tài khoản mới có `INIT_STONE` = 10 000 KC và `INIT_VIP` = **8** (`global_var`).
  Giới hạn thực tế: client ẩn nút khi `vip_lv + 1 <= count` ⇒ `count ≥ 9` (`PkView.js:187-198`), còn mock
  đòi `need_vip_lv` của dòng `rows[count]` = `count + 2` ⇒ với VIP 8 mua được **7 lần** (count 0…6).
- Đội hình thủ mặc định: nếu server trả `def_heros` rỗng, client tự lấy `gameArmy.common_str`
  (đội hình thường) làm đội thủ (`PkView.js:72-86`).

## Hiện trạng mock (đối chiếu)

> **Cách đọc bảng này:** đây là **ảnh chụp lúc viết đặc tả** (mock 8899 thời TSb). Các dòng ghi
> **"T12 đã sửa"** là hiện trạng sau nhánh `task/T12-chat-arena-beast` (bảng hạng chung
> `server/arena_ladder.js`), kiểm bằng `tools/tests/t11h_arena.js`, `t11c_arena.js`, `t11e_arena_mail.js`,
> `t3q4_arena_mail.js`. Dòng không ghi chú vẫn là ảnh chụp cũ.

Đã kiểm trực tiếp qua WebSocket `ws://127.0.0.1:8899` bằng `node` + `ws` (chỉ lệnh đọc, không gọi
`ArenaFight`/`BuyGoods2` để không đổi state dùng chung): `ArenaInfo`, `MatchFighters`, `ArenaRank`,
`PlayerArenaInfo`, `DailyGet`, `DarkArenaInfo`, `DarkArenaRank`, `MatcDarkhFighters`,
`LimitedArenaInfo`, `CrossBossInfo`, `CrossServerStatus`, `ReceiceDarkArenaRecordPoint`, `RaidInfo`.

| Hạng mục | Handler | Đúng/sai/thiếu + lý do |
|---|---|---|
| `ArenaInfo` | `handlers/zz_arena.js` (`ArenaInfo`) | **T12 đã sửa**: `rank` là **object PkVo** của chính mình (`PkView.js:68` `new PkVo(data.rank)`), `lastFightTime` = mốc bắt đầu chờ 600 s (`PkView.TIME_COLD`), `fightCount` = số lượt ĐÃ dùng. **Hạng lúc mở lần đầu**: `arena.rank = 0` (chưa vào) → server cấp một hạng TRỐNG ngẫu nhiên **2000–4000** (không đè người khác), mốc cấp 10 do client chặn (`MainScene.js:336`), server không chặn |
| `ArenaRank`, `MatchFighters`, `PlayerArenaInfo` | `handlers/zz_arena.js` + `server/arena_ladder.js` | **T12 đã sửa**: bảng hạng là bảng **CHUNG theo server** (lưu Postgres `server_state` name `arena`). `ArenaRank` = top 50 + dòng của mình; `MatchFighters` = 5 hạng LÂN CẬN (khoá = số hạng, `PkView.js:97-100`)
— khi hạng > 4 là 5 hạng bốc trong dải §4b; ở top 4 (J99) là 3 hạng còn lại của 1..4 (`arena_ladder.matchRanks`). Mọi hạng không có người thật là **NPC** `fighter_id = 900000 + hạng` (900001 = hạng 1, Lv45 Jounin+1), 5 ninja, kỹ năng Lv1, phẩm theo dải `BANDS`. Người chơi **offline vẫn bị khiêu chiến** qua thẻ đội thủ đã lưu |
| `ArenaFight` | `handlers/zz_arena.js` (`ArenaFight`) | **T12 đã sửa**: tiêu 1 lượt + đặt CD 600 s; kết quả do server so tổng chiến lực hai đội (`skipReply: 1`, `isWin` 0/1), **thắng mà hạng mình thấp hơn thì ĐỔI CHỖ** với bên thủ (người thật ghi qua `persist.editOther`), ghi `ArenaFightHistory`; vàng/điểm mỗi trận để rỗng vì config không có (mục 9) |
| `ArenaFightReport` | `handlers/zz_arena.js` | **T12 đã sửa**: kết quả CLIENT báo là chuẩn (`FightScene.js:883-891`, `ReplayScene.js:695-757`) — lệch với ước lượng của mock thì hoàn lại rồi áp lại; trận không còn hiệu lực → mã **18006** (không còn cảnh `ReplayScene` chờ 15 s) |
| `SetArenaLineup` | `handlers/z_seed_social.js` (+`Army.js:174-178`) | **T12 đã sửa**: lưu đội thủ thật và **cập nhật thẻ đội thủ trên bảng hạng** (`arena_ladder.saveCard`) để người khác khiêu chiến đúng đội hình mới; `ArenaInfo.rank.def_heros` trả lại đội thủ đã lưu |
| Mua lượt `BuyGoods2 [3001]` | `handlers/zzz_shop.js` | **T12 đã sửa**: đọc đúng dòng `goods2` theo bộ đếm như client (`PkView.js:180`) — không còn đòi VIP lệch ở lần mua đầu; trừ 50 KC, `fight_count -= 5` |
| `DailyGet ["PLAYER_GOODS2_COUNT_ID_3001"]` | `handlers/zzz_tasks.js` (bộ đếm ngày) | **T12 đã sửa**: trả bộ đếm mua lượt THẬT (reset 05:00 ở `side_effects.resetDayCounters`) ⇒ giá hiện đúng dòng và nút ẩn khi đã mua hết |
| `ClearArenaFightCD` / `ClearDarkArenaFightCD` | `handlers/zzz_charges.js` (`clearCd`) | **T12 đã sửa**: CD 600 s có thật nên nút xoá chờ chạy — trừ `ARENA_CD_COST_STONE` (50 KC), đưa `lastFightTime` về 0; chỉ báo lỗi khi KHÔNG có thời gian chờ |
| `DarkArenaInfo` | `handlers/zzz_dark_arena.js` + `server/dark_arena.js` | **J63 (#137) đã sửa**: trả đủ 10 trường client đọc — `rank{rank, def_heros_1..3 (**đội THỦ**, cột 2; rỗng = ""), atk_heros_1..3 (đội công, chuỗi id)}`, `fightCount`, `lastFightTime` (= `live_state.cdAt(st,"dark")`), `hour_point`, `total_point`. Trước đó `z_seed_rest.js:21` chỉ trả 2 khoá ⇒ hạng 0, "undefined/h", không CD, và **đọc nhầm đội công** vào chỗ đội thủ |
| `MatcDarkhFighters` | `handlers/zzz_dark_arena.js` (`dark_arena.match`) | **J63 đã sửa**: 3 đối thủ (client vẽ 3 ô) = 3 hạng NGAY TRÊN hạng mình; mỗi dòng có `fighter_id/player_id = 800000+hạng`, `player_name` (config `lastname`+`male_firstname`), `player_lv` = cấp đội người chơi (≥ `DARK_ARENA_OPEN_LV`), `icon` = `hero.icon` của ninja đầu đội 1 (**khác nhau giữa 3 đối thủ** — code cũ để cả 3 cùng `10010` = Hokage IV/Minato), `fight_value` = tổng `S.heroPower` của chính 15 ninja, `def_heros_1..3` (JSON `hero_id/lv/quality`), `win_count` 0. Cấp/phẩm NPC là lựa chọn của mock (luật thật không nói) |
| `PlayerDarkArenaInfo` | `handlers/zzz_dark_arena.js` (`dark_arena.foe`) | **J63 đã sửa**: `def_heros_1..3` + **`player_id`** (client gửi lại id này khi vào trận — `ShadowEmbattleView.js:363`) + `player_name/player_lv/icon/rank/fight_value/win_count`; id ngoài `800001..810000` ⇒ mã **20003** |
| `DarkArenaFight` | `handlers/zzz_dark_arena.js` (`dark_arena.fightGate`) | **J63**: kiểm đủ điều kiện rồi **từ chối bằng câu tiếng Việt** — cấp < 52 ⇒ 18003; < 15 ninja ⇒ 43003; chưa xếp đội thủ ⇒ 43003; 0h–8h ⇒ **20008** (`ShadowExplain_rule` điều 12, client KHÔNG có check giờ); hết lượt ⇒ 20006; còn CD ⇒ 20005; id lạ ⇒ 20003; qua hết ⇒ 42000 "Tính năng trận Lôi Đài 3 ván cần máy chủ thật". **KHÔNG giả replay**: client chỉ PHÁT LẠI `useZip/fightData1..3` do server sinh (`ShadowEmbattleView.js:363-420`), mock không có engine ⇒ đây là giới hạn đã biết |
| `BuyGoods2 [12001]` (nút "Mua" của Lôi Đài) / `DailyGet ["PLAYER_GOODS2_COUNT_ID_12001"]` | `handlers/zzz_shop.js` | **J63 đã sửa**: `goods2` 12001 có `type` **14** (100 KC, `value` 3 lượt, `need_vip_lv` 1..10) — trước đây type 14 không nằm trong `GOODS_SUPPORTED` nên nút chỉ hiện "chưa hỗ trợ"; nay trừ 100 KC và giảm bộ đếm lượt LÔI ĐÀI (`misc.darkArena.fightCount`), **không** đụng `arena.fight_count` |
| `ReceiceDarkArenaRecordPoint` | `handlers/zzz_dark_arena.js` (`dark_arena.claim`) | **J63 đã sửa**: điểm TÍCH LUỸ (`misc.darkArena.totalPoint`) → Xu Kage (`ActiveItem` type 7 → `attr.dark_arena_point`) rồi về 0; chưa tích được gì ⇒ `point: 0` (client hiện "Hiện không có thưởng để nhận"); chạm trần 1 000 000 ⇒ mã **65014** |
| `CrossReceiceDarkArenaRecordPoint` | `handlers/zzz_unmodeled.js:34` | **Thiếu**: lỗi "điểm bóng tối liên server chưa có" |
| `CrossClearArenaFightCD` | `handlers/zzz_charges.js` | **Còn lệch (chưa sửa)**: dùng `ARENA_CD_COST_STONE` thay vì `CS_ARENA_CD_COST_STONE` (hiện cùng 50 nên không lộ giá); phần "không tạo CD" đã hết vì T12 có CD thật |
| `CrossServerStatus` (cửa vào LSV) | `handlers/zzz_cross_arena.js` → `server/cross_arena.js` hàm `status` (J116) | **Đã mở đúng điều kiện**: `arena` (1v1) / `dark_arena` (7v7) trả `enabled: true` khi đủ cấp mở (+ 15 ninja cho 7v7, theo `CrossBattleChoose.js:70-112`); chưa đủ thì `false` kèm câu nêu mốc. `boss` ("Boss liên server chưa mở") và `guild_war` ("Bang chiến liên server chưa mở") vẫn đóng vì chưa model |
| `CrossArenaInfo` / `CrossDarkArenaInfo` / `CrossArenaRank` / `CrossDarkArenaRank` / `CrossMatcDarkhFighters` / `CrossMatchArenaFighters` | `handlers/g1.js:54,58-59,63-65`, `g2.js:10-18,34-35`, `z_seed_rest.js:20,22`, `zzz_record_fixes.js:30-31` | Trả rỗng/`ok()` — không kiểm chứng được vì cửa vào đã đóng; `CrossMatchArenaFighters` trả `{}` (không phải `{fighters: []}`) là đúng cho vòng lặp theo khoá của client |
| `CrossSetArenaLineup` / `CrossSetDarkArenaLineup` | `handlers/z_seed_social.js:68-69` | Đúng dạng (lưu 3 và 7 cột), nhưng không màn nào đọc lại ⇒ không kiểm chứng được |
| `LimitedArena*` (8 lệnh: `Info/Opponents/Rank/History/Lineup/Fight/BuyFights/ClearCD`) | **không có handler nào** (kiểm 2 cách: `node -e` nạp `work/server/rpc_handlers.js` → cả 8 lệnh MISSING; gửi WS thật `LimitedArenaInfo` → `data={}` **không kèm `error`**) | **Thiếu hoàn toàn**: server trả `{}` im lặng ⇒ callback client chạy với `_info = {}` (hạng/lượt/đội hình đều rỗng); chưa chạy thử trình duyệt nên **không xác nhận** được màn có ném lỗi hay chỉ hiện rỗng, nhưng chắc chắn **không có dữ liệu** cho chế độ thứ 2 của màn "Đấu Trường" |
| Nhiệm vụ ngày loại 8 | `handlers/zz_events.js:119-122` | **Sai**: `dailyCount()` gán `PLAYER_DIALY_TASK_<type> = max(1, amount)` cho **mọi** nhiệm vụ ⇒ nhiệm vụ "Khiêu chiến đấu trường 2 lần" nhận thưởng được mà **không cần đánh trận nào** |
| Thành tựu top BXH (type 7) | `handlers/zzz_unmodeled.js:27` (`ReceiveAchievement`) | **Thiếu**: trả lỗi "Tính năng thành tựu chưa có" ⇒ không nhận được KC của 70001-70004 |
| Thư thưởng hạng (loại 2/6/7/15/16/18) | `handlers/zz_events.js:187` (`MessageInfo`) | **Thiếu**: chỉ gieo 3 thư "Hệ thống" loại 3 (`zz_events.js:97-107`), không sinh thư loại 2/6/7/15/16/18 ⇒ không có thưởng hạng hằng ngày (chi tiết: `thu.md`) |
| Điểm Đấu Trường | `work/server/state.js:91,209,228` | Đúng cơ chế (`box_drop` type 9 cộng, `price_type` 10 trừ) nhưng **không có nguồn cộng nào chạy được** (không thư, không thắng trận) ⇒ luôn 0 |

Chi tiết lỗi: `work/tools/playtest_log.md` #46–#52, #98, #99.
