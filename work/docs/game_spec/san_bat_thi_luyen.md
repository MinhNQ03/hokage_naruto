# Săn Bắt (Rừng Săn Bắt) & Thí Luyện Ninja — TSb

Nguồn: `work/decoded/res_vn/res/ConfigData.json` (bảng `chapter` difficult **5** = Săn Bắt, difficult **4** =
Thí Luyện; `chapter_npc`, `chapter_box`, `box_drop`, `global_var`);
client `work/client/src/modules/train/*`, `modules/map/{FightGoView,EmbattlePanel,MopupView}.js`,
`baseModel/{Chapter,Map}.js`, `MainScene.js`; server `work/server/handlers/{z_seed_fight,zz_events,g1,g2,g3,zzz_shop,zzz_unmodeled}.js`.

Hai chế độ này **cùng một khung**: một nút vào → màn chọn khu (2–3 khu) → `TrainChooseView` (9 ải) →
`FightGoView` → `EmbattlePanel`/`TrialsEmbattleView` → `BeforeSpecialFight` → trận → `AfterFight`.
Khác nhau chỉ ở **cấu hình ải, lịch mở tuần, số lượt/ngày, loại rơi và bảng đội hình** (phần A vs B).
`BeastMain`/尾兽讨伐 (difficult 8) **không** thuộc file này — xem `chinh_phuc.md`.

Dùng chung cho cả hai phần (đọc 1 lần):
- `open_weekday` đọc theo **ngày trong tuần 1..7** = Thứ 2 … Chủ Nhật (`NumUnit.numToWeek`,
  `NumUnit.js:1571-1577`; `LANSTR.week_01` = "Thứ 2" … `week_07` = "Chủ Nhật").
- Ngày game **chuyển mốc lúc 05:00** giờ server, không phải 00:00: `TrainMain.js:117-126`,
  `TrialsMain.js:143-152`, `BeastItemRender.js:103-112`; `GetServerTimeByZone` + offset 25200s
  (`rpc_handlers.js:13`).
- Cờ sự kiện `HasSepcialChapterOpenInEvent [difficult]` = 1 → **mở cả tuần**, bỏ qua lịch
  (`TrainMain.js:46-52`, `:184-199`; `TrialsMain.js:50-60`, `:290-298`); mặc định 0 — chi tiết ở
  `hoat_dong.md` mục 4.
- Lượt/ngày = `chapter.per_day_count × (multi+1) − số đã đánh` (`multi` từ
  `GetChapterPerDayCountMulti`, `TrainChooseView.js:62-78`, `:95-99`).

---

# Phần A — Săn Bắt (狩猎森林 / "Săn Bắt") — difficult 5

## A1. Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở Săn Bắt | nút "Săn Bắt" trên làng (`LANSTR.menuwoods`) → `goTrain` → `TrainMainLayer` | cấp đội ≥ `SHOULIE_OPEN_LV` = **14** | `MainScene.js:2408-2417`; `global_var.SHOULIE_OPEN_LV=14`; nhãn `MainScene.js:337-342`, ổ khoá "LV14" `:653-657` |
| Khu **Làng Mưa** (雨之国) | nút **phải** (`TrainRes.training_icon_rain`, `train_bg_02`) → `TrainChooseView(55030, 55031)` | `chapter[55031].open_weekday` = `1/3/5/7` → **Thứ 2, Thứ 4, Thứ 6, Chủ Nhật** | `TrainMain.js:76`, `:202-219`; `:113` đọc `open_weekday` |
| Khu **Rừng Săn Bắt** (狩猎之森) | nút **trái** (`TrainRes.training_icon_forest`, `train_bg_01`) → `TrainChooseView(55040, 55041)` | `chapter[55041].open_weekday` = `2/4/6/7` → **Thứ 3, Thứ 5, Thứ 7, Chủ Nhật** | `TrainMain.js:73`, `:183-200`; `:112` |
| Khu đang đóng | nút bị xám (native) / đổi màu xám (web); bấm → `PromptPopup` "Mỗi tuần …, 05:00 mở" | ngoài lịch tuần | `TrainMain.js:87-157`, `:194`, `:213`; `PromptPopup.js:107-127` |
| Chọn ải | 9 ô "Độ khó I..IX" trong `TrainChooseView` | ải có `lv_limit` ≤ cấp đội (nếu thấp hơn thì ô ghi "Chưa mở") | `TrainChooseItem.js:56-62`; `TrainChooseView.js:114` (9 ô) |
| Vào trận | ô ải → `FightGoView` → "Khiêu chiến" → `EmbattlePanel` (difficult 5 = `DIFFICULT_TRAIN`) | còn lượt, hết thời gian hồi, đủ cấp, đủ thể lực | `TrainChooseView.js:213-235`; `FightGoView.js:786-789` |
| Càn quét | nút "Càn quét" trong `FightGoView` → `MopupView(id, difficult, 1, 1)` → `SweepSpecial` | ải đã **3 sao** + 10 "Thẻ Càn Quét" (40010) hoặc 100 kim cương (VIP ≥ 5) | `FightGoView.js:511-590`; `MopupView.js:36-45` |

## A2. Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `HasSepcialChapterOpenInEvent` | `[5]` (`chapter[55041].difficult`) | `hasOpenInEvent` (0/1) | `TrainMain.js:57`, đọc `:46-52` |
| `DailyInfo` | `[]` | `dailyCount["CHAPTER_DIFFICULT_5504"]` (số lượt đã đánh của khu Rừng Săn), `["CHAPTER_DIFFICULT_5503"]` (Làng Mưa), `["SPECIAL_CHAPTER_TIME_5504"]` / `_5503` (mốc thời gian lần đánh trước → tính hồi) | `TrainChooseView.js:43-58` |
| `GetChapterPerDayCountMulti` | `[5]` | `multi` → lượt tối đa = `per_day_count × (multi+1)` | `TrainChooseView.js:62`, `:76` |
| `ChapterCountInfo` | `[chapterId, 5]` | `todayCount`, `resetCount` (FightGoView vẫn gửi; với chế độ đặc biệt client **không** hiện) | `FightGoView.js:252-272` |
| `BeforeSpecialFight` | `[chapterId, 5, "heroIds,", hire_key]` | `sign`, `items` (danh sách rơi dự kiến), `seed` | `EmbattlePanel.js:531-549` |
| `AfterFight` | `[sign, isWin, star]` | `exp`, `gold`, `items`, `isFirst3Star` | `FightScene.js:761-811` (client **không** có `AfterSpecialFight` — xem A6) |
| `SweepSpecial` | `[chapterId, 5, 1]` | `allItems` (mảng theo lượt), `gold`, `exp` | `MopupView.js:36-56` |
| `SpInfo` | `[]` | `sp` (cập nhật sau càn quét) | `MopupView.js:57` |
| `GetGroupHires` | `[]` | `hires[]` (tab lính cho thuê của `EmbattlePanel`) | `EmbattlePanel.js:228-241` |

## A3. Quy tắc (config)

### A3.1 Chuỗi ải — `chapter` difficult 5 (18 dòng = 2 khu × 9 ải)

| Khu | Khoảng id | Tên (`chapter.name`) | `open_weekday` → thứ mở | Nguồn |
|---|---|---|---|---|
| Làng Mưa | 55031–55039 | "Làng Mưa" | `1/3/5/7` → Thứ 2, 4, 6, CN | `TrainConst.js:9` (`TRAIN_RAIN = 55030`) |
| Rừng Săn Bắt | 55041–55049 | "Rừng Săn Bắt" | `2/4/6/7` → Thứ 3, 5, 7, CN | `TrainConst.js:10` (`TRAIN_FOREST = 55040`) |

`scene_id` (nền trận, 3 nền cho 3 đợt): Làng Mưa 55031–55039 = `1029/1030/1031`;
Rừng Săn Bắt 55041–55049 = `1012/1013/1014`.

| Ải | id | cost_sp | team_exp | hero_exp | coin | lượt/ngày | lv_limit | box rơi (min–max) | box_drop |
|---|---|---|---|---|---|---|---|---|---|
| Làng Mưa I–IV | 55031–55034 | 6 | 6 | 0 | 0 | 2 | 14 / 30 / 50 / 70 | 8–15 | 40031–40034 |
| Làng Mưa V | 55035 | 6 | 6 | 0 | 0 | 2 | 80 | 10–17 | 40035 |
| Làng Mưa VI | 55036 | 6 | 6 | 0 | 0 | 2 | 85 | 12–19 | 40036 |
| Làng Mưa VII–IX | 55037–55039 | 6 | 6 | 0 | 0 | 2 | 95 / 105 / 115 | **20–23 / 20–30 / 20–40** | 40037–40039 |
| Rừng Săn I–IV | 55041–55044 | 6 | 6 | 0 | 0 | 2 | 14 / 30 / 50 / 70 | 8–15 | 40041–40044 |
| Rừng Săn V | 55045 | 6 | 6 | 0 | 0 | 2 | 80 | 10–17 | 40045 |
| Rừng Săn VI | 55046 | 6 | 6 | 0 | 0 | 2 | 85 | 12–19 | 40046 |
| Rừng Săn VII–IX | 55047–55049 | 6 | 6 | 0 | 0 | 2 | 95 / 105 / 115 | 12–22 | 40047–40049 |

Mọi ải Săn Bắt có `cd_time = 600` (10 phút), `hero_limit = 0`, `icon_id = 0`, `intro` = "Da động vật là
đạo cụ rất đáng tiền."

### A3.2 Đội hình địch — `chapter_npc`
Cả 18 ải có đúng **12 dòng** `chapter_npc`: 3 đợt/trận — đợt 1 = 3 lính, đợt 2 = 4 lính, đợt 3 = 5 lính,
trong đó **1 boss** (`isboss = 1`). Cấp địch leo theo ải: 55041 lv 15 quality 1 → 55049 lv 800/5000,
quality 11/15. Client dựng địch từ `Config.chapter_npc[id][difficult][wave]` (`FightGoView.js:597-631`).

### A3.3 Rơi đồ (bảng `chapter_box` box = 40031–40049 → `box_drop`)
| Box | Nội dung (`type`/item/weight) |
|---|---|
| 40031 | "Thiên Đường" (item 10010, **+100 exp ninja**) ×1, w1000 |
| 40032 | Thiên Đường w677 / "Động Lực" 10020 (**+500 exp**) w233 |
| 40033 | Động Lực w677 / "Chiến Thuật" 10030 (**+1000 exp**) w233 |
| 40034–40039 | Chiến Thuật ×1 (w1000 / w100 / w250) |
| 40041 | "Da Thô" 50010 w500 / "Da Cấp Thấp" 50020 w500 |
| 40042 | Da Thô 444 / Cấp Thấp 333 / "Da Trung Cấp" 50030 222 |
| 40043 | Da Thô 450 / Cấp Thấp 300 / Trung Cấp 200 / "Da Cao Cấp" 50040 50 |
| 40044 | Cấp Thấp 740 / Trung Cấp 200 / Cao Cấp 50 / "Da Hiếm" 50050 10 |
| 40045–40049 | Trung Cấp 300 / Cao Cấp 150–200 / Hiếm 100–150 / Cấp Thấp 350–450 / "**Da Thần**" 50060 w15–80 |

Da **không dùng để chế tạo** — mục đích là **bán lấy vàng** (`sell_price`): Da Thô 1.000,
Cấp Thấp 5.000, Trung Cấp 10.000, Cao Cấp 50.000, Hiếm 100.000, **Da Thần 500.000**
(`ConfigData.item`; `LANSTR.PromptPopup_shouleireward` = "Da thú (bán đổi lấy Vàng)").
Sách EXP dùng để lên cấp ninja (`item.add_exp` = 100 / 500 / 1000).

### A3.4 Lượt/ngày, thời gian hồi, mua thêm
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Lượt/ngày | `per_day_count` = **2** × (multi+1) | `chapter` 55031–55049; `TrainChooseView.js:95-99` |
| VIP ≥ 4 | **+1 lượt/ngày**, nhưng **code áp cho cả 2 khu** của difficult 5 (Làng Mưa và Rừng Săn Bắt) vì điều kiện chỉ là `difficult == 5`; chữ đặc quyền trong game lại chỉ ghi "Mỗi ngày có thể hoàn thành **Rừng Săn Bắt** thêm 1 lần" ⇒ **lệch code vs chữ** ở khu Làng Mưa | `TrainChooseView.js:96-97`; chữ đặc quyền `ShopStone.js:792` (nằm trong khối ghi "bao gồm VIP3" ở `:784`, tức lệch 1 bậc so với ngưỡng `vip_lv >= 4` của code) |
| Thời gian hồi giữa 2 lần đánh | `cd_time` = **600 giây**, đếm ngược hiện "Thời gian chờ còn: mm:ss"; hết mới vào được | `TrainChooseView.js:180-211`, `:220-223` |
| VIP ≥ 11 (index `vip_lv`) | **không** hiện thời gian hồi | `TrainChooseView.js:181` |
| Huỷ thời gian hồi bằng kim cương | **không có đường nào trong client** — `LANSTR.ShopStone_cancelwaiting` ("Hủy thời gian hồi của hoạt động Săn Bắt và Thí Luyện") chỉ là **chữ đặc quyền** ở `ShopStone.js:882` (khối ghi "bao gồm VIP10" tại `:875`); không có nút và không có `goods2` tương ứng | `ShopStone.js:866-883`; `goods2` (không có dòng nào bán huỷ hồi) |
| Mua thêm lượt | **không có**: chế độ đặc biệt không hiện ô "Số lần còn lại / Làm mới" và không có nút mua (`buyFightCount` chỉ dùng `goods2` **9201** cho ải cốt truyện) | `FightGoView.js:311-338` (chỉ `id < 54000`), `:740-757` |
| Khi hết lượt | "Hôm nay đã dùng hết " (bấm ô ải bị chặn) | `TrainChooseView.js:109-111`, `:214-218` |

Số liệu: `python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));r=[x for x in d['chapter'] if x['difficult']==5];print(len(r),min(x['id'] for x in r),max(x['id'] for x in r))"`
→ `18 55031 55049`; cùng script đọc `open_weekday`, `lv_limit`, `min/max_box_drop`, `cd_time`, và
`chapter_box`/`box_drop` (box = `chapterId − 15000`) + `chapter_npc` (12 dòng/ải).

## A4. Hiệu ứng phụ
- Thắng: `+6 team_exp`, **trừ 6 thể lực**, rơi 8–40 món theo bảng A3.3 (Da hoặc sách EXP).
  Không có vàng trực tiếp (`coin = 0`), không có `hero_exp`.
- Bán Da ở shop → vàng; dùng sách EXP → cấp ninja.
- Sao: `star = 3 − số ninja tử trận` (≥ 1) như ải thường (`FightScene.js:575-576`); sao ghi vào `ChapterInfo`
  difficult 5 để mở ô càn quét.
- Càn quét: mỗi lượt trừ 1 lượt càn quét (10 Thẻ Càn Quét 40010 hoặc 100 kim cương) **và** 6 thể lực +
  1 lượt/ngày (`global_var.SWEEP_SPECIAL_COST_*`); đẩy `SpInfo`, `updateBag`, điểm đỏ nhiệm vụ ngày
  (`MopupView.js:56-60`).
- Lượt đánh hết → `DailyInfo` tăng `CHAPTER_DIFFICULT_5504`, đặt `SPECIAL_CHAPTER_TIME_5504` = thời điểm
  đánh → bắt đầu 10 phút hồi.

## A5. Kỳ vọng cho tài khoản mới
- Cấp đội 1 < 14 → nút "Săn Bắt" còn ổ khoá "LV14"; bấm vào hiện "Đội đạt cấp 14 mở"
  (`MainScene.js:653-657`, `:2408-2413`). **Chưa mở được.**
- Ở mốc cấp 14 vừa đủ: chỉ mở được ải I của khu đang đúng lịch; các ải II..IX ghi "Chưa mở" cho tới khi
  đội đạt 30/50/70/80/85/95/105/115.
- Lượt: **2 lượt/ngày/khu**; tài khoản mock có `vip_lv = INIT_VIP = 8` ≥ 4 nên client cộng +1 thành
  **3 lượt/ngày cho cả 2 khu** (`TrainChooseView.js:96`, `state.js:87`) — tài khoản thật VIP 0 thì 2.
- Hôm nay **2026-10-31 (Thứ 7, 17:32 giờ VN)** → ngày = 6, giờ ≥ 05:00:
  **Rừng Săn Bắt MỞ** (`2/4/6/7`), **Làng Mưa ĐÓNG** (`1/3/5/7`). Muốn vào Làng Mưa phải đợi Thứ 2/4/6/CN
  hoặc khi `hasOpenInEvent = 1`.
- Thể lực cấp 1 = 60 → đánh được 10 trận (6 thể lực/trận) nếu lượt cho phép.

## A6. Hiện trạng mock (đối chiếu)

| Hạng mục | Handler | Đúng/sai so với đặc tả | Bằng chứng |
|---|---|---|---|
| `HasSepcialChapterOpenInEvent` | `g3.js:25` → `{hasOpenInEvent: 0}` | **Đúng** mặc định (mở theo lịch tuần) | `g3.js:25`, `TrainMain.js:46-52` |
| `GetChapterPerDayCountMulti` | `g2.js:44` → `{multi: 0}` | **Đúng** mặc định | `g2.js:44` |
| `DailyInfo` (lượt + mốc hồi) | `zz_events.js:197` → `dailyCount()` `:111-123` | **Sai/thiếu**: không có khoá `CHAPTER_DIFFICULT_5503/5504` và `SPECIAL_CHAPTER_TIME_5503/5504` ⇒ client luôn tính "0 lượt đã dùng" (đánh **vô hạn**) và `_time = now` ⇒ thời gian hồi 600s **không bao giờ chạy** | `zz_events.js:111-123` vs `TrainChooseView.js:54-59`, `:183-186` |
| `BeforeSpecialFight` | `z_seed_fight.js:136` → `beforeChapter("special")` `:64-76` | **Đúng dạng** (`sign`+`seed`+`items`) và có kiểm thể lực; **thiếu** kiểm `lv_limit`, `open_weekday`/`hasOpenInEvent`, `per_day_count`, thời gian hồi ⇒ vào trận bằng mọi cách nếu client bị lách | `z_seed_fight.js:64-76` |
| **Rơi đồ** (`items` của Before/After + `allItems` của Sweep) | `z_seed_fight.js:22-24` (`dropsByBox[chapterId - 40000]`) | **Sai công thức box**: ải đặc biệt dùng box `chapterId − 15000` (55041 → `40041`). Với `−40000` ra `15041` **không tồn tại** ⇒ **mọi trận Săn Bắt rơi 0 món** (danh sách thưởng trong `FightGoView` vẫn hiện vì đọc từ config) | `z_seed_fight.js:24`; `chapter_box` 55041 → box 40041; `box_drop` không có 15041 |
| `AfterFight` | `z_seed_fight.js:137` → `afterChapter("chapter")` `:77-91` | **Đúng** phần cộng `team_exp`, trừ `cost_sp`, ghi sao (nhờ `FAMILY` cho phép phiên `special`); **sai** phần rơi (xem dòng trên) | `z_seed_fight.js:50-63`, `fight_session.js:16` |
| `SweepSpecial` | `z_seed_fight.js:140` trỏ chung `sweep` `:93-111` | **Sai**: không kiểm 3 sao, 10 Thẻ Càn Quét/100 kim cương, lượt/ngày, thời gian hồi; chỉ trừ thể lực ×count — và `allItems` toàn mảng rỗng (lỗi box ở trên) | `z_seed_fight.js:93-111` |
| `ChapterCountInfo` | `g1.js:44` → `{resetCount: 0, todayCount: 0}` | **Đúng dạng**; chế độ đặc biệt không hiện số này nên không lộ lỗi | `g1.js:44`, `FightGoView.js:311` |
| `ChapterInfo` (sao ải đặc biệt) | `z_seed_chapters.js:14-16` + `z_seed_fight.js:116-133` | **Thiếu lúc đầu**: `chapters["5"] = []` ⇒ `gameMap.findChapter(55041) = {}` ⇒ `star` undefined ⇒ ô "Càn quét" bị ẩn (`FightGoView.js:585-590`). Chỉ sau khi thắng mới có dòng `{chapter_id, star}` | `z_seed_fight.js:116-133`, `Map.js:112-113`, `:189-196` |
| Lịch mở tuần / cấp đội | không có ở server | **Thiếu**: mock không từ chối vào khu sai lịch hay ải dưới `lv_limit` (chỉ client chặn) | `z_seed_fight.js:64-76` |

---

# Phần B — Thí Luyện Ninja (忍者试炼 / "Thí Luyện") — difficult 4

## B1. Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở Thí Luyện | nút "Thí Luyện" trên làng (`LANSTR.menupractis`) → `goTrials` → `TrialsMainLayer` | cấp đội ≥ `RENZHE_SHILIAN_OPEN_LV` = **25** | `MainScene.js:2419-2428`; `global_var.RENZHE_SHILIAN_OPEN_LV=25`; nhãn `MainScene.js:358-362`, ổ khoá "LV25" `:643-647` |
| Khu **Thác Chân Thật** (真实瀑布) | nút → `TrainChooseView(55000, 55001)` | `open_weekday` `1/4/7` → **Thứ 2, Thứ 5, Chủ Nhật** | `TrialsMain.js:85`, `:286-300`; `TrainConst.js:6` |
| Khu **Điện Cóc Thần** (蛤蟆神殿) | nút → `TrainChooseView(55010, 55011)` | `open_weekday` `2/5/7` → **Thứ 3, Thứ 6, Chủ Nhật** | `TrialsMain.js:88`, `:306-320`; `TrainConst.js:7` |
| Khu **Con Đường Nữ Ninja** (女忍者之道) | nút → `TrainChooseView(55020, 55021)` | `open_weekday` `3/6/7` → **Thứ 4, Thứ 7, Chủ Nhật** | `TrialsMain.js:91`, `:326-340`; `TrainConst.js:8` |
| Khu đang đóng | nút xám + `PromptPopup` "Mỗi tuần …, 05:00 mở" | ngoài lịch tuần (trừ khi `hasOpenInEvent=1`) | `TrialsMain.js:141-232`, `:295`, `:315`, `:335`; `PromptPopup.js:107-127` |
| Vào trận | ô ải → `FightGoView` → `TrialsEmbattleView` (difficult 4 = `DIFFICULT_TRIAL`) | còn lượt, hết hồi, đủ cấp, đủ thể lực | `FightGoView.js:792-796`; `TrainChooseView.js:213-235` |
| Ràng buộc đội hình | "Con Đường Nữ Ninja" (55021–55029) **chỉ chọn ninja nữ** | ải trong 55020 < id < 55030 | `TrialsEmbattleView.js:139-160`; `LANSTR.TrialsEmbattleView_woman` |

## B2. Lệnh client gửi và field client đọc
Giống phần A (`HasSepcialChapterOpenInEvent [4]`, `DailyInfo` với khoá `CHAPTER_DIFFICULT_5500/5501/5502`
+ `SPECIAL_CHAPTER_TIME_5500/5501/5502`, `GetChapterPerDayCountMulti [4]`, `BeforeSpecialFight`,
`AfterFight`, `SweepSpecial`, `SpInfo`, `GetGroupHires`) — tham chiếu `TrialsMain.js:63`, `:221-234` và
`TrainChooseView.js:54-78`.

## B3. Quy tắc (config)

### B3.1 Chuỗi ải — `chapter` difficult 4 (27 dòng = 3 khu × 9 ải)

| Khu | Khoảng id | Tên (`chapter.name`) | `open_weekday` | Nguồn |
|---|---|---|---|---|
| Thác Chân Thật | 55001–55009 | "Thác Chân Thật" | `1/4/7` → T2, T5, CN | `TrainConst.js:6` |
| Điện Cóc Thần | 55011–55019 | "Điện Cóc Thần" | `2/5/7` → T3, T6, CN | `TrainConst.js:7` |
| Con Đường Nữ Ninja | 55021–55029 | "Con Đường Nữ Ninja" | `3/6/7` → T4, T7, CN | `TrainConst.js:8` |

| Ải | id | cost_sp | team_exp | hero_exp | coin | lượt/ngày | lv_limit | box (min–max) | box_drop |
|---|---|---|---|---|---|---|---|---|---|
| I | 55001 / 55011 / 55021 | 6 | 6 | 0 | 0 | **5** | 25 | 4–8 | 40001 / 40011 / 40021 |
| II | 55002 / 55012 / 55022 | 6 | 6 | 0 | 0 | 5 | 30 | 4–8 | 40002 / 40012 / 40022 |
| III | 55003 / 55013 / 55023 | 6 | 6 | 0 | 0 | 5 | 60 | 4–8 | 40003 / 40013 / 40023 |
| IV | 55004 / 55014 / 55024 | 6 | 6 | 0 | 0 | 5 | 75 | 4–8 | 40004 / … |
| V | 55005 / 55015 / 55025 | 6 | 6 | 0 | 0 | 5 | 80 | 4–8 | 40005 / … |
| VI | 55006 / 55016 / 55026 | 6 | 6 | 0 | 0 | 5 | 85 | 4–8 | 40006 / … |
| VII | 55007 / 55017 / 55027 | 6 | 6 | 0 | 0 | 5 | 95 | 4–8 | 40007 / … |
| VIII | 55008 / 55018 / 55028 | 6 | 6 | 0 | 0 | 5 | 105 | 4–8 | 40008 / … |
| IX | 55009 / 55019 / 55029 | 6 | 6 | 0 | 0 | 5 | 115 | 4–8 | 40009 / 40019 / 40029 |

Mọi ải Thí Luyện: `cd_time = 600`, `hero_limit = 0`, `icon_id = 0`; `scene_id` (3 nền/trận):
Thác Chân Thật `1003/1004/1005`, Điện Cóc Thần `1023/1024/1025`, Con Đường Nữ Ninja `1009/1010/1011`.

### B3.2 Đội hình địch — `chapter_npc`
Mỗi ải có **12 dòng** = 3 đợt (3 / 4 / 5 lính, 1 boss). Nhắc chiến thuật hiện trong màn bố trí:
- Thác Chân Thật ("Chúng đều miễn dịch sát thương vật lý"): "Nên sử dụng Ninja tấn công bằng chakra".
- Điện Cóc Thần: "Nên sử dụng Ninja tấn công Vật lý".
- Con Đường Nữ Ninja: "Bắt buộc sử dụng nữ Ninja".
Nguồn: `chapter.intro`; `LANSTR.PromptPopup_pubujianyi` / `_hamajianyi` / `_womanjianyi`,
`TrialsEmbattleView.js:175-181`.

### B3.3 Rơi đồ (`chapter_box` box 40001–40029 → `box_drop`)
| Box (ải) | Pool | Nội dung |
|---|---|---|
| 40001 (I) | 4 `type 7` + 1 `type 1` | mảnh thuật 30101 / 30102 / 30303 / 30304 (w200) + **Xương Thú Nhỏ** 60010 (w200) |
| 40002 (II) | 2 + 2 | mảnh thuật 30501 / 30502 (w300) + Xương Nhỏ w300 + **Xương Thú Vừa** 60020 w100 |
| 40003 (III) | 4 + 2 | mảnh thuật 30601 / 30602 / 30701 / 30702 + Xương Vừa w150 + **Xương Thú Lớn** 60030 w50 |
| 40004–40009 (IV–IX) | 4→11 + 1 | Xương Thú Lớn ×1 + 4…11 mảnh nhẫn thuật (313xx / 314xx / 316xx) |
| 40011 (I) | 4 + 1 | mảnh thuật 30103 / 30301 / 30302 / 30105 (w250) + Xương Thú Nhỏ w250 |
| 40012 (II) | 3 + 2 | mảnh thuật 305xx (w200) + Xương Nhỏ w200 + Xương Vừa (≈w100) |
| 40013 (III) | 4 + 2 | mảnh thuật 306xx (w200) + Xương Vừa w150 + Xương Lớn w50 |
| 40014–40019 (IV–IX) | 4→11 + 1 | như 40004–40009; 40019 có 12 dòng (11 mảnh + Xương Lớn w200) |
| 40021 (I) | 2 + 1 | mảnh thuật 30104 / 30305 (w500) + Xương Thú Nhỏ w500 |
| 40022 (II) | 1 + 2 | mảnh thuật 30504 w500 + Xương Nhỏ w300 + Xương Vừa w200 |
| 40023 (III) | 2 + 2 | mảnh thuật + Xương Vừa / Xương Lớn |
| 40024–40029 (IV–IX) | 1→11 + 1 | Xương Lớn ×1 + 1…11 mảnh thuật; 40029 có 12 dòng |

Xương Thú là vật phẩm **nuôi Vĩ thú**: `item.add_weishou_exp` = 10 (Nhỏ) / 50 (Vừa) / 100 (Lớn) —
`ConfigData.item` 60010/60020/60030; `LANSTR.PromptPopup_pubureward` = "Thuật và Xương nuôi Vĩ thú".
Mảnh nhẫn thuật (`type = 7`) dùng để mở/nâng nhẫn thuật.

### B3.4 Lượt/ngày, thời gian hồi, mua thêm
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Lượt/ngày | `per_day_count` = **5** × (multi+1) | `chapter` 55001–55029; `TrainChooseView.js:95-99` |
| VIP cộng thêm lượt | **không** — điều kiện `difficult == 5` nên Thí Luyện không được +1 | `TrainChooseView.js:96` |
| Thời gian hồi | `cd_time` = **600 giây**, đếm ngược, hết mới vào | `TrainChooseView.js:180-211` |
| VIP ≥ 11 | không hiện thời gian hồi | `TrainChooseView.js:181` |
| Huỷ hồi / mua thêm lượt | **không có** (chỉ có chữ đặc quyền `ShopStone_cancelwaiting`, khối "bao gồm VIP10" tại `ShopStone.js:875`, dòng chữ `:882`) | `ShopStone.js:866-883` |
| Hết lượt | "Hôm nay đã dùng hết " | `TrainChooseView.js:109-111` |

Số liệu: `python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));r=[x for x in d['chapter'] if x['difficult']==4];print(len(r),min(x['id'] for x in r),max(x['id'] for x in r))"`
→ `27 55001 55029`; cùng script đọc `open_weekday`/`lv_limit`/`min/max_box_drop`/`cd_time`, `chapter_box`
(box = `chapterId − 15000`) và `chapter_npc` (12 dòng/ải, 1 boss).

## B4. Hiệu ứng phụ
- Thắng: `+6 team_exp`, **−6 thể lực**, rơi 4–8 món (Xương Thú + mảnh nhẫn thuật); không vàng, không `hero_exp`.
- Xương Thú → nuôi Vĩ thú (`beast.md` mục "Quy tắc": `add_weishou_exp`, `BEAST_EQUIP_PER_GOLD`).
- Sao ghi vào `ChapterInfo["4"]` → mở ô càn quét (10 Thẻ Càn Quét hoặc 100 kim cương, `FightGoView.js:545-568`).
- Đánh xong 1 trận: `CHAPTER_DIFFICULT_550x` +1 và `SPECIAL_CHAPTER_TIME_550x` = bây giờ (bắt đầu 10 phút hồi).
- "Con Đường Nữ Ninja" chỉ nhận ninja nữ ⇒ đội hình nữ (`gameArmy.woman_str`) được dùng lại cho lần sau
  (`TrialsEmbattleView.js:27-33`, `:316-331`).

## B5. Kỳ vọng cho tài khoản mới
- Cấp đội 1 < 25 → nút "Thí Luyện" còn ổ khoá "LV25"; bấm hiện "Đội đạt cấp 25 mở"
  (`MainScene.js:643-647`, `:2419-2423`). **Chưa mở được.**
- Đủ 25: ải I của khu đúng lịch mở; ải II..IX cần 30/60/75/80/85/95/105/115.
- Lượt: **5 lượt/ngày/khu** (không có VIP bonus).
- Hôm nay **2026-10-31 (Thứ 7, 17:32 giờ VN)** → ngày = 6:
  **Con Đường Nữ Ninja MỞ** (`3/6/7`); **Thác Chân Thật ĐÓNG** (`1/4/7`), **Điện Cóc Thần ĐÓNG** (`2/5/7`).
- Đội hình: ninja khởi đầu của tài khoản mới là Rock Lee (10070) — **không** nằm trong danh sách nữ
  `womanHero` (`Hero.js:11`) ⇒ vào Con Đường Nữ Ninja sẽ thấy danh sách chọn **rỗng** cho tới khi có ninja nữ.

## B6. Hiện trạng mock (đối chiếu)

| Hạng mục | Handler | Đúng/sai so với đặc tả | Bằng chứng |
|---|---|---|---|
| `HasSepcialChapterOpenInEvent` | `g3.js:25` → 0 | **Đúng** mặc định | `g3.js:25`, `TrialsMain.js:44-52` |
| `GetChapterPerDayCountMulti` | `g2.js:44` → `{multi: 0}` | **Đúng** mặc định | `g2.js:44` |
| `DailyInfo` | `zz_events.js:197` → `dailyCount()` `:111-123` | **Sai/thiếu**: thiếu `CHAPTER_DIFFICULT_5500/5501/5502` và `SPECIAL_CHAPTER_TIME_5500/5501/5502` ⇒ 5 lượt/ngày thành **vô hạn**, thời gian hồi 600s **không chạy** | `zz_events.js:111-123`, `TrainChooseView.js:54-59` |
| `BeforeSpecialFight` | `z_seed_fight.js:136` | **Đúng dạng**; **thiếu** kiểm lịch mở, `lv_limit`, lượt, thời gian hồi; **không** kiểm ràng buộc "chỉ ninja nữ" của 55021–55029 | `z_seed_fight.js:64-76` |
| Rơi đồ (Xương Thú + mảnh thuật) | `z_seed_fight.js:22-24` | **Sai box**: `chapterId − 40000` (55001 → 15001 không tồn tại) thay vì `− 15000` (→ 40001) ⇒ **0 món** cho mọi trận Thí Luyện | `z_seed_fight.js:24`; `chapter_box` 55001 → 40001 |
| `AfterFight` | `z_seed_fight.js:137` | **Đúng** phần exp/thể lực/sao; sai phần rơi (dòng trên) | `z_seed_fight.js:50-63` |
| `SweepSpecial` | `z_seed_fight.js:140` (alias `sweep` `:93-111`) | **Sai**: không kiểm 3 sao / vé 40010 / 100 kim cương / lượt / hồi; `allItems` rỗng vì lỗi box | `z_seed_fight.js:93-111` |
| Ràng buộc ninja nữ | không có | **Thiếu** (client lọc, server không kiểm → có thể lách bằng request tự viết) | `TrialsEmbattleView.js:139-160` |
| `ChapterInfo` sao ải đặc biệt | `z_seed_chapters.js:14-16` | **Thiếu lúc đầu** (`chapters["4"] = []`) ⇒ ẩn nút càn quét tới lần thắng đầu | `z_seed_chapters.js:14-16`, `FightGoView.js:585-590` |
| `GetGroupHires` / `SetHire` / `RemoveHire` | `g2.js:47` / `zzz_unmodeled.js:37-38` | **Thiếu**: tab lính trống; thuê/huỷ thuê báo "chưa có" | `g2.js:47`, `zzz_unmodeled.js:37-38` |
| Ghi chú giới hạn chấp nhận | `ERROR_REPLAYDATA` | Không dùng cho 2 chế độ này (không có lệnh nào trả `ERROR_REPLAYDATA`) | — |

Chi tiết lỗi: `work/tools/playtest_log.md` #63–#65, #67, #68.
