# helper: source this. shot NAME | click X Y | lg
# Cổng player lấy từ PLAYER_PORT (mặc định 9333) — nhiều job chạy song song, mỗi job một cổng.
PP="${PLAYER_PORT:-9333}"
P="/home/minhnq03/Downloads/game ninja tự làm/work/tools/playtest"
enc() { python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$1"; }
shot() { curl -s "http://127.0.0.1:${PP}/shot?path=$(enc "$P/$1.png")" >/dev/null; echo "$P/$1.png"; }
click() { curl -s "http://127.0.0.1:${PP}/click?x=$1&y=$2" >/dev/null; }
lg() { curl -s "http://127.0.0.1:${PP}/log"; echo; }
drag() { curl -s "http://127.0.0.1:${PP}/drag?x1=$1&y1=$2&x2=$3&y2=$4" >/dev/null; }
