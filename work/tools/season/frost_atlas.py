#!/usr/bin/env python3
"""J343a: tuyết thủ tục cho atlas DragonBones (giữ nguyên kích thước png, rect, silhouette).
  frost_atlas.py --atlas texture.json --png texture.png --out DIR [--parts a,b | --all]
                 [--strength 0..1] [--skip face,eye,...] [--seed N] [--preview file.png]
Mặc định (không --parts/--all) = --all. --parts/--skip khớp theo chuỗi con của tên SubTexture.
Chỉ vẽ TRONG alpha gốc (alpha không đổi). Vùng xoay (rotated) được xoay đứng lại để vẽ rồi xoay trả.
"""
import argparse, json, os, shutil, sys, zlib
import numpy as np
from PIL import Image, ImageFilter

SNOW = np.array([236, 242, 250], np.float32)
RIM = np.array([255, 255, 255], np.float32)
ICE = np.array([186, 212, 238], np.float32)


def smooth_noise(n, rng, step):
    k = n // step + 3
    pts = rng.random(k)
    xs = np.arange(n) / step
    i = xs.astype(int); f = xs - i; f = f * f * (3 - 2 * f)
    return pts[i] * (1 - f) + pts[i + 1] * f


def frost(rgba, rng, strength):
    h, w = rgba.shape[:2]
    a = rgba[..., 3]
    if a.max() < 40: return rgba, 0
    mask = a >= 40
    blur = np.asarray(Image.fromarray(a).filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255.0
    gy, gx = np.gradient(blur)
    mag = np.sqrt(gx * gx + gy * gy) + 1e-6
    up = np.clip(gy / mag, 0, 1)          # alpha tăng khi đi xuống ⇒ bề mặt hướng lên
    up = np.where(mag > 0.012, up, 0)
    up = np.maximum(up, np.roll(up, -1, 0) * 0.9)   # lấy cả hàng dưới (viền mảnh)
    # d = số pixel đặc liên tiếp từ trên xuống (1 = pixel đặc đầu tiên dưới vùng trong suốt)
    d = np.zeros((h, w), np.int32); wcol = np.zeros((h, w), np.float32)
    run = np.zeros(w, np.int32); cw = np.zeros(w, np.float32)
    for y in range(h):
        m = mask[y]
        start = m & (run == 0)
        cw = np.where(start, up[y], cw)
        run = np.where(m, run + 1, 0)
        d[y] = run; wcol[y] = np.where(m, cw, 0)
    size = np.sqrt(float(mask.sum()))
    tmax = float(np.clip(size * 0.075, 3, 7)) * (0.6 + 0.8 * strength)
    # bumpy: noise theo cột, mịn, + dao động nhỏ
    nz = smooth_noise(w, rng, 5) * 0.7 + smooth_noise(w, rng, 2) * 0.3
    T = tmax * np.clip(wcol * 1.4, 0, 1) ** 0.6 * (0.7 + 0.7 * nz)[None, :]
    T = np.where(wcol > 0.12, T, 0)
    S = mask & (d.astype(np.float32) <= T) & (T >= 1.0)
    if strength < 0.5: S &= rng.random((h, w)) < (0.4 + strength)  # strength thấp ⇒ thưa
    # lấp lỗ lẻ tẻ: chỉ giữ pixel snow có hàng xóm snow (bỏ pixel cô lập)
    nb = sum(np.roll(np.roll(S, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1)) - S
    S &= nb >= 3
    out = rgba.astype(np.float32).copy()
    Tc = np.maximum(T, 1)
    rel = d / Tc                                   # 0..1 từ mép trên đến mép dưới lớp tuyết
    col = np.tile(SNOW, (h, w, 1))
    col[(d == 1)] = RIM
    low = rel > 0.62
    t = np.clip((rel - 0.62) / 0.38, 0, 1)[..., None]
    col = np.where(low[..., None] & (d > 1)[..., None], SNOW * (1 - t * 0.85) + ICE * (t * 0.85), col)
    # mép dưới mềm: pixel cuối blend 70% với màu gốc
    last = S & (d.astype(np.float32) > T - 1)
    k = np.where(last, 0.7, 1.0)[..., None]
    res = out[..., :3] * (1 - k) + col * k
    out[..., :3] = np.where(S[..., None], res, out[..., :3])
    # lấp lánh: vài pixel trắng + thập tự nhỏ trong vùng tuyết
    ys, xs = np.nonzero(S)
    if len(ys):
        n = max(1, int(len(ys) / 70 * (0.5 + strength)))
        for i in rng.choice(len(ys), min(n, len(ys)), replace=False):
            y, x = ys[i], xs[i]
            out[y, x, :3] = 255
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                yy, xx = y + dy, x + dx
                if 0 <= yy < h and 0 <= xx < w and S[yy, xx]:
                    out[yy, xx, :3] = out[yy, xx, :3] * 0.4 + 255 * 0.6
    res = np.clip(out + 0.5, 0, 255).astype(np.uint8)
    res[..., 3] = rgba[..., 3]                     # silhouette bất biến
    return res, int(S.sum())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--atlas', required=True); ap.add_argument('--png', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--parts', default=''); ap.add_argument('--all', action='store_true')
    ap.add_argument('--strength', type=float, default=0.8)
    ap.add_argument('--skip', default='face,eye,mouth,teeth,tongue,mandible')
    ap.add_argument('--seed', type=int, default=343)
    ap.add_argument('--preview', default='')
    a = ap.parse_args()
    parts = [p for p in a.parts.split(',') if p]
    skip = [s for s in a.skip.split(',') if s]
    d = json.load(open(a.atlas))
    img = Image.open(a.png).convert('RGBA'); arr = np.array(img)
    out = arr.copy(); done = []; sheet = []
    for st in d['SubTexture']:
        name = st['name']
        if parts and not a.all and not any(p in name for p in parts): continue
        if any(s in name for s in skip): continue
        x, y, w, h = int(st['x']), int(st['y']), int(st['width']), int(st['height'])
        rot = bool(st.get('rotated'))
        bw, bh = (h, w) if rot else (w, h)
        crop = arr[y:y + bh, x:x + bw]
        if rot: crop = np.rot90(crop, 1)           # đưa về đứng (chưa kiểm với atlas thật có rotated)
        rng = np.random.default_rng(zlib.crc32(name.encode()) ^ a.seed)
        fr, n = frost(np.ascontiguousarray(crop), rng, a.strength)
        if rot: fr = np.rot90(fr, -1)
        out[y:y + bh, x:x + bw] = fr
        done.append((name, n)); sheet.append((name, x, y, bw, bh))
    assert (out[..., 3] == arr[..., 3]).all()
    os.makedirs(a.out, exist_ok=True)
    base = os.path.basename(a.png)
    Image.fromarray(out).save(os.path.join(a.out, base), optimize=True)
    dst = os.path.join(a.out, os.path.basename(a.atlas))
    if os.path.abspath(dst) != os.path.abspath(a.atlas): shutil.copyfile(a.atlas, dst)
    for n, c in done: print('%-28s snow_px=%d' % (n, c))
    if a.preview:
        bg = (62, 82, 112, 255)
        def comp(m):
            im = Image.fromarray(m); b = Image.new('RGBA', im.size, bg); b.alpha_composite(im); return b
        co, cf = comp(arr), comp(out)
        W, H = img.size
        pv = Image.new('RGBA', (W, H * 2 + 6), (20, 20, 20, 255))
        pv.paste(co, (0, 0)); pv.paste(cf, (0, H + 6))
        pv.convert('RGB').save(a.preview)
        print('preview', a.preview)


if __name__ == '__main__':
    main()
