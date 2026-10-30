"""Static scan: which server commands does the client send, which data fields does each
listener read, and which listeners show an error toast when data is missing.
Output: scan_report.json next to this file."""
import json, os, re, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../client/src"))
cmd_map = {}
for line in open(os.path.join(ROOT, "mainCtrl/Command.js"), encoding="utf8"):
    m = re.match(r'\s*(\w+)\s*:\s*"(\w+)"', line)
    if m:
        cmd_map[m.group(1)] = m.group(2)

sent, listeners = {}, {}
files = []
for dp, _, fs in os.walk(ROOT):
    for f in fs:
        if f.endswith(".js"):
            files.append(os.path.join(dp, f))
for p in files:
    src = open(p, encoding="utf8", errors="ignore").read()
    rel = os.path.relpath(p, ROOT)
    for m in re.finditer(r"sendPackage\(\s*SVRCMD\.(\w+)", src):
        sent.setdefault(m.group(1), set()).add(rel)
    for m in re.finditer(r"addListener\(\s*SVRCMD\.(\w+)\s*,\s*function\s*\([^)]*\)\s*\{", src):
        name = m.group(1)
        i = m.end(); depth = 1
        while depth and i < len(src):
            if src[i] == "{": depth += 1
            elif src[i] == "}": depth -= 1
            i += 1
        body = src[m.end():i]
        fields = sorted(set(re.findall(r"data\.data(?:\.(\w+)|\[\"(\w+)\"\])", body)))
        fields = sorted(set(a or b for a, b in fields))
        toast = bool(re.search(r"NumUnit\.prompts\(|LANSTR\.\w*fail", body))
        listeners.setdefault(name, []).append({"file": rel, "fields": fields, "toast_on_fail": toast, "body_len": len(body)})

report = []
for name in sorted(set(sent) | set(listeners)):
    report.append({
        "cmd": name,
        "sent_from": sorted(sent.get(name, [])),
        "listeners": listeners.get(name, []),
    })
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scan_report.json")
json.dump(report, open(out, "w"), ensure_ascii=False, indent=1)
print("commands:", len(report), "sent:", len(sent), "listened:", len(listeners), "->", out)
