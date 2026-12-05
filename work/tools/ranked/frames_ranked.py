#!/usr/bin/env python3
"""J462 — khung avatar ĐỘNG Đấu Hạng 911–914, dựng từ art Gemini CỦA MÌNH (client/res/ranked: huy hiệu bậc, VS) + vòng
kim loại vẽ bằng numpy; hoạt ảnh = ánh sáng chạy quanh vòng + vệt sáng chéo + lấp lánh (shimmer của tools/dynhead/frames.py).
  911 "Khung Truyền Thuyết"       vòng vàng-lửa   + huy hiệu Truyền Thuyết (crest_5)   — đạt bậc / cuối mùa Truyền Thuyết
  912 "Khung Kage Đấu Hạng"       vòng đỏ son-vàng + huy hiệu Kage (crest_4)          — cuối mùa bậc Kage
  913 "Khung Đệ Nhất Nhẫn Giả"    vòng tím hoàng gia-vàng + huy hiệu TT + vương miện sao — top 1 liên server cuối mùa
  914 "Khung Vô Địch Giải Tuần"   vòng lam băng-bạc + biểu tượng VS                    — vô địch Giải Thứ 7
Khi có art Gemini riêng (prompt: docs/design/ranked/GEMINI_FRAMES.md) chỉ cần thay hàm ring() bằng ảnh, giữ nguyên đầu ra.
Ra: client/res/lb_reward/lb_fx_<id>.{png,plist} ("lbf_<tag>_NN" đầy đủ + "lbm_<tag>_NN" mini) + in dòng CFG cho LbReward
(client/src/baseModel/Player.js). Chạy: work/venv/bin/python -I work/tools/ranked/frames_ranked.py [--preview f.png]
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'dynhead'))
import frames as F   # shimmer, hole_box, mini, sheet, AV

ART = os.path.join(HERE, '..', '..', 'client', 'res', 'ranked')
OUT = F.OUT
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
W, H, CX, CY, R_OUT, R_IN = 232, 292, 116, 180, 96, 64   # lỗ tròn Ø128, huy hiệu đè đỉnh vòng
N, DT = 12, 0.1

SPEC = [  # id, tag, tên, màu tối, màu sáng, màu vệt, art đỉnh, cỡ art, vương miện sao, màu ngọc đinh
    (911, 'rkleg', 'Khung Truyền Thuyết', (90, 26, 0), (255, 200, 60), (255, 240, 200), 'crest_5.png', 104, False, (255, 60, 30)),
    (912, 'rkkage', 'Khung Kage Đấu Hạng', (70, 0, 8), (230, 40, 40), (255, 226, 200), 'crest_4.png', 100, False, (255, 205, 70)),
    (913, 'rkone', 'Khung Đệ Nhất Nhẫn Giả', (34, 0, 70), (170, 90, 255), (250, 235, 255), 'crest_5.png', 112, True, (255, 215, 90)),
    (914, 'rkcup', 'Khung Vô Địch Giải Tuần', (0, 30, 90), (90, 200, 255), (230, 248, 255), 'vs_emblem.png', 92, False, (240, 250, 255)),
]


def ring(dark, light, t, gem):
    """vòng kim loại: bóng khối (sáng trên-trái, tối dưới-phải) + gờ trong/ngoài + 10 đinh ngọc + ánh sáng chạy quanh (pha t)."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dx, dy = xx - CX, yy - CY; r = np.hypot(dx, dy); a = np.arctan2(dy, dx)
    band = (r >= R_IN) & (r <= R_OUT)
    u = np.clip((r - R_IN) / float(R_OUT - R_IN), 0, 1)              # 0 trong → 1 ngoài
    bevel = 0.55 + 0.45 * np.sin(u * math.pi)                          # giữa bản sáng, hai mép tối
    light_dir = 0.5 + 0.5 * np.cos(a + math.pi * 0.75)                 # nguồn sáng trên-trái
    run = np.exp(-((np.angle(np.exp(1j * (a - 2 * math.pi * t)))) / 0.35) ** 2)   # đốm sáng chạy vòng
    k = np.clip((bevel * (0.25 + 0.75 * light_dir)) ** 1.6 + 0.7 * run * np.sin(u * math.pi), 0, 1.25)
    d, l = np.array(dark, np.float32), np.array(light, np.float32)
    rgb = d + (l - d) * np.clip(k, 0, 1)[..., None] + 255 * np.clip(k - 1, 0, 1)[..., None]
    edge = (np.abs(r - R_IN) < 2.2) | (np.abs(r - R_OUT) < 2.2)       # gờ vàng sáng hai mép
    gold = np.array((255, 214, 110), np.float32)   # gờ vàng chung mọi khung = chất 'huy chương'
    rgb[edge] = rgb[edge] * 0.25 + gold * 0.75
    alpha = np.where(band, 255, 0).astype(np.float32)
    aa = np.clip(1 - np.maximum(R_IN - r, r - R_OUT), 0, 1)            # khử răng cưa
    alpha = np.maximum(alpha, aa * 255 * ((r > R_IN - 1) & (r < R_OUT + 1)))
    for i in range(10):                                                # đinh ngọc nhấp nháy lệch pha
        ang = -math.pi / 2 + (i + 0.5) * 2 * math.pi / 10
        gx, gy = CX + math.cos(ang) * (R_IN + R_OUT) / 2, CY + math.sin(ang) * (R_IN + R_OUT) / 2
        gd = np.hypot(xx - gx, yy - gy); tw = 0.6 + 0.4 * math.sin(2 * math.pi * (t + i / 10.0))
        m = gd < 6.0
        g = np.array(gem, np.float32); hi = np.clip(1.0 - np.hypot(xx[m] - gx + 1.8, yy[m] - gy + 1.8) / 3.2, 0, 1)[:, None]   # đốm phản quang
        rgb[m] = g * (0.55 + 0.45 * tw) * np.clip(1.25 - gd[m, None] / 7, 0.5, 1.2) + 255 * hi * 0.8
        ring_m = (gd >= 6.0) & (gd < 7.6); rgb[ring_m] = gold * 0.9                                      # viền vàng quanh ngọc
    glow = np.exp(-((r - R_OUT - 4) / 7.0) ** 2) * (0.55 + 0.45 * math.sin(2 * math.pi * t)) * (r > R_OUT)   # quầng ngoài thở
    out = np.zeros((H, W, 4), np.float32)
    out[..., :3] = rgb; out[..., 3] = alpha
    gl = np.array(light, np.float32)
    ga = glow * 150
    out[..., :3] = np.where((alpha < 1)[..., None], gl, out[..., :3]); out[..., 3] = np.maximum(out[..., 3], ga)
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


def star(draw_arr, cx, cy, rr, col, t, i):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    a = np.arctan2(yy - cy, xx - cx); d = np.hypot(xx - cx, yy - cy)
    lim = rr * (0.55 + 0.45 * np.cos(5 * (a + math.pi / 2))) ** 2
    m = d < lim
    v = 0.75 + 0.25 * math.sin(2 * math.pi * (t + i / 3.0))
    draw_arr[m, :3] = np.array(col, np.float32) * v; draw_arr[m, 3] = 255


def build(spec):
    our, tag, name, dark, light, tint, art, asz, crown, gem = spec
    top = Image.open(os.path.join(ART, art)).convert('RGBA'); top = top.resize((asz, int(asz * top.height / top.width)), Image.LANCZOS)
    frames = []
    for i in range(N):
        t = i / float(N)
        base = ring(dark, light, t, gem)
        im = Image.fromarray(base)
        bob = int(round(2 * math.sin(2 * math.pi * t)))                 # huy hiệu nhấp nhô nhẹ
        im.alpha_composite(top, (CX - top.width // 2, max(0, CY - R_OUT - top.height + 30 + bob)))   # đáy huy hiệu chỉ đè lên BẢN vòng, không vào lỗ
        arr = np.array(im)
        if crown:
            fa = arr.astype(np.float32)
            for j, (sx, sy, sr) in enumerate(((CX - 34, 30, 9), (CX + 34, 30, 9), (CX, 14, 12))):
                star(fa, sx, sy + bob, sr, (255, 236, 140), t, j)
            arr = np.clip(fa, 0, 255).astype(np.uint8)
        frames.append(Image.fromarray(F.shimmer(arr, t, our, tint)))
    return frames


def main():
    pv = []
    for sp in SPEC:
        our, tag, name = sp[0], sp[1], sp[2]
        full = build(sp)
        al = np.max(np.stack([np.array(f)[..., 3] for f in full]), 0)
        ys, xs = np.nonzero(al > 8); bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        full = [f.crop((bx0, by0, bx1, by1)) for f in full]
        hb = F.hole_box(np.array(full[0])); hw, hh = hb[2] - hb[0] + 1, hb[3] - hb[1] + 1
        W0, H0 = full[0].size
        off = [round((hb[0] + hb[2]) / 2.0 - W0 / 2.0, 1), round(H0 / 2.0 - (hb[1] + hb[3]) / 2.0, 1)]
        k = round(max(W0, H0) / float(min(hw, hh)) * 1.02, 3)
        minis = [F.mini(f, hb) for f in full]
        tiles = [('lbf_%s_%02d.png' % (tag, i), f) for i, f in enumerate(full)] + [('lbm_%s_%02d.png' % (tag, i), m) for i, m in enumerate(minis)]
        cols = max(1, int(math.ceil(math.sqrt(len(tiles) * full[0].height / float(full[0].width)))))
        SW, SH = F.sheet(tiles, os.path.join(OUT, 'lb_fx_%d.png' % our), os.path.join(OUT, 'lb_fx_%d.plist' % our), cols)
        print('        f%d: {kind: "frame", id: %d, prefix: "lbf_%s_", n: %d, dt: %s, alias: "item_%d.png", hole: [%d, %d], off: [%s, %s], k: %s, '
              'mini: "lbm_%s_", sheet: "res/lb_reward/lb_fx_%d.plist", name: "%s", fit: %d},   // sheet %dx%d'
              % (our, our, tag, N, DT, our, hw, hh, off[0], off[1], k, tag, our, name, max(W0, H0), SW, SH))
        pv.append((full[0], full[N // 3], minis[0]))
    if PREVIEW:
        cw = max(f.width for t in pv for f in t[:2]); ch = max(f.height for t in pv for f in t[:2])
        cs = Image.new('RGBA', (len(pv) * (cw * 2 + 130), ch + 10), (24, 28, 44, 255))
        for i, (a, b, m) in enumerate(pv):
            x = i * (cw * 2 + 130); cs.alpha_composite(a, (x, 0)); cs.alpha_composite(b, (x + cw, 0)); cs.alpha_composite(m, (x + 2 * cw + 5, 0))
        cs.convert('RGB').save(PREVIEW)


if __name__ == '__main__':
    main()
