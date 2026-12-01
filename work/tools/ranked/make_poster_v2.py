#!/usr/bin/env python3
"""J462 poster NGANG 1920x1080 — khoe tính năng như ảnh màn game có chú thích số.
Chạy: python3 -I work/tools/ranked/make_poster_v2.py <ảnh_màn_chính.png> <ảnh_chọn_đối_thủ.png> <ra_không_đuôi> [thư_mục_khung_quay]
 - luôn ra <ra>.jpg (tĩnh); có thư mục khung quay (record.js) ⇒ thêm <ra>.mp4 + <ra>.gif (lặp liền mạch)."""
import os, sys, math, random, glob, subprocess, shutil, tempfile
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
MAIN, FOES, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
REC = sys.argv[4] if len(sys.argv) > 4 else None
_src = open(os.path.join(HERE, 'make_poster.py'), encoding='utf-8').read()
_g = {'__file__': os.path.join(HERE, 'make_poster.py')}
_argv = sys.argv; sys.argv = [sys.argv[0], 'x', 'x']
exec(_src[:_src.index('P = Image.new')], _g); sys.argv = _argv
art, cover, fit, text_fx, rays, glow_disc, panel, font = (_g[k] for k in
    ('art', 'cover', 'fit', 'text_fx', 'rays', 'glow_disc', 'panel', 'font'))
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

# ================= lớp tĩnh =================
BG = Image.new('RGBA', (W, H), (0, 0, 0, 255))
bg = cover(Image.open(os.path.join(G, 'bg_ranked.png')).convert('RGB'), W, H).filter(ImageFilter.GaussianBlur(2))
BG.paste(ImageEnhance.Brightness(bg).enhance(0.6), (0, 0))
sh = layer(); d = ImageDraw.Draw(sh)
for x in range(W):   # trái tối hơn để chữ nổi, phải sáng nhẹ quanh ảnh màn
    t = x / W; d.line([(x, 0), (x, H)], fill=(10, 3, 26, round(150 - 90 * t)))
BG.alpha_composite(sh)
vg = Image.new('L', (W, H), 0); ImageDraw.Draw(vg).ellipse([-300, -250, W + 300, H + 250], fill=255)
vg = ImageChops.invert(vg.filter(ImageFilter.GaussianBlur(160)))
v = Image.new('RGBA', (W, H), (0, 0, 0, 0)); v.putalpha(vg.point(lambda a: round(a * 0.85))); BG.alpha_composite(v)

LX = 390   # tâm cột trái
RAYS = rays(820, (255, 200, 80), alpha=80)
GLOW = glow_disc(640, (255, 160, 40), 220)
C5 = fit(art('crest_5'), 300, 300)

TOP = layer()
# nhãn
tag_f = font(F_BLACK, 28); lbl = 'TÍNH NĂNG MỚI  ·  MÙA 1'
tw = ImageDraw.Draw(TOP).textlength(lbl, font=tag_f)
panel(TOP, (LX - tw / 2 - 44, 34, LX + tw / 2 + 44, 84), r=25, fill=(175, 22, 22, 240), border=(255, 214, 120, 255), w=3)
txt(TOP, (LX, 59), lbl, tag_f, (255, 240, 200))
for sx_ in (LX - tw / 2 - 18, LX + tw / 2 + 18):
    ImageDraw.Draw(TOP).polygon([(sx_, 49), (sx_ + 9, 59), (sx_, 69), (sx_ - 9, 59)], fill=GOLD)
TITLE = layer()
tb1 = text_fx(TITLE, (LX, 448), 'ĐẤU HẠNG', font(F_BLACK, 120), (255, 246, 190), (236, 140, 20), stroke=10, glow=(255, 120, 0))
tb2 = text_fx(TITLE, (LX, 566), 'NHẪN GIẢ', font(F_BLACK, 108), (255, 255, 255), (160, 200, 255), stroke=9, glow=(90, 120, 255))
def tmask(xy, s, f):
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).text(xy, s, font=f, anchor='mm', fill=255); return m
M1 = tmask((LX, 448), 'ĐẤU HẠNG', font(F_BLACK, 120)); M2 = tmask((LX, 566), 'NHẪN GIẢ', font(F_BLACK, 108))
txt(TOP, (LX, 640), 'CẤM – CHỌN  ·  LIÊN SERVER  ·  6 BẬC', font(F_BLACK, 30), GOLD, stroke=4, sf=(20, 5, 0))
# thang 6 bậc
names = ['Hạ Nhẫn', 'Trung Nhẫn', 'Thượng Nhẫn', 'Ám Bộ', 'Kage', 'Truyền Thuyết']
cols = [(220, 150, 90), (200, 220, 230), (255, 210, 90), (200, 140, 255), (255, 120, 60), (255, 225, 110)]
LAD = []; ly = 742; lw = 124
for i in range(6):
    cx = LX - 2.5 * lw + i * lw; sz = 92 + i * 6
    g = glow_disc(sz + 70, cols[i], 200); c = fit(art('crest_%d' % i), sz, sz)
    LAD.append((g, (round(cx - g.width / 2), round(ly - g.height / 2)), c, (round(cx - c.width / 2), round(ly - c.height / 2))))
    txt(TOP, (cx, ly + 66), names[i], font(F_BLACK, 19), cols[i], stroke=3)
    if i < 5:
        ax = cx + lw / 2; ImageDraw.Draw(TOP).polygon([(ax - 6, ly - 8), (ax + 8, ly), (ax - 6, ly + 8)], fill=GOLD)
# dải CẤM – CHỌN: ảnh thật hàng kho 7 ninja của đối thủ (2 con đã bị cấm ✕)
DR = Image.open(FOES).convert('RGBA'); KY = DR.height / 657
def dcrop(box): return DR.crop(tuple(round(v * (DR.width / 1136 if i % 2 == 0 else KY)) for i, v in enumerate(box)))
strip = fit(dcrop((246, 58, 890, 172)), 600, 84)
panel(TOP, (LX - 340, 826, LX + 340, 922), r=16, fill=(12, 6, 30, 240), border=(255, 120, 90, 255), w=3)
txt(TOP, (LX - 326, 874), 'CẤM 2', font(F_BLACK, 22), (255, 140, 110), anchor='lm', stroke=3)
TOP.alpha_composite(strip, (LX - strip.width // 2 + 30, 874 - strip.height // 2))
BTN = layer()
b = fit(art('btn_fight'), 470, 140); by = 1000 - b.height // 2
BTN.alpha_composite(b, (LX - b.width // 2, by))
text_fx(BTN, (LX, 998), 'LEO HẠNG NGAY!', font(F_BLACK, 40), (255, 255, 255), (255, 225, 150), stroke=5)
BB = BTN.getbbox(); BTN = BTN.crop(BB); BTN_C = ((BB[0] + BB[2]) / 2, (BB[1] + BB[3]) / 2)
txt(TOP, (LX, H - 10), 'Làng  ›  Đấu Trường  ›  Đấu Hạng Nhẫn Giả', font(F_BOLD, 20), (220, 220, 245), anchor='mb', stroke=3, sf=(0, 0, 0))

# ảnh màn chính (khung vàng) + số chú thích
SX, SY, SW = 800, 54, 1084
m0 = Image.open(MAIN).convert('RGB'); SH = round(m0.height * SW / m0.width); K = SW / m0.width
glowf = Image.new('RGBA', (W, H), (255, 170, 60, 0)); gm = Image.new('L', (W, H), 0)
ImageDraw.Draw(gm).rounded_rectangle((SX - 14, SY - 14, SX + SW + 14, SY + SH + 14), 22, fill=200)
glowf.putalpha(gm.filter(ImageFilter.GaussianBlur(18))); BG.alpha_composite(glowf)
panel(TOP, (SX - 9, SY - 9, SX + SW + 9, SY + SH + 9), r=16, fill=(0, 0, 0, 0), border=(255, 214, 120, 255), w=5)
# (vị trí trên ảnh màn 1136x657, số thẻ tính năng)
SPOTS = [(404, 612, 1), (452, 120, 2), (322, 196, 3), (764, 96, 4), (893, 36, 5), (302, 461, 6)]
def badge(n, s=1.0):
    r = round(24 * s); im = Image.new('RGBA', (r * 2 + 12, r * 2 + 12), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = r + 6
    d.ellipse([c - r - 4, c - r - 4, c + r + 4, c + r + 4], fill=(60, 10, 0, 255))
    d.ellipse([c - r, c - r, c + r, c + r], fill=(255, 196, 60, 255), outline=(255, 245, 200, 255), width=3)
    d.text((c, c + 1), str(n), font=font(F_BLACK, round(30 * s)), anchor='mm', fill=(110, 20, 0)); return im

# 6 thẻ tính năng (2 hàng × 3) dưới ảnh màn
ban_ic = fit(dcrop((246, 76, 340, 176)), 110, 116)
focus_ic = fit(dcrop((560, 214, 940, 284)), 116, 60)
def stamp_icon():
    im = Image.new('RGBA', (130, 130), (0, 0, 0, 0)); s = Image.open(os.path.join(RES, 'ranked/btn_red.png')).convert('RGBA').resize((124, 50))
    im.alpha_composite(s, (3, 40)); txt(im, (65, 64), 'TRUY NÃ', font(F_BLACK, 22), (255, 240, 200), stroke=2, sf=(60, 0, 0))
    return im.rotate(12, resample=Image.BICUBIC)
FEATS = [
    (ban_ic, 'CẤM – CHỌN', ['Thấy đội địch, cấm 2,', 'chọn 5 ninja khắc chế']),
    (focus_ic, 'TÂM ĐIỂM', ['Mỗi ngày 3 ninja', '+20% — meta luôn đổi']),
    (stamp_icon(), 'TRUY NÃ', ['Chuỗi thắng ≥5 bị', 'treo thưởng tới 40 RP']),
    (fit(art('crest_4'), 112, 112), 'TOP CHUỖI', ['BXH kỷ lục chuỗi thắng', 'toàn bộ các server']),
    (fit(art('crest_3'), 112, 112), 'PHỤC THÙ', ['Xem lại trận bị đánh,', 'đánh trả nhận ×1,25 RP']),
    (fit(art('chest_open'), 116, 116), 'QUÀ MÙA', ['Rương bậc tới 8.000 KC', 'Top 1 thêm 10.000 KC']),
]
CW, CH, GX = 352, 150, 14
CY0 = SY + SH + 22
CARDS = []
for k, (ic, t1, t2) in enumerate(FEATS):
    col, row = k % 3, k // 3
    x0 = SX + col * (CW + GX); y0 = CY0 + row * (CH + 12)
    panel(TOP, (x0, y0, x0 + CW, y0 + CH), r=18, fill=(18, 8, 44, 232), border=(150, 115, 235, 255), w=2)
    TOP.alpha_composite(ic, (x0 + 66 - ic.width // 2, y0 + CH // 2 - ic.height // 2))
    txt(TOP, (x0 + 132, y0 + 40), t1, font(F_BLACK, 27), (255, 220, 120), anchor='lm', stroke=3)
    for j, line in enumerate(t2): txt(TOP, (x0 + 132, y0 + 82 + j * 28), line, font(F_BOLD, 20), (228, 228, 248), anchor='lm')
    bg_ = badge(k + 1, 0.8); TOP.alpha_composite(bg_, (x0 - 10, y0 - 12))
    CARDS.append((x0, y0))
FOCUS = []   # khung sáng cho thẻ đang được nhấn
for (x0, y0) in CARDS:
    f = Image.new('RGBA', (CW + 40, CH + 40), (255, 200, 80, 0)); m = Image.new('L', f.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((14, 14, CW + 26, CH + 26), 20, outline=255, width=6)
    f.putalpha(m.filter(ImageFilter.GaussianBlur(5))); FOCUS.append((f, (x0 - 20, y0 - 20)))

rnd = random.Random(462)
EMB = [(rnd.uniform(0, 780), rnd.uniform(0, H), rnd.choice((1, 2)), rnd.uniform(5, 14), rnd.uniform(0, 1),
        rnd.choice([(255, 190, 80), (255, 140, 40), (255, 230, 150)])) for _ in range(40)]
TWK = [(LX + rnd.uniform(-200, 200), 110 + rnd.uniform(0, 300), rnd.uniform(24, 56), rnd.uniform(0, 1)) for _ in range(9)] + \
      [(LX - 2.5 * lw + i * lw + rnd.uniform(-30, 30), ly + rnd.uniform(-40, 20), rnd.uniform(18, 30), rnd.uniform(0, 1)) for i in range(6)] + \
      [(SX + rnd.uniform(0, SW), SY + rnd.choice((0, SH)) + rnd.uniform(-8, 8), rnd.uniform(20, 34), rnd.uniform(0, 1)) for _ in range(6)]

def sweep(mask, box, t, width=90, a=170):
    if not (0 <= t < 1): return None
    l, tp, r, bt = box; x = l - width * 2 + (r - l + width * 4) * t
    band = Image.new('L', mask.size, 0)
    ImageDraw.Draw(band).polygon([(x, tp), (x + width, tp), (x + width - (bt - tp) * 0.5, bt), (x - (bt - tp) * 0.5, bt)], fill=a)
    band = band.filter(ImageFilter.GaussianBlur(14))
    im = Image.new('RGBA', mask.size, (255, 255, 240, 0)); im.putalpha(ImageChops.multiply(band, mask)); return im

def frame(p, shot):
    P = BG.copy()
    P.alpha_composite(RAYS.rotate(-p * 360 / 28 * 2, resample=Image.BICUBIC), (LX - 410, 250 - 410))
    P.alpha_composite(alpha_mul(GLOW, 0.72 + 0.28 * math.sin(TAU * p)), (LX - 320, 250 - 320))
    s = 1 + 0.035 * math.sin(TAU * p); c = C5.resize((round(C5.width * s), round(C5.height * s)), Image.LANCZOS)
    P.alpha_composite(c, (LX - c.width // 2, 248 - c.height // 2 + round(5 * math.sin(TAU * p + 1))))
    el = layer(); ed = ImageDraw.Draw(el)
    for (x, y, r, sp, ph, col) in EMB:
        yy = (y - p * H * sp / 8) % H; xx = x + 12 * math.sin(TAU * (p * 2 + ph))
        a = round(200 * (0.5 + 0.5 * math.sin(TAU * (p * 3 + ph))))
        ed.ellipse([xx - r * 2, yy - r * 2, xx + r * 2, yy + r * 2], fill=col + (a // 4,)); ed.ellipse([xx - r, yy - r, xx + r, yy + r], fill=col + (a,))
    P.alpha_composite(el.filter(ImageFilter.GaussianBlur(1)))
    for i, (g, gp, cr, cp) in enumerate(LAD):
        k = 0.25 + 0.75 * max(0, math.cos(TAU * (p - i / 6))) ** 3
        P.alpha_composite(alpha_mul(g, k), gp); P.alpha_composite(cr, (cp[0], cp[1] - round(5 * max(0, math.cos(TAU * (p - i / 6))) ** 3)))
    P.paste(shot.resize((SW, SH), Image.LANCZOS), (SX, SY))
    P.alpha_composite(TOP)
    P.alpha_composite(TITLE)
    for m, bb, off in ((M1, tb1, 0.0), (M2, tb2, 0.5)):
        w_ = sweep(m, bb, ((p - off) % 1) * 1.6)
        if w_: P.alpha_composite(w_)
    # thẻ đang nhấn lần lượt 1→6, số trên ảnh màn phồng theo
    cur = int(p * 6) % 6; kk = math.sin(math.pi * ((p * 6) % 1))
    f, fp = FOCUS[cur]; P.alpha_composite(alpha_mul(f, kk), fp)
    for (x, y, n) in SPOTS:
        bs = 1.0 + (0.35 * kk if n - 1 == cur else 0)
        bd = badge(n, bs); P.alpha_composite(bd, (round(SX + x * K - bd.width / 2), round(SY + y * K - bd.height / 2)))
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

frame(0.03, m0).save(OUT + '.jpg', quality=93)
print('OK', OUT + '.jpg')
if REC:
    frames = sorted(glob.glob(os.path.join(REC, 'f*.jpg'))); N = len(frames)
    tmp = tempfile.mkdtemp(prefix='poster2_')
    for f in range(N): frame(f / N, Image.open(frames[f]).convert('RGB')).save(os.path.join(tmp, 'p%04d.png' % f))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '20', '-stream_loop', '2', '-i', os.path.join(tmp, 'p%04d.png'),
                    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '19', '-movflags', '+faststart', OUT + '.mp4'], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '20', '-i', os.path.join(tmp, 'p%04d.png'), '-vf',
                    'scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=200[p];[b][p]paletteuse=dither=sierra2_4a',
                    '-loop', '0', OUT + '.gif'], check=True)
    shutil.rmtree(tmp); print('OK', OUT + '.mp4', OUT + '.gif', N)
