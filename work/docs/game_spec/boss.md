# Boss (liên server + Boss thế giới + RAID nhóm) — TSb

Nguồn: `work/decoded/res_vn/res/ConfigData.json` (bảng `chapter` với `difficult = 15`,
`chapter_npc` `difficult = 15`, `cs_world_boss_rank_box`, `cs_arena_rank_box`, `box_drop`,
`goods2`, `global_var`), client `work/client/src/modules/crossBoss/*` (`CrossBossMainView`,
`CrossBossMainViewItem`, `CrossBossRankView`, `CrossBossEmbattleView`, `CrossBossExplain`),
`modules/crossPK/CrossBattleChoose.js`, `MainScene.js` (khối `RaidTeam`/`RaidTeamView`),
`baseModel/Chapter.js`, `baseModel/Mail.js`, `res_vn/language/vn.json` (khoá `CS_BossExplain_*`,
`error_80008`, `MailReward_x_boss*`), mock `work/server/handlers/g1.js`, `handlers_ext.js`,
`z_seed_raid.js`, `z_seed_social.js` (`CrossServerStatus`).

**Phân biệt 3 thứ hay bị lẫn:**
1. **Boss thế giới / Boss liên server (CS Boss)** — màn `CrossBossMainView`, config ải
   `chapter.difficult = 15` (`Chapter.DIFFICULT_Boss = 15; // 世界boss`, `baseModel/Chapter.js:30`).
   Đây là "Boss thế giới" của game: nhiều server đánh chung một boss theo ngày trong tuần.
2. **RAID nhóm (RaidTeam)** — màn tự viết thêm trong bản test (`MainScene.js:3372-3692`), **không có
   trong game gốc**, không có bảng config nào; state do mock `z_seed_raid.js` định nghĩa.
3. **`ExtendGroupBoss`** — **không** phải boss: đó là "kế nhiệm chủ Guild" khi chủ Guild offline
   `GROUP_BOSS_EXTEND_DAY` = 15 ngày (`UnionManageView.js:156-177`). Không có "boss bang hội" trong
   client gốc (grep `GroupBoss|group_boss` chỉ ra lệnh này).

## Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Màn chọn chế độ liên server | icon "Đấu Trường LSV" (`LANSTR.cs_shadow`) ở làng → `CrossBattleChoose` | không check cấp ở icon | `MainScene.js:2389-2405` (`goCossShadow`), `:1462` |
| **Boss thế giới** | thẻ thứ 3 "BOSS" (`#choose_boss.png`) trong `CrossBattleChoose` → `CrossBossMainView` | cấp đội ≥ `CS_ARENA_OPEN_LV` = **70** **và** `CrossServerStatus` phải `enabled` cho feature `boss` | `crossPK/CrossBattleChoose.js:44,114-127`; `netWork/Netty.js:363-397` |
| Xếp hạng boss | nút "Xếp hạng" → `CrossBossRankView` | — | `CrossBossMainView.js:172-190` |
| Quy tắc boss | nút "Giải thích" → `CrossBossExplain` | — | `CrossBossMainView.js:169-171`, `CrossBossExplain.js:24-26` |
| Vào trận boss | nút "Join" trên thẻ boss → `CrossBossEmbattleView` → `CrossBossFight` | hôm nay đúng `boss_lv` của thẻ, chưa hết lượt (5), tab精英 cần đủ kim cương | `CrossBossMainViewItem.js:80-97` |
| Tab 普通 / 精英 | 2 tab trên `CrossBossMainView` | — | `CrossBossMainView.js:253-306`; `MapConst.js:9-10` (`TAB_COMMON = 0`, `TAB_ELITE = 1`) |
| **RAID nhóm** | icon "RAID BOSS" ở dải sự kiện làng (`zhuangPanMenu`) → `RaidTeamView` | không điều kiện cấp/bang | `MainScene.js:3545-3563` (`installEventEntry`), `:3571` |

## Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `CrossServerStatus` | `[]` | `features[{feature, enabled, message}]` — cửa vào LSV; feature `boss` | `Netty.js:363-397` |
| `CrossBossInfo` | `[]` | `rank` (−1 ⇒ client đổi thành 9999), `total_damage` (−1 ⇒ 0), `fightCount`, `boss_lv`, `join_hero_ids` (chuỗi id ninja đã tham gia), `fightJingYingCount` (đã mua lượt精英), `all_ranks{ "ranks_70": {player_name, icon, server_id, min_lv, max_lv, …}, … }` | `CrossBossMainView.js:70-95`, `:97-131` |
| `CrossBossRank` | `[boss_lv]` | `ranks[]` | `CrossBossMainView.js:175-189`, `CrossBossRankView.js:206-210` |
| `CrossBossFight` | `[heroIdsCsv, 0\|1]` (`0` = 普通, `1` = 精英) | `useZip`, `fightData` (replay 1 trận) | `CrossBossEmbattleView.js:273-312` |
| `RaidInfo` | `[]` | `serverNow`, `keyCount`, `rules{rewardItemId}`, `bosses[{id,name,heroId,tailId,lineup,reward}]`, `room` | `MainScene.js:3464-3477` |
| `RaidCreate` | `[bossId]` | toàn bộ state (như `RaidInfo`) | `MainScene.js:3491`, `:3634` |
| `RaidJoin` | `[code]` | toàn bộ state | `MainScene.js:3494`, `:3637` |
| `RaidSelect` | `[heroId]` | toàn bộ state | `MainScene.js:3502`, `:3674` |
| `RaidStart` | `[]` | toàn bộ state; đủ điều kiện ⇒ phòng sang `state: 'replay'` | `MainScene.js:3504`, `:3657` |
| `RaidReplay` | `[]` | `fightData` (replay) | `MainScene.js:3475` |
| `RaidLeave` | `[]` | toàn bộ state | `MainScene.js:3511`, `:3661` |

## Quy tắc (config)

### 1. Boss thế giới là ải `difficult = 15`
| Hằng/cột | Giá trị | Nguồn |
|---|---|---|
| Mã độ khó boss | `Chapter.DIFFICULT_Boss = 15` ("世界boss") | `baseModel/Chapter.js:30` |
| Số ải boss trong config | **126** dòng (`difficult = 15`), chia **2 khối 63**: khối **thường** id `12xxxx` (120000 + tuần·1000 + mốc cấp), khối **精英** id `13xxxx` | bảng `chapter` (xem lệnh số liệu) |
| Công thức id client dùng | `id = (type == 1 ? 130000 : 120000) + ww*1000 + level`, `ww` = thứ trong tuần 1…7 (giờ GMT+7) | `CrossBossEmbattleView.js:116-122` |
| Mốc cấp (`level`) | **9 mốc: 70, 90, 110, 130, 150, 170, 190, 210, 230** — mỗi mốc phủ `min_lv..max_lv` = mốc đó đến mốc sau −1; mảng client có thêm **300** nhưng chỉ dùng làm cận trên của mốc 230 (vòng lặp `length-1`) | `CrossBossMainView.js:112-121` |
| Tên ải | `<mốc cấp −10>csboss<thứ>` (vd id 121070 = `60csboss1`; id 137230 = `220csboss7`) | bảng `chapter` |
| Chi phí / thưởng cấu hình của ải boss | `cost_sp` = **0**, `coin` = **0**, `team_exp` = **0**, `hero_exp` = **0**, `per_day_count` = **0**, `lv_limit` = **1**, `hero_limit` = **0**, `cd_time` = 0, `min_box_drop`/`max_box_drop` = **1**, `scene_id` = **1032**, `open_weekday` = "0" | bảng `chapter` (cả 126 dòng giống nhau ở các cột này) |
| Nội dung trận | `chapter_npc` `difficult = 15`: **270 dòng**; khối thường boss = hero **17000 "Kaguya"**, khối 精英 boss = **17001 "Kaguya Otsutsuki"**; kèm vĩ thú **16101 Nhất Vĩ, 16201 Nhị Vĩ, 16301 Tam Vĩ, 16401 Tứ Vĩ** và ninja **10810 6P Naruto / 10830 Rinnegan Sasuke / 10840 Ashura / 10860 Indra** (mỗi loại 9 dòng) | bảng `chapter_npc` |
| Số lượt/ngày | **5** (hằng client `_maxCount: 5`, khớp `CS_BOSS_MAX_FIGHT_COUNT` = 5) | `CrossBossMainView.js:36`; `global_var.CS_BOSS_MAX_FIGHT_COUNT` |
| Mua thêm lượt精英 | `goods2` id **20001** (5 dòng, `buy_count` 1…5): giá **200 / 400 / 600 / 800 / 1 000** kim cương (`price_type` 2, `need_vip_lv` 0), `value` = 0 | `CrossBossMainView.js:290-296`; bảng `goods2` |
| Xoá CD | `CS_BOSS_CD_COST_STONE` = **100** — **client không dùng** (grep `CS_BOSS_CD_COST_STONE` trong `work/client/src` = 0 kết quả) | `global_var` |
| Giờ mở | chuỗi lỗi `error_80008`: "Suỵt! Boss đang ngủ! Hãy quay lại sau **09:00** nhé." ⇒ boss chỉ đánh được từ 09:00. **Không** có `global_var` nào chứa giờ mở boss | `vn.json` `error_80008`; grep `global_var` (không có khoá thời gian boss) |
| Khung giờ LSV | "00:00 – 08:00 không khả dụng" | `CS_ShadowExplain_rule` điều 8 (LSV 7v7); `error_20008` |

### 2. Quy tắc trận / xếp hạng boss
| Quy tắc | Nội dung | Nguồn |
|---|---|---|
| Số trận/ngày | Text trong game nói **1 lần/ngày**; client lại cho **5** lượt và config `CS_BOSS_MAX_FIGHT_COUNT` = **5** — **hai nguồn lệch**, spec ghi cả hai | `CS_BossExplain_rule` điều 1; `CrossBossMainView.js:36`; `global_var` |
| Xếp hạng | theo **sát thương** gây ra, thưởng trao hằng ngày | `CS_BossExplain_rule` điều 2 |
| Không đánh ⇒ không thưởng | — | `CS_BossExplain_rule` điều 3 |
| Hiển thị | `DMG:<total_damage>` và `<fightCount>/5` trên màn | `CrossBossMainView.js:161-162` |
| Đội hình | chỉ 5 ninja của **đội đầu** được gửi đi (`heroIdsList[0]`); ninja đã tham gia (`join_hero_ids`) không chọn lại được | `CrossBossEmbattleView.js:312`, `:325-329` |
| Replay | client kiểm `fightData` là chuỗi, `bm` hợp lệ, `result` boolean; sai ⇒ `ERROR_REPLAYDATA` | `CrossBossEmbattleView.js:276-309` |

### 3. Thưởng hạng boss (bảng `cs_world_boss_rank_box`, 81 dòng)
`level` (9 mốc: 70, 90, 110, 130, 150, 170, 190, 210, 230) × 9 khoảng hạng:

| Hạng | box_id | Nội dung `box_drop` |
|---|---|---|
| 1 | 81951 | vật phẩm **10120 "Hoa Hồng"** ×89 + kim cương ×890 + vàng ×890 000 |
| 2 | 81952 | 10120 ×55 + KC ×550 + vàng ×550 000 |
| 3 | 81953 | 10120 ×34 + KC ×340 + vàng ×340 000 |
| 4–5 | 81954 | 10120 ×21 + KC ×210 + vàng ×210 000 |
| 6–10 | 81955 | 10120 ×13 + KC ×130 + vàng ×130 000 |
| 11–20 | 81956 | 10120 ×8 + KC ×80 + vàng ×80 000 |
| 21–50 | 81957 | 10120 ×5 + KC ×50 + vàng ×50 000 |
| 51–100 | 81958 | 10120 ×3 + KC ×30 + vàng ×30 000 |
| 101–200 | 81959 | 10120 ×2 + KC ×20 + vàng ×20 000 |

- **`cs_world_boss_rank_box` giống hệt `cs_arena_rank_box`** (so sánh bằng python: `a == b` → `True`,
  cùng 81 dòng, cùng `box_id` 81951…81959) ⇒ boss và LSV 1v1 dùng **cùng một bộ thưởng hạng**.
- Hạng > 200: không có dòng ⇒ không có thưởng.
- Thư thưởng boss: loại **19** (`Mail.TYPE_CS_BOSS`, `baseModel/Mail.js:44`), tiêu đề
  `MailReward_x_boos_arena_reward` ("Xếp hạng hàng ngày World Boss LSV"), nội dung
  `MailReward_x_boss_arena_info` ("Tính đến **21:30** hôm nay, xếp hạng hàng ngày tại World Boss LSV
  của bạn là …") — `modules/mailbox/MailItemRender.js:109`, `MailReward.js:100`.
  Bảng nội dung thư chung: **xem `thu.md` mục "Quy tắc — loại thư"**.

### 4. RAID nhóm (dev overlay — không có config)
| Hằng | Giá trị | Nguồn |
|---|---|---|
| Danh mục boss | 4 boss: 1 "Dễ" (`heroId` 17001, `tailId` 16101, "Kaguya + Nhất Vĩ", thưởng 20), 2 "Thường" (16201 Nhị Vĩ, 30), 3 "Khó" (16301 Tam Vĩ, 40), 4 "Ác Mộng" (16401 Tứ Vĩ, 60) | `MainScene.js:3376-3381`; mock chép lại: `z_seed_raid.js:9-14` |
| Vật phẩm thưởng | `rules.rewardItemId` = **10210** ("kẹo"); tên hiển thị đổi 10140 → "Bí Ngô" | `MainScene.js:3373`; `z_seed_raid.js:15` |
| Chìa khoá | `keyCount` = **10** lúc đầu (mock) | `z_seed_raid.js:16` |
| Phòng | mã 6 số ngẫu nhiên, `hostId` = người tạo, `state`: `waiting` → `simulating` → `replay` | `z_seed_raid.js:25-40` |
| Điều kiện bắt đầu | chủ phòng bấm "BẮT ĐẦU"; mọi thành viên phải chọn ninja | `MainScene.js:3504`; mock `z_seed_raid.js:63` |
| Hoàn toàn không có trong `ConfigData.json` | không bảng `raid*`, không `global_var` RAID | grep `global_var` + danh sách bảng |

Số liệu: `ConfigData.json` chỉ truy vấn bằng python3, các lệnh đã dùng:
```
python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print(len([r for r in d['chapter'] if r['difficult']==15]))"
python3 -c "...;print(sorted(set(r['name'] for r in d['chapter'] if r['difficult']==15))[:5])"
python3 -c "...;print(len([r for r in d['chapter_npc'] if r['difficult']==15]))"
python3 -c "...;print(len(d['cs_world_boss_rank_box']), sorted(set(r['level'] for r in d['cs_world_boss_rank_box'])))"
python3 -c "...;print(d['cs_arena_rank_box']==d['cs_world_boss_rank_box'])"
python3 -c "...;print([ (r['box_id'],[(x['type'],x['item_id'],x['amount']) for x in d['box_drop'] if x['box_id']==r['box_id']]) for r in d['cs_world_boss_rank_box'][:9]])"
python3 -c "...;print([r for r in d['goods2'] if r['id']==20001])"
python3 -c "...;print([(r['k'],r['v_string']) for r in d['global_var'] if 'BOSS' in r['k']])"
```

## Hiệu ứng phụ
- **Nhiệm vụ ngày**: `daily_task` **không** có loại nào cho boss hay raid (22 dòng, `task_type` 0–16, 18–21, 23 —
  không có mục boss; xem `dau_truong.md` mục Hiệu ứng phụ cho loại 8).
- **Thành tựu**: bảng `achievement` chỉ có `target_type` 1, 3, 4, 5, 6, 7, 8 — không có mục boss.
- **Battle pass**: overlay dev-only, nhiệm vụ mock chỉ "Đăng nhập"/"Chiến đấu"
  (`z_seed_battlepass.js:24-28`) ⇒ không liên quan.
- **Sự kiện**: `server_activity` chỉ 1 dòng (nạp lần đầu/quà tân thủ) ⇒ không có sự kiện boss.
- **Chấm đỏ**: không có — grep `redPoint|RedPoint|hongdian` trong `modules/crossBoss`,
  `MainScene.js` khối Raid = 0 kết quả.
- **Thư**: thư loại **19** (thưởng hạng boss hằng ngày) là hiệu ứng phụ duy nhất; nội dung
  **xem `thu.md`**. Không có loại thư nào cho raid.
- **Chặn chọn lại ninja (chỉ boss)**: `CrossBossInfo.join_hero_ids` khiến các ninja đã tham gia boss
  hôm đó **không chọn lại được** (`CrossBossEmbattleView.js:325-329`). RAID không có ràng buộc này
  (chỉ cần chọn 1 ninja cho phòng — `z_seed_raid.js:55-59`).

## Kỳ vọng cho tài khoản mới
- **Boss thế giới (LSV) bị khoá 2 lớp**: (a) cấp đội ≥ `CS_ARENA_OPEN_LV` = **70**
  (`CrossBattleChoose.js:115-119`); (b) `CrossServerStatus` feature `boss` phải `enabled = true`
  (`Netty.js:377-397`). Tài khoản mới cấp **1** ⇒ chặn ở (a); tài khoản admin test cấp **50**
  (`state.js:83`) cũng chưa đủ 70.
- Vào màn chọn LSV vẫn được (icon không check cấp) ⇒ bấm "BOSS" sẽ thấy toast
  "Đội đạt cấp 70 mở" (`CrossBattleChoose.js:116-118`).
- Nếu đã đủ cấp mà `CrossServerStatus` chưa mở: toast `message` từ server
  (J116: `arena`/`dark_arena` mở khi đủ điều kiện; `boss` luôn đóng với "Boss liên server chưa mở" —
  `handlers/zzz_cross_arena.js` → `server/cross_arena.js` hàm `status`).
- **RAID nhóm mở ngay** (không điều kiện): vào `RaidTeamView` thấy 10 chìa khoá, tạo phòng được,
  nhưng **không bắt đầu trận được** (xem mục dưới).
- Vật phẩm boss thưởng (10120 "Hoa Hồng") là item `item_type` 5 dùng cho sự kiện ngày lễ — tài khoản
  mới không có sẵn, chỉ nhận qua thư hạng boss.

## Hiện trạng mock (đối chiếu)

Đã kiểm trực tiếp qua WebSocket `ws://127.0.0.1:8899` (`node` + `ws`, chỉ lệnh đọc):
`CrossBossInfo` → `{}` (không lỗi), `CrossBossRank[70]` → `{"ranks":[]}`,
`CrossServerStatus` (J116) → tài khoản đủ cấp: `arena`/`dark_arena` `enabled:true`; `boss`/`guild_war` `enabled:false` kèm lý do riêng,
`RaidInfo` → đủ `serverNow/keyCount(10)/rules/bosses/room`,
`ReceiceDarkArenaRecordPoint` → `error{code:1, msg:"Tính năng điểm bóng tối theo mùa chưa có trong bản test local"}`.
Không gọi `CrossBossFight`/`RaidStart` để không đổi state dùng chung (kết luận dưới đây đọc từ code).

| Hạng mục | Handler | Đúng/sai/thiếu + lý do |
|---|---|---|
| Cửa vào LSV (`CrossServerStatus` feature `boss`) | `handlers/zzz_cross_arena.js` → `server/cross_arena.js` hàm `status` (J116) | **Đóng có chủ ý (locked hợp lệ)**: trả `enabled: false`, msg "Boss liên server chưa mở" ⇒ màn `CrossBossMainView` **không mở được**. Chưa model boss liên server, không phải bug |
| `CrossBossInfo` | `handlers/g1.js:61` → `ok()` (rỗng); **đã kiểm bằng WS thật**: `data = {}`, không kèm `error` | **Sai shape**: trả `{}` ⇒ `CrossBossMainView` đọc `rank/total_damage/boss_lv/join_hero_ids/fightJingYingCount` đều `undefined`; `doRankData` vẫn chạy (`for…in undefined` không ném) nên hiện "Lv:undefined~undefined", "undefined/5", "DMG:undefined"; rồi `initBossTabs` làm `Config.goods2[20001][undefined+1].price` (`CrossBossMainView.js:290-292`) ⇒ **TypeError**, màn không dựng xong. (Không lộ ra người chơi vì cửa vào đã đóng) |
| `CrossBossRank` | `handlers/g1.js:62` trả `{ranks: []}` (đã kiểm bằng WS) | Đúng dạng tối thiểu: `CrossBossRankView.updateData` `len <= 0` ⇒ thoát sớm, không vẽ gì (`CrossBossRankView.js:61-62`). Không có dữ liệu thật để kiểm hạng/thưởng |
| `CrossBossFight` | `handlers_ext.js:41` + `handlers/g1.js:60` → `unsupported("CrossBossFight")` | **locked hợp lệ nhưng thông điệp sai loại**: trả `err_code = 1` ⇒ `index.js:121-124` biến thành `pkg.error` ⇒ client hiện **toast tiếng Anh** "CrossBossFight needs a real battle replay (not mocked)" (câu của `g1.js:5`, khác câu "(not implemented)" của `handlers_ext.js:6` dùng cho `DarkArenaFight`), **không phải** `ERROR_REPLAYDATA`. Muốn ra `ERROR_REPLAYDATA` như `AfterGroupFight` thì phải trả `{useZip:0, fightData:""}` **không kèm error** (client mới rơi vào nhánh `getBattleRecData` thất bại) |
| `RaidInfo` / `RaidCreate` / `RaidJoin` / `RaidSelect` / `RaidLeave` | `handlers/z_seed_raid.js:43-70` | Đúng dạng: trả đủ `serverNow/keyCount/rules/bosses/room`, tạo/join/select/leave thật; join sai mã ⇒ lỗi tiếng Việt; `keyCount` không bị trừ khi tạo phòng (config không nói, mock chọn 10 cố định) |
| `RaidStart` / `RaidReplay` | `handlers/z_seed_raid.js:61-66` | **locked hợp lệ**: `RaidStart` trả lỗi "Trận Raid cần máy chủ thật để tính trận và phát replay. Máy chủ test chưa hỗ trợ." (sau khi kiểm "cả đội cần chọn ninja"), `RaidReplay` trả lỗi tương tự ⇒ phòng **không bao giờ** sang `state: 'replay'`. Đây là giới hạn chấp nhận: trận cần replay thật |
| Ghi chú chung | `handlers_ext.js:10-48` | Các lệnh "cần replay thật" (`CrossArenaFight`, `CrossBossFight`, `CrossDarkArenaFight`, `DarkArenaFight`, `CsAfterGroupFight`) đều trả `err_code` ⇒ toast tiếng Anh; **khác** `AfterGroupFight` (`handlers_ext.js:38` bị `g1.js:17` ghi đè bằng `noReplay` = `{useZip:0, fightData:""}`, định nghĩa `g1.js:8-11`) ⇒ client báo `ERROR_REPLAYDATA`. Nếu muốn đồng nhất "giới hạn chấp nhận = ERROR_REPLAYDATA" thì phải đổi 5 lệnh trên sang dạng trả dữ liệu rỗng |
| Ải boss `difficult = 15` (126 dòng) | không handler nào dùng | **Thiếu**: mock không đọc `chapter.difficult = 15` ở bất kỳ đâu — grep `difficult` trong `work/server` không có chỗ nào so sánh với 15 (`z_seed_fight.js` chỉ dùng `difficult` 1/2/3/16) ⇒ không có API nào trả thông tin ải boss từ config |
| `chapter_npc` `difficult = 15` (270 dòng) | không handler nào dùng | **Thiếu**: không dựng được đội hình boss (Kaguya + vĩ thú) từ config |
| Thưởng hạng boss (`cs_world_boss_rank_box`, 81 dòng) | — | **Thiếu hoàn toàn**: không handler nào đọc bảng này, `MessageInfo` (`zz_events.js:187`) không sinh thư loại 19 ⇒ không có thưởng hạng boss (chi tiết `thu.md`) |

Chi tiết lỗi: `work/tools/playtest_log.md` #88, #89 (RAID start = giới hạn chấp nhận, cần replay thật).
