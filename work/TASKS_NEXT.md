# Kế hoạch việc tiếp theo — Shinobi Saga local build

Người làm: agent khác (DeepSeek). Người review: Claude (đọc `git diff` + báo cáo từng task).
Ngày lập: 2026-10-31. Mốc code: commit `ce6fe52` trên `master`.

---

## 0. Đọc trước khi làm (bắt buộc, theo thứ tự)

1. `CLAUDE.md` (bản đồ dự án + trạng thái hiện tại).
2. `.claude/skills/ninja-bug-scan/SKILL.md` — quy trình sửa lỗi, hợp đồng dữ liệu mock, các bẫy đã gặp.
3. `.claude/skills/ninja-playtest/SKILL.md` — cách chơi thử bằng `tools/player.js` (shot/click/log qua curl).
4. `work/tools/playtest_log.md` — 15 lỗi cũ + bảng "Fix status".

Không đọc thêm gì khác cho tới khi task cần. Không quét thư mục.

## 1. Luật cứng (vi phạm = review trả lại)

**Phạm vi file**
- KHÔNG sửa: `bản_test.ipa`, `work/ipa/`, `work/decoded/` (trừ khi task ghi rõ), `work/client/frameworks/`.
- KHÔNG đọc/quét: `work/decoded/`, `work/ipa/`, `work/venv/`, `work/client/frameworks/`, `work/client/res*` (hàng GB). Không `ls -R`, `find .` toàn dự án, không `cat` file lớn.
- `ConfigData.json` chỉ truy vấn bằng `jq`/python (vd `jq '.box_drop | map(select(.box_id==1)) | .[0:3]'`). Mọi id vật phẩm/hero/ải phải lấy từ đây, không tự bịa.
- Không đưa IP production `180.93.102.45` vào client.
- Sửa `client/src` chỉ khi lỗi là khác biệt web/native (canvas, DOM, engine 3.12). Lỗi dữ liệu → sửa mock server.

**Server mock**
- Handler mới/ghi đè: `work/server/handlers/<prefix>_<domain>.js`. Thứ tự nạp theo tên file; `zz_*`, `zzz_*` ghi đè sau cùng. Tìm handler: `grep -l "TênLệnh" work/server/handlers`.
- Handler phải chịu được params `undefined`, `[]`, `[1]`, `[1,1]`, `["x","y"]` không throw.
- Lỗi trả `{error: {code, msg}}` (msg tiếng Việt). `{}` = thành công với client.
- Lệnh mua/dùng/tiêu phải trừ tiền/vật phẩm thật trong state và trả state mới; thiếu tiền → error.
- Trận cần replay thật (đấu nhóm, liên server, bóng tối, RAID start) KHÔNG giả replay. Giữ lỗi `ERROR_REPLAYDATA`.

**Restart mock** (sai là giết process của người dùng)
```bash
for p in $(pgrep -x node); do [ "$(readlink /proc/$p/cwd)" = "$PWD/work/server" ] && kill $p; done
cd work/server && setsid nohup node index.js > server.log 2>&1 < /dev/null &
```
Không bao giờ `pkill -x node`, `pkill -f`, `killall node`.

**Cách test**
- Test qua WebSocket script trước (mẫu: `work/tools/buybox_test.js`, `err_test.js`), trình duyệt sau.
- Kiểm chứng tính năng = chơi như người dùng từ tài khoản mới (restart mock), click thật bằng `player.js`. Cấm seed tiến độ giả (ải đã qua, bỏ tutorial, tiền max) để "đi tắt". `MOCK_ADMIN=1` chỉ dùng khi task ghi rõ.
- Nhìn mọi con số trên màn hình: tiền thay đổi đúng lượng, thanh sao/tiến độ khớp, không NaN/undefined.
- Output test dài → ghi ra file trong `work/tools/reports/`, rồi `grep`/`tail`. Không in hết.
- Ảnh chụp playtest → `work/tools/playtest/<task>_<nn>_<mô tả>.png`.

**Không xem được ảnh**: model DeepSeek V4 không đọc được file ảnh. Vẫn chụp ảnh bằng chứng (Claude xem khi review), nhưng bản thân bạn phải "nhìn" màn hình bằng chữ: dùng endpoint `/ui` của `player.js` (làm ở T1) để lấy danh sách node đang hiển thị (chữ, nút, toạ độ trên màn 1136x661), rồi click theo toạ độ đó. Trước khi có `/ui`, chỉ làm task không cần playtest. Ảnh tham chiếu `work/tools/reference/*.png` đã được mô tả bằng chữ ở T2.

**Song song**: khi một test nền đang chạy (sweep ~6 phút, chờ game load 60–90 s), làm việc độc lập khác (đọc listener, viết test WS, cập nhật docs). Không ngồi chờ. Một phiên `player.js` tại một thời điểm; không chạy sweep cùng lúc playtest (chung state server).

**Git**
- Làm mỗi task trên nhánh riêng `task/T<n>-<tên-ngắn>` tách từ `master`. Commit nhỏ, mỗi lỗi một commit, message dạng `fix(server): BuyBox trừ kim cương cho Động lực (#6)`.
- Chỉ `git add` đúng file mình sửa (không `git add -A`: repo có ảnh/log output cũ).
- Không push, không merge vào `master`. Claude review rồi mới merge.

## 2. Giao nộp mỗi task (để review nhanh)

Tạo `work/tools/reports/T<n>.md`:
```
# T<n> — <tên>
Nhánh: task/T<n>-...   Commits: <hash ngắn> ...
## Đã làm
- <lỗi/tính năng> → nguyên nhân gốc (file:dòng) → cách sửa (file:dòng)
## Bằng chứng
- Test WS: lệnh chạy + 3–5 dòng kết quả cuối
- Ảnh: đường dẫn ảnh trước/sau
## Chưa làm / nghi ngờ
- ...
```
Không viết "đã sửa" nếu chưa chạy lại đúng bước tái hiện. Test fail thì ghi rõ fail kèm output.

---

## 3. Danh sách task (làm theo thứ tự; T3–T5 có thể tách nhiều phiên)

### T0 — Dọn git (5 phút)
- `git config core.fileMode false` (20.836 file "modified" hiện tại chỉ là đổi quyền 644→755, nội dung không đổi).
- Kiểm tra: `git status --short | wc -l` = 0.
- Không commit gì. Ghi kết quả vào `reports/T0.md`.

### T1 — Bộ test hồi quy một lệnh
Mục tiêu: một lệnh chạy hết các check tự động, để mọi task sau tự kiểm.
- Tạo `work/tools/regress.sh`: (1) restart mock đúng cách ở mục 1; (2) chạy lần lượt `python3 scan_commands.py`, `scan_helpers.py`, `scan_helpers2.py`, `scan_guards.py`, rồi `node check_paths.js`, `check_helpers.js`, `check_guards.js`, `err_test.js`, `buybox_test.js`; (3) bước robustness: nạp `handlers_ext.js` + `handlers/*.js`, gọi mọi handler với `undefined, [], [1], [1,1], ["x","y"]`, đếm handler throw; (4) kiểm asset: không file nào trong `client/res/` bắt đầu bằng `DDS` hoặc `CCZ!` (dùng `find client/res -type f | head` để biết cấu trúc, rồi script python đọc 4 byte đầu; được phép đọc header ở đây).
- In bảng tóm tắt PASS/FAIL từng bước ra `reports/regress_latest.txt`, exit code ≠ 0 nếu có FAIL.
- Đọc mỗi tool trước khi nối vào script (`sed -n 1,40p`) để biết tham số và output.
- Thêm endpoint `/ui` vào `work/tools/player.js` (chỉ đọc, không thao tác): duyệt scene cocos hiện tại (`cc.director.getRunningScene()`), trả JSON các node đang hiển thị thật (visible cả chuỗi cha, opacity > 0, nằm trong màn hình): loại (label/button/image/editbox), chữ (label, title nút), tên node, toạ độ tâm theo CSS pixel của ảnh chụp 1136x661 (đổi từ toạ độ world qua `cc.view`), kích thước, enabled/touch-enabled. Có tham số `?q=<chữ>` để lọc. Kiểm chứng: mở game tới màn đăng nhập, `/ui` phải liệt kê nút đăng nhập với toạ độ, `/click` vào toạ độ đó phải sang màn tiếp theo. Thêm cách dùng `/ui` vào `.claude/skills/ninja-playtest/SKILL.md` mục Setup (1–2 dòng).
- Xong: chạy 1 lần trên `master`, ghi kết quả. Nếu FAIL có sẵn thì ghi danh sách vào báo cáo, CHƯA sửa (đưa vào T4).

### T1b — Baseline cho regress + dọn file output (sau review T1)
- `regress.sh` hiện luôn FAIL vì 3 bước có lỗi sẵn (check_paths 77, check_helpers, check_guards 15). Thêm `work/tools/regress_baseline.json`: lưu danh sách vấn đề hiện tại theo từng bước (khoá ổn định, vd `"<Lệnh>:<path>"`), sinh bằng `regress.sh --update-baseline`. Bước so baseline: vấn đề MỚI (không có trong baseline) → FAIL và in ra; vấn đề baseline đã hết → in "FIXED: ..." (nhắc chạy lại --update-baseline). Exit 0 khi không có vấn đề mới.
- Muốn có khoá ổn định thì đọc output thật của từng check (`missing_data.json`, output check_helpers/check_guards) — đọc bằng `jq`/`head`, không in hết.
- Ngừng theo dõi file output: `git rm --cached` cho `work/server/server.log`, `work/tools/missing_data.json`, `work/tools/reports/regress_latest.txt` và các report json mà các scan/check ghi lại mỗi lần chạy (liệt kê chính xác bằng: chạy regress.sh rồi `git status --short`); thêm chúng vào `.gitignore`. `regress_baseline.json` THÌ commit.
- Kiểm chứng: chạy regress 2 lần liên tiếp → cả 2 exit 0 và `git status --short` sạch. Thử làm hỏng tạm 1 handler (vd cho `ChapterInfo` trả `{}`) → regress FAIL và chỉ ra đúng vấn đề mới; hoàn tác thay đổi đó (không commit).

### T1c — HUD vàng/kim cương/cấp không đổi (người dùng báo, ưu tiên cao nhất)
Người dùng chơi thật: vàng, kim cương, cấp đội (và có thể nhiều chỉ số khác) không xê dịch trên UI; chỉ thể lực thay đổi. Lỗi #5 trước đây ghi "fixed" nhưng chưa ai kiểm số trên HUD.
- Nguyên nhân Claude đã tìm (kiểm lại trước khi sửa): mock đẩy `{func_name:"PlayerAttr", data:{player_attr:{...}}}` (`work/server/index.js:121`), còn client `Player.updatePlayer(data.data)` chép từng khoá của `data.data` vào `gamePlayer` (`work/client/src/baseModel/Player.js:79-84`, `418-421`) → chỉ tạo `gamePlayer.player_attr`, `gamePlayer.gold/stone/team_lv` giữ nguyên → HUD ở `work/client/src/MainScene.js:1266` không đổi.
- Trước khi sửa: liệt kê MỌI chỗ đọc `SVRCMD.PlayerAttr` (`grep -rn "SVRCMD.PlayerAttr" work/client/src`, có ít nhất Player.js, MainScene.js, AboardView.js, SkillItem.js) và xem mỗi chỗ đọc field nào, để chọn dạng gói đúng cho tất cả. Kiểm cả chỗ server trả `player_attr` ở reply thường (vd `PlayerInfo`) xem listener của chúng đọc dạng nào — chỉ đổi gói push nếu chỉ gói push sai.
- Sửa ở server (không sửa client). Nếu server còn chỗ nào khác gửi `PlayerAttr` (grep `PlayerAttr` trong `work/server`), sửa cùng dạng.
- Kiểm cả các chỉ số khác của HUD/màn chính đọc từ `gamePlayer` (team_lv, team_exp, vip_lv, sp, ...) và các push khác (`Item`, `Equip`, `Hero`) xem client có đọc đúng dạng không — cùng loại lỗi. Ghi kết quả từng push vào báo cáo.
- Test WS giữ lại `work/tools/tests/t1c_player_attr.js`: login → mua rương bằng vàng → nhận push `PlayerAttr` → mô phỏng đúng `updatePlayer` (copy khoá của `data`) → gold mới = gold cũ − giá. In PASS/FAIL, exit code.
- Playtest bằng `/ui` (tài khoản mới, chạy tutorial bằng click thật): đọc số vàng/kim cương/cấp trên HUD trước và sau khi (1) mua 1 rương bằng vàng, (2) mua 1 rương bằng kim cương (Động lực), (3) thắng ải 1 (vàng + exp đội), (4) lên cấp đội nếu tới được. Ghi bảng trước/sau/kỳ vọng. Chụp ảnh HUD trước/sau cho (1) và (3).
- Phụ (cùng task, commit riêng): `regress.sh` không restart được mock trong sandbox vì `readlink /proc/PID/cwd` bị chặn. Thêm vào `work/server/index.js` một đường HTTP chỉ nhận từ 127.0.0.1, vd `GET /__shutdown` → `process.exit(0)`; `regress.sh` gọi nó trước, chỉ dùng vòng `readlink` khi đường này không trả lời. Không kill theo cmdline.
- Sau khi sửa: thêm dòng vào bảng "Fix status" của `playtest_log.md` cho #5 (ghi rõ lần sửa trước chưa đúng) và vào `QA_REPORT.md`.

### T2 — Kiểm lại 14 lỗi đã "fixed" bằng playtest thật
Tài khoản mới (restart mock, không `MOCK_ADMIN`). Theo đúng cột "Steps to reproduce" trong `playtest_log.md`, nhưng từ trạng thái người chơi mới: chơi intro + tutorial (guide 0→12) bằng click thật trước.
- Với từng lỗi #1–#14: chụp ảnh, ghi `verified` / `still broken` / `cannot reach (lý do)` vào cột Status của bảng "Fix status". #2 đang là "fixed (verify)" — phải xác nhận lịch điểm danh hiện ra và nút X đóng được.
- Lỗi #5/#6 kiểm số: ghi tiền trước/sau trên HUD và so với state server (`/eval` chỉ đọc, hoặc WS `PlayerAttr`).
- Lỗi #4: nâng 1 skill, ghi cấp trước/sau và vàng bị trừ đúng giá `skill_level`.
- Lỗi nào còn hỏng → thêm dòng mới vào bảng bug, sửa ở T4.
- **So với game thật** (ảnh iOS do người dùng chụp từ tài khoản thật đầu game, trong `work/tools/reference/`; mở bằng tool đọc ảnh):
  - `real_ninja_list.png`: danh sách Ninja đầu game có **Naruto (Phong), Sasuke (Hỏa), Sakura (Thủy)**, tất cả Lv.1, mỗi người 6 ô trang bị trống (+). **Danzo (Phong)** có được khi mở shop rương lần đầu (người dùng xác nhận). Phần "Ninja chưa triệu hồi" bên dưới liệt kê ninja chưa có (Hokage IV, Kakashi, ...).
  - `real_bag_all.png`: Túi → "Toàn bộ" đầu game có 2 cuốn sách đỏ/xanh lá (sách EXP kiểu Icha Icha), 1 vật phẩm số lượng 2, 1 vật phẩm tím số lượng 31, và 12 ô nhẫn thuật/kỹ năng mỗi ô số lượng 30. Tab bên phải: Toàn bộ / Hồn / Thuật / Vĩ Thú / Tiêu hao / Mảnh.
  - KHÔNG chép theo các con số do tài khoản thật đã nạp/chơi: thể lực 114/60, vàng 35.990.500, kim cương 35.800, VIP 10. Tiền tệ đầu game của bản local vẫn theo config `INIT_*`.
  - Việc cần làm: chơi tài khoản mới tới hết tutorial, chụp danh sách Ninja và Túi "Toàn bộ", đặt cạnh 2 ảnh trên, rồi liệt kê từng khác biệt (ninja nào thiếu/thừa, vật phẩm nào thiếu, số lượng). Tra id bằng `jq` trên `ConfigData.json` (`global_var` INIT_HEROS/INIT_ITEMS/INIT_EQUIPS, bảng hero, item, `box_drop` của rương đầu) để xác định khác biệt đến từ config init, tutorial hay rương shop. Hiện mock tạo hero ban đầu từ `INIT_HEROS` (`work/server/state.js:103`). Ghi mỗi khác biệt thành 1 dòng bug (severity major nếu thiếu ninja/vật phẩm), sửa ở T4.

### T3 — Playtest phần còn chưa chơi (chia 4 phiên, mỗi phiên 1 báo cáo T3a..T3d)
Theo "Coverage plan" trong skill ninja-playtest. Chỉ ghi lỗi, KHÔNG sửa trong lúc playtest. Lỗi ghi tiếp vào bảng chính `playtest_log.md` (đánh số tiếp từ 16), mục "Played OK" bổ sung những gì chạy đúng. Tính năng bị khóa hợp lệ (xem `QA_REPORT.md` mục "Không phải lỗi") ghi là locked, không phải bug.
- **T3a Tiến trình cốt truyện**: thắng map 1 ải 1 → ải 2 mở khóa → sao và thanh sao cập nhật đúng → mở rương sao → càn quét ải đã qua (trừ thể lực đúng, nhận đồ) → hết lượt/thể lực thì báo gì.
- **T3b Ninja**: tăng cấp bằng sách EXP (có được sách từ drop trước), kỹ năng, trang bị (equip/unequip, cường hóa), ninja tool, chiêu mộ ninja mới từ rương.
- **T3c Túi + shop**: dùng 1 vật phẩm tiêu hao (số lượng giảm, hiệu ứng đúng), mua bằng vàng và kim cương ở mọi shop mở được, trường hợp thiếu tiền (phải có thông báo, không trừ âm), rương 1x/10x.
- **T3d Hằng ngày + chế độ**: điểm danh, nhiệm vụ ngày (nhận thưởng, không nhận 2 lần), sự kiện, vòng quay, thư, đấu trường (đối thủ, đánh, hạng thay đổi), tháp, học viện, chiến dịch ninja, kho báu, chat thế giới (gửi tin), bang hội, cài đặt.
- Mỗi phiên kết thúc: kill `player.js` (theo PID, không pkill), tóm tắt blocker → major → minor.

### T4 — Sửa lỗi từ T1–T3
Theo quy trình `ninja-bug-scan`. Thứ tự: blocker → major → minor.
Với mỗi lỗi:
1. Tái hiện bằng WS script (đặt ở `work/tools/tests/t4_<lệnh>.js`, giữ lại làm test hồi quy).
2. Đọc listener client: `grep -n "<Lệnh>" -r work/client/src | head`, rồi `sed -n` đúng đoạn. Xác định chính xác field client đọc (kể cả trong helper và model `baseModel/*.js` đọc lại record).
3. Sửa handler (hoặc client nếu là lỗi web-only), dữ liệu từ `ConfigData.json`.
4. Chạy lại WS test + bước playtest tái hiện, chụp ảnh sau. Chạy `regress.sh` trước khi commit.
5. Cập nhật cột Status trong `playtest_log.md` và thêm dòng vào `QA_REPORT.md` (bảng Lỗi | Nguyên nhân | Sửa, tiếng Việt).
Lỗi đã biết còn mở:
- **#15** "Tăng Cấp Nhanh" tràn nút trong popup tăng cấp. Tìm chuỗi bằng `grep -rl "Tăng Cấp Nhanh" work/client/src work/client/res_vn/src` (nếu không thấy, chuỗi nằm trong file UI/ngôn ngữ của `res_vn`: tìm bằng `grep -rl --include=*.json "Tăng Cấp Nhanh" work/client/res_vn | head -3`, không quét rộng hơn). Sửa bằng chuỗi ngắn hơn (vd "Lên Cấp Nhanh"/"Tăng Nhanh") hoặc thu font cho riêng label đó. Ảnh trước/sau.

### T5 — Lưu dữ liệu khi restart mock (tùy chọn, chỉ làm sau T4)
Hiện "dữ liệu mất khi restart server" là giới hạn chấp nhận; task này bỏ giới hạn đó.
- Đọc `work/server/state.js` và chỗ `index.js` giữ player/state (`global.__player`).
- Ghi state ra `work/server/data/state.json` (debounce ~1 s sau mỗi lệnh có thay đổi, ghi file tạm rồi rename). Nạp lại khi khởi động. Thêm `work/server/data/` vào `.gitignore`.
- Bật bằng mặc định; `MOCK_RESET=1` khởi động từ tài khoản mới (xóa file). Ghi vào README.
- Test: tạo account, thắng ải 1, mua 1 rương → restart → vẫn ở ải 2, tiền/túi đúng. `regress.sh` phải dùng `MOCK_RESET=1`.

### T6 — Cập nhật tài liệu (cuối cùng, mỗi task cũng cập nhật phần của mình)
- `work/README.md` mục "Tài khoản test" đang sai: giờ tài khoản mới bắt đầu như game thật (config `INIT_*`: Lv.1, VIP 8, 1.000.000 vàng, 10.000 kim cương, 60 thể lực, Rock Lee + 6 nhẫn thuật khởi đầu); hồ sơ admin cũ chỉ có với `MOCK_ADMIN=1`. Thêm `regress.sh` và `MOCK_RESET` (nếu làm T5) vào mục công cụ.
- `CLAUDE.md` mục "Trạng thái hiện tại": 1–3 dòng, số lỗi mở thực tế, chỉ tới `TASKS_NEXT.md`.
- Nếu phát hiện bẫy mới (loại lỗi lặp lại), thêm 1–2 dòng vào mục tương ứng của `.claude/skills/ninja-bug-scan/SKILL.md`. Không viết lại skill.

---

## 4. Claude sẽ review gì (tự kiểm trước khi nộp)
- Có vi phạm mục 1 không (file cấm, pkill, seed giả, id bịa, replay giả).
- Mỗi "đã sửa" có bằng chứng chạy lại đúng bước tái hiện; `regress.sh` PASS trên nhánh.
- Nguyên nhân gốc đúng chỗ (không vá triệu chứng ở client khi lỗi ở dữ liệu server).
- Handler chịu params xấu; lệnh mua/dùng trừ state thật; lỗi đi qua `pkg.error`.
- Diff gọn: không đổi file ngoài phạm vi, không reformat file lớn, không commit ảnh/log output cũ.
