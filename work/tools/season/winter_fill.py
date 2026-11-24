#!/usr/bin/env python3
"""J399: lấp chỗ còn thiếu của làng tuyết (bộ J339–J343 res/season/xmas) — cùng "tay vẽ" frost_atlas để đồng bộ:
  - cỏ phía trước mainbg_grass_1/2 + tượng Boruto mainbg_boren: phủ băng thủ tục trong alpha gốc (Gemini lệch hình, J340 bỏ).
  - atlas Lôi Đài LSV (mainscene_cs_shadow): frost_atlas --all.
  - bầu trời scene_sky: ĐÊM CỰC QUANG riêng của mình (xanh lam đêm + dải cực quang lục-lam-tím + sao), không dùng trời
    hoàng hôn hồng của bản tham khảo com.fpx.ninja.gp 1.0.3.78.
Ghi thêm khoá vào manifest.json / atlas_list.json (giữ nguyên khoá cũ). Client: SeasonFx.snowTargets (J399).
Chạy: work/venv/bin/python work/tools/season/winter_fill.py [--preview file.png]
"""
import json, math, os, subprocess, sys, zlib
import numpy as np
from PIL import Image, ImageFilter

H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H); sys.path.insert(0, os.path.join(H, '..', 'winter'))
from frost_atlas import frost          # noqa: E402
from plistcut import cut               # noqa: E402

RES = os.path.join(H, '..', '..', 'client', 'res')
OUT = os.path.join(RES, 'season', 'xmas')
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None


def frost_img(im, key, strength):
    arr = np.array(im.convert('RGBA'))
    rng = np.random.default_rng(zlib.crc32(key.encode()) ^ 399)
    out, n = frost(np.ascontiguousarray(arr), rng, strength)
    print('%-16s snow_px=%d' % (key, n))
    return Image.fromarray(out)


def smooth(n, rng, step):
    k = int(n // step) + 3; pts = rng.random(k); xs = np.arange(n) / step
    i = xs.astype(int); f = xs - i; f = f * f * (3 - 2 * f)
    return pts[i] * (1 - f) + pts[i + 1] * f


def aurora_sky(im):
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255.0
    h, w = a.shape[:2]; rng = np.random.default_rng(1224)
    y = (np.arange(h) / (h - 1))[:, None]
    lum = a.mean(axis=2, keepdims=True)
    sat = (a.max(axis=2) - a.min(axis=2))[..., None]
    # 1) chỉnh màu đêm: tối dần lên đỉnh, ám lam; mây giữ sáng nhẹ (ánh trăng)
    night = 0.5 * lum * np.array([0.80, 0.88, 1.0]) + 0.5 * a * np.array([0.72, 0.84, 1.0]) + np.array([0.03, 0.04, 0.07])
    top = np.clip(1.0 - y / 0.45, 0, 1) ** 1.6
    night = night * (1 - 0.5 * top[..., None]) + np.array([0.16, 0.22, 0.48]) * (0.5 * top[..., None])
    cloud = np.clip((lum - 0.72) / 0.2, 0, 1) * np.clip((0.18 - sat) / 0.12, 0, 1)
    night = night * (1 - cloud * 0.35) + (a * np.array([0.78, 0.84, 1.0])) * (cloud * 0.35)
    # 2) cực quang: 3 dải màn rủ, mép dưới sắc, mờ dần lên trên, sợi dọc theo nhiễu
    glow = np.zeros((h, w, 3), np.float32)
    xs = np.arange(w)
    bands = [(0.20, 0.05, 'g'), (0.26, 0.04, 'c'), (0.13, 0.04, 'v')]
    for k, (cy, amp, tone) in enumerate(bands):
        base = cy + amp * (np.sin(xs / w * 2 * math.pi * (1.3 + 0.4 * k) + k * 1.7) * 0.6
                           + (smooth(w, rng, 90) - 0.5) * 0.8)
        fib = 0.62 + 0.38 * smooth(w, rng, 13) * (0.7 + 0.3 * smooth(w, rng, 41))
        span = np.clip(0.25 + 0.75 * smooth(w, rng, 260), 0, 1) ** 1.5           # có đoạn đứt
        d = base[None, :] - y                                                     # >0: phía trên mép dưới
        prof = np.where(d >= 0, np.exp(-d / 0.2), np.exp(-(d / 0.018) ** 2))    # mờ lên trên, mép dưới sắc
        inten = (prof * fib[None, :] * span[None, :])[..., None]
        t = (xs / w)[None, :, None]
        if tone == 'g': col = np.array([0.30, 1.0, 0.62]) * (1 - t) + np.array([0.25, 0.95, 0.85]) * t
        elif tone == 'c': col = np.array([0.30, 0.85, 1.0]) * (1 - t) + np.array([0.45, 1.0, 0.75]) * t
        else: col = np.array([0.72, 0.45, 1.0]) * (1 - t) + np.array([0.95, 0.45, 0.85]) * t
        glow += inten * col * (0.6 if tone != 'v' else 0.4)
    skyness = np.clip(1.0 - y / 0.4, 0, 1)[..., None] * (1 - cloud * 0.7)
    out = 1 - (1 - night) * (1 - np.clip(glow * skyness, 0, 1))                  # screen
    # 3) sao: chỉ vùng trời tối, không trên mây
    stars = np.zeros((h, w), np.float32)
    n = int(w * h * 0.0016)
    sy = (rng.random(n) ** 1.6 * h * 0.5).astype(int); sx = rng.integers(0, w, n)
    br = rng.random(n) ** 3
    stars[sy, sx] = 0.35 + 0.65 * br
    big = br > 0.92
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        stars[np.clip(sy[big] + dy, 0, h - 1), np.clip(sx[big] + dx, 0, w - 1)] += 0.35
    stars = np.asarray(Image.fromarray((np.clip(stars, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.4)), np.float32) / 255
    dark = np.clip((0.42 - out.mean(axis=2)) / 0.25, 0, 1) * (1 - cloud[..., 0])
    out = out + (stars * dark)[..., None] * np.array([0.9, 0.95, 1.0])
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8))


def main():
    man = json.load(open(os.path.join(OUT, 'manifest.json')))
    atl = json.load(open(os.path.join(OUT, 'atlas_list.json')))
    P, G = os.path.join(RES, 'main_bg.plist'), os.path.join(RES, 'main_bg.png')
    made = {}
    made['mainbg_grass_1'] = frost_img(cut(P, G, 'mainbg_grass_1.png'), 'grass_1', 0.75)
    made['mainbg_grass_2'] = frost_img(cut(P, G, 'mainbg_grass_2.png'), 'grass_2', 0.75)
    made['mainbg_boren'] = frost_img(cut(os.path.join(RES, 'main_scene.plist'), os.path.join(RES, 'main_scene.png'), 'mainbg_boren.png'), 'boren', 0.9)
    for k, im in made.items():
        im.save(os.path.join(OUT, k + '.png'), optimize=True); man[k] = k + '.png'
    sky = aurora_sky(cut(P, G, 'scene_sky.jpg'))
    sky.save(os.path.join(OUT, 'scene_sky.jpg'), quality=90); man['scene_sky'] = 'scene_sky.jpg'
    CH = os.path.join(RES, 'character')
    subprocess.check_call([sys.executable, os.path.join(H, 'frost_atlas.py'), '--atlas', os.path.join(CH, 'texture_mainscene_cs_shadow.json'),
                           '--png', os.path.join(CH, 'texture_mainscene_cs_shadow.png'), '--out', OUT, '--all', '--strength', '0.8'], stdout=subprocess.DEVNULL)
    if 'mainscene_cs_shadow' not in atl: atl.append('mainscene_cs_shadow')
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, sort_keys=True, ensure_ascii=False)
    json.dump(atl, open(os.path.join(OUT, 'atlas_list.json'), 'w'))
    print('manifest', len(man), 'atlas', len(atl))
    if PREVIEW:
        ims = [cut(P, G, 'scene_sky.jpg').convert('RGBA'), sky.convert('RGBA')] + [m for m in made.values()]
        Wd = 2000; Ht = sum(i.height + 8 for i in ims)
        pv = Image.new('RGBA', (Wd, Ht), (62, 82, 112, 255)); yy = 0
        for i in ims: pv.alpha_composite(i, (0, yy)); yy += i.height + 8
        pv.convert('RGB').save(PREVIEW)


if __name__ == '__main__':
    main()
