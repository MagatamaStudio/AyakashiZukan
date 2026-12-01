"""Convert downloaded artwork into optimised WebP sizes for the static site."""
import os
import glob
from PIL import Image, ImageOps

SRC = '.research/img'
OUT = 'assets/img/yokai'
os.makedirs(OUT, exist_ok=True)

files = sorted(glob.glob(os.path.join(SRC, '*.*')))
print('source files:', len(files))

sizes = [('', 640, 80), ('-sm', 320, 78)]

done = 0
skipped = 0
for f in files:
    slug = os.path.splitext(os.path.basename(f))[0]
    targets = [(os.path.join(OUT, slug + suffix + '.webp'), dim, q) for suffix, dim, q in sizes]
    if all(os.path.exists(t) for t, _, _ in targets):
        skipped += 1
        continue
    try:
        im = Image.open(f)
        im = ImageOps.exif_transpose(im).convert('RGB')
        for target, dim, q in targets:
            w, h = im.size
            scale = dim / max(w, h)
            if scale < 1:
                resized = im.resize((round(w * scale), round(h * scale)), Image.LANCZOS)
            else:
                resized = im
            resized.save(target, 'WEBP', quality=q, method=6)
        done += 1
    except Exception as exc:  # noqa: BLE001
        print('FAIL', slug, exc)

print('converted:', done, 'skipped:', skipped)
