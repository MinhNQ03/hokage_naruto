# J462 Đấu Hạng Nhẫn Giả — BÀN GIAO (cập nhật 06/12: v4 đợt A–D XONG, xem mục ★★★; kế hoạch cũ ở mục ★★)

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

## ★★★ 06/12 — v4 "TÂM HUYẾT" ĐỢT A–D ĐÃ XONG (thiết kế + số liệu: `RANKED_V4.md`)
| Commit | Đợt |
|---|---|
| bf0d16b6 | A: vòng Ngũ Hành bằng hình (nút ? ở Cấm – Chọn), lực thực chiến sau chiến thuật |
| 0a429b32 | B: Ấn Phong Thủ (bên thủ cấm sẵn 1, `RankedSeal`), thể thức ngày xoay vòng |
| 25367258, e463eb7a | C: LOẠT Bo3 (Kage) / Bo5 (Truyền Thuyết) fearless, `RankedSerQuit`, chốt RP theo loạt |
| 42840595 (+ sau) | D: Giải Đấu Hạng thứ 7 Top 16 + Dự Đoán bằng phiếu (`server/ranked_cup.js`, lệnh `RankedCup*`) |
- Test: unit **49/49** · t462 **76/76** (§17 loạt, §18 giải, 15f sang mùa giữa loạt). Web slot 7 đã chụp: Cấm – Chọn loạt ván 1–3
  (NGHỈ/TRỞ LẠI), popup tỉ số ván, hộp Bỏ loạt, Nhật ký Bo3, Giải: dự kiến / bảng nhánh 8 người / popup trận + đoán.
- Tunable mới: ranked.bo3_tier 4, bo5_tier 5, ser_sweep 0.2, ser_ttl 3600, cup_on 1 (+ đợt A/B: res_the, bond*, rival, dh_*, tac_cap, seal_on).
- Bẫy test: `RankedCupDev` (chỉ MOCK) seed/play/mail; slot 7 `env.sh down/up` XOÁ schema ⇒ fixture tạo lại tài khoản
  (`fixture.js --slot 7 --server 3 --lv 70 ... --out tools/click/logs/7/acc.json`); người chơi phụ cho ảnh Giải: scratch `mk7.js` (signup + adjust + RankedInfo).
- CÒN TRƯỚC KHI XIN PHÁT: Waydroid (Cấm – Chọn loạt, popup ván, Giải), merge master (chỉ STATUS_LOG xung đột), chạy lại unit + t462 + load,
  hỏi người dùng "phát" + ngày mở mùa 1 (`ranked.season_start`). Phát: server trước (`update.sh --ref task/J462-ranked`, có migration 023),
  rồi gói nóng (src + res/ranked gồm el_6.png + res/leaderboard), rồi web.

## ★★ KẾ HOẠCH PHIÊN SAU (chốt 05/12 tối — ĐỌC HẾT MỤC NÀY TRƯỚC KHI LÀM)

### Nguyên tắc người dùng đã chốt
- **BUILD ĐỘI HÌNH NINJA là CHÍNH**; thẻ Bí Thuật chỉ là gia vị (đừng lạc đề sang thẻ).
- Trận vẫn TỰ ĐÁNH như mọi game ninja; chiến thuật = chuẩn bị trước trận (pre-battle multiplier, không đổi engine).
- Mọi ninja (cùng tầm phẩm) phải có đất diễn. Quan hệ ninja phải ĐÚNG cốt truyện Naruto, không chế.
- Ảnh LoL/op.gg chỉ để học TƯ DUY UI chuyên nghiệp; giữ chất Ninja Naruto riêng.
- Tự thiết kế, tự chốt; chỉ hỏi khi PHÁT prod / ghi DB prod. Tự test web + Waydroid + commit rồi mới xin phát.

### Trạng thái lúc dừng
- Mọi thứ đã commit trên `task/J462-ranked`, CHƯA PHÁT. Waydroid đã tắt; env slot 7 đã down.
- Test gần nhất: unit 36/36 · t462 55/55 · load 7/7. Waydroid lượt 3 (Cấm – Chọn) đã xem ảnh: đúng.
- Nhánh đi sau master ~54 commit; merge thử chỉ xung đột `tools/STATUS_LOG.md` (giữ cả hai bên).

### Việc làm theo thứ tự
1. **Vá lỗ hổng thẻ mặc định** (`server/ranked.js`): hiện thẻ công mặc định Ám Sát (`ACARD0=2`) LUÔN khắc thẻ thủ mặc định
   Thiết Bích (1). Thủ chưa tự chọn (`b.dcard` rỗng) ⇒ lá ẩn ngẫu nhiên theo (pid, ngày) như NPC (dòng ~861 `hash(...)%3`).
   Sửa ở `myEntry` dòng ~330 (`e.card`) + chỗ trả `dcard` (~447, ~655: client hiện "Ẩn – đổi mỗi ngày" khi chưa chọn).
   Hạ sức thẻ: tổng tác động thẻ ~±10% (giảm `card_mul`/% thẻ trong `tacRules`/ranked.json).
2. **Hệ Lôi chỉ trong rank**: vòng gốc truyện Hỏa>Phong>Lôi>Thổ>Thủy>Hỏa. Game hiện Hỏa(3)>Phong(2)>Thể(5)>Thổ(1)>Thủy(4).
   ⇒ Lôi (id 6) vào chỗ Thể trong `EL_BEATS`; Thể ra NGOÀI vòng (không khắc/không bị khắc, cộng hưởng cao hơn chút).
   Bảng `ranked.json` `lightning: [heroId…]` (Kakashi, Sasuke, Raikage, Killer Bee, Darui… ĐỐI CHIẾU Config.hero bằng jq, chỉ
   ninja có thật + dùng Lôi theo truyện). KHÔNG đổi `Config.hero_type` (dùng ở ninjas/bag/mercenary/engine; Config*.js không
   phát nóng được). Client lấy bảng từ `d.tac`; `elOf()` trong RankedView tra bảng trước. Icon hệ Lôi: Gemini
   (`tools/xmas/import_gemini.py --ranked --only=el_loi`), các hệ khác vẫn `hero_type_N.png`.
3. **Duyên Đấu Hạng** (chỉ trong rank, không đè duyên gốc Config, 2–3 người, % nhỏ, có TRẦN tổng):
   Đồng đội (Đội 7, Ino-Shika-Cho, Đội Guy, Tam Nhẫn, chị em Cát) · Huyết thống (Uchiha, Hyuga, Senju/Hokage) ·
   Cặp Akatsuki (Kisame–Itachi, Hidan–Kakuzu, Deidara–Sasori) · KÌNH ĐỊCH (Naruto–Sasuke, Hashirama–Madara, Kakashi–Guy:
   một bên có A, bên kia có B ⇒ cả hai +chỉ số). Dữ liệu `ranked.json` `bonds:[{id,name,kind,heroes:[base ids],pct,src}]`
   (src = nguồn cốt truyện). Id thức tỉnh quy về `floor(id/10)*10`. Server tính trong `tactics()`; client vẽ dây duyên sáng
   giữa ô + tên duyên ở Cấm – Chọn; dòng duyên ở màn kết quả.
4. **Đất diễn mọi ninja**: Tâm Điểm bốc từ ninja ÍT dùng (hiện bốc từ phổ biến — tìm hàm bốc Tâm Điểm trong ranked.js);
   "Ngựa ô": ninja tỉ lệ chọn thấp tuần trước +% nhỏ (chỉ rank, có trần, gộp cả server, tính từ thống kê meta sẵn có);
   danh hiệu mới "thắng bằng ninja ít dùng". Phẩm thấp quá thì không cố cứu.
5. **Trần tổng chiến thuật + MÔ PHỎNG**: trần ~+30% (hệ + cộng hưởng + duyên + ngựa ô + thẻ). Viết `tools/sim/j462_tac.js`
   (theo mẫu tools/sim/j374_haku.js, engine thật, đội thật, n≥160): đo trong trận cân lực (±10%) chiến thuật đúng lật
   bao nhiêu %. Mục tiêu 20–35%. Đo thêm số ninja khác nhau được dùng trước/sau đất diễn.
6. **Hiệu ứng trước trận** (gọn): hai lá úp → lật → lá khắc đập vỡ lá kia; ấn hệ sáng trên ninja khắc; dây duyên sáng.
   Dùng `tac` server trả về (không tự tính), bấm bỏ qua được, có ở cả ReplayScene (memory ninja-replay-scene-path).
   Bên thủ: nhật ký ghi "bị lật bài X" để họ đổi thẻ.
7. **LÀM LẠI UI/UX popup META** (`drawMeta`/`showMeta` trong RankedView.js) — người dùng chê "xấu, lỏ, chữ nhiều, đơn điệu,
   ô trống to". Bài học op.gg: (1) số là nhân vật chính — % to, màu tốt/xấu, phụ chú nhỏ mờ; (2) hình thay chữ; (3) 1 điểm
   nhấn/khối, nhóm theo tab; (4) không ô trống to — trống có minh hoạ + lời mời; (5) mỗi khối trả lời 1 câu hỏi
   ("nên cấm ai?", "chọn ai?", "đội hình/cặp nào mạnh?", "tôi mạnh ở đâu?").
   Hướng Ninja: tab dạng thẻ cuộn bên trái; top ninja = thẻ chân dung + ấn hệ + thanh chakra %; đội hình/duyên mạnh;
   danh hiệu = huy hiệu ảnh treo kiểu bảng truy nã; hồ sơ = số to + vòng tỉ lệ thắng kiểu ấn chú. % thẻ thủ chỉ 1 dòng nhỏ,
   số GỘP server của HÔM QUA, không bao giờ theo từng người. Có thể thêm "cặp đôi mạnh" (server đếm cặp thắng cùng nhau).
   Áp cùng tinh thần cho Cấm – Chọn / kết quả nếu còn nặng chữ.
8. Cập nhật `RANKED.md` (§3c + §11 tunable mới) + Luật trang 2 (showRules page 1) cho Lôi/Thể/duyên/ngựa ô.
9. Test: unit + t462 (thêm ca: thẻ ẩn ngẫu nhiên, Lôi khắc Thổ/Phong khắc Lôi, Thể trung lập, duyên, kình địch, trần tổng,
   e.card/bonds không lộ thẻ thủ) + load. Web slot 7 chụp: Cấm – Chọn, lật thẻ, kết quả, META mới, Luật. Waydroid: META + Cấm – Chọn.
10. Merge master (chỉ STATUS_LOG xung đột, giữ cả hai) → chạy lại unit/t462/load → commit → báo người dùng, xin "phát" +
    hỏi NGÀY MỞ MÙA 1 (`ranked.season_start`). Phát = `update.sh --ref task/J462-ranked` (server trước) + gói nóng (src +
    `res/ranked` + `res/leaderboard`, make.js của master) + web. Đọc skill/memory deploy trước.

### Để sau (chưa chốt với người dùng)
- Bot S3 đánh rank; shop huy chương mùa; Bo3 bậc Truyền Thuyết; bên thủ đặt "cấm sẵn".
- Phân tích kinh tế prod (CHỈ ĐỌC) — đã đề xuất, chưa được duyệt ⇒ không tự làm.
- Ghi chú cân bằng: Ảnh Phân Thân ở 0 RP = 4.000 lực/đội (`ranked.npc_p0`); acc fixture ~900 lực nên thua, không phải lỗi.
- Bên thủ: mất tối đa `elo.def_loss_cap`=60 RP/ngày, không rơi dưới sàn bậc; chống clone ½/¼ RP; top1–3 cần ≥5 thắng người thật.

### Lệnh hay dùng
- Test: `node tools/tests/t462_ranked_unit.js` · `node tools/tests/t462_ranked.js` · `node tools/tests/t462_ranked_load.js`
  (ghi ra file, `tail`/`grep FAIL`).
- Web slot 7: `bash tools/click/env.sh up 7` → `node tools/click/fixture.js --slot 7 --lv 70 --heroes ... --out tools/click/logs/7/acc.json`
  → `node tools/click/open.js --slot 7 --acc ... --screen home` → `timeout 60 node tools/click/ui_live.js --slot 7 --file src/modules/ranked/RankedView.js`
  rồi `--run "$(cat tools/ranked/snip/reopen.js)"`, `--shot`. Đừng mở Ranked đè màn đăng nhập (reload trước). `--file` reset
  `Ranked.view` ⇒ reopen. Snippet draft: `v.request('RankedOpponents',[0],function(r){v._foes=r;v.showDraft(r.fighters[0])})`.
- Waydroid (đọc skill ninja-waydroid): `WD_MOCK_SERVER=$PWD/server timeout 900 bash tools/native/wd_check.sh --hotfix --tap ...`
  Toạ độ (màn 1854×1048): dt 1660,380 · thẻ rank 1500,925 · META 1425,60 · ✕META 1760,75 · ĐẤU HẠNG 925,996 · CẤM–CHỌN 927,733 ·
  cấm 745,265 / 928,265 · VÀO TRẬN 927,930. LUÔN xem ảnh; xong `waydroid session stop`. Không commit `tools/reports/wd/*`.

## Bẫy đã gặp
- Giới hạn đánh cùng người 2 lần/ngày làm test truy nã không bốc được ⇒ test dùng người thứ ba C.
- Truy nã chỉ ưu tiên trong ±150 thì lệch 187 RP không ai săn ⇒ đã mở tầm ±300.
- Ảnh đầu ninja phẩm thức tỉnh trên Waydroid không ra ⇒ `head()` thử thêm ảnh phẩm 1.
- Quay model: mép canvas có viền đen 1px ⇒ cắt 6px trước khi tách nền; model không được chạm mép trên (scale 3.6, y 40).
- GIF >10 MB không gửi Discord free được ⇒ bản `_nhe` 800px 15fps.
