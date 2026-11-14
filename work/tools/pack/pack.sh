#!/usr/bin/env bash
# T8b — đóng gói lại app gốc (engine native cocos2d-x JSB giữ nguyên) với code game đã sửa + địa chỉ server.
#
#   NINJA_SERVER=<ip-hoặc-tên-miền>:8899 bash work/tools/pack/pack.sh [apk|ipa|all]
#
# Biến môi trường: PACK_VERSION (mặc định 1.0.7), PACK_APP_NAME (tên dưới icon), PACK_SRC_ROOT (nơi có 2 gói mẫu),
#   PACK_OUT (thư mục ra, mặc định <PACK_SRC_ROOT>/dist), PACK_APP_ID (mã định danh app, mặc định vn.hokagenaruto.game).
#
# Đầu vào (KHÔNG sửa): ban_test_anbdroid.apk, ban_test_ios.ipa ở thư mục gốc dự án.
# Đầu ra: <PACK_OUT>/hokage-naruto-<VER>.apk (đã ký bằng keystore ~/.config/ninja-game/release.jks, tự tạo lần đầu)
#         <PACK_OUT>/hokage-naruto-<VER>-unsigned.ipa (người dùng tự ký bằng KSign).
# Mã định danh app (T12r/J43): gói gốc mang mã của game GỐC ⇒ cài đè/xung đột app Shinobi Saga khác trên máy.
#   Nay đổi thành $PACK_APP_ID:
#   • Android: thuộc tính package của AndroidManifest.xml (app_id.py), KHÔNG đổi tên class Java (dex giữ nguyên);
#     authority của provider đổi tiền tố theo mã mới để không trùng app gốc;
#   • iOS: CFBundleIdentifier của Info.plist, plist trong PlugIns/*.appex, URL scheme/keychain group/entitlements
#     nào tham chiếu mã cũ thì đổi theo (app_id.py);
#   • chặn: gói ra mà còn mã app gốc trong manifest/plist → FAIL.
# Thay đổi trong gói:
#   • src/ = work/client/src (code game đã sửa), file JS thường — engine nạp .js khi không có .jsc cùng tên;
#   • main.js = main.js NATIVE gốc của bundle iOS (không dùng work/client/main.js: các shim ở đó chỉ cho web)
#     với địa chỉ server production cũ thay bằng $NINJA_SERVER; Android xoá main.jsc để engine nạp main.js;
#   • Android: project.json jsList [] (giống iOS, main.js tự nạp src/Files.js), versionName = VER;
#   • Android (J143): chèn classesN.dex chứa org.cocos2dx.javascript.ClipHelper (nút Sao chép) — dex dựng
#     bằng work/tools/pack/android/build_dex.sh, KHÔNG kèm dex build sẵn trong git;
#   • iOS: CFBundleShortVersionString = VER, bỏ _CodeSignature/embedded.mobileprovision.
# Chặn: gói ra mà còn 127.0.0.1 / 180.93.102.45 trong main.js hoặc src → FAIL.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
SRC_ROOT=${PACK_SRC_ROOT:-$ROOT}                # nơi có 2 gói mẫu (worktree không có → trỏ về repo chính)
WHAT=${1:-all}
VER=${PACK_VERSION:-1.0.7}
APP_NAME=${PACK_APP_NAME:-Hokage Naruto}   # tên hiện dưới icon
APP_ID=${PACK_APP_ID:-vn.hokagenaruto.game} # mã định danh app (iOS bundle id / Android package name)
ORIG_ID="com.shinobisaga.game"             # mã của game GỐC trong 2 gói mẫu — gói ra KHÔNG được còn mã này
SERVER=${NINJA_SERVER:-}
[ -n "$SERVER" ] || { echo "cần NINJA_SERVER=<host>:<port>" >&2; exit 2; }
case "$SERVER" in *127.0.0.1*|*localhost*|*180.93.102.45*) echo "NINJA_SERVER không hợp lệ cho bản phát hành: $SERVER" >&2; exit 2;; esac
[ "$APP_ID" != "$ORIG_ID" ] || { echo "PACK_APP_ID phải KHÁC mã app gốc ($ORIG_ID): nếu không thì cài đè/xung đột app khác" >&2; exit 2; }
case "$APP_ID" in *[!A-Za-z0-9._]*|.*|*.|*..*) echo "PACK_APP_ID không hợp lệ: $APP_ID" >&2; exit 2;; esac
BT=${ANDROID_BUILD_TOOLS:-$HOME/.local/android/android-14}
OUT=${PACK_OUT:-$SRC_ROOT/dist}
WORK="$OUT/build"
CLIENT_SRC="$ROOT/work/client/src"
APK_IN="$SRC_ROOT/ban_test_anbdroid.apk"
IPA_IN="$SRC_ROOT/ban_test_ios.ipa"
APP="Payload/Ninja Rebirth: Monster Reborn.app"
OLD_SERVER="180.93.102.45:8080"
mkdir -p "$WORK"
log() { echo "[pack] $*"; }

# ---- main.js native + src đã đổi địa chỉ server (dùng chung 2 nền tảng)
STAGE="$WORK/stage"
rm -rf "$STAGE"; mkdir -p "$STAGE"
unzip -q -o "$IPA_IN" "$APP/main.js" -d "$WORK/ipa_main"
sed "s/$OLD_SERVER/$SERVER/g" "$WORK/ipa_main/$APP/main.js" > "$STAGE/main.js"
# T14 (J49): gói mẫu loại writable khỏi search path ⇒ bản cập nhật nóng không bao giờ được nạp.
node "$HERE/native_paths.js" "$STAGE/main.js"
# J145: bộ nạp code lúc khởi động trong main.js NATIVE vẫn là bản cũ (nạp TỪNG file + một khung hình
# mỗi file ⇒ 500 khung hình, màn chờ đen kèm tên file). Thay bằng bản chuẩn work/tools/pack/ios_boot.js:
# nạp theo lô 50 file, giữ đúng thứ tự jsFiles, màn chờ = nền màn đăng nhập + thanh tiến trình.
node "$HERE/boot_patch.js" "$STAGE/main.js"
node "$HERE/boot_patch.js" --check "$STAGE/main.js"
if grep -q 'Dang nap game' "$STAGE/main.js"; then echo "FAIL: main.js trong gói còn nạp từng file (Dang nap game)" >&2; exit 1; fi
grep -q 'BATCH: 50' "$STAGE/main.js" || { echo "FAIL: main.js trong gói chưa có bộ nạp theo lô" >&2; exit 1; }
grep -q 'writableRoot + "hf_vn/"' "$STAGE/main.js" || { echo "FAIL: main.js trong gói chưa tìm writable/hf_vn/ trước khi tìm code trong gói" >&2; exit 1; }
if grep -q 'writableRoot + "res_' "$STAGE/main.js"; then echo "FAIL: main.js trong gói còn tìm writable/res_* (JS native trong .so xoá mỗi lần mở app)" >&2; exit 1; fi
cp -r "$CLIENT_SRC" "$STAGE/src"
find "$STAGE/src" -name '*.js' -print0 | xargs -0 sed -i "s/127\.0\.0\.1:8899/$SERVER/g; s/$OLD_SERVER/$SERVER/g"
BAD=$(grep -rlE "127\.0\.0\.1|180\.93\.102\.45" "$STAGE" || true)
if [ -n "$BAD" ]; then echo "FAIL: còn địa chỉ cũ trong:" >&2; echo "$BAD" >&2; exit 1; fi
N=$(grep -rl "$SERVER" "$STAGE" | wc -l)
log "main.js + src: $(find "$STAGE/src" -name '*.js' | wc -l) file JS, $N file trỏ $SERVER"


# main.js native đặt thứ tự tìm file res_vn/ → res_common/ → gốc, và res_<lang>/src có bản code CŨ trùng tên
# (505 file + 32 Config*.js riêng của vn): phải chép đè code mới vào đó, nếu không engine nạp code cũ.
OVERLAY="res_vn res_common res_en"
# Ảnh thương hiệu mới nằm trong repo (work/client/res/<file>, code gọi "res/<file>") — chép vào res/ gốc của gói.
BRAND_FILES="hokage_naruto_logo.png login2_btn_blue_plain.png login2_btn_blue.png login2_btn_orange.png login2_divider.png login2_emblem.png login2_icon_lock.png login2_icon_user.png login2_input.png login2_panel.png"
# J209: ảnh của MÀN MỚI (thư mục trong work/client/res/) phải nằm TRONG GÓI, không chỉ trong bản cập nhật
# nóng — gói cài mới mà tải cập nhật hỏng (mất mạng) thì client nạp plist rỗng ("asset is nullptr") và đứng
# ở màn khởi động. Danh sách phải khớp UI_RES_DIRS trong work/tools/hotfix/make.js.
UI_RES_DIRS="leaderboard battlepass_dev gem_new lb_reward"
# Ảnh đã Việt hoá TAY trên bản giải mã (có bản *.orig.* bên cạnh, vd res_vn/res/landing.png "Tài khoản/Mật
# khẩu"): bản web dùng ảnh này, còn gói gốc vẫn là ảnh mã hoá chữ Trung → đưa bản PNG đã sửa vào gói.
DECODED=${PACK_DECODED:-$SRC_ROOT/work/decoded}
patched_assets() {  # in "<đường dẫn tương đối trong bundle>\t<file nguồn>"
  [ -d "$DECODED" ] || return 0
  find "$DECODED" -name '*.orig.*' | while IFS= read -r o; do
    f=${o/.orig./.}; [ -f "$f" ] && printf '%s\t%s\n' "${f#"$DECODED"/}" "$f"
  done
}
fix_manifests() {   # manifest cập nhật nóng: bỏ IP production cũ + version = $VER (server trả đúng $VER ⇒
                    # AssetsManager so BẰNG NHAU ⇒ ALREADY_UP_TO_DATE; 2 gói mẫu lệch nhau 1.0.3.68 / 1.0.4.00)
  find "$1" -name '*project.manifest' -print0 | xargs -0 python3 -I -c '
import json, sys
ver, old, new = sys.argv[1], sys.argv[2], sys.argv[3]
for p in sys.argv[4:]:
    d = json.load(open(p))
    for k in ("packageUrl", "remoteManifestUrl", "remoteVersionUrl"):
        if k in d: d[k] = d[k].replace("http://" + old + "/api/gate/", "http://" + new + "/").replace(old, new)
    d["version"] = ver
    json.dump(d, open(p, "w"), separators=(",", ":"))
' "$VER" "$OLD_SERVER" "$SERVER"
}
check_pkg() {       # quét CẢ gói: không còn IP cũ / loopback; mọi bản src trong đường tìm file = code mới;
                    # mã định danh app đã đổi: manifest/plist không còn mã gốc, mọi plist mang mã mới
  python3 -I - "$1" "$2" "$STAGE/src" "$APP_ID" "$ORIG_ID" <<'PY'
import sys, zipfile, os, hashlib, plistlib
pkg, pre, src, app_id, orig_id = sys.argv[1], sys.argv[2].rstrip("/") + "/", sys.argv[3], sys.argv[4], sys.argv[5]
z = zipfile.ZipFile(pkg); bad = []
names = set(z.namelist())
for i in z.infolist():
    if i.file_size > 60_000_000 or not i.filename.endswith((".js", ".json", ".manifest", ".plist")): continue
    d = z.read(i)
    if b"180.93.102.45" in d or b"127.0.0.1" in d: bad.append(i.filename)
stage = src  # thư mục src đã dàn dựng (đã đổi địa chỉ server)
files = [os.path.relpath(os.path.join(dp, f), stage) for dp, _, fs in os.walk(stage) for f in fs]
for r in ["", "res_vn/", "res_common/", "res_en/"]:
    for f in files:
        n = pre + r + "src/" + f
        if n in names and z.read(n) != open(os.path.join(stage, f), "rb").read(): bad.append("code cũ: " + n)
    if (pre + r + "src/Files.js") not in names and r == "": bad.append("thiếu " + pre + "src/Files.js")
if (pre + "res/hokage_naruto_logo.png") not in names: bad.append("thiếu logo " + pre + "res/hokage_naruto_logo.png")
# T12r (J43): mọi manifest/plist phải mang mã mới, KHÔNG còn mã app gốc.
old_b, old_u = orig_id.encode(), orig_id.encode("utf-16-le")
for n in sorted(names):
    if n == "AndroidManifest.xml" or n.endswith(".plist"):
        d = z.read(n)
        if old_b in d or old_u in d: bad.append("còn mã app gốc: " + n)
if pkg.endswith(".ipa"):
    cid = plistlib.loads(z.read(pre + "Info.plist")).get("CFBundleIdentifier")
    if cid != app_id: bad.append("CFBundleIdentifier = %r (phải %r)" % (cid, app_id))
    for n in sorted(names):
        if n.endswith(".appex/Info.plist"):
            ecid = plistlib.loads(z.read(n)).get("CFBundleIdentifier", "")
            if not (ecid == app_id or ecid.startswith(app_id + ".")): bad.append("id .appex sai: " + n)
else:
    m = z.read("AndroidManifest.xml")
    if app_id.encode() not in m and app_id.encode("utf-16-le") not in m: bad.append("manifest không có mã mới " + app_id)
if bad:
    print("FAIL:", *bad[:20], sep="\n  "); sys.exit(1)
print("PASS: không còn IP cũ/loopback; src gốc + res_vn + res_common là code mới; mã app = " + app_id)
PY
}

# J143 — nút "Sao chép" trên Android native: JSB chỉ gọi được lớp Java CÓ TRONG APK, nên chèn dex
# ClipHelper (dựng bằng work/tools/pack/android/build_dex.sh) vào APK với tên classesN.dex KẾ TIẾP
# (gói mẫu có classes.dex ⇒ classes2.dex), TRƯỚC bước zipalign/ký. iOS/ipa không cần.
add_clip_dex() {  # $1 = apk chưa ký
  local apk="$1" dex f n next=1 name d
  dex=$(bash "$HERE/android/build_dex.sh" | tail -n 1)
  [ -s "$dex" ] || { echo "FAIL: không dựng được dex ClipHelper ($dex)" >&2; exit 1; }
  for f in $(unzip -Z1 "$apk" 'classes*.dex'); do
    n=$(printf '%s' "$f" | sed -n 's/^classes\([0-9][0-9]*\)\.dex$/\1/p')
    if [ -n "$n" ] && [ "$n" -ge "$next" ]; then next=$((n + 1)); fi
  done
  [ "$next" -lt 2 ] && next=2          # classes.dex (không số) = 1 ⇒ tên kế tiếp là classes2.dex
  name="classes$next.dex"
  d="$WORK/clipdex"; rm -rf "$d"; mkdir -p "$d"; cp "$dex" "$d/$name"
  (cd "$d" && zip -q -9 "$apk" "$name")
  log "APK: chèn $name (ClipHelper — nút Sao chép Android)"
}

build_apk() {
  local ks="$HOME/.config/ninja-game/release.jks" pwf="$HOME/.config/ninja-game/release.pass"
  if [ ! -f "$ks" ]; then
    log "tạo keystore $ks (mật khẩu ngẫu nhiên lưu ở $pwf, chmod 600 — GIỮ LẠI để ký các bản sau)"
    umask 077; head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' > "$pwf"
    keytool -genkeypair -keystore "$ks" -storepass:file "$pwf" -keypass:file "$pwf" -alias hokage \
      -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Hokage Naruto" >/dev/null 2>&1
  fi
  local tmp="$WORK/apk.unaligned.apk" a="$WORK/apk_assets"
  log "APK: chép gói mẫu ($(du -h "$APK_IN" | cut -f1))…"
  cp "$APK_IN" "$tmp"
  zip -q -d "$tmp" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/MANIFEST.MF' 'assets/main.jsc' 'assets/src/*' >/dev/null
  rm -rf "$a"; mkdir -p "$a/assets"
  cp "$STAGE/main.js" "$a/assets/main.js"; cp -r "$STAGE/src" "$a/assets/src"
  for r in $OVERLAY; do mkdir -p "$a/assets/$r"; cp -r "$STAGE/src" "$a/assets/$r/src"; done
  patched_assets | while IFS=$'\t' read -r rel f; do mkdir -p "$(dirname "$a/assets/$rel")"; cp "$f" "$a/assets/$rel"; log "ảnh đã sửa: assets/$rel"; done
  unzip -q -o "$APK_IN" assets/project.json AndroidManifest.xml 'assets/*project.manifest' -d "$a"
  fix_manifests "$a/assets"
  # T14 (J52): ảnh thương hiệu phải có TRƯỚC khi ghi manifest (khoá res/<tên> nằm trong gói cuối).
  for f in $BRAND_FILES; do mkdir -p "$a/assets/res"; cp "$ROOT/work/client/res/$f" "$a/assets/res/$f"; done
  # J209: ảnh màn mới (gem_new, lb_reward, leaderboard, battlepass_dev) vào gói — phải TRƯỚC manifest.js.
  for d in $UI_RES_DIRS; do
    [ -d "$ROOT/work/client/res/$d" ] || { echo "FAIL: thiếu thư mục res/$d" >&2; exit 1; }
    mkdir -p "$a/assets/res/$d"; cp -r "$ROOT/work/client/res/$d/." "$a/assets/res/$d/"
    log "res/$d: $(find "$a/assets/res/$d" -type f | wc -l) tệp"
  done
  # T14 (J49/J52): manifest TRONG GÓI phải đúng md5/size thứ engine nạp (local manifest của bộ cập nhật),
  # và tập khoá phải bằng ĐÚNG gói cuối — gói mẫu giữ toàn bộ res/** nên phải đọc cả gói mẫu (--pkg).
  node "$HERE/manifest.js" --pkg "$APK_IN" --root "$a/assets" --version "$VER" --server "$SERVER" || exit 1
  python3 -I - "$a/assets/project.json" <<'PY'
import json, sys
p = sys.argv[1]; d = json.load(open(p)); d["jsList"] = []; json.dump(d, open(p, "w"), indent=4)
PY
  local oldver
  oldver=$("$BT/aapt" dump badging "$APK_IN" | sed -n "s/.*versionName='\([^']*\)'.*/\1/p")
  python3 -I "$HERE/arsc_strings.py" "$a/AndroidManifest.xml" "$oldver=$VER"
  python3 -I "$HERE/app_id.py" axml "$a/AndroidManifest.xml" "$APP_ID" "$ORIG_ID"   # package name (không đổi tên class Java)
  # Tên app: manifest ghi thẳng android:label="ShinobiSaga", resources.arsc có app_name "Shinobi Saga".
  unzip -q -o "$APK_IN" resources.arsc -d "$a"
  python3 -I "$HERE/arsc_strings.py" "$a/AndroidManifest.xml" "ShinobiSaga=$APP_NAME"
  python3 -I "$HERE/arsc_strings.py" "$a/resources.arsc" "Shinobi Saga=$APP_NAME"
  zip -q -d "$tmp" 'res/mipmap-*/ic_launcher.png' >/dev/null; python3 -I "$HERE/icons.py" apk "$a"   # icon mới (icons/)
  (cd "$a" && zip -q -0 -r "$tmp" res && zip -q -9 -r "$tmp" assets AndroidManifest.xml && zip -q -0 "$tmp" resources.arsc)   # arsc phải KHÔNG nén (targetSdk ≥ 30)
  add_clip_dex "$tmp"   # J143: lớp ClipHelper (clipboard) — phải có trước khi ký
  "$BT/zipalign" -p -f 4 "$tmp" "$WORK/apk.aligned.apk"
  "$BT/apksigner" sign --ks "$ks" --ks-pass "file:$pwf" --ks-key-alias hokage \
    --out "$OUT/hokage-naruto-$VER.apk" "$WORK/apk.aligned.apk"
  "$BT/apksigner" verify "$OUT/hokage-naruto-$VER.apk" >/dev/null
  check_pkg "$OUT/hokage-naruto-$VER.apk" assets
  # J209 đối chứng âm: gói 1.0.7 đang cài THIẾU các tệp này ⇒ plist rỗng ⇒ đứng ở màn khởi động.
  for d in $UI_RES_DIRS; do
    unzip -Z1 "$OUT/hokage-naruto-$VER.apk" "assets/res/$d/*" | grep -q . || { echo "FAIL: gói thiếu assets/res/$d" >&2; exit 1; }
  done
  rm -f "$tmp" "$WORK/apk.aligned.apk" "$OUT/hokage-naruto-$VER.apk.idsig"
  local badging; badging=$("$BT/aapt" dump badging "$OUT/hokage-naruto-$VER.apk" 2>/dev/null || true)
  printf '%s\n' "$badging" | grep -E "^package|^application-label:" || true
  local got_pkg got_ver
  got_pkg=$(printf '%s\n' "$badging" | sed -n "s/^package: name='\([^']*\)'.*/\1/p")
  got_ver=$(printf '%s\n' "$badging" | sed -n "s/^package: .*versionName='\([^']*\)'.*/\1/p")
  [ "$got_pkg" = "$APP_ID" ] || { echo "FAIL: package name là '$got_pkg', phải '$APP_ID'" >&2; exit 1; }
  [ "$got_ver" = "$VER" ] || { echo "FAIL: versionName là '$got_ver', phải '$VER'" >&2; exit 1; }
  case "$badging" in *"application-label:'$APP_NAME'"*) ;; *) echo "FAIL: tên app không phải $APP_NAME" >&2; exit 1 ;; esac
  log "APK: package=$got_pkg versionName=$got_ver"
  log "APK: $OUT/hokage-naruto-$VER.apk ($(du -h "$OUT/hokage-naruto-$VER.apk" | cut -f1))"
}

build_ipa() {
  local d="$WORK/ipa"
  log "IPA: giải nén gói mẫu ($(du -h "$IPA_IN" | cut -f1))…"
  rm -rf "$d"; mkdir -p "$d"; unzip -q "$IPA_IN" -d "$d"
  rm -rf "$d/$APP/src" "$d/$APP/_CodeSignature" "$d/$APP/embedded.mobileprovision"
  cp "$STAGE/main.js" "$d/$APP/main.js"; cp -r "$STAGE/src" "$d/$APP/src"
  for r in $OVERLAY; do cp -r "$STAGE/src/." "$d/$APP/$r/src/"; done
  patched_assets | while IFS=$'\t' read -r rel f; do cp "$f" "$d/$APP/$rel"; log "ảnh đã sửa: $rel"; done
  for f in $BRAND_FILES; do cp "$ROOT/work/client/res/$f" "$d/$APP/res/$f"; done
  # J231: IPA cũng cần các atlas mà LogoScene nạp khi khởi động, trước khi tạo manifest.
  for r in $UI_RES_DIRS; do
    [ -d "$ROOT/work/client/res/$r" ] || { echo "FAIL: thiếu thư mục res/$r" >&2; exit 1; }
    mkdir -p "$d/$APP/res/$r"; cp -r "$ROOT/work/client/res/$r/." "$d/$APP/res/$r/"
  done
  fix_manifests "$d/$APP"
  node "$HERE/manifest.js" --root "$d/$APP" --version "$VER" --server "$SERVER" || exit 1
  python3 -I - "$d/$APP/Info.plist" "$VER" "$APP_NAME" <<'PY'
import plistlib, sys
p, ver, name = sys.argv[1], sys.argv[2], sys.argv[3]
with open(p, "rb") as f: fmt_bin = f.read(8) == b"bplist00"
with open(p, "rb") as f: d = plistlib.load(f)
d["CFBundleShortVersionString"] = ver
d["CFBundleDisplayName"] = d["CFBundleName"] = name   # tên dưới icon (CFBundleExecutable giữ nguyên)
with open(p, "wb") as f: plistlib.dump(d, f, fmt=plistlib.FMT_BINARY if fmt_bin else plistlib.FMT_XML)
print("Info.plist:", d["CFBundleDisplayName"], d["CFBundleShortVersionString"], d.get("CFBundleVersion"))
PY
  python3 -I "$HERE/app_id.py" plist "$d/$APP" "$APP_ID" "$ORIG_ID"
  python3 -I "$HERE/icons.py" ipa "$d/$APP"   # icon mới: màn hình chính = home, danh sách = list
  rm -f "$OUT/hokage-naruto-$VER-unsigned.ipa"
  (cd "$d" && zip -q -9 -r -y "$OUT/hokage-naruto-$VER-unsigned.ipa" Payload)
  rm -rf "$d"
  check_pkg "$OUT/hokage-naruto-$VER-unsigned.ipa" "$APP"
  log "IPA: $OUT/hokage-naruto-$VER-unsigned.ipa ($(du -h "$OUT/hokage-naruto-$VER-unsigned.ipa" | cut -f1))"
}

case "$WHAT" in
  apk) build_apk ;;
  ipa) build_ipa ;;
  all) build_apk; build_ipa ;;
  *) echo "usage: $0 [apk|ipa|all]" >&2; exit 2 ;;
esac
(cd "$OUT" && sha256sum hokage-naruto-"$VER"*.{apk,ipa} 2>/dev/null > "SHA256SUMS-$VER.txt" || true)
log "xong"
