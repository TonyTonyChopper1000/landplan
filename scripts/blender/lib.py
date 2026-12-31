"""Modelling helpers for the house kit. Units are metres. An item stands on z = 0, centred on x and y, and its
front faces -y. Materials are only names: the web app gives each name its look (src/scene/house/materials.ts)."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

PREVIEW = {  # colours for thumbnails and for opening the .blend; the app has its own textures
    "wood": (0.50, 0.33, 0.19), "wood_dark": (0.16, 0.09, 0.055), "wood_light": (0.70, 0.55, 0.38),
    "fabric": (0.42, 0.47, 0.50), "accent": (0.10, 0.33, 0.50), "linen": (0.90, 0.88, 0.84),
    "lacquer": (0.86, 0.86, 0.84), "stone": (0.10, 0.10, 0.11), "metal": (0.70, 0.71, 0.72),
    "metal_dark": (0.05, 0.05, 0.055), "brass": (0.72, 0.52, 0.24), "ceramic": (0.95, 0.95, 0.95),
    "glass": (0.75, 0.88, 0.92), "mirror": (0.85, 0.9, 0.92), "screen": (0.012, 0.014, 0.018),
    "leaf": (0.09, 0.24, 0.07), "leaf2": (0.17, 0.34, 0.10), "bark": (0.17, 0.11, 0.07), "pot": (0.80, 0.78, 0.74),
    "soil": (0.06, 0.04, 0.03), "lamp": (1.0, 0.86, 0.62), "rug": (0.72, 0.68, 0.62), "art": (0.35, 0.50, 0.58),
    "paint": (0.13, 0.28, 0.42), "rubber": (0.02, 0.02, 0.02), "light_red": (0.55, 0.02, 0.02),
    "light_white": (0.95, 0.95, 0.9), "plastic": (0.92, 0.92, 0.92), "book1": (0.45, 0.16, 0.12),
    "book2": (0.12, 0.26, 0.36), "book3": (0.72, 0.62, 0.42), "water": (0.25, 0.55, 0.65),
}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    c = PREVIEW[name]
    p.inputs["Base Color"].default_value = (*c, 1)
    rough = {"metal": 0.28, "brass": 0.3, "mirror": 0.03, "glass": 0.05, "ceramic": 0.12, "screen": 0.15,
             "stone": 0.2, "paint": 0.2, "lacquer": 0.35, "water": 0.05}.get(name, 0.7)
    p.inputs["Roughness"].default_value = rough
    if name in ("metal", "brass", "mirror", "metal_dark"):
        p.inputs["Metallic"].default_value = 1.0 if name != "metal_dark" else 0.6
    if name in ("glass", "water"):
        p.inputs["Alpha"].default_value = 0.35
    if name == "lamp":
        p.inputs["Emission Color"].default_value = (*c, 1)
        p.inputs["Emission Strength"].default_value = 1.6
    return m


class Item:
    """Collects parts, then joins them into one mesh with a real-world box UV map (1 UV = 1 metre)."""

    def __init__(self, name):
        self.name, self.parts = name, []

    # -- finishing a part
    def _add(self, bm, mat, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, bevel=0.0, seg=2, sub=0):
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(material(mat))
        if bevel:
            b = ob.modifiers.new("b", "BEVEL")
            b.width, b.segments, b.limit_method, b.angle_limit = bevel, seg, "ANGLE", math.radians(40)
            b.harden_normals = False
        if sub:
            s = ob.modifiers.new("s", "SUBSURF")
            s.levels = s.render_levels = sub
        if smooth:
            for p in me.polygons:
                p.use_smooth = True
        ob.matrix_world = Matrix.Translation(loc) @ (
            Matrix.Rotation(math.radians(rot[2]), 4, "Z") @ Matrix.Rotation(math.radians(rot[1]), 4, "Y")
            @ Matrix.Rotation(math.radians(rot[0]), 4, "X"))
        self.parts.append((ob, smooth))
        return ob

    # -- shapes. `at` is the centre of the footprint and the underside, so parts stack by adding heights.
    def box(self, w, d, h, mat, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.004, seg=2):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
        r = Matrix.Rotation(math.radians(rot[0]), 3, "X")
        up = Vector((0, 0, h / 2)) if rot == (0, 0, 0) else Vector((0, 0, h / 2))
        return self._add(bm, mat, Vector(at) + up, rot, bevel=min(bevel, min(w, d, h) * 0.45), seg=seg)

    def cushion(self, w, d, h, mat, at=(0, 0, 0), rot=(0, 0, 0), puff=0.18, r=None):
        """A stuffed box: rounded edges and faces that swell."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
        t = min(w, d, h)
        for v in bm.verts:
            x, y, z = v.co * 2
            # superellipsoid-like rounding, stronger near the edges
            k = lambda a, b: 1 - 0.10 * (abs(a) ** 4) * (abs(b) ** 4)
            v.co = Vector((x / 2 * w * k(y, z), y / 2 * d * k(x, z), z / 2 * h * k(x, y)))
            sw = puff * t
            n = [(abs(x) > 0.99, 0, x), (abs(y) > 0.99, 1, y), (abs(z) > 0.99, 2, z)]
            for on, axis, s in n:
                if on:
                    o = [a for i, a in enumerate((x, y, z)) if i != axis]
                    v.co[axis] += math.copysign(sw * 0.5 * (1 - o[0] ** 2) * (1 - o[1] ** 2), s)
        return self._add(bm, mat, Vector(at) + Vector((0, 0, h / 2)), rot, sub=1)

    def cyl(self, r, h, mat, at=(0, 0, 0), rot=(0, 0, 0), r2=None, n=20, bevel=0.003):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
        return self._add(bm, mat, Vector(at) + Vector((0, 0, h / 2)), rot, bevel=bevel, seg=1)

    def ball(self, r, mat, at=(0, 0, 0), scale=(1, 1, 1), u=16, v=10, noise=0.0, seed=0):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
        rnd = random.Random(seed)
        for q in bm.verts:
            q.co = Vector((q.co.x * scale[0], q.co.y * scale[1], q.co.z * scale[2])) * (1 + rnd.uniform(-noise, noise))
        return self._add(bm, mat, at)

    def tube(self, pts, r, mat, n=8, closed=False):
        """A round bar through points."""
        cu = bpy.data.curves.new("t", "CURVE")
        cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = "3D", r, max(1, n // 4 - 1), True
        s = cu.splines.new("POLY")
        s.points.add(len(pts) - 1)
        for p, q in zip(s.points, pts):
            p.co = (*q, 1)
        s.use_cyclic_u = closed
        tmp = bpy.data.objects.new("t", cu)
        bpy.context.scene.collection.objects.link(tmp)
        me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bm = bmesh.new()
        bm.from_mesh(me)
        bpy.data.objects.remove(tmp)
        return self._add(bm, mat)

    def lathe(self, profile, mat, at=(0, 0, 0), n=28, scale=(1, 1), rot=(0, 0, 0)):
        """Spin a list of (radius, height) round z."""
        bm = bmesh.new()
        rings = []
        for r, z in profile:
            rings.append([bm.verts.new((r * math.cos(a) * scale[0], r * math.sin(a) * scale[1], z))
                          for a in (2 * math.pi * i / n for i in range(n))])
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._add(bm, mat, at, rot)

    def loft(self, sections, mat, sub=1, cap=True, at=(0, 0, 0)):
        """Skin a list of closed loops (same number of points)."""
        bm = bmesh.new()
        rows = [[bm.verts.new(p) for p in s] for s in sections]
        k = len(rows[0])
        for a, b in zip(rows, rows[1:]):
            for i in range(k):
                bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
        if cap:
            bm.faces.new(list(reversed(rows[0])))
            bm.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._add(bm, mat, at, sub=sub)

    def leaves(self, blades, mat):
        """Two-sided leaf blades: each is (base, direction, length, width, droop)."""
        bm = bmesh.new()
        for base, dr, ln, wd, droop in blades:
            f = Vector(dr).normalized()
            side = f.cross(Vector((0, 0, 1)))
            side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
            prev = None
            n = 5
            for i in range(n + 1):
                t = i / n
                p = Vector(base) + f * ln * t + Vector((0, 0, -droop * t * t))
                ww = wd * math.sin(math.pi * min(0.98, 0.08 + t * 0.92)) / 2
                cur = (bm.verts.new(p - side * ww + Vector((0, 0, ww * 0.35))), bm.verts.new(p),
                       bm.verts.new(p + side * ww + Vector((0, 0, ww * 0.35))))
                if prev:
                    bm.faces.new((prev[0], prev[1], cur[1], cur[0]))
                    bm.faces.new((prev[1], prev[2], cur[2], cur[1]))
                prev = cur
        return self._add(bm, mat)

    # -- join
    def done(self):
        dg = bpy.context.evaluated_depsgraph_get()
        out = bmesh.new()
        mats = []
        for ob, _ in self.parts:
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
            me.transform(ob.matrix_world)
            name = ob.data.materials[0].name
            if name not in mats:
                mats.append(name)
            k = mats.index(name)
            for p in me.polygons:
                p.material_index = k
            out.from_mesh(me)
            bpy.data.objects.remove(ob)
        uv = out.loops.layers.uv.new("UVMap")
        out.normal_update()
        for f in out.faces:
            n = f.normal
            a = max(range(3), key=lambda i: abs(n[i]))
            for lp in f.loops:
                x, y, z = lp.vert.co
                lp[uv].uv = (y, z) if a == 0 else (x, z) if a == 1 else (x, y)
        me = bpy.data.meshes.new(self.name)
        out.to_mesh(me)
        out.free()
        for n in mats:
            me.materials.append(material(n))
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.data.set_sharp_from_angle(angle=math.radians(38))
        return ob
