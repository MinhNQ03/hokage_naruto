# Học Viện Ninja — TSb

Nguồn: `work/decoded/res_vn/res/ConfigData.json` (bảng `school` 49 dòng, `chapter`, `chapter_box`, `box_drop`,
`chapter_npc`, `level`, `global_var`, `equip`, `equip_level`, `goods2`),
client `work/client/src/modules/school/*` (`SchoolView`, `SchoolConst`, `TrainView`, `TrainItemRender`,
`SchoolRewardView`, `SchoolRuleView`, `InlayView`, `CompoundView`, `CompoundSelectTacticView`, `TacticSelectView`),
`MainScene.js` (`goSchool`), `modules/map/EmbattlePanel.js`, `modules/battle/FightScene.js`,
`baseConfig/ConfigSchool.js`, `baseModel/Chapter.js`;
server mock `work/server/handlers/zz_modes.js`, `zzz_hero_growth.js`.

Bí kíp (khảm / ghép / nâng cấp bí kíp) đã có đặc tả riêng ở [secret.md](secret.md) — file này **không lặp lại**,
chỉ nêu phần Học viện sinh ra bí kíp và trần cấp.

## Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở Học viện | biển "Học viện" ngoài sân chính (`resPlist.mainbg_school`) → `SchoolView` | `team_lv >= global_var.SCHOOL_OPEN_LV` = **52** | `MainScene.js:538` (nút), `MainScene.js:2340-2346` (`goSchool`, chặn cấp + báo `LANSTR.teamlevelto`+52+`jiopen`) |
| Ổ khoá trên biển tên | ảnh `resPlist.lock` + nhãn "LV52" | chỉ vẽ khi `team_lv < 52` | `MainScene.js:541-545` |
| Tab 1 "Huấn luyện" (`TAB_TRAIN = 0`) | tab trái | mở sẵn (sau khi `PlayerSchoolInfo` trả về) | `SchoolConst.js:9`, `SchoolView.js:109-113` |
| Tab 2 "Khảm Bí Kíp" (`TAB_INLAY = 1`) | tab giữa → `InlayView` | mở sẵn | `SchoolConst.js:10`, `SchoolView.js:114-118`, `SchoolView.js:95` |
| Tab 3 "Ghép Bí Kíp" (`TAB_COMPOUND = 2`) | tab phải → `CompoundView` | mở sẵn | `SchoolConst.js:11`, `SchoolView.js:119-124`, `SchoolView.js:97` |
| Bắt đầu 1 khoá học | nút "Huấn luyện" trên thẻ khoá | đủ vàng (`training_cost`) + đủ thể lực (`chapter.cost_sp`) | `TrainItemRender.js:48-51`, `152-194` |
| Đánh trận của khoá | tự mở `FightEmbattleView` khi khoá có `need_fight = 1` **và** `vip_lv < 3` | VIP ≥ `SCHOOL_NOT_FIGHT_VIP_LV` = **3** thì bỏ qua trận | `TrainItemRender.js:199-221`, `global_var.SCHOOL_NOT_FIGHT_VIP_LV=3` |
| "Tăng cấp ngay" (đi 100% nhánh tiến hoá) | nút "Tốn N" trên thẻ, chỉ hiện khi `quick_complete_stone > 0` | đủ kim cương `quick_complete_stone` + đủ thể lực | `TrainItemRender.js:54-67`, `109-115`, `224-296` |
| Xem quy tắc | nút "Quy tắc" góc phải → `SchoolRuleView` | mở sẵn (chữ `LANSTR.SchoolView_guizeshuomingneirong`) | `SchoolView.js:44-49`, `SchoolRuleView.js:24` (tiêu đề), `SchoolRuleView.js:26` (nội dung) |
| Nhận thưởng khoá | `SchoolRewardView` tự bật sau khi xong (không có nút mở riêng) | — | `TrainItemRender.js:208`, `290`, `FightScene.js:673` |

Không có **chấm đỏ** cho Học viện: `EventConst` chỉ có 5 loại `redMark*` (Ninja / Honor / Mission / Box / Activity),
không có loại nào cho Học viện (`utils/EventConst.js:127-131`), và không module school nào dispatch `redMark*`
(`grep -rn "redMark" work/client/src/modules/school` = 0 dòng).

## Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `PlayerSchoolInfo` | `[]` | `playerSchool.school_1..school_5` (id khoá = id bảng `school`, 0 = ô trống), `playerSchool.school_2..5_expire_time` (giây, unix) | gửi: `SchoolView.js:103`, `TrainView.js:48`; đọc: `TrainView.js:54-79`, `TrainItemRender.js:80-96` |
| `CompleteSchoolWithoutFight` | `[index]` — index ô 1..5 | `playerSchool` (như trên) + `items[]` = `{type,item_id,amount}` | gửi: `TrainItemRender.js:213`; đọc: `TrainItemRender.js:200-210`, `SchoolRewardView.js:54-90` |
| `SchoolSweep` | `[index]` | `playerSchool` + `items[]` (cùng dạng) | gửi: `TrainItemRender.js:295`; đọc: `TrainItemRender.js:282-292`, `SchoolRewardView.js:79-90` |
| `BeforeSchoolFight` | `[index, "heroId,heroId,...", hire_key]` | `sign` (mã trận), `seed`, `items` | gửi: `EmbattlePanel.js:516`; đọc: `EmbattlePanel.js:517-532` (`fightBeforeData`) |
| `AfterSchoolFight` | `[sign, isWin]` (`iswin` 1/0) | `playerSchool` + `items[]` → `SchoolRewardView` | gửi: `FightScene.js:680`; đọc: `FightScene.js:652-677` |
| `WearSecret` / `UnWearSecret` / `UpgradeSecret` | (khảm / gỡ / ghép bí kíp, tab 2-3) | xem [secret.md](secret.md) | `InlayView.js:115`, `InlayView.js:162`, `CompoundView.js:643` |

Record khoá học client dựng (`TrainView.js:54-58`): ô 1 luôn có object `{index:1, school_id: school_1,
school_expire_time: -1}` → **ô 1 không có đếm ngược**; ô 2..5 chỉ được thêm khi `school_N > 0`.
Tổng cộng tối đa **5 thẻ khoá** hiển thị cùng lúc (`TrainView.js:52-80`, `init_scroll` `TrainView.js:82-102`).

## Quy tắc (config)

### 1. Bảng `school` — 49 khoá, 5 nhóm, tối đa 5 ô hiển thị
Cột thật của bảng (in bằng python): `id, name, icon, training_cost, cost_type, chapter_id, quick_complete_stone,
adv_id, adv_weight, need_fight, disappear_time` — chú thích cột ở `baseConfig/ConfigSchool.js:4-16`.

49 dòng chia 5 nhóm theo 2 chữ số đầu của `id`:

| Nhóm | id | Số khoá | `training_cost` (vàng) | `quick_complete_stone` (kim cương) | `need_fight` | `disappear_time` (giây) | Ví dụ |
|---|---|---|---|---|---|---|---|
| 11xx | 1101 | 1 | 10.000 | 0 | 0 | 0 (không biến mất) | "Giáo trình cơ bản" |
| 12xx | 1201-1203 | 3 | 20.000 | 0 | 0 | 600 | "Nhẫn thuật cơ bản" |
| 13xx | 1301-1307 | 7 | 40.000 | 0 | 0 | 300 | "Luyện Thủy Độn" |
| 14xx | 1401-1418 | 18 | 100.000 | 100 | 1 (phải đánh) | 120 | "Phong Độn biến hóa" |
| 15xx | 1501-1520 | 20 | 200.000 | 200 | 1 (phải đánh) | 30 (1501-1516) / 60 (1517-1520) | "Luyện Băng Độn" |

`cost_type = 1` cho **cả 49 dòng** (`1 = vàng, 2 = kim cương`, `ConfigSchool.js:9`) → mọi khoá đều trả **vàng**.
`chapter_id` của 49 khoá là 81101..81520 (dải riêng của Học viện, `chapter.difficult = 9`).

### 2. Thời lượng khoá học
- Bảng `school` **không có cột thời lượng**. Cột `disappear_time` là "thời gian khoá biến mất, đơn vị giây,
  0 = không biến mất" (`ConfigSchool.js:15`), tức hạn của *lời mời khoá học*, không phải thời gian hoàn thành.
- Đồng hồ trên thẻ khoá chạy theo `school_N_expire_time` **do server trả** (`TrainItemRender.js:89-96`, đếm `gap_time`
  mỗi 0,5 giây, hết giờ thì gửi lại `PlayerSchoolInfo` — `TrainItemRender.js:137-150`). Ô 1 bị hard-code `-1`.
- Thời gian hoàn thành một khoá và giờ reset khoá: **không xác định được từ config/client** (không có cột, không có
  hằng số; `global_var` không có key `*RESET*` — 0 dòng khớp).

### 3. Tốn gì để học
| Khoản | Giá trị | Nguồn |
|---|---|---|
| Vàng | `school.training_cost` (10.000 → 200.000) | `school.training_cost`, `cost_type = 1`; client chặn khi `gamePlayer.gold < training_cost` (`TrainItemRender.js:158-165`) |
| Kim cương (chỉ nút "Tăng cấp ngay") | `school.quick_complete_stone` (0 / 100 / 200) | `TrainItemRender.js:250-256`, `98` |
| Thể lực | `chapter[chapter_id].cost_sp` = **0** cho cả 49 khoá | bảng `chapter`, id 81101..81520 |
| Vật phẩm | không tốn | `TrainItemRender.js:152-194` (chỉ kiểm vàng/kc/sp) |

### 4. Mở khoá theo cấp
- Cả tính năng: `team_lv ≥ 52` (`global_var.SCHOOL_OPEN_LV`, `MainScene.js:2341`).
- Từng khoá: bảng `school` **không có cột cấp đội**; `chapter.lv_limit` của cả 49 chapter 81xxx = **1**.
  ⇒ khoá mở theo **chuỗi `adv_id`**, không theo cấp.

### 5. Chuỗi tiến hoá khoá học (`adv_id` / `adv_weight`)
`adv_id` = các khoá có thể xuất hiện sau khi xong khoá hiện tại, `adv_weight` = trọng số tương ứng
(`ConfigSchool.js:12-13`). Chuỗi: `1101 → {1201,1202,1203} → 1301..1307 → 1401..1418 → 1501..1520 → "0"` (hết).

| Khoá | `adv_id` | `adv_weight` |
|---|---|---|
| 1101 | `1201;1202;1203` | `30;10;10` |
| 1201 | `1301;1302;1303;1304;1305` | `8;8;8;8;8` |
| 1301 | `1401;1402;1403;1404` | `8;8;8;8` |
| 1401 | `1501` | `20` |
| 1417 | `1517;1518` | `13;7` |
| 1501-1520 | `0` | (rỗng) — nhánh cuối |

Không có phụ thuộc cấp: 1 tài khoản Lv52 có thể nhận thẳng khoá 15xx nếu chuỗi đưa tới.

### 6. Phần thưởng mỗi khoá
Đường dẫn thưởng trong config: `chapter_box[chapter_id].box_id` = **95000 + id khoá** (kiểm 49/49 dòng), rồi bốc
1 dòng trong `box_drop[box_id]` theo `weight`. Mã `type` đọc theo `ConfigBoxDrop.js:25`:
1 = vật phẩm, 2 = nhẫn thuật/trang bị (gồm **mảnh bí kíp**), 3 = ninja, 4 = vàng, 5 = kim cương, 6 = hồn, 7 = mảnh nhẫn thuật.

| Nhóm khoá | box_id | Số dòng `box_drop` | Loại thưởng | Ví dụ dòng đầu |
|---|---|---|---|---|
| 11xx | 96101 | 1 | 1 (vật phẩm) | `type 1, item 50010 "Da Thô", amount 1, weight 60` |
| 12xx | 96201-96203 | 2 (96203 **rỗng**) | 1 | `96201: 50010 "Da Thô" ×1, w40` |
| 13xx | 96301-96307 | 21 (3 dòng/box) | 1 + 2 | `96301: 30201 "Mizuro" w25, 50020 "Da Cấp Thấp" w30, 30104 "Thủy Thế Thân (Mảnh)" w5` |
| 14xx | 96401-96418 | 88 (4-5 dòng/box) | 1 + 2 | `96401: 30301 "Toàn Phong Chưởng (Mảnh)" w15, 30201 "Mizuro" w10, 50030 "Da Trung Cấp" w15` |
| 15xx | 96501-96520 | 120 (6-7 dòng/box) | 1 + 2 | `96501: 30104 w15, 30201 w10, 30301 "Toàn Phong Chưởng (Mảnh)" w25, 50040 "Da Cao Cấp" w10` |

Ghi chú: khoá **1203 "Luyện Tinh Thần"** có box 96203 **không có dòng `box_drop` nào** ⇒ học khoá này không có thưởng
theo config. Số món rơi mỗi lần hoàn thành **không có trong config** (box chỉ là bảng trọng số).

### 7. Trận đấu của khoá `need_fight = 1`
- `chapter.difficult = 9` = `Chapter.DIFFICULT_SCHOOL` (`baseModel/Chapter.js:24`) → client rẽ nhánh gửi
  `BeforeSchoolFight` thay vì `BeforeFight` (`EmbattlePanel.js:513-527`).
- Quân địch theo `chapter_npc` (1 wave): 11xx/12xx = 1 NPC (hero 10020, lv 60, quality 1); 14xx = 5 NPC
  (lv 55, quality 7); 15xx = 5 NPC (lv 70, quality 8).
- Thua: chỉ bật `FightEndView` thua, không gửi `AfterSchoolFight` (`FightScene.js:633-651`) ⇒ khoá không đổi.

### 8. Chiến thuật / bí kíp trong Học viện (tham chiếu [secret.md](secret.md))
- Tab 2 = khảm bí kíp vào **6 ô** của ninja (`InlayView.js:38-46`); bí kíp là dòng `equip.type = 2`
  (`Tactic.tacticType = 2`, `Tactic.js:257`), gửi `WearSecret` / `UnWearSecret` (`InlayView.js:115`, `162`).
- Tab 3 = ghép bí kíp (`CompoundView`, `CompoundSelectTacticView`, `TacticSelectView`) — cơ chế EXP/liệu đã tả ở secret.md.
- **Cấp chiến thuật**: trần `quality === 6 ? 20 : 15` (`SchoolConst.js:14-18`), `SchoolConst.MAX_LEVEL = 20`
  (`SchoolConst.js:14`); EXP mỗi cấp theo bảng `equip_level` (đã tả ở secret.md mục Quy tắc).
- **Liên kết Học viện → bí kíp**: phần thưởng khoá 13xx-15xx là `box_drop.type = 2` với id thuộc `equip.type = 2`
  (mảnh/nhẫn thuật, vd `30104`, `30301`) ⇒ Học viện là nguồn bí kíp trong client (secret.md ghi "nguồn lấy bí kíp: chưa
  xác định" — nay xác định được đường config: `school.chapter_id → chapter_box → box_drop`).

### 9. Khảm ngọc
- **Không có bảng `gem`, `tactic`, `inlay`, `compound` trong ConfigData**: 1 dòng duy nhất khớp từ khoá
  `school|gem|tactic|compound|inlay` là `school` (lệnh python bên dưới).
- Ngọc dùng chung bảng `equip` với `type = 3` (`Tactic.gemType = 3`, `Tactic.js:258`) và mở ở
  `global_var.GEM_OPEN_LV = 80` (`PartnerMain.js:163`), khảm bằng `WearSecret` với pos `101..106`
  (`Tactic.gemPosStart = 100`, `Tactic.js:259`) ⇒ **ngọc không nằm trong Học viện** (tab 2 chỉ xử lý `equip.type = 2`).

### 10. Lượt/ngày, điểm học viện, giờ reset
| Hạng mục | Kết luận | Nguồn |
|---|---|---|
| Giới hạn lượt học/ngày | **không có** trong config lẫn client: bảng `school` không có cột lượt; `global_var` chỉ có **3** key bắt đầu bằng `SCHOOL` (`SCHOOL_OPEN_LV`, `SCHOOL_NOT_FIGHT_VIP_LV`, `SCHOOL_SWEEP_NEED_VIP`), không key nào là lượt/ngày (mọi `global_var.k` được nạp thành `ConfigGlobalVar[k]` — `mainCtrl/Config.js:763-774`) | `python3 ... [r['k'] for r in d['global_var'] if 'SCHOOL' in r['k']]` |
| Điểm học viện (currency) | **không có** loại tiền này: bảng `currency` của mock và `global_var` không có; thưởng khoá chỉ là item/equip | `work/server/state.js:228` (map `currency`), bảng `global_var` |
| Giờ reset khoá | **không xác định được từ config/client** — không có hằng số reset; chỉ có `school_N_expire_time` server trả | `MineralView`/`SchoolView` không đọc key reset nào; `global_var` 0 key `*RESET*` |
| Hoạt động đếm số lần Học viện | client có `ActiveView.TYPE_SCHOOL_COUNT = 21` (nhãn "số lần Học viện") nhưng **không có dòng `server_activity` nào** cho Học viện (0 kết quả khi lọc tên/mô tả) | `modules/active/ActiveView.js:1267`; bảng `server_activity` |

Số liệu: các lệnh đã dùng —
`python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print(list(d['school'][0].keys()));print(len(d['school']));print([k for k in d if 'school' in k or 'gem' in k or 'tactic' in k])"`
`python3 -c "...;print([(r['id'],r['training_cost'],r['cost_type'],r['quick_complete_stone'],r['chapter_id'],r['need_fight'],r['disappear_time'],r['adv_id'],r['adv_weight']) for r in d['school']])"`
`python3 -c "...;cb={r['chapter_id']:r['box_id'] for r in d['chapter_box']};print(all(cb.get(r['chapter_id'])==95000+r['id'] for r in d['school']))"`
`python3 -c "...;bd={};[bd.setdefault(r['box_id'],[]).append(r) for r in d['box_drop']];print(len(bd.get(96101,[])),len(bd.get(96203,[])),bd.get(96101))"`
`python3 -c "...;print([(r['id'],r['difficult'],r['cost_sp'],r['lv_limit'],r['per_day_count']) for r in d['chapter'] if r['id']==81101])"`
`python3 -c "...;lv={r['level']:r for r in d['level']};print(sum(lv[i]['upg_exp'] for i in range(1,52)))"`  → **45105** (tổng exp để tới Lv52)
`python3 -c "import json;d=json.load(open('work/decoded/res_vn/res/ConfigData.json'));print([r['k'] for r in d['global_var'] if 'SCHOOL' in r['k']])"`

## Hiệu ứng phụ
- Học xong 1 khoá: `EventConst.updateSchoolLesson` → gửi lại `PlayerSchoolInfo` rồi `dispatchEvent(updateTactics)`
  (`TrainView.js:31-49`) ⇒ bảng khảm bí kíp được vẽ lại; `SchoolRewardView` báo "Có giáo trình mới!" + tên khoá mới
  khi khoá mới có index lớn hơn (`SchoolRewardView.js:70-77`).
- Client kiểm vàng/kim cương trước khi gửi lệnh (`TrainItemRender.js:158-174`, `250-266`); server mock cũng kiểm lại và trừ thật (xem mục mock).
- VIP ≥ 3 ⇒ mọi khoá `need_fight = 1` không phải đánh, nhận thưởng ngay.
- **Lỗi hiển thị**: ổ khoá "LV52" chỉ được vẽ lúc dựng sân chính khi `team_lv < 52` (`MainScene.js:541-545`); nhánh gỡ
  ổ khoá sau khi đủ cấp bị **comment** (`MainScene.js:325-329`) ⇒ lên tới Lv52 ổ khoá vẫn nằm trên biển Học viện cho
  tới khi dựng lại `MainScene`. So sánh: Cứ Điểm có nhánh gỡ (`MainScene.js:399-405`), các khu khác cũng vậy.
- Không có thư / thành tựu / battle pass nào nhắc Học viện: `grep -rn "School" work/client/src/modules/{mail,honor,battlepass}` = 0.

## Kỳ vọng cho tài khoản mới
- Tài khoản mới: `team_lv = 1` (`work/server/state.js:86-88`) < `SCHOOL_OPEN_LV = 52` ⇒ **Học viện LOCKED**.
  Bấm vào biển: hiện prompt "Đội đạt cấp 52 mở", không mở màn (`MainScene.js:2341-2344`).
- Muốn mở phải lên Lv52: tổng exp đội cần = **45.105** (Σ `level[lv].upg_exp` cho lv 1..51; cấp 51→52 riêng = 3.600;
  `level.upg_exp` là exp của *cấp hiện tại* — `AboardView.js:80-81`), trong khi ải 1-1 cho 6 team exp/trận
  ([cot_truyen.md](cot_truyen.md) mục 1) ⇒ tài khoản mới coi như chưa chơi được Học viện.
- Tài khoản admin test: `team_lv = 50` (`work/server/state.js:83`) < 52 ⇒ **vẫn LOCKED** (giống secret.md ghi).
- Nếu mở được (giả lập Lv52): màn Huấn luyện có **tối đa 5 thẻ khoá** (`TrainView.js:52-80`), ô 1 luôn là một khoá
  (`school_1`, mặc định mock = 1101 "Giáo trình cơ bản"), ô 2..5 chỉ hiện khi server trả id > 0 ⇒ số thẻ thực tế phụ
  thuộc server. Khoá rẻ nhất 10.000 vàng + 0 thể lực; tài khoản mới có 1.000.000 vàng / 10.000 kim cương / VIP 8
  (`global_var.INIT_GOLD/INIT_STONE/INIT_VIP`, `state.js:87-88`) ⇒ học được 1101 ngay và không phải đánh trận (VIP 8 ≥ 3).
- "Tăng cấp ngay" **không hiện** trên khoá 11xx-13xx (`quick_complete_stone = 0`, `TrainItemRender.js:109-115`)
  ⇒ tài khoản mới chỉ thấy nút "Huấn luyện".

## Hiện trạng mock (đối chiếu)

| Hạng mục | Handler file:dòng | Đúng/sai/thiếu + lý do |
|---|---|---|
| `PlayerSchoolInfo` | `work/server/handlers/zz_modes.js:147` (state `zz_modes.js:46-52`) | **sai**: trả **5 ô luôn có sẵn** (1101/1201/1301/1401/1501) với `expire_time = NOW()+7200` cố định cho mọi tài khoản, mọi cấp; không đọc `school.disappear_time` (0/30/60/120/300/600) và không xét cấp đội. Đúng dạng field client đọc |
| `CompleteSchoolWithoutFight` | `zz_modes.js:148-152` + `chargeSchool` `zz_modes.js:68-77` | **đúng một phần**: có kiểm và trừ đúng `training_cost` khỏi `gold` (currency 1 → `gold`, `zz_modes.js:72`; `global.__currency` ở `index.js:28`). **thiếu** kiểm `need_fight`/VIP (`need_fight = 1` lẽ ra phải có trận nếu VIP < 3); **sai** phần thưởng: bốc từ box `chapter_id`/`chapter_id−40000` (`zz_modes.js:59`) là 81101/41101 — **không có dòng `box_drop` nào** ⇒ rơi về fallback box 10011 (ải 1-1, `zz_modes.js:22`) = 2× equip `20001 "Biến Thân"` **vào túi thật** (`state.js:200-214`, type 2 → `addEquip`), trong khi config là box 96101.. ("Da Thô" / mảnh bí kíp) |
| `SchoolSweep` | `zz_modes.js:153-157` | **sai**: trừ `quick_complete_stone` thì đúng, nhưng (a) khoá 11xx-13xx có `quick_complete_stone = 0` nên lệnh thành "miễn phí" nếu client gọi được (UI ẩn nút), (b) vẫn cộng 2 món rơi như một lượt học xong |
| Tiến hoá khoá (`completeSchool`) | `zz_modes.js:54-66` (dòng 60-64) | **sai**: chọn `adv_id` **đều** (`Math.random()*adv.length`) bỏ qua `adv_weight` (vd 1101 phải là 30/10/10); gán luôn cả ô 1 (`school_1` = khoá 12xx) dù ô 1 là khoá cơ bản; khi `adv_id = "0"` thì giữ nguyên khoá (đúng tinh thần "nhánh cuối") |
| Đồng hồ khoá học | `zz_modes.js:48-51`, `63` | **thiếu**: `expire_time` cố định +7200s mỗi lần hoàn thành, không trừ dần, không kiểm hết hạn, không xoá khoá quá hạn; khoá 15xx lẽ ra `disappear_time` 30-60s |
| `BeforeSchoolFight` | `zz_modes.js:158-161` | **đúng dạng** (`sign`, `items: []`, `seed`) + phiên qua `fight_session`; **thiếu** kiểm tiền/thể lực/`need_fight` |
| `AfterSchoolFight` | `zz_modes.js:162-167` | **đúng** chỗ tiêu phiên (thiếu `sign` → lỗi "Phiên chiến đấu không hợp lệ"); **sai** thưởng (cùng lỗi box) |
| Lượt học / ngày | **không có** trong `work/server` | **không áp dụng**: config cũng không có giới hạn lượt/ngày (mục Quy tắc 10) nên mock không cần mô phỏng |
| Khảm / ghép bí kíp (`WearSecret`, `UnWearSecret`, `UpgradeSecret`) | `zzz_hero_growth.js:158`, `:159`, `:157` → lỗi "Chưa có dữ liệu bí kíp trên máy chủ test" | **thiếu** — đã ghi ở [secret.md](secret.md) mục Hiện trạng mock; tab 2 và tab 3 của Học viện vì thế không dùng được |

Chi tiết lỗi: `work/tools/playtest_log.md` #53–#56.
