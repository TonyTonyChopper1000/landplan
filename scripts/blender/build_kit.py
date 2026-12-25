"""Builds the house kit: public/models/house/kit.glb and src/house/furniture/kit.json (names and real sizes).
    python scripts/blender/build_kit.py            build with the `bpy` module (pip install bpy)
    blender -b -P scripts/blender/build_kit.py     or inside Blender 5+
Options after `--` or on the command line: --thumbs (catalogue pictures, about a minute), --blend FILE (save a .blend to edit)."""
import json
import math
import os
import shutil
import subprocess
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from items import ITEMS  # noqa: E402
from lib import Item  # noqa: E402

OUT = os.path.normpath(os.path.join(HERE, "..", "..", "public", "models", "house"))
LIST = os.path.normpath(os.path.join(HERE, "..", "..", "src", "house", "furniture", "kit.json"))
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.dirname(LIST), exist_ok=True)
args = sys.argv[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)

obs, rows = {}, []
for k, m in ITEMS.items():
    it = Item(k)
    m["build"](it)
    ob = it.done()
    obs[k] = ob
    xs, ys, zs = ([v.co[i] for v in ob.data.vertices] for i in range(3))
    # a chair pulled under a dressing table may stick out; the footprint is still the real extent
    rows.append({
        "id": k, "name": m["name"], "category": m["cat"],
        "size": [round(max(a) - min(a), 3) for a in (xs, ys, zs)],
        "centre": [round((max(a) + min(a)) / 2, 3) for a in (xs, ys)],
        **({"z": m["z"]} if "z" in m else {}),
        **({"solid": False} if m.get("solid") is False else {}),
        **({"stretch": True} if m.get("stretch") else {}),
        **({"round": True} if m.get("round") else {}),
    })
    print(f"{k:18s} {len(ob.data.polygons):6d} faces  {rows[-1]['size']}")

bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "kit.glb"), export_format="GLB", export_apply=True, export_yup=True,
                          export_materials="EXPORT", export_animations=False, export_skins=False, export_morph=False)
with open(LIST, "w") as f:
    f.write("[\n" + ",\n".join("  " + json.dumps(r) for r in rows) + "\n]\n")
if shutil.which("npx"):   # about a third of the size; the app decodes it
    kit = os.path.join(OUT, "kit.glb")
    subprocess.run(["npx", "-y", "@gltf-transform/cli@4.5.1", "meshopt", kit, kit], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
print("kit.glb", os.path.getsize(os.path.join(OUT, "kit.glb")) // 1024, "KB,", len(rows), "items")

if "--blend" in args:
    x = 0
    for r in rows:
        obs[r["id"]].location.x = x + r["size"][0] / 2
        x += r["size"][0] + 0.6
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args[args.index("--blend") + 1]))

if "--thumbs" in args:
    from PIL import Image  # pip install pillow
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising = 24, True
    sc.render.resolution_x = sc.render.resolution_y = 160
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (1, 1, 1, 1)
    next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs[1].default_value = 0.75
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = 2.4, 0.2
    sun.rotation_euler = (math.radians(42), 0, math.radians(-38))
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type = "ORTHO"
    cam.rotation_euler = (math.radians(64), 0, math.radians(28))
    sc.collection.objects.link(cam)
    sc.camera = cam
    from mathutils import Vector
    show = [r for r in rows if r["category"] != "Hidden"]
    cols = 8
    sheet = Image.new("RGBA", (cols * 160, math.ceil(len(show) / cols) * 160))
    tmp = os.path.join(os.environ.get("TMPDIR", "/tmp"), "kit_thumb.png")
    sc.render.filepath = tmp
    for i, r in enumerate(show):
        for k, ob in obs.items():
            ob.hide_render = k != r["id"]
        q = cam.rotation_euler.to_matrix()
        pts = [q.transposed() @ v.co for v in obs[r["id"]].data.vertices]
        lo, hi = ([f(p[a] for p in pts) for a in (0, 1)] for f in (min, max))
        c = q @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0))
        cam.location = c + q @ Vector((0, 0, 20))
        cam.data.ortho_scale = max(hi[0] - lo[0], hi[1] - lo[1]) * 1.12
        bpy.ops.render.render(write_still=True)
        sheet.paste(Image.open(tmp), ((i % cols) * 160, (i // cols) * 160))
    sheet.save(os.path.join(OUT, "thumbs.webp"), quality=86)
