# T4b — Sửa lỗi TJ (#105–#111), mỗi bug theo LOẠI
Nhánh: `task/T4b-journey-bugs` (tách từ `master`)   Commits: `909f52c` (điểm danh), `bdf94e9` (Set cờ hướng dẫn), `0774fc4` (mask đội hình), `a90f5d1` (nối lại socket), `234c712` (sách EXP), `579a910` (popup lên cấp), `e9bdf68` (âm thanh thiếu file), `fc4fb07` (chữ Trung), `712a986` (regress + công cụ), báo cáo: commit cuối.

Môi trường riêng (không đụng 8899/8890/8080 của người dùng): mock `MOCK_PORT=8908`,
`PGDATABASE=ninja_test PGOPTIONS="-c search_path=j12,public"`, client tĩnh riêng cổng **8088**
(`work/tools/static_client.js` — client hard-code `127.0.0.1:8899` trong `main.js`, server này phục vụ
đúng thư mục `work/client` nhưng thay chuỗi đó bằng cổng mock riêng), Chrome của `player.js` cổng **9336**.

## Đã làm

| # | Nguyên nhân gốc (file:dòng) | Cách sửa (file:dòng) |
|---|---|---|
| **105** (blocker) | Màn đội hình ải 50011 tạo **hai** mask hướng dẫn: `continueStep(5, btn_guide)` (`FightEmbattleView.js:189-193`) và `onGuideToEmbattle` (`GameGuide.js:509`) gọi từ `toGuide()`; `toGuide` chờ trả lời `Get` nên mask thứ hai hiện **sau** và ghi đè `gameGuide.mask` ⇒ mask thứ nhất mồ côi, không ai xoá. Hai mask `swallowTouches` lẫn nhau (mỗi mask nuốt mọi click ngoài cửa sổ của nó) ⇒ **mọi** click đều bị nuốt, guide đứng ở 5. Thêm nữa cờ `addEmbattle` không bao giờ được lưu vì handler `Set` là no-op (`rpc_handlers.js:17`) nên mask thứ hai hiện lại mỗi lần vào | `FightEmbattleView.js:183-196` (ải 50011 + bước 5 ⇒ KHÔNG gọi `toGuide`, chỉ một mask đi 5→6→7→8 theo thẻ vừa chọn), `GameGuide.js:515-517` (`deleteMaskLayer()` trước khi tạo mask mới — chống mask mồ côi ở mọi màn), `zz_events.js:221-229` (`Set` ghi vào `keyValues()` của nhân vật) |
| **106** | `UpgradeView.js:179-224`: listener dùng sách EXP gắn **chỉ** cho ô đầu `expBookBtn[EXPITEM.EXP_1]` và tính vùng bấm theo offset `(index-1)*120` *trong node đó* ⇒ ô sách 2/3 không có listener → bấm không có gì xảy ra, im lặng | `UpgradeView.js:179-205` (id lấy từ `node.tag`, kiểm số lượng, báo `Đã hết sách EXP`), `:223-227` (gắn `useExpItem.clone()` cho **từng** ô) |
| **107** | `LoginLogic.reLogin` (`LoginLogic.js:18-86`) chỉ gửi lại `Login`, không lặp chuỗi `PlayerInfo → BagInfo → …`; mock chỉ đẩy `PlayerAttr` khi socket đã gửi `PlayerInfo` (`index.js` `ws._ready`) ⇒ socket nối lại **không bao giờ** nhận push ⇒ HUD/túi đứng ở số cũ | `index.js:280-292` (`sendFullState`: PlayerAttr + Item + Equip + NinjaTool + Hero khi Login lần hai của cùng nhân vật), `index.js:272-277` (bỏ điều kiện `ws._ready`), `state.js:234-241` (`markPlayed/hasPlayed`) |
| **108** | `Player.js:89-98` hoãn popup lên cấp bằng `juggler.delayCall(..., 6)` khi `isFighting`, nhưng `FightScene.onExit` gọi `juggler.purge()` (`FightScene.js:1723`) ⇒ delayed call bị xoá, popup `TeamLevelUpView` không bao giờ hiện | `Player.js:88-96` (ghi `pendingLevelUp` thay vì hẹn giờ) + `Player.js:216-230` (`showPendingLevelUp`) + `MainScene.js:216-218` (gọi khi làng dựng xong) |
| **109** | `SoundManager.playEffect` (`Sound.js:77`) cho engine nạp âm thanh dựng theo id; 72/125 hero NPC trong `chapter_npc` không có `res/deadSound/dead_<id>.*` ⇒ web thử 5 định dạng = 5 request 404 + `EncodingError`/`NotSupportedError` mỗi lần đơn vị chết | `Sound.js:15-52` (dò file bằng HEAD, nhớ theo path, thiếu thì bỏ qua; native không có `fetch` ⇒ như cũ), `Sound.js:96-100` / `:108-112` (gọi `fileReady` trước khi nạp) |
| **110** | Nhãn "确认密码" ở form đăng ký là **ảnh** trong atlas `landing.png` (`LogoScene.js:261` dùng `LandingRes.sure_txt`; atlas nằm ở `work/decoded` nên không sửa được) + 6 chuỗi Hán khác lộ ra UI | `LogoScene.js:259-263` (vẽ label "Xác nhận:"), `SdkManager.js:36,119`, `war/CrossUnionWarView.js:68,75,769,775`, `expedition/ExpeditionMain.js:741` |
| **17/#111** | `zz_events.js:26-30`: `signIn()` khởi tạo `days = [1..hôm nay-1]` cho MỌI tài khoản ⇒ tài khoản mới "Tích lũy 30 ngày", tô nhận hết ô đã qua; `:123-130` trao thưởng theo **ngày dương lịch** thay vì số lần | `zz_events.js:25-41` (days rỗng + reset khi đổi tháng), `:122-141` (thưởng dòng `day = số lần`, nhân đôi theo `twice_drop_vip_lv`) |

## Loại lỗi

**Loại 1 — "hướng dẫn/mask trên màn nuốt click, người chơi kẹt"** (#105). Tầng: mask client (số lượng,
cửa sổ, vòng đời) · cờ hướng dẫn ở server (`Get`/`Set`) · dữ liệu hướng dẫn theo ải.

| Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|
| ải 50011 bước 5: 2 mask cùng lúc | client `FightEmbattleView`/`GameGuide` | **sai** → sửa | ảnh `t4b_21_lineup.png` (2 bàn tay, click thẻ không ăn) vs `t4b_32_lineup_fixed.png` (1 mask) |
| mask cũ mồ côi khi `this.mask` bị ghi đè (mọi nơi tạo mask) | client `GameGuide.onGuideToEmbattle` | **sai** → sửa (`deleteMaskLayer`) | `GameGuide.js:515` |
| cờ `addEmbattle` không lưu được | server `Set` | **sai** → sửa | `t4b_guide_vars.js` |
| các cờ khác client ghi (`enterFight`, `releaseSkill`, `callHero`, `openChat`, `openGroupFight`, `LAST_RECHARGE_TIME`) | server `Set`/`Get` | **sai** (cùng lỗi) → sửa | `t4b_guide_vars.js` (lưu đủ 6 khoá) |
| mask của `onGuideToPk`/`onGuideToElite` (cửa sổ full màn) | client | đúng (không chặn click, không cần sửa) | đọc `GameGuide.js:530-560` |
| `GetLastGuide`/`SetLastGuide` theo nhân vật | server `state.js` | đúng (đã đúng từ T4a) | `t4b_guide_vars.js` |

**Loại 2 — "nút/màn không phản ứng vì thiếu push/field hoặc listener không gắn"** (#106, #108).

| Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|
| 3 ô sách EXP: chỉ ô 1 có listener | client `UpgradeView` | **sai** → sửa | code + ảnh `reports/TJ/tj6_04_useBook.png` |
| bấm sách khi số lượng 0: im lặng | client `UpgradeView` | **sai** → sửa (toast) | code |
| "Tăng Cấp Nhanh" (`OneceupgradeLevel`) gửi `UseItem` | client `UpgradeView:460-500` | đúng (không sửa) | đọc code |
| popup lên cấp sau trận | client `Player` + `MainScene` | **sai** → sửa | `juggler.purge()` ở `FightScene.js:1723` |
| `PlayerAttr` sau trận có được đẩy (điều kiện để popup chạy) | server `index.js` | đúng (đẩy sau mỗi lần attr đổi) | `t4b_reconnect.js` |
| mọi listener `PlayerAttr` khác (HUD, AboardView, SkillItem) | client | đúng (dạng gói `data` = attr, từ T1c) | `t1c_player_attr.js` (regress) |

**Loại 3 — "nối lại socket không đồng bộ state"** (#107).

| Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|
| Login lần hai (Thử lại): PlayerAttr | server `index.js` | **sai** → sửa | `t4b_reconnect.js` |
| Login lần hai: Item/Equip/NinjaTool/Hero (túi, trang bị, ninja) | server `index.js` | **sai** (cùng lỗi) → sửa | `t4b_reconnect.js` (Item ×3, Equip ×12, Hero ×3) |
| push `PlayerAttr` sau mỗi lệnh khi socket nối lại | server `index.js` (`ws._ready`) | **sai** → sửa | `t4b_reconnect.js` |
| tự động nối lại (`Game.autoReconnect`) | client `Game.js:325-355` | đúng (cùng đường Login) | đọc code |
| state mà client chỉ lấy qua chuỗi PlayerInfo→BagInfo→GetSecrets | client `LoginLogic.initPlayerStart` | không gửi lại khi nối lại (giới hạn, ghi ở "Chưa làm") | `LoginLogic.js:18-86` |

**Loại 4 — "điểm danh sai số/ngày"** (#17/#111).

| Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|
| tài khoản mới: số lần = 0 | server `SignInInfo` | **sai** → sửa | `t4b_signin.js` |
| thưởng theo số lần (dòng `day = count+1`) | server `SignIn` | **sai** → sửa | `t4b_signin.js` (KC +100 = dòng day 1) |
| nhân đôi VIP | server `SignIn` | **sai** → sửa | đọc `diem_danh.md` + config `twice_drop_vip_lv` |
| reset theo tháng | server `signIn()` | **sai** → sửa | code |
| tự điểm danh khi mở màn | client `SignInView.js:55-60` | đúng (thiết kế game) | `diem_danh.md` mục 9 |

**Loại 5 — "chữ người chơi thấy bị tiếng Trung/không dịch"** (#110).

| Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|
| "确认密码" form đăng ký | ảnh atlas → phải vẽ label | **sai** → sửa | `t4b_40_signup_after.png` |
| 6 literal Hán trong src lộ ra UI | client src | **sai** → sửa | `scan_chinese.py` (0 mục mới) |
| `res/language/vn.json` | language pack | đúng (0 giá trị có chữ Hán) | `scan_chinese.py` |
| tên ngôn ngữ "中文简体/中文繁體", lỗi nội bộ dragonBones | client | cố ý giữ (baseline có lý do) | `chinese_baseline.json` |

**Loại 6 — "tải âm thanh/ảnh theo id mà file không có → 404 + exception"** (#109).

| Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|
| 72/125 hero NPC thiếu `deadSound` | dữ liệu + client | **sai** → sửa (client bỏ qua) | `scan_audio_assets.js` |
| gọi thẳng `cc.audioEngine.*` ngoài `SoundManager` | client src | đúng (0 chỗ) | `scan_audio_assets.js` |
| `playMusic`/`playEffect` trên web | client `Sound.js` | **sai** → sửa | `scan_audio_assets.js` (canh có guard) |

## Bằng chứng

**Test WS chạy lại được** (`exit 0` = PASS):
```bash
MOCK_PORT=8908 node work/tools/tests/t4b_guide_vars.js   # 10/10 PASS  (#105 phần server)
MOCK_PORT=8908 node work/tools/tests/t4b_reconnect.js    # 15/15 PASS  (#107)
MOCK_PORT=8908 node work/tools/tests/t4b_signin.js      #  7/7  PASS  (#17/#111)
MOCK_PORT=8908 node work/tools/journey/journey.js        # 35/35 PASS  (trước: 34/1, FAIL = #17)
MOCK_PORT=8908 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j12,public" \
  node work/tools/journey/multi.js                       # 51/51 PASS  (N=5 song song + ledger)
python3 work/tools/scan_chinese.py                       # 0 mục MỚI (#110)
node work/tools/scan_audio_assets.js                     # PASS, INFO: 125 NPC / 53 file / thiếu 72 (#109)
```
3–5 dòng cuối, thật:
```
# t4b_reconnect.js
PASS  nối lại: có push PlayerAttr (Login,PlayerAttr,Item,Item,Item,Equip…)
PASS  nối lại: PlayerAttr mang ĐÚNG vàng hiện tại 1010000 (kỳ vọng 1010000)
PASS  nối lại: đẩy lại túi (Item ×3) · trang bị (Equip ×12) · ninja (Hero ×3)
PASS  sau nối lại: có push PlayerAttr, vàng 1030000 > 1010000
# PASS
```
```
# t4b_signin.js
PASS  tài khoản mới: 0 lần điểm danh (thực tế 0)
PASS  thưởng dòng day=1: KC +100 (kỳ vọng +100)
PASS  sau 1 lần: days = [31] (hôm nay 31)
PASS  điểm danh lần 2 trong ngày bị từ chối: Hôm nay đã điểm danh rồi
# PASS
```
```
# journey.js
# 35/35 PASS, 0 FAIL
```
**Regress (bước mới: `scan_chinese`, `scan_audio_assets`, `journey`, `multi` + 3 test T4b):**
```
PASS   scan_chinese       # 3 mục (3 đã có trong baseline, 0 MỚI)
PASS   scan_audio_assets  INFO 125 hero NPC trong chapter_npc, 53 file deadSound, THIẾU 72
PASS   journey            35/35 PASS
PASS   multi              51/51 PASS (N=5 song song + ledger)
PASS   test:t4b_guide_vars.js / t4b_reconnect.js / t4b_signin.js
PASS: 54   FAIL: 0          (work/tools/reports/T4b/regress3.log, exit 0)
```

**Click thật trên tài khoản mới** (`player.js` 9336 + client riêng 8088 + mock 8908):
- #105 **trước khi sửa** (tái hiện được, đúng như playtest TJ): `t4b_21_lineup.png` — 2 bàn tay hướng dẫn,
  bấm thẻ Naruto **không** hiện ✔ (`t4b_22_clickNaruto.png`), bấm thẻ Sasuke chỉ làm mất 1 mask
  (`t4b_23_clickSasuke.png`), phải bấm Naruto lần 2 mới chọn được (`t4b_24_clickNaruto2.png`) và mask
  còn lại nằm chết trên màn (đo bằng `/eval`: 2 mask `(195,475)` + `(325,475)`).
  → Log tái hiện: `work/tools/reports/T4b/run0.log` (vòng 0–30).
- #105 **sau khi sửa**: `t4b_32_lineup_fixed.png` — **một** mask `Chọn Ninja xuất chiến`; bấm theo bàn tay
  lần lượt 3 thẻ → mask nhảy sang thẻ kế (log `run0.log`: `(248,124) → (382,124) → (516,124)`) → mask
  `Nhấp xuất chiến` → vào trận → **thắng 3 sao** (`t4b_33_fight.png`, `t4b_35_fight2.png`: "Lần đầu qua ải
  3 sao nhận Vàng x 3", +500×3) → guide 6 → 7 (menu → Ninja → ô trang bị) như thiết kế.
- #110: `t4b_01_signup.png` (chữ Trung) → `t4b_40_signup_after.png` ("Xác nhận:").
- #109: log `/log` của Chrome trong trận trước khi sửa có `HTTP 404 …/deadSound/dead_15201.mp3|ogg|wav|mp4|m4a`
  + `EXCEPTION EncodingError` / `NotSupportedError` (ghi trong `run0.log`); sau khi sửa, `scan_audio_assets.js`
  chứng minh mọi tiếng động đi qua `SoundManager.fileReady` (một cửa duy nhất).

Ảnh trong `work/tools/reports/T4b/` (trước/sau): `t4b_01_signup.png` / `t4b_40_signup_after.png`,
`t4b_21_lineup.png` (2 mask, kẹt) / `t4b_32_lineup_fixed.png` (1 mask, chơi được),
`t4b_22_clickNaruto.png` / `t4b_24_clickNaruto2.png`, `t4b_33_fight.png`, `t4b_35_fight2.png`,
`t4b_38_upgrade.png` (màn Tăng cấp: 3 ô sách 1/1/0 — ảnh của lỗi #106 trước khi sửa),
`run0.log`, `regress3.log`, `journey_try.log`, `multi_try2.log`.

## Sau khi kéo master (`git pull --no-rebase main master`, bắt buộc trước khi kết thúc)

Master đã có T5c + T3q4 nên xung đột ở `CLAUDE.md`, `server/state.js`, `server/handlers/zz_events.js`
và 5 test `tests/t7b_*.js`. Cách gộp:
- `zz_events.js`, `state.js`: lấy bản **master** (T3q4 đã sửa điểm danh cùng kết luận: `days` rỗng +
  thưởng dòng `count+1` + nhân đôi VIP; T5c sửa `applyData`/pool/scrypt) rồi **thêm lại** phần của T4b:
  handler `Set` lưu cờ hướng dẫn (`zz_events.js`, ngay sau `Get`) và `markPlayed/hasPlayed`
  (`state.js`, cạnh `onlineCount`) — `server/index.js` (Login nối lại) gộp tự động, vẫn còn
  `sendFullState` + bỏ cờ `ws._ready`.
- `tests/t7b_*.js`: giữ bản của T4b (cổng suy ra từ `MOCK_PORT`) nhưng vẫn nhận `T7B_MOCK_PORT`/
  `T7B_ADMIN_PORT` như master — tức là ưu tiên biến của master, nếu không có thì mới suy ra từ
  `MOCK_PORT` (không hard-code).
- `CLAUDE.md`: giữ cả hai khối trạng thái (T4b và T5c/T3q4).
- Migration mới của T3q4 (`006_t3q4_mail_box.sql`) đã áp vào schema `j12`.

Kiểm lại trên cây ĐÃ GỘP: `tests/t4b_guide_vars.js` **PASS**, `tests/t4b_signin.js` **PASS**,
`tests/t4b_reconnect.js` **PASS**. Regress đầy đủ sau gộp: chạy tới `test:t5c_login_pool.js` PASS
(log `work/tools/reports/T4b/regress_merge.log`) thì hết ngân sách phiên — **cần chạy lại
`bash work/tools/regress.sh` một lần trên máy đủ RAM** (trước khi gộp: **PASS 54/0**,
`regress3.log`).

## Sửa theo review (Claude, `T4b.review-pending.md`)

**Nhận xét 1 — loại lỗi "test tự dựng tiến trình ở cổng/schema CỐ ĐỊNH" làm job song song đụng nhau.**
Đã sửa bằng một chỗ duy nhất + một bước canh:

1. **`work/tools/ports.js` (mới)** — công thức theo đúng review: `mock = MOCK_PORT + 100 + k`,
   `console = MOCK_PORT + 200 + k`, `schema = t<MOCK_PORT>_<tên>`. Vẫn nhận biến môi trường riêng của
   từng bộ test (`T7B_MOCK_PORT/T7B_ADMIN_PORT`, `T7A_*`, `TEST_MOCK_PORT/TEST_ADMIN_PORT/
   TEST_SCHEMA_PREFIX`) để chạy tay. Với `MOCK_PORT=8899` mặc định: mock 8999+k, console 9099+k,
   schema `t8899_*` — không chạm 8899/8890/8080 và không chạm job khác.

2. **Quét MỌI chỗ tự spawn mock/console/Chrome** và bỏ số cứng:

| File | Trước | Sau |
|---|---|---|
| `work/tools/t7b_harness.js` (spawn mock + console admin) | `8906` / `8896`, schema `"j9b"` | `PORTS.mockPort(0,"T7B_MOCK_PORT")` / `PORTS.adminPort(0,"T7B_ADMIN_PORT")`, `PORTS.schema("t7b", T7B_SCHEMA)` |
| `tests/t7b_server.js` · `t7b_mail.js` · `t7b_giftcode.js` · `t7b_ops.js` · `t7b_cycle.js` | schema `j9b_srv/j9b_mail/j9b_gift/j9b_ops/j9b_cycle`, mock 8908/8906/8907/8909/8917, console 8898/8896/8897/8900/8918 | `PORTS.schema("srv"\|"mail"\|"gift"\|"ops"\|"cycle")` + `PORTS.mockPort(k)`/`adminPort(k)` với k = 0..4 |
| `tests/t7a_online.js` | schema `j7`, mock `8903`, console `8892` | `PORTS.schema("t7a")`, `PORTS.mockPort(5)`, `PORTS.adminPort(5)` |
| `work/admin/test/_util.js` (console của bộ test admin) | `ADMIN_PORT \|\| 8893` | `ADMIN_PORT \|\| PORTS.adminPort(9)` |
| `work/admin/test/evidence.js` | `8897` | `PORTS.adminPort(8)` |
| `work/admin/test/shots_t7b.js` | `8895`, schema `j9b_shots` | `PORTS.adminPort(7)`, `PORTS.schema("t7b_shots")` |
| `work/admin/test/migrate_check.js` | schema `j7_migrate_fresh` / `j7_migrate_master` | `PORTS.schema("migrate_fresh")` / `PORTS.schema("migrate_master")` |
| `work/tools/playtest/pt.sh` | `http://127.0.0.1:9333/...` cứng | `${PLAYER_PORT:-9333}` (biến `PP`) |

   Đã kiểm các chỗ **vốn đã đúng** (không sửa): `tests/t5b_persist.js`, `tests/t5c_login_pool.js`,
   `tests/t5c_state_no_resurrect.js`, `load_test.js` — đều `MOCK_PORT || 8899` và spawn trên chính cổng
   đó; các tool Chrome (`sweep*.js`, `cdp_run.js`) dùng `--remote-debugging-pipe` (không cổng),
   `player.js`/`static_client.js` nhận cổng qua argv.

3. **Bước regress mới `port_audit`** (`work/tools/port_audit.js`): duyệt 141 file trong `work/tools`
   (trừ `node_modules`, `reports`) + `work/admin`, bỏ comment rồi báo lỗi khi
   - số 4 chữ số 88xx–93xx nằm trong **ngữ cảnh cổng** (biến/tham số có chữ `port`, hoặc `host:port`) mà
     không phải mặc định của biến môi trường (`process.env.X || NNNN`, `${X:-NNNN}`, `MOCK_PORT:-NNNN`),
   - hoặc tên schema cố định kiểu `schema: "j7"` / `"j9b_*"`.
   Ngoại lệ phải khai báo trong `ALLOW` kèm lý do (hiện 5 mục: cổng mặc định của `player.js`/
   `static_client.js`, `MOCK_PORT:-8899` của `regress.sh`, script chạy tay `t4b_tutorial_runs.sh`, và
   chuỗi `127.0.0.1:8899` mà `static_client.js` phải THAY trong `main.js`).
   Kết quả thật: `PASS port_audit quét 141 file trong work/tools + work/admin` (trước khi sửa: 41 → 6 →
   0 mục).

4. **Kiểm lại các bộ test vừa sửa** (chạy trên `MOCK_PORT=8908`, tức mock 9008+k / console 9108+k /
   schema `t8908_*`, không đụng job khác):
```
t7b_server 23/0 · t7b_mail 29/0 · t7b_giftcode 29/0 · t7b_ops 35/0 · t7b_cycle: PASS (10 sự kiện, 0 lỗi luật)
t7a_online 22/0      work/admin/test/run.js 160/0
```
   Regress đầy đủ (có `port_audit`): xem `work/tools/reports/T4b/regress_review3.log`.

5. **Hai chỗ đỏ phát hiện khi chạy regress sau khi gộp master** (không phải do đổi cổng, nhưng phải
   xử lý để regress xanh):
   - `work/tools/tests/t7b_cycle.js`: hard-code "đủ **10** sự kiện" trong khi `server/data/events.json`
     sau T7b/T3q4 có **13** sự kiện ⇒ đỏ dù dữ liệu đúng. Nay đếm động `REAL_COUNT` từ chính file thật
     (thêm sự kiện không còn làm đỏ test) → 27 PASS / 0 FAIL.
   - `work/admin/test/migrate_check.js`: 1 FAIL **sẵn trên master** (kịch bản B khẳng định
     `schema_migrations` chỉ có 001–004, master đã có thêm 005/005_t7b/006). Test này **không** nằm
     trong regress; ghi nhận, không sửa (ngoài phạm vi T4b, nên cập nhật cùng T3q4).

## Chưa làm / nghi ngờ

- **#106 và #108 chưa được chơi lại bằng click sau khi sửa.** Phiên Chrome của job này bị OOM kill nhiều
  lần (máy 15 GB, nhiều job song song) và màn trận/intro treo ở "Đang load....." nên không vào lại được
  làng để mở màn Tăng cấp và thắng ải 1-2 (điều kiện tái hiện). Đã kiểm: (a) đọc đúng hàm client
  (`UpgradeView` listener per-ô, `Player.pendingLevelUp`), (b) test WS `t4b_reconnect.js` chứng minh
  `PlayerAttr` (điều kiện bắt buộc để popup chạy) vẫn được đẩy. **Cần một lượt playtest tay** trên máy
  nhiều RAM: Ninja → Tăng cấp → bấm ô sách (phải trừ sách + tăng EXP), thắng ải 1-2 (phải có popup
  "Lên cấp" khi về làng).
- **#107 mới kiểm bằng WS, chưa bằng click "Thử lại"** trên trình duyệt (cùng lý do môi trường). Test
  WS mô phỏng đúng đường client: socket mới + `Login` (không gửi `PlayerInfo`) rồi kiểm các gói nhận được.
- **Giới hạn đã biết sau khi sửa**: khi nối lại, client **không** gửi lại chuỗi `PlayerInfo → BagInfo →
  GetSecrets` (chỉ `Login`), nên một số màn chỉ có dữ liệu từ chuỗi đó (vd `gameMap`, `gửi túi` mở rộng)
  vẫn cần vào lại màn để nạp. Mock đã bù phần state lớn nhất (attr + túi + trang bị + ninhja); muốn đầy
  đủ thì phải sửa client `LoginLogic.reLogin` gọi lại `initPlayerStart()` — **không làm** vì nó dựng lại
  `MainScene` (mất màn đang chơi) và không có lỗi người chơi báo cho phần đó.
- **Nhiễu môi trường (không phải lỗi game)**: (a) `pg_notify('ninja_admin')` là kênh của CẢ database nên
  job admin khác (schema khác) đẩy delta trúng id nhân vật trùng số ⇒ ledger j12 có dòng `admin_adjust`
  (+1000 vàng) không do tôi tạo; (b) mock 8908 bị OOM kill 3 lần — đã thêm
  `work/tools/t4b_mock_watchdog.sh` để giữ mock sống; (c) `tests/t7b_*` trước đây hard-code cổng
  8906–8918 (đụng job khác) — nay suy ra từ `MOCK_PORT`.
- **Chữ full-width trong `res/language/vn.json`** (13 giá trị, vd "Dừng tay lại！", "Không đủ Vàng！"):
  vẫn còn vì file này là symlink vào `work/decoded` (luật: không sửa `work/decoded`). Ghi nhận để T4a/T4b
  sau xử lý nếu được phép sửa language pack.

## Review (Claude, 2026-10-31)
ĐẠT. #105 gốc 2 tầng (server không lưu 6 cờ hướng dẫn + mask client mồ côi), ảnh trước/sau đã xem (1 mask). port_audit chặn cả loại cổng cứng. Regress 63/0 của job. Còn: #106/#108 chưa chơi lại bằng click (OOM Chrome) — kiểm lại ở lượt playtest sau. Phát hiện khi review ảnh: thẻ Naruto tài khoản mới có nhãn "Cửu" vì beast_store mở sẵn mọi Vĩ thú cho 10020 (#35) — giao job riêng.
