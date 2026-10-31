#!/usr/bin/env python3
"""Baseline cho các bước data-shape của regress.sh.

regress.sh hiện có sẵn lỗi ở check_paths / check_helpers / check_guards (do mock chưa seed đủ).
Script này lưu danh sách vấn đề hiện tại vào regress_baseline.json (khoá ổn định), rồi mỗi lần
chạy regress chỉ FAIL khi có vấn đề MỚI (không nằm trong baseline). Vấn đề baseline đã hết thì
in "FIXED: ..." để nhắc chạy lại --update-baseline.

Usage:
  regress_baseline.py update            # ghi regress_baseline.json từ các JSON output hiện tại
  regress_baseline.py check <step>      # so 1 bước với baseline; exit 1 nếu có vấn đề mới

Nguồn JSON theo từng bước (do check script ghi ra mỗi lần chạy):
  check_paths    -> missing_data.json     [{cmd, problems:[{path,issue}...]} | {cmd, problem}]
  check_helpers  -> missing_helpers.json  [{cmd, issue, prefix, fields?}]
  check_guards   -> missing_guards.json   [{cmd, fields} | {cmd, issue}]
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BASELINE = os.path.join(HERE, "regress_baseline.json")

SOURCES = {
    "check_paths": "missing_data.json",
    "check_helpers": "missing_helpers.json",
    "check_guards": "missing_guards.json",
}


def load(path):
    try:
        with open(path, encoding="utf8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return []


def keys_paths(data):
    out = set()
    for r in data:
        cmd = r.get("cmd", "")
        if "problems" in r:
            for pr in r.get("problems", []):
                out.add("%s:%s:%s" % (cmd, pr.get("path", ""), pr.get("issue", "")))
        elif "problem" in r:  # e.g. "no reply"
            out.add("%s:%s" % (cmd, str(r["problem"]).replace(" ", "_")))
    return out


def keys_helpers(data):
    out = set()
    for r in data:
        cmd = r.get("cmd", "")
        prefix = str(r.get("prefix", ""))
        issue = r.get("issue", "")
        if issue == "field_missing":
            for f in r.get("fields", []):
                out.add("%s:%s:%s" % (cmd, prefix, f))
        else:
            out.add("%s:%s:%s" % (cmd, prefix, issue))
    return out


def keys_guards(data):
    out = set()
    for r in data:
        cmd = r.get("cmd", "")
        if r.get("issue") == "no_reply":
            out.add("%s:no_reply" % cmd)
        else:
            for f in r.get("fields", []):
                out.add("%s:%s" % (cmd, f))
    return out


DERIVE = {
    "check_paths": keys_paths,
    "check_helpers": keys_helpers,
    "check_guards": keys_guards,
}


def do_update():
    out = {}
    for step, fn in DERIVE.items():
        out[step] = sorted(fn(load(os.path.join(HERE, SOURCES[step]))))
    with open(BASELINE, "w", encoding="utf8") as f:
        json.dump(out, f, indent=1)
        f.write("\n")
    for step in DERIVE:
        print("%s: %d issue(s) captured" % (step, len(out[step])))
    print("baseline written: %s" % BASELINE)


def do_check(step):
    baseline = set()
    if os.path.exists(BASELINE):
        baseline = set(json.load(open(BASELINE, encoding="utf8")).get(step, []))
    cur = DERIVE[step](load(os.path.join(HERE, SOURCES[step])))
    new = sorted(cur - baseline)
    fixed = sorted(baseline - cur)
    print("%s: known=%d new=%d fixed=%d" % (step, len(cur & baseline), len(new), len(fixed)))
    for k in new:
        print("NEW: " + k)
    for k in fixed:
        print("FIXED: " + k)
    if fixed:
        print("note: vấn đề baseline đã hết — chạy lại regress.sh --update-baseline để cập nhật")
    return 1 if new else 0


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args or args[0] not in ("update", "check"):
        print(__doc__)
        sys.exit(2)
    if args[0] == "update":
        do_update()
        sys.exit(0)
    step = args[1] if len(args) > 1 else ""
    if step not in DERIVE:
        print("unknown step: %r" % step)
        sys.exit(2)
    sys.exit(do_check(step))
