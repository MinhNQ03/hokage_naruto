# Đấu Hạng v4 — "tính năng tâm huyết nhất" (thiết kế 06/12)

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

## 5. Giải Đấu Hạng + Dự Đoán (Đợt D — tính năng sự kiện cuối tuần)
- Thứ 7: lấy **Top 16 liên server** (theo RP, đủ trận người thật) ⇒ bảng loại trực tiếp 1/8 → Chung kết, mỗi trận Bo3 engine
  tự đánh bằng đội thủ + Ấn Phong Thủ của họ, giờ cố định (20:00 1/8, 20:30 tứ kết, 21:00 bán kết, 21:30 chung kết).
- Mọi người xem bảng, xem lại trận (biên bản có sẵn), **Dự đoán** người thắng TRƯỚC giờ đánh.
- **Tiền dự đoán = Phiếu Dự Đoán (free: 3/ngày giải, +1 mỗi 5 trận đấu hạng), KHÔNG dùng KC**: tránh cờ bạc tiền thật
  (KC nạp tiền ⇒ cược KC = rủi ro pháp lý + lạm phát/khiếu nại). Đoán đúng ⇒ Huy Chương Mùa (đổi quà ở shop mùa) theo
  tỉ lệ cố định theo vòng (1/8 ×1, tứ kết ×2, bán kết ×3, chung kết ×5) — không theo cửa, không ai "làm cái".
- Người trong top 16 không được đoán trận của chính mình. Chống thông đồng: kết quả do engine + seed cố định trước giờ,
  không ai can thiệp; đội thủ khoá lúc chốt danh sách (thứ 7 19:00).
- UI làm lại (ảnh tham khảo xấu): bảng nhánh dạng cây gỗ/ấn chú; thẻ trận = 2 chân dung + lực + tỉ lệ người đoán (thanh 2 màu);
  nút đoán to 2 màu đỏ/xanh đúng phe; số phiếu + quà nhận được hiện ngay dưới nút.

## 6. Lỗ hổng đã soát (mỗi đợt test lại)
- Lá thủ không lộ (foeCard/rowOf không chứa e.card) · Ấn Phong Thủ công khai có chủ đích.
- Trần 35% cho MỌI nguồn (kể cả thể thức ngày) ⇒ đội yếu xa không thể thắng chỉ nhờ chiến thuật.
- Fearless: người ít ninja không bị khoá cứng (dùng lại con yếu nhất) ⇒ không thua vì thiếu đội.
- Dự đoán: phiếu free, quà cố định, không KC ⇒ không cờ bạc, không lạm phát KC; giới hạn phiếu/ngày.
- Loạt Bo: mỗi ván vẫn qua RankedFight (đã có chống clone, barrier, hoàn lượt khi engine lỗi).

## 7. Thứ tự làm + kiểm
A (hình khắc hệ + lực thực chiến) → B (Ấn Phong Thủ + thể thức ngày) → C (Bo3/Bo5 fearless) → D (Giải + Dự đoán).
Mỗi đợt: unit + t462 + sim + chụp web + Waydroid, commit; xong cả 4 mới xin "phát".
