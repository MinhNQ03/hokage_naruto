# Đặc tả gameplay — mục lục (TS)

Mỗi file có đủ 6 mục: Lối vào / Lệnh / Quy tắc / Hiệu ứng phụ / Kỳ vọng tài khoản mới / Hiện trạng mock.
Số kỳ vọng tính bằng `work/tools/spec/oracle.js` (test: `node work/tools/spec/oracle.test.js`).
Trạng thái mock: **đúng** = khớp đặc tả; **sai** = có hành vi lệch (bug #ở `playtest_log.md`); **thiếu** = chưa mô phỏng dù có config; **locked hợp lệ** = cố ý báo lỗi vì cần dữ liệu/replay thật.

## TSa — Nhân vật và kinh tế
| Tính năng | Lối vào | Mở ở | Mock | File |
|---|---|---|---|---|
| Tài khoản mới, tutorial, thư tân thủ | đăng nhập lần đầu | Lv.1 | sai (#22, #26) | [account.md](account.md) |
| Đổi tên / đặt tên | avatar → tên | Lv.1 (100 kim cương sau lần đầu) | sai (#25) | [account.md](account.md) |
| Cấp đội, thể lực, mở khoá theo cấp | HUD, `global_var.*_OPEN_LV` | Lv.1 | sai (#40 nghi) | [team_level.md](team_level.md) |
| Ninja: lên cấp bằng sách EXP / Tăng cấp nhanh | Ninja → Tăng cấp | Lv.1 (trần `max(10, team_lv)`) | sai (#27, #28) | [ninja_level.md](ninja_level.md) |
| Ninja: kỹ năng, thiên phú, tiến giai, hồn, triệu hồi | Ninja → Kỹ năng / Tiến giai | Lv.1; thiên phú bậc 12 | sai (#29, #41) | [hero_growth.md](hero_growth.md) |
| Nhẫn thuật và ngọc | Ninja → ô trang bị; gem | Lv.1; ngọc Lv.80 | sai (#29), ngọc thiếu (#34) | [equip.md](equip.md) |
| Ninja tool | Ninja → nút tool | Lv.1 | đúng | [ninja_tool.md](ninja_tool.md) |
| Bí kíp (học viện) | Học viện | Lv.52 | thiếu (#34) | [secret.md](secret.md) |
| Bát Môn | Ninja → Bát Môn | ninja đã thức tỉnh | thiếu (#33) | [ba_men.md](ba_men.md) |
| Vĩ thú | Ninja → Vĩ thú | Lv.1 (thảo phạt Lv.45) | sai (#35) | [beast.md](beast.md) |
| Túi: loại vật phẩm, tab, dùng, bán, ghép | menu V → Túi | Lv.1 | sai (#36, #37) | [bag.md](bag.md) |
| Shop (9 loại), mua vàng/thể lực, bán đồ, shop hồn, gói nạp | Làng, ShopStone | shop 1 Lv.1; 2-9 Lv.10..70 | sai (#32, #37, #38, #39) | [shop.md](shop.md) |
| Rương Bí Kíp (Thiên Đường/Động Lực/Chiến Thuật), rương đầu | Làng → Bí Kíp | Lv.1; Chiến Thuật VIP 11 | sai (#30) | [box.md](box.md) |
| Vòng quay may mắn | icon vòng quay (hoạt động `types=101`) | theo server | locked hợp lệ (config không có) | [lucky_wheel.md](lucky_wheel.md) |
| VIP, quà nạp đầu, quà VIP, nạp | icon quà, ShopStone | VIP 8 từ đầu | sai (#31, #32) | [vip_recharge.md](vip_recharge.md) |

## TSb — Chế độ, hằng ngày, sự kiện
Do job TSb bổ sung (file riêng, cùng mẫu).
