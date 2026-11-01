# Hoạt động (sự kiện) — TSb

Nguồn: `ConfigData.json` bảng `server_activity`, `global_var.ACTIVITI_TITLE`, `goods`, `box_drop`; `decoded/res_vn/res/language/vn.json`;
client `modules/active/*`, `baseModel/Activity.js`, `mainCtrl/Config.js`, `MainScene.js`. Bản iOS gốc (`ipa/.../src/modules/active`, `baseModel/Activity.js`) giống hệt bản client.

## Kết luận quan trọng (đọc trước)
1. **Danh sách sự kiện thật KHÔNG nằm trong config client.** Server game gốc trả `GetAllEvents` từ DB của nó; không có bảng nào trong
   `ConfigData.json` (không có bảng `activity`/`event`) và không có file nào trong client/iOS app chứa dữ liệu đó. Vì vậy câu hỏi
   "mọi sự kiện định nghĩa trong config" chỉ trả lời được cho phần config: **1 hoạt động cấu hình + 54 loại (kind) + 24 kiểu (types)**.
2. Mock hiện tại tự bịa **5 sự kiện** (id 9001, 9002, 9011, 9021, 9101) với `kind` = 1..4. Các kind này **không có** trong `ACTIVITI_TITLE`
   (kind hợp lệ là 54 giá trị khác), nên client xếp **tất cả** vào thẻ "Hoạt Động Khác" (99); 4 thẻ chính (Ưu Đãi Nạp / Phúc Lợi Ngày / Đổi Thưởng / Thử Thách)
   **luôn trống và bị ẩn** — đây rất có thể là nguyên nhân người chơi thấy "Hoạt động thiếu sự kiện".
3. Tiến độ mock gán sẵn (`login 7 ngày`, `VIP 15`, `tiêu 150.000 vàng`) cho MỌI tài khoản, kể cả tài khoản mới → nhận thưởng ngay không cần chơi.

## Lối vào và điều kiện mở
| Việc | Nút / màn | Điều kiện | Nguồn |
|---|---|---|---|
| Mở màn Hoạt động | nút "Hoạt động" trên làng (`btn_active`) → `MainScene.goActivity` → `ActiveView` | không có điều kiện cấp (không đọc `*_OPEN_LV`) | `MainScene.js:2297-2301` |
| Chấm đỏ nút Hoạt động | `updateActivityGet` gửi `GetAllEvents` + `GetAllEventsProcess` khi vào làng | đỏ nếu có sự kiện chưa nhận mà `process >= conditions[0]` (đổi thưởng: đủ vật phẩm + VIP; vòng quay: luôn đỏ) | `MainScene.js:2067-2224` |
| Quà nạp lần đầu (icon `btn_gift`) | nút quà cạnh nút Hoạt động → `GiftView` | hiện khi `had_recharge_gift == 0`; sau khi nhận chuyển sang quà VIP5/9/11 | `MainScene.js:1035-1082`, `GiftView.js:55-70` |
| Điểm danh | nút `btn_sign_in` | không điều kiện cấp | xem `diem_danh.md` |
| Quà thăng cấp (`btn_lvup`) | luôn bị ẩn (`始终屏蔽等级礼包`) và `lv_reward` rỗng (0 dòng) | — | `MainScene.js:2243-2262`; `ConfigData.lv_reward` = 0 dòng |

## Lệnh client gửi + params + field client đọc
| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `GetAllEvents` | `[]` | `events` = object `{nhóm: [hoạt động]}`; mỗi hoạt động: `id, types, kind, sort, is_global, from_time, to_time, title, content, conditions, items` | `ActiveView.js:131-175`, `Activity.js:28-96` |
| `GetAllEventsProcess` | `[]` | `process_list[{event_id, player_id, process, has_received}]` (hoạt động toàn server `is_global=1` đọc dòng `player_id==0`) | `ActiveView.js:181-228` |
| `Get` `[LAST_RECHARGE_TIME]`, `MidnightGet` `[DAILY_RECHARGE]` | key | `key`, `value` (hiển thị "Lần nạp gần nhất", "Hôm nay nạp") | `ActiveView.js:231-266` |
| `ReceivedEventAward` | `[types, id]` | `process_list` (cập nhật lại) | `ActiveView.js:1235` |
| `LuckyInfo` / `PlayerLuckyInfo [id]` / `Lucky` / `LuckyLogs` | — | `luckys{id}`, `items{id}[]`, đã dùng vàng/kim cương | `ActivityDataManager.js:35-75` |
| `GetFaceBookUrl` | `[]` | `data` (link fanpage) | `ActivityDataManager.js:140-155` |
| `HasSepcialChapterOpenInEvent` | `[difficult]` (4/5/8) | `hasOpenInEvent` (0/1) | `TrialsMain.js:44-63`, `TrainMain.js:38-57`, `BeastMain.js:27-41` |
| `GetChapterPerDayCountMulti` | `[difficult]` | `multi` (lượt/ngày = `per_day_count × (multi+1)`) | `FightGoView.js:268-280`, `TrainChooseView.js:62-70` |
| `GetTreasureDropMulti` | `[]` | `mulit` (sic) — bội số thu hoạch mỏ | `MineralView.js:79-90` |
| `ReceiveFirstRecharge` / `ReceiveVipGiftBag [vip]` | — | `{}` | `GiftView.js:122-183` |

## Quy tắc

### 0. Nội dung 5 nhóm + thời gian — chép từ 39 ảnh game thật (T12b)
Nguồn DUY NHẤT: `work/docs/game_spec/events_screens_20261101.md`. Dữ liệu nằm ở `work/server/data/events.json`
(luật: `server/events_schema.js`, nạp: `server/activity_store.js`, trao quà: `handlers/zz_events.js`).
Mỗi **mục menu** = một `kind`; các **dòng trong mục** = các sự kiện CÙNG `kind`, client sắp theo `id` TĂNG
(`ActiveView.js:157-164`); thứ tự các mục trong nhóm = `sort` GIẢM (`ActiveView.js:175-179`).

| Nhóm | Mục (đúng thứ tự ảnh) | Dòng | types | Thời gian (ảnh, giờ VN) |
|---|---|---|---|---|
| 1 Ưu Đãi Nạp | VIP Pack | 12 (VIP 9…20) | 13 (mốc VIP) | 2026.9.24 23:00 – 2036.9.21 23:00 (dài hạn) |
| 2 Đổi Thưởng | Equip, Diamond, Spin, Armlet(S), Key, Pumpkin, Candy, Medal, Avatar, Doll, Stamp, Soul, Scroll Exchange | 4 / 4 / 38 / 1 tạm / 1 tạm ×9 | 15 (đổi thưởng) | 2023.12.31 23:00 – 2030.12.31 22:59 (mọi mục) |
| 3 Phúc Lợi Ngày | 2026 - 7D Login | 7 (Day 1…7) | 7 (đăng nhập) | 2026.10.25 23:00 – 2026.11.1 22:59, **lặp tuần** |
| 3 Phúc Lợi Ngày | Gold Spent, Diamond Spent, Arena Battle, Ninjutsu Training, Free Gold, Free Stamina | 1 dòng mỗi mục | 6 / 5 / 12 / 21 / 17 / 16 (TYPE_GOLD_COST… TYPE_BUY_SP) | như 7D Login (lặp tuần) |
| 3 Phúc Lợi Ngày | Daily | 4 dòng (quay vòng quay 5 lượt, mở rương ×10, dùng 10 vật phẩm, cướp mỏ 1 lần) | **19 / 8 / 10 / 20** — giữ tính năng cũ | như 7D Login (lặp tuần) |
| 3 Phúc Lợi Ngày | Shadow Arena | 1 tạm | 100 | như 7D Login (lặp tuần) |
| 4 Nạp Tích Lũy | Nạp Mỗi Ngày | 10 ($1…$800) | 1 (tổng nạp) | 2026.10.31 23:00 – 2026.11.1 22:59, **lặp ngày** |
| 4 Nạp Tích Lũy | Single Recharge, 3 Days Recharge, Weekly Recharge | 1 tạm mỗi mục | 100 | theo mục cùng nhóm (lặp ngày) |
| 99 Sự Kiện Khác | Táo Đấu Trường | 1 | 15 | 2020.1.1 07:00 – 2033.5.18 10:33 (dài hạn) |
| 99 Sự Kiện Khác | Gold Roulette, Diamond Roulette, Medal Roulette | 1 dòng mỗi mục | 101 (vòng quay — màn `LuckyInfo`) | theo Táo Đấu Trường |
| 99 Sự Kiện Khác | VIP Nạp Lần Đầu | 1 tạm | 100 | theo Táo Đấu Trường |

**Tính năng đang chạy thì KHÔNG được tắt** (review T12b điểm 1): ảnh chỉ chụp được TÊN 3 mục Roulette và
TÊN 8 mục Phúc Lợi Ngày, nhưng các sự kiện đó ĐANG nhận thưởng thật trước T12b ⇒ giữ nguyên **loại sự kiện +
mốc + quà** của chúng, chỉ đổi tên/thời gian/vị trí menu cho đúng ảnh. Cụ thể: 3 mục `* Roulette` = `types 101`
(sự kiện VÒNG QUAY, client vẽ icon bánh xe rồi mở màn quay `LuckyInfo`/`Lucky [id, tab, lượt]` — 2 tab vàng
`gold_cost` 50.000 và kim cương `stone_cost` 100, **mỗi vòng quay một bộ đếm lượt riêng** trong
`S.misc.evLuckyUsed[id]` — client hỏi `PlayerLuckyInfo [id]` để hiện "còn lại = limit − đã quay" nên
dùng chung bộ đếm sẽ làm quay vòng Gold mà vòng Diamond/Medal cũng bị trừ lượt; dùng chung nội dung vòng quay sẵn có; vòng quay riêng cho
Huân Chương chưa có dữ liệu vì ảnh chưa chụp bên trong), 6 mục Phúc Lợi Ngày giữ loại cũ (Gold Spent 6,
Diamond Spent 5, Arena Battle 12, Ninjutsu Training 21, Free Gold 17, Free Stamina 16 — mốc + quà giữ nguyên).
4 sự kiện còn lại của mock cũ (types 19 quay vòng quay, 8 mở rương ×10, 10 dùng vật phẩm, 20 cướp mỏ) không
có mục RIÊNG trong ảnh, nên được đặt vào mục **"Daily"** (ảnh chụp được tên nhưng chưa chụp bên trong) với
nguyên loại/mốc/quà cũ: giữ được tính năng nhận thưởng và bảng `side_effects` vẫn có chỗ cộng tiến độ. Nếu
người dùng chụp bên trong "Daily" thấy khác thì chỉ cần đổi tên/mốc/quà 4 dòng đó. Chi tiết ở
`reports/T12b.md` mục "Sửa theo review". `Shadow Arena` (loại đã biết = 18, số trận Đấu Trường Bóng Tối) vẫn là
dòng tạm `types 100` vì ảnh chưa chụp mốc/quà — **15 mục tạm** cả thảy.

**Nhãn chu kỳ phải khớp độ dài** (`events_schema.validate` — web admin dùng chung): `cycle: "day"` ⇒ cửa sổ
~24 giờ, `"week"` ⇒ ~7 ngày (dung sai 10 phút). Nhãn sai làm `windowOf` dời cửa sổ theo độ dài sai ⇒ giờ
hiện trên màn trôi dần; nay GM lưu là bị từ chối kèm câu lỗi nêu số phút/giờ thực tế.

**Luật thời gian (một chỗ: `events_schema.windowOf`)** — mỗi sự kiện có `from`/`to` (giây epoch của giờ VN).
`cycle: "forever"` = giữ nguyên khoảng. `cycle` khác `forever` = **lặp lại đúng độ dài đã ghi**, bắt đầu từ
`from`; `to` là phút CUỐI của chu kỳ (22:59 nghĩa là chu kỳ sau bắt đầu 23:00), nên độ dài một chu kỳ =
`to - from + 60`. Sang chu kỳ mới thì **tiến độ + đã nhận của chính sự kiện đó về 0** (mốc lưu theo từng sự kiện
trong `S.misc.evCycle`), đếm ngày đăng nhập (types 7) cũng reset. Sự kiện `forever` không bao giờ reset.

**Types 13 (VIP Pack)**: thanh tiến độ = `<cấp VIP hiện tại>/<conditions[0]>` (ảnh hiện "13/1"), mốc chặn nằm ở
`conditions[1]` (`"1,14"` = cần VIP 14); client tô xám nút khi `gamePlayer.vip_lv < conditions[1]`
(`ActivityItemRender.js:97-106`). Server kiểm cùng luật (`zz_events.js` `ReceivedEventAward`).

**Types 7 (đăng nhập tích luỹ)** — `conditions = "<số ngày>,<cấp đội tối thiểu>"`: client lấy `conditions[1]`
làm **cấp đội** và tô xám nút khi `gamePlayer.team_lv < conditions[1]` (`ActivityItemRender.js:104-108`), nên
ghi số lớn vào đó là nút không bấm được (tài khoản mới có `team_lv = 1`; lịch đang dùng `N,1`). Tiến độ =
số ngày đã đăng nhập, dùng chung cho cả 7 dòng.

**Types 1/2/3/4/14 (nạp)** — client vẽ nút **"Tham gia"** khi chưa đạt mốc (ảnh: Nạp Mỗi Ngày), đạt mốc thì
vẽ nút nhận (`ActivityItemRender.js:109-118`).

**Types 15 (đổi thưởng)**: `conditions = "lượt;VIP;type,item,amount-type,item,amount"` (`Activity.js:60-87`).
Tiến độ = SỐ LẦN đã đổi (ảnh: "5/99999"); mỗi lượt server kiểm VIP → kiểm đủ vật phẩm (báo đúng món thiếu,
chưa trừ gì) → trừ vật phẩm → trao quà qua `state.giveRewards` → +1 lượt trong `S.misc.evProgress` (theo NHÂN
VẬT). `has_received` KHÔNG dùng cho types 15 (client luôn vẽ nút Đổi — `ActivityItemRender.js:116-118`).

**Dòng tạm "Đang cập nhật"**: mục mà ảnh ghi "chưa chụp bên trong" chỉ dựng menu ngoài + MỘT dòng `types 100`
(TYPE_ONLY_SHOW: client ẩn thanh tiến độ và nút — `ActivityItemRender.js:64-70`), nội dung "Đang cập nhật".
Server từ chối nhận thưởng của dòng này. Chờ người dùng chụp bổ sung.

**Spin Exchange — 8 mục CHƯA dựng (chờ ảnh)**: `events_screens_20261101.md` liệt kê 19 mục, trong đó 11 ninja
đọc được tên (Jigen, Urashiki, Adult Kankuro, Delta, Mitsuki, Hanabi, Uchiha Shin, Adult Konohamaru, Uzumaki
Menma, Byakugo Sakura, Shukaku Gaara) và **8 mục ghi "[ninja]"** = tên dòng trong game thật bị chép sai
("Shukaku Gaara (Souls)") còn biểu tượng là ninja KHÁC không đọc được. Không suy được id ⇒ **không bịa**:
dữ liệu hiện có 11 ninja × 2 (hồn ×10/×50) + 11 dòng mảnh/hồn + 5 dòng vật liệu = 38 dòng; 8 ninja kia
(16 dòng) chờ người dùng chụp lại rõ biểu tượng.

**id quà đã tra trong `ConfigData.item` (theo TÊN trong ảnh)** — chỉ những id khớp tên:
`Chìa khóa vàng 10430`, `Bí đỏ 10140`, `Táo 10150`, `Kẹo 10210`, `Búp bê 10220`, `Tem 10230`,
`Cuộn hoàng kim 10470`, `Cuộn xanh bí ẩn 10480`, `Cuộn lanh 10490`, `Mật thư xanh 10460`,
`Mì Nhất Lạc 180`, `Xương Thú Nhỏ 60010`, khung `VIP cao cấp 20`, `Svip1…5 = 21…25`,
`Rương Nhẫn cụ tiêu chuẩn 11010`, `Rương Nhẫn cụ cao cấp 11020`, `Huân Chương 10050`,
hồn: `Itachi 20120`, `Naruto 20020`, `Jigen 21050`, `Urashiki 21030`, `Adult Kankuro 21010`, `Delta 20990`,
`Mitsuki 20980`, `Hanabi 20950`, `Uchiha Shin 20920`, `Adult Konohamaru 20910`, `Uzumaki Menma 20890`,
`Byakugo Sakura 20870`, `Shukaku Gaara 20850`; mảnh: `Chojo Kebutsu 31601`, `Uzumaki Crest 31602`,
`Akatsuki Crest 31603`, `Choodama Rasengan 31604`, `Mugen Tsukuyomi 31605`.
**id ĐOÁN (người dùng duyệt lại)**: "mặt nạ" trong VIP Pack (không có item nào tên "mặt nạ" trong config ⇒ bỏ
khỏi danh sách quà), "cuộn nâu" → 10490, "cuộn" → 10470, "rương"/"rương xanh" → 11010/11020,
"vật phẩm xanh" → 10460, "Medal" → 10050, "xương" → 60010, ninja của Nạp Mỗi Ngày → hồn Naruto 20020.

### 1. Thẻ (tab) và loại (kind) — `global_var.ACTIVITI_TITLE`
`ACTIVITI_TITLE` chia theo `;` thành 4 nhóm; nhóm i (1..4) ↔ thẻ i (`ActiveView.js:50-70`). Kind không có trong chuỗi → thẻ 99.
| Thẻ | Tên hiện trên màn (theo ẢNH game thật) | Số kind | Kind (config) |
|---|---|---|---|
| 1 | **Ưu Đãi Nạp** | 5 | 2060, 2050, 2040, 2030, 2020 |
| 2 | **Đổi Thưởng** | 14 | 240, 230, 220, 210, 200, 190, 180, 170, 160, 150, 140, 130, 120, 110 |
| 3 | **Phúc Lợi Ngày** | 31 | 1080, 1070, 1060, 1050, 1040, 1030, 1020, 1010, 1000, 3035 … 3056 (22 giá trị liên tiếp) |
| 4 | **Nạp Tích Lũy** | 4 | 1840, 1830, 1820, 1810 |
| 99 | **Sự Kiện Khác** | — | mọi kind không liệt kê + hoạt động cấu hình (`server_activity`) |

**Tên thẻ lấy từ ẢNH, không phải từ `activity_tab_*`** (T12b): màn Hoạt động vẽ ảnh
`act_bar_title_<nhãn>.png` (atlas `client/res_vn/act_common.plist`/`.png`, `ActiveView.js:395`), KHÔNG đọc LANSTR.
Ảnh chụp game thật cho đúng thứ tự menu trên xuống: Ưu Đãi Nạp → Đổi Thưởng → Phúc Lợi Ngày → Nạp Tích Lũy →
Sự Kiện Khác, khớp `_labelOrder = [1,2,3,4,99]` và số kind từng nhóm (14 kind cho 13 mục Đổi Thưởng, 9 kind
1000…1080 cho 9 mục Phúc Lợi Ngày, 4 kind 1810…1840 cho 4 mục Nạp Tích Lũy). Chuỗi `activity_tab_2/3/4` trong
`res/language/*.json` ("Phúc Lợi Ngày" / "Đổi Thưởng" / "Thử Thách") là chuỗi **chết và sai thứ tự** — không
file client nào dùng (`grep activity_tab work/client/src` = 0), và nằm ngoài vùng file job T12b.
Tổng **54 kind**. Thẻ 1–4 chỉ hiện khi có ít nhất 1 hoạt động thuộc kind của thẻ; thẻ 99 luôn hiện (`ActiveView.js:~290-300`, `_getGroupsByLabel` :530-556).
Mỗi kind = một nút con (các hoạt động cùng kind gộp thành một nút, sắp theo `id`). Thứ tự nút theo `sort` giảm dần (`ActiveView.js:~160-170`).

### 2. Hoạt động cấu hình (`server_activity`) — 1 dòng
| id | activity_id | name | from_day / to_day | from_hour / to_hour | desc | award_desc | box_id | Nguồn |
|---|---|---|---|---|---|---|---|---|
| 1 | **1001** | "Nạp Lần Đầu;Quà Tân Thủ" | 0 / 0 | 0 / 0 | "Hashirama (Hồn) *10、Vàng *1.000.000、Thể Lực *100、Kim Cương *1.000" | "Phần thưởng Nạp Lần Đầu có thể nhận trong Gói Quà Nạp Lần Đầu" | 0 | `ConfigData.server_activity[0]` |
- `to_day == 0` và `from_day == 0` → hiện "Mở vĩnh viễn" (`open_forever`), không bao giờ hết hạn (`ActiveView.js:~330`, `:772-800`).
- Client chỉ nạp dòng có `name.length >= 2` (`Config.js:941-966`). Có ảnh nút `icon_btn_1001..1007`, `icon_btn_1101..1103` trong `activity.plist`
  nhưng config chỉ có 1 dòng → các sự kiện cấu hình 1002–1007, 1101–1103 (nếu từng tồn tại ở bản gốc) **không có trong build này**, không phải lỗi mock.
- Phần thưởng thật của "Nạp Lần Đầu" = `box_drop` box **50041** (`global_var.FIRST_RECHARGE_ID=50041`): linh hồn 20540 ×50 (type 6), vàng ×5.000.000 (type 4), thể lực ×500 (type 10), kim cương ×5.000 (type 5).
  **Lệch**: `desc` hiển thị "Hashirama (Hồn) ×10, Vàng ×1.000.000, Thể Lực ×100, KC ×1.000" ≠ box thật (50 / 5.000.000 / 500 / 5.000). Nhận bằng `ReceiveFirstRecharge`, cần đã nạp (`had_recharge_gift`).

### 3. Kiểu sự kiện server (`types`) client hiểu — `ActiveView.js:1245-1269`
| types | Ý nghĩa | `conditions` | `process` do server tăng khi |
|---|---|---|---|
| 1 | Nạp tích lũy đạt mức | `"mức,…"` | nạp tiền |
| 2 | Nạp liên tục 3 ngày ≥ 6 | — | nạp |
| 3 | Nạp 3 lần liên tiếp ≥ 6 | — | nạp |
| 4 | Nạp tích lũy n ngày ≥ m | — | nạp |
| 5 | Tiêu kim cương tích lũy | `"m,…"` | tiêu kim cương |
| 6 | Tiêu vàng tích lũy | `"m,…"` | tiêu vàng |
| 7 | Đăng nhập tích lũy | `"ngày,cấpĐội"` (cấp đội tối thiểu, client chặn nếu thấp hơn) | đăng nhập mỗi ngày |
| 8 | Chiêu mộ ×10 bằng KC tích lũy | — | mở rương KC ×10 |
| 9 | Mở Tráp Hồn | — | mở rương hồn |
| 10 / 11 | Tiêu hao / nhận vật phẩm | — | dùng / nhận vật phẩm |
| 12 | Khiêu chiến Đấu Trường | — | mỗi `ArenaFight` |
| 13 | Quà VIP | `"1,vipTốiThiểu"` (client chặn nếu `vip_lv` thấp) | — |
| 14 | Nạp n lần ≥ m | — | nạp |
| 15 | Đổi thưởng | `"lượtĐổi;vipTốiThiểu;loại,id,sl-…"` | số lần đã đổi |
| 16 / 17 | Mua thể lực / vàng | — | `BuyGoods2` 1001 / 2001 |
| 18 | Đấu Trường Bóng Tối | — | trận bóng tối |
| 19 | Quay vòng quay | — | `Lucky` |
| 20 | Cướp mỏ | — | `AfterPlunderTreasure` |
| 21 | Học Viện | — | hoàn thành khoá học |
| 100 | Chỉ hiển thị | — | — |
| 101 / 102 | Vòng quay / cây lắc | — | — |
`items` = chuỗi `"loại,id,sl-loại,id,sl"` theo `ActiveItem` (1 vật phẩm, 2 trang bị, 3 vàng, 4 kim cương, 5 thể lực, 6.. xu các loại) — `Activity.js:70-95`, `ActiveItem.js`.
Thời gian: server sự kiện dùng `from_time`/`to_time` (giây); `ActiveView` **không lọc** theo thời gian (hiển thị mọi thứ server trả); riêng vòng quay (types 101) lọc `now ∈ [from_time, to_time]` (`ActivityDataManager.js:30-45`).

### 4. Cờ "đang trong sự kiện" (nhân thưởng, mở cả tuần) — server quyết định, mặc định tắt
| Cờ | Lệnh | Tác dụng khi bật | Nguồn |
|---|---|---|---|
| Thí Luyện / Săn Bắt / Chinh Phục mở cả ngày | `HasSepcialChapterOpenInEvent [4/5/8]` → `hasOpenInEvent=1` | bỏ qua lịch `open_weekday` | `TrialsMain.js:50-60`, `BeastMain.js`, `TrainMain.js` |
| Lượt ải/ngày nhân bội | `GetChapterPerDayCountMulti [difficult]` → `multi` | lượt = `per_day_count × (multi+1)` | `FightGoView.js:692`, `TrainChooseView.js:97-99` |
| Thu hoạch mỏ nhân bội | `GetTreasureDropMulti` → `mulit` | nhân thưởng mỏ | `MineralView.js:79-90` |
Mặc định (không sự kiện): 0 / 0 / 0.

### 5. Ngoài màn Hoạt động nhưng cùng bản chất "sự kiện/ưu đãi" trong config
| Mục | Số lượng | Nguồn |
|---|---|---|
| Gói nạp trực tiếp "Siêu giảm giá" $4.95 … $749.95 | 7 gói (`goods` 1001–1007), `buy_count` 2/1/1/1/1/1/1 | `ConfigData.goods` |
| Gói kim cương | 7 (`goods` 3001–3007) | `goods` |
| Thẻ (tháng 5990, trọn đời 29990, tháng vàng 14990, tuần vàng 9990, tuần bạch kim 29990) | 5 (`goods` 3101–3105) | `goods`; quà ngày xem `nhiem_vu_ngay.md` |
| Hộp quà VIP 5/9/11/13 | `global_var.VIP_5_BOX/VIP_9_BOX/VIP_11_BOX/VIP_13_BOX` | `global_var` |
| Điểm danh tháng | 367 dòng | `diem_danh.md` |

### 6. Sự kiện nào PHẢI hiện cho tài khoản mới HÔM NAY (đối chiếu khi người chơi báo "Hoạt động thiếu sự kiện")
Màn Hoạt động **không lọc theo thời gian** với `GetAllEvents`: client vẽ đúng những gì server trả
(`ActiveView.js:131-175`), chỉ riêng vòng quay types 101 / cây lắc types 102 mới lọc `now ∈ [from_time,to_time]`
(`ActivityDataManager.js:30-45`). Vì vậy "hôm nay phải hiện gì" = (config luôn hiện) + (những gì server trả).

| # | Sự kiện | Nguồn | Vì sao phải hiện hôm nay | Căn cứ |
|---|---|---|---|---|
| 1 | activity_id **1001** "Nạp Lần Đầu;Quà Tân Thủ" | config `server_activity` (1 dòng) | `to_day = 0` → client bỏ qua khâu tính quá hạn (`continue`), không bao giờ vào `_pastId`; hiện với dòng "Mở vĩnh viễn" ở thẻ 99 | `Config.js:940-966`; `ActiveView.js:298-308`, `:546-556` |
| 2 | ≥ 1 hoạt động **thẻ 1 "Ưu Đãi Nạp"** | server `GetAllEvents` | thẻ chỉ hiện khi có hoạt động cùng kind; `kind` phải ∈ 2060/2050/2040/2030/2020 | `ACTIVITI_TITLE` nhóm 1; `ActiveView.js:94-118` |
| 3 | ≥ 1 hoạt động **thẻ 2 "Đổi Thưởng"** | server | `kind` ∈ 240…110 (14 kind) | `ACTIVITI_TITLE` nhóm 2 + ảnh |
| 4 | ≥ 1 hoạt động **thẻ 3 "Phúc Lợi Ngày"** | server | `kind` ∈ 1080…1000, 3035…3056 (31 kind) | `ACTIVITI_TITLE` nhóm 3 + ảnh |
| 5 | ≥ 1 hoạt động **thẻ 4 "Nạp Tích Lũy"** | server | `kind` ∈ 1840/1830/1820/1810 | `ACTIVITI_TITLE` nhóm 4 + ảnh |
| 6 | Sự kiện **vòng quay** `types = 101` (icon bánh xe, `goItemZhuan`) | server | chỉ khi `from_time ≤ now ≤ to_time`; hết hạn → toast `error_42003` | `ActivityDataManager.js:30-45`, `MainScene.js:2859-2872` |
| 7 | Sự kiện **cây lắc** `types = 102` | server | như #6 | `ActiveView.js:1245-1269` |

Quy ước bắt buộc cho MỌI sự kiện phải hiện với tài khoản mới: `process = 0` (trừ types 7 đăng nhập tích luỹ = 1 sau
lần đăng nhập đầu), `has_received = 0`, `player_id` = id người chơi thật (is_global 0) hoặc 0 (is_global 1 — dòng chung
toàn server). `process >= conditions[0]` mới hiện nút nhận / chấm đỏ (`ActiveView.js:574-600`).

Kết luận cho câu hỏi của người chơi: **hôm nay tài khoản mới bắt buộc thấy 1 sự kiện từ config (1001) + mỗi thẻ 1–4
ít nhất 1 sự kiện server + vòng quay nếu server đang chạy**. Không có bảng config nào khác quy định thêm sự kiện nào,
nên mock đúng phải tự dựng bộ sự kiện server theo 54 kind dưới đây, `process` bắt đầu từ 0.

## Hiệu ứng phụ
- Nhận thưởng sự kiện → `ReceivedEventAward` cộng vật phẩm; thư "Thưởng hoạt động" (`Mail.TYPE_ACTIVITY=10`, `MailReward.js:36-40`) dùng cho thưởng gửi qua thư.
- Tiến độ sự kiện tăng từ hành động khác (nạp, tiêu vàng/KC, đăng nhập, mở rương, đấu trường, vòng quay, mỏ, học viện, mua thể lực/vàng) — mock **không** có hook tăng tiến độ nào.
- Chấm đỏ nút Hoạt động (xem Lối vào).

## Kỳ vọng cho tài khoản mới
| Hạng mục | Kỳ vọng | Căn cứ |
|---|---|---|
| Số hoạt động **trong config** | **1** (activity_id 1001) | `server_activity` = 1 dòng |
| Số kind hợp lệ trong config | **54** (5 + 14 + 31 + 4) | `ACTIVITI_TITLE` |
| Hoạt động bắt buộc hiện (từ config) | **1**: "Nạp Lần Đầu" trong thẻ "Hoạt Động Khác", thời gian "Mở vĩnh viễn" | `Config.js:941-966`, `ActiveView.js:530-556` |
| Hoạt động server bắt buộc hiện | **4 thẻ phải có ít nhất 1 sự kiện mỗi thẻ** (xem mục 6); danh sách cụ thể do DB server gốc quyết định, config không có | mục 6 + `_getActivityLabel` |
| Tiến độ ban đầu | mọi `process` = 0 (đăng nhập tích lũy = 1 ngày sau lần đăng nhập đầu); `has_received` = 0 | quy ước client: `process >= conditions[0]` mới nhận được |
| Icon quà nạp lần đầu | hiện (`had_recharge_gift == 0`) | `MainScene.js:1068-1073` |
| Icon quà thăng cấp | ẩn | `MainScene.js:2243-2262` |
| Vòng quay | chỉ có khi server trả sự kiện types=101 trong thời gian | `ActivityDataManager.js:30-45` |
| Cờ nhân thưởng | `hasOpenInEvent=0`, `multi=0`, `mulit=0` | mặc định |

## Hiện trạng mock
> **T12b (2026-11-01) đã thay toàn bộ phần dưới**: nội dung sự kiện nay chép từ 39 ảnh game thật
> (mục 0 ở trên) và bảng "Hiện trạng mock" dưới đây là ảnh chụp của đợt TSb — giữ lại để đối chiếu lịch sử.
| Hạng mục | Handler | Đánh giá |
|---|---|---|
| `GetAllEvents` | `zz_events.js:143` (thắng `z_seed_shop.js:46`, `rpc_handlers.js:24`) → `activities` (`zz_events.js:42-57`) | **SAI**: 5 sự kiện bịa, `kind` 1..4 ∉ `ACTIVITI_TITLE` ⇒ tất cả vào thẻ 99; thẻ 1–4 trống. Thiếu hoàn toàn 54 kind |
| Hoạt động cấu hình 1001 | client tự nạp từ config | ĐÚNG (hiện ở thẻ 99 cùng 4 nút mock) |
| `GetAllEventsProcess` | `zz_events.js:144` + `progress` (`:58`) | **SAI**: gán sẵn `{9001:7, 9002:7, 9011:15, 9021:150000}` cho mọi tài khoản ⇒ tài khoản mới nhận ngay thưởng đăng nhập 7 ngày, VIP, tiêu vàng. Lẽ ra = 0 và tăng theo hành động. Mọi `player_id` cố định = 1 |
| `ReceivedEventAward` | `zz_events.js:146-156` | ĐÚNG phần kiểm điều kiện/trùng/cộng thưởng; **THIẾU** kiểm cấp đội (types 7) / VIP (types 13) phía server (client chặn, server cho qua) |
| Hook tăng tiến độ | không có | **THIẾU** |
| Vòng quay | `zz_events.js:158-190` | Chạy được (giá 50.000 vàng / 100 KC mỗi lượt do mock tự đặt; không có trong config) — không đối chiếu được |
| `HasSepcialChapterOpenInEvent` | `g3.js:25` → 0 | ĐÚNG mặc định |
| `GetChapterPerDayCountMulti` | `g2.js:44` → `multi:0` | ĐÚNG mặc định |
| `GetTreasureDropMulti` | `zz_modes.js:266` → `mulit:0` (thắng `g3.js:11` `mulit:1`) | ĐÚNG mặc định (`g3` cũ sai `1`, đã bị ghi đè) |
| `ReceiveFirstRecharge` | `zzz_unmodeled.js:28` → lỗi "chưa có" | **SAI/THIẾU**: không nhận được box 50041 (cần mô phỏng nạp); xem `work/tools/playtest_log.md` |
| `GetFaceBookUrl` | `rpc_handlers.js:30` → `{url:""}` | **SAI field**: client đọc `data.facebook_group_url` / `facebook_page_url` (`ActivityDataManager.js:140-155`, `MainScene.js:2881-2894`) ⇒ nút fanpage/nhóm FB không hiện |
Số liệu: config 1 hoạt động; mock trả 5 sự kiện server (4 nút kind) + 1 cấu hình = 5 nút, 0 nút ở thẻ 1–4; số kind config 54, số kind mock dùng đúng = 0.

### Mock đang thiếu sự kiện nào (đối chiếu mục 6 — người dùng báo "Hoạt động thiếu sự kiện")
| # | Thiếu gì | Bằng chứng | Hậu quả người chơi thấy |
|---|---|---|---|
| 1 | **0/54 kind hợp lệ**: 5 sự kiện mock dùng `kind` 1, 2, 3, 4 — cả 4 đều ∉ `ACTIVITI_TITLE` | `zz_events.js:44,48,51,54`; python kiểm `kind in allk` → `False×4` | cả 5 sự kiện dồn vào thẻ "Hoạt Động Khác" |
| 2 | **4 thẻ chính rỗng** (Ưu Đãi Nạp / Phúc Lợi Ngày / Đổi Thưởng / Thử Thách) | `ActiveView.js:530-556` (thẻ chỉ hiện khi có nhóm cùng kind) | người chơi thấy Hoạt động chỉ có 1 thẻ, tưởng thiếu sự kiện — đúng báo cáo của người dùng |
| 3 | Thiếu mọi sự kiện `types` 1–5, 8–12, 14–21 (nạp, tiêu KC/vàng, chiêu mộ, mở tráp hồn, đấu trường, đổi thưởng, quay, cướp mỏ, học viện) | mock chỉ có `types` 6, 7, 13, 101 | 4 thẻ không có nội dung; không có sự kiện nào "làm được" ngoài vòng quay |
| 4 | **Tiến độ gán sẵn** thay vì bắt đầu 0 | `zz_events.js:58` `{9001:7, 9002:7, 9011:15, 9021:150000}` | tài khoản mới nhận ngay thưởng 7 ngày/VIP/tiêu vàng — sai cả đặc tả "process = 0" |
| 5 | Không có hook tăng `process` (types 12 đấu trường, 15 đổi thưởng, 19 quay, 20 cướp mỏ, 21 học viện) | không có handler nào gọi `progress[...]++` | sự kiện đứng im dù người chơi làm đúng hành động |
| 6 | Không có sự kiện cấu hình nào khác ngoài 1001 (1002–1007, 1101–1103 không có trong build) | `server_activity` 1 dòng | đúng như config, **không phải lỗi** |
| 7 | `player_id` mọi dòng = player hiện tại (`S.currentPlayerId()`), không có dòng chung `player_id=0` cho `is_global=1` | `zz_events.js:71-75` | sự kiện toàn server (nếu thêm) sẽ tính riêng từng người |
