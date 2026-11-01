#!/usr/bin/env python3
"""Vẽ logo màn đăng nhập "HOKAGE / NARUTO" (500×200, nền trong suốt) theo bố cục logo gốc
res_vn/res/shinobi_saga_logo.png: chữ trên vàng viền đen, chữ dưới đỏ giãn cách viền trắng-đen,
dòng phụ "• HUYỀN THOẠI NHẪN GIẢ •" cắt nguyên từ logo gốc.
usage: make_logo.py <logo gốc.png> <ra.png>"""
import sys
from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf"

def text_layer(size, txt, font, fill, stroke, sw, spacing=0):
    im = Image.new("RGBA", size, (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    # đo từng ký tự để giãn cách
    widths = [d.textbbox((0, 0), c, font=font, stroke_width=sw)[2] for c in txt]
    total = sum(widths) + spacing * (len(txt) - 1)
    x = (size[0] - total) // 2
    asc = d.textbbox((0, 0), txt, font=font, stroke_width=sw)
    y = (size[1] - (asc[3] - asc[1])) // 2 - asc[1]
    for c, w in zip(txt, widths):
        d.text((x, y), c, font=font, fill=fill, stroke_width=sw, stroke_fill=stroke)
        x += w + spacing
    return im

def main(src, out):
    orig = Image.open(src).convert("RGBA")
    W, H = orig.size  # 500×200
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # vệt đỏ hình thoi phía sau (như logo gốc)
    d = ImageDraw.Draw(canvas)
    cx = W // 2
    d.polygon([(cx, 18), (cx + 7, 60), (cx, 130), (cx - 7, 60)], fill=(196, 30, 36, 230))
    top = text_layer((W, 78), "HOKAGE", ImageFont.truetype(FONT, 58), (255, 214, 0, 255), (25, 15, 10, 255), 5, 1)
    # bóng đổ nhẹ cho chữ trên
    shadow = Image.new("RGBA", top.size, (0, 0, 0, 0)); shadow.paste((0, 0, 0, 140), mask=top.split()[3])
    canvas.alpha_composite(shadow, (3, 22)); canvas.alpha_composite(top, (0, 19))
    bot = text_layer((W, 52), "NARUTO", ImageFont.truetype(FONT, 36), (232, 36, 30, 255), (255, 255, 255, 255), 3, 12)
    outline = text_layer((W, 52), "NARUTO", ImageFont.truetype(FONT, 36), (30, 15, 10, 255), (30, 15, 10, 255), 5, 12)
    canvas.alpha_composite(outline, (0, 96)); canvas.alpha_composite(bot, (0, 96))
    sub = orig.crop((0, 150, W, H))  # dòng phụ gốc
    canvas.alpha_composite(sub, (0, 150))
    canvas.save(out, optimize=True)

if __name__ == "__main__":
    main(*sys.argv[1:3])
