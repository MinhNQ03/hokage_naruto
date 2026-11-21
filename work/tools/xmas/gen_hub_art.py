#!/usr/bin/env python3
"""J366 M3 — bộ ảnh TẠM cho màn Lễ Hội Tuyết Trắng (vẽ bằng PIL, không chép ảnh game khác).
Ảnh thật từ Gemini (docs/design/xmas/GEMINI_PROMPTS.md) thay ĐÚNG tên file trong client/res/xmas/ là xong,
code không đổi (XmasHub.SIZES giữ kích thước gốc; khác kích thước thì sửa SIZES).
Chạy: python3 -I work/tools/xmas/gen_hub_art.py"""
import os, random, math
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '../../client/res/xmas')
os.makedirs(OUT, exist_ok=True)
R = random.Random(366)
NAVY = (14, 26, 58); NAVY2 = (28, 52, 104); ICE = (188, 228, 255); GOLD = (246, 204, 104); RED = (196, 36, 48)

def vgrad(w, h, top, bot):
    im = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1)
        d.line([(0, y), (w, y)], fill=tuple(int(top[i] + (bot[i] - top[i]) * t) for i in range(3)) + (255,))
    return im

def snow(im, n, rmax, alpha=200):
    d = ImageDraw.Draw(im)
    w, h = im.size
    for _ in range(n):
        x, y, r = R.randint(0, w), R.randint(0, h), R.uniform(0.6, rmax)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, R.randint(alpha // 3, alpha)))

def flake(d, cx, cy, r, col, wd=2):
    for k in range(6):
        a = k * math.pi / 3
        x2, y2 = cx + r * math.cos(a), cy + r * math.sin(a)
        d.line([(cx, cy), (x2, y2)], fill=col, width=wd)
        for s in (0.55,):
            bx, by = cx + r * s * math.cos(a), cy + r * s * math.sin(a)
            for da in (-0.6, 0.6):
                d.line([(bx, by), (bx + r * 0.28 * math.cos(a + da), by + r * 0.28 * math.sin(a + da))], fill=col, width=wd)

def rrect(size, rad, fill, outline=None, ow=0, glow=None):
    w, h = size
    pad = 12 if glow else 0
    im = Image.new('RGBA', (w + 2 * pad, h + 2 * pad), (0, 0, 0, 0))
    if glow:
        g = Image.new('RGBA', im.size, (0, 0, 0, 0))
        ImageDraw.Draw(g).rounded_rectangle([pad, pad, pad + w - 1, pad + h - 1], rad, fill=glow)
        im = Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(7)))
    body = Image.new('RGBA', im.size, (0, 0, 0, 0))
    if isinstance(fill, tuple) and len(fill) == 2 and isinstance(fill[0], tuple):
        gr = vgrad(w, h, fill[0], fill[1])
        mask = Image.new('L', (w, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], rad, fill=255)
        body.paste(gr, (pad, pad), mask)
    else:
        ImageDraw.Draw(body).rounded_rectangle([pad, pad, pad + w - 1, pad + h - 1], rad, fill=fill)
    if outline:
        ImageDraw.Draw(body).rounded_rectangle([pad, pad, pad + w - 1, pad + h - 1], rad, outline=outline, width=ow)
    im = Image.alpha_composite(im, body)
    return im.crop((pad, pad, pad + w, pad + h)) if not glow else im.crop((pad, pad, pad + w, pad + h))

def save(im, name):
    im.save(os.path.join(OUT, name), optimize=True)
    print(name, im.size)

# 1) nền 1024x576: trời đêm xanh, đồi tuyết, sao, tuyết rơi
bg = vgrad(1024, 576, (10, 18, 44), (40, 78, 140))
d = ImageDraw.Draw(bg)
for _ in range(90):
    x, y = R.randint(0, 1024), R.randint(0, 300)
    d.point((x, y), fill=(255, 255, 230, R.randint(120, 255)))
for i, (amp, base, col) in enumerate([(26, 470, (200, 224, 248)), (18, 505, (226, 240, 255)), (12, 540, (245, 250, 255))]):
    pts = [(x, base + amp * math.sin(x / (90 + 40 * i) + i)) for x in range(0, 1025, 8)] + [(1024, 576), (0, 576)]
    d.polygon(pts, fill=col + (255,))
for _ in range(14):  # cây thông bóng
    x = R.randint(0, 1024); y = R.randint(450, 520); s = R.randint(18, 36)
    d.polygon([(x, y - s * 2.2), (x - s, y), (x + s, y)], fill=(22, 58, 70, 255))
snow(bg, 260, 2.4)
bg = bg.filter(ImageFilter.GaussianBlur(0.6))
save(bg.convert('RGB'), 'hub_bg.jpg')

# 2) khung nội dung (9-slice) 300x200: kính băng mờ + viền vàng + viền băng
p = rrect((300, 200), 26, ((22, 40, 86), (14, 26, 60)), outline=GOLD + (255,), ow=4)
d = ImageDraw.Draw(p)
d.rounded_rectangle([7, 7, 292, 192], 21, outline=ICE + (160,), width=2)
for cx, cy in ((22, 22), (278, 22), (22, 178), (278, 178)):
    flake(d, cx, cy, 11, (230, 246, 255, 230), 2)
save(p, 'panel9.png')

# 3) tab on/off 180x58
save(rrect((180, 58), 18, ((236, 74, 72), (150, 20, 34)), outline=GOLD + (255,), ow=3, glow=(255, 200, 120, 150)), 'tab_on.png')
save(rrect((180, 58), 18, ((46, 74, 130), (24, 42, 86)), outline=(150, 190, 235, 255), ow=2), 'tab_off.png')

# 4) nút 220x64: đỏ (chính), vàng (mua), xám (khoá)
save(rrect((220, 64), 22, ((238, 70, 64), (160, 22, 34)), outline=GOLD + (255,), ow=3), 'btn_red.png')
save(rrect((220, 64), 22, ((255, 222, 120), (214, 150, 40)), outline=(255, 248, 210, 255), ow=3), 'btn_gold.png')
save(rrect((220, 64), 22, ((118, 128, 146), (78, 86, 102)), outline=(170, 180, 196, 255), ow=2), 'btn_gray.png')

# 5) ô lịch 120x140: khoá / chờ nhận (sáng) / đã nhận; ô lớn viền vàng
def cell(state, big):
    if state == 'lock': f = ((52, 66, 98), (34, 44, 72)); ol = (120, 140, 176, 255)
    elif state == 'ready': f = ((84, 156, 236), (36, 84, 170)); ol = GOLD + (255,)
    else: f = ((40, 70, 92), (26, 46, 64)); ol = (110, 160, 150, 255)
    im = rrect((120, 140), 16, f, outline=ol, ow=4 if big else 3, glow=(255, 214, 120, 170) if state == 'ready' else None)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 119, 30], fill=(0, 0, 0, 0))
    d.rounded_rectangle([3, 3, 116, 32], 12, fill=(RED if big else (30, 60, 120)) + (235,))
    if big:
        flake(d, 60, 96, 12, (255, 236, 170, 120), 2)
    return im
for st in ('lock', 'ready', 'done'):
    save(cell(st, False), 'cell_%s.png' % st)
    save(cell(st, True), 'cell_big_%s.png' % st)

# 6) thanh tiến độ 600x30
save(rrect((600, 30), 15, ((18, 30, 60), (30, 48, 88)), outline=(150, 190, 235, 255), ow=2), 'bar_bg.png')
save(rrect((600, 30), 15, ((255, 226, 130), (232, 140, 40)), outline=None), 'bar_fill.png')

# 7) dấu tích đã nhận 64x64, ổ khoá 48x48
m = Image.new('RGBA', (64, 64), (0, 0, 0, 0)); d = ImageDraw.Draw(m)
d.ellipse([2, 2, 61, 61], fill=(46, 170, 96, 240), outline=(220, 255, 230, 255), width=3)
d.line([(17, 33), (28, 44), (48, 20)], fill=(255, 255, 255, 255), width=7)
save(m, 'tick.png')
k = Image.new('RGBA', (48, 48), (0, 0, 0, 0)); d = ImageDraw.Draw(k)
d.arc([12, 4, 36, 30], 180, 360, fill=(220, 230, 245, 255), width=5)
d.rounded_rectangle([8, 20, 40, 44], 6, fill=(200, 210, 228, 255), outline=(90, 100, 120, 255), width=2)
d.ellipse([21, 27, 27, 33], fill=(60, 70, 90, 255))
save(k, 'lock.png')

# 8) icon làng 100x100: vòng băng + bông tuyết + nơ đỏ (nhãn chữ do code vẽ)
ic = Image.new('RGBA', (100, 100), (0, 0, 0, 0)); d = ImageDraw.Draw(ic)
d.ellipse([9, 9, 91, 91], fill=(40, 90, 170, 255), outline=ICE + (255,), width=4)
d.ellipse([16, 16, 84, 84], outline=GOLD + (220,), width=2)
flake(d, 50, 50, 24, (255, 255, 255, 255), 3)
d.polygon([(50, 12), (38, 2), (40, 16)], fill=RED + (255,)); d.polygon([(50, 12), (62, 2), (60, 16)], fill=RED + (255,))
d.ellipse([45, 8, 55, 18], fill=(230, 50, 60, 255))
save(ic, 'icon_lang.png')

# 9) huy hiệu tiền tệ 40x40 (dự phòng khi atlas item thiếu icon Tất/Chocolate)
s = Image.new('RGBA', (40, 40), (0, 0, 0, 0)); d = ImageDraw.Draw(s)
d.polygon([(12, 4), (26, 4), (26, 24), (34, 30), (30, 37), (14, 34), (12, 24)], fill=RED + (255,), outline=(255, 255, 255, 255))
d.rectangle([12, 4, 26, 10], fill=(255, 255, 255, 255))
save(s, 'cur_sock.png')
c = Image.new('RGBA', (40, 40), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
d.rounded_rectangle([6, 8, 34, 32], 5, fill=(110, 58, 30, 255), outline=(232, 190, 140, 255), width=2)
for i in range(3): d.line([(6 + 9.3 * (i + 1), 8), (6 + 9.3 * (i + 1), 32)], fill=(80, 40, 20, 255), width=2)
save(c, 'cur_choco.png')
