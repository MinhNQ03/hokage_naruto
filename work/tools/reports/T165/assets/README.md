# BXH UI assets (PNG)

Các asset được trích từ screenshot gốc 763x393 px. Đây là sprite extraction từ ảnh raster đã flatten, không phải source PSD/layer gốc.

## Cấu trúc
- `frames/`: 4 overlay viền hàng (phần giữa trong suốt) và 2 tab nguyên trạng có cả text/icon.
- `icons/`: kim cương xanh, rương, kiếm, huy hiệu hạng 1/2/3/4.
- `decorations/`: hai thanh trang trí dọc ngoài cùng và họa tiết viền đáy đã tách nền tương đối.
- `avatars/`: 4 avatar cụ thể xuất hiện trong screenshot, giữ nguyên khung avatar.
- `reference/`: crop tham khảo. Các crop góc trên ở đây vẫn chứa một phần pixel giao với tab/header nên không khuyến nghị dùng như sprite trong suốt.
- `contact_sheet.jpg`: ảnh xem nhanh toàn bộ asset.

## Gợi ý layering
1. Vẽ background/panel fill trước.
2. Vẽ `row_frame_*` làm lớp viền overlay. Tâm của các frame đã để trong suốt để có thể render text/avatar/value ở dưới.
3. Đặt rank badge và avatar.
4. Render level/name/value bằng text runtime; không dùng text raster trong asset.
5. Đặt `icon_diamond_blue` ở vị trí cột tiền/điểm.
6. Hai tab PNG là bản nguyên trạng có text, thích hợp khi muốn giữ label đúng như screenshot. Nếu cần đổi label/ngôn ngữ, hãy dùng icon riêng và tự vẽ button/text.

## Giới hạn cần biết
- Nguồn chỉ có 763x393 px nên asset không thể sắc nét hơn ảnh gốc.
- Viền ngoài screenshot bị chồng/lẫn với các hàng và header; vì vậy pack tách được các đoạn rail/trang trí nhìn thấy rõ, nhưng **chưa có một outer-frame hoàn chỉnh sạch pixel ở cả bốn cạnh**.
- Icon rương/kiếm và các tab là crop theo nguồn, một số có thể còn nền của button gốc.
- Huy hiệu/avatar là hình raster cụ thể trong screenshot; avatar không phải placeholder chung.

Dùng tốt cho prototype hoặc làm reference để code layout. Với production nên lấy artwork nguồn hoặc redraw vector/PNG độ phân giải cao cho outer frame và icon.
