"""Turns the passes from render.mjs into the two homepage layers: the lit house, and its reflection as a drawing.
python scripts/landing/compose.py <dir> <name> <out dir>"""
import json
import sys

import numpy as np
from PIL import Image, ImageFilter

src, name, out = sys.argv[1:]
load = lambda k: Image.open(f"{src}/{name}-{k}.png").convert("RGBA")
facts = json.load(open(f"{src}/{name}.json"))
house, below = load("beauty"), load("below")
W, H = house.size
k = W / facts["size"][0]
water = facts["water"][1] * k


def edges(im, limit):
    a = np.asarray(im).astype(np.int16)
    e = np.zeros(a.shape[:2], bool)
    for dy, dx in ((0, 1), (1, 0)):
        d = np.abs(a[dy:, dx:] - a[: H - dy or None, : W - dx or None]).max(2) > limit
        e[: H - dy, : W - dx] |= d
    return e


line = edges(load("id"), 26) | edges(load("normal"), 40)
ink = Image.fromarray((line * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
y = np.arange(H)[:, None]
depth = np.clip((y - water) / (H - water), 0, 1)
a = np.clip(np.asarray(ink) / 255.0 * 2.0, 0, 1)
a = a * np.clip((y - water) / 12 + 1, 0, 1) * (0.95 - 0.55 * depth)
lines = np.zeros((H, W, 4), np.uint8)
lines[..., :3] = (207, 238, 246)
lines[..., 3] = (a * 255).astype(np.uint8)

# Under the drawing, a little of the real light, broken by ripples and gone within a few metres.
b = np.asarray(below).astype(float)
b[..., :3] *= b[..., 3:] / 255
rng = np.random.default_rng(4)
sway = np.convolve(rng.normal(size=H + 40), np.ones(9) / 9, "same")[:H] * 16 * (0.25 + depth[:, 0] * 2.4) * k / 2
for r in range(H):
    b[r] = np.roll(b[r], int(sway[r]), 0)
b = np.stack([np.asarray(Image.fromarray(b[..., c].clip(0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur((3, 9)))) for c in range(4)], 2).astype(float)
fade = np.clip(1 - depth / 0.62, 0, 1) ** 1.5 * 0.62
alpha = b[..., 3:] / 255
rgb = np.where(alpha > 0.01, b[..., :3] / np.maximum(alpha, 0.01), 0).clip(0, 255)
glow = Image.fromarray(np.dstack([rgb, b[..., 3] * fade]).astype(np.uint8))
glow.alpha_composite(house)

w = 2400
size = (w, round(H * w / W))
for im, f, q in ((glow, "house", 84), (Image.fromarray(lines), "lines", 78)):
    im = im.resize(size, Image.LANCZOS)
    im.save(f"{out}/landing-{f}.webp", quality=q, alpha_quality=70, method=6)
    im.resize((1200, size[1] // 2), Image.LANCZOS).save(f"{out}/landing-{f}-1200.webp", quality=q, alpha_quality=70, method=6)
print({q: [round(v[0] / facts["size"][0], 4), round(v[1] / facts["size"][1], 4)] for q, v in facts.items() if isinstance(v, list) and q != "size"})
