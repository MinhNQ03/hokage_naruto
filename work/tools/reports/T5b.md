# T5b — Lưu state nhân vật + ledger
Nhánh: `task/T5b-persist` (tách từ `task/T5a-db` tại commit merge `9b912ed`)
Commits: `9cc2198` khởi đầu giống nhau · `c2aead9` ghi state + ledger · `966556b` MOCK_RESET ·
`2c57e17` test T5b · `6e90d18` regress reset DB · `a3fb8fb` params jsonb an toàn · `cde6cb0` hai
socket cùng nhân vật dùng chung state · `7e49e0f`, `3a18bf6`, `c1f43da` báo cáo.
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
PASS
```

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
PASS stuck_audit        reply đúng 1 lần: 247/247 lệnh
PASS err_test / buybox_test / robustness / assets
PASS test:t1c* / t3q2_account_id / t3q2_fight_session / t5a_accounts (19 PASS) /
     t5a_isolation (43 PASS) / t5b_persist PASS
PASS: 28   FAIL: 0        KẾT QUẢ: PASS
```
Log: `work/tools/reports/regress_latest.txt`.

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

## Chưa làm / nghi ngờ
- **`git merge main/master` (@ `bc8bfff`, 56 commit: TSa docs, HANDOFF, dsh) CHƯA merge được**: hook
  `.claude/hooks/dsh_guard.sh:14` chặn mọi lệnh `git merge`/`rebase` ("Claude review rồi mới merge").
  Đã `git fetch main` (ref `main/master` = `bc8bfff`) nhưng lệnh merge bị chặn, không tự lách hook.
  Cần người/Claude chạy: `git fetch main && git merge main/master` trên nhánh này (lần trước dự kiến
  chỉ xung đột `CLAUDE.md` + `work/tools/playtest_log.md`).
- Chưa có playtest bằng trình duyệt cho T5b (task code-only theo TASKS_NEXT mục 1: chỉ `/ui`+`/log`);
  bằng chứng là WS + `SELECT` trên Postgres.
- Ghi cả cụm `data` jsonb mỗi lệnh (kể cả `misc` phình ra); chưa đo tải/p95 — việc của T5c.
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
