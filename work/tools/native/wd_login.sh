#!/bin/bash
# Mở app test → chờ THẤY nút Đăng nhập (màu) → Bắt đầu ngay (khách) → Vào game. Tự Hủy nếu lỡ vào Đăng ký.
ADB=${ADB:-$HOME/.local/android/platform-tools/adb}
col(){ timeout 20 $ADB exec-out screencap -p > /tmp/claude-1001/_l.png; python3 -c "
from PIL import Image; im=Image.open('/tmp/claude-1001/_l.png').convert('RGB'); r,g,b=im.getpixel(($1,$2))
print('orange' if r>120 and r>g and b<90 else ('blue' if b>150 and b>r+60 else 'x'))"; }
# J368: tắt hẳn tiến trình cũ trước (am start chỉ đưa app đang kẹt lên trước, không nạp lại lớp đè)
timeout 10 $ADB shell am force-stop vn.hokagenaruto.hf2; sleep 1
timeout 5 $ADB logcat -c 2>/dev/null; timeout 10 $ADB shell am start -n vn.hokagenaruto.hf2/org.cocos2dx.javascript.StartActivity >/dev/null
in_village(){ timeout 5 $ADB logcat -d 2>/dev/null | grep -v "CCFileUtils\|relativePath" | grep -q "MainScene"; }   # đã vào làng (tự đăng nhập) ⇒ thoát ngay, không chờ 240 s
re=0   # lớp đè vừa cài ⇒ CHỜ app tự lên màn đăng nhập (đã ghi xong) RỒI mới mở lại. Tắt ngay sau log "đã cài" làm
       # hỏng dữ liệu app ⇒ kẹt "Loading 0%" vĩnh viễn, phải pm clear (20/11).
for i in $(seq 1 150); do
  if [ "$(col 1000 786)" = orange ]; then
    if [ $re = 1 ]; then re=2; timeout 10 $ADB shell am force-stop vn.hokagenaruto.hf2; sleep 2; timeout 5 $ADB logcat -c
      timeout 10 $ADB shell am start -n vn.hokagenaruto.hf2/org.cocos2dx.javascript.StartActivity >/dev/null; sleep 3; continue; fi
    break
  fi
  [ $re = 0 ] && timeout 5 $ADB logcat -d 2>/dev/null | grep -q "Hotfix: đã cài" && re=1
  # J368: app KHÔNG tải lớp đè mới (số bản máy >= server) ⇒ sẽ chạy lớp đè cũ, dễ kẹt Loading ⇒ dừng, báo rõ.
  # Bằng nhau = đã cập nhật (OK); chỉ chặn khi số bản TRONG MÁY LỚN HƠN server.
  stale=$(timeout 5 $ADB logcat -d 2>/dev/null | sed -n 's/.*bản trong máy [0-9.]*\.\([0-9]*\) không cũ hơn server [0-9.]*\.\([0-9]*\).*/\1 \2/p' | tail -1)
  if [ -n "$stale" ] && [ "${stale% *}" -gt "${stale#* }" ]; then
    echo "LỖI: app giữ lớp đè cũ — $(timeout 5 $ADB logcat -d | grep -o 'bản trong máy .* không cũ hơn server [0-9.]*' | tail -1). Dựng lại lớp đè (waydroid.sh hotfix) hoặc pm clear vn.hokagenaruto.hf2." >&2; exit 3
  fi
  in_village && { echo "vào làng"; exit 0; }; sleep 1
done; sleep 1
for t in 1 2 3; do
  timeout 10 $ADB shell input tap 930 998; sleep 3
  [ "$(col 640 834)" = blue ] && { timeout 10 $ADB shell input tap 696 834; sleep 3; continue; }; break
done
for i in $(seq 1 20); do [ "$(col 930 948)" = orange ] && break; sleep 1; done
timeout 10 $ADB shell input tap 930 948
for i in $(seq 1 30); do timeout 5 $ADB logcat -d | grep -v "CCFileUtils\|relativePath" | grep -q "MainScene" && break; sleep 1; done; sleep 1; echo "vào làng"
