"""The house kit: every item as a function. See lib.py for the frame (front faces -y, metres)."""
import math
import random

from lib import Item

ITEMS = {}


def item(name, cat, id, **meta):
    def wrap(f):
        ITEMS[id] = dict(id=id, name=name, cat=cat, build=f, **meta)
        return f
    return wrap


def legs(o, w, d, h, r, mat, inset=0.05, splay=0.0, square=False):
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * (w / 2 - inset), sy * (d / 2 - inset)
            if square:
                o.box(r * 2, r * 2, h, mat, (x, y, 0))
            else:
                o.tube([(x + sx * splay, y + sy * splay, 0), (x, y, h)], r, mat, 10)


# ------------------------------------------------------------------ living
def sofa(o, w, seats, arm=0.17):
    d = 0.92
    o.box(w - 0.06, d - 0.10, 0.12, "wood_dark", (0, 0.02, 0.10), bevel=0.01)
    legs(o, w - 0.12, d - 0.16, 0.11, 0.018, "wood_dark", 0.03)
    o.cushion(w - 0.02, d - 0.04, 0.16, "fabric", (0, 0.0, 0.19), puff=0.05)
    inner = w - 2 * arm
    sw = inner / seats
    for i in range(seats):
        x = -inner / 2 + sw * (i + 0.5)
        o.cushion(sw - 0.012, 0.66, 0.17, "fabric", (x, -0.11, 0.32), puff=0.30)
        o.cushion(sw - 0.02, 0.20, 0.44, "fabric", (x, 0.235, 0.43), (-11, 0, 0), puff=0.35)
    o.cushion(inner + 0.1, 0.15, 0.58, "fabric", (0, d / 2 - 0.085, 0.24), puff=0.1)
    for s in (-1, 1):
        o.cushion(arm, d - 0.03, 0.44, "fabric", (s * (w / 2 - arm / 2), 0, 0.20), puff=0.16)
    o.cushion(0.44, 0.15, 0.42, "accent", (-inner / 2 + 0.26, 0.02, 0.49), (-24, 0, 14), puff=0.7)
    if seats > 1:
        o.cushion(0.42, 0.14, 0.40, "linen", (inner / 2 - 0.25, 0.02, 0.49), (-22, 0, -12), puff=0.7)


@item("Three-seat sofa", "Living", "sofa3")
def _(o):
    sofa(o, 2.15, 3)


@item("Two-seat sofa", "Living", "sofa2")
def _(o):
    sofa(o, 1.6, 2)


@item("Armchair", "Living", "armchair")
def _(o):
    legs(o, 0.66, 0.64, 0.24, 0.016, "wood", 0.04, 0.03)
    o.cushion(0.70, 0.70, 0.14, "accent", (0, 0, 0.22), puff=0.1)
    o.cushion(0.52, 0.58, 0.14, "accent", (0, -0.05, 0.33), puff=0.35)
    o.cushion(0.62, 0.16, 0.56, "accent", (0, 0.28, 0.32), (-12, 0, 0), puff=0.3)
    for s in (-1, 1):
        o.cushion(0.11, 0.62, 0.32, "accent", (s * 0.325, -0.02, 0.28), puff=0.2)
    o.cushion(0.38, 0.12, 0.28, "linen", (0, 0.12, 0.47), (-18, 0, 0), puff=0.6)


@item("Coffee table", "Living", "coffee_table")
def _(o):
    o.box(1.10, 0.60, 0.035, "wood", (0, 0, 0.365), bevel=0.012, seg=3)
    o.box(0.96, 0.46, 0.02, "wood", (0, 0, 0.14), bevel=0.006)
    legs(o, 1.06, 0.56, 0.37, 0.016, "metal_dark", 0.06, 0.02)
    for i, (m, w) in enumerate((("book2", 0.24), ("book3", 0.21), ("book1", 0.19))):
        o.box(w, 0.17, 0.025, m, (-0.28, 0.02, 0.40 + i * 0.026), (0, 0, 8 - i * 9), bevel=0.003)
    o.lathe([(0.03, 0), (0.075, 0.02), (0.09, 0.07), (0.055, 0.14), (0.04, 0.17), (0.045, 0.18)], "ceramic", (0.27, 0.03, 0.40))
    r = random.Random(4)
    o.leaves([((0.27, 0.03, 0.56), (math.cos(a) * 0.5, math.sin(a) * 0.5, 1), 0.20 + r.random() * 0.08, 0.05, 0.03)
              for a in [i * 0.9 for i in range(8)]], "leaf2")


@item("TV and unit", "Living", "tv_unit")
def _(o):
    o.box(1.80, 0.38, 0.34, "wood", (0, 0.0, 0.12), bevel=0.008)
    o.box(1.70, 0.32, 0.12, "metal_dark", (0, 0.01, 0), bevel=0.004)
    for i in range(3):
        o.box(0.585, 0.018, 0.29, "lacquer", (-0.595 + 0.595 * i, -0.196, 0.145), bevel=0.003)
    o.box(1.46, 0.035, 0.84, "metal_dark", (0, 0.10, 0.60), bevel=0.008)
    o.box(1.43, 0.004, 0.81, "screen", (0, 0.081, 0.615), bevel=0.001)
    o.box(0.10, 0.05, 0.16, "metal_dark", (0, 0.13, 0.46))
    o.box(0.90, 0.09, 0.06, "metal_dark", (0, -0.03, 0.46), bevel=0.02, seg=3)


@item("Rug", "Living", "rug", solid=False)
def _(o):
    o.box(2.3, 1.6, 0.012, "rug", bevel=0.004)


@item("Floor lamp", "Living", "floor_lamp")
def _(o):
    o.cyl(0.15, 0.025, "metal_dark", n=32)
    o.tube([(0, 0, 0.02), (0, 0, 1.36)], 0.011, "brass", 12)
    o.lathe([(0.20, 0), (0.15, 0.30)], "lamp", (0, 0, 1.28), 32)


@item("Side table", "Living", "side_table")
def _(o):
    o.cyl(0.22, 0.025, "stone", (0, 0, 0.50), n=36, bevel=0.006)
    o.cyl(0.015, 0.49, "brass", (0, 0, 0.01), n=12)
    o.cyl(0.15, 0.015, "brass", n=32)


@item("Bookshelf", "Study", "bookshelf")
def _(o):
    w, d, h = 0.90, 0.30, 1.90
    for s in (-1, 1):
        o.box(0.025, d, h, "wood", (s * (w / 2 - 0.0125), 0, 0))
    o.box(w - 0.04, 0.012, h - 0.04, "wood_light", (0, d / 2 - 0.008, 0.02))
    r = random.Random(7)
    for k in range(6):
        z = 0.05 + k * 0.364
        o.box(w - 0.05, d - 0.01, 0.022, "wood", (0, 0, z))
        if k == 5:
            break
        x = -w / 2 + 0.05
        end = w / 2 - (0.30 if k % 2 else 0.06)
        while x < end:
            t = r.uniform(0.018, 0.045)
            hh = r.uniform(0.18, 0.28)
            o.box(t, r.uniform(0.15, 0.20), hh, r.choice(["book1", "book2", "book3", "linen", "accent"]), (x + t / 2, 0.02, z + 0.022), bevel=0.002, seg=1)
            x += t + 0.002
        if k % 2:
            o.lathe([(0.04, 0), (0.065, 0.05), (0.03, 0.13), (0.035, 0.15)], "ceramic", (w / 2 - 0.15, 0, z + 0.022))


@item("Tall plant", "Living", "plant_tall", round=True)
def _(o):
    o.lathe([(0.13, 0), (0.17, 0.02), (0.20, 0.34), (0.19, 0.36), (0.17, 0.33)], "pot", (0, 0, 0), 32)
    o.cyl(0.17, 0.01, "soil", (0, 0, 0.32), n=24, bevel=0)
    r = random.Random(3)
    blades = []
    for k in range(4):
        a = k * 1.7
        top = (0.10 * math.cos(a), 0.10 * math.sin(a), 0.85 + 0.16 * k)
        o.tube([(0.03 * math.cos(a), 0.03 * math.sin(a), 0.32), (0.05 * math.cos(a), 0.05 * math.sin(a), 0.6), top], 0.010, "bark", 6)
        for i in range(11):
            b = a + i * 2.4
            z = top[2] - 0.32 + i * 0.033
            blades.append(((top[0] * 0.8, top[1] * 0.8, z), (math.cos(b), math.sin(b), 0.35 + r.random() * 0.8), 0.24 + r.random() * 0.10, 0.12 + r.random() * 0.04, 0.10))
    o.leaves(blades, "leaf")


@item("Potted plant", "Outdoor", "plant_small", round=True)
def _(o):
    o.lathe([(0.10, 0), (0.15, 0.24), (0.165, 0.25), (0.165, 0.28), (0.14, 0.28), (0.135, 0.24)], "pot", (0, 0, 0), 28)
    o.cyl(0.135, 0.01, "soil", (0, 0, 0.235), n=20, bevel=0)
    r = random.Random(5)
    o.leaves([((0, 0, 0.24), (math.cos(i * 2.4), math.sin(i * 2.4), 0.5 + 1.6 * r.random()), 0.28 + r.random() * 0.16, 0.055, 0.12)
              for i in range(26)], "leaf2")


@item("Wide picture", "Living", "art_wide", z=1.35, solid=False)
def _(o):
    o.box(1.10, 0.03, 0.72, "wood_dark", bevel=0.004)
    o.box(1.05, 0.006, 0.67, "linen", (0, -0.015, 0.025), bevel=0.001)
    o.box(0.90, 0.004, 0.52, "art", (0, -0.019, 0.10), bevel=0)


@item("Tall picture", "Living", "art_tall", z=1.25, solid=False)
def _(o):
    o.box(0.55, 0.03, 0.78, "wood", bevel=0.004)
    o.box(0.51, 0.006, 0.74, "linen", (0, -0.015, 0.02), bevel=0.001)
    o.box(0.38, 0.004, 0.58, "art", (0, -0.019, 0.10), bevel=0)


# ------------------------------------------------------------------ dining
def table(o, w, d):
    o.box(w, d, 0.04, "wood", (0, 0, 0.71), bevel=0.012, seg=3)
    o.box(w - 0.22, d - 0.22, 0.07, "wood", (0, 0, 0.64), bevel=0.004)
    legs(o, w - 0.08, d - 0.08, 0.71, 0.026, "wood", 0.06, 0.015)


@item("Dining table, four", "Dining", "dining4")
def _(o):
    table(o, 1.25, 0.82)


@item("Dining table, six", "Dining", "dining6")
def _(o):
    table(o, 1.75, 0.90)
    o.lathe([(0.05, 0), (0.15, 0.03), (0.18, 0.08), (0.17, 0.08), (0.04, 0.02)], "ceramic", (0, 0, 0.75), 32)


@item("Dining chair", "Dining", "chair")
def _(o):
    legs(o, 0.42, 0.42, 0.43, 0.014, "wood", 0.03, 0.02)
    o.cushion(0.45, 0.45, 0.065, "fabric", (0, -0.01, 0.42), puff=0.4)
    for s in (-1, 1):
        o.tube([(s * 0.185, 0.18, 0.42), (s * 0.185, 0.225, 0.84)], 0.013, "wood", 8)
    o.cushion(0.43, 0.045, 0.27, "fabric", (0, 0.212, 0.57), (-6, 0, 0), puff=0.4)


@item("Hanging lamp", "Dining", "pendant", z="ceiling", solid=False, round=True)
def _(o):  # hangs down from z = 0
    o.cyl(0.05, 0.02, "metal_dark", (0, 0, -0.02), n=20)
    o.tube([(0, 0, -0.02), (0, 0, -0.72)], 0.004, "metal_dark", 6)
    o.lathe([(0.025, 0), (0.06, -0.03), (0.17, -0.17), (0.175, -0.20)], "metal_dark", (0, 0, -0.70), 36)
    o.ball(0.055, "lamp", (0, 0, -0.86), u=14, v=8)


@item("Sideboard", "Dining", "sideboard")
def _(o):
    o.box(1.40, 0.42, 0.62, "wood", (0, 0, 0.16), bevel=0.008)
    legs(o, 1.36, 0.38, 0.17, 0.016, "metal_dark", 0.06, 0.01)
    for i in range(4):
        o.box(0.335, 0.016, 0.57, "wood", (-0.514 + 0.343 * i, -0.216, 0.185), bevel=0.004)
        o.box(0.012, 0.02, 0.14, "brass", (-0.514 + 0.343 * i + (0.135 if i % 2 == 0 else -0.135), -0.234, 0.42), bevel=0.003)
    o.lathe([(0.05, 0), (0.09, 0.06), (0.10, 0.14), (0.04, 0.26), (0.05, 0.30)], "ceramic", (0.45, 0, 0.78))
    o.lathe([(0.04, 0), (0.06, 0.03), (0.03, 0.16), (0.03, 0.18)], "accent", (0.27, 0.03, 0.78))


# ------------------------------------------------------------------ bedroom
def bed(o, w, l=2.05):
    yb = l / 2
    o.box(w - 0.16, l - 0.30, 0.10, "wood_dark", (0, -0.04, 0))
    o.box(w, l - 0.08, 0.20, "wood", (0, -0.04, 0.10), bevel=0.012, seg=3)
    n = max(3, round(w / 0.3))
    o.box(w + 0.02, 0.05, 1.02, "wood", (0, yb - 0.025, 0), bevel=0.008)
    for i in range(n):
        cw = (w - 0.02) / n
        o.cushion(cw - 0.004, 0.08, 0.66, "fabric", (-(w - 0.02) / 2 + cw * (i + 0.5), yb - 0.08, 0.34), puff=0.35)
    o.cushion(w - 0.06, l - 0.20, 0.23, "linen", (0, -0.06, 0.29), puff=0.05)
    # duvet: hangs a little over the sides, folded back near the pillows
    o.cushion(w + 0.02, l * 0.62, 0.15, "linen", (0, -l / 2 + l * 0.31 + 0.03, 0.42), puff=0.35)
    o.cushion(w - 0.01, 0.24, 0.10, "linen", (0, -l / 2 + l * 0.63, 0.51), puff=0.5)
    o.cushion(w + 0.05, l * 0.24, 0.155, "accent", (0, -l / 2 + l * 0.20, 0.435), puff=0.3)
    k = 1 if w < 1.2 else 2
    pw = (w - 0.16) / k
    for i in range(k):
        x = -(w - 0.16) / 2 + pw * (i + 0.5)
        o.cushion(pw - 0.05, 0.40, 0.15, "linen", (x, yb - 0.30, 0.52), (22, 0, 0), puff=0.7)
        o.cushion(min(0.48, pw - 0.12), 0.14, 0.36, "accent" if i else "fabric", (x, yb - 0.50, 0.53), (-30, 0, 0), puff=0.7)


@item("King bed", "Bedroom", "bed_king")
def _(o):
    bed(o, 1.8)


@item("Queen bed", "Bedroom", "bed_queen")
def _(o):
    bed(o, 1.5)


@item("Single bed", "Bedroom", "bed_single")
def _(o):
    bed(o, 0.95, 1.98)


@item("Bedside table and lamp", "Bedroom", "nightstand")
def _(o):
    o.box(0.44, 0.38, 0.36, "wood", (0, 0, 0.12), bevel=0.01)
    legs(o, 0.42, 0.36, 0.13, 0.012, "metal_dark", 0.04)
    for z in (0.135, 0.31):
        o.box(0.41, 0.014, 0.155, "lacquer", (0, -0.195, z), bevel=0.003)
        o.cyl(0.010, 0.02, "brass", (0, -0.20, z + 0.078), (90, 0, 0), n=10)
    o.lathe([(0.055, 0), (0.06, 0.01), (0.035, 0.05), (0.06, 0.12), (0.02, 0.20), (0.012, 0.26)], "ceramic", (0.06, 0.05, 0.48))
    o.lathe([(0.12, 0), (0.085, 0.17)], "lamp", (0.06, 0.05, 0.70), 28)
    o.box(0.13, 0.18, 0.02, "book2", (-0.12, -0.03, 0.48), (0, 0, 12), bevel=0.002)


def wardrobe(o, w, n):
    d, h = 0.60, 2.20
    o.box(w, d - 0.03, h - 0.08, "wood", (0, 0.015, 0.08), bevel=0.006)
    o.box(w - 0.06, d - 0.10, 0.08, "metal_dark", (0, 0.02, 0))
    dw = w / n
    for i in range(n):
        x = -w / 2 + dw * (i + 0.5)
        o.box(dw - 0.006, 0.02, h - 0.10, "lacquer" if i != n - 1 or n < 3 else "wood", (x, -d / 2 + 0.02, 0.09), bevel=0.003)
        s = 1 if i % 2 == 0 else -1
        o.box(0.012, 0.028, 0.42, "metal", (x + s * (dw / 2 - 0.05), -d / 2 - 0.002, 0.95), bevel=0.004)


@item("Wardrobe, two doors", "Bedroom", "wardrobe2")
def _(o):
    wardrobe(o, 1.0, 2)


@item("Wardrobe, four doors", "Bedroom", "wardrobe4")
def _(o):
    wardrobe(o, 1.8, 4)


@item("Dressing table", "Bedroom", "dresser")
def _(o):
    o.box(0.95, 0.42, 0.14, "wood", (0, 0, 0.60), bevel=0.008)
    for x in (-0.235, 0.235):
        o.box(0.455, 0.014, 0.11, "lacquer", (x, -0.215, 0.615), bevel=0.003)
        o.cyl(0.010, 0.02, "brass", (x, -0.22, 0.67), (90, 0, 0), n=10)
    legs(o, 0.92, 0.40, 0.61, 0.014, "wood", 0.04, 0.01)
    o.cyl(0.36, 0.02, "brass", (0, 0.185, 1.18), (90, 0, 0), n=48, bevel=0.004)
    o.cyl(0.345, 0.005, "mirror", (0, 0.172, 1.18), (90, 0, 0), n=48, bevel=0)
    o.cushion(0.40, 0.34, 0.10, "accent", (0, -0.24, 0.38), puff=0.4)
    for s in (-1, 1):
        for q in (-1, 1):
            o.tube([(s * 0.16, -0.24 + q * 0.13, 0), (s * 0.13, -0.24 + q * 0.10, 0.39)], 0.011, "wood", 8)
    o.lathe([(0.025, 0), (0.03, 0.08), (0.012, 0.09), (0.012, 0.12)], "glass", (0.32, 0.05, 0.74), 14)
    o.lathe([(0.03, 0), (0.035, 0.05), (0.03, 0.06)], "ceramic", (0.24, 0.08, 0.74), 14)


# ------------------------------------------------------------------ study
@item("Desk", "Study", "desk")
def _(o):
    o.box(1.30, 0.60, 0.032, "wood", (0, 0, 0.71), bevel=0.008, seg=3)
    for s in (-1, 1):
        o.tube([(s * 0.60, -0.25, 0), (s * 0.60, -0.25, 0.70), (s * 0.60, 0.25, 0.70), (s * 0.60, 0.25, 0)], 0.016, "metal_dark", 8)
    o.box(0.36, 0.44, 0.42, "lacquer", (0.38, 0.04, 0.28), bevel=0.005)
    o.box(0.32, 0.22, 0.012, "metal", (-0.08, -0.06, 0.742), bevel=0.004)
    o.box(0.32, 0.010, 0.21, "metal", (-0.08, 0.062, 0.745), (-14, 0, 0), bevel=0.003)
    o.box(0.305, 0.004, 0.19, "screen", (-0.08, 0.055, 0.756), (-14, 0, 0), bevel=0)
    o.cyl(0.07, 0.015, "metal_dark", (-0.50, 0.15, 0.742), n=24)
    o.tube([(-0.50, 0.15, 0.75), (-0.54, 0.17, 1.05), (-0.40, 0.08, 1.20)], 0.007, "metal_dark", 8)
    o.lathe([(0.02, 0.05), (0.065, -0.03)], "lamp", (-0.39, 0.075, 1.16), 20)


@item("Desk chair", "Study", "office_chair", round=True)
def _(o):
    for i in range(5):
        a = i * 2 * math.pi / 5 + 0.3
        o.tube([(0, 0, 0.09), (0.27 * math.cos(a), 0.27 * math.sin(a), 0.065)], 0.016, "metal_dark", 8)
        o.ball(0.03, "rubber", (0.27 * math.cos(a), 0.27 * math.sin(a), 0.03), u=10, v=6)
    o.cyl(0.024, 0.34, "metal", (0, 0, 0.09), n=14)
    o.cushion(0.48, 0.47, 0.08, "fabric", (0, -0.01, 0.42), puff=0.4)
    o.cushion(0.44, 0.07, 0.50, "fabric", (0, 0.24, 0.54), (-8, 0, 0), puff=0.4)
    o.tube([(0, 0.10, 0.42), (0, 0.27, 0.42), (0, 0.28, 0.66)], 0.016, "metal_dark", 8)
    for s in (-1, 1):
        o.tube([(s * 0.16, 0.05, 0.42), (s * 0.27, 0.05, 0.44), (s * 0.27, 0.05, 0.64)], 0.011, "metal_dark", 8)
        o.box(0.05, 0.25, 0.025, "rubber", (s * 0.27, 0.0, 0.64), bevel=0.01)


# ------------------------------------------------------------------ kitchen (modules stand side by side; back at +y)
KD = 0.60


def carcass(o, w, doors=True, drawers=False):
    o.box(w, KD - 0.10, 0.10, "metal_dark", (0, 0.05, 0), bevel=0)
    o.box(w, KD - 0.03, 0.74, "lacquer", (0, 0.015, 0.10), bevel=0.001)
    if drawers:
        for z, h in ((0.105, 0.29), (0.40, 0.22), (0.625, 0.21)):
            o.box(w - 0.006, 0.018, h - 0.006, "lacquer", (0, -KD / 2 + 0.021, z), bevel=0.003)
            o.box(w * 0.5, 0.014, 0.010, "metal", (0, -KD / 2 + 0.004, z + h - 0.05), bevel=0.003)
    elif doors:
        o.box(w - 0.006, 0.018, 0.73, "lacquer", (0, -KD / 2 + 0.021, 0.105), bevel=0.003)
        o.box(0.010, 0.014, 0.20, "metal", (w / 2 - 0.05, -KD / 2 + 0.004, 0.60), bevel=0.003)
    o.box(w, KD + 0.02, 0.035, "stone", (0, -0.01, 0.84), bevel=0.002)


@item("Counter with drawers", "Kitchen", "counter_drawers", stretch=True)
def _(o):
    carcass(o, 0.6, drawers=True)


@item("Counter with door", "Kitchen", "counter", stretch=True)
def _(o):
    carcass(o, 0.6)


@item("Kitchen sink", "Kitchen", "counter_sink")
def _(o):
    carcass(o, 0.8, doors=False)
    for s in (-1, 1):
        o.box(0.394, 0.018, 0.73, "lacquer", (s * 0.2, -KD / 2 + 0.021, 0.105), bevel=0.003)
        o.box(0.010, 0.014, 0.20, "metal", (s * 0.05, -KD / 2 + 0.004, 0.60), bevel=0.003)
    o.box(0.58, 0.42, 0.006, "metal", (0, -0.03, 0.874), bevel=0.002)
    o.box(0.52, 0.36, 0.004, "metal_dark", (0, -0.03, 0.879), bevel=0)
    o.tube([(0, 0.22, 0.875), (0, 0.22, 1.13), (0, 0.18, 1.18), (0, 0.08, 1.18), (0, 0.05, 1.14)], 0.011, "metal", 10)


@item("Hob", "Kitchen", "counter_hob")
def _(o):
    carcass(o, 0.7, drawers=True)
    o.box(0.62, 0.44, 0.010, "screen", (0, -0.03, 0.875), bevel=0.003)
    for x, y, r in ((-0.17, 0.05, 0.055), (0.17, 0.05, 0.045), (0, -0.10, 0.04)):
        o.cyl(r, 0.012, "metal_dark", (x, y, 0.885), n=20)
        for a in range(4):
            o.box(r * 2.4, 0.008, 0.010, "metal_dark", (x, y, 0.902), (0, 0, a * 45), bevel=0)
    for x in (-0.12, -0.04, 0.04, 0.12):
        o.cyl(0.015, 0.018, "metal", (x, -0.215, 0.885), n=14)
    o.lathe([(0.085, 0), (0.10, 0.01), (0.10, 0.09), (0.105, 0.095)], "metal", (-0.17, 0.05, 0.912), 28)
    o.lathe([(0.105, 0), (0.06, 0.025), (0.012, 0.03), (0.012, 0.05)], "metal", (-0.17, 0.05, 1.007), 28)


@item("Wall cupboard", "Kitchen", "wall_cupboard", z=1.45, stretch=True, solid=False)
def _(o):
    o.box(0.6, 0.31, 0.70, "lacquer", (0, 0.015, 0), bevel=0.002)
    o.box(0.594, 0.018, 0.69, "lacquer", (0, -0.151, 0.005), bevel=0.003)
    o.box(0.20, 0.012, 0.010, "metal", (0, -0.165, 0.03), bevel=0.003)


@item("Chimney hood", "Kitchen", "hood", z=1.50, solid=False)
def _(o):
    o.loft([[(-0.33, -0.25, 0), (0.33, -0.25, 0), (0.33, 0.24, 0), (-0.33, 0.24, 0)],
            [(-0.33, -0.25, 0.05), (0.33, -0.25, 0.05), (0.33, 0.24, 0.05), (-0.33, 0.24, 0.05)],
            [(-0.14, -0.03, 0.26), (0.14, -0.03, 0.26), (0.14, 0.24, 0.26), (-0.14, 0.24, 0.26)],
            [(-0.14, -0.03, 0.72), (0.14, -0.03, 0.72), (0.14, 0.24, 0.72), (-0.14, 0.24, 0.72)]], "metal", sub=0)


@item("Fridge", "Kitchen", "fridge")
def _(o):
    o.box(0.68, 0.62, 1.78, "metal", (0, 0.035, 0.03), bevel=0.012, seg=3)
    o.box(0.62, 0.55, 0.04, "metal_dark", (0, 0.03, 0))
    o.box(0.672, 0.05, 1.12, "metal", (0, -0.31, 0.04), bevel=0.012, seg=3)
    o.box(0.672, 0.05, 0.62, "metal", (0, -0.31, 1.18), bevel=0.012, seg=3)
    o.box(0.02, 0.03, 0.50, "metal_dark", (-0.29, -0.345, 0.60), bevel=0.006)
    o.box(0.02, 0.03, 0.30, "metal_dark", (-0.29, -0.345, 1.24), bevel=0.006)


# ------------------------------------------------------------------ bathroom and utility
@item("Toilet", "Bathroom", "wc")
def _(o):
    def ring(rx, ry, z, cy):
        return [(rx * math.cos(a), cy + ry * math.sin(a), z) for a in (2 * math.pi * i / 16 for i in range(16))]
    o.loft([ring(0.11, 0.20, 0, 0.06), ring(0.12, 0.21, 0.05, 0.05), ring(0.13, 0.22, 0.20, 0.02),
            ring(0.175, 0.27, 0.34, -0.04), ring(0.185, 0.28, 0.39, -0.05)], "ceramic")
    o.loft([ring(0.188, 0.285, 0, -0.05), ring(0.19, 0.288, 0.02, -0.05), ring(0.18, 0.275, 0.035, -0.05)], "plastic", at=(0, 0, 0.392))
    o.box(0.37, 0.17, 0.40, "ceramic", (0, 0.255, 0.38), bevel=0.03, seg=4)
    o.box(0.385, 0.185, 0.03, "ceramic", (0, 0.255, 0.78), bevel=0.012, seg=3)
    o.cyl(0.022, 0.01, "metal", (0, 0.255, 0.81), n=18)


@item("Basin and mirror", "Bathroom", "vanity")
def _(o):
    o.box(0.66, 0.44, 0.40, "wood", (0, 0.0, 0.36), bevel=0.006)
    o.box(0.64, 0.016, 0.185, "wood", (0, -0.226, 0.37), bevel=0.003)
    o.box(0.64, 0.016, 0.185, "wood", (0, -0.226, 0.565), bevel=0.003)
    o.box(0.70, 0.46, 0.03, "stone", (0, 0, 0.76), bevel=0.004)
    o.lathe([(0.10, 0), (0.17, 0.02), (0.195, 0.11), (0.185, 0.115), (0.16, 0.05), (0.03, 0.03)], "ceramic", (0, -0.03, 0.79), 36)
    o.tube([(0, 0.17, 0.79), (0, 0.17, 1.03), (0, 0.06, 1.03), (0, 0.055, 1.0)], 0.011, "metal", 10)
    o.box(0.62, 0.02, 0.80, "metal_dark", (0, 0.21, 1.12), bevel=0.004)
    o.box(0.60, 0.004, 0.78, "mirror", (0, 0.198, 1.13), bevel=0)


@item("Shower", "Bathroom", "shower")
def _(o):
    o.box(0.90, 0.90, 0.03, "ceramic", bevel=0.006)
    o.box(0.90, 0.010, 1.95, "glass", (0, -0.44, 0.03), bevel=0)
    o.box(0.02, 0.02, 1.97, "metal", (-0.44, -0.44, 0.03), bevel=0.002)
    o.box(0.90, 0.02, 0.02, "metal", (0, -0.44, 1.98), bevel=0.002)
    o.tube([(0.10, 0.44, 1.00), (0.10, 0.41, 1.02), (0.10, 0.41, 2.05), (0.10, 0.12, 2.09)], 0.011, "metal", 10)
    o.cyl(0.11, 0.012, "metal", (0.10, 0.12, 2.055), n=32)
    o.box(0.14, 0.04, 0.05, "metal", (0.10, 0.425, 1.05), bevel=0.01)
    o.cyl(0.05, 0.004, "metal_dark", (0, 0, 0.031), n=20, bevel=0)


@item("Bathtub", "Bathroom", "bathtub")
def _(o):
    def oval(rx, ry, z):
        return [(math.copysign(abs(math.cos(a)) ** 0.6, math.cos(a)) * rx, math.copysign(abs(math.sin(a)) ** 0.6, math.sin(a)) * ry, z)
                for a in (2 * math.pi * i / 28 for i in range(28))]
    o.loft([oval(0.70, 0.29, 0), oval(0.76, 0.33, 0.25), oval(0.83, 0.38, 0.56), oval(0.80, 0.35, 0.58), oval(0.74, 0.30, 0.40), oval(0.62, 0.22, 0.14)], "ceramic")
    o.tube([(-0.55, 0.42, 0), (-0.55, 0.42, 0.80), (-0.55, 0.28, 0.84), (-0.55, 0.24, 0.78)], 0.014, "metal", 10)


@item("Washing machine", "Utility", "washer")
def _(o):
    o.box(0.60, 0.58, 0.85, "plastic", (0, 0.01, 0), bevel=0.012, seg=3)
    o.cyl(0.20, 0.03, "metal", (0, -0.285, 0.42), (90, 0, 0), n=40)
    o.cyl(0.155, 0.035, "screen", (0, -0.292, 0.42), (90, 0, 0), n=40)
    o.box(0.56, 0.006, 0.09, "metal_dark", (0, -0.282, 0.735), bevel=0.001)
    o.cyl(0.03, 0.02, "metal", (0.10, -0.29, 0.78), (90, 0, 0), n=20)


@item("Water heater", "Bathroom", "geyser", z=1.95, solid=False)
def _(o):
    o.cyl(0.18, 0.48, "plastic", (0, 0, 0.0), n=32, bevel=0.03)
    o.cyl(0.03, 0.01, "accent", (0, -0.18, 0.16), (90, 0, 0), n=16)


@item("Store rack", "Utility", "rack")
def _(o):
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.box(0.025, 0.025, 1.80, "metal_dark", (sx * 0.43, sy * 0.18, 0))
    r = random.Random(2)
    for k in range(5):
        z = 0.10 + k * 0.41
        o.box(0.90, 0.40, 0.02, "wood_light", (0, 0, z))
        if k < 4:
            for i in range(3):
                o.box(0.22, 0.28, r.uniform(0.14, 0.28), r.choice(["linen", "fabric", "wood_light", "plastic"]), (-0.28 + i * 0.28, 0, z + 0.02), bevel=0.012)


# ------------------------------------------------------------------ puja
@item("Pooja mandir", "Puja", "mandir")
def _(o):
    o.box(0.86, 0.40, 0.55, "wood", bevel=0.008)
    for x in (-0.21, 0.21):
        o.box(0.40, 0.014, 0.46, "wood", (x, -0.205, 0.05), bevel=0.004)
        o.cyl(0.012, 0.02, "brass", (x * 0.18, -0.215, 0.29), (90, 0, 0), n=10)
    o.box(0.92, 0.46, 0.04, "ceramic", (0, 0, 0.55), bevel=0.008)
    for sx in (-1, 1):
        for y in (-0.16, 0.16):
            o.lathe([(0.030, 0), (0.030, 0.03), (0.018, 0.06), (0.026, 0.30), (0.018, 0.54), (0.030, 0.58), (0.030, 0.62)], "wood", (sx * 0.38, y, 0.59), 16)
    o.box(0.80, 0.02, 0.62, "wood_light", (0, 0.18, 0.59))
    o.box(0.90, 0.44, 0.05, "wood", (0, 0, 1.21), bevel=0.008)
    for i, (s, z) in enumerate(((0.62, 1.26), (0.48, 1.33), (0.34, 1.40), (0.20, 1.47))):
        o.box(s, s * 0.55, 0.07, "wood", (0, 0, z), bevel=0.012, seg=3)
    o.lathe([(0.05, 0), (0.075, 0.04), (0.05, 0.09), (0.02, 0.12), (0.028, 0.14), (0.003, 0.19)], "brass", (0, 0, 1.54), 20)
    o.lathe([(0.09, 0), (0.10, 0.02), (0.06, 0.05), (0.075, 0.13), (0.05, 0.20), (0.055, 0.26), (0.045, 0.30), (0.02, 0.36), (0.004, 0.40)], "brass", (0, 0.05, 0.59), 20)
    for s in (-1, 1):
        o.lathe([(0.04, 0), (0.045, 0.01), (0.012, 0.03), (0.012, 0.14), (0.05, 0.16), (0.045, 0.18)], "brass", (s * 0.24, -0.06, 0.59), 18)
        o.ball(0.014, "lamp", (s * 0.24, -0.06, 0.79), (1, 1, 1.8), 10, 8)
        o.ball(0.026, "brass", (s * 0.18, -0.12, 1.10), (1, 1, 1.2), 12, 8)
        o.tube([(s * 0.18, -0.12, 1.12), (s * 0.18, -0.12, 1.21)], 0.003, "brass", 6)


# ------------------------------------------------------------------ ceiling
@item("Ceiling fan", "Lighting", "fan", z="ceiling", solid=False, round=True)
def _(o):
    o.lathe([(0.06, 0), (0.05, -0.05), (0.02, -0.06)], "metal", (0, 0, 0), 20)
    o.tube([(0, 0, -0.05), (0, 0, -0.26)], 0.012, "metal", 10)
    o.lathe([(0.03, 0.02), (0.10, -0.01), (0.115, -0.06), (0.07, -0.09), (0.03, -0.10)], "metal", (0, 0, -0.26), 28)
    for i in range(3):
        a = i * 120
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        o.box(0.50, 0.125, 0.008, "wood_dark", (0.36 * c, 0.36 * s, -0.315), (7, 0, a), bevel=0.003)


@item("Ceiling light", "Lighting", "ceiling_light", z="ceiling", solid=False, round=True)
def _(o):
    o.cyl(0.17, 0.03, "metal", (0, 0, -0.03), n=36)
    o.lathe([(0.155, 0), (0.15, -0.03), (0.09, -0.055), (0.02, -0.06)], "lamp", (0, 0, -0.03), 36)


# ------------------------------------------------------------------ doors (hinge edge at x = 0, leaf 1 m wide and 1 m high units scaled by the app)
def leaf(o, w, h, mat, main=False):
    t = 0.04
    o.box(w, t, h, mat, (w / 2, 0, 0), bevel=0.003)
    for f in (-1, 1):
        if main:
            for r in range(4):
                for c in range(2):
                    o.box(w * 0.36, 0.014, h * 0.19, mat, (w * (0.27 + 0.46 * c), f * (t / 2 + 0.004), h * (0.05 + 0.235 * r)), bevel=0.006, seg=2)
        else:
            for z, hh in ((0.06, 0.34), (0.46, 0.48)):
                o.box(w * 0.74, 0.010, h * hh, mat, (w * 0.5, f * (t / 2 + 0.001), h * z), bevel=0.005, seg=2)
        x = w - 0.065
        if main:
            o.tube([(x, f * 0.03, 0.80), (x, f * 0.065, 0.82), (x, f * 0.065, 1.28), (x, f * 0.03, 1.30)], 0.011, "brass", 8)
        else:
            o.cyl(0.024, 0.008, "metal", (x, f * 0.024, 0.996), (90, 0, 0), n=18)
            o.tube([(x, f * 0.025, 1.0), (x, f * 0.06, 1.0), (x - 0.115, f * 0.06, 1.0)], 0.008, "metal", 8)


@item("Door leaf", "Hidden", "door")
def _(o):
    leaf(o, 0.9, 2.1, "wood")


@item("Main door leaf", "Hidden", "door_main")
def _(o):
    leaf(o, 1.05, 2.1, "wood_dark", True)


# ------------------------------------------------------------------ outdoors
@item("Garden chair", "Outdoor", "garden_chair")
def _(o):
    legs(o, 0.58, 0.58, 0.36, 0.014, "wood", 0.03, 0.02)
    o.box(0.60, 0.58, 0.03, "wood", (0, 0, 0.34), bevel=0.008)
    o.cushion(0.52, 0.52, 0.09, "linen", (0, -0.01, 0.37), puff=0.4)
    for i in range(6):
        o.box(0.06, 0.018, 0.42, "wood", (-0.225 + i * 0.09, 0.285, 0.36), (-10, 0, 0), bevel=0.004)
    for s in (-1, 1):
        o.box(0.05, 0.54, 0.025, "wood", (s * 0.295, 0, 0.56), bevel=0.008)
        o.tube([(s * 0.295, -0.22, 0.36), (s * 0.295, -0.22, 0.57)], 0.012, "wood", 8)


@item("Garden table", "Outdoor", "garden_table", round=True)
def _(o):
    o.cyl(0.27, 0.025, "wood", (0, 0, 0.44), n=36, bevel=0.006)
    for i in range(3):
        a = i * 2 * math.pi / 3
        o.tube([(0.22 * math.cos(a), 0.22 * math.sin(a), 0), (0.10 * math.cos(a), 0.10 * math.sin(a), 0.44)], 0.012, "wood", 8)
    o.lathe([(0.025, 0), (0.035, 0.03), (0.038, 0.08), (0.032, 0.08)], "ceramic", (0.06, 0.05, 0.465), 18)


@item("Jhula swing", "Outdoor", "jhula")
def _(o):
    for s in (-1, 1):
        o.tube([(s * 0.78, -0.42, 0), (s * 0.70, 0, 2.0), (s * 0.78, 0.42, 0)], 0.028, "metal_dark", 10)
        for y in (-0.20, 0.20):
            o.tube([(s * 0.52, 0, 1.98), (s * 0.52, y, 0.46)], 0.006, "brass", 6)
    o.tube([(-0.72, 0, 2.0), (0.72, 0, 2.0)], 0.032, "metal_dark", 10)
    o.box(1.16, 0.50, 0.045, "wood", (0, 0, 0.42), bevel=0.01)
    o.cushion(1.08, 0.46, 0.09, "linen", (0, 0, 0.465), puff=0.4)
    for x, m in ((-0.36, "accent"), (0.36, "fabric")):
        o.cushion(0.36, 0.12, 0.32, m, (x, 0.15, 0.55), (-14, 0, 0), puff=0.7)


@item("Planter box", "Outdoor", "planter")
def _(o):
    o.box(0.95, 0.30, 0.34, "pot", bevel=0.01)
    o.box(0.88, 0.23, 0.01, "soil", (0, 0, 0.335), bevel=0)
    r = random.Random(9)
    for m, k in (("leaf", 0), ("leaf2", 1)):
        o.leaves([((-0.40 + 0.8 * r.random(), r.uniform(-0.07, 0.07), 0.33), (r.uniform(-1, 1), r.uniform(-1, 1), 1.6), 0.20 + 0.14 * r.random(), 0.045, 0.06)
                  for _ in range(44)], m)


@item("Car", "Outdoor", "car")
def _(o):
    # body skinned from side stations: x half-widths at each height, y along the car (front at -y)
    L = 3.95
    st = [  # y, sill z, belt half width, belt z, bonnet/roof z, roof half width
        (-1.96, 0.36, 0.62, 0.52, 0.60, 0.52), (-1.88, 0.26, 0.76, 0.58, 0.68, 0.64), (-1.55, 0.22, 0.83, 0.68, 0.79, 0.70),
        (-0.95, 0.22, 0.85, 0.80, 0.93, 0.72), (-0.30, 0.22, 0.86, 0.88, 1.00, 0.74), (0.60, 0.22, 0.86, 0.90, 1.00, 0.74),
        (1.30, 0.22, 0.85, 0.92, 1.01, 0.72), (1.78, 0.28, 0.80, 0.90, 0.99, 0.68), (1.96, 0.42, 0.70, 0.82, 0.90, 0.60)]
    o.loft([[(-bw * 0.94, y, z0), (-bw, y, (z0 + bz) / 2), (-bw * 0.985, y, bz), (-rw, y, tz), (0, y, tz + 0.025), (rw, y, tz), (bw * 0.985, y, bz), (bw, y, (z0 + bz) / 2), (bw * 0.94, y, z0), (0, y, z0)]
            for y, z0, bw, bz, tz, rw in st], "paint", sub=2)
    # glasshouse and roof
    g = [(-0.98, 0.70, 0.94, 0.62, 0.96), (-0.28, 0.74, 0.96, 0.60, 1.40), (0.35, 0.74, 0.97, 0.61, 1.45), (1.05, 0.73, 0.97, 0.59, 1.41), (1.72, 0.66, 0.96, 0.56, 1.00)]
    o.loft([[(-bw, y, bz), (-tw, y, tz), (0, y, tz + 0.02), (tw, y, tz), (bw, y, bz), (0, y, bz - 0.05)] for y, bw, bz, tw, tz in g], "screen", sub=2)
    o.loft([[(-w, y, z), (0, y, z + 0.025), (w, y, z), (w * 0.96, y, z - 0.035), (0, y, z - 0.02), (-w * 0.96, y, z - 0.035)]
            for y, w, z in ((-0.30, 0.55, 1.375), (-0.05, 0.60, 1.435), (0.40, 0.605, 1.455), (0.90, 0.59, 1.44), (1.22, 0.53, 1.375))], "paint", sub=2)
    for s in (-1, 1):
        for a, b in (((-0.93, 0.70, 0.95), (-0.27, 0.565, 1.39)), ((0.42, 0.735, 0.95), (0.42, 0.61, 1.44)), ((1.70, 0.655, 0.97), (1.12, 0.565, 1.40))):
            o.tube([(s * a[1], a[0], a[2]), (s * b[1], b[0], b[2])], 0.028, "paint", 8)
        o.box(0.16, 0.10, 0.11, "paint", (s * 0.90, -0.52, 0.94), bevel=0.03, seg=3)
        o.box(0.012, 0.15, 0.025, "metal", (s * 0.862, 0.15, 0.80), bevel=0.004)
        o.box(0.012, 0.15, 0.025, "metal", (s * 0.862, 1.02, 0.81), bevel=0.004)
        o.cushion(0.26, 0.12, 0.10, "light_white", (s * 0.58, -1.84, 0.57), (0, 0, s * 18), puff=0.4)
        o.cushion(0.24, 0.10, 0.12, "light_red", (s * 0.60, 1.87, 0.78), (0, 0, -s * 14), puff=0.4)
        for y in (-1.22, 1.22):
            o.cyl(0.36, 0.05, "rubber", (s * 0.825, y, 0.32 - 0.025), (0, 90, 0), n=32)
            o.cyl(0.315, 0.20, "rubber", (s * 0.765, y, 0.315 - 0.10), (0, 90, 0), n=36, bevel=0.02)
            o.cyl(0.205, 0.21, "metal", (s * 0.768, y, 0.315 - 0.105), (0, 90, 0), n=28, bevel=0.01)
            for k in range(5):
                o.box(0.012, 0.05, 0.17, "metal_dark", (s * 0.875, y + 0.10 * math.sin(k * 1.2566), 0.315 - 0.085 + 0.10 * math.cos(k * 1.2566)), (-k * 72, 0, 0), bevel=0)
    o.box(1.05, 0.05, 0.13, "metal_dark", (0, -1.925, 0.38), bevel=0.02)
    o.box(0.46, 0.012, 0.11, "plastic", (0, 1.965, 0.56), bevel=0.003)
    o.box(0.40, 0.012, 0.09, "plastic", (0, -1.957, 0.41), bevel=0.003)


def tree(o, h, crown, seed, mat, k=11):
    r = random.Random(seed)
    o.tube([(0, 0, 0), (0.05, 0.02, h * 0.28), (0, 0.06, h * 0.55)], 0.075, "bark", 8)
    for i in range(5):
        a = i * 1.26 + r.random()
        o.tube([(0.02, 0.03, h * (0.36 + 0.03 * i)), (math.cos(a) * crown * 0.5, math.sin(a) * crown * 0.5, h * 0.66)], 0.03, "bark", 6)
    blobs = []
    for i in range(k):
        a, q = i * 2.4, (i / k) ** 0.5
        blobs.append((math.cos(a) * crown * 0.62 * q, math.sin(a) * crown * 0.62 * q, h * (0.86 - 0.24 * q) + r.uniform(-0.15, 0.15), crown * r.uniform(0.34, 0.50)))
    for i, (x, y, z, s) in enumerate(blobs):
        o.ball(s, "leaf" if i % 3 else mat, (x, y, z), (1, 1, 0.82), 12, 8, noise=0.05, seed=seed + i)
    lv = []
    for x, y, z, s in blobs:      # loose leaves break the outline
        for _ in range(60):
            u, v = r.uniform(0, 6.283), math.acos(r.uniform(-0.6, 1))
            n = (math.sin(v) * math.cos(u), math.sin(v) * math.sin(u), math.cos(v))
            q = tuple(c + r.uniform(-1.1, 1.1) for c in n)
            lv.append(((x + n[0] * s * 0.93, y + n[1] * s * 0.93, z + n[2] * s * 0.76), q, 0.17, 0.10, 0.05))
    o.leaves(lv, mat)


@item("Shade tree", "Outdoor", "tree1", round=True)
def _(o):
    tree(o, 5.2, 1.9, 11, "leaf2")


@item("Small tree", "Outdoor", "tree2", round=True)
def _(o):
    tree(o, 3.6, 1.25, 23, "leaf2", 8)


@item("Shrub", "Outdoor", "shrub", round=True)
def _(o):
    r = random.Random(6)
    lv = []
    for i in range(5):
        a = i * 1.3
        x, y, s = 0.16 * math.cos(a), 0.16 * math.sin(a), 0.22 + 0.06 * r.random()
        o.ball(s, "leaf", (x, y, 0.26), (1, 1, 0.9), 10, 7, noise=0.06, seed=i)
        for _ in range(60):
            u, v = r.uniform(0, 6.283), math.acos(r.uniform(-0.2, 1))
            n = (math.sin(v) * math.cos(u), math.sin(v) * math.sin(u), math.cos(v))
            q = tuple(c + r.uniform(-0.9, 0.9) for c in n)
            lv.append(((x + n[0] * s * 0.9, y + n[1] * s * 0.9, 0.26 + n[2] * s * 0.85), q, 0.09, 0.05, 0.02))
    o.leaves(lv, "leaf2")


@item("Areca palm", "Outdoor", "palm", round=True)
def _(o):
    r = random.Random(8)
    lv = []
    for i in range(12):
        a = i * 2.4
        ln = 1.1 + r.random() * 0.5
        dx, dy = math.cos(a), math.sin(a)
        pts = [(0.05 * dx, 0.05 * dy, 0), (0.12 * dx, 0.12 * dy, 0.8)]
        for t in (0.25, 0.5, 0.75, 1):
            pts.append((dx * (0.12 + ln * 0.75 * t), dy * (0.12 + ln * 0.75 * t), 0.8 + ln * (1.0 * t - 0.62 * t * t)))
        o.tube(pts, 0.010, "leaf2", 6)
        for q in range(16):
            t = 0.12 + q / 16 * 0.88
            x, y = dx * (0.12 + ln * 0.75 * t), dy * (0.12 + ln * 0.75 * t)
            z = 0.8 + ln * (t - 0.62 * t * t)
            for s in (-1, 1):
                lv.append(((x, y, z), (dx * 0.7 - s * dy, dy * 0.7 + s * dx, 0.12), 0.34 * (1 - 0.55 * abs(t - 0.45)), 0.035, 0.12))
    o.leaves(lv, "leaf")


@item("Street lamp", "Hidden", "street_lamp")
def _(o):
    o.cyl(0.09, 0.30, "metal_dark", n=20)
    o.tube([(0, 0, 0.2), (0, 0, 4.4), (0, -0.25, 4.7), (0, -0.85, 4.75)], 0.045, "metal_dark", 10)
    o.box(0.20, 0.50, 0.05, "metal_dark", (0, -0.95, 4.72), bevel=0.012)
    o.box(0.15, 0.40, 0.012, "lamp", (0, -0.95, 4.71), bevel=0)
