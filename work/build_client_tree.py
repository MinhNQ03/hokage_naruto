import os
W = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(W, "ipa/Payload/Ninja Rebirth: Monster Reborn.app")
DEC = os.path.join(W, "decoded")
CLIENT = os.path.join(W, "client")

def files_in(root, want_dds=None):
    out = {}
    for dp, _, fs in os.walk(root):
        for f in fs:
            p = os.path.join(dp, f)
            with open(p, "rb") as fh:
                is_dds = fh.read(3) == b"DDS"
            if want_dds is None or want_dds == is_dds:
                out[os.path.relpath(p, root)] = p
    return out

def build(dst, layers):
    merged = {}
    for layer in layers:
        merged.update(layer)
    for rel, src in merged.items():
        link = os.path.join(dst, rel)
        os.makedirs(os.path.dirname(link), exist_ok=True)
        if os.path.lexists(link):
            os.remove(link)
        os.symlink(src, link)
    return len(merged)

orig_vn = files_in(os.path.join(APP, "res_vn/res"), want_dds=False)
orig_common = files_in(os.path.join(APP, "res_common/res"), want_dds=False)
dec_vn = files_in(os.path.join(DEC, "res_vn/res"))
dec_common = files_in(os.path.join(DEC, "res_common/res"))
print("res_vn:", build(os.path.join(CLIENT, "res_vn"), [orig_vn, dec_vn]))
print("res:", build(os.path.join(CLIENT, "res"), [orig_common, orig_vn, dec_common, dec_vn]))
