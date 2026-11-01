#!/usr/bin/env python3
"""Đổi MÃ ĐỊNH DANH APP của gói đã build, không cần apktool:

  app_id.py axml  <AndroidManifest.xml> <mã mới> <mã cũ>   # package name (AXML nhị phân)
  app_id.py plist <thư mục Payload/*.app> <mã mới> <mã cũ>  # CFBundleIdentifier + mọi plist trong bundle

Android (J43): chỉ đổi thuộc tính package của <manifest>; KHÔNG đổi tên class Java (tên class tuyệt đối như
`org.cocos2dx.javascript.StartActivity` giữ nguyên — dex không đổi), tên class TƯƠNG ĐỐI (".Foo") được ghi
thành tuyệt đối theo mã CŨ để vẫn trỏ đúng class cũ. `android:authorities` của provider đổi tiền tố theo mã
mới để không trùng app gốc (Android từ chối cài nếu 2 app cùng authority).

iOS (J43): Info.plist chính có CFBundleIdentifier = mã mới; plist trong PlugIns/*.appex phải mang tiền tố mã
mới; URL scheme / keychain group / entitlements (và mọi plist khác trong bundle) tham chiếu mã cũ thì đổi theo.

Chuỗi trong string pool được dựng lại cả chunk nên mã mới ĐƯỢC DÀI HƠN mã cũ (không ghi đè tại chỗ).
"""
import os
import plistlib
import re
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arsc_strings import read_pool, build_pool  # noqa: E402

CHUNK_XML_START_ELEMENT = 0x0102
TYPE_STRING = 0x03
# Phần tử mà android:name là tên CLASS Java (dex không đổi ⇒ không đổi tên class).
CLASS_ELEMENTS = {"application", "activity", "activity-alias", "service", "receiver", "provider", "instrumentation"}
CLASS_ATTRS = {"name", "targetActivity", "parentActivityName", "backupAgent", "manageSpaceActivity"}


def elements(data):
    """Sinh (tên phần tử, [(tên thuộc tính, rawValue, dataType, data)]) cho mọi START_ELEMENT."""
    strs = read_pool(data, struct.unpack_from("<H", data, 2)[0])["strs"]
    off, n = struct.unpack_from("<H", data, 2)[0], len(data)
    while off + 8 <= n:
        ctype, _hsize, csize = struct.unpack_from("<HHI", data, off)
        if csize < 8:
            break
        if ctype == CHUNK_XML_START_ELEMENT:
            name_i = struct.unpack_from("<I", data, off + 20)[0]
            a_start, a_size, a_count = struct.unpack_from("<HHH", data, off + 24)
            attrs = []
            for i in range(a_count):
                ao = off + 16 + a_start + i * a_size
                aname, rawv = struct.unpack_from("<II", data, ao + 4)
                _size, _res0, dtype, ddata = struct.unpack_from("<HBBI", data, ao + 12)
                attrs.append((strs[aname], rawv, dtype, ddata))
            yield strs[name_i], attrs
        off += csize


def fix_authorities(value, old, new):
    """Đổi tiền tố mã cũ trong danh sách authority (cách nhau ';'); authority khác thì để nguyên."""
    parts = []
    for a in value.split(";"):
        s = a.strip()
        if s == old:
            s = new
        elif s.startswith(old + "."):
            s = new + s[len(old):]
        parts.append(s)
    return ";".join(parts)


def axml(path, new, old):
    data = open(path, "rb").read()
    if struct.unpack_from("<H", data, 0)[0] != 0x0003:
        sys.exit("%s không phải AndroidManifest.xml nhị phân (AXML)" % path)
    pool_off = struct.unpack_from("<H", data, 2)[0]
    p = read_pool(data, pool_off)
    strs = p["strs"]
    repl = {}   # chỉ số chuỗi trong pool → chuỗi mới
    used = set()  # chuỗi đang được một thuộc tính dùng
    n_pkg = n_auth = n_cls = 0
    for ename, attrs in elements(data):
        for aname, _rawv, dtype, ddata in attrs:
            if dtype != TYPE_STRING:
                continue
            used.add(ddata)
            v = strs[ddata]
            if ename == "manifest" and aname == "package":
                repl[ddata] = new
                n_pkg += 1
            elif aname == "authorities":
                nv = fix_authorities(v, old, new)
                if nv != v:
                    repl[ddata] = nv
                    n_auth += 1
            elif ename in CLASS_ELEMENTS and aname in CLASS_ATTRS:
                if v.startswith(".") or "." not in v:
                    repl[ddata] = old + ("" if v.startswith(".") else ".") + v   # giữ đúng class cũ
                    n_cls += 1
    # Chuỗi MỒ CÔI còn sót trong pool (không phần tử nào dùng) mà mang mã cũ: đổi cho sạch gói.
    for i, s in enumerate(strs):
        if i not in repl and i not in used and old in s:
            repl[i] = _replace_id(s, old, new)
    if not n_pkg:
        sys.exit("%s: không thấy thuộc tính package của <manifest>" % path)
    for i, v in repl.items():
        strs[i] = v
    out = bytearray(data[:pool_off]) + build_pool(p) + data[pool_off + p["csz"]:]
    struct.pack_into("<I", out, 4, len(out))

    # tự kiểm: đọc lại bằng chính bộ đọc AXML, package/authorities phải đúng, không còn mã cũ.
    q = read_pool(bytes(out), pool_off)["strs"]
    seen = {}
    for ename, attrs in elements(bytes(out)):
        for aname, _rawv, dtype, ddata in attrs:
            if dtype == TYPE_STRING:
                seen[(ename, aname)] = q[ddata]
    got = seen.get(("manifest", "package"))
    if got != new:
        sys.exit("tự kiểm FAIL: package = %r (mong đợi %r)" % (got, new))
    for (ename, aname), v in seen.items():
        if aname == "authorities" and (v == old or v.startswith(old + ".")):
            sys.exit("tự kiểm FAIL: authority còn mã cũ: %s" % v)
    if old.encode() in bytes(out) or old.encode("utf-16-le") in bytes(out):
        sys.exit("tự kiểm FAIL: AndroidManifest.xml còn mã cũ %s" % old)
    open(path, "wb").write(bytes(out))
    print("AndroidManifest.xml: package %s → %s; %d authority, %d class tương đối → tuyệt đối theo mã cũ"
          % (old, new, n_auth, n_cls))


def _replace_id(v, old, new):
    return re.sub(re.escape(old) + r"(?![0-9A-Za-z_])", new, v) if isinstance(v, str) else v


def _walk_strings(obj, old, new):
    if isinstance(obj, dict):
        for k, v in obj.items():
            obj[k] = _walk_strings(v, old, new)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            obj[i] = _walk_strings(v, old, new)
    elif isinstance(obj, str):
        return _replace_id(obj, old, new)
    return obj


def _plist_paths(root):
    main = os.path.join(root, "Info.plist")
    out = [main] if os.path.isfile(main) else []
    for dp, _dn, fs in os.walk(root):
        for f in fs:
            if f.endswith((".entitlements", ".xcent")) or (f == "Info.plist" and os.path.join(dp, f) != main):
                out.append(os.path.join(dp, f))
    return out


def plist(root, new, old):
    main = os.path.join(root, "Info.plist")
    if not os.path.isfile(main):
        sys.exit("%s: không thấy Info.plist" % root)
    # Thư mục .appex: bundle id của extension PHẢI có tiền tố bundle id của app chứa nó.
    appex = [p for p in _plist_paths(root) if p.endswith(".appex/Info.plist")]
    touched = 0
    for path in _plist_paths(root):
        raw = open(path, "rb").read()
        if old.encode() not in raw and path != main and path not in appex:
            continue
        is_bin = raw[:8] == b"bplist00"
        d = plistlib.loads(raw)
        if isinstance(d, dict):
            d = _walk_strings(d, old, new)
            if os.path.abspath(path) == os.path.abspath(main):
                d["CFBundleIdentifier"] = new
            elif path in appex:
                cid = d.get("CFBundleIdentifier", "")
                if not (cid == new or cid.startswith(new + ".")):
                    d["CFBundleIdentifier"] = new + "." + cid if cid else new
        with open(path, "wb") as f:
            plistlib.dump(d, f, fmt=plistlib.FMT_BINARY if is_bin else plistlib.FMT_XML)
        touched += 1

    # tự kiểm: không plist nào còn mã cũ; id chính đúng, id con có tiền tố.
    bad = [p for p in _plist_paths(root) if old.encode() in open(p, "rb").read()]
    if bad:
        sys.exit("tự kiểm FAIL: plist còn mã cũ %s: %s" % (old, ", ".join(bad[:5])))
    d = plistlib.load(open(main, "rb"))
    if d.get("CFBundleIdentifier") != new:
        sys.exit("tự kiểm FAIL: CFBundleIdentifier = %r" % d.get("CFBundleIdentifier"))
    for p in appex:
        cid = plistlib.load(open(p, "rb")).get("CFBundleIdentifier", "")
        if not (cid == new or cid.startswith(new + ".")):
            sys.exit("tự kiểm FAIL: %s có id %r không mang tiền tố %s." % (p, cid, new))
    print("plist: %d file đã sửa; CFBundleIdentifier = %s; %d .appex có tiền tố đúng" % (touched, new, len(appex)))


def main(argv):
    if len(argv) != 4 or argv[0] not in ("axml", "plist"):
        sys.exit(__doc__)
    kind, target, new, old = argv
    if new == old:
        sys.exit("mã app mới phải KHÁC mã gốc (%s): cài đè lên app gốc là lỗi cần tránh" % old)
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+", new):
        sys.exit("mã app không hợp lệ: %r (cần dạng com.cong.ty.app)" % new)
    axml(target, new, old) if kind == "axml" else plist(target, new, old)


if __name__ == "__main__":
    main(sys.argv[1:])
