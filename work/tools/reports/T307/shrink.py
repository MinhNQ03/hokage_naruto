# J307 — cắt vùng quanh popup từ ảnh chụp gốc để xem bằng mắt (ảnh gốc ~1MB, token_guard chặn >30KB).
import json, os, re, sys
from PIL import Image
ROOT = os.path.dirname(os.path.abspath(__file__))
def crops(log, tag):
    out = {}
    for ln in open(log, encoding="utf8"):
        if ln.startswith("MEASURE "):
            d = json.loads(ln.split(" ", 2)[2])
            out[str(d.get("case"))] = d
    return out
for tag in ("before", "after"):
    meas = crops(os.path.join(ROOT, tag + ".log"), tag)
    for name, d in meas.items():
        src = os.path.join(ROOT, "shots", tag, "skill_tips_%s.jpg" % name)
        if not os.path.exists(src) or not d.get("W"):
            continue
        im = Image.open(src)
        W, H, px, py, wh = d["W"], d["H"], d["px"], d["py"], d["win"]["h"]
        m = 90
        box = (max(0, int(px - W / 2 - m)), max(0, int(wh - (py + H / 2) - m)),
               min(im.width, int(px + W / 2 + m)), min(im.height, int(wh - (py - H / 2) + m)))
        c = im.crop(box)
        c = c.resize((int(c.width * 0.62), int(c.height * 0.62)), Image.LANCZOS)
        dst = os.path.join(ROOT, "shots", tag, "see_%s.jpg" % name)
        c.convert("RGB").save(dst, "JPEG", quality=62)
        print(tag, name, c.size, os.path.getsize(dst))
