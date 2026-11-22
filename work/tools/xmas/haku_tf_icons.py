#!/usr/bin/env python3
"""J374 — 2 icon thiên phú Haku (skill_40191.jpg, skill_40192.jpg) thêm vào atlas skill_ex_kinshiki (đã nạp sẵn
trong resource.js + có trong danh sách cập nhật nóng make.js). Chạy lại được: bỏ khung cũ cùng tên rồi xếp lại.
  python3 work/tools/xmas/haku_tf_icons.py
Nguồn: icon gốc skill_20191 (băng châm) / skill_20194 (mặt nạ Haku) trong res/skill.png + chân dung gốc Haku."""
import os, re, sys
from PIL import Image, ImageEnhance, ImageFilter, ImageDraw
RES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/res')
PORTRAIT = os.path.expanduser('~/Pictures/xmas_gemini/goc_haku/haku_chan_dung_goc.png')
S = 90

def frames(plist):
    t = open(plist, encoding='utf-8').read()
    return {m.group(1): tuple(map(int, m.groups()[1:])) for m in re.finditer(
        r'<key>([^<]+\.jpg)</key>\s*<dict>.*?textureRect</key>\s*<string>\{\{(\d+),(\d+)\},\{(\d+),(\d+)\}\}', t, re.S)}

def crop(png, plist, key):
    x, y, w, h = frames(os.path.join(RES, plist))[key]
    return Image.open(os.path.join(RES, png)).convert('RGBA').crop((x, y, x + w, y + h))

def icy(im, k=1.0):
    """Đổi tông lạnh: đỏ → xanh băng, giữ sáng/tối."""
    px = im.load()
    for yy in range(im.size[1]):
        for xx in range(im.size[0]):
            r, g, b, a = px[xx, yy]
            if r > g + 40 and r > b + 40:  # vùng đỏ (vệt mặt nạ) ⇒ xanh băng
                v = r
                px[xx, yy] = (int(v * 0.35), int(v * 0.85), min(255, int(v * 1.05) + 30), a)
    return im

def sparkle(im, pts):
    d = ImageDraw.Draw(im)
    for (x, y, r) in pts:
        d.line((x - r, y, x + r, y), fill=(230, 250, 255, 255), width=1)
        d.line((x, y - r, x, y + r), fill=(230, 250, 255, 255), width=1)
        d.line((x - r * .6, y - r * .6, x + r * .6, y + r * .6), fill=(200, 240, 255, 220), width=1)
        d.line((x - r * .6, y + r * .6, x + r * .6, y - r * .6), fill=(200, 240, 255, 220), width=1)
    return im

def rim(im):
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, S - 1, S - 1), outline=(150, 225, 255, 255), width=2)
    return im

# 40191 Ma Kính Băng Phong: nền băng châm 20191 + chân dung Haku đeo mặt nạ (đã đổi vệt đỏ sang xanh).
bg = crop('skill.png', 'skill.plist', 'skill_20191.jpg')
bg = ImageEnhance.Brightness(bg).enhance(0.85)
por = Image.open(PORTRAIT).convert('RGBA').crop((20, 20, 280, 280)).resize((78, 78), Image.LANCZOS)
por = icy(por)
glow = por.split()[3].filter(ImageFilter.GaussianBlur(3))
halo = Image.new('RGBA', por.size, (140, 220, 255, 0)); halo.putalpha(glow.point(lambda v: min(255, int(v * 0.9))))
t1 = bg.copy(); t1.alpha_composite(halo, (8, 10)); t1.alpha_composite(por, (8, 10))
t1 = rim(sparkle(t1, [(14, 16, 5), (78, 22, 4), (72, 74, 5)]))
# 40192 Băng Độn Cực Ý: icon mặt nạ 20194 đổi sang tông băng + quầng sáng.
t2 = icy(crop('skill.png', 'skill.plist', 'skill_20194.jpg'))
t2 = ImageEnhance.Color(t2).enhance(1.1)
t2 = rim(sparkle(t2, [(16, 14, 6), (76, 18, 4), (20, 76, 4)]))
NEW = {'skill_40191.jpg': t1.convert('RGB').convert('RGBA'), 'skill_40192.jpg': t2.convert('RGB').convert('RGBA')}

plist = os.path.join(RES, 'skill_ex_kinshiki.plist'); png = os.path.join(RES, 'skill_ex_kinshiki.png')
old = frames(plist); atlas = Image.open(png).convert('RGBA')
items = [(k, atlas.crop((x, y, x + w, y + h))) for k, (x, y, w, h) in old.items() if k not in NEW] + list(NEW.items())
per = (1024 - 1) // (S + 2)
rows = (len(items) + per - 1) // per
H = 128 if rows == 1 else 256
out = Image.new('RGBA', (1024, H), (0, 0, 0, 0))
ent = []
for i, (k, im) in enumerate(items):
    x, y = 1 + (i % per) * (S + 2), 1 + (i // per) * (S + 2)
    out.paste(im, (x, y))
    ent.append('''        <key>%s</key>
        <dict>
            <key>aliases</key><array/>
            <key>spriteOffset</key><string>{0,0}</string>
            <key>spriteSize</key><string>{%d,%d}</string>
            <key>spriteSourceSize</key><string>{%d,%d}</string>
            <key>textureRect</key><string>{{%d,%d},{%d,%d}}</string>
            <key>textureRotated</key><false/>
        </dict>''' % (k, S, S, S, S, x, y, S, S))
out.save(png, optimize=True)
open(plist, 'w', encoding='utf-8').write('''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>frames</key>
    <dict>
%s
    </dict>
    <key>metadata</key>
    <dict>
        <key>format</key><integer>3</integer>
        <key>pixelFormat</key><string>RGBA8888</string>
        <key>premultiplyAlpha</key><false/>
        <key>realTextureFileName</key><string>skill_ex_kinshiki.png</string>
        <key>size</key><string>{1024,%d}</string>
        <key>textureFileName</key><string>skill_ex_kinshiki.png</string>
    </dict>
</dict>
</plist>
''' % ('\n'.join(ent), H))
print('atlas', len(items), 'khung, 1024x%d' % H)
if '--preview' in sys.argv:
    p = Image.new('RGBA', (S * 2 + 4, S), (0, 0, 0, 255)); p.paste(t1, (0, 0)); p.paste(t2, (S + 4, 0))
    p.resize(((S * 2 + 4) * 2, S * 2)).save(sys.argv[sys.argv.index('--preview') + 1])
