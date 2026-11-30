#!/usr/bin/env python3
# J448i — trích TRẠNG THÁI TỪNG NGÀY của người thật mà bot theo, từ bản sao lưu DB hằng ngày (chỉ đọc file dump).
# Người dùng 30/11: "bot ngày 2 phải giống đúng người nó học theo ở ngày 2 của họ".
# Mỗi dump ninja-YYYYMMDD-*.dump (~10:30 VN) = trạng thái cuối ngày hôm trước ⇒ ngày D = ngày dump − ngày tạo nhân vật.
# Ghi <STATE>/snap/<char_id>/<YYYY-MM-DD>.json = {row, heroes, dump}; file đã có thì bỏ qua (chạy lại rẻ).
# Dùng: snap_extract.py <char_id,...> [--dir /var/backups/ninja-game] [--state /var/lib/ninja-bots]
import glob, json, os, re, subprocess, sys

args = sys.argv[1:]
ids = {int(x) for x in args[0].split(",") if x.strip()}
bdir = args[args.index("--dir") + 1] if "--dir" in args else "/var/backups/ninja-game"
state = args[args.index("--state") + 1] if "--state" in args else "/var/lib/ninja-bots"

def unescape(v):
    if v == r"\N":
        return None
    return re.sub(r"\\(.)", lambda m: {"n": "\n", "t": "\t", "r": "\r", "\\": "\\"}.get(m.group(1), m.group(1)), v)

def conv(k, v):
    if v is None:
        return None
    if k in ("data",) or (v[:1] in "{[" and v[-1:] in "}]"):
        try:
            return json.loads(v)
        except Exception:
            return v
    return v

def tables(dump):
    out = subprocess.Popen(["pg_restore", "-a", "-t", "characters", "-t", "character_heroes", "-t", "character_items", "-f", "-", dump],
                           stdout=subprocess.PIPE, text=True, errors="replace")
    cur, cols = None, None
    rows, heroes, items = {}, {}, {}
    for line in out.stdout:
        if line.startswith("COPY "):
            m = re.match(r"COPY [\w.]*?(characters|character_heroes|character_items) \(([^)]*)\) FROM stdin;", line)
            cur, cols = (m.group(1), [c.strip().strip('"') for c in m.group(2).split(",")]) if m else (None, None)
            continue
        if line.startswith("\\."):
            cur = None
            continue
        if not cur:
            continue
        vals = line.rstrip("\n").split("\t")
        if len(vals) != len(cols):
            continue
        rec = {k: conv(k, unescape(v)) for k, v in zip(cols, vals)}
        if cur == "characters" and int(rec["id"]) in ids:
            rows[int(rec["id"])] = rec
        elif cur == "character_heroes" and int(rec["character_id"]) in ids:
            heroes.setdefault(int(rec["character_id"]), []).append({"hero_id": rec["hero_id"], "data": rec["data"]})
        elif cur == "character_items" and int(rec["character_id"]) in ids:
            items.setdefault(int(rec["character_id"]), []).append({"item_id": int(rec["item_id"]), "amount": int(float(rec.get("amount") or 0))})
    out.wait(timeout=600)
    return rows, heroes, items

made = 0
for dump in sorted(glob.glob(os.path.join(bdir, "ninja-*.dump"))):
    m = re.search(r"ninja-(\d{4})(\d{2})(\d{2})-", dump)
    if not m:
        continue
    day = "%s-%s-%s" % m.groups()
    # J448k11: bản chụp cũ thiếu "items" (vật phẩm — đồ tính duyên/lực chiến) ⇒ trích lại
    def need(i):
        f = os.path.join(state, "snap", str(i), day + ".json")
        if not os.path.exists(f):
            return True
        try:
            return "items" not in json.load(open(f))
        except Exception:
            return True
    todo = [i for i in ids if need(i)]
    if not todo:
        continue
    rows, heroes, items = tables(dump)
    for i in todo:
        if i not in rows:
            continue
        d = os.path.join(state, "snap", str(i))
        os.makedirs(d, mode=0o700, exist_ok=True)
        with open(os.path.join(d, day + ".json"), "w") as f:
            json.dump({"row": rows[i], "heroes": heroes.get(i, []), "items": items.get(i, []), "dump": os.path.basename(dump)}, f, ensure_ascii=False)
        made += 1
    print(day, "→", sorted(i for i in todo if i in rows), flush=True)
# J448k8 — hạng ĐẤU TRƯỜNG nằm ở server_state 'arena' (cards[id].rank), không trong characters ⇒ trích riêng
# vào <STATE>/snap/<id>/arena_rank.json = {ngày dump: hạng} (bot leo top tới đúng hạng người thật ngày D).
def arena_ranks(dump):
    out = subprocess.Popen(["pg_restore", "-a", "-t", "server_state", "-f", "-", dump],
                           stdout=subprocess.PIPE, text=True, errors="replace")
    ranks = {}
    for line in out.stdout:
        p = line.rstrip("\n").split("\t")
        if len(p) >= 3 and p[1] == "arena":
            try:
                cards = json.loads(unescape(p[2])).get("cards", {})
            except Exception:
                continue
            for i in ids:
                c = cards.get(str(i))
                if c and c.get("rank"):
                    ranks[i] = int(c["rank"])
    out.wait(timeout=600)
    return ranks

def rank_file(i):
    return os.path.join(state, "snap", str(i), "arena_rank.json")

def load_ranks(i):
    try:
        return json.load(open(rank_file(i)))
    except Exception:
        return {}

for dump in sorted(glob.glob(os.path.join(bdir, "ninja-*.dump"))):
    m = re.search(r"ninja-(\d{4})(\d{2})(\d{2})-", dump)
    if not m:
        continue
    day = "%s-%s-%s" % m.groups()
    todo = [i for i in ids if os.path.isdir(os.path.join(state, "snap", str(i))) and day not in load_ranks(i)]
    if not todo:
        continue
    ranks = arena_ranks(dump)
    for i in todo:
        r = load_ranks(i)
        r[day] = ranks.get(i, 0)
        with open(rank_file(i), "w") as f:
            json.dump(r, f, sort_keys=True)
    print(day, "hạng đấu trường", {i: ranks.get(i, 0) for i in todo}, flush=True)
print("xong, ghi", made, "file")
