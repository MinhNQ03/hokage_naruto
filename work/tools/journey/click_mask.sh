#!/bin/bash
# Bấm CHUỘT THẬT vào giữa "cửa sổ" của lớp hướng dẫn (MaskLayer._window) — toạ độ CSS 1136x661.
# Lớp mask chặn mọi chỗ khác nên bấm theo bàn tay vẽ trên ảnh có thể trượt; đọc thẳng _window của mask.
#   bash work/tools/journey/click_mask.sh [port]
P=${1:-9333}
JS='(function(){var out=null;function walk(n){if(!n||out)return;if(n._window&&n._window.width>0&&n.isVisible&&n.isVisible()){out=n._window;}if(n.children)for(var i=0;i<n.children.length;i++)walk(n.children[i]);}walk(cc.director.getRunningScene());if(!out)return null;var cv=document.getElementById("gameCanvas");var vp=cc.view.getViewPortRect();var sx=cc.view.getScaleX(),sy=cc.view.getScaleY();var cx=out.x+out.width/2,cy=out.y+out.height/2;var px=cx*sx+vp.x,py=cv.height-(cy*sy+vp.y);var r=cv.getBoundingClientRect();return [Math.round(r.left+px*r.width/cv.width),Math.round(r.top+py*r.height/cv.height)];})()'
R=$(curl -s -G "http://127.0.0.1:$P/eval" --data-urlencode "js=$JS")
echo "mask center: $R"
COORD=$(echo "$R" | sed -En 's/.*"value":\[([0-9]+),([0-9]+)\].*/\1 \2/p')
[ -z "$COORD" ] && { echo "no-mask"; exit 1; }
set -- $COORD
curl -s "http://127.0.0.1:$P/click?x=$1&y=$2" > /dev/null
echo "clicked $1,$2"
