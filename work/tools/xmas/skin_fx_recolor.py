#!/usr/bin/env python3
"""J366: hiệu ứng chiêu Haku skin Đêm Tuyết = ĐỔI MÀU atlas hiệu ứng gốc (cùng alpha/khung/xương) -> mã mới "<id>s1".
Băng xanh => lõi trắng bạc ánh băng + lấp lánh vàng nhạt + chút đỏ Noel. Ra (cạnh bản gốc, tên riêng để cache
DragonBones không lẫn): client/res/character/{texture,skeleton}_effect_<id>s1.{png,json}.
Id hiệu ứng Haku (skill 2019x/3019x -> skill_effect): bay 1036 (chiêu 1), 1037 (chiêu 3), trúng 1048 (chiêu 1), 1038 (chiêu 2).
Chạy: python3 -I work/tools/xmas/skin_fx_recolor.py   (kèm tham số "sheet <png>" để xuất contact sheet trước/sau)"""
import json, os, sys, math, colorsys
from PIL import Image
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/res/character/')
IDS = [1036, 1037, 1038, 1048]
SKIN = 1

def h01(x, y):  # băm xác định (không random) => chạy lại ra đúng cùng ảnh
    return ((x * 73856093) ^ (y * 19349663)) % 1000 / 1000.0

def recolor_px(r, g, b, x, y):
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    if not (0.42 <= h <= 0.72 and s >= 0.12):  # không phải băng xanh: giữ nguyên
        return r, g, b
    # bản đồ gradient theo độ sáng: tối = xanh bạc nhạt, giữa = trắng bạc, sáng = trắng ấm
    nh, ns = 0.56, 0.16 + 0.42 * (1 - v)
    nv = 0.82 + 0.18 * min(1, v * 1.1)
    rr, gg, bb = colorsys.hsv_to_rgb(nh, ns, nv)
    if v > 0.80:  # lõi sáng ngả vàng kim rất nhẹ
        k = min(1, (v - 0.80) / 0.2) * 0.18
        rr, gg, bb = rr + (1.0 - rr) * k, gg + (0.88 - gg) * k, bb + (0.62 - bb) * k
    if v > 0.55 and h01(x, y) < 0.035:  # đốm lấp lánh vàng thưa
        rr, gg, bb = 1.0, 0.86, 0.50
    # mảng đỏ Noel rất nhạt, trôi chậm theo vị trí, chỉ ở vùng viền (bão hoà cao, tối vừa)
    if s > 0.35 and v < 0.95 and (math.sin(x * 0.045) + math.sin(y * 0.06)) > 0.9:
        rr, gg, bb = rr * 0.55 + 0.90 * 0.45, gg * 0.55 + 0.20 * 0.45, bb * 0.55 + 0.26 * 0.45
    return int(min(1, rr) * 255), int(min(1, gg) * 255), int(min(1, bb) * 255)

def build(i):
    js = json.load(open(R + 'texture_effect_%d.json' % i))
    im = Image.open(R + js['imagePath']).convert('RGBA'); orig = im.copy(); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a < 4: continue
            px[x, y] = recolor_px(r, g, b, x, y) + (a,)
    nid = '%ds%d' % (i, SKIN); old = 'effect_%d' % i; new = 'effect_%s' % nid
    im.save(R + 'texture_%s.png' % new, optimize=True)
    js['imagePath'] = 'texture_%s.png' % new; js['name'] = new
    json.dump(js, open(R + 'texture_%s.json' % new, 'w'), ensure_ascii=False, separators=(',', ':'))
    t = open(R + 'skeleton_%s.json' % old).read()
    assert t.count('"' + old + '"') >= 1
    open(R + 'skeleton_%s.json' % new, 'w').write(t.replace('"' + old + '"', '"' + new + '"'))
    print('OK', new)
    return orig, im

if __name__ == '__main__':
    pairs = [build(i) for i in IDS]
    if len(sys.argv) > 2 and sys.argv[1] == 'sheet':
        W = 900; rows = []
        for o, n in pairs:
            sc = W / max(o.width, 1); sc = min(sc, 1.0)
            sz = (int(o.width * sc), int(o.height * sc)); rows.append((o.resize(sz), n.resize(sz)))
        H = sum(r[0].height * 2 + 20 for r in rows)
        sheet = Image.new('RGBA', (W, H), (18, 22, 40, 255)); y = 0
        for o, n in rows:
            for im in (o, n):
                sheet.alpha_composite(im, (0, y)); y += im.height + 10
        sheet.convert('RGB').save(sys.argv[2]); print('sheet', sheet.size)
