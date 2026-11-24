"""Cắt một khung khỏi plist cocos (format 2/3, có xoay) -> PIL RGBA ở cỡ gốc."""
import plistlib, re
from PIL import Image
def cut(plist_path, png_path, name):
    fr = plistlib.load(open(plist_path, 'rb'))['frames'][name]
    r = [int(v) for v in re.findall(r'-?\d+', fr.get('textureRect') or fr.get('frame'))]
    rot = fr.get('textureRotated', fr.get('rotated', False))
    im = Image.open(png_path).convert('RGBA')
    w, h = (r[3], r[2]) if rot else (r[2], r[3])
    c = im.crop((r[0], r[1], r[0] + w, r[1] + h))
    if rot: c = c.rotate(90, expand=True)
    src = [int(v) for v in re.findall(r'\d+', fr.get('spriteSourceSize') or fr.get('sourceSize'))]
    off = [float(v) for v in re.findall(r'-?[\d.]+', fr.get('spriteOffset') or fr.get('offset') or '{0,0}')]
    if (c.width, c.height) != tuple(src):
        out = Image.new('RGBA', tuple(src), (0, 0, 0, 0))
        out.paste(c, (int(round((src[0] - c.width) / 2 + off[0])), int(round((src[1] - c.height) / 2 - off[1]))))
        c = out
    return c
