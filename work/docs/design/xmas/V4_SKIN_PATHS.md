# Lễ Hội Tuyết Trắng v4: ba skin, ba con đường (J410, 24/11/2026)

## Vấn đề của bản đang chạy (prod, mở 23/11 → 03/01)
- Skin duy nhất của mùa là **Haku Đêm Tuyết**. Chỉ nhận được bằng 150 lượt quay hoặc Tích Nạp $2.000.
  - Sim J366: người không nạp đạt 46/150 lượt, tức 0% có skin.
  - Người dùng muốn người chịu cày vẫn có đường lấy skin.
- **Đua Tuyết** tính điểm bằng số lượt quay, nên thực chất là đua ví tiền. Không có hoạt động nào thưởng cho người cày nhiều trong trận.
- Nhiệm vụ mùa chỉ là việc hằng ngày, khoảng 15 phút/ngày. Người chơi hardcore không có chỗ nào để cố thêm.

## Thiết kế: mỗi skin là một kiểu người chơi
| Skin | Kiểu người chơi | Đường chính | Đường nạp (nhanh hơn) |
|---|---|---|---|
| **Haku — Đêm Tuyết** (đang có) | may mắn / nạp | Vòng quay 150 lượt | Tích Nạp $2.000 (giữ nguyên) |
| **Toneri — Tuyết Rơi** (MỚI) | chăm chỉ hằng ngày | Tiệm Tất: **1.600 Tất**, 1 lần/mùa | Tất có trong gói nạp; Tích Nạp $1.000 tặng thẳng skin |
| **Boruto — Băng Tuyết** (MỚI, có shader băng) | cày cuốc, đánh boss | **80 Băng Tinh** đổi ở Tiệm Tất | Gói có Băng Tinh nhưng có trần |

### Băng Tinh: vật phẩm mùa MỚI (1 dòng `item` qua rows_add)
- **Nguồn cày:** thắng **Huyết Nguyệt** (trận có tiêu chìa, tức trận nhận thưởng, mức ≥ 5).
  - Mức 5–8: +1. Mức 9 (Cửu Vĩ): +2.
  - **Trần 3/ngày** (theo ngày server). Trợ giúp không tiêu chìa thì không có.
  - Lý do: nối thẳng nội dung mới (Vĩ thú 6–9, J408) vào sự kiện. Người mạnh và chịu lập đội có lợi thế, nhưng trần ngày chặn cày vô hạn.
- **Nguồn nạp:**
  - Túi Quà Tuần Lộc +1 (1/ngày).
  - Hộp Quà Ông Già Noel +8 (×3/mùa).
  - Rương Băng Vương +15 (×1).
  - Tổng tối đa từ gói ≈ 77 cho người mua đủ 38 ngày, vẫn phải đánh boss vài ngày mới đủ 80.
- **Chỗ tiêu ở Tiệm Tất:**
  - Skin Boruto 80.
  - Sau đó **1 Băng Tinh = 1 Chocolate** (tối đa 30/mùa) để người cày dư tiến về mốc 150 lượt của Haku.

### Mục tiêu thời gian (từ ngày phát ~26/11; còn ≈ 38 ngày)
| Hồ sơ | Toneri (1.600 Tất) | Boruto (80 Băng Tinh) |
|---|---|---|
| Không nạp, chăm (đủ 6 nhiệm vụ/ngày, 3 trận boss thắng/ngày) | ~ngày 30, nếu bỏ khung 760 hoặc mua khung trước rồi gom tiếp | ~ngày 27 |
| Không nạp, lười (1 boss/ngày, nửa nhiệm vụ) | không kịp (chỉ đủ khung 760) | không kịp |
| Gói ngày ($4.99/ngày) | ~ngày 15 | ~ngày 20 |
| Cá voi (đủ gói) | ngày 1 | ~ngày 2–3 |

→ Người không nạp nhưng chịu khó lấy được CẢ HAI skin mới. Người nạp nhanh hơn. Haku vẫn là skin "đỉnh" cho người quay và nạp.
→ Kiểm số bằng `work/tools/xmas/sim_economy.py`, thêm Băng Tinh và 2 mục tiêu skin. Nếu lệch mục tiêu trên quá ±4 ngày thì chỉnh giá.

### Không làm
- Không đổi Đua Tuyết đang chạy giữa tuần (đổi luật BXH giữa kỳ là bất công). Đề xuất riêng cho người dùng: từ tuần 07/12, điểm Đua Tuyết = lượt quay + 5 × trận Huyết Nguyệt thắng. Cần người dùng chốt.
- Rin / Tsunade Noel, Black Zetsu, Naruto Lễ Cưới: để "Sắp ra mắt" (Tết, Valentine). Không dồn quá nhiều skin vào một mùa.

## Nhật ký thực hiện
- 24/11: viết thiết kế này (Opus). Giao J410 cho sonnet. Phụ thuộc: J409 (mô hình skin Toneri 10710s1 / Boruto 11000s1), J408 (mức 9 Huyết Nguyệt).
- 25/11 (J410, sonnet): Băng Tinh = item id 10191 (balance_patch rows_add, icon_id 1060 = đá/nón xanh băng, khác icon Đá Skin 1061 màu tím; id trống ở ConfigData + rows_add). sync_patch đã chạy.
- 25/11: server xmas.js: shop hỗ trợ "skin":[hero,skin] (giveSkin chung với mốc quay/Tích Nạp, cấp TRƯỚC khi trừ, đã sở hữu ⇒ server chặn) và "cost_item"; xmas_2026.json thêm 3 mục shop (id 9 Toneri 1600 Tất, id 10 Boruto 80 Băng Tinh, id 11 Chocolate 1 Băng Tinh ×30/mùa), packs +1/+8/+15 Băng Tinh, Tích Nạp $1.000 tặng skin [10710,1], tham số boss_ice (min_diff 5, by_diff 9:2, per_day 3).
- 25/11: hook Huyết Nguyệt = 1 dòng trong coboss.js (chỗ chốt quà, sau rewards[r.pid] = o.cells) gọi xmas.bossIceCells; bộ đếm ngày lưu ở bag(sid).ice của coboss (người nhận có thể offline), quà nằm trong thư/kết quả trận như quà khác.
- 25/11: client XmasHub tab Tiệm: thẻ skin + nhãn "Skin", giá Băng Tinh + số đang có, phân trang 6 ô, dòng "Băng Tinh: thắng Huyết Nguyệt mức 5+ (tối đa 3/ngày)", luật cập nhật 3 con đường skin.
- 25/11: sim `python3 -I tools/xmas/sim_economy.py --v4` (ngày 1 = 26/11, kỳ vọng, bỏ qua Tất tiêu ở món tuần). Ngày đạt Toneri/Boruto: chăm 12 (27 nếu mua khung 1.200 trước) / 27; lười 21 (không kịp nếu mua khung) / không kịp; gói ngày 7 (11 có khung) / 20; cá voi 1 / 11.
  Lệch > ±4 ngày so mục tiêu: Boruto cá voi 11 vs ~2-3 (gói chỉ cho 40 Băng Tinh ngày 1) ⇒ ĐỀ XUẤT Hộp Quà +10 và Rương +30 (≈ ngày 3-4), cần người dùng chốt; Toneri gói ngày 7-11 vs ~15 và lười 21 vs "không kịp" (mô hình sim chưa trừ Tất món tuần; số thiết kế 1.600 có thể nâng ~2.000 nếu muốn lười không kịp). KHÔNG tự đổi số.
- 25/11 (Opus, gộp master):
  - Đã gộp J408, J409, J410.
  - Tắt các skin chưa tới mùa: Zetsu ×3, Rin, Naruto Lễ Cưới.
  - Băng Tinh trong gói: Hộp 8→10, Rương 15→30. Mô phỏng: cá voi có Boruto ngày 11→5.
  - **Toneri 1.600→2.200 Tất.** Mô phỏng cũ cho người không nạp nhưng chăm có Toneri ngày 12, quá sớm so với mục tiêu ~30. Với giá mới, người chăm phải chọn giữa khung 760 và Toneri; muốn có cả hai thì phải chăm tới gần cuối mùa.
