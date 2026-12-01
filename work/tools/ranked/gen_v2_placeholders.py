#!/usr/bin/env python3
"""J462 v2: ảnh GIỮ CHỖ (sơn mài đỏ + viền vàng) cho 7 ảnh Gemini mới — để code chạy ngay; có ảnh Gemini thì
import_gemini.py --ranked chép đè. Chạy: python3 -I work/tools/ranked/gen_v2_placeholders.py"""
import os
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/res/ranked')
GOLD, GOLD_D, RED, RED_D, NAVY = (236, 190, 92), (150, 100, 30), (170, 30, 28), (90, 12, 14), (14, 14, 34)

def vgrad(w, h, top, bot):
    im = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1); d.line([(0, y), (w, y)], fill=tuple(round(top[i] * (1 - t) + bot[i] * t) for i in range(3)) + (255,))
    return im

def rounded(im, r):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out

def frame_main():
    w, h = 240, 300; im = rounded(vgrad(w, h, (150, 26, 24), (80, 10, 12)), 26); d = ImageDraw.Draw(im)
    d.rounded_rectangle([3, 3, w - 4, h - 4], 24, outline=GOLD, width=5)
    d.rounded_rectangle([22, 22, w - 23, h - 23], 12, fill=NAVY + (240,), outline=GOLD_D, width=3)
    for (x, y) in ((14, 14), (w - 15, 14), (14, h - 15), (w - 15, h - 15)):
        d.polygon([(x, y - 11), (x + 11, y), (x, y + 11), (x - 11, y)], fill=GOLD, outline=GOLD_D)
    im.save(os.path.join(OUT, 'frame_main.png'))

def plaque():
    w, h = 560, 110; im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); body = rounded(vgrad(w - 80, 84, (185, 36, 30), (95, 14, 14)), 18)
    d = ImageDraw.Draw(body); d.rounded_rectangle([2, 2, body.width - 3, body.height - 3], 16, outline=GOLD, width=5)
    d.rounded_rectangle([12, 12, body.width - 13, body.height - 13], 10, outline=GOLD_D, width=2)
    im.paste(body, (40, 6), body); d = ImageDraw.Draw(im)
    for x in (22, w - 22):
        d.line([(x, 20), (x, 80)], fill=(200, 40, 30), width=5); d.ellipse([x - 9, 78, x + 9, 102], fill=(210, 50, 40), outline=GOLD)
    im.save(os.path.join(OUT, 'title_plaque.png'))

def tab(on):
    w, h = 70, 190; im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    paper = (246, 232, 196) if on else (128, 100, 70)
    d.rectangle([9, 14, w - 10, h - 16], fill=paper, outline=GOLD if on else (80, 60, 40), width=3)
    for y in (6, h - 22):
        d.rounded_rectangle([2, y, w - 3, y + 14], 6, fill=RED if on else (70, 40, 30), outline=GOLD if on else (90, 70, 50), width=2)
    if on: im = Image.alpha_composite(im.filter(ImageFilter.GaussianBlur(0)), im)
    im.save(os.path.join(OUT, 'tab_on.png' if on else 'tab_off.png'))

def lantern():
    w, h = 70, 120; im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.line([(35, 0), (35, 18)], fill=(60, 30, 20), width=3)
    glow = Image.new('RGBA', (w, h), (0, 0, 0, 0)); ImageDraw.Draw(glow).ellipse([4, 22, w - 4, 100], fill=(255, 150, 60, 120))
    im = Image.alpha_composite(im, glow.filter(ImageFilter.GaussianBlur(6))); d = ImageDraw.Draw(im)
    d.ellipse([10, 26, w - 10, 96], fill=(214, 44, 34), outline=(120, 16, 14), width=2)
    for x in (24, 35, 46): d.arc([x - 14, 26, x + 14, 96], 270, 90, fill=(160, 24, 20), width=2)
    d.rectangle([22, 18, 48, 28], fill=GOLD); d.rectangle([22, 94, 48, 103], fill=GOLD); d.line([(35, 103), (35, 118)], fill=GOLD, width=4)
    im.save(os.path.join(OUT, 'lantern.png'))

def btn_red():
    w, h = 170, 54; im = rounded(vgrad(w, h, (205, 50, 40), (120, 18, 16)), 16); d = ImageDraw.Draw(im)
    d.rounded_rectangle([1, 1, w - 2, h - 2], 15, outline=GOLD, width=3); d.line([(14, 8), (w - 14, 8)], fill=(255, 140, 120, 160), width=2)
    im.save(os.path.join(OUT, 'btn_red.png'))

def fx():
    # vệt sáng dọc mềm (quét chéo bằng code, hoà trộn cộng) + quầng tròn mềm — ảnh HIỆU ỨNG, không thay bằng Gemini
    w, h = 48, 160; im = Image.new('RGBA', (w, h), (255, 255, 255, 0)); px = im.load()
    for y in range(h):
        for x in range(w):
            a = max(0.0, 1 - abs(x - w / 2) / (w / 2)) ** 1.6 * max(0.0, 1 - abs(y - h / 2) / (h / 2)) ** 0.6
            px[x, y] = (255, 250, 230, round(255 * a))
    im.save(os.path.join(OUT, 'shine.png'))
    n = 128; g = Image.new('RGBA', (n, n), (255, 255, 255, 0)); px = g.load()
    for y in range(n):
        for x in range(n):
            r = ((x - n / 2) ** 2 + (y - n / 2) ** 2) ** 0.5 / (n / 2)
            px[x, y] = (255, 255, 255, round(255 * max(0.0, 1 - r) ** 2))
    g.save(os.path.join(OUT, 'glow.png'))

import sys
if '--fx' in sys.argv: fx()
else:
    for f in (frame_main, plaque, lambda: tab(True), lambda: tab(False), lantern, btn_red, fx): f()
print('OK giữ chỗ v2')
