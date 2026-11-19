# J341: (1) despill mạnh hơn cho pixel bán trong suốt (halo hồng) trên ảnh tuyết đã khớp;
# (2) dán ảnh tuyết vào ATLAS DragonBones (cùng cỡ atlas, cùng rect ⇒ dùng chung JSON) -> res/season/xmas/texture_mainscene_*.png (+ json copy).
import os, json, shutil, numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__))
OUT = H + '/../../client/res/season/xmas'; CH = H + '/../../client/res/character'
man = json.load(open(OUT + '/manifest.json'))

def despill():
    n = 0
    for f in sorted(set(man.values())):
        p = OUT + '/' + f; a = np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)
        al = a[..., 3]; r, g, b = a[..., 0], a[..., 1], a[..., 2]
        m = (al < 255) & (al > 0) & (r > g + 6) & (b > g + 6)   # ám hồng/tím (r,b cùng vượt g)
        if m.any():
            lim = g + 0.15 * (np.minimum(r, b) - g)
            a[..., 0] = np.where(m, np.minimum(r, lim), r); a[..., 2] = np.where(m, np.minimum(b, lim), b)
            Image.fromarray(a.astype(np.uint8)).save(p); n += int(m.sum())
    print('despill px', n)

STRONG = ['main_tree.png', 'men.png', 'dfgdgf_tails.png']   # J342: ám hồng/tím dưới gốc cây, chân cổng, bệ tượng ⇒ ép cả pixel đặc
def despill_strong():
    for f in STRONG:
        p = OUT + '/' + f; a = np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        m = (a[..., 3] > 0) & (r > g + 2) & (b > g + 2) & (b > 0.7 * r)
        lim = g + 0.1 * (np.minimum(r, b) - g)
        a[..., 0] = np.where(m, np.minimum(r, lim), r); a[..., 2] = np.where(m, np.minimum(b, lim), b)
        Image.fromarray(a.astype(np.uint8)).save(p); print('strong', f, int(m.sum()))
ATLAS = {}
for tag in man:
    if '/' in tag and not tag.startswith('mainSceneLostTower') or tag.startswith('mainSceneLostTower') or tag == 'luc_dao_shop_mat':
        ATLAS[tag] = man[tag]
def atlas():
    names = {'main': 'main', 'union': 'union', 'tower': 'tower', 'mine': 'mine', 'treasure': 'treasure', 'losttower': 'losttower', 'god': 'god', 'tree': 'tree', 'door': 'door', 'tails': 'tails'}
    done = {}
    for n in names:
        jp = f'{CH}/texture_mainscene_{n}.json'; d = json.load(open(jp))
        atl = np.asarray(Image.open(f'{CH}/texture_mainscene_{n}.png').convert('RGBA')).copy(); pasted = []
        for s in d['SubTexture']:
            key = s['name']
            fn = man.get(key) or (man.get('luc_dao_shop_mat') if key == 'main_scene_god/xcvb svgxvc' else None)
            if not fn: continue
            sp = np.asarray(Image.open(OUT + '/' + fn).convert('RGBA'))
            if sp.shape[1] != s['width'] or sp.shape[0] != s['height']: print('size lech', key); continue
            atl[s['y']:s['y'] + s['height'], s['x']:s['x'] + s['width']] = sp; pasted.append(key)
        if pasted:
            Image.fromarray(atl).save(f'{OUT}/texture_mainscene_{n}.png'); shutil.copy(jp, f'{OUT}/texture_mainscene_{n}.json'); done[n] = pasted
        print(n, pasted)
    # atlas_list.json = tên đầy đủ (mainscene_x, tails_9…); giữ mục không phải mainscene do frost_atlas.py thêm
    try: keep = [x for x in json.load(open(OUT + '/atlas_list.json')) if not x.startswith('mainscene_')]
    except Exception: keep = []
    json.dump(sorted(['mainscene_' + n for n in done] + keep), open(OUT + '/atlas_list.json', 'w'))
despill()
if os.environ.get('XMAS_ONLY3') == '1': despill_strong()
atlas()
