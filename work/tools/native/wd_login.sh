#!/bin/bash
# Mở app test → chờ THẤY nút Đăng nhập (màu) → Bắt đầu ngay (khách) → Vào game. Tự Hủy nếu lỡ vào Đăng ký.
ADB=${ADB:-$HOME/.local/android/platform-tools/adb}
col(){ timeout 20 $ADB exec-out screencap -p > /tmp/claude-1001/_l.png; python3 -c "
from PIL import Image; im=Image.open('/tmp/claude-1001/_l.png').convert('RGB'); r,g,b=im.getpixel(($1,$2))
print('orange' if r>120 and r>g and b<90 else ('blue' if b>150 and b>r+60 else 'x'))"; }
timeout 5 $ADB logcat -c 2>/dev/null; timeout 10 $ADB shell am start -n vn.hokagenaruto.hf2/org.cocos2dx.javascript.StartActivity >/dev/null
in_village(){ timeout 5 $ADB logcat -d 2>/dev/null | grep -q "MainScene"; }   # đã vào làng (tự đăng nhập) ⇒ thoát ngay, không chờ 240 s
for i in $(seq 1 120); do [ "$(col 1000 786)" = orange ] && break; in_village && { echo "vào làng"; exit 0; }; sleep 2; done; sleep 2
for t in 1 2 3; do
  timeout 10 $ADB shell input tap 930 998; sleep 3
  [ "$(col 640 834)" = blue ] && { timeout 10 $ADB shell input tap 696 834; sleep 3; continue; }; break
done
for i in $(seq 1 20); do [ "$(col 930 948)" = orange ] && break; sleep 1; done
timeout 10 $ADB shell input tap 930 948
for i in $(seq 1 30); do timeout 5 $ADB logcat -d | grep -q "MainScene" && break; sleep 2; done; sleep 5; echo "vào làng"
