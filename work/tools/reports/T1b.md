# T1b — Baseline cho regress + dọn file output
Nhánh: task/T1b-baseline   Commits: 1d858e3 3e205ec bd1a6b0

## Đã làm
- `regress.sh` luôn FAIL vì 3 bước data-shape có lỗi sẵn (check_paths: 77 lệnh có vấn đề / 111
  khoá `cmd:path:issue`; check_helpers: 6 khoá; check_guards: 15 lệnh / 19 khoá). Thêm cơ chế
  baseline để regress chỉ FAIL khi có vấn đề MỚI:
  - `check_helpers.js:11,26` — ghi thêm `missing_helpers.json` (khoá ổn định `cmd:prefix:issue` /
    `cmd:prefix:field`).
  - `check_guards.js:10,18` — ghi thêm `missing_guards.json` (khoá `cmd:field` / `cmd:no_reply`).
  - `regress_baseline.py` (mới) — `update` ghi `regress_baseline.json` từ 3 JSON output;
    `check <step>` so vấn đề hiện tại với baseline, in `NEW:` / `FIXED:`, exit 1 nếu có NEW.
  - `regress.sh:18-19` (`--update-baseline`), `33-44` (`baseline_check`), `78-88` (3 bước
    data-shape so baseline thay vì FAIL cố định), `158-164` (ghi baseline khi `--update-baseline`).
- Dọn file output: `git rm --cached` cho `work/server/server.log`, `work/tools/missing_data.json`,
  `work/tools/reports/regress_latest.txt`, `work/tools/scan_report.json`, `work/tools/helper_paths.json`,
  `work/tools/helper_paths2.json`, `work/tools/guard_fields.json`; thêm chúng + `missing_helpers.json`,
  `missing_guards.json` (mới) vào `.gitignore`. `regress_baseline.json` vẫn commit.

## Bằng chứng
- Chạy `bash regress.sh` 2 lần liên tiếp (mock fresh) đều exit 0 và `git status --short` rỗng:
  ```
  check_paths: known=111 new=0 fixed=0
  check_helpers: known=6 new=0 fixed=0
  check_guards: known=19 new=0 fixed=0
  PASS: 12   FAIL: 0
  KẾT QUẢ: PASS
  ```
- Thử làm hỏng tạm `ChapterInfo` (thêm `return {};` ở `work/server/handlers/zzz_record_fixes.js:35`)
  → regress exit 1 và chỉ đúng vấn đề mới:
  ```
  check_paths: known=105 new=8 fixed=6
  NEW: ChapterInfo:chapters.16:missing   (+ chapters.1/2/3/4/5/8/hasOwnProperty)
  FIXED: ChapterInfo:chapters.16:empty   (+ 5 khoá empty cũ)
  check_guards: known=19 new=1 fixed=0
  NEW: ChapterInfo:chapters
  KẾT QUẢ: FAIL (2 bước lỗi)
  ```
  Hoàn tác `return {};` (không commit), restart mock, regress lại PASS (known=111 new=0).

## Chưa làm / nghi ngờ
- **Bước restart mock trong `regress.sh` không ăn trong sandbox này.** Vòng lặp dùng
  `readlink /proc/$p/cwd` (`regress.sh:51-53`) bị sandbox chặn (Permission denied → chuỗi rỗng),
  nên điều kiện `= "$SERVER"` không bao giờ đúng → không kill mock cũ → `node index.js` mới dính
  EADDRINUSE rồi thoát (thấy trong `server.log`). Tôi đã restart mock thủ công bằng cách kill đúng
  tiến trình có cmdline `node index.js` (không đụng harness `node .../bin.js --profile headless`,
  không đụng static 8080) — tuân theo tinh thần mục 1 (chỉ kill đúng mock), không dùng `pkill -x node`.
  Ở môi trường Claude (readlink chạy được) bước này hoạt động bình thường.
- Hệ quả khi nhiều lần regress dùng chung một tiến trình mock (không restart được): `buybox_test`
  mua rương làm `BagInfo.items` từ empty → có item, nên lần chạy sau check_paths đếm "known" từ 111
  xuống 110 và in `FIXED: BagInfo:items:empty` (không làm FAIL vì chỉ NEW mới FAIL). Baseline được
  chụp từ mock fresh nên ở môi trường restart chuẩn kết quả ổn định.

## Review (Claude, 2026-10-31)
ĐẠT, đã merge. Baseline đúng ý: các bước khác vẫn FAIL cứng, test làm hỏng `ChapterInfo` chứng minh bắt được lỗi mới. Ghi đúng nghi ngờ về `readlink` trong sandbox — sẽ sửa ở T1c bằng lệnh tắt mock qua HTTP, không dựa vào /proc.
