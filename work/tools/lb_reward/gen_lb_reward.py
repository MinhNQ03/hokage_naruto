#!/usr/bin/env python3
# T185: GIF -> sprite sheet + plist cho khung/avatar động quà BXH tuần. Chạy: python3 -I work/tools/lb_reward/gen_lb_reward.py
# Sinh client/res/lb_reward/{lb_frames,lb_avatars}.{png,plist} + lb_glow.png (alpha từ độ sáng của fire_glow.png).
import os, plistlib
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, '..', 'reports', 'T185', 'ref')
OUT = os.path.join(HERE, '..', '..', 'client', 'res', 'lb_reward')
os.makedirs(OUT, exist_ok=True)

def gif_frames(name):
    im = Image.open(os.path.join(REF, name)); out = []
    for i in range(im.n_frames):
        im.seek(i); out.append(im.convert('RGBA'))
    return out

def pack(tiles, cols, sheet_name):
    w = max(t[1].width for t in tiles); h = max(t[1].height for t in tiles); pad = 2
    rows = (len(tiles) + cols - 1) // cols
    W, H = cols * (w + pad) + pad, rows * (h + pad) + pad
    sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0)); frames = {}
    for n, (name, im) in enumerate(tiles):
        x, y = pad + (n % cols) * (w + pad), pad + (n // cols) * (h + pad)
        sheet.paste(im, (x, y))
        tw, th = im.size
        frames[name] = {'aliases': [], 'spriteOffset': '{0,0}', 'spriteSize': '{%d,%d}' % (tw, th),
                        'spriteSourceSize': '{%d,%d}' % (tw, th),
                        'textureRect': '{{%d,%d},{%d,%d}}' % (x, y, tw, th), 'textureRotated': False}
    sheet.save(os.path.join(OUT, sheet_name + '.png'), optimize=True)
    meta = {'format': 3, 'pixelFormat': 'RGBA8888', 'premultiplyAlpha': False,
            'realTextureFileName': sheet_name + '.png', 'size': '{%d,%d}' % (W, H), 'textureFileName': sheet_name + '.png'}
    with open(os.path.join(OUT, sheet_name + '.plist'), 'wb') as fh:
        plistlib.dump({'frames': frames, 'metadata': meta}, fh, sort_keys=True)
    print(sheet_name, W, H, len(tiles))

def hole_center(im, thr=20):
    return hole_center_thr(im, thr)

def hole_center_thr(im, thr):
    """Tâm LỖ khung (vùng trong suốt nối với tâm ảnh, tìm bằng loang) — avatar phải nằm đúng tâm này."""
    a = im.split()[3]; w, h = im.size; px = a.load()
    seen = set(); st = [(w // 2, h // 2)]
    if px[w // 2, h // 2] > thr:
        raise SystemExit('tâm ảnh không nằm trong lỗ')
    x0 = y0 = 10 ** 9; x1 = y1 = -1
    while st:
        x, y = st.pop()
        if (x, y) in seen or x < 0 or y < 0 or x >= w or y >= h or px[x, y] > thr: continue
        seen.add((x, y)); x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y)
        st += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return (x0 + x1) / 2.0, (y0 + y1) / 2.0

def center_hole(im, cx, cy):
    """Đệm trong suốt để tâm lỗ trùng tâm ô (sprite vẽ ở tâm avatar)."""
    w, h = im.size
    W = int(round(2 * max(cx, w - cx))); H = int(round(2 * max(cy, h - cy)))
    cv = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    cv.paste(im, (int(round(W / 2.0 - cx)), int(round(H / 2.0 - cy))))
    return cv

# Khung TOP NẠP: 12 khung 100 ms, cắt vừa bbox hợp, thu 0.75, đệm cho tâm lỗ == tâm ô
nap = gif_frames('frame_top_nap.gif')
bb = None
for f in nap:
    b = f.split()[3].getbbox(); bb = b if bb is None else (min(bb[0], b[0]), min(bb[1], b[1]), max(bb[2], b[2]), max(bb[3], b[3]))
nap = [f.crop(bb) for f in nap]; s = 0.75
nap = [f.resize((round(f.width * s), round(f.height * s)), Image.LANCZOS) for f in nap]
hx, hy = hole_center(nap[0])
nap = [center_hole(f, hx, hy) for f in nap]
tiles = [('lbf_nap_%02d.png' % i, f) for i, f in enumerate(nap)]
pack(tiles, 4, 'lb_frames')
# Ảnh nguồn frame_top_server.gif: 9 khung GIF xếp 3x3 (512x341) ghép lại thành 3 CỘT cao 1023, mỗi cột là 4 ô 512x~256
# chồng dọc: ô 0,1 = khung "TOP SERVER" (lửa lớn dần), ô 2,3 = avatar Itachi. Thứ tự trạng thái = hàng trước cột sau.
_g = Image.open(os.path.join(REF, 'frame_top_server.gif'))
big = Image.new('RGBA', (1536, 1023), (0, 0, 0, 0))
for i in range(9):
    _g.seek(i); big.alpha_composite(_g.convert('RGBA'), ((i % 3) * 512, (i // 3) * 341))
def tile(c, k):
    y0 = int(round(k * 1023 / 4.0)); y1 = int(round((k + 1) * 1023 / 4.0))
    return big.crop((c * 512, y0, (c + 1) * 512, y1))
ring_src = [tile(c, k) for k in (0, 1) for c in range(3)]
itachi_src = [tile(c, k) for k in (2, 3) for c in range(3)]

def tight(im):
    return im.crop(im.split()[3].point(lambda v: 255 if v > 20 else 0).getbbox())

# Khung TOP SERVER: 6 trạng thái, cùng tỉ lệ, canh theo tâm lỗ rồi đệm cùng cỡ ⇒ không giật
rs = 0.5
rings = []
for t in ring_src:
    t = tight(t); t = t.resize((round(t.width * rs), round(t.height * rs)), Image.LANCZOS)
    # lỗ: vùng trong ngưỡng alpha<=120 nối với tâm (khung sau có sương trắng mỏng trong lỗ)
    a = t.split()[3].point(lambda v: 0 if v > 120 else 0)   # chỉ để giữ kích thước
    try:
        cx, cy = hole_center_thr(t, 120)
    except SystemExit:
        cx, cy = t.width / 2.0, t.height / 2.0
    rings.append((t, cx, cy))
L = max(c for _, c, _ in rings); R = max(t.width - c for t, c, _ in rings)
T = max(c for _, _, c in rings); B = max(t.height - c for t, _, c in rings)
cw, ch = int(round(L + R)), int(round(T + B))
srv_tiles = []
for i, (t, cx, cy) in enumerate(rings):
    cv = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    cv.alpha_composite(t, (int(round(L - cx)), int(round(T - cy))))
    srv_tiles.append(('lbf_srv_%02d.png' % i, cv))
pack(srv_tiles, 3, 'lb_srv')

def fit120(t):
    """Cắt đúng ô vuông có khung đỏ-đen của Itachi (bỏ viền xám rách + quạ thò ra), bo góc, 120x120."""
    w, h = t.size; px = t.load()
    def solid(x, y):
        r, g, b, a = px[x, y]
        return a > 200 and not (min(r, g, b) > 150 and max(r, g, b) - min(r, g, b) < 40)
    cols = [sum(1 for y in range(h) if solid(x, y)) for x in range(w)]
    rows = [sum(1 for x in range(w) if solid(x, y)) for y in range(h)]
    cm, rm = max(cols), max(rows)
    xs = [x for x in range(w) if cols[x] >= 0.62 * cm]; ys = [y for y in range(h) if rows[y] >= 0.62 * rm]
    x0, x1, y0, y1 = xs[0], xs[-1] + 1, ys[0], ys[-1] + 1
    side = max(x1 - x0, y1 - y0); cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    box = (int(cx - side / 2.0), int(cy - side / 2.0), int(cx + side / 2.0), int(cy + side / 2.0))
    sq = t.crop(box).resize((120, 120), Image.LANCZOS)
    from PIL import ImageDraw
    m = Image.new('L', (480, 480), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 479, 479), radius=44, fill=255)
    sq.putalpha(m.resize((120, 120), Image.LANCZOS))
    return sq
itachi = [fit120(t) for t in itachi_src]

# Avatar động 12 khung, 120x120
av = []
for nm in ('naruto', 'sasuke'):
    for i, f in enumerate(gif_frames('avatar_%s.gif' % nm)):
        av.append(('lba_%s_%02d.png' % (nm, i), f.resize((120, 120), Image.LANCZOS)))
for i, f in enumerate(itachi):
    av.append(('lba_itachi_%02d.png' % i, f))
pack(av, 6, 'lb_avatars')
# Lớp lửa: nền xám ⇒ alpha theo độ sáng
g = Image.open(os.path.join(REF, 'fire_glow.png')).convert('RGB').resize((256, 256), Image.LANCZOS)
px = g.load(); out = Image.new('RGBA', g.size)
for y in range(256):
    for x in range(256):
        r, gg, b = px[x, y]; m = max(r, gg, b)
        sat = (m - min(r, gg, b)) / max(m, 1)          # nền xám ít bão hoà, lửa cam bão hoà ⇒ bỏ nền
        a = max(0, min(255, int((m - 110) * 255 / 145 * min(1.0, sat * 2.5))))
        out.putpixel((x, y), (r, gg, b, a))
out.save(os.path.join(OUT, 'lb_glow.png'), optimize=True)
print('ok', nap[0].size, (cw, ch))
