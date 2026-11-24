#!/usr/bin/env python3
"""J399 — khung avatar ĐỘNG 905–908, phối màu RIÊNG từ chuỗi khung của bản tham khảo com.fpx.ninja.gp 1.0.3.78
(res/headAni/skeleton|texture_headbar_<id>, DragonBones từng khung, 24 fps, mỗi khung 2 nhịp = 1/12 s).

Không chép nguyên: mỗi khung đổi tông theo bảng màu của mình + vệt sáng chéo quét + lấp lánh chữ thập (chữ ký khung
Băng Vương 904, tools/xmas/frame904.py), tính bằng numpy theo pha của từng khung ⇒ vòng lặp liền.
  905 "Tử Lôi"            <- 303 sét lam   : lam -> tím điện
  906 "Huyết Nguyệt Ấn"    <- 304 đỏ thẫm   : đỏ  -> đỏ son ánh hồng ngọc, viền tối hơn (hợp màn Huyết Nguyệt)
  907 "Lam Hỏa Phượng Dực" <- 307 cánh lửa  : cam/vàng -> lửa lam-băng
  908 "Đêm Tuyết Trắng"    <- 901 Noel      : lục -> băng lam nhạt (đỏ giữ) — hợp Lễ Hội Tuyết Trắng
Ra: client/res/lb_reward/lb_fx_<id>.{png,plist}: "lbf_<tag>_NN.png" (đầy đủ) + "lbm_<tag>_NN.png" (mini: lỗ 100, viền 5).
In dòng CFG cho LbReward (client/src/baseModel/Player.js). Chạy: work/venv/bin/python work/tools/dynhead/frames.py [--preview f.png]
"""
import colorsys, json, math, os, plistlib, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src_fpx')
OUT = os.path.join(HERE, '..', '..', 'client', 'res', 'lb_reward')
AV, PAD = 100, 2
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None


def rgb_to_hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(-1); mn = a.min(-1); d = mx - mn + 1e-9
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    s = np.where(mx > 0, (mx - mn) / (mx + 1e-9), 0)
    return h, s, mx


def hsv_to_rgb(h, s, v):
    c = v * s; hp = (h % 360) / 60; x = c * (1 - abs(hp % 2 - 1)); m = v - c
    z = np.zeros_like(h)
    conds = [(hp < 1, c, x, z), (hp < 2, x, c, z), (hp < 3, z, c, x), (hp < 4, z, x, c), (hp < 5, x, z, c), (hp >= 5, c, z, x)]
    r = np.select([k[0] for k in conds], [k[1] for k in conds]); g = np.select([k[0] for k in conds], [k[2] for k in conds])
    b = np.select([k[0] for k in conds], [k[3] for k in conds])
    return np.stack([r + m, g + m, b + m], -1)


def band(h, lo, hi, soft=12):
    """trọng số 0..1 cho hue trong [lo,hi] (vòng), mép mềm."""
    d_lo = (h - lo) % 360; d_hi = (hi - h) % 360; span = (hi - lo) % 360
    inside = d_lo <= span
    w = np.minimum(np.clip(d_lo / soft, 0, 1), np.clip(d_hi / soft, 0, 1))
    return np.where(inside, w, 0)


def recolor(arr, kind):
    a = arr[..., :3].astype(np.float32) / 255; h, s, v = rgb_to_hsv(a)
    if kind == 'violet':     # lam -> tím điện
        w = band(h, 175, 265) * np.clip(s * 3, 0, 1); h2 = h + 40 * w; s2 = np.clip(s * (1 + 0.1 * w), 0, 1); v2 = np.clip(v * (1 + 0.05 * w), 0, 1)
    elif kind == 'ruby':     # đỏ thẫm -> đỏ son hồng ngọc, tối hơn ở viền
        w = band(h, 330, 25) * np.clip(s * 2.5, 0, 1); h2 = h - 12 * w; s2 = np.clip(s * (1 + 0.12 * w), 0, 1); v2 = v * (1 - 0.12 * w)
    elif kind == 'azure':    # lửa cam/vàng -> lửa lam-băng (đỉnh vàng -> trắng-lam)
        w = band(h, 345, 70) * np.clip(s * 2.5, 0, 1)
        hh = (h + 15) % 360
        h2 = h * (1 - w) + (205 - np.clip(hh, 0, 85) * 0.35) * w; s2 = s * (1 - 0.18 * w); v2 = np.clip(v * (1 + 0.06 * w), 0, 1)
    elif kind == 'frost':    # lục -> băng lam nhạt; đỏ giữ
        w = band(h, 70, 170) * np.clip(s * 2, 0, 1); h2 = h * (1 - w) + 195 * w; s2 = s * (1 - 0.45 * w); v2 = np.clip(v + (1 - v) * 0.25 * w, 0, 1)
    else:
        return arr
    out = arr.copy(); out[..., :3] = np.clip(hsv_to_rgb(h2, s2, v2) * 255 + 0.5, 0, 255).astype(np.uint8)
    return out


def shimmer(arr, t, seed, tint):
    """vệt sáng chéo quét (pha t 0..1) + 12 lấp lánh chữ thập; chỉ cộng sáng lên pixel khung (alpha giữ nguyên)."""
    h, w = arr.shape[:2]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    pos = -0.3 + 1.6 * t
    d = (xx / w) * 0.6 + (yy / h) * 0.4 - pos
    g = 0.55 * np.exp(-(d / 0.06) ** 2)
    rnd = np.random.default_rng(seed)
    for _ in range(12):
        cx, cy, ph, r = rnd.uniform(0, w), rnd.uniform(0, h), rnd.random(), rnd.choice((2, 3, 4))
        v = max(0.0, math.sin(2 * math.pi * (t + ph))) ** 6
        if v < 0.02: continue
        dx, dy = np.abs(xx - cx), np.abs(yy - cy)
        cross = ((dx <= 1) | (dy <= 1)) & (np.hypot(dx, dy) <= r * 3)
        g += np.where(cross, v * np.clip(1 - np.hypot(dx, dy) / (r * 3), 0, 1), 0)
    m = (arr[..., 3] > 40).astype(np.float32)
    k = np.clip(g, 0, 1) * m * 0.8
    out = arr.astype(np.float32)
    out[..., :3] = out[..., :3] * (1 - k[..., None]) + np.array(tint, np.float32) * k[..., None]
    out[..., 3] = arr[..., 3]
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


def hole_box(arr, thr=20):
    a = arr[..., 3]; h, w = a.shape; seen = np.zeros((h, w), bool); st = [(w // 2, h // 2)]
    x0 = y0 = 10 ** 9; x1 = y1 = -1
    while st:
        x, y = st.pop()
        if x < 0 or y < 0 or x >= w or y >= h or seen[y, x] or a[y, x] > thr: continue
        seen[y, x] = True; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y)
        st += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return x0, y0, x1, y1


def mini(im, hb, pad=8, ring=5):
    x0, y0, x1, y1 = hb; c = im.crop((x0 - pad, y0 - pad, x1 + 1 + pad, y1 + 1 + pad))
    hw, hh = x1 - x0 + 1, y1 - y0 + 1; k = float(ring) / pad
    return c.resize((int(round(AV + 2 * pad * (AV / float(hw)) * k)), int(round(AV + 2 * pad * (AV / float(hh)) * k))), Image.LANCZOS)


SPEC = [  # (id mình, id nguồn, tag, tên, kiểu đổi màu, màu vệt sáng)
    (905, 303, 'tulo', 'Khung Tử Lôi', 'violet', (238, 220, 255)),
    (906, 304, 'hna', 'Khung Huyết Ấn', 'ruby', (255, 222, 228)),
    (907, 307, 'lhp', 'Khung Lam Phượng', 'azure', (225, 245, 255)),
    (908, 901, 'dtt', 'Khung Đêm Tuyết Trắng', 'frost', (235, 248, 255)),
]


def frames_of(src):
    sk = json.load(open(os.path.join(SRC, 'skeleton_headbar_%d.json' % src)))
    tx = json.load(open(os.path.join(SRC, 'texture_headbar_%d.json' % src)))
    atlas = Image.open(os.path.join(SRC, 'texture_headbar_%d.png' % src)).convert('RGBA')
    sub = {s['name']: s for s in tx['SubTexture']}
    arm = sk['armature'][0]
    disp = [d['name'] for d in arm['skin'][0]['slot'][0]['display']]
    out = []
    for f in arm['animation'][0]['timeline'][0]['frame']:
        i = f.get('displayIndex', 0); assert i >= 0 and f['duration'] == 2, (src, f)
        s = sub[disp[i]]; out.append(atlas.crop((s['x'], s['y'], s['x'] + s['width'], s['y'] + s['height'])))
    return out, 2.0 / sk['frameRate']


def sheet(tiles, path_png, path_plist, cols):
    tw = max(i.width for _, i in tiles); th = max(i.height for _, i in tiles)
    rows = (len(tiles) + cols - 1) // cols; W, H = cols * (tw + PAD) + PAD, rows * (th + PAD) + PAD
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0)); fr = {}
    for n, (name, ti) in enumerate(tiles):
        x, y = PAD + (n % cols) * (tw + PAD), PAD + (n // cols) * (th + PAD); out.paste(ti, (x, y)); w2, h2 = ti.size
        fr[name] = {'aliases': [], 'spriteOffset': '{0,0}', 'spriteSize': '{%d,%d}' % (w2, h2), 'spriteSourceSize': '{%d,%d}' % (w2, h2),
                    'textureRect': '{{%d,%d},{%d,%d}}' % (x, y, w2, h2), 'textureRotated': False}
    out.save(path_png, optimize=True)
    meta = {'format': 3, 'pixelFormat': 'RGBA8888', 'premultiplyAlpha': False, 'realTextureFileName': os.path.basename(path_png),
            'size': '{%d,%d}' % (W, H), 'textureFileName': os.path.basename(path_png)}
    with open(path_plist, 'wb') as f: plistlib.dump({'frames': fr, 'metadata': meta}, f, sort_keys=True)
    return W, H


def main():
    pv = []
    for our, src, tag, name, kind, tint in SPEC:
        raw, dt = frames_of(src)
        arrs = [np.array(f) for f in raw]
        al = np.max(np.stack([a[..., 3] for a in arrs]), 0)
        ys, xs = np.nonzero(al > 8); bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        n = len(arrs); full = []
        for i, a in enumerate(arrs):
            a = recolor(a[by0:by1, bx0:bx1], kind)
            full.append(Image.fromarray(shimmer(a, i / float(n), our, tint)))
        hb = hole_box(np.array(full[0])); hw, hh = hb[2] - hb[0] + 1, hb[3] - hb[1] + 1
        W0, H0 = full[0].size
        off = [round((hb[0] + hb[2]) / 2.0 - W0 / 2.0, 1), round(H0 / 2.0 - (hb[1] + hb[3]) / 2.0, 1)]
        k = round(max(W0, H0) / float(min(hw, hh)) * 1.02, 3)
        minis = [mini(f, hb) for f in full]
        tiles = [('lbf_%s_%02d.png' % (tag, i), f) for i, f in enumerate(full)] + [('lbm_%s_%02d.png' % (tag, i), m) for i, m in enumerate(minis)]
        cols = max(1, int(math.ceil(math.sqrt(len(tiles) * full[0].height / float(full[0].width)))))
        W, H = sheet(tiles, os.path.join(OUT, 'lb_fx_%d.png' % our), os.path.join(OUT, 'lb_fx_%d.plist' % our), cols)
        print('f%d: {kind: "frame", id: %d, prefix: "lbf_%s_", n: %d, dt: %.4f, alias: "item_%d.png", hole: [%d, %d], off: [%s, %s], k: %s, '
              'mini: "lbm_%s_", sheet: "res/lb_reward/lb_fx_%d.plist", name: "%s", fit: %d}   sheet %dx%d'
              % (our, our, tag, n, dt, our, hw, hh, off[0], off[1], k, tag, our, name, max(W0, H0), W, H))
        pv.append((full[0], full[n // 3], minis[0]))
    if PREVIEW:
        cw = max(f.width for t in pv for f in t[:2]); ch = max(f.height for t in pv for f in t[:2])
        cs = Image.new('RGBA', (len(pv) * (cw * 2 + 130), ch + 10), (24, 28, 44, 255))
        for i, (a, b, m) in enumerate(pv):
            x = i * (cw * 2 + 130); cs.alpha_composite(a, (x, 0)); cs.alpha_composite(b, (x + cw, 0)); cs.alpha_composite(m, (x + 2 * cw + 5, 0))
        cs.convert('RGB').save(PREVIEW)


if __name__ == '__main__':
    main()
