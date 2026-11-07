# T45 giai đoạn 1 — engine trận client chạy trong Node (thử khả thi)

Kết luận: KHẢ THI. Engine tách được khỏi cocos; 10/10 trận khớp client từng byte (result + biên bản JSON).
Chưa nối vào handler game. Code: `work/server/battle/engine_node.js`; test: `work/tools/tests/t45_engine_node.js`.

## 1. File client cấu thành engine (nạp trực tiếp từ work/client/src, KHÔNG copy)
Thứ tự trong `FILES` của engine_node.js:
- cocos core: `CCClass.js` (cc.Class, cc.defineGetterSetter), `CCGeometry.js` (cc.p/cc.rect)
- utils: `md5`, `Jsonzip`, `Common` (zip_deflate/zip_inflate: cột config bị mã hoá số), `JsonUnzip`, `SCRandom`, `EventDispatcher`
- mainCtrl: `Macro.js`, `Config.js` (Config.initData(txt) parse y client, từ `res_vn/ConfigData.json`)
- netWork: `PackageWriter`, `PackageReader` (chuỗi `bm` của biên bản)
- baseModel: `Hero`, `Skill`, `Equip`, `Item`, `NinjaTool`; baseConfig: toàn bộ 32 `Config*.js` (theo Files.js)
- battle: `BattleEvent`, `BattleAction`, `BattleSkillEffect`, `BattleActionGenerater`, `BattleAI`, `BattleIdea`, `BattleUnit`, `BattleManager`, `BattleModle`, `MonsterUnitGenerater`, `ReplayData`, `FightDataManager` (chỉ để BattleUnit.castSkill đọc `getSkillEffectInfo().pause_time`; không gọi initBattle nên không có listener UI)
- `arenaReplayJson` nằm trong FightScene.js (UI) ⇒ trích đúng đoạn hàm từ source khi nạp (luôn khớp client).
Không cần: FightScene, ReplayScene, BaseCharacter, BattleAvatar, MovieClip/Tween/Juggler, Hud, DragonBones.

## 2. Shim (tối thiểu)
`cc.log/warn/error/assert` no-op; `cc.sys={isNative:false}`; `cc.director=null` (BattleManager chỉ chạm khi có);
`Cache.getServerTime` (chỉ để log thời gian chạy); `NumUnit.prompts/getBamenAddSpeed` (=0); `LANSTR` Proxy (Hero.js dùng chuỗi tên);
`h5_language='vn'`; `WINSIZE`/`BATTLE_POSITION` (xem lệch #1).

## 3. Kiểm tương đương (golden từ client THẬT trong Chrome, `t45_golden_gen.js 69`)
Cùng công thức dựng ninja (Hero.initUpdate(rec) như PkTeamSet.parseFoeHeros), cùng seed, record=true, `runOutBattle`,
`arenaReplayJson`. 10 ca (`t45_cases.js`): 1v1 x4, 2v2, 3v3 x2, 5v5 x3; 5 thắng / 5 thua; gồm Pain(10380), Karin(10350), 10640, 10810.
Kết quả: 10/10 chuỗi biên bản trùng từng byte (so sánh chuỗi, không chỉ hash) và result trùng.
Golden: `work/tools/reports/T45/golden.json` (4 MB). Sinh lại cần `env.sh up 69` rồi `node t45_golden_gen.js 69`.

## 4. Đo (Node 24, máy dev; CPU user+sys, đã bỏ vài trận khởi động; 60 trận mỗi loại, đội/seed đổi)
| Loại | avg | p50 | p95 | max | biên bản |
|---|---|---|---|---|---|
| 1v1 (Đấu trường) | 56 ms | 49 | 110 | 174 | ~143 KB |
| 3v3 | 141 ms | 124 | 233 | 380 | ~335 KB |
| 5v5 (tối đa 1 ván) | 233 ms | 209 | 402 | 803 | ~485 KB |
- Nạp engine + Config: ~0,55 s một lần, +60 MB RSS (+22 MB heap). Không rò heap qua 240 trận (heap sau GC +4 MB); RSS dao động ~350-400 MB do rác tạm (JSON biên bản) — cần `--max-semi-space-size` thấp / giới hạn worker nếu RAM chật.
- Ước lượng: một ván tối đa 5v5 (placeUnit chỉ có 5 vị trí/bên). Liên server 7v7 = 7 ván ⇒ ~7 x 1v1 ≈ 0,4 s (p95 ~0,8 s); Lôi Đài 3 ván ≈ 3 x (1v1…5v5) ≈ 0,17–0,7 s trung bình. Mỗi ván sinh một biên bản riêng.
- worker_threads: chạy được (`t45_bench.js --worker`, resourceLimits 256 MB): 1v1 avg 55 ms, p95 90 ms, nạp 0,54 s, RSS ~380 MB.
  Trên VPS 1 vCPU/2 GB (EPYC chậm hơn máy dev, giả sử x1,5–2): 1v1 ≈ 100 ms; hàng đợi 1 worker ≈ 10 trận/s lý thuyết; nên 1 worker bền
  + hàng đợi + trần thời gian, giữ worker nóng (không nạp lại mỗi trận). Biên bản vài trăm KB/trận ⇒ phải nén khi lưu (arena_replay KEEP_BYTES).

## 5. Chỗ lệch / rủi ro phát hiện
1. Engine phụ thuộc cỡ màn hình client: `WINSIZE`/`BATTLE_POSITION` dùng ở BattleAI.js:408 (ô đất giả skill MUTIRANDOMLOCKRPEAT) và
   BattleActionGenerater.js:2418 (kẹp biên). Client thật dùng 1136x640 hoặc 960x640 (main.js) ⇒ cùng seed vẫn có thể ra kết quả khác giữa
   thiết bị. Server phải CỐ ĐỊNH (engine_node mặc định 1136; tuỳ chọn `load({winWidth})`). Cần người dùng chốt giá trị.
2. `simulate({bmString})` KHÔNG tái hiện trận (0/10 trùng): chuỗi `bm` chỉ là ảnh chụp hiển thị, thiếu trạng thái hero (trang bị, bí kíp,
   skill sort, awake...). Server phải dựng ninja từ bản ghi hero (`hero_snapshot`) như `simulate({atk,def})` — đúng cách client dựng.
3. Trận 7v7 trong 1 BattleModle bị lỗi (chỉ 5 vị trí) — đúng thiết kế client (7 ván), không phải lỗi shim.
4. Chưa kiểm: hero có trang bị/bí kíp/ngọc/nhẫn cụ thật (rec test chỉ có chỉ số + skill_i_lv); cần kiểm với `hero_snapshot` thật ở giai đoạn 2.
   Chưa kiểm trận có `Cache.battlemng`/PvE (ngoài phạm vi).

## GĐ2 (Đấu trường 1 trận do SERVER chốt)
- WINSIZE: client FIXED_HEIGHT nên width thay đổi theo thiết bị (1106 trong Chrome headless, 1136 thiết kế, 960 khi tỉ lệ < 1.5); server cố định 1136x640 và ghi `winsize` vào biên bản. ReplayScene chỉ dùng WINSIZE để bố cục (phát lại theo frame) ⇒ KHÔNG sửa client.
- Dựng đội: `hero_snapshot` → `Hero.initUpdate(rec)` + ngọc (gem_i_*) nhét vào `_tacticSkills` như client dựng ninja của mình (Player.updatePlayerHeroTactics). Hai bên đều có ngọc (bản #117 cũ bỏ qua ngọc của đối thủ). Golden 14/14 (4 ca có trang bị+bí kíp+ngọc+nhẫn cụ+Bát Môn). Chưa có: tail beast (beast) — ngoài Đấu trường.
- `battle/pool.js`: 1 worker nóng, FIFO, trần 3 s/trận (BATTLE_TIMEOUT ⇒ giết + dựng lại worker). index.js: handler trả `{__async, done}` được chờ rồi hậu xử lý như mọi lệnh.
- Biên bản lưu nén zlib (Z1:…): ~15x nhỏ hơn (339 KB → 22 KB).
- Test: t45_engine_node (14/14), t45b_arena_server (22), click scenarios/arena_server_exit.js. Tham số 6 "WIN"/"LOSE" của ArenaFight chỉ có tác dụng khi MOCK_TEST=1.
