#!/usr/bin/env python3
# J451: sinh DragonBonesNode.BIG = atlas PNG >= 2048 (đọc header, không giải nén) trong res_vn/res/{character,season/*}.
# Chạy lại khi thêm model/ảnh lớn: python3 work/tools/perf/gen_big_atlas.py  (ảnh thiếu trong danh sách vẫn chạy đường đọc lại cũ).
import glob, struct, os, re, sys
W = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
root = os.path.join(W, 'client/res_vn/res')
big = []
for f in sorted(glob.glob(root + '/character/texture_*.png') + glob.glob(root + '/season/*/texture_*.png')):
    with open(f, 'rb') as h: b = h.read(24)
    if b[:8] != b'\x89PNG\r\n\x1a\n': continue
    w, hh = struct.unpack('>II', b[16:24])
    if w >= 2048 or hh >= 2048: big.append(os.path.relpath(f, root)[:-4])
js = os.path.join(W, 'client/src/modules/battle/DragonBonesNode.js')
s = open(js, encoding='utf8').read()
line = 'DragonBonesNode.BIG = "' + "|".join(big) + '".split("|").reduce(function (o, k) { o[k] = 1; return o; }, {});'
new, n = re.subn(r'(// BIG-ATLAS-BEGIN\n)(?:.*?\n)?(// BIG-ATLAS-END)', lambda m: m.group(1) + line + '\n' + m.group(2), s, flags=re.S)
if not n: sys.exit('thiếu marker BIG-ATLAS trong DragonBonesNode.js')
open(js, 'w', encoding='utf8').write(new)
print('BIG atlas:', len(big))
