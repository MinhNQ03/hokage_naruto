"""Decode every DDS file under res_vn/res and res_common/res into work/decoded/."""
import os, sys, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dds

WORK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
APP = os.path.join(WORK, "ipa/Payload/Ninja Rebirth: Monster Reborn.app")
OUT = os.path.join(WORK, "decoded")
keys = [dds.xxh32(s) for s in dds.KEY_STRINGS]
dds.table_for(keys)  # build the table once

ok = fail = skipped = 0
fails = []
for sub in ("res_vn/res", "res_common/res"):
    root = os.path.join(APP, sub)
    for dp, _, files in os.walk(root):
        for name in files:
            src = os.path.join(dp, name)
            with open(src, "rb") as fh:
                data = fh.read()
            if data[:3] != b"DDS":
                skipped += 1
                continue
            try:
                out = dds.decode(data, keys)
            except Exception as e:
                fail += 1
                fails.append((os.path.relpath(src, APP), str(e)[:80]))
                continue
            dst = os.path.join(OUT, os.path.relpath(src, APP))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            with open(dst, "wb") as fh:
                fh.write(out)
            ok += 1
print("ok=%d fail=%d non-DDS-skipped=%d" % (ok, fail, skipped))
for f in fails[:20]:
    print("FAIL", f)
