# T5b — Lưu state nhân vật + ledger
Nhánh: `task/T5b-persist` (tách từ `task/T5a-db` tại commit merge `9b912ed`)
Commits: `9cc2198` khởi đầu giống nhau · `c2aead9` ghi state + ledger · `966556b` MOCK_RESET ·
`2c57e17` test T5b · `6e90d18` regress reset DB · `a3fb8fb` params jsonb an toàn · `cde6cb0` hai
socket cùng nhân vật dùng chung state · `7e49e0f`, `3a18bf6`, `c1f43da` báo cáo.
Sửa theo review (Claude, giữa chừng): `b6547e6` ghi state nhân vật bị người khác đổi · `4221aa4`
check_persist + persist_bench + test restart/cross-character · `5f9c943` fix t3q2_account_id ·
`b5d57b7` mục "Sửa theo review" + bằng chứng vào repo.
Nhánh `task/T5a-db` dừng ở commit merge `9b912ed`; hai fix phải có để regress PASS sau merge
(`668c449`, `2e8619c`) nằm trên nhánh T5b này vì chúng được tìm ra khi chạy regress trên bản merge.

## Đã làm

**1. Ghi state nhân vật vào Postgres sau mỗi lệnh, không chặn reply**
- Lỗi: state chỉ nằm trong RAM, restart mock là mất hết tiến độ; và không có dấu vết nào của từng
  thay đổi tiền/vật phẩm để đối soát.
- Sửa: `work/server/db/persist.js:36` `capture()` chụp state trước handler; `index.js:192` gọi capture
  trước khi chạy handler, `index.js:225` gọi `persist.after()` **sau khi reply đã gửi** (không chờ);
  `persist.js:68` ghi MỘT transaction: `characters` (name/level/vip/gold/stone/sp/data) + các dòng
  `character_items` / `character_equips` / `character_heroes` đã đổi + ledger.
- Hàng đợi riêng từng nhân vật (`persist.js:134`): hai lệnh của cùng người chơi không ghi chồng nhau
  (lệnh sau không ghi đè state cũ), nhiều người chơi vẫn ghi song song.
- Lệnh trả `{error}` không ghi gì (`index.js:225` kiểm `out.error`).
- `/__shutdown` chờ ghi xong mới thoát (`index.js:151` `persist.idle()`): restart không mất lệnh đã
  trả lời thành công.
- Nạp lại khi Login: đã có từ T5a (`db/characters.js:62` `getOrCreate` → `applyData`), T5b làm dữ
  liệu đó thật sự được ghi sau mỗi lệnh.

**2. Ledger cho mọi thay đổi tiền tệ / vật phẩm**
- `persist.js:43` `diff()` so snapshot trước/sau: mỗi giá trị đổi một dòng
  `(character_id, ts, cmd, kind, ref_id, delta, before, after, params, source)`, `kind` =
  gold/stone/sp/vip_lv/vip_exp/team_lv/team_exp/arena_point/group_point/cs_group_point/ninja_point/
  dark_arena_point/cs_dark_arena_point (attr), `item`/`equip`/`tool` (ref_id = id vật phẩm),
  `hero`/`hero_lv`/`hero_exp` (ref_id = hero), `guide` (bước tutorial).
- Bảng `ledger` có từ T5a (`db/migrations/001_init.sql:67`); không phải sửa handler nào.

**3. Tài khoản mới có CÙNG trạng thái khởi đầu**
- Lỗi: `state.js` đặt tên nhân vật `"Nhẫn Giả " + random(100..999)` → hai tài khoản mới khác nhau
  ngay trên HUD. Sửa: `state.js:38` `DEFAULT_NAME` cố định, dùng ở `state.js:115`.
- Lỗi thứ hai lộ ra khi sửa (cùng loại "trạng thái khởi đầu"): DB có `UNIQUE (server_id, name)` nên
  tài khoản **thứ hai** trên một server không tạo được nhân vật (`Login` trả "Không tải được nhân
  vật"). Migration mới `db/migrations/002_character_name_not_unique.sql` bỏ ràng buộc đó — mock không
  có bước nhập tên lúc tạo nhân vật (người chơi đổi tên trong game, TJ bước 2), tên duy nhất là luật
  của lúc đổi tên.

**4. `MOCK_RESET=1`**
- `db/reset.js:12` TRUNCATE characters + accounts (RESTART IDENTITY CASCADE), gọi lúc khởi động
  (`index.js:259`). Từ chối nếu `PGDATABASE` không kết thúc bằng `_test` (`reset.js:9`) → DB thật
  `ninja` không thể bị xoá nhầm. `regress.sh:54` bật mặc định cho lần chạy regress.

**4b. Hai lỗi khác cùng loại "ghi mà mất" phát hiện khi tự kiểm**
- `persist.paramsJson()`: `JSON.stringify(params).slice(0, 1000)` cắt giữa chuỗi → cột `jsonb` nhận
  JSON hỏng → **cả transaction** (state + ledger) rollback, người chơi mất thay đổi dù đã nhận reply
  thành công. Cùng lỗi ở `error_log` của `index.js` (lỗi bị nuốt, không có dòng log). Giờ cắt an toàn,
  luôn JSON hợp lệ (`db/persist.js:24`), `index.js:106` dùng lại.
- `index.js:37` registry nhân vật đang online: mỗi socket tự nạp một bản state, nên hai tab của cùng
  tài khoản là hai bản sao — tab này ghi đè thay đổi của tab kia. Giờ Login dùng lại đúng object state
  của nhân vật đang online (đếm số socket), socket cuối đóng thì xoá khỏi registry.

**5. Test tự động** `work/tools/tests/t5b_persist.js` (regress chạy mỗi lần, bước `test:t5b_persist.js`)
- 3 tài khoản song song cùng server: id nhân vật khác nhau, trạng thái khởi đầu **giống nhau** (so cả
  row `characters` + items + equips + heroes trong Postgres) và **độc lập** (A chơi, B/C không đổi).
- A chơi bước tutorial (SetLastGuide 6) → thắng ải 1 3 sao → mua 1 rương vàng + 1 rương kim cương →
  `/__shutdown` → mock khởi động lại **không** reset → `Login` lại: bước tutorial (6), cấp, vàng,
  kim cương, thể lực, túi, tiến độ ải giữ nguyên; `GetLastGuide` = 6 nên client **không** diễn lại
  intro/tutorial.
- Ledger: có dòng cho đúng các lệnh đã đổi state, `delta = after - before` mọi dòng, tổng delta theo
  loại = số dư cuối − đầu, lệnh trả lỗi không ghi dòng nào.

**6. Sửa kèm khi tích hợp merge (Việc 1, cùng nhánh)**
- `index.js:171`: socket chưa Login (tool/test) cũng xoá phiên trận của mình khi đóng (`clearFor(0)`).
- `stuck_audit.js:155`, `tests/t3q2_fight_session.js:17`: còn trỏ cứng `ws://127.0.0.1:8899` → khi
  regress chạy ở `MOCK_PORT=8901` lại nói chuyện với mock của người dùng ở 8899 (sai kết quả + đụng
  server người dùng). Giờ đọc `MOCK_PORT`.
- `tests/t3q2_fight_session.js` mục 5: dùng `Login [id, "local-session", 0]` của mô hình cũ; sau T5a
  Login cần session thật từ `/auth` và id do DB cấp → tạo 2 tài khoản rồi kiểm phiên trận.

## Loại lỗi
- Loại: **"Chơi xong rồi vào lại (hoặc restart) thì mất tiến độ"** — mọi giá trị người chơi thay đổi
  (tiền, thể lực, cấp, exp, vật phẩm, ninja, bước tutorial) chỉ sống trong RAM, và không có bản ghi
  nào để đối soát từng thay đổi.
- Loại đi kèm: **"Hai tài khoản mới không giống nhau / tài khoản thứ hai không tạo được nhân vật"**.

| Thể hiện | Tầng đã kiểm | Đúng/Sai | Bằng chứng |
|---|---|---|---|
| Restart mock → mất toàn bộ tiến độ | tầng lưu trữ (thiếu hẳn) | sai → sửa | `t5b_persist`: tutorial 6, vàng 991.500, kim cương 9.800, túi, ải 1 3 sao còn nguyên sau restart |
| Không có ledger cho thay đổi tiền/vật phẩm | tầng ghi nhận | sai → sửa | 13 dòng ledger của A; `gold -10000`, `stone -200`, `guide 0->6`, `item 50010 0->10` |
| Lệnh trả lỗi vẫn ghi state/ledger | tầng ghi nhận | đúng (kiểm `out.error`) | `BuyGoods2 12001` → `pkg.error`, ledger 13 → 13 dòng |
| Ghi DB đồng bộ làm chậm reply | tầng hiệu năng | đúng (xếp hàng sau reply) | `index.js:225` sau `ws.send`; `delta_audit`/`isolation_audit`/`stuck_audit` vẫn PASS |
| Restart làm mất lệnh vừa trả lời (hàng đợi chưa ghi) | tầng lưu trữ | sai → sửa | `persist.idle()` trước `process.exit` ở `/__shutdown` (`index.js:151`) |
| Tên nhân vật random → state khởi đầu khác nhau | tầng dữ liệu khởi tạo (`state.js`) | sai → sửa | 3 row `characters` sau khi tạo: `name=Nhẫn Giả`, level 1, gold 1000000, stone 10000, sp 60, guide 0 |
| `UNIQUE(server_id,name)` chặn tài khoản thứ 2 tạo nhân vật | tầng schema (DB) | sai → sửa (migration 002) | trước: `duplicate key value violates unique constraint "characters_server_id_name_key"`; sau: 3 login song song OK |
| Bước tutorial để trong biến module `guides` (người này thấy bước của người kia) | tầng state theo nhân vật | sửa khi merge (state.js `guide.step`) | `t3q2_account_id`: B vào bước 0 dù A đã SetLastGuide 8; A vẫn giữ 8 |
| Socket không Login để lại phiên trận dùng lại được | tầng phiên trận (`fight_session`) | sai → sửa | `t3q2_fight_session`: "sign của phiên đã mất kết nối không dùng lại được" |
| Tool/test cứng cổng 8899 (chạy regress ở 8901 vẫn gọi 8899) | tầng tool | sai → sửa | `stuck_audit` + `t3q2_fight_session` PASS trên 8901 sau khi sửa |
| `MOCK_RESET` xoá cả DB thật nếu đặt nhầm | tầng an toàn | đúng | `reset.js:9` chỉ cho `PGDATABASE` kết thúc `_test` |
| `params` dài cắt giữa chuỗi → `jsonb` hỏng → mất cả transaction ghi | tầng ghi DB | sai → sửa | `paramsJson()` + test "params dài được cắt thành JSON hợp lệ" |
| Hai socket cùng nhân vật = hai bản state, ghi đè nhau | tầng phiên/state | sai → sửa | test "mua ở socket thứ hai thì socket thứ nhất thấy ngay (một nguồn state)" |

## Bằng chứng

Test tự động (đưa vào regress, chạy lại được):
```
$ MOCK_PORT=8901 PGDATABASE=ninja_test node work/tools/tests/t5b_persist.js
PASS  cả 3 đăng nhập song song, có id nhân vật (1, 2, 3)
PASS  3 tài khoản mới có CÙNG trạng thái khởi đầu (cấp/vàng/kim cương/túi/ninja)
PASS  state của A đã ghi vào Postgres sau các lệnh (không chặn reply)
PASS  B và C giữ nguyên trạng thái khởi đầu (A chơi không lây)
PASS  vàng/kim cương giữ nguyên sau restart (991500/9800)
PASS  bước tutorial giữ nguyên sau restart (6) → client không diễn lại intro/tutorial
PASS  tổng delta vàng = số dư cuối - đầu (-8500)
PASS  lệnh trả lỗi không ghi gì vào ledger (13 → 13 dòng)
PASS  socket thứ hai của cùng tài khoản vào đúng nhân vật
PASS  hai socket cùng nhân vật thấy cùng một state
PASS  mua ở socket thứ hai thì socket thứ nhất thấy ngay (một nguồn state)
PASS  params dài được cắt thành JSON hợp lệ (cột jsonb ledger/error_log không làm hỏng transaction)
PASS  A gửi 9 lệnh chạm state chung server (chat/bang hội/đấu trường/kho báu), tất cả đều trả lời
PASS  lệnh của A không đổi state của B (B online suốt, mọi thay đổi của B phải là của B)
PASS  mock dừng thật bằng GET /__shutdown trên cổng 8901 (sau khi mọi reply đã trả)
PASS  session của tiến trình cũ bị từ chối → đúng là restart thật
PASS  B thấy y nguyên sau restart (so với lúc đang online) — thay đổi của B không bị mất
PASS  editOther() đổi state của nhân vật nhận (B +1234 vàng)
PASS  editOther() ghi ngay vào Postgres cho B
PASS  ledger có dòng TestGift gold +1234 (before/after đúng) cho nhân vật nhận
PASS  editOther() trả null khi nhân vật không online (không có state trong RAM để đổi)
PASS  2 lần editOther dồn dập → 2 dòng ledger, tổng +30, số dư +30 (không ghi trùng)
PASS      (54/54 kiểm tra)
```
Log đầy đủ: `work/tools/reports/T5b/t5b_persist_run.log`; stdout của các lần mock do test tự khởi
động lại: `work/tools/reports/T5b/t5b_mock.log` (không commit).

Postgres sau khi test chạy (bảng `ledger`, nhân vật 1):
```
SetLastGuide | guide      |       | 6      | 0->6
AfterFight   | gold       |       | 1500   | 1000000->1001500
AfterFight   | sp         |       | -6     | 60->54
AfterFight   | team_exp   |       | 6      | 0->6
AfterFight   | hero_lv    | 10070 | 1      | 1->2
BuyBox       | hero       | 10250 | 1      | 0->1
BuyBox       | gold       |       | -10000 | 1001500->991500
BuyBox       | item       | 50010 | 10     | 0->10
BuyBox       | stone      |       | -200   | 10000->9800
```
```
characters: 1 | Nhẫn Giả | 1 | 991500 | 9800 | 54 | guide=6
            2 | Nhẫn Giả | 1 | 1000000| 10000| 60 | guide=0
            3 | Nhẫn Giả | 1 | 1000000| 10000| 60 | guide=0
```
(chỉ khác `id`: 3 tài khoản mới cùng một trạng thái khởi đầu)

Regress đầy đủ trên nhánh:
```
$ MOCK_PORT=8901 bash work/tools/regress.sh
PASS migrate / mock_up / scan_* / check_* / scan_platform
PASS delta_audit        100/100 case PASS, 267 handler phủ đủ
PASS isolation_audit    5042 lệnh trên A, 672 probe: B/S1, C/S2, D độc lập
PASS check_persist      handler đổi state của nhân vật khác: 0 file (không handler nào tự ghi DB)
PASS persist_bench      capture() túi đầy: 0.93 ms/lệnh
PASS stuck_audit        reply đúng 1 lần: 247/247 lệnh
PASS err_test / buybox_test / robustness / assets
PASS test:t1c* / t3q2_account_id / t3q2_fight_session / t5a_accounts (19 PASS) /
     t5a_isolation (43 PASS) / t5b_persist (54 PASS)
PASS: 30   FAIL: 0        KẾT QUẢ: PASS
```
Log: `work/tools/reports/T5b/regress_final.log` (bản sao của `regress_latest.txt` sau review);
`regress_before_review.log` = 28/28 trước review, `regress_after_merge_FAIL.log` = 2 bước FAIL ngay
sau merge.

## Việc 1 (merge) — đã làm trên nhánh này
Commit `9b912ed` (merge `task/T5a-db` × `main/master` @ `3c264d1`), giải tay 13 file xung đột bằng
cách đọc cả hai phía (`git show :2:` / `:3:`), giữ đủ:
- T5a: state theo nhân vật (`S.misc`/`miscGet`, getter `current`), Postgres accounts/characters,
  `MOCK_PORT`, isolation_audit; master: `fight_session.js`, `stuck_audit`, `delta_audit`,
  `social_store`, `check_paths`/`check_guards` FIGHT_SETUP, sửa shop/thưởng chế độ, dragonBones /
  NumUnit (không xung đột).
- **Player id = MỘT nguồn**: id nhân vật trong DB. Xoá `accountId` FNV khỏi `index.js` (`/auth` trả
  account id + session key; `handleLogin` nạp nhân vật Postgres và trả `player_id` = `characters.id`);
  `state.js` `currentPlayerId()`/`guideStep()` đọc state của nhân vật; mọi chỗ khoá theo id
  (`fight_session`, `social_store`, `zz_arena`, `z_seed_raid`, `zz_events`, `zz_modes`, `zzz_tasks`)
  dùng id đó; bỏ các biến module `player`/`attr`/`items`/`guides` khỏi `state.js`.
- `zzz_tasks.js`: nhiệm vụ + nhiệm vụ thức tỉnh chuyển sang `S.miscGet` (trước là object module dùng
  chung → isolation_audit bắt 36 rò rỉ, nay PASS).
- `rpc_handlers.js`: `Login` không nằm trong bảng handler (index.js xử lý riêng); `stuck_audit`
  allowlist `Login` kèm lý do.

## Sửa theo review
Nhận xét giữa chừng của Claude: `work/tools/reports/T5b.review-pending.md` (đã xoá sau khi sửa, không
commit — file này nằm trong `.gitignore`, chưa từng vào git). Commits của phần sửa: `b6547e6`
(editOther/markDirty), `4221aa4` (check_persist + persist_bench + test), `5f9c943` (fix
t3q2_account_id), `b5d57b7` + `5217c07` (báo cáo/CLAUDE.md), `0689785` (chống ghi trùng ledger khi
markDirty dồn dập), `612228f` (làm mới log bằng chứng). Regress sau khi sửa: **30/30 PASS**
(`work/tools/reports/T5b/regress_final.log`), test T5b: **54/54 PASS**
(`work/tools/reports/T5b/t5b_persist_run.log`).

### 1. "Lệnh của A làm đổi state của nhân vật B thì B có được ghi DB không?"
**Trả lời: trước bản sửa là KHÔNG có cơ chế nào; sau bản sửa thì có và được kiểm tự động.**

Liệt kê theo loại (tìm bằng: đọc mọi handler, `grep` chỗ đọc/ghi state + registry + DB,
`node work/tools/check_persist.js`):

| Nơi giữ state | Phạm vi | Ai đọc/ghi | Có phải state nhân vật khác? |
|---|---|---|---|
| `state.js` `current` (qua `S.attr/items/heroes/misc…`) | **1 nhân vật** = người đang gửi lệnh | mọi handler | không — không handler nào chạm state của người khác (0 file) |
| `social_store` chats (`forServer`) | **cả server** (S1≠S2) | `Chat`, `LsvChatSend`, `SendLatern`, `LsvChatHistory` | không — dữ liệu chung của server, không phải state nhân vật, không persist (đúng như delta_audit/isolation_audit đang coi) |
| `social_store` blacks | 1 nhân vật (`S.miscGet("blacks")`) | `AddBlack`, `RemoveFromBlack`, `BlackList` | không — danh sách đen của chính người gửi |
| `z_seed_guild.js` `forServer().guild` | **cả server** (cấp/quỹ/kỹ năng bang) | `GuildDonate`, `GuildSkillUpgrade`, `GuildGrowthInfo` | không — chung server; phần của riêng người chơi (`contribution`, `used`) nằm trong `S.miscGet("guild")` |
| `z_seed_raid.js` `forServer().nextRaidId` | cả server | `RaidCreate` | không — chỉ là bộ đếm id phòng |
| `beast_store.js` | 1 nhân vật (`S.miscGet("beasts")`) | `Beast`, `UnlockBreast`, `TailsUpgrade`… | không |
| `fight_session.js` | khoá theo player id | `Before*/After*` | không — chỉ đọc/tiêu phiên của chính người gửi |
| DB (`characters`, `character_*`, `ledger`) | 1 nhân vật | chỉ `db/persist.js` | **0 handler tự truy cập DB** |

⇒ Hiện **không có handler nào ghi vào state của nhân vật khác** (thư/gửi quà/đấu trường trừ điểm đối
thủ/bang hội thành viên/kho báu bị cướp đều chưa model ở mức state nhân vật). Nhưng lớp lỗi vẫn phải
được chặn trước, nên đã thêm ba thứ:

1. **Cơ chế ghi cho nhân vật bị người khác đổi** (`state.js`, `db/persist.js`):
   - `state.js:174` `registerOnline` / `state.js:183` `releaseOnline` / `state.js:192` `onlineState` — registry nhân vật đang online (id → state),
     một state cho mỗi nhân vật; `index.js` dùng registry này khi Login/đóng socket.
   - `persist.track(state)` (`persist.js:154`, gọi ở `index.js:255` khi Login) giữ **snapshot đã ghi DB** của từng nhân vật = "before" cho
     ledger; `persist.untrack` khi socket cuối đóng.
   - `persist.markDirty(state, cmd, params)` (`persist.js:197`) — ghi state của một nhân vật **không phải người gửi lệnh**
     (before lấy từ snapshot đã ghi, nên ledger vẫn đúng).
   - `persist.editOther(charId, cmd, params, fn)` (`persist.js:209`) — chạy `fn` với nhân vật nhận là state hiện tại
     (`S.setState`, `global.__player`) rồi `markDirty`; trả `null` nếu nhân vật đó offline (không có
     state trong RAM — thư/quà cho người offline phải đi qua DB, việc của T7).
   - Chỉ số ít chỗ cần dùng: handler tương lai gọi `persist.editOther(B, "SendGift", params, …)`.
2. **Kiểm tự động cả lớp — bước `check_persist` trong regress** (`work/tools/check_persist.js`):
   - in **danh sách** mọi file handler chạm nhân vật khác (hiện `0 file`) và mọi file handler tự ghi DB
     (hiện `0 file`);
   - FAIL nếu một handler dùng `S.onlineState(...)`/`editOther`… mà **không** gọi
     `persist.editOther/markDirty` (thay đổi của B sẽ không được ghi);
   - FAIL nếu handler tự `pool.query`/require `db/*` (bỏ qua ledger).
   - Đối chứng âm: thêm tạm `handlers/zzz_negctl_tmp.js` dùng `S.onlineState(1)` + `pool.query` →
     FAIL đúng 2 dòng, xoá file → PASS lại.
3. **Test (a) cơ chế, (b) đầu-cuối** trong `work/tools/tests/t5b_persist.js`:
   - (a) `persist.editOther(B, "TestGift", …, +1234 vàng)` → row `characters` của B đổi ngay, ledger có
     dòng `TestGift gold +1234` với `before/after` đúng; `editOther` với id không online → `null`;
     **hai lần `editOther` dồn dập** (lần ghi trước chưa xong) → đúng 2 dòng ledger, tổng delta = +30,
     số dư = +30 — không ghi trùng (bản sửa đầu tiên lấy `saved` cho cả hai nên ghi trùng; nay
     `markDirty` lấy snapshot của lần ghi đang xếp hàng làm "before").
   - (b) A chơi (hướng dẫn, ải, rương, kho báu, bang hội, đấu trường, chat) trong khi **B online**:
     state B **không đổi** (`lệnh của A không đổi state của B`); sau **restart thật**, B đăng nhập lại
     và thấy **y nguyên** 4 khung nhìn của B (PlayerInfo + BagInfo + GetHeros + GetLastGuide) như lúc
     đang online → nếu một handler đổi B mà không ghi, khung nhìn sau restart sẽ khác và test FAIL.

### 2. Chi phí `capture()`/`serialize()` mỗi lệnh
`work/tools/bench_persist.js` (bước `persist_bench` trong regress, ngưỡng 2 ms/lệnh):
```
nhân vật mới:              0.0123 ms/lệnh   (heroes 1, items 0, equips 6, json 1 KB)
túi đầy:                   0.9199 ms/lệnh   (heroes 193, items 588, equips 186, json 126 KB)
KẾT LUẬN: PASS — capture() dưới 2 ms/lệnh cho cả nhân vật mới và túi đầy
```
⇒ Với nhân vật bình thường ~0,01 ms, túi đầy nhất (193 ninja + 588 vật phẩm) 0,92 ms — **dưới 2 ms**
nên giữ nguyên cách chụp toàn bộ, không phải chụp từng phần hay băm hash. Bước `persist_bench` giữ
ngưỡng đó để lần sau ai làm state phình to sẽ thấy ngay.

### 3. Test restart phải là restart thật
`tests/t5b_persist.js` làm đúng như vậy (và in rõ từng bước):
```
GET http://127.0.0.1:8901/__shutdown        (MOCK_PORT của lần chạy; chờ cổng đóng)
spawn `node index.js` (env MOCK_PORT=8901, MOCK_TEST=1, MOCK_RESET=0) — stdout vào
      work/tools/reports/T5b/t5b_mock.log; nếu tiến trình mới thoát ngay (EADDRINUSE: server cũ
      còn giữ cổng) thì test FAIL, không dùng nhầm tiến trình cũ
GET /static/clientConfigData.json tới khi 200
/auth?api=signin → Login [account_id, session, 1] như client thật
```
Bằng chứng "restart thật, không phải giả trong cùng tiến trình": session `/auth` của tiến trình cũ bị
**từ chối** (`code 6 "Phiên đăng nhập không hợp lệ"`) vì session nằm trong RAM → tiến trình phục vụ
sau restart chắc chắn là tiến trình mới.

### 4. Không để bằng chứng ở /tmp
Đã chuyển hết vào repo (và xoá khỏi /tmp):

| Cũ (/tmp) | Mới (đã commit) |
|---|---|
| `/tmp/regress1.log` (2 bước FAIL ngay sau merge) | `work/tools/reports/T5b/regress_after_merge_FAIL.log` |
| `/tmp/regress7.log` (28/28 PASS trước review) | `work/tools/reports/T5b/regress_before_review.log` |
| `/tmp/s2.log` (lỗi `duplicate key ... characters_server_id_name_key`) | `work/tools/reports/T5b/unique_name_error.log` |
| `/tmp/smoke.js`, `/tmp/p1..p4.js` (script dò một lần) | `work/tools/reports/T5b/scratch/` + `scratch/README.md` |
| log chạy test T5b | `work/tools/reports/T5b/t5b_persist_run.log` |
| stdout mock do test tự restart (`t5b_mock.log`) | cùng thư mục, **không commit** (đã vào `.gitignore`) |

Log regress của lần chạy sau review: `work/tools/reports/T5b/regress_final.log` (30/30 PASS).
Từ giờ mọi log/ảnh/script bằng chứng ghi thẳng vào `work/tools/reports/T5b/`; chỉ hồ sơ Chrome tạm
(`--user-data-dir`) mới ở /tmp.

## Chưa làm / nghi ngờ
- **`git merge main/master` (@ `bc8bfff`, 56 commit: TSa docs, HANDOFF, dsh) CHƯA merge được**: hook
  `.claude/hooks/dsh_guard.sh:14` chặn mọi lệnh `git merge`/`rebase` ("Claude review rồi mới merge").
  Đã `git fetch main` (ref `main/master` = `bc8bfff`) nhưng lệnh merge bị chặn, không tự lách hook.
  Cần người/Claude chạy: `git fetch main && git merge main/master` trên nhánh này (lần trước dự kiến
  chỉ xung đột `CLAUDE.md` + `work/tools/playtest_log.md`).
- Chưa có playtest bằng trình duyệt cho T5b (task code-only theo TASKS_NEXT mục 1: chỉ `/ui`+`/log`);
  bằng chứng là WS + `SELECT` trên Postgres.
- Ghi cả cụm `data` jsonb mỗi lệnh (kể cả `misc` phình ra): chi phí *chụp* đã đo (`persist_bench`, 0,92 ms
  với túi đầy), còn chi phí *ghi DB* + p95 dưới tải 150 người chưa đo — việc của T5c.
- Redis/session nhiều tiến trình chưa làm (T5c); session `/auth` vẫn trong RAM nên restart phải đăng
  nhập lại (đúng như test làm).
- `t5a`/`t5b` test dùng chung DB `ninja_test` và `MOCK_RESET=1` ở đầu regress: không chạy song song
  hai regress trên cùng DB.
- **Sự cố khi tự kiểm (đã sửa, ghi để minh bạch)**: `stuck_audit.js` và `tests/t3q2_fight_session.js`
  trước khi sửa trỏ cứng `ws://127.0.0.1:8899`, nên lần chạy regress đầu tiên trên cổng 8901 đã gửi
  lệnh vào mock của người dùng ở 8899 (chỉ các lệnh `Before*Fight`/`After*Fight`/`PlayerInfo` qua WS,
  KHÔNG restart, KHÔNG shutdown, không đụng cổng 8080). Đã sửa cả hai sang `MOCK_PORT` (`2e8619c`).
- Chi phí: mỗi lệnh serialize state một lần để biết có đổi hay không (kể cả lệnh chỉ đọc) — chưa đo
  p95/RAM, để T5c.

## Review (Claude, 2026-10-31)
ĐẠT. Claude kéo master mới (TSa/TSb docs) vào nhánh (`b77afeb`), regress 30/30 PASS (`work/tools/reports/T5b/regress_claude_review.log`). Đã kiểm: một chủ ghi (registry online + persist theo hàng đợi từng nhân vật), ledger cùng transaction, editOther/markDirty cho lớp "A đổi B", reset chỉ chạy trên DB `_test`, `/__shutdown` chờ ghi xong. Còn lại cho sau: session /auth nằm trong RAM → sau restart client phải đăng nhập lại (chấp nhận được, ghi vào T5c).
