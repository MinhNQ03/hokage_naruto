# Brief asset UI "HUYẾT NGUYỆT THẢO PHẠT" — dán vào ChatGPT (DALL·E / image gen)

Mục tiêu: sinh BỘ ẢNH UI cho màn boss đội "Huyết Nguyệt Thảo Phạt" của game ninja mobile
(phong cách anime Naruto, 1024×576, tông tối). Tôi sẽ cắt/nạp vào game dưới dạng atlas
(tools/gen_*_atlas.py) nên cần ảnh NỀN TRONG SUỐT, đúng kích thước, KHÔNG chữ (trừ ghi chú),
KHÔNG watermark, NHẤT QUÁN ánh sáng/palette giữa các ảnh.

## Palette (dùng đúng)
- Nền tối: #140A10 → #2A0D12 (đỏ máu rất tối), viền kim loại #6B4A1E, vàng #F2C46A
- Đỏ chủ đạo #C8323C, đỏ sáng #FF5A5F, tím khói #4A1B3A, trăng máu #E8553C
- Chữ/viền sáng dùng vàng #F2C46A; cảnh báo #FF7A45; khoá/disabled xám #6E6A72

## Phong cách
Anime Nhật, nét vẽ mềm, hoạ tiết daemon/torii/trăng máu, khói đỏ, tua rua vàng kiểu Hokage.
KHÔNG hoạt hình tây, KHÔNG 3D render bóng loáng, KHÔNG chữ Nhật/Việt trên ảnh (trừ khi ghi rõ).
Mọi ảnh xuất PNG nền trong suốt (trừ ảnh nền), kích thước ghi dưới đây là kích thước XUẤT (1x);
vẽ ở 2x rồi xuất đúng 1x để nét sạch.

## Danh sách ảnh + nơi dùng + tên file
1. `bg_huyet_nguyet.png` — 1024×576, KHÔNG trong suốt. Nền trời đêm, trăng máu lớn sau núi,
   cổng torii đổ nát, khói/sương đỏ, vài cánh hoa/đom đóm. Chừa vùng giữa (khoảng 900×470) tối,
   ít chi tiết để đặt khung thông báo lên trên.
2. `khung_chinh.png` — 900×475, trong suốt, khung 9-slice: viền gỗ/kim loại tối + hoa văn đỏ,
   lòng trong TRONG SUỐT hoàn toàn (tôi đặt nền tối bên dưới), góc bo + đinh tán vàng.
   Viền dày ~46px đều 4 cạnh để cắt 9-slice (rect nguồn 70,46,178,60 tính theo ảnh 900×475).
3. `tieu_de_banner.png` — 760×150, trong suốt: dải lụa/cuộn giấy ngang, hai đầu tua vàng,
   giữa TRỐNG (không chữ) để tôi vẽ chữ "HUYẾT NGUYỆT THẢO PHẠT".
4. `tru_trai.png` — 120×520 trong suốt: trụ gỗ chạm rồng, đèn lồng đỏ, tua vàng (trang trí mép trái).
5. `phu_kien_phai.png` — 120×420 trong suốt: phi tiêu + tua rua + mảnh giấy bùa (mép phải).
6. `tab_on.png` / `tab_off.png` — 200×64 mỗi cái, trong suốt: tab ngang, tab bật = nền đỏ + viền vàng
   sáng, tab tắt = nền đen mờ + viền xám, giữa trống để tôi vẽ chữ (Boss / Phòng / Lời mời / BXH).
7. `the_do_kho_1..4.png` — 200×120 mỗi cái, trong suốt: thẻ dọc, khung + nền theo cấp
   (1 xanh rêu #3E7A5A, 2 xanh lam #2E6D8F, 3 tím #6A3E8F, 4 đỏ máu #A32633), giữa trống cho tên+con số.
   Thêm `the_do_kho_khoa.png` 200×120: như trên nhưng phủ ổ khoá vàng + tối 60%.
8. `boss_1..5.png` — 512×512 mỗi con, trong suốt: 5 boss khác nhau rõ rệt (nữ thần tóc trắng mắt
   tím; quỷ sừng đỏ giáp đen; nhẫn giả mắt vàng áo choàng đen; khổng lồ đá phong ấn; quái điểu lửa).
   Cùng phong cách, đứng 3/4, viền sáng mảnh để nổi trên nền tối.
9. `ghe_trong.png` — 220×260 trong suốt: bệ đá/ghế có viền vàng, giữa mờ tối (chỗ đặt đầu ninja).
   `ghe_sang.png` — cùng kích thước: y hệt nhưng viền phát sáng xanh ngọc #4FE0B0 (trạng thái Sẵn sàng).
   `vuong_mien.png` — 64×64 trong suốt: vương miện vàng nhỏ (chủ phòng).
10. `nut_chinh.png` / `nut_phu.png` / `nut_nguy.png` — 240×64 mỗi cái, 9-slice (viền 28px),
    trong suốt: nút đỏ-vàng (chính), nâu-xám (phụ), đỏ sẫm (nguy hiểm); chữ do tôi vẽ.
11. `popup_moi.png` — 640×220 trong suốt, 9-slice (viền 30px): khung thư mời dọc, tua vàng, nền đỏ tối
    mờ để đọc chữ trắng; có ô nhỏ bên trái (64×64) để đặt đầu người mời.
12. `thanh_mau_boss.png` — 640×36 trong suốt: rãnh máu rỗng viền vàng + `thanh_mau_fill.png` 640×28:
    dải máu đỏ-cam gradient (tôi scale theo %).
13. `huy_chuong_mvp.png` — 96×96 trong suốt: huy chương/vương miện MVP đỏ-vàng.
14. `icon_lang.png` — 100×100 trong suốt: icon vào làng (trăng máu + 2 thanh kiếm bắt chéo, viền vàng).
15. `giay_luat.png` — 800×520 trong suốt: cuộn giấy da tối viền đỏ, dòng kẻ mờ (tôi vẽ chữ luật).

## Prompt mẫu (dán từng ảnh, thay phần sau dấu ":")
"Game UI asset for a Naruto-style anime mobile game, **<mô tả ảnh trong danh sách>**, dark blood-moon
theme, palette #140A10/#C8323C/#F2C46A, painterly anime style, soft rim light, high detail, transparent
PNG background, centered, no text, no letters, no watermark, no UI mockup border around the canvas,
2x resolution, clean edges for 9-slice cutting."

Ảnh nền thì bỏ "transparent", thêm "wide 16:9 landscape, empty dark center area for UI panel".

## Cách giao cho tôi
- Đặt tất cả vào 1 thư mục (zip cũng được), giữ ĐÚNG tên file trong danh sách trên; nếu AI sinh sai
  kích thước thì cứ gửi, tôi tự crop/resize.
- Ưu tiên trước 6 ảnh: `khung_chinh`, `tieu_de_banner`, `tab_on/off`, `boss_1..5`, `nut_chinh`,
  `icon_lang` — có 6 nhóm này là thay được giao diện ngay.
- Khi có ảnh: tôi gộp atlas bằng script (như `tools/gen_cross_choose_atlas.py`), thay frame trong
  `CoBossHub/CoBossRoom/CoBossResult`, rồi chụp ảnh so sánh trước/sau.
