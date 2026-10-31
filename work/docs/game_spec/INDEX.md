# Đặc tả gameplay — mục lục (TS)

Mỗi file có đủ 6 mục: Lối vào / Lệnh / Quy tắc / Hiệu ứng phụ / Kỳ vọng tài khoản mới / Hiện trạng mock.
Số kỳ vọng tính từ `ConfigData.json` bằng oracle: nhóm TSa `work/tools/spec/oracle.js`
(test `node work/tools/spec/oracle.test.js`), nhóm TSb `work/tools/spec/oracle_modes.js`
(test `node work/tools/spec/oracle_modes.test.js`, 42 case).
Trạng thái mock: **đúng** = khớp đặc tả; **sai** = có hành vi lệch (bug #N); **thiếu** = chưa mô phỏng dù có config; **locked hợp lệ** = cố ý báo lỗi vì cần dữ liệu/replay thật.

> **Trạng thái bug hiện tại: `work/tools/bugs.md`** (nguồn duy nhất). Cột "Mock" và mục "Hiện trạng mock" trong
> từng file đặc tả là **ảnh chụp lúc viết đặc tả** (bug đã sửa sau đó vẫn có thể ghi "sai (#N)" ở đây).
> Số liệu kiểm lại 2026-11-01 (T10): 111 bug — 42 `fixed`, 53 `open` (29 major/24 minor), 7 `cần click`,
> 3 trùng, 6 chấp nhận; `work/tools/playtest_log.md` chỉ là nhật ký.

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
Cấp mở lấy từ `global_var.*_OPEN_LV` (hàm `modeOpenLevels()` trong `oracle_modes.js`); số bug là số dòng
trong `work/tools/playtest_log.md`.
| Tính năng | Lối vào | Mở ở | Mock | File |
|---|---|---|---|---|
| Cốt truyện / ải (Thường/Elite/Anh Hùng/Ác Mộng) | làng → "Cốt Truyện" | Lv.1 (Elite Lv.5, Anh Hùng Lv.10) | sai (#90, #91) | [cot_truyen.md](cot_truyen.md) |
| Tháp Thất Lạc (35 tầng) + 5 tháp vô hạn | làng → Tháp | Lv.60 | sai (#92) | [thap.md](thap.md) |
| Đấu trường (5 lượt/ngày, CD 10 phút) | làng → Đấu Trường | Lv.10 | sai (#46–#49, #98, #99) | [dau_truong.md](dau_truong.md) |
| Lôi Đài bóng tối | làng → icon bóng tối | Lv.52 + ≥15 ninja | sai (#50, #51) | [dau_truong.md](dau_truong.md) |
| Liên server (1v1 / 7v7 / boss) | làng → chọn trận liên server | Lv.70 | locked hợp lệ (#52) | [dau_truong.md](dau_truong.md), [boss.md](boss.md) |
| Học viện Ninja (49 khoá, bí kíp) | biển "Học Viện" ngoài làng | Lv.52 | sai (#53–#56) | [hoc_vien.md](hoc_vien.md) |
| Cứ Điểm (kho báu / mỏ khoáng) | làng → "Cứ Điểm" | Lv.30 | sai (#57–#62) | [kho_bau.md](kho_bau.md) |
| Săn Bắt (Rừng Săn Bắt) | làng → "Săn Bắt" | Lv.14 + lịch tuần | sai (#63, #64, #67, #68) | [san_bat_thi_luyen.md](san_bat_thi_luyen.md) |
| Thí Luyện Ninja | làng → "Thí Luyện" | Lv.25 + lịch tuần | sai (#65, #67, #68) | [san_bat_thi_luyen.md](san_bat_thi_luyen.md) |
| Chinh Phục (đảo Vĩ Thú) | làng → "Chinh Phục" | Lv.45 + lịch đảo | sai (#66–#68) | [chinh_phuc.md](chinh_phuc.md) |
| Tranh Bá (Ninja Tranh Bá, 15 đợt × 3 độ khó) | làng → "Tranh Bá" | Lv.30 | sai (#69–#74) | [tranh_ba.md](tranh_ba.md) |
| Nhiệm vụ Ninja (337 nhiệm vụ, 143 chuỗi) | menu → Nhiệm vụ | Lv.40 | sai (#75–#77) | [nhiem_vu.md](nhiem_vu.md) |
| Nhiệm vụ Thức Tỉnh (bậc S, 113 ninja) | Ninja → Thức tỉnh | ninja Lục Đạo (quality 11) + `can_awake` | sai (#78, #79) | [nhiem_vu.md](nhiem_vu.md) |
| Boss thế giới / boss liên server / RAID nhóm | LSV → Boss; làng → "RAID BOSS" | Lv.70 / có bang | thiếu (#88, #89) | [boss.md](boss.md) |
| Bang hội (tạo/xin vào/quyên góp/lễ bái/shop bang) | làng → "Bang Hội" | Lv.30 | thiếu (#80–#85) | [bang_hoi.md](bang_hoi.md) |
| Guild chiến (đấu bang, đấu nhóm) | Bang Hội → Chiến | Lv.70 | thiếu (#86, #87) | [bang_hoi.md](bang_hoi.md) |
| Điểm danh (367 dòng lịch tháng) | icon "Điểm danh" | Lv.1 | sai (#17, #93) | [diem_danh.md](diem_danh.md) |
| Nhiệm vụ ngày (22 nhiệm vụ) | menu → Nhiệm vụ | Lv.1 | sai (#94, #95) | [nhiem_vu_ngay.md](nhiem_vu_ngay.md) |
| Thành tựu (322 dòng) | menu → Thành tựu | Lv.1 | sai (#96) | [thanh_tuu.md](thanh_tuu.md) |
| Battle pass | nút "BATTLE PASS" | Lv.1 | gần đúng (#97) | [battle_pass.md](battle_pass.md) |
| Thư + thưởng hạng (đấu trường/Lôi Đài/boss) | icon thư trên làng | Lv.1 | sai/thiếu (#48) | [thu.md](thu.md) |
| Chat thế giới / bang / riêng | nút chat | Lv.1 (thế giới Lv.20) | đúng | [chat.md](chat.md) |
| Bạn bè (danh sách theo người chơi) | menu → Bạn | Lv.1 | không cần server | [ban_be.md](ban_be.md) |
| Hoạt động / sự kiện (1 hoạt động config, 54 kind) | nút "Hoạt động" | Lv.1 | sai/thiếu (#42–#45) | [hoat_dong.md](hoat_dong.md) |
