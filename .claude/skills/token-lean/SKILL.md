---
name: token-lean
description: HARD token-budget rules for every task in the Shinobi Saga / Ninja Rebirth project — how Claude and DeepSeek find code, read config, read the old APK, split work, write prompts and review with the fewest tokens. Load at the start of any session or before planning, prompting, reviewing or reading code in this repo.
---

# token-lean — luật cứng tiết kiệm token (Claude + DeepSeek)

Người dùng trả tiền theo token. Mục tiêu: đúng kết quả với ít token đọc nhất. Luật này ưu tiên hơn mọi câu "đọc trước" trong đề bài.

## 0. Ngân sách DeepSeek — ÉP BẰNG CODE, không cần ai nhắc (2026-11-07: J117 ~500M, J118 ~330M token = hết $5,7)
- Gốc: mỗi lượt gọi gửi lại cả hội thoại; harness mặc định chỉ rút gọn ở 800k ⇒ thực tế không bao giờ. Đã ép rút gọn ở 80k (`headless.patch.yml` id `compaction-basic`).
- `run.sh` đếm token mỗi 30 giây (`tokens.sh <label>`, cộng dồn cả các lần chạy lại), vượt `DSH_BUDGET_M` (mặc định **40** triệu) ⇒ giết job, exit 9, wrapper không chạy lại. Hook `claude_guard.sh` chặn `DSH_BUDGET_M` > 60 nếu thiếu `DSH_BUDGET_WHY`.
- Mức chuẩn: sửa nhỏ/test 10–20; logic nhiều file 40; không job nào > 60. Việc "quét toàn bộ / audit / sweep" BẮT BUỘC chia theo thư mục, mỗi job ≤ 40.
- Job bị chặn: đọc `git diff` + `.err` tail, chia nhỏ phần còn lại thành job mới, không nâng ngân sách để "chạy nốt".
- Sau mỗi job: dòng `TOKEN <label>: …` cuối `.out` vào báo cáo cho người dùng; job > 30M thì ghi 1 dòng lý do vào `LESSONS_SHORT.md`.

## 1. Thứ tự tìm thông tin (dừng ở bước đầu tiên ra kết quả)
1. Đã có trong hội thoại / HANDOFF (phần cuối) / `bugs.md` (grep `^| <số> |`) → dùng luôn, không dò lại.
2. MCP `codebase-memory`: `search_code` (chuỗi, tên lệnh) → `search_graph` (hàm) → `get_code_snippet` (đọc đúng 1 hàm) → `trace_path` (ai gọi ai). Project chính: `home-minhnq03-Downloads-game-ninja-te1bbb1-lc3a0m`; clone của job do `run.sh` index riêng.
3. `grep -n` rồi `sed -n 'a,bp'` đúng đoạn. Không bao giờ đọc nguyên file trên 300 dòng (hook `token_guard.sh` chặn file > 30 KB).
4. Explore agent: chỉ khi phải quét nhiều thư mục mà chỉ cần kết luận.

## 2. Nguồn dữ liệu và cách đọc rẻ
| Nguồn | Cách đọc | Cấm |
|---|---|---|
| `work/decoded/res_vn/res/ConfigData.json` | `python3 -I -c` / `jq` lọc đúng bảng + id | cat, Read |
| Client iOS (chuẩn hành vi) `work/client/src`, gốc `work/ipa/.../src` | grep tên hàm/ảnh | đọc cả module |
| APK cũ `/home/minhnq03/Downloads/game ninja tự làm/apk_extract/assets/src/**/*.jsc` (tuyệt đối; clone job không có) (bytecode SpiderMonkey, KHÔNG phải xxtea) | `strings -n4 <file>.jsc \| grep -E '<từ>'` so với bản iOS bằng `diff <(strings …\|sort -u) <(grep -oE … \|sort -u)` | cố giải mã/decompile |
| Ảnh UI `#item_NNNN.jpg` | số là `icon_id`, tra bảng `item` theo `icon_id` | coi là id vật phẩm |
| Lịch sử việc cũ | `grep -n "<mã việc>" work/tools/STATUS_LOG.md` | đọc cả file |
| Log/test dài | ghi ra file rồi `tail -20` / `grep FAIL` | in hết ra màn |

Không bao giờ quét `work/decoded/`, `work/ipa/`, `work/venv/`, `work/client/frameworks/`, `work/client/res*`, `apk_extract/` (trừ grep/strings đúng file).

## 2a. TRƯỚC KHI NÓI "KHÔNG CÓ" (người dùng 16/11 — đã sai 2 lần: Scroll Exchange, ảnh 3v3)
- Bản mod/APK khác: tính năng mới hay DÁN ĐUÔI file cũ (MainScene.js…) — so tên file là KHÔNG đủ; grep `^var [A-Z]\w* *=` + `sendPackage(` rồi so lớp/lệnh với game mình (lỗi 16/11: bỏ sót XMAS/Raid). Chờ job: lấy PID từ `ps … | grep supervise.sh`, KHÔNG từ pgrep -f (khớp chính shell).
Cấm kết luận "bản gốc / code gốc không có X" khi mới tìm theo TÊN. Phải đủ 4 bước, ghi rõ đã làm bước nào:
1. **Đúng bản mới nhất**: đọc `project.manifest` của bản đang xét; người dùng nói đã cập nhật ⇒ copy lại (mọi thư mục: `data/data/<pkg>` + `media/0/Android/data/<pkg>`), lưu `~/Downloads/` (không /tmp), so manifest + `diff -rq` 2 bản.
2. **Tìm theo NỘI DUNG, không chỉ tên file/frame**: ảnh có thể VẼ CHUNG vào một tấm nền/atlas (3v3: 5 ô 1v1/3v3/5v5/7v7/Boss nằm sẵn TRONG `cs_aboard.png`, không có frame riêng) ⇒ giải CCZ (`work/decoder/ccz2png.py convert()`) rồi MỞ ẢNH atlas nhìn. Code bản Play là bytecode ⇒ `strings`, và nhớ tên ảnh có thể không ở dạng chuỗi.
3. **Dữ liệu do server gửi** (sự kiện, shop GM chỉnh) không nằm trong client/config ⇒ hỏi dữ liệu thật trên VPS/admin (ảnh admin, lệnh đọc) thay vì nói "không có".
4. Chưa tìm thấy sau 3 bước ⇒ nói "**chưa tìm thấy ở <nơi đã tìm>**" + hỏi người dùng thấy ở đâu (ảnh chụp) — KHÔNG nói "không có".

## 3. Phân vai (cứng)
- **Claude**: lên kế hoạch, hỏi người dùng khi luật không có nguồn, viết prompt, review, git/merge, server, phát hành. KHÔNG viết code game và code test (xem memory `project-deepseek-worker-loop`). Được sửa: tài liệu, prompt, skill, hook.
- **DeepSeek `deepseek-flash`** (`DSH_MODEL` mặc định): mọi code + test. `DSH_EFFORT=low` cho sửa nhỏ / test; `high` chỉ cho logic khó nhiều file.
- **DeepSeek `deepseek-v4-flash-vision-exp`** (harness cho gửi ảnh): CHỈ job click kiểm / đọc ảnh màn hình. Code thuần không dùng.
- `deepseek-v4-pro`: chỉ khi flash làm ẩu 2 lần cho cùng một việc; ghi lý do vào LESSONS.
- Song song mặc định: hai job sửa TẬP FILE RỜI ⇒ mỗi job một clone (`newjob.sh <tên> <nhánh mới> <nhánh gốc>`), slot click / MOCK_PORT / schema riêng, prompt ghi rõ file nào job kia đang sửa (cấm đụng). Chỉ nối đuôi khi chung file. Gộp bằng merge lúc review. Tối đa 2 job có Chrome cùng lúc (RAM).
- Chạy job: `work/tools/dsh/rerun_on_api_error.sh <clone> <label> <prompt-file>` (tự chạy lại khi API DeepSeek lỗi 500/STREAM_CLOSED).
- Theo dõi/dừng job bằng PID (`$!` của wrapper, `stop_job.sh <clone>`), KHÔNG `pgrep -f`/`pkill -f` theo chuỗi: lệnh shell của chính Claude chứa cùng chuỗi ⇒ tự giết mình (exit 144, 2026-11-07 ×3).
- Làm tiếp việc dở: chạy job trong CHÍNH clone có thay đổi chưa commit, prompt nêu rõ "đã có diff X, giữ phần đúng".

## 3a. Chọn người làm code (người dùng chốt 2026-11-10) — theo tiêu chí, KHÔNG cảm tính
- **Agent haiku** khi ĐỦ cả 3: (1) sửa ≤ 10 dòng, ≤ 2 file; (2) Opus đã chỉ sẵn `file:dòng` + nội dung sửa (không phải dò/thiết kế); (3) kiểm được bằng 1–3 lệnh có sẵn (test/click). Lý do: job DeepSeek khởi động ~2–3M token + clone 2,5 GB + 3–5 phút cho dù sửa 1 dòng; haiku ~50k token, 1–2 phút.
- **DeepSeek flash** cho mọi việc còn lại: phải dò gốc lỗi, logic nhiều file, thiết kế, viết test mới lớn, tái hiện lỗi. Trần token theo mục 0; job click dùng vision trần 8M.
- **Sonnet**: chỉ khi haiku làm hỏng cùng việc 1 lần. Opus không viết code game (hook chặn).
- Job DeepSeek chạm trần mà chỉ còn sửa nhỏ ⇒ Opus đọc diff, phần còn lại giao haiku theo mục này (không mở job DeepSeek mới, không nâng trần).

## 3b. DeepSeek hết tiền ⇒ agent Claude RẺ NHẤT gánh code (người dùng 2026-11-07; hook `opus_code_guard.sh` + `claude_guard.sh` ép)
- Kiểm: `bash work/tools/dsh/balance.sh` ≤ 0 (hoặc `.err` có `QUOTA`). Không đợi người dùng nạp tiền.
- Opus (phiên chính) CHỈ: plan, viết prompt, review diff, commit/merge, regress, deploy. Hook chặn Opus sửa `work/server|client/src|admin|tools/tests` (kể cả qua `sed -i`/python).
- Chọn model theo việc, rẻ nhất trước: `model: "haiku"` = tìm code, viết/sửa test, sửa 1 hàm/1 file theo chỉ dẫn rõ; `model: "sonnet"` = logic nhiều file / lần haiku làm hỏng. Không bao giờ dùng opus cho code.
- Agent tool: `subagent_type: "general-purpose"`, `isolation: "worktree"` khi chạy song song, prompt ≤ 25 dòng theo mục 4 (luật + nguồn `file:dòng`, file được sửa, test + đối chứng âm, cổng `MOCK_PORT` riêng, báo cáo ≤ 15 dòng). Dòng đầu prompt: "Tuân thủ CLAUDE.md + skill token-lean: codebase-memory trước, đọc đúng đoạn, output test qua tail/grep, không commit." — agent con không nhận hook SessionStart nên phải ghi rõ.
- Opus đưa sẵn `file:dòng` đã tìm cho agent, không để agent dò lại. Agent trả diff ⇒ Opus review như job DeepSeek (mục 5), rồi commit.

## 4. Prompt DeepSeek (≤ 25 dòng, một job = một việc)
Bắt buộc có: (1) mã job + nhánh + clone; (2) luật kèm NGUỒN `file:dòng` hoặc "người dùng xác nhận <ngày>"; (3) đúng file được sửa và file cấm sửa; (4) test cụ thể (tên file, ca, đối chứng âm ghim commit); (5) môi trường riêng `MOCK_PORT`/schema/slot click; (6) báo cáo ≤ 25 dòng theo 4 mục của `dsh_stop.sh`, commit rồi DỪNG. Không nhồi lịch sử; trỏ `file:dòng` thay vì chép code. Chạy kèm `watch.sh <label> 15` với `SPIN=10`.

## 5. Review rẻ mà chắc
`bash work/tools/dsh/review.sh <branch>` → đọc báo cáo → chỉ mở hunk rủi ro (`git diff master..b -- <file>`). Mở từng dòng client mà job dẫn cho luật mới (memory `feedback-review-verify-citations`). Số hứa trên UI == delta túi (memory `feedback-promised-equals-received`). Ảnh click: Claude tự xem 1–2 ảnh then chốt, không xem cả thư mục.

## 6. Ghi nhớ cuối việc
Ngay sau MỖI lần gộp vào master: `bash work/tools/dsh/cleanup.sh --yes` (xoá clone đã gộp + sạch, tắt mock/Chrome sót trong ninja-worktrees, xoá ~/.dsh-worker/jobs > 2 ngày). Mỗi clone ~2,5 GB, 60 clone = 150 GB ⇒ ổ đầy (2026-11-07). `newjob.sh` tự dọn khi đĩa < 15 GB, từ chối khi < 8 GB.
1–3 dòng vào `work/tools/STATUS_LOG.md`, sửa dòng "Đang làm" trong CLAUDE.md, cập nhật cuối HANDOFF. CLAUDE.md phải < 12 KB. Bài học của job → 1 dòng `LESSONS_SHORT.md` (giữ ≤ 15 dòng; dài hơn thì vào `LESSONS.md`).
