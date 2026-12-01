"""Add or replace the plate artwork for one entry.

Usage:
    python scripts/add_plate.py <slug> <image-path>

Produces assets/img/yokai/<slug>.webp (640) and <slug>-sm.webp (320).
Centre-crops to a square so it lines up with every other plate.
"""
import os
import sys
from PIL import Image, ImageOps

OUT = 'assets/img/yokai'


def main():
    if len(sys.argv) < 3:
        print('usage: python scripts/add_plate.py <slug> <image-path>')
        return 1

    slug = sys.argv[1].strip()
    src = sys.argv[2]
    if not os.path.exists(src):
        print('input not found:', src)
        return 1

    os.makedirs(OUT, exist_ok=True)
    im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')

    # centre crop to square
    w, h = im.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    im = im.crop((left, top, left + side, top + side))

    for suffix, dim, quality in (('', 640, 82), ('-sm', 320, 78)):
        out = os.path.join(OUT, slug + suffix + '.webp')
        im.resize((dim, dim), Image.LANCZOS).save(out, 'WEBP', quality=quality, method=6)
        print('wrote', out, '%.0f KB' % (os.path.getsize(out) / 1024))

    # a wide plate for 袋綴じ spreads, only if this entry is one of them
    save_large = '--large' in sys.argv
    if save_large:
        out = os.path.join(OUT, slug + '-lg.webp')
        im.resize((1280, 1280), Image.LANCZOS).save(out, 'WEBP', quality=84, method=6)
        print('wrote', out, '%.0f KB' % (os.path.getsize(out) / 1024))

    print('now run: node scripts/build.mjs')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
