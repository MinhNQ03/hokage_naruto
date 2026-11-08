#!/usr/bin/env python3
"""Thay icon app khi đóng gói (gói mẫu KHÔNG sửa). Nguồn: icons/home_1024.png (màn hình chính) + list_1024.png (danh sách app).
  icons.py apk <thư mục res ra>     -> res/mipmap-*-v4/ic_launcher.png (vuông, đục, đúng cỡ từng mật độ)
  icons.py ipa <thư mục .app>       -> AppIcon*.png, icon-57*.png = home; iTunesArtwork = list;
                                       bỏ CFBundleIconName để iOS lấy PNG thay vì Assets.car cũ (icon Boruto)."""
import os, sys, plistlib
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__))
home = Image.open(os.path.join(H, "icons/home_1024.png")).convert("RGB")
lst = Image.open(os.path.join(H, "icons/list_1024.png")).convert("RGB")
def put(img, px, path):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    img.resize((px, px), Image.LANCZOS).save(path, format="PNG", optimize=True)
mode, out = sys.argv[1], sys.argv[2]
if mode == "apk":
    for d, px in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)):
        put(home, px, f"{out}/res/mipmap-{d}-v4/ic_launcher.png")
elif mode == "ipa":
    for n, px in (("AppIcon60x60@2x.png", 120), ("AppIcon60x60@3x.png", 180), ("AppIcon76x76~ipad.png", 76),
                  ("AppIcon76x76@2x~ipad.png", 152), ("AppIcon83.5x83.5@2x~ipad.png", 167),
                  ("icon-57.png", 57), ("icon-57@2x.png", 114)):
        put(home, px, f"{out}/{n}")
    put(lst, 512, f"{out}/iTunesArtwork")
    p = f"{out}/Info.plist"
    with open(p, "rb") as f: binfmt = f.read(8) == b"bplist00"
    with open(p, "rb") as f: d = plistlib.load(f)
    for k in ("CFBundleIcons", "CFBundleIcons~ipad"):
        d.get(k, {}).get("CFBundlePrimaryIcon", {}).pop("CFBundleIconName", None)
    with open(p, "wb") as f: plistlib.dump(d, f, fmt=plistlib.FMT_BINARY if binfmt else plistlib.FMT_XML)
    print("icon iOS: PNG home + iTunesArtwork list, đã bỏ CFBundleIconName")
else:
    sys.exit("usage: icons.py apk|ipa <dir>")
