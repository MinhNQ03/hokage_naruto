#!/usr/bin/env python3
"""
Quét TĨNH loại lỗi "riêng nền tảng" (T3q6): iOS (cocos2d-x 3.17.2 JSB SpiderMonkey) != Android
(WebView Chromium, T8a phương án A) != web. Quét `work/client/src` + `work/client/main.js`.

Nhóm quét (5 nhóm theo yêu cầu task):
  1. native_branch / ios_api  — cc.sys.isNative, cc.sys.os, OS_IOS/OS_ANDROID, jsb.*; nhánh chỉ
     có cho một nền tảng, nhánh web thiếu tương đương, API native không có trong binding JSB của
     app iOS (`work/client/script/*.jsc`, đọc bằng strings).
  2. date_string — new Date(<không phải số>): engine JS của iOS không parse "YYYY-MM-DD HH:mm:ss".
  3. sort_cmp   — .sort(cmp) với cmp trả boolean / không trả số âm-dương-0.
  4. asset_case — tên file tài nguyên/require khác hoa-thường so với đĩa (iOS phân biệt hoa thường).
  5. engine_api — setTimeout/setInterval, for-in trên mảng dựa vào thứ tự, API thiếu ở
     SpiderMonkey 52 (padStart, flat, replaceAll, lookbehind, named group...).

Output:
  work/tools/platform_report.json    (KHÔNG commit — sinh lại mỗi lần chạy, đã gitignore)
  stdout: bảng tóm tắt theo nhóm + danh sách mục HIGH/WARN

Baseline (commit): work/tools/platform_baseline.json = fingerprint các mục ĐÃ BIẾT. regress.sh
FAIL khi xuất hiện fingerprint MỚI (để loại lỗi này không quay lại ở chỗ mới).

Usage:
  python3 scan_platform.py                    # quét + so baseline (exit 1 nếu có mục mới)
  python3 scan_platform.py --update-baseline  # ghi baseline bằng kết quả hiện tại
  python3 scan_platform.py --verbose          # in cả mục INFO (mặc định chỉ đếm)
"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))          # work/
CLIENT = os.path.join(ROOT, "client")
SRC = os.path.join(CLIENT, "src")
MAIN = os.path.join(CLIENT, "main.js")
JSC_DIR = os.path.join(CLIENT, "script")                  # binding JSB của app iOS (.jsc)
REPORT = os.path.join(HERE, "platform_report.json")
BASELINE = os.path.join(HERE, "platform_baseline.json")

findings = []


def add(group, kind, severity, path, line, detail, fp_detail=None):
    """severity: HIGH (chắc chắn sai) | WARN (nghi ngờ, cần test máy thật) | INFO (ghi nhận)."""
    rel = os.path.relpath(path, CLIENT) if os.path.isabs(path) else path
    findings.append({
        "group": group,
        "kind": kind,
        "severity": severity,
        "file": rel,
        "line": line,
        "detail": detail,
        # fingerprint không chứa số dòng để baseline không lệch khi sửa file
        "fingerprint": "%s|%s|%s|%s" % (group, kind, rel, (fp_detail if fp_detail is not None else detail)[:160]),
    })


def js_files():
    out = []
    for dp, _dn, fs in os.walk(SRC):
        for f in sorted(fs):
            if f.endswith(".js"):
                out.append(os.path.join(dp, f))
    out.append(MAIN)
    return out


_READ_CACHE = {}
_CODE_CACHE = {}


def read(path):
    if path not in _READ_CACHE:
        with open(path, encoding="utf8", errors="ignore") as fh:
            _READ_CACHE[path] = fh.read()
    return _READ_CACHE[path]


def code_of(path):
    if path not in _CODE_CACHE:
        _CODE_CACHE[path] = strip_comments(read(path))
    return _CODE_CACHE[path]


def strip_comments(src):
    """Thay nội dung comment bằng khoảng trắng, giữ nguyên số dòng (để dò mã thật)."""
    out = []
    i, n = 0, len(src)
    state = None  # None | 'line' | 'block' | 'str' | 'dstr'
    while i < n:
        c = src[i]
        nx = src[i + 1] if i + 1 < n else ""
        if state is None:
            if c == "/" and nx == "/":
                state = "line"
                out.append("  ")
                i += 2
                continue
            if c == "/" and nx == "*":
                state = "block"
                out.append("  ")
                i += 2
                continue
            if c == "'":
                state = "str"
            elif c == '"':
                state = "dstr"
            out.append(c)
            i += 1
        elif state == "line":
            if c == "\n":
                state = None
                out.append(c)
            else:
                out.append(" ")
            i += 1
        elif state == "block":
            if c == "*" and nx == "/":
                state = None
                out.append("  ")
                i += 2
                continue
            out.append("\n" if c == "\n" else " ")
            i += 1
        else:  # trong chuỗi
            if c == "\\":
                out.append(c)
                if i + 1 < n:
                    out.append(src[i + 1])
                i += 2
                continue
            if (state == "str" and c == "'") or (state == "dstr" and c == '"'):
                state = None
            out.append(c)
            i += 1
    return "".join(out)


def line_of(src, pos):
    return src.count("\n", 0, pos) + 1


# ---------------------------------------------------------------- nhóm 1: nhánh native
NATIVE_RE = re.compile(
    r"cc\.sys\.isNative|cc\.sys\.os\b|cc\.sys\.(OS_IOS|OS_ANDROID|OS_WP8|OS_WIN32|OS_MAC|OS_LINUX)"
    r"|jsb\.[A-Za-z0-9_$]+(?:\.[A-Za-z0-9_$]+)*")
NATIVE_API_CHAIN = re.compile(r"(?:jsb|dgb)(?:\.[A-Za-z0-9_$]+)+")

# API/namespace native mà binding JSB thật của app iOS (work/client/script/*.jsc) không có.
# Chỉ áp dụng cho tên LỚP/NAMESPACE (không áp dụng tên method của object C++: những tên đó nằm
# trong binary, không nằm trong .jsc).


def find_ios_binary():
    """Binary của app iOS gốc (chỉ ĐỌC) để biết runtime native đăng ký API nào. Best-effort:
    ưu tiên env NINJA_IOS_BIN, rồi vài vị trí quen thuộc; không thấy thì trả None."""
    cands = []
    env = os.environ.get("NINJA_IOS_BIN")
    if env:
        cands.append(env)
    cands += glob.glob(os.path.join(ROOT, "ipa", "Payload", "*.app", "*"))
    cands += glob.glob("/home/*/Downloads/game ninja*/work/ipa/Payload/*.app/*")
    for c in cands:
        try:
            if os.path.isfile(c) and os.path.getsize(c) > 2 * 1024 * 1024:
                return c
        except OSError:
            continue
    return None


def ios_runtime_strings():
    """Chuỗi in được trong runtime iOS = class/API mà app native THẬT SỰ có:
    `script/*.jsc` (JS binding sinh tự động) + `strings` của binary (binding C++, vd
    js_dragonbones_Cocos2dxFactory_buildArmature). Chỉ dựa vào .jsc là KHÔNG đủ — bài học T3q6:
    kết luận "thiếu dgb.Cocos2dxFactory" từ .jsc là SAI, binary có 7 chuỗi nhắc tới nó.
    Trả (tập chuỗi, danh sách nguồn đã kiểm)."""
    out = set()
    srcs = []
    for p in glob.glob(os.path.join(JSC_DIR, "**", "*.jsc"), recursive=True):
        try:
            with open(p, "rb") as fh:
                data = fh.read()
        except OSError:
            continue
        for run in re.findall(rb"[ -~]{4,}", data):
            out.add(run.decode("latin1"))
    if srcs is not None:
        srcs.append("script/*.jsc (%d file)" % len(glob.glob(os.path.join(JSC_DIR, "**", "*.jsc"), recursive=True)))
    binary = find_ios_binary()
    if binary:
        try:
            with open(binary, "rb") as fh:
                data = fh.read()
            for run in re.findall(rb"[ -~]{4,}", data):
                out.add(run.decode("latin1"))
            srcs.append("binary %s" % binary)
        except OSError:
            pass
    return out, srcs


def enclosing_function_start(code, pos):
    m = None
    for m in re.finditer(r"\bfunction\b", code[:pos]):
        pass
    return m.start() if m else 0


def block_has_else(code, after_brace):
    """Sau khối {...} của if, có 'else' theo sau không?"""
    i = after_brace
    while i < len(code) and code[i] in " \t\r\n":
        i += 1
    return code.startswith("else", i)


def is_native_context(code, pos):
    """Vị trí pos có nằm trong hàm/branch native (isNative / cc.sys.os / OS_*) không."""
    st = enclosing_function_start(code, pos)
    return bool(re.search(r"isNative|cc\.sys\.os|OS_IOS|OS_ANDROID", code[st:pos]))


def enclosing_fn_name(code, pos):
    fm = re.findall(r"([A-Za-z0-9_$]+)\s*[:=]\s*function", code[:pos])
    return fm[-1] if fm else None


def ref_sites(name):
    """Mọi chỗ xuất hiện tên; trả [(path, line, is_definition, native_context)]."""
    out = []
    pat = re.compile(r"\b%s\b" % re.escape(name))
    for q in js_files():
        c = code_of(q)
        for m in pat.finditer(c):
            tail = c[m.end():m.end() + 24]
            is_def = bool(re.match(r"\s*[:=]\s*function", tail))
            out.append((q, line_of(c, m.start()), is_def, is_native_context(c, m.start())))
    return out


def match_brace(code, open_pos):
    depth = 0
    i = open_pos
    while i < len(code):
        if code[i] == "{":
            depth += 1
        elif code[i] == "}":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return len(code) - 1


def scan_native(runtime_strings, runtime_sources):
    for p in js_files():
        src = read(p)
        code = strip_comments(src)          # dò mã thật
        raw_lines = src.split("\n")
        per_file_os = set()
        for m in NATIVE_RE.finditer(code):
            tok = m.group(0)
            ln = line_of(code, m.start())
            raw = raw_lines[ln - 1].strip()[:150]
            start = max(code.rfind(";", 0, m.start()), code.rfind("{", 0, m.start()),
                        code.rfind("}", 0, m.start())) + 1
            if "isNative" in tok:
                kind = "isNative"
            elif tok.startswith("cc.sys.OS_"):
                kind = "os_branch"
                per_file_os.add(tok)
            elif tok == "cc.sys.os":
                kind = "os_branch"
            else:
                kind = "jsb_api"
            # nhánh if có else không (chỉ với điều kiện bắt đầu dòng if)
            extra = ""
            if tok in ("cc.sys.isNative",) or tok.startswith("cc.sys.OS_") or tok == "cc.sys.os":
                cond_start = code.rfind("if", 0, m.start())
                brace = code.find("{", m.end())
                if cond_start != -1 and brace != -1 and brace - m.end() < 120:
                    close = match_brace(code, brace)
                    if not block_has_else(code, close + 1):
                        extra = " [không có else → web không có nhánh tương đương]"
            if kind == "jsb_api":
                fn_start = enclosing_function_start(code, m.start())
                seg = code[max(0, fn_start - 80):m.start()]
                # guard hợp lệ: isNative (native vs web) hoặc cc.sys.os / OS_IOS / OS_ANDROID
                if not re.search(r"isNative|cc\.sys\.os|OS_IOS|OS_ANDROID", seg + code[start:m.end()]):
                    fname = "global"
                    fm = re.findall(r"([A-Za-z0-9_$]+)\s*[:=]\s*function", seg)
                    if fm:
                        fname = fm[-1]
                    sites = [s_ for s_ in ref_sites(fname) if not s_[2]] if fname != "global" else []
                    calls = len(sites)
                    web_reachable = False
                    for q_, _ln_, _d_, native_ in sites:
                        if native_:
                            continue
                        # chỗ gọi nằm trong hàm mà cả client không ai gọi → nhánh chết
                        parent = enclosing_fn_name(code_of(q_), code_of(q_).find(fname))
                        parent_sites = [x for x in ref_sites(parent) if not x[2]] if parent else []
                        if parent and parent != fname and not parent_sites:
                            continue
                        web_reachable = True
                        break
                    sev = "HIGH" if web_reachable else "INFO"
                    why = ("gọi từ nhánh KHÔNG guard → ReferenceError trên web" if web_reachable
                           else "chỉ gọi được từ nhánh native / code chết (không lỗi trên web)")
                    add("native_branch", "jsb_unguarded", sev, p, ln,
                        "%s gọi ngoài guard cc.sys.isNative/cc.sys.os (hàm %s, %d chỗ dùng): %s"
                        % (tok, fname, calls, why), tok + "@" + fname)
                continue
            # nhánh chỉ một nền tảng
            if kind == "os_branch" and "OS_" in tok:
                pass
            add("native_branch", kind, "INFO", p, ln, raw + extra, raw)
        # nhánh OS_* chỉ có một phía
        if per_file_os:
            has_ios = any("OS_IOS" in t for t in per_file_os)
            has_android = any("OS_ANDROID" in t for t in per_file_os)
            if has_ios != has_android:
                only = "iOS" if has_ios else "Android"
                add("native_branch", "os_one_side", "WARN", p, 0,
                    "chỉ có nhánh %s, thiếu nhánh nền tảng còn lại" % only, only)
        # API native không có trong binding JSB của app iOS
        for m in NATIVE_API_CHAIN.finditer(code):
            chain = m.group(0)
            parts = chain.split(".")
            if parts[0] != "dgb" or len(parts) < 2:
                continue
            cls = parts[1]
            ln = line_of(code, m.start())
            if cls in runtime_strings:
                add("native_branch", "ios_api_present", "INFO", p, ln,
                    "%s có trong runtime iOS (%s)" % (chain, ", ".join(runtime_sources)), chain)
                continue
            ctx = "\n".join(code.split("\n")[max(0, ln - 6):ln])
            if "typeof dgb" in ctx:
                # dùng sau feature-detect (typeof dgb / dgb.X trong điều kiện) = an toàn
                add("native_branch", "ios_api_guarded", "INFO", p, ln,
                    "%s có feature-detect (typeof dgb) trước khi dùng" % chain, chain)
                continue
            sev = "HIGH" if runtime_sources and "binary" in " ".join(runtime_sources) else "WARN"
            add("native_branch", "ios_api_missing", sev, p, ln,
                "%s — KHÔNG thấy dgb.%s trong runtime iOS đã kiểm (%s)%s"
                % (chain, cls, ", ".join(runtime_sources) or "chưa có nguồn",
                   "" if sev == "HIGH" else " — cần kiểm thêm binary app iOS"), chain)


# ---------------------------------------------------------------- nhóm 2: new Date(chuỗi)
DATE_RE = re.compile(r"new\s+Date\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)")
NUMERIC_HINTS = ("*1000", "* 1000", "getTime()", "getServerTime", "Date.now", "parseInt", "parseFloat",
                 "Number(", "+", "toNumber", "date", "time *", "* 1")


IDENT_RE = re.compile(r"[A-Za-z_$][\w$]*$")
NUMERIC_HINTS = ("*1000", "getTime()", "getServerTime", "Date.now", "parseInt", "parseFloat",
                 "Number(", "toDate(")


def assign_expr(code, pos, name):
    """Biểu thức được gán gần nhất cho `name` trong cùng hàm (để biết tham số có phải số)."""
    seg = code[enclosing_function_start(code, pos):pos]
    best = None
    for pat in (r"\bvar\s+%s\s*=\s*([^;]+);", r"(?<![\w$.])%s\s*=\s*([^;]+);"):
        for m in re.finditer(pat % re.escape(name), seg):
            best = m.group(1)
    return best


def looks_numeric(code, pos, expr, depth=2):
    tight = expr.replace(" ", "")
    if any(h in tight for h in NUMERIC_HINTS) or re.search(r"\d{10,}", tight):
        return True
    if depth > 0 and IDENT_RE.match(expr):
        nxt = assign_expr(code, pos, expr)
        if nxt:
            return looks_numeric(code, pos, nxt.strip(), depth - 1)
    return False


def scan_date():
    for p in js_files():
        src = read(p)
        code = strip_comments(src)
        for m in DATE_RE.finditer(code):
            arg = m.group(1).strip()
            ln = line_of(code, m.start())
            if not arg:
                continue                                    # new Date() → giờ hiện tại
            if enclosing_fn_name(code, m.start()) == "toDate":
                continue                                    # chính là helper parse an toàn
            if "," in arg:
                continue            # new Date(y, m-1, d[, h, mi, s]) — dựng theo thành phần, an toàn
            if re.fullmatch(r"\d+", arg):
                # số quá nhỏ là epoch giây → new Date() ra 1970
                if len(arg) < 12 and arg != "0":
                    add("date_string", "date_epoch_units", "WARN", p, ln,
                        "new Date(%s) — số < 1e12 là giây, thiếu *1000 (1970)" % arg, arg)
                continue
            if looks_numeric(code, m.start(), arg):
                continue
            add("date_string", "date_from_string", "WARN", p, ln,
                "new Date(%s) — nếu tham số là chuỗi 'YYYY-MM-DD HH:mm:ss' thì engine iOS "
                "(SpiderMonkey 52) trả Invalid Date; dùng NumUnit.toDate() (tách số)" % arg[:80],
                arg)
        for m in re.finditer(r"Date\.parse\s*\(", code):
            add("date_string", "Date_parse", "WARN", p, line_of(code, m.start()),
                "Date.parse(chuỗi) — cùng vấn đề parse chuỗi ngày", "Date.parse")


# ---------------------------------------------------------------- nhóm 3: sort comparator
SORT_RE = re.compile(r"\.sort\s*\(")


def block_of(code, open_paren):
    depth, i = 1, open_paren + 1
    while i < len(code) and depth:
        if code[i] == "(":
            depth += 1
        elif code[i] == ")":
            depth -= 1
        i += 1
    return code[open_paren + 1:i - 1], i


def named_comparator_body(code, name):
    # tên hàm phải khớp (không để group tuỳ chọn, nếu không sẽ bắt nhầm function khác trong file)
    pat = re.compile(r"%s\s*[:=]\s*function\s*\(\s*\w+\s*,\s*\w+\s*\)\s*\{" % re.escape(name))
    m = pat.search(code)
    if not m:
        return None
    open_pos = code.find("{", m.end() - 1)
    return code[open_pos + 1:match_brace(code, open_pos)]


def comparator_returns(body):
    rets = []
    for m in re.finditer(r"\breturn\b([^;]*);", body):
        rets.append(m.group(1).strip())
    return rets


BOOL_RET = re.compile(r"^[\w$.\[\]()'\"]+\s*(?:===|!==|==|!=|>=|<=|>|<)\s*[\w$.\[\]()'\"]+\s*$")


def scan_sort():
    for p in js_files():
        src = read(p)
        code = strip_comments(src)
        for m in SORT_RE.finditer(code):
            body, _end = block_of(code, m.end() - 1)
            ln = line_of(code, m.start())
            body = body.strip()
            cmpname = None
            if not body.startswith("function"):
                cmpname = body.lstrip("(")
                body2 = named_comparator_body(code, body.split(")")[-1] if "this." in body else body)
                if body.startswith("this."):
                    body2 = named_comparator_body(code, body[len("this."):].strip())
                if body2 is None:
                    continue                             # không tìm được thân hàm → bỏ qua
                body = body2
            rets = comparator_returns(body)
            if not rets:
                continue
            bools = [r for r in rets if BOOL_RET.match(r)]
            flat = re.sub(r"\s+", " ", body)[:120]
            # tên hàm bao ngoài để 2 comparator giống nhau trong cùng file vẫn là 2 mục riêng
            owner = re.findall(r"([A-Za-z0-9_$.]+)\s*[:=]\s*function", code[:m.start()])
            owner = owner[-1] if owner else "?"
            if bools:
                add("sort_cmp", "cmp_boolean", "HIGH", p, ln,
                    "cmp trả boolean (%s) → true/false ép thành 1/0, thứ tự phụ thuộc engine" % bools[0][:60],
                    owner + "::" + flat)
                continue
            # chỉ trả ±1 (không bao giờ 0): thứ tự phần tử bằng nhau phụ thuộc engine
            vals = set()
            for r in rets:
                if re.fullmatch(r"-?1|0", r):
                    vals.add(r)
                elif re.search(r"\?\s*-?1\s*:\s*-?1", r):
                    vals.add("1")
            if vals and "0" not in vals:
                add("sort_cmp", "cmp_no_zero", "INFO", p, ln,
                    "cmp không bao giờ trả 0 → thứ tự các phần tử bằng nhau do engine quyết định",
                    owner + "::" + flat)


# ---------------------------------------------------------------- nhóm 4: hoa/thường tên file
ASSET_REF = re.compile(
    r"""["']((?:res|res_vn|res_common)/[A-Za-z0-9_./\-]+?\.(?:png|plist|json|jpg|jpeg|mp3|ogg|wav|fnt|txt|ccz|manifest|pvr|ttf))["']""")
DYN_REF = re.compile(r"""["']((?:res|res_vn|res_common)/[A-Za-z0-9_/\-]*/)["']\s*\+""")


def disk_index():
    exact, lower = set(), {}
    for d in ("res", "res_vn", "res_common"):
        base = os.path.join(CLIENT, d)
        if not os.path.isdir(base):
            continue
        for dp, dn, fs in os.walk(base, followlinks=False):
            for f in fs:
                rel = os.path.relpath(os.path.join(dp, f), CLIENT).replace(os.sep, "/")
                exact.add(rel)
                lower.setdefault(rel.lower(), rel)
    # file JS (Files.js + cc.loader.loadJs)
    for dp, dn, fs in os.walk(SRC):
        for f in fs:
            if f.endswith(".js"):
                rel = os.path.relpath(os.path.join(dp, f), CLIENT).replace(os.sep, "/")
                exact.add(rel)
                lower.setdefault(rel.lower(), rel)
    return exact, lower


def scan_assets():
    exact, lower = disk_index()
    refs = {}
    for p in js_files():
        src = read(p)
        for m in ASSET_REF.finditer(src):
            refs.setdefault(m.group(1), []).append((p, line_of(src, m.start())))
        for m in DYN_REF.finditer(src):
            d = m.group(1)
            ln = line_of(src, m.start())
            probe = d.rstrip("/")
            if not os.path.isdir(os.path.join(CLIENT, probe)) and probe.lower() in lower:
                add("asset_case", "dir_case", "HIGH", p, ln,
                    "thư mục %s khác hoa/thường so với đĩa (%s)" % (probe, lower[probe.lower()]), probe)
    for ref, locs in sorted(refs.items()):
        if ref in exact:
            continue
        if ref.lower() in lower:
            p, ln = locs[0]
            add("asset_case", "file_case", "HIGH", p, ln,
                "%s trên đĩa là %s (iOS phân biệt hoa/thường → load fail)" % (ref, lower[ref.lower()]), ref)
        else:
            p, ln = locs[0]
            add("asset_case", "file_missing", "INFO", p, ln,
                "%s không có trên đĩa (%d chỗ dùng)" % (ref, len(locs)), ref)
    # 72 tài nguyên đa ngữ trong res/resourceH5.json: web đổi "res/" → "res_<lang>/" (resource.js:17)
    # còn native đọc thẳng "res/" → phải có ĐÚNG hoa/thường ở CẢ HAI, nếu không web 404 / iOS OK.
    h5_file = os.path.join(CLIENT, "res", "resourceH5.json")
    if os.path.exists(h5_file):
        try:
            with open(h5_file, encoding="utf8") as fh:
                lang_list = json.load(fh)
        except ValueError:
            lang_list = []
        for ref in lang_list:
            if not isinstance(ref, str) or not ref.startswith("res/"):
                continue
            alt = "res_vn/" + ref[4:]
            if alt in exact:
                continue
            if alt.lower() in lower:
                add("asset_case", "lang_file_case", "HIGH", h5_file, 0,
                    "%s và %s khác hoa/thường" % (ref, lower[alt.lower()]), ref)
            else:
                add("asset_case", "lang_file_missing", "HIGH", h5_file, 0,
                    "%s chỉ có bản res/, thiếu ở res_vn/ (web đổi sang res_vn/)" % ref, ref)

    # danh sách jsFiles nạp lúc boot (cc.loader.loadJs) — cũng phân biệt hoa/thường
    files_js = os.path.join(SRC, "Files.js")
    if os.path.exists(files_js):
        src = read(files_js)
        for m in re.finditer(r"""["']([^"']+\.js)["']""", src):
            ref = m.group(1)
            ln = line_of(src, m.start())
            if ref in exact:
                continue
            if ref.lower() in lower:
                add("asset_case", "js_file_case", "HIGH", files_js, ln,
                    "%s trên đĩa là %s" % (ref, lower[ref.lower()]), ref)
            else:
                add("asset_case", "js_file_missing", "HIGH", files_js, ln,
                    "jsFiles có %s nhưng không có trên đĩa → boot fail" % ref, ref)


# ---------------------------------------------------------------- nhóm 5: engine API
ES_TOO_NEW = {
    # API thêm SAU SpiderMonkey 52 (FF 52 = ES2017) → ReferenceError/TypeError trên iOS
    "flat": "Array.prototype.flat (ES2019)",
    "flatMap": "Array.prototype.flatMap (ES2019)",
    "replaceAll": "String.prototype.replaceAll (ES2021)",
    "Object.fromEntries": "Object.fromEntries (ES2019)",
    "matchAll": "String.prototype.matchAll (ES2020)",
    "trimStart": "trimStart (ES2019; dùng trimLeft)",
    "trimEnd": "trimEnd (ES2019; dùng trimRight)",
    "at": "Array.prototype.at (ES2022)",
}
# API ES2017: SpiderMonkey 52 (FF52) CÓ (padStart/includes từ FF48), nhưng JSB của một số bản
# native cũ hơn thì không — vẫn liệt kê để rà khi thêm code mới.
ES2017_NOTE = ["padStart", "padEnd", "startsWith", "endsWith", "Object.values", "Object.entries"]

REGEX_TOO_NEW = {
    r"\(\?<=": "regex lookbehind (ES2018) — SpiderMonkey 52 KHÔNG có",
    r"\(\?<!": "regex lookbehind phủ định (ES2018)",
    r"\(\?<[A-Za-z_$]": "regex named group (ES2018)",
    r"\\p\{": "regex unicode property escape (ES2018)",
    r"\\k<": "regex named backreference (ES2018)",
}


def scan_engine():
    for p in js_files():
        src = read(p)
        code = strip_comments(src)
        # (a) timer
        for m in re.finditer(r"\bset(?:Timeout|Interval)\s*\(", code):
            ln = line_of(code, m.start())
            add("engine_api", "timer", "INFO", p, ln,
                "%s — trên native JSB timer chạy theo scheduler của engine (khác web); ưu tiên "
                "scheduleOnce/this.schedule" % m.group(0)[:11], m.group(0)[:11])
        # (b) for-in có sửa chính object đang duyệt
        for m in re.finditer(r"for\s*\(\s*var\s+(\w+)\s+in\s+([\w$.]+)\s*\)", code):
            var, obj = m.group(1), m.group(2)
            brace = code.find("{", m.end())
            if brace == -1:
                continue
            body = code[brace + 1:match_brace(code, brace)]
            if re.search(r"(?<![\w$.])%s\.(splice|sort|reverse|shift|unshift)\s*\(" % re.escape(obj), body) \
                    or re.search(r"\bdelete\s+%s\s*\[" % re.escape(obj), body):
                add("engine_api", "forin_mutate", "WARN", p, line_of(code, m.start()),
                    "for-in %s đồng thời sửa %s → số vòng lặp/thứ tự phụ thuộc engine" % (var, obj),
                    obj + ":" + var)
        # (c) API quá mới so với SpiderMonkey 52
        for name, desc in ES_TOO_NEW.items():
            for m in re.finditer(r"\.%s\s*\(" % re.escape(name), code):
                add("engine_api", "api_too_new", "HIGH", p, line_of(code, m.start()), desc, name)
        for name in ES2017_NOTE:
            pat = (r"%s\s*\(" % re.escape(name)) if "." in name else (r"\.%s\s*\(" % re.escape(name))
            for m in re.finditer(pat, code):
                add("engine_api", "api_es2017", "INFO", p, line_of(code, m.start()),
                    "%s (ES2017) — SpiderMonkey 52 có, JSB cũ hơn có thể không" % name, name)
        for m in re.finditer(r"Object\.fromEntries", code):
            add("engine_api", "api_too_new", "HIGH", p, line_of(code, m.start()),
                "Object.fromEntries (ES2019)", "Object.fromEntries")
        for m in re.finditer(r"\?\?|\?\.[A-Za-z_$]", code):
            add("engine_api", "api_too_new", "HIGH", p, line_of(code, m.start()),
                "optional chaining / nullish coalescing (ES2020)", m.group(0))
        # (d) regex quá mới
        for pat, desc in REGEX_TOO_NEW.items():
            for m in re.finditer(pat, src):
                add("engine_api", "regex_too_new", "HIGH", p, line_of(src, m.start()), desc, pat)
        # (e) for-in trên Object.keys(...).sort() — thứ tự do sort quyết định (ổn) / for-in trên
        #     object có key số: cùng thứ tự ở mọi engine → không báo.


def main():
    verbose = "--verbose" in sys.argv
    runtime_strings, runtime_sources = ios_runtime_strings()
    scan_native(runtime_strings, runtime_sources)
    scan_date()
    scan_sort()
    scan_assets()
    scan_engine()

    # KHÔNG gộp trùng khi liệt kê: fingerprint chỉ dùng cho baseline, còn danh sách phải đủ
    # từng file:dòng (yêu cầu của task), kể cả khi nhiều dòng có nội dung giống nhau.
    items = sorted(findings, key=lambda f: (f["group"], f["kind"], f["file"], f["line"]))

    # baseline
    known = set()
    if os.path.exists(BASELINE):
        try:
            with open(BASELINE, encoding="utf8") as fh:
                known = set(json.load(fh).get("fingerprints", []))
        except (OSError, ValueError):
            known = set()
    new, seen_fp = [], set()
    for f in items:
        if f["fingerprint"] in known or f["fingerprint"] in seen_fp:
            continue
        seen_fp.add(f["fingerprint"])
        new.append(f)
    fixed = sorted(known - {f["fingerprint"] for f in items})

    if "--update-baseline" in sys.argv:
        with open(BASELINE, "w", encoding="utf8") as fh:
            json.dump({"note": "fingerprint các mục đã biết của scan_platform.py; regress.sh FAIL khi "
                               "xuất hiện mục mới", "fingerprints": sorted({f["fingerprint"] for f in items})},
                      fh, ensure_ascii=False, indent=1)

    with open(REPORT, "w", encoding="utf8") as fh:
        json.dump({"generated_by": "work/tools/scan_platform.py", "client": "work/client",
                   "ios_runtime_sources": runtime_sources,
                   "total": len(items), "new": len(new),
                   "by_group": {g: sum(1 for f in items if f["group"] == g)
                                for g in sorted({f["group"] for f in items})},
                   "findings": items, "new_fingerprints": [f["fingerprint"] for f in new]},
                  fh, ensure_ascii=False, indent=1)

    # ---- bảng tóm tắt ----
    print("platform scan: %d mục (%d HIGH, %d WARN, %d INFO) — baseline %d, mới %d"
          % (len(items), sum(1 for f in items if f["severity"] == "HIGH"),
             sum(1 for f in items if f["severity"] == "WARN"),
             sum(1 for f in items if f["severity"] == "INFO"), len(known), len(new)))
    print("%-14s %-18s %5s %5s %5s" % ("NHÓM", "LOẠI", "HIGH", "WARN", "INFO"))
    for g in sorted({f["group"] for f in items}):
        kinds = sorted({f["kind"] for f in items if f["group"] == g})
        for i, k in enumerate(kinds):
            sub = [f for f in items if f["group"] == g and f["kind"] == k]
            print("%-14s %-18s %5d %5d %5d" % (g if i == 0 else "", k,
                                               sum(1 for f in sub if f["severity"] == "HIGH"),
                                               sum(1 for f in sub if f["severity"] == "WARN"),
                                               sum(1 for f in sub if f["severity"] == "INFO")))
    shown = 0
    for f in items:
        if f["severity"] == "INFO" and not verbose:
            continue
        shown += 1
        print("%-4s %-14s %-16s %s:%s  %s" % (f["severity"], f["group"], f["kind"],
                                              f["file"], f["line"], f["detail"]))
    if not new:
        print("OK: không có mục mới so với baseline (%s)" % os.path.relpath(BASELINE, HERE))
    else:
        print("MỚI %d mục (chưa có trong baseline):" % len(new))
        for f in new[:40]:
            print("  NEW %s:%s  %s" % (f["file"], f["line"], f["detail"]))
    for fp in fixed[:20]:
        print("FIXED (đã hết, chạy --update-baseline): %s" % fp)
    print("JSON: %s" % os.path.relpath(REPORT, HERE))
    if "--update-baseline" in sys.argv:
        return 0
    return 1 if new else 0


if __name__ == "__main__":
    sys.exit(main())
