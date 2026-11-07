# Kho báu / Cứ Điểm (mỏ khoáng) — TSb

Nguồn: **không có bảng config riêng cho cứ điểm** — toàn bộ tham số là hằng số client trong
`work/client/src/baseModel/PlunderVo.js` (`MineralData`) + `global_var`; client `work/client/src/modules/mineral/*`
(`MineralView`, `MineralItemRender`, `MineralExplain`, `MineralSelectHold`, `MineralTeamSet`, `MineralPlunderTeam`,
`ShowPlunderTeam`, `MineralNotes`, `MineralNotesItem`, `BuyPlunderTimes`), `MainScene.js` (`goMineral`),
`modules/battle/FightScene.js` (`AfterPlunderTreasure`), `baseModel/Mission.js`, `modules/honor/HonorItemRender.js`;
server mock `work/server/handlers/zz_modes.js`, `z_seed_fight.js`, `zz_events.js`, `zzz_shop.js`, `zzz_unmodeled.js`.

Tên gọi: `global_var.TREASURE_OPEN_LV` là "忍者据点"; nhãn ngoài sân chính là **"Cứ Điểm"** (`LANSTR.ninjafield`,
`MainScene.js:607`), ảnh tiêu đề màn là 据点 (`resPlist.judian_text_judian`, `MineralView.js:57`), quy tắc là
`LANSTR.MineralExplain_title` = "Quy tắc Cứ Điểm".

**Khác với "kho báu" (秘宝 / Mật Bảo)**: `work/client/src/modules/treasureBox/*` (`TreasureBoxView`, `TreasurePopup`,
`BoxShowHero`) là màn **Làng → Bí Kíp / 秘宝**, mở **rương** (Thiên Đường / Động Lực / Chiến Thuật) bằng vàng hoặc
kim cương, lệnh `BuyBox` — đã đặc tả ở [box.md](box.md). Nó **không liên quan** tới cứ điểm: khác màn
(`MainScene.goTreasureBox`, `MainScene.js:2351`), khác lệnh, khác dữ liệu (bảng `box` / `box_drop`), không cần
cấp đội. "Cứ Điểm" (file này) = chiếm mỏ → tích tài nguyên theo giờ → thu hoạch / bị cướp.

## Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở Cứ Điểm | mô hình mỏ ngoài sân chính (`skeleton_mainscene_mine`, toạ độ 630,180) → `MineralView` | `team_lv >= global_var.TREASURE_OPEN_LV` = **30** | `MainScene.js:604-607` (mỏ + nhãn `LANSTR.ninjafield` = "Cứ Điểm"), `MainScene.js:2541-2548` (`goMineral`, prompt `LANSTR.HonorItemRender_leveldaoda` + 30 + `HonorItemRender_jikaiqi`) |
| Ổ khoá trên biển tên | `resPlist.lock` + "LV30" | vẽ khi `team_lv < 30`, **gỡ** khi ≥ 30 | `MainScene.js:608-611` (vẽ), `MainScene.js:399-405` (gỡ) |
| Lối vào thứ 2 | popup thành tựu → điều hướng `case 16` "占领据点" → `MineralView` | cùng điều kiện Lv30 | `modules/honor/HonorItemRender.js:305-312` |
| Nhiệm vụ ninja loại 16 | nhiệm vụ "Chiếm cứ điểm" | bị vô hiệu (`reach = -1`) khi `team_lv < 30` | `baseModel/Mission.js:90-95` |
| Chiếm cứ điểm | nút "占领" trên trang trống → `MineralSelectHold` (chọn Làng/Cảng/Rừng) → `MineralTeamSet` | còn lượt chiếm (`_hold_num < _hold_max`) và còn lượt hôm nay | `MineralItemRender.js:47-55`, `MineralSelectHold.js:17-40`, `MineralView.js:374-382` |
| Cướp cứ điểm | nút "掠夺" (tốn 200 vàng tìm) → trang địch → "Cướp" → `MineralTeamSet` (có thêm tab lính đánh thuê) | còn lượt cướp (`_plunder_num > 0`) + đủ 200 vàng | `MineralItemRender.js:56-64`, `MineralItemRender.js:238-253`, `MineralView.js:383-386` |
| Tìm lại địch | nút "Tìm lại" (200 vàng) hoặc nút "掠夺" trên trang trống | như trên | `MineralView.js:349-362`, `MineralItemRender.js:240-253` |
| Thu hoạch | bấm trang khi `can_pick = 1` (hết 4 giờ) → `ReviceTreasure` | `now >= plunder_time` | `MineralItemRender.js:415-521`, `MineralView.js:542-551` |
| Xem đội phòng thủ | nút đội hình trên trang cứ điểm của mình → `MineralPlunderTeam` | — | `MineralItemRender.js:375-392` |
| Xem đội địch | nút đội hình trên trang địch | — | `MineralItemRender.js:395-411` |
| Chỉnh đội hình mỏ | "Chỉnh" trên trang cứ điểm của mình → `ResetTreasureLinneup` | — | `MineralTeamSet.js:620-666` |
| Mua thêm lượt cướp | nút khi hết lượt → `BuyPlunderTimes` | VIP ≥ `need_vip_lv` của giá tương ứng | `MineralItemRender.js:240-247`, `BuyPlunderTimes.js:12-49` |
| Lịch sử bị cướp | nút "Lịch sử" → `MineralNotes` | — | `MineralView.js:214-217`, `MineralView.js:586-609` |
| Quy tắc | nút "Quy tắc" → `MineralExplain` (6 dòng `MineralExplain_1..6`) | — | `MineralView.js:219-222`, `MineralExplain.js:19-24` |

## Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `DailyInfo` | `[]` | `dailyCount.DUG_COUNT` (số cứ điểm đã chiếm hôm nay), `dailyCount.PLUNDER_COUNT` (số lượt cướp đã dùng) | gửi `MineralView.js:191`; đọc `MineralView.js:71-77` |
| `GetTreasureDropMulti` | `[]` | `mulit` → `MineralData.mulit = mulit ? mulit+1 : 1` (bội số sản lượng) | gửi `MineralView.js:79`; đọc `MineralView.js:82-94` |
| `PlayerTreasure` | `[]` | `treasures[]`, mỗi phần tử: `id, status, types, can_pick, has_pick, player_id, player_lv, player_name, player_icon, fight_value, create_time, plunder_time, hero_ids ("1,2,3"), heros` (JSON chuỗi) | gửi `MineralView.js:139`; đọc `MineralView.js:143-166`, `baseModel/PlunderVo.js:23-74` |
| `SearchTreasure` | `[]` | `treasure` (1 cứ điểm địch), `group_name` (tên bang của địch) | gửi `MineralItemRender.js:366`; đọc `MineralItemRender.js:321-362` |
| `TreasureInfo` | `[player_id, treasure_id]` | `treasure` (1 bản ghi đầy đủ, kèm `heros` JSON) | gửi `MineralItemRender.js:391` (mỏ mình), `:411` (mỏ địch); đọc `:376-388`, `:396-408` |
| `DugTreasure` | `[types(1/2/3), "heroIds"]` | `treasure` (cứ điểm vừa chiếm) | gửi `MineralTeamSet.js:618`; đọc `MineralTeamSet.js:543-606` |
| `ReviceTreasure` | `[treasure_id]` | client **chỉ đọc lỗi**; số vàng/kim cương hiển thị do client tự tính lại (xem mục Quy tắc 4); `gold`/`items` trong reply **bị bỏ qua** — `items` vẫn phải khớp ĐÚNG cái đã trao (Kẹo 10210 + Thẻ Càn Quét 40010) cho popup nhận thưởng | gửi `MineralItemRender.js:521`; đọc `:508-518` |
| `BeforePlunderTreasure` | `[player_id_địch, treasure_id, "heroIds", hire_key]` | `sign`, `seed` | gửi `MineralTeamSet.js:743`; đọc `:716-740` |
| `AfterPlunderTreasure` | `[sign, isWin, fightDataJSON]` | `gold`, `items[]`, `tg_num` (số **Kẹo** cướp được), `tickets` (số **Thẻ Càn Quét** = `floor(tg_num/2)`) | gửi `FightScene.js:1072`; đọc `FightScene.js:1018-1063` |
| `PlunderHistorys` | `[]` | `historys[]`: `is_win, foe_icon, foe_name, foe_lv, type, time_gap` (+ dữ liệu đội khi bấm) | gửi `MineralView.js:608`; đọc `MineralView.js:587-606`, `MineralNotesItem.js:30-56` |
| `ResetTreasureLinneup` | `[treasure_id, "heroIds"]` | client chỉ đọc lỗi, sau đó gửi lại `PlayerTreasure` | gửi `MineralTeamSet.js:666`; đọc `:623-654` |
| `HeroRecall` | — | **không có chỗ nào trong `modules/mineral` gửi** (`grep -rn "HeroRecall" work/client/src` chỉ ra `Command.js` + handler) | — |
| `DailyGet` | `["PLAYER_GOODS2_COUNT_ID_10001"]` | `value` = số lần đã mua lượt cướp | gửi `BuyPlunderTimes.js:52`; đọc `:23-48` |
| `BuyGoods2` | `[10001]` (`ConfigGoods2.ID_PLUNDER_BUY`, `baseConfig/ConfigGoods.js:107`) | client chỉ đọc lỗi rồi `DailyGet` | gửi `BuyPlunderTimes.js:94`; đọc `:68-91` |

Đội hình mỏ lưu ở **localStorage** phía client (`<playerId>mineral_army_01`, `baseModel/Army.js:16`, `:54`, `:169`),
không có lệnh lưu đội hình riêng ngoài `DugTreasure`/`ResetTreasureLinneup`.

## Quy tắc (config)

### 1. Ba loại cứ điểm — `MineralData` (hằng số client, không có bảng config)
| `types` | Tên | Ảnh nền | Tài nguyên/giờ | Nguồn |
|---|---|---|---|---|
| 1 | Làng (`HOLD_CUN`) | `judian_scene_1` | **vàng** + kim cương + **Kẹo 10210** + **Thẻ Càn Quét 40010** | `PlunderVo.js:86`, `MineralItemRender.js:31`, `MineralItemRender.js:433-443` |
| 2 | Cảng biển (`HOLD_GANG`) | `judian_scene_2` | **EXP** (ảnh `item_1002` = item **10020 Động Lực**) + kim cương + **Kẹo 10210** + **Thẻ Càn Quét 40010** | `PlunderVo.js:87`, `MineralItemRender.js:444-452`, `LANSTR.MineralExplain_1` |
| 3 | Khu rừng (`HOLD_LIN`) | `judian_scene_3` | **Xương Thú** (ảnh `item_6001` = item **60010 Xương Thú Nhỏ**) + kim cương + **Kẹo 10210** + **Thẻ Càn Quét 40010** | `PlunderVo.js:88`, `MineralItemRender.js:453-462`, `LANSTR.MineralExplain_1` |

Không có cột "sản lượng" trong config: 4 hàm trong `PlunderVo.js:103-127`, `lv` = `player_lv` của chủ cứ điểm,
**chặn trên 40**:

| Hàm | Công thức | Giá trị (min → max) | Nguồn |
|---|---|---|---|
| `getCunRes(lv)` | `(3000 + lv*100) * mulit` | 3.100 → **7.000 vàng/giờ** | `PlunderVo.js:103-107` |
| `getGangRes(lv)` | `(1 + floor(lv/10)) * mulit` | 1 → **5 /giờ** | `PlunderVo.js:109-113` |
| `getLinRes(lv)` | `(1 + floor(lv/10)) * mulit` | 1 → **5 /giờ** | `PlunderVo.js:115-119` |
| `getStone()` | `3` (không phụ thuộc lv) | **3 kim cương/giờ** | `PlunderVo.js:121-123` |
| `getSaoDaoQuan()` | `1` | **1 Kẹo/giờ** — ô thứ ba `#icon_money2.png` (`MineralItemRender.js:468`) cùng hình `item_1021` = item **10210 Kẹo**, KHÔNG phải Thẻ Càn Quét (chủ game xác nhận 2026-11-02) | `PlunderVo.js:125-127`; tên biến client gợi "thẻ càn quét" nhưng ảnh là Kẹo |
| `ticketsOf(candy)` (server) | `floor(Kẹo / 2)` | **1 Thẻ Càn Quét 40010 / 2 Kẹo** ⇒ đủ 4 giờ = 10 thẻ, bị cướp = 5 thẻ (chủ game xác nhận 2026-11-07) | không có dòng client (chưa xác định trong client/config) |

### 2. Bội số `GetTreasureDropMulti`
`MineralData.mulit = (reply.mulit ? reply.mulit + 1 : 1)` (`MineralView.js:90-94`) — nhân vào **mọi** hàm sản lượng ở
mục 1. Không có hằng số/cấu hình nào khác trong client; server thật quyết định `mulit` (sự kiện), config không chứa.

### 3. Thời gian khai thác / bảo vệ
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Thời gian khai thác 1 cứ điểm | **4 giờ** | `global_var.TREASURE_FULL_HORE = 4`; client `MineralView.js:44`, `:422`, `:478`; quy tắc "Thời gian khai thác là 4 giờ" (`LANSTR.MineralExplain_2`) |
| Thời gian không bị cướp | **2 giờ** đầu | `global_var.TREASURE_PORTECT_HOUR = 2`; `LANSTR.MineralExplain_2`. **Chỉ là hằng số/quy tắc**: client không dùng `TREASURE_PORTECT_HOUR` ở đâu (`grep -rn "TREASURE_PORTECT_HOUR" work/client/src` = 1 dòng khai báo `ConfigGlobalVar.js:35`) |
| Đơn vị tính sản lượng | mốc **3 phút** (`times = floor(giây / 180)`) | `MineralItemRender.js:107`, `:427` |
| Số hiển thị khi thu hoạch | `5 * floor(times * resPerHour / 20)` (vàng/EXP/xương), `5 * floor(times * 3 / 20)` (kim cương), `5 * floor(times * 1 / 20)` (**Kẹo 10210**) | `MineralItemRender.js:437-470`, `MineralView.js:491-509` |
| Thẻ Càn Quét trao kèm | `floor(Kẹo / 2)` — **không có ô riêng** trên màn cứ điểm; chỉ cần trong `items` của reply (popup nhận thưởng) và về túi | chủ game xác nhận 2026-11-07 (không có dòng client — chưa xác định) |
| Đồng hồ còn lại | `3600*4 − (now − create_time)`; về 0 → trang tự thành "có thể nhận" | `MineralView.js:478`, `:542-551` |

### 4. Cướp và bị cướp
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Phí tìm cứ điểm địch | **200 vàng** (`MineralData.FIND_GOLD`) | `PlunderVo.js:98`; client chặn khi `gold < 200` (`MineralItemRender.js:249-253`, `error_12002` = "Không đủ Vàng") |
| Lượng cướp được (theo **chữ quy tắc**) | **60%** tài nguyên đã khai thác | `LANSTR.MineralExplain_6` |
| Lượng cướp được (theo **công thức client**) | **50%**: hiển thị trang địch và trang bị cướp đều chia đôi (`/20/2`, `times/2`) | `MineralItemRender.js:120`, `:128`, `:136`, `:140` (xem `/2`), `:428-429` (`times/2` khi `status = REWARD_LITTLE`) ⇒ **chữ quy tắc 60% ≠ code 50%** |
| Phần thưởng khi bị cướp | nửa số tài nguyên tích luỹ; nếu có `tg_num` (số **Kẹo** cướp được, server trả) thì hiện `tg_num` thay vì ẩn | `MineralItemRender.js:472-482`, `LANSTR.Mineral_beplunder` |
| Người đi cướp **thắng** nhận | 1/2 tài nguyên chính + 1/2 kim cương + `tg_num` Kẹo (10 khi mỏ đích đủ 4 giờ) + `floor(tg_num/2)` Thẻ Càn Quét 40010; **thua: không gì** (vẫn mất 1 lượt) | `MineralItemRender.js:419-430` (chia đôi) + chủ game xác nhận 2026-11-07 cho Kẹo/Thẻ |
| Mất lượt khi cướp | **luôn mất 1 lượt**, thắng hay thua | `LANSTR.MineralExplain_4` (client không tự trừ — chờ `DailyInfo` server) |

### 5. Lượt / ngày
| Hạn mức | Công thức | Nguồn |
|---|---|---|
| Số cứ điểm chiếm cùng lúc | `2 + floor(vip_lv / 6)` | `MineralView.js:41` |
| Số cứ điểm chiếm trong ngày | `6 + floor(vip_lv / 3)` | `MineralView.js:42` |
| Số lượt cướp / ngày | `2 + vip_lv` | `MineralView.js:43`; quy tắc "giới hạn bởi cấp VIP, làm mới mỗi ngày" (`LANSTR.MineralExplain_5`) |
| Lượt cướp còn lại hiển thị | `_plunder_max − dailyCount.PLUNDER_COUNT` | `MineralView.js:75-76` |
| Số ninja 1 đội mỏ | **5** | `MineralTeamSet.js:394` (`army_index >= 5` → đội đầy) |
| Mua thêm lượt cướp | `goods2` id **10001** (`type = 12`): lần 1 giá **10 kim cương** (`price_type = 2` = 钻石, `baseConfig/ConfigGoods.js:85`), mỗi lần sau +10 (10, 20, … 160), mỗi lần **+5 lượt** (`value = 5`), tối đa `vip_lv + 1` lần mua | bảng `goods2` id 10001 (21 dòng, `buy_count` 1..21, `need_vip_lv` 0..20); client `BuyPlunderTimes.js:33-42`, `:86` |
| Giờ reset | "làm mới mỗi ngày" (`LANSTR.MineralExplain_5`) nhưng **giờ reset không xác định được từ config/client** (không có key `*RESET*` trong `global_var`; `grep -rn "getHours|open_time" modules/mineral` = 0) | — |
| Giờ mở/đóng | **không có** giới hạn giờ trong config lẫn client (cứ điểm mở 24/7; 0 dòng code kiểm giờ trong `modules/mineral`) | — |

### 6. Điểm danh dự (honor)
**Không có** loại tiền "danh dự"/honor trong cứ điểm. Trong code, `honor` = **thành tựu** (`modules/honor/HonorMain.js`
dựng từ bảng `achievement`), và `HonorItemRender` chỉ là màn thành tựu có nút điều hướng `case 16` mở Cứ Điểm
(`HonorItemRender.js:305-312`). Các tài nguyên cứ điểm sinh ra: **vàng, Động Lực (10020), Xương Thú Nhỏ (60010),
kim cương, Kẹo (10210), Thẻ Càn Quét (40010)** (`PlunderVo.js:103-127`, `MineralItemRender.js:431-470`) — không có điểm danh dự.

Số liệu: các lệnh đã dùng —
`python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print([k for k in d if 'treasure' in k or 'mine' in k or 'mineral' in k or 'plunder' in k])"` → **rỗng**
`python3 -c "...;gv={r['k']:r.get('v_string') for r in d['global_var']};print(gv['TREASURE_OPEN_LV'],gv['TREASURE_FULL_HORE'],gv['TREASURE_PORTECT_HOUR'],gv['INIT_VIP'])"`
`python3 -c "...;print([r for r in d['goods2'] if r['id']==10001])"`
`grep -n "TREASURE_\|getCunRes\|getGangRes\|getLinRes\|getStone\|FIND_GOLD\|mulit" work/client/src/baseModel/PlunderVo.js`
`grep -n "_hold_max\|_plunder_max\|DUG_COUNT\|PLUNDER_COUNT" work/client/src/modules/mineral/MineralView.js`
`python3 -c "...;lv={r['level']:r for r in d['level']};print(sum(lv[i]['upg_exp'] for i in range(1,30)))"`  → **6605** (tổng exp để tới Lv30)

## Hiệu ứng phụ
- Mở màn: chuỗi lệnh `DailyInfo → GetTreasureDropMulti → GetAllHeroStatus → PlayerGroupInfo → PlayerTreasure`
  (`MineralView.js:62-191`); `GetAllHeroStatus` ghi `idle` (đang bận) cho ninja đang phòng thủ
  (`MineralView.js:99-119`) nên ninja đã đặt ở mỏ **không dùng được** ở chỗ khác (`LANSTR.Mineral_issendingerror`
  "Ninja này đã bị phái đi, không thể chọn").
- Tìm cứ điểm mới: `EventConst.findNewMineral` / `updateMineral`; khi tìm hụt hiện `Mineral_nofindplunder`
  (`MineralItemRender.js:295-299`, `MineralView.js:249-315`).
- Cướp xong: `MineralData.PlunderWin` + trang giả "đã cướp được" được chèn đầu danh sách
  (`MineralView.js:170-183`), về làng thì trang đó vẫn hiện `LANSTR.Mineral_plunderman`.
- Đóng màn: `dispatchEvent(EventConst.redMarkMission)` (`MineralView.js:617-621`) — chấm đỏ **nhiệm vụ**, không phải
  chấm đỏ của Cứ Điểm: `EventConst` chỉ có 5 `redMark*` (Ninja/Honor/Mission/Box/Activity, `utils/EventConst.js:127-131`)
  và không module mineral nào dispatch chấm đỏ riêng ⇒ **Cứ Điểm không có chấm đỏ**.
- Nhiệm vụ ninja loại 16 ("Chiếm cứ điểm") bị khoá khi `team_lv < 30` (`Mission.js:90-95`).
- Không tìm thấy hoạt động/sự kiện nào trong bảng `server_activity` nhắc cứ điểm/cướp (lọc tên+mô tả theo
  `Học viện|cứ điểm|cướp|mỏ` → 0 dòng), dù client có bộ đếm hoạt động `ActiveView.TYPE_PLUNDER_COUNT = 20`
  ("số lần cướp", `modules/active/ActiveView.js:1266`).

## Kỳ vọng cho tài khoản mới
- Tài khoản mới: `team_lv = 1` (`work/server/state.js:86`) < `TREASURE_OPEN_LV = 30` ⇒ **Cứ Điểm LOCKED**.
  Bấm mỏ: prompt "Đội đạt cấp 30 mở", không mở màn (`MainScene.js:2541-2544`); ổ khoá "LV30" nằm trên biển tên
  (`MainScene.js:608-611`).
- Muốn mở phải lên Lv30: tổng exp đội cần = **6.605** (Σ `level[lv].upg_exp` lv 1..29; cấp 29→30 riêng = 390).
- Tài khoản admin test: `team_lv = 50` (`state.js:83`) > 30 ⇒ mở được.
- Nếu mở được với VIP 8 (`global_var.INIT_VIP = 8`, `state.js:87`): chiếm cùng lúc **3** cứ điểm
  (`2 + floor(8/6)`), chiếm trong ngày **8** (`6 + floor(8/3)`), **10** lượt cướp/ngày (`2 + 8`).
- Mỏ hiện có: **0** — danh sách do server trả (`PlayerTreasure.treasures`); màn luôn có thêm **1 trang trống** để chọn
  chiếm/tìm (`MineralView.js:185` thêm `new PlunderVo()` rỗng). Mỗi trang = 1 cứ điểm.
- Với 200 vàng/lần tìm và 1.000.000 vàng ban đầu (`global_var.INIT_GOLD`, `state.js:88`): tìm ~5.000 lần về lý thuyết;
  giới hạn thật là 10 lượt cướp/ngày.
- Cứ điểm Làng cấp 40 (chặn trên) cho **7.000 vàng/giờ → 28.000 vàng/kỳ 4 giờ** (×`mulit`), 3 kim cương/giờ →
  12 kim cương/kỳ; bị cướp thì còn ½ theo code (quy tắc ghi 60%).

## Hiện trạng mock (đối chiếu)

| Hạng mục | Handler file:dòng | Đúng/sai/thiếu + lý do |
|---|---|---|
| `PlayerTreasure` | `work/server/handlers/zz_modes.js:234` (kho `treasures` `:131`) | **đúng dạng** (`treasures[]`, `can_pick` tự tính `:133-135`); **thiếu**: kho rỗng lúc đầu, không có cứ điểm NPC nào trong danh sách (chỉ `SearchTreasure` sinh ra) |
| `DugTreasure` | `zz_modes.js:235-247` | **sai**: chiếm mỏ **0 phí**, không kiểm `_hold_max` (3) / `_hold_max_today` (8), không kiểm ninja đã bị phái đi, không kiểm `types` hợp lệ; `plunder_time = now + 300` (**5 phút**, `DIG_SECONDS` `zz_modes.js:130`) thay vì **4 giờ** (`TREASURE_FULL_HORE = 4`); `player_lv` lấy `team_lv` của mình nhưng `heros` bịa `lv 100, quality 7` |
| `TreasureInfo` | `zz_modes.js:248-251` | **sai**: không tìm thấy `id` thì trả **cứ điểm NPC bịa** (`npcTreasure` `:136-143`) thay vì lỗi; bỏ qua `player_id` |
| `ReviceTreasure` | `zz_modes.js:252-260` | **sai**: trả **50.000 vàng cố định** + 2 món box `30011` cho **mọi** loại cứ điểm/mọi cấp, không dùng `getCunRes/getGangRes/getLinRes/getStone`, không theo `mulit`, không xét bị cướp (½); có cộng tiền thật (`player().gold += 50000`) |
| `SearchTreasure` | `zz_modes.js:261` | **sai**: **không trừ 200 vàng** `FIND_GOLD` (chỉ client kiểm), luôn trả cùng một cứ điểm NPC (`player_id 900101`, "Ninja Làng Cát" lv 48, `types: 1`), `group_name` luôn `""` |
| `BeforePlunderTreasure` | `z_seed_fight.js:146` (`signOnly("plunder")` → `issue` `:40-44`) | **đúng dạng**: trả `sign` + `seed`, phiên đánh dấu `kind = "plunder"`; **thiếu** kiểm lượt cướp/200 vàng |
| `AfterPlunderTreasure` | `zz_modes.js:262-268` | **thiếu**: thắng cho **20.000 vàng + 1 món box 30011** cố định (không theo 50%/60% tài nguyên của đích), không trừ lượt cướp, **không lấy gì của người bị cướp**; thua trả 0 (đúng tinh thần); `tg_num` luôn 0 |
| `PlunderHistorys` | `zz_modes.js:269` | **thiếu**: luôn `{historys: []}` ⇒ nút "Lịch sử" luôn trống |
| `GetTreasureDropMulti` | `zz_modes.js:270` (`g3.js:11` trả `mulit: 1` **bị ghi đè**) | **đúng dạng**: `mulit: 0` ⇒ client đặt `MineralData.mulit = 1` (không thưởng). `heros: []` bị client bỏ qua (`MineralView.js:90-94`) |
| `ResetTreasureLinneup` | `zzz_unmodeled.js:36` → lỗi "Tính năng đội hình kho báu chưa có trong bản test local" | **thiếu**: không đổi được đội phòng thủ của mỏ đã chiếm (client chỉ đọc lỗi, `MineralTeamSet.js:623-630`) |
| `HeroRecall` | `zzz_unmodeled.js:35` → lỗi "Tính năng thu hồi ninja khỏi mỏ chưa có…" (`g3.js:28` trả `{}` bị ghi đè) | **thiếu** — nhưng client `modules/mineral` **không gửi** lệnh này (không có đường UI) ⇒ vô hại |
| `DailyInfo` (bộ đếm cứ điểm) | `zz_events.js:197` + `dailyCount()` `:111-124` | **thiếu**: không có `DUG_COUNT`/`PLUNDER_COUNT` ⇒ client luôn hiện "chiếm hôm nay 0/8" và **lượt cướp luôn đầy 10/10**, không đếm gì; không có reset ngày |
| Mua lượt cướp (`DailyGet` + `BuyGoods2`) | `zzz_shop.js:128-132` và `zzz_shop.js:48-66` | **sai**: `goods2` id 10001 có `type = 12`, không nằm trong `GOODS_SUPPORTED = {1,2,3,10}` và không phải `REFRESH_SHOP` ⇒ trả lỗi "Bản test chưa hỗ trợ mua mục này" (kiểm **trước** khi trừ tiền, `zzz_shop.js:56`); `DailyGet` chỉ trả `S.goods2Count[10001]` (luôn 0) |
| Khoá cấp | `MainScene.js:2541-2544` (client) | **đúng**: Lv1 không mở được; ổ khoá gỡ đúng khi ≥ 30 (`MainScene.js:399-405`) |

Chi tiết lỗi: `work/tools/playtest_log.md` #57–#62.
