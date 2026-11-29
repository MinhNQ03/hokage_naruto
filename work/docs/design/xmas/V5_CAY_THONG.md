# V5 — "Cây Thông Ước Nguyện" (J425, thiết kế CHỐT 28/11/2026)

Nguồn tham khảo: Shinobi Saga hotfix 1.0.3.290 (`~/Downloads/waydroid_games/shinobi_hot_1290/raw/src/Update74.js` dòng 5789–6280,
ảnh `com.shinobisaga.game/data/files/res_vn/res/lobby_noel/`). Ninja War (com.nr.new) và Naruto Đại Chiến (nrlocal): bản cập nhật
nằm trong vùng riêng của app ⇒ cần `sudo bash ~/Downloads/waydroid_games/pull.sh` mới đọc được (đã thêm com.nr.new vào script).

## 1. Shinobi Saga làm gì (đọc từ code)
| Phần | Cơ chế của họ |
|---|---|
| Lối vào | Nút "Cây Noel" trong hàng icon sảnh (bông tuyết mở/thu menu sự kiện) |
| Lượt tưới | Server đếm `remaining`; "Làm hoạt động để kiếm lượt tưới", trần **1.000 lượt kiếm/ngày** |
| Cấp cây | 1–1.000; giá cấp = `4 + floor((L-1)/100)` EXP ⇒ ~8.500 EXP tới cấp 1.000; 1 lượt tưới = 1 EXP |
| Quà mỗi lượt | Random theo trọng số trong các món ĐÃ MỞ theo cấp cây: Vàng 3600, Thể lực 2800, Sách EXP 2000, **Kim cương 800**, Kẹo 400 (cấp 101), Bí 250 (201), Huân chương 145, Chìa bạc 100, Mảnh Rasengan 75, Hồn Kinshiki 50, Chìa sắt 40, Chìa vàng 10 (cấp 1.000) |
| Mốc cố định | Ngọc Né/Hút máu/Chí mạng cấp 3→6 tại cấp 151/372/601/855; khung "Đường Ray Noel" (id 815) |
| Hình | 1 ảnh cây tĩnh 1230×1278; quà đã mở treo lên cây ở toạ độ cố định; tưới = 14 giọt nước DrawNode bay + cây lắc + quà rơi |
| Tưới nhiều | Nút x1 / x10 / x100 (bấm bình tưới); kết quả gộp "Quà nhận · N lượt" |
| Cộng đồng | 2 thanh: "Server này" và "Toàn server" (current/target, %), đầy ⇒ nút "Nhận quà" = Chìa vàng |
| Lệnh | `LocalChristmasTreeInfo` / `LocalChristmasTreeWater [count]` / `LocalChristmasCommunityClaim [scope]` |

### Nguồn khác đã soi (28/11)
| Game | Có gì liên quan | Lấy gì |
|---|---|---|
| Hồi Ức (hoiuc_hot `NRXmas`, Netty.js:376) | Không có cây sự kiện; làng mùa đông: công trình thay ảnh tuyết, tuyết dày dần trên mái rồi một mảng trượt rơi | Ý tưởng: cây ở Hub đổi theo giai đoạn + tuyết trên cành rơi khi tưới |
| fpx 1.0.3.78 / Học Viện Ninja / gốc | "Tưới cây phát tài" = TreeView gốc, trả KC mỗi lần (mình đã có module `tree`) | Không lấy (trả KC = pay-to-win thuần) |
| Ninja War (com.nr.new, gói script 32 file → `~/Downloads/waydroid_games/nrnew_scripts`) | Không có cây; chỉ làng tuyết: tuyết rơi + nổ tuyết khi chạm (≤5), shader `qa_winter` phủ tuyết địa hình (chỉ bật ở bản QA localhost) | Không lấy thêm (mình đã có tuyết J399/J402) |
| nrlocal — Naruto Đại Chiến (UI THẬT, ảnh người dùng gửi 28/11) | "Cây Thông Noel": tiền tệ **Giỏ trang trí** (mỗi lần = 1 giỏ), nút **Trang trí ×1/×10**, tick **Bỏ qua hoạt ảnh**; bể random treo lên cây gồm **mảnh skin "Noel 2026"** (Naruto/Sasuke/Itachi Susanoo/Toneri), Vàng 100K→15M, **KC 50/500/5000/10K**, Thể lực, Thẻ Càn Quét, Chìa ×120; thanh **Tiến độ 4 mốc 10/30/50/100** (hộp quà); Lịch sử trang trí. KHÔNG có: cây lớn theo cấp, bảo hiểm, cộng đồng/liên server, chống ăn theo. | LẤY: (a) **mảnh skin Noel theo mùa làm quà đinh** (hook mạnh nhất của họ); (b) nút **Bỏ qua hoạt ảnh** cho ×10/xMax; (c) thanh mốc gọn dễ đọc. TRÁNH: **KC trong bể random** (lạm phát, mình đã bỏ). |
Nguyên tắc: KHÔNG chép màu/bố cục của một bản nào — cây và bộ ảnh vẽ mới theo STYLE băng-xanh/viền-vàng riêng của mình (GEMINI_PROMPTS V5).

## 2. Lỗ hổng / điểm yếu của họ (mình tránh)
1. **KC nằm trong bể random mỗi lượt** (~9% trọng số) + trần 1.000 lượt/ngày ⇒ ~90 lần trúng KC/ngày: lạm phát KC, phá gói nạp.
2. Trần 1.000/ngày ⇒ người cày max cây trong ~9 ngày rồi hết việc; người chơi thường tụt xa ⇒ không có lý do quay lại.
3. Quà cộng đồng ai cũng nhận dù **không góp lượt nào** (ăn theo).
4. Bảng quà + toạ độ **cứng trong client** ⇒ đổi số phải phát gói nóng; client cũ hiển thị lệch server.
5. Tưới không có mã yêu cầu: hết 8 s là "Mất kết nối, mở lại để đồng bộ" ⇒ mạng chập chờn dễ tưới 2 lần hoặc kẹt.
6. Cây không lớn lên: cấp 1 và 1.000 trông y hệt ⇒ không có cảm giác tiến bộ.
7. Không có đường nạp rõ ràng (luật dự án: mỗi quà lớn phải có đường cày + đường nạp nhanh hơn).

## 3. Bản mình — CHỐT
Tên: **Cây Thông Ước Nguyện**. Thời gian: T7 12/12 → CN 03/01 (cùng Đợt 1 trong PLAN.md), quà cộng đồng nhận tới 05/01 05:00.
Lối vào: tab mới trong Hub Giáng Sinh (XmasHub.js), KHÔNG chen thêm icon ra sảnh.

### 3.1 Nước Tuyết (lượt tưới) — bộ đếm server, KHÔNG phải vật phẩm (không giao dịch được, không tồn sau mùa)
| Nguồn | Nước | Trần/ngày |
|---|---|---|
| Đăng nhập | 10 | 10 |
| Mỗi nhiệm vụ Mùa Đông hoàn thành (4.2 PLAN) | 5 | 40 |
| Tiêu Thể lực (1 Nước / 6 SP) | — | 30 |
| Đánh Huyết Nguyệt / Boss Guild / Tháp mở rộng (mỗi trận có thưởng) | 2 | 20 |
| Tưới giúp bạn/guild (cả 2 bên +1) | 1 | 5 |
| **Đường nạp**: mỗi 1$ nạp | 10 | 60 (≈ +60%, không mua đứt mốc cuối) |
F2P chăm ≈ 105/ngày, nạp ≈ 165/ngày. Mọi số nằm trong tunables `xmas_tree.*` (admin chỉnh không cần phát gói).

### 3.2 Cấp cây cá nhân 1–60 (23 ngày)
- 1 lượt tưới = 10 Nước = 10 EXP cây. Giá cấp `L` = `10 + L` EXP ⇒ tổng tới cấp 60 = 2.360 EXP:
  F2P chăm (105/ngày) max ngày ~22/23 (bỏ 2–3 ngày là hụt mốc cuối), nạp đủ trần (165/ngày) max ngày ~15.
  (Kiểm lại bằng log prod số nhiệm vụ/ngày thật trước khi phát — luật `ninja-balance-read-prod-economy`.)
- **Cây lớn lên 4 giai đoạn hình** (cấp 1 / 15 / 30 / 45): cây non → cây có đèn → cây đầy quà → cây đại thụ sao vàng phát sáng.
- Mốc cố định (nhận 1 lần, hiện treo trên cây trước khi đạt để người chơi thấy mục tiêu):
  5 Chìa sắt×3 · 10 Mật Quyển Ngày Lễ×1 · 15 Hồn Haku×10 · 20 Chìa bạc×3 · 25 Ngọc cấp 3 (chọn 1 trong 3 loại) · 30 Khung "Đèn Thông" ·
  35 Chìa vàng×3 · 40 Ngọc cấp 4 (chọn 1) · 45 Mật Quyển×2 · 50 Tất×100 · 55 Chìa vàng×5 · **60 Danh hiệu + Khung động "Sao Ước Nguyện"**.
  Chọn loại ngọc = người chơi tự chọn (hay hơn họ phát cả 3 loại).

### 3.3 Quà mỗi lượt tưới (bể random theo giai đoạn cây, KHÔNG có KC)
Vàng, Thể lực, Sách EXP, Tất (1–3), Kẹo, Chìa sắt, Chìa bạc (giai đoạn 3+), Mảnh ngọc. **Bảo hiểm**: cứ 25 lượt không ra
"hiếm" (Chìa bạc trở lên) thì lượt thứ 25 chắc chắn ra hiếm. Bảng trọng số gửi từ server trong `XmasTreeInfo` (hiển thị == nhận).

### 3.4 Cây Làng (cộng đồng, theo server) — chống ăn theo
- Tổng lượt tưới cả server → 5 mốc (số chốt theo người chơi hoạt động thật, đọc DB trước khi phát).
- Nhận quà mốc chỉ khi **chính mình đã góp ≥ 20 lượt trong mùa** (mốc 1–2) / ≥ 60 lượt (mốc 3–5). Quà: Chìa vàng, Tất, khung tạm 7 ngày.
- **Đua Cây Liên server**: so % mốc của S1/S2/S3; server dẫn đầu khi kết thúc ⇒ thư thêm cho người đã góp ≥ 60 lượt (dùng hạ tầng cross sẵn có).
- BXH góp nước trong server (tuần) → thư quà top 10 qua lbReward có sẵn.

### 3.5 Kỹ thuật (để không lặp lỗi của họ)
- Server: `XmasTreeInfo` / `XmasTreeWater [count, reqId]` / `XmasTreeClaim [kind, id, choice]` / `XmasTreeHelp [playerId]`.
  `reqId` chống tưới đôi khi mất mạng (server nhớ reqId cuối, gửi lại = trả kết quả cũ). Tưới x1/x10/xMax tính MỘT lần ở server.
- Dữ liệu `misc.xmasTree = {xp, water, earnedDay:{d,n}, pity, claimed:{}, contrib}`; tổng server trong bảng state chung.
- Client: màn trong XmasHub; không có số cứng — bảng mốc/bể/toạ độ treo quà đều từ server. Client cũ không có tab ⇒ server vẫn an toàn.
- Hiệu ứng: hạt nước = ParticleSystem plist + pool (bài học J402), KHÔNG DrawNode từng giọt; cây lắc 0,9 s; quà rơi xuống túi.
- Popup kết quả: NumUnit.topZ() (bài học J383). Thẻ quà nhiều hơn chỗ ⇒ chia trang (luật ninja-ui-paging).

### 3.6 So với Shinobi + Naruto Đại Chiến — mình hơn ở đâu
Cây lớn theo cấp · chọn loại ngọc · bảo hiểm hiếm · **không KC random** · chống ăn theo · đua liên server · tưới giúp bạn (xã hội) ·
đường nạp có trần · số liệu chỉnh từ admin · chống tưới đôi.
LẤY THÊM từ Naruto Đại Chiến (ảnh thật 28/11): (1) **Mảnh skin "Noel 2026" làm quà đinh** — thêm vào mốc 60 (Danh hiệu + Khung + **1 mảnh skin Noel**) và làm phần thưởng BXH góp nước top; skin có đường cày (mốc cây + cộng đồng) và đường nạp (gói Nước) theo luật `ninja-event-reward-paths`. (2) **Nút "Bỏ qua hoạt ảnh"** cho tưới ×10/xMax (lưu localStorage per-viewer). (3) Thanh mốc cây cá nhân vẽ **gọn như progress bar** (đọc nhanh), không chen chữ.
Bố cục (sửa 28/11 theo người dùng "UI UX copy người ta luôn à?"): KHÔNG theo bố cục game khác (cây giữa + panel phải + thanh dưới). Bố cục RIÊNG:
mốc quà TREO TRÊN CÀNH cây (mốc = quả châu/hộp quà trên cây, đạt cấp thì sáng, bấm cây để nhận — cây CHÍNH là thanh tiến độ, không cần thanh %);
gốc cây = chậu Nước Tuyết + nút Tưới x1/x10/Hết; điều ước bay lên thành đèn lồng khi tưới; tab con nhỏ ở mép (Vé · Hái Sao · BXH · Mua Nước).
Art/màu/hoạ tiết tự làm (ảnh Gemini theo GEMINI_PROMPTS), không lấy ảnh, màu, hoạ tiết của game nào.

## 4. Việc làm (khi người dùng duyệt + có ảnh Gemini)
1. Server handler + tunables + test t425 (haiku). 2. Client tab XmasHub (sonnet). 3. Click kiểm + Waydroid. 4. Phát server rồi gói nóng (cờ năng lực cho client cũ).

## 5. NÂNG CẤP 28/11 — kích tiêu tài nguyên + kích nạp nhẹ + chủ đề (chốt, tự quyết theo `ninja-decide-dont-ask`)
Phân tích: Shinobi mạnh ở *tiến trình dài* (cây 1000 cấp) nhưng bể quà có KC = lạm phát; Naruto Đại Chiến mạnh ở *quà đinh skin Noel* + UX gọn (bỏ hoạt ảnh) nhưng *không có sink, không cộng đồng, cây tĩnh*. Cả hai đều **không biến cây thành chỗ TIÊU tài nguyên thừa** và **không có đường nạp nhẹ dạng vé cosmetic**. Đó là 2 khoảng trống mình chiếm.

### 5.1 Kích TIÊU tài nguyên (sink chống lạm phát — cho Nước, KHÔNG cho sức mạnh)
Nước Tuyết chỉ đổi ra *tiến trình cây + quà sự kiện*, không ra chỉ số ⇒ tiêu bao nhiêu cũng không phá cân bằng PvP. Thêm nguồn Nước bằng cách TIÊU đồ thừa (mọi hệ số tunable `xmas_tree.sink.*`, trần/ngày để kiểm tốc độ rút):
| Sink | Đổi | Trần/ngày | Vì sao |
|---|---|---|---|
| **Vàng → Nước** | ~50.000 vàng = 1 Nước | 25 | Vàng lạm phát nặng nhất cuối game ⇒ sink lớn nhất; số chốt theo log kho vàng prod |
| **Thể lực → Nước** (đã có) | 6 SP = 1 Nước | 30 | Người đã max cày vẫn có chỗ tiêu SP |
| **Mảnh/đồ thừa → Nước** | mảnh hồn/chìa lẻ, vé cũ… theo bảng | 15 | Dọn túi rác, cho cảm giác "không phí" |
| **Phân Bón Noel** (mua bằng vàng/mảnh, hoặc 1 cái/ngày free) | +X EXP cây tức thì / nhân đôi lượt tưới kế | — | Sink vàng + tăng nhịp; bán ở tab, công tắc admin |
Nguyên tắc: Nước KHÔNG mua đứt mốc cuối bằng vàng (trần ngày chặn), để F2P chăm vẫn kịp mà không "ngồi máy in vàng ra skin".

### 5.2 Kích NẠP nhẹ (cosmetic + tiện, KHÔNG bán sức mạnh — theo `ninja-event-reward-paths`)
1. **Gói Nước** (đã có): 1$ = 10 Nước, trần 60/ngày (+~60%), không mua đứt mốc cuối.
2. **VÉ CÂY THÔNG** (mới — battle-pass cosmetic, 1 bậc rẻ ~tùy `xmas_tree.pass.price`): mở nhánh thưởng song song MỐC CÂY CÁ NHÂN — mỗi mốc cây tặng thêm quà cosmetic (mảnh **skin Noel 2026**, khung động, danh hiệu, hiệu ứng vệt tuyết). Mua lúc nào cũng *truy lĩnh* các mốc đã qua. Skin đỉnh F2P vẫn chạm tới (mốc 60 + cộng đồng) nhưng Vé = tới nhanh + bản màu hiếm hơn. KHÔNG có chỉ số.
3. **Gói đầu nhỏ** (1 lần, ~1$): cục Nước + 1 khung/emote Noel ⇒ hạ rào lần nạp đầu.
4. **Daily nhẹ**: đăng nhập +10 Nước (đã có) kéo quay lại mỗi ngày.
Triết lý: trả tiền = *nhanh hơn + đẹp hơn + tiện hơn*, không bao giờ = *mạnh hơn*. Giữ PvP sạch, tránh phốt pay-to-win.

### 5.3 Chủ đề cho "đủ hay" (thiếu là mất chất)
- **Chuyện xuyên suốt**: "Cây Thông Ước Nguyện" — mỗi lần tưới = gửi 1 điều ước; cây lớn = ước dần thành; mốc 60 = "Điều Ước Lớn" (skin + danh hiệu). Mỗi mốc 1 câu flavor ngắn (tunable text) để có cảm xúc, không chỉ là thanh %.
- **Giác quan đồng bộ**: nền làng tuyết + cực quang; cây lớn 4 giai đoạn; tưới = tuyết trên cành rơi + đèn sáng dần + ngôi sao lấp lánh ở mốc (ParticleSystem pool J402, KHÔNG DrawNode).
- **Bộ sưu tập mùa**: MỌI quà cosmetic cùng chủ đề Đông 2026 (skin/khung/danh hiệu/vệt tuyết) ⇒ 1 SET để người chơi muốn hoàn thành (động lực giữ chân mạnh hơn quà rời).
- **Xã hội hoá điều ước**: "tưới giúp bạn" = gửi điều ước cho bạn (cả 2 +1); Cây Làng = điều ước cả làng; đua liên server = "làng nào ước mạnh nhất".

### 5.4 Vì sao bản mình hơn CẢ HAI (chốt)
Lấy *tiến trình dài + cộng đồng* của Shinobi, *quà skin Noel + UX gọn* của Naruto Đại Chiến, rồi THÊM cái cả hai thiếu: **sink tài nguyên thừa** (kích tiêu, chống lạm phát), **vé cosmetic** (kích nạp mà không pay-to-win), **chuyện + bộ sưu tập mùa** (đủ chất, giữ chân). Số liệu mọi bảng = tunable, **đối chiếu log prod trước khi chốt** (`ninja-balance-read-prod-economy`).

## 6. SOI LỖ HỔNG + BXH + CHIỀU SÂU (review 28/11 — chơi xuyên suốt, chặt chẽ)
### 6.1 Lỗ hổng LỚN đã phát hiện & lấp: "hết việc sau khi max cây"
Cây max cấp 60 ở ngày ~15–22 ⇒ 1–2 tuần cuối KHÔNG còn lý do tưới ⇒ mất "xuyên suốt". Lấp bằng **vòng lặp hậu-max** (không thêm sức mạnh):
- Sau cấp 60, mỗi lượt tưới cho **Điểm Ước Nguyện** (ĐƯN) thay vì EXP cây. ĐƯN: (a) cộng vào BXH + Cây Làng (vẫn góp cộng đồng); (b) đổi ở **"Hái Sao Ước"** — quầy đổi *có kiểm soát* (không random KC): mỗi N ĐƯN đổi chắc chắn 1 **mảnh cosmetic / vật phẩm sự kiện** theo bảng, có bảo hiểm, người chơi TỰ CHỌN đổi món nào (không gacha mù). ⇒ max rồi vẫn tưới mỗi ngày tới hết mùa, vẫn tiến tới skin/khung.
- Nhịp phụ giữ chân: **chuỗi đăng nhập** (login streak) thưởng Nước tăng dần, gãy thì về mốc thấp; **"Điều Ước Tuần"** (tunable) — mỗi tuần 1 ưu đãi xoay vòng (vd tuần này tưới ×2 ra Chìa, tuần sau ×2 Mảnh skin) để loop đỡ chán.

### 6.2 BXH Cây Thông (bạn hỏi — CÓ, 3 tầng, công bằng không pay-to-win)
Xếp theo **tổng Nước góp mùa** — mà Nước đã bị **trần mỗi nguồn/ngày** ⇒ BXH thưởng **chuyên cần cả mùa**, không phải ví to (whale không thể bơm vàng vượt trần để leo top). Quà BXH = **cosmetic + vật phẩm sự kiện, KHÔNG chỉ số**.
- **BXH cá nhân / server** (tuần + tổng mùa): top 1–3 Danh hiệu + Khung động riêng + nhiều mảnh skin; top 10 qua `lbReward` sẵn có; **mọi người tham gia có mốc quà theo bậc** (tránh "chỉ top có ăn").
- **BXH Guild** (tổng góp của cả guild = Cây Làng): guild top → khung guild tạm + quà cho thành viên góp ≥ ngưỡng (chống ăn theo).
- **Đua liên server**: so **theo bình quân đầu người** (tổng góp / số người hoạt động), KHÔNG so tổng thô ⇒ server nhỏ vẫn có cửa; mọi server nhận quà theo HẠNG (không chỉ #1). Dùng hạ tầng cross sẵn có.

### 6.3 Chiều sâu "nhiều thứ" nhưng mạch lạc (đều quanh CHỦ ĐỀ điều-ước, không lan man)
- **Trang trí cây CÁ NHÂN (bộ sưu tập + khoe)**: ngoài quà, thỉnh thoảng rơi **món trang trí** (đèn/quả châu/ngôi sao/bông tuyết) để TỰ treo lên cây mình ⇒ cá nhân hoá; bạn bè **thăm cây** thấy được (xã hội + flex nhẹ). Món trang trí = cosmetic thuần.
- **Thăm & tưới giúp bạn**: vào cây bạn/guild → tưới giúp (cả 2 +1 Nước, trần 5/ngày đã có) + thấy trang trí của họ ⇒ vòng xã hội.
- **Chuyện điều ước**: mỗi mốc 1 câu flavor (tunable text) ⇒ cảm xúc xuyên suốt, khớp 6.1 "Điều Ước Lớn" ở mốc 60.

### 6.4 Danh sách CHỐT lỗ hổng kỹ thuật/cân bằng (phải đúng khi code)
1. **BXH không pay-to-win**: xếp theo Nước-góp vốn đã bị trần/nguồn/ngày; sink Vàng→Nước cũng có trần 25/ngày ⇒ ví to không vượt được người chăm.
2. **reqId** chống tưới đôi (mất mạng) — nhớ reqId cuối, gửi lại = trả kết quả cũ; tưới x1/x10/xMax tính MỘT lần server.
3. **Chống ăn theo**: quà cộng đồng/guild/liên server đòi ngưỡng góp cá nhân (≥20 / ≥60).
4. **Truy lĩnh Vé/mốc**: cờ `claimed:{ms:{}, pass:{}, race:{}}` chặn nhận đôi; mua Vé trễ truy lĩnh đúng mốc đã qua.
5. **Phân Bón**: tối đa 1 buff "nhân đôi lượt kế" đang hiệu lực, tiêu đúng 1 lượt tưới kế; không chồng.
6. **Reset ngày** theo game-day 05:00 (reuse `gameDay`/resetHour của xmas.js); cap theo `earnedDay:{d,n}` không cộng dồn khi nghỉ.
7. **Cuối mùa**: quà cộng đồng/BXH chưa nhận ⇒ **tự gửi thư** tới hạn 05/01 05:00, không để mất.
8. **Hiển thị == nhận**: mọi bảng (mốc/bể/BXH/Hái Sao) gửi từ server trong `XmasTreeInfo`; client cũ không có tab ⇒ server vẫn an toàn.
9. **Nước KHÔNG mua đứt mốc cuối**: mọi đường nạp + sink đều có trần ngày; skin đỉnh F2P chăm vẫn kịp trong mùa.

### 6.5 API cập nhật (gộp mục 3.5)
`XmasTreeInfo` / `XmasTreeWater [count,reqId]` / `XmasTreeClaim [kind,id,choice]` / `XmasTreeHelp [playerId]` / **`XmasTreeExchange [shopId,count]`** (Hái Sao) / **`XmasTreeDecorate [itemId,slot]`** (treo trang trí) / **`XmasTreeRank [scope]`** (BXH cá nhân/guild/liên server, khuôn `{__async}` như `XmasRace`). Dữ liệu `misc.xmasTree = {xp, water, wishPts, earnedDay:{d,n}, pity, streak:{d,n}, claimed:{}, contrib, decor:[], pass:0}`.

## 7. CHỐT LẦN 2 (28/11 tối) — đọc kinh tế prod, sửa 6 lỗ hổng của bản trên
### 7.1 Số liệu prod (chỉ đọc, 28/11)
- Hoạt động: 19 người/ngày, 50 người/7 ngày; cấp ≥30 có 25 người. 138/173 tài khoản cấp <10 (acc phụ/bỏ).
- Kho VÀNG người hoạt động cấp ≥30: top 1–12 TỶ, nhóm giữa 0,1–1 tỷ, F2P mới 16–70 triệu.
- Kho KC: người nạp 1–6 TRIỆU KC (pid 157 ~1 tỷ = bất thường), F2P 6k–95k.
- Nạp 30 ngày: 3001 (27 đơn), 3008 (24), thẻ 3104/3105 (19/19). Tỉ giá ví 1.000đ = 4$.
⇒ Vàng/KC tồn RẤT lớn ở nhóm nạp: sink phải là THANG GIÁ tăng dần (giống choco_kc_ladder/choco_gold_ladder đã quen), không giá phẳng.

### 7.2 Lỗ hổng bản cũ ⇒ sửa
1. **"1$ = 10 Nước, trần 60" sai tỉ giá**: 60 Nước = 6$ = 1.500đ/ngày ⇒ rẻ như cho. BỎ. Đường nạp = **Vé Cây Thông 50.000đ ($200), 1 lần/mùa**:
   mở nhánh thưởng Vé (truy lĩnh mốc đã qua) + **+20 Nước/ngày** nhận mỗi ngày tới hết mùa (kiểu thẻ tuần). Không bán chỉ số.
2. **Không có sink KC** (người dùng yêu cầu xả KC): thêm **Nước bằng KC** thang giá theo lượt (1 lượt = 10 Nước):
   100,100,300,300,800,800,2000,2000,5000,5000 KC (tối đa 10 lượt/ngày = 16.400 KC). Nhóm nạp có triệu KC mới đi hết thang.
   **J432 (29/11, người dùng: quá rẻ)** ⇒ 200,300,600,1.000,2.000,4.000,8.000,12.000,16.000,20.000 = **64.100 KC/ngày** (≈ thang Chocolate 67.990; kho nạp 1–6 triệu KC ⇒ cả mùa ~2,3 triệu). Lượng Nước không đổi ⇒ tốc độ cây không đổi.
3. **Sink vàng phẳng 50k/Nước quá nhẹ** với kho tỷ: **thang vàng** 5,5,20,20,50,50,100,100,200,200 triệu/lượt (tối đa 750 triệu/ngày).
4. **BXH bị nạp/KC/vàng mua chen**: BXH + Cây Làng + ngưỡng chống ăn theo CHỈ tính **Nước hoạt động** (đăng nhập, nhiệm vụ, Thể lực,
   trận, tưới giúp — đều có trần). Nước mua (KC/vàng/Vé) chỉ đẩy cây CÁ NHÂN + Điểm Ước. ⇒ BXH = chuyên cần thật; nạp đã có BXH Nạp (J290).
5. **Max cây sớm ⇒ sink chết**: người mua thang max ngày ~6–8 rồi hết lý do tiêu. Bắt buộc có vòng hậu-max (6.1) TRONG CÙNG đợt phát:
   sau cấp 60 mỗi lượt = Điểm Ước ⇒ **Hái Sao Ước** đổi theo bảng, **mỗi món có trần TUẦN** (không bán Tất/skin không giới hạn — nếu không
   KC→Nước→Điểm Ước sẽ vượt mặt thang Chocolate/Tất của mùa Noel).
6. **Acc phụ cày "tưới giúp"** (138 acc cấp <10): sự kiện mở từ **cấp 30**; tưới giúp chỉ bạn/cùng bang cấp ≥30, mỗi cặp 1 lần/ngày, trần 5.
7. **F2P chăm hụt mốc cuối khi nghỉ 2–3 ngày** (bản cũ 2.360 EXP ≈ 22,5/23 ngày): giá cấp `L = 1 + L` ⇒ tổng 1.829 EXP:
   F2P chăm (~90 Nước hoạt động/ngày) cấp 60 khoảng ngày 20 (dư 3 ngày nghỉ); F2P lười (~55/ngày) ~cấp 45; Vé ~ngày 15; mua thang ~ngày 6–8.
8. **Cuối mùa Nước tồn bị mất ⇒ phàn nàn**: 03/01 05:00 tự tưới hết Nước tồn (ra Điểm Ước/EXP) rồi mới khoá.

### 7.3 Thứ tự làm (chốt — trả lời "a/b/c")
**Làm (a) + phần lõi của (b) cùng lúc ở server**, (c) giao diện sau khi có ảnh:
1. Server: nguồn Nước (hook vào đăng nhập/nhiệm vụ Mùa Đông/tiêu Thể lực/trận có thưởng/tưới giúp), thang KC/vàng, Vé, tách Nước hoạt động/Nước mua,
   hậu-max Điểm Ước + Hái Sao (trần tuần), BXH (Nước hoạt động), cổng cấp 30, tự tưới cuối mùa. Test t425 mở rộng + sim 5 hồ sơ.
2. Id vật phẩm có sẵn điền ngay; khung/danh hiệu/mảnh skin Noel chưa có ⇒ để trống, KHÔNG tự bịa id (hỏi/tạo nội dung riêng).
3. Client tab Cây Thông trong XmasHub khi có ảnh Gemini. Phát: server trước (client cũ không có tab ⇒ an toàn), gói nóng sau.

### 7.4 Nhật ký làm (28/11 đêm, J425c)
- Tưới giúp: CÙNG BANG (game chưa có hệ bạn bè), cấp ≥30, mỗi cặp 1 lần/ngày; mình +1 (help) + người kia +1 (helped, qua kho chung xmas_comm ⇒ offline vẫn nhận khi mở cây). Mỗi chiều trần 5/ngày.
- Cây Làng: COMM "tree" = tổng Nước hoạt động server; 5 mốc 4k/9k/14k/19k/24k, cần tự góp ≥200 (mốc 1–2) / ≥600 (3–5).
- Khung: 909 Đèn Thông (mốc 30, top 2–3 BXH), 910 Sao Ước Nguyện (mốc 60, top 1). Cấp vào misc.framesOwned ngay; đăng ký lb_ids + client LbReward.CFG
  CÙNG LÚC khi có ảnh Gemini (t286 đòi 2 bảng khớp; client chỉ vẽ khung có CFG ⇒ chưa có ảnh thì chưa hiện, không lỗi).
- Danh hiệu: game KHÔNG có hệ danh hiệu ⇒ bỏ, thay bằng khung 910. Skin Noel: không tạo skin/mảnh mới — thưởng Tất (tiền đổi skin ở Tiệm Lễ Hội).
- Cuối mùa: tự tưới Nước tồn + tự nhận mọi mốc/nhánh Vé/Cây Làng đã đạt (mốc chọn quà ⇒ phương án 1) + thư quà BXH top 10 một lần/server (sổ rankpaid).
- Test t425 82/82. Câu lệnh ảnh: GEMINI_CAY_THONG.md (lưu ~/Pictures/xmas_gemini/tree/).

### 7.5 Nhật ký làm (29/11, J425d — giao diện + sửa lỗi kinh tế)
- **LỖI NẶNG đã sửa (chưa phát nên chưa ai dính):** quà tưới cấp qua `S.grantActive` (mã ActiveItem: 3 vàng · **4 KIM CƯƠNG** · 5 thể lực ·
  10 exp đội) nhưng bể quà ghi vàng = 4, thể lực = 10 (J425b đổi 3→4 vì nhầm bảng mã `state.grant` hộp quà) ⇒ mỗi ô "20.000 vàng" thành
  20.000 KC. Sửa 3/5 + t425 chặn 2 tầng: quét mọi mã quà ∈ {1,3,5} và tưới THẬT 100 lượt (KC không đổi, vàng/thể lực tăng đúng tổng quà).
- Ảnh: tools/xmas/tree_slice.py (gỡ dấu ✦ Gemini bằng đảo phép trộn — gemini_unmark.py; tách khối lõi alpha + nở nhãn giữ quầng;
  châu cắt lưới 2×12 + giữ khối gần tâm + cắt cổ thắt khi 2 món chạm) ⇒ 91 ảnh client/res/xmas/tree. Khung động: frame909.py
  (909 vòng hoa đèn nháy 12 nhịp, 910 = 6 bản vòng sao Gemini đi–về 10 nhịp, căn theo tâm lỗ) ⇒ lb_fx_909/910 nạp lười.
- Màn XmasTree.js (kế thừa XmasHub): cây = thanh tiến độ, 12 châu = 12 mốc (sáng + tia khi nhận được, tích khi đã nhận, gồm nhánh Vé);
  cây lớn dần 250→380 px theo giai đoạn; trái Cây Làng + Nước hôm nay (đường cày F2P luôn thấy); phải cấp/EXP/bảo hiểm hiếm/quà có thể rơi;
  mép phải 5 tab con (Mua Nước, Tưới giúp, Vé, Hái Sao, BXH) — danh sách dài thì PHÂN TRANG; Tưới ×1/×10/Hết (Hết ≤ 100 lượt = trần
  server), mã yêu cầu chống trừ 2 lần, hoạt ảnh bình rót + giọt + bắn nước + vòng sao khi lên cấp, tick "Bỏ qua hoạt ảnh" lưu theo máy.
- Hub: tab thứ 7 CÂY THÔNG, chỉ hiện khi XmasInfo.tree ≠ off (server mới; client cũ bỏ qua trường lạ).
