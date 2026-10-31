# T5a — Schema, migration, tài khoản thật, chọn server

Nhánh: `task/T5a-db`
Commits: `c2150fa` `73f8b28` `e627ffc` `c283fe1` `30787fd` `991e2df`; sửa theo review: `22b6524` `9f31a23` `512e296` (báo cáo là commit cuối — xem `git log`).

## Đã làm

- **Cổng mock cấu hình được qua `MOCK_PORT` (mặc định 8899)** — commit đầu tiên theo yêu cầu:
  - `work/server/index.js:10` `const PORT = Number(process.env.MOCK_PORT) || 8899;`
  - `work/tools/regress.sh:11-12` dùng `${MOCK_PORT:-8899}` và `export MOCK_PORT` để mock + mọi tool/test con cùng cổng.
  - 17 tool/test nối `ws://127.0.0.1:8899` chuyển sang `process.env.MOCK_PORT || 8899` (`buybox_test.js`, `err_test.js`, `check_paths/helpers/guards/records.js`, `chat_test.js`, `peek.js`, `ext_test.js`, `buybox10.js`, `ws_login_test.js`, `tests/t1c_*.js`, `tests/t1c3_*.js`).
  - Toàn bộ việc chạy/test trong task dùng `MOCK_PORT=8898`; không đụng 8899/8080/player.js.

- **Cài `pg`** (`npm install pg`, thêm `pg@^8.23.1` vào `work/server/package.json` + `package-lock.json`). Không dùng ORM.

- **Tầng DB** (`work/server/db/`):
  - `config.js` — đọc `~/.config/ninja-game/db.env` (đè bằng biến môi trường `PG*`/`NINJA_DB_ENV`), tạo `pg.Pool` (max 20). Không log mật khẩu.
  - `migrate.js` — chạy các file `db/migrations/*.sql` chưa áp dụng trong transaction, ghi vào `schema_migrations`. `node db/migrate.js`.
  - `migrations/001_init.sql` — đủ 16 bảng theo schema T5: `servers` (seed S1/S2/S3), `accounts` (username citext unique, pass_hash), `characters` (unique account_id+server_id, unique server_id+name, cột level/vip/gold/stone/sp + `data` jsonb), `character_heroes/items/equips`, `ledger` (+2 index), `mail`, `gift_codes`, `gift_code_uses`, `announcements`, `recharge_packages`, `recharge_orders`, `error_log`, `admin_users`, `admin_audit_log`.

- **Tài khoản thật** (`db/accounts.js`): mật khẩu băm `crypto.scrypt` + salt ngẫu nhiên (lưu `salt:hash`), so khớp bằng `timingSafeEqual`. signin/signup/changePassword/changeUsername. Sai mật khẩu → `{err_code:3, err_msg:"Sai tên đăng nhập hoặc mật khẩu"}` (chuỗi client hiển thị qua `NumUnit.prompts`); trùng username → "Tên đăng nhập đã tồn tại".

- **Chọn server + nhân vật theo (account × server)**:
  - `index.js` `/auth?api=signin|signup|check_guest_user|get_server_list|...` đọc body JSON array như client gửi (`Netty.sendHttpRequest` body = `JSON.stringify([...])`), trả đúng dạng `[userId, sessionKey]` / `{err_code, err_msg}`.
  - `get_server_list` đọc bảng `servers`; `status` DB (`open/maintenance/closed`) → mã số client (1 = thường, 7 = "Server đang bảo trì", 5 = "Server này đã đóng" — đọc `ServerListView.toPlay` + `vn.json`).
  - `db/characters.js`: `getOrCreate(accountId, serverId, username)` — có nhân vật thì nạp từ DB (cột + `data` jsonb + heroes/items/equips), chưa có thì tạo từ config `INIT_*` như hiện tại rồi ghi DB.
  - `state.js` chuyển từ một người chơi toàn cục sang **factory `makeState()` + `setState/getState`**: handler vẫn dùng `S.attr/S.items/S.addItem(...)` không đổi (property getter trỏ `current`); `global.__player`/`global.__currency` được index.js đặt theo nhân vật của lệnh đang chạy.

- **Sửa 2 hồi quy do refactor sinh ra** (bắt được bằng `regress.sh`):
  - Push `PlayerAttr` thừa ở lệnh `PlayerInfo` (khởi tạo `ws._lastAttr = null` khiến lệnh đầu push sai gold) → `index.js` chỉ push khi đã có snapshot trước (`ws._lastAttr !== null`), khớp hành vi cũ.
  - `Login` rời khỏi bảng handler (giờ do `index.js` xử lý đặc biệt) nhưng `delta_audit.js` còn liệt kê trong `READ_ONLY` → bỏ khỏi danh sách (267 handler thay vì 268).

## Loại lỗi

không áp dụng — T5a là tính năng backend (schema/migration/tài khoản/chọn server), không sửa lỗi hành vi người chơi. Hai hồi quy ở trên do chính refactor sinh ra, đã sửa ngay trong task và được `regress.sh` xác nhận hết.

## Bằng chứng

- **`regress.sh` (MOCK_PORT=8898, PGDATABASE=ninja_test): PASS 21/21**
  ```
  PASS  migrate            schema up to date on ninja_test
  PASS  mock_up            8898 responding
  PASS  delta_audit        101/101 case PASS, 267 handler phủ đủ
  PASS  robustness         0 handler throws
  PASS  test:t1c3_beast.js / t1c3_charges / t1c3_review / t1c_arena_buy / t1c_player_attr / t1c_push_order
  PASS  test:t5a_accounts.js KẾT QUẢ: 19 PASS, 0 FAIL
  -----
  PASS: 21   FAIL: 0   KẾT QUẢ: PASS
  ```

- **`tests/t5a_accounts.js`** (19 PASS): signup 2 tài khoản, trùng tên bị từ chối, sai mật khẩu bị từ chối; A/S1 id=1, B/S1 id=2 (dữ liệu riêng), A/S2 id=3 (riêng biệt); `SetLastGuide` chỉ đổi guide của đúng kết nối; đăng nhập lại A/S1 nạp đúng nhân vật id=1; DB đúng số dòng characters; S3 maintenance→7, closed→5.

- Test thủ công `curl` (mock 8898):
  - `signup` → `[1,"<session>"]`; `signin` sai → `{"err_code":3,"err_msg":"Sai tên đăng nhập hoặc mật khẩu"}`; `get_server_list` → 3 server `1:1,2:1,3:1`.

## Sửa theo review

Review (sau `30787fd`) có 3 điểm. DeepSeek làm phần lớn điểm 1 rồi hết tiền API; Claude kiểm lại, sửa tiếp và commit (`22b6524` `9f31a23` `512e296`).

### Loại lỗi
"Dữ liệu của người chơi này hiện ra (hoặc bị tiêu) ở người chơi khác, hay ở server khác." Tầng gây lỗi: biến module trong handler/store; object hàm bị gán khoá (`issue.difficult`); tham chiếu chụp lúc nạp module (`const x = S.items`); id cố định (`player_id: 1`); đổi `current` quanh `await`.

### 1. Biến module: liệt kê và phân loại
Liệt kê bằng `grep -nE "^(const|let|var) X = ({|[|new Map|Set|số|null)"` trên `handlers/*.js handlers_ext.js *_store.js` (58 dòng), cộng grep chụp tham chiếu `const {..} = S` / `= S.items` (0 dòng). `g1–g4.js`, `handlers_ext.js`, `zzz_beast.js`, `zzz_hero_growth.js`, `z_box.js` chỉ có bảng config (bộ đếm pity của `z_box` đã nằm trong `S.boxDraws` từ trước).

| Phân loại | Ở đâu bây giờ | Biến (file) |
|---|---|---|
| Theo nhân vật (31 biến) | `S.misc[key]` qua `S.miscGet` (ghi/nạp trong `characters.data.misc` để T5b lưu) | `pts`, `dialog` (zz_hero); `soulShop` (zz_fix_lists); `state` battle pass; `school`, `schoolFights`, `ninja`, `tower`, `noEnd`, `lastNoEnd`, `treasures` (zz_modes); `cd`, `counters` (zzz_charges); `pending`, `progress` + `issue.difficult/heroIds` chuyển thành tham số (z_seed_fight); `sold`, `refreshed` (zzz_shop); `signIn`, `progress`, `received`, `luckyLogs`, `luckyUsed`, `mails`, `dailyDone`, `keyValues` (zz_events); `beastsByHero` (beast_store); `blacks` (social_store); **cống hiến + lượt quyên góp** bang (z_seed_guild); **chìa khóa + phòng** RAID (z_seed_raid) |
| Theo server | `server_store.forServer(server_id)` | chat thế giới (social_store); cấp/exp/quỹ/kỹ năng bang (z_seed_guild); số phòng RAID |
| Toàn cục thật (giữ) | module | bộ sinh id `seq` (z_seed_fight, zz_modes), `treasureSeq`; bảng tra config (`chapters`, `dropsByBox`, `skillCfg`, `price`, `qualityRows`, `box`, `KINDS`, `activities`, `luckyBasic`, `luckyItems`, `goodsRows`, `shopById`, `dropById`, `equipById`, `toolCfg`, `equipCfg`, `upgExp`, `maxLv`, `schoolById`, `chapterIds`, `skillIds`, `frameIds`, `bosses`, `RULES`, `DONATIONS`, `names`...); `state.current` (con trỏ theo lệnh); `server_store.stores` |

Claude sửa thêm so với bản DeepSeek:
- Bang: DeepSeek đưa cả bang vào kho theo server, nên lượt quyên góp/ngày và cống hiến của A trừ vào B. Giờ chỉ cấp/quỹ/kỹ năng là chung theo server.
- RAID: chìa khóa và phòng thuộc về nhân vật (trước đó B tiêu chìa khóa của A và vào phòng của A với `hostId` 1).
- `player_id: 1` cố định trong dòng chat, tiến độ sự kiện, mỏ, RAID và dòng của mình ở đấu trường → id nhân vật (`S.player.id || 1`); chat còn sai người gửi khi 2 người cùng S1.
- Hồi quy do refactor gây ra: `ReviceTreasure` đọc `treasures[i]` sau khi `treasures` đã thành hàm (`zz_modes.js:251`), lẽ ra sẽ throw khi nhận mỏ đầy. Đã quét lại mọi tên đã chuyển thành hàm mà vẫn dùng không có `()`: chỉ có chỗ này.
- Đội hình: `SetArenaLineup` lưu đội hình nhưng không lệnh nào đọc lại. Giờ `ArenaRank`/`PlayerArenaInfo` hiện đội hình đã lưu (`zz_arena.js`), nên đội hình có thể đối chiếu qua WS.

### 2. `current` và `await`
Mọi handler đều đồng bộ (`index.js`: `result = fn(params)`, không `await`). Đường async duy nhất là `handleLogin`/`characters.getOrCreate`: hàm này chỉ dựng state mới bằng `S.makeState()` + `applyData(st, ...)` (truyền state qua tham số), không đọc `current`/`global.__player`. `index.js` giờ khôi phục cả `global.__player` và `__server_id` sau mỗi handler, không chỉ `current`.

### 3. Kiểm tự động cho CẢ loại (regress)
- `tools/isolation_audit.js` (bước `isolation_audit` trong `regress.sh`) liệt kê TOÀN BỘ handler. A/S1 chạy 101 case của delta_audit rồi mọi lệnh với 9 bộ tham số chung, xuôi rồi ngược (5044 lệnh). Audit so 672 probe hiển thị (READ_ONLY × 5 bộ tham số) và toàn bộ state của B/S1, C/S2 và state mặc định trước và sau. Trên S1 chỉ được đổi các trường chung (`chats`, cấp/quỹ/kỹ năng bang). Có handler rò rỉ cố ý làm đối chứng.
  - Code hiện tại: `KẾT QUẢ: PASS — B/S1, C/S2, D không bị A làm đổi (đối chứng rò rỉ bị bắt)`.
  - Chạy cùng audit trên code `HEAD` trước review (`git archive HEAD`): **FAIL 532, 25 lệnh hiển thị bị rò**: BattlePassInfo Beast BeastInfo BlackList ChapterInfo DailyInfo GetAllEventsProcess GetEventProcess GetLastDialog GetSoulShopInfo GetTowerLayer GuildGrowthInfo LsvChatHistory LuckyLogs MessageInfo NinjaFightInfo NoEndTowerInfo PlayerLuckyInfo PlayerSchoolInfo PlayerTowerInfo PlayerTreasure RaidInfo ShopInfo SignInInfo SkillUpgradeInfo.
  - Cố ý làm hỏng (blacks / cống hiến bang / shop sold về biến module) → FAIL đúng lệnh (BlackList; GuildGrowthInfo; ShopInfo).
- `tests/t5a_isolation.js` (WS, mock 8898, ninja_test): 2 tài khoản S1 xen kẽ: điểm kỹ năng, đánh ải 50011, nâng kỹ năng (UpgradeSkill), nuôi vĩ thú, mua vật phẩm shop (BuyShopGoods), làm mới shop, mua vàng, đội hình (B lưu, A lưu), danh sách đen, chat thế giới, quyên góp bang. Thêm A/S1 vs A/S2. **43 PASS, 0 FAIL**. Cố ý làm hỏng blacks → `FAIL danh sách đen: B trống — B=1`, `A/S2=1`.

### Bằng chứng: `MOCK_PORT=8898 bash work/tools/regress.sh` → PASS 23/23
```
PASS   delta_audit        101/101 case PASS, 267 handler phủ đủ
PASS   isolation_audit    5044 lệnh trên A, 672 probe: B/S1, C/S2, D độc lập
PASS   robustness         0 handler throws
PASS   test:t5a_accounts.js KẾT QUẢ: 19 PASS, 0 FAIL
PASS   test:t5a_isolation.js KẾT QUẢ: 43 PASS, 0 FAIL
PASS: 23   FAIL: 0   KẾT QUẢ: PASS
```

### Còn lại
- `GetPlayerId` (tìm người chơi theo tên để chat riêng) vẫn trả `playerId: 1`. Mock chưa có tra cứu người chơi theo tên (việc của T5b/T5c).
- Kết nối chưa `Login` dùng state mặc định (dùng cho các tool cũ và delta_audit). Trình duyệt luôn `Login` trước.
- `SearchTreasure`/`TreasureInfo` trả mỏ NPC ngẫu nhiên nên audit bỏ qua hai lệnh này (in ra trong log). Mỏ của người chơi đã được kiểm qua `PlayerTreasure`.

## Chưa làm / nghi ngờ

- ~~Không commit được~~ — đã giải quyết: sau khi sandbox cho phép ghi `.git` lại, toàn bộ thay đổi T5a đã được commit thành 6 commit (xem đầu báo cáo).
- **Chọn server trong mock đơn tiến trình**: trình duyệt gửi `Login [userId, session, 0]` (param 3 là `currentPlayerId`, không phải server_id) và kết nối theo `host:port` trong server list. Mock đơn tiến trình host cả 3 server nên param 3 được dùng làm server_id (0 → server 1); test WS chọn S1/S2 bằng param 3. Khi tách 3 server thành 3 tiến trình (T5c/T7), mỗi tiến trình tự biết `server_id` của mình và không cần param này.
- **Chưa lưu state sau mỗi lệnh**: T5a chỉ ghi nhân vật khi tạo và nạp khi đăng nhập lại; thay đổi trong phiên (mua rương, thắng ải...) chưa được ghi lại DB sau mỗi lệnh + ledger — đó là T5b. (Sau review, `S.misc` đã được ghi/nạp trong `characters.data.misc`; T5b chỉ cần ghi lại sau mỗi lệnh.)
- **`/__shutdown`** giờ chỉ bật khi `MOCK_TEST=1` (theo schema T5); `regress.sh` tự đặt `MOCK_TEST=1`.
- **node_modules**: repo đang theo dõi `work/server/node_modules/ws` (19 file); đã commit cả `pg` + các gói phụ thuộc (~138 file) theo đúng quy ước đó (commit `c2150fa`). Nếu muốn chuyển sang `npm install` thuần thì thêm `work/server/node_modules/` vào `.gitignore` (ngoài phạm vi T5a).
