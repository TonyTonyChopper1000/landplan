"""Seamless textures for the house, made from filtered noise. No photos, so nothing to license.
    python scripts/blender/textures.py        needs numpy and pillow
Colour maps are near-white where the app tints them (one wood map serves oak and walnut)."""
import os

import numpy as np
from PIL import Image

OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "house", "tex"))
os.makedirs(OUT, exist_ok=True)
S = 512


def noise(seed, fx=1.0, fy=1.0, p=1.7, lo=0.0, hi=1e9, s=S):
    """Periodic noise: random spectrum with falloff p. fx, fy stretch it; lo, hi band-limit it. Range 0 to 1."""
    r = np.random.default_rng(seed)
    kx, ky = np.meshgrid(np.fft.fftfreq(s) * s, np.fft.fftfreq(s) * s)
    k = np.hypot(kx * fx, ky * fy)
    a = np.where((k > max(lo, 0.5)) & (k < hi), 1 / np.maximum(k, 1) ** p, 0)
    n = np.real(np.fft.ifft2(np.fft.fft2(r.standard_normal((s, s))) * a))
    n = (n - n.mean()) / n.std()
    return np.clip(n * 0.2 + 0.5, 0, 1)


def save(name, rgb, q=84):
    rgb = np.clip(rgb, 0, 1)
    if rgb.ndim == 2:
        rgb = np.repeat(rgb[..., None], 3, 2)
    Image.fromarray((rgb * 255).astype("uint8")).save(os.path.join(OUT, name + ".webp"), quality=q)


def normal(name, h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)])
    save(name + "_n", n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5, 90)


def tint(v, c0, c1):
    return np.asarray(c0) * (1 - v[..., None]) + np.asarray(c1) * v[..., None]


yy, xx = np.mgrid[0:S, 0:S] / S


def grain(seed):
    """Wood running along x."""
    warp = noise(seed, 5, 1.2, 2.2)
    rings = 0.5 + 0.5 * np.sin((yy * 9 + warp * 2.6) * 2 * np.pi)
    fibre = noise(seed + 1, 2.2, 0.12, 0.9)
    pores = noise(seed + 2, 1.5, 0.06, 0.2)
    return np.clip(0.80 + 0.10 * rings ** 1.5 + 0.30 * (fibre - 0.5) - 0.35 * np.clip(pores - 0.72, 0, 1), 0, 1)


g = grain(1)
save("wood", tint(g, (0.52, 0.42, 0.34), (1, 0.985, 0.965)))


# floor boards: six rows, staggered ends, each board its own shade
def boards(rows, seed):
    r = np.random.default_rng(seed)
    col, hgt = np.zeros((S, S)), np.ones((S, S))
    src = [grain(20 + i) for i in range(4)]
    for k in range(rows):
        a, b = k * S // rows, (k + 1) * S // rows
        cuts = sorted((r.uniform(0, 1) + np.array([0, 0.52])) % 1)
        shade = r.uniform(0.80, 1.0, 2)
        for j in range(2):
            m = (xx[0] >= cuts[0]) & (xx[0] < cuts[1]) if j == 0 else ~((xx[0] >= cuts[0]) & (xx[0] < cuts[1]))
            t = np.roll(src[r.integers(4)], r.integers(S), 0)
            col[a:b, m] = t[a:b, m] * shade[j]
        hgt[a:a + 2, :] = 0
        for c in cuts:
            i = int(c * S)
            hgt[a:b, i:i + 2] = 0
    return col, hgt


c, h = boards(8, 3)
save("planks", tint(c * (0.55 + 0.45 * h), (0.42, 0.32, 0.25), (1, 0.985, 0.96)))
normal("planks", h * 0.5 + c * 0.35, 2.2)


def tiles(nx, ny, grout, seed, vary, brick=False, vein=0.0):
    r = np.random.default_rng(seed)
    gx, gy = np.floor(xx * nx).astype(int) % nx, np.floor(yy * ny).astype(int) % ny
    fx, fy = xx * nx % 1, yy * ny % 1
    if brick:
        q = (xx * nx + (gy % 2) * 0.5) % nx
        gx, fx = np.floor(q).astype(int) % nx, q % 1
    ex, ey = np.minimum(fx, 1 - fx) / nx * S, np.minimum(fy, 1 - fy) / ny * S
    e = np.clip(np.minimum(ex, ey) / grout, 0, 1)
    v = r.uniform(1 - vary, 1, (ny, nx))[gy, gx]
    if vein:
        w = noise(seed + 5, 1, 1, 2.0)
        line = np.exp(-np.abs(w - 0.5) * 60) * noise(seed + 6, 1, 1, 1.8)
        v = v * (1 - vein * line - 0.10 * (noise(seed + 7, 1, 1, 1.9) - 0.5))
    return v, e


v, e = tiles(2, 2, 1.5, 4, 0.035, vein=0.55)          # vitrified marble, 600 mm at 1.2 m repeat
save("marble", tint(v * (0.72 + 0.28 * e), (0.40, 0.38, 0.36), (1, 0.99, 0.975)))
normal("marble", e, 0.7)
v, e = tiles(2, 4, 1.8, 6, 0.05, vein=0.15)           # wall tile, 600 x 300
save("walltile", v * (0.78 + 0.22 * e))
normal("walltile", e, 1.2)
v, e = tiles(4, 4, 2.2, 8, 0.14)                      # anti-skid, 300 mm
sp = noise(9, 1, 1, 0.5)
save("antiskid", v * (0.70 + 0.30 * e) * (0.90 + 0.2 * sp))
normal("antiskid", e * 0.8 + sp * 0.35, 1.8)
v, e = tiles(6, 12, 2.2, 10, 0.25, brick=True)        # pavers, 200 x 100
sp = noise(11, 1, 1, 0.7)
save("pavers", v * (0.62 + 0.38 * e) * (0.85 + 0.3 * sp))
normal("pavers", e + sp * 0.3, 1.6)

p = 0.6 * noise(12, 1, 1, 1.0, 4) + 0.4 * noise(13, 1, 1, 0.3, 30)
normal("plaster", p, 0.9)
# woven cloth: over-under threads with a little slub
n = 64
wx, wy = np.sin(xx * n * 2 * np.pi), np.sin(yy * n * 2 * np.pi)
weave = np.where((np.floor(xx * n * 2) + np.floor(yy * n * 2)) % 2 == 0, np.abs(wx), np.abs(wy))
slub = noise(14, 1, 1, 0.8)
save("fabric", 0.80 + 0.12 * weave + 0.16 * (slub - 0.5))
normal("fabric", weave * 0.7 + slub * 0.5, 0.8)
# rug: fine stripes inside a border
rg = 0.86 + 0.08 * weave + 0.12 * (slub - 0.5)
save("rug", rg - 0.12 * ((yy * 16 % 1) < 0.10) - 0.05 * ((yy * 16 % 1 > 0.45) & (yy * 16 % 1 < 0.5)))
sp = noise(15, 1, 1, 0.25)
save("granite", 0.10 + 0.10 * noise(16, 1, 1, 1.2) + 0.55 * np.clip(sp - 0.70, 0, 1) * 2)

b = noise(17, 1, 1, 1.4)
f = noise(18, 1.6, 0.8, 0.25)
save("grass", tint(np.clip(0.55 * b + 0.75 * f - 0.15, 0, 1), (0.16, 0.24, 0.08), (0.47, 0.57, 0.25)))
normal("grass", f, 1.6)
a = noise(19, 1, 1, 0.3)
save("asphalt", 0.30 + 0.16 * (a - 0.5) + 0.06 * (noise(20, 1, 1, 2) - 0.5))
save("concrete", 0.86 + 0.14 * (noise(21, 1, 1, 1.5) - 0.5) + 0.06 * (noise(22, 1, 1, 0.4) - 0.5))


# pictures for the frames: layered hills, soft shapes, line work
def art(k):
    im = np.ones((S, S, 3)) * np.array([(0.93, 0.95, 0.95), (0.95, 0.94, 0.91), (0.90, 0.93, 0.96)][k])
    pal = [[(0.62, 0.78, 0.84), (0.33, 0.56, 0.68), (0.13, 0.33, 0.45), (0.05, 0.17, 0.26)],
           [(0.80, 0.70, 0.56), (0.24, 0.42, 0.48), (0.58, 0.68, 0.62), (0.13, 0.22, 0.28)],
           [(0.45, 0.66, 0.82), (0.86, 0.80, 0.68), (0.16, 0.38, 0.58), (0.07, 0.18, 0.30)]][k]
    r = np.random.default_rng(40 + k)
    if k == 0:
        im[np.hypot(xx - 0.68, yy - 0.28) < 0.10] = (0.95, 0.80, 0.55)
        for i, c in enumerate(pal):
            y0 = 0.42 + 0.14 * i + 0.09 * np.sin(xx * (5 + i * 2) + i * 1.7) + 0.03 * np.sin(xx * 17 + i)
            im[yy > y0] = c
    else:
        for i in range(6):
            x0, y0, a0, b0, t = r.uniform(0.2, 0.8), r.uniform(0.2, 0.8), r.uniform(0.10, 0.28), r.uniform(0.10, 0.28), r.uniform(0, 3)
            u, w = (xx - x0) * np.cos(t) + (yy - y0) * np.sin(t), -(xx - x0) * np.sin(t) + (yy - y0) * np.cos(t)
            m = (u / a0) ** 2 + (w / b0) ** 2 < 1
            im[m] = im[m] * 0.12 + np.array(pal[i % 4]) * 0.88
        for i in range(3):
            im[np.abs(yy - 0.3 - 0.2 * i - 0.12 * np.sin(xx * 6 + i * 2)) < 0.004] = pal[3]
    return np.clip(im * (0.95 + 0.1 * noise(50 + k, 1, 1, 0.8))[..., None], 0, 1)


save("art", np.concatenate([art(0), art(1), art(2)], 1)[::2, ::2], 86)
print(sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024, "KB in", len(os.listdir(OUT)), "textures")
