#!/usr/bin/env python3
"""Quét chuỗi tiếng Trung NGƯỜI CHƠI THẤY ĐƯỢC trong client (#110).

Ba tầng:
  1. `work/client/res/language/vn.json` — mọi label UI lấy từ đây; giá trị có chữ Hán = FAIL.
  2. `work/client/src/**/*.js` — literal chữ Hán KHÔNG nằm trong comment và KHÔNG phải log debug
     (`cc.log`/`console.*`): đây là chữ có thể vẽ lên màn hình hoặc nhét vào prompt = FAIL.
  3. Ảnh nhãn có sẵn chữ Hán trong atlas (không đọc được bằng máy): kiểm các frame nhãn đã biết
     (`LandingRes.sure_txt` = "确认密码") — còn dùng `LandingRes.<frame>` làm nhãn = FAIL.

Dùng: python3 work/tools/scan_chinese.py [--json=đường-dẫn]   (exit 1 khi có mục mới)
Baseline: work/tools/chinese_baseline.json (mục đã biết, có lý do) — mục MỚI = exit 1.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # work/
CLIENT = os.path.join(ROOT, "client")
SRC = os.path.join(CLIENT, "src")
LANG = os.path.join(CLIENT, "res", "language", "vn.json")
BASELINE = os.path.join(ROOT, "tools", "chinese_baseline.json")

HAN = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")
# Ảnh nhãn trong atlas đã biết có chữ Hán, client phải vẽ label LANSTR thay vì dùng ảnh.
IMAGE_LABEL_FRAMES = {"sure_txt": "确认密码 (xác nhận mật khẩu)"}

SKIP_LINE = re.compile(r"\b(cc\.log|console\.(log|warn|error|info)|cc\.assert)\s*\(")


def strip_comments(text):
    """Bỏ comment /* */ và // (giữ nguyên số dòng để báo lỗi)."""
    out = []
    i, n = 0, len(text)
    in_block = False
    in_line = False
    in_str = None
    while i < n:
        c = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if in_line:
            if c == "\n":
                in_line = False
                out.append(c)
            else:
                out.append(" ")
            i += 1
            continue
        if in_block:
            if c == "*" and nxt == "/":
                in_block = False
                out.append("  ")
                i += 2
                continue
            out.append("\n" if c == "\n" else " ")
            i += 1
            continue
        if in_str:
            out.append(c)
            if c == "\\" and nxt:
                out.append(nxt)
                i += 2
                continue
            if c == in_str:
                in_str = None
            i += 1
            continue
        if c in "\"'":
            in_str = c
            out.append(c)
            i += 1
            continue
        if c == "/" and nxt == "*":
            in_block = True
            out.append("  ")
            i += 2
            continue
        if c == "/" and nxt == "/":
            in_line = True
            out.append("  ")
            i += 2
            continue
        out.append(c)
        i += 1
    return "".join(out)


LOG_CALL = re.compile(r"\b(cc\.log|console\.(log|warn|error|info|debug)|cc\.assert|console\.time)\s*\(")


def log_lines(clean_text):
    """Tập số dòng thuộc một lời gọi log/assert (cân ngoặc) — chuỗi trong đó không hiện lên màn hình."""
    out = set()
    for m in LOG_CALL.finditer(clean_text):
        i = m.end() - 1
        depth = 0
        line = clean_text.count("\n", 0, i) + 1
        start_line = line
        while i < len(clean_text):
            c = clean_text[i]
            if c == "\n":
                line += 1
            elif c == "(":
                depth += 1
            elif c == ")":
                depth -= 1
                if depth == 0:
                    for ln in range(start_line, line + 1):
                        out.add(ln)
                    break
            i += 1
    return out


def findings():
    out = []
    if os.path.exists(LANG):
        data = json.load(open(LANG, encoding="utf8"))
        for k, v in data.items():
            if isinstance(v, str) and HAN.search(v):
                out.append({"kind": "lang", "where": "res/language/vn.json", "key": k, "text": v})
    for base, _dirs, files in os.walk(SRC):
        for f in files:
            if not f.endswith(".js"):
                continue
            path = os.path.join(base, f)
            rel = os.path.relpath(path, CLIENT)
            text = open(path, encoding="utf8", errors="replace").read()
            raw = text.split("\n")
            clean_text = strip_comments(text)
            logs = log_lines(clean_text)
            for i, line in enumerate(clean_text.split("\n")):
                if not HAN.search(line):
                    continue
                if (i + 1) in logs:
                    continue        # chuỗi debug của engine, không hiện lên màn hình
                out.append({"kind": "src", "where": rel, "line": i + 1, "text": raw[i].strip()[:200]})
    # Ảnh nhãn: còn dùng frame có chữ Hán trong code = FAIL
    for frame, what in IMAGE_LABEL_FRAMES.items():
        pat = re.compile(r"LandingRes\." + re.escape(frame) + r"\b")
        for base, _dirs, files in os.walk(SRC):
            for f in files:
                if not f.endswith(".js"):
                    continue
                path = os.path.join(base, f)
                rel = os.path.relpath(path, CLIENT)
                for i, line in enumerate(open(path, encoding="utf8", errors="replace").read().split("\n")):
                    if pat.search(strip_comments(line)):
                        out.append({"kind": "image", "where": rel, "line": i + 1, "text": frame + " = " + what})
    return out


def key_of(item):
    if item["kind"] == "lang":
        return "lang:" + item["key"]
    return item["kind"] + ":" + item["where"] + ":" + str(item.get("line", 0))


def main():
    js = None
    for a in sys.argv[1:]:
        if a.startswith("--json="):
            js = a.split("=", 1)[1]
    items = findings()
    baseline = {}
    if os.path.exists(BASELINE):
        baseline = json.load(open(BASELINE, encoding="utf8"))
    base_keys = set(baseline.get("allow", {}).keys())
    new = [i for i in items if key_of(i) not in base_keys]
    gone = [k for k in base_keys if k not in {key_of(i) for i in items}]
    print("# %d mục (%d đã có trong baseline, %d MỚI)" % (len(items), len(items) - len(new), len(new)))
    for i in new:
        print("  MỚI  %s:%s  %s" % (i["where"], i.get("line", i.get("key", "")), i["text"]))
    for k in gone:
        print("  FIXED (xoá khỏi baseline): " + k)
    if js:
        json.dump(items, open(js, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    return 1 if new else 0


if __name__ == "__main__":
    sys.exit(main())
