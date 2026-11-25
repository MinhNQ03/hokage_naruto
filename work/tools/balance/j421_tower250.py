#!/usr/bin/env python3
"""J421 — Tháp mở rộng 11–14: 200 → 250 tầng (port Shinobi bản 25/11).

Lấy từ ConfigData Shinobi (DDS, giải bằng work/decoder/dds.py) các tầng 201–250:
  * chapter      : y hệt Shinobi (chỉ đổi name/id so với tầng 200 của mình).
  * chapter_npc  : đội hình + phẩm (15 → 16 → 17) giữ của Shinobi; CẤP thì làm mượt.
Shinobi nhảy cấp 56 525 (tầng 200) → 110 225 (tầng 201) = chỉ số ×2 trong 1 tầng (chỉ số quái tuyến tính
theo cấp, MonsterUnitGenerater.gen). Ở đây cấp tăng đều theo cấp số nhân, từ tầng 200 tới đúng mốc Shinobi
tầng 250 (339 150): lv(n) = 56525 · (339150/56525)^((n-200)/50) ≈ +3,65 %/tầng (cũ cuối dãy ≈ +0,8 %/tầng).
Shinobi lặp 10220 hai lần ở 4 tầng ⇒ khoá chapter_npc (chapter_id,difficult,wave,hero_id) trùng ⇒ thay
bản thứ hai bằng ninja chưa có trong tầng.
Ghi vào work/server/balance_patch.json (rows_add.chapter / chapter_npc), rồi chạy sync_patch.js.
  python3 -I work/tools/balance/j421_tower250.py <ConfigData Shinobi>
"""
import json, os, sys, collections

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
sys.path.insert(0, os.path.join(ROOT, "work", "decoder"))
import dds  # noqa: E402

STARTS = (90000, 95000, 100000, 105000)
LV200, LV250 = 56525, 339150
SPARE = [10210, 10250, 10260, 10270, 10280, 10290, 10310]


def load(path):
    raw = open(path, "rb").read()
    if raw[:3] == b"DDS":
        raw = dds.decode(raw, [dds.xxh32(s) for s in dds.KEY_STRINGS])
    return json.loads(raw if isinstance(raw, str) else raw.decode("utf-8"))


def rows(d, t):
    x = d[t]
    return x if isinstance(x, list) else list(x.values())


def lv(n):
    return int(round(LV200 * (LV250 / LV200) ** ((n - 200) / 50.0)))


def main():
    src = load(sys.argv[1])
    chap = {r["id"]: r for r in rows(src, "chapter")}
    npc = collections.defaultdict(list)
    for r in rows(src, "chapter_npc"):
        npc[r["chapter_id"]].append(r)
    add_ch, add_npc = [], []
    for s in STARTS:
        for n in range(201, 251):
            cid = s + n
            add_ch.append(chap[cid])
            seen = set()
            for r in npc[cid]:
                r = dict(r, hero_level=lv(n))
                if r["hero_id"] in seen:
                    r["hero_id"] = next(h for h in SPARE if h not in seen and h not in {x["hero_id"] for x in npc[cid]})
                seen.add(r["hero_id"])
                add_npc.append(r)
            assert len(seen) == 5, (cid, seen)
    p = os.path.join(ROOT, "work", "server", "balance_patch.json")
    P = json.load(open(p), object_pairs_hook=collections.OrderedDict)
    ra = P["rows_add"]
    inr = lambda c: any(s + 200 < c <= s + 250 for s in STARTS)
    ra["chapter"] = [r for r in ra.get("chapter", []) if not inr(r["id"])] + add_ch
    ra["chapter_npc"] = [r for r in ra.get("chapter_npc", []) if not inr(r["chapter_id"])] + add_npc
    if "J421" not in P["note"]:
        P["note"] += (" J421: Tháp mở rộng 11–14 lên 250 tầng (port Shinobi): chapter/chapter_npc 201–250, phẩm 15→17 theo"
                      " Shinobi, cấp tăng đều ×(339150/56525)^(1/50) ≈ +3,65%/tầng từ 56525 (tầng 200) tới 339150 (tầng 250)"
                      " — tools/balance/j421_tower250.py.")
    json.dump(P, open(p, "w"), ensure_ascii=False, indent=2)
    open(p, "a").write("\n")
    print("chapter +%d  chapter_npc +%d  lv201=%d lv225=%d lv250=%d" % (len(add_ch), len(add_npc), lv(201), lv(225), lv(250)))


if __name__ == "__main__":
    main()
