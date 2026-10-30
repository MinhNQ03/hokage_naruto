"""Second-pass scan: listeners that hand the packet to a helper method (this.foo(response)) read
fields inside that helper, which scan_commands.py does not see. For each such listener, find the
helper body in the same file and extract data.data / <param>.data paths from it.
Output: helper_paths.json {cmd: [[path...], ...]}"""
import json, os, re
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../client/src"))
LISTEN = re.compile(r"addListener\(\s*(?:SVRCMD\.(\w+)|svrcmd_str|cmd)\s*,\s*function\s*\(\s*\w+\s*,\s*(\w+)\s*\)\s*\{")
out = {}
for dp, _, fs in os.walk(ROOT):
    for f in fs:
        if not f.endswith(".js"):
            continue
        src = open(os.path.join(dp, f), encoding="utf8", errors="ignore").read()
        for m in LISTEN.finditer(src):
            cmd, param = m.group(1) or "?" + f, m.group(2)
            i, depth = m.end(), 1
            while depth and i < len(src):
                depth += (src[i] == "{") - (src[i] == "}"); i += 1
            body = src[m.end():i]
            for h in set(re.findall(r"this\.(\w+)\(\s*%s\s*[,)]" % re.escape(param), body)):
                hm = re.search(r"\b%s\s*:\s*function\s*\(\s*(\w+)[^)]*\)\s*\{" % re.escape(h), src)
                if not hm:
                    continue
                hp = hm.group(1); j, d = hm.end(), 1
                while d and j < len(src):
                    d += (src[j] == "{") - (src[j] == "}"); j += 1
                hbody = src[hm.end():j]
                for pm in re.finditer(r"%s\.data((?:\.\w+|\[\"\w+\"\])+)" % re.escape(hp), hbody):
                    parts = [a or b for a, b in re.findall(r"\.(\w+)|\[\"(\w+)\"\]", pm.group(1))]
                    out.setdefault(cmd, set()).add(tuple(parts))
res = {k: sorted(list(v)) for k, v in out.items()}
json.dump(res, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "helper_paths.json"), "w"), indent=1)
print("listeners using helpers:", len(res))
for k, v in sorted(res.items()):
    print(k, ["/".join(p) for p in v][:8])
