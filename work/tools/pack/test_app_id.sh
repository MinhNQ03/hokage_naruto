#!/usr/bin/env bash
# Test cho T12r (J43) — đổi MÃ ĐỊNH DANH APP (iOS bundle id / Android package name) của gói build ra.
#   bash work/tools/pack/test_app_id.sh
# Cần gói mẫu ban_test_anbdroid.apk / ban_test_ios.ipa để lấy manifest + Info.plist thật:
# đặt PACK_SRC_ROOT, không có thì bỏ qua phần cần gói mẫu (in SKIP, vẫn chạy phần dựng plist tổng hợp).
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
SRC_ROOT=${PACK_SRC_ROOT:-$ROOT}
BT=${ANDROID_BUILD_TOOLS:-$HOME/.local/android/android-14}
NEW=vn.hokagenaruto.game
OLD=com.shinobisaga.game
PASS=0; FAIL=0
ok() { PASS=$((PASS + 1)); echo "PASS: $*"; }
no() { FAIL=$((FAIL + 1)); echo "FAIL: $*"; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

# ---- 1. Hàm đổi authority của provider: đổi tiền tố, không đụng authority của SDK khác.
if python3 -I - "$HERE" <<'PYCHECK'
import sys
sys.path.insert(0, sys.argv[1])
import app_id
assert app_id.fix_authorities("com.shinobisaga.game.fileprovider", "com.shinobisaga.game", "vn.hokagenaruto.game") \
    == "vn.hokagenaruto.game.fileprovider"
assert app_id.fix_authorities("com.shinobisaga.game", "com.shinobisaga.game", "vn.hokagenaruto.game") \
    == "vn.hokagenaruto.game"
assert app_id.fix_authorities("com.shinobisaga.game.a;com.shinobisaga.game.b", "com.shinobisaga.game", "vn.hokagenaruto.game") \
    == "vn.hokagenaruto.game.a;vn.hokagenaruto.game.b"
# authority của SDK khác (chỉ CHỨA mã cũ ở giữa) phải giữ nguyên, không đổi class Java nào.
assert app_id.fix_authorities("cct.com.shinobisaga.game", "com.shinobisaga.game", "vn.hokagenaruto.game") \
    == "cct.com.shinobisaga.game"
PYCHECK
then ok "fix_authorities: đổi tiền tố đúng, không đụng authority SDK khác"; else no "fix_authorities sai"; fi

# ---- 2. Plist tổng hợp: app + .appex + entitlements (keychain group) + URL scheme.
mkdir -p "$T/b/PlugIns/Widget.appex"
python3 -I - "$T/b" "$NEW" "$OLD" <<'PYFIX'
import plistlib, sys
root, new, old = sys.argv[1:4]
plistlib.dump({"CFBundleIdentifier": old, "CFBundleURLTypes": [{"CFBundleURLSchemes": [old, "fb1"]}]},
              open(root + "/Info.plist", "wb"), fmt=plistlib.FMT_BINARY)
plistlib.dump({"CFBundleIdentifier": old + ".widget"}, open(root + "/PlugIns/Widget.appex/Info.plist", "wb"))
plistlib.dump({"keychain-access-groups": [old + ".group"]}, open(root + "/App.entitlements", "wb"), fmt=plistlib.FMT_XML)
PYFIX
if python3 -I "$HERE/app_id.py" plist "$T/b" "$NEW" "$OLD" >/dev/null 2>&1; then ok "plist: đổi được app + .appex + entitlements"; else no "plist: app_id.py lỗi"; fi
python3 -I - "$T/b" "$NEW" "$OLD" <<'PYVER' && ok "plist: id chính = mã mới, .appex có tiền tố, keychain/URL scheme đổi theo" || no "plist: nội dung sau khi đổi sai"
import plistlib, sys
root, new, old = sys.argv[1:4]
d = plistlib.load(open(root + "/Info.plist", "rb"))
assert d["CFBundleIdentifier"] == new, d
assert d["CFBundleURLTypes"][0]["CFBundleURLSchemes"] == [new, "fb1"], d["CFBundleURLTypes"]
assert plistlib.load(open(root + "/PlugIns/Widget.appex/Info.plist", "rb"))["CFBundleIdentifier"] == new + ".widget"
assert plistlib.load(open(root + "/App.entitlements", "rb"))["keychain-access-groups"] == [new + ".group"]
PYVER

# ---- 3. Mã mới trùng mã gốc: phải TỪ CHỐI (đây là lỗi cần tránh: cài đè app khác).
rm -rf "$T/c"; mkdir -p "$T/c"
python3 -I - "$T/c" <<'PYC'
import plistlib, sys
plistlib.dump({"CFBundleIdentifier": "com.shinobisaga.game"}, open(sys.argv[1] + "/Info.plist", "wb"))
PYC
if python3 -I "$HERE/app_id.py" plist "$T/c" "$OLD" "$OLD" >/dev/null 2>&1; then no "mã mới trùng mã gốc mà vẫn chạy"; else ok "mã mới trùng mã gốc → từ chối"; fi
# pack.sh cũng phải dừng NGAY (trước khi chép gói 1 GB) khi PACK_APP_ID trùng mã gốc.
if PACK_APP_ID=$OLD NINJA_SERVER=1.2.3.4:8899 bash "$HERE/pack.sh" apk >"$T/guard.out" 2>&1; then
  no "pack.sh không chặn PACK_APP_ID=$OLD"
else ok "pack.sh chặn PACK_APP_ID trùng mã gốc: $(tail -1 "$T/guard.out")"; fi
if PACK_APP_ID="vn.hokage naruto" NINJA_SERVER=1.2.3.4:8899 bash "$HERE/pack.sh" apk >"$T/guard2.out" 2>&1; then
  no "pack.sh không chặn PACK_APP_ID sai dạng"
else ok "pack.sh chặn PACK_APP_ID sai dạng: $(tail -1 "$T/guard2.out")"; fi

# ---- 4. Manifest THẬT của gói Android: package đổi, class Java giữ nguyên, aapt đọc ra mã mới.
if [ -f "$SRC_ROOT/ban_test_anbdroid.apk" ]; then
  mkdir -p "$T/a"
  unzip -q -o "$SRC_ROOT/ban_test_anbdroid.apk" AndroidManifest.xml resources.arsc -d "$T/a"
  cp "$T/a/AndroidManifest.xml" "$T/orig.xml"
  if python3 -I "$HERE/app_id.py" axml "$T/a/AndroidManifest.xml" "$NEW" "$OLD" >"$T/axml.out" 2>&1; then
    ok "manifest thật: $(tail -1 "$T/axml.out")"
  else
    no "manifest thật: app_id.py lỗi: $(tail -1 "$T/axml.out")"
  fi
  if python3 -I - "$T/a/AndroidManifest.xml" "$NEW" "$OLD" "$HERE" <<'PYMAN' && ok "manifest thật: package mới, tên class Java giữ nguyên, không còn mã gốc"; then :; else no "manifest thật: kiểm AXML sai"; fi
import sys, struct
sys.path.insert(0, sys.argv[4])
import app_id
from arsc_strings import read_pool
path, new, old = sys.argv[1:4]
data = open(path, "rb").read()
assert old.encode() not in data and old.encode("utf-16-le") not in data, "còn mã gốc trong manifest"
strs = read_pool(data, struct.unpack_from("<H", data, 2)[0])["strs"]
pkg = [v for e, attrs in app_id.elements(data) for a, _r, t, d in attrs
       if e == "manifest" and a == "package" and t == 3 for v in [strs[d]]][0]
assert pkg == new, pkg
# tên class Java (org.cocos2dx...) phải còn nguyên, không bị đổi theo package name
for s in ("org.cocos2dx.javascript.StartActivity", "org.cocos2dx.javascript.AppActivity"):
    assert s in strs, "mất tên class " + s
PYMAN
  if [ -x "$BT/aapt" ]; then
    (cd "$T/a" && zip -q -0 "$T/check.apk" AndroidManifest.xml resources.arsc)
    badging=$("$BT/aapt" dump badging "$T/check.apk" 2>/dev/null || true)
    case "$badging" in
      *"package: name='$NEW'"*) ok "aapt dump badging: $(printf '%s\n' "$badging" | sed -n '1p')" ;;
      *) no "aapt dump badging không thấy package='$NEW'" ;;
    esac
  else
    echo "SKIP: không có aapt ($BT)"
  fi
else
  echo "SKIP: không có $SRC_ROOT/ban_test_anbdroid.apk (đặt PACK_SRC_ROOT để chạy phần manifest thật)"
fi

# ---- 5. Info.plist THẬT của gói iOS: id đổi, CFBundleExecutable/URL scheme Facebook giữ nguyên.
if [ -f "$SRC_ROOT/ban_test_ios.ipa" ]; then
  mkdir -p "$T/i"
  unzip -q -o "$SRC_ROOT/ban_test_ios.ipa" "Payload/Ninja Rebirth: Monster Reborn.app/Info.plist" -d "$T/i"
  APP="$T/i/Payload/Ninja Rebirth: Monster Reborn.app"
  cp "$APP/Info.plist" "$T/info.orig.plist"
  if python3 -I "$HERE/app_id.py" plist "$APP" "$NEW" "$OLD" >"$T/plist.out" 2>&1; then
    ok "Info.plist thật: $(tail -1 "$T/plist.out")"
  else
    no "Info.plist thật: app_id.py lỗi: $(tail -1 "$T/plist.out")"
  fi
  if python3 -I - "$APP/Info.plist" "$T/info.orig.plist" "$NEW" <<'PYIPA' && ok "Info.plist thật: chỉ id đổi, các khoá khác giữ nguyên"; then :; else no "Info.plist thật: lệch khoá khác"; fi
import plistlib, sys
new_p, old_p, new = sys.argv[1:4]
a = plistlib.load(open(new_p, "rb")); b = plistlib.load(open(old_p, "rb"))
assert a["CFBundleIdentifier"] == new, a["CFBundleIdentifier"]
assert a["CFBundleExecutable"] == b["CFBundleExecutable"]
assert a["CFBundleURLTypes"] == b["CFBundleURLTypes"]   # scheme Facebook không mang mã app
assert a["CFBundleShortVersionString"] == b["CFBundleShortVersionString"]
assert a["FacebookAppID"] == b["FacebookAppID"]
PYIPA
else
  echo "SKIP: không có $SRC_ROOT/ban_test_ios.ipa (đặt PACK_SRC_ROOT để chạy phần Info.plist thật)"
fi

echo "== $PASS PASS / $FAIL FAIL"
[ "$FAIL" = 0 ]
