#!/usr/bin/env python3
"""J488 — khung avatar ĐỘNG 915–918 lấy NGUYÊN MÀU từ hai game tham khảo (06/12), dựng giống frames.py (J399):
  915 <- Học Viện Ninja  res/avatar_frames/frame_780_1..6   (vàng cánh "TOP SERVER", 0,12 s/khung)
  916 <- Học Viện Ninja  res/avatar_frames/frame_790_1..32  (băng tuyết "Mùa Đông", 0,12 s/khung)
  917 <- Ảnh Giả Quy Lai res/headAni/headbar_302 (DragonBones, khói + chibi, 3 nhịp/24 fps)
  918 <- Ảnh Giả Quy Lai res/headAni/headbar_740 (Halloween; để dành, chưa gắn quà)
Nguồn đã giải mã ở tools/dynhead/src_ref (DDS -> work/decoder/dds.py). Khung 303/304/307/901 của họ = nguồn của
905–908 (đã có), không dựng lại.
Ra: client/res/lb_reward/lb_fx_<id>.{png,plist}. In dòng CFG cho LbReward (client/src/baseModel/Player.js).
Chạy: work/venv/bin/python work/tools/dynhead/frames_ref.py [--preview f.png]
"""
import glob, json, math, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from frames import hole_box, mini, sheet, OUT, PREVIEW

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src_ref')
SPEC = [  # (id, nguồn, tag, tên)
    (915, 'png:780', 'kimvuong', 'Khung Kim Vương'),
    (916, 'png:790', 'dongtuyet', 'Khung Đông Tuyết'),
    (917, 'db:302', 'vankhoi', 'Khung Vân Khói'),
    (918, 'db:740', 'bido', 'Khung Bí Đỏ'),
]


def frames_of(src):
    kind, sid = src.split(':')
    if kind == 'png':
        fs = sorted(glob.glob(os.path.join(SRC, 'frame_%s_*.png' % sid)), key=lambda p: int(p.rsplit('_', 1)[1][:-4]))
        return [Image.open(p).convert('RGBA') for p in fs], 0.12
    sk = json.load(open(os.path.join(SRC, 'skeleton_headbar_%s.json' % sid)))
    tx = json.load(open(os.path.join(SRC, 'texture_headbar_%s.json' % sid)))
    atlas = Image.open(os.path.join(SRC, 'texture_headbar_%s.png' % sid)).convert('RGBA')
    sub = {s['name']: s for s in tx['SubTexture']}
    arm = sk['armature'][0]
    disp = [d['name'] for d in arm['skin'][0]['slot'][0]['display']]
    tl = arm['animation'][0]['timeline'][0]['frame']
    dur = tl[0]['duration']
    out = []
    for f in tl:
        assert f['duration'] == dur, (src, f)
        s = sub[disp[f.get('displayIndex', 0)]]
        out.append(atlas.crop((s['x'], s['y'], s['x'] + s['width'], s['y'] + s['height'])))
    return out, float(dur) / sk['frameRate']


def main():
    pv = []
    for our, src, tag, name in SPEC:
        raw, dt = frames_of(src)
        W = max(f.width for f in raw); H = max(f.height for f in raw)
        arrs = []
        for f in raw:   # cùng khổ, căn giữa (khung DragonBones có thể lệch kích thước)
            c = Image.new('RGBA', (W, H)); c.paste(f, ((W - f.width) // 2, (H - f.height) // 2)); arrs.append(np.array(c))
        al = np.max(np.stack([a[..., 3] for a in arrs]), 0)
        ys, xs = np.nonzero(al > 8); bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        full = [Image.fromarray(a[by0:by1, bx0:bx1]) for a in arrs]
        # lỗ = vùng trong suốt chung mọi khung (khung có hạt bay qua lỗ ⇒ dùng alpha nhỏ nhất)
        amin = np.min(np.stack([np.array(f)[..., 3] for f in full]), 0)
        probe = np.array(full[0]); probe[..., 3] = amin
        hb = hole_box(probe); hw, hh = hb[2] - hb[0] + 1, hb[3] - hb[1] + 1
        W0, H0 = full[0].size
        off = [round((hb[0] + hb[2]) / 2.0 - W0 / 2.0, 1), round(H0 / 2.0 - (hb[1] + hb[3]) / 2.0, 1)]
        k = round(max(W0, H0) / float(min(hw, hh)) * 1.02, 3)
        minis = [mini(f, hb) for f in full]
        n = len(full)
        tiles = [('lbf_%s_%02d.png' % (tag, i), f) for i, f in enumerate(full)] + [('lbm_%s_%02d.png' % (tag, i), m) for i, m in enumerate(minis)]
        cols = max(1, int(math.ceil(math.sqrt(len(tiles) * full[0].height / float(full[0].width)))))
        Ws, Hs = sheet(tiles, os.path.join(OUT, 'lb_fx_%d.png' % our), os.path.join(OUT, 'lb_fx_%d.plist' % our), cols)
        print('f%d: {kind: "frame", id: %d, prefix: "lbf_%s_", n: %d, dt: %.4f, alias: "item_%d.png", hole: [%d, %d], off: [%s, %s], k: %s, '
              'mini: "lbm_%s_", sheet: "res/lb_reward/lb_fx_%d.plist", name: "%s", fit: %d}   sheet %dx%d hole@%s'
              % (our, our, tag, n, dt, our, hw, hh, off[0], off[1], k, tag, our, name, max(W0, H0), Ws, Hs, hb))
        pv.append((full[0], full[n // 2], minis[0]))
    if PREVIEW:
        cw = max(f.width for t in pv for f in t[:2]); ch = max(f.height for t in pv for f in t[:2])
        cs = Image.new('RGBA', (len(pv) * (cw * 2 + 130), ch + 10), (24, 28, 44, 255))
        for i, (a, b, m) in enumerate(pv):
            x = i * (cw * 2 + 130); cs.alpha_composite(a, (x, 0)); cs.alpha_composite(b, (x + cw, 0)); cs.alpha_composite(m, (x + 2 * cw + 5, 0))
        cs.convert('RGB').save(PREVIEW)


if __name__ == '__main__':
    main()
