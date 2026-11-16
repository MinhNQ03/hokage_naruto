#!/usr/bin/env python3
"""J269: deterministic Pillow atlas; run with work/venv/bin/python.

Clean-up rule (J269b): baked text / lock / character are removed with a
two-dimensional Coons patch (blend of the horizontal and vertical linear
interpolation taken from the four clean edges of the region), never with a
row-by-row fill (that left horizontal streaks).  A light paper grain copied
from an empty part of the same asset is added back so the patch does not look
flat.

Assets 12 (default card: Itachi + title + badge baked in) and 14/15/16 are NOT
shipped: the clean locked-slot frame 13 is used for every card, and the card
title/badge/default preview are drawn by code (label + 24_active_status_badge
+ ninja idle animation).  No source 00/01 is opened or included.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import plistlib

import numpy as np
from PIL import Image, ImageFilter

CLEAN_IDS = {13, 26, 27, 28}
DROPPED_IDS = {0, 1, 12, 14, 15, 16}


def _gray(image):
    return image.convert("L")


def contrast_mask(image, threshold=34, size=15, mode="both"):
    """Pixels that stand out from their neighbourhood (baked text / icon).

    mode: 'both' | 'dark' (text on light paper) | 'bright' (white text on the
    purple plate).  A one-sided mask keeps the plate gradient and gold frame
    out of the patch."""
    gray = np.asarray(_gray(image), dtype=np.int16)
    background = np.asarray(_gray(image).filter(ImageFilter.MedianFilter(size)), dtype=np.int16)
    delta = gray - background
    if mode == "dark":
        return delta < -threshold
    if mode == "bright":
        return delta > threshold
    return np.abs(delta) > threshold


def paper_grain(image, donor, amplitude=None):
    """Grain field copied from an empty area of the same asset."""
    x0, y0, x1, y1 = donor
    patch = np.asarray(image.crop((x0, y0, x1, y1)).convert("RGB"), dtype=np.float32)
    smooth = np.asarray(image.crop((x0, y0, x1, y1)).filter(ImageFilter.GaussianBlur(2)).convert("RGB"),
                        dtype=np.float32)
    noise = patch - smooth
    if amplitude is not None:
        noise = noise * (amplitude / (float(np.abs(noise).mean()) + 1e-6))
    return noise


def grain_noise(shape, sigma, seed=7):
    """Zero-mean grain field with the standard deviation measured on the empty
    paper of the same sheet (tiling a 50 px strip would show as a pattern)."""
    rng = np.random.default_rng(seed)
    return rng.normal(0.0, sigma, size=shape).astype(np.float32)


def coons_patch(image, box, grain=None, grain_offset=(0, 0), grain_sigma=None, feather=3):
    """Fill box with a Coons patch built from the four clean edges outside it."""
    array = np.asarray(image.convert("RGB"), dtype=np.float32)
    height, width = array.shape[:2]
    x0, y0, x1, y1 = box
    x0, y0 = max(1, x0), max(1, y0)
    x1, y1 = min(width - 1, x1), min(height - 1, y1)
    if x1 - x0 < 2 or y1 - y0 < 2:
        return image
    top, bottom = array[y0 - 1, x0:x1], array[y1, x0:x1]
    left, right = array[y0:y1, x0 - 1], array[y0:y1, x1]
    tl, tr = array[y0 - 1, x0 - 1], array[y0 - 1, x1]
    bl, br = array[y1, x0 - 1], array[y1, x1]
    u = np.linspace(0.0, 1.0, x1 - x0, dtype=np.float32)[None, :, None]
    v = np.linspace(0.0, 1.0, y1 - y0, dtype=np.float32)[:, None, None]
    patch = ((1 - v) * top[None] + v * bottom[None] +
             (1 - u) * left[:, None] + u * right[:, None] -
             ((1 - u) * (1 - v) * tl + u * (1 - v) * tr +
              (1 - u) * v * bl + u * v * br))
    if grain_sigma:
        patch = patch + grain_noise((patch.shape[0], patch.shape[1], 1), grain_sigma)[:, :, :1] * np.ones((1, 1, 3), np.float32)
    if grain is not None:
        gy, gx = grain_offset
        noise = np.roll(np.roll(grain, -gy, axis=0), -gx, axis=1)
        ny, nx = noise.shape[:2]
        tiles = (int(np.ceil(patch.shape[0] / ny)) + 1, int(np.ceil(patch.shape[1] / nx)) + 1, 1)
        noise = np.tile(noise, tiles)[:patch.shape[0], :patch.shape[1]]
        patch = patch + noise
    out = array.copy()
    patch = np.clip(patch, 0, 255)
    if feather:
        alpha = np.ones((y1 - y0, x1 - x0, 1), dtype=np.float32)
        ramp = np.linspace(0.0, 1.0, feather + 1, dtype=np.float32)[1:]
        alpha[:feather] *= ramp[:, None, None]
        alpha[-feather:] *= ramp[::-1][:, None, None]
        alpha[:, :feather] *= ramp[None, :, None]
        alpha[:, -feather:] *= ramp[::-1][None, :, None]
        patch = alpha * patch + (1 - alpha) * array[y0:y1, x0:x1]
    out[y0:y1, x0:x1] = patch
    out = Image.fromarray(out.astype(np.uint8), "RGB")
    return out.convert("RGBA") if image.mode == "RGBA" else out


def band_ranges(mask, min_pixels=6, gap=0):
    """Group masked rows into bands (one band per line of text); runs closer
    than gap rows are merged into a single band."""
    rows = mask.sum(axis=1)
    runs, start = [], None
    for y, count in enumerate(rows):
        if count >= min_pixels and start is None:
            start = y
        elif count < min_pixels and start is not None:
            runs.append((start, y))
            start = None
    if start is not None:
        runs.append((start, len(rows)))
    bands = []
    for y0, y1 in runs:
        if bands and y0 - bands[-1][1] <= gap:
            bands[-1] = (bands[-1][0], y1)
        else:
            bands.append((y0, y1))
    return bands


def _halo(mask, size=5):
    return np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(
        ImageFilter.MaxFilter(size)), dtype=np.uint8) > 127


def _neighbours(free):
    """Index of the nearest free pixel on each side, per row and per column."""
    height, width = free.shape
    index = np.arange(width)[None, :].repeat(height, 0)
    left = np.maximum.accumulate(np.where(free, index, -1), axis=1)
    right = np.minimum.accumulate(np.where(free, index, width)[:, ::-1], axis=1)[:, ::-1]
    index = np.arange(height)[:, None].repeat(width, 1)
    up = np.maximum.accumulate(np.where(free, index, -1), axis=0)
    down = np.minimum.accumulate(np.where(free, index, height)[::-1, :], axis=0)[::-1, :]
    return left, right, up, down


def coons_silhouette(image, mask, grain=None, relax=0, vertical_weight=1.0):
    """Coons patch with per-pixel u/v: every fill pixel interpolates between the
    nearest background pixels above/below/left/right, so the patch follows the
    silhouette instead of smearing one global box (no horizontal banding).

    vertical_weight < 1 trusts the horizontal interpolation more, which stops a
    bright glow under the feet from pulling a light column up the whole body."""
    array = np.asarray(image.convert("RGB"), dtype=np.float32)
    height, width = array.shape[:2]
    left, right, up, down = _neighbours(~mask)
    rows, columns = np.nonzero(mask)
    if not len(rows):
        return image
    l = np.clip(left[rows, columns], 0, width - 1)
    r = np.clip(right[rows, columns], 0, width - 1)
    u = np.clip(up[rows, columns], 0, height - 1)
    d = np.clip(down[rows, columns], 0, height - 1)
    uu = ((columns - l) / np.maximum(1, r - l))[:, None]
    vv = ((rows - u) / np.maximum(1, d - u))[:, None]
    first, last = int(np.argmin(rows)), int(np.argmax(rows))
    ctl, ctr = array[rows[first], l[first]], array[rows[first], r[first]]
    cbl, cbr = array[rows[last], l[last]], array[rows[last], r[last]]
    wv, wh = float(vertical_weight), 1.0
    patch = (wv * ((1 - vv) * array[u, columns] + vv * array[d, columns]) +
             wh * ((1 - uu) * array[rows, l] + uu * array[rows, r]) -
             (wv * wh) * ((1 - uu) * (1 - vv) * ctl + uu * (1 - vv) * ctr +
                          (1 - uu) * vv * cbl + uu * vv * cbr))
    if grain is not None:
        noise = np.asarray(grain, dtype=np.float32).reshape(-1, 3)
        patch = patch + noise[np.arange(len(rows)) % len(noise)]
    base = np.asarray(image.convert("RGB"), dtype=np.float32).copy()
    base[rows, columns] = patch
    if relax:
        # Harmonic relaxation inside the mask only: the boundary keeps its
        # colours, so a bright glow under the feet no longer bleeds upward as a
        # vertical column (the Coons patch stays the initial guess).
        work = base.copy()
        for _ in range(relax):
            average = (np.roll(work, 1, 0) + np.roll(work, -1, 0) +
                       np.roll(work, 1, 1) + np.roll(work, -1, 1)) * 0.25
            work[rows, columns] = average[rows, columns]
        base = work
    out = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), "RGB")
    return out.convert("RGBA") if image.mode == "RGBA" else out


def clear_by_mask(image, mask, grain=None, dilate=2, relax=0, vertical_weight=1.0):
    """Coons-fill (silhouette aware) the masked pixels."""
    if not mask.any():
        return image
    return coons_silhouette(image, _halo(mask, dilate * 2 + 1), grain=grain,
                            relax=relax, vertical_weight=vertical_weight)


def clear_plate_text(image, search_rect, skip=(), bright=42, dark=8, relax=120):
    """White title text on the purple plate: take the bright glyph core, then add
    the baked drop shadow (weakly darker pixels a few pixels away) and
    Coons-fill both. The plate gradient, its gold frame and the shuriken stay."""
    shape = mask_shape(image)
    core = contrast_mask(image, bright, 9, "bright") & _interior(shape, search_rect, ring=0)
    if not core.any():
        return image
    near = _halo(core, 15)
    mask = near & (core | contrast_mask(image, dark, 9, "dark"))
    for sx0, sy0, sx1, sy1 in skip:
        mask[sy0:sy1, sx0:sx1] = False
    return clear_by_mask(image, mask, dilate=2, relax=relax)


def _interior(shape, rect, ring=4):
    """Boolean box with its own edge ring removed (keeps borders untouched)."""
    inner = np.zeros(shape, dtype=bool)
    x0, y0, x1, y1 = rect
    inner[y0 + ring:y1 - ring, x0 + ring:x1 - ring] = True
    return inner


def clear_glyphs(image, rect, skip=(), threshold=30, size=9, grain_donor=None,
                 mode="dark", relax=60, grow=7):
    """Remove baked text line by line inside rect with a local Coons patch.

    Two thresholds: strong strokes pick the text, and a weaker threshold inside
    a few pixels of them also removes the baked shadow / antialiasing."""
    shape = mask_shape(image)
    inside = _interior(shape, rect)
    strong = contrast_mask(image, threshold, size, mode) & inside
    mask = _halo(strong, grow * 2 + 1) & contrast_mask(image, threshold * 0.3, size, mode) & inside
    mask |= strong
    for sx0, sy0, sx1, sy1 in skip:
        mask[sy0:sy1, sx0:sx1] = False
    grain = paper_grain(image, grain_donor, amplitude=2.2) if grain_donor else None
    for y0, y1 in band_ranges(mask):
        band = np.zeros(shape, dtype=bool)
        band[max(0, y0 - grow):y1 + grow] = mask[max(0, y0 - grow):y1 + grow]
        image = clear_by_mask(image, band, grain=grain, dilate=1)
    return image


def clear_text_lines(image, rect, skip=(), threshold=32, mode="both"):
    """Parchment body text: find the baked text lines, then rebuild each whole
    line box with a Coons patch (the paper is a smooth cream gradient), so no
    glyph pixel survives to be copied back in as a donor. Decoration inside
    skip is re-pasted from the original."""
    original = image.copy()
    strong = contrast_mask(image, threshold, 11, mode) & _interior(mask_shape(image), rect)
    bands = band_ranges(strong, min_pixels=2, gap=10)
    # One grain field from an untouched margin of the same sheet (the right
    # margin is empty paper), reused for every rebuilt line.
    strip = emptiest_strip(original, (318, 198, 370, 300), height=20)
    sigma = float(np.std(paper_grain(original, strip)))
    for y0, y1 in bands:
        columns = np.nonzero(strong[y0:y1].any(axis=0))[0]
        if not len(columns):
            continue
        x0, x1 = int(columns.min()), int(columns.max())
        box = (max(rect[0], x0 - 6), max(rect[1], y0 - 6),
               min(rect[2], x1 + 7), min(rect[3], y1 + 11))
        image = clear_rect_coons(image, box, grain_sigma=sigma)
    for sx0, sy0, sx1, sy1 in skip:
        image.paste(original.crop((sx0, sy0, sx1, sy1)), (sx0, sy0))
    return image


def mask_shape(image):
    return (image.height, image.width)


def clear_rect_coons(image, rect, grain=None, grain_sigma=None):
    """Rebuild a whole smooth inner plate (title bar) from its own four edges:
    the plate is a plain gradient, so the Coons patch gives a text-free plate
    while the gold frame/star outside rect are untouched."""
    return coons_patch(image, rect, grain=grain, grain_sigma=grain_sigma,
                       grain_offset=(rect[1] % 97, rect[0] % 89))


def emptiest_strip(image, box, height=10):
    """Pick the emptiest horizontal strip inside box to copy paper grain from."""
    x0, y0, x1, y1 = box
    mask = contrast_mask(image)
    best, best_score = (x0, y0, x1, y0 + height), None
    for y in range(y0, max(y0 + 1, y1 - height)):
        score = int(mask[y:y + height, x0:x1].sum())
        if best_score is None or score < best_score:
            best, best_score = (x0, y, x1, y + height), score
    return best


def clean(image, number, source_dir=None):
    if number == 13:
        # Empty slot frame: the lock is isolated art on plain leather, so the
        # whole lock box is rebuilt (its inner area is uniform, a contrast mask
        # alone would leave the gold body behind).
        rgb = np.asarray(image.convert("RGB"), dtype=np.int16)
        gold = ((rgb[:, :, 0] > 120) & (rgb[:, :, 1] > 90) &
                (rgb[:, :, 0] - rgb[:, :, 2] > 40))
        gold[:70, :] = False
        gold[image.height - 40:, :] = False
        gold[:, :25] = False
        gold[:, image.width - 25:] = False
        rows, columns = np.nonzero(gold)
        if len(rows):
            lock = np.zeros(mask_shape(image), dtype=bool)
            lock[int(rows.min()) - 8:int(rows.max()) + 9,
                 int(columns.min()) - 8:int(columns.max()) + 9] = True
            image = clear_by_mask(image, lock, dilate=2)
    elif number == 26:
        # Preview scene: rebuild only the character (non-blue pixels) above the
        # glowing ring. Blue ring / streaks under the feet stay untouched, the
        # ninja idle animation is drawn exactly on the rebuilt body.
        rgb = np.asarray(image.convert("RGB"), dtype=np.int16)
        figure = (rgb[:, :, 2] - np.maximum(rgb[:, :, 0], rgb[:, :, 1])) < 25
        inner = _interior(mask_shape(image), (150, 28, 402, 300), ring=0)
        figure &= inner
        image = clear_by_mask(image, figure, dilate=3, relax=400, vertical_weight=0.3)
    elif number == 27:
        # Parchment panel: text lines only. Keep border, divider ornament/line,
        # clouds and the scroll at the bottom right.
        image = clear_text_lines(image, (62, 92, 374, 302),
                                 skip=[(0, 164, 460, 204), (0, 302, 460, 369)],
                                 threshold=20, mode="both")
        # Title bar: rebuild the plain violet plate inside its gold frame.
        image = clear_rect_coons(image, (100, 25, 344, 66))
    elif number == 28:
        # Title strip: rebuild the violet plate, the gold frame and the
        # shuriken on the right stay untouched.
        image = clear_rect_coons(image, (52, 15, 253, 55))
    return image


def pack(items, scale):
    frames, records = {}, {}
    width, pad, x, y, row_h = 1024, 2, 2, 2, 0
    placements = []
    for asset, image in sorted(items, key=lambda p: (-p[1].height, p[0]['file'])):
        size = tuple(max(1, round(n*scale)) for n in image.size)
        small = image.resize(size, Image.Resampling.LANCZOS)
        w, h = size
        if x+w+pad > width:
            x, y, row_h = pad, y+row_h+pad*2, 0
        placements.append((small, x, y))
        name = asset['file']
        frames[name] = {'frame': '{{%d,%d},{%d,%d}}' % (x,y,w,h),
                        'offset': '{0,0}', 'rotated': False,
                        'sourceColorRect': '{{0,0},{%d,%d}}' % (w,h),
                        'sourceSize': '{%d,%d}' % (w,h),
                        'j269OriginalSize': '{%d,%d}' % tuple(asset['size_px']),
                        'j269SourceBBox': asset['source_bbox_xyxy']}
        records[name] = {'original_size': asset['size_px'], 'frame_size': [w,h],
                         'source_bbox_xyxy': asset['source_bbox_xyxy'],
                         'sprite_scale_xy': [image.width/w, image.height/h]}
        x, row_h = x+w+pad*2, max(row_h,h)
    height = y+row_h+pad
    atlas = Image.new('RGBA', (width,height))
    for image,x,y in placements:
        atlas.paste(image,(x,y))
        w,h=image.size
        atlas.paste(image.crop((0,0,w,1)).resize((w,pad)),(x,y-pad))
        atlas.paste(image.crop((0,h-1,w,h)).resize((w,pad)),(x,y+h))
        atlas.paste(image.crop((0,0,1,h)).resize((pad,h)),(x-pad,y))
        atlas.paste(image.crop((w-1,0,w,h)).resize((pad,h)),(x+w,y))
    png = io.BytesIO()
    atlas.save(png, format='PNG', optimize=True, compress_level=9)
    plist = plistlib.dumps({'frames': frames, 'metadata': {
        'format': 2, 'textureFileName': 'skin_ui.png',
        'realTextureFileName': 'skin_ui.png', 'size': '{%d,%d}' % atlas.size,
        'j269Scale': scale}}, sort_keys=True)
    return png.getvalue(), plist, records, atlas.size


def build(source=Path('/home/minhnq03/Downloads/skin_ui_assets')):
    """Return manifest and the cleaned (asset, image) items that ship."""
    manifest = json.loads((source / 'manifest.json').read_text())
    items = []
    for asset in manifest['assets']:
        number = int(asset['file'].split('_')[0])
        if number in DROPPED_IDS:
            continue
        with Image.open(source / asset['file']) as original:
            image = original.convert('RGBA')
        assert list(image.size) == asset['size_px'], asset['file']
        items.append((asset, clean(image, number, source)))
    return manifest, items


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path('/home/minhnq03/Downloads/skin_ui_assets'))
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[1]/'client/res/skin_ui')
    args=parser.parse_args()
    manifest, items = build(args.source)
    for scale in (0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35):
        png,plist,records,size=pack(items,scale)
        if len(png)+len(plist)<=1_500_000:
            break
    else:
        raise RuntimeError('Atlas exceeds 1.5 MB budget')
    args.output.mkdir(parents=True,exist_ok=True)
    (args.output/'skin_ui.png').write_bytes(png)
    (args.output/'skin_ui.plist').write_bytes(plist)
    metadata={'scale':scale,'atlas_size':size,'png_bytes':len(png),'plist_bytes':len(plist),
              'source_size_px':manifest['source_size_px'],'frames':records,
              'cleaned_ids':sorted(CLEAN_IDS),'dropped_ids':sorted(DROPPED_IDS),
              'clean_method':'coons patch from 4 clean edges + paper grain from empty area',
              'png_sha256':hashlib.sha256(png).hexdigest()}
    (args.output/'skin_ui.metadata.json').write_text(json.dumps(metadata,indent=2)+'\n')
    print(json.dumps({k:v for k,v in metadata.items() if k!='frames'}))


if __name__=='__main__':
    main()
