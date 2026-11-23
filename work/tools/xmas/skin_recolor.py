#!/usr/bin/env python3
"""J366: skin TRONG TRẬN bằng ĐỔI MÀU bộ hình gốc (DragonBones texture) — không vẽ mới nên KHỚP xương 100%.
Chỉ đổi các MẢNH QUẦN ÁO (theo tên trong texture_<icon>.json), không đụng mặt/tóc/da/hiệu ứng.
Ra: client/res/character/{texture,skeleton}_<icon>s<skin>.{png,json} — mã mô hình riêng, cùng toạ độ mảnh.
Chạy: python3 -I work/tools/xmas/skin_recolor.py"""
import json, os, colorsys, shutil
from PIL import Image
R = os.path.join(os.path.dirname(__file__), '../../client/res/character/')
# Haku Giáng sinh (khớp ảnh thẻ Gemini): áo xanh mòng két ⇒ TRẮNG tuyết ánh băng, đai lưng ⇒ ĐỎ.
# Người dùng 22/11: áo đỏ chỉ là đổi màu áo cũ, xấu ⇒ trắng. Mảnh quần áo (tên đuôi sau 'characterXXXX/').
SKINS = [
  {'icons': ['10190', '10191'], 'skin': 1, 'hue': (0.47, 0.60), 'to_hue': 0.58, 'white': True,
   'red': {'yaodai', 'yaodai1', 'faji'}, 'red_hue': 0.995,
   'parts': {'body', 'body1', 'skirt1', 'skirt2', 'arm1', 'arm2', 'leg1', 'leg1a', 'leg2', 'crus1', 'crus2',
             'hand1a', 'hand1b', 'yaodai', 'yaodai1', 'faji'}},
]
for sk in SKINS:
    for ic in sk['icons']:
        js = json.load(open(R + 'texture_%s.json' % ic))
        frames = js.get('SubTexture') or []
        im = Image.open(R + 'texture_%s.png' % ic).convert('RGBA'); px = im.load(); n = 0; used = set()
        for f in frames:
            short = f['name'].split('/')[-1]
            # bản thức tỉnh có thể đặt tên mảnh khác chút (body2, leg3…) ⇒ so tiền tố chữ
            base = short.rstrip('0123456789ab')
            if short not in sk['parts'] and base not in {p.rstrip('0123456789ab') for p in sk['parts']}: continue
            if '/effect/' in f['name']: continue
            used.add(short)
            for y in range(f['y'], f['y'] + f['height']):
                for x in range(f['x'], f['x'] + f['width']):
                    r, g, b, a = px[x, y]
                    if a < 10: continue
                    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
                    isred = short in sk['red'] or base in sk['red']
                    if (sk['hue'][0] <= h <= sk['hue'][1] and s >= 0.25) or (isred and s >= 0.15 and v >= 0.12):
                        if isred:  # đai/nơ: đỏ Noel đậm như ảnh thẻ, nâng sáng mảnh vốn tối (nâu/xanh đậm)
                            rr, gg, bb = colorsys.hsv_to_rgb(sk['red_hue'], max(0.75, min(1, s * 1.2)), min(1, 0.35 + 0.75 * v))
                        else:  # trắng: giữ khối sáng-tối (v) nhưng nâng sáng, gần như không màu, ánh xanh băng
                            rr, gg, bb = colorsys.hsv_to_rgb(sk['to_hue'], s * 0.14, 0.5 + 0.5 * min(1, v * 1.15))
                        px[x, y] = (int(rr * 255), int(gg * 255), int(bb * 255), a); n += 1
        # Skin = MÃ MÔ HÌNH riêng "<icon>s<skin>" (vd 10190s1): skeleton + texture mang TÊN RIÊNG ⇒ bộ nhớ đệm
        # DragonBones (theo tên) không lẫn Haku thường với Haku skin trong cùng trận; mọi chỗ nạp theo mã chạy như cũ.
        mid = '%ss%d' % (ic, sk['skin']); old = 'character_%s' % ic; new = 'character_%s' % mid
        im.save(R + 'texture_%s.png' % mid, optimize=True)
        js['imagePath'] = 'texture_%s.png' % mid; js['name'] = new
        json.dump(js, open(R + 'texture_%s.json' % mid, 'w'), ensure_ascii=False, separators=(',', ':'))
        sk_txt = open(R + 'skeleton_%s.json' % ic).read()
        assert sk_txt.count('"' + old + '"') >= 1
        open(R + 'skeleton_%s.json' % mid, 'w').write(sk_txt.replace('"' + old + '"', '"' + new + '"'))
        print('OK mô hình', mid, n, 'điểm, mảnh:', ','.join(sorted(used)))
