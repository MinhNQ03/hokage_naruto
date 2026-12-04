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

## 04/12 — ĐÃ XONG giao diện (commit 1ca1e84c…0480390b)
- Ảnh Gemini đợt 3+4 đủ: draft_bg, slot_enemy/ally/empty, vs_emblem, focus_ring, match_card, match_radar, ban_seal, win/lose_banner, popup_bg, log_empty.
  Nhập: `python3 -I tools/xmas/import_gemini.py --ranked --only=tên1,tên2` (không --only sẽ ghi lại ảnh cũ ⇒ git checkout ảnh cũ).
- Blend cộng sáng phải `cc.ONE, cc.ONE` (texture premultiplied; SRC_ALPHA ⇒ alpha nhân 2 lần, gần vô hình).
- Model DragonBones che quầng glow sau lưng ⇒ hào quang dùng tia rays + tàn lửa fireN.
- Waydroid: ĐẤU HẠNG→Cấm–Chọn→cấm 2→VÀO TRẬN→Thắng PASS (261204_210359). Toạ độ cấm mới: 745,265 / 928,265; VÀO TRẬN 927,930.
- Còn: màn kết quả (băng rôn) mới kiểm web; chưa đo FPS.

## 04/12 tối — CHẮC CHẮN HOÁ (sau tự kiểm toán)
- Lưu theo DÒNG: bảng `ranked_entries` (migration **023**, update.sh tự chạy) + meta `server_state` (mùa/hàng phát quà/Tâm Điểm).
  Bảng cũ dạng blob tự chuyển sang lúc nạp. Nạp lỗi ⇒ ném lỗi, KHÔNG dựng bảng trống ghi đè; ghi lỗi ⇒ xếp lại hàng.
- Engine trận không dùng được ⇒ HOÀN lượt + log `[ranked] engine không dùng được` (chỉ `BATTLE_SERVER=0` mới so lực).
- Chống clone: thắng cùng người ≥3 lần ½ RP, ≥6 lần ¼ (`b.sw`); top 1–3 cần ≥5 trận thắng người thật (`ranked.top_min_real`).
- Ảnh Phân Thân theo lực đội mình (`ranked.ph_me_lo/hi/rp`), thắng ×0,75 RP (`ranked.ph_win_mul`).
- Đội thủ làm mới lúc Login (`onLogin` trong index.js). Chốt mùa ⇒ phát quà ngay (không đợi nhịp phút).
- Test: unit 31/31 · t462 50/50 (bước 15 = chốt mùa trên DB thật, thư duy nhất, restart không gửi lại) ·
  tải `node tools/tests/t462_ranked_load.js [--n 20000]` 7/7 (2.000 người: ghi/trận p95 < 15 ms; 20.000: chốt mùa 6,9 s, RAM 28 MB).
- ⚠ Nhánh ĐI SAU master (a1c70d55 J479c) ⇒ merge master trước khi phát, chạy lại 3 test.

## 05/12 — CHIẾN THUẬT (RANKED.md §3c)
- Server 5a44f6b9 + client: icon hệ, ▲/▼, bảng Ngũ Hành/Cộng hưởng, chọn Bí Thuật ở Cấm – Chọn; dòng chiến thuật ở kết quả;
  Bí Thuật thủ/công ở màn Đội; nút META (popup meta + hồ sơ + danh hiệu); ★ danh hiệu trên BXH; Luật 2 trang (ngắt theo từ).
- Test: unit 36/36 · t462 55/55 · load 7/7 · web chụp đủ 6 màn (slot 7) · Waydroid xem mục dưới.
- Bẫy: Waydroid "PASS" mà chỉ thấy nền = mock thiếu bảng ⇒ server tự CREATE TABLE + client thử lại/bảng lỗi. LUÔN xem ảnh.
- Bẫy: LabelTTF.setDimensions cắt giữa chữ tiếng Việt ⇒ `drawRuleLines` tự ngắt theo từ.

## ★ VIỆC MAI (người dùng 05/12): LÀM LẠI UI/UX popup META
- Người dùng chê popup META "xấu, lỏ, chữ nhiều, bố cục đơn điệu, ô trống to". Ảnh op.gg/LoL CHỈ để học TƯ DUY làm UI
  chuyên nghiệp — KHÔNG chép bố cục/kiểu web. Giữ chất riêng Ninja Naruto (cuộn giấy, khung gỗ sơn mài, ấn chú, Kunai,
  biểu tượng làng, tông Tử Tinh hiện có) nhưng đẹp và chuyên nghiệp ngang tầm.
- Bài học rút ra từ op.gg: (1) số là nhân vật chính — % to, màu theo tốt/xấu, phụ chú nhỏ mờ; (2) hình thay chữ — ảnh
  ninja, icon hệ, huy hiệu; (3) phân cấp rõ: 1 điểm nhấn/khối, nhóm theo tab; (4) mật độ đều, không ô trống to — trạng
  thái trống có minh hoạ + lời mời; (5) mỗi khối trả lời 1 câu hỏi người chơi ("nên cấm ai?", "chọn ai?", "tôi mạnh ở đâu?").
- Hướng Ninja: tab dạng thẻ cuộn bên trái; top ninja = thẻ bài chân dung có ấn hệ + thanh chakra %; danh hiệu = huy hiệu
  ảnh (Gemini) treo như bảng truy nã; hồ sơ = số to + vòng tỉ lệ thắng kiểu ấn chú. Có thể thêm "cặp đôi mạnh" (server
  đếm cặp ninja thắng khi đi cùng) và "khắc chế" theo hệ.
- Áp cùng tinh thần cho màn Cấm – Chọn/kết quả nếu còn nặng chữ. Tự thiết kế rồi chụp web + Waydroid trước khi báo.
- ★ ƯU TIÊN (người dùng 05/12): BUILD ĐỘI HÌNH NINJA là CHÍNH, thẻ Bí Thuật chỉ là PHỤ — đừng lạc đề.
  Trọng số chiến thuật dồn vào đội hình (hệ khắc, cộng hưởng, vị trí hàng, cặp ninja/duyên, cấm–chọn); thẻ hạ
  nhỏ (~±10%), lật thẻ làm gọn. META ưu tiên: ninja/đội hình/cặp mạnh, % thẻ chỉ 1 dòng nhỏ.
- ĐẤT DIỄN MỌI NINJA (đề xuất 05/12, chờ làm): Tâm Điểm bốc từ ninja ÍT dùng (thay vì phổ biến); thưởng
  "ngựa ô" nhỏ cho ninja tỉ lệ chọn thấp tuần trước (chỉ trong rank, có trần, tính gộp server); cấm 2 mạnh nhất ⇒
  kho 7 cần chiều sâu; vai theo hàng (type); cặp/duyên; danh hiệu thắng bằng ninja ít dùng. Phẩm thấp quá thì không cứu.
- DUYÊN ĐẤU HẠNG (đề xuất 05/12, chờ làm): chỉ áp trong rank, KHÔNG đè duyên gốc Config; 2–3 người, nhỏ, có trần tổng.
  Loại: Đồng đội (Đội 7, Ino-Shika-Cho, Đội Guy, Tam Nhẫn, chị em Cát) · Huyết thống (Uchiha, Hyuga, Senju/Hokage) ·
  Cặp Akatsuki · KÌNH ĐỊCH (Naruto–Sasuke, Hashirama–Madara, Kakashi–Guy): gặp kình địch bên kia ⇒ cả 2 +chỉ số.
  Mỗi duyên ghi nguồn cốt truyện; chỉ dùng ninja CÓ trong Config.hero (đối chiếu trước); không chế quan hệ.
- HỆ LÔI (đề xuất 05/12): vòng hiện tại Hỏa>Phong>THỂ>Thổ>Thủy — Thể đứng đúng chỗ của Lôi trong vòng gốc truyện
  (Hỏa>Phong>Lôi>Thổ>Thủy). Đề xuất: Lôi vào chỗ Thể; Thể ra NGOÀI vòng (không khắc/không bị khắc, cộng hưởng cao hơn).
  CHỈ trong rank: bảng ninja→Lôi ở ranked.json (Kakashi, Sasuke, Raikage, Killer Bee, Darui… đối chiếu Config). KHÔNG đổi
  Config.hero_type (dùng ở ninjas/bag/mercenary/engine, Config*.js không phát nóng được). Cần icon hệ Lôi (Gemini).
- Kèm (chốt 05/12): (a) hiệu ứng LẬT THẺ trước trận dùng `tac` server trả về (không tự tính), bỏ qua được, có cả ReplayScene;
  ấn hệ sáng trên ninja khắc. (b) META thêm % thẻ thủ: GỘP cả server, số HÔM QUA, không bao giờ theo từng người.
  Vá lỗ hổng: thủ chưa tự chọn ⇒ lá ẩn ngẫu nhiên theo (người, ngày) như NPC dòng 861 (hiện mặc định công Ám Sát LUÔN thắng
  mặc định thủ Thiết Bích); trần tổng chiến thuật (đo sim, mục tiêu lật 20–35% trận cân lực, trần ~+30%);
  báo cho bên thủ "bị lật bài X" ở nhật ký để họ đổi thẻ. Đã kiểm: e.card KHÔNG lọt ra foeCard/rowOf.
- Còn dở: xem ảnh Waydroid lượt 3 (Cấm – Chọn, tools/reports/wd/ mới nhất); merge master (chỉ STATUS_LOG xung đột,
  giữ cả hai) rồi chạy lại unit/t462/load; `bash tools/click/env.sh down 7`.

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
