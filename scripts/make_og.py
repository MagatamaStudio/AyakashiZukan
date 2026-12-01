"""Generate a 1200x630 Open Graph image (washi ground, seal, plate)."""
import json
import os
from PIL import Image, ImageDraw, ImageFont

with open('data/yokai.json', encoding='utf-8') as fh:
    total = len(json.load(fh))

W, H = 1200, 630
PAPER = (242, 236, 223)
INK = (24, 22, 15)
INK_SOFT = (70, 65, 53)
MUTE = (125, 116, 102)
SHU = (157, 43, 26)

FONT_CANDIDATES = [
    r'C:\Windows\Fonts\simsun.ttc',
    r'C:\Windows\Fonts\msyh.ttc',
    r'C:\Windows\Fonts\YuMincho.ttc',
]


def pick_font(size, index=0):
    for path in FONT_CANDIDATES:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size, index=index)
            except Exception:
                continue
    return ImageFont.load_default()


img = Image.new('RGB', (W, H), PAPER)
draw = ImageDraw.Draw(img)

# thin double frame
draw.rectangle([28, 28, W - 29, H - 29], outline=(200, 190, 172), width=1)
draw.rectangle([40, 40, W - 41, H - 41], outline=(216, 206, 188), width=1)

# plate on the right
plate_src = 'assets/img/yokai/shuten-doji.webp'
if os.path.exists(plate_src):
    plate = Image.open(plate_src).convert('RGB')
    size = 452
    plate = plate.resize((size, size), Image.LANCZOS)
    px, py = 682, 88
    draw.rectangle([px - 10, py - 10, px + size + 10, py + size + 10], outline=(150, 140, 122), width=1)
    img.paste(plate, (px, py))

# vertical title
title_font = pick_font(96)
x = 152
y = 132
for ch in '妖怪図鑑':
    draw.text((x, y), ch, font=title_font, fill=INK)
    y += 100

# seal
draw.rectangle([x + 112, 130, x + 154, 172], outline=SHU, width=2)
seal_font = pick_font(26)
draw.text((x + 119, 135), '妖', font=seal_font, fill=SHU)

# subtitle block
sub_font = pick_font(30)
small_font = pick_font(19)
draw.text((340, 170), '日本妖怪图鉴', font=sub_font, fill=INK_SOFT)
draw.text((340, 214), 'にほんの あやかしを ひらく', font=small_font, fill=MUTE)
draw.text((340, 250), 'AYAKASHI ZUKAN', font=small_font, fill=MUTE)

# meta line
draw.line([(340, 300), (620, 300)], fill=(200, 190, 172), width=1)
draw.text((340, 316), '%s 体 ・ 十二類 ・ 四系' % total, font=small_font, fill=INK_SOFT)
draw.text((340, 348), '図版 / 索引 / 凡例', font=small_font, fill=MUTE)

# url
url_font = pick_font(16)
draw.text((340, 392), 'magatamastudio.github.io/AyakashiZukan', font=url_font, fill=MUTE)

img.save('assets/img/og.png', 'PNG', optimize=True)
print('og image:', os.path.getsize('assets/img/og.png'), 'bytes')
