#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Cắt các mảnh giao diện BXH cho LeaderboardView (MainScene.js) từ bộ ảnh tham chiếu.

Nguồn: work/tools/reports/T165/ref/
  mock_b.png     (1632x964) ảnh đích -> panel, title, tab, dòng, footer, nút đóng, icon kiếm
  mock_a.png     (1632x964) cùng bố cục, ô giá trị của tab nạp -> icon kim cương
  sheet_parts.png(1536x1024) hàng thứ 3 = 3 huy hiệu 1ST/2ND/3RD -> medal_1..3

Mọi toạ độ dưới đây là toạ độ PIXEL trên ảnh gốc. Ảnh ra được thu nhỏ đúng cỡ hiển thị
trên màn 1136x640 (K = 640/964 = 0.6639) nên không có ảnh 1600 px nào bị nạp vào game.

Chạy: python3 work/tools/leaderboard_slice.py
"""
import os
import re
from collections import deque
from PIL import Image

REF = os.path.join("work", "tools", "reports", "T165", "ref")
OUT = os.path.join("work", "client", "res", "leaderboard")

# mock cao 964 -> màn 640: hệ số thu nhỏ duy nhất cho mọi mảnh.
K = 640.0 / 964.0

# Nền tối xanh-đậm lấp lòng panel sau khi bỏ các dòng (màu giữa các dòng của mock).
TEAL = (8, 22, 30)


# ---------------------------------------------------------------- tiện ích ảnh
def load(name):
    return Image.open(os.path.join(REF, name)).convert("RGB")


def dark(c):
    """Nền đen tuyền của bộ ảnh (đã tách khỏi phần trong suốt)."""
    return max(c) <= 26


def dark_red(c):
    """Nền đỏ-nâu của dải tiêu đề/tab."""
    r, g, b = c
    return r > b + 22 and r < 205 and g < 135


def dekey(im, pred=dark, keep_main=True):
    """Tô trong suốt vùng nền (lan từ viền vào), chỉ giữ mảng chính.

    keep_main: bỏ luôn các đảo trang trí rời rạc (hoa văn vàng quanh tab) để sprite
    không mang theo rác của nền.
    """
    w, h = im.size
    px = im.load()
    mask = bytearray(w * h)
    dq = deque()

    def push(x, y):
        if 0 <= x < w and 0 <= y < h and not mask[y * w + x] and pred(px[x, y]):
            mask[y * w + x] = 1
            dq.append((x, y))

    for x in range(w):
        push(x, 0)
        push(x, h - 1)
    for y in range(h):
        push(0, y)
        push(w - 1, y)
    while dq:
        x, y = dq.popleft()
        push(x + 1, y)
        push(x - 1, y)
        push(x, y + 1)
        push(x, y - 1)

    if keep_main:
        # Đánh số các mảng đục còn lại, giữ mảng lớn nhất (mảng chứa tâm ảnh).
        seen = bytearray(w * h)
        comps = []
        for y in range(h):
            for x in range(w):
                i = y * w + x
                if mask[i] or seen[i]:
                    continue
                cid = len(comps)
                area = 0
                hit = False
                dq.append((x, y))
                seen[i] = 1
                while dq:
                    cx, cy = dq.popleft()
                    area += 1
                    if abs(cx - w // 2) < w // 4 and abs(cy - h // 2) < h // 4:
                        hit = True
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            j = ny * w + nx
                            if not mask[j] and not seen[j]:
                                seen[j] = 1
                                dq.append((nx, ny))
                comps.append((area, hit, cid))
        keep = max(comps)[2] if comps else -1

    out = im.convert("RGBA")
    op = out.load()
    for y in range(h):
        for x in range(w):
            if mask[y * w + x]:
                op[x, y] = (0, 0, 0, 0)
    return out, mask


def median_fill(im, box):
    """Tô phẳng một ô bằng màu trung vị của chính ô đó (xoá chữ/avatar, giữ viền)."""
    crop = im.crop(box)
    hist = crop.convert("RGB").getcolors(maxcolors=1 << 20) or []
    px = sorted(((n, c) for n, c in hist), reverse=True)
    # trung vị theo số pixel: lấy màu mà nửa số pixel có độ sáng nhỏ hơn
    tot = sum(n for n, _ in px)
    acc = 0
    color = px[0][1]
    for n, c in sorted(px, key=lambda t: sum(t[1])):
        acc += n
        if acc * 2 >= tot:
            color = c
            break
    im.paste(Image.new("RGB", (box[2] - box[0], box[3] - box[1]), color), box)


def flat_dark(im, box):
    """Tô phẳng ô bằng màu trung vị của các pixel TỐI (bỏ chữ/số sáng) — dùng cho ô
    nền đặc như lòng ô giá trị, nên mảng phẳng không lộ."""
    crop = im.crop(box).convert("RGB")
    px = [c for n, c in (crop.getcolors(maxcolors=1 << 20) or []) if sum(c) < 220]
    color = (20, 26, 40)
    if px:
        color = min(px, key=lambda c: abs(sum(c) - 78))
    im.paste(Image.new("RGB", (box[2] - box[0], box[3] - box[1]), color), box)


# Cột SẠCH trong dòng (giữa lá và ô giá trị) — lấy màu nền phẳng theo từng hàng y.
REFCOL = (494, 514)


def clean_cell(im, box, ref=REFCOL, thr=42, skip=0.97):
    """Xoá nội dung in sẵn trong 1 ô: với mỗi hàng y, màu nền = trung vị của dải sạch
    `ref`, pixel lệch > thr bị thay bằng nội suy 2 pixel nền gần nhất hai bên.
    Nhờ vậy giữ nguyên chuyển màu trên-xuống và không để lại vệt phẳng."""
    x0, y0, x1, y1 = box
    px = im.load()
    for y in range(y0, y1):
        cs = sorted(px[x, y] for x in range(ref[0], ref[1]))
        med = cs[len(cs) // 2]
        off = lambda x: max(abs(px[x, y][k] - med[k]) for k in range(3)) > thr
        bad = [x for x in range(x0, x1) if off(x)]
        if not bad or len(bad) > skip * (x1 - x0):
            continue
        for x in bad:
            l = x
            while l >= x0 and off(l):
                l -= 1
            r = x
            while r < x1 and off(r):
                r += 1
            if l >= x0:
                px[x, y] = px[l, y]   # chép màu nền gần nhất -> không để vệt loang
            elif r < x1:
                px[x, y] = px[r, y]
            else:
                px[x, y] = med


def save(im, name):
    w = max(1, int(round(im.width * K)))
    h = max(1, int(round(im.height * K)))
    im = im.resize((w, h), Image.LANCZOS)
    p = os.path.join(OUT, name)
    im.save(p, optimize=True)
    if os.path.getsize(p) > 60 * 1024:  # ngân sách 1.2 MB cho cả thư mục
        im.quantize(colors=256, method=Image.FASTOCTREE).save(p, optimize=True)
    print("%-16s %4dx%-4d %6.1f KB" % (name, w, h, os.path.getsize(p) / 1024.0))


# ---------------------------------------------------------------- các mảnh
def main():
    if not os.path.isdir(OUT):
        os.makedirs(OUT)
    mb, ma, sp = load("mock_b.png"), load("mock_a.png"), load("sheet_parts.png")

    # --- bảng chính: vàng + hoa anh đào + tua đỏ hai bên, lòng rỗng (bỏ 4 dòng in sẵn)
    panel = mb.crop((0, 320, 1345, 900)).copy()
    # T165e: dòng in sẵn của mock kéo tới x≈1400 ⇒ tô lòng tới HẾT ảnh panel (1345) và phần lòng của frame_right.
    panel.paste(Image.new("RGB", (1345 - 101, 888 - 386), TEAL), (101, 386 - 320))
    save(dekey(panel)[0], "panel.png")

    # --- cột phải: các khung trống (giữ nguyên như mock_b)
    # T165e: x ≥ 1445 là cột MẢNH RỜI của ảnh mẫu (nút, khung trống) — không lấy.
    fr = mb.crop((1345, 320, 1445, 900)).copy()
    fr.paste(Image.new("RGB", (1403 - 1345, 888 - 386), TEAL), (0, 386 - 320))
    save(dekey(fr)[0], "frame_right.png")

    # --- tiêu đề: Naruto + Sasuke + chữ "BẢNG XẾP HẠNG"
    # T165e: người dùng chọn tiêu đề "lục đạo" = phần trên mock_c.png (Naruto lửa + Sasuke sét), nền đen
    # không trong suốt ⇒ mờ dần 2 mép trái/phải 90 px + mép dưới 30 px để hoà vào lớp phủ đen.
    # T165f: người dùng gửi dải tiêu đề RIÊNG (Naruto Lục Đạo + Sasuke, nền trong suốt) = ref/title_lucdao.png.
    t = Image.open(os.path.join(REF, "title_lucdao.png")).convert("RGBA")
    t = t.resize((int(round(600 / K)), int(round(200 / K))), Image.LANCZOS)
    save(t, "title.png")

    # --- 2 tab (chữ đã in sẵn): nạp = xanh, lực chiến = đỏ
    save(dekey(mb.crop((180, 222, 757, 318)), dark_red)[0], "tab_nap.png")
    save(dekey(mb.crop((820, 222, 1400, 318)), dark_red)[0], "tab_lc.png")

    # --- 4 dòng: vàng (hạng 1), xanh (2 và >=4), đỏ (3); xoá chữ/avatar/LV/số
    bands = (("row_gold.png", 386), ("row_blue.png", 518), ("row_red.png", 650))
    for name, y0 in bands:
        # dòng thật: y 386..492, nhịp 132; nội dung nằm trong y 401..481
        # T165g: cắt ĐỦ tới đuôi thanh (x≈1415 mock_b) — cắt tới 1301 để lộ lòng khung đen sau đuôi dòng.
        row = mb.crop((101, y0, 1420, y0 + 106)).copy()
        if name == "row_gold.png":
            vbox = row.crop((891, 10, 1200, 100)).copy()
            clean_cell(vbox, (14, 6, 283, 84), (20, 270))
            save(vbox, "value_box.png")
        # toạ độ tính theo ảnh dòng (đã trừ 101 và y0) — x: huy hiệu 49..191,
        # avatar 229..356, ô LV 372..495, tên 523..799; ô giá trị 891..1199
        clean_cell(row, (45, 15, 870, 95))
        # ô giá trị IN SẴN của thanh (mock_b x 1005..1395, lòng 1012..1385): xoá kiếm + số, giữ khung.
        clean_cell(row, (906, 12, 1290, 82), (984, 1025))
        # còn vệt mờ của số in sẵn ⇒ lòng ô (911..1284) tô theo TỪNG hàng bằng màu trung vị cột sạch 984..1025
        px = row.load()
        for yy in range(16, 76):
            cs = sorted(px[x, yy] for x in range(984, 1025)); med = cs[len(cs) // 2]
            for xx in range(912, 1282): px[xx, yy] = med  # T165h: từ mép trong ô (hết vệt kiếm cũ)
        save(dekey(row)[0], name)

    # --- dải đáy: nền đỏ, bỏ chữ "SV2 - Đội hình ... Bạn: #... "
    # T165g: dải đáy rộng bằng khung (x 100..1410) — bản cũ 140..1170 để lộ góc phải.
    foot = mb.crop((100, 878, 1410, 952)).copy()
    median_fill(foot, (160, 18, 1150, 60))
    save(dekey(foot)[0], "footer.png")

    # --- nút đóng X đỏ
    save(dekey(mb.crop((1465, 50, 1600, 190)))[0], "close.png")

    # --- icon trong ô giá trị: kiếm chéo (mock_b) và kim cương (mock_a, tab nạp)
    # (T165h: icon_sword cắt từ mock_b dính góc khung ô — thay bằng bản rời ở trên)
    # T165h: kim cương RỜI (không ô vuông) từ bộ ảnh người dùng (reports/T165/assets/icons) — icon KC của game
    # có ô vuông tối riêng ⇒ lồng trong ô in sẵn thành lệch khung. Cắt sát + phóng 1.25 (30x26), lưu không qua K.
    d = Image.open(os.path.join(REF, "..", "assets", "icons", "icon_diamond_blue.png")).convert("RGBA").crop((5, 6, 29, 27))
    d = d.resize((30, 26), Image.LANCZOS)
    d.save(os.path.join(OUT, "icon_diamond.png"), optimize=True)
    print("icon_diamond.png   30x26 (bộ ảnh người dùng)")
    # T165h: kiếm chéo RỜI từ bộ ảnh người dùng — ảnh gốc còn nền ô tối + 2 sọc xám ⇒ bỏ 4 dòng trên / 7 dòng
    # dưới, điểm tối ít màu (max<95, độ lệch kênh<60) thành trong suốt, cắt sát, thu 0.85 (≈50x26) vẽ 1:1.
    a = Image.open(os.path.join(REF, "..", "assets", "icons", "icon_crossed_swords.png")).convert("RGBA")
    W, H = a.size; pa = a.load()
    for yy in range(H):
        for xx in range(W):
            r_, g_, b_, _ = pa[xx, yy]; mx, mn = max(r_, g_, b_), min(r_, g_, b_)
            if yy < 4 or yy >= H - 7 or (mx < 95 and mx - mn < 60): pa[xx, yy] = (r_, g_, b_, 0)
    a = a.crop(a.split()[3].getbbox())
    a = a.resize((int(round(a.width * 0.85)), int(round(a.height * 0.85))), Image.LANCZOS)
    a.save(os.path.join(OUT, "icon_sword.png"), optimize=True)
    print("icon_sword.png     %dx%d (bộ ảnh người dùng)" % a.size)

    # --- 3 huy hiệu: sheet_parts "hàng thứ 3" (1ST 2ND 3RD) trên nền đen
    # T165e (Claude xem ảnh): 3 huy hiệu rộng ~160 px, tâm x ≈ 217 / 390 / 550.
    for i, box in enumerate(((135, 355, 300, 502), (308, 355, 472, 502), (470, 355, 630, 502)), start=1):
        save(dekey(sp.crop(box))[0], "medal_%d.png" % i)

    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print("TONG %s: %.1f KB" % (OUT, total / 1024.0))


if __name__ == "__main__":
    main()
