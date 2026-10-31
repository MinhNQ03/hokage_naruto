#!/usr/bin/env python3
"""So ảnh túi khởi đầu của game thật với icon trong config để xác định ĐÚNG id (review T4a điểm 3).

Nguồn:
  · ảnh game thật: work/tools/reference/real_bag_all.png — túi "Toàn bộ" của tài khoản mới, lưới 4×4:
    hàng 1 = 4 ô vật phẩm (sách EXP đỏ, ô ×2, sách EXP xanh lá, ô tím ×31), hàng 2–4 = 12 nhẫn thuật ×30.
  · icon: atlas của client (work/client/res_vn/res/item.png|equip.png + plist) — đúng ảnh client vẽ
    (`"#item_" + icon_id + ".jpg"`, `"#equip_" + img_id + ".jpg"`), cắt theo textureRect trong plist.
  · id ứng viên: bảng `item` (các item_type thấy trong túi) và bảng `equip` của ConfigData.json.

Cách so: cắt từng ô theo lưới (đo trên ảnh, ghi lại trong GRID), cắt icon, đưa về cùng cỡ, so
sai khác pixel trung bình + sai khác histogram màu; điểm thấp hơn = khớp hơn.

Kết quả: work/tools/reports/T4a/starter_match.json + ảnh ghép đối chiếu starter_match.png
Chạy: python3 work/tools/spec/starter_match.py [--check]   (--check: so với kết quả đã lưu, exit 1 nếu lệch)
"""
import json
import os
import plistlib
import sys

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RES = os.path.join(ROOT, "client/res_vn/res")
CONFIG = os.path.join(ROOT, "decoded/res_vn/res/ConfigData.json")
SHOT = os.path.join(ROOT, "tools/reference/real_bag_all.png")
OUT_JSON = os.path.join(ROOT, "tools/reports/T4a/starter_match.json")
OUT_PNG = os.path.join(ROOT, "tools/reports/T4a/starter_match.png")

# Lưới trong ảnh túi: ô đầu góc trên-trái ~ (865,170), mỗi ô 125×125, bước 137 ngang / 150 dọc.
GRID = {"x0": 865, "y0": 170, "cell": 125, "dx": 137, "dy": 150, "cols": 4, "rows": 4}
NORM = 64  # cỡ chuẩn để so

# Ô đã được NGƯỜI DÙNG (chủ tài khoản thật) xác nhận: đối chiếu ảnh chỉ là gợi ý nên quyết định của
# người dùng thắng. Ô 4 (hàng 1, cột 4) là NHẪN TÍM "Biến Thân" 20001 (ảnh túi mở đầu 1/11 và equip_20001.jpg),
# bộ so ảnh đoán "Ảnh Phân Thân (Mảnh)" 30605 chỉ vì icon mảnh tròn cùng vòng chất lượng (margin 2,33).
CONFIRMED = {
    4: {"id": 20001, "why": "người dùng xác nhận ô 4 = nhẫn Biến Thân 20001 (ảnh túi mở đầu 1/11)"},
}

# Những item_type có thể nằm ở hàng 1 (đọc từ cách client chia tab túi: Toàn bộ/Hồn/Thuật/Tiêu hao/Mảnh).
ITEM_TYPES = {1: "sách EXP", 2: "hồn", 3: "mảnh nhẫn", 8: "rương", 9: "quyển tặng", 10: "khung", 11: "avatar", 12: "rương nhẫn cụ"}


def load_atlas(name):
    with open(os.path.join(RES, name + ".plist"), "rb") as f:
        d = plistlib.load(f)
    img = Image.open(os.path.join(RES, name + ".png")).convert("RGBA")
    frames = {}
    for key, r in d["frames"].items():
        tex = r["textureRect"]
        vals = [float(v) for v in tex.replace("{", "").replace("}", "").replace(" ", "").split(",")]
        (x, y), (w, h) = (vals[0], vals[1]), (vals[2], vals[3])
        frames[key] = (int(x), int(y), int(w), int(h))
    return img, frames


def crop_frame(atlas, rect):
    x, y, w, h = rect
    return atlas.crop((x, y, x + w, y + h)).convert("RGB")


def norm(im):
    return im.resize((NORM, NORM), Image.LANCZOS).convert("RGB")


def distance(a, b):
    """Sai khác pixel trung bình (0..255) + sai khác histogram (0..1)."""
    na, nb = norm(a), norm(b)
    pa, pb = na.load(), nb.load()
    total = 0
    for y in range(NORM):
        for x in range(NORM):
            ra, ga, ba = pa[x, y]
            rb, gb, bb = pb[x, y]
            total += abs(ra - rb) + abs(ga - gb) + abs(ba - bb)
    pix = total / (NORM * NORM * 3.0)
    ha = na.histogram()
    hb = nb.histogram()
    hist = sum(abs(x - y) for x, y in zip(ha, hb)) / float(sum(ha) or 1) / 3.0 * 255.0 / 255.0
    return round(pix + hist * 30.0, 2)


def frame_atlas():
    """Khung ô theo chất lượng: ui.plist có item_frame_1..6.png (client vẽ "#item_frame_<quality>.png")."""
    img, frames = load_atlas("ui")
    out = {}
    for q in range(1, 7):
        key = "item_frame_%d.png" % q
        if key in frames:
            out[q] = crop_frame(img, frames[key])
    return out


def frame_quality(cell_img, frames):
    """Chất lượng của khung ô: so phần viền (bỏ ruột) với item_frame_<q>."""
    size = GRID["cell"]
    band = 14
    best = None
    for q, frame in frames.items():
        f = frame.resize((size, size), Image.LANCZOS).convert("RGB")
        a, b = cell_img.load(), f.load()
        total = 0
        n = 0
        for y in range(size):
            for x in range(size):
                if band <= x < size - band and band <= y < size - band:
                    continue
                for i in range(3):
                    total += abs(a[x, y][i] - b[x, y][i])
                    n += 1
        d = total / float(n or 1)
        if best is None or d < best[1]:
            best = (q, round(d, 2))
    return best


def head_atlas():
    img, frames = load_atlas("hero_head")
    return img, frames


def _mask_clip(art, mask_img):
    """Cắt ảnh theo mask (NumUnit.initClippingImage: mask hun_mask, cùng cỡ ảnh)."""
    size = art.size
    m = mask_img.resize(size, Image.LANCZOS).convert("RGBA")
    a = art.convert("RGBA")
    alpha = m.split()[-1]
    a.putalpha(Image.composite(alpha, Image.new("L", size, 0), alpha.point(lambda v: 255)))
    return a


def _compose(ring, art, corner):
    """Ô hồn/mảnh như BagMain.js vẽ: nền = vòng chất lượng, ảnh cắt theo hun_mask, icon góc trên-trái."""
    w, h = (ring.size if ring is not None else art.size)
    base = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    if ring is not None:
        base.alpha_composite(ring.convert("RGBA"), (0, 0))
    ax = (w - art.size[0]) // 2
    ay = (h - art.size[1]) // 2
    base.alpha_composite(art, (ax, ay))
    if corner is not None:
        base.alpha_composite(corner.convert("RGBA"), (4, 4))
    return base.convert("RGB")


def compose_soul(head_img, ring, corner):
    """Ô hồn: vòng chất lượng + ảnh đầu ninja cắt tròn + icon hồn ở góc (BagMain.js:257-268, 287-293)."""
    return _compose(ring, _mask_clip(head_img, _HUN_MASK), corner)


def compose_chip(equip_img, ring, corner):
    """Ô mảnh: vòng chất lượng + ảnh nhẫn thuật cắt tròn + icon mảnh ở góc (BagMain.js:299-308)."""
    return _compose(ring, _mask_clip(equip_img, _HUN_MASK), corner)


def cells():
    shot = Image.open(SHOT).convert("RGB")
    out = []
    for r in range(GRID["rows"]):
        for c in range(GRID["cols"]):
            x = GRID["x0"] + c * GRID["dx"]
            y = GRID["y0"] + r * GRID["dy"]
            out.append({"row": r, "col": c, "box": [x, y, x + GRID["cell"], y + GRID["cell"]],
                        "img": shot.crop((x, y, x + GRID["cell"], y + GRID["cell"]))})
    return out


def main():
    cfg = json.load(open(CONFIG, encoding="utf-8"))
    item_atlas, item_frames = load_atlas("item")
    equip_atlas, equip_frames = load_atlas("equip")

    item_cands = []
    himg, hframes = head_atlas()
    uimg, uframes = load_atlas("ui")
    eqimg, eqframes = load_atlas("equip")
    global _HUN_MASK
    _HUN_MASK = crop_frame(uimg, uframes["hun_mask.png"]).convert("RGBA")
    corner_hun = crop_frame(uimg, uframes["bag_icon_hun.png"]).convert("RGBA")
    corner_piece = crop_frame(uimg, uframes["bag_icon_piece.png"]).convert("RGBA")
    rings = {}
    for q in range(1, 7):
        rk = "bag_hun_iconlevel_%d.png" % q
        if rk in uframes:
            rings[q] = crop_frame(uimg, uframes[rk]).convert("RGBA")
    for r in cfg["item"]:
        if int(r.get("item_type") or 0) not in ITEM_TYPES:
            continue
        key = "item_%s.jpg" % r.get("icon_id")
        icon = crop_frame(item_atlas, item_frames[key]) if key in item_frames else None
        # Hồn (item_type 2) trong túi vẽ bằng ảnh đầu ninja: "#head_<icon_id>.jpg" + mask hồn.
        if icon is None and int(r.get("item_type") or 0) == 2:
            hk = "head_%s.jpg" % r.get("icon_id")
            if hk in hframes:
                icon, key = crop_frame(himg, hframes[hk]), hk
        itype = int(r.get("item_type") or 0)
        q = int(r.get("quality") or 0)
        if itype == 2:
            # Hồn: ảnh đầu ninja cắt tròn trên vòng chất lượng (BagMain.js:257-268, 287-293).
            hk = "head_%s.jpg" % r.get("icon_id")
            if hk not in hframes:
                continue
            icon = compose_soul(crop_frame(himg, hframes[hk]), rings.get(q), corner_hun)
            key = hk + "+ring" + str(q)
        elif itype == 3:
            # Mảnh: ảnh nhẫn thuật cắt tròn trên vòng chất lượng (BagMain.js:299-308).
            ak = "equip_%s.jpg" % r.get("icon_id")
            if ak not in eqframes:
                continue
            icon = compose_chip(crop_frame(eqimg, eqframes[ak]), rings.get(q), corner_piece)
            key = ak + "+ring" + str(q)
        if icon is None:
            continue
        item_cands.append({"kind": "item", "id": int(r["id"]), "name": r.get("name"), "type": itype,
                           "quality": q, "icon": icon, "frame": key})
    equip_cands = []
    for r in cfg["equip"]:
        key = "equip_%s.jpg" % r.get("img_id")
        if key in equip_frames:
            equip_cands.append({"kind": "equip", "id": int(r["id"]), "name": r.get("name"), "type": None,
                                "icon": crop_frame(equip_atlas, equip_frames[key]), "frame": key})

    item_cands = [c for c in item_cands]
    frames = frame_atlas()
    result = {"grid": GRID, "source": "work/tools/reference/real_bag_all.png",
              "candidates": {"item": len(item_cands), "equip": len(equip_cands)}, "cells": []}
    tiles = []
    for cell in cells():
        # Hàng 1 = vật phẩm (item), hàng 2-4 = nhẫn thuật (equip) — theo ảnh + cách client chia tab.
        cands = item_cands if cell["row"] == 0 else equip_cands
        fq = frame_quality(cell["img"], frames)
        scored = sorted(({"kind": c["kind"], "id": c["id"], "name": c["name"], "type": c["type"],
                          "frame": c["frame"], "score": distance(cell["img"], c["icon"])} for c in cands),
                        key=lambda z: z["score"])
        best = scored[0]
        slot = cell["row"] * GRID["cols"] + cell["col"] + 1
        conf = CONFIRMED.get(slot)
        if conf:
            # Nhẫn thuật (equip) không nằm trong item_cands của hàng 1, nên tìm trong CẢ HAI bảng.
            cand = next((c for c in (item_cands + equip_cands) if int(c["id"]) == int(conf["id"])), None)
            if cand:
                best = {"kind": cand["kind"], "id": cand["id"], "name": cand["name"], "type": cand["type"],
                        "frame": cand["frame"], "score": distance(cell["img"], cand["icon"]),
                        "confirmed_by_user": conf["why"]}
        result["cells"].append({
            "slot": slot,
            "row": cell["row"] + 1, "col": cell["col"] + 1, "box": cell["box"],
            "best": best, "top3": scored[:3],
            "margin": round(scored[1]["score"] - best["score"], 2) if len(scored) > 1 else None,
            "frame_quality": fq,
        })
        best_img = dict((c["id"], c["icon"]) for c in (item_cands + equip_cands))[best["id"]]
        tiles.append((cell["img"], best_img, scored[:3], cands))

    # Ảnh ghép đối chiếu: mỗi hàng = [ô trong ảnh thật | icon khớp nhất | icon hạng 2 | icon hạng 3]
    size = GRID["cell"]
    sheet = Image.new("RGB", (size * 4, size * len(tiles)), (24, 24, 24))
    for i, (shot_cell, best_img, top3, cands) in enumerate(tiles):
        by_id = dict((c["id"], c["icon"]) for c in cands)
        sheet.paste(shot_cell.resize((size, size)), (0, i * size))
        for j, cand in enumerate(top3):
            sheet.paste(by_id[cand["id"]].resize((size, size)), ((j + 1) * size, i * size))
    os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)
    sheet.save(OUT_PNG)

    if "--check" in sys.argv:
        old = json.load(open(OUT_JSON, encoding="utf-8")) if os.path.exists(OUT_JSON) else None
        if not old:
            print("FAIL: chưa có %s để so" % OUT_JSON)
            return 1
        bad = []
        for a, b in zip(old["cells"], result["cells"]):
            if a["best"]["id"] != b["best"]["id"]:
                bad.append("ô %d: %s -> %s" % (a["slot"], a["best"]["id"], b["best"]["id"]))
        print("starter_match --check: %d ô, lệch %d" % (len(result["cells"]), len(bad)))
        for line in bad:
            print("FAIL", line)
        return 1 if bad else 0

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=1)
    print("ô | hàng/cột | id khớp | tên | loại | điểm | cách ô 2 | 3 ứng viên")
    for c in result["cells"]:
        b = c["best"]
        print("%2d | %d/%d | %-6s %-28s type=%-4s q=%-4s score=%-7s margin=%-6s | %s" % (
            c["slot"], c["row"], c["col"], b["id"], (b["name"] or "")[:28], b["type"],
            (c.get("frame_quality") or ["?"])[0], b["score"], c["margin"],
            ", ".join("%s:%s(%s)" % (t["id"], t["score"], (t["name"] or "")[:12]) for t in c["top3"])))
    print("\nđã ghi", OUT_JSON, "và", OUT_PNG)
    return 0


if __name__ == "__main__":
    sys.exit(main())
