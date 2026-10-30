"""Find required fields guarded in listener conditions (silent no-op risk):
if (data.data && data.data.sign) / if (!data.data.items) / if (response.data.X ...). Includes helper
methods that receive the packet. Output guard_fields.json {cmd: [field paths]}"""
import json, os, re
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../client/src"))
def body_after(src, start):
    i, d = start, 1
    while d and i < len(src):
        d += (src[i] == "{") - (src[i] == "}"); i += 1
    return src[start:i]
LISTEN = re.compile(r"addListener\(\s*(?:SVRCMD\.(\w+)|(svrcmd_str|cmd))\s*,\s*function\s*\(\s*\w+\s*,\s*(\w+)\s*\)\s*\{")
out = {}
for dp, _, fs in os.walk(ROOT):
    for f in fs:
        if not f.endswith(".js"):
            continue
        src = open(os.path.join(dp, f), encoding="utf8", errors="ignore").read()
        for m in LISTEN.finditer(src):
            cmd = m.group(1) or ("?" + f)
            p = m.group(3)
            bodies = [(p, body_after(src, m.end()))]
            for h in set(re.findall(r"this\.(\w+)\(\s*%s\s*[,)]" % re.escape(p), bodies[0][1])):
                hm = re.search(r"\b%s\s*:\s*function\s*\(\s*(\w+)" % re.escape(h), src)
                if hm:
                    hb = src.find("{", hm.end())
                    bodies.append((hm.group(1), body_after(src, hb + 1)))
            for pn, b in bodies:
                for cond in re.findall(r"if\s*\(([^{;]*?)\)\s*(?:\{|return)", b):
                    for fm in re.finditer(r"%s\.data(?:\.(\w+)|\[\"(\w+)\"\])" % re.escape(pn), cond):
                        out.setdefault(cmd, set()).add(fm.group(1) or fm.group(2))
res = {k: sorted(v) for k, v in out.items()}
json.dump(res, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "guard_fields.json"), "w"), indent=1)
print("listeners with guarded fields:", len(res))
