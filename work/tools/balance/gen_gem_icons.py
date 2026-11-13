#!/usr/bin/env python3
# Sinh 6 icon đá cấp 9/10 còn thiếu (40409/40410/40509/40510/40609/40610) từ equip_40109/40110 đổi tông màu,
# ghép atlas res/gem_new/gem_new.{png,plist}. Chạy: python3 -I work/tools/balance/gen_gem_icons.py
import plistlib, re, os, colorsys
import math
from PIL import Image
RES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'client', 'res')
OUT = os.path.join(RES, 'gem_new')
pl = plistlib.load(open(os.path.join(RES, 'equip.plist'), 'rb'))['frames']
atlas = Image.open(os.path.join(RES, 'equip.png')).convert('RGBA')

def frame(name):
    f = pl[name]
    x, y, w, h = [int(v) for v in re.findall(r'-?\d+', f['textureRect'])]
    t = atlas.crop((x, y, x + (h if f['textureRotated'] else w), y + (w if f['textureRotated'] else h)))
    return t.rotate(90, expand=True) if f['textureRotated'] else t

def stats(img):
    sx = sy = ss = 0.0; n = 0
    for r, g, b, a in img.getdata():
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if a > 127 and s > 0.15 and v > 0.2:
            sx += math.cos(h * 2 * math.pi); sy += math.sin(h * 2 * math.pi); ss += s; n += 1
    return (math.atan2(sy, sx) / (2 * math.pi)) % 1.0, ss / max(n, 1)

def recolor(img, src, dst):
    k = dst[1] / max(src[1], 1e-6); out = []
    for r, g, b, a in img.getdata():
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        R, G, B = colorsys.hsv_to_rgb((h + dst[0] - src[0]) % 1.0, min(1.0, s * k), v)
        out.append((int(R * 255 + .5), int(G * 255 + .5), int(B * 255 + .5), a))
    im = Image.new('RGBA', img.size); im.putdata(out); return im

src_stat = stats(frame('equip_40109.jpg'))
tiles = []
for fam in (404, 405, 406):
    dst = stats(frame('equip_%d08.jpg' % fam))
    for lv, base in ((9, 'equip_40109.jpg'), (10, 'equip_40110.jpg')):
        tiles.append(('equip_%d%02d.jpg' % (fam, lv), recolor(frame(base), src_stat, dst)))
size = tiles[0][1].size
W, H, pad = 3 * (size[0] + 2) + 1, 2 * (size[1] + 2) + 1, 1
sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))
frames = {}
for n, (name, im) in enumerate(tiles):
    x, y = pad + (n // 2) * (size[0] + 2), pad + (n % 2) * (size[1] + 2)
    sheet.paste(im, (x, y))
    frames[name] = {'aliases': [], 'spriteOffset': '{0,0}', 'spriteSize': '{%d,%d}' % size,
                    'spriteSourceSize': '{%d,%d}' % size,
                    'textureRect': '{{%d,%d},{%d,%d}}' % (x, y, size[0], size[1]), 'textureRotated': False}
sheet.save(os.path.join(OUT, 'gem_new.png'), optimize=True)
meta = {'format': 3, 'pixelFormat': 'RGBA8888', 'premultiplyAlpha': False, 'realTextureFileName': 'gem_new.png',
        'size': '{%d,%d}' % (W, H), 'textureFileName': 'gem_new.png'}
with open(os.path.join(OUT, 'gem_new.plist'), 'wb') as fh:
    plistlib.dump({'frames': frames, 'metadata': meta}, fh, sort_keys=True)
print('ok', len(frames), size, W, H)
