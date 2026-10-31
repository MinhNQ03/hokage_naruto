# Tài khoản mới, đăng nhập, đổi tên — đặc tả

Nguồn sự thật: `work/decoded/res_vn/res/ConfigData.json` (bảng `global_var`, `level`, `player_head`, `box_drop`),
code client `work/client/src`, và ảnh game thật `work/tools/reference/`. Số nào không có trong config thì ghi rõ.

## Lối vào
- **Đăng nhập**: `InitScene` → `LogoScene` → HTTP `POST /auth` (`work/server/index.js:29`) → WS `Login`
  (`work/client/src/modules/login/LoginLogic.js:238`).
- **Chuỗi khởi động sau Login** (client gửi tuần tự, mỗi lệnh chỉ gửi khi lệnh trước xong):
  `PlayerInfo` → `BagInfo` → `GetSecrets` → `ChapterInfo` → `GetHeros` → `BeastInfo`
  (`LoginLogic.js:268, 298, 315, 411, 478`), kèm `Time` (`LoginLogic.js:527`).
- **Tài khoản mới / tutorial**: `GetLastGuide` trả `lastGuideId = 0` → client mở scene `NewChapter`
  (intro phim) (`LoginLogic.js:203-217`); các bước guide 0→18 xem mục “Tutorial”.
- **Đổi tên**: `CreateRoleView` mở từ khung tên trên màn chính (`modules/aboard/AboardView.js:171`), từ
  màn đấu trường (`modules/pk/PkView.js:283`), từ chat (`modules/chat/ChatWorldView.js:167`).
  Điều kiện: tên rỗng (tài khoản mới) → đặt tên **miễn phí**; đã có tên → hiện hộp xác nhận tốn phí
  (`CreateRoleView.js:78-84`).
- **Avatar / khung avatar**: `ChangeIcon`, `ChangeFrame` (`mainCtrl/Command.js:34-35`); id avatar tra bảng
  `player_head` (`icon_id` ↔ `hero_id`, dòng 1: icon_id 10010 = hero 10010).

## Lệnh & listener
| Lệnh | params | client gửi (file:dòng) | field reply client đọc (file:dòng) |
|---|---|---|---|
| `Login` | [userId, sessionKey, playerId] | LoginLogic.js:238 | `player_id` (mock index.js:93) |
| `PlayerInfo` | [] | LoginLogic.js:526 | `player.id/user_id/user_name/platform/create_time/last_signin_time/last_signin_ip`, `player_attr.*` (`Player.js:292-330`) |
| `BagInfo` | [] | LoginLogic.js:268 | `items[]`, `equip[]`, `ninja_tools[]` (`LoginLogic.js:279-293`) |
| `GetSecrets` | [] | LoginLogic.js:298 | `secrets[]` (`LoginLogic.js:306`) |
| `GetHeros` | [] | LoginLogic.js:411 | `heros` (map id→record) |
| `BeastInfo` | [] | LoginLogic.js:478 | `beasts` (xem `beast.md`) |
| `Time` | [] | LoginLogic.js:527 | `time` (giây), `offset` (giây múi giờ) |
| `GetLastGuide` | [] | GameGuide.js:368 | `lastGuideId` (`GameGuide.js:356`) |
| `SetLastGuide` | [step] | GameGuide.js:389 | chỉ cần không lỗi (`GameGuide.js:377-387`) |
| `CreateRole` | [newName] | CreateRoleView.js:117 | chỉ cần không lỗi; tên mới phải về qua push `PlayerAttr` (`Player.js:307`) |
| `ChangeIcon` | [iconId] | (avatar) | `{}` |
| `ChangeFrame` | [frameId] | (khung) | `{}` |
| `MessageInfo` | [] | MailView.js:68,139 | `messages[]` (`MailView.js:47-66`) |
| `ReadMessage` | [messageId] | MailReward.js:624 | chỉ cần không lỗi |

`player_attr` là gói duy nhất nuôi HUD: đọc `team_name, team_lv, team_exp, vip_lv, vip_exp, gold, stone, sp,
arena_point, group_point, cs_group_point, ninja_point, dark_arena_point, cs_dark_arena_point, icon,
had_recharge_gift, card_time, is_card_forever` (`Player.js:300-330`). Server thật đẩy lại gói này sau mọi
lệnh làm đổi số.

## Quy tắc
### 1. Trạng thái tài khoản mới (bảng `global_var`, cột `v_string`)
| Khoá | Giá trị | Nghĩa (remark gốc) |
|---|---|---|
| `INIT_GOLD` | `1000000` | vàng khởi đầu |
| `INIT_STONE` | `10000` | kim cương khởi đầu |
| `INIT_VIP` | `8` | VIP khởi đầu (bản test tặng VIP) |
| `INIT_HEROS` | `10070` | ninja khởi đầu (một id) — **mock T4a không dùng**: ảnh game thật chỉ có Naruto/Sasuke/Sakura (xem dưới) |
| `INIT_EQUIPS` | `20001,20002,20003,20004,20005,20008` | 6 nhẫn thuật khởi đầu, mỗi id 1 cái |
| `INIT_ITEMS` | *(rỗng)* | không có vật phẩm tiêu hao khởi đầu |
| `CHANGE_NAME_COST_STONE` | `100` | “改名字要花的钻石” — đổi tên tốn 100 kim cương |

- `team_lv` khởi đầu = 1, `team_exp` = 0; thể lực khởi đầu = `level[1].init_sp` = **60** (bảng `level`, cột
  `init_sp`; xem `team_level.md`).
- Bảng **không** có chỗ nào khai báo ninja/vật phẩm khởi đầu khác. Theo config, ba ninja đầu tiên sẽ đến
  từ `INIT_HEROS` (1) + 2 lượt mở rương miễn phí đầu tiên ở tutorial; nhưng ảnh game thật cho thấy người
  chơi mới đã có sẵn **Naruto (10020), Sasuke (10030), Sakura (10040) Lv.1** ngay từ màn Ninja đầu tiên,
  nên từ T4a trạng thái khởi đầu theo ảnh (xem “Kỳ vọng cho tài khoản mới”).
  `box_drop[box_id=50013]` chỉ có 1 dòng: `type=3` (hero) `item_id=10250` (Tenten); `box_drop[box_id=50023]`
  chỉ có 1 dòng: `type=3`, `item_id=10020` (Naruto). Hai rương này là `FIRST_BRONZE_BOX_ID=50013`,
  `FIRST_GOLD_BOX_ID=50023` (`global_var`), mở miễn phí (`box.price_type=2`, `open_price=0`).
  → Tài khoản mới đi hết 2 bước guide “miễn phí nhận 1” có đúng **3 ninja** (10070, 10250, 10020), vừa đủ
  cho bước guide “chọn ninja xuất chiến” (chọn 3 thẻ).
- **Khác game thật (ảnh tham chiếu `work/tools/reference/real_ninja_list.png`, `real_bag_all.png`)**:
  game thật đầu game có Naruto/Sasuke/Sakura (và Danzo sau rương đầu), túi có thêm sách EXP ×2, 1 vật phẩm ×2,
  1 vật phẩm tím ×31, 12 ô nhẫn thuật ×30. Không bảng config nào trong `ConfigData.json` khai báo các món này
  (`INIT_ITEMS` rỗng) → phần đó do server thật phát, không suy ra được từ config. Xem `playtest_log.md` #21/#22.

### 2. Đổi tên
- Tên rỗng → đặt miễn phí (`CreateRoleView.js:78-80`).
- Đã có tên → xác nhận rồi mới gửi, tốn `CHANGE_NAME_COST_STONE` = **100** kim cương (`global_var`).
- Tên bị lọc emoji trước khi gửi (`CreateRoleView.js:116`), không được rỗng
  (`CreateRoleView.js:73-76` — `LANSTR.CreateRoleView_notnull`).
- Guard phía server (mã lỗi client): `TEAM_NAME_VAILD` 12000 “tên chứa ký tự cấm”, `TEAM_NAME_EXISTS` 12001
  “tên trùng”, `GOLD_NOT_ENOUGH` 12002 (`Command.js:355-357`).
- Thành công → HUD đổi tên mà không cần tải lại: client chỉ dispatch `updatePlayTeamName`
  (`CreateRoleView.js:110`) và đọc lại `gamePlayer.team_name`, nên **server phải đẩy `PlayerAttr` có
  `team_name` mới** (server mock đẩy `PlayerAttr` khi attr đổi — `work/server/index.js:111-116`).

### 3. Tutorial (guide) — các bước và phần thưởng
`GameGuide.js:64-66` (bước lớn) + `GameGuide.js:180-330` (bước nhỏ). Bước nhỏ:
`0` bấm rương đồng (青铜宝箱) · `1`,`2` “miễn phí nhận 1” (2 lượt rương đầu) · `3` bấm ải 1 · `4` bấm bắt đầu ·
`5`,`6`,`7` chọn ninja xuất chiến (3 thẻ) · `8` bấm xuất chiến · `9` bấm nút Ninja · `10` chọn ninja đầu ·
`11` bấm ô trang bị 1 · `12` bấm trang bị (học/mặc) · `13` bấm nút Thành tựu · `14` “nhận thưởng đi” (thành tựu) ·
`15` nút Ninja · `16` chọn ninja · `17` nút Kỹ năng · `18` bấm dấu + để nâng kỹ năng.
- Phần thưởng tutorial **không** nằm trong config: chỉ có 2 lượt rương miễn phí (mục 1); bước 14 là nhận
  thưởng thành tựu (bảng `achievement`, thuộc TSb).
- Bước guide lưu ở server (`SetLastGuide [step]`, `GameGuide.js:389`), đọc lại khi vào game
  (`GetLastGuide` → `lastGuideId`). Nếu server không trả `lastGuideId`, client rơi về localStorage
  (`GameGuide.js:357-361`).
- Guide chặn thao tác ngoài vùng sáng: `MaskLayer(..., swallow=true)` cho hầu hết bước
  (`GameGuide.js:180-330`) — người chơi mới không bấm được nút khác khi guide đang chỉ.

### 4. Thư (MessageInfo)
- Client render danh sách thư + quà trong thư, nhận bằng `ReadMessage [id]` (`MailReward.js:607-625`).
- **Không có bảng config thư** trong `ConfigData.json` (không có key `mail`/`message`). Nội dung “thư tân thủ”
  do server phát; mock tự đặt (xem “Hiện trạng mock”).
- Quà trong thư dùng cùng bảng kiểu phần thưởng với rương: `type` theo `BOXDROPTYPE_*`
  (`baseConfig/ConfigBoxDrop.js:7-19`): 1 item, 2 equip, 3 hero, 4 gold, 5 stone(coin), 6 soul, 7 chip,
  8 ninja_point, 9 arena_point, 10 sp, 11 dark_arena_point, 12 vip exp, 13 ninja tool.

## Hiệu ứng phụ
- Đổi tên / đặt tên: không tăng nhiệm vụ; SDK native gửi lại tên nhân vật (`CreateRoleView.js:104-106`,
  `SdkManager.js:36`).
- Nhận thư: có thể là nguồn vàng/kim cương/vật phẩm (mục 4); client cập nhật túi + HUD qua push
  `Item`/`PlayerAttr`.
- Tutorial: bước 14 là thành tựu (TSb), bước 11-12 là trang bị (`equip.md`), bước 17-18 là kỹ năng
  (`hero_growth.md`).

## Kỳ vọng cho tài khoản mới
MỌI tài khoản mới giống hệt nhau (T4a, một nguồn dữ liệu: `work/server/data/starter.json`, sinh từ bảng so
ảnh `work/tools/reports/T4a/starter_match.json` bằng `work/tools/spec/starter_build.py`; oracle
`newAccountState()` đọc cùng file):
- `team_lv=1`, `team_exp=0`, `vip_lv=8`, `vip_exp=0`, `gold=1.000.000`, `stone=10.000`, `sp=60` (/60),
  tên **rỗng** (chưa đặt) → lần đổi tên đầu miễn phí, lần sau tốn `CHANGE_NAME_COST_STONE` = 100 kim cương.
- Ninja (ảnh `real_ninja_list.png`): `10020` Naruto, `10030` Sasuke, `10040` Sakura — đều Lv.1, exp 0,
  quality thấp nhất của từng ninja trong `hero_quality` (= 1).
- Túi (ảnh `real_bag_all.png`, id xác định bằng so icon từng ô — `starter_match.json`): 2 sách EXP
  `10010` Thiên Đường ×1 + `10020` Động Lực ×1; `30601` Thể-Senpuu (Mảnh) ×2; 12 ô nhẫn thuật ×30 =
  `20002..20008`, `20101..20105`.
- Một ô trong ảnh **chưa xác định được id** (ô 4 hàng 1: "quả cầu/linh hồn tím" ×31) — ghi trong
  `starter.json.unverified`, không đưa vào loadout (không đoán id); xem `playtest_log.md` #22.
- Avatar mặc định = ninja đầu tiên (`icon = 10020`, id avatar là id ninja, bảng `player_head`).
- Ô "×2" đã xác định (`30601`, mảnh quality 3 = khung xanh); ô "×31" (tím) chưa kết luận được từ ảnh.
- Tutorial ở bước 0 (intro) → 2 lượt rương miễn phí ở tutorial vẫn chạy (config `box_drop` 50013/50023:
  `10250` Tenten, `10020` Naruto → Naruto trùng nên thành 10 hồn).

## Công thức cho oracle.js
- `newAccountState()` → `{ team_lv: 1, team_exp: 0, vip_lv: Number(GV.INIT_VIP), gold: Number(GV.INIT_GOLD),
  stone: Number(GV.INIT_STONE), sp: level[1].init_sp, heroes: STARTER_HEROES, equips: starterArts() 30 cái
  mỗi id, items: STARTER_ITEMS }` (nguồn: `global_var.INIT_*` + `level.init_sp` cho tiền/cấp/thể lực;
  ảnh game thật cho ninja/sách/nhẫn thuật). `STARTER_HEROES`, `STARTER_ITEMS`, `STARTER_ART_AMOUNT`,
  `starterArts()` được export để test dùng chung.
- `renameCost(currentName)` → `0` nếu tên rỗng, ngược lại `Number(GV.CHANGE_NAME_COST_STONE)` = 100.
- `firstBoxHeroes()` → `[10250, 10020]` (dòng `box_drop` duy nhất của box 50013/50023).

Lệnh đã dùng:
```bash
cd work/decoded/res_vn/res && python3 -c "
import json;d=json.load(open('ConfigData.json'))
for r in d['global_var']:
    if r['k'] in ('INIT_EQUIPS','INIT_GOLD','INIT_HEROS','INIT_ITEMS','INIT_STONE','INIT_VIP','CHANGE_NAME_COST_STONE') or r['k'].startswith('FIRST_'):
        print(r['k'], r['v_string'])"
cd work/decoded/res_vn/res && python3 -c "
import json;d=json.load(open('ConfigData.json'))
for bid in (50013,50023):
    print(bid, [(r['type'],r['item_id'],r['weight']) for r in d['box_drop'] if r['box_id']==bid])"
```

## Hiện trạng mock
| Lệnh | handler (file:dòng) | đúng/sai so với đặc tả | ghi chú |
|---|---|---|---|
| `Login` | `work/server/rpc_handlers.js:9` | đúng | trả `player_id` |
| `PlayerInfo` | `rpc_handlers.js:13` → `index.js` (state.player/attr) | đúng (chỉ thiếu field nào client không đọc) | `player_attr` đủ field `Player.js:300-330` trừ `best_rank`, `start_time`, `skillPoint` |
| `BagInfo` | `handlers/z_seed_heroes.js:53` | đúng | trả `items`, `equip`, `ninja_tools` |
| `GetHeros` | `handlers/z_seed_heroes.js:47` | đúng | map id→record |
| `GetSecrets` | `rpc_handlers.js:15` | đúng | `secrets: []` |
| `GetLastGuide`/`SetLastGuide` | `handlers/z_seed_rest.js:15-16` | đúng (lưu trong RAM, mất khi restart) | trả `lastGuideId` |
| `CreateRole` | `handlers/g1.js:48` (`ok()`) | **sai** | không đổi `team_name`, không trừ 100 kim cương → playtest “không đổi tên được” |
| Tài khoản mới | `state.js` `makeState()` + `STARTER_*` | **đúng** (T4a) | `team_name` rỗng (đặt tên lần đầu miễn phí); ninja/sách/nhẫn thuật theo ảnh game thật; mọi tài khoản giống hệt nhau |
| `CreateRole` | `handlers/zzz_profile.js` | **đúng** (T4a #25) | đổi `team_name` + push `PlayerAttr`, miễn phí lần đầu/100 KC lần sau, chặn 12000/12001/12002 |
| `ChangeIcon` | `handlers/zzz_profile.js:49-54` | **đúng một phần** (T4c): đổi `attr.icon` + push `PlayerAttr` | **chưa kiểm quyền sở hữu**: id không có trong `player_head` (vd `99999`) vẫn nhận. Client tự kiểm bằng `MainScene.checkPlayerHead:1354-1398` (`type1` = có ninja `hero_id`, `type2` = quality ≥ `QUALITY_JUEXING` 12, `type3` = có vật phẩm) — server nên là nguồn sự thật (việc còn lại, xem `reports/T4c.md` mục "Chưa làm") |
| `ChangeFrame` | `handlers/zzz_profile.js:55-60` | đúng dạng | chỉ nhận khung CÓ trong config (`item_type 10`), **chưa kiểm sở hữu** khung (client `SelectFrameView.js:26` chỉ hiện khung trong `avatar_frame_ids`) |
| `GetPlayerId` | `handlers/z_seed_chapters.js:25` | **đúng** (T4c) | trả id nhân vật thật (trước là hằng số 1 cho mọi tài khoản) |
| `MessageInfo`/`ReadMessage` | `handlers/zz_events.js:97-107,187-195` | **sai** (bug #26) | thư tân thủ do mock tự bịa (config không có bảng thư). Mock khai quà theo numbering *ActiveItem* (`type 3` = vàng, `type 4` = kim cương, `zz_events.js:10,19`), nhưng client vẽ quà trong thư theo `BOXDROPTYPE_*` (`MailReward.js:249-283`: 3 = ninja, 4 = vàng, 5 = kim cương) → thư hiện "ninja id 0 ×1.000.000" và "1.000 vàng" trong khi `ReadMessage` thật sự cộng 1.000.000 vàng + 1.000 kim cương lên trên `INIT_*` |
| `Time` | `rpc_handlers.js:11` | đúng | `time` + `offset` |
