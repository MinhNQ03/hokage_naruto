# Bài học cho agent code (DeepSeek) — đọc trước mỗi task

Claude review từng nhánh; mỗi lỗi review tìm ra được ghi thành một dòng ở đây. Lỗi lặp lại lần 2
sẽ thành hook chặn trong `.claude/hooks/dsh_guard.sh`. Đọc hết file này trước khi bắt đầu.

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
- Bài học lớn (lỗi #5): server đẩy đúng dữ liệu chưa đủ — phải đọc chính hàm client nhận gói (vd `updatePlayer`) và kiểm SỐ HIỂN THỊ trên UI thay đổi. Đã từng ghi "fixed" khi server đúng mà HUD vẫn đứng yên.
- "Đã sửa" chỉ khi đã chạy lại đúng bước tái hiện và kết quả đúng. Ghi lệnh + output thật vào báo cáo.
- Bạn không xem được ảnh: dùng `/ui` (chữ + toạ độ) và `/log`; vẫn chụp `/shot` làm bằng chứng cho Claude.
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
