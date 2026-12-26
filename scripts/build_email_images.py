#!/usr/bin/env python3
"""Makes the pictures used in the customer thank-you email (api/_customer-email.js).

Many mail apps can't show WebP or SVG, so the email uses its own PNG/JPEG copies in assets/email/.
Run again after changing a painting's photo, or adding a painting (add it to ART here and in
api/_customer-email.js):   python3 scripts/build_email_images.py
"""
import pathlib
from PIL import Image, ImageChops, ImageOps

ROOT = pathlib.Path(__file__).resolve().parent.parent
A, OUT = ROOT / "assets", ROOT / "assets" / "email"
ART = {
    "chafetz-chaim": "chafetz-chaim.jpg",
    "nesivos-shalom": "nesivos-shalom-display.jpg",
    "rabbi-lopiansky": "rabbi-lopiansky-display.jpg",
    "rabbi-dessler": "rabbi-dessler.jpg",
    "rabbi-jaeger": "rabbi-jaeger.jpg",
    "rabbi-shmuelevitz": "new-watercolor-portrait.jpg",
    "rabbi-moshe-feinstein": "rabbi-feinstein.jpg",
    "chazon-ish": "chazon-ish-display.jpg",
    "rav-chaim-kanievsky": "kanievsky/full.jpg",
    "stories-of-our-mountain": "mountain/full.jpg",
    "calla-lilies-sample-kesubah": "kesubah-calla-lilies-sample.jpg",
}


def save(img, name, width):
    img = ImageOps.exif_transpose(img).convert("RGB")
    img.resize((width, round(img.height * width / img.width)), Image.LANCZOS).save(
        OUT / name, quality=84, progressive=True)


OUT.mkdir(exist_ok=True)
for slug, src in ART.items():
    save(Image.open(A / src), f"{slug}.jpg", 560)
save(Image.open(A / "commission-banner.jpg"), "commission.jpg", 1040)

# The full logo ("Avigail Fine Art Studios"), cropped from Rory's file. The paper around it is
# evened out to one exact color, LOGO_BG, so it blends into the email's header band (the same
# color is used in api/_customer-email.js). The lettering itself is not changed.
LOGO_BG = "#fef6eb"
logo = Image.open(OUT / "logo-source.jpg").convert("RGB")
paper = Image.new("RGB", logo.size, LOGO_BG)
r, g, b = ImageChops.difference(logo, paper).split()
diff = ImageChops.lighter(ImageChops.lighter(r, g), b)
mask = diff.point(lambda v: max(0, min(255, (v - 8) * 16)))  # paper -> 0, lettering -> 255
logo = Image.composite(logo, paper, mask)
x0, y0, x1, y1 = diff.point(lambda v: 255 if v > 40 else 0).getbbox()
logo = logo.crop((x0 - 12, y0 - 12, x1 + 12, y1 + 12))
logo.resize((640, round(logo.height * 640 / logo.width)), Image.LANCZOS).save(OUT / "logo.png")
