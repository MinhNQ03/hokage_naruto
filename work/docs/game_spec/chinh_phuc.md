# Chinh Phục (Vĩ Thú đảo / 尾兽讨伐) — TSb

Nguồn: `work/decoded/res_vn/res/ConfigData.json` (bảng `chapter` difficult **8**, `chapter_npc`,
`chapter_box`, `box_drop`, `global_var`, `item`, `hero`); client `work/client/src/modules/train/{BeastMain,BeastItemRender,TrainChooseView,TrainChooseItem,PromptPopup,TrainConst}.js`,
`modules/map/{FightGoView,EmbattlePanel,MopupView}.js`, `MainScene.js`; server
`work/server/handlers/{z_seed_fight,zz_modes,zz_events,g1,g2,g3,zzz_beast,zzz_unmodeled}.js`.

Chinh Phục = **thảo phạt Vĩ thú** (đánh boss), khác với "Vĩ thú" trong màn ninja (nuôi/nâng cấp —
`beast.md`, mở từ `BEAST_OPEN_LV = 1`). Ở file này "Vĩ thú" luôn hiểu là **ải thảo phạt**.

## Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở Chinh Phục | nút "Chinh Phục" trên làng (`LANSTR.menubeast`) → `goBeast` → `BeastMain` | cấp đội ≥ `BEAST_FIGHT_OPEN_LV` = **45** | `MainScene.js:2430-2439`; `global_var.BEAST_FIGHT_OPEN_LV=45`; nhãn `MainScene.js:344-348`, ổ khoá "LV45" `:664-668` |
| Danh sách đảo | `BeastMain` dựng **5** khối (`len = 5`), cuộn ngang | cứng 5 con (đảo 1..5 = Nhất…Ngũ Vĩ) | `BeastMain.js:51-72` |
| Đảo đang mở | bấm khối thú → `TrainChooseView(55040+(i+1)*10, 55050+(i+1)*10+1)` | `chapter[55051/55061/…].open_weekday` đúng thứ **và** giờ ≥ 05:00 | `BeastItemRender.js:94-135`, `:139-163` |
| Đảo đang đóng | hiện `PromptPopup` "Mỗi tuần …, 05:00 mở" | ngoài lịch tuần | `BeastItemRender.js:152-153`; `PromptPopup.js:107-127` |
| Chọn ải | 7 ô "Độ khó I..VII" | ải có `lv_limit` ≤ cấp đội | `TrainChooseView.js:114` (`count = id > 55050 ? 7 : 9`); `TrainChooseItem.js:56-62` |
| Vào trận | ô ải → `FightGoView` → `EmbattlePanel` (difficult 8 = `DIFFICULT_TAILS`) | còn lượt, hết hồi, đủ cấp, đủ thể lực | `FightGoView.js:786-789`; `TrainChooseView.js:213-235` |
| Càn quét | nút "Càn quét" trong `FightGoView` → `SweepSpecial` | ải đã **3 sao** + 10 Thẻ Càn Quét (40010) hoặc 100 kim cương (VIP ≥ 5) | `FightGoView.js:511-590` |

`TrainConst` còn khai báo `BEAST_06..BEAST_09` (55100, 55110, 55120, 55130 — `TrainConst.js:16-19`) nhưng
**`chapter` không có dòng nào** cho các id đó và UI chỉ dựng 5 khối ⇒ Lục…Cửu Vĩ **không tồn tại** trong
bản build này (không phải lỗi mock).

## Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `HasSepcialChapterOpenInEvent` | `[8]` (`chapter[55051].difficult`) | `hasOpenInEvent` (0/1) — 1 = mở cả tuần | `BeastMain.js:41`, đọc `:27-38`; `BeastItemRender.js:83-87`, `:120-121` |
| `DailyInfo` | `[]` | `dailyCount["CHAPTER_DIFFICULT_5505"…"5509"]` (lượt đã đánh từng đảo), `["SPECIAL_CHAPTER_TIME_5505"…"5509"]` (mốc lần đánh trước) | `TrainChooseView.js:43-58` |
| `GetChapterPerDayCountMulti` | `[8]` | `multi` → lượt tối đa = `per_day_count × (multi+1)` | `TrainChooseView.js:62`, `:76` |
| `ChapterInfo` | `[]` | `chapters["8"] = [{chapter_id, star}]` → `gameMap.findChapter(id).star` (sao để mở càn quét) | `baseModel/Map.js:112-113`, `:328-335`; `FightGoView.js:585-590` |
| `ChapterCountInfo` | `[chapterId, 8]` | `todayCount`, `resetCount` (gửi nhưng chế độ đặc biệt **không hiện**) | `FightGoView.js:252-272`, `:311-338` |
| `BeforeSpecialFight` | `[chapterId, 8, "heroIds,", hire_key]` | `sign`, `items`, `seed` | `EmbattlePanel.js:531-549` |
| `AfterFight` | `[sign, isWin, star]` | `exp`, `gold`, `items`, `isFirst3Star` | `FightScene.js:761-811` |
| `SweepSpecial` | `[chapterId, 8, 1]` | `allItems`, `gold`, `exp` | `MopupView.js:36-56` |
| `SpInfo` | `[]` | `sp` | `MopupView.js:57` |
| `GetGroupHires` | `[]` | `hires[]` (tab lính cho thuê trong bàn bố trận) | `EmbattlePanel.js:228-241` |

## Quy tắc (config)

### 1. Danh sách đảo / thú và thứ tự mở
`chapter` difficult 8 có **35 dòng** = 5 thú × 7 ải. Tên hiển thị của đảo lấy từ **ảnh + LANSTR**, không
lấy `chapter.name`: `#beast_name_01..05.png` (`BeastItemRender.js:37`), `LANSTR.PromptPopup_weishou01..05`
= "Nhất Vĩ / Nhị Vĩ / Tam Vĩ / Tứ Vĩ / Ngũ Vĩ".

| # | Đảo (client) | `chapter.name` trong config | Khoảng id | `open_weekday` (ải I) → thứ mở | `TrainConst` |
|---|---|---|---|---|---|
| 1 | Nhất Vĩ | "Nhất Vĩ" | 55051–55057 | `1/4/7` → **Thứ 2, Thứ 5, CN** | `BEAST_01 = 55050` |
| 2 | Nhị Vĩ | "Nhị Vĩ" | 55061–55067 | `2/5/7` → **Thứ 3, Thứ 6, CN** | `BEAST_02 = 55060` |
| 3 | Tam Vĩ | "Tam Vĩ" | 55071–55077 | `3/6/7` → **Thứ 4, Thứ 7, CN** | `BEAST_03 = 55070` |
| 4 | Tứ Vĩ | "Tứ Vĩ" | 55081–55087 | `1/4/7` → **Thứ 2, Thứ 5, CN** | `BEAST_04 = 55080` |
| 5 | Ngũ Vĩ | "**5 Tails Kokuo**" (chưa dịch) | 55091–55097 | `2/4/6/7` → **Thứ 3, Thứ 5, Thứ 7, CN** | `BEAST_05 = 55090` |

- Lịch mở đọc ở **ải I** của mỗi đảo (`BeastItemRender.js:95-117`); cả 7 ải của đảo mở/đóng cùng nhau
  (`TrainChooseView` **không** kiểm `open_weekday` của từng ải).
- Ải VI/VII của Nhị Vĩ (55066, 55067) có `open_weekday = 2/4/5/7` và của Tam Vĩ (55076, 55077) có
  `3/4/6/7` — khác ải I, nhưng client không đọc nên **không ảnh hưởng**.
- Mốc ngày chuyển lúc **05:00** giờ server (`BeastItemRender.js:103-112`).
- `TrainConst.STATUS_INACTIVE` (0) không dùng: nhánh "chưa mở" của Tam Vĩ bị comment
  (`BeastItemRender.js:43-52`), nên mọi đảo chỉ có 2 trạng thái: mở (1) / đóng theo lịch (2).

### 2. Cột `chapter` cho từng ải
Mọi ải difficult 8: `cost_sp = 10`, `team_exp = 10`, `hero_exp = 0`, `coin = 0`,
`per_day_count = 2`, `cd_time = 600`, `hero_limit = 0`, `icon_id = 0`, `intro` mô tả cơ chế boss
(vd Nhất Vĩ "phòng thủ cao, không sợ vật công", Nhị Vĩ "nhanh nhẹn, tấn công cao, không sợ công Chakra").

| Ải | Nhất Vĩ | Nhị Vĩ / Tam Vĩ | Tứ Vĩ / Ngũ Vĩ | `lv_limit` (Nhất/Nhị/Tam) | `lv_limit` (Tứ/Ngũ) | box rơi (min–max) |
|---|---|---|---|---|---|---|
| I | 55051 | 55061 / 55071 | 55081 / 55091 | 45 | 60 | 4–6 |
| II | 55052 | 55062 / 55072 | 55082 / 55092 | 60 | 70 | 5–7 |
| III | 55053 | 55063 / 55073 | 55083 / 55093 | 75 | 80 | 6–8 |
| IV | 55054 | 55064 / 55074 | 55084 / 55094 | 80 | 90 | 7–9 |
| V | 55055 | 55065 / 55075 | 55085 / 55095 | 95 | 95 | 7–10 |
| VI | 55056 | 55066 / 55076 | 55086 / 55096 | 110 | 100 | 7–12 |
| VII | 55057 | 55067 / 55077 | 55087 / 55097 | 125 | 105 | 7–13 |

`scene_id` (3 nền/trận): Nhất Vĩ `1009/1010/1011`, Nhị Vĩ / Tam Vĩ / Tứ Vĩ `1015/1016/1017`,
Ngũ Vĩ `1020/1021/1022`.

### 3. Boss của từng ải — `chapter_npc`
Mỗi ải Chinh Phục có **đúng 1 dòng** `chapter_npc`: 1 đợt, 1 lính, `isboss = 1` — tức **đánh 1 boss duy
nhất**, không có lính phụ. `hero_id` = 16101 (Nhất Vĩ), 16201 (Nhị Vĩ), 16301 (Tam Vĩ), 16401 (Tứ Vĩ),
16501 (Ngũ Vĩ). Sức mạnh leo theo ải (giống nhau cho cả 5 thú):

| Ải | `hero_level` | `hero_quality` |
|---|---|---|
| I | 35 | 6 |
| II | 60 | 7 |
| III | 85 | 8 |
| IV | 140 | 9 |
| V | 240 | 9 |
| VI | 350 | 9 |
| VII | 500 | 9 |

Client dựng boss bằng `MonsterUnitGenerater` từ `Config.chapter_npc[id][8][1]`
(`FightGoView.js:597-631`).

### 4. Loot — `chapter_box` (box = `chapterId − 15000`) → `box_drop`
| Box | Pool (`type` : số dòng) | Nội dung chính |
|---|---|---|
| 40051–40053 (ải I–III) | `7` : 5 / 5 / 4 | **mảnh nhẫn thuật** bậc thấp: 30701–30705 (ải I), 30901 + 307xx (ải II), 31001–31004 (ải III), mỗi dòng ×1, weight 25–100 |
| 40054 | `7`:3, `6`:4, `2`:1 | mảnh thuật + **hồn ninja** + 1 **trang bị** (40101) |
| 40055–40057 | `7`:8–10, `6`:4, `2`:1 | mảnh thuật bậc cao (313xx/314xx/316xx, có dòng ×3) + hồn ninja + trang bị |
| 40081–40083 (Tứ Vĩ, ải I–III) | `7` : 5 / 5 / 4 | chỉ mảnh nhẫn thuật 30701–30705 / 30901+307xx / 31001–31004 |
| 40084–40087 (Tứ Vĩ, ải IV–VII) | `2`:3, `6`:4, `7`:1–8 | 3 trang bị (40101/40201/40301) + hồn ninja + mảnh thuật |
| 40091–40093 (Ngũ Vĩ, ải I–III) | `2`:3, `7`:4–5 | 3 trang bị (40101/40201/40301) + mảnh thuật 30701–30705 / 309xx / 310xx, **không** có hồn |
| 40094–40097 (Ngũ Vĩ, ải IV–VII) | `2`:3, `6`:4, `7`:1–8 | 3 trang bị + hồn ninja + mảnh thuật |

Loại rơi theo `ConfigBoxDrop.js:7-19`: `6` = **hồn ninja** (vd 40097: "Hồn Kurenai", "Hồn Nohara Rin",
"Chojuro (Soul)"), `7` = mảnh nhẫn thuật, `2` = trang bị/nhẫn.
`LANSTR.PromptPopup_weishoureward` = "Thưởng: Nhẫn thuật và Hồn Ninja" — khớp.
**Không** có "hồn Vĩ thú" trong pool: không có dòng `type` nào là hồn vĩ thú, cũng **không** có
`item.add_weishou_exp` (Xương Thú) trong 35 box của Chinh Phục — Xương Thú chỉ rơi ở Thí Luyện
(`san_bat_thi_luyen.md` B3.3).

### 5. Sao và điểm
- Sao mỗi trận = `3 − số ninja tử trận`, tối thiểu 1 (`FightScene.js:575-576`), giống ải cốt truyện;
  sao ghi vào `ChapterInfo["8"]` và là điều kiện duy nhất để mở nút "Càn quét" (`FightGoView.js:585-590`).
- **Không có đơn vị điểm riêng** cho Chinh Phục: không bảng config nào (`chapter.coin = 0`,
  `box_drop` không có `type` 8/9/11), không shop điểm, không bảng xếp hạng (khác Tranh Bá).
- Không có thưởng "qua đảo"/"qua 7 ải"; thưởng duy nhất là rơi đồ của từng ải.

### 6. Lượt/ngày, thời gian hồi, mua thêm
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Lượt/ngày | `per_day_count` = **2** × (multi+1), tính **riêng từng đảo** (khoá `CHAPTER_DIFFICULT_5505`…`5509`) | `chapter`; `TrainChooseView.js:54-58`, `:95-99` |
| VIP cộng thêm lượt | **không** (điều kiện `difficult == 5` nên Chinh Phục không được +1) | `TrainChooseView.js:96` |
| Thời gian hồi | `cd_time` = **600 giây**; hiện "Thời gian chờ còn: mm:ss"; chưa hết thì "Chưa hết thời gian hồi, không thể vào" | `TrainChooseView.js:180-211`, `:220-223` |
| VIP ≥ 11 (`vip_lv`) | không hiện thời gian hồi | `TrainChooseView.js:181` |
| Huỷ hồi / mua thêm lượt | **không có** đường nào trong client; `LANSTR.ShopStone_cancelwaiting` (VIP10) chỉ là chữ ở `ShopStone.js:882`; không có `goods2` cho Chinh Phục | `goods2` (không có dòng nào) |
| Hết lượt | "Hôm nay đã dùng hết " | `TrainChooseView.js:109-111` |

### 7. Liên hệ với Vĩ thú (nuôi) — chỉ tham chiếu
- `BEAST_OPEN_LV = 1` mở **icon Vĩ thú** trong màn ninja (nuôi/nâng cấp); `BEAST_FIGHT_OPEN_LV = 45`
  mở **chế độ Chinh Phục** này (`beast.md` mục "Lối vào").
- Chinh Phục **không** mở khoá Vĩ thú và **không** cho exp Vĩ thú. Mở khoá dùng hồn **của chính ninja**
  (`BEAST_UNLOCK_NEED_SOUL` = 20/40/…/180 hồn, `PartnerMain.js:72`), gửi `UnlockBreast [heroId]`
  (`TailsUpgrade.js:440-475`) — chi tiết ở `beast.md`. Nuôi bằng Xương Thú (rơi ở Thí Luyện) hoặc
  kim cương (`BEAST_PER_STONE = 500` KC → `BEAST_PER_STONE_EXP = 5000` exp).
- Ghi chú lệch nhỏ so với TSa: `beast.md:16` viết "`UnlockBreast` client **không gửi** ở đâu", nhưng
  `TailsUpgrade.js:475` có `sendPackage(SVRCMD.UnlockBreast, [this._hero.id])` — TSa nên sửa lại.

Số liệu: `python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));r=[x for x in d['chapter'] if x['difficult']==8];print(len(r),min(x['id'] for x in r),max(x['id'] for x in r))"`
→ `35 55051 55097`; cùng script đọc `open_weekday`/`lv_limit`/`min/max_box_drop`/`cd_time` cho từng ải,
`chapter_npc` (1 dòng/ải, `isboss=1`) và `chapter_box`+`box_drop` (box = `chapterId − 15000`).

## Hiệu ứng phụ
- Thắng: `+10 team_exp`, **−10 thể lực**, rơi 4–13 món (mảnh nhẫn thuật / hồn ninja / trang bị).
  Không vàng (`coin = 0`), không `hero_exp`.
- Mảnh nhẫn thuật → mở/nâng nhẫn thuật cho ninja; hồn ninja → triệu hồi / tiến giai ninja; trang bị → nhẫn.
- Sao ghi vào `ChapterInfo["8"]` → mở càn quét ải đó (10 Thẻ Càn Quét 40010 hoặc 100 kim cương, VIP ≥ 5).
- (T229, người dùng 15/11: THUA không mất lượt và không bắt đầu hồi — chỉ trận THẮNG mới tính.)
- Sau mỗi trận THẮNG: `CHAPTER_DIFFICULT_550x` +1 và `SPECIAL_CHAPTER_TIME_550x` = bây giờ → bắt đầu 10 phút hồi
  của **riêng đảo đó**.
- Đẩy `SpInfo`, `updateBag`, `updateEquip`, điểm đỏ nhiệm vụ ngày (`MopupView.js:56-60`).

## Kỳ vọng cho tài khoản mới
- Cấp đội 1 < `BEAST_FIGHT_OPEN_LV = 45` → nút "Chinh Phục" còn ổ khoá "LV45"; bấm hiện "Đội đạt cấp 45 mở"
  (`MainScene.js:664-668`, `:2430-2434`). **Chưa mở được.**
- Kể cả khi đã mở chế độ: ải I của mọi đảo cần `lv_limit` **45** (Nhất/Nhị/Tam) hoặc **60**
  (Tứ/Ngũ) → tài khoản mới không vào được ải nào.
- Danh sách chỉ có **5** đảo; bấm vào đảo ngoài lịch sẽ ra popup nhắc ngày mở (không có nút bỏ qua).
- Lượt: **2 lượt/ngày/đảo**, hồi 10 phút giữa hai lần, không mua thêm được.
- Hôm nay **2026-10-31 (Thứ 7, 17:32 giờ VN)** → ngày = 6, giờ ≥ 05:00:
  **Tam Vĩ MỞ** (`3/6/7`) và **Ngũ Vĩ MỞ** (`2/4/6/7`); **Nhất Vĩ & Tứ Vĩ ĐÓNG** (`1/4/7`),
  **Nhị Vĩ ĐÓNG** (`2/5/7`).
- Không có điểm/shop riêng ⇒ không có gì để tiêu trước khi thắng ải đầu.

## Hiện trạng mock (đối chiếu)

| Hạng mục | Handler | Đúng/sai so với đặc tả | Bằng chứng |
|---|---|---|---|
| Chế độ Chinh Phục nói chung | dùng chung `BeforeSpecialFight`/`AfterFight`/`SweepSpecial` (không có handler riêng) | **Đúng dạng** cho phần trận; thiếu mọi kiểm tra điều kiện (xem các dòng dưới) | `z_seed_fight.js:136-140` |
| `HasSepcialChapterOpenInEvent [8]` | `g3.js:25` → `hasOpenInEvent: 0` | **Đúng** mặc định (mở theo lịch tuần) | `g3.js:25`, `BeastMain.js:27-38` |
| `GetChapterPerDayCountMulti [8]` | `g2.js:44` → `{multi: 0}` | **Đúng** mặc định | `g2.js:44` |
| `DailyInfo` (lượt + mốc hồi) | `zz_events.js:197` → `dailyCount()` `:111-123` | **Sai/thiếu**: không có `CHAPTER_DIFFICULT_5505…5509` / `SPECIAL_CHAPTER_TIME_5505…5509` ⇒ 2 lượt/ngày thành **vô hạn** và thời gian hồi 600s **không chạy** | `zz_events.js:111-123`, `TrainChooseView.js:54-59` |
| `BeforeSpecialFight` | `z_seed_fight.js:136` → `beforeChapter("special")` `:64-76` | **Đúng dạng** (`sign`/`seed`/`items`), có kiểm thể lực; **thiếu** kiểm `lv_limit` (45/60/…), `open_weekday` của đảo, `per_day_count`, thời gian hồi, `hasOpenInEvent` | `z_seed_fight.js:64-76` |
| **Rơi đồ** (mảnh thuật/hồn/trang bị) | `z_seed_fight.js:22-24` | **Sai box**: `dropsByBox[chapterId − 40000]` → 55051 ra `15051` (không tồn tại) thay vì `40051` ⇒ **mọi trận Chinh Phục rơi 0 món**, danh sách "có thể nhận" trong `FightGoView` vẫn hiện vì đọc config | `z_seed_fight.js:24`; `chapter_box` 55051 → 40051 |
| `AfterFight` | `z_seed_fight.js:137` → `afterChapter("chapter")` `:77-91` | **Đúng** phần `team_exp`/trừ `cost_sp`/ghi sao; **sai** phần rơi (dòng trên) | `z_seed_fight.js:50-63` |
| `SweepSpecial` | `z_seed_fight.js:140` = `sweep` `:93-111` | **Sai**: không kiểm 3 sao / vé 40010 / 100 kim cương / lượt / hồi; `allItems` là mảng rỗng (lỗi box) | `z_seed_fight.js:93-111` |
| `ChapterInfo` (sao từng đảo) | `z_seed_chapters.js:14-16` + `z_seed_fight.js:116-133` | **Thiếu lúc đầu**: `chapters["8"] = []` ⇒ chưa có sao ⇒ ẩn ô càn quét tới lần thắng 3★ đầu tiên | `z_seed_chapters.js:14-16`, `FightGoView.js:585-590` |
| Boss của ải (đội hình) | không có trong mock (trận do client tự dựng từ `chapter_npc`) | **Đúng** (client đọc config), server không kiểm gì | `FightGoView.js:597-631` |
| `zzz_beast.js` | `zzz_beast.js:22-68` | **Không liên quan chế độ này**: chỉ là nuôi Vĩ thú (`UpgradeBeastByStone`/`ByEquip`) — đừng nhầm là handler của Chinh Phục | `zzz_beast.js:1-8` |
| `GetGroupHires` / `SetHire` / `RemoveHire` | `g2.js:47` / `zzz_unmodeled.js:37-38` | **Thiếu**: tab lính trống; thuê/huỷ thuê báo "chưa có" | `g2.js:47`, `zzz_unmodeled.js:37-38` |
| Ghi chú giới hạn chấp nhận | `ERROR_REPLAYDATA` | Không dùng cho Chinh Phục (không có lệnh nào trả `ERROR_REPLAYDATA`) | — |

Chi tiết lỗi: `work/tools/playtest_log.md` #66, #67, #68.
