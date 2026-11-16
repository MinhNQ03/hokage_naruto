#!/usr/bin/env python3
"""J269: deterministic Pillow atlas; run with work/venv/bin/python.

Source images could not be visually inspected (prior token_guard denial).
Masks are conservative coordinate estimates, not verified character segmentation.
Row donors retain vertical lighting; original pixels outside masks are unchanged.
No source 00/01 is opened or included. Integration: set sprite content size to
manifest size_px, or scale X/Y by original / atlas frame dimensions. Cocos plist
sourceSize remains the actual scaled frame size (untrimmed); j269OriginalSize
and j269SourceBBox preserve the original manifest's distinct coordinate systems.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import plistlib
from PIL import Image

CLEAN_IDS = {12, 13, 14, 15, 16, 26, 27, 28}


def row_fill(image, box, donors, feather=3):
    """Replace a masked span using nearby left/right texture on the same row."""
    original = image.copy()
    pixels, source = image.load(), original.load()
    x0, y0, x1, y1 = box
    left, right = donors
    for y in range(max(0, y0), min(image.height, y1)):
        for x in range(max(0, x0), min(image.width, x1)):
            t = (x - x0) / max(1, x1 - x0 - 1)
            # Three-pixel donors keep natural fine texture rather than flat fills.
            a = source[left + (x % 3), y]
            b = source[right + (x % 3), y]
            blend = min(1.0, (x-x0+1)/feather, (x1-x)/feather,
                        (y-y0+1)/feather, (y1-y)/feather)
            old = source[x, y]
            rgb = tuple(round(old[c]*(1-blend) +
                              (a[c]*(1-t)+b[c]*t)*blend) for c in range(3))
            pixels[x, y] = rgb + (old[3],)


def clean(image, number):
    w, h = image.size
    if number in (13, 14, 15, 16):
        # Lock source bbox on slot 13 is x75..137/y125..195; allow margin.
        row_fill(image, (63, 112, min(w-25, 153), 207), (45, w-39))
    elif number == 12:
        # Character + default title + baked active badge; retain outer frame.
        row_fill(image, (30, 43, w-22, h-13), (22, w-20))
    elif number == 26:
        # Keep scene perimeter and bottom glow ring; reconstruct central figure.
        row_fill(image, (132, 24, 401, 320), (113, 418), feather=7)
    elif number == 27:
        # Title is its own darker band; same-row donors preserve that band.
        row_fill(image, (62, 21, 377, 88), (48, 390))
        row_fill(image, (48, 96, 412, 330), (35, 422))
    elif number == 28:
        row_fill(image, (27, 10, 322, 72), (17, 329))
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
                         'sprite_scale_xy': [image.width/w,image.height/h]}
        x, row_h = x+w+pad*2, max(row_h,h)
    height = y+row_h+pad
    atlas = Image.new('RGBA', (width,height))
    for image,x,y in placements:
        atlas.paste(image,(x,y))
        # Extrude edges into gutters to prevent neighboring-frame bleeding.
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


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path('/home/minhnq03/Downloads/skin_ui_assets'))
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[1]/'client/res/skin_ui')
    args=parser.parse_args()
    manifest=json.loads((args.source/'manifest.json').read_text())
    items=[]
    for asset in manifest['assets']:
        number=int(asset['file'].split('_')[0])
        if number in (0,1):
            continue
        with Image.open(args.source/asset['file']) as original:
            image=original.convert('RGBA')
        assert list(image.size)==asset['size_px'], asset['file']
        items.append((asset,clean(image,number)))
    for scale in (0.5,0.45,0.4,0.35):
        png,plist,records,size=pack(items,scale)
        if len(png)+len(plist)<=1_500_000:
            break
    else:
        raise RuntimeError('Atlas exceeds 1.5 MB budget')
    args.output.mkdir(parents=True,exist_ok=True)
    (args.output/'skin_ui.png').write_bytes(png)
    (args.output/'skin_ui.plist').write_bytes(plist)
    # Metadata is a deliverable inside the owned asset directory, not a project report.
    metadata={'scale':scale,'atlas_size':size,'png_bytes':len(png),'plist_bytes':len(plist),
              'source_size_px':manifest['source_size_px'],'frames':records,
              'cleaned_ids':sorted(CLEAN_IDS),'visual_review':False,
              'limitations':'Source image read was blocked by token_guard; no visual inspection. '
              'Masks are coordinate estimates. Row interpolation may leave fragments, soften glow, '
              'or flatten parchment; verify in game before acceptance.',
              'png_sha256':hashlib.sha256(png).hexdigest()}
    (args.output/'skin_ui.metadata.json').write_text(json.dumps(metadata,indent=2)+'\n')
    print(json.dumps({k:v for k,v in metadata.items() if k!='frames'}))


if __name__=='__main__':
    main()
