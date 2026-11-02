#!/usr/bin/env python3
"""Đọc gói gốc (.apk/.ipa) cho công cụ cập nhật nóng — J49/T14.

Hai lệnh:
  md5     <gói>                       in JSON { "<đường dẫn trong gốc tài nguyên>": {"size":..,"md5":..} }
  extract <gói> <đường dẫn> <tệp ra>  ghi đúng một tệp ra đĩa (dùng khi tệp đổi chỉ có trong gói)

"Gốc tài nguyên" = `assets/` của APK hoặc `Payload/<tên>.app/` của IPA — đúng thư mục mà
work/tools/pack/pack.sh dàn dựng và work/client/main.js tìm tệp. Chỉ đọc, không sửa gói.
"""
import hashlib
import json
import sys
import zipfile


def asset_root(z):
    names = z.namelist()
    for n in names:
        if n.startswith("assets/") and n.endswith("main.js"):
            return "assets/"
    for n in names:
        if n.startswith("Payload/") and n.endswith(".app/main.js"):
            return n[: -len("main.js")]
    # Gói dàn dựng/kiểm thử có thể không có main.js: nhận diện theo manifest tài nguyên.
    for n in names:
        if n.startswith("assets/") and n.endswith("res/project.manifest"):
            return "assets/"
        if n.startswith("Payload/") and n.endswith(".app/res/project.manifest"):
            return n[: -len("res/project.manifest")]
    raise SystemExit("không thấy gốc tài nguyên (assets/main.js hay Payload/*.app/main.js) trong gói")


def wanted(rel):
    return rel.startswith("src/") or rel.startswith("res/") or (
        rel.startswith("res_") and "/" in rel[4:] and (rel.split("/", 1)[1].startswith("src/") or rel.split("/", 1)[1].startswith("res/")))


def main(argv):
    if len(argv) < 3:
        raise SystemExit(__doc__)
    cmd, pkg = argv[1], argv[2]
    with zipfile.ZipFile(pkg) as z:
        root = asset_root(z)
        if cmd == "md5":
            out = {}
            for info in z.infolist():
                if info.is_dir() or not info.filename.startswith(root):
                    continue
                rel = info.filename[len(root):]
                if not wanted(rel):
                    continue
                h = hashlib.md5()
                with z.open(info) as f:
                    for chunk in iter(lambda: f.read(1 << 20), b""):
                        h.update(chunk)
                out[rel] = {"size": info.file_size, "md5": h.hexdigest()}
            json.dump(out, sys.stdout, separators=(",", ":"))
            return 0
        if cmd == "extract":
            if len(argv) < 5:
                raise SystemExit(__doc__)
            rel, dest = argv[3], argv[4]
            name = root + rel
            if name not in z.namelist():
                raise SystemExit("không có %s trong gói" % name)
            with z.open(name) as f, open(dest, "wb") as o:
                o.write(f.read())
            return 0
    raise SystemExit("lệnh lạ: " + cmd)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
