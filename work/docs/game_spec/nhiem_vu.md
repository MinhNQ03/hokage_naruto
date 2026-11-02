# Nhiệm vụ Ninja và Nhiệm vụ Thức Tỉnh — TSb

Nguồn: `work/decoded/res_vn/res/ConfigData.json` (bảng `task` 337 dòng, `hero` cột `can_awake`/`awake_task_ids`/
`awake_equip_id`, `chapter` (difficult 7), `chapter_npc`, `box_drop`, `global_var`), `res/language/vn.json`;
client `work/client/src/modules/mission/*` (MissionView, MissionEmbattleView, MissionRewardView,
MissionHeroItemRender, ExplainView), `modules/ninjas/AwakenView.js`, `AwakenTaskView.js`, `PartnerMain.js`,
`baseModel/Hero.js`, `MainScene.js`, `mainCtrl/Config.js`, `baseConfig/ConfigTask.js`;
mock `work/server/handlers/zzz_tasks.js`, `zzz_charges.js` (RefreshTask), `z_seed_fight.js`
(BeforeTaskFight), `zzz_unmodeled.js`.

## Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở nhiệm vụ Ninja | icon "Nhiệm vụ" trên làng (`mainbg_mission`, x=1930,y=350) → `MissionView` | cấp đội ≥ `TASK_OPEN_LV` = **40** | `MainScene.js:2505-2507` (`goMission`), `MainScene.js:579-587` (icon + khoá `LV40`) |
| Xem khoá | nhãn `LV`+40 trên icon, tên icon màu xám | cấp đội < 40 | `MainScene.js:378-384`, `:583-587` |
| Màn nhiệm vụ (đang làm) | bấm icon → gửi `TaskInfo` → popup `MissionView` | như trên | `MainScene.js:2512-2526` |
| Nút "Giải thích" | `ExplainView` (5 dòng quy tắc) | — | `MissionView.js:42-47`, `ExplainView.js:18-24` |
| Chọn đội ra trận | nút "Bắt đầu" → `MissionEmbattleView` (tối đa **5** ninja) | đủ `cost_sp` và còn lượt | `MissionView.js:237-255`, `MissionEmbattleView.js:303` (`army_index >= 5`) |
| Vào trận | `BeforeTaskFight` → trận → `AfterTaskFight` → `MissionRewardView` | đang ở `MAINSCENE.MISSION_VIEW` | `MissionEmbattleView.js:514`, `FightScene.js:580-631` |
| Làm mới bằng vàng | nút "L.Mới" giá vàng | — (tối đa 20 lần/ngày) | `MissionView.js:198-210`, `global_var.TASK_GOLD_REFRESH_PER_DAY_COUNT` |
| Làm mới bằng kim cương | nút "L.Mới" giá KC | VIP ≥ `TASK_STONE_REFRESH_VIP_LIMIT` = **5** | `MissionView.js:213-219` |
| Hoàn thành nhanh | nút "H.T nhanh" | VIP ≥ `TASK_SWEEP_VIP_LIMIT` = **7** + đủ thể lực + đủ 50 KC + nhiệm vụ **KHÔNG phải bậc S** (luật chủ game 2/11, bug #152 — bậc S chỉ hoàn thành bằng đánh trận) | `MissionView.js:258-290` |
| Mở Nhiệm vụ Thức tỉnh | Ninja → nút "Thức tỉnh" (đèn sáng) → `AwakenView` | ninja `quality` = 11 (Lục Đạo) **và** `hero.can_awake` = 1 **và** đã mặc đủ 6 ô trang bị | `PartnerMain.js:698-720`, `PartnerMain.js:1178-1183`, `Hero.js:1074-1076`, `ConfigHero.js:57` |
| Nhận nhiệm vụ thức tỉnh | `AwakenView` nút "Tiến hành" → `AwakenTaskView` (xác nhận) → `GenerateAwakeTask` → `TaskInfo` mở luôn `MissionView` | một nhiệm vụ trong `hero.awake_task_ids` chưa xong | `AwakenView.js:150-167`, `AwakenTaskView.js:38-60` |
| Thức tỉnh | nút "Thức tỉnh" trong `AwakenView` → `UpgradeQuality` | đã có phù hiệu `awake_equip_id`, **mọi** nhiệm vụ S của ninja đã xong, và khi `quality` = 11 phải có ≥ 200 hồn | `AwakenView.js:169-190` |

Nhiệm vụ Ninja là tính năng KHÁC nhiệm vụ ngày (`daily_task`, 22 dòng — xem [nhiem_vu_ngay.md](nhiem_vu_ngay.md)):
nhiệm vụ Ninja mở ở cấp **40**, nhiệm vụ ngày không có điều kiện cấp.

## Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `TaskInfo` | `[]` | `task_id`, `today_count`, `total_count`, `gold_refresh_count` | `MissionView.js:123-140`, `MainScene.js:2512-2526` |
| `RefreshTask` | `[1]` vàng / `[2]` kim cương | state mới (cùng dạng `TaskInfo`); client chỉ gọi `setData(data.data)` | `MissionView.js:205-234` |
| `BeforeTaskFight` | `[heroIdsCSV]` (vd `"10020,10030"`) | `sign` (mã trận), `items` (danh sách rơi hiển thị trước) | `MissionEmbattleView.js:506-520`, `z_seed_fight.js:141` |
| `AfterTaskFight` | `[sign, isWin]` | `is_win`, `items`, `gold`, `exp` | `FightScene.js:582-631` |
| `TaskSweep` | `[]` (một nút "Hoàn thành nhanh") | `items` (mảng rơi); sau đó client gửi lại `TaskInfo` | `MissionView.js:292-319` |
| `GetHeroAwakeTasks` | `[heroId]` | map `{task_id: 0 hoặc 1}` — 0 = chưa xong, 1 = xong (client lặp `for..in`, lấy id đầu tiên = 0) | `AwakenView.js:77-109` |
| `GenerateAwakeTask` | `[heroId]` | `{}` (client không đọc field nào, chỉ cần không lỗi, rồi gửi `TaskInfo`) | `AwakenTaskView.js:41-60` |
| `UpgradeQuality` | `[heroId]` | `{}` (thức tỉnh; client mở `AwakenGetView`) | `AwakenView.js:189-211` |

Client **không** đọc `task.weight`, `task.limit_heros` ngoài phần hiển thị giới hạn ninja
(`MissionEmbattleView.js:161-196`). Lệnh `ReceiveTask` **không tồn tại** trong client
(`grep -n "ReceiveTask" work/client/src` → không có dòng nào); nhiệm vụ không có bước "nhận" riêng —
thưởng trao ngay khi kết thúc trận/quét.

## Quy tắc (config)

### 1. Bảng `task` — cấu trúc
`python3` in keys dòng đầu: **12 cột** — `id, name, task_desc, lv, next_id, cost_sp, team_exp, gold,
chapter_id, box_id, limit_heros, weight`. **Không có cột `type`/`kind`** — loại nhiệm vụ suy ra từ `lv`
và từ nhóm id (xem mục 2–3). Client nạp đủ 12 cột (`Config.js:970-990`, khai báo `ConfigTask.js:1-20`).

### 2. Phân loại theo `lv` = **bậc nhiệm vụ D/C/B/A/S**
`MissionRes.js:41-45`: `MISSIONLEVEL_D=1, C=2, B=3, A=4, S=5`; ảnh bậc trong
`MissionView.js:174-190`; bảng thưởng cùng thang (`MissionRewardView.js:78-92`).
Chuỗi nhiệm vụ = dãy theo `next_id` (đầu chuỗi = id không xuất hiện ở `next_id` của dòng nào).

| Bậc (`lv`) | Tên bậc | Số dòng | Số chuỗi | Độ dài chuỗi (số chuỗi) | Dải id |
|---|---|---|---|---|---|
| 1 | D | 14 | 8 | 1 bước (2), 2 bước (6) | 11011–11081 |
| 2 | C | 10 | 5 | 2 bước (5) | 12011–12052 |
| 3 | B | 33 | 11 | 3 bước (11) | 13011–13113 |
| 4 | A | 30 | 10 | 3 bước (10) | 14011–14103 |
| 5 | S | 250 | 109 | 1 bước (48), 2 bước (5), 3 bước (44), 5 bước (12) | 15011–17181 |
| **Tổng** | | **337** | **143** | | |

Dòng client nói rõ 5 bậc: `ExplainView_02` = "Nhiệm vụ Ninja phân thành 5 bậc: S,A,B,C,D, bậc S là khó
nhất, thưởng nhiều nhất." (`res/language/vn.json`).

### 3. Hai nhóm nhiệm vụ (khác nhau về cách vào)
| Nhóm | Bậc | Số dòng | Vào bằng | Nguồn |
|---|---|---|---|---|
| Nhiệm vụ Ninja thường | D–A (`lv` 1–4) | **87** | `TaskInfo` (máy chủ chọn theo `weight`, đổi bằng `RefreshTask`) | id 11xxx–14xxx |
| Nhiệm vụ Thức tỉnh | S (`lv` 5) | **250** | `hero.awake_task_ids` của từng ninja → `GenerateAwakeTask` | id 15xxx–17xxx |

- 113/193 ninja có `can_awake = 1`; mỗi ninja trỏ 1–5 id, ví dụ Naruto (10020) =
  `"15011/15012/15013/15014/15015"`, Kaguya (10900) = `"17021"`.
- Tổng số id nhiệm vụ S được ninja tham chiếu: **240**; **10 dòng S không ninja nào trỏ tới**
  (`15101–15105` "Truy sát Akatsuki 1..5", `15114`, `15115`, `16731`, `16762`, `16922`) ⇒ không vào được
  bằng đường thức tỉnh.
- Nhiệm vụ thức tỉnh cần **phù hiệu** `hero.awake_equip_id` (21401–21405, bảng `equip`) — màn thức tỉnh
  hiện icon phù hiệu và dấu ✔ nếu đã có (`AwakenView.js:122-147`); client chặn thức tỉnh khi chưa có
  (`AwakenView.js:169-176`).
- **Điều kiện mở nhiệm vụ thức tỉnh**: không có cấp đội trong client; chỉ điều kiện trên ninja
  (`quality` = 11 + `can_awake` = 1 + đủ 6 trang bị). Không xác định được từ config/client một ngưỡng
  cấp đội riêng cho thức tỉnh.

### 4. Thưởng mỗi nhiệm vụ — `gold`, `team_exp`, `cost_sp`, `box_id`
`cost_sp` = **8** cho **cả 337 dòng** (không đổi theo bậc). Thưởng vàng/exp đội theo bậc:

| Bậc | `gold` | `team_exp` | `cost_sp` | Ví dụ (`id` — tên) |
|---|---|---|---|---|
| D | 10.000 – 14.000 | 10 – 15 | 8 | 11011 "Quét Dọn Tượng" — 10.000 vàng + 10 exp đội; 11012 — 14.000 + 15 |
| C | 15.000 – 23.000 | 15 – 20 | 8 | 12011 "Truy Sát Ninja Phản Bội" — 15.000 + 15 |
| B | 20.000 – 32.000 | 50 | 8 | 13011 "Hội Vận Động Làng Lá 1" — 20.000 + 50 |
| A | 25.000 – 41.000 | 80 | 8 | 14011 — 25.000 + 80 |
| S | 30.000 – 50.000 | 0 (240 dòng) / 30–35 (10 dòng 5 bước) | 8 | 15011 "Con Đường Hokage 1" — 30.000 + 30; 15015 — 50.000 + 35; 16011 "Path of the genius1" — 30.000 + 0 |

Rơi đồ: `box_id` (91xxx–98xxx) tra `box_drop`, `type` theo `ConfigBoxDrop.js:6-20`
(1 vật phẩm, 2 trang bị, 3 ninja, 4 vàng, 5 kim cương, 6 hồn, 7 mảnh nhẫn thuật, 8 điểm Tranh Bá,
9 điểm Đấu Trường, 10 thể lực, 11 tiền bóng tối, 12 exp VIP, 13 ninja tool). Dòng đầu mỗi bậc:

| Bậc | box_id | Các dòng `box_drop` (type/id/số lượng) | Nghĩa |
|---|---|---|---|
| D | 91011 | 1/10020/3 · 7/30603/3 · 7/30605/3 | Động Lực ×3 + "Phong-Rasengan (Mảnh)" ×3 + "?" ×3 |
| C | 92011 | 1/10020/5 · 7/30701/3 · 7/30702/3 | Động Lực ×5 + "Thể-Cảnh Môn (Mảnh)" ×3 + ×3 |
| B | 93011 | 1/10020/8 · 7/30701/3 · 7/30702/3 | Động Lực ×8 + 2 loại mảnh ×3 |
| A | 94011 | 1/10030/3 · 7/30901/3 · 7/30801/3 | Chiến Thuật ×3 + 2 loại mảnh ×3 |
| S | 95011 | 1/10030/5 · 6/20020/1 · 7/30901/3 | Chiến Thuật ×5 + Naruto (Hồn) ×1 + mảnh ×3 |

Client hiển thị **tất cả** dòng của `box_id` như danh sách rơi (`MissionView.js:143-167`); config không
nói rõ cấp tất cả hay rút theo `weight` (mọi dòng của box nhiệm vụ có `weight` = 1) ⇒
**không xác định được từ config**.

### 5. Chuỗi nhiệm vụ, số nhiệm vụ làm cùng lúc
- Mỗi chuỗi là **một nhiệm vụ nhiều bước**: xong bước `id` thì máy chủ chuyển sang `next_id`.
  Client hiện "Nhiệm vụ:%s/%s" = `today_count`/`total_count` (`MissionView.js:134`,
  `MissionView_complete`), và số bước còn lại phải làm hết mới có thưởng
  (`ExplainView_04`: "Mỗi nhiệm vụ đều có nhiều nhiệm vụ nhỏ, hoàn thành hết sẽ được thưởng").
- **Số nhiệm vụ nhận cùng lúc = 1**: reply `TaskInfo` chỉ có một `task_id`; không có danh sách
  (`MissionView.js:123`). Làm mới = bỏ nhiệm vụ đang làm, nhận chuỗi khác
  (`ExplainView_03`), mỗi ngày có hạn.
- Chọn chuỗi: chỉ 33/143 dòng đầu chuỗi có `weight > 0` (8 bậc D = 37, 5 bậc C = 60, 8 bậc B = 25,
  4 bậc A = 37, 8 bậc S: 7 chuỗi 5 bước = 5 và `15101` = 15); 110 chuỗi đầu còn lại `weight` = 0.
  Client không dùng `weight` ⇒ **cách máy chủ chọn bậc/chuỗi theo cấp đội không xác định được từ
  config/client**.
- **"L.Mới" bằng KIM CƯƠNG chỉ ra nhiệm vụ bậc A hoặc S** — dòng chữ ngay dưới nút là
  `LANSTR.MissionView_onlylevelAS` = "Chỉ ra nhiệm vụ A và S" (`MissionView.js:95`,
  `res/language/vn.json`). Bậc lấy từ client: `resource/MissionRes.js:41-45` `MISSIONLEVEL_A = 4`,
  `MISSIONLEVEL_S = 5` (xem lại `getMissionIconByLevel`, `MissionView.js:174-190`). Ứng viên = **12 dòng
  ĐẦU chuỗi có `weight > 0` ở bậc đó** (`14071/14081/14091/14101` bậc A; `15011/15021/15031/15041/
  15051/15061/15071/15101` bậc S), chọn theo cột `weight` của config; không có dòng nào đủ điều kiện thì
  trả lỗi và **không trừ KC**. "L.Mới" bằng VÀNG giữ nguyên (mọi bậc). (bug #151)
- Một số chuỗi **bắt buộc có ninja nhất định ra trận**: `limit_heros` = `"0"` (85 dòng) nghĩa là không
  giới hạn, còn lại (252 dòng) là danh sách id ninja cách nhau `;` — ví dụ `13041` =
  `"10040;10050;10070;10020"`, `15011` = `"10020"` (Naruto). Client hiện "Giới hạn ra trận: <tên>" và
  khoá các ninja khác (`MissionEmbattleView.js:161-196`); `ExplainView_05` dẫn đúng ví dụ "Con Đường
  Hokage" bắt buộc Naruto.

### 6. Ải dùng cho nhiệm vụ (bảng `chapter` + `chapter_npc`)
`task.chapter_id` 71xxx–77xxx đều là `chapter.difficult = 7` (339 dòng difficult 7 phục vụ 337 nhiệm vụ),
`lv_limit` = **40** (221 dòng) hoặc **0** (118 dòng, chủ yếu nhiệm vụ S), `cost_sp` = 0 và `coin` = 0
(chi phí/thưởng nhiệm vụ lấy từ `task`, không lấy từ `chapter`). Trận đánh lấy địch từ
`Config.chapter_npc[chapter_id][7]` (`MissionEmbattleView.js:476-478`; `Config.js:679-707` dựng
`chapter_npc[chapter_id][difficult][wave]`), mỗi ải nhiệm vụ có **1 wave**.

### 7. Làm mới / giới hạn ngày
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Làm mới bằng vàng | `TASK_GOLD_REFRESH_COST` = **50.000 vàng** | `MissionView.js:84-87`, `:209` |
| Số lần làm mới bằng vàng / ngày | `TASK_GOLD_REFRESH_PER_DAY_COUNT` = **20** | `MissionView.js:139` |
| Làm mới bằng kim cương | `TASK_STONE_REFRESH_COST` = **30 KC**, cần VIP ≥ `TASK_STONE_REFRESH_VIP_LIMIT` = **5** | `MissionView.js:91-95`, `:214-219` |
| Hoàn thành nhanh | `TASK_SEEEP_STONE_COST` = **50 KC**, cần VIP ≥ `TASK_SWEEP_VIP_LIMIT` = **7** | `MissionView.js:105`, `:261-290` |
| Số lượt làm nhiệm vụ tối đa trong ngày (`total_count`) | **14 lượt** khi VIP ≤ 8, mỗi bậc VIP trên 8 **+2** (VIP 9 = 16, VIP 10 = 18) | **LUẬT CHỦ GAME 2/11** (bug #150) — không có `global_var`/cột config nào; client chỉ hiện/so sánh giá trị máy chủ trả (`MissionView.js:134`, `:238`, `:268`). Dòng chữ `MissionView_complete` = "Nhiệm vụ:%s/%s" và `MissionView_renwuwanchengcishuman` = "Số lần hoàn thành nhiệm vụ đã đầy" cũng nói **số lần**, không nói độ dài chuỗi |
| Reset ngày | không có bảng/mốc riêng trong config; chỉ suy ra từ giới hạn 20 lần/ngày. Client đọc biến ngày qua `DailyGet` (chú thích "5点刷新" = reset 05:00). Lượt đánh nhiệm vụ (`misc.task.today`) reset ở `side_effects.resetDayCounters` cùng mốc | `Command.js:173-174`, `server/side_effects.js` |

### 7b. Lượt đánh nhiệm vụ trong NGÀY (`today_count` / `total_count`, bug #150)

**Nguồn: LUẬT CHỦ GAME 2/11** (không có trong config — chat người dùng 2/11). Ghi đúng nguyên văn luật:

- `total_count` hiện ở màn hình "Nhiệm vụ: x/y" là **số LƯỢT ĐÁNH nhiệm vụ trong NGÀY**, KHÔNG phải độ
  dài chuỗi. **VIP 8 trở xuống = 14 lượt**; mỗi bậc VIP trên 8 thêm 2 (**VIP 9 = 16, VIP 10 = 18**).
- `today_count` = **số lượt đã dùng hôm nay**; reset theo `side_effects.resetDayCounters` (**05:00**,
  cùng mốc `DailyGet "5点刷新"`). Mỗi lần **hoàn thành một bước** (đánh thắng *hoặc* "H.T nhanh") tính
  **1** lượt.
- Hết lượt: client báo `LANSTR.MissionView_renwuwanchengcishuman` ("Số lần hoàn thành nhiệm vụ đã đầy")
  trước khi gửi lệnh (`MissionView.js:238`, `:268`); server cũng từ chối bằng `E.noUses(...)` tiếng Việt
  (mã `45012`), **không trừ tiền, không trao thưởng**.
- Hết chuỗi mà còn lượt: **tự sang nhiệm vụ mới** (đúng đường "Làm mới" hiện có: chuỗi đầu có
  `weight > 0`, ưu tiên chuỗi chưa làm bước nào) ⇒ không kẹt ở bước cuối đã xong.
- Tiến độ chuỗi (`done`, dùng cho `GetHeroAwakeTasks`) **tách rời** với lượt ngày (`today`).

### 7c. "H.T nhanh" (50 KC): KHÔNG dùng được cho nhiệm vụ bậc S (bug #152)

- Nút "H.T nhanh" = `MissionView.oneKeyComptele` (`MissionView.js:258-319`): cần VIP ≥
  `TASK_SWEEP_VIP_LIMIT` = 7, còn lượt trong ngày, đủ `task.cost_sp` = 8 thể lực **và** 50 KC
  (`TASK_SEEEP_STONE_COST`). Reply đọc `data.data.items` rồi client gửi lại `TaskInfo` và mở
  `MissionRewardView` ⇒ server phải trả `items` như một trận thắng.
- **LUẬT CHỦ GAME 2/11**: "H.T nhanh" **KHÔNG** dùng được cho nhiệm vụ **bậc S** (`lv` 5 =
  `MISSIONLEVEL_S`, `resource/MissionRes.js:41-45`) — **kể cả nhiệm vụ S thức tỉnh** lấy qua
  `GenerateAwakeTask` (`hero.awake_task_ids`). Bậc **D/C/B/A vẫn hoàn thành nhanh được như thường**.
  Client chặn sớm trong `oneKeyComptele` (hiện câu "Nhiệm vụ bậc S không thể hoàn thành nhanh" rồi
  `return`, không gửi lệnh); server cũng từ chối bằng `E.taskSweepLevel()` (mã 43003, cùng câu) —
  **không trừ 50 KC, không trừ thể lực, không tính lượt**, không trao thưởng, không đổi nhiệm vụ.
  Nhiệm vụ S vẫn hoàn thành bằng **đánh trận** (`BeforeTaskFight`/`AfterTaskFight`).
- **Mọi điều kiện kiểm TRƯỚC khi trừ 50 KC/thể lực** ⇒ lệnh lỗi không mất tiền.
- Nguồn thứ tự "kiểm trước, trừ sau": client kiểm VIP/lượt/thể lực/KC trước khi gửi lệnh
  (`MissionView.js:258-290`) — server phải chặn cùng thứ tự; nguồn của **50 KC** và **VIP 7** là
  `ConfigGlobalVar` (`TASK_SEEEP_STONE_COST`, `TASK_SWEEP_VIP_LIMIT`). Nguồn nào cho **số lượt**: xem 7b
  (luật chủ game). Không có nguồn config/client nào nói "quét hụt" ⇒ **chưa xác định** (không bịa).
- Sau khi xong một bước của chuỗi thức tỉnh, `GetHeroAwakeTasks` đổi `0 → 1` đúng bước vừa xong
  (`AwakenView.js:77-104`) — giữ nguyên hành vi cũ, có phép kiểm.

Số liệu: `python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print(list(d['task'][0].keys()));print(len(d['task']))"`
`python3 -c "import json,collections;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print(sorted(collections.Counter(t['lv'] for t in d['task']).items()))"`
`python3 -c "import json,collections;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));t=d['task'];b={r['id']:r for r in t};prev={r['next_id'] for r in t if r['next_id']};ch=[]
for h in [r for r in t if r['id'] not in prev]:
    ids=[];c=h['id']
    while c and c in b and c not in ids: ids.append(c);c=b[c]['next_id']
    ch.append(ids)
print('chains',len(ch),sorted(collections.Counter(len(c) for c in ch).items()))
for lv in (1,2,3,4,5):
    cc=[c for c in ch if b[c[0]]['lv']==lv];print(lv,len(cc),sum(len(c) for c in cc))"`
`python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));h=d['hero'];ref=set(int(x) for r in h for x in str(r['awake_task_ids']).split('/') if x and int(x));print(sum(1 for r in h if r['can_awake']==1),len(ref),len([r for r in d['task'] if r['lv']==5 and r['id'] not in ref]),len([r for r in d['task'] if r['limit_heros']!='0']),len([r for r in d['task'] if r['weight']]))"`
`python3 -c "import json,collections;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));ch=[r for r in d['chapter'] if r['difficult']==7];print(len(ch),sorted(collections.Counter(r['lv_limit'] for r in ch).items()))"`
`python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));bd={};[bd.setdefault(r['box_id'],[]).append(r) for r in d['box_drop']];print([(b,[(x['type'],x['item_id'],x['amount']) for x in bd[b]]) for b in (91011,92011,93011,94011,95011)])"`

## Hiệu ứng phụ
- Xong nhiệm vụ: +`gold` vàng, +`team_exp` (exp đội, có thể lên cấp đội → `TeamLevelUpView`), −8 thể lực,
  + đồ rơi từ `box_drop` (`MissionView.js:132-138`, `z_seed_fight.js` mẫu thưởng).
- "Nhiệm vụ Ninja được nhiều exp đội" (`ExplainView_01`) — exp đội là thưởng chính (50–80/bước ở bậc B/A,
  30–35 ở chuỗi S 5 bước).
- Hoàn thành hết chuỗi ⇒ mở nhiệm vụ S của ninja đã thức tỉnh (`hero.awake_task_ids`), rồi
  `GetHeroAwakeTasks` đổi `0 → 1` ⇒ nút "Thức tỉnh" bấm được (`AwakenView.js:77-104`, `:169-190`).
- Làm mới/làm lại nhiệm vụ: trừ vàng/KC, không đụng tới tiến độ chuỗi khác. Hoàn thành nhanh: trừ 50 KC +
  8 thể lực, trao thưởng như thắng trận (`MissionView.js:292-319`).
- Sau khi trao thưởng, client gửi lại `TaskInfo` để vẽ nhiệm vụ kế tiếp (`MissionView.js:301-314`,
  `TaskSweep`).

## Kỳ vọng cho tài khoản mới
- Cấp đội 1 < `TASK_OPEN_LV` = 40 ⇒ icon "Nhiệm vụ" **LOCKED**: có ổ khoá + nhãn "LV40", tên icon màu xám,
  bấm vào chỉ hiện câu "cần đạt cấp 40 để mở" (`MainScene.js:583-587`, `:2506-2509`). **Không** mở được
  `MissionView`, không gửi `TaskInfo` từ đường này.
- Nhiệm vụ Thức tỉnh **LOCKED**: ninja mới chưa đạt `quality` = 11 (Lục Đạo) và chưa mặc đủ 6 trang bị
  ⇒ đèn "Thức tỉnh" không hiện (`PartnerMain.js:698-720`), nên `AwakenView` (và nút nhận nhiệm vụ S)
  không mở được. Không có ngưỡng cấp đội trong client cho thức tỉnh.
- Nếu mở được (cấp 40): nhiệm vụ đầu tiên theo config là dòng đầu chuỗi có `weight > 0` đầu bảng =
  **11011 "Quét Dọn Tượng"** — bậc **D**, 8 thể lực, 10.000 vàng + 10 exp đội, rơi box `91011`
  (Động Lực ×3 + 2 loại mảnh ×3), chuỗi 2 bước (11011 → 11012). Nhưng việc máy chủ thật chọn bậc nào cho
  cấp 40 **không xác định được từ config/client** (mục 5).

## Hiện trạng mock (đối chiếu)

File `work/server/handlers/zzz_tasks.js` (nạp sau `zzz_charges.js`, trước `zzz_unmodeled.js`).

| Hạng mục | Handler | Đúng / sai / thiếu | Bằng chứng |
|---|---|---|---|
| `TaskInfo` trả nhiệm vụ thật theo config | `zzz_tasks.js` `taskView()` | **ĐÚNG**: `task_id` = dòng `task` thật, `total_count` = **số lượt đánh trong NGÀY** theo VIP (14/16/18…, luật chủ game 2/11 — bug #150), `today_count` = lượt đã dùng hôm nay. Nhiệm vụ đầu = 11011 (dòng đầu `weight>0`, `:20`) khớp kỳ vọng | probe WS: `TaskInfo => {"task_id":11011,"today_count":0,"total_count":14,"gold_refresh_count":0}` (tài khoản mới, `INIT_VIP` = 8) |
| `gold_refresh_count` | `zzz_tasks.js` `taskView()` | **ĐÚNG**: đọc `counters().taskGold` (bộ đếm ngày thật, reset 05:00) ⇒ màn hiện "L.Mới: n/20" | probe: sau 1 lần `RefreshTask [1]` ⇒ `gold_refresh_count` = 1 |
| `RefreshTask` (làm mới) | `zzz_tasks.js` `RefreshTask` | **ĐÚNG**: trừ đúng 50.000 vàng / 30 KC rồi ĐỔI nhiệm vụ, trả state cùng dạng `TaskInfo`; bằng KC **chỉ ra bậc A/S** (bug #151) và không có dòng đủ điều kiện ⇒ lỗi, không trừ tiền | probe: 30 lần `RefreshTask [2]` đều ra bậc 4/5, mỗi lần −30 KC |
| `BeforeTaskFight` | `z_seed_fight.js:141` (`signOnly("task")`) | **ĐÚNG dạng** (trả `sign`+`seed`), nhưng **THIẾU**: không kiểm `cost_sp` (8), không kiểm `limit_heros` (ninja bắt buộc), không kiểm `total_count`; `items` luôn `[]` (client coi là danh sách rơi) | `z_seed_fight.js:39-43`, `:113` |
| `AfterTaskFight` (thắng) | `zzz_tasks.js:83-90` → `complete()` `:56-77` | **ĐÚNG**: dùng `fight_session` (1 lần/phiên), trừ 8 thể lực, +`task.gold`, +`task.team_exp`, rơi `box_drop[box_id]`; thua (`is_win=0`) không trao gì (trước đây hard-code `is_win:1`) | `zzz_tasks.js:84-89` |
| Số món rơi | `zzz_tasks.js:68` | **SAI/không nguồn**: `Math.max(1, t.min_box_drop \|\| 1)` = **1** món, nhưng bảng `task` **không có cột `min_box_drop`** (cột đó của `chapter`) ⇒ con số không lấy từ config; client lại hiển thị cả 3 dòng của `box_id` | `python3` in keys `task`; `MissionView.js:143` |
| Nhận thưởng 2 lần / hết lượt / bậc S | `zzz_tasks.js` `TaskSweep` | **ĐÚNG**: kiểm VIP → **bậc S bị từ chối** (`E.taskSweepLevel`, bug #152) → **lượt/ngày** (`today_count >= total_count` ⇒ `E.noUses`, mã 45012) → thể lực → mới trừ 50 KC ⇒ lệnh lỗi không mất tiền | `MissionView.js:238`, `:268`; luật chủ game 2/11 |
| `TaskSweep` trả `items` | `zzz_tasks.js:91` | ĐÚNG dạng (`MissionView.js:303` đọc `data.data.items`) | — |
| `GenerateAwakeTask` | `zzz_tasks.js:94-99` | **ĐÚNG chức năng, THIẾU điều kiện**: chọn bước S đầu tiên chưa xong của chuỗi `hero.awake_task_ids` và đặt làm nhiệm vụ hiện tại ⇒ màn nhiệm vụ mở đúng nhiệm vụ S (không còn lỗi "chưa có" như T1c3 ghi). **Thiếu**: không kiểm ninja có tồn tại/`can_awake`/`quality` = 11/đủ trang bị/đã có phù hiệu | probe: `GenerateAwakeTask([10020]) => {}` rồi `TaskInfo => {"task_id":15011,"today_count":0,"total_count":14}` |
| `GetHeroAwakeTasks` | `zzz_tasks.js:100-104` | **ĐÚNG dạng** map `{id:0/1}`; trả `{}` khi hero không có chuỗi hoặc tham số rỗng (client `for..in` rỗng ⇒ không hiện nút "Tiến hành", cũng không hiện "Đã hoàn thành" ⇒ màn thức tỉnh trông "trống") | `AwakenView.js:88-104` |
| `UpgradeQuality` (thức tỉnh) | `zz_hero.js:48-61` | **THIẾU điều kiện**: chỉ kiểm ninja tồn tại + đủ 6 trang bị + còn bậc; **không** kiểm nhiệm vụ S đã xong, không kiểm phù hiệu `awake_equip_id`, không kiểm 200 hồn ⇒ thức tỉnh được khi chưa làm nhiệm vụ | `AwakenView.js:169-190` |
| Khoá cấp 40 / `limit_heros` ở server | — | **THIẾU**: không handler nào đọc `TASK_OPEN_LV` hay `limit_heros` (`grep -rn "TASK_OPEN_LV\|limit_heros" work/server` → không có) — chỉ client chặn | — |
| Reset ngày của nhiệm vụ | `side_effects.resetDayCounters` | **ĐÚNG**: `misc.task.today` (lượt/ngày) reset 05:00; `task.done` là TIẾN ĐỘ nên không reset (bug #150) | `server/side_effects.js` |

Chi tiết lỗi: `work/tools/playtest_log.md` #75–#79.
