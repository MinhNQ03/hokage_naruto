# Cổng Waydroid (native) cho cập nhật nóng — bắt buộc từ 20/11

`work/tools/hotfix/make.js` TỪ CHỐI build `--version X` nếu thiếu `work/tools/reports/native/X.md` hợp lệ.
Lý do: Huyết Nguyệt (1.0.7.81–83) chỉ kiểm trên web, bật trên máy thật thì lỗi UI/chữ/hình hàng loạt.

Mẫu `X.md` (viết SAU KHI chạy thật trên Waydroid với gói 1.0.7 + overlay của chính bản này):
```
HEAD: <git rev-parse HEAD của clone release lúc build>
Thiết bị: Waydroid (Android, JSB native), gói 1.0.7 + overlay X
Màn đã đổi trong bản này và kết quả (mỗi màn chạy ≥ 3 lần, bấm thật):
- PASS làng: mở/đóng popup, icon thanh trên đúng cỡ
- PASS <màn>: ...
- shot: work/tools/reports/native/X/<ten>.png
```
Còn dòng nào có chữ FAIL ⇒ không build. HEAD khác ⇒ không build (đổi code là phải kiểm lại).
Vượt cổng chỉ khi NGƯỜI DÙNG tự nói: `NATIVE_SKIP_BY_USER="<lời người dùng>" node work/tools/hotfix/make.js ...`
(ghi vào SKIPS.log). Claude/agent KHÔNG tự đặt biến này.
