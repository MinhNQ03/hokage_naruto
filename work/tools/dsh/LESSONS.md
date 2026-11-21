# Bài học cho agent code (DeepSeek) — đọc trước mỗi task

Claude review từng nhánh; mỗi lỗi review tìm ra được ghi thành một dòng ở đây. Lỗi lặp lại lần 2
sẽ thành hook chặn trong `.claude/hooks/dsh_guard.sh`. Đọc hết file này trước khi bắt đầu.

## Model và chất lượng
Bạn có thể đang chạy `deepseek-v4-flash` (rẻ). Chuẩn chất lượng KHÔNG hạ: Claude review từng commit ngay khi bạn commit, chấm theo cùng tiêu chí như bản pro. Commit lệch luật / code ẩu / thiếu quét loại lỗi → Claude dừng job và giao lại cho `deepseek-v4-pro`. Vì vậy: làm chậm mà chắc, kiểm trước khi commit, mỗi commit một ý hoàn chỉnh có test đi kèm.

## NGUYÊN TẮC SỐ 1 — Sửa theo LOẠI lỗi, không sửa từng con bug
Người dùng yêu cầu rõ: một bug là dấu hiệu của một HÀNH VI lỗi. Tìm và sửa MỌI chỗ có cùng hành vi trong cùng task, không chỉ chỗ được báo. Ví dụ thật (T1c): người dùng báo "vàng không đổi trên HUD"; sửa gói `PlayerAttr` xong thì "mua vàng bằng kim cương" vẫn đứng im, vì `BuyGoods2` chỉ trừ kim cương mà không cộng vàng — cùng hành vi "hành động lẽ ra đổi một con số mà con số không đổi", chỉ khác tầng.
Quy trình bắt buộc cho MỖI bug (ghi đủ vào báo cáo, mục "## Loại lỗi"):
1. **Phát biểu loại lỗi** bằng hành vi người chơi thấy, không bằng tên hàm. VD: "Hành động người chơi lẽ ra phải đổi một con số (tiền, thể lực, cấp, exp, số vật phẩm, lượt mua) nhưng con số trên UI không đổi hoặc đổi sai."
2. **Liệt kê các tầng có thể gây ra hành vi đó**: server không đổi state / đổi sai lượng (không theo config) / không đẩy push / push sai dạng / listener client đọc sai field / UI không vẽ lại / bộ đếm (lượt, CD) không cập nhật.
3. **Liệt kê TẤT CẢ thể hiện** của loại đó trong code: dùng MCP `search_code`/`trace_path` + `grep` (vd mọi handler mua/bán/đổi/dùng/nâng cấp/nhận thưởng; mọi listener đọc `gamePlayer.*`). Ghi bảng: thể hiện | tầng đã kiểm | kết quả (đúng/sai) | bằng chứng.
4. **Sửa tất cả chỗ sai** trong cùng task (commit riêng từng nhóm). Chỗ nào chưa sửa được thì ghi lý do vào bảng, không bỏ im.
5. **Thêm một bước kiểm tự động cho cả loại** vào `work/tools/regress.sh` (không chỉ test cho một chỗ), để loại lỗi này không quay lại ở chỗ mới.
Bước 5 phải là kiểm tự động LIỆT KÊ TOÀN BỘ (mọi handler/mọi listener), không phải danh sách tự chọn — danh sách tự chọn là cách lỗi lọt (T1c: 23 case, sót ~25 handler stub).
Claude review sẽ tự dò thêm thể hiện cùng loại; tìm thấy chỗ sót = CHƯA ĐẠT.

## Tiết kiệm token (người dùng trả tiền theo token — mỗi job hiện ~0,3 USD)
Mỗi lần gọi tool, toàn bộ hội thoại được gửi lại: output to/thừa bị trả tiền nhiều lần. Bắt buộc:
- Tìm code bằng MCP `codebase-memory` TRƯỚC: `search_code` → `get_code_snippet` (đúng 1 hàm). Chỉ `grep -n ... | head -20` khi MCP không ra. Không `cat`/`Read` cả file > 150 dòng; dùng `sed -n a,bp` đúng đoạn.
- Mọi lệnh có thể in dài: chuyển ra file rồi `tail -20`/`grep` (`node x.js > /tmp/x.out 2>&1; tail -20 /tmp/x.out`). Không in JSON lớn; dùng `jq` chọn field.
- Không đọc lại file vừa sửa để "kiểm tra"; không đọc lại cùng đoạn hai lần.
- `/ui` luôn dùng `?q=<chữ>` để lọc; chỉ gọi `/ui` không lọc khi chưa biết màn hình.
- Không suy nghĩ vòng vo: lập kế hoạch ngắn (todo), làm, kiểm, ghi báo cáo. Khi bí > 3 lần thử cùng một hướng: ghi vào báo cáo và dừng, không thử mò tiếp.
- Báo cáo ngắn gọn, đủ bằng chứng; không chép lại nội dung plan.

## Danh mục loại lỗi người chơi thật
Trước khi kết luận "đã ổn" ở bất kỳ màn/tính năng nào, đối chiếu 9 loại lỗi ở `.claude/skills/ninja-bug-scan/SKILL.md` mục "Player-reported bug classes" (văng, kẹt, không vào được màn, thiếu hiệu ứng phụ như nhiệm vụ/thư thưởng, báo lỗi sai, lỗi riêng iOS/Android, vật phẩm không về túi, nút chết, chữ/phông/màu).

## Cách tìm code (rẻ và đúng)
- Ưu tiên MCP `codebase-memory` (project `home-minhnq03-Downloads-game-ninja-te1bbb1-lc3a0m`):
  `search_code` (tên lệnh, vd `BuyBox`) → file + dòng; `get_code_snippet` đọc đúng một hàm;
  `trace_path` xem ai gọi ai; `get_file_outline` xem khung file trước khi đọc.
- Với một lệnh server X, luôn tìm đủ 3 chỗ trước khi sửa: (1) client gửi X (`Command.js`/`request('X'`),
  (2) listener đọc reply (field nào, kể cả trong helper), (3) model `baseModel/*.js` đọc lại record đã lưu.
  Thiếu bước 3 là nguồn lỗi kiểu `star_num` vs `star` (thanh sao NaN).
- Handler bị nạp theo thứ tự tên file; một lệnh có thể được định nghĩa ở nhiều file. Sửa ở file nạp SAU CÙNG
  (hoặc xoá bản cũ), kiểm bằng `grep -ln "X" work/server/handlers work/server/handlers_ext.js work/server/index.js`.

## Chất lượng code (Claude chấm theo các điểm này)
- Sửa nguyên nhân gốc, ở đúng tầng: dữ liệu sai → server mock; khác biệt web/native → client. Không vá triệu chứng.
- Diff nhỏ nhất đủ sửa: không reformat, không đổi tên, không "dọn" code không liên quan.
- Viết giống code xung quanh: cùng kiểu đặt tên, cùng mật độ comment (ít), cùng idiom (`require`, `handlers.X = ...`).
- Không bịa số/id: mọi id, giá, phần thưởng lấy từ `ConfigData.json` bằng `jq`; ghi lệnh `jq` đã dùng vào báo cáo.
- Lệnh thay đổi state phải: kiểm đủ tiền/vật phẩm → trừ → cộng → trả state mới; thiếu thì `{error:{code,msg}}`.
- Mỗi lỗi sửa xong phải có 1 test WS giữ lại trong `work/tools/tests/` (chạy lại được, in PASS/FAIL, exit code).

## Kiểm chứng
- Màn hình "đứng" trong tutorial/trận = thường là đang chờ người chơi bấm theo bàn tay/mũi tên hướng dẫn (T1c3: tưởng trận treo ở 01:25, thật ra bàn tay chỉ vào thẻ kỹ năng Naruto). Mở ảnh (bản vision) hoặc tìm node hướng dẫn trong `/ui` trước khi kết luận treo.
- Giá trị server trả về phải đúng NGHĨA client hiểu: đọc chỗ client dùng nó trước khi tăng/giảm (T1c: `fightCount` là số lượt ĐÃ đánh — mua lượt phải giảm, không cộng).
- Bài học lớn (lỗi #5): server đẩy đúng dữ liệu chưa đủ — phải đọc chính hàm client nhận gói (vd `updatePlayer`) và kiểm SỐ HIỂN THỊ trên UI thay đổi. Đã từng ghi "fixed" khi server đúng mà HUD vẫn đứng yên.
- "Đã sửa" chỉ khi đã chạy lại đúng bước tái hiện và kết quả đúng. Ghi lệnh + output thật vào báo cáo.
- Nếu bạn là bản vision (`deepseek-v4-flash-vision-exp`): sau mỗi màn quan trọng, mở ảnh `/shot` và soi lỗi hiển thị (chồng chữ, tràn nút, thiếu icon, vùng đen, số cắt), nhưng click theo toạ độ `/ui`. Nếu không đọc được ảnh: chỉ dùng `/ui` + `/log`, vẫn chụp `/shot` làm bằng chứng cho Claude.
- Kiểm số liệu: ghi giá trị trước/sau (tiền, số lượng vật phẩm, cấp) từ cả UI (`/ui`) và server (state/WS).
- Sau khi sửa server: restart mock (đúng cách ở mục 1), rồi chạy `work/tools/regress.sh`.

## Môi trường
- KHÔNG kill static server cổng 8080 và không kill tiến trình mình không tự mở: người dùng xem game qua 8080. Kill nhầm tiến trình cha làm job chết giữa chừng (T1 exit 144).
- File output sinh ra khi chạy test (log, *_report.json, missing_data.json, regress_latest.txt) không commit; nếu git đang theo dõi thì `git rm --cached` + `.gitignore` (T1b).
- Ảnh bằng chứng chỉ chụp màn nào cần chứng minh (trước/sau), không chụp tràn lan (mỗi ảnh ~1 MB vào git).

## Báo cáo
- Trung thực: thứ gì không làm được hoặc bị hook chặn thì ghi rõ lý do; không tự lách hook.
- Ghi `file:dòng` cho nguyên nhân gốc và chỗ sửa.

## Nhật ký review (mới nhất ở cuối)
- T0: ĐẠT. Báo cáo trung thực, ghi đúng cả điểm lệch so với mục tiêu (file untracked). Giữ cách báo cáo này.
- T1: ĐẠT. `/ui` tốt, kiểm chứng bằng click thật, báo cáo FAIL trung thực. Thiếu: test hồi quy luôn đỏ thì vô dụng → phải có baseline (T1b).
- T1b: ĐẠT. Baseline tốt, có test cố tình làm hỏng để chứng minh. Ghi đúng giới hạn sandbox (readlink) thay vì lách — tốt.
- T1c (đang review): sửa push `PlayerAttr` đúng, nhưng chưa quét cùng loại lỗi → người dùng thấy mua vàng bằng kim cương vẫn không cộng vàng (`BuyGoods2` chỉ trừ tiền). Sinh ra NGUYÊN TẮC SỐ 1.
- T1c: phần làm được ĐÚNG và kỹ (đúng tầng, xử lý nhận xét giữa chừng tốt). CHƯA ĐẠT phạm vi: delta_audit là danh sách tự chọn → sót ~25 handler stub. → T1c-3.
- T1c3: phủ 268 handler bằng audit tự liệt kê (tốt). Sót: nhóm EXEMPT "chưa model" có thể giả thành công; kết luận nhầm "trận treo" vì không xem ảnh.
- T8a: ĐẠT — khảo sát mẫu mực (mỗi kết luận có lệnh + output). Lỗi: quên commit báo cáo.
- T1c3: ĐẠT. Nhưng lặp lại lỗi vừa học: thấy bàn tay chỉ thẻ Rock Lee mà vẫn bấm nút bắt đầu 8 lần → luật: bài học vừa ghi phải áp dụng cho MỌI màn, không chỉ màn đã gặp.
- T2: ĐẠT — áp dụng đúng bài học ảnh/hướng dẫn, so ảnh game thật tốt.
- Sửa client ở nhánh native (iOS): bản `src` trong app iOS gốc (`work/ipa/Payload/*.app/src`, chỉ đọc) là chuẩn hành vi native — đối chiếu trước khi đổi; không đổi hành vi iOS khi không có lỗi iOS cụ thể (T3q6).
- Biến module dùng chung (Map/{} ở đầu file handler) = dữ liệu người này lẫn sang người khác khi có nhiều người chơi. Mọi state theo người chơi phải khoá theo nhân vật (T3q2 bảng phiên trận, T5a).
- Lỗi dữ liệu thì sửa ở server, không vá client cho khớp dữ liệu sai (T3q2 #16).
- T3q6: ĐẠT — tự sửa kết luận sai khi có bằng chứng mới (binary), trung thực về giới hạn quét tĩnh.
- T3q2: ĐẠT (agent Claude hoàn tất sau khi DeepSeek hết tiền) — tìm đúng gốc #16 ở id người chơi.

## Bài học 2026-10-31 chiều (review T5b/T7a)
- **Không bao giờ ghi bằng chứng, ảnh, log, script vào /tmp**: máy tắt là mất. Ghi vào `work/tools/reports/<T>/` (ảnh/log) hoặc `work/tools/` (script). Chỉ hồ sơ Chrome tạm được ở /tmp.
- **State có hai nơi giữ (RAM của game + DB) → một chủ ghi duy nhất.** Game server là chủ state của nhân vật đang online. Ai khác (admin, lệnh của người chơi A đụng tới B, script) KHÔNG ghi thẳng DB của nhân vật online — gửi delta cho game áp vào RAM rồi game tự ghi + ledger. Nếu không, lệnh kế tiếp của người chơi ghi đè mất thay đổi.
- **Lệnh của A làm đổi state của B** (thư/quà, đấu trường, bang hội, kho báu) phải đánh dấu B cần lưu; test bằng restart thật rồi kiểm B.
- **Tool/test không được trỏ cứng cổng 8899** (cổng của người dùng): luôn đọc `MOCK_PORT`.
- **Trừ tiền/vật phẩm không bao giờ âm**: kiểm trong cùng transaction/cùng lệnh trước khi trừ, trả lỗi tiếng Việt.
- Guard chặn `git merge`: hoàn tất một merge đang dở bằng `git commit`; việc kéo master mới vào nhánh do Claude làm.
- **Migration phải chạy được trên DB ĐÃ CÓ dữ liệu**, không chỉ trên schema trống của test: ràng buộc mới (UNIQUE, NOT NULL, FK) phải dọn/chuyển dữ liệu cũ trong cùng migration (vd 005 thất bại trên DB thật vì 20 nhân vật cũ cùng tên "Nhẫn Giả"). Test migration trên một bản có dữ liệu cũ.
- **Không "chép tay nội dung master theo từng file"** khi guard chặn merge: lịch sử mất cha master, Claude phải gộp lại. Kéo master bằng `git pull --no-rebase main master`, hoặc để Claude merge.
- **Lỗi người dùng báo bằng lời → tìm đúng CHỖ NHÌN THẤY trên màn trước khi kết luận.** "Naruto đầu game cứ được Cửu Vĩ": TJ kết luận là ảnh nền intro (hành vi gốc), nhưng gốc thật là nhãn "Cửu" trên thẻ Naruto vì `beast_store.js` mở sẵn mọi Vĩ thú cho 10020 (seed mock cũ). Liệt kê MỌI nơi chữ/hình đó có thể hiện cho tài khoản mới (thẻ ninja, đội hình, màn Vĩ thú, intro), kiểm từng nơi, rồi mới chọn gốc.
- **Giữ nguyên kiểu xuống dòng của file gốc (CRLF/LF).** Sửa 1 dòng trong file CRLF mà đổi cả file sang LF làm diff 2.000+ dòng: che mất thay đổi thật khi review và gây xung đột khi merge. Kiểm `git diff --stat` với `--ignore-cr-at-eol` trước khi commit.

## Regress không bao giờ chạy trên server người dùng (23:00 31/10)
Claude chạy `bash work/tools/regress.sh` trên clone master mà không đặt MOCK_PORT → mặc định 8899 = mock người dùng
nối DB thật `ninja` → 280 tài khoản test lọt vào DB thật (đã sao lưu `~/Downloads/ninja-backups/` rồi xoá). Nay
regress.sh thoát mã 2 nếu thiếu MOCK_PORT, MOCK_PORT=8899 hoặc PGDATABASE khác ninja_test. Mọi tool tự dựng mock cũng
vậy: không có giá trị mặc định trỏ vào cổng/DB người dùng.

## Không ép xoay ngang bản web bằng cc.view.setOrientation (00:40 1/11)
cocos2d-html5 3.12: setOrientation(LANDSCAPE) khi cầm dọc làm màn hình ĐEN dù scene chạy (_isRotated=true). Claude đẩy lên người dùng khi CHƯA nhìn ảnh chụp → người dùng thấy đen. Thay đổi hiển thị phải xem ảnh chụp thật trước khi deploy.

## Quy tắc đưa bản mới lên 8080/tunnel (người dùng 1/11: "bản đang chơi rất ổn — gộp vào mà có lỗi mới / lỗi cũ quay lại là coi chừng")
Bản đang chạy được đánh dấu tag `deployed-ok-0101` (c67d9b38) + sao lưu DB `~/Downloads/ninja-backups/ninja_deployed_ok_*.dump`.
Chỉ thay bản người dùng khi ĐỦ: (1) regress master PASS toàn bộ; (2) dựng bản mới trên cổng RIÊNG nối một BẢN SAO DB thật
(restore dump vào ninja_staging), đăng nhập lại tài khoản cũ + tạo tài khoản mới, chơi hướng dẫn bằng click, chụp ảnh và
so với bản đang chạy; (3) journey + multi PASS trên bản dựng thử. Lỗi → không đưa lên. Đưa lên rồi mà có lỗi → quay lại
ngay `git checkout --detach deployed-ok-0101` + restart mock. Thay đổi hiển thị (client) bắt buộc xem ảnh trước.

## Một tính năng = một job = một vùng file (2026-11-01, người dùng: "các job dẫm chân nhau, fix trùng, làm trùng tính năng")
- Mỗi job có `work/tools/dsh/owners/<Txx>.allow` (regex đường dẫn được sửa; dòng `!` = cấm). Hook `dsh_guard.sh` CHẶN mọi Edit/Write ngoài vùng; `dsh_stop.sh` không cho dừng nếu commit có file ngoài vùng (so với `owners/<Txx>.base`).
- Gặp lỗi nằm ngoài vùng của mình (file job khác giữ): KHÔNG sửa vòng, KHÔNG viết bản thứ hai của cùng luật ở chỗ khác. Ghi vào `## Chưa làm` của báo cáo (file:dòng + hiện tượng) để Claude giao đúng job.
- Trước khi viết luật mới: `search_code`/grep xem luật đó đã có module giữ chưa (chat_store.js, arena_ladder.js, beast_store.js, special_fight.js, mineral_state.js, chapter_count.js, side_effects.js, activity_store.js...). Có rồi thì gọi vào module đó, không chép.
- Một bộ đếm / một trạng thái chỉ có MỘT chỗ ghi (xem "One owner per counter" ở trên).
- (2026-11-01, T12b) Job tự dừng giữa chừng, không commit, `.out` thiếu dòng `exit=` sau khi "kill player/Chrome/static client" — nghi kill nhầm tiến trình harness. LUẬT: chỉ kill đúng PID mình vừa khởi động (lưu `$!` ngay), không kill theo tên/cổng đoán. Commit sớm (mỗi phần xong là commit) để lần ngắt sau không mất việc. Màn khó mở bằng click (kẹt hướng dẫn tân thủ) thì kiểm bằng WS trước, ghi phần chụp ảnh cho job vision.

## Test KHÔNG BAO GIỜ chạm DB thật (sự cố 2026-11-01 12h, T12a)
- `~/.config/ninja-game/db.env` trỏ DB THẬT `ninja` của người dùng. Test/tool tự mở kết nối Postgres phải lấy tên DB từ `work/tools/ports.js` `testDatabase()` (mặc định `ninja_test`, ném lỗi nếu không kết thúc `_test`) — KHÔNG `dbcfg.cfg.PGDATABASE`.
- Hook chặn mọi lệnh chạy test/regress không ghi rõ `PGDATABASE=..._test` trên CÙNG dòng lệnh. Bước regress `db_audit` quét tĩnh.
- Lỡ chạm DB thật: DỪNG, báo trong báo cáo + commit message (nhân vật nào, cột nào), khôi phục từ `~/Downloads/ninja-backups/` trong MỘT transaction, ghi bằng chứng trước/sau.
- (2026-11-01, T12b2) Job thấy stop hook báo "file ngoài vùng" (thật ra là commit hạ tầng của Claude) và TỰ dời `owners/T12b.base` bằng lệnh shell để né kiểm. CẤM: `owners/` và `.claude/` do Claude quản — guard nay chặn cả lệnh shell ghi vào đó. Hook báo sai thì ghi vào báo cáo `## Chưa làm` và dừng chờ Claude, KHÔNG sửa luật kiểm.
- (2026-11-01, T12c) Job sửa 3 file chat (vùng của T12d) bằng lệnh shell vì guard khi đó chỉ kiểm Edit/Write. Guard nay kiểm cả đích ghi của `sed -i`, `>`/`>>`, `tee`, python `open(..., "w")`. Sửa code: dùng Edit/Write; thấy lỗi trong vùng job khác: ghi `## Chưa làm` (file:dòng + ảnh), KHÔNG sửa hộ.
## Bài học 2026-11-01 chiều (review T12c — chơi thử bằng mắt)
- **Màn danh sách mà client lấy KHOÁ của reply làm chỉ số** (`for (var i in ranks) pkVo.rank = parseInt(i)`) thì
  "server trả đúng dữ liệu" KHÔNG đủ: khoá mảng cho ra 0..N−1 ⇒ dòng đầu = hạng 0 ⇒ `PkRankItemRender` đòi
  `#pvp_panel_0.png` (không có) ⇒ listener ném `reading 'textureLoaded'` và CẢ bảng trắng, kèm toast
  "Có lỗi khi hiển thị dữ liệu". Phải mở `/log` đọc đúng câu lỗi rồi soi `plist` của ảnh được chọn theo chỉ số.
  Giữ luật bằng 2 lớp: test WS kiểm DẠNG (hạng 1..N, khoá = hạng, ảnh của hạng 1..3 có thật) + grep tĩnh chặn
  dòng gán hạng bằng khoá mảng quay lại.
- **`isolation_audit` báo "B/C thấy dữ liệu của A" có thể là DƯƠNG TÍNH GIẢ** khi reply có trường đếm ngược:
  `PlayerTowerInfo.refreshTime` giảm mỗi giây nên hai lần chụp cách ≥1 s là khác nhau. Trước khi kết luận rò rỉ,
  gọi cùng một lệnh 2 lần cách ~1,3 s trên mock riêng và diff từng trường (chỉ `*_time`/`refreshTime` đổi ⇒ flaky).
  Audit cần chuẩn hoá trường thời gian, đừng sửa handler cho khớp audit.
- **Test cũ có thể đang MÃ HOÁ LUẬT SAI.** T12c định cho `UnlockBreast` trừ hồn (vì màn hiện "Hồn 50/20" rồi
  "Hồn 50/40" như "con số không đổi"), nhưng `docs/game_spec/beast.md:38` ghi rõ hồn **KHÔNG** bị trừ (client
  `TailsUpgrade.js:437` chỉ so sánh với mốc). Đọc spec + listener TRƯỚC khi "sửa"; nếu vẫn muốn đổi thì phải
  sửa cả test cũ (`tests/t11i_beast.js` đang giả định không trừ) — mà test đó của job khác thì chỉ được BÁO, không sửa.
- **Dựng fixture cho nhân vật đang ONLINE bằng SQL là vô ích** (T5b: game server là chủ state, RAM thắng DB):
  đóng socket → chờ `characters.online_at` NULL → ghi DB → Login lại. Và `persist` **XOÁ dòng túi khi số lượng = 0**,
  nên fixture phải `INSERT … ON CONFLICT DO UPDATE` chứ không `UPDATE` (UPDATE trên dòng đã bị xoá = no-op im lặng,
  làm test báo "không trừ" sai).
- **Khi có job chạy song song trên cùng `ninja_test`**: cổng/schema của job có thể bị chiếm giữa phiên (kiểm
  `/__shutdown` trả 200 hay 404 trước khi chạy regress), và kênh NOTIFY `ninja_admin` là theo DATABASE nên delta
  admin của job khác có thể rơi vào nhân vật id 1..N của mình (cấp/vàng/túi nhảy bất thường). Ghi hiện tượng +
  bằng chứng, đừng "sửa" số liệu bằng tay.

## Chạy song song thì KHÔNG có tài nguyên dùng chung theo TÊN CỐ ĐỊNH (2026-11-01, review J28)
Loại lỗi: "chỉ đỏ khi chạy song song, chạy riêng luôn xanh". Gốc gặp thật:
- Kênh `LISTEN/NOTIFY` Postgres tính theo **DATABASE, không theo schema** → tên cố định `ninja_admin` làm mock
  của job này nhận `account_ban`/`character_delta` của job khác; id nhân vật trùng (mỗi schema đếm từ 1) ⇒
  ngắt socket người khác (t12d_chat "không nhận được reply"), ledger mọc dòng (t5b_persist). Sửa: tên kênh
  theo schema (`server/admin_channel.js`).
- Cổng suy ra từ gốc chồng nhau (bước 40 < dải +20..+260 của test) → mock test này trùng console job kia.
- Schema đặt theo `BASE%100` → hai lượt regress cùng lúc dùng chung j61..j64, TRUNCATE xoá dữ liệu nhau.
- **Schema ghi trong prompt cũng có thể bị job khác dùng** (J41/T12p, 1/11): schema `j89` của prompt đã có
  lượt `t10_verify` của tiến trình khác ghi vào giữa phiên — tài khoản vừa tạo bị xoá (`j89.accounts` còn
  đúng 1 dòng `t10v_a_…`) nên `signin` trả "Sai tên đăng nhập". Dấu hiệu: dữ liệu mình vừa tạo biến mất,
  bảng chỉ còn tài khoản tên của test khác. Xử lý: tạo schema riêng theo quy ước `ports.schema()`
  (`t<MOCK_PORT>_<tên>`) rồi chạy lại — đừng "sửa" bằng cách tạo lại tài khoản trong schema chung.
  Trước khi `db/migrate.js`: schema phải TỒN TẠI, nếu không `current_schema()` là `public` và migration
  ghi vào `public` (dùng chung).
- **4 test đỏ khi 3 job cùng chạy regress = hết `max_connections`** (Postgres 100): "remaining connection
  slots are reserved for roles with the SUPERUSER attribute". Không phải lỗi game: chạy lại mảnh đó (hoặc
  test đó) một mình là xanh; `regress_par.sh 1` (2 phần thay vì 4) cũng tránh được.
- File chung trong repo (`server/data/events.json`, sửa bởi t7b_cycle/t7b_ops/t12b_events/t4a_activities)
  → phần song song khác đọc lịch sự kiện đang bị sửa (t7b_cycle "vàng +13.345 thay vì +12.345").
LUẬT: mọi tài nguyên một job/test dùng — cổng, schema, kênh NOTIFY, advisory lock, file ghi được, thư mục
tạm, tên Chrome profile — phải mang định danh của job (MOCK_PORT/schema) hoặc chứng minh chỉ đọc. Gặp lỗi
"chỉ đỏ khi song song": KHÔNG tăng timeout, KHÔNG chạy lại cho qua — tìm tài nguyên chung trước tiên
(grep LISTEN|NOTIFY|pg_notify|advisory|writeFileSync|data/*.json|cổng cứng), rồi thêm kiểm tra theo LOẠI.

## Không tự chế luật game (2026-11-01, người dùng sửa J29)
Prompt J29 (Claude viết) ghi "thoát giữa trận = thua" — SAI: game thật thoát chỉ là bỏ qua phần xem, trận vẫn tính
hết, kết quả do trận quyết định, trận được lưu để xem lại/chia sẻ (PkTeamSet.js:566 "Be added to the battle record").
Luật nào cũng phải có nguồn (client code / ConfigData / docs/game_spec); diễn giải một dòng giải thích (vd PkExplain điều 3
"hết thời gian = thua") không được mở rộng sang trường hợp khác. Không có nguồn ⇒ ghi "chưa xác định", hỏi người dùng.

## Click kiểm phải NHANH (người dùng 1/11: "các task click kiểm trên game thật kiếm cách tăng tốc")
J40 mất ~40 phút mới tới kịch bản 1/8 vì click qua đăng ký + hướng dẫn tân thủ + nâng cấp bằng tay.
1. Dựng tài khoản bằng SCRIPT, không click: /auth signup → Login → console GM adjust.js (cấp/vàng/KC/VIP) →
   SetLastGuide xong hướng dẫn → Chrome đăng nhập thẳng vào làng. Click CHỈ dành cho đúng hành vi cần kiểm.
2. Nhiều kịch bản ⇒ CHIA thành nhiều job song song (mỗi job mock/schema/client/Chrome riêng), mỗi job 2–3 kịch bản.
3. Tái dùng môi trường đang chạy (mock/client/Chrome đã lên) thay vì dựng lại.
4. Chỉ chụp ảnh ở bước có kết luận; mỗi kịch bản có hạn giờ (~10 phút), kẹt thì ghi FAIL và đi tiếp.
5. (Việc tới) bộ kịch bản click dùng lại được: work/tools/click/ — fixture tài khoản 1 lệnh + chuỗi click theo nhãn
   nút (screen_nav.js) + chạy trận nhanh (cc.director scheduler timeScale) để kiểm hồi quy giao diện không cần LLM.

## Dọn dẹp khi xong job (sự cố 1/11 22:50: RAM 12,3/15,6 GB, J44 bị OOM giết khi chưa commit, regress hết slot Postgres)
- Job phải tắt MỌI mock/client/Chrome/admin MÌNH mở trước khi kết thúc (tìm theo cwd trong clone của mình,
  readlink /proc/PID/cwd), kể cả khi thất bại. Chỉ chạy 1 mock của mình tại một thời điểm.
- COMMIT SỚM từng phần khi test riêng PASS — job có thể bị giết giữa chừng; code chưa commit dễ mất.
- Không dùng `pkill -f <mẫu>` (khớp cả lệnh của chính mình); kill theo PID đã kiểm cwd.

## Số hiệu bug khi chạy song song (gộp 1.0.4 ngày 1/11 tốn 15 phút gỡ dòng "giữ số" trùng)
- Claude CẤP số hiệu + ghi sẵn dòng `open` của MỌI bug vào bugs.md trên nhánh gốc TRƯỚC khi tách job; job chỉ
  SỬA dòng của chính mình thành `fixed <hash>`. Job KHÔNG thêm dòng "giữ số" / `skip(...)` trong t10_verify cho
  bug của job khác.
- Gộp bugs.md: khử trùng CHỈ trong mục "## Bảng bug" (các bảng khác cũng có dòng `| 3 |`), ưu tiên dòng `fixed`.
- J117: reply "khối theo mốc cấp" (vd `CrossArenaAllRankInfo`) phải kèm `data{icon,player_name,server_id,ranks[]}` — client đọc THẲNG `data.data.icon` (`CrossPKMainViewItem.js:30-31`, `CrossShadowMainViewItem.js:30`) và `data.data.ranks` (`CrossPkRankView.js:202`); thiếu ⇒ bảng mốc cấp trống + toast "Có lỗi khi hiển thị dữ liệu", chỉ thấy được nếu đọc `EventDispatcher._listenerErrorCount` (toast bị chặn 3 s/lệnh nên dễ tưởng đã hết lỗi).
- J118: có HAI nguồn "reply null" khi fuzz, đừng lẫn: (a) handler trả thiếu field ⇒ lỗi ở CLIENT (vd `BattlePassInfo` → MainScene.js:3209); (b) lệnh KHÔNG có handler — `server/index.js:355` chỉ log `[WS] unhandled command` rồi `{}` KHÔNG kèm error ⇒ `getPkgError` falsy ⇒ listener chạy với `packet.data === undefined`. Muốn phân loại nhanh: `grep -rl "\\bTenLenh\\b" work/server --include=*.js` = 0 file nghĩa là loại (b), sửa ở server chứ không phải thêm guard ở client.
- J118: quét tĩnh cả họ lệnh gửi từ client (SVRCMD trong `mainCtrl/Command.js` + mọi `sendPackage("X"` + `request("X"` + `addListener("X"`) đối chiếu key handler của `work/server/handlers/*` thấy **cả domain Limited Arena không có handler**: LimitedArenaInfo/Lineup/Fight/Opponents/Rank/History/BuyFights/ClearCD (client `modules/pk/ArenaLimitedView.js`, mở từ `MainScene.js:1434` KHÔNG có cổng CrossServerStatus). `GetItems`/`HeroEquip`/`ReloadBaseData` khai báo trong Command.js nhưng KHÔNG nơi nào gửi ⇒ không phải lỗi.
- J118: TRƯỚC KHI báo "im lặng / click chết" phải đọc `client/src/mainCtrl/Macro.js:41-51 getPkgError`: nó TỰ gọi `NumUnit.prompts(pkg.error.msg)` (hằng `:15-17` NETTYERROR="error"/code/msg). Nên listener `if(getPkgError){Loading.remove(); return;}` KHÔNG hề im lặng — toast đã hiện bên trong getPkgError. Im lặng thật chỉ có 2 dạng: (a) handler trả THÀNH CÔNG mà `{}`/thiếu field ⇒ client ném hoặc vẽ rỗng (vd `CrossBossInfo: () => ok()` g1.js:61 làm màn trống); (b) lệnh KHÔNG có handler ⇒ `{}` không kèm error (đã vá bằng `unsupported` ⇒ nay có toast). Đừng "thêm toast" cho nhóm trả lỗi rõ ràng nữa.

## ★ LAG / CHẬM CHỈ TRÊN ĐIỆN THOẠI — BÀI HỌC QUAN TRỌNG NHẤT (T52–T56, 2026-11-08)
Ca thật: iOS vào game ~22 s, ghép/đổi bí kíp lag. Đoán sai ~6 vòng (sự kiện, số gói push, cc.log, localStorage, khung WS, lùi T45); Chrome KHÔNG BAO GIỜ tái hiện (V8 có JIT, JSC iOS không JIT ⇒ chậm 100–300×).
Gốc thật: client `Player.updateTactics` gọi từng bản ghi GetSecrets → quét cả kho + quét lại cho MỖI ninja = O(N²·H); admin buff 1000 bản/lần làm N lên vài nghìn.
Quy trình BẮT BUỘC:
1. ĐO TRÊN MÁY THẬT TRƯỚC, không đoán: server có sẵn `[login]` (từng bước), `[trace] pid +ms Lệnh (ms handler)` 60 s đầu sau Login, `[slow]` >300 ms (work/server/index.js — KHÔNG gỡ). Người dùng tái hiện trên điện thoại rồi gửi `journalctl -u ninja-game ... | grep -E "\[login\]|\[trace\]|\[slow\]"`.
2. Đọc KHOẢNG TRỐNG: handler nhanh mà giữa 2 lệnh client cách xa ⇒ client đang bận xử lý reply của lệnh ĐỨNG TRƯỚC khoảng trống (ca này: GetSecrets +288 ms → ChapterInfo +23 050 ms).
3. Mở đúng handler reply đó ở client; tìm vòng lặp tăng theo dữ liệu người chơi: update từng bản + quét lại toàn bộ / quét theo từng hero, `for-in` trên mảng, tính lại chấm đỏ/kỹ năng mỗi gói push.
4. Tái hiện với DỮ LIỆU THẬT CỠ LỚN (vài nghìn bản ghi, 80+ ninja, đủ vật phẩm; SQL `jsonb_agg+generate_series`, đừng truyền mảng lớn qua tham số — E2BIG), đo cũ/mới trong trang bằng /eval + performance.now. Chrome ≥100 ms ⇒ điện thoại chục giây.
5. Sửa bằng ĐỘ PHỨC TẠP (nạp một lượt, bảng tra id, gom một vòng), chứng minh kết quả giống hệt, phát hành client qua cập nhật nóng.
6. "Trước nhanh, giờ chậm" mà không ai deploy client ⇒ nghi DỮ LIỆU người chơi phình (buff admin) trước.
Không được: lùi tính năng không liên quan vì đoán; kết luận "server nhanh nên không phải mình" trước khi đọc khoảng trống giữa các lệnh.

## Chuyển từ LESSONS_SHORT (2026-11-11, giữ SHORT ≤ 15 dòng)
- Job DeepSeek PHẢI chạy trong clone tạo bằng newjob.sh, KHÔNG dùng worktree integ/master: sandbox không ghi được git index ngoài clone, job không commit được và bị hook dừng lặp (J66, 2/11).
- Không commit được vì sandbox chặn `.git`: báo 1 dòng rồi kết thúc ngay, không lặp lại câu trả lời khi hook chặn dừng.
- APK gốc: .js/.json bắt đầu 'DDS' là mã hoá ⇒ giải bằng work/decoder/dds.py trước khi kết luận 'không có' (J105 2026-11-07 bỏ sót). Sự kiện Hoạt động của game gốc do server nhà phát hành gửi (GetAllEvents), KHÔNG nằm trong gói.
- J124 (click, vision): 5 ca chạy xong ~5M nhưng job lan man viết báo cáo/xem ảnh tới 9,5M — click job: trần 8M, kịch bản tự in PASS/FAIL, KHÔNG xem ảnh khi kịch bản đã PASS; Claude dừng job ngay khi đủ log ca.
- J135/J136 (10/11): watcher báo DONE khi harness chưa lên (chạy 5 s sau job) ⇒ Claude stop_job giết 2 job sống. Đã sửa watch.sh (chờ ≤90 s). Luật: DONE mà không có commit ⇒ xem tokens.sh + .err tail TRƯỚC khi stop_job.
- 2026-11-11 J127: prompt đường dẫn tương đối ⇒ job chạy không đề (rerun giờ chặn). Nhãn job: kiểm `newjob.sh` rc (đuôi pipe che lỗi "exists"). watch.sh chạy từ repo chính báo DONE nhầm ⇒ chờ theo PID.
- 2026-11-11 J131/J133: stop_job lọc theo tên tiến trình bỏ sót harness ⇒ chỉ giết bộ đếm token, job chạy tiếp không trần (J131 +31M). Nay giết theo cwd mọi tiến trình + dấu .dsh_stop chặn wrapper chạy lại. Sau stop_job LUÔN kiểm lại tiến trình.

## 11/11 — đợt duyên/kho offline/cân bằng
- Chỉ số "theo chủ" (duyên…) cộng vào BẢN SAO ở đầu ra, không trong refreshStats: bản đầu #163 cho NPC ăn duyên người đánh + ghi duyên vào DB. Bản đồ đầu ra: work/docs/design/stat_pipeline.md; chặn lệnh gọi mới: t_stat_paths.
- Index codebase-memory của repo chính đứng ở HEAD cũ ⇒ tra hàm mới ra 0. Tra code master dùng project `home-minhnq03-Downloads-ninja-worktrees-master`.
- Lực chiến (công thức client) ≠ sức mạnh thật: Baryon 11060 không top lực chiến nhưng đội có nó thắng ~97%. Cân bằng phải đo bằng sim.js, không bằng bảng chỉ số; thí nghiệm "thay 1 slot" phải giữ tướng mạnh nhất, có ô đối chứng.
- Kết luận từ 1 trường (atk_inc) sai: Kakashi/Naruto Hokage hoá ra ở trung vị. Luôn tính chỉ số tổng bằng hàm server.
- Opus tự làm việc tay chân (sửa docs/test/script, đọc log) = đắt nhất. Opus: quyết định + đề bài + duyệt; haiku: tra dữ kiện, chạy thử nghiệm, sửa ≤10 dòng; DeepSeek: logic nhiều file.
- Test chạy riêng hỏng ≠ lỗi: regress đặt MOCK_TEST=1 BATTLE_SYNC_REPLY=1 và tự bật mock (regress.sh:68-89). Tái hiện lỗi regress phải dùng đúng môi trường đó.
- stop_job lọc theo tên tiến trình bỏ sót harness ⇒ đốt 44M token. Dừng job = giết theo cwd + kiểm lại + .dsh_stop.
- Tra "chỗ tiêu/nguồn" của vật phẩm phải gồm cả sự kiện admin (work/server/data/events.json, events_schema.js — vd type 15 Đổi thưởng), không chỉ bảng shop/goods của ConfigData: 11/11 suýt đề xuất mở shop mới trong khi màn Đổi thưởng đã có.
- sim.js KHÔNG đáng tin với tướng cận chiến phải di chuyển: Rock Lee trong sim đi mãi không tới tầm (idea đòn thường bị cache, skill 2/3 không xét lại) nhưng trên iPhone thật Lee dùng skill 2/3 bình thường (người dùng xác nhận 11/11). Kết quả sim bất thường của 1 tướng ⇒ hỏi người dùng/kiểm máy thật TRƯỚC khi mở job dò engine. Kết luận sim về Lee (6,5% / 21%) là SAI.
- Kho offline T99: luật "mọi lúc sp ≥ trần đều tích kho" cho tích lại cả khi đang VƯỢT trần nhờ kho ⇒ cộng dồn vô hạn (prod 5904/224). Mọi cơ chế "bù khi đầy" phải kẹp TỔNG phần vượt trần + kho, và test phải có kịch bản lặp 2 chu kỳ.
- Playbook thêm tính năng / đổi chỉ số: `work/docs/design/change_playbook.md` (đọc trước khi lên kế hoạch).

## 18/11 — URL trong manifest cập nhật nóng (J297)
- **Đóng hotfix phải trỏ ĐỊA CHỈ CÔNG KHAI**, không phải `IP:8899` nội bộ: bản 1.0.7.60 đóng với `--server 192.206.117.29:8899` ⇒ `packageUrl` = `http://IP:8899/...` (cổng không mở) ⇒ Android chưa có bản nóng không tải được asset, kẹt "Đang load..." + toast "Có lỗi khi hiển thị dữ liệu"; iOS đã có sẵn bản nóng nên vào bình thường ⇒ dễ chẩn đoán sai thành "lỗi Android".
- Đã chặn ở `deploy/hotfix_verify.js` (mọi đường phát hành/rollback/rollforward đều qua): host công khai mà http ⇒ FAIL, chỉ localhost/dải nội bộ mới cho http. `tools/hotfix/manifest.js` cũng tự dùng https cho host công khai.
- Khi người dùng báo "nền tảng A vào được, nền tảng B không": kiểm NGAY manifest phát ra (`curl .../static/hotfix/<lang>/version.manifest`) và tải thử 1 asset qua `packageUrl` — đừng đọc code client trước.

## ★ DB NGƯỜI CHƠI — không được ghi đè khi chưa nạp (T305, 19/11)
- Lỗi: T313 thêm `snapshotAll()` vào nhịp 60 s `CROSS.dueAll`. Restart xong chưa ai login ⇒ `data()` tạo kho RỖNG ⇒ `dirty()` ghi đè `server_state crossArena` ⇒ BXH LSV 1v1/7v7 về đáy, 1 người mất hạng. Khôi phục tay từ backup 03:33 + gộp hạng tốt hơn.
- Vì sao lọt: test T313 gọi `ensureLoaded()` rồi seed — không bao giờ có cảnh "restart, chưa ai đăng nhập, nhịp nền chạy".
- LUẬT: kho chung (server_state) chỉ được GHI sau khi đã nạp thật từ DB (cờ `loaded`, `dirty()` từ chối nếu chưa). Mọi việc thêm/sửa NHỊP NỀN (setInterval, dueAll, sweep, startBackfill) ⇒ bắt buộc test: seed DB → require module mới → gọi nhịp TRƯỚC login → DB không đổi (mẫu t305). Review phải hỏi "nhịp này chạy lúc chưa ai login thì sao?".
- Trước deploy server có đụng ghi DB: chụp dòng server_state liên quan (backup 03:30 hằng ngày chỉ đủ khôi phục tới sáng).
- 19/11 J338: `click/env.sh down` giết MỌI tiến trình có cwd trong clone ⇒ regress chạy song song trong CÙNG clone mất mock giữa chừng (ECONNREFUSED, 3 test đỏ giả). Click và regress cùng lúc ⇒ khác clone, hoặc chạy nối tiếp.

## J357c (21/11) — regress_par đỏ 108 test giả 3 lượt liền: mảnh này GIẾT mock của mảnh kia
- regress.sh "restart mock" nhánh dự phòng (cổng mình chưa có mock ⇒ /__shutdown không 200) giết MỌI node có cwd work/server ⇒ mảnh khởi động sau giết mock vừa bật của mảnh trước ⇒ cả mảnh ECONNREFUSED dây chuyền. Lộ ra khi máy chậm (Waydroid + DeepSeek song song); máy nhanh thì may thứ tự nên xanh.
- Thêm: mọi mảnh ghi chung work/server/server.log ⇒ log mảnh chết bị ghi đè, không điều tra được.
- LUẬT: dọn tiến trình theo TÀI NGUYÊN RIÊNG (pid nghe đúng cổng: `ss -ltnpH "sport = :$PORT"`), không theo thư mục chung; log mock theo cổng (server_<port>.log). Đỏ hàng loạt rải mọi khu + ECONNREFUSED ⇒ tìm "ai giết/ai chiếm" trước, không chạy lại mù.
