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


## CỔNG PHÁT HÀNH (người dùng chốt 2026-10-31 22:50) — chưa qua thì KHÔNG thuê VPS, KHÔNG triển khai, KHÔNG đóng gói
1. `work/tools/bugs.md`: 0 bug blocker/major ở trạng thái open.
2. Click thật (player.js, có ảnh từng bước) từ tạo tài khoản tới cấp đội ≥ 30, vào thử MỌI tính năng mở theo cấp: không toast lỗi, không màn kẹt, `_listenerErrorCount` không tăng.
3. regress.sh PASS hết + journey.js + multi.js PASS trên server người dùng 8899.
4. Người dùng tự chơi trên 8080 và xác nhận ổn.
Mọi job mới chỉ được làm việc phục vụ 4 điều trên cho tới khi qua cổng.

## 1. Luật cứng (vi phạm = review trả lại)
- Không ghi gì cần giữ (bằng chứng, ảnh, log, script, clone) vào `/tmp`: máy tắt là mất. Ảnh/log vào `work/tools/reports/<T>/`, script vào `work/tools/`. Chỉ hồ sơ Chrome tạm được ở /tmp.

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

**Ảnh**: task playtest/UI (T2, T3, T7) chạy bằng `deepseek-v4-flash-vision-exp`, model đọc được ảnh. Click LUÔN theo toạ độ từ `/ui` (chính xác hơn ước lượng từ ảnh). Ảnh dùng để bắt lỗi hiển thị `/ui` không thấy: chữ chồng nhau/tràn nút, icon/ảnh thiếu, vùng đen/trống, số bị cắt, chữ Trung/Anh lẫn. Mở ảnh bằng tool đọc ảnh ở các màn cần kiểm, không chụp/đọc tràn lan (mỗi ảnh tốn token). Task code-only chạy `deepseek-v4-flash` (không đọc được ảnh): chỉ dùng `/ui` + `/log`. Ảnh tham chiếu `work/tools/reference/*.png` có mô tả bằng chữ ở T2 và T7.

**Song song**: khi một test nền đang chạy (sweep ~6 phút, chờ game load 60–90 s), làm việc độc lập khác (đọc listener, viết test WS, cập nhật docs). Không ngồi chờ. Một phiên `player.js` tại một thời điểm; không chạy sweep cùng lúc playtest (chung state server).

**Git**
- Làm mỗi task trên nhánh riêng `task/T<n>-<tên-ngắn>` tách từ `master`. Commit nhỏ, mỗi lỗi một commit, message dạng `fix(server): BuyBox trừ kim cương cho Động lực (#6)`.
- Chỉ `git add` đúng file mình sửa (không `git add -A`: repo có ảnh/log output cũ).
- Không push, không merge vào `master`. Claude review rồi mới merge.

**Sửa theo loại lỗi**: mọi bug phải đi qua quy trình "NGUYÊN TẮC SỐ 1" trong `work/tools/dsh/LESSONS.md` (phát biểu loại → liệt kê tầng → liệt kê mọi thể hiện → sửa hết → thêm kiểm tự động cho cả loại). Báo cáo có mục `## Loại lỗi` với bảng thể hiện.

## 2. Giao nộp mỗi task (để review nhanh)

Tạo `work/tools/reports/T<n>.md`:
```
# T<n> — <tên>
Nhánh: task/T<n>-...   Commits: <hash ngắn> ...
## Đã làm
- <lỗi/tính năng> → nguyên nhân gốc (file:dòng) → cách sửa (file:dòng)
## Loại lỗi
- Loại: <hành vi người chơi thấy>; bảng: thể hiện | tầng đã kiểm | đúng/sai | bằng chứng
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
- **Bổ sung sau khi người dùng chơi thử (loại lỗi "con số không đổi")**: mua vàng bằng kim cương (nút + vàng → `ShopGold.js:122` gửi `BuyGoods2 [ConfigGoods2.ID_GOLD]`) trừ kim cương nhưng vàng không tăng: `work/server/handlers/z_seed_shop.js:20-24` chỉ `charge()` mà không trao hàng, không tăng lượt `PLAYER_GOODS2_COUNT_ID_*` (client đọc qua `DailyGet`), không có bạo kích `Goods2Crit`. `BuyShopGoods` (cùng file) cùng kiểu. Áp NGUYÊN TẮC SỐ 1: rà MỌI handler mua/bán/đổi/dùng/nâng cấp/nhận thưởng/quét ải/điểm danh/thư/nhiệm vụ: trừ đúng theo config VÀ trao đúng theo config (bảng `goods2`, `shop`, `box`, ... — đọc cột thưởng bằng `jq`), bộ đếm lượt/ngày tăng, push đúng dạng. Mua thể lực (`ShopSp.js` cũng dùng `BuyGoods2`) phải được kiểm.
- Bước regress mới `delta_audit` (`work/tools/delta_audit.js`): trên state mới, gọi từng handler thay đổi state với params hợp lệ lấy từ config, chụp state trước/sau, FAIL nếu: chỉ có trừ mà không có cộng (charge-only), không đổi gì mà không trả lỗi (no-op), hoặc lượng cộng khác config. Có danh sách ngoại lệ có lý do (vd lệnh chỉ đọc).
- Sau khi sửa: thêm dòng vào bảng "Fix status" của `playtest_log.md` cho #5 (ghi rõ lần sửa trước chưa đúng) và vào `QA_REPORT.md`.

### TS — ĐẶC TẢ GAMEPLAY = "đáp án" cho mọi test (làm TRƯỚC TJ, chạy song song, chỉ đọc)
Người dùng yêu cầu nắm CHÍNH XÁC game chơi thế nào trước khi test hành trình: có những tính năng gì, mở ra sao, sự kiện, vật phẩm, mọi phép cộng trừ số lượng. Nguồn sự thật: `work/decoded/res_vn/res/ConfigData.json` (jq/python, không cat), code client `work/client/src` (listener, view, model), và src của app iOS gốc (chỉ đọc). KHÔNG đoán: mỗi con số ghi nguồn (bảng.cột hoặc file:dòng).
Đầu ra:
1. `work/docs/game_spec/<tính-năng>.md` — mỗi tính năng một file, cùng mẫu: **Lối vào** (nút/màn, điều kiện mở: cấp đội/VIP/ải/bước tutorial — nguồn) · **Lệnh** client gửi + params + field reply client đọc (file:dòng) · **Quy tắc** (giá, phần thưởng, công thức, giới hạn lượt/ngày, giờ reset, bạo kích, xác suất, trần cấp) với bảng config + cột · **Hiệu ứng phụ** (nhiệm vụ/thành tựu/battle pass/sự kiện/chấm đỏ/thư nào tăng) · **Kỳ vọng cho tài khoản mới** (số cụ thể) · **Hiện trạng mock** (handler file:dòng, đúng/sai/thiếu so với đặc tả).
2. `work/docs/game_spec/INDEX.md` — bảng mọi tính năng: tên VN, lối vào, mở ở cấp, trạng thái mock (đúng/sai/thiếu/locked hợp lệ), link file.
3. `work/tools/spec/oracle.js` — module tính giá trị kỳ vọng từ config (vd `expectedHeroLevelAfterExp(heroId, lv, exp, n)`, `boxPrice(boxId, count)`, `goods2Row(id, count)`, `teamLevelUnlocks(lv)`, `newAccountState()`), có test tự kiểm; delta_audit và TJ dùng nó làm kỳ vọng thay vì tự viết số.
Chia 2 job song song (mỗi job một clone, một nhánh, một báo cáo):
- **TSa — Nhân vật & kinh tế**: tài khoản mới (INIT_*, tutorial/guide trao gì ở bước nào, thư tân thủ, rương đầu), đổi tên, cấp đội (exp, mở khoá theo cấp), ninja (lên cấp bằng sách EXP / tăng cấp nhanh, kỹ năng, thiên phú, tiến giai, sao, linh hồn/mảnh, triệu hồi), trang bị/nhẫn thuật/ngọc/ninja tool/bí kíp/Vĩ thú/Bát Môn, túi (loại vật phẩm, tab, dùng), mọi shop, rương, vòng quay, đổi vàng/thể lực, VIP, nạp.
- **TSb — Chế độ & hằng ngày & sự kiện**: cốt truyện (ải, sao, rương sao, càn quét, auto, lượt/ngày, thể lực), tháp, tháp vô hạn, học viện, chiến dịch ninja, kho báu, đấu trường (+ thưởng hạng qua thư), tranh bá, thí luyện, chinh phục, nhiệm vụ thức tỉnh, boss, bang hội; điểm danh, nhiệm vụ ngày, thành tựu, battle pass, thư, chat, bạn bè; **Hoạt động/sự kiện**: liệt kê TOÀN BỘ sự kiện trong config, điều kiện/thời gian mở, phần thưởng, sự kiện nào phải hiện cho tài khoản mới hôm nay.
Không sửa code game trong TS (chỉ viết docs + oracle.js + test của oracle). Lỗi tìm thấy: ghi vào `playtest_log.md` (bảng bug) với nguồn đặc tả.

### TJ — HÀNH TRÌNH NGƯỜI CHƠI MỚI (ưu tiên CAO NHẤT, chạy trước mọi T3/T4 còn lại)
Người dùng chơi thử thật trên http://127.0.0.1:8080/index.html và không chơi bình thường được: ninja không lên cấp được, không đổi tên được, vật phẩm khi tạo tài khoản sai số lượng, Hoạt động thiếu sự kiện. Mục tiêu: MỘT người chơi mới tạo tài khoản và chơi liền mạch mọi tính năng cơ bản như game thật, không gặp lỗi. Model: `deepseek-v4-flash-vision-exp` (đọc ảnh, so với ảnh tham chiếu). Kỳ vọng mỗi bước lấy từ `work/docs/game_spec/` + `work/tools/spec/oracle.js` (TS) — không tự đoán.
Cách làm: tài khoản mới → chơi theo đúng thứ tự dưới đây bằng click thật (`/ui` + ảnh). Mỗi bước: kỳ vọng (như game thật) | thực tế | đạt/không. Bước nào hỏng thì DỪNG chơi, tìm nguyên nhân gốc, sửa (server ưu tiên), áp NGUYÊN TẮC SỐ 1 cho cả loại, test lại đúng bước đó bằng click thật, commit, rồi chơi tiếp. Không bỏ qua bước nào.
1. Đăng ký tài khoản mới → chọn server → vào game → intro → hết tutorial (bấm theo bàn tay hướng dẫn).
2. Đổi tên nhân vật (bấm avatar → đổi tên): tên mới hiện trên HUD/màn chính; trùng tên/chứa ký tự cấm báo lỗi đúng.
3. Túi lúc mới vào: so `work/tools/reference/real_bag_all.png` (2 sách EXP, 1 vật phẩm ×2, 1 vật phẩm tím ×31, 12 ô thuật ×30). Ninja lúc đầu: so `real_ninja_list.png` (Naruto, Sasuke, Sakura; Danzo khi mở rương đầu). Tìm nguồn đúng (config `INIT_*`, thưởng tutorial, thư tân thủ, rương đầu) — đọc listener/guide để biết game thật trao ở bước nào; không bịa số.
4. Lên cấp ninja: dùng sách EXP (Tăng cấp / Tăng cấp nhanh) → cấp + chỉ số tăng, sách giảm; hết sách thì báo đúng. Lên cấp đội (team) sau các trận: thanh exp, popup lên cấp, mở khoá tính năng theo cấp.
5. Kỹ năng, trang bị (mặc/tháo/cường hoá), nhẫn thuật, tiến giai (UpgradeQuality).
6. Cốt truyện: ải 1→5, sao, rương sao, càn quét, auto ải; lượt/ngày giảm.
7. Hằng ngày: điểm danh (tài khoản mới phải là 0 lần), nhiệm vụ ngày (làm → tiến độ tăng → nhận), thư (nhận quà), Hoạt động: danh sách sự kiện phải đủ như config sự kiện đang mở (đối chiếu bảng sự kiện trong ConfigData.json bằng jq: mỗi sự kiện đang trong thời gian/điều kiện mở phải hiện và làm được).
8. Shop + rương (1x, 10x), vòng quay, đổi vàng bằng KC — số trên HUD đổi đúng.
9. Các chế độ theo cấp mở: đấu trường (đánh, hạng, thưởng thư), tháp, học viện, chiến dịch, kho báu, Vĩ thú, bí kíp — vào được, chơi được 1 lượt, thưởng về đúng.
10. Chat thế giới, bạn bè, cài đặt, đăng xuất → đăng nhập lại.
Giao nộp ngoài báo cáo: `work/tools/journey/steps.json` — kịch bản hành trình dạng chữ (màn kỳ vọng = chữ phải có trong `/ui`; hành động = click node có chữ X / toạ độ dự phòng) + `work/tools/journey/replay.js` chạy lại kịch bản bằng player.js và in PASS/FAIL từng bước. Đây là test hồi quy "chơi từ đầu" chạy sau mọi task.

### T1c-3 — Phủ HẾT loại lỗi "con số không đổi" (sau review T1c)
Review T1c tìm thấy còn nhiều handler thay đổi state là stub (không trừ / không trao / trả sai): danh sách đầy đủ ở mục `## Review` của `work/tools/reports/T1c.md`. Nguyên nhân: `delta_audit` chỉ kiểm danh sách tự chọn.
- `work/tools/delta_audit.js` phải TỰ liệt kê mọi handler HIỆU LỰC (handler nạp sau cùng thắng: cùng thứ tự nạp như `index.js` — đọc chỗ nạp trong `index.js`). Mỗi handler thuộc đúng 1 nhóm: (a) có case kiểm delta theo config; (b) `READ_ONLY` — gọi xong state không đổi (audit tự kiểm điều này); (c) `EXEMPT` kèm lý do 1 dòng (vd cần replay thật: `AfterGroupFight`, `Cross*Fight`, `DarkArenaFight`, `RaidStart`). Handler mới không thuộc nhóm nào → FAIL. In bảng đếm 3 nhóm.
- Sửa từng handler stub trong danh sách review theo config (`jq` trên `ConfigData.json`: bảng `beast*`, `gem*`, `ninja_tool*`, `talent*`/`tf*`, `team_level` (thưởng cấp), `task*`, `tower*`, `battle_pass*`, `guild*`, `gift*`...). Mỗi lệnh: đọc listener client để biết field và NGHĨA con số; trừ đúng, trao đúng, bộ đếm đúng.
- `After*Fight` (thưởng sau trận ải/tháp/học viện/nhiệm vụ/ninja): kiểm vàng, exp đội, exp hero, vật phẩm rơi được cộng thật và khớp popup kết quả.
- Nếu một lệnh chưa có dữ liệu config để làm đúng: trả `{error:{code,msg}}` tiếng Việt rõ ràng (không giả thưởng), đưa vào EXEMPT kèm lý do.
- Playtest bằng `/ui` 3 lệnh tiêu biểu khác nhau (vd nâng skill thiên phú, nâng Vĩ thú, nhận thưởng cấp) — bảng trước/sau/kỳ vọng.

### T2 — Kiểm lại 14 lỗi đã "fixed" bằng playtest thật
Model: `deepseek-v4-flash-vision-exp` (đọc ảnh). Mỗi khi một nút "không ăn": MỞ ẢNH trước, tìm bàn tay/mũi tên/bubble hướng dẫn và bấm ĐÚNG vật được chỉ (lấy toạ độ từ `/ui`). Lớp hướng dẫn chặn mọi chỗ khác.
- Lỗi #16 (từ T1c3): màn đội hình Ải 1 trên tài khoản mới, bàn tay chỉ thẻ Rock Lee ở hàng trên (`t1c3r_34_lineup3.png`, ≈ x 390, y 140) trong khi cả 3 ninja đã được chọn sẵn. Bấm đúng thẻ đó trước. Nếu bấm làm BỎ chọn/kẹt hướng dẫn → đó là lỗi thật: tìm nguyên nhân (đội hình lưu sẵn từ server? `GetLastGuide` bước sai? ninja khởi đầu khác game thật — xem mục so sánh dưới) và ghi rõ tầng.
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

### T3q — Quét theo 9 loại lỗi người chơi thật (song song với T3, chia nhiều job)
Nguồn: `work/tools/reference/player_bug_reports.md` (13 lỗi người chơi gặp ở bản APK/IPA trước) và mục "Player-reported bug classes" trong `.claude/skills/ninja-bug-scan/SKILL.md`. Mỗi loại = 1 job, 1 nhánh, 1 báo cáo (T3q1..T3q9); mỗi job: kiểm đúng các lỗi ví dụ trước, rồi LIỆT KÊ TOÀN BỘ thể hiện cùng loại, sửa hết, thêm 1 bước kiểm tự động vào regress.
- T3q1 Văng game · T3q2 Kẹt/đứng im (auto ải, "Trận trước chưa kết thúc") · T3q3 Không vào được màn khi đang ở trạng thái khác · T3q4 Thiếu hiệu ứng phụ (nhiệm vụ/thành tựu/battle pass/thư thưởng hạng đấu trường) · T3q5 Báo lỗi sai · T3q6 Lỗi riêng nền tảng (quét tĩnh 40 file nhánh native/iOS, Date string, sort, chữ hoa/thường tên file, timer) · T3q7 Vật phẩm không về túi · T3q8 Nút chết mọi màn · T3q9 Chữ/phông/màu.
- Job nào cần mock cổng riêng (`MOCK_PORT`) để chạy song song với job khác. Job cần browser dùng player.js cổng khác (9334, 9335...).
- Ưu tiên: T3q2, T3q1, T3q7, T3q4 (người chơi khó chịu nhất), rồi các loại còn lại.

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

### T5 — Backend thật: PostgreSQL + ledger, nhiều tài khoản, 3 server (làm sau T4)
Mục tiêu người dùng: chạy online 3 server, mỗi server 50–150 người (sau mở rộng), và sau này admin tra user/bug, sửa dữ liệu, phát quà (T7). Chọn PostgreSQL (đã chạy sẵn trên máy, 127.0.0.1:5432) + Redis tuỳ chọn (6379) cho session/xếp hạng. Không dùng SQLite/JSON file.
Chia 3 phần, mỗi phần một nhánh và một báo cáo (T5a, T5b, T5c).

**Nguyên tắc thiết kế (bắt buộc)**
- Thư viện: `pg` (node-postgres). Thêm vào `work/server/package.json`; không ORM.
- Cấu hình DB: đọc file `~/.config/ninja-game/db.env` (đã tạo bằng `work/server/db/bootstrap.sh`, người dùng chạy sudo một lần; dùng chung cho mọi worktree; có thể đè bằng biến môi trường `PG*` hoặc `NINJA_DB_ENV=<đường dẫn>`): `PGHOST, PGPORT, PGDATABASE=ninja, PGUSER=ninja, PGPASSWORD`. Có DB `ninja_test` riêng cho regress. Không hard-code mật khẩu, không in mật khẩu ra log/báo cáo.
- Role/DB đã có sẵn (bootstrap.sh, extension `citext` đã bật). Nếu kết nối thất bại: dừng, ghi báo cáo, không tự lách.
- **Chạy song song**: T5 làm trong worktree riêng, cùng lúc với job sửa game ở cổng 8899. Commit ĐẦU TIÊN của T5a: cho cổng mock cấu hình được qua `MOCK_PORT` (mặc định 8899) trong `work/server/index.js`, `work/tools/regress.sh` và mọi tool/test gọi 8899. Job T5 luôn chạy `MOCK_PORT=8898`; TUYỆT ĐỐI không gọi `/__shutdown` hay restart gì ở 8899, không chạy player.js/static (kiểm bằng WS script).
- Migration: file SQL đánh số `work/server/db/migrations/001_init.sql`, `002_...`; bảng `schema_migrations`; `node db/migrate.js` chạy các file chưa áp dụng, trong transaction. Không sửa migration đã commit — thêm file mới.
- Handler KHÔNG phải viết lại: giữ mô hình hiện tại (state trong RAM theo từng nhân vật đang online). Tầng lưu trữ mới ở `work/server/db/` nạp state của nhân vật khi đăng nhập và ghi lại sau mỗi lệnh có thay đổi, trong MỘT transaction cùng ledger. `state.js` chuyển từ một người chơi toàn cục sang theo từng kết nối/nhân vật; `global.__player` phải trỏ đúng nhân vật của lệnh đang chạy (tìm mọi chỗ dùng `global.__player`/`STATE` bằng MCP `search_code` trước khi đổi).
- Ledger tự động, không cần sửa từng handler: trước mỗi lệnh chụp số dư (gold, stone, sp, các điểm tiền tệ, exp/level, số lượng từng vật phẩm/hero), sau lệnh so sánh; mỗi khác biệt ghi 1 dòng ledger với `cmd` = tên lệnh, `params` rút gọn.

**Schema tối thiểu (001_init.sql)**
- `servers(id smallint pk, name, status text check in ('open','maintenance','closed'), open_at, created_at)` — seed 3 server: `S1 Làng Lá`, `S2 Làng Cát`, `S3 Làng Sương Mù`.
- `accounts(id bigserial pk, username citext unique, pass_hash text, created_at, last_login_at, last_ip inet, banned_until timestamptz, ban_reason)` — mật khẩu băm `crypto.scrypt` + salt; không lưu mật khẩu rõ.
- `characters(id bigserial pk, account_id fk, server_id fk, name unique per server, level, vip_lv, gold bigint, stone bigint, sp int, created_at, last_seen_at, data jsonb)` — `data` giữ phần state còn lại (tiến độ ải, tutorial, nhiệm vụ...). unique (account_id, server_id).
- `character_heroes(character_id, hero_id, data jsonb, pk(character_id, hero_id))`, `character_items(character_id, item_id, amount, pk)`, `character_equips(...)` — tách bảng để admin truy vấn/sửa được.
- `ledger(id bigserial, character_id, ts, cmd, kind text ('gold','stone','sp','item','hero','exp',...), ref_id, delta bigint, before bigint, after bigint, source text ('player','admin','system'), admin_id null, params jsonb)` + index (character_id, ts), (cmd, ts).
- `mail(id, character_id, title, body, attachments jsonb, created_at, read_at, claimed_at, expires_at, source)`, `gift_codes(code pk, rewards jsonb, max_uses, per_account int, server_id null, starts_at, expires_at, created_by)`, `gift_code_uses(code, character_id, used_at, pk)`, `announcements(id, server_id null, text, starts_at, ends_at)`, `recharge_packages(...)`, `recharge_orders(...)` (chỉ ghi nhận, chưa thanh toán thật).
- Endpoint `/__shutdown` (T1c, chỉ cho test local) phải tắt khi chạy online: chỉ bật khi `MOCK_TEST=1`.
- `error_log(id, ts, character_id null, cmd, params jsonb, message, stack)` — `index.js` ghi mọi exception của handler vào đây (ngoài server.log).
- `admin_users`, `admin_audit_log` — để T7 dùng (tạo bảng ở T5a).

**T5a — Schema, migration, tài khoản thật, chọn server**
- `/auth` signup/signin dùng `accounts` (băm mật khẩu, sai mật khẩu → lỗi đúng chuỗi client hiển thị), `get_server_list` trả 3 server từ bảng `servers` (server `maintenance`/`closed` hiển thị đúng trạng thái client hỗ trợ — đọc listener trước).
- Vào game ở server X: chưa có nhân vật → tạo từ config `INIT_*` như hiện tại; có rồi → nạp từ DB.
- Test WS: 2 tài khoản khác nhau trên cùng server có dữ liệu riêng; 1 tài khoản có 2 nhân vật ở S1 và S2 riêng biệt; sai mật khẩu bị từ chối.

**T5b — Lưu state + ledger**
- Ghi sau mỗi lệnh có thay đổi (transaction: cập nhật characters/items/heroes + ledger). Lệnh lỗi (`{error}`) không ghi gì.
- Test: tài khoản mới → thắng ải 1 → mua 1 rương vàng, 1 rương kim cương → restart mock → đăng nhập lại: vẫn ở ải 2, vàng/kim cương/túi đúng; `SELECT` ledger cho đúng các dòng (cmd, delta, before, after) và tổng delta = số dư cuối − số dư đầu.
- `MOCK_RESET=1` (dùng cho regress): xoá dữ liệu nhân vật test (chỉ trong DB `ninja_test` riêng — `regress.sh` dùng `PGDATABASE=ninja_test`), không đụng DB chính.

**T5c — Tải và ổn định**
- Script `work/tools/load_test.js`: N client WS giả (mặc định 150 / server × 3), mỗi client đăng nhập rồi lặp các lệnh thường (ChapterInfo, BuyBox, BeforeFight/AfterFight, chat) trong 5 phút. Báo p50/p95 thời gian trả lời, số lỗi, RAM, số kết nối Postgres. Mục tiêu: p95 < 200 ms, 0 lỗi, không rò kết nối (dùng `pg.Pool`, max ~20).
- Kết nối rớt giữa chừng không mất dữ liệu đã trả lời thành công.

### T7 — Web admin GM (làm sau T5)
Mẫu UI do người dùng gửi: `work/tools/reference/admin_ui_ref.png` (bạn không xem được ảnh — mô tả dưới đây là đủ). Giao diện tối (nền xanh đen, thẻ bo góc, chữ trắng, nhấn màu cam/vàng cho mục đang chọn, nút chính xanh dương), tiếng Việt.
- Thanh trên: tên "Hỏa Chí Shinobi" + dòng phụ "Trang quản lý GM - Hỗ trợ tài khoản"; ô chọn server ("Server 1"); bên phải chọn ngôn ngữ ("Tiếng Việt") và nút "Đăng xuất".
- Menu trái theo nhóm: **Bắt đầu**: Tổng quan. **Vận hành**: Đóng / mở server, Chu kỳ (lịch sự kiện/reset), Thông báo. **Hành chính**: Tài khoản, Hộp thư & Vật phẩm, Tiền & Thể lực, Nạp & các gói. **Quà thưởng**: Quà Battle Pass, Giftcode. **Lịch sử**: Lịch sử, Thiết lập GM.
- Trang Tổng quan: 3 thẻ số (đang online, số tài khoản, số server), khối "Thao tác thường dùng" lưới 2×3 nút tắt: Hộp quà & Vật phẩm, Nạp & các gói, Quà Battle Pass, Mã Quà Tặng, Tài Khoản, Đóng / nạp server.

**Kiến trúc**
- Service riêng `work/admin/` (Node, cổng 8890, chỉ bind 127.0.0.1 cho tới khi có TLS), dùng chung DB Postgres với game. Frontend tĩnh không cần build (HTML + JS thuần hoặc một thư viện qua CDN có phiên bản cố định), không Chinese/English lẫn.
- Đăng nhập admin bằng `admin_users` (mật khẩu băm, session cookie HttpOnly), vai trò `viewer` / `gm` / `owner`. Tài khoản owner đầu tiên tạo bằng lệnh CLI `node admin/create_admin.js`.
- MỌI thao tác ghi (đổi tiền, gửi thư, ban, tạo giftcode, đóng server...) phải: chạy trong transaction, ghi `admin_audit_log` (admin, hành động, đối tượng, trước/sau), và với tiền/vật phẩm ghi `ledger` source=`admin`. Nếu người chơi đang online: báo cho game server qua một kênh nội bộ (HTTP 127.0.0.1 hoặc Postgres `LISTEN/NOTIFY`) để đẩy `PlayerAttr`/thư mới ngay, không bắt người chơi đăng nhập lại.
- Id vật phẩm/hero trong form chọn từ danh sách lấy ở `ConfigData.json` (tên tiếng Việt), không gõ id tay.

**T7a — Nền + Tổng quan + Tài khoản + Tiền & Thể lực + Lịch sử**
- Tài khoản: tìm theo username / tên nhân vật / id; xem chi tiết từng server (cấp, VIP, tiền, hero, túi, tiến độ ải, lần đăng nhập cuối, IP); ban/bỏ ban có lý do và thời hạn; đặt lại mật khẩu.
- Tiền & Thể lực: cộng/trừ vàng, kim cương, thể lực, VIP, cấp cho 1 nhân vật (bắt buộc nhập lý do).
- Lịch sử: xem ledger (lọc theo nhân vật, lệnh, loại, thời gian) và `admin_audit_log`; xem `error_log` (truy lỗi: lệnh, params, stack, nhân vật).
**T7b — Hộp thư & Vật phẩm, Giftcode, Thông báo, Đóng/mở server, Chu kỳ, Nạp & các gói, Quà Battle Pass, Thiết lập GM**
- Hộp thư: gửi thư kèm vật phẩm cho 1 nhân vật / cả server; người chơi nhận trong hộp thư game thật (handler thư phải đọc bảng `mail`).
- Giftcode: tạo hàng loạt, giới hạn lượt, hạn dùng, theo server; người chơi nhập trong game (tìm lệnh đổi code của client) → kiểm trùng, phát thưởng, ghi `gift_code_uses` + ledger.
- Đóng/mở server: đổi `servers.status`; server đóng/bảo trì thì người chơi không vào được và thấy thông báo đúng.

**Kiểm chứng T7**: mỗi chức năng có test API (script Node) + playtest: admin cộng 1.000 vàng cho nhân vật đang online → HUD trong game đổi ngay (đọc `/ui`); gửi thư → thư hiện trong game và nhận được; giftcode dùng 2 lần → lần 2 bị từ chối. Chụp ảnh từng trang admin cho Claude so với mẫu.

### T8 — Đóng gói ra mắt: .ipa (iOS), .apk (Android), chạy trên giả lập
Người dùng dự kiến ra mắt game: build iOS .ipa, Android .apk, và chạy được trên giả lập Android (LDPlayer/BlueStacks/MuMu — x86_64 và arm64).
**T8a — Khảo sát (chỉ đọc, chạy song song được, không cần mock)**: viết `work/tools/reports/T8a.md` trả lời bằng bằng chứng (lệnh + output rút gọn):
1. Bản gốc (file .ipa không còn; bản đã giải nén, chỉ ĐỌC: `<thư mục gốc dự án chính>/work/ipa/Payload/Ninja Rebirth: Monster Reborn.app`, ~1 GB): engine gì và phiên bản (cocos2d-x JSB? `strings` trên binary chính tìm "cocos2d-x-", "SpiderMonkey"); script là `.js` hay `.jsc` (đã mã hoá xxtea?); tài nguyên mã hoá thế nào (đã có bộ giải mã ở `work/decoder/`); địa chỉ server và server list lấy từ đâu (file nào, có cần build lại không); bundle id, phiên bản, các framework/SDK bên thứ ba (thanh toán, analytics, push) — liệt kê, vì phải gỡ/thay khi tự phát hành. Dùng `unzip -l` / `unzip -p` lấy đúng file, `strings ... | grep -m5`, không quét cả thư mục.
2. Phương án và đánh giá cho từng nền tảng (độ khó, hiệu năng, kích thước, thời gian, cần máy/tài khoản gì):
   - (A) WebView: bọc client web hiện tại (`work/client`) bằng Capacitor (hoặc Cordova) → apk/ipa. Kiểm: cocos2d-html5 chạy WebGL trong Android WebView; cách nhúng `res` (~ kích thước), cấu hình server.
   - (B) Native: build lại bằng cocos2d-x JSB cùng phiên bản với bản gốc (Android NDK trên Linux), dùng lại `src` + `res`.
   - (C) Repack IPA gốc (chỉ iOS): thay script/cấu hình server rồi ký lại.
   - iOS cần macOS + Xcode + Apple Developer (99 USD/năm) để ký; nêu lựa chọn: máy Mac, GitHub Actions `macos` runner, hoặc ký ad-hoc/AltStore cho test.
3. Đề xuất phương án cho từng nền tảng + danh sách việc (T8b...) để làm, có ước lượng. Chỉ khảo sát — không build, không cài gói hệ thống.
**Quyết định của người dùng (2026-10-31)**: phát hành tự do qua gofile.io (không App Store/Play). Sản phẩm cuối (tên file chốt): **`hokage-naruto-1.0.1-unsigned.ipa`** (repack bundle gốc, chưa ký — người dùng tự ký bằng KSign; bản mẫu cũ: `ban_test_ios.ipa` ở thư mục gốc) và **`hokage-naruto-1.0.1.apk`** (bản mẫu cũ: `ban_test_anbdroid.apk`). Phiên bản app 1.0.1 (iOS `CFBundleShortVersionString` / Android `versionName`), đặt file ra `dist/` (gitignore) (phương án A Capacitor; B dự phòng). Gói ĐẦY ĐỦ asset, nén tối đa, dung lượng mục tiêu 500–900 MB. Test Android trên Waydroid đang chạy ở máy này (adb qua `waydroid` IP) + giả lập; agent được dùng Waydroid để tự test. Người dùng kiểm bản web http://127.0.0.1:8080/index.html TRƯỚC, đóng gói sau. Thứ tự: làm SAU khi game hết bug, có server online, đăng ký tài khoản, admin (T2–T7).
**T8b+ (lập sau khi Claude duyệt T8a)**: cấu hình server production (domain + `wss://` TLS, không IP cứng), tắt `/__shutdown`, xoá mọi chữ "Bản test"/MOCK, icon/tên app, build ký, test trên giả lập + máy thật, tối ưu tải (nén ảnh, gộp atlas, cache), kích thước gói.

**T8b — Đóng gói lại app gốc (cách làm được trên Linux, chốt 2026-10-31 tối)**
Hai gói mẫu ở thư mục gốc là bản native cocos2d-x JSB: `ban_test_anbdroid.apk` (`lib/*/libcocos2djs.so`, `assets/main.jsc`, `assets/project.json`, 505 file `assets/src/`) và `ban_test_ios.ipa`. Không build engine mới: giữ binary gốc, thay script + tài nguyên.
1. Giải nén vào `dist/build/` (KHÔNG sửa 2 file mẫu). Thay `src/` bằng `work/client/src` đã sửa (xoá `.jsc` cùng tên để engine nạp `.js`, hoặc biên dịch lại `.jsc` nếu engine bắt buộc — kiểm bằng chạy thử), đặt địa chỉ server (auth HTTP + WebSocket) qua MỘT file cấu hình; không để IP production 180.93.102.45.
2. Tài nguyên: bản đầy đủ, nén tối đa, tổng 500–900 MB (người dùng chốt).
3. Android: `zipalign` + `apksigner` (Android build-tools; cài qua sdkmanager hoặc jar apksig từ Google Maven) ký bằng keystore riêng của dự án (lưu ngoài repo, `~/.config/ninja-game/`). Đặt versionName 1.0.1 → `dist/hokage-naruto-1.0.1.apk`. Kiểm trên Waydroid (`waydroid app install`), server truy cập từ Waydroid qua IP host của bridge.
4. iOS: thay `Payload/<app>.app/src` + res, sửa `Info.plist` CFBundleShortVersionString 1.0.1, xoá `_CodeSignature`/`embedded.mobileprovision`, nén lại → `dist/hokage-naruto-1.0.1-unsigned.ipa` (người dùng ký bằng KSign).
5. CẦN NGƯỜI DÙNG QUYẾT trước khi đóng gói: địa chỉ server công khai mà điện thoại sẽ kết nối (IP LAN, tên miền + TLS, hay tunnel). Cho tới khi có: build bản trỏ IP host cho Waydroid.

### T9 — Triển khai lên VPS (người dùng thuê VPS VN 12–32 USD/tháng, 2026-10-31)
Cấu hình chốt (người dùng: 1–2 server × 25–50 người): 1–2 vCPU / 2 GB RAM / 20–40 GB SSD (đo: game 76 MB, admin 81 MB), Ubuntu 22.04/24.04, đặt ở Việt Nam. Chờ người dùng gửi IP + quyền SSH bằng khoá (+ tên miền nếu có).
- `work/deploy/` (script chạy lại được, không chứa bí mật): cài Node LTS + Postgres 16, user hệ thống `ninja`, `db.env` sinh trên VPS (chmod 600, không vào repo), migrate, systemd cho game server + admin (tự khởi động lại, log journald), tường lửa ufw: chỉ mở SSH + cổng game (HTTP auth + WebSocket); admin CHỈ bind 127.0.0.1, truy cập qua `ssh -L 8890:127.0.0.1:8890`.
- Sao lưu: `pg_dump` hằng ngày, giữ 14 bản, kiểm khôi phục được.
- Có tên miền: TLS (Caddy/nginx + Let's Encrypt) cho auth + `wss://`; không có thì chạy IP trước.
- Cập nhật: `deploy/update.sh` kéo commit master đã review, migrate, restart có chờ ghi xong (persist idle) → không mất dữ liệu người chơi.
- Kiểm sau triển khai: journey.js + multi.js chạy từ máy này trỏ IP VPS; load_test rút gọn; đo ping.
- T8b đóng gói trỏ địa chỉ VPS.
- Quy mô (chốt 2026-10-31): 1 VM ONI-1 Singapore (1 vCPU/2 GB, HA của Onidel) cho 3 server × 100 người. Mở rộng theo thứ tự: nâng gói ONI-2 (2 vCPU/4 GB) khi p95 trên VPS ≥ 200 ms hoặc > ~300 người cùng lúc → tách Postgres sang VM riêng → mới tính nhiều VM game. Không dựng 2 VM trước khi cần.
- **VPS đã thuê**: Onidel **Singapore** (TP.HCM hết hàng) — AMD EPYC Global 1 vCPU / 2 GB / 20 GB,
  Ubuntu 24.04 (có thể 26.04 — script đọc `/etc/os-release`), mục tiêu 3 server × 100 người; khoá triển khai
  `~/.ssh/ninja_vps_ed25519` (comment `ninja-game-deploy`, đã đưa người dùng dán lúc đặt mua). Địa chỉ
  IP **không** ghi trong repo — luôn truyền qua `NINJA_VPS=<ip>`; lần đầu vào bằng root + khoá,
  `install.sh` tạo user `ninja` (nologin) rồi tắt đăng nhập root bằng mật khẩu nhưng giữ khoá.
- **Trạng thái 2026-10-31 (nhánh `task/T9-deploy`)**: bộ triển khai đã viết sẵn trong `work/deploy/`
  (install/activate/update/backup/restore/tls + unit systemd + README), kiểm không cần VPS bằng
  `bash work/tools/tests/t9_deploy.sh` (167 PASS); trong regress có `t9_sigterm.js` (SIGTERM chờ ghi xong)
  và bước `deploy_audit` (bash -n mọi script + `update.sh --dry-run` < 50 MB). Game server nay bắt SIGTERM/SIGINT → `persist.flush()` rồi mới thoát và nghe
  `MOCK_HOST`. **Còn lại**: chưa chạy trên VPS thật (chưa có IP trong phiên) — khi có IP chạy
  `NINJA_VPS=<ip> bash work/deploy/update.sh --admin-user gm1`, rồi kiểm bằng journey/multi/load_test
  trỏ IP, đo ping và `sshd -T` xác nhận đã tắt đăng nhập bằng mật khẩu; các mục "Chưa làm" trong
  `work/tools/reports/T9.md`.

### T6 — Cập nhật tài liệu (cuối cùng, mỗi task cũng cập nhật phần của mình)
- `work/README.md` mục "Tài khoản test" đang sai: giờ tài khoản mới bắt đầu như game thật (config `INIT_*`: Lv.1, VIP 8, 1.000.000 vàng, 10.000 kim cương, 60 thể lực, Rock Lee + 6 nhẫn thuật khởi đầu); hồ sơ admin cũ chỉ có với `MOCK_ADMIN=1`. Thêm `regress.sh`, `MOCK_RESET`, cách cài Postgres/migration (T5) và admin (T7) vào README.
- `CLAUDE.md` mục "Trạng thái hiện tại": 1–3 dòng, số lỗi mở thực tế, chỉ tới `TASKS_NEXT.md`.
- Nếu phát hiện bẫy mới (loại lỗi lặp lại), thêm 1–2 dòng vào mục tương ứng của `.claude/skills/ninja-bug-scan/SKILL.md`. Không viết lại skill.

---

## 4. Claude sẽ review gì (tự kiểm trước khi nộp)
- Có vi phạm mục 1 không (file cấm, pkill, seed giả, id bịa, replay giả).
- Mỗi "đã sửa" có bằng chứng chạy lại đúng bước tái hiện; `regress.sh` PASS trên nhánh.
- Nguyên nhân gốc đúng chỗ (không vá triệu chứng ở client khi lỗi ở dữ liệu server).
- Handler chịu params xấu; lệnh mua/dùng trừ state thật; lỗi đi qua `pkg.error`.
- Diff gọn: không đổi file ngoài phạm vi, không reformat file lớn, không commit ảnh/log output cũ.
