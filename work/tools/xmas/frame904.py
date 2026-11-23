#!/usr/bin/env python3
"""J366: khung động 904 "Khung Băng Vương": frame_904.png (Gemini, nền + lỗ hồng tím) -> xoá ✦ -> key -> 9 khung lấp lánh
+ 9 bản mini -> thêm vào client/res/lb_reward/lb_srv.{png,plist} (giữ nguyên các tile cũ, đọc lại từ sheet).
Chạy: python3 -I work/tools/xmas/frame904.py [ảnh] [--preview file.png]"""
import os, sys, plistlib, math, random
from PIL import Image, ImageFilter, ImageChops
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'client', 'res', 'lb_reward')
SRC = os.path.expanduser('~/Pictures/xmas_gemini/frame_904.png')
AV, MARGIN, N = 100, 2, 9
args = [a for a in sys.argv[1:] if not a.startswith('--')]
if args and not (len(sys.argv) > 2 and sys.argv[sys.argv.index(args[0]) - 1] == '--preview'): SRC = args[0]
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None

def bgcolor(im):
    w, h = im.size; pts = []
    for (x0, y0) in ((0, 0), (w - 10, 0), (0, h - 10)):
        for y in range(y0, y0 + 10):
            for x in range(x0, x0 + 10): pts.append(im.getpixel((x, y))[:3])
    return tuple(sorted(p[i] for p in pts)[len(pts) // 2] for i in range(3))

def key(im, M):   # trộn ngược P = a*C + (1-a)*M (như import_gemini.key)
    im = im.convert('RGBA'); px = im.load(); w, h = im.size
    dr, db = max(1, M[0] - M[1]), max(1, M[2] - M[1])
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            m = min((r - g) / dr, (b - g) / db)
            if m <= 0.08: continue
            if m >= 0.88: px[x, y] = (0, 0, 0, 0); continue
            a = 1.0 - m
            px[x, y] = tuple(max(0, min(255, round((v - m * M[i]) / a))) for i, v in enumerate((r, g, b))) + (round(a * 255),)
    return im

def hole_box(im, thr=20):
    a = im.split()[3]; w, h = im.size; px = a.load(); seen = set(); st = [(w // 2, h // 2)]
    x0 = y0 = 10 ** 9; x1 = y1 = -1
    while st:
        x, y = st.pop()
        if (x, y) in seen or x < 0 or y < 0 or x >= w or y >= h or px[x, y] > thr: continue
        seen.add((x, y)); x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y)
        st += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return x0, y0, x1, y1
def hole_wh(im):
    b = hole_box(im); return b[2] - b[0] + 1, b[3] - b[1] + 1

def mini(im, pad=8, ring=5):   # y hệt gen_lb_reward.mini
    x0, y0, x1, y1 = hole_box(im)
    c = im.crop((x0 - pad, y0 - pad, x1 + 1 + pad, y1 + 1 + pad))
    hw, hh = x1 - x0 + 1, y1 - y0 + 1; k = float(ring) / pad
    return c.resize((int(round(hw * (AV / float(hw)) + 2 * pad * (AV / float(hw)) * k)),
                     int(round(hh * (AV / float(hh)) + 2 * pad * (AV / float(hh)) * k))), Image.LANCZOS)

def shimmer(base, k):
    """Vệt sáng chéo quét qua khung + vài đốm lấp lánh; chỉ cộng sáng lên pixel khung (giữ alpha)."""
    w, h = base.size; a = base.getchannel('A')
    t = k / float(N)   # 0..1 tuần hoàn
    pos = -0.3 + 1.6 * t
    band = Image.new('L', (w, h)); bp = band.load()
    for y in range(h):
        for x in range(w):
            d = ((x / float(w)) * 0.6 + (y / float(h)) * 0.4) - pos
            bp[x, y] = int(150 * math.exp(-(d / 0.07) ** 2))
    spark = Image.new('L', (w, h), 0); sp = spark.load(); rnd = random.Random(904)
    for s in range(14):
        cx, cy = rnd.randrange(w), rnd.randrange(h); ph = rnd.random()
        v = max(0.0, math.sin(2 * math.pi * (t + ph))) ** 6
        r = rnd.choice((2, 3, 4))
        for dx in range(-r * 3, r * 3 + 1):
            for dy in range(-r * 3, r * 3 + 1):
                if abs(dx) <= 1 or abs(dy) <= 1 or abs(dx) == abs(dy) and abs(dx) <= r:   # chữ thập
                    x, y = cx + dx, cy + dy
                    if 0 <= x < w and 0 <= y < h:
                        f = max(0.0, 1 - math.hypot(dx, dy) / (r * 3))
                        sp[x, y] = min(255, sp[x, y] + int(255 * v * f))
    glow = ImageChops.add(band, spark).filter(ImageFilter.GaussianBlur(0.7))
    glow = ImageChops.multiply(glow, a.point(lambda v: 255 if v > 40 else 0))
    rgb = base.convert('RGB'); white = Image.new('RGB', (w, h), (225, 245, 255))
    out = Image.composite(white, rgb, glow.point(lambda v: int(v * 0.75)))
    out = Image.blend(rgb, out, 1.0); out.putalpha(a)
    return out

def main():
    im = Image.open(SRC).convert('RGB'); w, h = im.size
    M = bgcolor(im)
    # ✦ Gemini ở góc dưới phải: sơn lại bằng màu nền trước khi key
    from PIL import ImageDraw
    ImageDraw.Draw(im).rectangle((int(w * 0.88), int(h * 0.88), w, h), fill=M)
    k = key(im, M)
    a = k.getchannel('A').point(lambda v: 255 if v > 128 else 0)
    bb = a.getbbox(); k = k.crop(bb)
    hw, hh = hole_wh(k)
    s = max((AV + MARGIN) / float(hw), (AV + MARGIN) / float(hh))
    for _ in range(4):
        t = k.resize((int(round(k.width * s)), int(round(k.height * s))), Image.LANCZOS)
        m = min(hole_wh(t))
        if m >= AV + MARGIN: break
        s *= (AV + MARGIN + 1) / float(m)
    x0, y0, x1, y1 = hole_box(t); hx, hy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    print('size', t.size, 'hole', hole_wh(t), 'off', [round(hx - t.width / 2.0, 1), round(t.height / 2.0 - hy, 1)])
    frames = [shimmer(t, i) for i in range(N)]
    new = [('lbf_ice_%02d.png' % i, f) for i, f in enumerate(frames)] + [('lbm_ice_%02d.png' % i, mini(f)) for i, f in enumerate(frames)]
    # đọc lại các tile cũ của lb_srv
    pl = plistlib.load(open(os.path.join(OUT, 'lb_srv.plist'), 'rb')); sheet = Image.open(os.path.join(OUT, 'lb_srv.png')).convert('RGBA')
    tiles = []
    for name in sorted(pl['frames'], key=lambda n: (pl['frames'][n]['textureRect'])):
        pass
    order = []
    for name, fr in pl['frames'].items():
        if name.startswith(('lbf_ice_', 'lbm_ice_')): continue
        nums = [int(v) for v in fr['textureRect'].replace('{', ' ').replace('}', ' ').replace(',', ' ').split()]
        order.append((nums[1] // 1 and (nums[1], nums[0]), name, sheet.crop((nums[0], nums[1], nums[0] + nums[2], nums[1] + nums[3]))))
    order.sort(key=lambda o: o[0])
    tiles = [(n, i) for _, n, i in order] + new
    cols = 3; tw = max(i.width for _, i in tiles); th = max(i.height for _, i in tiles); pad = 2
    rows = (len(tiles) + cols - 1) // cols; W, H = cols * (tw + pad) + pad, rows * (th + pad) + pad
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0)); fr = {}
    for n, (name, ti) in enumerate(tiles):
        x, y = pad + (n % cols) * (tw + pad), pad + (n // cols) * (th + pad)
        out.paste(ti, (x, y)); w2, h2 = ti.size
        fr[name] = {'aliases': [], 'spriteOffset': '{0,0}', 'spriteSize': '{%d,%d}' % (w2, h2), 'spriteSourceSize': '{%d,%d}' % (w2, h2),
                    'textureRect': '{{%d,%d},{%d,%d}}' % (x, y, w2, h2), 'textureRotated': False}
    out.save(os.path.join(OUT, 'lb_srv.png'), optimize=True)
    meta = {'format': 3, 'pixelFormat': 'RGBA8888', 'premultiplyAlpha': False, 'realTextureFileName': 'lb_srv.png', 'size': '{%d,%d}' % (W, H), 'textureFileName': 'lb_srv.png'}
    with open(os.path.join(OUT, 'lb_srv.plist'), 'wb') as f: plistlib.dump({'frames': fr, 'metadata': meta}, f, sort_keys=True)
    print('lb_srv', W, H, len(tiles))
    if PREVIEW:
        cs = Image.new('RGBA', (N * 250, 330 + 130), (20, 22, 34, 255))
        for i, (f, (_, mi)) in enumerate(zip(frames, new[N:])):
            cs.alpha_composite(f.resize((240, int(240 * f.height / f.width))), (i * 250, 0)); cs.alpha_composite(mi, (i * 250, 330))
        cs.convert('RGB').save(PREVIEW)
main()
