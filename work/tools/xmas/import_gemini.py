#!/usr/bin/env python3
"""J366: nhận ảnh Gemini từ ~/Pictures/xmas_gemini/ ⇒ xoá nền hồng tím (#FF00FF) ⇒ thu đúng cỡ ⇒ client/res/xmas/.
Chạy: python3 -I work/tools/xmas/import_gemini.py [thư_mục]"""
import os, sys
from PIL import Image, ImageDraw, ImageFilter
SKIN = '--skin' in sys.argv
args = [a for a in sys.argv[1:] if not a.startswith('--')]
SRC = args[0] if args else os.path.expanduser('~/Pictures/xmas_gemini')
OUT = os.path.join(os.path.dirname(__file__), '../../client/res/xmas')
SIZE = {'hub_bg': (1024, 576), 'panel9': (300, 200), 'btn_red': (220, 64), 'btn_gold': (220, 64), 'btn_gray': (220, 64),
  'tab_on': (180, 58), 'tab_off': (180, 58), 'cell_lock': (120, 140), 'cell_ready': (120, 140), 'cell_done': (120, 140),
  'cell_big_lock': (120, 140), 'cell_big_ready': (120, 140), 'cell_big_done': (120, 140), 'showcase': (360, 150),
  'rays': (256, 256), 'pack_red': (186, 220), 'pack_green': (186, 220), 'pack_blue': (186, 220), 'pack_gold': (186, 220),
  'mascot': (300, 400), 'icon_lang': (100, 100), 'cur_sock': (80, 80), 'cur_choco': (80, 80), 'bar_bg': (0, 30), 'bar_fill': (0, 30)}   # 0 = giữ tỉ lệ (code kéo giãn 9 mảnh)
def bgcolor(im):
    # Màu nền THẬT của ảnh (Gemini không vẽ đúng #FF00FF): trung vị 4 góc 10×10.
    w, h = im.size; pts = []
    for (x0, y0) in ((0, 0), (w - 10, 0), (0, h - 10), (w - 10, h - 10)):
        for y in range(y0, y0 + 10):
            for x in range(x0, x0 + 10): pts.append(im.getpixel((x, y))[:3])
    return tuple(sorted(p[i] for p in pts)[len(pts) // 2] for i in range(3))

def bg_region(im, M, dr, db):
    # Mặt nạ nền: BFS qua điểm "hơi hồng" (m>0.08) bắt đầu từ hạt giống = mảng hồng THUẦN (m>=0.95) chạm mép
    # hoặc rộng >=1% ảnh (lòng khung ô ninja). Tím đậm trong vật thể (Tử Tinh) thành mảng nhỏ không nối ⇒ giữ nguyên.
    w, h = im.size; d = list(im.convert('RGB').getdata()); N = w * h
    mm = [min((r - g) / dr, (b - g) / db) for (r, g, b) in d]
    soft = bytearray(1 if v >= 0.75 else 0 for v in mm)   # lõi nền chỉ lan qua hồng ĐẬM: lòng nút/bệ tím–hồng (m≈0.4–0.6) không bị khoét
    pure = bytearray(1 if v >= 0.95 else 0 for v in mm)
    seen = bytearray(N); seeds = []
    for i in range(N):
        if not pure[i] or seen[i]: continue
        comp = [i]; seen[i] = 1; k = 0; edge = False
        while k < len(comp):
            j = comp[k]; k += 1; x, y = j % w, j // w
            if x == 0 or y == 0 or x == w - 1 or y == h - 1: edge = True
            for n in ((j - 1) if x else -1, (j + 1) if x < w - 1 else -1, j - w, j + w):
                if 0 <= n < N and pure[n] and not seen[n]: seen[n] = 1; comp.append(n)
        if edge or len(comp) >= N * 0.01: seeds.extend(comp)
    out = bytearray(N); st = seeds
    for i in st: out[i] = 1
    while st:
        nx = []
        for j in st:
            x = j % w
            for n in ((j - 1) if x else -1, (j + 1) if x < w - 1 else -1, j - w, j + w):
                if 0 <= n < N and soft[n] and not out[n]: out[n] = 1; nx.append(n)
        st = nx
    for _ in range(3):   # nới 3px: viền chống răng cưa trộn hồng (|r−b| lớn) vẫn được tách
        add = [j for j in range(N) if not out[j] and mm[j] > 0.08 and ((j % w and out[j - 1]) or (j % w < w - 1 and out[j + 1]) or (j >= w and out[j - w]) or (j + w < N and out[j + w]))]
        for j in add: out[j] = 1
    return out
def key(im):
    # Tách nền bằng "trộn ngược" theo màu nền đo được M: P = a·C + (1−a)·M.
    # Lượng nền m = min((r−g)/(Mr−Mg), (b−g)/(Mb−Mg)) ⇒ a = 1 − m, C = (P − m·M)/a.
    # Quầng sáng/viền mờ trên nền hồng về đúng màu gốc + trong suốt một phần (không ám hồng, không khung tối).
    im = im.convert('RGBA'); M = bgcolor(im); px = im.load(); w, h = im.size
    dr, db = max(1, M[0] - M[1]), max(1, M[2] - M[1])
    bgm = bg_region(im, M, dr, db)   # 04/12: chỉ vùng hồng NỐI với nền thật — vệt tím trong vật thể (bệ, nút tím) không bị khoét
    for y in range(h):
        for x in range(w):
            if not bgm[y * w + x]: continue
            r, g, b, a0 = px[x, y]
            m = min((r - g) / dr, (b - g) / db)
            if m <= 0.08: continue
            if m >= 0.88: px[x, y] = (0, 0, 0, 0); continue
            a = 1.0 - m
            px[x, y] = tuple(max(0, min(255, round((v - m * M[i]) / a))) for i, v in enumerate((r, g, b))) + (round(a * 255),)
    # Cắt sát VẬT THỂ chính: bỏ hàng/cột chỉ có vài điểm đục (dấu ✦ của Gemini ở góc, hạt bụi nền).
    a = im.getchannel('A').point(lambda v: 255 if v > 128 else 0)
    w, h = im.size
    cols = [sum(1 for y in range(0, h, 2) if a.getpixel((x, y))) for x in range(w)]
    rows = [sum(1 for x in range(0, w, 2) if a.getpixel((x, y))) for y in range(h)]
    xs = [x for x in range(w) if cols[x] > h * 0.08]; ys = [y for y in range(h) if rows[y] > w * 0.08]
    if not xs or not ys: return im
    im = im.crop((xs[0], ys[0], xs[-1] + 1, ys[-1] + 1))
    # xoá điểm đục lẻ còn sót sát mép (dấu ✦ nằm trong khung cắt)
    return im
def unwatermark(im, n=170):
    # Xoá dấu ✦ Gemini ở góc dưới phải: mỗi hàng quét từ mép phải vào, tô màu nền đo được cho tới khi gặp nét viền TỐI (lum<90) của vật thể ⇒ lông/viền không bị đụng.
    im = im.convert('RGBA'); M = bgcolor(im); px = im.load(); w, h = im.size
    for y in range(h - n, h):
        for x in range(w - 1, w - n - 1, -1):
            r, g, b, a = px[x, y]
            if (r * 299 + g * 587 + b * 114) / 1000 < 90: break
            px[x, y] = M + (255,)
    return im
def skin_main():
    OUTS = os.path.join(os.path.dirname(__file__), '../../client/res/skin_art')
    os.makedirs(OUTS, exist_ok=True)
    def load(n): return unwatermark(Image.open(os.path.join(SRC, n)))
    def save(im, path, box):   # vừa khung box, giữ tỉ lệ
        im = im.copy(); im.thumbnail(box, Image.LANCZOS); im.save(path, optimize=True); print('OK', os.path.relpath(path), im.size)
    save(key(load('skin_haku_card.png')), os.path.join(OUTS, 'haku_card.png'), (288, 290))
    save(key(load('skin_haku_head.png')), os.path.join(OUTS, 'haku_head.png'), (128, 128))
    save(key(load('skin_haku_full.png')), os.path.join(OUTS, 'haku_full.png'), (620, 560))
    save(key(load('skin_haku_full.png')), os.path.join(OUT, 'skin_haku_full.png'), (300, 420))
    st = unwatermark(Image.open(os.path.join(SRC, 'set_xmas + set_bangvuong.png'))); w, h = st.size
    for nm, half in (('set_xmas', st.crop((0, 0, w // 2, h))), ('set_bangvuong', st.crop((w // 2, 0, w, h)))):
        save(key(half), os.path.join(OUT, nm + '.png'), (120, 120))
if SKIN: skin_main(); sys.exit(0)
# J406 Thiền Chakra: python3 -I work/tools/xmas/import_gemini.py --online [thư_mục, mặc định ~/Pictures/online_gemini]
# bg = cắt phủ kín 900x560 (không xoá nền); ảnh khác = xoá nền #FF00FF rồi thu VỪA khung (giữ tỉ lệ, canh giữa).
ONLINE_SIZE = {'bg': (900, 560), 'icon_lang': (100, 100), 'seal_on': (96, 96), 'seal_off': (96, 96),
  'scroll_back': (120, 170), 'scroll_front': (120, 170), 'banner_fire': (520, 90), 'banner_water': (520, 90)}
def online_main():
    src = args[0] if args else os.path.expanduser('~/Pictures/online_gemini')
    out = os.path.join(os.path.dirname(__file__), '../../client/res/online')
    for f in sorted(os.listdir(src)):
        name, ext = os.path.splitext(f)
        if name not in ONLINE_SIZE: print('BỎ QUA (tên lạ):', f); continue
        W, H = ONLINE_SIZE[name]
        im = unwatermark(Image.open(os.path.join(src, f)))
        if name == 'bg':
            im = im.convert('RGB'); s2 = max(W / im.width, H / im.height)
            im = im.resize((round(im.width * s2), round(im.height * s2)), Image.LANCZOS)
            l, t = (im.width - W) // 2, (im.height - H) // 2
            im = im.crop((l, t, l + W, t + H))
        else:
            im = key(im); im.thumbnail((W, H), Image.LANCZOS)
            c = Image.new('RGBA', (W, H), (0, 0, 0, 0)); c.paste(im, ((W - im.width) // 2, (H - im.height) // 2), im); im = c
        im.save(os.path.join(out, name + '.png'), optimize=True); print('OK', name, im.size)
if '--online' in sys.argv: online_main(); sys.exit(0)
# J462 Đấu Hạng: python3 -I work/tools/xmas/import_gemini.py --ranked [thư_mục, mặc định ~/Pictures/ranked_gemini]
# Tên file = tên trong client/res/ranked (không đuôi). bg_ranked/mode_card = cắt phủ kín, lưu JPG; còn lại xoá nền
# #FF00FF rồi thu vừa khung (giữ tỉ lệ, canh giữa, đáy cho bệ/rương). Thiếu file nào ⇒ giữ ảnh tạm cũ. Prompt: docs/design/ranked/GEMINI_RANKED.md
RANKED_SIZE = {'bg_ranked': (1136, 640), 'mode_card': (330, 445), 'pedestal': (520, 120), 'btn_fight': (336, 120),
  'chest': (80, 68), 'chest_lock': (80, 68), 'chest_open': (82, 92),
  'frame_main': (240, 300), 'title_plaque': (560, 110), 'tab_on': (70, 190), 'tab_off': (70, 190), 'lantern': (70, 120),
  'btn_red': (170, 54), 'btn_gold': (170, 54),
  'draft_bg': (1090, 610), 'match_card': (320, 380), 'slot_enemy': (120, 120), 'slot_ally': (120, 120), 'slot_empty': (120, 120),
  'ban_seal': (128, 128), 'win_banner': (560, 204), 'lose_banner': (560, 204), 'popup_bg': (1090, 610), 'log_empty': (220, 220), 'focus_ring': (150, 150), 'vs_emblem': (220, 220), 'match_radar': (360, 360),
  'crest_0': (256, 256), 'crest_1': (256, 256), 'crest_2': (256, 256), 'crest_3': (256, 256), 'crest_4': (256, 256), 'crest_5': (256, 256)}
def precrop(im, pad=6):
    # Cắt thô theo vùng KHÁC màu nền trước khi key(): vật mảnh giữa ảnh rộng (đèn lồng 1408x768) bị bộ lọc
    # "hàng/cột ít điểm đục" của key() cắt thành dải ngang (02/12).
    im = im.convert('RGB'); M = bgcolor(im)
    m = im.point(lambda v: v).convert('RGB')
    from PIL import ImageChops
    diff = ImageChops.difference(im, Image.new('RGB', im.size, M)).convert('L').point(lambda v: 255 if v > 70 else 0)
    bb = diff.getbbox()
    if not bb: return im
    return im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad)))
RANKED_STRETCH = ('frame_main', 'title_plaque', 'tab_on', 'tab_off', 'btn_red', 'btn_gold', 'btn_fight', 'slot_enemy', 'slot_ally', 'slot_empty', 'match_card')
ONLY = next((a.split('=', 1)[1].split(',') for a in sys.argv if a.startswith('--only=')), None)
def ranked_main():
    src = args[0] if args else os.path.expanduser('~/Pictures/ranked_gemini')
    out = os.path.join(os.path.dirname(__file__), '../../client/res/ranked')
    for f in sorted(os.listdir(src)):
        name, ext = os.path.splitext(f)
        if name not in RANKED_SIZE: print('BỎ QUA (tên lạ):', f); continue
        if ONLY and name not in ONLY: continue   # --only a,b: chỉ nhập ảnh mới, không ghi lại ảnh cũ (byte đổi)
        W, H = RANKED_SIZE[name]
        im = unwatermark(Image.open(os.path.join(src, f)))
        if name in ('bg_ranked', 'mode_card', 'draft_bg', 'popup_bg'):
            im = im.convert('RGB'); n = 300; iw, ih = im.size
            fm = Image.new('L', (n, n), 0); ImageDraw.Draw(fm).ellipse([40, 40, n + 120, n + 120], fill=255); fm = fm.filter(ImageFilter.GaussianBlur(25))
            im.paste(im.crop((iw - 2 * n, ih - n, iw - n, ih)).filter(ImageFilter.GaussianBlur(8)), (iw - n, ih - n), fm)   # vá dấu ✦ Gemini (nền kín): mảng bên trái làm mờ, mép mềm
            s2 = max(W / im.width, H / im.height)
            im = im.resize((round(im.width * s2), round(im.height * s2)), Image.LANCZOS)
            l, t = (im.width - W) // 2, (im.height - H) // 2
            im.crop((l, t, l + W, t + H)).save(os.path.join(out, name + '.jpg'), quality=88); print('OK', name, (W, H)); continue
        im = key(precrop(im))
        if name in RANKED_STRETCH:   # khung/nút 9 mảnh: kéo KHÍT cỡ, không chừa viền trong suốt
            im.resize((W, H), Image.LANCZOS).save(os.path.join(out, name + '.png'), optimize=True); print('OK', name, (W, H)); continue
        im.thumbnail((W, H), Image.LANCZOS)
        c = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        y = H - im.height if name.startswith(('chest', 'pedestal')) else (H - im.height) // 2
        c.paste(im, ((W - im.width) // 2, y), im); c.save(os.path.join(out, name + '.png'), optimize=True); print('OK', name, c.size)
if '--ranked' in sys.argv: ranked_main(); sys.exit(0)
for f in sorted(os.listdir(SRC)):
    name, ext = os.path.splitext(f)
    if name not in SIZE: print('BỎ QUA (tên lạ):', f); continue
    im = Image.open(os.path.join(SRC, f))
    if name == 'showcase': im = im.crop((0, int(im.height * 0.56), im.width, im.height))
    if name == 'rays': print('BỎ QUA rays (tự vẽ: gen_rays)'); continue
    W, H = SIZE[name]
    if name == 'hub_bg':
        im = im.convert('RGB'); s = max(W / im.width, H / im.height)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        l, t = (im.width - W) // 2, (im.height - H) // 2
        im.crop((l, t, l + W, t + H)).save(os.path.join(OUT, 'hub_bg.jpg'), quality=86); print('OK hub_bg.jpg'); continue
    if W == 0:
        im = key(im); W = max(40, round(im.width * H / im.height))
        im.resize((W, H), Image.LANCZOS).save(os.path.join(OUT, name + '.png'), optimize=True); print('OK', name + '.png', (W, H)); continue
    im = key(im).resize((W, H), Image.LANCZOS)
    if name == 'tab_on':   # quầng sáng Gemini trộn nền hồng ⇒ bỏ phần mờ ngoài viền
        im.putalpha(im.getchannel('A').point(lambda v: 0 if v < 170 else v))
    im.save(os.path.join(OUT, name + '.png'), optimize=True); print('OK', name + '.png', (W, H))

# Tia sáng vàng tự vẽ (Gemini tô hồng khi trộn với nền hồng tím).
def gen_rays():
    from PIL import ImageDraw, ImageFilter, ImageChops
    import math
    S = 512; c = S / 2
    mask = Image.new('L', (S, S), 0); d = ImageDraw.Draw(mask)
    for k in range(12):
        a = k * math.pi / 6; da = math.pi / 28
        d.polygon([(c, c), (c + c * math.cos(a - da), c + c * math.sin(a - da)), (c + c * math.cos(a + da), c + c * math.sin(a + da))], fill=235)
    mask = mask.filter(ImageFilter.GaussianBlur(7))
    fade = Image.radial_gradient('L').resize((S, S)).point(lambda v: max(0, min(255, int((255 - v) * 1.25))))
    alpha = ImageChops.multiply(mask, fade)
    im = Image.new('RGBA', (S, S), (255, 196, 60, 0)); im.putalpha(alpha)   # màu vàng ĐỀU, chỉ alpha thay đổi
    im.resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, 'rays.png'), optimize=True); print('OK rays.png (tự vẽ)')
gen_rays()
