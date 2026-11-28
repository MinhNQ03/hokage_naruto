---
name: ninja-waydroid
description: Kiểm game Ninja trên Waydroid (Android native) NHANH, một mạch, không làm lại từ đầu. Dùng trước MỌI việc đụng Waydroid — cổng native trước khi phát gói nóng, tái hiện lỗi chỉ có trên điện thoại, bấm thử một màn. Cũng dùng khi giao việc Waydroid cho agent (chép mục "Luật cứng" vào prompt).
---

# Waydroid nhanh — một lệnh, không dò lại

Lỗi chỉ có trên điện thoại (JSB) KHÔNG thấy trên Chrome: đối tượng không gắn vào màn bị autorelease cuối khung
hình (vd J386b `_probe` ⇒ "Invalid Native Object"), `cc.Sprite.create` thiếu file trả null. Vì vậy màn mới/màn
sửa phải bấm thật trên Waydroid trước khi phát.

## Một lệnh (chạy trong worktree chứa code cần kiểm)

```
cd <worktree>/work
timeout 500 bash tools/native/wd_check.sh --hotfix --tap village:0,0:1 --tap <tên>:<x>,<y>[:giây] ...
```
- `--hotfix`: dựng lớp đè từ `client/src` CỦA WORKTREE NÀY + `pm clear` + tự tải. Lớp đè CÓ chứa JS ⇒
  KHÔNG dựng/cài lại APK để "nạp code". Log `(bỏ writable: no-state)` chỉ là lần mở đầu chưa có lớp đè.
- Tự làm: bật mock đúng (wd_remock, PUBLIC_HOST=<ip host>:33900), signin wdtest, mở app, đăng nhập, vào làng,
  chụp mỗi bước vào `tools/reports/wd/<giờ>/`, soi logcat (rc 0 sạch · 1 JSERR · 2 CRASH/không vào làng).
- Dòng cuối LUÔN là `[wd_check] KẾT THÚC rc=N`. Vòng chờ chỉ chờ đúng mẫu này, luôn có `timeout`.
- Preset: `--preset xmas` (Hub Giáng Sinh), `--preset arena` (vào 1 trận đấu trường, chụp 3/6/9 giây).
- Sau khi wd_check xong, bấm tiếp bằng `adb shell input tap x y` + `adb exec-out screencap -p` (adb:
  `$HOME/.local/android/platform-tools/adb`). Màn 1854x1048.

## Toạ độ đã chạy được (1854x1048)
- Làng: menu mở rộng (1730,56) · Ninja (1730,160) · đóng màn Ninja (1650,60)
- Danh sách ninja: Haku (1280,256), Rock Lee (670,256) · nút Skin trên màn ninja (836,784)
- Màn Trang bị Skin: thẻ 2 (≈506,770) · Dùng Skin (1470,536) · Đóng (1484,670)
- Đấu trường: màn Chọn chế độ → VÀO ĐẤU TRƯỜNG (608,928) · Khiêu chiến đối thủ 3 (1474,898) · nút Chiến (1644,918) ·
  hết lượt ("Đang chờ lượt khiêu chiến") ⇒ Làm mới (428,778, 50 KC); "Đổi" (346,882) chỉ đổi đối thủ
- Nạp KC: dấu + cạnh KC (1532,56) · Hoạt động (720,180) → Nạp Tích Lũy "+" (494,556) → Single Recharge (430,756)
- Đấu trường → Lịch sử (1238,384) → nút máy quay dòng 1 (1544,268) = xem lại trận
- CUỘN danh sách ccui (Single Recharge…): `input swipe` hay HỤT. Dùng kéo từng bước, bắt đầu ở vùng chữ (không trên nút):
  `adb shell "input motionevent DOWN 760 760; for y in \$(seq 760 -15 380); do input motionevent MOVE 760 \$y; done; input motionevent UP 760 380"`
  (23/11 tưởng nhầm "chỉ có 6 mốc" vì vuốt hụt — thật ra đủ 12).
- Trận đấu trường cần kéo dài (đếm chiêu tuyệt kỹ): hạng thấp đối thủ yếu, thắng < 9 s ⇒ wd_check báo TRẬN_THOÁT_SỚM oan; xem kết quả report = 1 là thắng.
- Màn đăng nhập: Đăng nhập (925,780) · Vào game (925,950) · hộp Đăng ký nút Hủy (690,836)

## Luật cứng (lỗi đã gặp 22–23/11 — đừng lặp)
(Đã CHẶN BẰNG CODE: hook `~/.claude/hooks/waydroid_guard.sh` từ chối tự bật mock 33900, PUBLIC_HOST thiếu IP,
`waydroid.sh build|install` (cần WD_ALLOW_APK=1), `waydroid.sh up` (cần WD_ALLOW_UP=1). wd_check từ 0ff3bc60 LUÔN
chạy mock bằng server master + PUBLIC_HOST mặc định 192.168.240.1 và in dòng `mock: <server> · PUBLIC_HOST=…`.)
1. KHÔNG tự gõ lệnh bật mock. Chỉ `wd_check` hoặc `tools/native/wd_remock.sh` (PUBLIC_HOST đúng IP).
   `PUBLIC_HOST=":33900"` (thiếu IP) ⇒ "Không thể kết nối, hãy kiểm tra mạng" mãi.
2. Mock chạy từ server MASTER (dữ liệu mới nhất, vd hero_skins.json có Haku). Server trong `rel70` là cũ.
3. KHÔNG restart mock khi app đang mở. Ghi DB test ⇒ bật mock ⇒ mới mở app. Mock giữ state trong RAM:
   muốn ghi DB thì mock phải tắt trước (`curl :33900/__shutdown`).
4. KHÔNG bấm mù. Chụp màn trước, rồi mới bấm. Màn về đăng nhập sau lỗi mạng ⇒ chạy lại wd_check.
5. Kiểm nút thì phải BẤM thật: `--skin`/preset cấp sẵn trạng thái trong DB (vd mặc skin) ⇒ không kiểm được nút.
   Muốn trạng thái "có skin chưa mặc": ghi `characters.data.misc.skins["<hero>"]={"lv":0,"wear":0,"owned":[1],"stars":{"1":1}}`
   (PGDATABASE=ninja_test, schema n39, tài khoản wdtest/wdpass123).
6. Không `pkill -f` (khớp chính shell). Tắt theo PID.
7. Xong việc: `waydroid session stop` (trả RAM), `git -C rel70 checkout work/tools/native/waydroid.sh` nếu bị đè.
8. "ok" từng bước chỉ nghĩa là ĐÃ CHẠM, không phải đúng màn. Luôn MỞ ảnh tran_6s/màn chính trước khi ghi PASS
   (23/11: trận thoát sớm vẫn ok — nay wd_check báo TRẬN_THOÁT_SỚM). Báo cáo cổng ghi HEAD = commit build; commit
   báo cáo SAU khi make.js build xong (commit trước ⇒ HEAD lệch ⇒ cổng từ chối).
9. Cổng phát gói nóng: `make.js --version X` đòi `work/tools/reports/native/X.md` (HEAD đúng, PASS, không FAIL).
10. "adb không thấy máy Waydroid" ⇒ KHÔNG chạy lại mù: `adb devices` + `waydroid status`. Thấy `offline`/trống mà Container RUNNING ⇒ `adb disconnect IP:5555; adb connect IP:5555`. (28/11: wd_check chỉ connect 1 lần lúc Android còn boot, `wait-for-device` không nối lại TCP ⇒ hụt 3 lần liền; đã vá vòng nối lại J426b.)

## Khi giao agent
Prompt phải có: worktree + HEAD, đúng các bước bấm + toạ độ ở trên, trạng thái DB cần ghi, "chỉ dùng wd_check/
wd_remock, không tự bật mock, không dựng lại APK", và trần thời gian. Đừng để agent tự dò lại.
