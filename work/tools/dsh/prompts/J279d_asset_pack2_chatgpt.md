# J279d — Bộ ảnh "Huyết Nguyệt" đợt 2 (boss 1–5, ghế, popup, MVP) — prompt cho ChatGPT

Mục tiêu: sinh thêm 9 ảnh để thay/đắp vào client CoBoss đã chạy, **giữ đúng style bộ ảnh đợt 1**
(`work/client/res/huyet_nguyet/`: nền máu trăng, khung vàng mảnh, tab/thẻ/nút phẳng viền vàng).

## 0) Ảnh mẫu gửi kèm khi nhờ ChatGPT (đính kèm đúng 4 file này)
1. `work/tools/reports/T279/art_ref/current_ui_sheet.png` — 8 màn hiện tại (bố cục + màu thật trong game)
2. `work/tools/reports/T279/art_ref/current_assets_sheet.png` — 16 ảnh đợt 1 kèm tên + kích thước
3. `work/client/res/huyet_nguyet/bg_huyet_nguyet.png` — nền chuẩn (1024×576)
4. `work/client/res/huyet_nguyet/khung_chinh.png` — khung chuẩn (900×475)

## 1) Palette lấy từ ảnh đợt 1 (dùng đúng mã này)
- Nền tối: `#150209` · `#1E0A12` · `#2A0F16`
- Đỏ chủ đạo: `#C8323C` · đỏ sáng `#E2483F`
- Vàng kim: `#F2C46A` · vàng nhạt `#FFE6A0`
- Máu boss: `#FF825A` → `#C12A26`
- Nhấn phụ (thẻ độ khó): xanh lá `#3E7A5A` · xanh dương `#2E6D8F` · tím `#6A3E8F` · đỏ `#8F3E45`
- Trạng thái sẵn sàng: xanh ngọc `#4FE0B0`

## 2) Prompt tổng (COPY NGUYÊN KHỐI, gửi kèm 4 ảnh mẫu)
> I am building a dark-fantasy Naruto-style mobile game UI called "Blood Moon Hunt" (Huyết Nguyệt Thảo Phạt).
> Attached are 4 references: current in-game screens, the existing asset sheet with sizes, the background, and the main frame.
> Keep EXACTLY the same art style as the references: painterly anime, dark blood-moon Japanese shrine atmosphere,
> deep near-black maroon background (#150209), crimson red (#C8323C) and antique gold (#F2C46A) accents,
> thin elegant gold filigree, soft red rim light, subtle fog, no photorealism, no 3D render look, no gore.
> Output rules for EVERY image: PNG with transparent background (except full-bleed backgrounds), centered composition,
> 2x resolution (I will downscale), clean anti-aliased edges, NO text, NO letters, NO numbers, NO logo, NO watermark,
> no drop shadow outside the object bounds (I use 9-slice), consistent light direction from top-left, consistent palette.
> Generate the 9 images below one by one, keeping the same style; after each, tell me the file name.

## 3) Danh sách ảnh cần tạo (tên file + kích thước cuối)
| # | File (thả vào `work/client/res/huyet_nguyet/`) | Kích thước | Nội dung |
|---|---|---|---|
| 1 | `boss_1.png` | 512×512 | Boss tuần 1 — **Shukaku**: tanuki khổng lồ bằng cát, một đuôi, mắt vàng, hoa văn xanh lam trên thân, đứng trên đụn cát đỏ |
| 2 | `boss_2.png` | 512×512 | Boss tuần 2 — **Matatabi**: mèo lửa hai đuôi, lửa xanh lam, răng nanh, thân đen xám, mắt xanh |
| 3 | `boss_3.png` | 512×512 | Boss tuần 3 — **Isobu**: rùa ba đuôi khổng lồ, mai đá xám, gai đỏ, mắt đỏ, hơi nước mờ |
| 4 | `boss_4.png` | 512×512 | Boss tuần 4 — **Son Goku**: vượn bốn đuôi, giáp/dung nham đỏ-cam, nắm đấm đá, mắt vàng rực |
| 5 | `boss_5.png` | 512×512 | Boss tuần 5 — **Kokuo**: ngựa năm đuôi trắng-xám, sừng, hơi nước trắng cuộn, mắt đỏ, viền vàng |
| 6 | `ghe_trong.png` | 220×260 | Khung **ghế trống** trong phòng: đế đá tối, viền vàng mảnh, đệm đỏ sẫm, khoảng trống giữa để đặt đầu ninja (giữ tối, không vẽ nhân vật) |
| 7 | `ghe_sang.png` | 220×260 | Overlay **ghế đã sẵn sàng**: cùng bố cục ghế nhưng viền phát sáng xanh ngọc `#4FE0B0`, tia sáng nhẹ 4 góc, nền trong suốt hoàn toàn ở giữa |
| 8 | `popup_moi.png` | 640×220 | Khung **popup lời mời** 9-slice: viền vàng + góc hoa văn máu trăng, lòng trong tối mờ (alpha ~85%), không vẽ chữ/nút |
| 9 | `huy_chuong_mvp.png` | 96×96 | **Huy chương MVP**: khiên tròn vàng kim, trăng máu đỏ ở giữa, vòng nguyệt quế, tua rua đỏ, nền trong suốt |

Ghi chú cho từng ảnh:
- Boss: nhân vật chiếm ~85% khung, **cùng một góc nhìn 3/4**, chân/đế chạm đáy, không cắt đầu/đuôi; thêm quầng tối mờ quanh thân để nổi trên nền; KHÔNG vẽ chữ tên boss.
- Ghế: giữ **cùng tỉ lệ khung** với ghế hiện tại (viền ngoài 6–10 px vàng), chừa vùng giữa 160×120 trống cho đầu ninja (56 px) + 3 icon.
- Popup: 9-slice — 4 góc phải giống nhau, viền trên/dưới và trái/phải đối xứng, không có chi tiết chỉ xuất hiện 1 phía.
- MVP: hình tròn, không có nền vuông; nếu công cụ bắt buộc nền thì để trong suốt.

## 4) Prompt riêng cho từng ảnh (nếu ảnh tổng bị lẫn style)
Dùng lại câu mở đầu của prompt tổng rồi thêm:
- Boss 1: `Front 3/4 view of a colossal sand tanuki with one thick tail, cracked sand armor, glowing yellow eyes, blue curse marks, standing on red dunes under a blood moon, transparent background, 512x512, no text.`
- Boss 2: `Front 3/4 view of a two-tailed black fire cat, blue flames along its tails and spine, fanged grin, ember particles, transparent background, 512x512, no text.`
- Boss 3: `Front 3/4 view of a three-tailed armoured turtle kaiju, cracked grey stone shell with red spikes, glowing red eyes, mist around feet, transparent background, 512x512, no text.`
- Boss 4: `Front 3/4 view of a four-tailed lava ape, obsidian fists with molten orange cracks, red-orange mane, blazing yellow eyes, transparent background, 512x512, no text.`
- Boss 5: `Front 3/4 view of a five-tailed pale horse spirit, white-grey mane, golden horn, steam clouds curling around legs, red eyes, transparent background, 512x512, no text.`
- Ghế trống: `Empty round-topped stone seat for a game lobby, thin antique gold trim, dark red cushion, inner area kept dark and empty for an avatar, transparent background, 220x260, no text.`
- Ghế sáng: `Same seat silhouette as reference but with teal-green glowing rim and soft light rays at the corners, fully transparent center, transparent background, 220x260, no text.`
- Popup: `Ornate horizontal popup frame 640x220 for a game invitation, thin gold filigree with blood-moon corner motifs, dark translucent interior, symmetric 9-slice edges, transparent outside, no text.`
- MVP: `Circular gold MVP medal, blood-red crescent moon in the center, laurel wreath, red ribbon tails, polished metal with warm rim light, transparent background, 96x96, no text.`

## 5) Sau khi có ảnh
1. Đặt file đúng tên vào `work/client/res/huyet_nguyet/` (giữ PNG-alpha, đúng kích thước ở bảng).
2. Báo tôi — tôi thêm kích thước vào bảng `SIZES` trong `CoBossHub.js`, thay chỗ vẽ tay (boss art armature, ghế 9-slice, khung popup, huy chương) và chụp lại ảnh so sánh.
3. Ảnh đi đường **cập nhật nóng** (thư mục đã có trong `UI_RES_DIRS`) — không cần build lại app.

## 6) ĐÃ NHẬN BỘ 2 (17/11) — bản đang dùng trong game
Người dùng gửi 2 ảnh tổng hợp (mỗi ảnh 1536×1024, 5 boss + 2 ghế + khung popup + huy chương).
Đã cắt nền trong suốt, chọn bản đẹp hơn và lưu vào `work/client/res/huyet_nguyet/`:
- Boss 1–5: lấy từ **ảnh thứ 2** (dáng động, có đế đá đỏ) → `boss_1..boss_5.png` (320×360).
- Ghế: lấy từ **ảnh thứ 1** (đèn lồng + rèm chi tiết) → `ghe_trong.png`, `ghe_sang.png` (220×260).
- Khung popup: **ảnh thứ 1** (có trăng máu trong khung) → `popup_moi.png` (640×220).
- Huy chương MVP: **ảnh thứ 1** (vòng nguyệt quế lớn) → `huy_chuong_mvp.png` (96×96).
Bản xem nhanh: `work/tools/reports/T279/art_ref/final_assets_v2.png`.
Bảng `SIZES` trong `CoBossHub.js` đã thêm đúng kích thước các file này; thiếu file thì tự rơi về armature/khung cũ.
