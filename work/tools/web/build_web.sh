#!/usr/bin/env bash
# Dựng BẢN WEB của game (bản sao work/client đã sửa địa chỉ) để Caddy trên VPS phát tại https://<WEB_HOST>.
#   WEB_HOST=hokage-naruto.duckdns.org bash work/tools/web/build_web.sh        → work/web-out/
#   WEB_HOST=127.0.0.1:30100 bash work/tools/web/build_web.sh                  → thử local (http + ws)
# Không sửa work/client: chỉ viết lại CHUỖI trên bản sao (giống static_client.js đổi 127.0.0.1:8899).
# res_vn/ chỉ là thư mục tìm của bản native (main.js:225) ⇒ bỏ (840 MB); web đọc res/.
#   - 127.0.0.1:8899 (main.js, Cache.js, Game.js)  → WEB_HOST; http://WEB_HOST → giao thức của trang
#   - Netty.js "ws://" + serverip  → wss:// khi trang là https (trình duyệt chặn ws:// từ trang https)
#   - Netty.js 'http://' + host + '/auth' → location.protocol (cùng lý do)
#   - ServerInfo.js data.host:port (IP VPS trong bảng servers) → WEB_HOST (mọi server cùng một tiến trình, phân
#     biệt bằng ?sid=), để kết nối đi qua Caddy (wss) thay vì cổng 8899 không mã hoá.
set -euo pipefail
: "${WEB_HOST:?đặt WEB_HOST=<tên miền hoặc ip:cổng>}"
ROOT=$(cd "$(dirname "$0")/../.." && pwd)          # work/
# T192: chỉ dựng từ code ĐÃ COMMIT (agent đang sửa dở trong cùng clone không được lọt lên web). WEB_ALLOW_DIRTY=1 để bỏ qua.
if [ "${WEB_ALLOW_DIRTY:-0}" != 1 ] && [ -n "$(git -C "$ROOT/.." status --porcelain -- work/client/src work/client/res work/client/main.js work/client/index.html 2>/dev/null)" ]; then
  echo "build_web: TỪ CHỐI — work/client còn thay đổi CHƯA COMMIT:"; git -C "$ROOT/.." status --porcelain -- work/client | head -15; exit 3
fi
SRC=$ROOT/client; OUT=${WEB_OUT:-$ROOT/web-out}
rm -rf "$OUT"; mkdir -p "$OUT"
# Chép (theo symlink) — bỏ phần chỉ dành cho bản native.
rsync -aL --delete --exclude 'frameworks/runtime-src' --exclude '*.map' --exclude 'res_vn' "$SRC/" "$OUT/"
H=$WEB_HOST
# res_vn/: web vẫn đọc vài tệp ở đây (ConfigData.json, landing/ui.plist, font/) nhưng nó là bản trùng của res/
# (cùng trỏ decoded/res_vn/res, res_vn/res -> res). Mục trùng ⇒ liên kết TƯƠNG ĐỐI ../res/<mục>; mục riêng ⇒ chép.
mkdir -p "$OUT/res_vn"
for e in "$SRC"/res_vn/* "$SRC"/res_vn/.[!.]*; do
  [ -e "$e" ] || continue; b=$(basename "$e")
  if [ "$b" = res ]; then ln -s ../res "$OUT/res_vn/res"; continue; fi
  if [ -e "$SRC/res/$b" ] && [ "$(readlink -f "$e")" = "$(readlink -f "$SRC/res/$b")" ]; then ln -s "../res/$b" "$OUT/res_vn/$b"
  else rsync -aL "$e" "$OUT/res_vn/"; fi
done
sub() { # sub <file> <perl-regex-replace>
  perl -0pi -e "$2" "$1"; }
for f in "$OUT/main.js" "$OUT/src/mainCtrl/Cache.js" "$OUT/src/mainCtrl/Game.js"; do
  perl -0pi -e "s#\"http://127\.0\.0\.1:8899#(location.protocol+\"//$H#g; s#(\(location\.protocol\+\"//$H[^\"]*\")#\$1)#g; s#127\.0\.0\.1:8899#$H#g" "$f"
done
N=$OUT/src/netWork/Netty.js
sub "$N" 's#var addr = "ws://" \+ this\._svr\.serverip;#var addr = (location.protocol === "https:" ? "wss://" : "ws://") + this._svr.serverip;#'
sub "$N" "s#var url = 'http://' \\+ host#var url = location.protocol + '//' + host#"
SI=$OUT/src/netWork/ServerInfo.js
sub "$SI" "s#this\\.serverip = data\\.host \\+ \":\" \\+ data\\.port \\+#this.serverip = \"$H\" +#"
# Khử trùng: tệp thật trong res_vn/ giống hệt res/<cùng đường> (md5) ⇒ thay bằng liên kết tương đối (res_vn/character = 322 MB trùng).
python3 - "$OUT" <<'PY'
import os,sys,hashlib
out=sys.argv[1]; vn=os.path.join(out,"res_vn"); res=os.path.join(out,"res"); n=0; saved=0
def md5(p):
    h=hashlib.md5()
    with open(p,"rb") as f:
        for b in iter(lambda:f.read(1<<20),b""): h.update(b)
    return h.hexdigest()
for d,_,fs in os.walk(vn):
    for f in fs:
        p=os.path.join(d,f)
        if os.path.islink(p): continue
        r=os.path.relpath(p,vn); q=os.path.join(res,r)
        if os.path.isfile(q) and os.path.getsize(q)==os.path.getsize(p) and md5(q)==md5(p):
            saved+=os.path.getsize(p); os.remove(p); os.symlink(os.path.relpath(q,d),p); n+=1
print("build_web: khử trùng res_vn %d tệp, bớt %d MB"%(n,saved>>20))
PY
# Hiệu năng web (12/11): index.html gốc renderMode 1 = Canvas 2D (CPU, chậm trên điện thoại) + COCOS2D_DEBUG 2 (log/
# kiểm tra mỗi khung). Bản web: renderMode 0 = TỰ CHỌN (WebGL khi trình duyệt có, không thì Canvas), debug 0.
perl -pi -e 's/COCOS2D_DEBUG:\s*\d+/COCOS2D_DEBUG: 0/; s/renderMode:\s*\d+/renderMode: 0/' "$OUT/index.html"
grep -q "renderMode: 0" "$OUT/index.html" && grep -q "COCOS2D_DEBUG: 0" "$OUT/index.html" || { echo "THIẾU: index.html hiệu năng"; exit 1; }
# T192: CHỐNG CACHE TRÌNH DUYỆT — web không có Cache-Control cho code nên trình duyệt tự giữ bản JS cũ
# nhiều ngày (người dùng 14/11 deploy xong vẫn thấy bản cũ). Gắn ?v=<bản dựng> vào main.js (index.html),
# 3 tệp khởi động trong main.js và MỌI tệp trong jsFiles (src/Files.js) ⇒ mỗi lần dựng = URL mới = tải mới.
WV="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo x)-$(date +%s)"
perl -pi -e "s#src=\"main\.js\"#src=\"main.js?v=$WV\"#" "$OUT/index.html"
perl -pi -e "s#\"(src/(?:Files|InitScene|utils/Loading)\.js)\"#\"\$1?v=$WV\"#g" "$OUT/main.js"
perl -pi -e "s#^(\s*\"src/[^\"?]+\.js)\"#\$1?v=$WV\"#" "$OUT/src/Files.js"
grep -q "main.js?v=$WV" "$OUT/index.html" || { echo "THIẾU: index.html ?v"; exit 1; }
grep -q "Files.js?v=$WV" "$OUT/main.js" || { echo "THIẾU: main.js ?v"; exit 1; }
[ "$(grep -c "\.js?v=$WV" "$OUT/src/Files.js")" -gt 400 ] || { echo "THIẾU: Files.js ?v"; exit 1; }
# J440: ENGINE (frameworks/cocos2d-html5) cũng phải đổi URL mỗi bản dựng — trước đây thiếu ⇒ vá engine J435/J440
# phát xong, người chơi F5 vẫn chạy CCEGLView.js cũ từ cache (Caddy log: main.js?v mới được tải, engine không hề hỏi lại).
# CCBoot.js (index.html) + moduleConfig.json + mọi tệp module CCBoot nạp (jsList) ⇒ ?v=<bản dựng>.
perl -pi -e "s#src=\"frameworks/cocos2d-html5/CCBoot\.js\"#src=\"frameworks/cocos2d-html5/CCBoot.js?v=$WV\"#" "$OUT/index.html"
perl -pi -e "s#cc\.loader\.loadJsWithImg\(jsList, function \(err\) \{#jsList = jsList.map(function (p) { return p + \"?v=$WV\"; }); cc.loader.loadJsWithImg(jsList, function (err) {#g; s#cc\.path\.join\(engineDir, \"moduleConfig\.json\"\)#cc.path.join(engineDir, \"moduleConfig.json\") + \"?v=$WV\"#" "$OUT/frameworks/cocos2d-html5/CCBoot.js"
grep -q "CCBoot.js?v=$WV" "$OUT/index.html" || { echo "THIẾU: CCBoot ?v"; exit 1; }
[ "$(grep -c "return p + \"?v=$WV\"" "$OUT/frameworks/cocos2d-html5/CCBoot.js")" -ge 1 ] || { echo "THIẾU: engine jsList ?v"; exit 1; }
grep -q "moduleConfig.json\") + \"?v=$WV\"" "$OUT/frameworks/cocos2d-html5/CCBoot.js" || { echo "THIẾU: moduleConfig ?v"; exit 1; }
# Kiểm: mọi chỗ phải đổi đã đổi; không còn 127.0.0.1:8899.
fail=0
grep -q 'location.protocol === "https:" ? "wss://"' "$N" || { echo "THIẾU: Netty ws"; fail=1; }
grep -q "var url = location.protocol + '//' + host" "$N" || { echo "THIẾU: Netty auth"; fail=1; }
grep -q "this.serverip = \"$H\" +" "$SI" || { echo "THIẾU: ServerInfo"; fail=1; }
if grep -rln "127\.0\.0\.1:8899" "$OUT/main.js" "$OUT/src" >/dev/null; then echo "CÒN 127.0.0.1:8899:"; grep -rln "127\.0\.0\.1:8899" "$OUT/main.js" "$OUT/src"; fail=1; fi
for f in "$OUT/main.js" "$OUT/src/mainCtrl/Cache.js" "$OUT/src/mainCtrl/Game.js" "$N" "$SI"; do node --check "$f" || fail=1; done
[ $fail = 0 ] || { echo "build_web: LỖI"; exit 1; }
echo "build_web: OK → $OUT ($(du -sh "$OUT" | cut -f1), $(find "$OUT" -type f | wc -l) tệp) host=$H"
