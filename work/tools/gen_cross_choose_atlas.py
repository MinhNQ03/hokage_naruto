#!/usr/bin/env python3
"""Gộp asset màn chọn Liên server (bộ "Chương" của người dùng 16/11) thành 1 atlas plist+png cho client.

  work/venv/bin/python work/tools/gen_cross_choose_atlas.py [thư_mục_asset]

Mặc định đọc ~/Downloads/tach_asset_chuong_rieng_le_v2/tach_asset_chuong_rieng_le (22 PNG RGBA tách từ sheet
1024×576). Ghi work/client/res/cross_choose/cross_choose.{plist,png}; tên frame = "cc_<tên file gốc>".
Không đổi cỡ ảnh: asset đã đúng tỉ lệ bố cục 1024×576 mà CrossBattleChoose dựng theo.
"""
import os, sys
from PIL import Image

SRC = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else
                         "~/Downloads/tach_asset_chuong_rieng_le_v2/tach_asset_chuong_rieng_le")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "client", "res", "cross_choose")
NAMES = ["02_logo_tieu_de_chuong", "03_nut_dong", "04a_hoa_canh_trang_tri",
         "04b_may_co_nhanh_la", "04c_canh_hoa_bay_1", "04d_canh_hoa_bay_2", "04e_cum_may_trang_tri", "05_khung_the_trong",
         "06_the_1v1", "07_the_3v3", "08_the_5v5", "09_the_7v7", "10_the_boss",
         "12_nut_chuyen_den", "17_logo_boss", "18_vien_trang_tri_day"]
PAD = 2

imgs = [(n, Image.open(os.path.join(SRC, n + ".png")).convert("RGBA")) for n in NAMES]
# Khung bảng: trong bố cục, 2 TRỤ hai bên (trái: cuộn giấy + đèn lồng; phải: phi tiêu + tua) chính là trụ của khung 01
# PHÓNG ĐỀU (không phải 9 lát). Phóng sẵn bằng Lanczos tới cỡ bố cục (985×505) để đỡ mờ hơn phóng trên GPU.
FRAME_BIG = (985, 505)
big = Image.open(os.path.join(SRC, "01_khung_bang_thong_bao.png")).convert("RGBA").resize(FRAME_BIG, Image.LANCZOS)
imgs.append(("01_khung_lon", big))
# Xếp theo kệ: ảnh cao trước, rộng tối đa 1024 (khung lớn 985 px chiếm riêng 1 kệ).
order = sorted(imgs, key=lambda t: -t[1].height)
W = 1024
x = y = shelf = 0
place = {}
for n, im in order:
    if x + im.width + PAD > W:
        x, y, shelf = 0, y + shelf + PAD, 0
    place[n] = (x, y)
    x += im.width + PAD
    shelf = max(shelf, im.height)
H = y + shelf
H2 = 1
while H2 < H:
    H2 *= 2
sheet = Image.new("RGBA", (W, H2), (0, 0, 0, 0))
for n, im in imgs:
    sheet.alpha_composite(im, place[n])
os.makedirs(OUT, exist_ok=True)
sheet.save(os.path.join(OUT, "cross_choose.png"), optimize=True)

frames = []
for n, im in imgs:
    px, py = place[n]
    frames.append("""		<key>cc_%s.png</key>
		<dict>
			<key>frame</key>
			<string>{{%d,%d},{%d,%d}}</string>
			<key>offset</key>
			<string>{0,0}</string>
			<key>rotated</key>
			<false/>
			<key>sourceColorRect</key>
			<string>{{0,0},{%d,%d}}</string>
			<key>sourceSize</key>
			<string>{%d,%d}</string>
		</dict>""" % (n, px, py, im.width, im.height, im.width, im.height, im.width, im.height))
plist = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>frames</key>
	<dict>
%s
	</dict>
	<key>metadata</key>
	<dict>
		<key>format</key>
		<integer>2</integer>
		<key>realTextureFileName</key>
		<string>cross_choose.png</string>
		<key>size</key>
		<string>{%d,%d}</string>
		<key>textureFileName</key>
		<string>cross_choose.png</string>
	</dict>
</dict>
</plist>
""" % ("\n".join(frames), W, H2)
open(os.path.join(OUT, "cross_choose.plist"), "w", encoding="utf-8").write(plist)
print("atlas %dx%d, %d frame, %d KB" % (W, H2, len(imgs), os.path.getsize(os.path.join(OUT, "cross_choose.png")) // 1024))
