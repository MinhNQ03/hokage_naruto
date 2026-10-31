# TJ — Hành trình người chơi mới (giai đoạn 1 + 2, KHÔNG sửa server/client)

Nhánh: `task/TJ-journey`   Commits: `7242e01` (công cụ + bug TJ giai đoạn 1 + báo cáo), `9127ea7` (màn Hoạt động),
`ad7ecef` (merge master), `a66bc8a` (đánh lại số bug #100+), `f7f93f8` (công cụ giai đoạn 2 + baseline mới).
**Giai đoạn 2 ở mục cuối file** (click thật phần còn lại, N người chơi song song, cày cấp) — server lúc chạy:
master `57155a2` (đã có T4a) trên `127.0.0.1:8899` + DB thật `ninja`; chỉ tạo tài khoản mới `tj2_*`.
Người làm: agent (vision), review: Claude. Server dùng để test: mock của người dùng ở `127.0.0.1:8899`
+ static `127.0.0.1:8080` — **không restart, không `/__shutdown`**; chỉ tạo tài khoản mới tên `tj_*`.
Lý do không sửa gì: server đang được nhánh T5 refactor (state theo nhân vật), sửa bây giờ sẽ xung đột.

## Đã làm

1. **Tạo 3 tài khoản mới liên tiếp, so trạng thái khởi đầu** — `work/tools/journey/account_start_compare.js`
   (chạy: `MOCK_PORT=8899 node work/tools/journey/account_start_compare.js`), kết quả lưu ở
   `reports/TJ/account_start.txt`: 3 tài khoản **giống hệt nhau** và **khớp `oracle.newAccountState()`**:
   `team_lv 1, team_exp 0, vip 8, gold 1.000.000, stone 10.000, sp 60, heroes [10070],
   equips {20001,20002,20003,20004,20005,20008}×1, items {}, guide 0`.
   Lệch so với đặc tả (ghi vào bug log): `team_name` = `"Nhẫn Giả"` (đặc tả muốn **rỗng** để client cho
   đặt tên miễn phí; 3 tài khoản còn **trùng tên nhau**) và `items` rỗng trong khi game thật có 2 sách EXP
   + vật phẩm (ảnh `reference/real_bag_all.png`).
2. **Chơi như người thật** bằng `tools/player.js` (click thật, toạ độ lấy từ `/ui`, ảnh soi bằng mắt):
   đăng nhập tài khoản mới → intro phim → trận tutorial → làng → 2 rương tutorial → ải 1-1 (đội hình,
   đánh, kết quả 3 sao, mở ải 2) → chi tiết ninja + học trang bị → mua thể lực → bản đồ sau trận.
   Mỗi bước có ảnh + số trước/sau (xem "Bằng chứng").
3. **Kết luận lỗi Naruto/Cửu Vĩ** người dùng báo (bug #103) — có bằng chứng code + config + so src iOS.
4. **Viết `work/tools/journey/journey.js`** — script WS chạy lại bước 1–2 ở mức lệnh, đối chiếu kỳ vọng
   lấy từ `tools/spec/oracle.js`, in PASS/FAIL từng bước, nhận `MOCK_PORT`. Đã chạy trên 8899 (chỉ tạo
   tài khoản mới): **30 PASS / 4 FAIL**, baseline lưu ở `reports/TJ/journey_latest.txt`.
   Kèm `journey/snap.js` (chụp nhanh state một tài khoản) và `journey/account_start_compare.js`.
5. **Ghi bug** vào `work/tools/playtest_log.md`: thêm 11 bug TJ + mục "TJ — hành trình người chơi mới" (đánh lại số #100+ khi gộp master, bug trùng TSa/TSb thì gộp: xem bảng đầu mục TJ trong log)
   (nhật ký phiên, bảng "Loại lỗi", danh sách bước đã chơi được). Ảnh: `work/tools/reports/TJ/*.png`.

### Bối cảnh quan trọng khi đọc số liệu
Server mock **đã restart/đổi state giữa phiên test** (nhánh T5 đang refactor). Trước restart mọi tài khoản
dùng chung một nhân vật cũ (`"Nhẫn Giả 938"`, cấp 5–7, vàng 940k, thể lực 0/68, túi/nhẫn thuật tích luỹ) →
mọi bước đều sai (thể lực 0 nên không đánh được ải; 2 rương "miễn phí" bị tính 10.000 vàng/200 KC vì lượt
miễn phí đã dùng hết; "Mạng bất thường" khi socket bị đóng lúc restart). Sau restart, mỗi tài khoản có nhân
vật riêng khớp đặc tả và **mọi bước cốt lõi đều đúng**. Báo cáo này chỉ giữ các lỗi **tái hiện được trên
state mới**; các quan sát trước restart đã được kiểm lại và loại bỏ nếu là hệ quả của state cũ.

## Loại lỗi

Loại chính của giai đoạn này: **"hành động người chơi lẽ ra đổi state/UI nhưng không đổi"** (đổi tên, lên
cấp ninja bằng sách, bộ đếm điểm danh) và **"dữ liệu khởi đầu khác game thật"** (ninja, túi) và
**"hướng dẫn không chạy hết"**.

Số bug đã **đánh lại #100+** sau khi kéo master (bug TSb dùng #42–#99). Bug TJ trùng nội dung với bug
TSa/TSb đã có thì **gộp vào bug cũ**, ghi "trùng #x" (bảng đối chiếu đầy đủ ở `playtest_log.md` mục
"Đánh lại số bug TJ sau khi gộp master"): #43→#22/#28, #44→#21, #45→#17, #47→#19, #50→#13/#20, #52→#35.

| # | Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|---|
| #100 | `CreateRole` (đổi tên) | handler server (trả `{}` = thành công nhưng không gán `team_name`, không trừ KC) · client `CreateRoleView.js:104-118` chỉ đẩy `updatePlayTeamName` và đọc lại `gamePlayer.team_name` · màn đổi tên trên HUD | **sai** | `journey.js` bước 3 FAIL (team_name "Nhẫn Giả" trước = sau; KC 10.000 → 10.000) |
| #22 / #28 (gộp) | Dùng sách EXP để lên cấp ninja | `BagInfo.items` rỗng · `item.add_exp` (config) · `UseItem` (handler đúng khi có sách — PASS ở state cũ) | **thiếu dữ liệu khởi đầu** | `journey.js` bước 4 FAIL "túi không có sách EXP"; `real_bag_all.png` |
| #21 (gộp) | Danh sách ninja khởi đầu | `GetHeros` (server) · config `INIT_HEROS` · ảnh tham chiếu | **sai so với game thật** | `journey.js` bước 1: `heroes [10070]` vs ảnh `real_ninja_list.png` (Naruto/Sasuke/Sakura/Danzo) |
| #17 (gộp) | Điểm danh | `SignInInfo` (bộ đếm ngày) · `SignIn` (trao thưởng đúng) | **sai ở bộ đếm** | `journey.js` bước 6: 30 ngày đã điểm danh trên tài khoản mới, nhưng nhận thưởng hôm nay vẫn được |
| #101 | Tutorial hết bước | `GameGuideStep` sau bước "Nhấp trang bị" = 8 · `GameGuide.js` bước 13–18 không chạy | **thiếu** | ảnh `tj1_73_equip.png`, `SetLastGuide` không tăng sau đó |
| #19 (gộp) | Tổng sao bản đồ | `ChapterInfo.star` (server đúng, 3 sao) · `Map.js` badge + thanh mốc 24/48/72 | **sai ở UI** | ảnh `tj2_18_map_stars.png` |
| #102 | Nút "Bỏ qua" intro | `NewChapter.js` (client, giống iOS) | nghi vấn | ảnh `tj2_03_intro.png` → `tj2_04_after_skip.png` (nhảy qua cả trận tutorial) |
| #103 | Naruto/Cửu Vĩ đầu game | lineup `NewChapter.js:176`, địch `chapter_npc[50001]`, nền trận `FightScene.changeBackground` + `LoginLogic.js:208` `isInGuildMode = true`, điều kiện lặp `GetLastGuide` = 0; so `diff -q` với src iOS | **hành vi gốc + điều kiện lặp ở mock** | xem mục "Kết luận Cửu Vĩ" |
| #13 / #20 (gộp) | Chữ tràn/đè | client UI (font/label width) | **sai** | ảnh `tj1_52_guide_shop.png`, `tj1_73_equip.png`, `tj2_11_reward2.png` |
| #35 (gộp) | "Đã mở toàn bộ Vĩ Thú" trên tài khoản mới | `BeastInfo`/client | **sai** | ảnh `tj2_21_ninja_beast.png` |

Các bước **đã kiểm là ĐÚNG** trên state mới (ghi để lần sau không nghi oan): thể lực trừ đúng `cost_sp`,
thưởng vàng/exp đội/exp hero theo `chapter`, vàng ×3 khi 3 sao lần đầu, ải 2 mở sau khi thắng, 2 rương
tutorial đầu **miễn phí thật**, `BuyGoods2` cộng/trừ đúng `goods2` theo lượt mua, `MatchFighters` + `ArenaFight`
chạy được, `UseItem` sách EXP đúng công thức `hero_level.upg_exp` khi có sách.

## Bằng chứng

**Test WS** (chạy lại được, exit code ≠ 0 khi có FAIL):
```bash
MOCK_PORT=8899 node work/tools/journey/account_start_compare.js   # → PASS cả 3 tài khoản + khớp spec
MOCK_PORT=8899 node work/tools/journey/journey.js                 # → 30 PASS / 4 FAIL (bug #100, #22/#28, #17)
```
3–5 dòng cuối của `journey_latest.txt`:
```
PASS [7.5] ải 50015 thưởng exp đội = chapter.team_exp
PASS [8] đấu trường có đối thủ để đánh
PASS [8] đánh 1 trận đấu trường không lỗi
FAIL [3] đổi tên đổi team_name trên gói nhân vật
FAIL [6] tài khoản mới chưa điểm danh lần nào: kỳ vọng 0 / thực tế 30
```

**Ảnh trước/sau** (trong `work/tools/reports/TJ/`):
- Intro + trận tutorial (Cửu Vĩ ở nền): `tj1_02_intro.png`, `tj1_10_intro.png`, `tj1_14_fight.png`, `tj1_27_fight.png`, `tj2_02_intro.png`
- Tutorial từng bước: `tj1_52_guide_shop.png` (guide "Nhấp Shop Bí Kíp"), `tj2_08_boxreward.png` (rương miễn phí tặng Tenten), `tj1_65_lineup.png` (đội hình), `tj1_73_equip.png` (học trang bị: Máu 1286→1336)
- Ải 1-1 (trước/sau): `tj2_13_stage_info.png` (Tốn thể lực 6, 50/50) → `tj2_16_win1_3star.png` (3 sao, +500 ×3, EXP+12) → `tj2_18_map_stars.png` (HUD 54/60, 1.001.500, 10.000; ải 2 mở; badge sao KHÔNG số)
- Ninja (so ảnh tham chiếu): `tj1_75_ninjalist.png` vs `tools/reference/real_ninja_list.png`
- Mua thể lực: `tj1_63_sp_shop.png` (75 KC → 75 thể lực) → `tj1_64_sp_bought.png`
- Lỗi mạng khi có client thứ hai / mock restart: `tj1_82_rename1.png`

## Kết luận Cửu Vĩ (bug #103, người dùng báo)

- **Không phải** lỗi hero id / lineup / skin: đội hình tutorial là hằng số trong client
  `modules/guide/NewChapter.js:176` = `[10070 Rock Lee, 10100 Jiraiya, 10250 Tenten, 10020 Naruto, 10040 Sakura]`;
  địch lấy từ `Config.chapter_npc[50001]` = Orochimaru, Kimimaro (boss), Obito, Kakuzu, Madara.
  Tra `ConfigData.json` (`bảng hero`): **không có unit nào là Cửu Vĩ** trong cả 10 unit.
- Con Cửu Vĩ khổng lồ người chơi thấy là **ảnh nền trận đánh**: `LoginLogic.js:208` đặt `isInGuildMode = true`
  cho intro nên `FightScene.changeBackground` (`FightScene.js:190-200`) dựng dragonbones
  `skeleton_fight_scene` = cảnh làng cháy + Cửu Vĩ (art của chế độ bang chiến), thay cho nền `bg_1002.jpg`
  (làng yên bình) mà `NewChapter.toStart` truyền vào.
- **Đây là hành vi của game gốc, không phải mock**: `LoginLogic.js`, `NewChapter.js`, `FightScene.js`,
  `NewbieGuide.js`, `MaskLayer.js`, `Cache.js` trong `work/client/src` **giống hệt** src của app iOS trong
  `work/ipa/Payload/Ninja Rebirth: Monster Reborn.app/src` (kiểm bằng `diff -q`; `Cache.js` chỉ khác địa chỉ
  server local). Tức bản iOS thật cũng hiện Cửu Vĩ ở trận tutorial.
- Phần "**cứ** hiện" (lặp lại) là điều kiện của mock: intro `NewChapter` chạy mỗi khi `GetLastGuide` = 0
  (`LoginLogic.js:203-217`). Trên server trước refactor **mọi tài khoản** đều nhận `lastGuideId = 0` dù nhân
  vật đã có cấp → mỗi lần vào lại phải xem phim + trận Cửu Vĩ ~2 phút. Sau refactor guide lưu **theo tài
  khoản** (kiểm: tài khoản mới = 0 đúng 1 lần; sau tutorial = 8, đăng nhập lại không phát lại).
- Đề xuất cho giai đoạn sau (không sửa bây giờ): (1) lưu `SetLastGuide` ngay khi intro bắt đầu để không bao
  giờ phát lại giữa chừng; (2) nếu người dùng muốn, cho trận tutorial dùng nền `bg_1002` thay vì dragonbones
  bang chiến — nhưng đây là **đổi hành vi gốc**, cần người dùng quyết.

## Chưa làm / nghi ngờ

- **Chưa chơi hết** các mục 5–10 của TJ (kỹ năng/tiến giai, ải 1-2..1-5 bằng click, càn quét/auto, điểm danh
  bằng UI, nhiệm vụ ngày, shop KC→vàng bằng UI, đấu trường bằng UI, chat/bạn bè/cài đặt/đăng xuất). Ải 1-2..1-5 và đấu trường **đã kiểm bằng WS** (`journey.js` bước 7.2–7.5, 8
  PASS) nhưng chưa bằng click thật. Lý do: (a) server restart giữa phiên làm mất ~40 phút; (b) `player.js`
  phải giữ một phiên duy nhất, không chạy song song được với script WS.
- **Hoạt động/sự kiện**: đã mở màn (ảnh `reports/TJ/tj2_25_events.png`) — hiện **5 mục**: Vòng quay may mắn
  (khung "Thời gian sự kiện: 2026.10.30 17:51 - 2026.11.30 17:51" → đang mở), Đăng nhập nhận quà, Quà VIP,
  Tiêu vàng, Nạp Lần Đầu. **Chưa kết luận thiếu/đủ** vì config chỉ có **1 dòng** `server_activity`
  (`activity_id 1001` "Nạp Lần Đầu;Quà Tân Thủ") còn 4 mục kia lấy từ bảng khác (wheel/VIP) hoặc client hardcode;
  cần TSb viết `events.md` (danh sách sự kiện + điều kiện mở) rồi mới đối chiếu được, như TSb yêu cầu.
- **Điểm danh / nhiệm vụ ngày / shop KC→vàng / đấu trường bằng UI**: chưa mở được bằng click trong phiên này
  (màn Hoạt động không có nút đóng rõ ràng nên bị kẹt ở đó khi hết thời gian); đã kiểm bằng WS
  (`journey.js` bước 6 và 8) — xem bảng trên.
- **"Mạng bất thường"** (#51): chưa xác định chắc nguyên nhân (nghi do mock restart / nhiều kết nối cùng lúc);
  cần test lại khi server T5 ổn định, chỉ với một phiên trình duyệt.
- **Nút "Bỏ qua"** (#48): chưa đối chiếu được hành vi game thật (chỉ có src client, không có hành vi runtime);
  ghi là nghi vấn.
- Trạng thái trước restart (thể lực 0/68, túi tích luỹ, "Nhẫn Giả 938") **không còn tái hiện** — nếu người dùng
  vẫn thấy lỗi đó sau khi T5 xong thì cần báo lại kèm thời điểm.

---

# GIAI ĐOẠN 2 (2026-11-01) — click thật phần còn lại, N người chơi song song, cày cấp

Server: `127.0.0.1:8899` (master `57155a2` = đã merge T4a) + DB thật `ninja`; client `127.0.0.1:8080`.
**Không restart, không `/__shutdown`, không sửa server/client**; chỉ tạo tài khoản mới `tj2_*`
(`tj2_p1_180917`, `tj2_p2_184411`, `tj2_multi_*`, `tj2_grind_*`, `tj2_cmp_*`).
Công cụ thêm trong giai đoạn này: `journey/multi.js` (N người chơi song song + ledger), `journey/grind.js`
(cày cấp + kiểm mốc mở tính năng), `journey/events_count.js` (đếm sự kiện từng thẻ), `journey/click_mask.sh`
(bấm đúng cửa sổ của lớp hướng dẫn), `journey/click_map_stage.sh` (bấm đúng nút ải trên bản đồ),
`journey/click_text.sh`, và `/key?seq=` trong `player.js` (gõ phím thật để xoá ô tài khoản trước khi đăng ký).

## Đã làm

1. **Đánh lại số bug TJ** sau khi kéo master (TSb dùng #42–#99): bug TJ giai đoạn 1 → **#100+**; 6 bug trùng
   nội dung với TSa/TSb **gộp** vào bug cũ, ghi "trùng #x" (bảng đối chiếu ở `playtest_log.md`).
2. **Baseline mới trên server thật** (`reports/TJ/account_start_latest.txt`, `journey_latest.txt`):
   - `account_start_compare.js`: **PASS** — 3 tài khoản mới giống hệt nhau và khớp `oracle.newAccountState()`.
     Khởi đầu trên T4a đã đúng như game thật: `team_name` rỗng (đặt tên miễn phí), heroes
     `[10020 Naruto, 10030 Sasuke, 10040 Sakura]`, items `{10010:1, 10020:1, 30601:2}` (**2 sách EXP**),
     equips 12 ô × 30, `gold 1.000.000 / stone 10.000 / sp 60`.
   - `journey.js`: **34 PASS / 1 FAIL** (trước là 30/4). FAIL còn lại = **#17** (điểm danh: tài khoản mới đã
     "điểm danh 30 lần"). Hai FAIL cũ (#100 đổi tên, #22/#28 túi không có sách) **đã hết** sau T4a.
3. **Click thật** (vision) phần chưa làm ở giai đoạn 1 trên tài khoản mới: intro → trận tutorial → 2 rương
   miễn phí → ải 1-1..1-5 (auto), hộp "Dược Ninja mới", học trang bị, màn Tăng cấp ninja, Túi (Toàn bộ /
   Tiêu hao), Hoạt động, Điểm danh, mua vàng bằng kim cương, bản đồ sao, Thành tựu, đăng xuất → đăng nhập lại.
   Ảnh: `reports/TJ/tj3_*.png` … `tj6_*.png` (mỗi bước trước/sau, xem "Bằng chứng").
4. **N người chơi cùng lúc**: `journey/multi.js` — 5 tài khoản mới chạy SONG SONG qua WS, mỗi người một việc
   riêng (0–2 lượt mua vàng, 0–3 ải, 1 người đứng yên). **51/51 PASS** (`reports/TJ/multi_latest.txt`).
5. **Cày cấp bằng WS**: `journey/grind.js` — 430 trận thắng 3 sao, 17 lượt mua thể lực, **cấp đội 1 → 18**;
   kiểm 4 mốc mở tính năng đạt được (5/10/14/15) đều **có dữ liệu** (`reports/TJ/grind_latest.txt`).
6. **Đếm sự kiện Hoạt động**: `journey/events_count.js` + màn Hoạt động bằng click — 4 thẻ chính đều có sự kiện.

## Số liệu trước/sau (click thật, đối chiếu oracle/spec)

| Bước | Trước | Sau | Kỳ vọng (nguồn) | Kết quả |
|---|---|---|---|---|
| 2 rương tutorial (Thiên Đường, Động Lực) | vàng 1.000.000, KC 10.000 | không đổi | lượt đầu miễn phí (`box.open_price`, `box.md`) | ĐẠT — ảnh `tj3_23_box.png`, `tj3_26_box2.png` |
| Học trang bị "Biến Thân" (Naruto) | Chiến lực 166 | 178 | `equip` +50 máu/+5 công… | ĐẠT — `tj3_46_equip.png`, `tj3_47_learned.png` |
| Ải 1-1 (3 sao) | thể lực 60, vàng 1.000.000 | 54, 1.001.500 | −`cost_sp` 6; +`coin` 500 ×3 (3 sao lần đầu, `cot_truyen.md`) | ĐẠT — `tj3_37_result3.png`, `tj3_41_menu.png` |
| Ải 1-2 (3 sao) | 54, 1.001.500 | 62 (lên cấp 2 → trần 62), 1.003.060 | −6 +thưởng lên cấp; +520 ×3 | ĐẠT (thể lực +8 = +2 trần lên cấp +10 không nguồn — đã ghi ở `team_level.md`) — `tj3_75_back.png` |
| Ải 1-3 / 1-4 / 1-5 (auto) | 1.003.060 | 1.004.680 / 1.006.360 / 1.008.100 | +540/+560/+580 ×3 | ĐẠT phần server — `tj3_80_r13b.png`, `tj3_93_r14.png`, `tj3_98_r15c.png` |
| Càn quét ải 1-1 (hết Thẻ càn quét) | 0 vé, thể lực 44 | popup "dùng 5 Kim Cương?" → nhận 500 vàng + 1 đồ | trừ 5 KC + `cost_sp`, nhận `coin` + đồ | **KHÔNG ĐẠT**: KC không bị trừ, thể lực **+6** (ledger `Sweep|sp|6`) — trùng **#90**; chữ popup lỗi (#20) |
| Mua vàng bằng KC (goods2 2001) | KC 10.000 / vàng 1.008.100 | KC 9.990 / vàng 1.018.100 | −10 KC, +10.000 vàng, lượt 1/60 | ĐẠT phần server (ledger `BuyGoods2|stone|-10`, `gold|+10000`); HUD đứng yên → **#107** — `tj4_04_bought2.png` |
| Điểm danh | KC 10.000 | +300 KC (ledger `SignIn|stone|300`) | tài khoản mới: 0 lần điểm danh, chỉ nhận khi bấm | **KHÔNG ĐẠT**: tự nhận khi mở màn + "đã điểm danh 31 lần" — **#17/#111** — `tj4_06_signin.png` |
| Thành tựu → Nhận thưởng | — | toast "Tính năng thành tựu chưa có trong bản test local" | cộng thưởng theo bảng `achievement` | trùng **#96** — `tj3_84_ach3.png` |
| Đăng xuất → đăng nhập lại | cấp 3, vàng 1.018.600, KC 10.290, guide 8 | y nguyên; **không xem lại intro** | giữ cấp/vàng/túi/bước tutorial, không phát lại intro | ĐẠT — `tj5_01_relogin.png`, `tj6_01_state.png` |
| Hoạt động (4 thẻ) | — | thẻ 1: 1 sự kiện, thẻ 2: 4, thẻ 3: 2, thẻ 4: 3, thẻ 99: 0 | 4 thẻ chính mỗi thẻ ≥1 sự kiện (`hoat_dong.md` mục 6) | ĐẠT (T4a sửa #42–#45); còn: sự kiện config 1001 "Nạp Lần Đầu" **không hiện** ở thẻ 99 |

## Loại lỗi

Loại chính của giai đoạn 2: **"màn/ nút chặn người chơi mới"** (tutorial kẹt, nút sách EXP chết),
**"con số không đổi"** sau khi mất kết nối, **"thiếu thông báo khi lên cấp"**, **"thiếu asset"**.

| # | Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|---|
| #105 | Đội hình ải 1-1 kẹt ở guide bước 5 ("Phái Ninja mới ra trận"): bấm thẻ ninja không hiện ✔ (không vào đội), nút bắt đầu không ăn, guide không tiến bước | mask hướng dẫn (`GameGuide.js:220-240` — cửa sổ đặt theo thẻ ĐẦU với offset +0/+135/+265) · số ninja khởi đầu (T4a: 4 ninja thay vì 3) · `FightEmbattleView.onChoose` chỉ chạy khi thẻ nhận được touch · `characters.data->>'guide'` (kẹt ở 5) | **sai** (blocker); nguyên nhân gốc **chưa xác định chắc**: cửa sổ mask và vùng bấm của thẻ có thể lệch nhau khi hàng thẻ có 4 ninja, nhưng chưa đọc được toạ độ vùng bấm của `FightEmbattleHeroItem` | `tj5_14_stage11.png`, `tj5_16_select.png`, `tj5_17_start.png`; DB `guide=5`, ledger không có lệnh mới |
| #106 | Bấm sách EXP trong màn Tăng cấp: không trừ sách, không tăng exp, không toast, không gửi `UseItem` | listener `UpgradeView.js:180-222` (im lặng khi `useExpBook` false / số ≤ 0) · túi client · ledger server | **sai** | `tj6_03_levelup.png` (sách 1/1/0) → `tj6_05_book2.png` (y nguyên); ledger không có `UseItem` |
| #107 | Sau "Thử lại" (nối lại socket), HUD/model vàng+KC đứng yên; DB vẫn đúng | push `PlayerAttr` (`index.js:228-232` chỉ gửi khi `ws._ready`) · `Player.updatePlayer` · so DB/ledger | **sai** | `tj3_89_retry2.png`, `tj4_04_bought2.png` (HUD 1.004.680 vs DB 1.018.600), sau re-login đúng (`tj6_01_state.png`) |
| #108 | Lên cấp đội 1→2→3 không có popup `TeamLevelUpView` và không thông báo tính năng mới mở | `Player.js:87-105` (`juggler.delayCall` khi `isFighting`) · chuyển scene từ `FightEndView` về `MainScene` · cờ `isFighting` | **sai** | `tj3_75_back.png`, `tj3_96_r15.png` |
| #109 | 72/125 hero NPC không có file âm thanh chết → 404 + 2 EXCEPTION mỗi lần chết | `client/res/deadSound` (53 file) vs `chapter_npc` (125 id) · `BaseCharacter.js:107` | **sai** | log `/log` sau mỗi trận; danh sách id ở `playtest_log.md` #109 |
| #110 | Nhãn tiếng Trung "确认密码" ở form đăng ký | chuỗi UI (client/lang) | **sai** | `tj3_01_signup.png` |
| Trùng | #17/#111 điểm danh · #90 càn quét không trừ thể lực/vé · #96 thành tựu chưa model · #20/#13/#15 chữ tràn/cắt · #19 sao bản đồ | như cột ghi trong `playtest_log.md` | còn mở | xem bảng số liệu ở trên |

## Bằng chứng

**Test chạy lại được** (exit code ≠ 0 khi FAIL):
```bash
MOCK_PORT=8899 node work/tools/journey/account_start_compare.js   # PASS 3 tài khoản + khớp oracle
MOCK_PORT=8899 node work/tools/journey/journey.js                 # 34 PASS / 1 FAIL (#17)
MOCK_PORT=8899 node work/tools/journey/multi.js                   # 51/51 PASS (N=5 song song + ledger)
MOCK_PORT=8899 node work/tools/journey/events_count.js            # đếm sự kiện từng thẻ
MOCK_PORT=8899 node work/tools/journey/grind.js                   # cày cấp + kiểm mốc mở tính năng
```
3–5 dòng cuối mỗi file (`reports/TJ/*_latest.txt`):
```
# multi.js
PASS [kết nối] cả N kết nối còn mở sau khi chạy song song
PASS [DB] ledger tj2_multi_4_645481: vàng khởi đầu + Σdelta = số dư
     1000000 + 4680 = 1004680
# 51/51 PASS, 0 FAIL
```
```
# journey.js
# 34/35 PASS, 1 FAIL
  - [6] tài khoản mới chưa điểm danh lần nào: kỳ vọng 0 / thực tế 30
```
```
# grind.js
  OK   cấp 10: Đấu trường (ArenaInfo) → có dữ liệu
  OK   cấp 14: Vòng quay (LuckyInfo) → có dữ liệu
  OK   cấp 15: Shop (ShopInfo) → có dữ liệu
  lên cấp đội 17 → 18 (sau 430 trận, 17 lần mua thể lực)
```

**Ảnh trước/sau** (trong `work/tools/reports/TJ/`, chụp bằng `player.js`, xem bằng mắt):
- Đăng ký + đăng nhập: `tj3_01_signup.png` (nhãn "确认密码"), `tj3_02_after_signup.png` (server list chữ đè nhau)
- Intro + trận tutorial: `tj3_03_intro.png`, `tj3_06_intro_end.png`, `tj5_09_tut3.png`
- Rương miễn phí: `tj3_23_box.png` (Tenten), `tj3_26_box2.png` (Naruto) — HUD vàng/KC không đổi
- Ải 1-1..1-5: `tj3_30_stage.png` (đội hình) → `tj3_37_result3.png` (3 sao +500×3) → `tj3_75_back.png` (HUD 1.003.060, trần 62)
  → `tj3_93_r14.png` (+560×3) → `tj3_98_r15c.png` (+580×3); auto: `tj3_34_auto.png`, `tj3_70_fight12.png`
- Ninja: `tj6_02_detail.png` (Tenten Lv4, "equip" chữ Anh), `tj6_03_levelup.png` (sách 1/1/0, "Tăng Cấp Nhanh" tràn nút),
  `tj6_05_book2.png` (bấm sách không có phản hồi), `tj3_46_equip.png` → `tj3_47_learned.png` (Chiến lực 166→178)
- Túi: `tj3_59_bag.png` (Toàn bộ), `tj3_61_tieuhao.png` (Tiêu hao)
- Hoạt động: `tj4_09_events.png`, `tj4_11_events_other.png`; Điểm danh: `tj4_06_signin.png`
- Shop KC→vàng: `tj4_02_shopgold.png` (Mua 10000 vàng / 10 KC, lượt 0/60) → `tj4_04_bought2.png` (lượt 1/60, HUD không đổi)
- Càn quét: `tj3_99_s11info.png` (Thẻ càn quét 0) → `tj4_00_sweep.png` (popup 5 KC, chữ lỗi) → `tj4_01_sweep2.png` (Lần 1: EXP 6, 500 vàng)
- Mạng/kết nối lại: `tj3_87_state.png` → `tj3_89_retry2.png`
- Tutorial kẹt (blocker): `tj5_14_stage11.png`, `tj5_16_select.png`, `tj5_17_start.png`

## Chưa làm / nghi ngờ

- **Không đạt cấp 20+ trong một phiên**: 1 exp đội/1 thể lực, cần 6.995 exp để lên cấp 30 (`level.upg_exp`),
  trong khi một phiên có ~60 (trần) + 17 lượt ramen (chặn theo VIP 8, `goods2` 1001 dòng 18 cần VIP 9)
  ⇒ **Tranh Bá/Bang hội (LV30), Học viện/Lôi đài (LV52), Tháp (LV60), Liên server (LV70) chưa vào thử được**.
  Cần người dùng quyết: (a) cho phép GM tăng cấp đội để test mốc cao, hoặc (b) chấp nhận kiểm bằng config.
  Mốc đã kiểm: **5** (ải Tinh Anh), **10** (Đấu trường + ải Anh Hùng), **14** (Vòng quay), **15** (Shop).
- **Chat / Bạn bè / Cài đặt / Nhiệm vụ ngày / Đấu trường / Kho báu** bằng click: chưa mở được trong phiên này
  (phiên trình duyệt bị mất kết nối giữa chừng + hết thời gian); đấu trường đã kiểm bằng WS (`journey.js` bước 8 PASS).
- **Nghi vấn chưa xác định**: (a) đóng/mở side menu đôi khi "nuốt" click đầu (thấy 3 lần); (b) toạ độ `/ui`
  của nhãn trong popup lệch vài chục px so với vị trí vẽ (phải bấm theo ảnh) — có thể do popup scale; cần kiểm riêng.
- **#105 là blocker mới phát sinh sau T4a** (T4a đổi bộ ninja khởi đầu thành 4 người): báo ngay cho người dùng,
  vì tài khoản mới **không chơi tiếp được** nếu rơi vào bước này. Đã tái hiện **1 lần** trên tài khoản
  `tj2_p2_184411` (chưa chạy lại lần 2 vì mỗi lần tái hiện tốn ~15 phút click thật) — cần người review xác nhận
  bằng một tài khoản mới trước khi coi là lỗi 100%.

## Review (Claude, 2026-10-31)
ĐẠT (giai đoạn 1+2, chỉ công cụ + docs). journey 34/1 (FAIL = #17), multi 51/51, grind tới cấp 18. Bug mới #105–#111 giao T4b sửa.
