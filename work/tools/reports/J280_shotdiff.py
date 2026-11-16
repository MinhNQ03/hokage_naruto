"""So sánh ảnh túi đồ trước/sau khi sửa (J280): đếm pixel lệch và % lệch."""
import sys
from PIL import Image, ImageChops

BASE = "work/tools/reports/J280/shots"
for name in ["tab1_tatca.png", "tab2_hon.png", "tab6_manh.png", "o_cuoi_popup.png"]:
    a = Image.open(BASE + "/before/" + name).convert("RGB")
    b = Image.open(BASE + "/after/" + name).convert("RGB")
    if a.size != b.size:
        print(name, "KHÁC KÍCH THƯỚC", a.size, b.size)
        continue
    diff = ImageChops.difference(a, b)
    bbox = diff.getbbox()
    px = sum(1 for p in diff.convert("L").getdata() if p > 8)
    print("%-18s size=%s pixel lệch(>8)=%d (%.3f%%) vùng=%s" % (name, a.size, px, 100.0 * px / (a.size[0] * a.size[1]), bbox))
