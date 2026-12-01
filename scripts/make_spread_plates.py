"""Export wide plates for 袋綴じ spreads (every 12th entry, same order as the builder)."""
import json
import os
from PIL import Image, ImageOps

SRC = '.research/img'
OUT = 'assets/img/yokai'
os.makedirs(OUT, exist_ok=True)

records = json.load(open('data/yokai.json', encoding='utf-8'))
targets = [r['slug'] for i, r in enumerate(records) if i % 12 == 5]

done = 0
for slug in targets:
    src = None
    for ext in ('.jpg', '.png', '.webp'):
        p = os.path.join(SRC, slug + ext)
        if os.path.exists(p):
            src = p
            break
    if not src:
        continue
    target = os.path.join(OUT, slug + '-lg.webp')
    if os.path.exists(target):
        done += 1
        continue
    im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
    w, h = im.size
    scale = 1280 / max(w, h)
    if scale < 1:
        im = im.resize((round(w * scale), round(h * scale)), Image.LANCZOS)
    im.save(target, 'WEBP', quality=84, method=6)
    done += 1

print('spread plates:', done, '/', len(targets))
