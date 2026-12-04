#!/usr/bin/env python3
"""J462 đợt 3: ảnh GIỮ CHỖ cho màn CẤM – CHỌN + GHÉP TRẬN (9 ảnh, tên = GEMINI_RANKED.md "ĐỢT 3").
Có ảnh Gemini thì import_gemini.py --ranked chép đè. Chạy: python3 -I work/tools/ranked/gen_v3_placeholders.py"""
import os, math
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/res/ranked')
GOLD, GOLD_D = (236, 190, 92), (150, 100, 30)

def vgrad(w, h, top, bot):
    im = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1); d.line([(0, y), (w, y)], fill=tuple(round(top[i] * (1 - t) + bot[i] * t) for i in range(3)) + (255,))
    return im

def draft_bg():
    w, h = 1090, 610; top = vgrad(w, h // 2, (60, 8, 12), (120, 18, 20)); bot = vgrad(w, h - h // 2, (14, 22, 70), (6, 8, 30))
    im = Image.new('RGBA', (w, h)); im.paste(top, (0, 0)); im.paste(bot, (0, h // 2))
    seam = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(seam)
    pts = [(x, h // 2 + (12 if (x // 60) % 2 else -12)) for x in range(0, w + 60, 60)]
    d.line(pts, fill=(255, 200, 90, 255), width=5)
    im.alpha_composite(seam.filter(ImageFilter.GaussianBlur(6))); im.alpha_composite(seam)
    vg = Image.new('L', (w, h), 0); ImageDraw.Draw(vg).ellipse([-200, -160, w + 200, h + 160], fill=255)
    dark = Image.new('RGBA', (w, h), (0, 0, 0, 0)); dark.putalpha(Image.eval(vg.filter(ImageFilter.GaussianBlur(90)), lambda v: 180 - v * 180 // 255))
    im.alpha_composite(dark); im.convert('RGB').save(os.path.join(OUT, 'draft_bg.jpg'), quality=88)

def slot(name, edge, inner_dim=False):
    s = 120; im = Image.new('RGBA', (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([2, 2, s - 3, s - 3], 14, outline=GOLD_D, width=4)
    d.rounded_rectangle([6, 6, s - 7, s - 7], 12, outline=edge, width=6)
    if inner_dim:
        d.rounded_rectangle([12, 12, s - 13, s - 13], 8, fill=(30, 30, 44, 200))
        d.line([(s / 2, s / 2 - 16), (s / 2, s / 2 + 16)], fill=(150, 130, 90, 255), width=5)
        d.line([(s / 2 - 16, s / 2), (s / 2 + 16, s / 2)], fill=(150, 130, 90, 255), width=5)
    for (x, y) in ((10, 10), (s - 11, 10), (10, s - 11), (s - 11, s - 11)):
        d.polygon([(x, y - 9), (x + 9, y), (x, y + 9), (x - 9, y)], fill=GOLD, outline=GOLD_D)
    im.save(os.path.join(OUT, name + '.png'))

def ban_seal():
    s = 128; im = Image.new('RGBA', (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse([10, 10, s - 10, s - 10], outline=(220, 30, 20, 235), width=12)
    d.line([(32, 32), (s - 32, s - 32)], fill=(220, 30, 20, 235), width=14)
    g = im.filter(ImageFilter.GaussianBlur(4)); g.alpha_composite(im); g.save(os.path.join(OUT, 'ban_seal.png'))

def focus_ring():
    s = 150; im = Image.new('RGBA', (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(24):
        a = 2 * math.pi * i / 24; r0, r1 = 54, 70 + (i % 3) * 4
        d.polygon([(s / 2 + r0 * math.cos(a - 0.12), s / 2 + r0 * math.sin(a - 0.12)), (s / 2 + r1 * math.cos(a), s / 2 + r1 * math.sin(a)),
                   (s / 2 + r0 * math.cos(a + 0.12), s / 2 + r0 * math.sin(a + 0.12))], fill=(255, 170, 40, 230))
    d.ellipse([18, 18, s - 18, s - 18], outline=(255, 220, 110, 255), width=6)
    g = im.filter(ImageFilter.GaussianBlur(3)); g.alpha_composite(im); g.save(os.path.join(OUT, 'focus_ring.png'))

def vs_emblem():
    s = 220; im = Image.new('RGBA', (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse([30, 30, s - 30, s - 30], fill=(120, 70, 30, 255), outline=GOLD, width=8)
    d.ellipse([52, 52, s - 52, s - 52], fill=(60, 30, 14, 255), outline=GOLD_D, width=4)
    for sgn in (1, -1):
        d.polygon([(s / 2 - 90 * sgn, 22), (s / 2 + 78 * sgn, s - 34), (s / 2 + 66 * sgn, s - 22), (s / 2 - 102 * sgn, 34)], fill=(190, 195, 210, 255))
    im.save(os.path.join(OUT, 'vs_emblem.png'))

def match_card():
    w, h = 320, 380; im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); body = vgrad(w, h, (26, 30, 70), (10, 10, 30))
    m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], 22, fill=255); im.paste(body, (0, 0), m)
    d = ImageDraw.Draw(im); d.rounded_rectangle([3, 3, w - 4, h - 4], 20, outline=GOLD, width=6)
    d.rounded_rectangle([16, 16, w - 17, 64], 10, fill=(150, 24, 24, 255), outline=GOLD_D, width=3)
    im.save(os.path.join(OUT, 'match_card.png'))

def match_radar():
    s = 360; im = Image.new('RGBA', (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for r, w in ((170, 5), (130, 3), (90, 3), (50, 2)): d.ellipse([s / 2 - r, s / 2 - r, s / 2 + r, s / 2 + r], outline=(255, 200, 90, 220), width=w)
    for i in range(48):
        a = 2 * math.pi * i / 48; r0 = 158 if i % 4 else 146
        d.line([(s / 2 + r0 * math.cos(a), s / 2 + r0 * math.sin(a)), (s / 2 + 170 * math.cos(a), s / 2 + 170 * math.sin(a))], fill=(255, 210, 110, 230), width=2)
    d.pieslice([10, 10, s - 10, s - 10], -90, -40, fill=(255, 210, 100, 90))
    g = im.filter(ImageFilter.GaussianBlur(2)); g.alpha_composite(im); g.save(os.path.join(OUT, 'match_radar.png'))

draft_bg(); slot('slot_enemy', (190, 40, 36)); slot('slot_ally', (60, 110, 220)); slot('slot_empty', (90, 90, 110), True)
ban_seal(); focus_ring(); vs_emblem(); match_card(); match_radar()
print('OK 9 ảnh giữ chỗ đợt 3')
