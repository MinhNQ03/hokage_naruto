"""J399 — avatar ninja ĐỘNG (Naruto / Sasuke) trong mọi ô đầu ninja (danh sách ninja, đội hình, BXH…).

Nguồn: bản tham khảo com.fpx.ninja.gp 1.0.3.78 ("Animated Frame", res/headAni/*, DragonBones từng khung 100x100, 24 fps,
mỗi khung 2 nhịp = 1/12 s). Đã giải DDS + CCZ (work/decoder) và chép vào src_fpx/.
CHÚ Ý ID: bản kia head_10020 = Sasuke, head_10030 = Naruto; game mình 10020 = Naruto, 10030 = Sasuke ⇒ ĐỔI CHÉO.

Ra: client/res/lb_reward/lb_heroes.plist + .png, khung "lbh_<id mình>_NN.png" (NN 00..). Client: LbReward.CFG
mục kind "head" + hero:true (baseModel/Player.js) — alias đè "head_<id>.jpg" nên mọi chỗ vẽ "#head_<id>.jpg" tự chạy.
Chạy: work/venv/bin/python work/tools/dynhead/build.py
"""
import json, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src_fpx")
OUT = os.path.join(HERE, "..", "..", "client", "res", "lb_reward")
# id mình -> id ảnh bản kia
MAP = {10020: 10030, 10030: 10020}
CELL, PAD, COLS = 100, 2, 6


def frames_of(src_id):
    sk = json.load(open(os.path.join(SRC, "skeleton_head_%d.json" % src_id)))
    tx = json.load(open(os.path.join(SRC, "texture_head_%d.json" % src_id)))
    atlas = Image.open(os.path.join(SRC, "texture_head_%d.png" % src_id)).convert("RGBA")
    sub = {s["name"]: s for s in tx["SubTexture"]}
    arm = sk["armature"][0]
    disp = [d["name"] for d in arm["skin"][0]["slot"][0]["display"]]
    tl = arm["animation"][0]["timeline"][0]["frame"]
    out = []
    for f in tl:
        i = f.get("displayIndex", 0)
        assert i >= 0 and f["duration"] == 2, "khung %d: chỉ hỗ trợ dãy đều 2 nhịp" % src_id
        s = sub[disp[i]]
        assert s["width"] == CELL and s["height"] == CELL
        out.append(atlas.crop((s["x"], s["y"], s["x"] + CELL, s["y"] + CELL)))
    return out, 2.0 / sk["frameRate"]


def main():
    cells = []
    for our, src in sorted(MAP.items()):
        fr, dt = frames_of(src)
        print("head_%d <- fpx head_%d: %d khung, dt %.4f" % (our, src, len(fr), dt))
        cells += [("lbh_%d_%02d.png" % (our, i), im) for i, im in enumerate(fr)]
    rows = (len(cells) + COLS - 1) // COLS
    W, H = COLS * (CELL + PAD) + PAD, rows * (CELL + PAD) + PAD
    sheet = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ent = []
    for k, (name, im) in enumerate(cells):
        x, y = PAD + (k % COLS) * (CELL + PAD), PAD + (k // COLS) * (CELL + PAD)
        sheet.paste(im, (x, y))
        ent.append((name, x, y))
    sheet.save(os.path.join(OUT, "lb_heroes.png"), optimize=True)
    fr = "".join(
        "\t\t<key>%s</key>\n\t\t<dict>\n\t\t\t<key>aliases</key>\n\t\t\t<array/>\n\t\t\t<key>spriteOffset</key>\n\t\t\t<string>{0,0}</string>\n"
        "\t\t\t<key>spriteSize</key>\n\t\t\t<string>{%d,%d}</string>\n\t\t\t<key>spriteSourceSize</key>\n\t\t\t<string>{%d,%d}</string>\n"
        "\t\t\t<key>textureRect</key>\n\t\t\t<string>{{%d,%d},{%d,%d}}</string>\n\t\t\t<key>textureRotated</key>\n\t\t\t<false/>\n\t\t</dict>\n"
        % (n, CELL, CELL, CELL, CELL, x, y, CELL, CELL) for n, x, y in ent)
    pl = ('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n'
          '<plist version="1.0">\n<dict>\n\t<key>frames</key>\n\t<dict>\n%s\t</dict>\n\t<key>metadata</key>\n\t<dict>\n\t\t<key>format</key>\n\t\t<integer>3</integer>\n'
          '\t\t<key>pixelFormat</key>\n\t\t<string>RGBA8888</string>\n\t\t<key>premultiplyAlpha</key>\n\t\t<false/>\n\t\t<key>realTextureFileName</key>\n'
          '\t\t<string>lb_heroes.png</string>\n\t\t<key>size</key>\n\t\t<string>{%d,%d}</string>\n\t\t<key>textureFileName</key>\n\t\t<string>lb_heroes.png</string>\n'
          '\t</dict>\n</dict>\n</plist>\n') % (fr, W, H)
    open(os.path.join(OUT, "lb_heroes.plist"), "w").write(pl)
    print("ra %s (%dx%d, %d khung)" % (os.path.normpath(OUT), W, H, len(ent)))


if __name__ == "__main__":
    main()
