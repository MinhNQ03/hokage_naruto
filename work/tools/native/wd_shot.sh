#!/bin/bash
# Chụp màn Waydroid (tuỳ chọn chạm trước): wd_shot.sh <tên> [x y] ⇒ /tmp/claude-1001/<tên>.png + .jpg (1/3)
ADB=${ADB:-$HOME/.local/android/platform-tools/adb}; mkdir -p /tmp/claude-1001
[ -n "$2" ] && timeout 10 $ADB shell input tap $2 $3
timeout 20 $ADB exec-out screencap -p > /tmp/claude-1001/$1.png
python3 -c "
from PIL import Image; im=Image.open('/tmp/claude-1001/$1.png'); im.convert('RGB').resize((im.size[0]//3,im.size[1]//3)).save('/tmp/claude-1001/$1.jpg',quality=60)"
