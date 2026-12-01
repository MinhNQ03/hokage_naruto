#!/usr/bin/env python3
"""J462 poster giới thiệu Đấu Hạng Nhẫn Giả (1080x1350) từ ảnh Gemini gốc + ảnh chụp màn trong game.
Chạy: python3 -I work/tools/ranked/make_poster.py <ảnh_màn_game.png> <ra.png> [dòng_ngày]"""
import os, sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance

G = os.path.expanduser('~/Pictures/ranked_gemini')
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../xmas'))
SHOT, OUT = sys.argv[1], sys.argv[2]
DATE = sys.argv[3] if len(sys.argv) > 3 else 'MÙA 1 · 14 NGÀY · LIÊN SERVER'
W, H = 1080, 1350
F_BLACK = '/usr/share/fonts/truetype/lato/Lato-Black.ttf'
F_BOLD = '/usr/share/fonts/truetype/lato/Lato-Bold.ttf'
def font(p, s): return ImageFont.truetype(p, s)

# --- nạp hàm key/unwatermark từ import_gemini mà không chạy main
_ig = {}
_txt = open(os.path.join(HERE, '../xmas/import_gemini.py'), encoding='utf-8').read()
_body = _txt[_txt.index('def bgcolor'):_txt.index('def skin_main')]
exec('from PIL import Image\n' + _body, _ig)
def art(name):
    im = _ig['unwatermark'](Image.open(os.path.join(G, name + '.png')))
    return _ig['key'](im)

def cover(im, w, h):
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    l, t = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((l, t, l + w, t + h))

def fit(im, w, h):
    im = im.copy(); im.thumbnail((w, h), Image.LANCZOS); return im

def text_fx(base, xy, s, f, fill_top, fill_bot, stroke=6, glow=None, anchor='mm'):
    """Chữ gradient + viền tối + quầng sáng."""
    layer = Image.new('RGBA', base.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    d.text(xy, s, font=f, anchor=anchor, fill=(255, 255, 255, 255))
    mask = layer.getchannel('A'); bb = mask.getbbox()
    if glow:
        g = Image.new('RGBA', base.size, glow + (0,)); ga = mask.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(14))
        g.putalpha(ga.point(lambda v: min(255, v * 2))); base.alpha_composite(g)
    st = Image.new('RGBA', base.size, (0, 0, 0, 0)); ImageDraw.Draw(st).text(xy, s, font=f, anchor=anchor,
        fill=(25, 8, 0, 255), stroke_width=stroke, stroke_fill=(25, 8, 0, 255))
    sh = st.copy(); sh = sh.transform(sh.size, Image.AFFINE, (1, 0, -4, 0, 1, -6)); base.alpha_composite(sh); base.alpha_composite(st)
    grad = Image.new('RGBA', base.size, (0, 0, 0, 0)); gd = ImageDraw.Draw(grad)
    y0, y1 = bb[1], bb[3]
    for y in range(y0, y1 + 1):
        t = (y - y0) / max(1, y1 - y0)
        c = tuple(round(fill_top[i] * (1 - t) + fill_bot[i] * t) for i in range(3))
        gd.line([(bb[0], y), (bb[2], y)], fill=c + (255,))
    grad.putalpha(mask); base.alpha_composite(grad)
    # vệt bóng trên nửa chữ
    hl = Image.new('RGBA', base.size, (255, 255, 255, 0)); hm = Image.new('L', base.size, 0)
    ImageDraw.Draw(hm).rectangle([bb[0], bb[1], bb[2], bb[1] + (bb[3] - bb[1]) * 0.38], fill=70)
    from PIL import ImageChops
    hl.putalpha(ImageChops.multiply(hm, mask)); base.alpha_composite(hl)
    return bb

def rays(size, color, n=28, alpha=90):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = size / 2
    for i in range(n):
        a0 = 2 * math.pi * i / n; a1 = a0 + math.pi / n * 0.55
        d.polygon([(c, c), (c + c * 1.5 * math.cos(a0), c + c * 1.5 * math.sin(a0)),
                   (c + c * 1.5 * math.cos(a1), c + c * 1.5 * math.sin(a1))], fill=color + (alpha,))
    m = Image.new('L', (size, size), 0); ImageDraw.Draw(m).ellipse([0, 0, size, size], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(size // 6))
    from PIL import ImageChops
    im.putalpha(ImageChops.multiply(im.getchannel('A'), m)); return im.filter(ImageFilter.GaussianBlur(3))

def glow_disc(size, color, a=200):
    im = Image.new('RGBA', (size, size), color + (0,)); m = Image.new('L', (size, size), 0)
    ImageDraw.Draw(m).ellipse([size * .2, size * .2, size * .8, size * .8], fill=a)
    im.putalpha(m.filter(ImageFilter.GaussianBlur(size // 8))); return im

def panel(base, box, r=22, fill=(14, 8, 34, 215), border=(232, 184, 74, 255), w=3):
    l = Image.new('RGBA', base.size, (0, 0, 0, 0)); d = ImageDraw.Draw(l)
    d.rounded_rectangle(box, r, fill=fill, outline=border, width=w); base.alpha_composite(l)

P = Image.new('RGBA', (W, H), (0, 0, 0, 255))
# 1. Nền: đấu trường đêm Gemini, tối dần xuống dưới
bg = cover(Image.open(os.path.join(G, 'bg_ranked.png')).convert('RGB'), W, H)
bg = ImageEnhance.Brightness(bg).enhance(0.8); P.paste(bg, (0, 0))
sh = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(sh)
for y in range(H):
    t = y / H
    a = 120 if t < 0.25 else (round(120 + (t - 0.25) / 0.75 * 135))
    if t < 0.12: a = round(170 - t / 0.12 * 50)
    d.line([(0, y), (W, y)], fill=(8, 2, 22, min(245, a)))
P.alpha_composite(sh)

# 2. Tia sáng vàng + huy hiệu Truyền Thuyết làm tâm
P.alpha_composite(rays(900, (255, 200, 80), alpha=70), (W // 2 - 450, 150 - 120))
P.alpha_composite(glow_disc(720, (255, 170, 40), 210), (W // 2 - 360, 70))
c5 = fit(art('crest_5'), 380, 380); P.alpha_composite(c5, (W // 2 - c5.width // 2, 225))

# 3. Tiêu đề
tag_f = font(F_BLACK, 30)
lbl = 'TÍNH NĂNG MỚI'
tw = ImageDraw.Draw(P).textlength(lbl, font=tag_f)
panel(P, (W / 2 - tw / 2 - 40, 40, W / 2 + tw / 2 + 40, 92), r=26, fill=(170, 20, 20, 235), border=(255, 214, 120, 255), w=3)
ImageDraw.Draw(P).text((W / 2, 66), lbl, font=tag_f, anchor='mm', fill=(255, 240, 200))
for sx_ in (W / 2 - tw / 2 - 14, W / 2 + tw / 2 + 14):   # hình thoi 2 bên (font không có ◆/★)
    ImageDraw.Draw(P).polygon([(sx_, 56), (sx_ + 9, 66), (sx_, 76), (sx_ - 9, 66)], fill=(255, 214, 120))
text_fx(P, (W / 2, 170), 'ĐẤU HẠNG', font(F_BLACK, 128), (255, 246, 190), (236, 140, 20), stroke=9, glow=(255, 120, 0))
text_fx(P, (W / 2, 628), 'NHẪN GIẢ', font(F_BLACK, 112), (255, 255, 255), (160, 200, 255), stroke=9, glow=(90, 120, 255))
ImageDraw.Draw(P).text((W / 2, 700), DATE, font=font(F_BLACK, 30), anchor='mm', fill=(255, 214, 120),
                       stroke_width=4, stroke_fill=(20, 5, 0))

# 4. Thang 6 bậc
names = ['Hạ Nhẫn', 'Trung Nhẫn', 'Thượng Nhẫn', 'Ám Bộ', 'Kage', 'Truyền Thuyết']
cols = [(220, 150, 90), (200, 220, 230), (255, 210, 90), (200, 140, 255), (255, 120, 60), (255, 225, 110)]
y0 = 728; cw = W / 6
for i in range(6):
    sz = 118 + i * 8
    cx = cw * i + cw / 2
    P.alpha_composite(glow_disc(sz + 70, cols[i], 150), (round(cx - (sz + 70) / 2), y0 - 35 + (60 - sz // 2) + sz // 2 - (sz + 70) // 2 + 35))
    c = fit(art('crest_%d' % i), sz, sz); P.alpha_composite(c, (round(cx - c.width / 2), y0 + 60 - c.height // 2 + 10))
    ImageDraw.Draw(P).text((cx, y0 + 150), names[i], font=font(F_BLACK, 23), anchor='mm', fill=cols[i],
                           stroke_width=3, stroke_fill=(10, 3, 20))
    if i < 5:
        ax = cw * (i + 1); ImageDraw.Draw(P).polygon([(ax - 7, y0 + 62), (ax + 9, y0 + 72), (ax - 7, y0 + 82)], fill=(255, 214, 120))

# 5. Ảnh màn game trong khung vàng (trái) + 4 điểm nổi bật (phải)
shot = Image.open(SHOT).convert('RGB'); sw = 520; shot = shot.resize((sw, round(shot.height * sw / shot.width)), Image.LANCZOS)
sx, sy = 40, 912
panel(P, (sx - 8, sy - 8, sx + sw + 8, sy + shot.height + 8), r=14, fill=(0, 0, 0, 255), border=(255, 214, 120, 255), w=4)
P.paste(shot, (sx, sy))
feats = [('chest_open', 'Quà thăng bậc', 'tới 8.000 KC / bậc'),
         ('crest_3', 'Chọn đối thủ', 'Dễ · Cân sức · Thử thách'),
         ('chest', 'Quà cuối mùa', 'tới 12.000 KC + Top 10.000'),
         ('crest_4', 'Phục thù', 'xem lại trận · đánh trả')]
fx, fy = 590, 906
for k, (ic, t1, t2) in enumerate(feats):
    y = fy + k * 74
    panel(P, (fx, y, W - 36, y + 64), r=16, fill=(16, 8, 40, 225), border=(140, 110, 230, 255), w=2)
    im = fit(art(ic), 56, 56); P.alpha_composite(im, (fx + 8, y + 4))
    ImageDraw.Draw(P).text((fx + 74, y + 18), t1, font=font(F_BLACK, 26), anchor='lm', fill=(255, 220, 120))
    ImageDraw.Draw(P).text((fx + 74, y + 46), t2, font=font(F_BOLD, 21), anchor='lm', fill=(225, 225, 245))

# 6. Chân: nút + đường vào
btn = fit(art('btn_fight'), 470, 150)
by = H - 42 - btn.height
P.alpha_composite(btn, (W // 2 - btn.width // 2, by))
text_fx(P, (W // 2, by + btn.height // 2 - 2), 'LEO HẠNG NGAY!', font(F_BLACK, 40), (255, 255, 255), (255, 225, 150), stroke=5)
ImageDraw.Draw(P).text((W // 2, H - 14), 'Làng  ›  Đấu Trường  ›  Đấu Hạng Nhẫn Giả', font=font(F_BOLD, 22), anchor='mb',
                       fill=(230, 230, 250), stroke_width=3, stroke_fill=(0, 0, 0))
P.convert('RGB').save(OUT, quality=92)
print('OK', OUT, P.size)
