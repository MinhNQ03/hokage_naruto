#!/usr/bin/env python3
"""Ghi các MỐC NẠP của một sự kiện "Tổng nạp đạt mốc" (types 1) vào events.json — dùng chung cho mọi sự kiện nạp.

  python3 -I set_recharge_tiers.py <spec.json> [--file /opt/ninja/work/server/data/events.json] [--dry-run]

spec.json (xem 3days_recharge.json): kind, base_id (id mốc 1; mốc i = base_id + i - 1), menu (chữ menu ngoài),
tiers: [{usd, rewards:[{type?, item_id?, amount}]}] — type theo events_schema.REWARD_TYPES (1 vật phẩm mặc định, 3 vàng, 4 kim cương, 5 thể lực không cần item_id), tuỳ chọn content_note. Các trường khác của sự kiện (cycle, from, to,
sort) lấy từ dòng sẵn có cùng kind (khung tạm admin đã tạo); không có dòng nào ⇒ dừng, không tự bịa thời gian.
Luật (người dùng chốt 2026-11-10): mỗi mốc = 1 dòng, title "<menu>;Accumulated $<usd>", conditions "1,<usd>"
(tiến độ = tổng $ nguyên đã nạp trong [from,to], job J134), quà type 1 (vật phẩm). Ghi file mới bằng rename nguyên tử
và sao lưu bản cũ cạnh file (events.json.bak-<giờ>). Game tự nạp lại khi file đổi (activity_store.reloadIfChanged).
"""
import json, os, sys, time, shutil

args = [a for a in sys.argv[1:] if not a.startswith("--")]
opt = {a.split("=")[0]: (a.split("=", 1)[1] if "=" in a else True) for a in sys.argv[1:] if a.startswith("--")}
if not args:
    sys.exit(__doc__)
spec = json.load(open(args[0], encoding="utf-8"))
path = opt.get("--file") or "/opt/ninja/work/server/data/events.json"
data = json.load(open(path, encoding="utf-8"))
events = data["events"]
kind = int(spec["kind"])
same = [e for e in events if int(e.get("kind", 0)) == kind]
if not same:
    sys.exit("LỖI: chưa có dòng nào kind %d — tạo khung sự kiện trong admin (Chu kỳ) trước" % kind)
tpl = sorted(same, key=lambda e: int(e["id"]))[0]
keep = {k: tpl[k] for k in ("kind", "sort", "cycle", "from", "to") if k in tpl}
base = int(spec["base_id"])
rows = []
for i, t in enumerate(spec["tiers"], 1):
    usd = int(t["usd"])
    rw = [{"type": int(r.get("type", 1)), "item_id": int(r.get("item_id", 0)), "amount": int(r["amount"])} for r in t["rewards"]]
    rows.append(dict(keep, id=base + i - 1, types=1, conditions="1,%d" % usd,
                     title="%s;Accumulated $%d" % (spec["menu"], usd),
                     content="Accumulated $%d<>%s" % (usd, spec.get("content_note", "Mỗi mốc nhận được một lần.")),
                     rewards=rw, why="set_recharge_tiers.py %s" % os.path.basename(args[0])))
rest = [e for e in events if int(e.get("kind", 0)) != kind]
data["events"] = rest + rows
print("kind %d: thay %d dòng cũ bằng %d mốc (id %d..%d), giữ cycle/from/to của dòng %d" %
      (kind, len(same), len(rows), base, base + len(rows) - 1, tpl["id"]))
for r in rows:
    print("  %s  %s" % (r["conditions"], ", ".join(({3: "vàng", 4: "kim cương", 5: "thể lực"}.get(x["type"]) or str(x["item_id"])) + "×%d" % x["amount"] for x in r["rewards"])))
if opt.get("--dry-run"):
    sys.exit(0)
bak = path + ".bak-" + time.strftime("%Y%m%d-%H%M%S")
shutil.copy2(path, bak)
tmp = path + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=1)
st = os.stat(bak)                      # giữ chủ sở hữu/quyền cũ (game + admin chạy user ninja, script chạy root)
try:
    os.chown(tmp, st.st_uid, st.st_gid); os.chmod(tmp, st.st_mode & 0o777)
except PermissionError:
    pass
os.replace(tmp, path)
print("ĐÃ GHI %s (sao lưu: %s). Lùi: cp %s %s" % (path, bak, bak, path))
