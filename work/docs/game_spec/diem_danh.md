# Điểm danh (Sign-in) — TSb

Nguồn: `ConfigData.sign_in` (367 dòng: month, day, item_type, item_id, amount, twice_drop_vip_lv); client `modules/signIn/*`, `MainScene.js`.

## Lối vào và điều kiện mở
| Việc | Nút / màn | Điều kiện | Nguồn |
|---|---|---|---|
| Mở lịch điểm danh | nút `btn_sign_in` (icon `icon_sign_in`) trên làng → `MainScene.goSignIn` → `SignInView` | không điều kiện cấp | `MainScene.js:1019`, `:2228-2231` |
| Chấm đỏ | đỏ nếu hôm nay (`getDate()`) chưa nằm trong `days` | — | `MainScene.js:1114-1146` |
| Tự điểm danh khi mở | `SignInView` thấy hôm nay chưa điểm danh → tự gửi `SignIn` | — | `SignInView.js:36-60` |

## Lệnh client gửi + params + field client đọc
| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `SignInInfo` | `[]` | `days[]` = `[{day}]` (ngày trong THÁNG đã điểm danh); số ô "Tích lũy N ngày" = `days.length`; "đã điểm danh hôm nay" = có phần tử `day == getDate()` | `SignInView.js:34-64` |
| `SignIn` | `[]` | chỉ cần không lỗi; client hiện popup thưởng của dòng `day == count+1` | `SignInItemRender.js:61-83` |

## Quy tắc
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Bảng thưởng theo tháng | `sign_in.month` 1..12; số dòng/tháng: tháng 1,3,5,7,8,10,12 = 31; tháng 4,6,9,11 = 30; tháng 2 = 30 (không phải 28/29) | `ConfigData.sign_in` (đếm theo `month`) |
| Dòng thưởng nhận ở lần điểm danh thứ k của tháng | dòng `day == k` (client tô sáng và hiện popup cho `day == count+1`, `count = days.length`) — thưởng theo SỐ LẦN, không theo ngày dương lịch | `SignInItemRender.js:40,61,69-80` |
| Kiểu thưởng | `item_type` theo TaskReward: 1 vật phẩm (204 dòng), 5 kim cương (163 dòng) | `RewardPopup.js:45-56`; đếm `sign_in.item_type` |
| Nhân đôi VIP | `twice_drop_vip_lv` ∈ {0 (187 dòng), 13, 14, 15 (mỗi mức 60 dòng)}; `vip_lv >= twice_drop_vip_lv > 0` ⇒ nhận ×2 (client hiện "VIP n nhận gấp đôi") | `SignInReward.js:16-33` |
| Reset | theo tháng: lịch đổi theo `Cache.getServerTime()` tháng hiện tại; `days` chỉ chứa ngày của tháng đó | `SignInView.js:77-80` |
| Chỉ 1 lần/ngày | trùng `day == getDate()` ⇒ không gửi `SignIn` | `SignInView.js:55-60` |

Mẫu tháng 10 (`month=10`, 31 dòng): ngày 1 = 100 kim cương (type 5); ngày 2 = vật phẩm 10230 ×10 (nhân đôi VIP13); ngày 3 = 100 KC; ngày 4 = 10220 ×10 (VIP13); … ngày 29 = 300 KC; ngày 30 = 10140 ×15 (VIP15); ngày 31 = 300 KC. Tổng 14 dòng KC trong tháng 10 = 2.800 KC.

## Hiệu ứng phụ
- Cộng vật phẩm/kim cương vào túi; đẩy cập nhật số dư (`PlayerAttr`/`Item`).
- Tắt chấm đỏ nút điểm danh (`MainScene.js:1138-1146`).
- Có thể là nguồn tiến độ cho sự kiện/nhiệm vụ "đăng nhập" (types 7 ở `hoat_dong.md`); không có nhiệm vụ ngày riêng cho điểm danh (`daily_task` không có dòng điểm danh).

## Kỳ vọng cho tài khoản mới (số cụ thể)
- `SignInInfo.days` = `[]` ⇒ "Tích lũy 0 ngày"; hôm nay chưa điểm danh ⇒ chấm đỏ + tự điểm danh khi mở.
- Điểm danh lần 1 nhận dòng `day=1` của tháng hiện tại: **tháng 10: 100 kim cương** (ví dụ dòng 2 là vật phẩm 10230 ×10, hiện ×2 nếu VIP ≥ 13). Sau đó `days.length = 1`, ô day 1 có dấu "đã nhận".
- VIP 0 của tài khoản mới ⇒ không bao giờ nhận gấp đôi.

## Hiện trạng mock
| Hạng mục | Handler | Đánh giá |
|---|---|---|
| `SignInInfo` | `zz_events.js:133` (thắng `z_seed_shop.js:41`, `rpc_handlers.js:21`) | **SAI**: `signIn.days` khởi tạo sẵn ngày `1..hôm nay-1` (`zz_events.js:33-34`) cho MỌI tài khoản ⇒ tài khoản mới (31/10) hiện "Tích lũy 30 ngày"; trạng thái dùng chung cho toàn tiến trình, tháng cố định lúc nạp module |
| `SignIn` | `zz_events.js:134-141` (thắng `g4.js:38` `ok`, `zzz_unmodeled`) | **SAI** dòng thưởng: trao `signInRow(ngày dương lịch)` thay vì dòng `count+1`; **SAI** thiếu nhân đôi VIP; ĐÚNG chống trùng ngày, ĐÚNG đơn vị loại (TASK_AWARD) |
| Chấm đỏ | client | Đúng khi `days` đúng |
Chi tiết: `work/tools/reports/TSb_bugs.md` mục Điểm danh.
