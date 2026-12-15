#!/usr/bin/env python3
# Display copy of a portrait at exactly 3:4 that fills its card like the others: evens out the photo lighting so the
# paper reads white, then adds a thin strip of matching paper (30px top/bottom, the rest on the sides). Print file untouched.
# Usage: python3 scripts/make_display_border.py assets/X.jpg assets/X-display.jpg assets/web/X-display.webp
import numpy as np, cv2, sys
src, out_full, out_web = sys.argv[1:4]
im = cv2.imread(src).astype(np.float32); h, w = im.shape[:2]
sat = im.max(2) - im.min(2); lum = im.mean(2)
paper = (sat < 22) & (lum > 185)
# Even out the lighting of the photo: estimate how bright the bare paper is at every point
# (smooth map from the paper pixels), then lift so the paper reads white like the other scans
pf = paper.astype(np.float32); sig = 90
num = cv2.GaussianBlur(im * pf[..., None], (0, 0), sig); den = cv2.GaussianBlur(pf, (0, 0), sig)[..., None]
illum = num / np.maximum(den, 1e-3)
illum = np.where(den > 0.02, illum, np.median(im[paper], 0))
TARGET = np.array([246, 247, 247], np.float32)   # BGR paper white, close to the Feinstein scan
im = np.clip(im * (TARGET / np.maximum(illum, 120)), 0, 255)
sat = im.max(2) - im.min(2); lum = im.mean(2)
paper = (sat < 22) & (lum > 215)
# paper colour of this sheet, from the bare paper near the edges
edge = np.zeros_like(paper); edge[:, :60] = edge[:, -60:] = edge[:60] = edge[-60:] = True
PAPER = TARGET
P = int(sys.argv[4]) if len(sys.argv) > 4 else 30   # strip top and bottom
S = int(round((0.75 * (h + 2*P) - w) / 2))  # sides make it exactly 3:4
pm = cv2.GaussianBlur(paper.astype(np.float32), (0, 0), 3)
yy, xx = np.mgrid[0:h, 0:w]
d = np.minimum.reduce([xx, yy, w-1-xx, h-1-yy]).astype(np.float32)
wgt = np.clip(1 - d/70, 0, 1)**1.5 * pm
im = im*(1-wgt[..., None]) + PAPER*wgt[..., None]
H, W = h + 2*P, w + 2*S
c = np.empty((H, W, 3), np.float32); c[:] = PAPER
# a little paper grain so the added strip doesn't look flat
rng = np.random.default_rng(1); grain = cv2.GaussianBlur(rng.normal(0, 3, (H, W)).astype(np.float32), (0, 0), 1.2)
c += grain[..., None]
c[P:P+h, S:S+w] = im
c = np.clip(c, 0, 255).astype(np.uint8)
print('paper', PAPER.round(), 'pad top/bottom', P, 'sides', S, 'size', W, H, W/H)
cv2.imwrite(out_full, c, [cv2.IMWRITE_JPEG_QUALITY, 92])
cv2.imwrite(out_web, cv2.resize(c, (900, round(900*H/W)), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 85])
