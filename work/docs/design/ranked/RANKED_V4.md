# Đấu Hạng v4 — "tính năng tâm huyết nhất" (thiết kế 06/12)

> Kiến trúc + sơ đồ + bảng quà + cách mở rộng: **`ARCHITECTURE.md`**. Prompt art khung: `GEMINI_FRAMES.md`.

Người dùng 06/12: phải chuẩn chỉnh; có HÌNH cho biết hệ nào khắc hệ nào; sức mạnh chuẩn; duyên hấp dẫn để đấu trí
nhiều hơn; cấm – chọn đa dạng; Bo3 → Bo5; tham khảo Shinobi (KHÔNG chép); có thể thêm giải đấu + đặt cược
(ảnh tham khảo UI xấu). Build đội hình là CHÍNH, thẻ Bí Thuật là phụ.

## 0. Đã có (đến f094bee0)
Hệ Lôi (chỉ rank, vòng truyện Hỏa>Phong>Lôi>Thổ>Thủy, Thể ngoài vòng) · 47 duyên gốc (đứng chung đội, đúng loại chỉ số)
+ 3 duyên truyện · Kình địch · Ngựa Ô tuần · Tâm Điểm ninja ít dùng · thẻ thủ ẩn theo ngày · trần tổng 35% · META 5 tab.
Sim engine thật (tools/sim/j462_tac.js, n=200): xếp đội theo chiến thuật thắng 61–64% vs chọn bừa 50–53% (+8,5…14,5 điểm).

## 1. Học từ tham khảo (chỉ học, không chép)
| Nguồn | Họ làm | Mình lấy gì / làm khác |
|---|---|---|
| Shinobi CrossPK (`crossPK/CrossPKSetView.js`, game mình cũng có module gốc) | Đặt Đội 1 + 2 danh sách "Cấm" ≤5; 1 ninja chỉ ở 1 đội; chỉ cấm ninja đã thức tỉnh | (a) **Không dùng lại ninja trong loạt Bo** (fearless) ⇒ chiều sâu kho; (b) bên THỦ cũng có quyền cấm sẵn; (c) cấm có giá trị: chỉ ninja đáng cấm |
| Hồi Ức Ninja 1.1.0.184 | Duyên = bảng friendship sưu tầm (cộng phẳng), không có hệ Lôi | Dùng lại TÊN + NHÓM duyên gốc nhưng đổi thành duyên ĐỨNG CHUNG ĐỘI trong rank (đã làm) |
| Ảnh "Giải Liên Server" (game khác) | Bảng đấu 1/8, cược KC, tỉ lệ x1.8, chọn 1 trong 2 | Ý tưởng hay, UI xấu (chữ dày, nút trùng màu). Làm lại: thẻ trận, vòng loại đẹp, dự đoán bằng PHIẾU — xem §5 |
| op.gg / LoL | số là nhân vật chính, mỗi khối 1 câu hỏi | Đã áp vào META 5 tab |

## 2. Hình khắc hệ + "lực thực chiến" (làm ngay — Đợt A)
- **Vòng Ngũ Hành**: 5 ấn hệ xếp ngũ giác, mũi tên A→B = A khắc B; Thể đứng giữa/ngoài vòng "trung lập". Vẽ bằng DrawNode
  + icon hệ (không cần ảnh mới). Hiện ở: Cấm – Chọn (nút "?" cạnh bảng Ngũ Hành, chạm mở), Luật trang 2, META tab Đội hình.
- **Lực thực chiến**: ở Cấm – Chọn, cạnh "lực ta / lực địch" hiện số SAU chiến thuật (hệ + cộng hưởng + duyên + kình địch +
  Ngựa Ô, trần 35%) — vd `959 → 1.142 (+19%)`. Cùng công thức server (`tactics`), ước theo lực từng ninja × hệ số trung bình
  5 chỉ số. Thẻ Bí Thuật KHÔNG tính (úp bài). Người chơi THẤY build đổi kết quả ⇒ đấu trí thật.

## 3. Cấm – Chọn đa dạng (Đợt B)
1. **Ấn Phong Thủ (bên thủ cấm sẵn 1)**: ở Đội thủ, chọn 1 ninja "không muốn gặp" — bên công không được dùng ninja đó
   (nếu họ còn ≥5 ninja khác). Bù cho bên thủ offline (đang chỉ bị động). Hiện công khai ở Cấm – Chọn (đỏ, ấn niêm phong).
2. **Cấm có giá trị**: chỉ cấm được ninja trong kho địch đang ra trận/dự bị (đã vậy); cấm 2 con MẠNH NHẤT của bên công giữ nguyên.
3. **Thể thức ngày** (xoay vòng theo ngày, cả 3 server như nhau): "Ngày Lôi Đình" (Lôi +10%), "Ngày Duyên" (duyên ×1.5),
   "Ngày Kình Địch" (kình địch ×2), "Ngày Ngũ Hành" (khắc hệ ×1.5), "Ngày Thể Thuật" (Thể +10%), "Ngày Ngựa Ô" (♞ ×2).
   Một dòng trên màn chính + Cấm – Chọn. Meta đổi mỗi ngày mà không phá cân bằng (vẫn trần 35%).

## 4. Loạt trận Bo3 / Bo5 (Đợt C) — ĐÃ LÀM 06/12
- **Mọi trận là một LOẠT**: dưới Kage n=1 (Bo1 như cũ), Kage Bo3, Truyền Thuyết Bo5 (tunable `ranked.bo3_tier`/`bo5_tier`,
  99 = tắt). Số ván chốt theo bậc LÚC MỞ loạt. 1 lượt + 1 lần/đối thủ + phục thù chỉ tính ở ván 1.
- Mỗi ván = 1 `RankedFight`/`RankedRevenge` như cũ (barrier, engine server, biên bản). Đang loạt ⇒ chỉ đánh tiếp đúng đối thủ đó
  (`findFoe` khoá), ván đang chạy engine ⇒ `busy` chặn ván song song (quá 180 s coi như kẹt do restart).
- **Fearless nhẹ**: ninja của BÊN THẮNG ván trước nghỉ ván sau (cả hai phía: `lm` mình / `lf` thủ). Thiếu người (<5) ⇒ con nghỉ
  YẾU NHẤT trở lại (`myLock`/`foeTeam`; client sắp giống hệt server: lực làm tròn, sort ổn định). Cấm vẫn 2 mỗi ván (khác bản
  nháp "cấm 1": giữ chiều sâu cấm – chọn, kho 7 vẫn đủ).
- **RP theo loạt** (`settle`): thắng loạt = thắng `need` ván; thắng trắng ×(1+`ranked.ser_sweep` 0,2). Chuỗi/truy nã/vàng/thủ chỉ
  chốt 1 lần. Bên công: mỗi ván 1 dòng lịch sử + biên bản (`ser=[n,ván,thắng,thua]`), RP ở dòng chốt. Bên thủ: 1 dòng tỉ số.
- **Chống treo loạt**: bỏ loạt (`RankedSerQuit`) hoặc treo quá `ranked.ser_ttl` (3600 s) ⇒ ván còn lại xử THUA (dòng `ff=1`).
  Thay bản nháp "engine tự đánh nốt": treo chỉ có hại cho người treo, không ai lợi; rớt mạng thì vào lại trong 60 phút đánh tiếp.
- Ca biên: engine lỗi ván ≥2 ⇒ ván không tính, không trừ/hoàn lượt; engine lỗi ván 1 ⇒ hoàn lượt + huỷ loạt. Sang mùa giữa loạt ⇒
  huỷ loạt + trả 1 lượt. Bên thủ rời Đấu Hạng giữa loạt ⇒ xử bên công thắng (`ff=2`), không để treo rồi thua oan.
- Client: nút chính thành "ĐÁNH TIẾP w–l" + "BỎ LOẠT" (hỏi lại); Cấm – Chọn tiêu đề "LOẠT BO3 · VÁN 2 · 1–0", ninja nghỉ bị ẩn khỏi
  kho mình, ninja thủ nghỉ ghi "NGHỈ"/"trở lại (thiếu người)"; popup ván giữa loạt (tỉ số + ●○ + ai phải nghỉ + "VÁN n ›");
  Nhật ký "Bo3 · ván 2 · 1–1 / chờ hết loạt"; Luật trang 1 có dòng LOẠT.
- Test: unit `serN`/`foeTeam` (43/43); t462 §17 + 15f (70/70): phục thù Bo3 2–0, chặn đối thủ khác, khoá 5 ninja thắng, gửi lại bị
  từ chối, engine lỗi giữa loạt, thua ⇒ thủ nghỉ, bỏ loạt 1–2, treo quá hạn, sang mùa trả lượt.

## 5. Giải Đấu Hạng + Dự Đoán (Đợt D) — ĐÃ LÀM 05–06/12 (`server/ranked_cup.js`, dữ liệu `ranked.json` → `cup`)
- Thứ 7 19:00 chốt **Top 16 liên server** theo RP (đủ `season_min_fights` + thắng người thật ≥ `ranked.top_min_real`, như top
  mùa). Chụp đội thủ kho 7 + Ấn Phong Thủ + lá thủ lúc chốt ⇒ không sửa đội giữa giải. <`cup.min_players` (4) ⇒ huỷ tuần đó.
- Cặp hạt giống chuẩn 1–16, 8–9, 5–12, 4–13, 3–14, 6–11, 7–10, 2–15. Suất trống dồn lên mọi vòng ngay (`cascade`) ⇒ trận thật lộ sớm.
- 20:00 / 20:30 / 21:00 / 21:30: mỗi trận Bo3 engine tự đánh — fearless như loạt thường, Ấn Phong Thủ hai bên, ĐỔI bên công mỗi
  ván (ván 1/3 hạt giống cao công), chiến thuật + luật ngày. Seed = băm(muối bí mật lúc chốt, tuần, trận, ván) ⇒ không ai biết trước.
  Engine hỏng 2 lần ⇒ xử theo lực sau chiến thuật (giải giờ cố định không được treo). Lưu sau từng trận (sập giữa vòng không đánh lại).
  Biên bản từng ván: bảng `ranked_cup_rec` (ai cũng xem lại được), xoá sau 21 ngày.
- **Dự đoán = Phiếu**, KHÔNG KC: 3 free/tuần + 1 mỗi 5 loạt Đấu Hạng ĐÁNH XONG trong tuần (bỏ/treo loạt không tính), trần 8.
  1 phiếu/trận, không đổi; khoá trước giờ vòng 60 s; người trong trận không đoán trận mình; trận đi thẳng không nhận đoán.
  Đúng ⇒ quà CỐ ĐỊNH theo vòng (vàng; bán kết/chung kết thêm 20/40 KC) — không theo cửa, không ai làm cái ⇒ không cờ bạc.
- Quà thứ hạng (KC + vàng): vô địch 1.500 · á quân 1.000 · top 4 600 · top 8 350 · top 16 200 KC. ~6,7k KC/tuần toàn cụm
  (so quà top mùa 22k/2 tuần). Thư gộp 1/người/loại/tuần, kind duy nhất ⇒ gửi lại vô hại. Tắt: `ranked.cup_on` = 0.
- Client: nút "GIẢI THỨ 7" (thứ 7 nhấp nháy) giữa màn chính; bảng nhánh 2 nửa + chung kết giữa (thẻ trận: tên, tỉ số, ✓ phe đã
  đoán, thanh tỉ lệ đoán đỏ/xanh); popup trận: 2 thẻ người chơi + 7 ninja đội thủ có hệ + Ấn Phong Thủ, thanh 2 màu, 2 nút đoán,
  quà + giờ khoá; đã đánh: từng ván + XEM LẠI. Trước giờ chốt: Top 16 DỰ KIẾN + bảng quà.
- Test: unit (hạt giống, dồn suất trống, quà thứ hạng, đúng/trật/đi thẳng, phiếu theo tuần, khoá tuần T7/CN) 49/49;
  t462 §18 (dự kiến, chốt, đoán: tự đoán bị chặn/1 phiếu/không đoán lại/đi thẳng, đánh Bo3 đổi bên + biên bản, fearless, thư 1 lần) 76/76.
  Lệnh `RankedCupDev` chỉ chạy khi MOCK_TEST=1 (prod tự từ chối).

## 6. Lỗ hổng đã soát (mỗi đợt test lại)
- Lá thủ không lộ (foeCard/rowOf không chứa e.card) · Ấn Phong Thủ công khai có chủ đích.
- Trần 35% cho MỌI nguồn (kể cả thể thức ngày) ⇒ đội yếu xa không thể thắng chỉ nhờ chiến thuật.
- Fearless: người ít ninja không bị khoá cứng (dùng lại con yếu nhất) ⇒ không thua vì thiếu đội.
- Dự đoán: phiếu free, quà cố định, không KC ⇒ không cờ bạc, không lạm phát KC; giới hạn phiếu/ngày.
- Loạt Bo: mỗi ván vẫn qua RankedFight (đã có chống clone, barrier, hoàn lượt khi engine lỗi).

## 7. Thứ tự làm + kiểm
A (hình khắc hệ + lực thực chiến) → B (Ấn Phong Thủ + thể thức ngày) → C (Bo3/Bo5 fearless) → D (Giải + Dự đoán).
Mỗi đợt: unit + t462 + sim + chụp web + Waydroid, commit; xong cả 4 mới xin "phát".

### Vá chặt RP (05/12, sau review "không lỗ hổng điểm/quà")
- **Treo loạt né thua đã chặn hết đường:** gương loạt `e.ser` trên thẻ BXH; `serSweep` trong nhịp phút xử thua loạt treo > `ranked.ser_ttl` kể cả người OFFLINE (dòng lịch sử + gỡ `b.ser` qua pending_edits `rankdef` có `ser_id`). Chốt mùa: `rollover` gọi `serSweep(all)` TRƯỚC khi chụp BXH phát quà; KHÔNG còn hoàn lượt khi sang mùa.
- `ranked.ser_end_lock` (7200 s): cuối mùa chỉ Bo1 ⇒ không ai bị kẹt loạt dở lúc chốt.
- Giải T7 xếp hạt giống bằng `safeRp` (đang dở loạt ⇒ tính như đã thua loạt đó).
- Bỏ loạt / bị quét: không vàng an ủi (đánh xong mới có).
- Trần chỉ số 2 tỷ (`capStat`) cho mọi phép nhân (Ảnh Phân Thân NPC ×60, chiến thuật, Tâm Điểm) — bài học J480 máu > 2^31.
- Test: t462 17n/17o (treo + thoát game ⇒ quét đúng 1 lần), 15a/15f (chốt mùa giữa loạt); unit end-lock + hạt giống safeRp.

### Bảng rà lỗ hổng RP / lượt / quà (05/12) — mỗi đường: kẻ gian làm gì ⇒ chặn bằng gì ⇒ test
| Đường | Lách thử | Chặn | Test |
|---|---|---|---|
| Kết quả trận | client tự báo thắng | engine máy chủ tự đánh, đội lấy từ state máy chủ; `WIN/LOSE/FAIL` chỉ MOCK_TEST | t462 §3 |
| Đang thua dở loạt | thoát game / chờ hết mùa | `serSweep` nhịp phút (offline) + chốt mùa xử thua trước khi chụp BXH; không hoàn lượt | 17l, 17n, 17o, 15f |
| Cuối mùa | mở loạt sát giờ chốt | `ranked.ser_end_lock` 2 h chỉ Bo1 | unit |
| Chốt Giải 19:00 | treo loạt giữ hạt giống | `safeRp` (dở loạt = tính như thua) | unit |
| Bấm đúp / 2 tab | lệnh 2 mở loạt mới, trừ thêm lượt | mã ván `loạt:ván` (fuzz bắt được) + barrier + `busy` 180 s | fuzz |
| Engine lỗi | ép lỗi để né thua | ván 1: hoàn lượt + huỷ loạt; ván ≥2: không tính, giữ tỉ số | 17h, fuzz |
| Chọn ninja đang nghỉ | gửi tay danh sách | máy chủ từ chối, không đổi RP/lượt | 17g, fuzz |
| Bên thủ | farm RP thủ / bị trừ vô hạn | trần ngày 40 / 60, sàn bậc | audit fuzz |
| Cùng một người | nuôi nick phụ | 2 lần/ngày + ½ / ¼ RP từ lần 4 / 7 trong mùa | unit |
| Deploy giữa chừng | mất RP vừa chốt | shutdown chờ `ranked.stop()` + `PEND.idle()` | 15g |
| Quà mùa / bậc / Giải | nhận 2 lần | thư unique theo kind; bậc mang sang coi như đã nhận | 15b, 15c, 18f |
| Chỉ số | tràn int32 như J480 | `capStat` 2 tỷ | unit |
| Bất biến toàn cục | lỗi chưa nghĩ ra | `t462_fuzz.js`: 8 người × 60 vòng bừa, sổ RP = nhật ký, audit máy chủ mỗi vòng | fuzz |

### Nhật ký truy vết (05/12) — người chơi báo lỗi ⇒ tra được từng bước
- `server/ranked_log.js`: mỗi sự kiện = 1 dòng journal `[rank] {json}` + 1 dòng bảng `ranked_log` (gộp lô 3 s, giữ 45 ngày, ghi nốt khi dừng máy chủ).
- Sự kiện: `start` (đối thủ, cấm, bị cấm, ninja nghỉ, đội 2 bên, lực, lá, seed ⇒ tái hiện được trận) · `game` · `settle` (DUY NHẤT nơi đổi RP: rp trước/sau, truy nã, hệ số, bên thủ + trần ngày) · `refund` (lý do) · `drop` · `rej` (lý do từ chối) · `quit` / `ttl` / `sweep` / `foegone` · `buy` · `claim` · `season` · `smail` · `cup-seed` / `cup-match` / `cup-vote` / `cup-mail`.
- Tra (chỉ đọc): `bash work/tools/dsh/ranked_trace.sh --pid N [--since -3d | --db --days 30] [--ev settle] [--raw]`.
- Test 19b: cộng RP từ nhật ký (công + thủ) = RP thật từng người ⇒ nhật ký đủ để giải thích mọi điểm.

## KIỂM THỬ KHI SỬA / MỞ RỘNG / BẢO TRÌ (05/12)
Một lệnh cho mỗi lớp — chạy theo thứ tự, đủ xanh mới phát:
| Lớp | Lệnh | Thời gian | Bắt được |
|---|---|---|---|
| Logic + luồng server | `bash tools/tests/t462_all.sh` (`--full` trước khi phát, `--only unit,flow` khi sửa nhỏ) | 6–8 / ~15 phút | RP, loạt, lượt, hoàn lượt, quét loạt treo, Giải, khởi động lại, log dựng lại RP, fuzz bất biến, tải 2000, tốc độ 1000–3000 |
| Giao diện web (bấm thật) | `bash tools/click/env.sh up 7` rồi `node tools/click/scenarios/j462_ranked_web.js --slot 7` (`--skip-series` nếu chỉ sửa Giải) | 8–12 phút | ghép trận, cấm, bấm đúp, loạt Bo3 nghỉ/đánh tiếp, RP popup = server, nhật ký, xem lại nén, Giải (✕ về sơ đồ, đoán, xem lại), lỗi JS |
| Máy thật | `bash tools/native/wd_check.sh --hotfix` + chạm màn Đấu Hạng / Giải (toạ độ 1854×1048: GIẢI THỨ 7 ≈ 1155,326) | ~5 phút | JSB: không `atob`, nút đã giải phóng (`Ranked.kill`), FPS |
| Prod sau phát | `NINJA_VPS=… bash tools/dsh/ranked_trace.sh --since -1h` | — | mỗi ván/chốt RP/hoàn/Giải; `--pid N --db --days 7` khi người chơi báo |

Quy tắc khi mở rộng:
- Đổi cách tính RP/loạt/lượt ⇒ thêm 1 bất biến vào `t462_fuzz.js` (`invariants()`), không chỉ test ví dụ.
- Thêm sự kiện đổi RP/quà ⇒ gọi `LOG.log(ev, pid, {...})` + thêm dòng hiển thị vào `ranked_trace.sh` (switch theo `ev`).
- Thêm nút/màn ⇒ thêm bước vào `j462_ranked_web.js` (nhãn chữ dùng `clickText`, nút không chữ dùng bảng `XY`).
- Popup con mở từ popup khác ⇒ `this.popup(w, h, title, back)` để ✕ quay lại màn cha.
- Tunable mới ⇒ khai báo ở `server/tunables.js` (min/max/desc); đổi trên prod bằng console, không sửa code.
