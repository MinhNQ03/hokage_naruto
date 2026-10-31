# Bát Môn (八门) — đặc tả

Nguồn: bảng `ba_men` (200 dòng, khoá `level` 1..200); client `modules/ninjas/HeroBaMenView.js`, `PartnerMain.js:1199-1205`.

## Lối vào và điều kiện mở
- Màn ninja → nút "Bát Môn" (`PartnerMain.js:157`, hàm `onFriend`). Chỉ mở khi ninja **đã thức tỉnh**: `hero.has_awake != 0` (`PartnerMain.js:1199-1202`); ngược lại toast `BaMen_Open_Tips`.
- Không có điều kiện cấp đội/VIP trong `global_var`.

## Lệnh
`UpgradeBaMen [heroId, bagate_level+1]` (`HeroBaMenView.js:226`). Client chỉ kiểm `bagate_level` trong `Hero` mới; reply không đọc field (chỉ `refreshInfo` đọc lại hero).

## Quy tắc (bảng `ba_men`, cột)
- Mỗi cấp tốn: `item_id` (luôn 10140 "Bí đỏ") × `item_count`, `gold`, `stone` (kim cương), cột `soul` (hồn) — client hiển thị `item_count/gold/stone` (`HeroBaMenView.js:144-146`).
  Bậc: cấp 1-25 = 5 Bí đỏ + 50.000 vàng + 50 kim cương; cấp 26 = 10 + 100.000 + 100; cấp 199-200 = 40 + 400.000 + 400.
  Tổng 200 cấp: 45.000.000 vàng, 45.000 kim cương, 4.500 Bí đỏ.
- Mỗi cấp cộng `hp, atk, def, chak (ATK phép), chadef, speed` (cộng dồn 1..level, `HeroBaMenView.js:154-177`); biểu tượng cửa = `ceil(level/25)` (8 cửa).
- Trần cấp 200 (`HeroBaMenView.js:148`). Không bị chặn bởi cấp ninja (dòng kiểm cấp bị comment, `:209-212`).

## Hiệu ứng phụ
- Tăng chỉ số ngay (`Hero.js:889` đọc `bagate_level`); chiến lực đổi.

## Kỳ vọng cho tài khoản mới
- Nút khoá: ninja chưa thức tỉnh (toast `BaMen_Open_Tips`). `bagate_level = 0`.

## Hiện trạng mock
| Lệnh | handler | đúng/sai/thiếu | ghi chú |
|---|---|---|---|
| `UpgradeBaMen` | `handlers/zzz_hero_growth.js:160` | **thiếu** | luôn lỗi "Chưa có dữ liệu bát môn" dù config đủ (`ba_men`); hero mock không có `bagate_level` (grep = 0) → không thể nâng, chỉ số không đổi |
| thức tỉnh (`has_awake`) | `state.js:84` | thiếu | luôn 0 → nút Bát Môn khoá mãi |
