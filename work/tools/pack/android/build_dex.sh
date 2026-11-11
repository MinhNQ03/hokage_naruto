#!/usr/bin/env bash
# J143 — dựng dex cho ClipHelper.java (nút Sao chép trên Android native). Chạy lại nhiều lần được.
#
#   bash work/tools/pack/android/build_dex.sh [tên-file-ra]
#
# Ra: <thư mục này>/build/<tên-file-ra> (mặc định classes.dex); dòng CUỐI cùng in đường dẫn tệp dex.
# Cần javac (+ ~/.local/android/android-14/d8), KHÔNG cần android.jar: ClipHelper chỉ dùng reflection.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
BT=${ANDROID_BUILD_TOOLS:-$HOME/.local/android/android-14}
NAME=${1:-classes.dex}
OUT=${CLIP_DEX_DIR:-$HERE/build}
SRC="$HERE/ClipHelper.java"

[ -f "$SRC" ] || { echo "thiếu $SRC" >&2; exit 1; }
[ -x "$BT/d8" ] || { echo "thiếu $BT/d8 (đặt ANDROID_BUILD_TOOLS)" >&2; exit 1; }
# d8 (r8) cần Java ≥ 11 nhưng `java` trong PATH của máy này là 8 ⇒ chọn JDK đủ mới rồi cho d8 dùng nó.
JAVA=""
for cand in "${JAVA_HOME:+$JAVA_HOME/bin/java}" "$(command -v java || true)" \
            /usr/lib/jvm/java-21-openjdk-amd64/bin/java /usr/lib/jvm/java-17-openjdk-amd64/bin/java; do
  [ -n "$cand" ] && [ -x "$cand" ] || continue
  if "$cand" -version 2>&1 | grep -qE 'version "(1[1-9]|[2-9][0-9])'; then JAVA="$cand"; break; fi
done
[ -n "$JAVA" ] || { echo "cần Java ≥ 11 để chạy d8 (java trong PATH là 8)" >&2; exit 1; }
JDK=$(dirname "$JAVA")
JAVAC="$JDK/javac"; [ -x "$JAVAC" ] || JAVAC=$(command -v javac)
[ -x "$JAVAC" ] || { echo "thiếu javac" >&2; exit 1; }

rm -rf "$OUT/classes" "$OUT/$NAME"
mkdir -p "$OUT/classes"
"$JAVAC" --release 8 -nowarn -d "$OUT/classes" "$SRC"
PATH="$JDK:$PATH" "$BT/d8" --release --min-api 21 --output "$OUT" "$OUT/classes/org/cocos2dx/javascript/ClipHelper.class" >/dev/null
# d8 đặt tên classes.dex; đổi sang tên chèn vào APK (classesN.dex) nếu cần.
[ "$NAME" = "classes.dex" ] || mv -f "$OUT/classes.dex" "$OUT/$NAME"
[ -s "$OUT/$NAME" ] || { echo "d8 không tạo được $OUT/$NAME" >&2; exit 1; }
echo "$OUT/$NAME"
