#!/usr/bin/env python3
"""J462 poster v3 1920x1080 — kiểu "key visual" (một khung hình lớn, nhân vật giữa + hào quang, huy hiệu bậc to,
thống kê gọn, BXH, nút lớn). KHÔNG lộ phần thưởng (giữ tò mò).
Chạy: python3 -I work/tools/ranked/make_poster_v3.py <thư_mục_khung_nhân_vật_nền_hồng> <ảnh_đầu_ninja_nền_hồng.png> <ra_không_đuôi> [--anim]
  - khung nhân vật: record.js quay trên nền #FF00FF (f0000.jpg…); ảnh đầu: lưới 8 cột × 128px, ô 140px (cap_heads.js)."""
import os, sys, math, random, glob, subprocess, shutil, tempfile
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR, HEADS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
ANIM = '--anim' in sys.argv
_src = open(os.path.join(HERE, 'make_poster.py'), encoding='utf-8').read()
_g = {'__file__': os.path.join(HERE, 'make_poster.py')}
_argv = sys.argv; sys.argv = [sys.argv[0], 'x', 'x']
exec(_src[:_src.index('P = Image.new')], _g); sys.argv = _argv
art, cover, fit, text_fx, rays, glow_disc, panel, font, KEY = (_g[k] for k in
    ('art', 'cover', 'fit', 'text_fx', 'rays', 'glow_disc', 'panel', 'font', '_ig'))
F_BLACK, F_BOLD, G = _g['F_BLACK'], _g['F_BOLD'], _g['G']
W, H = 1920, 1080
RES = os.path.join(HERE, '../../client/res')
SPARK = Image.open(os.path.join(RES, 'leaderboard/sparkle.png')).convert('RGBA')
TAU = 2 * math.pi
GOLD = (255, 214, 120)
def layer(): return Image.new('RGBA', (W, H), (0, 0, 0, 0))
def alpha_mul(im, k):
    im = im.copy(); im.putalpha(im.getchannel('A').point(lambda v: round(v * max(0, min(1, k))))); return im
def txt(im, xy, s, f, fill, anchor='mm', stroke=0, sf=(10, 3, 20)):
    ImageDraw.Draw(im).text(xy, s, font=f, anchor=anchor, fill=fill, stroke_width=stroke, stroke_fill=sf)
def demag(im):
    """Xoá nền hồng #FF00FF (khử viền hồng)."""
    im = im.convert('RGBA'); px = im.load(); w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            m = min(r, b) - g          # độ "hồng"
            if m > 90: px[x, y] = (0, 0, 0, 0)
            elif m > 25:
                k = (m - 25) / 65; px[x, y] = (min(255, round(r - (r - g) * k)), g, min(255, round(b - (b - g) * k)), round(a * (1 - k)))
    return im
def rpanel(im, box, r=18, fill=(14, 8, 30, 210), border=(232, 184, 74, 255), w=3, glow=None):
    if glow:
        gl = Image.new('RGBA', (W, H), glow + (0,)); m = Image.new('L', (W, H), 0)
        ImageDraw.Draw(m).rounded_rectangle(box, r, fill=150); gl.putalpha(m.filter(ImageFilter.GaussianBlur(16))); im.alpha_composite(gl)
    panel(im, box, r=r, fill=fill, border=border, w=w)

# ================= tài nguyên =================
HD = Image.open(HEADS).convert('RGB')
def head(i, size):
    x, y = 80 + (i % 8) * 140, (640 - 560 + (i // 8) * 140) * 657 / 640   # tâm ô (canvas 1136×640 → ảnh 1136×657)
    k = HD.width / 1136
    c = HD.crop((round((x - 64) * k), round((y - 64) * k), round((x + 64) * k), round((y + 64) * k)))
    return demag(c).resize((size, size), Image.LANCZOS)
mframes = sorted(glob.glob(os.path.join(MODEL_DIR, 'f*.jpg')))
def model_at(i):
    src = Image.open(mframes[i % len(mframes)]); src = src.crop((6, 6, src.width - 6, src.height - 6))   # bỏ viền đen mép canvas
    im = demag(src)
    bb = im.getbbox(); return im.crop(bb) if bb else im
M0 = model_at(0)
MH = 470; MS = MH / M0.height   # nhân vật cao ~560 px

# ================= lớp nền =================
BG = Image.new('RGBA', (W, H), (0, 0, 0, 255))
bg = cover(Image.open(os.path.join(G, 'bg_ranked.png')).convert('RGB'), W, H)
BG.paste(ImageEnhance.Color(ImageEnhance.Brightness(bg).enhance(0.92)).enhance(1.15), (0, 0))
sh = layer(); d = ImageDraw.Draw(sh)
for y in range(H):
    t = y / H; a = round(110 * (1 - t / 0.3)) if t < 0.3 else (0 if t < 0.62 else round(170 * (t - 0.62) / 0.38))
    d.line([(0, y), (W, y)], fill=(8, 3, 24, max(0, a)))
BG.alpha_composite(sh)
CX, FEET = 960, 900       # tâm nhân vật / chân
warm = glow_disc(1100, (255, 150, 50), 150); BG.alpha_composite(warm, (CX - 550, FEET - 330 - 550))
PED = fit(art('pedestal'), 520, 200)

RAYS = rays(1100, (255, 190, 90), alpha=70)
AURA = glow_disc(700, (255, 110, 20), 235)
def flames(seed):
    """Lưỡi lửa quanh nhân vật (vẽ sẵn 2 bộ, nhấp nháy bằng trộn)."""
    rnd = random.Random(seed); im = Image.new('RGBA', (760, 820), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for _ in range(46):
        x = 380 + rnd.gauss(0, 150); base = 760 - abs(x - 380) * 0.25; hgt = rnd.uniform(220, 560) * (1 - abs(x - 380) / 520)
        w = rnd.uniform(26, 60); col = rnd.choice([(255, 120, 20), (255, 170, 40), (255, 80, 10), (255, 210, 90)])
        d.polygon([(x - w, base), (x + rnd.uniform(-40, 40), base - hgt), (x + w, base)], fill=col + (rnd.randint(120, 200),))
    return im.filter(ImageFilter.GaussianBlur(9))
FL = [flames(1), flames(2), flames(3)]

ST = layer()   # lớp tĩnh phía trên
# --- 1. băng rôn treo trái
bx0, bx1 = 34, 300
ban = Image.new('RGBA', (W, H), (0, 0, 0, 0)); bd = ImageDraw.Draw(ban)
bd.polygon([(bx0, 16), (bx1, 16), (bx1, 600), ((bx0 + bx1) / 2, 548), (bx0, 600)], fill=(36, 10, 12, 245))
bd.line([(bx0, 16), (bx1, 16), (bx1, 600), ((bx0 + bx1) / 2, 548), (bx0, 600), (bx0, 16)], fill=GOLD, width=5)
bd.line([(bx0 + 12, 30), (bx1 - 12, 30), (bx1 - 12, 582), ((bx0 + bx1) / 2, 534), (bx0 + 12, 582), (bx0 + 12, 30)], fill=(150, 90, 30), width=2)
bd.rounded_rectangle((bx0 - 22, 2, bx1 + 22, 22), 8, fill=(150, 95, 30), outline=GOLD, width=2)
ST.alpha_composite(ban)
c5 = fit(art('crest_5'), 190, 190); ST.alpha_composite(c5, ((bx0 + bx1) // 2 - c5.width // 2, 44))
BAN_T = layer()
bt1 = text_fx(BAN_T, ((bx0 + bx1) / 2, 286), 'ĐẤU HẠNG', font(F_BLACK, 50), (255, 246, 190), (236, 140, 20), stroke=6, glow=(255, 110, 0))
bt2 = text_fx(BAN_T, ((bx0 + bx1) / 2, 344), 'NHẪN GIẢ', font(F_BLACK, 50), (255, 255, 255), (170, 205, 255), stroke=6, glow=(90, 120, 255))
rpanel(ST, (bx0 + 34, 392, bx1 - 34, 432), r=12, fill=(70, 20, 14, 230), border=(200, 140, 60, 255), w=2)
txt(ST, ((bx0 + bx1) / 2, 412), 'Mùa giải 01', font(F_BLACK, 24), (255, 230, 180))
txt(ST, ((bx0 + bx1) / 2, 466), 'LIÊN SERVER', font(F_BLACK, 24), GOLD, stroke=3, sf=(30, 5, 0))
txt(ST, ((bx0 + bx1) / 2, 500), '6 bậc · 14 ngày', font(F_BOLD, 21), (235, 225, 210), stroke=2, sf=(20, 5, 0))

# --- 2. huy hiệu bậc + tên bậc + RP
C4 = fit(art('crest_4'), 290, 290)
CREST_GLOW = glow_disc(520, (255, 110, 30), 210)
RANK_T = layer()
rb = text_fx(RANK_T, (585, 118), 'KAGE II', font(F_BLACK, 118), (255, 236, 170), (255, 110, 30), stroke=10, glow=(255, 80, 0), anchor='lm')
txt(ST, (590, 214), '1.520 / 1.625 RP', font(F_BLACK, 44), (255, 255, 255), anchor='lm', stroke=5, sf=(20, 5, 0))
BX0, BX1, BY = 590, 1140, 270
bar = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(bar)
d.rounded_rectangle((BX0 - 4, BY - 18, BX1 + 4, BY + 18), 18, fill=(10, 5, 20, 235), outline=(120, 70, 30), width=3)
fillx = BX0 + (BX1 - BX0) * 0.4
for x in range(BX0, int(fillx)):
    t = (x - BX0) / max(1, fillx - BX0); d.line([(x, BY - 12), (x, BY + 12)], fill=(255, round(70 + 120 * t), round(20 + 30 * t)))
ST.alpha_composite(bar)
BARMASK = Image.new('L', (W, H), 0); ImageDraw.Draw(BARMASK).rounded_rectangle((BX0, BY - 12, fillx, BY + 12), 12, fill=255)
txt(ST, (BX0, BY + 42), '1.450  (Kage III)', font(F_BOLD, 21), (230, 220, 205), anchor='lm', stroke=2, sf=(10, 3, 0))
txt(ST, (BX1, BY + 42), '1.625  (Kage I)', font(F_BOLD, 21), (230, 220, 205), anchor='rm', stroke=2, sf=(10, 3, 0))
# --- 3. ô thống kê
SX0, SY0, SX1, SY1 = 1168, 70, 1388, 300
rpanel(ST, (SX0, SY0, SX1, SY1), r=16, fill=(12, 6, 28, 215), border=(180, 140, 80, 255), w=2)
stats = [('Trận thắng', '86'), ('Tỷ lệ thắng', '80%'), ('Chuỗi thắng', '7'), ('Kỷ lục chuỗi', '11')]
for i, (k, v) in enumerate(stats):
    y = SY0 + 34 + i * 54
    txt(ST, (SX0 + 18, y), k + ':', font(F_BOLD, 23), (235, 235, 245), anchor='lm')
    txt(ST, (SX1 - 18, y), v, font(F_BLACK, 27), (255, 200, 80) if i != 2 else (255, 140, 60), anchor='rm', stroke=2, sf=(30, 8, 0))

# --- 4. hàng biểu tượng tính năng (phải trên)
def round_icon(im, size=118, ring=GOLD):
    S2 = size + 16; out = Image.new('RGBA', (S2, S2), (0, 0, 0, 0)); d = ImageDraw.Draw(out)
    d.ellipse([4, 4, S2 - 4, S2 - 4], fill=(30, 12, 40, 240))
    inner = Image.new('RGBA', (S2, S2), (0, 0, 0, 0)); f = fit(im, size - 14, size - 14)
    inner.alpha_composite(f, ((S2 - f.width) // 2, (S2 - f.height) // 2))
    m = Image.new('L', (S2, S2), 0); ImageDraw.Draw(m).ellipse([9, 9, S2 - 9, S2 - 9], fill=255)
    inner.putalpha(ImageChops.multiply(inner.getchannel('A'), m)); out.alpha_composite(inner)
    d.ellipse([4, 4, S2 - 4, S2 - 4], outline=ring, width=5)
    return out
def stamp_im():
    im = Image.new('RGBA', (140, 140), (0, 0, 0, 0)); s = Image.open(os.path.join(RES, 'ranked/btn_red.png')).convert('RGBA').resize((132, 54))
    im.alpha_composite(s, (4, 43)); txt(im, (70, 69), 'TRUY NÃ', font(F_BLACK, 24), (255, 240, 200), stroke=2, sf=(60, 0, 0))
    return im.rotate(14, resample=Image.BICUBIC)
def ban_im():
    im = Image.new('RGBA', (140, 140), (0, 0, 0, 0)); im.alpha_composite(head(1, 110), (15, 15)); d = ImageDraw.Draw(im)
    d.line([(26, 26), (114, 114)], fill=(255, 50, 30), width=14); d.line([(114, 26), (26, 114)], fill=(255, 50, 30), width=14); return im
ICONS = [(ban_im(), 'Cấm – Chọn'), (head(2, 120), 'Tâm Điểm'), (stamp_im(), 'Truy Nã'), (fit(art('crest_4'), 130, 130), 'Top Chuỗi')]
IC_X = [1470, 1592, 1714, 1836]; IC_Y = 92
ICON_IM = []
for (im, name), x in zip(ICONS, IC_X):
    ri = round_icon(im); ICON_IM.append((ri, (x - ri.width // 2, IC_Y - ri.height // 2)))
    rpanel(ST, (x - 58, IC_Y + 58, x + 58, IC_Y + 92), r=10, fill=(40, 14, 10, 235), border=(200, 150, 70, 255), w=2)
    txt(ST, (x, IC_Y + 75), name, font(F_BLACK, 19), (255, 235, 190))
ICON_GLOW = glow_disc(200, (255, 190, 60), 220)

# --- 5. BXH (phải)
PX0, PY0, PX1, PY1 = 1400, 210, 1892, 770
rpanel(ST, (PX0, PY0, PX1, PY1), r=18, fill=(14, 8, 28, 228), border=(220, 170, 80, 255), w=3)
tabs = ['Liên Server', 'Top Chuỗi', 'Truy Nã']
tw_ = (PX1 - PX0 - 24) / 3
for i, t in enumerate(tabs):
    x0 = PX0 + 12 + i * tw_; on = i == 0
    rpanel(ST, (x0 + 3, PY0 + 12, x0 + tw_ - 3, PY0 + 62), r=12, fill=(250, 170, 40, 255) if on else (40, 22, 50, 235),
           border=(255, 235, 170, 255) if on else (120, 90, 140, 255), w=2)
    txt(ST, (x0 + tw_ / 2, PY0 + 37), t, font(F_BLACK, 23), (80, 20, 0) if on else (225, 215, 240))
rows = [('KageSlayer', 'S3', '2.480', 3, True), ('HắcLongVN', 'S1', '2.360', 4, False), ('LeeTốcĐộ', 'S5', '2.340', 5, False),
        ('BóngĐêm', 'S2', '2.320', 6, True), ('MinatoX', 'S4', '2.300', 7, False)]
for i, (nm, sv, rp, hi, wanted) in enumerate(rows):
    y = PY0 + 112 + i * 76
    ImageDraw.Draw(ST).line([(PX0 + 18, y + 38), (PX1 - 18, y + 38)], fill=(80, 60, 90), width=1)
    if i < 3:
        md = fit(Image.open(os.path.join(RES, 'leaderboard/medal_%d.png' % (i + 1))).convert('RGBA'), 62, 62)
        ST.alpha_composite(md, (PX0 + 50 - md.width // 2, y - md.height // 2))
    else: txt(ST, (PX0 + 50, y), str(i + 1), font(F_BLACK, 30), (235, 230, 245), stroke=2)
    hh = head(hi, 58); d = ImageDraw.Draw(ST)
    d.rounded_rectangle((PX0 + 92, y - 32, PX0 + 156, y + 32), 8, fill=(30, 20, 40), outline=(255, 200, 90) if i < 3 else (150, 150, 170), width=3)
    ST.alpha_composite(hh, (PX0 + 95, y - 29))
    txt(ST, (PX0 + 172, y - 10), nm, font(F_BLACK, 25), (255, 255, 255), anchor='lm', stroke=2, sf=(10, 3, 20))
    txt(ST, (PX0 + 172, y + 18), sv + ' · ' + ('Truyền Thuyết' if i < 2 else 'Kage I'), font(F_BOLD, 18), (255, 210, 120) if i < 2 else (255, 150, 90), anchor='lm')
    txt(ST, (PX1 - 22, y), rp + ' RP', font(F_BLACK, 26), (255, 205, 90), anchor='rm', stroke=2, sf=(30, 8, 0))
WANT_ROWS = [i for i, r in enumerate(rows) if r[4]]
rpanel(ST, (PX0 + 110, PY1 - 66, PX1 - 110, PY1 - 18), r=14, fill=(60, 34, 10, 240), border=GOLD, w=2)
txt(ST, ((PX0 + PX1) / 2, PY1 - 42), 'Xem BXH liên server  ›', font(F_BLACK, 21), (255, 230, 170))

# --- 6. Cấm – Chọn + Tâm Điểm (trái dưới)
QX0, QX1 = 34, 620
rpanel(ST, (QX0, 640, QX1, 820), r=18, fill=(14, 6, 26, 225), border=(255, 110, 80, 255), w=3)
txt(ST, (QX0 + 22, 676), 'CẤM – CHỌN', font(F_BLACK, 32), (255, 150, 110), anchor='lm', stroke=3, sf=(50, 5, 0))
txt(ST, (QX1 - 20, 676), 'thấy đội địch · cấm 2 · chọn 5', font(F_BOLD, 21), (235, 225, 240), anchor='rm')
BANX = []
for i in range(7):
    x = QX0 + 50 + i * 80; y = 754; hh = head(9 + i, 66)
    if i < 2: hh = ImageEnhance.Brightness(hh).enhance(0.5)
    ImageDraw.Draw(ST).rounded_rectangle((x - 36, y - 36, x + 36, y + 36), 8, fill=(30, 20, 40), outline=(160, 140, 180), width=2)
    ST.alpha_composite(hh, (x - 33, y - 33)); BANX.append((x, y))
rpanel(ST, (QX0, 846, QX1, 1000), r=18, fill=(14, 6, 26, 225), border=(255, 200, 70, 255), w=3)
txt(ST, (QX0 + 22, 882), 'TÂM ĐIỂM HÔM NAY', font(F_BLACK, 28), (255, 215, 90), anchor='lm', stroke=3, sf=(50, 20, 0))
txt(ST, (QX1 - 20, 882), '+20% · đổi mỗi ngày', font(F_BOLD, 21), (235, 225, 240), anchor='rm')
FOC = []
for i in range(3):
    x = QX0 + 70 + i * 100; y = 946; FOC.append((x, y)); ST.alpha_composite(head(i + 2, 70), (x - 35, y - 35))
txt(ST, (QX0 + 350, 946), 'Cấm hay dùng?', font(F_BLACK, 26), (255, 255, 255), anchor='lm', stroke=2, sf=(10, 3, 20))

# --- 7. câu móc (phải dưới) — không lộ quà
txt(ST, ((PX0 + PX1) / 2, 830), 'Ai sẽ là', font(F_BLACK, 34), (235, 230, 255), stroke=4, sf=(10, 3, 30))
HOOK = layer()
hk = text_fx(HOOK, ((PX0 + PX1) / 2, 890), 'TRUYỀN THUYẾT', font(F_BLACK, 62), (255, 246, 190), (236, 140, 20), stroke=7, glow=(255, 120, 0))
txt(ST, ((PX0 + PX1) / 2, 950), 'đầu tiên của Mùa 1?', font(F_BLACK, 34), (235, 230, 255), stroke=4, sf=(10, 3, 30))
txt(ST, ((PX0 + PX1) / 2, 1004), 'Quà mùa bí mật — chỉ lộ khi chạm bậc', font(F_BOLD, 22), (255, 200, 130), stroke=2, sf=(10, 3, 0))

# --- 8. nút lớn
BTN = layer()
b = fit(art('btn_fight'), 520, 140); by = 968 - b.height // 2
BTN.alpha_composite(b, (CX - b.width // 2, by))
text_fx(BTN, (CX, 966), 'BẮT ĐẦU ĐẤU HẠNG', font(F_BLACK, 38), (255, 255, 255), (255, 225, 150), stroke=5)
BB = BTN.getbbox(); BTN = BTN.crop(BB); BTN_C = ((BB[0] + BB[2]) / 2, (BB[1] + BB[3]) / 2)
rpanel(ST, (CX - 120, 1034, CX + 120, 1072), r=14, fill=(50, 25, 8, 240), border=GOLD, w=2)
txt(ST, (CX, 1053), 'Lượt còn: 5/5', font(F_BLACK, 21), (255, 235, 190))

# ================= hạt =================
rnd = random.Random(462)
EMB = [(CX + rnd.gauss(0, 220), rnd.uniform(0, H), rnd.choice((1, 2, 2)), rnd.uniform(6, 16), rnd.uniform(0, 1),
        rnd.choice([(255, 190, 80), (255, 140, 40), (255, 230, 150)])) for _ in range(54)]
TWK = [(rnd.uniform(380, 1380), rnd.uniform(40, 620), rnd.uniform(20, 46), rnd.uniform(0, 1)) for _ in range(12)] + \
      [(450 + rnd.uniform(-120, 120), 170 + rnd.uniform(-120, 120), rnd.uniform(24, 40), rnd.uniform(0, 1)) for _ in range(5)] + \
      [((bx0 + bx1) / 2 + rnd.uniform(-90, 90), 140 + rnd.uniform(-80, 80), rnd.uniform(20, 34), rnd.uniform(0, 1)) for _ in range(4)]

def sweep(mask, box, t, width=90, a=170):
    if not (0 <= t < 1): return None
    l, tp, r, bt = box; x = l - width * 2 + (r - l + width * 4) * t
    band = Image.new('L', mask.size, 0)
    ImageDraw.Draw(band).polygon([(x, tp), (x + width, tp), (x + width - (bt - tp) * 0.5, bt), (x - (bt - tp) * 0.5, bt)], fill=a)
    band = band.filter(ImageFilter.GaussianBlur(14))
    im = Image.new('RGBA', mask.size, (255, 255, 240, 0)); im.putalpha(ImageChops.multiply(band, mask)); return im
def tmask(lay): return lay.getchannel('A').point(lambda v: 255 if v > 200 else 0)
M_RANK, M_BAN, M_HOOK = tmask(RANK_T), tmask(BAN_T), tmask(HOOK)

def frame(p, fi):
    P = BG.copy()
    P.alpha_composite(RAYS.rotate(-p * 360 / 28 * 2, resample=Image.BICUBIC), (CX - 550, FEET - 300 - 550))
    P.alpha_composite(alpha_mul(AURA, 0.75 + 0.25 * math.sin(TAU * p * 2)), (CX - 350, FEET - 300 - 350))
    # bệ + vòng sáng
    P.alpha_composite(PED, (CX - PED.width // 2, FEET - PED.height // 2 - 10))
    ring = glow_disc(560, (255, 150, 40), round(150 + 60 * math.sin(TAU * p * 2))).resize((560, 160))
    P.alpha_composite(ring, (CX - 280, FEET - 90))
    # lửa (trộn 3 bộ theo pha) + nhân vật
    k = (p * 3) % 1; a_, b_ = FL[int(p * 3) % 3], FL[(int(p * 3) + 1) % 3]
    fl = Image.blend(a_, b_, k); P.alpha_composite(fl, (CX - 380, FEET - 800))
    m = model_at(fi); m = m.resize((round(m.width * MS), round(m.height * MS)), Image.LANCZOS)
    P.alpha_composite(m, (CX - m.width // 2, FEET - m.height + 10))
    P.alpha_composite(alpha_mul(fl, 0.3), (CX - 380, FEET - 800))   # lửa phía trước mờ
    # huy hiệu bậc
    P.alpha_composite(alpha_mul(CREST_GLOW, 0.7 + 0.3 * math.sin(TAU * p)), (450 - 260, 172 - 260))
    s = 1 + 0.03 * math.sin(TAU * p); c = C4.resize((round(C4.width * s), round(C4.height * s)), Image.LANCZOS)
    P.alpha_composite(c, (450 - c.width // 2, 172 - c.height // 2))
    # tàn lửa
    el = layer(); ed = ImageDraw.Draw(el)
    for (x, y, r, sp, ph, col) in EMB:
        yy = (y - p * H * sp / 8) % H; xx = x + 14 * math.sin(TAU * (p * 2 + ph)); a = round(210 * (0.5 + 0.5 * math.sin(TAU * (p * 3 + ph))))
        ed.ellipse([xx - r * 2, yy - r * 2, xx + r * 2, yy + r * 2], fill=col + (a // 4,)); ed.ellipse([xx - r, yy - r, xx + r, yy + r], fill=col + (a,))
    P.alpha_composite(el.filter(ImageFilter.GaussianBlur(1)))
    P.alpha_composite(ST)
    for lay, msk in ((BAN_T, M_BAN), (RANK_T, M_RANK), (HOOK, M_HOOK)): P.alpha_composite(lay)
    for msk, off in ((M_RANK, 0.0), (M_BAN, 0.33), (M_HOOK, 0.66)):
        bb = msk.getbbox(); w_ = sweep(msk, bb, ((p - off) % 1) * 1.7)
        if w_: P.alpha_composite(w_)
    bsw = sweep(BARMASK, BARMASK.getbbox(), (p * 2 % 1) * 1.3, width=50, a=200)
    if bsw: P.alpha_composite(bsw)
    # biểu tượng tính năng sáng lần lượt
    cur = int(p * 4) % 4; kk = math.sin(math.pi * ((p * 4) % 1))
    for i, (ri, pos) in enumerate(ICON_IM):
        if i == cur: P.alpha_composite(alpha_mul(ICON_GLOW, kk), (pos[0] + ri.width // 2 - 100, pos[1] + ri.height // 2 - 100))
        sc = 1 + (0.08 * kk if i == cur else 0); r2 = ri.resize((round(ri.width * sc), round(ri.height * sc)), Image.LANCZOS)
        P.alpha_composite(r2, (pos[0] + ri.width // 2 - r2.width // 2, pos[1] + ri.height // 2 - r2.height // 2))
    # dấu ✕ cấm (đập) + vòng Tâm Điểm
    d = ImageDraw.Draw(P); kb = 0.5 + 0.5 * math.sin(TAU * p * 2)
    for (x, y) in BANX[:2]:
        r = 26 + 4 * kb; d.line([(x - r, y - r), (x + r, y + r)], fill=(255, 50, 30), width=10); d.line([(x + r, y - r), (x - r, y + r)], fill=(255, 50, 30), width=10)
    for i, (x, y) in enumerate(FOC):
        g = glow_disc(130, (255, 200, 60), round(120 + 110 * max(0, math.sin(TAU * (p * 2 - i / 3))))); P.alpha_composite(g, (x - 65, y - 65))
        P.alpha_composite(head(i + 2, 70) if fi == 0 else HEADS_FOC[i], (x - 35, y - 35))
    # con dấu truy nã trên BXH (đập)
    for i in WANT_ROWS:
        y = PY0 + 112 + i * 76; sc = 1 + 0.08 * kb; st_ = STAMP_S.resize((round(STAMP_S.width * sc), round(STAMP_S.height * sc)), Image.LANCZOS)
        P.alpha_composite(st_, (PX0 + 124 - st_.width // 2, y - 30 - st_.height // 2))
    # nút
    s = 1 + 0.04 * max(0, math.sin(TAU * p * 2)) ** 2
    bt = BTN.resize((round(BTN.width * s), round(BTN.height * s)), Image.LANCZOS)
    bsw = sweep(bt.getchannel('A'), (0, 0, bt.width, bt.height), ((p - 0.25) % 1) * 1.4, width=60, a=150)
    if bsw: bt = bt.copy(); bt.alpha_composite(bsw)
    P.alpha_composite(bt, (round(BTN_C[0] - bt.width / 2), round(BTN_C[1] - bt.height / 2)))
    for (x, y, r, ph) in TWK:
        k = max(0, math.sin(TAU * (p * 2 + ph))) ** 2
        if k < 0.05: continue
        sz = max(4, round(r * (0.5 + 0.7 * k))); sp = alpha_mul(SPARK.resize((sz, sz), Image.LANCZOS), k).rotate(p * 180, resample=Image.BICUBIC)
        P.alpha_composite(sp, (round(x - sz / 2), round(y - sz / 2)))
    return P.convert('RGB')
HEADS_FOC = [head(i + 2, 70) for i in range(3)]
STAMP_S = fit(stamp_im(), 78, 78)

frame(0.06, 0).save(OUT + '.jpg', quality=93); print('OK', OUT + '.jpg')
if ANIM:
    N = len(mframes); tmp = tempfile.mkdtemp(prefix='poster3_')
    for f in range(N): frame(f / N, f).save(os.path.join(tmp, 'p%04d.png' % f))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '20', '-stream_loop', '2', '-i', os.path.join(tmp, 'p%04d.png'),
                    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '19', '-movflags', '+faststart', OUT + '.mp4'], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '20', '-i', os.path.join(tmp, 'p%04d.png'), '-vf',
                    'scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=220[p];[b][p]paletteuse=dither=sierra2_4a',
                    '-loop', '0', OUT + '.gif'], check=True)
    shutil.rmtree(tmp); print('OK', OUT + '.mp4', OUT + '.gif', N)
