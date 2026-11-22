# Vẽ snow_dot.png (16x16 chấm mềm) + snow_flake.png (24x24 bông 6 cánh) -> client/res/xmas/
import math, os
from PIL import Image, ImageDraw
out = os.path.join(os.path.dirname(__file__), '..', '..', 'client', 'res', 'xmas')
S = 8
def dot(n):
    im = Image.new('RGBA', (n, n)); px = im.load(); c = (n - 1) / 2.0
    for y in range(n):
        for x in range(n):
            d = math.hypot(x - c, y - c) / (n / 2.0)
            a = max(0.0, 1.0 - d); a = a * a * (3 - 2 * a)
            px[x, y] = (255, 255, 255, int(255 * a))
    return im
def flake(n):
    big = n * S; im = Image.new('RGBA', (big, big)); d = ImageDraw.Draw(im); c = big / 2.0
    r = big * 0.46
    for k in range(6):
        t = math.radians(60 * k)
        ex, ey = c + r * math.cos(t), c + r * math.sin(t)
        d.line([(c, c), (ex, ey)], fill=(255, 255, 255, 255), width=int(big * 0.07))
        for f in (0.5, 0.75):
            bx, by = c + r * f * math.cos(t), c + r * f * math.sin(t)
            for s in (-1, 1):
                u = t + s * math.radians(50)
                d.line([(bx, by), (bx + big * 0.13 * math.cos(u), by + big * 0.13 * math.sin(u))], fill=(255, 255, 255, 235), width=int(big * 0.05))
    d.ellipse([c - big * .06, c - big * .06, c + big * .06, c + big * .06], fill=(255, 255, 255, 255))
    return im.resize((n, n), Image.LANCZOS)
dot(16).save(os.path.join(out, 'snow_dot.png'), optimize=True)
flake(24).save(os.path.join(out, 'snow_flake.png'), optimize=True)
