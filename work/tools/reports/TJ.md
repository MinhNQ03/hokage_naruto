# TJ — Hành trình người chơi mới (giai đoạn 1: khảo sát + công cụ, KHÔNG sửa server/client)

Nhánh: `task/TJ-journey`   Commits: `7242e01` (công cụ + bug TJ giai đoạn 1 + báo cáo), `9127ea7` (màn Hoạt động)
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
