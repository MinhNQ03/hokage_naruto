#!/usr/bin/env python3
"""Đổi android:versionName trong AndroidManifest.xml NHỊ PHÂN (AXML) tại chỗ, không cần apktool.

Chuỗi trong string pool được trỏ bằng bảng offset, nên chuỗi mới NGẮN HƠN HOẶC BẰNG có thể ghi đè ngay
trên chỗ của chuỗi cũ (đổi độ dài + thêm ký tự kết thúc); byte thừa phía sau không ai đọc tới.
usage: axml_version.py <AndroidManifest.xml> <versionName cũ> <versionName mới>
"""
import struct
import sys


def main(path, old, new):
    data = bytearray(open(path, "rb").read())
    if len(new) > len(old):
        sys.exit("versionName mới phải ngắn hơn hoặc bằng bản cũ")
    # File header (8 byte) rồi tới chunk string pool.
    ctype, hsize, csize, count, _styles, flags, str_start, _ = struct.unpack_from("<HHIIIIII", data, 8)
    if ctype != 0x0001:
        sys.exit("không thấy string pool")
    utf8 = bool(flags & 0x100)
    base = 8 + str_start
    hits = 0
    for i in range(count):
        off = base + struct.unpack_from("<I", data, 8 + hsize + 4 * i)[0]
        if utf8:
            n = data[off]
            if n & 0x80:
                continue
            blen = data[off + 1]
            if blen & 0x80:
                continue
            s = data[off + 2: off + 2 + blen].decode("utf-8", "replace")
            if s == old:
                enc = new.encode()
                data[off] = len(new)
                data[off + 1] = len(enc)
                data[off + 2: off + 2 + len(enc) + 1] = enc + b"\0"
                hits += 1
        else:
            n = struct.unpack_from("<H", data, off)[0]
            if n & 0x8000:
                continue
            s = data[off + 2: off + 2 + 2 * n].decode("utf-16-le", "replace")
            if s == old:
                struct.pack_into("<H", data, off, len(new))
                enc = new.encode("utf-16-le") + b"\0\0"
                data[off + 2: off + 2 + len(enc)] = enc
                hits += 1
    if hits == 0:
        sys.exit("không tìm thấy chuỗi '%s' trong manifest" % old)
    open(path, "wb").write(bytes(data))
    print("đổi %d chuỗi '%s' → '%s'" % (hits, old, new))


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
