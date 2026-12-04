#!/usr/bin/env bash
# J209 — chạy bản app NATIVE (Waydroid) trỏ vào mock LOCAL + lớp cập nhật nóng mới nhất.
#
#   bash work/tools/native/waydroid.sh up          # schema DB + mock 0.0.0.0:<cổng> (Waydroid gọi được)
#   bash work/tools/native/waydroid.sh build       # dựng APK test (mã app vn.hokagenaruto.hf2) trỏ mock local
#   bash work/tools/native/waydroid.sh install     # cài lên Waydroid (adb install -r)
#   bash work/tools/native/waydroid.sh hotfix      # dựng + phát lớp đè từ client hiện tại (không cần build lại)
#   bash work/tools/native/waydroid.sh run         # mở app + ghi logcat
#   bash work/tools/native/waydroid.sh log [file]  # 30 dòng JS/cocos cuối
#   bash work/tools/native/waydroid.sh shot <png>  # chụp màn
#   bash work/tools/native/waydroid.sh down        # tắt mock của chính script này
#
# Vì sao cần: mock mặc định chỉ nghe 127.0.0.1 nên app trong Waydroid không gọi được (ConnectException),
# không tải được lớp đè ⇒ thiếu ảnh màn mới ⇒ client nạp plist rỗng và ĐỨNG ở màn khởi động.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
NODE=${NODE:-node}
SLOT=${SLOT:-39}   # khớp wd_remock.sh (:33900, n39) — lệch cổng ⇒ app tải lớp đè lỗi network
MOCK=${MOCK_PORT:-$((30000 + 100 * SLOT))}
SCHEMA=${SCHEMA:-n$SLOT}
VER=${VER:-1.0.7}
APP_ID=vn.hokagenaruto.hf2          # app TEST: không đụng bản người chơi (vn.hokagenaruto.game)
PKG_SRC=${PACK_SRC_ROOT:-$(dirname "$ROOT")/../game ninja tự làm}
[ -f "$PKG_SRC/ban_test_anbdroid.apk" ] || PKG_SRC="$ROOT"
OUT=${NATIVE_OUT:-/tmp/j209-native}
HF=${HOTFIX_DIR:-$OUT/hotfix}
APK="$OUT/hokage-naruto-$VER.apk"
ADB=${ADB:-$HOME/.local/android/platform-tools/adb}
[ -x "$ADB" ] || ADB=adb
DB_NAME=${PGDATABASE:-ninja_test}

die() { echo "[native] $*" >&2; exit 1; }
say() { echo "[native] $*"; }

hostip() {   # IP của máy dev nhìn từ trong Waydroid (cổng mạng của container)
  local ip
  ip=$($ADB shell ip route 2>/dev/null | sed -n 's/^default via \([0-9.]*\).*/\1/p' | head -n 1)
  if [ -z "$ip" ]; then   # Waydroid không đặt default route: lấy IP máy ảo rồi đổi octet cuối thành .1
    ip=$($ADB shell ip -4 addr show eth0 2>/dev/null | sed -n 's/.*inet \([0-9.]*\)\/.*/\1/p' | head -n 1)
    [ -n "$ip" ] && ip="${ip%.*}.1"
  fi
  printf '%s' "$ip"
}

cmd_up() {
  mkdir -p "$OUT" "$HF"
  case "$DB_NAME" in *_test) ;; *) die "chỉ dùng DB *_test (PGDATABASE=$DB_NAME)" ;; esac
  PGDATABASE="$DB_NAME" $NODE "$ROOT/work/tools/click/db.js" --schema "$SCHEMA" --create >/dev/null \
    || die "không dựng được schema $SCHEMA"
  PGDATABASE="$DB_NAME" PGOPTIONS="-c search_path=$SCHEMA,public" \
    $NODE "$ROOT/work/server/db/migrate.js" >"$OUT/migrate.log" 2>&1 || die "migrate lỗi: $OUT/migrate.log"
  # MOCK_HOST=0.0.0.0: Waydroid gọi mock qua cổng mạng của máy dev. MOCK_TEST=1: có /__shutdown để tự tắt.
  # MOCK_HOST=0.0.0.0: Waydroid gọi mock qua cổng mạng của máy dev. PUBLIC_HOST: địa chỉ WebSocket trả
  # cho client (không đặt thì lấy Host của request — vẫn được, nhưng đặt cho chắc).
  # MOCK_TEST=1: có /__shutdown để tự tắt.
  local ip; ip=$(hostip)
  ( cd "$ROOT/work/server" && exec env MOCK_PORT="$MOCK" MOCK_HOST=0.0.0.0 MOCK_TEST=1 MOCK_RESET=0 \
      ${ip:+PUBLIC_HOST="$ip:$MOCK"} \
      PGDATABASE="$DB_NAME" PGOPTIONS="-c search_path=$SCHEMA,public" HOTFIX_DIR="$HF" \
      $NODE index.js ) >"$OUT/mock.log" 2>&1 &
  echo $! >"$OUT/mock.pid"
  for i in $(seq 1 40); do
    curl -sf -o /dev/null -X POST "http://127.0.0.1:$MOCK/auth?api=get_server_list" && break
    sleep 0.5; [ "$i" = 40 ] && die "mock không lên: $(tail -3 "$OUT/mock.log")"
  done
  say "mock http://0.0.0.0:$MOCK (schema $SCHEMA) — app phải trỏ $(hostip):$MOCK"
}

cmd_down() {
  curl -sf -o /dev/null "http://127.0.0.1:$MOCK/__shutdown" 2>/dev/null && say "đã tắt mock $MOCK" || say "mock $MOCK không chạy"
  rm -f "$OUT/mock.pid"
}

cmd_build() {
  local ip; ip=$(hostip); [ -n "$ip" ] || die "chưa thấy máy Waydroid (adb devices)"
  [ -d "$PKG_SRC" ] || die "không thấy gói mẫu: PACK_SRC_ROOT=$PKG_SRC"
  mkdir -p "$OUT"
  NINJA_SERVER="$ip:$MOCK" PACK_APP_ID="$APP_ID" PACK_VERSION="$VER" \
    PACK_SRC_ROOT="$PKG_SRC" PACK_OUT="$OUT" bash "$ROOT/work/tools/pack/pack.sh" apk
  say "APK: $APK"
}

cmd_install() {
  [ -f "$APK" ] || die "chưa có $APK — chạy build"
  $ADB shell am force-stop "$APP_ID" || true
  $ADB install -r -d "$APK" | tail -2
  $ADB shell dumpsys package "$APP_ID" | sed -n 's/.*versionName=\(.*\)/versionName=\1/p' | head -1
}

cmd_hotfix() {   # lớp đè = client hiện tại so với APK vừa dựng ⇒ sửa JS không cần build lại app
  [ -f "$APK" ] || die "chưa có $APK — chạy build (cần gói gốc để so)"
  # J368: số bản PHẢI tăng đơn điệu. Bản cũ dùng `date +%H%M` ⇒ lớp đè dựng 21:55 hôm trước (…2155) "mới hơn"
  # lớp đè 10:21 hôm sau (…1021) ⇒ app báo "bản trong máy … không cũ hơn server", KHÔNG tải, chạy lớp đè cũ
  # thiếu tệp (res/hero_head_kinshiki.plist) ⇒ kẹt "Loading" (21/11, 22/11). Dùng số phút kể từ epoch.
  local n; n=$(( $(date +%s) / 60 ))
  mkdir -p "$HF"
  HOTFIX_ALLOW_DIRTY=1 $NODE "$ROOT/work/tools/hotfix/make.js" --base "$APK" \
    --version "$VER.$n" --server "$(hostip):$MOCK" --out "$HF" ${HF_CLIENT:+--client "$HF_CLIENT"} | tail -5   # J473: HF_CLIENT=<src bản phát> ⇒ kiểm đúng bộ sẽ phát (bỏ tệp web-only)
  # J479: make.js lỗi bị `| tail` nuốt mã thoát ⇒ app chạy tiếp lớp đè CŨ mà wd_check vẫn PASS (đo nhầm bản 04/12).
  [ -f "$HF/vn/$VER.$n/project.manifest" ] || die "make.js KHÔNG dựng được lớp đè $VER.$n (xem lỗi ở trên) — dừng, không kiểm trên bản cũ"
  ln -sfn "$VER.$n" "$HF/vn/current"                     # cùng cách deploy/hotfix.sh đổi symlink
  mkdir -p "$HF/vn/releases"; rm -rf "$HF/vn/releases/$VER.$n"
  mv "$HF/vn/$VER.$n" "$HF/vn/releases/$VER.$n"; ln -sfn "releases/$VER.$n" "$HF/vn/current"
  say "lớp đè $VER.$n đang phát — app tải ở lần mở kế tiếp"
}

cmd_run() {
  local f="$OUT/logcat_$(date +%H%M%S).txt"
  $ADB logcat -c 2>/dev/null || true
  $ADB shell am force-stop "$APP_ID"; $ADB shell am start -n "$APP_ID/org.cocos2dx.javascript.StartActivity" | tail -1
  sleep "${WAIT:-20}"; $ADB logcat -d >"$f" 2>/dev/null || true
  say "logcat: $f"; cmd_log "$f"
}

cmd_log() {
  local f=${1:-}
  if [ -n "$f" ]; then sed -n 's/.*cocos2d-x debug info: //p' "$f" | tail -30
  else $ADB logcat -d | sed -n 's/.*cocos2d-x debug info: //p' | tail -30; fi
}

cmd_shot() {
  local png=${1:-$ROOT/work/tools/reports/T209/home.png}
  mkdir -p "$(dirname "$png")"; $ADB exec-out screencap -p >"$png"; say "ảnh: $png ($(du -h "$png" | cut -f1))"
}

case "${1:-}" in
  up) cmd_up ;; down) cmd_down ;; build) cmd_build ;; install) cmd_install ;;
  hotfix) cmd_hotfix ;; run) cmd_run ;; log) cmd_log "${2:-}" ;; shot) cmd_shot "${2:-}" ;;
  *) echo "usage: $0 {up|build|install|hotfix|run|log|shot|down}" >&2; exit 2 ;;
esac
