# Bang Hội (Guild) + Bang chiến + Đấu nhóm — TSb

Nguồn: `work/decoded/res_vn/res/ConfigData.json` (`global_var`, `shop`, `goods2`, `box_drop`, `equip`,
`war_rank_box`, `cs_group_fight_season_rank_box`), `res/language/vn.json`; client
`work/client/src/modules/union/*` (UnionView, CreateUnionView, JoinUnionView, FindUnionView, SetUnionView,
AlterNoticeView, ChangeCoinView, UnionManageView, ManageLookPopup, MemberManageView, InitiationApply*,
LastOnline*, UnionLog*, Worship*), `modules/war/*` (UnionWarView, JoinWarView, WarEmbattleView,
WarConst, DeclareWarRuleView, IntegralRuleView, Cross*), `modules/pk/PkTeamSet.js`, `baseModel/Army.js`,
`modules/shop/ShopNinja.js`, `MainScene.js`; mock `work/server/handlers/z_seed_guild.js`,
`zzz_unmodeled.js`, `g1..g4.js`, `z_seed_rest.js`, `z_seed_social.js`.

## Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở Bang Hội | khu "Bang Hội"/"Bang chiến" trên làng → `UnionView` | cấp đội ≥ `GROUP_OPEN_LV` = **30** | `MainScene.js:2459-2464` (`goUnion`), `:1433-1438` (`MAINSCENE.WAR_VIEW`) |
| Chưa có bang → 3 tab | "Gia nhập Bang Hội" / "Tạo Bang Hội" / "Tìm Bang Hội" | `data.playerGroup` rỗng | `UnionView.js:46-52` (`init_free`), `UnionConst.js:6-9` |
| Tạo bang | tab 2 → nhập tên (≤ **8** ký tự) + chọn biểu tượng → "Tạo Guild" | đủ `CREATE_GROUP_STONE` = **1000 kim cương** | `CreateUnionView.js:78-110`, `Cache.js:186`, `global_var.CREATE_GROUP_STONE` |
| Danh sách bang để xin vào | tab 1 → `BestMatchGroups` | — | `JoinUnionView.js:21-39` |
| Tìm bang theo ID | tab 3 → `SearchGroup [id]` | — | `FindUnionView.js:45-74` |
| Xin vào / huỷ xin | nút "Xin vào" / "Hủy mời" trên từng dòng bang | bang `join_type`: 1 = cần duyệt, 2 = vào ngay, 3 = không cho vào | `JoinUnionItemRender.js:75-115`, `UnionConst.js:30-33` |
| Đã có bang → màn chính | `UnionView` (`init_union`) — icon, tên, ID, `Thành viên: x/capacity`, tuyên ngôn, danh sách thành viên | `data.playerGroup` khác rỗng | `UnionView.js:46-49`, `:213-236` |
| Nhật ký bang | nút "Nhật ký" → `UnionLogView` (`GroupEventLogs`) | — | `UnionView.js:226-232`, `:408` |
| Trại Lính (thuê ninja) | nút "Trại Lính" → `MercenaryCampView` | — | `UnionView.js:415-462`, `global_var.GROUP_HIRE_CD_MINUTE` = 30 |
| Lễ bái (thờ thần) | nút "Lễ bái" → `WorshipView` `GetWorShipGold` → `WorshipChangeView` (3 kiểu) → `Worship` | — | `UnionView.js:465-480`, `:577-601`, `WorshipChangeItemRender.js:30-90` |
| Bang chiến | nút "Khiêu chiến" → `UnionWarView` (`GetGroupResource` → `GroupStatus` → `GroupFightStatus`) | `GROUP_OPEN_LV` = 30 (màn bang) | `UnionView.js:482-524`, `WarConst.js:6-16` |
| Bang chiến LSV | nút "Bang Chiến LSV" → `Netty.withCrossAccess("guild_war")` → `CrossUnionWarView` | liên server phải bật (`CrossServerStatus`) | `UnionView.js:528-533`, `netWork/Netty.js:363-395` |
| Khiêu chiến (đấu nhóm) | nút "Tham chiến" trong `UnionWarView` → `Registration` | bang chủ/trưởng lão; đúng khung giờ; **tài nguyên bang ≥ 5000**; bang ≥ 10 người | `UnionWarView.js:374-404`, `DeclareWarRuleView.js:14-24` |
| Shop Guild | nút "Shop Guild" → `ShopNinja(SHOP_UNION, 9001)` | cấp đội ≥ 30 | `UnionView.js:578-581`, `ShopNinja.js:370-377` |
| Quản lý bang | nút "Quản lý" (chỉ hiện khi có `playerGroup`) → `UnionManageView` | mọi vai trò ≥ 2 (trưởng lão); trưởng lão/thường bị khoá nút | `UnionView.js:273-281`, `UnionManageView.js:52-53` |

## Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `PlayerGroupInfo` | `[]` | `group{id, name, icon, notice, capacity, size, join_type, min_lv}`; `playerGroup{group_id, role}` | `MainScene.js:2465-2479`, `UnionView.js:46`, `:213-236`, `SetUnionView.js:25-27` |
| `GroupMembers` | `[group_id]` | `members[]{player_id, role, team_lv, …}` | `UnionView.js:175-211`, `:291-328` |
| `BestMatchGroups` | `[]` | `groups[]` (như `group` trên), `logs[]{group_id}` (đơn đã xin) | `JoinUnionView.js:21-39` |
| `SearchGroup` | `[group_id]` | `groups[]`, `logs[]` | `FindUnionView.js:57-74` |
| `CreateGroup` | `[tên, icon_id]` | `{}` — client chỉ cần không lỗi, rồi phát `createUnion` để tải lại | `CreateUnionView.js:96-110` |
| `ApplyGroup` / `CancelApplyGroup` | `[group_id]` | `{}` | `JoinUnionItemRender.js:98`, `FindUnionView.js:170`, `:189` |
| `GroupSetting` | `[icon_id, join_type, min_lv]` | `{}` | `SetUnionView.js:143` |
| `SetGroupNotice` | `[noi_dung]` | `{}` | `AlterNoticeView.js:63` |
| `GroupApplyLogList` | `[group_id]` | `logs[]` (đơn xin vào) | `UnionManageView.js:74` |
| `AduitGroupApplyLog` | `[player_id, 1 duyệt / 0 từ chối]` | `{logs:[]}` | `InitiationApplyItemRender.js:54`, `:72` |
| `SetGroupRole` | `[player_id, role]` (2 trưởng lão, 3 Anbu, 4 thường) | `{}` | `ManageLookPopup.js:166`, `:189`, `:235`, `:252` |
| `TransferBoss` | `[player_id]` | `{}` | `ManageLookPopup.js:217` |
| `ExitGroup` | `[player_id]` (tự rời: `gamePlayer.id`; đá: id người bị đá) | `{}` | `UnionManageView.js:197`, `ManageLookPopup.js:272` |
| `ExtendGroupBoss` | `[]` | `{}` ("Đã kế thừa Chủ Guild") | `UnionManageView.js:156-175` |
| `GroupEventLogs` | `[]` | `logs[]` | `UnionView.js:408` |
| `GetPlayerHires`, `GetGroupHires`, `GetPlayerHireEx` | `[]` | `hires[]` | `UnionView.js:415-462` |
| `GetWorShipGold` | `[]` | `gold` (vàng chờ nhận), `count2` (số lần đã lễ bái hôm nay) | `UnionView.js:465-479`, `WorshipView.js:29-33` |
| `Worship` | `[player_id, kiểu 1/2/3]` | `{}` → client mở `WorshipRewardView(type)` (chỉ hiện thể lực, đọc từ `global_var`) | `UnionView.js:584-601`, `WorshipRewardView.js:22-28` |
| `ReceiveWorship` | `[]` | `{}` (client đặt số vàng về 0) | `WorshipView.js:44-60` |
| `GetGroupResource` | `[]` | `resource` (tài nguyên bang, số) | `UnionView.js:486-499` |
| `GroupStatus` | `[]` | `status` (0 chưa khiêu chiến / 1 đã), `cs_status` | `UnionView.js:501-519`, `WarConst.js:6-8` |
| `GroupFightStatus` | `[]` | `status` (1 rảnh, 2 ghép, 3 chuẩn bị, 4 đánh, 5 kết thúc), `change_time` | `UnionWarView.js:106-125`, `WarConst.js:10-15` |
| `Registration` | `[]` | `{}` → client ẩn nút, đặt `_groupStatus = 1` | `UnionWarView.js:389-403` |
| `GroupFightInfo` | `[]` | `{}` (thông tin trận) | `JoinWarView.js:51-63` |
| `BattleInfo` | `[]` | `{}` | `JoinWarView.js:74-78` |
| `GetGroupLinuUp` | `[]` | `lineup.heros` = **chuỗi JSON** `[{"hero_id","lv"}...]` | `UnionWarView.js:77-98` |
| `SetGroupFightLineup` | `[heroIdsCSV]` | `{}` | `pk/PkTeamSet.js:454-465` |
| `SetGroupFightLineupEx` | `[heroIdsCSV]` | `{}` (lưu đội hình thủ ngoài giờ bang chiến) | `baseModel/Army.js:181-185` |
| `GroupRank` | `[]` | `groups[]{icon, name, win_count, lost_count}` | `UnionWarView.js:601-614`, `WarRankItemRender.js:21-27` |
| `OpponentInfo` | `[player_id]` | thông tin đối thủ + `atk_count` | `OpponentPlayerPopup.js:44-67` |
| `AfterGroupFight` | `[heroIds, hire_key, opponent_player_id]` | `useZip`, `fightData` (replay trận) | `WarEmbattleView.js:808-820` |
| `CsRegistration`, `CsSetGroupFightLineup`, `CsGroupFightStatus`, `CsGroupRank`, `CsGroupFightInfo`, `CsGroupSeasonRank`, `CsGetGroupLinuUp`, `CsAfterGroupFight` | như bản thường | bản liên server | `modules/war/Cross*` |

## Quy tắc (config)

### 1. Mở bang và tạo bang
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Cấp đội mở bang hội | `GROUP_OPEN_LV` = **30** | `MainScene.js:2460`, `ShopNinja.js:371` |
| Giá tạo bang | `CREATE_GROUP_STONE` = **1000 kim cương** | `CreateUnionView.js:91`, `:49` |
| Độ dài tên bang | tối đa **8** ký tự | `Cache.js:186` (`maxUnionNameLength`) |
| Bang có sẵn 3 kiểu gia nhập | 1 = cần duyệt, 2 = ai cũng vào, 3 = không cho vào | `UnionConst.js:30-33` |
| Cấp đội tối thiểu để vào bang | đặt được **30–99**, mặc định **30** | `SetUnionView.js:17`, `:112-127` |
| Không có bang | `playerGroup` rỗng ⇒ hiện 3 tab gia nhập/tạo/tìm | `UnionView.js:46-52` |

**Số thành viên tối đa theo cấp bang: KHÔNG xác định được từ config/client** — client chỉ hiện
`group.capacity` do máy chủ trả (`UnionView.js:221`: `LANSTR.UnionView_member` = "Thành viên: %s/%s").
`ConfigData` **không có bảng bang hội** (51 bảng, không bảng nào tên `group`/`guild`/`union`), và
`global_var` không có khoá nào chứa `MEMBER`.

### 2. Bang chiến / Đấu nhóm (`GROUP_FIGHT_*`)
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Ai được khiêu chiến | Chủ Guild + Trưởng Lão | `UnionWarView.js:382-386`, `DeclareWarRuleView_05` |
| Bang phải có tối thiểu | `GROUP_FIGHT_MIN_NIUM` = **10** thành viên | `DeclareWarRuleView.js:19`, `CrossUnionWarView.js:503` |
| Tài nguyên bang để khiêu chiến | `GROUP_FIGHT_RESOURCE` = **5.000** | `DeclareWarRuleView.js:18`, `CrossUnionWarView.js:498` |
| Cách tăng tài nguyên | mỗi thành viên tiêu **1 thể lực** ⇒ +1 tài nguyên bang | `DeclareWarRuleView_03` |
| Lịch | khiêu chiến trước **18:00**, chuẩn bị **18–19h**, đánh **19–21h**; sau 18h không tham chiến được | `DeclareWarRuleView_01`, `_02` |
| Ghép đối thủ | bang chiến thường: **18:00**, ghép ngẫu nhiên; số bang lẻ thì 1 bang ngẫu nhiên không có đối thủ. Luật nhóm 4 hạng thuộc bản liên server | `DeclareWarRuleView_06`, `CS_DeclareWarRuleView_06`; §J237 |
| Điểm lực chiến mỗi người góp | thường **5**, Anbu **10**, Trưởng lão **25**, Chủ Guild **50** (tính = 5 × `GROUP_FIGHT_FIGHT_POWER_LIST` đảo thứ tự: 10,5,2,1) | `IntegralRuleView.js:11`, `:21`, `IntegralRuleView_03` |
| Số lần tấn công | Chủ Guild / Trưởng lão / Anbu **4**, thành viên thường **2** (`GROUP_FIGHT_ATK_COUNT` = 4,4,4,2) | `IntegralRuleView.js:12`, `:24`, `JoinWarView.js:180-183` |
| Cướp sao | thắng mới có sao = số ninja còn sống; mỗi sao cướp được giảm 20% lực chiến đối phương; tính sao cao nhất (không cộng dồn) | `IntegralRuleView_01`, `_02`, `_03` |
| Điều kiện thắng | bên còn nhiều lực chiến hơn; bằng nhau thì bên đạt mốc **chậm hơn** thắng | `IntegralRuleView_04` |
| Hệ số thưởng khi bang thắng | `GROUP_FIGHT_WIN_MILIT` = **×3** | `IntegralRuleView.js:26`, `JoinWarView.js:134` |
| Thuê lính trong bang chiến | được, 1 lính chỉ 1 người thuê | `IntegralRuleView_07` |
| Bang chiến liên server | `CS_GROUP_FIGHT_RESOURCE` = **15.000**, `CS_GROUP_FIGHT_MIN_NIUM` = **10**, `CS_GROUP_FIGHT_ATK_COUNT` = 4,4,4,2, `CS_GROUP_FIGHT_FIGHT_POWER_LIST` = 10,5,5,3 | `CrossDeclareWarRuleView.js:18-19`, `CrossIntegralRuleView.js:11-26` |

Các hằng số bang chiến **chỉ máy chủ dùng** (client `grep` không thấy): `GROUP_FIGHT_BASE_GOLD` = 5000,
`GROUP_FIGHT_BASE_GROUP_FIGHT` = 30, `GROUP_FIGHT_PER_ATK_GOLD` = 3000,
`GROUP_FIGHT_PER_ATK_GROUP_POINT` = 10, `GROUP_FIGHT_PER_STAR_GOLD` = 1000,
`GROUP_FIGHT_PER_STAR_GROUP_POINT` = 5, `GROUP_FIGHT_NOT_MATCH_GOLD` = 500.000,
`GROUP_FIGHT_NOT_MATCH_GROUP_POINT` = 200 (bản CS gấp ~3 lần: 15000/30/… xem `CS_GROUP_FIGHT_*`).
Nghĩa của chúng suy từ tên: vàng/điểm bang nền mỗi trận, mỗi lần đánh, mỗi sao, và đền bù khi không
ghép được đối thủ — **cách cộng cụ thể không xác định được từ config/client** (không có công thức
trong client, chỉ server gốc biết).

### 3. Thưởng hạng Bang chiến — `war_rank_box` và `cs_group_fight_season_rank_box`
Hai bảng này **client không nạp** (`Config.js` chỉ nạp `arena_rank_box`, `:887-896`) ⇒ thưởng do máy
chủ trao qua **thư** (`message_type` 4/5/8/9/12 — xem [thu.md](thu.md)), nội dung hộp tra `box_drop`.

| Bảng | Số dòng | Hạng | `box_id` | Nội dung hộp (`box_drop`) |
|---|---|---|---|---|
| `war_rank_box` | **29** | 1 / 2 / 3 / 4 / 5 … 10 / 11–20 / 21–30 / 31–40 / 41–50 / 51–70 / 71–100 / 101–200 / 201–300 / 301–400 / 401–500 / 501–700 / 701–1000 / 1001–2000 / 2001–3000 / 3001–4000 / 4001–5000 / 5001–7000 / 7001–10000 / 10001–15000 | 80001 → 80029 | hạng 1: **vàng ×100.000 + KC ×1.000 + điểm đấu trường ×1.000** (type 4/5/9); hạng 4 (80004): 75.000/750/750; hạng 10 (80010): 45.000/450/450; hạng 11–20 (80011): 37.000/400/400; hạng 101–200 (80016): 22.000/200/200; hạng 10001–15000 (80029): 1.000/10/10 |
| `cs_group_fight_season_rank_box` | **20** | 1 → 81151; 2–3 → 81152; 4–5 → 81153; 6–10 → 81154; 11–20 → 81155 | 81151–81155 | 81151: **Bí đỏ (item 10140) ×200**; 81152 ×160; 81153 ×120; 81154 ×80; 81155 ×40 |

"Cho ai": `war_rank_box` theo **hạng bang trong bang chiến** (điểm/xếp hạng của bang); bảng
`cs_group_fight_season_rank_box` theo **hạng mùa bang chiến liên server**. Cả hai đều trả `box_id`, không
phải vật phẩm trực tiếp. Ngoài ra còn thưởng **cá nhân mỗi lần đánh** (×3 nếu bang thắng —
`IntegralRuleView_06`, `GROUP_FIGHT_WIN_MILIT`) và "vật tư bang để lại" gửi bằng thư loại 8
(`MailReward.js:132-134`, xem thu.md) — **không xác định được từ config** công thức chia thưởng cá nhân.

### 4. Lễ bái (thờ thần) — `global_var.WORSHIP_*`
3 kiểu, mỗi kiểu cho thể lực người đi lễ bái và vàng cho người **được** lễ bái:

| Kiểu | `type` | Giá | Thể lực nhận | Vàng cho người được lễ bái | Nguồn |
|---|---|---|---|---|---|
| Miễn phí | 1 | 0 | `WORSHIP_FREE_SP` = **15** | `WORSHIP_FREE_GOLD` = **1.000** | `WorshipChangeItemRender.js:38-44` |
| Vàng | 2 | `WORSHIP_GOLD_COST` = **3.000 vàng** | `WORSHIP_GOLD_SP` = **30** | `WORSHIP_GOLD_GOLD` = **3.000** | `WorshipChangeItemRender.js:45-56` |
| Kim cương | 3 | `WORSHIP_STONE_COST` = **100 KC** | `WORSHIP_STONE_SP` = **100** | `WORSHIP_STONE_GOLD` = **10.000** | `WorshipChangeItemRender.js:57-68` |

`WorshipView` hiện "Hôm nay bạn đã lễ bái %s lần" (`data.count2`) và số vàng chờ nhận (`data.gold`);
`ReceiveWorship` lấy vàng đó (`WorshipView.js:44-60`). Số lần lễ bái/ngày **không có trong config**
(`grep WORSHIP` trong `global_var` chỉ có 9 khoá trên).

### 5. Shop Guild (điểm bang)
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Mở ở | cấp đội ≥ `GROUP_OPEN_LV` = 30 | `ShopNinja.js:370-377` |
| Bảng giá làm mới | `goods2` id **9001** (10 dòng): 10 → 20 → … → **100 KC** theo số lần trong ngày | `ConfigGoods.js:104`, `goods2` id 9001 |
| Hàng hoá | bảng `shop` `shop_type = 6` ("公会商人" = Thương nhân bang), **6 ô**, `price_type = 12` (**điểm bang**), giá **500** (3 ô) / **1.000** (3 ô) | `shop` id 31–36, `ConfigGoods.js:89` (`PRICE_UNION = 12`) |
| Nội dung mỗi ô | `box_drop` `70061–70066`: 8 loại **hồn** ×5 (ô 500 điểm) hoặc ×10 (ô 1.000 điểm: 20050 Kakashi, 20060 Zabuza, 20140 Kimimaro, 20190 Haku, 20280 Kabuto, 20310 Deidara, 20400 Gai, 20480 Hanzo) + "Chiến Thuật" ×15/30 + "Xương Thú Lớn" ×15/30 + "Thẻ Càn Quét" ×30/60 | `box_drop` 70061–70066 |
| Ví điểm bang | `player_attr.group_point` ("忍之卷轴"); liên server: `cs_group_point` | `baseModel/Player.js:30-31`, `:672-678`, `ShopItemRender.js:89-95` |

### 6. Trại Lính (thuê ninja) và Boss bang
- Thuê ninja: `GetPlayerHireEx` → `GetGroupHires` → `GetPlayerHires` rồi mở `MercenaryCampView`
  (`UnionView.js:415-462`); hồi chiêu thuê `GROUP_HIRE_CD_MINUTE` = **30 phút** (khoá này client không
  đọc, chỉ máy chủ).
- Ba danh sách chia nhau thế này (#180): `GetGroupHires` = lính của NGƯỜI KHÁC trong bang (dùng cho tab
  "Tất cả" và màn chọn lính thuê ở Tranh Bá/`WarEmbattleView.js:399-425`/Cứ Điểm
  `MineralTeamSet.js:315`); `GetPlayerHireEx` = lính CỦA CHÍNH MÌNH, client **nối** vào tab "Tất cả"
  (`MercenaryCampView.js:34-38`) nên trả rỗng là tab đó mất lính của mình; `GetPlayerHires` = tab
  "Lính" của mình (camp_gold/hire_gold/max_gold/hire_time giây — `MercenaryCampViewItem.js:31-59`).
  `payHire` từ chối tự thuê (`E.hireOwn`) nên hai danh sách phải RỜI NHAU.
- "Kế thừa Guild" (`ExtendGroupBoss`): Trưởng lão được thay Chủ Guild nếu Chủ Guild **không online ≥
  `GROUP_BOSS_EXTEND_DAY` = 15 ngày** (`UnionManageView.js:156-163`,
  `UnionManageView_onlyinherit` = "Trưởng Lão có thể đá chủ Guild nếu không online %s ngày trở lên").
  (Tên lệnh là "boss" nhưng nghiệp vụ trong client là **kế thừa bang**, không phải gia hạn boss.)

### 7. Màn "Phát triển bang" — không có nguồn config
`UnionManageView.js:49` mở `GuildGrowthView` (`UnionView.js:669-734`); số liệu **nằm trong code**
client + `work/server/handlers/z_seed_guild.js` (cấp tối đa 10, `expRequired = 1000×lv`, quỹ đầu 5.000,
góp 100.000 vàng → +100 exp/+100 quỹ/+10 cống hiến ×5 lần/ngày, 100 KC → +500/+500/+50 ×3 lần/ngày,
3 kỹ năng HP/Công/Thủ, `cost = 500×(lv+1)`, trần `level×2`). `ConfigData` **không có bảng bang** ⇒
**không xác định được từ config** các số này có khớp game thật hay là số tự đặt.

Số liệu: `python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print(len(d),sorted(d))"`
`python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print([g['k']+'='+str(g['v_string']) for g in d['global_var'] if 'GROUP' in g['k'] or 'WORSHIP' in g['k']])"`
`python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print(len(d['war_rank_box']),len(d['cs_group_fight_season_rank_box']));print([r for r in d['goods2'] if r['id']==9001][:2]);print([r for r in d['shop'] if r['shop_type']==6])"`
`python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));bd={};[bd.setdefault(r['box_id'],[]).append(r) for r in d['box_drop']];print([(b,[(x['type'],x['item_id'],x['amount']) for x in bd.get(b,[])]) for b in (80001,80004,80011,80029,81151,81155,70061,70064)])"`

## Hiệu ứng phụ
- Tạo bang: −1000 KC, sinh bang (bang chủ = người tạo), `playerGroup.role = 1`.
- Xin vào bang: tạo dòng trong `logs` của `BestMatchGroups` (`JoinUnionItemRender.js:60-79`); nếu
  `join_type = 2` thì vào ngay và phát `createUnion` để tải lại màn (`:98-101`).
- Lễ bái: −vàng/KC, +thể lực người lễ bái, +vàng chờ nhận cho người được lễ bái (nhận bằng
  `ReceiveWorship`); tăng `count2` (số lần trong ngày).
- Bang chiến: −5.000 tài nguyên bang khi khiêu chiến; mỗi trận thắng cướp sao (giảm 20% lực chiến địch),
  thưởng cá nhân ×3 nếu bang thắng; kết thúc mùa/hạng ⇒ **thư** thưởng (loại 9/12/20/21/22 theo
  `MailReward.js:168-215`), vật tư bang còn lại ⇒ thư loại 8 (`MailReward.js:132-134`). Chi tiết: `thu.md`.
- Giải tán bang: gửi `ExitGroup [gamePlayer.id]` khi là bang chủ, client phát `dissolveUnion` ⇒ về màn 3 tab
  (`UnionManageView.js:178-200`, `UnionView.js:75-78`); thành viên nhận thư loại 4/5 (bang giải tán / bị kick).
- Rời bang / bị đá: gửi `ExitGroup [player_id]` (`ManageLookPopup.js:272`).
- Bang biến mất khỏi danh sách ⇒ không còn quyền vào các màn con (bang chiến, lễ bái, shop Guild vẫn mở
  theo cấp đội 30).

## Kỳ vọng cho tài khoản mới
- Cấp đội 1 < `GROUP_OPEN_LV` = 30 ⇒ bấm nút Bang Hội chỉ hiện "cần đạt cấp 30 để mở"
  (`MainScene.js:2460-2464`); **không** mở được `UnionView`. Shop Guild cũng chặn cùng ngưỡng 30.
- Khi đã đủ cấp 30 và **chưa có bang** (`PlayerGroupInfo` trả `playerGroup` rỗng): phải thấy màn 3 tab
  — "Gia nhập Bang Hội" (danh sách bang từ `BestMatchGroups`), "Tạo Bang Hội" (nút "Tạo Guild", giá 1000 KC),
  "Tìm Bang Hội" (ô nhập ID + nút tìm). Không được thấy màn bang đã có thành viên.
- Tạo bang cần **1000 kim cương**; tài khoản mới có 10.000 KC (`INIT_STONE`) ⇒ đủ tạo 1 bang nếu đạt cấp 30.
- Điểm bang khởi đầu **0** (`state.js:91` `group_point: 0`) ⇒ chưa mua được gì ở Shop Guild (ô rẻ nhất 500).
- Bang chiến: bang mới có 1 người < 10 (`GROUP_FIGHT_MIN_NIUM`) và tài nguyên 0 < 5000 ⇒ nút "Tham chiến"
  phải báo **thiếu thành viên / thiếu tài nguyên**, không được vào trận.

## Hiện trạng mock (đối chiếu — cập nhật T11d, 2026-11-01)

Bang hội đã model (bug #81–#86). **Nguồn trạng thái bug vẫn là `work/tools/bugs.md`**; mục này chỉ ghi
mock đang làm gì.

| Hạng mục | Nơi làm | Trạng thái |
|---|---|---|
| State chung của server (bang, thành viên, đơn xin, nhật ký, quỹ/exp/kỹ năng, tài nguyên, trạng thái bang chiến) | `work/server/guild_store.js` — kho theo `server_id` trong `server_store`, LƯU Postgres bảng `server_state` (`name='guild'`, migration `008_t11d_guild.sql`), nạp một lần mỗi server lúc Login, ghi sau khi trả lời, `/__shutdown` chờ `GUILD.idle()` | **ĐÚNG**: restart mock vẫn còn bang |
| State theo NHÂN VẬT (cống hiến, lượt quyên góp/lễ bái trong ngày) | `S.misc.guild` (reset lượt ở `side_effects.resetDayCounters`, mốc 05:00) | **ĐÚNG** (persist T5b) |
| `PlayerGroupInfo`, `GroupMembers` | `handlers/zz_guild.js` | **ĐÚNG**: chưa có bang ⇒ `group/playerGroup = null` (#80); có bang ⇒ `group{id,name,icon,notice,capacity,size,join_type,min_lv,last_*}` + `playerGroup{group_id,role}` |
| `BestMatchGroups`, `SearchGroup`, `GroupApplyLogList`, `GroupRank` | `handlers/zz_guild.js` | **ĐÚNG**: danh sách bang THẬT của server; `logs[]` = đơn đã xin; bảng hạng có win/lost (chưa có trận nào ⇒ 0) |
| `CreateGroup` | `handlers/zz_guild.js` | **ĐÚNG**: cần Lv.30 (`GROUP_OPEN_LV`), −1000 KC (`CREATE_GROUP_STONE`), tên ≤ 8 ký tự, không trùng trong server; người tạo = Chủ Bang (role 1) |
| `ApplyGroup`, `CancelApplyGroup`, `AduitGroupApplyLog`, `ExitGroup` | `handlers/zz_guild.js` | **ĐÚNG**: join_type 1 chờ duyệt / 2 vào ngay / 3 không cho; duyệt ⇒ role 4; tự rời; Chủ Bang rời = giải tán; đá thành viên theo quyền |
| `SetGroupRole`, `TransferBoss`, `ExtendGroupBoss` | `handlers/zz_guild.js` | **ĐÚNG**: đổi vai trò 2/3/4 (chỉ Chủ Bang), nhường ngôi cho Trưởng Lão, kế thừa khi Chủ Bang vắng ≥ `GROUP_BOSS_EXTEND_DAY` = 15 ngày |
| `GroupSetting`, `SetGroupNotice`, `GroupEventLogs` | `handlers/zz_guild.js` | **ĐÚNG**: cấu hình LƯU thật (icon/join_type/min_lv 30–99, chỉ Chủ Bang), tuyên ngôn lưu thật, nhật ký 10 loại `msg_type` |
| `Worship`, `GetWorShipGold`, `ReceiveWorship` | `handlers/zz_guild.js` | **ĐÚNG**: 3 kiểu theo `WORSHIP_*` (0 / 3000 vàng / 100 KC → +15/30/100 thể lực; người được lễ bái +1000/3000/10000 vàng chờ nhận); 1 lượt/ngày (`DailyGet WORSHIP_COUNT`) |
| `GetGroupResource` | `handlers/zz_guild.js` | **ĐÚNG**: `resource` là SỐ; tăng 1 mỗi thể lực thành viên tiêu (`side_effects.advance` với `spSpent`) |
| `GroupStatus`, `GroupFightStatus`, `Registration` | `handlers/zz_guild.js` (`guild_store.warPhase`) | **ĐÚNG**: status luôn 1..5 (trước 18h = 1, đã khiêu chiến = 2, 18–19h = 3, 19–21h = 4, sau 21h = 5) + `change_time`; `Registration` kiểm vai trò/giờ/≥ 10 thành viên/≥ 5000 tài nguyên rồi trừ tài nguyên |
| `GuildGrowthInfo`, `GuildDonate`, `GuildSkillUpgrade` | `handlers/zz_guild.js` + `guild_store` | **ĐÚNG dạng**, số liệu KHÔNG có nguồn config (xem mục 7): cấp 10, exp 1000×lv, quỹ đầu 5000, góp 100.000 vàng (5 lượt/ngày) / 100 KC (3 lượt/ngày), kỹ năng `500×(lv+1)`, trần `level×2` |
| `AfterGroupFight`, `CsAfterGroupFight` | `handlers/g1.js` (`noReplay`) | **Chấp nhận**: trận đấu nhóm cần replay thật — trả bản ghi rỗng để client tự báo `ERROR_REPLAYDATA` (TASKS_NEXT mục 2) |
| Bang chiến liên server (`Cs*`, trừ `CsRegistration`) | `handlers/g2.js` | **Đóng**: `CrossServerStatus.guild_war.enabled = false`; `CsRegistration` trả lỗi "chưa hỗ trợ" (cần cổng liên server thật) |
| Trại Lính (`SetHire`/`RemoveHire`), Giải tán/kế thừa qua thư | `zzz_unmodeled.js` | **Chưa model**: `SetHire`/`RemoveHire` báo "chưa hỗ trợ" (thuê ninja cần state chung phức tạp); thư loại 4/5/8/9/12 chưa phát |
| `ShopInfo` (Shop Guild, `shop_type = 6`) / `BuyShopGoods` | `z_seed_shop.js` | **Chưa model**: 6 ô `shop_type 6` chưa được trả; điểm bang (`group_point`) chỉ tăng qua `giveRewards` type 9 (chưa có nguồn trong bang hội vì cần bang chiến) |
| `GetGroupFighter`/`GetGroupHires`/`OpponentInfo` (đối thủ NPC) | `g2.js`, `z_seed_rest.js`, `zz_fix_lists.js` | **Dữ liệu NPC** cho màn bang chiến (không phải bang của tài khoản) |

Số **không xác định được từ config/client** (ghi lại để không ai tưởng là số thật của game):

- **Sức chứa bang**: mock dùng `capacity = 50` (`guild_store.CAPACITY`). Config không có bảng bang và
  `global_var` không có khoá `*MEMBER*`; client chỉ hiện `group.capacity` do máy chủ trả.
- **Số lần lễ bái/ngày**: 1 — đúng ngưỡng client tự chặn (`UnionMemberItemRender.js:61-72` chặn khi
  `DailyGet WORSHIP_COUNT >= 1`); config không có số này.
- **Bộ số "Phát triển bang"**: xem mục 7 (không có nguồn config).
- **Giờ bang chiến**: lấy từ luật client `DeclareWarRuleView_01/02` (trước 18h / 18–19h / 19–21h);
  `GroupFightStatus.status` tính theo đồng hồ server, không có bảng lịch trong config.

## J237 — Màn chờ, ghép bang thường và reset ngày VN

- Trước 18h luôn `GroupFightStatus.status=1` (FREE); bang đã đăng ký vẫn `GroupStatus.status=1`.
  `UnionWarView.onChangeWarStatus` (149–152) gọi `init_without`; dòng 299–305 hiện ảnh đã tham chiến.
  Các mốc còn lại: 18–19h=3, 19–21h=4, từ 21h=5 (`DeclareWarRuleView_01/02`).
- Lệnh bang đầu tiên từ 18h xáo ngẫu nhiên các bang đăng ký trong ngày, ghép đôi một lần/server/ngày.
  Cặp ghép lưu Postgres; `OpponentInfo` trả bang thật và `opponent:[]`, không ghép/không đăng ký trả `null`
  để client hiện `UnionWarView_meiyoupipeidao` (listener 164–166, 184–187). Không dùng NPC Làng Cát.
- Bang lẻ: mọi thành viên tại lúc ghép nhận một thư `Mail.TYPE_GROUP_MATCH=12`.
  Đọc `S.GV.GROUP_FIGHT_NOT_MATCH_GOLD` (500000) và `GROUP_FIGHT_NOT_MATCH_GROUP_POINT` (200);
  đính kèm ActiveItem type 3/9 nhận qua `ReadMessage` vào `attr.gold`/`attr.group_point`.
  Đồng thời có `params.gold/group_point` để `MailReward` (171–202) vẽ đúng quà.
  Snapshot thư chờ được lưu trước khi gửi; `sendSystem` chống trùng bằng khóa ngày/server/bang/nhân vật.
- Sang ngày VN mới xóa cờ đăng ký/cặp ghép; dữ liệu cũ dùng `war_at` để xác định ngày, thiếu ngày cũng xóa cờ.
  Giữ nguyên `last_opponent` và kết quả cũ. Bắt đầu đánh/`AfterGroupFight` thuộc phần sau.
- Kiểm chứng WS: `work/tools/tests/t237_guild_war_match.js`; đối chứng `TEST_GUILD_BASE=5c4581f6`.

## Hiện trạng mock TRƯỚC T11d (lịch sử, giữ để đối chiếu)

Thứ tự nạp: `g1..g4 < z_seed_* < zz_* < zzz_*` (`rpc_handlers.js:44-57`). Trước T11d mọi lệnh bang hội
hoặc trả rỗng hoặc báo "chưa có trong bản test local": `PlayerGroupInfo {group:{}}` (#80),
`BestMatchGroups/SearchGroup/GroupRank` rỗng (#81), `CreateGroup/ApplyGroup/ExitGroup/SetGroupRole/
TransferBoss/ExtendGroupBoss/SetGroupNotice` báo "chưa có" (#82), `Worship/ReceiveWorship/
GetWorShipGold` báo "chưa có" (#83), `GroupSetting` trả `{}` không lưu (#84), `GetGroupResource
{resource:{}}` (#85), `GroupFightStatus {status:0}` (#86). Chi tiết + commit sửa: `work/tools/bugs.md`
dòng #80–#87.
