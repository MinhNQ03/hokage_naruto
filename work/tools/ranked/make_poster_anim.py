#!/usr/bin/env python3
"""J462 poster ĐỘNG (1080x1350, vòng lặp liền mạch) — MP4 + GIF.
Chạy: python3 -I work/tools/ranked/make_poster_anim.py <thư_mục_khung_quay_game> <ra_không_đuôi> [dòng_ngày]
Khung quay game do tools/ranked/record.js tạo (f0000.jpg…). Mọi chuyển động tuần hoàn theo số khung ⇒ GIF lặp không giật."""
import os, sys, math, random, glob, subprocess, shutil, tempfile
from PIL import Image, ImageDraw, ImageFilter, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
REC, OUT = sys.argv[1], sys.argv[2]
DATE = sys.argv[3] if len(sys.argv) > 3 else 'MÙA 1 · 14 NGÀY · LIÊN SERVER'
# dùng lại hàm vẽ của poster tĩnh (phần trước khi vẽ)
_src = open(os.path.join(HERE, 'make_poster.py'), encoding='utf-8').read()
_g = {'__file__': os.path.join(HERE, 'make_poster.py')}
sys.argv = [sys.argv[0], 'x', 'x']
exec(_src[:_src.index('P = Image.new')], _g)
art, cover, fit, text_fx, rays, glow_disc, panel, font = (_g[k] for k in
    ('art', 'cover', 'fit', 'text_fx', 'rays', 'glow_disc', 'panel', 'font'))
F_BLACK, F_BOLD, G, W, H = _g['F_BLACK'], _g['F_BOLD'], _g['G'], 1080, 1350
SPARK = Image.open(os.path.join(HERE, '../../client/res/leaderboard/sparkle.png')).convert('RGBA')
frames = sorted(glob.glob(os.path.join(REC, 'f*.jpg')))
N = len(frames); assert N >= 10, 'thiếu khung quay'
TAU = 2 * math.pi
def layer(): return Image.new('RGBA', (W, H), (0, 0, 0, 0))
def alpha_mul(im, k):
    im = im.copy(); im.putalpha(im.getchannel('A').point(lambda v: round(v * max(0, min(1, k))))); return im

# ---------- lớp tĩnh ----------
BG = Image.new('RGBA', (W, H), (0, 0, 0, 255))
from PIL import ImageEnhance
bg = cover(Image.open(os.path.join(G, 'bg_ranked.png')).convert('RGB'), W, H)
BG.paste(ImageEnhance.Brightness(bg).enhance(0.8), (0, 0))
sh = layer(); d = ImageDraw.Draw(sh)
for y in range(H):
    t = y / H; a = 120 if t < 0.25 else round(120 + (t - 0.25) / 0.75 * 135)
    if t < 0.12: a = round(170 - t / 0.12 * 50)
    d.line([(0, y), (W, y)], fill=(8, 2, 22, min(245, a)))
BG.alpha_composite(sh)

RAYS = rays(900, (255, 200, 80), alpha=85)
GLOW = glow_disc(720, (255, 170, 40), 230)
C5 = fit(art('crest_5'), 380, 380)

TOP = layer()          # chữ + thang + bảng tính năng (trên lớp động phía sau)
tag_f = font(F_BLACK, 30); lbl = 'TÍNH NĂNG MỚI'
tw = ImageDraw.Draw(TOP).textlength(lbl, font=tag_f)
panel(TOP, (W / 2 - tw / 2 - 40, 40, W / 2 + tw / 2 + 40, 92), r=26, fill=(170, 20, 20, 235), border=(255, 214, 120, 255), w=3)
ImageDraw.Draw(TOP).text((W / 2, 66), lbl, font=tag_f, anchor='mm', fill=(255, 240, 200))
for sx_ in (W / 2 - tw / 2 - 14, W / 2 + tw / 2 + 14):
    ImageDraw.Draw(TOP).polygon([(sx_, 56), (sx_ + 9, 66), (sx_, 76), (sx_ - 9, 66)], fill=(255, 214, 120))
TITLE = layer()
tb1 = text_fx(TITLE, (W / 2, 170), 'ĐẤU HẠNG', font(F_BLACK, 128), (255, 246, 190), (236, 140, 20), stroke=9, glow=(255, 120, 0))
TITLE2 = layer()
tb2 = text_fx(TITLE2, (W / 2, 628), 'NHẪN GIẢ', font(F_BLACK, 112), (255, 255, 255), (160, 200, 255), stroke=9, glow=(90, 120, 255))
ImageDraw.Draw(TITLE2).text((W / 2, 700), DATE, font=font(F_BLACK, 30), anchor='mm', fill=(255, 214, 120), stroke_width=4, stroke_fill=(20, 5, 0))
# mặt nạ chữ (để vệt sáng chỉ chạy trên chữ)
def text_mask(xy, s, f):
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).text(xy, s, font=f, anchor='mm', fill=255); return m
M1 = text_mask((W / 2, 170), 'ĐẤU HẠNG', font(F_BLACK, 128))
M2 = text_mask((W / 2, 628), 'NHẪN GIẢ', font(F_BLACK, 112))

names = ['Hạ Nhẫn', 'Trung Nhẫn', 'Thượng Nhẫn', 'Ám Bộ', 'Kage', 'Truyền Thuyết']
cols = [(220, 150, 90), (200, 220, 230), (255, 210, 90), (200, 140, 255), (255, 120, 60), (255, 225, 110)]
y0 = 728; cw = W / 6
LAD = []  # (glow, pos, crest, pos)
for i in range(6):
    sz = 118 + i * 8; cx = cw * i + cw / 2; cy = y0 + 70
    g = glow_disc(sz + 90, cols[i], 200); c = fit(art('crest_%d' % i), sz, sz)
    LAD.append((g, (round(cx - g.width / 2), round(cy - g.height / 2)), c, (round(cx - c.width / 2), round(cy - c.height / 2))))
    ImageDraw.Draw(TOP).text((cx, y0 + 150), names[i], font=font(F_BLACK, 23), anchor='mm', fill=cols[i], stroke_width=3, stroke_fill=(10, 3, 20))
    if i < 5:
        ax = cw * (i + 1); ImageDraw.Draw(TOP).polygon([(ax - 7, y0 + 62), (ax + 9, y0 + 72), (ax - 7, y0 + 82)], fill=(255, 214, 120))

sw = 520; sx, sy = 40, 912
s0 = Image.open(frames[0]); shh = round(s0.height * sw / s0.width)
panel(TOP, (sx - 8, sy - 8, sx + sw + 8, sy + shh + 8), r=14, fill=(0, 0, 0, 255), border=(255, 214, 120, 255), w=4)
feats = [('chest_open', 'Quà thăng bậc', 'tới 8.000 KC / bậc'), ('crest_3', 'Chọn đối thủ', 'Dễ · Cân sức · Thử thách'),
         ('chest', 'Quà cuối mùa', 'tới 12.000 KC + Top 10.000'), ('crest_4', 'Phục thù', 'xem lại trận · đánh trả')]
fx, fy = 590, 906
FEAT_IC = []
for k, (ic, t1, t2) in enumerate(feats):
    y = fy + k * 74
    panel(TOP, (fx, y, W - 36, y + 64), r=16, fill=(16, 8, 40, 225), border=(140, 110, 230, 255), w=2)
    FEAT_IC.append((fit(art(ic), 56, 56), (fx + 8, y + 4)))
    ImageDraw.Draw(TOP).text((fx + 74, y + 18), t1, font=font(F_BLACK, 26), anchor='lm', fill=(255, 220, 120))
    ImageDraw.Draw(TOP).text((fx + 74, y + 46), t2, font=font(F_BOLD, 21), anchor='lm', fill=(225, 225, 245))
ImageDraw.Draw(TOP).text((W // 2, H - 14), 'Làng  ›  Đấu Trường  ›  Đấu Hạng Nhẫn Giả', font=font(F_BOLD, 22), anchor='mb',
                         fill=(230, 230, 250), stroke_width=3, stroke_fill=(0, 0, 0))
BTN = layer()
b = fit(art('btn_fight'), 470, 150); by = H - 42 - b.height
BTN.alpha_composite(b, (W // 2 - b.width // 2, by))
text_fx(BTN, (W // 2, by + b.height // 2 - 2), 'LEO HẠNG NGAY!', font(F_BLACK, 40), (255, 255, 255), (255, 225, 150), stroke=5)
BTN_BOX = BTN.getbbox(); BTN = BTN.crop(BTN_BOX); BTN_C = ((BTN_BOX[0] + BTN_BOX[2]) / 2, (BTN_BOX[1] + BTN_BOX[3]) / 2)
BMASK = BTN.getchannel('A')

# ---------- hạt (tuần hoàn theo N) ----------
rnd = random.Random(462)
EMB = [(rnd.uniform(0, W), rnd.uniform(0, H), rnd.choice((1, 2)), rnd.uniform(6, 16), rnd.uniform(0, 1),
        rnd.choice([(255, 190, 80), (255, 140, 40), (255, 230, 150)])) for _ in range(46)]
TWK = [(W / 2 + rnd.uniform(-230, 230), 230 + rnd.uniform(0, 360), rnd.uniform(26, 60), rnd.uniform(0, 1)) for _ in range(10)] + \
      [(rnd.uniform(40, W - 40), rnd.uniform(110, 560), rnd.uniform(18, 34), rnd.uniform(0, 1)) for _ in range(8)] + \
      [(cw * i + cw / 2 + rnd.uniform(-40, 40), y0 + 70 + rnd.uniform(-50, 30), rnd.uniform(20, 32), rnd.uniform(0, 1)) for i in range(6)]

def sweep(mask, box, t, width=90, a=170):
    """Vệt sáng chéo chạy qua box khi t∈[0,1); ngoài khoảng đó không vẽ."""
    if not (0 <= t < 1): return None
    l, tp, r, bt = box; x = l - width * 2 + (r - l + width * 4) * t
    band = Image.new('L', mask.size, 0)
    ImageDraw.Draw(band).polygon([(x, tp), (x + width, tp), (x + width - (bt - tp) * 0.5, bt), (x - (bt - tp) * 0.5, bt)], fill=a)
    band = band.filter(ImageFilter.GaussianBlur(14))
    im = Image.new('RGBA', mask.size, (255, 255, 240, 0)); im.putalpha(ImageChops.multiply(band, mask)); return im

def frame(f):
    p = f / N
    P = BG.copy()
    # tia xoay (28 tia ⇒ xoay 360/28 mỗi vòng là liền mạch) + quầng nhịp thở
    P.alpha_composite(RAYS.rotate(-p * 360 / 28 * 2, resample=Image.BICUBIC), (W // 2 - 450, 30))
    P.alpha_composite(alpha_mul(GLOW, 0.72 + 0.28 * math.sin(TAU * p)), (W // 2 - 360, 70))
    s = 1 + 0.035 * math.sin(TAU * p); c = C5.resize((round(C5.width * s), round(C5.height * s)), Image.LANCZOS)
    P.alpha_composite(c, (W // 2 - c.width // 2, 225 + 190 - c.height // 2 + round(6 * math.sin(TAU * p + 1))))
    # tàn lửa bay lên
    el = layer(); ed = ImageDraw.Draw(el)
    for (x, y, r, sp, ph, col) in EMB:
        yy = (y - p * H * sp / 8) % H; xx = x + 14 * math.sin(TAU * (p * 2 + ph))
        a = round(200 * (0.5 + 0.5 * math.sin(TAU * (p * 3 + ph))))
        ed.ellipse([xx - r * 2, yy - r * 2, xx + r * 2, yy + r * 2], fill=col + (a // 4,))
        ed.ellipse([xx - r, yy - r, xx + r, yy + r], fill=col + (a,))
    P.alpha_composite(el.filter(ImageFilter.GaussianBlur(1)))
    # thang bậc: quầng sáng chạy lần lượt từ Hạ Nhẫn → Truyền Thuyết
    for i, (g, gp, cr, cp) in enumerate(LAD):
        k = 0.25 + 0.75 * max(0, math.cos(TAU * (p - i / 6))) ** 3
        P.alpha_composite(alpha_mul(g, k), gp)
        P.alpha_composite(cr, (cp[0], cp[1] - round(5 * max(0, math.cos(TAU * (p - i / 6))) ** 3)))
    P.alpha_composite(TOP)
    P.alpha_composite(TITLE); P.alpha_composite(TITLE2)
    for m, bb, off in ((M1, tb1, 0.0), (M2, tb2, 0.5)):
        sw_ = sweep(m, bb, ((p - off) % 1) * 1.6)
        if sw_: P.alpha_composite(sw_)
    # đoạn quay game trong khung vàng
    g = Image.open(frames[f]).convert('RGB').resize((sw, shh), Image.LANCZOS); P.paste(g, (sx, sy))
    for k, (ic, pos) in enumerate(FEAT_IC):
        P.alpha_composite(ic, (pos[0], pos[1] - round(3 * math.sin(TAU * (p + k / 4)))))
    # nút: nhịp phồng + vệt sáng
    s = 1 + 0.04 * max(0, math.sin(TAU * p * 2)) ** 2
    bt = BTN.resize((round(BTN.width * s), round(BTN.height * s)), Image.LANCZOS)
    bsw = sweep(bt.getchannel('A'), (0, 0, bt.width, bt.height), ((p - 0.25) % 1) * 1.4, width=60, a=150)
    if bsw: bt = bt.copy(); bt.alpha_composite(bsw)
    P.alpha_composite(bt, (round(BTN_C[0] - bt.width / 2), round(BTN_C[1] - bt.height / 2)))
    # lấp lánh 4 cánh
    for (x, y, r, ph) in TWK:
        k = max(0, math.sin(TAU * (p * 2 + ph))) ** 2
        if k < 0.05: continue
        sz = max(4, round(r * (0.5 + 0.7 * k))); sp = alpha_mul(SPARK.resize((sz, sz), Image.LANCZOS), k)
        sp = sp.rotate(p * 180, resample=Image.BICUBIC)
        P.alpha_composite(sp, (round(x - sz / 2), round(y - sz / 2)))
    return P.convert('RGB')

tmp = tempfile.mkdtemp(prefix='poster_')
for f in range(N):
    frame(f).save(os.path.join(tmp, 'p%04d.png' % f))
fps = 20
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(fps), '-stream_loop', '2', '-i', os.path.join(tmp, 'p%04d.png'),
                '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', OUT + '.mp4'], check=True)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(fps), '-i', os.path.join(tmp, 'p%04d.png'), '-vf',
                'scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=200[p];[b][p]paletteuse=dither=sierra2_4a',
                '-loop', '0', OUT + '.gif'], check=True)
shutil.copy(os.path.join(tmp, 'p0000.png'), OUT + '_f0.png'); shutil.copy(os.path.join(tmp, 'p%04d.png' % (N // 2)), OUT + '_f1.png')
shutil.rmtree(tmp)
print('OK', OUT + '.mp4', OUT + '.gif', N, 'khung')
