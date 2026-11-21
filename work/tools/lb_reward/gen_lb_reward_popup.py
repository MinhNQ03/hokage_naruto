#!/usr/bin/env python3
# J360 — cắt ảnh popup "Quà xếp hạng" từ 2 ảnh nền hồng (#FF00FA) của người dùng (CHỈ ĐỌC):
#   SHEET (1024x572): huy hiệu, thanh, nút X, vương miện, hộp quà ...   FRAME (1024x1024): khung tuyết.
# Cách làm: chroma key (k = min(R,B) - G) -> alpha mềm; khử viền hồng ở dải biên; chọn từng món bằng
# BFS thành phần liên thông trên mặt nạ không-hồng (đã giãn 5 px để dính tuyết/ chi tiết rời) quanh điểm
# SEED (toạ độ trong ảnh gốc); crop bbox, thu nhỏ, lưu PNG8 có alpha.
# Chạy: python3 work/tools/lb_reward/gen_lb_reward_popup.py   (ra work/client/res/leaderboard/rw_*.png)
import os, sys
from collections import deque
from PIL import Image, ImageFilter

SRC = os.environ.get("LB_SRC", "/home/minhnq03/Pictures/hinh_anh_bxh")
SHEET = os.path.join(SRC, "206110b8-5154-4819-a345-b7caf7d76982.webp")
FRAME = os.path.join(SRC, "e2a30c86-59a5-419d-801e-92a3367705b5.webp")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../client/res/leaderboard")

# name: (seed_x, seed_y, width_out)  — seed = điểm chắc chắn nằm trên món (ảnh SHEET)
ITEMS = {
    "rw_medal_gold":   (110, 75, 120),
    "rw_medal_silver": (330, 75, 120),
    "rw_medal_bronze": (530, 75, 120),
    "rw_medal_blue":   (730, 75, 120),
    "rw_medal_purple": (925, 75, 120),
    "rw_bar_red":      (120, 195, 300),
    "rw_bar_blue":     (370, 195, 300),
    "rw_bar_gold":     (120, 380, 300),
    "rw_close":        (565, 215, 80),
    "rw_gift_red":     (70, 505, 100),
    "rw_gift_blue":    (190, 490, 100),
    "rw_gift_green":   (325, 500, 100),
}
FRAME_W = 560   # khung lớn lưu 560 px (client kéo giãn ~700x620)

def key_alpha(im):
    """Trả (rgba đã khử viền hồng, mặt nạ nhị phân không-hồng)."""
    im = im.convert("RGB"); w, h = im.size
    px = im.load()
    out = Image.new("RGBA", (w, h)); op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            k = min(r, b) - g
            if k < 110 or min(r, b) < 175: a = 255   # gem tím R~160 không bị coi là nền
            elif k >= 210: a = 0
            else: a = int(255 * (210 - k) / 100.0)
            op[x, y] = (r, g, b, a)
    # dải biên = pixel có alpha>0 mà trong bán kính 3 px có pixel trong suốt
    alpha = out.split()[3]
    soft = alpha.point(lambda v: 255 if v >= 250 else 0).filter(ImageFilter.MinFilter(7))  # lõi đặc, co 3 px
    sp = soft.load(); ap = alpha.load()
    for y in range(h):
        for x in range(w):
            if ap[x, y] > 0 and sp[x, y] == 0:
                r, g, b, a = op[x, y]
                spill = min(r, b) - g
                if spill > 0:
                    r -= spill; b -= spill     # kéo R,B về G: bỏ sắc hồng
                op[x, y] = (max(r, 0), g, max(b, 0), a)
    return out

def component(alpha, seed, grow=5):
    w, h = alpha.size
    m = alpha.point(lambda v: 255 if v > 24 else 0).filter(ImageFilter.MaxFilter(grow))
    mp = m.load()
    sx, sy = seed
    if mp[sx, sy] == 0: raise SystemExit("seed %s nằm trên nền" % (seed,))
    seen = bytearray(w * h); seen[sy * w + sx] = 1
    dq = deque([(sx, sy)]); pts = []
    while dq:
        x, y = dq.popleft(); pts.append((x, y))
        for nx, ny in ((x+1, y), (x-1, y), (x, y+1), (x, y-1)):
            if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and mp[nx, ny]:
                seen[ny * w + nx] = 1; dq.append((nx, ny))
    return seen, pts

def save(img, name):
    p = img.convert("RGBA").quantize(colors=200, method=Image.FASTOCTREE, dither=Image.NONE)
    path = os.path.join(OUT, name + ".png"); p.save(path, optimize=True)
    print(name, img.size, os.path.getsize(path))

def main():
    os.makedirs(OUT, exist_ok=True)
    sheet = key_alpha(Image.open(SHEET)); w, h = sheet.size
    for name, (sx, sy, tw) in ITEMS.items():
        seen, pts = component(sheet.split()[3], (sx, sy))
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        box = (min(xs), min(ys), max(xs) + 1, max(ys) + 1)
        piece = sheet.crop(box); pp = piece.load()
        for y in range(piece.size[1]):          # xoá món khác lọt trong bbox
            for x in range(piece.size[0]):
                if not seen[(y + box[1]) * w + x + box[0]]:
                    pp[x, y] = (0, 0, 0, 0)
        th = round(piece.size[1] * tw / piece.size[0])
        save(piece.resize((tw, th), Image.LANCZOS), name)
    fr = key_alpha(Image.open(FRAME))
    seen, pts = component(fr.split()[3], (512, 140), grow=9)   # dải trên của khung (có chuông)
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    box = (min(xs), min(ys), max(xs) + 1, max(ys) + 1)
    fr = fr.crop(box)
    save(fr.resize((FRAME_W, round(fr.size[1] * FRAME_W / fr.size[0])), Image.LANCZOS), "rw_frame")
    print("frame bbox", box)

if __name__ == "__main__":
    main()
