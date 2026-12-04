#!/bin/bash
# wd_check.sh — MỘT lệnh kiểm tính năng trên Waydroid (app vn.hokagenaruto.hf2, mock :33900, schema n39).
#   bash tools/native/wd_check.sh [--fresh] [--reacc] [--hotfix] [--tunables k=v,k=v] [--skin hero:skin] [--tap tên:x,y[:giây]]... [--preset xmas|arena|tree]
# Vì sao: mỗi lần test Waydroid lại dò lại các bước (waydroid.sh up XOÁ schema; login bằng tay; lớp đè cũ dính; tunables qua
# admin API...). Script này gói đúng các bước đã chạy được:
#   1 tunables (ghi thẳng server_tunables, nhận giá trị today/+30d = ngày game, reset 05:00)   ~1s
#   2 tài khoản wdtest/wdpass123 (fixture nếu chưa có; --skin cấp+mặc skin)                    ~10s lần đầu
#   3 mock chạy lại KHÔNG xoá dữ liệu (chỉ --fresh mới dựng lại schema)                        ~5s
#   4 --hotfix: waydroid.sh hotfix + pm clear app (lớp đè cũ dính)                              ~30s
#   5 mở app, tự cấp quyền, tự xử Xác nhận tải / đăng nhập wdtest / Vào game tới làng         ~40-90s (có hotfix: +40s tải)
#   6 mỗi bước chạm: chụp tools/reports/wd/<giờ>/NN_tên.png + soi logcat (SIGSEGV/FATAL = CRASH, lỗi JS = JSERR)
# Thoát: 0 = sạch, 1 = có JSERR, 2 = CRASH hoặc không vào được làng. Toạ độ cho màn 1854x1048.
set -u
HERE=$(cd "$(dirname "$0")" && pwd); W=$(cd "$HERE/../.." && pwd)
ADB=${ADB:-$HOME/.local/android/platform-tools/adb}; [ -x "$ADB" ] || ADB=adb
# Chặn bẫy 22/11 (J372): chạy wd_check trong worktree phát hành (rel70) dùng waydroid.sh/wd_login.sh CŨ ở đó
# (số bản HHMM + SLOT 21) ⇒ lớp đè "không cũ hơn" bản trong máy ⇒ kẹt Loading 0%. Công cụ native LUÔN lấy
# bản master (src client vẫn của worktree này để dựng lớp đè); thiếu dấu J368 thì dừng, không chạy mò.
MASTER_NATIVE=${MASTER_NATIVE:-$HOME/Downloads/ninja-worktrees/master/work/tools/native}
if [ -d "$MASTER_NATIVE" ] && [ "$(cd "$MASTER_NATIVE" && pwd)" != "$HERE" ]; then
  for f in waydroid.sh wd_login.sh wd_remock.sh wd_shot.sh wd_check.sh; do
    [ -f "$MASTER_NATIVE/$f" ] || continue
    cmp -s "$MASTER_NATIVE/$f" "$HERE/$f" || { cp "$MASTER_NATIVE/$f" "$HERE/$f"; echo "[wd_check] đồng bộ $f từ master (bản ở đây cũ)"; }
  done
fi
grep -q 'date +%s) / 60' "$HERE/waydroid.sh" && grep -q 'force-stop' "$HERE/wd_login.sh" && grep -q 'SLOT=${SLOT:-39}' "$HERE/waydroid.sh" \
  || { echo "[wd_check] DỪNG: waydroid.sh/wd_login.sh thiếu bản sửa J368 (số bản phút-epoch, force-stop, SLOT 39) ⇒ sẽ kẹt Loading 0%"; exit 2; }
APP=vn.hokagenaruto.hf2; USER_=${WD_USER:-wdtest}; PASS_=${WD_PASS:-wdpass123}; SCHEMA=n39; MOCK=33900; OUT=/tmp/j209-native
# J398: /tmp bị xoá khi khởi động lại máy ⇒ thiếu OUT thì mock không ghi được pid/log, không chạy ⇒ signin hỏng ⇒
# script đổi tên nhầm tài khoản wdtest. Tạo lại OUT + chép APK 1.0.7 đã phát (gói gốc để so lớp đè).
mkdir -p "$OUT"; [ -f "$OUT/hokage-naruto-1.0.7.apk" ] || cp "$HOME/Downloads/game ninja tự làm/dist/hokage-naruto-1.0.7.apk" "$OUT/" 2>/dev/null || true
FRESH=0; HOTFIX=0; TUNE=""; SKIN=""; TAPS=(); T0=$(date +%s)
while [ $# -gt 0 ]; do case "$1" in
  --fresh) FRESH=1;; --hotfix) HOTFIX=1;; --tunables) TUNE="$TUNE,$2"; shift;; --skin) SKIN="$2"; shift;;
  --tap) TAPS+=("$2"); shift;;
  --reacc) REACC=1;;   # đổi tên tài khoản cũ + tạo lại (khi dữ liệu tài khoản test hỏng/thiếu Đấu trường)
  --preset) case "$2" in
    # 23/11: tunables là upsert — khoá lượt trước để lại (xmas.min_lv=200) làm mất biểu tượng ⇒ preset ghi ĐỦ khoá của nó.
    xmas) TUNE="$TUNE,xmas.enabled=1,xmas.from=today,xmas.to=+30d,xmas.shop_end=+32d,skin.enabled=1,xmas.min_lv=10"; SKIN=${SKIN:-10190:1}
      # J425d: 7 tab bước 58 (bảng 1024×576 × 1.774, y màn = 1048 − (524 + (y_bảng − 288)·1.774)) ⇒ 226/329/432/535/637/740/843.
      TAPS+=("village:0,0:1" "xmas_icon:1063,190:4" "tab_lich:188,226" "tab_nhiemvu:188,329" "tab_tiemtat:188,432" "tab_vongquay:188,535"
             "tab_quale:188,637" "tab_duatuyet:188,740" "close:1753,65:2");;
    # J425d Cây Thông: Lễ Hội + Cây bật ⇒ tab CÂY THÔNG ⇒ Tưới ×1 (chụp giữa hoạt ảnh) ⇒ tưới tiếp ⇒ châu mốc 5 ⇒ NHẬN ⇒ Mua Nước KC ⇒ Vé ⇒ đóng.
    tree) TUNE="$TUNE,xmas.enabled=1,xmas.from=today,xmas.to=+30d,xmas.shop_end=+32d,xmas.min_lv=10,xmas_tree.enabled=1,xmas_tree.from=today,xmas_tree.to=+30d,xmas_tree.min_lv=10"
      TAPS+=("village:0,0:1" "xmas_icon:1063,190:4" "tab_caythong:188,843:5" "tuoi1_giua_hoat_anh:579,925:1" "tuoi1_xong:0,0:2"
             "tuoi1_lan2:579,925:3" "chau_moc5:821,595:2" "nhan_moc5:927,623:2" "dong_popup_moc:1484,191:1"
             "mua_nuoc:1764,226:2" "mua_100kc:1296,467:2" "dong_mua:1484,217:1" "ve_cay:1764,506:2" "dong_ve:1573,155:1" "dong_cay:1754,63:2");;
    # 23/11: tài khoản wdtest mới tạo lại ⇒ lần đầu vào Đấu trường hiện hộp "Đặt tên cho đội" che nút ⇒ KHÔNG_VÀO_TRẬN. Bấm OK (1090,368); không có hộp thì điểm này là vùng trống.
    arena) TUNE="$TUNE,skin.enabled=1"; SKIN=${SKIN:-10190:1}; ARENA_RESET=1
      TAPS+=("village:0,0:1" "dau_truong:1660,380:3" "vao_dau_truong:609,924:3" "ok_dat_ten_doi:1090,368:2" "khieu_chien:708,894:3" "nut_chien:1665,915:2"
             "ok_thieu_nguoi:1089,651:3" "tran_3s:0,0:3" "tran_6s:0,0:3" "tran_9s:0,0:0");;
    # J443: 6P Naruto 10810 phẩm 15 + thức tỉnh, thiên phú Kekkai 40811 (như id32 s1) đứng đầu đội tấn công Đấu trường ⇒
    # lượt 0 Kekkai, lượt 1 đòn chung Minato 20817 (Rasengan 30814 + hurt 1086, choáng 4,5s). Chụp dày 2 s/ảnh đầu trận.
    naruto6p) ARENA_RESET=1; NARUTO6P=1
      TAPS+=("village:0,0:1" "dau_truong:1660,380:3" "vao_dau_truong:609,924:3" "ok_dat_ten_doi:1090,368:2" "khieu_chien:708,894:3" "nut_chien:1665,915:2"
             "ok_thieu_nguoi:1089,651:1" "tran_2s:0,0:2" "tran_4s:0,0:2" "tran_6s:0,0:2" "tran_8s:0,0:2" "tran_10s:0,0:3" "tran_13s:0,0:0");;
    *) echo "preset lạ: $2"; exit 3;; esac; shift;;
  *) echo "tham số lạ: $1"; exit 3;; esac; shift; done
TS=$(date +%y%m%d_%H%M%S); DIR=$W/tools/reports/wd/$TS; mkdir -p "$DIR" /tmp/claude-1001
say(){ echo "[wd_check +$(( $(date +%s)-T0 ))s] $*"; }
# J385b: LUÔN in 1 dòng kết thúc cố định để vòng chờ (until grep …) không treo vô hạn khi thoát giữa chừng (vd "KHÔNG vào được làng" không khớp mẫu PASS/FAIL).
trap 'rc=$?; echo "[wd_check] KẾT THÚC rc=$rc (0 sạch · 1 JSERR · 2 CRASH/không vào làng)"' EXIT
# J391: session Waydroid tắt ⇒ adb "no devices" + hostip ra ".1" ⇒ cả lượt chạy vô ích. Tự bật (nohup setsid — bật từ
# shell nền không setsid thì session chết theo shell) rồi chờ adb; không lên trong 90s ⇒ dừng ngay, rc=2.
if ! waydroid status 2>/dev/null | grep -q "Session:.*RUNNING"; then
  say "session Waydroid đang tắt ⇒ bật (nohup setsid)"; nohup setsid waydroid session start >/tmp/claude-1001/wd_session.log 2>&1 </dev/null & disown
  for _i in $(seq 1 30); do waydroid status 2>/dev/null | grep -q "Session:.*RUNNING" && break; sleep 3; done
fi
waydroid status 2>/dev/null | grep -q "Session:.*RUNNING" || { say "KHÔNG bật được session Waydroid"; exit 2; }
# J426b: adb qua TCP KHÔNG tự nối lại — `wait-for-device` chờ suông nếu lần connect đầu (Android còn đang boot) hụt,
# hoặc còn bám kết nối "offline" cũ (container từng FROZEN). Lặp: đọc lại IP, ngắt kết nối offline, connect lại, ≤150 s.
# J427b: container FROZEN (cửa sổ Waydroid ẩn/không có) ⇒ adb/logcat treo. show-full-ui gỡ băng, không cần root.
if waydroid status 2>/dev/null | grep -q "Container:.*FROZEN"; then
  say "container FROZEN ⇒ show-full-ui"; nohup setsid waydroid show-full-ui >/dev/null 2>&1 </dev/null & disown
  for _j in $(seq 1 15); do waydroid status 2>/dev/null | grep -q "Container:.*RUNNING" && break; sleep 1; done
fi
_ok=0
for _i in $(seq 1 50); do
  $ADB devices 2>/dev/null | grep -q "[[:space:]]device$" && { _ok=1; break; }
  _wip=$(waydroid status 2>/dev/null | sed -n 's/^IP address:[[:space:]]*\([0-9.]*\).*/\1/p')
  if [ -n "$_wip" ]; then
    $ADB devices 2>/dev/null | grep -q "^$_wip:5555[[:space:]]*\(offline\|unauthorized\)" && $ADB disconnect "$_wip:5555" >/dev/null 2>&1
    timeout 5 $ADB connect "$_wip:5555" >/dev/null 2>&1
    # J433b (29/11): sau khi gỡ FROZEN, mạng container có thể chết (status RUNNING nhưng ping IP "No route to host")
    # ⇒ adb chờ suông 150 s. Sau ~60 s mà ping không tới: khởi động lại session MỘT lần (stop + nohup setsid start).
    if [ "$_i" = 20 ] && ! ping -c1 -W1 "$_wip" >/dev/null 2>&1; then
      say "mạng Waydroid chết (ping $_wip không tới) ⇒ khởi động lại session"
      waydroid session stop >/dev/null 2>&1; sleep 3
      nohup setsid waydroid session start >/tmp/claude-1001/wd_session.log 2>&1 </dev/null & disown
      for _k in $(seq 1 40); do waydroid status 2>/dev/null | grep -q "Session:.*RUNNING" && break; sleep 3; done
    fi
  fi
  sleep 3
done
[ "$_ok" = 1 ] || { say "adb không thấy máy Waydroid sau 150s (IP=${_wip:-?}; xem /tmp/claude-1001/wd_session.log)"; exit 2; }
say "adb nối máy Waydroid sau ~$((_i*3))s"
export PGDATABASE=ninja_test PGOPTIONS="-c search_path=$SCHEMA,public" GAME_TEST_SCHEMA=$SCHEMA
nodedb(){ ( cd "$W/server" && node -e "const cfg=require('./db/config.js');const q=(s,a)=>cfg.pool.query(s,a).then(r=>r.rows);(async()=>{$1;process.exit(0)})().catch(e=>{console.error(e.message);process.exit(9)})" ); }

# 2 mock + tài khoản
have_acc(){ nodedb "console.log((await q(\"select count(*) c from accounts where username=\$1\",['$USER_']))[0].c)" 2>/dev/null; }
hostip(){ ip=$($ADB shell ip route 2>/dev/null | sed -n 's/^default via \([0-9.]*\).*/\1/p' | head -n1)
  [ -z "$ip" ] && ip=$($ADB shell ip -4 addr show eth0 2>/dev/null | sed -n 's/.*inet \([0-9.]*\)\/.*/\1/p' | head -n1) && ip="${ip%.*}.1"
  # J391: IP hỏng (vd ".1" khi adb không thấy máy) ⇒ lấy IP host của cầu waydroid0
  echo "$ip" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' || ip=$(ip -4 addr show waydroid0 2>/dev/null | sed -n 's/.*inet \([0-9.]*\)\/.*/\1/p' | head -n1)
  printf '%s' "$ip"; }
if [ $FRESH = 1 ] || ! nodedb "await q('select 1 from accounts limit 1')" >/dev/null 2>&1; then
  say "dựng schema mới (waydroid.sh up — XOÁ dữ liệu)"; ( unset PGOPTIONS GAME_TEST_SCHEMA; bash "$HERE/waydroid.sh" up | tail -1 )
fi
# 1 tunables
if [ -n "${TUNE#,}" ]; then
  say "tunables ${TUNE#,}"; TUNE_ARG="${TUNE#,}" nodedb "
    const ymd=d=>d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate(), n=Date.now()-5*3600e3;
    for(const kv of process.env.TUNE_ARG.split(',')){const i=kv.indexOf('=');const k=kv.slice(0,i);let v=kv.slice(i+1);
      if(v==='today')v=ymd(new Date(n)); else if(/^\+\d+d?$/.test(v))v=ymd(new Date(n+parseInt(v.slice(1))*86400e3));
      await q('insert into server_tunables(server_id,key,value,reason) values(0,\$1,\$2,\$3) on conflict(server_id,key) do update set value=\$2',[k,Number(v),'wd_check']);}" \
    || { say "tunables lỗi (schema chưa có? dùng --fresh)"; }
fi

if [ "$(have_acc)" != 1 ]; then
  say "tạo $USER_ qua fixture"
  [ -f "$W/tools/click/.env.39" ] || echo '{"schema":"n39"}' > "$W/tools/click/.env.39"   # fixture đòi file này; schema n39
  nodedb "await q(\"insert into admin_users(username,pass_hash,role) select 'click_owner','x','owner' where not exists (select 1 from admin_users)\")"
  ( cd "$W" && node tools/click/fixture.js --slot 39 --user "$USER_" --pass "$PASS_" --lv 40 --gold 1e6 --stone 20000 --vip 8 --guide done \
      --name WdTest --heroes 10190 --items 10190:3000,10160:25 --arena --json 2>&1 | tail -c 150 )
fi
# J391: tài khoản test hết 5 lượt/ngày ("0/5") ⇒ bấm Khiêu chiến không vào trận ⇒ cổng FAIL oan. Đặt lại lượt + chờ.
if [ "${ARENA_RESET:-0}" = 1 ]; then say "đặt lại lượt Đấu trường cho $USER_"
  nodedb "await q(\"update characters set data=jsonb_set(jsonb_set(data,'{arena,fight_count}','0'::jsonb,true),'{misc,chargesCd}',coalesce(data->'misc'->'chargesCd','{}'::jsonb)-'arena') where account_id=(select id from accounts where username=\$1)\",['$USER_'])"; fi
if [ "${NARUTO6P:-0}" = 1 ]; then say "6P Naruto q15 + Kekkai 40811 vào đội tấn công Đấu trường của $USER_"
  nodedb "const c=(await q(\"select c.id from characters c join accounts a on a.id=c.account_id where a.username=\$1\",['$USER_']))[0].id;
    const base=(await q('select data from character_heroes where character_id=\$1 and hero_id<>10810 order by hero_id limit 1',[c]))[0].data;
    const d=Object.assign({},base,{hero_id:10810,quality:15,has_awake:1,sel_tf_skill:40811,skill_1_lv:80,skill_2_lv:80,skill_3_lv:60,skill_4_lv:40,skill_5_lv:40,skill_6_lv:75,skill_7_lv:80,skill_8_lv:60,skill_11_lv:2,skill_12_lv:1});
    await q('delete from character_heroes where character_id=\$1 and hero_id=10810',[c]);
    await q('insert into character_heroes(character_id,hero_id,data) values(\$1,10810,\$2::jsonb)',[c,JSON.stringify(d)]);
    const a=(await q('select data->\'arena\'->\'lineups\' l from characters where id=\$1',[c]))[0].l||{};
    const t=((a['1']||[[]])[0]||[]).filter(x=>x!==10810).slice(0,4); a['1']=[[10810].concat(t)];
    await q(\"update characters set data=jsonb_set(data,'{arena,lineups}',\$2::jsonb,true) where id=\$1\",[c,JSON.stringify(a)]);
    console.log('naruto6p ok char',c,'lineup',JSON.stringify(a['1']));"
fi
if [ -n "$SKIN" ]; then h=${SKIN%%:*}; s=${SKIN##*:}; say "skin $h:$s mặc cho $USER_"
  nodedb "await q(\"update characters set data=jsonb_set(data,'{misc,skins}',coalesce(data->'misc'->'skins','{}'::jsonb)||jsonb_build_object('$h',jsonb_build_object('lv',0,'owned',jsonb_build_array($s),'stars',jsonb_build_object('$s',1),'wear',$s))) where account_id=(select id from accounts where username=\$1)\",['$USER_'])"; fi
say "mock chạy lại (giữ dữ liệu)"; bash "$HERE/waydroid.sh" down >/dev/null 2>&1; sleep 1; ip=$(hostip)
# J386: mock LUÔN chạy server MASTER (dữ liệu mới = prod; server của worktree phát hành rel70 là cũ ⇒ thiếu
# hero_skins Haku…), và LUÔN có PUBLIC_HOST (thiếu IP ⇒ client nhận địa chỉ WS rỗng ⇒ "Không thể kết nối").
MOCK_SRV=${WD_MOCK_SERVER:-$HOME/Downloads/ninja-worktrees/master/work/server}; [ -f "$MOCK_SRV/index.js" ] || MOCK_SRV="$W/server"
[ -n "$ip" ] || ip=192.168.240.1
say "mock: $MOCK_SRV · PUBLIC_HOST=$ip:$MOCK"
( cd "$MOCK_SRV" && exec setsid env MOCK_PORT=$MOCK MOCK_HOST=0.0.0.0 MOCK_TEST=1 MOCK_RESET=0 PUBLIC_HOST="$ip:$MOCK" HOTFIX_DIR="$OUT/hotfix" node index.js ) >"$OUT/mock.log" 2>&1 &
echo $! > "$OUT/mock.pid"
for i in $(seq 40); do curl -sf -o /dev/null -X POST "http://127.0.0.1:$MOCK/auth?api=get_server_list" && break; sleep 0.5; done

# 4 hotfix
for p in READ_MEDIA_IMAGES READ_MEDIA_VIDEO READ_MEDIA_AUDIO READ_EXTERNAL_STORAGE WRITE_EXTERNAL_STORAGE; do $ADB shell pm grant $APP android.permission.$p >/dev/null 2>&1; done
if [ $HOTFIX = 1 ]; then say "hotfix + pm clear"; _hf=$(bash "$HERE/waydroid.sh" hotfix 2>&1) || { echo "$_hf" | tail -6; say "dựng lớp đè HỎNG — dừng (J479: không kiểm trên lớp đè cũ)"; exit 2; }; echo "$_hf" | tail -1; $ADB shell pm clear $APP >/dev/null
  for p in READ_MEDIA_IMAGES READ_MEDIA_VIDEO READ_MEDIA_AUDIO; do $ADB shell pm grant $APP android.permission.$p >/dev/null 2>&1; done; fi

# 4b đăng nhập phải được TRƯỚC khi mở app (22/11: mật khẩu wdtest bị job khác đổi ⇒ app gọi signin 76 lần, kẹt 7 phút).
signin_ok(){ curl -s --max-time 5 "http://127.0.0.1:$MOCK/auth?api=signin" -d "[\"$USER_\",\"$PASS_\"]" | grep -q '^\[' ; }
for i in $(seq 20); do curl -s --max-time 2 -o /dev/null "http://127.0.0.1:$MOCK/" && break; sleep 1; done
if [ "${REACC:-0}" = 1 ] || ! signin_ok; then
  say "signin $USER_ HỎNG ⇒ đổi tên tài khoản cũ, tạo lại bằng fixture"
  nodedb "await q(\"update accounts set username=username||'_old'||extract(epoch from now())::int where username=\$1\",['$USER_'])"
  ( cd "$W" && node tools/click/fixture.js --slot 39 --user "$USER_" --pass "$PASS_" --lv 40 --gold 1e6 --stone 20000 --vip 8 --guide done \
      --name WdTest --heroes 10190 --items 10190:3000,10160:25 --arena --json 2>&1 | tail -c 150 )
  if [ -n "$SKIN" ]; then h=${SKIN%%:*}; s=${SKIN##*:}
    nodedb "await q(\"update characters set data=jsonb_set(data,'{misc,skins}',coalesce(data->'misc'->'skins','{}'::jsonb)||jsonb_build_object('$h',jsonb_build_object('lv',0,'owned',jsonb_build_array($s),'stars',jsonb_build_object('$s',1),'wear',$s))) where account_id=(select id from accounts where username=\$1)\",['$USER_'])"; fi
  signin_ok || { say "signin vẫn HỎNG — dừng (xem $OUT/mock.log)"; exit 2; }
fi
say "signin $USER_ OK"

# 5 mở app tới làng (nhận diện bằng điểm ảnh + logcat MainScene)
# J461: bảng thông báo Android còn kéo xuống ⇒ che app, mọi chạm trượt, báo 'KHÔNG vào được làng' sau ~5 phút (1/12). Thu lại trước.
$ADB shell cmd statusbar collapse >/dev/null 2>&1 || true
# J374: hộp 'dữ liệu di động' dò ở y=622 (nền cam trên chữ); y=655 trúng chữ trắng 'Xác nhận'/'Hủy' ⇒ không nhận ra, kẹt 6 phút.
px(){ $ADB exec-out screencap -p > /tmp/claude-1001/wdc_px.png 2>/dev/null; python3 -c "
from PIL import Image; im=Image.open('/tmp/claude-1001/wdc_px.png').convert('RGB')
def o(x,y):
    r,g,b=im.getpixel((x,y)); return r>120 and r>g and b<130
print(('L' if o(1000,786) and not o(925,950) else '')+('S' if o(925,950) else '')+('D' if o(1090,622) and o(760,622) else ''))" 2>/dev/null; }
$ADB shell am force-stop $APP; $ADB logcat -c; $ADB shell am start -n $APP/org.cocos2dx.javascript.StartActivity >/dev/null
L0=$(wc -l < "$OUT/mock.log" 2>/dev/null || echo 0)   # chỉ xét log SAU lúc mở app (fixture cũng Login/Time ⇒ tưởng đã vào làng)
typed=0; in=0; say "mở app"
for i in $(seq 120); do
  tail -n +$((L0+1)) "$OUT/mock.log" 2>/dev/null | grep -q "<- Time" && { in=1; break; }   # mock nhận Time ⇒ client đã vào làng
  st=$(px)
  case "$st" in
    *L*) if [ $typed = 0 ]; then typed=1; say "đăng nhập $USER_"
           $ADB shell input tap 1070 475; sleep 1; for k in $(seq 20); do $ADB shell input keyevent 67; done; $ADB shell input text "$USER_"; $ADB shell input keyevent 4; sleep 1
           $ADB shell input tap 1070 580; sleep 1; for k in $(seq 20); do $ADB shell input keyevent 67; done; $ADB shell input text "$PASS_"; $ADB shell input keyevent 4; sleep 1; fi
         $ADB shell input tap 925 780; sleep 4;;
    *S*) $ADB shell input tap 925 950; sleep 4;;
    *D*) $ADB shell input tap 1090 655; sleep 4;;
    *) sleep 2;;
  esac
done
[ $in = 1 ] || { say "KHÔNG vào được làng"; exit 2; }
sleep 12   # chờ làng dựng xong (tuyết, icon)

# 6 chạm + chụp + soi log
CRASH=0; JSERR=0; n=0; RES=""
check(){ L=$($ADB logcat -d 2>/dev/null); $ADB logcat -c
  echo "$L" | grep -c "\[snowfx\] burst ok" >> "$DIR/snowfx.cnt"   # check() chạy trong $(…) ⇒ đếm qua file
  if echo "$L" | grep -qE "SIGSEGV|FATAL EXCEPTION|Fatal signal"; then CRASH=1; echo CRASH; return; fi
  if echo "$L" | grep "cocos2d-x debug info" | grep -qE "JS: .*(Error|Exception)|TypeError|ReferenceError|Error:"; then JSERR=1
    echo "$L" | grep "cocos2d-x debug info" | grep -E "JS: .*(Error|Exception)|TypeError|ReferenceError|Error:" | head -2 | cut -c1-200 >> "$DIR/jserr.txt"; echo JSERR; return; fi
  echo ok; }
shot(){ n=$((n+1)); f=$(printf '%02d_%s' $n "$1"); bash "$HERE/wd_shot.sh" wdc_$1 >/dev/null 2>&1; cp /tmp/claude-1001/wdc_$1.png "$DIR/$f.png" 2>/dev/null; }
$ADB logcat -c
# J390: hộp "đặt tên đội" chỉ hiện ở LẦN ĐẦU vào Đấu trường; không có hộp mà vẫn chạm 1090,368 ⇒ trúng nút "Bảng XH"
# ⇒ KHÔNG_VÀO_TRẬN giả (23/11 hỏng 3 lần). Có hộp = nền tối: điểm 1540,272 (nút "Đổi hình") r<120 (có hộp 71, không hộp 172).
dimmed(){ $ADB exec-out screencap -p > /tmp/claude-1001/wdc_dim.png 2>/dev/null; python3 -c "
from PIL import Image; im=Image.open('/tmp/claude-1001/wdc_dim.png').convert('RGB'); print(1 if im.getpixel((1540,272))[0]<120 else 0)" 2>/dev/null; }
for t in "${TAPS[@]}"; do IFS=: read -r name xy sl <<<"$t"; x=${xy%,*}; y=${xy#*,}
  if [ "$name" = ok_dat_ten_doi ] && [ "$(dimmed)" != 1 ]; then say "không có hộp đặt tên đội ⇒ bỏ chạm ok_dat_ten_doi"; RES="${RES}ok_dat_ten_doi=skip "; continue; fi
  [ "$x$y" != 00 ] && $ADB shell input tap $x $y
  # Bước "ok_thieu_nguoi" = trận bắt đầu ⇒ quay màn 10 s (bắt hiệu ứng ngắn như tuyết toé ~1 s mà ảnh 3 s/lần bỏ lỡ)
  # screenrecord không chạy trên Waydroid (file rỗng) ⇒ chụp liên tục ~0,3 s/ảnh trong 9 s
  [ "$name" = ok_thieu_nguoi ] && ( for k in $(seq -w 1 30); do $ADB exec-out screencap -p > "$DIR/burst_$k.png" 2>/dev/null; done & )
  sleep "${sl:-2.5}"; shot "$name"; r=$(check); RES="$RES$name=$r "
  [ "$r" = CRASH ] && break; done
[ ${#TAPS[@]} = 0 ] && { shot village; RES="village=$(check)"; }
# Preset có trận: phải THẬT SỰ vào trận (mock nhận lệnh *Fight*), không thì PASS giả (22/11: tài khoản mới chưa mở Đấu trường ⇒ ảnh "trận" là làng).
NOBATTLE=0; case " ${TAPS[*]} " in *tran_*) tail -n +$((L0+1)) "$OUT/mock.log" 2>/dev/null | grep -qE "<- (ArenaFight|[A-Za-z]*FightStart|BeginFight)\b" || { NOBATTLE=1; RES="$RES KHÔNG_VÀO_TRẬN"; };; esac
# 23/11 (1.0.7.105): mock nhận ArenaFight nhưng trận bị thoát ngay (app mô phỏng nốt + gửi FightReport) ⇒ ảnh "trận" là
# màn Chọn chế độ mà vẫn PASS. Dòng này chạy ngay sau ảnh 9 giây: đã có Report/Quit ⇒ trận không được xem thật.
# J391: đo bằng mốc [trace] +ms (ArenaFight/FightStart → *FightReport|Quit) thay vì "đã có Report chưa" — dòng này chạy
# SAU 30 ảnh burst nên trận 2v5 thua tự nhiên ở giây 10–12 từng bị báo oan. < 9000 ms mới là thoát sớm thật.
case " ${TAPS[*]} " in *tran_9s*) _dt=$(tail -n +$((L0+1)) "$OUT/mock.log" 2>/dev/null | awk '/^\[trace\]/{ for(i=1;i<=NF;i++) if($i ~ /^\+[0-9]+ms$/){ t=substr($i,2)+0; n=$(i+1) } if(n ~ /^(ArenaFight|[A-Za-z]*FightStart|BeginFight)$/ && !s) s=t; else if(n ~ /Fight(Report|Quit)$/ && s && !e) e=t } END{ if(s && e) print e-s }')
  [ -n "$_dt" ] && [ "$_dt" -lt 9000 ] && { NOBATTLE=1; RES="$RES TRẬN_THOÁT_SỚM(${_dt}ms)"; }; [ -n "$_dt" ] && RES="$RES trận=${_dt}ms";; esac
# Preset xmas: màn Lễ Hội phải THẬT SỰ mở (tab Đua Tuyết gửi XmasRace). 23/11: biểu tượng không hiện ⇒ chạm trúng
# icon Huyết Nguyệt bên dưới, 8 bước vẫn "ok" ⇒ PASS giả.
case " ${TAPS[*]} " in *tab_duatuyet*) tail -n +$((L0+1)) "$OUT/mock.log" 2>/dev/null | grep -q "<- XmasRace" || { NOBATTLE=1; RES="$RES KHÔNG_MỞ_LỄ_HỘI"; };; esac
if case " ${TAPS[*]} " in *ok_thieu_nguoi*) true;; *) false;; esac; then
  $ADB logcat -d 2>/dev/null | grep -c "\[snowfx\] burst ok" >> "$DIR/snowfx.cnt"; sf=$(paste -sd+ "$DIR/snowfx.cnt" | bc); say "tuyết toé chạy trên máy: $sf lần (log [snowfx])"; RES="$RES snowfx=$sf"; fi
say "KẾT QUẢ: $RES"; echo "ảnh: $DIR"
[ $NOBATTLE = 1 ] && { say "FAIL: không vào được trận / không mở được màn (xem ảnh)"; exit 2; }
[ $CRASH = 1 ] && { say "FAIL: CRASH"; exit 2; }; [ $JSERR = 1 ] && { say "FAIL: lỗi JS (xem $DIR/jserr.txt)"; exit 1; }; say "PASS"; exit 0
