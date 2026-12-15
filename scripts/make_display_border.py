#!/usr/bin/env python3
# Make a display copy of a portrait with an even paper-white border at exactly 3:4 (the print file is left untouched).
# Usage: python3 scripts/make_display_border.py assets/X.jpg assets/X-display.jpg assets/web/X-display.webp
import numpy as np, cv2, sys
src, out_full, out_web = sys.argv[1:4]
im = cv2.imread(src).astype(np.float32)  # BGR
h, w = im.shape[:2]
BORDER = np.array([247, 248, 248], np.float32)  # BGR, clean paper white
# exact 3:4 with the same border on all four sides: (w+2m)/(h+2m) = 3/4  ->  m = (3h - 4w)/2
m = int(round((3*h - 4*w) / 2))
assert m > 0, m
# Blend only the bare paper at the photo's edge into the border, so there is no seam; paint is untouched
hsv_sat = im.max(2) - im.min(2); lum = im.mean(2)
paper = ((hsv_sat < 22) & (lum > 185)).astype(np.float32)
paper = cv2.GaussianBlur(paper, (0, 0), 3)
yy, xx = np.mgrid[0:h, 0:w]
d = np.minimum.reduce([xx, yy, w-1-xx, h-1-yy]).astype(np.float32)
FEATHER = 140
wgt = np.clip(1 - d / FEATHER, 0, 1) ** 1.5 * paper
blend = im * (1 - wgt[..., None]) + BORDER * wgt[..., None]
canvas = np.empty((h + 2*m, w + 2*m, 3), np.float32); canvas[:] = BORDER
canvas[m:m+h, m:m+w] = blend
canvas = np.clip(canvas, 0, 255).astype(np.uint8)
H, W = canvas.shape[:2]
print('border', m, 'size', W, H, 'ratio', W/H)
cv2.imwrite(out_full, canvas, [cv2.IMWRITE_JPEG_QUALITY, 92])
small = cv2.resize(canvas, (900, round(900*H/W)), interpolation=cv2.INTER_AREA)
cv2.imwrite(out_web, small, [cv2.IMWRITE_WEBP_QUALITY, 85])
print('web', small.shape[1], small.shape[0])
