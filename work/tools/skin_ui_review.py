#!/usr/bin/env python3
"""J269: build an eye-check montage original vs cleaned frames (Coons patch)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import json
from PIL import Image
import generate_skin_ui as gen

SRC = Path('/home/minhnq03/Downloads/skin_ui_assets')
OUT = Path(__file__).resolve().parents[1] / 'tools/reports/T269'
IDS = [13, 26, 27, 28]

manifest = json.loads((SRC / 'manifest.json').read_text())
by_id = {}
for a in manifest['assets']:
    by_id[int(a['file'].split('_')[0])] = a

rows = []
for i in IDS:
    a = by_id[i]
    orig = Image.open(SRC / a['file']).convert('RGBA')
    cleaned = gen.clean(orig.copy(), i)
    rows.append((a['file'], orig, cleaned))

cell = (340, 300)
W = cell[0] * len(rows)
H = cell[1] * 2
canvas = Image.new('RGB', (W, H), (30, 30, 30))


def fit(im):
    r = min(cell[0] / im.width, cell[1] / im.height)
    return im.resize((max(1, int(im.width * r)), max(1, int(im.height * r))), Image.Resampling.LANCZOS)


for col, (name, orig, cl) in enumerate(rows):
    x = col * cell[0]
    print(name, 'orig', orig.size, 'clean', cl.size)
    canvas.paste(fit(orig), (x + 4, 4), fit(orig))
    canvas.paste(fit(cl), (x + 4, cell[1] + 4), fit(cl))
canvas.save(OUT / 'clean_compare.png')
small = canvas.resize((canvas.width * 2 // 3, canvas.height * 2 // 3), Image.Resampling.LANCZOS)
small.save(OUT / 'clean_compare_small.jpg', quality=40)
print('saved', OUT / 'clean_compare.png', canvas.size, (OUT / 'clean_compare_small.jpg').stat().st_size)
