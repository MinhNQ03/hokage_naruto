#!/usr/bin/env python3
"""J425d khung động Cây Thông (ảnh ~/Pictures/xmas_gemini/tree/tree_frames.png, gỡ ✦ + nền hồng):
  909 "Khung Đèn Thông"      <- vòng hoa thông (khối 0): đèn dây NHẤP NHÁY theo cụm (pha lệch) + vệt sáng ấm quét chéo
  910 "Khung Sao Ước Nguyện" <- 6 bản vòng vàng sao đỉnh (khối 1..6, Gemini vẽ độ lấp lánh tăng dần) = chuỗi hoạt ảnh
                                đi–về 10 nhịp, căn theo TÂM LỖ + cỡ lỗ, cộng vệt sáng/lấp lánh như 904–908.
Ra (như tools/dynhead/frames.py): client/res/lb_reward/lb_fx_<id>.{png,plist}, "lbf_<tag>_NN" (đầy đủ) + "lbm_<tag>_NN"
(mini: lỗ 100, viền 5); in dòng CFG cho LbReward (client/src/baseModel/Player.js). Nạp LƯỜI (sheet riêng).
Chạy: work/venv/bin/python -I work/tools/xmas/frame909.py [--preview f.png]
"""
import math, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', 'dynhead'))
from gemini_unmark import unmark
import importlib.util
_spec = importlib.util.spec_from_file_location('tree_slice_lib', os.path.join(HERE, 'tree_slice.py'))
SRC_DIR = os.path.expanduser('~/Pictures/xmas_gemini/tree')
OUT = os.path.join(HERE, '..', '..', 'client', 'res', 'lb_reward')
HOLE = 104          # cạnh nhỏ của lỗ sau khi thu (avatar 100 + viền mép)
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None

def load_lib():
    # dùng lại key()/blobs()/crop_blob() của tree_slice mà không chạy main() của nó
    src = open(os.path.join(HERE, 'tree_slice.py')).read().replace('\nmain()\n', '\n')
    g = {'__file__': os.path.join(HERE, 'tree_slice.py'), '__name__': 'tree_slice_lib'}
    exec(compile(src, 'tree_slice.py', 'exec'), g)
    return g
from frames import shimmer, hole_box, mini, sheet   # cùng thuật toán 905–908

def fit_hole(im):
    a = np.array(im); hb = hole_box(a); hw, hh = hb[2] - hb[0] + 1, hb[3] - hb[1] + 1
    s = HOLE / float(min(hw, hh))
    return im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)

def center_on_hole(ims):
    """Đặt mọi khung lên cùng một canvas, TÂM LỖ trùng nhau (các bản Gemini lệch vài px)."""
    infos = []
    for im in ims:
        hb = hole_box(np.array(im)); infos.append(((hb[0] + hb[2]) / 2.0, (hb[1] + hb[3]) / 2.0))
    L = max(cx for cx, _ in infos); T = max(cy for _, cy in infos)
    R = max(im.width - cx for im, (cx, _) in zip(ims, infos)); B = max(im.height - cy for im, (_, cy) in zip(ims, infos))
    W, H = int(math.ceil(L + R)), int(math.ceil(T + B)); out = []
    for im, (cx, cy) in zip(ims, infos):
        c = Image.new('RGBA', (W, H), (0, 0, 0, 0)); c.paste(im, (int(round(L - cx)), int(round(T - cy))), im); out.append(c)
    return out

def twinkle(arr, t, seed):
    """Đèn dây: điểm vàng–trắng rất sáng (bóng đèn) ⇒ chia cụm theo lưới 10 px, mỗi cụm sáng/tối theo pha riêng."""
    a = arr.astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    bulb = (r > 225) & (g > 200) & (b < 200) & (arr[..., 3] > 100)
    h, w = bulb.shape; yy, xx = np.mgrid[0:h, 0:w]
    cell = (yy // 10) * 1000 + (xx // 10)
    rnd = np.random.default_rng(seed); ph = rnd.random(int(cell.max()) + 1)
    v = 0.5 + 0.5 * np.sin(2 * math.pi * (t + ph[cell]))          # 0..1
    k = np.where(bulb, v, 0)[..., None]
    lit = np.array((255, 246, 200), np.float32); dim = a[..., :3] * 0.55
    a[..., :3] = np.where(bulb[..., None], dim * (1 - k) + lit * k, a[..., :3])
    return np.clip(a + 0.5, 0, 255).astype(np.uint8)

def build(our, tag, name, frames, dt, tint):
    full = [Image.fromarray(shimmer(np.array(f), i / float(len(frames)), our, tint)) for i, f in enumerate(frames)]
    hb = hole_box(np.array(full[0])); hw, hh = hb[2] - hb[0] + 1, hb[3] - hb[1] + 1
    W0, H0 = full[0].size
    off = [round((hb[0] + hb[2]) / 2.0 - W0 / 2.0, 1), round(H0 / 2.0 - (hb[1] + hb[3]) / 2.0, 1)]
    k = round(max(W0, H0) / float(min(hw, hh)) * 1.02, 3)
    minis = [mini(f, hb) for f in full]
    tiles = [('lbf_%s_%02d.png' % (tag, i), f) for i, f in enumerate(full)] + [('lbm_%s_%02d.png' % (tag, i), m) for i, m in enumerate(minis)]
    cols = max(1, int(math.ceil(math.sqrt(len(tiles) * H0 / float(W0)))))
    W, H = sheet(tiles, os.path.join(OUT, 'lb_fx_%d.png' % our), os.path.join(OUT, 'lb_fx_%d.plist' % our), cols)
    print('f%d: {kind: "frame", id: %d, prefix: "lbf_%s_", n: %d, dt: %.4f, alias: "item_%d.png", hole: [%d, %d], off: [%s, %s], k: %s, '
          'mini: "lbm_%s_", sheet: "res/lb_reward/lb_fx_%d.plist", name: "%s", fit: %d}   sheet %dx%d'
          % (our, our, tag, len(full), dt, our, hw, hh, off[0], off[1], k, tag, our, name, max(W0, H0), W, H))
    return full, minis

def main():
    L = load_lib()
    im, _ = unmark(Image.open(os.path.join(SRC_DIR, 'tree_frames.png')), os.path.join(SRC_DIR, 'tree_fx.png'), log=print)
    k = L['key'](im); bl, cell = L['blobs'](k)
    assert len(bl) == 7, 'tree_frames: cần 7 khối (vòng hoa + 6 vòng sao), thấy %d' % len(bl)
    objs = [L['crop_blob'](k, b, cell, pad=6) for b in bl]
    # 909: vòng hoa (khối 0) — 12 nhịp, đèn nháy + vệt sáng ấm
    w = fit_hole(objs[0]); n = 12
    f909 = [Image.fromarray(twinkle(np.array(w), i / float(n), 909)) for i in range(n)]
    a = build(909, 'dthong', 'Khung Đèn Thông', f909, 0.1, (255, 236, 190))
    # 910: 6 vòng sao, đi–về (0..5..1) = 10 nhịp
    rings = center_on_hole([fit_hole(o) for o in objs[1:7]])
    seq = [rings[i] for i in (0, 1, 2, 3, 4, 5, 4, 3, 2, 1)]
    b = build(910, 'saouoc', 'Khung Sao Ước Nguyện', seq, 0.11, (255, 248, 220))
    if PREVIEW:
        pv = [a[0][0], a[0][6], a[1][0], b[0][0], b[0][4], b[1][0]]
        W = sum(p.width + 10 for p in pv); H = max(p.height for p in pv)
        cs = Image.new('RGBA', (W, H), (24, 28, 44, 255)); x = 0
        for p in pv: cs.alpha_composite(p, (x, 0)); x += p.width + 10
        cs.convert('RGB').save(PREVIEW)
main()
