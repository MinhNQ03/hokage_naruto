# J462 — ĐẤU HẠNG NHẪN GIẢ (Ranked theo mùa) — thiết kế chốt 01/12/2026

Người dùng 01/12: "triển khai, không lỗ hổng logic, chặt chẽ, hấp dẫn, UI/UX xịn hơn bản game khác".
Ảnh tham khảo: "Thần Thủ Nhẫn Giả" (game khác) — chỉ lấy Ý TƯỞNG thang RP theo mùa, không lấy art/luật.

## 0. Số liệu prod dùng để chốt (đọc 01/12, chỉ đọc)
- Người hoạt động 2 ngày: S1 12, S2 8, S3 9 (5 bot) ⇒ **quá ít để ghép theo server** ⇒ ghép LIÊN SERVER một bảng chung.
- Lực chiến top5: 20k → 1,0M (trung vị người cấp ≥60 ~ 600k). NPC Đấu trường tối đa 8k ⇒ KHÔNG dùng được.
- Thu nhập KC 7 ngày/người/ngày: nhiệm vụ ngày ~25k, thư hạng ~7,5k, Huyết Nguyệt ~2k, Tháp ~1,8k, Thiền ~0,3k.
  ⇒ Rank nhắm ~3k KC/ngày cho người top (ngang Huyết Nguyệt + Tháp), người giữa ~0,5–1k/ngày.

## 1. Vòng chơi
Mở màn → thấy bậc + RP + Tâm Điểm hôm nay → bấm ĐẤU HẠNG → **ghép 1 đối thủ** (hiệu ứng tìm trận) → **CẤM – CHỌN**
(xem kho 7 ninja của họ, cấm 2; bị cấm 2 ninja mạnh nhất; chọn 5 khắc 5 con còn lại) → trận server mô phỏng, client phát lại → về màn: thanh RP chạy,
lên bậc thì màn mừng toàn màn, quà bậc sáng nút NHẬN.

## 2. Bậc (RP tuyệt đối, ai cũng leo được)
| Bậc | III | II | I | Sàn bảo vệ |
|---|---|---|---|---|
| Hạ Nhẫn | 0 | 50 | 100 | 0 |
| Trung Nhẫn | 150 | 250 | 350 | 150 |
| Thượng Nhẫn | 450 | 575 | 700 | 450 |
| Ám Bộ | 825 | 975 | 1125 | 825 |
| Kage | 1275 | 1450 | 1625 | 1275 |
| Truyền Thuyết | 1800+ (không chia bậc nhỏ, xếp theo RP) | | | 1800 |
Sàn bảo vệ: đã chạm bậc lớn nào trong mùa thì RP không rơi dưới sàn bậc đó (thua vẫn mất RP trong bậc).

## 3. RP mỗi trận (Elo có trôi dương)
- E = 1/(1+10^((RP_địch − RP_mình)/400)).
- Thắng: +clamp(round(48·(1−E)), 8, 40) + thưởng chuỗi (thắng thứ 2,3,4… liên tiếp: +4/+8/+12, trần +12).
- Thua: −round(48·E·hệ số bậc); hệ số: Hạ 0.4, Trung 0.5, Thượng 0.6, Ám Bộ 0.75, Kage 0.9, TT 1.0. Thua làm đứt chuỗi.
- Bên THỦ (người thật): bị thắng ⇒ −½ số RP bên công nhận (không tính thưởng chuỗi); thủ thắng ⇒ +½ số RP bên
  công mất. **Trần thủ mỗi ngày**: mất tối đa 60, nhận tối đa 40 ⇒ offline không bị "đổ máu", acc phụ cố ý thua
  để nuôi acc chính chỉ được ≤40/ngày. Sàn bảo vệ áp cho cả bên thủ.
- Mô phỏng ước tính (60% thắng cân sức): ~+7 RP/trận ⇒ 70 trận/mùa ≈ Thượng Nhẫn; người mạnh chọn THỬ THÁCH
  85% thắng ≈ +27/trận ⇒ Truyền Thuyết. Bậc = sức mạnh + công sức.

## 3b. Cấm – Chọn + Ninja Tâm Điểm + Truy Nã (02/12 — lõi khác Đấu trường / Giới Hạn / Lôi Đài)
Vì sao: bản 3 ô "chọn đối thủ" = Đấu trường đổi vỏ (người dùng 02/12). Liên server 1v1 đã có HÀNG CẤM ĐẶT SẴN của bên
thủ; Giới Hạn có danh sách tướng theo kỳ. Đấu Hạng khác: bên công cấm TRỰC TIẾP khi đã thấy đội địch, rồi chọn đội khắc.
- Kho thủ 7 ninja (thứ tự = ưu tiên ra trận; thiếu tự lấp ninja mạnh nhất). Bên công cấm `draft.ban_foe`=2 ⇒ 5 con đầu
  còn lại ra trận. Bên công bị cấm `ban_me`=2 ninja bốc trong `ban_top`=4 con MẠNH NHẤT (J482 06/12: cố định 2 con đầu ⇒ trận nào cũng mất cùng chủ lực; nay đổi sau MỖI TRẬN đã đánh — hạt (người, b.bseq), KHÔNG theo đối thủ ⇒ đổi đối thủ 50 KC không săn được lệnh cấm; loạt Bo3/Bo5 giữ lệnh ván 1 (s.bn); vẫn buộc đội sâu).
  Mỗi lần cấm chỉ áp khi bên bị cấm còn ≥5 ninja (người mới không bị thiệt). Ảnh Phân Thân: kho 7 = đội mẫu + ninja NPC
  co về cùng lực/người. Server kiểm đúng số cấm, ninja bị cấm không được chọn; client cũ không gửi ⇒ tự bỏ con bị cấm.
- Tâm Điểm: mỗi ngày 3 ninja (bốc xác định theo ngày từ 24 ninja phổ biến nhất trong kho thủ của bảng) ×1.2 chỉ số
  trong Đấu Hạng cho CẢ HAI bên ⇒ meta xoay vòng: cấm con Tâm Điểm của địch hay cấm con khắc mình.
- Truy Nã: chuỗi thắng ≥5 ⇒ treo 4·chuỗi RP (trần 40); ghép trận bốc người bị truy nã trong tầm ±300 ở `ranked.bounty_pick`=34% lượt (J482: bản cũ 100% ⇒ bảng ít người chỉ ra top 2–3), đổi đối thủ tránh người vừa hiện; hạ được ⇒
  nhận thưởng + cắt chuỗi họ. Thủ thắng KHÔNG nối chuỗi (chống treo máy lên truy nã). TOP CHUỖI = kỷ lục chuỗi mùa.

## 3c. Chiến thuật: Ngũ Hành · Cộng hưởng · Bí Thuật · META · Danh hiệu (04–05/12)
Mọi hiệu ứng = NHÂN CHỈ SỐ trước trận (như Tâm Điểm) ⇒ không đổi engine; biên bản/xem lại giữ đúng. Server tính
(`tactics()` trong server/ranked.js), client vẽ lại cùng công thức từ `tac` (RankedInfo/RankedDraft) — đã đối chiếu
web: client "ĐỊCH khắc +12%, Phong ×3 +4%" = server `def.el 12, def.res 4`.
- Hệ = ConfigData hero.hero_type (1 Thổ 2 Phong 3 Hỏa 4 Thủy 5 Thể); vị trí = hero.type (1 trước, 2 giữa, 3 sau).
- NGŨ HÀNH: Hỏa>Phong>Thể>Thổ>Thủy>Hỏa. net = Σ mọi cặp (ta khắc +1, bị khắc −1); bên lợi +`el_step`·|net|
  (2%/cặp, trần `el_cap` 15%). Đội đủ 5 hệ (NGŨ HÀNH TỀ TỤ) ⇒ bên kia khắc chỉ được ½.
- CỘNG HƯỞNG: 3/4/5 cùng hệ +4/7/10% (`res3..5`). ⇒ đánh đổi: dồn 1 hệ (mạnh, dễ bị khắc) vs rải 5 hệ (an toàn).
- BÍ THUẬT (oẳn tù tì): Thiết Bích = hàng trước+giữa +20% máu/thủ/kháng; Ám Sát = hàng sau +25% công; Bão Táp = cả đội
  +10% công. Ám Sát > Thiết Bích > Bão Táp > Ám Sát: lá thắng ×1,5 (`card_win`), lá thua mất. Lá thủ đặt ở màn Đội thủ,
  bên công KHÔNG thấy. Mặc định: công Ám Sát, thủ Thiết Bích (người mới không thiệt; thủ giỏi đổi Bão Táp). Ảnh Phân Thân bốc lá theo hash (fid, pid, lượt).
- Cấm – Chọn hiện icon hệ mỗi ô + ▲n/▼n (khắc/bị khắc bao nhiêu con bên kia; ô địch ▲ đỏ = nên cấm) + bảng ưu thế sống.
- META (`RankedMeta`): top cấm / chọn / tỉ lệ thắng (≥ `meta_min` 20 trận) toàn 3 server mùa này + hồ sơ (công, thủ,
  chuỗi, hạ truy nã, thắng kèo dưới, ninja ruột).
- DANH HIỆU (chốt mùa, người cao nhất mỗi mục, đeo ★ trên BXH cả mùa sau): Nhẫn Giả Tối Thượng (top 1), Bất Bại (chuỗi
  ≥8), Thợ Săn Tiền Thưởng (hạ ≥3 truy nã), Bức Tường Thép (giữ thủ ≥10), Lấy Yếu Thắng Mạnh (≥5 trận thắng khi lực
  địch >110% mình). Tắt cả hệ chiến thuật: `ranked.tac_on`=0.

## 4. Ghép đối thủ (CŨ 3 ô — nay 1 ô `match` ±150 RP, nới ±300 rồi mới Ảnh Phân Thân; đổi đối thủ 1 lần miễn phí/ngày, sau 50 KC)
- DỄ: người thật RP ∈ [mình−220, mình−60]; CÂN SỨC: [mình−60, mình+60]; THỬ THÁCH: [mình+60, mình+280].
- Ưu tiên người thật trong bảng LIÊN SERVER (đã từng vào Rank mùa này, có đội thủ), khác chính mình, chưa bị mình
  đánh ≥2 lần hôm nay. Không có ⇒ **Ảnh Phân Thân**: đội thủ THẬT của một người chơi (thẻ Đấu trường, mọi
  server) có lực chiến gần nhất với mức lực chuẩn của RP mục tiêu, chỉ số co giãn về đúng mức đó (giới hạn
  ≤×5; mẫu phải co <×0.25 ⇒ dùng đội NPC Đấu trường co giãn — kẹp hẹp từng làm 3 ô cùng lực), tên NPC sinh sẵn. Mức lực chuẩn P(RP) = p0·(p1/p0)^(RP/1800) (tunable p0=4k, p1=900k; >1800 tiếp
  tục tăng, trần 2·p1). RP mục tiêu: DỄ mình−140, CÂN SỨC mình, THỬ THÁCH mình+160 (≥0); ở RP thấp ô DỄ
  nhân lực 0.75.
- Chỉ đánh được đối thủ ĐANG hiện (lưu trong túi người chơi). "Đổi đối thủ": 5 lần miễn phí/ngày, sau đó 50 KC.
- Ảnh Phân Thân lưu bằng {mẫu pid, server, hệ số, RP} — dựng lại xác định, không lưu đội vào DB người chơi.

## 5. Lượt
- 5 lượt miễn phí/ngày (00:00 VN), **tích tối đa 10** (bận 1 ngày không mất lượt). Không thời gian chờ.
- Mua thêm: tối đa 5 lượt/ngày, giá 200·n KC (200/400/600/800/1000) — đường nạp nhanh hơn.

## 6. Đội hình
- Đội CÔNG: chọn ≤5 ninja trong màn chọn đội riêng (mặc định 5 ninja lực chiến cao nhất).
- Đội THỦ: chọn riêng; mặc định = đội công đã lưu. Thẻ thủ chụp lại mỗi lần lưu + mỗi trận mình đánh.

## 7. Mùa
- Mùa 21 ngày (06/12, chọn bằng `tools/sim/j462_season_len.js` với lực chiến 26 người chơi thật, 6 mùa):

  | độ dài | Mật Quyển/tháng (dòng vào prod ~23.000) | ngày chạm trần (trung vị) | Truyền Thuyết còn đua top | số Truyền Thuyết / 26 | Giải T7/mùa |
  |---|---|---|---|---|---|
  | 14 | 2.797 (~12%) | 11 | 1–5 ngày | 12 | 2 |
  | **21** | **1.892 (~8%)** | **15** | **1–10 ngày** | **13** | **3** |
  | 28 | 1.450 (~6%) | 24 | 0–17 ngày | 15 | 4 |

  14 ngày: đua top quá ngắn (top 10 gần như ai lên trước thắng), 2 lần reset/tháng. 28 ngày: cuối mùa là cày may rủi, Truyền Thuyết thành phổ thông (15/26). 21 = bội số 7 ⇒ mùa hết 00:00 CN ngay sau Giải T7 thứ 3. Chìa vàng không đáng kể (dòng vào ~245.000/tháng). Mốc tunable `ranked.season_start` (YYYYMMDD, 00:00 VN). Trước mốc: màn hiện đếm ngược.
- Hết mùa: chốt MỘT lần (cờ trong server_state 0 'ranked'), gửi thư quà mùa theo **bậc cao nhất đạt được**
  (không phải bậc lúc kết thúc ⇒ không ai sợ đánh cuối mùa) + top 1/2/3 liên server; quà bậc chưa nhận tự vào thư.
- RP mùa mới = min(825, round(RP cũ · 0.5)) (reset mềm, tối đa Ám Bộ III); bậc cao nhất mùa mới tính lại.

## 8. Quà (numbering "active": 1 vật phẩm, 3 vàng, 4 KC)
Quà lên bậc (một lần mỗi mùa, nút NHẬN trên đường bậc):
Trung Nhẫn 1.000 KC + 300k vàng + 5×10020 · Thượng 2.000 KC + 500k + 5×10030 · Ám Bộ 3.000 KC + 800k + 10×40010
· Kage 5.000 KC + 1,2M + 10×10030 · Truyền Thuyết 8.000 KC + 2M + 15×10030.
Quà mùa (thư) theo bậc cao nhất: Hạ 500 · Trung 1.500 · Thượng 3.000 · Ám Bộ 5.000 · Kage 8.000 · TT 12.000 KC
(+ vàng). Top 1/2/3 liên server (RP cuối mùa, ≥ Kage): +10.000 / 7.000 / 5.000 KC.
Mỗi trận: thắng 30k vàng, thua 10k vàng (cảm giác mỗi trận đều có gì đó).
Tổng người top/mùa ≈ 41k KC ≈ 3k/ngày; người Thượng Nhẫn ≈ 6k/mùa.

## 9. Hiển thị (màn chính)
Trái: huy hiệu bậc (ảnh) + tên bậc + RP/ngưỡng + thanh RP; dưới là ĐƯỜNG BẬC 5 rương (sáng = nhận được).
Giữa: 5 mô hình ninja đội thủ trên bệ + lực chiến + nút ĐỘI CÔNG / ĐỘI THỦ. Phải: BXH tab LIÊN SERVER / SERVER,
có huy hiệu nhỏ cạnh tên + dòng "TÔI" ghim cuối. Trên: tên mùa + đếm ngược. Dưới: nút ĐẤU HẠNG lớn + lượt
x/10 + nút + mua. Nút NHẬT KÝ (công/thủ, xem lại trận, PHỤC THÙ) và LUẬT.
Phục thù: dòng "bị đánh" có nút PHỤC THÙ (1 lần/dòng, tốn 1 lượt, đối thủ = người đã đánh mình, thắng ×1,25 RP).

## 10. Chống lỗ hổng (đã rà)
| Lỗ hổng | Chặn |
|---|---|
| Acc phụ thua cố ý nuôi acc chính | chỉ đánh đối thủ hệ thống bốc; trần thủ +40/ngày; ≤2 lần/đối thủ/ngày; **04/12: thắng cùng 1 người trong mùa lần 4–6 ×½ RP, từ lần 7 ×¼ (phục thù không tính)**; top 3 cần thắng ≥ `ranked.top_min_real` (5) người thật |
| Tài khoản mạnh cày Ảnh Phân Thân leo top (ít người) | **04/12:** lực Ảnh Phân Thân = max(thang RP, lực đội công thật sau khi bị cấm × k), k 0.6 ở 0 RP → 0.95 từ 1200 RP (`ranked.ph_me_*`); thắng Ảnh Phân Thân ×0.75 RP (`ranked.ph_win_mul`) |
| Đội thủ cũ (chủ không mở màn) | **04/12:** làm mới đội thủ/tên/avatar trên bảng lúc Login (`ranked.onLogin`, trước mọi await) |
| Engine trận hỏng/quá tải | **04/12:** KHÔNG xử theo so lực nữa — hoàn lượt + log `[ranked] engine…` (chỉ BATTLE_SERVER=0 ở máy dev mới so lực) |
| Restart giữa ngày đổi Tâm Điểm | **04/12:** Tâm Điểm hôm nay lưu trong meta, restart giữ nguyên |
| Spam đổi đối thủ tìm đội yếu | 5 lần free rồi tốn KC; RP thắng tự giảm khi địch yếu (Elo) |
| Bị farm khi offline | trần thủ −60/ngày + sàn bậc |
| Đánh trùng lúc server mô phỏng | trừ lượt + khoá trận ngay khi bắt đầu; lệnh đọc sau chờ barrier (J461) |
| Restart giữa mùa | **04/12: mỗi người một dòng `ranked_entries` (migration 023)**, chỉ ghi dòng đã đổi (gộp 1,5 s; mỗi trận ~2 dòng ≈ 8 KB thay vì cả bảng 7,7 MB/2.000 người); meta {season, payout, focus} ở server_state(0,'ranked'); ghi lỗi ⇒ đánh dấu ghi lại; nạp lỗi ⇒ KHÔNG dùng bảng rỗng (từ chối lệnh, thử nạp lại). Tải: `node tools/tests/t462_ranked_load.js [--n 20000]` |
| Chốt mùa 2 lần / thiếu thư | thư unique theo kind `ranked_s<N>_*`; cờ settled ghi trước khi gửi |
| Client cũ | lệnh mới, client cũ không có lối vào ⇒ không vỡ |
| Bot S3 | là người chơi bình thường trong bảng (luật bot: hiện + nhận quà) |
| Gửi đội có ninja không sở hữu | server lọc theo S.heroes |

## 11. Lệnh client ↔ server
RankedInfo · RankedOpponents [refresh] · RankedFight [fid, season, slot] · RankedLineup [side, "ids"] ·
RankedBuy · RankedClaim [tier] · RankedBoard [scope] · RankedHistory · RankedRevenge [noteId] · RankedDraft · RankedPeek [pid] (đội thủ 5 ninja + lực của 1 người trên BXH, chạm dòng BXH).
RankedFight/RankedRevenge thêm tham số cuối = lá Bí Thuật (0 = lá đã lưu) · RankedCard ["atk"|"def", 1..3] · RankedMeta.
Tunables: ranked.enabled, ranked.season_start, ranked.season_days, ranked.min_lv, ranked.npc_p0, ranked.npc_p1,
ranked.buy_base, ranked.ph_me_lo/hi/rp, ranked.ph_win_mul, ranked.top_min_real, ranked.tac_on, el_step, el_cap,
res3/4/5, card_def/atk/all, card_win, meta_min, title_streak/bounty/wall/upset. Dữ liệu bậc/quà: server/data/ranked.json.

## 12. Giai đoạn 2 (chưa làm)
Luật mùa (buff hệ), cửa hàng Huy chương, Thẻ Mùa, Top Bang, khung avatar Truyền Thuyết (cần art), bot S3 đánh Rank.
