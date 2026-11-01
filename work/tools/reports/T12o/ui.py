#!/usr/bin/env python3
# J40B — điều khiển Chrome debug 9348 qua API của work/tools/player.js (click/Ui/shot/log thật).
#   python3 ui.py ui [lọc] | click X Y | shot PATH | log | type TEXT | key SEQ | wait MS
import sys, json, time, urllib.parse, urllib.request

BASE = "http://127.0.0.1:" + (sys.argv[1] if sys.argv[1].isdigit() else "9348")
argv = sys.argv[2:] if sys.argv[1].isdigit() else sys.argv[1:]
cmd = argv[0] if argv else "ui"


def get(path):
    return urllib.request.urlopen(BASE + path, timeout=30).read().decode()


def ev(js):
    return json.loads(get("/eval?js=" + urllib.parse.quote(js)))


if cmd == "click":
    print(get("/click?x=%s&y=%s" % (argv[1], argv[2])))
elif cmd == "type":
    print(get("/type?text=" + urllib.parse.quote(argv[1])))
elif cmd == "key":
    print(get("/key?seq=" + urllib.parse.quote(argv[1])))
elif cmd == "shot":
    print(get("/shot?path=" + urllib.parse.quote(argv[1])))
elif cmd == "log":
    print(get("/log"))
elif cmd == "reload":
    print(get("/reload"))
elif cmd == "wait":
    time.sleep(int(argv[1]) / 1000.0)
    print("ok")
elif cmd == "ui":
    q = argv[1] if len(argv) > 1 else ""
    nodes = json.loads(get("/ui?q=" + urllib.parse.quote(q))).get("nodes", [])
    for n in nodes:
        t = n.get("type") or ""
        tx = (n.get("text") or "").strip()
        if t in ("label", "button", "editbox") and tx:
            print("%s | %s | %s,%s | %sx%s" % (t, tx, n.get("x"), n.get("y"), n.get("w"), n.get("h")))
elif cmd == "eval":
    print(json.dumps(ev(argv[1]), ensure_ascii=False))
else:
    print("lệnh lạ: " + cmd)
