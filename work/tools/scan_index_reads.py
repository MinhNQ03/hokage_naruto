"""Class 2 scan: unguarded index reads on server data inside listeners and the helpers they call:
<p>.data...[0].x  and  X[X.length - 1] where X comes from <p>.data. A read counts as guarded when the
150 chars before it test the same expression's length or truthiness. Output index_reads.json."""
import json, os, re
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../client/src"))
def body_after(src, start):
    i, d = start, 1
    while d and i < len(src):
        d += (src[i] == "{") - (src[i] == "}"); i += 1
    return src[start:i]
LISTEN = re.compile(r"addListener\(\s*SVRCMD\.(\w+)\s*,\s*function\s*\(\s*\w+\s*,\s*(\w+)\s*\)\s*\{")
out = []
for dp, _, fs in os.walk(ROOT):
    for f in fs:
        if not f.endswith(".js"):
            continue
        rel = os.path.relpath(os.path.join(dp, f), ROOT)
        src = open(os.path.join(dp, f), encoding="utf8", errors="ignore").read()
        for m in LISTEN.finditer(src):
            cmd, p = m.group(1), m.group(2)
            body = body_after(src, m.end())
            # local aliases: var list = p.data.X;
            aliases = {a: e for a, e in re.findall(r"var\s+(\w+)\s*=\s*(%s\.data[\w.\[\]\"]*)\s*;" % re.escape(p), body)}
            exprs = [r"%s\.data[\w.\[\]\"]*" % re.escape(p)] + [re.escape(a) for a in aliases]
            for ex in exprs:
                for im in re.finditer(r"(%s)\[0\]\s*[.\[]" % ex, body):
                    e = im.group(1); pre = body[max(0, im.start() - 150):im.start()]
                    guarded = (e + ".length") in pre or re.search(r"if\s*\(\s*!?\s*%s\s*[)&|]" % re.escape(e), pre) is not None
                    out.append({"cmd": cmd, "file": rel, "expr": e + "[0]", "source": aliases.get(e, e), "guarded": guarded})
                for im in re.finditer(r"(%s)\[\s*\1\.length\s*-\s*1\s*\]" % ex, body):
                    e = im.group(1); pre = body[max(0, im.start() - 150):im.start()]
                    guarded = (e + ".length") in pre
                    out.append({"cmd": cmd, "file": rel, "expr": e + "[last]", "source": aliases.get(e, e), "guarded": guarded})
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "index_reads.json"), "w"), indent=1)
un = [o for o in out if not o["guarded"]]
print("index reads:", len(out), "unguarded:", len(un))
for o in un: print(o["cmd"], o["file"], o["expr"], "<-", o["source"])
