#!/usr/bin/env python3
"""J462 — dựng khung avatar ĐỘNG 911–914 từ GIF Gemini (nền + lỗ giữa magenta #FF00FF; prompt: docs/design/ranked/GEMINI_FRAMES.md).

Các bước (mỗi khung):
  1. đọc mọi hình GIF → tách nền magenta: alpha theo "độ magenta" = (min(R,B) − G) × độ gần R≈B
     (tím/hồng của art có B≫R hoặc R≫B nên KHÔNG bị thủng; khói/sét mờ thành bán trong suốt), rồi khử viền hồng
     (khôi phục màu gốc F = (P − (1−α)·K) / α);
  2. kiểm: vòng có trôi giữa các hình không (tâm lỗ), vòng lặp có khớp không (hình cuối → hình đầu);
  3. chèn hình hoà trộn giữa 2 hình liền kề (--interp, mặc định 2 ⇒ 9 hình Gemini → 18) cho mượt;
  4. co về cỡ game: đường kính lỗ = HOLE px (khung 905 lỗ 103; avatar game ~100) ⇒ sheet nhẹ như khung cũ;
  5. cắt khít, đo lỗ/off/k như frames_ranked.py, mini, sheet → client/res/lb_reward/lb_fx_<id>.{png,plist} + in dòng CFG.
Chạy: …/master/work/venv/bin/python -I tools/ranked/frames_gemini.py [--src ~/Pictures/ranked_gemini] [--gif DIR] [--interp 2]
"""
import glob, math, os, sys
import numpy as np
from PIL import Image, ImageSequence
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'dynhead'))
import frames as F   # hole_box, mini, sheet, OUT

ARG = lambda k, d=None: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
SRC = os.path.expanduser(ARG('--src', '~/Pictures/ranked_gemini'))
GIFDIR = ARG('--gif')
INTERP = int(ARG('--interp', '2'))
HOLE = 100          # đường kính lỗ sau khi co (px) — 100 ≈ avatar game; nhỏ hơn ⇒ sheet nhẹ
PNG8 = '--rgba' not in sys.argv   # mặc định lưu sheet PNG 256 màu có alpha (nhẹ ~3×); --rgba để so
SPEC = [  # id, tag, mẫu tên tệp (Gemini), tên, tông: 'warm' (chỉ đỏ/cam/vàng ⇒ B > G = ám magenta) · 'cool' (chỉ xanh/trắng/bạc ⇒ R > G = ám magenta) · None
    (911, 'rkleg', 'khung_911_*', 'Khung Truyền Thuyết', 'warm'),
    (912, 'rkkage', 'khung_912_*', 'Khung Kage Đấu Hạng', 'warm'),
    (913, 'rkone', 'khung_913_*', 'Khung Đệ Nhất Nhẫn Giả', None),   # tím: không dùng warm/cool (sẽ thủng ngọc tím)
    (914, 'rkcup', 'khung_914_*', 'Khung Vô Địch Giải Tuần', 'cool'),  # xanh băng: B > G là màu thật, R > G thì không
]


def key_color(a):
    """màu nền thật của hình (Gemini làm lệch #FF00FF): trung vị viền ngoài 3px."""
    b = np.concatenate([a[:3].reshape(-1, 3), a[-3:].reshape(-1, 3), a[:, :3].reshape(-1, 3), a[:, -3:].reshape(-1, 3)])
    return np.median(b, 0).astype(np.float32)


def unkey(rgb, K, tone=None):
    """RGB float (H,W,3) → RGBA float, nền K trong suốt, viền mờ khử hồng."""
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    span = max(30.0, float(min(K[0], K[2]) - K[1]))
    mag = np.clip((np.minimum(R, B) - G) / span, 0, 1)                  # 1 = đúng độ magenta của nền
    same = np.exp(-(np.abs(R - B) / 38.0) ** 2)                         # R≈B (tím có B≫R ⇒ ~0 ⇒ giữ nguyên)
    alpha = 1 - np.clip((mag * same - 0.12) / 0.78, 0, 1)               # ngưỡng mềm: nền ⇒ 0, art ⇒ 1
    if tone:   # khói đỏ hoà nền = hồng (R≫B) / băng xanh hoà nền = tím (B≫R) ⇒ "same" bỏ sót ⇒ đo kênh lẽ ra phải thấp
        c = 2 if tone == 'warm' else 0
        m2 = np.clip((rgb[..., c] - G - 12) / max(30.0, float(K[c] - K[1] - 12)), 0, 1)
        alpha = np.minimum(alpha, 1 - np.clip((m2 - 0.05) / 0.85, 0, 1))
    a3 = np.maximum(alpha, 1e-3)[..., None]
    fg = (rgb - (1 - alpha[..., None]) * K) / a3                        # khôi phục màu gốc dưới lớp nền
    fg = np.clip(fg, 0, 255)
    # khử hồng còn sót ở mép bán trong suốt: phần CHUNG của R và B vượt G+40 = ám magenta ⇒ trừ đều cả hai
    # (tím B≫R chỉ có phần chung nhỏ ⇒ gần như giữ nguyên)
    excess = np.clip(np.minimum(fg[..., 0], fg[..., 2]) - (fg[..., 1] + 40), 0, None) * (alpha < 0.95) * (1.0 if tone else same)
    fg[..., 0] -= excess; fg[..., 2] -= excess
    out = np.zeros(rgb.shape[:2] + (4,), np.float32)
    out[..., :3] = fg; out[..., 3] = alpha * 255
    out[alpha < 0.04] = 0
    return out


def hole_center(a):
    hb = F.hole_box(a.astype(np.uint8))
    return ((hb[0] + hb[2]) / 2.0, (hb[1] + hb[3]) / 2.0, hb[2] - hb[0] + 1, hb[3] - hb[1] + 1)


def interp(frames, n):
    if n <= 1: return frames
    out = []
    for i, f in enumerate(frames):
        g = frames[(i + 1) % len(frames)]                               # nối vòng: hình cuối hoà về hình đầu
        for j in range(n):
            t = j / float(n)
            out.append(f * (1 - t) + g * t)
    return out


def build(spec):
    our, tag, pat, name, tone = spec
    path = sorted(glob.glob(os.path.join(SRC, pat)))[0]
    src = Image.open(path)
    dur = src.info.get('duration', 200)
    raw = [np.array(x.convert('RGB'), np.float32) for x in ImageSequence.Iterator(src)]
    fr = [unkey(r, key_color(r), tone) for r in raw]
    # kiểm vòng đứng yên + vòng lặp khớp
    hc = [hole_center(f) for f in fr]
    drift = max(math.hypot(h[0] - hc[0][0], h[1] - hc[0][1]) for h in hc)
    # khoá vòng đứng im: dời từng hình (số nguyên px) cho tâm lỗ trùng hình đầu
    for i, h in enumerate(hc):
        sx, sy = int(round(hc[0][0] - h[0])), int(round(hc[0][1] - h[1]))
        if sx or sy: fr[i] = np.roll(np.roll(fr[i], sy, 0), sx, 1)
    dif = [np.abs(fr[i][..., :3] - fr[(i + 1) % len(fr)][..., :3]).mean() for i in range(len(fr))]
    seam = dif[-1] / (np.mean(dif[:-1]) + 1e-6)
    # co: đường kính lỗ (trung bình 2 chiều) → HOLE
    d0 = (hc[0][2] + hc[0][3]) / 2.0; s = HOLE / d0
    fr = interp(fr, INTERP)
    ims = []
    for f in fr:
        im = Image.fromarray(np.clip(f + 0.5, 0, 255).astype(np.uint8), 'RGBA')
        # co trên ảnh premultiplied để mép không ám màu nền
        pm = np.array(im, np.float32); pm[..., :3] *= pm[..., 3:4] / 255.0
        pim = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), 'RGBA').resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        q = np.array(pim, np.float32); a = np.maximum(q[..., 3:4], 1) / 255.0; q[..., :3] = np.clip(q[..., :3] / a, 0, 255)
        ims.append(Image.fromarray(q.astype(np.uint8), 'RGBA'))
    dt = round(dur / 1000.0 / INTERP, 4)
    info = 'gốc %d hình × %dms · trôi tâm lỗ %.1fpx · nối vòng ×%.2f · co ×%.3f' % (len(raw), dur, drift, seam, s)
    return ims, dt, info


def main():
    out_lines = []
    for sp in SPEC:
        our, tag, pat, name = sp[:4]
        full, dt, info = build(sp)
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
        png = os.path.join(F.OUT, 'lb_fx_%d.png' % our)
        SW, SH = F.sheet(tiles, png, os.path.join(F.OUT, 'lb_fx_%d.plist' % our), cols)
        if PNG8:   # bảng màu chung cho cả sheet (mọi hình cùng tông) ⇒ không nháy màu giữa các hình
            Image.open(png).convert('RGBA').quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(png, optimize=True)
        print('# %d %s — %s · khung %dx%d · lỗ %dx%d · sheet %dx%d %dKB' % (our, name, info, W0, H0, hw, hh, SW, SH, os.path.getsize(png) // 1024))
        out_lines.append('        f%d: {kind: "frame", id: %d, prefix: "lbf_%s_", n: %d, dt: %s, alias: "item_%d.png", hole: [%d, %d], off: [%s, %s], k: %s, '
                         'mini: "lbm_%s_", sheet: "res/lb_reward/lb_fx_%d.plist", name: "%s", fit: %d},'
                         % (our, our, tag, len(full), dt, our, hw, hh, off[0], off[1], k, tag, our, name, max(W0, H0)))
        if GIFDIR:
            bg = [Image.alpha_composite(Image.new('RGBA', f.size, (24, 28, 44, 255)), f).convert('RGB') for f in full]
            bg[0].save(os.path.join(GIFDIR, 'khung_%d.gif' % our), save_all=True, append_images=bg[1:], duration=int(dt * 1000), loop=0)
    print('\n'.join(out_lines))


if __name__ == '__main__':
    main()
