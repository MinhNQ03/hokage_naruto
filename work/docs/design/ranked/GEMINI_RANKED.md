# J462 — Brief ảnh Gemini cho Đấu Hạng (thay ảnh tạm sinh bằng gen_ranked_art.py)

Ảnh hiện tại là bản TẠM vẽ bằng code (`work/tools/ranked/gen_ranked_art.py`). Muốn ảnh đẹp hơn: tạo bằng Gemini,
GIỮ ĐÚNG tên file + kích thước + nền trong suốt (PNG RGBA) rồi chép đè vào `work/client/res/ranked/`.
Client co theo bảng SIZES trong `RankedView.js` ⇒ sai kích thước = lệch bố cục. Kiểm sau khi chép:
`python3 -c "from PIL import Image;import glob;[print(f,Image.open(f).size) for f in sorted(glob.glob('work/client/res/ranked/*'))]"`.

Phong cách chung: anime ninja, nét đậm, ánh kim, nền TRONG SUỐT, không chữ Latin trong ảnh (chữ do code vẽ),
không logo/nhân vật có bản quyền.

| File | Cỡ | Nội dung |
|---|---|---|
| crest_0.png | 256² | Huy hiệu Hạ Nhẫn: khiên đồng, băng trán đơn giản, chữ 下 |
| crest_1.png | 256² | Trung Nhẫn: khiên bạc, áo giáp vest xanh lục, chữ 中 |
| crest_2.png | 256² | Thượng Nhẫn: khiên vàng, kunai bắt chéo, chữ 上 |
| crest_3.png | 256² | Ám Bộ: mặt nạ thú trắng viền đỏ, khiên đen tím, chữ 暗 |
| crest_4.png | 256² | Kage: mũ Kage + lửa đỏ cam, khiên vàng đỏ, chữ 影 |
| crest_5.png | 256² | Truyền Thuyết: rồng vàng quấn khiên cầu vồng, hào quang, chữ 伝 |
| rays.png | 512² | Tia sáng toả tròn trắng mờ (code nhuộm màu bậc) |
| ring.png | 256² | Vòng ấn chú phát sáng trắng (code nhuộm) |
| pedestal.png | 520×120 | Bệ đá tròn nhìn nghiêng, khắc phù chú |
| bg_ranked.jpg | 1136×640 | Đấu trường làng ninja ban đêm, tối, trung tâm trống cho mô hình |
| mode_card.jpg | 330×445 | Thẻ chế độ: đấu trường + huy hiệu, nửa dưới tối (có chữ đè) |
| card_easy/even/hard.png | 250×300 | Khung thẻ đối thủ xanh lá / xanh dương / đỏ, giữa tối |
| chest.png / chest_lock.png | 80×68 | Rương gỗ ánh vàng / rương xám có khoá |
| chest_open.png | 82×92 | Rương mở có ánh sáng bốc lên |
| chest_light.png | 80×70 | Quầng sáng vàng sau rương |
| btn_fight.png | 336×120 | Nút lớn đỏ cam viền vàng, có kunai hai bên |
| btn_gold/blue/gray.png | 170×54 | Nút nhỏ vàng / xanh / xám |
| bar_bg.png / bar_fill.png | 360×26 | Thanh RP: rãnh tối / dải vàng phát sáng |
| panel*.png | 96² | Khung 9-slice (viền ≤24px): tối, sáng viền vàng, rất tối |

Sau khi chép: chạy click kiểm màn Đấu Hạng (slot web + Waydroid) rồi dựng gói nóng (`ranked` đã có trong UI_RES_DIRS).
