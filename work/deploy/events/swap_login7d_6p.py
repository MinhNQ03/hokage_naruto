#!/usr/bin/env python3
"""2026 - 7D Login (kind 1080, id 108001-108007): đổi MỌI "Hồn Naruto" (item 20020) thành "Hồn 6P Naruto" (item 20810),
giữ nguyên số lượng; sửa luôn chữ trong `content`. Người dùng yêu cầu 15/11.
  python3 -I swap_login7d_6p.py [--file /opt/ninja/work/server/data/events.json] [--dry-run]
Sao lưu events.json.bak-<giờ> rồi ghi bằng rename nguyên tử. Chạy lại lần 2 = không đổi gì (idempotent)."""
import json, os, sys, time, shutil

OLD, NEW = 20020, 20810
OLD_TXT, NEW_TXT = "Hồn Naruto", "Hồn 6P Naruto"
opt = {a.split("=")[0]: (a.split("=", 1)[1] if "=" in a else True) for a in sys.argv[1:] if a.startswith("--")}
path = opt.get("--file") or "/opt/ninja/work/server/data/events.json"
raw = open(path, encoding="utf-8").read()
data = json.loads(raw)
changed = []
for e in data["events"]:
    if int(e.get("kind", 0)) != 1080 or not str(e.get("title", "")).startswith("2026 - 7D Login"):
        continue
    n = 0
    for r in e.get("rewards", []):
        if int(r.get("type", 1)) == 1 and int(r.get("item_id", 0)) == OLD:
            r["item_id"] = NEW
            n += 1
    c = str(e.get("content", ""))
    if OLD_TXT in c and NEW_TXT not in c:
        e["content"] = c.replace(OLD_TXT, NEW_TXT)
        n += 1
    if n:
        changed.append((e["id"], n))
print("đổi %d dòng: %s" % (len(changed), changed))
if not changed:
    sys.exit(0)
if opt.get("--dry-run"):
    print("--dry-run: không ghi"); sys.exit(0)
bak = "%s.bak-%s" % (path, time.strftime("%Y%m%d-%H%M%S"))
shutil.copy2(path, bak)
tmp = path + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    f.write(json.dumps(data, ensure_ascii=False, indent=2))
os.replace(tmp, path)
print("đã ghi, bản cũ:", bak)
