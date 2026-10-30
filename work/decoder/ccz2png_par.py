"""Parallel wrapper around ccz2png.convert for work/decoded."""
import os, sys
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ccz2png

def job(p):
    with open(p, "rb") as fh:
        if fh.read(4) != b"CCZ!":
            return "skip"
    try:
        ccz2png.stats.clear()
        ccz2png.convert(p)
        return "ok"
    except Exception as e:
        return "ERR " + p + " " + str(e)

if __name__ == "__main__":
    paths = []
    for dp, _, files in os.walk(ccz2png.ROOT):
        for f in files:
            if f.endswith(".png"):
                paths.append(os.path.join(dp, f))
    with Pool(os.cpu_count()) as pool:
        res = pool.map(job, paths, chunksize=4)
    from collections import Counter
    print(Counter(r if not r.startswith("ERR") else "ERR" for r in res))
    for r in res:
        if r.startswith("ERR") or r.startswith("UNKNOWN"):
            print(r)
