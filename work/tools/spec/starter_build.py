#!/usr/bin/env python3
"""Sinh work/server/data/starter.json từ bảng so ảnh (work/tools/reports/T4a/starter_match.json).

Mỗi mục trong starter.json ghi nguồn: ô nào của ảnh `real_bag_all.png`, điểm khớp, và nguồn của SỐ LƯỢNG
(Claude đọc số trên ô — review T4a điểm 3). state.js đọc file này để tạo tài khoản mới, oracle.js đọc
cùng file để tính kỳ vọng, test chỉ kiểm "state == file" và "file == bảng so ảnh" (không chép hằng số).

Chạy: python3 work/tools/spec/starter_build.py
"""
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MATCH = os.path.join(ROOT, "tools/reports/T4a/starter_match.json")
CFG = os.path.join(ROOT, "decoded/res_vn/res/ConfigData.json")
OUT = os.path.join(ROOT, "server/data/starter.json")

# Số lượng trên từng ô, đọc từ ảnh (review T4a điểm 3). Không suy từ config.
AMOUNTS = {
    1: (1, "sách đỏ, không hiện số (số 1 ẩn) — review T4a điểm 3"),
    2: (2, "số ×2 trên ô — review T4a điểm 3"),
    3: (1, "sách xanh lá, không hiện số (số 1 ẩn) — review T4a điểm 3"),
    4: (31, "số ×31 trên ô — review T4a điểm 3"),
}
ARTS_AMOUNT = (30, "số ×30 trên từng ô — review T4a điểm 3")
# Ô đã xác nhận bằng mắt khi bộ so ảnh không kết luận được. Ô 4 (tím ×31 trong real_bag_all.png): bộ so ảnh chỉ
# thử atlas VẬT PHẨM cho ô 1–4 nên ra mảnh/hồn sát điểm nhau; thật ra là NHẪN THUẬT 20001 "Biến Thân" (cùng ảnh
# equip_20001.jpg). Người dùng gửi ảnh túi mở đầu thứ hai (1/11): ô này ×30 và xếp cùng 12 nhẫn thuật khác.
CONFIRMED = {
    4: {"id": 20001, "amount": 30, "source": "ảnh túi mở đầu người dùng gửi 1/11 + so tay với equip_20001.jpg"},
}

# Ninja khởi đầu: CHỈ Rock Lee (10070) = global_var.INIT_HEROS. Người dùng xác nhận (31/10, đã chơi game thật):
# mới vào game chỉ có Lee, Naruto, Tenten — Tenten đến từ rương đồng miễn phí đầu tiên (FIRST_BRONZE_BOX_ID=50013,
# box_drop 1 dòng hero 10250) và Naruto từ rương vàng miễn phí đầu tiên (FIRST_GOLD_BOX_ID=50023, hero 10020) ở
# phần hướng dẫn. Ảnh real_ninja_list.png (Naruto/Sasuke/Sakura/Danzo) là tài khoản đã qua giai đoạn này, KHÔNG
# phải trạng thái khởi đầu; trước đây tài khoản mới có sẵn Naruto nên rương vàng hướng dẫn ra Naruto trùng.
HEROES = [
    {"id": 10070, "lv": 1, "source": "global_var.INIT_HEROS=10070 (Rock Lee); người dùng xác nhận đầu game chỉ có Lee + Tenten/Naruto từ 2 rương hướng dẫn"},
]


def main():
    match = json.load(open(MATCH, encoding="utf-8"))
    cfg = json.load(open(CFG, encoding="utf-8"))
    items = {int(r["id"]): r for r in cfg["item"]}
    equips = {int(r["id"]): r for r in cfg["equip"]}

    out = {
        "_doc": "Trạng thái khởi đầu của MỌI tài khoản mới (một nguồn). state.js đọc file này khi tạo nhân vật; "
                "oracle.js đọc cùng file để tính kỳ vọng; test kiểm state == file và file == bảng so ảnh.",
        "_sources": {
            "image": "work/tools/reference/real_bag_all.png (túi Toàn bộ của tài khoản mới trong game thật)",
            "image_match": "work/tools/reports/T4a/starter_match.json (sinh bởi work/tools/spec/starter_match.py)",
            "amounts": "Claude đọc số trên từng ô ở review T4a điểm 3",
            "currency": "KHÔNG lấy từ tài khoản thật: vàng/kim cương/thể lực/VIP theo global_var INIT_* và level[1].init_sp",
        },
        "heroes": HEROES,
        "items": [],
        "equips": [],
        "unverified": [],
    }
    for cell in match["cells"]:
        slot = cell["slot"]
        best = cell["best"]
        if slot in CONFIRMED:
            c = CONFIRMED[slot]
            if c["id"] not in equips:
                raise SystemExit("equip %s không có trong config" % c["id"])
            out["equips"].append({"id": c["id"], "amount": c["amount"], "name": equips[c["id"]].get("name"),
                                  "image": {"cell": slot, "row": cell["row"], "col": cell["col"]}, "amount_source": c["source"]})
            continue
        if slot <= 4:
            amount, amount_src = AMOUNTS[slot]
            entry = {
                "id": best["id"],
                "amount": amount,
                "name": best["name"],
                "item_type": best["type"],
                "image": {"cell": slot, "row": cell["row"], "col": cell["col"], "score": best["score"], "margin": cell["margin"]},
                "amount_source": amount_src,
            }
            # Ô nào không phân biệt được (điểm khớp sát nhau) thì KHÔNG đưa vào loadout, ghi vào unverified.
            if cell["margin"] is not None and cell["margin"] < 5:
                out["unverified"].append({
                    "cell": slot,
                    "why": "điểm khớp sát nhau (margin " + str(cell["margin"]) + ") — không kết luận được id từ ảnh",
                    "candidates": [{"id": t["id"], "name": t["name"], "item_type": t["type"], "score": t["score"]} for t in cell["top3"]],
                    "amount": amount,
                })
                continue
            if best["id"] not in items:
                raise SystemExit("item %s không có trong config" % best["id"])
            out["items"].append(entry)
        else:
            amount, amount_src = ARTS_AMOUNT
            if cell["margin"] is not None and cell["margin"] < 5:
                out["unverified"].append({
                    "cell": slot,
                    "why": "điểm khớp sát nhau (margin " + str(cell["margin"]) + ")",
                    "candidates": [{"id": t["id"], "name": t["name"], "score": t["score"]} for t in cell["top3"]],
                    "amount": amount,
                })
                continue
            if best["id"] not in equips:
                raise SystemExit("equip %s không có trong config" % best["id"])
            out["equips"].append({
                "id": best["id"],
                "amount": amount,
                "name": best["name"],
                "image": {"cell": slot, "row": cell["row"], "col": cell["col"], "score": best["score"], "margin": cell["margin"]},
                "amount_source": amount_src,
            })

    if "--check" in sys.argv:
        old = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else None
        if old != out:
            print("FAIL: %s không khớp kết quả sinh lại từ bảng so ảnh" % OUT)
            return 1
        print("starter_build --check: %s khớp bảng so ảnh" % OUT)
        return 0
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("đã ghi", OUT, "—", len(out["items"]), "vật phẩm,", len(out["equips"]), "nhẫn thuật,", len(out["unverified"]), "ô chưa xác định")
    # Ô CONFIRMED (id người dùng xác nhận, vd 20001) không có score/margin trong bảng so ảnh.
    for e in out["items"]:
        print("  item %-6s ×%-3s cell %-2s score %-7s margin %-6s %s" % (e["id"], e["amount"], e["image"]["cell"], e["image"].get("score"), e["image"].get("margin"), e["name"]))
    for e in out["equips"]:
        print("  equip %-6s ×%-3s cell %-2s score %-7s margin %-6s %s" % (e["id"], e["amount"], e["image"]["cell"], e["image"].get("score"), e["image"].get("margin"), e["name"]))
    for u in out["unverified"]:
        print("  CHƯA XÁC ĐỊNH cell", u["cell"], "->", ", ".join("%s(%s)" % (c["id"], c["score"]) for c in u["candidates"]))


if __name__ == "__main__":
    sys.exit(main())
