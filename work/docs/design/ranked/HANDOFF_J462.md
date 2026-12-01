# J462 Đấu Hạng Nhẫn Giả — BÀN GIAO (dừng 02/12 ~01:00, người dùng đi ngủ)

Worktree `/home/minhnq03/Downloads/ninja-worktrees/j462`, nhánh `task/J462-ranked`. **CHƯA PHÁT** (phát cần người dùng nói "phát").
Thiết kế đầy đủ: `docs/design/ranked/RANKED.md` (mục 3b = Cấm – Chọn / Tâm Điểm / Truy Nã).

## ĐÃ XONG (đã commit, đã test)
| Commit | Nội dung |
|---|---|
| 87ad04f7 | UI v2 chuyển động + ảnh Gemini v2, TRUY NÃ (chuỗi ≥5 treo 4·chuỗi RP, trần 40), TOP CHUỖI, poster cũ |
| 7238ba46 | **v3: ghép 1 đối thủ + CẤM – CHỌN + Ninja Tâm Điểm**, poster chốt |

Lõi v3 (server `server/ranked.js`, data `server/data/ranked.json` khối `draft`, `match.slots` 1 ô):
- Ghép 1 đối thủ ±150 RP, nới ±300 rồi mới Ảnh Phân Thân; người bị truy nã ưu tiên trong tầm ±300. Đổi đối thủ 1 lần free/ngày, sau 50 KC.
- Kho thủ 7 ninja (thiếu tự lấp mạnh nhất). Bên công cấm 2 trong kho địch → 5 con đầu còn lại ra trận. Bên công bị cấm 2 ninja MẠNH NHẤT.
  Cấm chỉ áp khi bên bị cấm còn ≥5 ninja. Lệnh mới `RankedDraft`; `RankedFight [fid, slot, force, "cấm,cấm", "chọn,…"]`.
- Tâm Điểm: 3 ninja/ngày ×1.2 chỉ số cho CẢ HAI bên, bốc xác định theo ngày từ ninja phổ biến trong kho thủ.
- Client `RankedView.js`: hiệu ứng ghép trận → thẻ 1 đối thủ → popup CẤM – CHỌN (`showDraft/drawDraft`), kho thủ 7, Tâm Điểm trên màn chính.
- Test: `node tools/tests/t462_ranked.js` **43/43**, `t462_ranked_unit.js` **23/23**, `es5_check` OK.
  Web + Waydroid bấm thật: ĐẤU HẠNG → ghép → Cấm – Chọn → cấm 2 → VÀO TRẬN → vào trận (ảnh `tools/reports/wd/261202_004354`, `261202_005226`).

Poster chốt (KHÔNG lộ phần thưởng — người dùng muốn giữ tò mò): `~/Pictures/ranked_gemini/`
- `POSTER_CHOT_dau_hang.mp4` (5,2 MB, gửi Discord), `POSTER_CHOT_dau_hang_nhe.gif` (6,4 MB), `POSTER_CHOT_dau_hang.jpg` (1920×1080).
- Dựng lại: `python3 -I tools/ranked/make_poster_v3.py <thư_mục_khung_model_nền_hồng> <heads.png> <ra> [--anim]`.
  Khung model: mở màn Đấu Hạng trên slot 7 → `ui_live --run "$(sed 's/__HID__/10010/;s/__SC__/3.6/;s/__Y__/40/' tools/ranked/snip/cap_model.js)"`
  → `node tools/ranked/record.js --slot 7 --frames 60 --fps 20 --out <dir>`. Ảnh đầu: `snip/cap_heads.js` (thay `__IDS__`) + `ui_live --shot`.
- Người dùng CHƯA nói đăng Discord — mới đưa đường dẫn. Đừng tự đăng.

## ĐANG DỞ (commit WIP, CHƯA TEST)
Người dùng: "vô game cũng phải chuyển động, lấp lánh nổi bật đẹp như poster". Đã thêm vào `RankedView.js` (commit WIP sau 7238ba46):
- `drawCenter`: lớp tia thứ 2 xoay ngược (cộng sáng), 2 quầng lửa `glow.png` chập chờn quanh nhân vật,
  node `fireN` + `fireN.schedule(…, 0.11)` sinh tàn lửa bốc từ bệ (≤18 hạt, tự dừng khi node bị xoá).
- `boardRow`: vệt sáng chạy trên hàng top 1. `drawDraft`: dấu ✕ cấm đập.
**Việc cần làm ngay khi quay lại:**
1. Web: `export CLICK_SLOT=7; bash tools/click/env.sh up 7`, fixture (lệnh dưới), `open.js`, `ui_live --run "$(cat tools/ranked/snip/reopen.js)"`,
   `ui_live --run "$(cat tools/ranked/snip/inj_main.js)" --shot a.png`, chụp lại sau 0,7 s ⇒ xem lửa/tàn lửa có đẹp, không đè chữ/đội thủ.
2. Waydroid: `WD_MOCK_SERVER=$PWD/server bash tools/native/wd_check.sh --hotfix --tap dt:1660,380:4 --tap ranked:1500,925:6 --tap ranked2:0,0:3`
   — kiểm `cc.Node.schedule` chạy trên JSB, không văng, FPS ổn (tàn lửa thêm ~18 sprite cộng sáng).
3. Ổn ⇒ sửa commit WIP thành commit thật; `waydroid session stop`; `env.sh down 7`.

Fixture web: `node tools/click/fixture.js --slot 7 --lv 60 --gold 1e7 --stone 1e5 --vip 8 --heroes 10010,10020,10030,10040,10250,10070,10110,10160 --arena --out tools/click/logs/7/acc.json`
rồi `node tools/click/open.js --slot 7 --acc tools/click/logs/7/acc.json --screen home`.

## DỰ ĐỊNH TIẾP
- Sau khi test xong hiệu ứng ⇒ xin người dùng "phát" + hỏi **ngày mở mùa** (`ranked.season_start`).
  Phát = `update.sh --ref task/J462-ranked` (server) + gói nóng (src + `res/ranked` + `res/leaderboard`) + web. Đọc skill/memory deploy trước.
- Có thể làm thêm (chưa chốt với người dùng): bot S3 đánh rank; shop huy chương mùa; Bo3 cho bậc Truyền Thuyết; bên thủ đặt "cấm sẵn".
- Ghi chú cân bằng: Ảnh Phân Thân ở 0 RP = 4.000 lực/đội (`ranked.npc_p0`) — tài khoản test fixture chỉ ~900 nên thua, không phải lỗi.

## Bẫy đã gặp
- Giới hạn đánh cùng người 2 lần/ngày làm test truy nã không bốc được ⇒ test dùng người thứ ba C.
- Truy nã chỉ ưu tiên trong ±150 thì lệch 187 RP không ai săn ⇒ đã mở tầm ±300.
- Ảnh đầu ninja phẩm thức tỉnh trên Waydroid không ra ⇒ `head()` thử thêm ảnh phẩm 1.
- Quay model: mép canvas có viền đen 1px ⇒ cắt 6px trước khi tách nền; model không được chạm mép trên (scale 3.6, y 40).
- GIF >10 MB không gửi Discord free được ⇒ bản `_nhe` 800px 15fps.
