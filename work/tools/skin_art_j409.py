#!/usr/bin/env python3
"""J409: ảnh thẻ/preview/đầu cho skin mới từ ảnh chụp mô hình (tools/click/scenarios/j409_render.js, nền đen + nền trắng
=> alpha chính xác).  Chạy: work/venv/bin/python -I work/tools/skin_art_j409.py <thư_mục_ảnh_chụp>
Khuôn như Haku: card (hiển thị 128x129 ⇒ làm 256x258, không méo), full 243x560 (hiển thị 150x345), head 112x128.
Chibi không kéo giãn: vừa chiều rộng, đặt đáy khung, có vầng sáng theo chủ đề + bóng đất."""
import sys
import numpy as np
from PIL import Image, ImageFilter
SRC = sys.argv[1].rstrip('/') + '/'
OUT = __file__.rsplit('/tools/', 1)[0] + '/client/res/skin_art/'
SETS = {  # key: (model, glow rgb)
    'zetsu_six': ('10560s1', (255, 214, 120)), 'zetsu_ten': ('10560s2', (150, 90, 220)), 'zetsu_both': ('10560s3', (255, 120, 180)),
    'rin_xmas': ('10650s1', (255, 90, 90)), 'toneri_snow': ('10710s1', (140, 200, 255)),
    'naruto_wedding': ('10960s1', (255, 170, 210)), 'boruto_ice': ('11000s1', (120, 210, 255)),
}
def fg(m):
    b = np.asarray(Image.open(SRC + 'r_%s_b.png' % m).convert('RGB'), dtype=np.float32)
    w = np.asarray(Image.open(SRC + 'r_%s_w.png' % m).convert('RGB'), dtype=np.float32)
    a = np.clip(1 - (w - b).mean(axis=2) / 255.0, 0, 1)
    a[:4] = 0; a[-4:] = 0; a[:, :4] = 0; a[:, -4:] = 0
    a[a < 0.03] = 0
    rgb = np.where(a[..., None] > 0, b / np.maximum(a[..., None], 0.03), 0)
    im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8), 'RGBA')
    return im.crop(im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
def glow(size, rgb, cy, rx, ry, k=0.55):
    w, h = size
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((x - w / 2) / rx) ** 2 + ((y - cy) / ry) ** 2)
    a = np.clip(1 - d, 0, 1) ** 1.6 * k * 255
    g = np.zeros((h, w, 4), np.uint8); g[..., 0], g[..., 1], g[..., 2] = rgb; g[..., 3] = a
    return Image.fromarray(g, 'RGBA')
def fit(im, box_w, box_h):
    s = min(box_w / im.width, box_h / im.height)
    return im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
def put(canvas, im, cx, bottom):
    canvas.alpha_composite(im, (round(cx - im.width / 2), round(bottom - im.height)))
HEADS = len(sys.argv) > 2 and sys.argv[2] == '--heads'
for key, (m, rgb) in ([] if HEADS else SETS.items()):
    ch = fg(m)
    # full 243x560
    cv = Image.new('RGBA', (243, 560)); cv.alpha_composite(glow((243, 560), rgb, 400, 130, 190, 0.6))
    sh = Image.new('RGBA', (243, 560)); a = glow((243, 560), (0, 0, 0), 522, 80, 12, 0.5); sh.alpha_composite(a); cv.alpha_composite(sh)
    p = fit(ch, 232, 470); put(cv, p, 121.5, 528); cv.save(OUT + key + '_full.png', optimize=True)
    # card 256x258: nửa trên (đầu + thân), vừa khung
    wide = ch.width > ch.height  # Thập Vĩ: thú khổng lồ ⇒ lấy cả bức
    top = ch if wide else ch.crop((0, 0, ch.width, int(ch.height * 0.62)))
    cv = Image.new('RGBA', (256, 258)); cv.alpha_composite(glow((256, 258), rgb, 140, 130, 130, 0.65))
    p = fit(top, 240, 236); put(cv, p, 128, 252); cv.save(OUT + key + '_card.png', optimize=True)
    # head 112x128: phần đầu
    hd = ch.crop((0, 0, ch.width, int(ch.height * (0.8 if wide else 0.42))))
    cv = Image.new('RGBA', (112, 128)); cv.alpha_composite(glow((112, 128), rgb, 70, 60, 60, 0.5))
    p = fit(hd, 104, 120); put(cv, p, 56, 124); cv.save(OUT + key + '_head.png', optimize=True)
    print('OK', key, ch.size)

# J415: chân dung 100x100 (head_<id>s<n>.png) cùng khuôn head_<id>.jpg gốc: nền trong suốt, mặt giữa, đầu + vai.
def portrait(m, frac=0.50):
    ch = fg(m); a = np.asarray(ch.getchannel('A')) > 40
    top = a[:max(8, int(ch.height * 0.3))]
    cx = np.where(top)[1].mean()
    side = int(ch.height * frac)
    x0 = int(cx - side / 2)
    cv = Image.new('RGBA', (side, side)); cv.alpha_composite(ch.crop((x0, 0, x0 + side, side)).convert('RGBA') if x0 >= 0 else ch.crop((0, 0, side, side)))
    bg = Image.new('RGBA', (side, side), (0, 0, 0, 255)); bg.alpha_composite(cv)  # nền đen đặc như head_<id>.jpg gốc
    return bg.resize((100, 100), Image.LANCZOS).convert('RGB')
if HEADS:
    import os
    os.makedirs(OUT + 'heads', exist_ok=True)
    for m in ['10190s1', '10191s1', '10710s1', '10711s1', '11000s1', '11001s1']:
        portrait(m, float(os.environ.get('HEAD_FRAC', '0.6'))).save(OUT + 'heads/head_%s.png' % m, optimize=True); print('head', m)
