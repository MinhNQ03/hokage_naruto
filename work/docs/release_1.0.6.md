# Bản 1.0.6 (gói mới — bỏ hỗ trợ 1.0.1–1.0.4, người dùng chốt 11/11)
Danh sách việc CHỈ làm được bằng build gói (ConfigData / native / engine). Build phải ghi PACK_BUILD_REASON.

| # | Việc | Vì sao cần gói | Trạng thái |
|---|---|---|---|
| 1 | Nút "Sao chép" ở popup Nạp ví bằng chuyển khoản trên app: thêm hàm native ghi clipboard (iOS UIPasteboard, Android ClipboardManager) gọi qua jsb.reflection; client WalletPayView.js:19-45 dùng hàm đó khi có, web giữ execCommand | engine cocos 3.12 không có clipboard JSB (không file nào trong js-bindings) | đã gộp master (J143), chờ build 1.0.7 + thử máy Android |
| 2 | Màn đăng nhập/đăng ký mới (asset người dùng 11/11, nhánh ui/login-v2) | JS+ảnh (đi được cả cập nhật nóng) | đang làm |
| — | Mùa giải theo bậc (meta 10.4) | màn/asset mới | ĐỂ SAU (người dùng 11/11) |
| 3 | Boss bang máu chung tuần (meta 11.2) | màn mới | ĐỂ SAU |
| 4 | Sửa skill / nhóm duyên / công thức trận nếu sim chứng minh cần (meta 9.x) | ConfigData / engine client+vendor | ĐỂ SAU |
