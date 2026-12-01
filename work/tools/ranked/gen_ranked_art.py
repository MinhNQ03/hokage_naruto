#!/usr/bin/env python3
"""J462 Đấu Hạng — sinh bộ ảnh UI vào work/client/res/ranked/ (bản vẽ máy; thay bằng ảnh Gemini cùng tên/cỡ
theo GEMINI_RANKED.md khi có). Chạy: python3 -I work/tools/ranked/gen_ranked_art.py"""
import math, os, plistlib, re
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.normpath(os.path.join(HERE, '../../client/res'))
OUT = os.path.join(RES, 'ranked')
os.makedirs(OUT, exist_ok=True)
CJK = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
SERIF_B = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(len(a)))

def vgrad(w, h, top, bot):
    im = Image.new('RGBA', (w, h))
    px = im.load()
    for y in range(h):
        c = lerp(top, bot, y / max(1, h - 1))
        for x in range(w): px[x, y] = c
    return im

def radial(size, inner, outer, power=1.0):
    w, h = size
    im = Image.new('RGBA', size)
    px = im.load()
    cx, cy, R = w / 2, h / 2, math.hypot(w / 2, h / 2)
    for y in range(h):
        for x in range(w):
            t = min(1, (math.hypot(x - cx, y - cy) / R) ** power)
            px[x, y] = lerp(inner, outer, t)
    return im

def poly_shape(n, r, cx, cy, rot=0.0, spikes=0, spike_r=0):
    pts = []
    if spikes:
        for i in range(spikes * 2):
            a = rot + math.pi * i / spikes
            rr = spike_r if i % 2 == 0 else r
            pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    else:
        for i in range(n):
            a = rot + 2 * math.pi * i / n
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def mask_from(draw_fn, size):
    m = Image.new('L', size, 0)
    draw_fn(ImageDraw.Draw(m))
    return m

def fill_mask(size, mask, img):
    out = Image.new('RGBA', size, (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out

def metal(size, c1, c2, c3):
    """Kim loại: dải sáng chéo 3 màu."""
    w, h = size
    im = Image.new('RGBA', size)
    px = im.load()
    for y in range(h):
        for x in range(w):
            t = (x * 0.55 + y) / (w * 0.55 + h)
            if t < 0.45: c = lerp(c1, c2, t / 0.45)
            elif t < 0.55: c = c2
            else: c = lerp(c2, c3, (t - 0.55) / 0.45)
            px[x, y] = c
    return im

TIERS = [
    # key, kanji, rim (sáng, giữa, tối), lõi (trong, ngoài), glow, hình
    ('ha',     '下', ((255, 214, 170), (196, 120, 64), (92, 48, 22)),   ((120, 70, 40), (40, 20, 12)),   (255, 150, 80),  'round'),
    ('trung',  '中', ((240, 250, 255), (150, 175, 195), (60, 75, 95)), ((60, 110, 140), (14, 30, 48)),  (130, 210, 255), 'hex'),
    ('thuong', '上', ((255, 248, 190), (230, 175, 50), (120, 70, 10)), ((150, 90, 20), (50, 25, 5)),    (255, 210, 90),  'shield'),
    ('anbu',   '暗', ((240, 215, 255), (160, 90, 230), (60, 20, 100)), ((90, 30, 150), (20, 5, 40)),   (200, 120, 255), 'spike'),
    ('kage',   '影', ((255, 230, 180), (230, 60, 50), (90, 10, 15)),   ((150, 20, 25), (35, 0, 5)),    (255, 90, 60),   'crown'),
    ('legend', '伝', ((255, 255, 220), (255, 190, 40), (160, 60, 0)),  ((255, 120, 20), (90, 10, 0)),  (255, 200, 60),  'sun'),
]

def outline(shape, S, k=1.0):
    c = S / 2
    r = S * 0.36 * k
    if shape == 'round': return poly_shape(64, r, c, c)
    if shape == 'hex': return poly_shape(6, r * 1.05, c, c, rot=math.pi / 6)
    if shape == 'shield':
        top = c - r; bot = c + r * 1.15; w = r * 0.95
        return [(c - w, top), (c + w, top), (c + w, c + r * 0.15), (c, bot), (c - w, c + r * 0.15)]
    if shape == 'spike': return poly_shape(0, r * 0.92, c, c, rot=-math.pi / 2, spikes=8, spike_r=r * 1.22)
    if shape == 'crown': return poly_shape(0, r * 0.95, c, c, rot=-math.pi / 2, spikes=5, spike_r=r * 1.3)
    if shape == 'sun': return poly_shape(0, r * 0.98, c, c, rot=-math.pi / 2, spikes=12, spike_r=r * 1.28)

def crest(idx, S=256):
    key, kanji, rim, core, glow, shape = TIERS[idx]
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    # tia sáng phía sau (bậc cao)
    if idx >= 3:
        rays = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        d = ImageDraw.Draw(rays)
        n = 8 + idx * 2
        for i in range(n):
            a = 2 * math.pi * i / n
            p = [(S / 2, S / 2), (S / 2 + S * 0.62 * math.cos(a - 0.06), S / 2 + S * 0.62 * math.sin(a - 0.06)),
                 (S / 2 + S * 0.62 * math.cos(a + 0.06), S / 2 + S * 0.62 * math.sin(a + 0.06))]
            d.polygon(p, fill=glow + (70,))
        rays = rays.filter(ImageFilter.GaussianBlur(4))
        img = Image.alpha_composite(img, rays)
    # quầng sáng
    outer = outline(shape, S, 1.0)
    gm = mask_from(lambda d: d.polygon(outer, fill=255), (S, S)).filter(ImageFilter.GaussianBlur(14))
    halo = Image.new('RGBA', (S, S), glow + (0,)); halo.putalpha(gm.point(lambda v: int(v * 0.85)))
    img = Image.alpha_composite(img, halo)
    # bóng đổ
    sm = mask_from(lambda d: d.polygon([(x + 3, y + 6) for x, y in outer], fill=255), (S, S)).filter(ImageFilter.GaussianBlur(5))
    sh = Image.new('RGBA', (S, S), (0, 0, 0, 0)); sh.putalpha(sm.point(lambda v: int(v * 0.6)))
    img = Image.alpha_composite(img, sh)
    # viền kim loại
    rm = mask_from(lambda d: d.polygon(outer, fill=255), (S, S))
    img = Image.alpha_composite(img, fill_mask((S, S), rm, metal((S, S), *rim)))
    # rãnh viền tối
    mid = outline(shape, S, 0.86)
    img = Image.alpha_composite(img, fill_mask((S, S), mask_from(lambda d: d.polygon(mid, fill=255), (S, S)), Image.new('RGBA', (S, S), rim[2] + (255,))))
    # viền trong sáng
    inner2 = outline(shape, S, 0.82)
    img = Image.alpha_composite(img, fill_mask((S, S), mask_from(lambda d: d.polygon(inner2, fill=255), (S, S)), metal((S, S), rim[0], rim[1], rim[2])))
    # lõi đá quý
    inner = outline(shape, S, 0.74)
    cm = mask_from(lambda d: d.polygon(inner, fill=255), (S, S))
    img = Image.alpha_composite(img, fill_mask((S, S), cm, radial((S, S), core[0] + (255,), core[1] + (255,), 0.9)))
    # bóng sáng nửa trên (kính)
    hl = Image.new('L', (S, S), 0)
    ImageDraw.Draw(hl).ellipse((S * 0.18, S * 0.08, S * 0.82, S * 0.5), fill=70)
    hl = ImageChops.multiply(hl, cm).filter(ImageFilter.GaussianBlur(6))
    shine = Image.new('RGBA', (S, S), (255, 255, 255, 0)); shine.putalpha(hl)
    img = Image.alpha_composite(img, shine)
    # chữ Hán
    font = ImageFont.truetype(CJK, int(S * 0.36), index=0)
    tw = font.getbbox(kanji)
    tx = S / 2 - (tw[0] + tw[2]) / 2; ty = S / 2 - (tw[1] + tw[3]) / 2 + (S * 0.03 if shape == 'shield' else 0)
    tm = Image.new('L', (S, S), 0); ImageDraw.Draw(tm).text((tx, ty), kanji, font=font, fill=255)
    stroke = tm.filter(ImageFilter.MaxFilter(7))
    st = Image.new('RGBA', (S, S), (20, 8, 0, 0)); st.putalpha(stroke)
    img = Image.alpha_composite(img, st)
    gold = metal((S, S), (255, 252, 220), (255, 205, 80), (200, 120, 20)) if idx != 1 else metal((S, S), (255, 255, 255), (210, 230, 245), (130, 160, 190))
    img = Image.alpha_composite(img, fill_mask((S, S), tm, gold))
    return img

def save(im, name): im.save(os.path.join(OUT, name)); print('  ' + name, im.size)

def rounded(w, h, r, fill_img, border=None, bw=2, glow=None):
    S = 4  # siêu mẫu chống răng cưa
    W, Hh = w * S, h * S
    m = Image.new('L', (W, Hh), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, W - 1, Hh - 1), r * S, fill=255)
    m = m.resize((w, h), Image.LANCZOS)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.paste(fill_img.resize((w, h)), (0, 0), m)
    if border:
        bm = Image.new('L', (W, Hh), 0)
        d = ImageDraw.Draw(bm)
        d.rounded_rectangle((0, 0, W - 1, Hh - 1), r * S, outline=255, width=bw * S)
        bm = bm.resize((w, h), Image.LANCZOS)
        bl = Image.new('RGBA', (w, h), border); bl.putalpha(bm)
        out = Image.alpha_composite(out, bl)
    return out

def panel():
    # khung kính tối viền vàng — kéo giãn 9 mảnh (inset 20)
    w = h = 96
    body = vgrad(w, h, (26, 32, 58, 225), (10, 12, 26, 235))
    im = rounded(w, h, 16, body, border=(222, 178, 92, 255), bw=2)
    inner = Image.new('L', (w * 4, h * 4), 0); ImageDraw.Draw(inner).rounded_rectangle((12, 12, w * 4 - 13, h * 4 - 13), 52, outline=255, width=4)
    inner = inner.resize((w, h), Image.LANCZOS)
    il = Image.new('RGBA', (w, h), (255, 230, 160, 0)); il.putalpha(inner.point(lambda v: int(v * 0.35)))
    save(Image.alpha_composite(im, il), 'panel.png')
    # phiên bản tím (ô của tôi / tab bật)
    body = vgrad(w, h, (80, 40, 130, 235), (30, 12, 60, 240))
    save(rounded(w, h, 16, body, border=(230, 190, 255, 255), bw=2), 'panel_hi.png')
    body = vgrad(w, h, (0, 0, 0, 150), (0, 0, 0, 175))
    save(rounded(w, h, 14, body, border=(255, 255, 255, 40), bw=1), 'panel_dark.png')

def button(name, w, h, top, bot, border, glow=False):
    body = vgrad(w, h, top + (255,), bot + (255,))
    im = rounded(w, h, h // 2 - 2, body, border=border + (255,), bw=3)
    # bóng sáng trên
    hl = Image.new('L', (w, h), 0); ImageDraw.Draw(hl).rounded_rectangle((6, 4, w - 7, h // 2), h // 3, fill=90)
    hl = hl.filter(ImageFilter.GaussianBlur(2))
    sh = Image.new('RGBA', (w, h), (255, 255, 255, 0)); sh.putalpha(ImageChops.multiply(hl, im.getchannel('A')))
    im = Image.alpha_composite(im, sh)
    if glow:
        pad = 18
        big = Image.new('RGBA', (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
        gm = Image.new('L', big.size, 0); ImageDraw.Draw(gm).rounded_rectangle((pad, pad, pad + w, pad + h), h // 2, fill=255)
        gm = gm.filter(ImageFilter.GaussianBlur(9))
        g = Image.new('RGBA', big.size, (255, 170, 40, 0)); g.putalpha(gm.point(lambda v: int(v * 0.8)))
        big = Image.alpha_composite(big, g)
        big.alpha_composite(im, (pad, pad))
        im = big
    save(im, name)

def slot_card(name, top, bot, accent):
    w, h = 250, 300
    body = vgrad(w, h, top + (235,), bot + (245,))
    im = rounded(w, h, 18, body, border=accent + (255,), bw=3)
    # dải tiêu đề
    band = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(band).rectangle((0, 0, w, 44), fill=accent + (210,))
    bm = im.getchannel('A')
    band.putalpha(ImageChops.multiply(band.getchannel('A'), bm))
    im = Image.alpha_composite(im, band)
    # hoa văn chéo mờ
    pat = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(pat)
    for x in range(-h, w, 18): d.line((x, h, x + h, 0), fill=(255, 255, 255, 10), width=2)
    pat.putalpha(ImageChops.multiply(pat.getchannel('A'), bm))
    save(Image.alpha_composite(im, pat), name)

def bars():
    w, h = 360, 26
    save(rounded(w, h, 13, vgrad(w, h, (10, 10, 20, 230), (30, 30, 48, 230)), border=(0, 0, 0, 255), bw=2), 'bar_bg.png')
    # thanh đầy: trắng → tô màu theo bậc bằng setColor (client)
    fill = vgrad(w, h, (255, 255, 255, 255), (190, 190, 190, 255))
    im = rounded(w, h, 13, fill)
    hl = Image.new('RGBA', (w, h), (255, 255, 255, 0)); ImageDraw.Draw(hl).rounded_rectangle((4, 3, w - 5, h // 2 - 1), 6, fill=(255, 255, 255, 110))
    hl.putalpha(ImageChops.multiply(hl.getchannel('A'), im.getchannel('A')))
    save(Image.alpha_composite(im, hl), 'bar_fill.png')

def background():
    src = Image.open(os.path.join(RES, 'background/konoha_diorama_bg.jpg')).convert('RGB')
    W, H = 1136, 640
    # lấy vùng núi Hokage + đấu trường tròn
    sw, sh = src.size
    ch = int(sh * 0.92); cw = int(ch * W / H)
    x0 = max(0, min(sw - cw, int(sw * 0.12)))
    crop = src.crop((x0, 0, x0 + cw, ch)).resize((W, H), Image.LANCZOS)
    crop = crop.filter(ImageFilter.GaussianBlur(1.2))
    # chuyển chiều tà tím–xanh + tối dần xuống dưới + tối viền
    from PIL import ImageEnhance
    crop = ImageEnhance.Brightness(ImageEnhance.Color(crop).enhance(0.75)).enhance(0.62)
    tint = vgrad(W, H, (60, 30, 100, 110), (8, 6, 20, 215)).convert('RGBA')
    im = Image.alpha_composite(crop.convert('RGBA'), tint)
    vig = Image.new('L', (W, H), 0); ImageDraw.Draw(vig).ellipse((-W * 0.15, -H * 0.25, W * 1.15, H * 1.2), fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(90))
    dark = Image.new('RGBA', (W, H), (0, 0, 0, 255)); dark.putalpha(vig.point(lambda v: int((255 - v) * 0.85)))
    im = Image.alpha_composite(im, dark)
    # sàn sáng giữa (bệ ninja)
    flo = Image.new('L', (W, H), 0); ImageDraw.Draw(flo).ellipse((W * 0.3, H * 0.62, W * 0.7, H * 0.86), fill=110)
    flo = flo.filter(ImageFilter.GaussianBlur(40))
    g = Image.new('RGBA', (W, H), (255, 170, 90, 0)); g.putalpha(flo)
    im = Image.alpha_composite(im, g)
    im.convert('RGB').save(os.path.join(OUT, 'bg_ranked.jpg'), quality=88); print('  bg_ranked.jpg', (W, H))

def plist_frames(name):
    pl = plistlib.load(open(os.path.join(RES, name + '.plist'), 'rb'))
    return pl['frames'], Image.open(os.path.join(RES, name + '.png')).convert('RGBA')

def nums(s): return [int(float(v)) for v in re.findall(r'-?\d+\.?\d*', s)]

def cut(frames, atlas, key):
    f = frames[key]
    rect = nums(f.get('frame') or f.get('textureRect'))
    rot = f.get('rotated') or f.get('textureRotated')
    x, y, w, h = rect
    im = atlas.crop((x, y, x + (h if rot else w), y + (w if rot else h)))
    if rot: im = im.rotate(90, expand=True)
    return im

def chests():
    fr, at = plist_frames('map_content')
    for src, dst in (('map_box.png', 'chest.png'), ('map_box_open.png', 'chest_open.png'), ('map_box_light.png', 'chest_light.png')):
        if src in fr: save(cut(fr, at, src), dst)
    c = Image.open(os.path.join(OUT, 'chest.png')).convert('RGBA')
    gray = c.convert('LA').convert('RGBA'); gray.putalpha(c.getchannel('A').point(lambda v: int(v * 0.8)))
    save(gray, 'chest_lock.png')

def glow_ring():
    S = 256
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    m = Image.new('L', (S, S), 0); ImageDraw.Draw(m).ellipse((30, 30, S - 30, S - 30), outline=255, width=14)
    m = m.filter(ImageFilter.GaussianBlur(10))
    r = Image.new('RGBA', (S, S), (255, 255, 255, 0)); r.putalpha(m)
    save(r, 'ring.png')
    # tia sáng xoay (màn mừng lên bậc)
    im = Image.new('RGBA', (512, 512), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(18):
        a = 2 * math.pi * i / 18
        d.polygon([(256, 256), (256 + 300 * math.cos(a - 0.07), 256 + 300 * math.sin(a - 0.07)), (256 + 300 * math.cos(a + 0.07), 256 + 300 * math.sin(a + 0.07))], fill=(255, 255, 255, 90))
    fade = Image.new('L', (512, 512), 0); ImageDraw.Draw(fade).ellipse((0, 0, 511, 511), fill=255)
    fade = fade.filter(ImageFilter.GaussianBlur(70))
    im.putalpha(ImageChops.multiply(im.getchannel('A'), fade))
    save(im, 'rays.png')

def pedestal():
    w, h = 520, 120
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    S = 3
    m = Image.new('L', (w * S, h * S), 0); d = ImageDraw.Draw(m)
    d.ellipse((0, 10 * S, w * S - 1, h * S - 1), fill=255)
    m = m.resize((w, h), Image.LANCZOS)
    stone = vgrad(w, h, (120, 110, 130, 255), (50, 44, 60, 255))
    im.paste(stone, (0, 0), m)
    top = Image.new('L', (w * S, h * S), 0); ImageDraw.Draw(top).ellipse((10 * S, 0, (w - 10) * S, (h - 26) * S), fill=255)
    top = top.resize((w, h), Image.LANCZOS)
    im.paste(vgrad(w, h, (190, 180, 200, 255), (120, 110, 135, 255)), (0, 0), top)
    rim = Image.new('L', (w * S, h * S), 0); ImageDraw.Draw(rim).ellipse((10 * S, 0, (w - 10) * S, (h - 26) * S), outline=255, width=3 * S)
    rim = rim.resize((w, h), Image.LANCZOS)
    rl = Image.new('RGBA', (w, h), (255, 210, 120, 0)); rl.putalpha(rim)
    save(Image.alpha_composite(im, rl), 'pedestal.png')

def mode_card():
    # Tranh thẻ 'ĐẤU HẠNG' ở màn chọn Đấu trường — ĐÚNG cỡ thẻ 330×445 (không cần co giãn ở client).
    W, H = 330, 445
    bg = Image.open(os.path.join(OUT, 'bg_ranked.jpg')).convert('RGBA')
    bw, bh = bg.size
    cw = int(bh * W / H)
    im = bg.crop(((bw - cw) // 2, 0, (bw - cw) // 2 + cw, bh)).resize((W, H), Image.LANCZOS)
    rays = Image.open(os.path.join(OUT, 'rays.png')).resize((560, 560))
    tint = Image.new('RGBA', rays.size, (255, 190, 60, 0)); tint.putalpha(rays.getchannel('A'))
    im.alpha_composite(tint, (W // 2 - 280, 118 - 280))
    for i, (t, x, y, s) in enumerate(((3, 62, 178, 96), (4, 268, 178, 96), (5, 165, 118, 176))):
        c = crest(t).resize((s, s), Image.LANCZOS)
        im.alpha_composite(c, (x - s // 2, y - s // 2))
    im.convert('RGB').save(os.path.join(OUT, 'mode_card.jpg'), quality=90); print('  mode_card.jpg', (W, H))

if __name__ == '__main__':
    print('→ ' + OUT)
    for i in range(6): save(crest(i), 'crest_%d.png' % i)
    panel(); bars(); background(); chests(); glow_ring(); pedestal()
    button('btn_fight.png', 300, 84, (255, 176, 40), (214, 84, 10), (255, 236, 160), glow=True)
    button('btn_gold.png', 170, 54, (255, 205, 80), (200, 120, 20), (255, 240, 190))
    button('btn_blue.png', 170, 54, (90, 160, 240), (30, 70, 160), (190, 225, 255))
    button('btn_gray.png', 170, 54, (120, 120, 130), (60, 60, 70), (170, 170, 180))
    slot_card('card_easy.png', (24, 70, 48), (8, 26, 18), (90, 200, 120))
    slot_card('card_even.png', (24, 50, 90), (8, 16, 36), (90, 160, 255))
    slot_card('card_hard.png', (90, 30, 30), (34, 8, 10), (255, 110, 70))
    mode_card()
