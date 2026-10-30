"""Wider class 2 scan: instance fields filled from server data (this.f = x.data..., or
this.f.push(...) inside a loop over x.data...), then read as this.f[0].y / this.f[len-1] / this.f[this.f.length-1]
anywhere in the same file without a nearby length guard. Output index_reads2.json."""
import json, os, re
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../client/src"))
out = []
for dp, _, fs in os.walk(ROOT):
    for f in fs:
        if not f.endswith(".js"):
            continue
        rel = os.path.relpath(os.path.join(dp, f), ROOT)
        src = open(os.path.join(dp, f), encoding="utf8", errors="ignore").read()
        stored = {}
        for fld, e in re.findall(r"this\.(\w+)\s*=\s*(\w+\.data[\w.\[\]\"]*)\s*;", src):
            stored[fld] = e
        for loop in re.finditer(r"for\s*\(\s*var\s+\w+\s+in\s+(\w+\.data[\w.\[\]\"]*)\s*\)", src):
            seg = src[loop.end():loop.end() + 600]
            for fld in re.findall(r"this\.(\w+)\.push\(", seg):
                stored.setdefault(fld, loop.group(1) + " (pushed)")
        for fld, e in stored.items():
            pats = [r"this\.%s\[0\]\s*[.\[]" % fld, r"this\.%s\[\s*this\.%s\.length\s*-\s*1\s*\]" % (fld, fld), r"this\.%s\[\s*(\w*len\w*)\s*-\s*1\s*\]" % fld]
            for pat in pats:
                for im in re.finditer(pat, src):
                    pre = src[max(0, im.start() - 200):im.start()]
                    guarded = ("this.%s.length" % fld) in pre and re.search(r"(>|>=|!=|==)\s*0|length\s*\)|<=\s*0", pre) is not None
                    line = src.count("\n", 0, im.start()) + 1
                    out.append({"file": rel, "line": line, "field": fld, "source": e, "read": im.group(0)[:40], "guarded": guarded})
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "index_reads2.json"), "w"), indent=1)
un = [o for o in out if not o["guarded"]]
print("index reads on stored server data:", len(out), "unguarded:", len(un))
for o in un: print("%s:%d %s <- %s" % (o["file"], o["line"], o["read"], o["source"]))
