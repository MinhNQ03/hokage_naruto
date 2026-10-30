"""Class 1 scan: rows a listener hands to a model (new Cls(row), obj.updateX(row), arr.push(row))
and the fields the model reads from them later. Output records_spec.json:
[{cmd, path: [...prefix with '*' for element], via, fields: [...]}]"""
import json, os, re
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../client/src"))
files = {}
for dp, _, fs in os.walk(ROOT):
    for f in fs:
        if f.endswith(".js"):
            files[os.path.relpath(os.path.join(dp, f), ROOT)] = open(os.path.join(dp, f), encoding="utf8", errors="ignore").read()
ALL = "\n".join(files.values())

def body_after(src, start):
    i, d = start, 1
    while d and i < len(src):
        d += (src[i] == "{") - (src[i] == "}"); i += 1
    return src[start:i]

def reads(argname, body):
    fs = set(a or b for a, b in re.findall(r"\b%s(?:\.([A-Za-z_]\w*)|\[\"(\w+)\"\])" % re.escape(argname), body))
    return fs - {"length", "hasOwnProperty", "toString"}

# class name -> ctor body + arg
classes = {}
for m in re.finditer(r"\b(?:var\s+)?(\w+)\s*=\s*[\w.]+\.extend\(\s*\{", ALL):
    cname = m.group(1)
    body = body_after(ALL, m.end())
    cm = re.search(r"\bctor\s*:\s*function\s*\(\s*(\w+)", body)
    if cm:
        cb = body_after(body, body.find("{", cm.end()) + 1)
        classes.setdefault(cname, (cm.group(1), cb, body))

methods = {}
for m in re.finditer(r"\b(\w+)\s*:\s*function\s*\(\s*(\w+)[^)]*\)\s*\{", ALL):
    methods.setdefault(m.group(1), []).append((m.group(2), body_after(ALL, m.end())))

def class_fields(cname):
    arg, cb, whole = classes[cname]
    fs = reads(arg, cb)
    # methods called with the same arg inside ctor (this.initUpdate(data))
    for mm in set(re.findall(r"this\.(\w+)\(\s*%s\s*[,)]" % re.escape(arg), cb)):
        for a, b in methods.get(mm, [])[:2]:
            fs |= reads(a, b)
    return fs

LISTEN = re.compile(r"addListener\(\s*SVRCMD\.(\w+)\s*,\s*function\s*\(\s*\w+\s*,\s*(\w+)\s*\)\s*\{")
specs = []
for rel, src in files.items():
    for m in LISTEN.finditer(src):
        cmd, p = m.group(1), m.group(2)
        body = body_after(src, m.end())
        # loop var bindings: for (var i in p.data.X) -> p.data.X[i]
        loops = dict((lv, coll) for lv, coll in re.findall(r"for\s*\(\s*var\s+(\w+)\s+in\s+(%s\.data[\w.\[\]\"]*)\)" % re.escape(p), body))
        def norm(expr):
            parts = []
            for a, b, c in re.findall(r"\.(\w+)|\[\"(\w+)\"\]|\[(\w+)\]", expr[len(p) + 5:]):
                if a or b: parts.append(a or b)
                elif c: parts.append("*")
            return parts
        for cm in re.finditer(r"new\s+(\w+)\(\s*(%s\.data[\w.\[\]\"]*)\s*[,)]" % re.escape(p), body):
            cls, expr = cm.group(1), cm.group(2)
            if cls in classes:
                specs.append({"cmd": cmd, "file": rel, "via": "new " + cls, "path": norm(expr), "fields": sorted(class_fields(cls))})
        for cm in re.finditer(r"(?:\b[\w.]+\.)(update\w*|rander|initUpdate|init\w*|setData)\(\s*(%s\.data[\w.\[\]\"]*)\s*[,)]" % re.escape(p), body):
            mname, expr = cm.group(1), cm.group(2)
            fs = set()
            for a, b in methods.get(mname, [])[:3]:
                fs |= reads(a, b)
            if fs:
                specs.append({"cmd": cmd, "file": rel, "via": mname, "path": norm(expr), "fields": sorted(fs)})
        # gameMap.someArr.push(row) -> fields read as this.someArr[i].field in Map.js
        for cm in re.finditer(r"gameMap\.(\w+)\.push\(\s*(%s\.data[\w.\[\]\"]*)\s*\)" % re.escape(p), body):
            arr, expr = cm.group(1), cm.group(2)
            fs = set(re.findall(r"this\.%s\[\w+\]\.(\w+)" % re.escape(arr), ALL)) | set(re.findall(r"gameMap\.%s\[\w+\]\.(\w+)" % re.escape(arr), ALL))
            if fs:
                specs.append({"cmd": cmd, "file": rel, "via": "gameMap." + arr, "path": norm(expr), "fields": sorted(fs)})
json.dump(specs, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "records_spec.json"), "w"), ensure_ascii=False, indent=1)
print("record handoffs:", len(specs))
for s in specs[:60]:
    print(s["cmd"], s["via"], "/".join(s["path"]), s["fields"][:12])
