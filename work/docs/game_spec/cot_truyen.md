# Cốt truyện / ải (PvE chính) — TSb

Nguồn: `work/decoded/res_vn/res/ConfigData.json` (bảng `chapter`, `achievement`, `level`, `goods2`, `global_var`),
client `work/client/src/modules/map/*`, `baseModel/Map.js`, `modules/battle/FightScene.js`, `FightEndView.js`.

## Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở bản đồ ải | Nút "Cốt Truyện" (ảnh `icon_main` ở làng) → `MapMainLayer` | không giới hạn cấp | `MainScene.js:2357` (`goFightArea`), nút: `MainScene.js:793` |
| Tab ải Thường | tab đầu `MAPCONST.TAB_COMMON` = difficult 1 | mở sẵn | `MapConst.js:10`, `MapMain.js:209-210` |
| Tab ải Elite | tab 2 = difficult 2 | cấp đội ≥ `DIFF_2_OPEN_LV` = **5** | `MapMain.js:958`; `global_var.DIFF_2_OPEN_LV=5` |
| Tab ải Anh Hùng | tab 3 = difficult 3 | cấp đội ≥ `DIFF_3_OPEN_LV` = **10** | `MapMain.js:964`; `global_var.DIFF_3_OPEN_LV=10` |
| Tab ải Ác Mộng | tab 4 = difficult 16 (`DIFFICULT_FRIGHT`) | không có check cấp trong client (tab luôn bấm được) | `MapMain.js:207-216`, `Chapter.js:34` |
| Vào 1 ải | bấm ô ải trên bản đồ → `FightGoView` | ải trước phải qua (trừ ải đầu) | `Map.js:117-161` |
| Đánh | `FightGoView` → `EmbattlePanel` → `BeforeFight` → trận → `AfterFight` | đủ thể lực | `modules/map/EmbattlePanel.js:536-539` |
| Càn quét | nút "Càn quét" trong `FightGoView` | ải đã đạt **3 sao** | `FightGoView.js:695` |
| Mua thêm lượt | nút khi còn 0 lượt → `BuyFightCountView` | VIP ≥ `need_vip_lv` của giá tương ứng | `FightGoView.js:739-757`, `BuyFightCountView.js:58` |
| Rương sao | 3 rương trên thanh sao của trang bản đồ → `MapBoxRewardView` | đủ số sao (24/48/72) | `MapMain.js:944-953`, `MapBoxRewardView.js:87-102` |

Mỗi trang bản đồ = 8 ải (`MAPCONST.MAP_CHAPTER_NUM = 8`, `MapConst.js:7`).
Config có **16 trang** cho mỗi độ khó (achievement `target_quality` 1..16), trong khi
`MAPCONST.MAP_NUMBER = 12` (`MapConst.js:6`) — số trang lấy từ dữ liệu server (`Map.js` dựng theo mảng
`ChapterInfo`), nên 16 trang vẫn hiện được; 12 chỉ là số nền bản đồ.

## Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `ChapterInfo` | `[]` | `chapters[difficult] = [{chapter_id, star}]` | `baseModel/Map.js:65-115` (đọc `star`, `chapter_id`) |
| `ChapterCountInfo` | `[chapterId, difficult]` | `todayCount` (số lượt đã đánh hôm nay), `resetCount` (số lần đã mua thêm) | `FightGoView.js:261-262` |
| `GetChapterPerDayCountMulti` | `[difficult]` | `multi` → client tính lượt tối đa = `per_day_count * (multi+1)` | `FightGoView.js:283`, `692` |
| `BeforeFight` | `[chapterId, difficult, heroIds, ...]` | `sign` (mã trận), `items` (danh sách rơi dự kiến), `seed` | `EmbattlePanel.js:536`, `z_seed_fight.js:91-96` |
| `AfterFight` | `[sign, isWin, star]` | `exp` (team exp), `gold`, `items`, `isFirst3Star` | `FightScene.js:779-811` |
| `Sweep` | `[chapterId, difficult, count]` | `allItems` (mảng theo từng lượt), `gold`, `exp` | `MopupView.js:35-56`, `MopupView.js:79` |
| `SweepSpecial` | `[chapterId, difficult, count]` | như `Sweep` | `MopupView.js:35-42` |
| `SweepNinja` | `[]` | như `Sweep` | `MopupView.js:42-43` |
| `SpInfo` | `[]` | `sp`, `spTime` | `MopupView.js:57` (cập nhật thể lực sau càn quét) |
| `ResetChapter` | `[chapterId, difficult]` | state mới (client chỉ cần không lỗi) | `BuyFightCountView.js:42-58` |
| `ReceiveAchievement` | `[id]` | state mới | `MapBoxRewardView.js:89-102` (rương sao) |

## Quy tắc (config)

### 1. Giá / thưởng mỗi ải — bảng `chapter`
Cột dùng: `cost_sp` (thể lực), `team_exp`, `hero_exp`, `coin` (vàng), `per_day_count` (lượt/ngày),
`lv_limit` (cấp đội tối thiểu), `min_box_drop`/`max_box_drop` (số món rơi), `open_weekday`, `scene_id`.

| Ải | cost_sp | team_exp | hero_exp | coin | lượt/ngày | lv_limit | box rơi | Nguồn |
|---|---|---|---|---|---|---|---|---|
| 50001 (tutorial, "Loạn Yêu Hồ") | 0 | 0 | 0 | 0 | 99999 | 1 | 0 | `chapter` id 50001 |
| 50011 "Muốn Làm Hokage" (Thường 1-1) | 6 | 6 | 12 | 500 | 50 | 1 | 1–2 | `chapter` id 50011 |
| 50168 "Tân nguyệt" (ải cuối Thường) | 12 | 12 | 265 | 2650 | 50 | 90 | 1–2 | `chapter` id 50168 |
| 51011 (Elite 1-1) | 10 | 10 | 24 | 1100 | 10 | 1 | 2–3 | `chapter` id 51011 |
| 53011 (Ác Mộng 1-1) | 120 | — | — | — | 1 | 90 | — | `chapter` id 53011 |

Số ải theo độ khó (đếm bằng `jq`, xem "Bằng chứng"): Thường 129 (gồm 50001),
Elite 128, Anh Hùng 128, Ác Mộng 128.

Lệnh `jq` tương đương đã dùng (python vì file lớn):
`python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print(len([r for r in d['chapter'] if r['difficult']==1]))"`

### 2. Rơi đồ
Bảng `box_drop` theo `box_id = chapterId − 40000` (50011 → 10011). Cột `type` theo
`ConfigBoxDrop.js:6-20`: 1 item, 2 equip, 3 hero, 4 vàng, 5 kim cương, 6 hồn, 7 mảnh thuật,
8 điểm Tranh Bá, 9 điểm Đấu Trường, 10 thể lực, 11 tiền Lôi Đài, 12 vip exp, 13 ninja tool.
Ải 50011 có đúng 1 dòng `box_drop`: `type=2, item_id=20001, amount=1, weight=900`.

### 3. Sao mỗi trận
`star = 3 − (số ninja của mình tử trận)`, tối thiểu 1 (`FightScene.js:575-576`).
→ 3 sao khi không mất ai, 2 sao khi mất 1, 1 sao khi mất ≥2 (hoặc thua).

### 4. Lần đầu 3 sao
Vàng thắng ải được **×3** (chỉ ải có `chapter_id < 55000`, tức ải cốt truyện, không áp cho chế độ đặc biệt):
client hiện "×3" cạnh vàng khi `isFirst3Star` (`FightEndView.js:129-131`).

### 5. Rương sao (3 rương mỗi trang bản đồ)
Bảng `achievement` với `target_type = 8`; `target_quality` = số trang (1..16), `target_count` = mốc sao.

| id | trang | mốc sao | thưởng (`item1_type/id/count`, `item2_*`, `item3_*`) |
|---|---|---|---|
| 90001 | 1 | 24 | KC ×50 (`5/0/50`) + team exp 100 (`3/0/100`) + "Chiến Thuật" ×1 (`1/10030/1`) |
| 90002 | 1 | 48 | KC ×100 + team exp 200 + "Da Hiếm" ×1 (item 50050) |
| 90003 | 1 | 72 | KC ×200 + team exp 300 + "Xương Thú Lớn" ×1 (item 60030) |

`item1_type` đọc theo `TaskReward` (`RewardPopup.js:45-56`): 1 item, 2 equip, 3 team exp, 4 vàng,
5 kim cương, 6 hồn, 7 mảnh thuật, 8 thể lực, 9 điểm bang, 10 vip exp → **type 5 = kim cương**.
Tổng sao 1 trang = tổng sao của cả 4 độ khó của trang đó (`MapMain.js:794-824`), vì vậy mốc 24/48/72
vượt qua 24 sao tối đa của 8 ải Thường.

### 6. Thể lực
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Hồi 1 thể lực mỗi | `INTERVAL_SP` = **60 giây** | `global_var.INTERVAL_SP` |
| Mỗi lần hồi | `PER_SP_ADD` = **1** | `global_var.PER_SP_ADD` |
| Trần thể lực theo cấp đội | `level.init_sp` (cấp 1 → 60, cấp 10 → 78, cấp 60 → 178) | `ConfigData.level` |
| Trừ thể lực khi đánh ải | `chapter.cost_sp` | `chapter` |

### 7. Lượt/ngày và mua thêm lượt
- Lượt hiển thị = `per_day_count * (multi+1)` − `todayCount` (`FightGoView.js:692`, `:283`).
- Mua thêm: bảng `goods2` id **9201**, dòng `resetCount+1`, cột `price`/`price_type`/`need_vip_lv`
  (`FightGoView.js:739-745`).

### 8. Càn quét
- Điều kiện: ải đã 3 sao (`FightGoView.js:695`).
- Số lượt càn quét tối đa do client chặn = min(lượt còn lại, số vé `40010` đang có, 10)
  (`FightGoView.js:699-727`).
- Vé/giá càn quét theo `global_var`: `SWEEP_VIP_MULTI=10`, `SWEEP_SPECIAL_COST_ITEM_ID=40010`,
  `SWEEP_SPECIAL_COST_ITEM_NUM=10`, `SWEEP_SPECIAL_COST_STONE_NUM=100`,
  `SWEEP_NINJA_COST_ITEM_ID=40010`, `SWEEP_NINJA_COST_ITEM_NUM=5`, `SWEEP_NINJA_COST_STONE_NUM=50`.

## Hiệu ứng phụ
- Qua ải: +`team_exp` (có thể lên cấp đội → popup `TeamLevelUpView`, mở khoá theo `level`),
  +`hero_exp` cho từng ninja ra trận, +`coin` vàng, + đồ rơi, −`cost_sp`.
- Lần đầu 3 sao: vàng ×3 (`FightEndView.js:129`).
- Sao tăng → thanh sao trang + rương sao (`achievement` type 8) → nhận bằng `ReceiveAchievement`.
- Thành tựu "hoàn thành ải" (`achievement` type 1, vd id 10001: qua 50011 nhận type 5 × 20 kim cương).
- Càn quét: đẩy `SpInfo` + sự kiện cập nhật túi/điểm đỏ nhiệm vụ ngày (`MopupView.js:57-60`).

## Kỳ vọng cho tài khoản mới
- Vào làng → bấm "Cốt Truyện" mở được ngay (không giới hạn cấp). Tab Elite khoá (cần cấp 5), Anh Hùng khoá (cần 10).
- Ải mở: chỉ ải kế tiếp của chuỗi Thường; ải 50001 là trận tutorial trong `newbie guide`, không hiện trên bản đồ
  (Map.js chỉ nhận ải `50011..50168` là "Thường", `Map.js:117`).
- Ải 50011 "Muốn Làm Hokage": tốn 6 thể lực, thắng cho 500 vàng + 6 team exp + 12 hero exp + 1 món rơi.
- Thể lực tài khoản mới = 60 (cấp 1), hồi 1/phút.
- Chưa đủ 3 sao thì nút càn quét ẩn (`FightGoView.js:697-700`).

## Hiện trạng mock (đối chiếu)

| Hạng mục | Handler | Đúng/sai so với đặc tả |
|---|---|---|
| `ChapterInfo` | `z_seed_fight.js:125-137` (dựng từ config + tiến độ) | Đúng dạng; ải 50001 luôn 3 sao |
| `BeforeFight` | `z_seed_fight.js:82-90` | Đúng: kiểm thể lực, trả `sign`/`items`/`seed`; **thiếu** kiểm `lv_limit`, `open_weekday`, thứ tự mở ải, `per_day_count` |
| `AfterFight` | `z_seed_fight.js:92-110` | Đúng: cộng vàng/team exp/hero exp, trừ thể lực, ×3 vàng lần đầu 3 sao, ghi sao |
| `Sweep` | `z_seed_fight.js:112-124` | Có trừ thể lực + cộng vàng/exp/rơi; **thiếu** kiểm 3 sao, `per_day_count`, vé `40010`, VIP |
| `SweepSpecial` | trỏ chung `sweep` (`z_seed_fight.js:144`) | Sai: dùng id ải đặc biệt như ải thường, không trừ vé/kim cương |
| `SweepNinja` | **không có** trong `work/server` | Thiếu hẳn → nút càn quét chiến dịch không chạy |
| `ChapterCountInfo` | `g1.js:39` trả `{resetCount:0, todayCount:0}` | Sai: lượt/ngày luôn 0, không đếm |
| `GetChapterPerDayCountMulti` | `g2.js:44` trả `{multi:0}` | Đúng dạng, nhưng không theo VIP/sự kiện như game thật |
| `ResetChapter` | `zzz_unmodeled.js:41` → lỗi "chưa có" | Sai: không mua được thêm lượt |
| Rương sao (`ReceiveAchievement`) | `zzz_unmodeled.js:34` → lỗi "thành tựu" | Sai: không nhận được rương sao |
| `SpInfo` | `z_seed_shop.js:43` trả `sp` hiện tại + `spTime` | Đúng dạng; không mô phỏng hồi 1/phút |

Chi tiết lỗi: `work/tools/reports/TSb_bugs.md` mục Cốt truyện.
