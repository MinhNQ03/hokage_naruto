#!/usr/bin/env python3
"""J366: nhận ảnh Gemini từ ~/Pictures/xmas_gemini/ ⇒ xoá nền hồng tím (#FF00FF) ⇒ thu đúng cỡ ⇒ client/res/xmas/.
Chạy: python3 -I work/tools/xmas/import_gemini.py [thư_mục]"""
import os, sys
from PIL import Image
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/Pictures/xmas_gemini')
OUT = os.path.join(os.path.dirname(__file__), '../../client/res/xmas')
SIZE = {'hub_bg': (1024, 576), 'panel9': (300, 200), 'btn_red': (220, 64), 'btn_gold': (220, 64), 'btn_gray': (220, 64),
  'tab_on': (180, 58), 'tab_off': (180, 58), 'cell_lock': (120, 140), 'cell_ready': (120, 140), 'cell_done': (120, 140),
  'cell_big_lock': (120, 140), 'cell_big_ready': (120, 140), 'cell_big_done': (120, 140), 'showcase': (360, 300),
  'rays': (256, 256), 'pack_red': (186, 220), 'pack_green': (186, 220), 'pack_blue': (186, 220), 'pack_gold': (186, 220),
  'mascot': (300, 400), 'icon_lang': (100, 100), 'cur_sock': (80, 80), 'cur_choco': (80, 80), 'bar_bg': (600, 30), 'bar_fill': (600, 30)}
def key(im):
    im = im.convert('RGBA'); px = im.load(); w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            d = max(abs(r - 255), g, abs(b - 255))          # khoảng cách tới #FF00FF
            if d < 60: px[x, y] = (r, g, b, 0)
            elif d < 120 and r > g + 60 and b > g + 60:      # viền nhiễm hồng ⇒ mờ dần + khử màu hồng
                px[x, y] = (min(r, g + 90), g, min(b, g + 90), int(255 * (d - 60) / 60))
    bbox = im.getbbox()
    return im.crop(bbox) if bbox else im
for f in sorted(os.listdir(SRC)):
    name, ext = os.path.splitext(f)
    if name not in SIZE: print('BỎ QUA (tên lạ):', f); continue
    im = Image.open(os.path.join(SRC, f))
    W, H = SIZE[name]
    if name == 'hub_bg':
        im = im.convert('RGB'); s = max(W / im.width, H / im.height)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        l, t = (im.width - W) // 2, (im.height - H) // 2
        im.crop((l, t, l + W, t + H)).save(os.path.join(OUT, 'hub_bg.jpg'), quality=86); print('OK hub_bg.jpg'); continue
    im = key(im).resize((W, H), Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.png'), optimize=True); print('OK', name + '.png', (W, H))
