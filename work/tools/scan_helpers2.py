"""Third pass: listeners that pass <param>.data (or <param>.data.X) into another function
(foo(data.data), gamePlayer.rander(data.data), this.show(data.data.list)). Resolve the function by
method name anywhere in client/src and collect first-level fields it reads from its argument.
Output: helper_paths2.json {cmd: {"via": fn, "prefix": [...], "fields": [...]}}"""
import json, os, re
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../client/src"))
files = {}
for dp, _, fs in os.walk(ROOT):
    for f in fs:
        if f.endswith(".js"):
            files[os.path.relpath(os.path.join(dp, f), ROOT)] = open(os.path.join(dp, f), encoding="utf8", errors="ignore").read()
alls = "\n".join(files.values())

def body_after(src, start):
    i, d = start, 1
    while d and i < len(src):
        d += (src[i] == "{") - (src[i] == "}"); i += 1
    return src[start:i]

defs = {}
for m in re.finditer(r"\b(\w+)\s*:\s*function\s*\(\s*(\w+)[^)]*\)\s*\{", alls):
    defs.setdefault(m.group(1), []).append((m.group(2), body_after(alls, m.end())))

LISTEN = re.compile(r"addListener\(\s*SVRCMD\.(\w+)\s*,\s*function\s*\(\s*\w+\s*,\s*(\w+)\s*\)\s*\{")
out = {}
for rel, src in files.items():
    for m in LISTEN.finditer(src):
        cmd, param = m.group(1), m.group(2)
        body = body_after(src, m.end())
        for cm in re.finditer(r"(?:\b[\w.]*\.)?(\w+)\(\s*%s\.data((?:\.\w+|\[\"\w+\"\])*)\s*[,)]" % re.escape(param), body):
            fn, prefix = cm.group(1), [a or b for a, b in re.findall(r"\.(\w+)|\[\"(\w+)\"\]", cm.group(2))]
            for argname, fbody in defs.get(fn, [])[:3]:
                fields = sorted(set(a or b for a, b in re.findall(r"\b%s(?:\.(\w+)|\[\"(\w+)\"\])" % re.escape(argname), fbody)))
                fields = [f for f in fields if f not in ("length", "hasOwnProperty")]
                if fields:
                    out.setdefault(cmd, []).append({"via": fn, "prefix": prefix, "fields": fields[:25]})
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "helper_paths2.json"), "w"), ensure_ascii=False, indent=1)
print("commands whose data goes through helpers:", len(out))
