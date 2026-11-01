#!/usr/bin/env python3
"""Đổi chuỗi trong string pool CHUNG của resources.arsc hoặc AndroidManifest.xml nhị phân (vd tên app "Shinobi Saga" → "Hokage Naruto"),
không cần apktool. Chuỗi mới được phép dài hơn: dựng lại cả chunk string pool (giữ thứ tự ⇒ mọi tham
chiếu theo chỉ số vẫn đúng), cập nhật kích thước chunk và tổng kích thước bảng.

usage: arsc_strings.py <resources.arsc> --list <từ khoá>
       arsc_strings.py <resources.arsc> "<cũ>=<mới>" ["<cũ2>=<mới2>" ...]   (so KHỚP NGUYÊN chuỗi)
"""
import os
import struct
import sys


def dec_len8(b, o):
    n = b[o]
    if n & 0x80:
        return ((n & 0x7F) << 8) | b[o + 1], o + 2
    return n, o + 1


def enc_len8(n):
    return bytes([0x80 | (n >> 8), n & 0xFF]) if n > 0x7F else bytes([n])


def dec_len16(b, o):
    n = struct.unpack_from("<H", b, o)[0]
    if n & 0x8000:
        return ((n & 0x7FFF) << 16) | struct.unpack_from("<H", b, o + 2)[0], o + 4
    return n, o + 2


def enc_len16(n):
    return struct.pack("<HH", 0x8000 | (n >> 16), n & 0xFFFF) if n > 0x7FFF else struct.pack("<H", n)


def read_pool(data, off):
    typ, hsz, csz, count, scount, flags, sstart, ststart = struct.unpack_from("<HHIIIIII", data, off)
    assert typ == 0x0001, "không phải string pool"
    utf8 = bool(flags & 0x100)
    offs = struct.unpack_from("<%dI" % count, data, off + hsz)
    soffs = struct.unpack_from("<%dI" % scount, data, off + hsz + 4 * count)
    base = off + sstart
    strs = []
    for so in offs:
        o = base + so
        if utf8:
            _, o = dec_len8(data, o)
            blen, o = dec_len8(data, o)
            strs.append(data[o:o + blen].decode("utf-8", "surrogatepass"))
        else:
            n, o = dec_len16(data, o)
            strs.append(data[o:o + 2 * n].decode("utf-16-le", "surrogatepass"))
    styles = data[off + ststart: off + csz] if scount else b""
    return dict(hsz=hsz, csz=csz, flags=flags, utf8=utf8, strs=strs, soffs=soffs, styles=styles)


def build_pool(p):
    body = bytearray(); offs = []
    for s in p["strs"]:
        offs.append(len(body))
        if p["utf8"]:
            raw = s.encode("utf-8", "surrogatepass")
            body += enc_len8(len(s)) + enc_len8(len(raw)) + raw + b"\0"
        else:
            raw = s.encode("utf-16-le", "surrogatepass")
            body += enc_len16(len(raw) // 2) + raw + b"\0\0"
    while len(body) % 4:
        body += b"\0"
    count, scount = len(offs), len(p["soffs"])
    hsz = 28
    sstart = hsz + 4 * count + 4 * scount
    ststart = sstart + len(body) if scount else 0
    csz = sstart + len(body) + len(p["styles"])
    out = struct.pack("<HHIIIIII", 0x0001, hsz, csz, count, scount, p["flags"], sstart, ststart)
    out += struct.pack("<%dI" % count, *offs) + struct.pack("<%dI" % scount, *p["soffs"])
    return bytes(out + body + p["styles"])


def main(argv):
    path = argv[0]
    data = open(path, "rb").read()
    ttype, thsz = struct.unpack_from("<HH", data, 0)
    # 0x0002 = resources.arsc (RES_TABLE), 0x0003 = AndroidManifest.xml nhị phân (RES_XML): cả hai mở
    # đầu bằng string pool chung ngay sau header.
    assert ttype in (0x0002, 0x0003), "không phải resources.arsc / AXML"
    pool_off = thsz
    p = read_pool(data, pool_off)
    if argv[1] == "--list":
        kw = argv[2].lower()
        for i, s in enumerate(p["strs"]):
            if kw in s.lower():
                print(i, repr(s))
        return
    pairs = dict(a.split("=", 1) for a in argv[1:])
    hits = 0
    for i, s in enumerate(p["strs"]):
        if s in pairs:
            p["strs"][i] = pairs[s]; hits += 1
    if not hits:
        sys.exit("không có chuỗi nào khớp")
    new_pool = build_pool(p)
    rest = data[pool_off + p["csz"]:]
    out = bytearray(data[:pool_off]) + new_pool + rest
    struct.pack_into("<I", out, 4, len(out))
    open(path, "wb").write(bytes(out))
    # tự kiểm: đọc lại được và các chuỗi khác giữ nguyên
    q = read_pool(bytes(out), pool_off)
    assert len(q["strs"]) == len(p["strs"]) and q["strs"] == p["strs"]
    print("đổi %d chuỗi; %s %d → %d byte" % (hits, os.path.basename(path), len(data), len(out)))


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1:])
