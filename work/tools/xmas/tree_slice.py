#!/usr/bin/env python3
"""J425d Cây Thông: cắt sheet Gemini ~/Pictures/xmas_gemini/tree/*.png -> client/res/xmas/tree/*.png
  1) gỡ dấu ✦ (gemini_unmark: đảo phép trộn)  2) xoá nền hồng theo trộn ngược (như import_gemini.key)
  3) tách khối liền (mặt nạ alpha thu 4×, nở 1 ô)  4) đặt tên theo bảng NAMES (thứ tự: hàng trên->dưới, trái->phải)
  5) thu về cỡ đích (cạnh dài) -> PNG tối ưu.
Chạy: work/venv/bin/python -I work/tools/xmas/tree_slice.py [--list]   (--list: in bbox + ảnh đánh số vào scratch, không ghi res)
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from gemini_unmark import unmark
SRC = os.path.expanduser('~/Pictures/xmas_gemini/tree')
OUT = os.path.join(HERE, '..', '..', 'client', 'res', 'xmas', 'tree')
WM = os.path.join(SRC, 'tree_fx.png')   # nền hồng phẳng góc dưới phải ⇒ mẫu alpha dấu ✦
LIST = '--list' in sys.argv
SCRATCH = os.environ.get('SLICE_SCRATCH', '/tmp')

def key(im):
    """Trộn ngược theo màu nền M (trung vị 4 góc): P = a·C + (1−a)·M ⇒ quầng sáng giữ màu gốc, không ám hồng."""
    a = np.asarray(im.convert('RGB')).astype(float); h, w, _ = a.shape
    pts = np.concatenate([a[:10, :10].reshape(-1, 3), a[:10, -10:].reshape(-1, 3), a[-10:, :10].reshape(-1, 3)])
    M = np.median(pts, 0)
    dr, db = max(1, M[0] - M[1]), max(1, M[2] - M[1])
    m = np.minimum((a[..., 0] - a[..., 1]) / dr, (a[..., 2] - a[..., 1]) / db)
    al = np.clip(1 - m, 0, 1); al[m <= 0.08] = 1; al[m >= 0.88] = 0
    mm = np.where((m > 0.08) & (m < 0.88), m, 0)[..., None]
    C = np.clip((a - mm * M) / np.maximum(al[..., None], 1e-3), 0, 255)
    return Image.fromarray(np.dstack([C, al * 255]).round().astype('uint8'), 'RGBA')

def blobs(im, thr=230, cell=4, grow=0, min_px=900, halo=5):
    A = np.asarray(im)[..., 3] > thr; h, w = A.shape
    H, W = (h + cell - 1) // cell, (w + cell - 1) // cell
    g = np.zeros((H, W), bool)
    for dy in range(cell):
        for dx in range(cell):
            s = A[dy::cell, dx::cell]; g[:s.shape[0], :s.shape[1]] |= s
    for _ in range(grow):
        n = g.copy(); n[1:] |= g[:-1]; n[:-1] |= g[1:]; n[:, 1:] |= g[:, :-1]; n[:, :-1] |= g[:, 1:]; g = n
    lab = np.zeros((H, W), int); out = []; k = 0
    for y in range(H):
        for x in range(W):
            if not g[y, x] or lab[y, x]: continue
            k += 1; st = [(y, x)]; lab[y, x] = k; ys = []; xs = []
            while st:
                cy, cx = st.pop(); ys.append(cy); xs.append(cx)
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < H and 0 <= nx < W and g[ny, nx] and not lab[ny, nx]: lab[ny, nx] = k; st.append((ny, nx))
            x0, y0, x1, y1 = min(xs) * cell, min(ys) * cell, min(w, (max(xs) + 1) * cell), min(h, (max(ys) + 1) * cell)
            sub = A[y0:y1, x0:x1] & np.kron(lab[y0 // cell:(y1 + cell - 1) // cell, x0 // cell:(x1 + cell - 1) // cell] == k, np.ones((cell, cell), bool))[:y1 - y0, :x1 - x0]
            if sub.sum() < min_px: continue
            yy, xx = np.nonzero(sub)
            out.append((x0 + xx.min(), y0 + yy.min(), x0 + xx.max() + 1, y0 + yy.max() + 1, k, lab))
    # nở nhãn thêm `halo` ô (ô trống lấy nhãn hàng xóm) ⇒ quầng sáng mờ quanh món thuộc về đúng món đó
    keep = set(b[4] for b in out); lab = np.where(np.isin(lab, list(keep)), lab, 0)
    for _ in range(halo):
        n = lab.copy()
        for sl_to, sl_from in (((slice(1, None),), (slice(None, -1),)), ((slice(None, -1),), (slice(1, None),)),
                               ((slice(None), slice(1, None)), (slice(None), slice(None, -1))), ((slice(None), slice(None, -1)), (slice(None), slice(1, None)))):
            t = n[sl_to]; f = lab[sl_from]; z = t == 0; t[z] = f[z]
        lab = n
    out = [b[:5] + (lab,) for b in out]
    # hàng: gom theo tâm y (sai số 1/2 chiều cao nhỏ nhất), rồi trái -> phải
    out.sort(key=lambda b: (b[1] + b[3]) / 2)
    rows = []
    for b in out:
        cy = (b[1] + b[3]) / 2
        if rows and abs(cy - rows[-1][0]) < 0.5 * min(b[3] - b[1], rows[-1][1]): rows[-1][2].append(b)
        else: rows.append([cy, b[3] - b[1], [b]])
    res = []
    for r in rows: res += sorted(r[2], key=lambda b: b[0])
    return res, cell

def crop_blob(im, b, cell, pad=20):
    x0, y0, x1, y1, k, lab = b
    a = np.asarray(im).copy(); h, w = a.shape[:2]
    m = np.kron(lab == k, np.ones((cell, cell), bool))[:h, :w]
    a[..., 3] = np.where(m, a[..., 3], 0)   # chỉ giữ điểm của khối này (khối bên cạnh lấn vào bbox ⇒ trong suốt)
    c = Image.fromarray(a, 'RGBA').crop((max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad)))
    bb = c.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()   # cắt sát phần còn thấy (kể cả quầng)
    return c.crop(bb) if bb else c

GRID = {'tree_ornaments.png': (2, 12)}
# tên + cạnh dài đích (px ảnh client; màn Hub 1024×576). None = bỏ.
NAMES = {
    'tree_stages1.png': [('stage1', 300), ('stage2', 360), ('stage3', 420), ('stage4', 440)],
    'tree_water_ui.png': [('can', 150), ('can_tilt', 150), ('drop_on', 64), ('drop_dim', 64), ('drop_off', 64),
                          ('btn_blue', 200), ('btn_dblue', 200), ('btn_grey', 200), ('drop_big', 96), ('drop', 48), ('splash', 120), ('tub', 330)],
    'tree_ornaments.png': [('orn_on_%02d' % i, 72) for i in range(12)] + [('orn_off_%02d' % i, 72) for i in range(12)],
    'tree_side_ui_v2.png': [('bar_on', 360), ('ico_pass', 76), ('ico_buy', 76), ('ico_help', 76), ('ico_rank', 76), ('ico_water', 76),
                            ('bar_off', 360), ('pass_on', 300), ('pass_off', 300), ('panel_ice', 560), ('gift_pair', 300),
                            ('btn_gold', 260), ('chk_on', 56), ('chk_off', 48)],
    'tree_starshop_v2.png': [('star_wish', 90), ('star_header', 420), ('card_ice', 200), ('card_lock', 200), ('card_gold', 200), ('btn_dark', 160)],
    'tree_rank_v2.png': [('rank_ribbon', 420), ('row', 470), ('rank_panel', 440), ('row_me_glow', 470), ('medal_1', 64), ('medal_2', 64), ('medal_3', 64), ('hex', 60)],
}

def main():
    os.makedirs(OUT, exist_ok=True)
    total = 0
    for f, names in NAMES.items():
        im = Image.open(os.path.join(SRC, f))
        im, _ = unmark(im, WM, log=lambda s: print(f, s))
        k = key(im)
        if f in GRID:   # món xếp đều, quầng sáng chạm nhau ⇒ chia lưới đều trong khung chứa nội dung
            R, Cn = GRID[f]; bb = k.getchannel('A').point(lambda v: 255 if v > 200 else 0).getbbox()
            cw, ch = (bb[2] - bb[0]) / float(Cn), (bb[3] - bb[1]) / float(R); n = 0
            for r in range(R):
                for c in range(Cn):
                    name, side = names[n]; n += 1
                    ox = 0.3 * cw   # nới ô 30% mỗi bên (món đặt không đều tuyệt đối) rồi chọn khối có tâm gần tâm ô nhất
                    t = k.crop((round(max(0, bb[0] + c * cw - ox)), round(bb[1] + r * ch), round(min(k.width, bb[0] + (c + 1) * cw + ox)), round(bb[1] + (r + 1) * ch)))
                    # chỉ giữ KHỐI LIỀN lớn nhất trong ô (mép món bên cạnh lấn vào ô ⇒ bỏ), kèm quầng của chính nó
                    bl2, c2 = blobs(t, thr=250, cell=2, grow=0, min_px=30, halo=3)
                    if bl2:
                        mid = t.width / 2.0
                        big = min([q for q in bl2 if (q[2] - q[0]) * (q[3] - q[1]) > 400] or bl2, key=lambda q: abs((q[0] + q[2]) / 2.0 - mid))
                        arr = np.asarray(t).copy(); hh, ww = arr.shape[:2]
                        m = np.kron(big[5] == big[4], np.ones((c2, c2), bool))[:hh, :ww]
                        arr[..., 3] = np.where(m, arr[..., 3], 0)
                        # 2 món CHẠM nhau (châu đỏ–vàng): cắt ở cột "cổ thắt" (ít điểm đặc nhất) trong 30% mép trái/phải khối
                        col = (arr[..., 3] > 200).sum(0).astype(float); xs_ = np.nonzero(col)[0]
                        if len(xs_):
                            L, R = xs_[0], xs_[-1] + 1; wd = R - L; pk = col[L:R].max()
                            for lo, hi, side_ in ((L + 2, L + int(0.3 * wd), 'l'), (R - int(0.3 * wd), R - 2, 'r')):
                                if hi <= lo: continue
                                j = lo + int(np.argmin(col[lo:hi]))
                                inner = col[j + 1:R].max() if side_ == 'l' else col[L:j].max()
                                outer = col[L:j].max() if side_ == 'l' else col[j + 1:R].max()
                                if col[j] < 0.35 * pk and outer > 2 * col[j] + 4:   # có cổ thắt VÀ phía ngoài là khối khác
                                    if side_ == 'l': arr[:, :j, 3] = 0
                                    else: arr[:, j:, 3] = 0
                        t = Image.fromarray(arr, 'RGBA')
                    t = t.crop(t.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
                    s = side / float(max(t.size))
                    if s < 1: t = t.resize((max(1, round(t.width * s)), max(1, round(t.height * s))), Image.LANCZOS)
                    if not LIST: t.save(os.path.join(OUT, name + '.png'), optimize=True); total += 1
            print('%s: lưới %dx%d' % (f, R, Cn)); continue
        bl, cell = blobs(k)
        print('%s: %d khối (bảng tên %d)' % (f, len(bl), len(names)))
        if LIST or len(bl) != len(names):
            dbg = k.copy(); bgc = Image.new('RGBA', k.size, (40, 44, 60, 255)); bgc.alpha_composite(dbg); d = ImageDraw.Draw(bgc)
            for i, b in enumerate(bl):
                d.rectangle(b[:4], outline=(0, 255, 0, 255), width=3); d.text((b[0] + 4, b[1] + 4), str(i), fill=(255, 255, 0, 255))
                print('  #%d bbox=%s' % (i, b[:4]))
            bgc.thumbnail((1000, 1000)); bgc.convert('RGB').save(os.path.join(SCRATCH, 'slice_' + f))
            if len(bl) != len(names): print('  !! SỐ KHỐI LỆCH BẢNG TÊN — xem', os.path.join(SCRATCH, 'slice_' + f)); continue
            if LIST: continue
        for b, (name, side) in zip(bl, names):
            if not name: continue
            c = crop_blob(k, b, cell); s = side / float(max(c.size))
            if s < 1: c = c.resize((max(1, round(c.width * s)), max(1, round(c.height * s))), Image.LANCZOS)
            c.save(os.path.join(OUT, name + '.png'), optimize=True); total += 1
    # hiệu ứng tree_fx.png: ô viền tím nhạt (lẫn màu nước/sao ⇒ không dò viền, dùng hình học đo 29/11:
    # ô 149×147, bước 163 px, x0=127; hàng y0 = 26/244/457/668), lùi 7 px trong viền rồi xoá nền hồng.
    if not LIST:
        fx = key(Image.open(os.path.join(SRC, 'tree_fx.png')).convert('RGB'))
        for r, (tag, n) in enumerate((('pour', 6), ('wish', 6), ('star', 6), ('puff', 4))):
            y0 = (26, 244, 457, 668)[r]
            for i in range(n):
                x0 = 127 + 163 * i
                c = fx.crop((x0 + 7, y0 + 7, x0 + 149 - 7, y0 + 147 - 7))
                arr = np.asarray(c).copy(); arr[:, :8, 3] = 0; arr[:, -8:, 3] = 0   # vạch viền lệch dần theo cột ⇒ xoá mép trái/phải
                c = Image.fromarray(arr, 'RGBA').resize((112, 112), Image.LANCZOS)
                c.save(os.path.join(OUT, 'fx_%s_%d.png' % (tag, i)), optimize=True); total += 1
    # nền làng: cắt 16:9 về 1024×576 jpg
    if not LIST:
        bg, _ = unmark(Image.open(os.path.join(SRC, 'tree_scene_bg.png')), WM, log=lambda s: print('scene_bg', s))
        W, H = 1024, 576; s = max(W / bg.width, H / bg.height)
        bg = bg.resize((round(bg.width * s), round(bg.height * s)), Image.LANCZOS)
        l, t = (bg.width - W) // 2, (bg.height - H) // 2
        bg.crop((l, t, l + W, t + H)).save(os.path.join(OUT, 'scene_bg.jpg'), quality=84); total += 1
        print('ĐÃ GHI', total, 'ảnh vào', os.path.normpath(OUT))
main()
