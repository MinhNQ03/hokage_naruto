#!/usr/bin/env python3
"""Ghi các MỐC NẠP của một sự kiện "Tổng nạp đạt mốc" (types 1) vào events.json — dùng chung cho mọi sự kiện nạp.

  python3 -I set_recharge_tiers.py <spec.json> [--file /opt/ninja/work/server/data/events.json] [--dry-run]

spec.json (xem 3days_recharge.json): kind, base_id (id mốc 1; mốc i = base_id + i - 1), menu (chữ menu ngoài),
tiers: [{usd, rewards:[{type?, item_id?, amount}], content_note?, grant_frame?, grant_head?}] — type theo events_schema.REWARD_TYPES (1 vật phẩm mặc định, 3 vàng, 4 kim cương, 5 thể lực không cần item_id), tuỳ chọn content_note; J283: mỗi MỐC được tự khai content_note (ghi chú dưới nhãn, vd "+ Khung động TOP NẠP (vĩnh viễn)") + grant_frame (id khung động 901..903 mở VĨNH VIỄN khi nhận mốc; J287: grant_head = avatar động 9001..9004). Các trường khác của sự kiện (cycle, from, to,
sort) lấy từ dòng sẵn có cùng kind (khung tạm admin đã tạo); không có dòng nào ⇒ dừng, không tự bịa thời gian.
Luật (người dùng chốt 2026-11-10): mỗi mốc = 1 dòng, title "<menu>;Accumulated $<usd>", conditions "<usd>" (12/11: trước là "1,<usd>" ⇒ client hiện "400/1"; server activity_store.eventsForClient tự chuẩn hoá dữ liệu cũ)
(tiến độ = tổng $ nguyên đã nạp trong [from,to], job J134), quà type 1 (vật phẩm). Ghi file mới bằng rename nguyên tử
và sao lưu bản cũ cạnh file (events.json.bak-<giờ>). Game tự nạp lại khi file đổi (activity_store.reloadIfChanged).
"""
import json, os, sys, time, shutil

# Nhận cả "--file=PATH" lẫn "--file PATH" (18/11: dạng có dấu cách làm open(True) ⇒ Bad file descriptor).
VALUED = ("--file",)
args, opt, argv = [], {}, sys.argv[1:]
i = 0
while i < len(argv):
    a = argv[i]
    if a.startswith("--"):
        k, eq, v = a.partition("=")
        if not eq and k in VALUED and i + 1 < len(argv):
            v = argv[i + 1]; i += 1
        opt[k] = v if (eq or k in VALUED) else True
    else:
        args.append(a)
    i += 1
if not args:
    sys.exit(__doc__)
spec = json.load(open(args[0], encoding="utf-8"))
path = opt.get("--file") or "/opt/ninja/work/server/data/events.json"
data = json.load(open(path, encoding="utf-8"))
events = data["events"]
kind = int(spec["kind"])
# "only_types": chỉ thay dòng cùng kind VÀ cùng types (kind có nhiều loại, vd Daily 1000: quay vòng 19 + cướp mỏ 20).
only = spec.get("only_types")
match = lambda e: int(e.get("kind", 0)) == kind and (only is None or int(e.get("types", 0)) == int(only))
same = [e for e in events if match(e)]
# 1/12: spec có "frame" {sort, cycle, from, to} ⇒ kind chưa có dòng nào thì tự dựng khung (thay bước Chu kỳ).
if not same and not spec.get("frame"):
    sys.exit("LỖI: chưa có dòng nào kind %d — tạo khung sự kiện trong admin (Chu kỳ) trước" % kind)
tpl = sorted(same, key=lambda e: int(e["id"]))[0] if same else dict(spec["frame"], kind=kind, id=0)
if not same:
    print("kind %d: chưa có — tạo khung mới từ spec.frame %s" % (kind, json.dumps(spec["frame"])))
keep = {k: tpl[k] for k in ("kind", "sort", "cycle", "from", "to") if k in tpl}
# Spec được đặt chu kỳ riêng (vd apple_exchange "week": trần lượt đổi reset mỗi tuần — activity_store.resetIfNewCycle).
for k in ("cycle", "from", "to"):
    if k in spec: keep[k] = spec[k]
base = int(spec["base_id"])
rows = []
append = spec.get("mode") == "append"
# append: ID tường minh không chiếm vị trí base_id của các mốc cũ.
next_id = base
# Client (ActiveView.js:160-166) sắp mục TRONG một kind theo ID tăng dần ⇒ muốn đứng đầu thì cho ID nhỏ hơn mọi mục cũ.
# Mặc định = sự kiện NẠP (types 1, "<usd>", "Accumulated $<usd>"). Sự kiện ĐẾM SỐ LẦN khác (vd mua thể lực
# types 16, điều kiện "<số lần>") khai trong spec: "types", "cond_fmt", "label_fmt"; mốc dùng "value" thay "usd".
# {v} = giá trị mốc, {s} = "s" khi v > 1 (time/times). Mốc có "cond"/"label" riêng thì dùng thẳng
# (đổi thưởng mỗi mục trả MỘT món khác nhau, vd Spin Exchange).
types = int(spec.get("types", 1))
cond_fmt = spec.get("cond_fmt", "{v}")  # 12/11: KHÔNG "1,{v}" — client (ActivityItemRender.js:76) đọc mốc ở conditions[0] ⇒ hiện "400/1"
label_fmt = spec.get("label_fmt", "Accumulated ${v}")
for i, t in enumerate(spec["tiers"], 1):
    v = int(t.get("value", t.get("usd", 0)))
    label = t.get("label") or label_fmt.format(v=v, s="s" if v > 1 else "", vf="{:,}".format(v).replace(",", "."))
    rw = [{"type": int(r.get("type", 1)), "item_id": int(r.get("item_id", 0)), "amount": int(r["amount"])} for r in t["rewards"]]
    row_id = int(t["id"]) if "id" in t else next_id
    if "id" not in t:
        next_id += 1
    extra = dict(t.get("extra") or {})
    # J283: mỗi mốc được tự khai hiệu ứng mở khoá riêng (khung động vĩnh viễn) + ghi chú nội dung riêng;
    # `grant_frame` KHÔNG phải một loại quà (rewards vẫn chỉ là vật phẩm) — xem events_schema.validate.
    if "grant_frame" in t:
        extra["grant_frame"] = int(t["grant_frame"])
    # J287: như grant_frame nhưng cho AVATAR ĐỘNG (9001..9004) — mở vĩnh viễn misc.headsOwned.
    if "grant_head" in t:
        extra["grant_head"] = int(t["grant_head"])
    # J288: khung/avatar động PHẢI nằm trong `rewards` thì Game mới vẽ hình ô quà (client
    # Activity.getItemIcon). grant_frame/grant_head giữ nguyên để máy cũ/nhận thưởng vẫn mở quyền.
    for _f in ("grant_frame", "grant_head"):
        if _f in t:
            _id = int(t[_f])
            if not any(r["type"] == 1 and r["item_id"] == _id for r in rw):
                rw.append({"type": 1, "item_id": _id, "amount": 1})
    content_note = t.get("content_note", spec.get("content_note", "Mỗi mốc nhận được một lần."))
    rows.append(dict(keep, id=row_id, types=types, conditions=t.get("cond") or cond_fmt.format(v=v),
                     title="%s;%s" % (spec["menu"], label),
                     content="%s<>%s" % (label, content_note),
                     rewards=rw, **extra, why="set_recharge_tiers.py %s" % os.path.basename(args[0])))
rest = [e for e in events if not match(e)]
clash = {int(e["id"]) for e in rest} & {r["id"] for r in rows}
if clash:
    sys.exit("LỖI: id mốc trùng dòng khác: %s — đổi base_id" % sorted(clash))
if append:
    existing = {int(e["id"]) for e in same}
    rows = [r for r in rows if r["id"] not in existing]
    if not rows:
        print("kind %d: không có mục mới; giữ nguyên file" % kind)
        sys.exit(0)
    data["events"] = events + rows
    print("kind %d: giữ nguyên %d dòng cũ, thêm %d mốc" % (kind, len(same), len(rows)))
else:
    data["events"] = rest + rows
    print("kind %d: thay %d dòng cũ bằng %d mốc (id %d..%d), giữ cycle/from/to của dòng %d" %
          (kind, len(same), len(rows), base, base + len(rows) - 1, tpl["id"]))
for r in rows:
    print("  %s  %s%s" % (r["conditions"], ", ".join(({3: "vàng", 4: "kim cương", 5: "thể lực"}.get(x["type"]) or str(x["item_id"])) + "×%d" % x["amount"] for x in r["rewards"]),
                          "".join("  [%s %d]" % (f, r[f]) for f in ("grant_frame", "grant_head") if r.get(f))))
if opt.get("--dry-run"):
    sys.exit(0)
# 12/11 (VPS 244 sự kiện > trần 200): game TỪ CHỐI cả file sai luật mà script vẫn báo "ĐÃ GHI". Kiểm bằng
# CHÍNH events_schema.js của server cạnh file đích TRƯỚC khi ghi; lỗi ⇒ không ghi. --no-validate để bỏ qua.
import subprocess, tempfile
schema = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(path))), "events_schema.js")
if not opt.get("--no-validate"):
    if not os.path.exists(schema):
        sys.exit("LỖI: không thấy %s để kiểm luật (thêm --no-validate nếu chắc chắn)" % schema)
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tf:
        json.dump(data, tf, ensure_ascii=False)
    js = "const r=require(process.argv[1]).validate(JSON.parse(require('fs').readFileSync(process.argv[2],'utf8')));" \
         "r.errors.forEach(e=>console.log(e));process.exit(r.errors.length?3:0)"
    res = subprocess.run(["node", "-e", js, schema, tf.name], capture_output=True, text=True)
    os.unlink(tf.name)
    if res.returncode != 0:
        sys.exit("LỖI: game sẽ TỪ CHỐI file này (events_schema.js) — KHÔNG ghi:\n" + (res.stdout or res.stderr)[:2000])
    print("kiểm luật events_schema.js: OK (%d sự kiện)" % len(data["events"]))
# 12/11: 7 lần ghi trong CÙNG một giây ⇒ cùng tên sao lưu ⇒ lần sau ghi đè bản gốc. Tên mang kind + số thứ tự,
# và KHÔNG bao giờ ghi đè file sao lưu đã có.
stamp = path + ".bak-" + time.strftime("%Y%m%d-%H%M%S") + "-k%d" % kind
bak, n = stamp, 1
while os.path.exists(bak):
    n += 1; bak = "%s-%d" % (stamp, n)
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
