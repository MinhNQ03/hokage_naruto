#!/usr/bin/env python3
# J340: sheet Gemini (nền magenta) -> sprite tuyết vừa KHÍT frame gốc. Chạy: venv python make_xmas_assets.py
import os, json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'reports', 'J339')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'client', 'res', 'season', 'xmas')
BLD = R + '/village_buildings'; BG = R + '/village_bg'
os.makedirs(OUT, exist_ok=True)

def inpaint(rgb, box):  # xoá watermark: khuếch tán màu từ viền hộp vào trong
    x0, y0, x1, y1 = box
    a = rgb.astype(np.float32); m = np.zeros(a.shape[:2], bool); m[y0:y1, x0:x1] = True
    for _ in range(400):
        b = a.copy()
        b[1:-1, 1:-1] = (a[:-2, 1:-1] + a[2:, 1:-1] + a[1:-1, :-2] + a[1:-1, 2:]) / 4
        a[m] = b[m]
    return a.astype(np.uint8)

def key(rgb):
    """-> RGBA mềm: khoá magenta, despill bằng màu lõi gần nhất."""
    r, g, b = [rgb[..., i].astype(np.int32) for i in range(3)]
    m = np.minimum(r, b) - g
    bg = ((m > 70) & (np.abs(r - b) < 110)) | ((m > 32) & (np.abs(r - b) < 45))
    F = ~bg
    F = ndi.binary_opening(F, iterations=1)
    lab, n = ndi.label(F)
    if n:
        sz = ndi.sum(F, lab, range(1, n + 1)); keep = np.zeros(n + 1, bool); keep[1:] = sz >= 150; F = keep[lab]
    hole = ndi.binary_fill_holes(F) & ~F
    hl, hn = ndi.label(hole)
    if hn:
        hs = ndi.sum(hole, hl, range(1, hn + 1)); k = np.zeros(hn + 1, bool); k[1:] = hs < 80; F = F | k[hl]
    core = ndi.binary_erosion(F, iterations=3)
    _, idx = ndi.distance_transform_edt(~core, return_indices=True)
    col = rgb[idx[0], idx[1]]
    a = ndi.gaussian_filter(ndi.binary_erosion(F, iterations=1).astype(np.float32), 0.9)
    a = np.clip((a - 0.1) / 0.8, 0, 1)
    out = np.dstack([col, (a * 255).astype(np.uint8)])
    return out, F

def resize_rgba(im, w, h):
    p = np.asarray(im).astype(np.float32); al = p[..., 3:4] / 255
    pm = Image.fromarray(np.dstack([p[..., :3] * al, p[..., 3:]]).astype(np.uint8))  # premult
    pm = np.asarray(Image.fromarray(np.dstack([p[..., :3] * al, p[..., 3:4]]).astype(np.uint8), 'RGBA').resize((w, h), Image.LANCZOS)).astype(np.float32)
    a = pm[..., 3:4]; c = np.where(a > 0, pm[..., :3] / np.maximum(a / 255, 1e-3), 0)
    return np.dstack([np.clip(c, 0, 255), a]).astype(np.uint8)

def place(sp, W, H, sx, sy, tx, ty):
    """sp RGBA cắt sát; scale (sx,sy), đặt góc trên-trái tại (tx,ty) trên canvas WxH, cắt phần thừa."""
    w = max(1, int(round(sp.shape[1] * sx))); h = max(1, int(round(sp.shape[0] * sy)))
    r = resize_rgba(Image.fromarray(sp), w, h)
    cv = np.zeros((H, W, 4), np.uint8)
    x0, y0 = int(round(tx)), int(round(ty)); X0, Y0 = max(0, x0), max(0, y0); X1, Y1 = min(W, x0 + w), min(H, y0 + h)
    if X1 > X0 and Y1 > Y0: cv[Y0:Y1, X0:X1] = r[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]
    return cv

def bbox(a, t=128):
    ys, xs = np.where(a > t); return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1

def iou(a, b):
    A = a > 128; B = b > 128; return (A & B).sum() / max(1, (A | B).sum())

def fit(snow, orig):
    """snow, orig RGBA. Trả (canvas RGBA cỡ orig, IoU)."""
    H, W = orig.shape[:2]; O = bbox(orig[..., 3]); S = bbox(snow[..., 3])
    sp = snow[S[1]:S[3], S[0]:S[2]]
    ow, oh = O[2] - O[0], O[3] - O[1]; sw, sh = S[2] - S[0], S[3] - S[1]
    best = None
    def ev(p):
        cv = place(sp, W, H, *p); return iou(cv[..., 3], orig[..., 3]), cv
    starts = [(ow / sw, oh / sh, O[0], O[1]),                       # khít bbox
              (ow / sw, ow / sw, O[0], O[3] - sh * ow / sw)]         # neo đáy, scale theo bề ngang
    for p0 in starts:
        p = list(p0); sc, cv = ev(p)
        for step in (0.04, 0.02, 0.01, 0.005):
            for _ in range(6):
                imp = False
                for i in range(4):
                    d = step * (p[i] if i < 2 else 1) if i < 2 else step * 400
                    for sgn in (-1, 1):
                        q = list(p); q[i] += sgn * d; s2, c2 = ev(q)
                        if s2 > sc + 1e-5: p, sc, cv, imp = q, s2, c2, True
                if not imp: break
        if best is None or sc > best[0]: best = (sc, cv)
    return best[1], best[0]

def load_orig(path): return np.asarray(Image.open(path).convert('RGBA'))

def comps(F, cells, W, H, nc, nr):
    """Tách sprite: marker = lõi sau xói mòn mạnh, gán mỗi điểm cho marker gần nhất; marker gộp theo ô lưới."""
    core = ndi.binary_erosion(F, iterations=9)
    ml, n = ndi.label(core)
    cell_of = {}
    for i in range(1, n + 1):
        ys, xs = np.where(ml == i)
        if len(xs) < 300: continue
        cell_of[i] = (min(nr - 1, int(ys.mean() * nr / H)), min(nc - 1, int(xs.mean() * nc / W)))
    ml = np.where(np.isin(ml, list(cell_of)), ml, 0)
    _, idx = ndi.distance_transform_edt(ml == 0, return_indices=True)
    near = ml[idx[0], idx[1]]
    lab = np.where(F, near, 0)
    res = {}
    for i, c in cell_of.items(): res.setdefault(c, []).append(i)
    return lab, res

ONLY3 = os.environ.get('XMAS_ONLY3') == '1'   # J342: chỉ chạy sheet 3, giữ manifest cũ
manifest = json.load(open(OUT + '/manifest.json')) if ONLY3 and os.path.exists(OUT + '/manifest.json') else {}; report = []; used = []
def emit(name, snow, orig_path, tag):
    orig = load_orig(orig_path); cv, sc = fit(snow, orig)
    ok = sc >= 0.8
    report.append((tag, name, round(float(sc), 3), 'OK' if ok else 'lech'))
    if ok:
        Image.fromarray(cv).save(f'{OUT}/{name}.png'); manifest[tag] = name + '.png'

def sheet(path, grid, names, wm=None):
    rgb = np.asarray(Image.open(path).convert('RGB'))
    if wm: rgb = inpaint(rgb, wm)
    rgba, F = key(rgb); H, W = F.shape; nr, nc = len(grid), len(grid[0])
    lab, cells = comps(F, None, W, H, nc, nr)
    for (r, c), ids in cells.items():
        nm = grid[r][c]
        if nm is None or nm not in names: report.append(('discard', nm or 'cell%d%d' % (r, c), 0, 'bỏ')); continue
        m = np.isin(lab, ids)
        # chỉ giữ alpha trong vùng thành phần (dilate nhẹ để giữ viền mềm)
        reg = ndi.binary_dilation(m, iterations=5)
        sp = rgba.copy(); sp[..., 3] = np.where(reg, sp[..., 3], 0)
        emit(names[nm][0], sp, BLD + '/' + names[nm][1], names[nm][2])

if not ONLY3:
    N1 = {'bang_hoi_guild': ('huo', 'bang_hoi_guild.png', 'main_scene_union/huo'),
          'cot_truyen_gate_house': ('sdfsd', 'cot_truyen_gate_house.png', 'main_scene_main/sdfsd'),
          'dau_truong_arena': ('mainbg_fight', 'dau_truong_arena.png', 'mainbg_fight'),
          'hoc_vien_ninja': ('mainbg_school', 'hoc_vien_ninja.png', 'mainbg_school'),
          'nhiem_vu_mission': ('mainbg_mission', 'nhiem_vu_mission.png', 'mainbg_mission')}
    sheet(BLD + '/snow/Gemini_Generated_Image_3v980e3v980e3v98.png',
          [['bang_hoi_guild', 'cot_truyen_gate_house', 'dau_truong_arena'], [None, 'hoc_vien_ninja', 'nhiem_vu_mission']], N1)
    N2 = {'thu_mailbox': ('mainbg_mail', 'thu_mailbox.png', 'mainbg_mail'),
          'bi_bao': ('asdvsdaxcvads', 'bi_bao_treasure_stone_platform.png', 'main_scene_treasure/asdvsdaxcvads'),
          'torii': ('dfgdffshh_torii', 'tranh_ba_torii_gate.png', 'tranh_ba_torii_gate'),
          'tails': ('mainscenetails_dfgdgf', 'vi_thu_tails_a.png', 'mainscenetails/dfgdgf'),
          'tower': ('Bitmap 1', 'thap_tower.png', 'main_scene_tower/Bitmap 1'),
          'lost': ('biulding', 'that_lac_losttower_building.png', 'mainSceneLostTower/biulding'),
          'shadow': ('mainbg_shadow', 'dau_truong_shadow.png', 'mainbg_shadow'),
          'mine': ('sdvdsdasd', 'khoang_san_mine.png', 'main_scene_mine/sdvdsdasd.png'),
          'mat': ('luc_dao_shop_mat', 'luc_dao_shop_mat.png', 'luc_dao_shop_mat')}
    sheet(BLD + '/snow/Gemini_Generated_Image_i5xltbi5xltbi5xl.png',
          [['thu_mailbox', 'bi_bao', 'torii'], ['tails', 'tower', 'lost'], ['shadow', 'mine', 'mat']], N2, wm=(1040, 745, 1110, 795))

# J342: sheet 3 (cây Săn Bắt / cổng Tranh Bá / Vĩ thú) — cả 3 là part DragonBones
N3 = {'tree': ('main_tree', 'rung_forest_tree.png', 'main_scene_tree/main_tree.png'),
      'torii': ('men', 'tranh_ba_torii_gate.png', 'main_scene_door/men'),
      'tails': ('dfgdgf_tails', 'vi_thu_tails_a.png', 'mainscenetails/dfgdgf')}
if os.environ.get('XMAS_V1') == '1': sheet(BLD + '/snow/tree_torii_vithu_snow.png', [['tree', 'torii', 'tails']], N3, wm=(1220, 640, 1290, 690))
else: sheet(BLD + '/snow/tree_torii_vithu_snow_v2.png', [['tree', 'torii', 'tails']], N3, wm=(905, 465, 965, 510))  # v2 (1024x572)
# ---- terrain
if ONLY3:
    for r in report: print(*r, sep=' | ')
    json.dump(manifest, open(OUT + '/manifest.json', 'w'), indent=1, sort_keys=True, ensure_ascii=False)
    exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make_xmas_atlas.py')).read()); sys.exit(0)
def terrain(f, name, orig, crop_row=None, wm=True):
    rgb = np.asarray(Image.open(BG + '/' + f).convert('RGB'))
    if wm: rgb = inpaint(rgb, (1500, 620, 1584, 672))
    rgba, F = key(rgb)
    if crop_row is not None:  # chỉ giữ hàng trên
        rgba[crop_row:, :, 3] = 0
    emit(name, rgba, BG + '/' + orig, name)
J = 'Gemini_Generated_Image_2b6ow62b6ow62b6o'
terrain(J + '.jpeg', 'mainbg_land_1', 'mainbg_land_1.png')
terrain(J + ' (1).jpeg', 'mainbg_land_2', 'mainbg_land_2.png')
terrain(J + ' (2).jpeg', 'mainbg_grass_1', 'mainbg_grass_1.png')
terrain(J + ' (3).jpeg', 'mainbg_grass_2', 'mainbg_grass_2.png', crop_row=336)
terrain('Gemini_Generated_Image_pnksoipnksoipnks.png', 'scene_mountain', 'scene_mountain.png')
report.append(('discard', 'pnks(1) misty valley = sky', 0, 'bỏ'))

# ---- seam land_1 / land_2 (land_2 đặt tại x = w1-2)
p1, p2 = OUT + '/mainbg_land_1.png', OUT + '/mainbg_land_2.png'
if os.path.exists(p1) and os.path.exists(p2):
    a = np.asarray(Image.open(p1)).astype(np.float32); b = np.asarray(Image.open(p2)).astype(np.float32); W = 60
    e1 = a[:, -1, :3]; e2 = b[:, 1, :3]; both = (a[:, -1, 3] > 200) & (b[:, 1, 3] > 200)
    M = (e1 + e2) / 2; d1 = np.where(both[:, None], M - e1, 0); d2 = np.where(both[:, None], M - e2, 0)
    d1 = ndi.gaussian_filter1d(d1, 6, axis=0); d2 = ndi.gaussian_filter1d(d2, 6, axis=0)
    ramp = np.linspace(0, 1, W)[None, :, None]
    a[:, -W:, :3] += d1[:, None, :] * ramp; b[:, :W, :3] += d2[:, None, :] * ramp[:, ::-1]
    # alpha 2 cột chồng khớp nhau
    al = np.maximum(a[:, -2:, 3], b[:, :2, 3]); a[:, -2:, 3] = al; b[:, :2, 3] = al
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(p1); Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).save(p2)
    report.append(('seam', 'land_1|land_2', 0, 'blend %d px' % W))
json.dump(manifest, open(OUT + '/manifest.json', 'w'), indent=1, sort_keys=True, ensure_ascii=False)
for r in report: print(*r, sep=' | ')
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make_xmas_atlas.py')).read())  # J341: despill + atlas DragonBones
