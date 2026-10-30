"""Convert CCZ! (zlib-wrapped PVR v2) textures under work/decoded into real PNG files in place."""
import os, sys, zlib, struct, collections
import numpy as np
from PIL import Image

WORK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
ROOT = os.path.join(WORK, "decoded")
stats = collections.Counter()


def convert(path):
    d = open(path, "rb").read()
    raw = zlib.decompress(d[16:])
    hsz, h, w, mips, flags = struct.unpack("<5I", raw[:20])
    if hsz != 52 or raw[44:48] != b"PVR!":
        stats["unknown_inner"] += 1
        print("UNKNOWN", path, raw[:8].hex())
        return
    fmt = flags & 0xFF
    body = raw[52:]
    if fmt == 0x18:                       # RGBA8888
        img = Image.frombytes("RGBA", (w, h), body[: w * h * 4])
    elif fmt == 0x10:                     # RGBA4444
        px = np.frombuffer(body[: w * h * 2], dtype="<u2").astype(np.uint16)
        out = np.stack([(px >> 12) * 17, ((px >> 8) & 15) * 17, ((px >> 4) & 15) * 17, (px & 15) * 17], axis=1).astype(np.uint8)
        img = Image.frombytes("RGBA", (w, h), out.tobytes())
    else:
        stats["fmt_%x" % fmt] += 1
        print("FMT", hex(fmt), path)
        return
    img.save(path, "PNG")
    stats["ok_%x" % fmt] += 1


if __name__ == "__main__":
    for dp, _, files in os.walk(ROOT):
        for f in files:
            if not f.endswith(".png"):
                continue
            p = os.path.join(dp, f)
            with open(p, "rb") as fh:
                if fh.read(4) != b"CCZ!":
                    stats["already_png"] += 1
                    continue
            try:
                convert(p)
            except Exception as e:
                stats["error"] += 1
                print("ERR", p, e)
    print(dict(stats))
