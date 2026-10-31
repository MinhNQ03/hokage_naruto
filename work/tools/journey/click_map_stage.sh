#!/bin/bash
# Bấm CHUỘT THẬT vào nút ải trên bản đồ cốt truyện: node có `tab` = chapter id (world→CSS 1136x661).
#   bash work/tools/journey/click_map_stage.sh [port] [chapter_id]   # không có id → ải đang mở kế tiếp
P=${1:-9333}; CID=${2:-0}
JS='(function(){var want='$CID';var now=(window.gameMap&&gameMap.chapterNow)||0;var hits=[];function walk(n){if(!n)return;if(n.tab&&n.isVisible&&n.isVisible()){if(want?n.tab==want:n.tab==now)hits.push(n);}if(n.children)for(var i=0;i<n.children.length;i++)walk(n.children[i]);}walk(cc.director.getRunningScene());var cv=document.getElementById("gameCanvas");var vp=cc.view.getViewPortRect();var sx=cc.view.getScaleX(),sy=cc.view.getScaleY();var r=cv.getBoundingClientRect();return hits.map(function(n){var w=n.convertToWorldSpace(cc.p(n.width/2,n.height/2));var px=w.x*sx+vp.x,py=cv.height-(w.y*sy+vp.y);return [n.tab,Math.round(r.left+px*r.width/cv.width),Math.round(r.top+py*r.height/cv.height)];});})()'
R=$(curl -s -G "http://127.0.0.1:$P/eval" --data-urlencode "js=$JS")
COORD=$(echo "$R" | python3 -c "
import json,sys,re
m=re.search(r'\"value\":(\[.*?\])(,|\})', sys.stdin.read())
try: v=json.loads(m.group(1))
except Exception: v=[]
print(f'{v[0][1]} {v[0][2]}' if v else '')
")
[ -z "$COORD" ] && { echo "not-found: $R"; exit 1; }
set -- $COORD
curl -s "http://127.0.0.1:$P/click?x=$1&y=$2" > /dev/null
echo "clicked stage node $1,$2"
